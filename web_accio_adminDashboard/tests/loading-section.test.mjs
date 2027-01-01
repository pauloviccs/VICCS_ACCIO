import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import {
  LOADING_OVERRIDE_FILENAME,
  VIDEO_FW_PREFIX,
  createLoadingEngine,
  extractYoutubeVideoId,
  sanitizeVideoFilename,
  validateVideoMagicBytes,
} from '../server/loadingEngine.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-loading-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function makeFakeMp4(extraSize = 32) {
  // Box size (0x00000018) + 'ftyp' + 'isom' + version + brands + extra
  const header = Buffer.from([
    0x00, 0x00, 0x00, 0x18,
    0x66, 0x74, 0x79, 0x70, // ftyp
    0x69, 0x73, 0x6f, 0x6d, // isom
    0x00, 0x00, 0x02, 0x00,
  ]);
  return Buffer.concat([header, Buffer.alloc(extraSize, 0x41)]);
}

function makeFakeWebm(extraSize = 32) {
  const header = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]);
  return Buffer.concat([header, Buffer.alloc(extraSize, 0x57)]);
}

function createMockSupabaseFetch() {
  const usersByToken = {
    'jwt-mod': { id: 'u-mod', discordId: '1001', username: 'ModTester', role: 'mod' },
    'jwt-admin': { id: 'u-admin', discordId: '2002', username: 'AdminTester', role: 'admin' },
    'jwt-super': { id: 'u-super', discordId: '3003', username: 'SuperTester', role: 'super_admin' },
    'jwt-player': { id: 'u-player', discordId: '9999', username: 'JustPlayer', role: null },
  };

  return async (url, init = {}) => {
    const parsed = new URL(url);
    if (parsed.pathname === '/auth/v1/user') {
      const auth = init.headers?.Authorization || init.headers?.authorization || '';
      const token = auth.replace(/^Bearer\s+/i, '').trim();
      const user = usersByToken[token];
      if (!user) return new Response(JSON.stringify({ message: 'Invalid JWT' }), { status: 401 });
      return new Response(
        JSON.stringify({
          id: user.id,
          identities: [
            {
              provider: 'discord',
              id: user.discordId,
              identity_data: { provider_id: user.discordId, full_name: user.username },
            },
          ],
          user_metadata: { provider_id: user.discordId, full_name: user.username },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (parsed.pathname === '/rest/v1/user_roles') {
      const eq = parsed.searchParams.get('discord_id') || '';
      const discordId = eq.replace(/^eq\./, '');
      const matched = Object.values(usersByToken).find((u) => u.discordId === discordId);
      const rows = matched && matched.role ? [{ discord_id: matched.discordId, role: matched.role }] : [];
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('Not Found', { status: 404 });
  };
}

describe('loadingEngine — unitários', () => {
  it('extractYoutubeVideoId aceita todos os formatos suportados e rejeita inválidos', () => {
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=short'), null);
    assert.equal(extractYoutubeVideoId('https://cdn.example.com/theme.mp3'), null);
    assert.equal(extractYoutubeVideoId(''), null);
  });

  it('validateVideoMagicBytes valida corretamente assinaturas .mp4 e .webm', () => {
    assert.equal(validateVideoMagicBytes(makeFakeMp4(), '.mp4'), true);
    assert.equal(validateVideoMagicBytes(makeFakeWebm(), '.webm'), true);
    assert.equal(validateVideoMagicBytes(makeFakeWebm(), '.mp4'), false);
    assert.equal(validateVideoMagicBytes(makeFakeMp4(), '.webm'), false);
    assert.equal(validateVideoMagicBytes(Buffer.from('not a video at all'), '.mp4'), false);
    assert.equal(validateVideoMagicBytes(Buffer.from('not a video at all'), '.webm'), false);
    assert.equal(validateVideoMagicBytes(Buffer.from([0x01, 0x02]), '.mp4'), false);
  });

  it('sanitizeVideoFilename bloqueia path traversal e extensões inválidas', () => {
    assert.deepEqual(sanitizeVideoFilename('Intro Hogwarts 2026!.MP4'), {
      filename: 'Intro-Hogwarts-2026.mp4',
      ext: '.mp4',
    });
    assert.deepEqual(sanitizeVideoFilename('loop_bg.webm'), {
      filename: 'loop_bg.webm',
      ext: '.webm',
    });
    assert.throws(() => sanitizeVideoFilename('../evil.mp4'), /INVALID_FILENAME|caminhos/);
    assert.throws(() => sanitizeVideoFilename('dir/evil.mp4'), /INVALID_FILENAME|caminhos/);
    assert.throws(() => sanitizeVideoFilename('dir\\evil.mp4'), /INVALID_FILENAME|caminhos/);
    assert.throws(() => sanitizeVideoFilename('script.exe'), /Extensão não permitida/);
  });

  it('saveUploadedVideo, listVideos, deleteVideo e updateConfig preservam campos existentes', async () => {
    const tmp = makeTempDir();
    try {
      const serverRoot = path.join(tmp, 'server');
      const overridesDir = path.join(tmp, 'overrides');
      const defaultPath = path.join(serverRoot, 'resources', 'viccs-loading', 'config', 'default.json');
      const overridePath = path.join(overridesDir, LOADING_OVERRIDE_FILENAME);

      writeJson(defaultPath, {
        enabled: true,
        title: 'ACCIO RP',
        subtitle: 'Sincronizando...',
        videoUrl: '',
        audioUrl: '',
        posterUrl: '',
        audioVolume: 0.45,
        loop: true,
        muted: false,
        autoPlay: true,
        tipText: 'Dica padrão',
        websiteNoticeTitle: 'Acesso',
        websiteNoticeBody: 'Aprovado no site',
        btn1Label: 'Site',
        btn1Url: 'https://acciorp.com.br',
        btn2Label: 'Discord',
        btn2Url: 'https://discord.gg/acciorp',
        btn3Label: 'Regras',
        btn3Url: 'https://acciorp.com.br/regras',
        minDisplayMs: 1200,
        fadeOutMs: 550,
      });

      writeJson(overridePath, {
        title: 'ACCIO Custom',
        customExtraField: 'keep-me',
      });

      const engine = createLoadingEngine({ serverRoot, overridesDir, maxVideoBytes: 2048 });

      // Upload via stream (.mp4)
      const mp4Stream = Readable.from([makeFakeMp4(20), Buffer.alloc(16, 0x42)]);
      const uploadedMp4 = await engine.saveUploadedVideo(mp4Stream, 'intro_castelo.mp4');
      assert.equal(uploadedMp4.filename, 'intro_castelo.mp4');
      assert.equal(uploadedMp4.url, `${VIDEO_FW_PREFIX}intro_castelo.mp4`);

      // Upload via buffer (.webm)
      const uploadedWebm = await engine.saveUploadedVideo(makeFakeWebm(16), 'loop.webm');
      assert.equal(uploadedWebm.filename, 'loop.webm');

      // Rejeita magic bytes falsos e não deixa .tmp para trás
      await assert.rejects(
        () => engine.saveUploadedVideo(Buffer.from('fake video data payload 12345'), 'fake.mp4'),
        (err) => err.code === 'INVALID_VIDEO_SIGNATURE',
      );
      await assert.rejects(
        () => engine.saveUploadedVideo(Buffer.concat([makeFakeMp4(0), Buffer.alloc(3000)]), 'huge.mp4'),
        (err) => err.code === 'VIDEO_TOO_LARGE',
      );

      // updateConfig preserva customExtraField e valida ranges/YouTube
      const updated = engine.updateConfig({
        videoUrl: uploadedMp4.url,
        audioUrl: 'https://youtu.be/dQw4w9WgXcQ',
        audioVolume: 0.75,
        minDisplayMs: 2500,
        fadeOutMs: 700,
        muted: true,
      });
      assert.equal(updated.config.customExtraField, 'keep-me');
      assert.equal(updated.config.title, 'ACCIO Custom');
      assert.equal(updated.youtubeVideoId, 'dQw4w9WgXcQ');
      assert.equal(updated.config.audioVolume, 0.75);

      const videos = engine.listVideos();
      assert.equal(videos.length, 2);
      const mp4Item = videos.find((v) => v.filename === 'intro_castelo.mp4');
      assert.equal(mp4Item?.isActive, true);

      // Rejeita valores fora do intervalo e links perigosos
      assert.throws(() => engine.updateConfig({ audioVolume: 1.5 }), (err) => err.code === 'OUT_OF_BOUNDS');
      assert.throws(() => engine.updateConfig({ minDisplayMs: 20000 }), (err) => err.code === 'OUT_OF_BOUNDS');
      assert.throws(() => engine.updateConfig({ fadeOutMs: 100 }), (err) => err.code === 'OUT_OF_BOUNDS');
      assert.throws(() => engine.updateConfig({ btn1Url: 'javascript:alert(1)' }), (err) => err.code === 'INVALID_URL');
      assert.throws(() => engine.updateConfig({ audioUrl: 'https://www.youtube.com/watch?v=bad' }), (err) => err.code === 'INVALID_YOUTUBE_URL');

      // Delete com proteção contra traversal
      assert.throws(() => engine.deleteVideo('../default.json'));
      assert.throws(() => engine.deleteVideo('sub/intro_castelo.mp4'));
      assert.throws(() => engine.deleteVideo('notfound.mp4'), (err) => err.code === 'VIDEO_NOT_FOUND');

      const deleted = engine.deleteVideo('loop.webm');
      assert.equal(deleted.deleted, true);
      assert.equal(engine.listVideos().length, 1);

      // Verifica que nenhum arquivo .tmp sobrou
      const dirEntries = fs.readdirSync(engine.videosDir);
      assert.equal(dirEntries.some((name) => name.endsWith('.tmp')), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('API /api/loading/* — RBAC, upload streaming/JSON e auditoria', () => {
  let tmpRoot;
  let server;
  let baseUrl;
  let webhookEvents = [];

  before(async () => {
    tmpRoot = makeTempDir('accio-loading-api-');
    const serverRoot = path.join(tmpRoot, 'server');
    const overridesDir = path.join(tmpRoot, 'overrides');

    writeJson(path.join(serverRoot, 'resources', 'viccs-loading', 'config', 'default.json'), {
      enabled: true,
      title: 'ACCIO RP',
      subtitle: 'Sincronizando...',
      videoUrl: '',
      audioUrl: '',
      posterUrl: '',
      audioVolume: 0.45,
      loop: true,
      muted: false,
      autoPlay: true,
      tipText: 'Dica',
      websiteNoticeTitle: 'Aviso',
      websiteNoticeBody: 'Corpo',
      btn1Label: 'Site',
      btn1Url: 'https://acciorp.com.br',
      btn2Label: 'Discord',
      btn2Url: 'https://discord.gg/acciorp',
      btn3Label: 'Regras',
      btn3Url: 'https://acciorp.com.br/regras',
      minDisplayMs: 1200,
      fadeOutMs: 550,
    });

    const manifestEngine = createManifestEngine({ serverRoot, overridesDir });
    const loadingEngine = createLoadingEngine({ serverRoot, overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.co',
      serviceKey: 'service-key',
      fetchImpl: createMockSupabaseFetch(),
    });

    server = createDashboardServer({
      engine: manifestEngine,
      loadingEngine,
      authenticator,
      auditWebhookUrl: 'https://discord.com/api/webhooks/123/abc',
      webhookFetchImpl: async (_url, init) => {
        webhookEvents.push(JSON.parse(init.body));
        return new Response(null, { status: 204 });
      },
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('aplica RBAC corretamente (sem auth=401, player=403, mod lê mas não escreve)', async () => {
    let res = await fetch(`${baseUrl}/api/loading/config`);
    assert.equal(res.status, 401);

    res = await fetch(`${baseUrl}/api/loading/config`, {
      headers: { Authorization: 'Bearer jwt-player' },
    });
    assert.equal(res.status, 403);

    res = await fetch(`${baseUrl}/api/loading/config`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.config.title, 'ACCIO RP');

    res = await fetch(`${baseUrl}/api/loading/config`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer jwt-mod',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Tentativa Mod' }),
    });
    assert.equal(res.status, 403);

    res = await fetch(`${baseUrl}/api/loading/videos`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-mod',
        'X-Video-Filename': 'mod.mp4',
      },
      body: makeFakeMp4(),
    });
    assert.equal(res.status, 403);

    res = await fetch(`${baseUrl}/api/loading/videos/qualquer.mp4`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(res.status, 403);
  });

  it('permite upload raw binary, upload JSON base64, updateConfig, list e delete por admin', async () => {
    webhookEvents = [];

    // Raw binary upload
    let res = await fetch(`${baseUrl}/api/loading/videos`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-admin',
        'Content-Type': 'video/mp4',
        'X-Video-Filename': encodeURIComponent('Abertura Castelo.mp4'),
      },
      body: makeFakeMp4(40),
    });
    assert.equal(res.status, 201);
    const rawUpload = await res.json();
    assert.equal(rawUpload.video.filename, 'Abertura-Castelo.mp4');
    assert.equal(rawUpload.video.url, `${VIDEO_FW_PREFIX}Abertura-Castelo.mp4`);

    // JSON base64 upload
    res = await fetch(`${baseUrl}/api/loading/videos`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-admin',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filename: 'fundo.webm',
        base64: makeFakeWebm(24).toString('base64'),
      }),
    });
    assert.equal(res.status, 201);
    const b64Upload = await res.json();
    assert.equal(b64Upload.video.filename, 'fundo.webm');

    // Update config
    res = await fetch(`${baseUrl}/api/loading/config`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer jwt-admin',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Hogwarts Online',
        videoUrl: rawUpload.video.url,
        audioUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        audioVolume: 0.6,
        muted: false,
        autoPlay: true,
        loop: true,
      }),
    });
    assert.equal(res.status, 200);
    const updated = await res.json();
    assert.equal(updated.config.title, 'Hogwarts Online');
    assert.equal(updated.youtubeVideoId, 'dQw4w9WgXcQ');

    // List videos
    res = await fetch(`${baseUrl}/api/loading/videos`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(res.status, 200);
    const listed = await res.json();
    assert.equal(listed.videos.length, 2);

    // Delete video com tentativa de traversal via URL encoded
    res = await fetch(`${baseUrl}/api/loading/videos/${encodeURIComponent('../default.json')}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer jwt-admin' },
    });
    assert.equal(res.status, 400);

    // Delete legítimo
    res = await fetch(`${baseUrl}/api/loading/videos/fundo.webm`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer jwt-admin' },
    });
    assert.equal(res.status, 200);
    const deleted = await res.json();
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.videos.length, 1);

    // Verifica auditoria webhook disparada para os 4 eventos de escrita
    await new Promise((r) => setTimeout(r, 30));
    const titles = webhookEvents.map((e) => e.embeds?.[0]?.title || '');
    assert.ok(titles.includes('Auditoria: loading.video.upload'));
    assert.ok(titles.includes('Auditoria: loading.config.update'));
    assert.ok(titles.includes('Auditoria: loading.video.delete'));
  });
});
