import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-frente-c-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function createMockSupabaseFetch() {
  const usersByToken = {
    'jwt-mod': { id: 'u-mod', discordId: '1001', username: 'ModTester', role: 'mod' },
    'jwt-admin': { id: 'u-admin', discordId: '2002', username: 'AdminTester', role: 'admin' },
    'jwt-bad': null,
  };
  let callCount = 0;

  const fetchImpl = async (url, init = {}) => {
    callCount += 1;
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
      const matched = Object.values(usersByToken).find((u) => u && u.discordId === discordId);
      const rows = matched && matched.role ? [{ discord_id: matched.discordId, role: matched.role }] : [];
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('Not Found', { status: 404 });
  };

  return { fetchImpl, getCallCount: () => callCount, resetCallCount: () => { callCount = 0; } };
}

describe('web_accio_adminDashboard — Frente C (cache JWT, sliderStep, rate limit, CSP, modifiedSinceBoot, restart)', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let distDir;
  let server;
  let baseUrl;
  let webhookCalls;
  let mockAuth;
  let fakeNow;

  before(async () => {
    tmpRoot = makeTempDir();
    serverRoot = path.join(tmpRoot, 'server');
    overridesDir = path.join(tmpRoot, 'overrides');
    distDir = path.join(tmpRoot, 'dist');
    webhookCalls = [];
    fakeNow = 1_000_000;

    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>ok</body></html>', 'utf8');

    const cfgDir = path.join(serverRoot, 'resources', 'viccs-fc', 'config');
    writeJson(path.join(cfgDir, 'default.json'), {
      tuning: { rate: 1.0, hotVal: 10 },
    });
    writeJson(path.join(cfgDir, 'balance.manifest.json'), {
      $schema: 'viccs-balance-manifest',
      $version: '1.0.0',
      resource: 'viccs-fc',
      label: 'Frente C Test',
      requiresRestart: true,
      defaultFile: 'default.json',
      fields: [
        {
          path: 'tuning.rate',
          label: 'Taxa Flexível',
          type: 'number',
          min: 0.5,
          max: 5.0,
          step: 0.25,
          sliderStep: 0.5,
        },
        {
          path: 'tuning.hotVal',
          label: 'Valor Hot Reload',
          type: 'number',
          min: 1,
          max: 100,
          step: 1,
          requiresRestart: false,
        },
      ],
    });

    // Server booted at T = 2026-01-01T12:00:00.000Z
    writeJson(path.join(overridesDir, '.control', 'server-status.json'), {
      state: 'online',
      bootedAt: '2026-01-01T12:00:00.000Z',
      lastHeartbeatAt: new Date().toISOString(),
      onlinePlayers: 3,
      autoRestart: true,
      serverShutdownSupported: false,
      activeRestart: null,
    });

    // Pre-existing override modified BEFORE boot (should NOT count as restartPending)
    writeJson(path.join(overridesDir, '.dashboard', 'viccs-fc.meta.json'), {
      $schema: 'viccs-balance-override',
      resource: 'viccs-fc',
      updatedAt: '2026-01-01T11:00:00.000Z',
      entries: {
        'tuning.rate': {
          value: 1.25,
          defaultSnapshot: 1.0,
          updatedAt: '2026-01-01T11:00:00.000Z',
          updatedBy: { discordId: '2002', username: 'Admin', role: 'admin' },
          reason: 'Antes do boot',
        },
      },
    });

    mockAuth = createMockSupabaseFetch();
    const engine = createManifestEngine({ serverRoot, overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-service-key',
      fetchImpl: mockAuth.fetchImpl,
      cacheTtlMs: 20_000,
      cacheMaxEntries: 500,
      nowFn: () => fakeNow,
    });

    server = createDashboardServer({
      engine,
      authenticator,
      distDir,
      auditWebhookUrl: 'https://discord.com/api/webhooks/123456/abcdef',
      webhookFetchImpl: async (url, init) => {
        webhookCalls.push({ url, body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      },
      rateLimitRead: 50,
      rateLimitWrite: 50,
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. Cache JWT indexado por SHA-256 (TTL 20s) e nunca cacheia falhas', async () => {
    const localMock = createMockSupabaseFetch();
    let t = 100;
    const auth = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-key',
      fetchImpl: localMock.fetchImpl,
      cacheTtlMs: 20_000,
      nowFn: () => t,
    });
    const reqOk = { headers: { authorization: 'Bearer jwt-admin' } };
    const reqBad = { headers: { authorization: 'Bearer jwt-bad' } };

    await auth.authenticate(reqOk);
    assert.equal(localMock.getCallCount(), 2); // /user + /user_roles
    const hash = crypto.createHash('sha256').update('jwt-admin').digest('hex');
    assert.equal(auth.hasCachedHash(hash), true);
    assert.equal(auth.hasCachedHash('jwt-admin'), false);

    // Hit dentro da janela de 20s
    t += 15_000;
    await auth.authenticate(reqOk);
    assert.equal(localMock.getCallCount(), 2);

    // Expiração após 20s
    t += 6_000;
    await auth.authenticate(reqOk);
    assert.equal(localMock.getCallCount(), 4);

    // Falha nunca deve ser cacheada
    await assert.rejects(() => auth.authenticate(reqBad));
    assert.equal(auth.getCacheSize(), 1);
  });

  it('2. sliderStep exposto + modifiedSinceBoot separa overrideCount de restartPendingCount', async () => {
    const res = await fetch(`${baseUrl}/api/resources/viccs-fc`, {
      headers: { Authorization: 'Bearer jwt-admin' },
    });
    assert.equal(res.status, 200);
    // Security headers em API
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));

    const data = await res.json();
    const rateField = data.resource.fields.find((f) => f.path === 'tuning.rate');
    assert.equal(rateField.sliderStep, 0.5);
    assert.equal(rateField.modifiedSinceBoot, false);
    assert.equal(data.resource.stats.overrideCount, 1);
    assert.equal(data.resource.stats.restartPendingCount, 0);

    // Atualiza com valor fora do step (1.13) -> deve aceitar! E agora updatedAt > bootedAt
    const put = await fetch(`${baseUrl}/api/resources/viccs-fc/overrides`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer jwt-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'tuning.rate', value: 1.13, reason: 'ajuste fino' }),
    });
    assert.equal(put.status, 200);
    const putData = await put.json();
    assert.equal(putData.resource.fields.find((f) => f.path === 'tuning.rate').effectiveValue, 1.13);
    assert.equal(putData.resource.fields.find((f) => f.path === 'tuning.rate').modifiedSinceBoot, true);
    assert.equal(putData.resource.stats.restartPendingCount, 1);
    assert.equal(webhookCalls.length, 1);
    assert.match(webhookCalls[0].body.embeds[0].title, /setOverride/);
  });

  it('3. Headers de segurança aplicados também nos arquivos estáticos', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(res.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
  });

  it('4. Endpoints /api/server/* (status, start countdown 15..600, cancel, RBAC mod)', async () => {
    const statusRes = await fetch(`${baseUrl}/api/server/status`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.status.online, true);
    assert.equal(statusData.status.onlinePlayers, 3);
    assert.equal(statusData.status.autoRestart, true);

    const modRestart = await fetch(`${baseUrl}/api/server/restart`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-mod', 'Content-Type': 'application/json' },
      body: JSON.stringify({ countdownSeconds: 60, reason: 'no' }),
    });
    assert.equal(modRestart.status, 403);

    const badCountdown = await fetch(`${baseUrl}/api/server/restart`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ countdownSeconds: 5, reason: 'curto' }),
    });
    assert.equal(badCountdown.status, 400);

    const startRes = await fetch(`${baseUrl}/api/server/restart`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ countdownSeconds: 45, reason: 'Aplicar patch' }),
    });
    assert.equal(startRes.status, 200);
    const reqDisk = JSON.parse(fs.readFileSync(path.join(overridesDir, '.control', 'restart-request.json'), 'utf8'));
    assert.equal(reqDisk.action, 'start');
    assert.equal(reqDisk.countdownSeconds, 45);

    const cancelRes = await fetch(`${baseUrl}/api/server/restart/cancel`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Adiado' }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelDisk = JSON.parse(fs.readFileSync(path.join(overridesDir, '.control', 'restart-request.json'), 'utf8'));
    assert.equal(cancelDisk.action, 'cancel');
    assert.ok(webhookCalls.some((c) => c.body.embeds[0].title.includes('server.restart.start')));
    assert.ok(webhookCalls.some((c) => c.body.embeds[0].title.includes('server.restart.cancel')));
  });

  it('5. Rate limit retorna 429 RATE_LIMITED + Retry-After e ignora X-Forwarded-For sem trustProxy', async () => {
    const rlEngine = createManifestEngine({ serverRoot, overridesDir });
    const rlAuth = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-key',
      fetchImpl: createMockSupabaseFetch().fetchImpl,
    });
    const rlServer = createDashboardServer({
      engine: rlEngine,
      authenticator: rlAuth,
      distDir,
      trustProxy: false,
      rateLimitRead: 2,
      rateLimitWrite: 1,
    });
    await new Promise((resolve) => rlServer.listen(0, '127.0.0.1', resolve));
    const rlUrl = `http://127.0.0.1:${rlServer.address().port}`;
    try {
      const r1 = await fetch(`${rlUrl}/api/me`, {
        headers: { Authorization: 'Bearer jwt-admin', 'X-Forwarded-For': '1.1.1.1' },
      });
      const r2 = await fetch(`${rlUrl}/api/me`, {
        headers: { Authorization: 'Bearer jwt-admin', 'X-Forwarded-For': '2.2.2.2' },
      });
      const r3 = await fetch(`${rlUrl}/api/me`, {
        headers: { Authorization: 'Bearer jwt-admin', 'X-Forwarded-For': '3.3.3.3' },
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);
      assert.ok(Number(r3.headers.get('retry-after')) >= 1);
      const body = await r3.json();
      assert.equal(body.code, 'RATE_LIMITED');
    } finally {
      await new Promise((resolve) => rlServer.close(resolve));
    }
  });
});
