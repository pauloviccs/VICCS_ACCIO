import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';

import {
  ARCANEMP_HISTORY_CAP,
  ARCANEMP_HISTORY_REL_DIR,
  createArcaneMpEngine,
  sanitizeArchiveFileName,
  validateClientRuntimeInput,
} from '../server/arcanempEngine.mjs';
import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { LAUNCHER_BUCKET, LAUNCHER_SETTINGS_KEY } from '../server/launcherEngine.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-arcanemp-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

const VALID_SHA_A = '1'.repeat(64);
const VALID_SHA_B = '2'.repeat(64);
const MANIFEST_HOST_URL_A = 'http://45.146.81.41:27080/client/arcanemp-client-1.21.0.zip';
const MANIFEST_HOST_URL_B = 'http://45.146.81.41:27080/client/arcanemp-client-1.21.1.zip';
const SECRET_TOKEN = 'ULTRA_SECRET_SERVER_TOKEN_XYZ_999';
const SECRET_PASSWORD = 'ULTRA_SECRET_PASSWORD_ABC_888';
const SECRET_PACKAGE = 'ULTRA_SECRET_PACKAGE_KEY_QWE_777';
const SECRET_DOWNLOAD_URL = 'http://internal-secret-mirror.local/secret.zip';

function createMockEnv() {
  return {
    VICCS_SUPABASE_URL: 'https://mock.supabase.co',
    VICCS_SUPABASE_SERVICE_KEY: 'service-role-secret-never-exposed',
  };
}

function createInitialManifest() {
  return {
    schemaVersion: 2,
    launcher: {
      semver: '0.0.10',
      displayVersion: 'v0.0.10.a',
      channel: 'alpha',
      installerUrl: 'https://mock.supabase.co/storage/v1/object/public/launcher-updates/setup.exe',
      installerSha256: 'a'.repeat(64),
    },
    servers: {
      production: {
        id: 'production',
        host: '45.146.81.41',
        port: 27016,
      },
    },
    resources: [{ name: 'viccs-core', sha256: 'c'.repeat(64) }],
    customPaks: [{ file: 'accio_world.pak', size: 1024 }],
    curseforgeMods: [{ modId: '1520949', name: 'Diagon Alley' }],
    clientRuntime: {
      arcanempVersion: '1.21.0',
      frameworkVersion: '46.0.0',
      archiveUrl: MANIFEST_HOST_URL_A,
      archiveSha256: VALID_SHA_A,
      archiveSize: 300000000,
      requiredFiles: ['ArcaneMPLauncher.exe', 'ArcaneMPClient.dll'],
    },
  };
}

function createMockFetchHarness() {
  const usersByToken = {
    'jwt-mod': { id: 'u-mod', discordId: '1001', username: 'ModUser', role: 'mod' },
    'jwt-admin': { id: 'u-admin', discordId: '2002', username: 'AdminUser', role: 'admin' },
    'jwt-super': { id: 'u-super', discordId: '3003', username: 'SuperUser', role: 'super_admin' },
  };

  let rowState = {
    key: LAUNCHER_SETTINGS_KEY,
    value: createInitialManifest(),
    updated_at: '2027-01-01T10:00:00.000Z',
  };

  const probeCalls = [];
  let redirectTargetForTest = null;

  const fetchFn = async (url, init = {}) => {
    const parsed = new URL(url);

    // Auth endpoints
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
      const discordId = (parsed.searchParams.get('discord_id') || '').replace(/^eq\./, '');
      const matched = Object.values(usersByToken).find((u) => u.discordId === discordId);
      const rows = matched ? [{ discord_id: matched.discordId, role: matched.role }] : [];
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Supabase Storage signed URL
    if (
      parsed.pathname.startsWith(`/storage/v1/object/upload/sign/${LAUNCHER_BUCKET}/`) &&
      init.method === 'POST'
    ) {
      const suffix = parsed.pathname.slice(`/storage/v1/object/upload/sign/${LAUNCHER_BUCKET}/`.length);
      return new Response(
        JSON.stringify({
          url: `/object/upload/sign/${LAUNCHER_BUCKET}/${suffix}?token=signed-arcanemp-token`,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    // PostgREST accio_settings
    if (parsed.pathname === '/rest/v1/accio_settings') {
      if ((init.method || 'GET') === 'GET') {
        return new Response(JSON.stringify([structuredClone(rowState)]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (init.method === 'PATCH') {
        const expectedUpdatedAt = (parsed.searchParams.get('updated_at') || '').replace(/^eq\./, '');
        if (expectedUpdatedAt && expectedUpdatedAt !== rowState.updated_at) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const body = JSON.parse(init.body || '{}');
        rowState = {
          key: LAUNCHER_SETTINGS_KEY,
          value: structuredClone(body.value),
          updated_at: body.updated_at || new Date().toISOString(),
        };
        return new Response(JSON.stringify([structuredClone(rowState)]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Archive probe target (allowed host from manifest)
    if (parsed.hostname === '45.146.81.41') {
      probeCalls.push({ method: init.method || 'GET', url: parsed.toString() });
      if (redirectTargetForTest) {
        const target = redirectTargetForTest;
        redirectTargetForTest = null;
        return new Response(null, {
          status: 302,
          headers: { Location: target },
        });
      }
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Length': '363806157',
        },
      });
    }

    // Never allow SSRF probe calls to hit mock internals
    throw new Error(`Unexpected external fetch call: ${url}`);
  };

  return {
    fetchFn,
    probeCalls,
    getRowState: () => structuredClone(rowState),
    setRedirectTarget: (target) => {
      redirectTargetForTest = target;
    },
    mutateExternalResources: (nextResources) => {
      rowState.value.resources = nextResources;
      rowState.updated_at = '2027-01-01T12:00:00.000Z';
    },
  };
}

describe('Frente A — Wave 14s: Atualizar ArcaneMP (Engine, RBAC, SSRF, Histórico & Undo)', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let localManifestPath;
  let server;
  let baseUrl;
  let harness;
  let clockMs;

  before(async () => {
    tmpRoot = makeTempDir();
    serverRoot = path.join(tmpRoot, 'server');
    overridesDir = path.join(serverRoot, 'data', 'overrides');
    localManifestPath = path.join(tmpRoot, 'launcher', 'manifest.json');
    fs.mkdirSync(path.join(serverRoot, 'resources'), { recursive: true });
    fs.mkdirSync(overridesDir, { recursive: true });
    fs.mkdirSync(path.dirname(localManifestPath), { recursive: true });

    // Local server.json with secrets that MUST NEVER leak
    fs.writeFileSync(
      path.join(serverRoot, 'server.json'),
      JSON.stringify({
        name: 'Accio RP Oficial',
        host: '45.146.81.41',
        port: 27016,
        'server-token': SECRET_TOKEN,
        password: SECRET_PASSWORD,
        'package-secret': SECRET_PACKAGE,
        'download-url': SECRET_DOWNLOAD_URL,
        mod: ['mod-a', 'mod-b', 'mod-c'],
      }),
      'utf8',
    );

    // Local launcher/manifest.json WITH BOM to verify BOM stripping on read
    fs.writeFileSync(
      localManifestPath,
      `\uFEFF${JSON.stringify(
        {
          schemaVersion: 1,
          resources: { serverVersion: '1.21.1.0.0.14r', count: 49, items: [] },
          clientRuntime: {
            arcanempVersion: '1.21.1',
            frameworkVersion: '46.1.0',
            archiveUrl: MANIFEST_HOST_URL_B,
            archiveSha256: VALID_SHA_B,
            requiredFiles: [
              { path: 'ArcaneMPLauncher.exe', sha256: 'e'.repeat(64), size: 6684016 },
            ],
          },
        },
        null,
        2,
      )}`,
      'utf8',
    );

    clockMs = Date.parse('2027-01-02T04:00:00.000Z');
    harness = createMockFetchHarness();
    const env = createMockEnv();
    const manifestEngine = createManifestEngine({ serverRoot, overridesDir });
    const arcanempEngine = createArcaneMpEngine({
      serverRoot,
      overridesDir,
      localManifestPath,
      env,
      fetchFn: harness.fetchFn,
      dnsLookupFn: async () => [{ address: '104.21.1.1', family: 4 }],
      nowFn: () => {
        clockMs += 1000;
        return new Date(clockMs);
      },
    });
    const authenticator = createAuthenticator({
      supabaseUrl: env.VICCS_SUPABASE_URL,
      serviceKey: env.VICCS_SUPABASE_SERVICE_KEY,
      fetchImpl: harness.fetchFn,
    });

    server = createDashboardServer({
      engine: manifestEngine,
      arcanempEngine,
      authenticator,
      distDir: path.join(tmpRoot, 'no-dist'),
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('valida SemVer, SHA-256, URL e requiredFiles (traversal e path absoluto)', () => {
    const valid = validateClientRuntimeInput({
      arcanempVersion: '1.21.1',
      frameworkVersion: '46.1.0-rc.1',
      archiveUrl: MANIFEST_HOST_URL_B,
      archiveSha256: VALID_SHA_B.toUpperCase(),
      requiredFiles: ['ArcaneMPLauncher.exe', 'files/paks/RemoteAvatar_P.pak'],
    });
    assert.equal(valid.archiveSha256, VALID_SHA_B);
    assert.deepEqual(valid.requiredFiles, ['ArcaneMPLauncher.exe', 'files/paks/RemoteAvatar_P.pak']);

    assert.throws(
      () => validateClientRuntimeInput({ ...valid, arcanempVersion: 'v1.21' }),
      /arcanempVersion inválido/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, frameworkVersion: 'not-semver' }),
      /frameworkVersion inválido/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, archiveSha256: 'abc123' }),
      /64 caracteres/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, archiveUrl: 'javascript:alert(1)' }),
      /https:\/\//,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, archiveUrl: 'http://user:pass@45.146.81.41/a.zip' }),
      /credenciais/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, requiredFiles: ['../secret.json'] }),
      /traversal/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, requiredFiles: ['/etc/passwd'] }),
      /absoluto/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, requiredFiles: ['C:\\Windows\\System32\\cmd.exe'] }),
      /absoluto/,
    );
    assert.throws(
      () => validateClientRuntimeInput({ ...valid, requiredFiles: ['   '] }),
      /1 e 260 caracteres/,
    );

    assert.equal(sanitizeArchiveFileName('arcanemp-client-1.21.1.zip'), 'arcanemp-client-1.21.1.zip');
    assert.throws(() => sanitizeArchiveFileName('evil.exe'), /Apenas arquivos \.zip/);
    assert.throws(() => sanitizeArchiveFileName('../arcanemp.zip'), /caminhos/);
  });

  it('aplica RBAC: 401 sem token, 403 mod em escrita/verify, 403 admin em PUT/upload/undo', async () => {
    const unauthRoutes = [
      { method: 'GET', url: '/api/arcanemp' },
      { method: 'POST', url: '/api/arcanemp/upload-url' },
      { method: 'POST', url: '/api/arcanemp/verify-url' },
      { method: 'PUT', url: '/api/arcanemp' },
      { method: 'POST', url: '/api/arcanemp/history/fake/undo' },
    ];
    for (const r of unauthRoutes) {
      const res = await fetch(`${baseUrl}${r.url}`, { method: r.method });
      assert.equal(res.status, 401, `${r.method} ${r.url} deveria exigir auth`);
    }

    // mod: pode ler GET /api/arcanemp, bloqueado em verify/upload/PUT/undo
    const modGet = await fetch(`${baseUrl}/api/arcanemp`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(modGet.status, 200);

    const modVerify = await fetch(`${baseUrl}/api/arcanemp/verify-url`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-mod', 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: MANIFEST_HOST_URL_B }),
    });
    assert.equal(modVerify.status, 403);

    for (const token of ['jwt-mod', 'jwt-admin']) {
      const up = await fetch(`${baseUrl}/api/arcanemp/upload-url`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: 'arcanemp-client-1.21.1.zip', sizeBytes: 1000 }),
      });
      assert.equal(up.status, 403, `upload-url deveria bloquear ${token}`);

      const put = await fetch(`${baseUrl}/api/arcanemp`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          arcanempVersion: '1.21.1',
          frameworkVersion: '46.1.0',
          archiveUrl: MANIFEST_HOST_URL_B,
          archiveSha256: VALID_SHA_B,
          requiredFiles: ['ArcaneMPLauncher.exe'],
        }),
      });
      assert.equal(put.status, 403, `PUT /api/arcanemp deveria bloquear ${token}`);

      const undo = await fetch(`${baseUrl}/api/arcanemp/history/fake-id/undo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(undo.status, 403, `undo deveria bloquear ${token}`);
    }

    // admin PODE chamar verify-url
    const adminVerify = await fetch(`${baseUrl}/api/arcanemp/verify-url`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: MANIFEST_HOST_URL_B, expectedSha256: VALID_SHA_B }),
    });
    assert.equal(adminVerify.status, 200);
    const verifyData = await adminVerify.json();
    assert.equal(verifyData.ok, true);
    assert.equal(verifyData.status, 200);
  });

  it('nunca vaza segredos de server.json em GET /api/arcanemp e detecta divergência local vs remoto', async () => {
    const res = await fetch(`${baseUrl}/api/arcanemp`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(res.status, 200);
    const rawText = await res.text();

    assert.equal(rawText.includes(SECRET_TOKEN), false);
    assert.equal(rawText.includes(SECRET_PASSWORD), false);
    assert.equal(rawText.includes(SECRET_PACKAGE), false);
    assert.equal(rawText.includes(SECRET_DOWNLOAD_URL), false);
    assert.equal(rawText.includes('service-role-secret-never-exposed'), false);

    const data = JSON.parse(rawText);
    assert.equal(data.versionMismatch, true);
    assert.equal(data.localStatus.serverVersion, '1.21.1.0.0.14r');
    assert.equal(data.localStatus.resourceCount, 49);
    assert.equal(data.localStatus.arcanempVersion, '1.21.1');
    assert.deepEqual(data.localStatus.server, {
      found: true,
      name: 'Accio RP Oficial',
      port: 27016,
      modsCount: 3,
    });
  });

  it('bloqueia SSRF para IPs internos arbitrários, hosts não permitidos e redirects maliciosos', async () => {
    const blockedUrls = [
      'http://127.0.0.1:8080/client.zip',
      'http://10.0.0.5/client.zip',
      'http://192.168.1.10/client.zip',
      'http://169.254.169.254/latest/meta-data/',
      'https://evil.example.com/arcanemp-client-1.21.1.zip',
    ];

    for (const targetUrl of blockedUrls) {
      const res = await fetch(`${baseUrl}/api/arcanemp/verify-url`, {
        method: 'POST',
        headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      assert.equal(res.status, 403, `Deveria bloquear SSRF para ${targetUrl}`);
      const data = await res.json();
      assert.equal(data.code, 'SSRF_HOST_BLOCKED');
    }

    // Redirect de host permitido para metadata IP deve ser bloqueado!
    harness.setRedirectTarget('http://169.254.169.254/latest/meta-data/');
    const redirRes = await fetch(`${baseUrl}/api/arcanemp/verify-url`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: MANIFEST_HOST_URL_B }),
    });
    assert.equal(redirRes.status, 403);
    const redirData = await redirRes.json();
    assert.equal(redirData.code, 'SSRF_HOST_BLOCKED');
  });

  it('valida upload .zip (magic bytes PK\\x03\\x04 + SHA-256 no servidor) e signed URL', async () => {
    // Magic bytes inválidos
    const badRes = await fetch(`${baseUrl}/api/arcanemp/upload-url`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-super',
        'Content-Type': 'application/zip',
        'X-Archive-Filename': 'arcanemp-client-1.21.1.zip',
      },
      body: Buffer.from('NOT_A_ZIP_FILE_1234'),
    });
    assert.equal(badRes.status, 400);
    const badData = await badRes.json();
    assert.equal(badData.code, 'INVALID_ZIP_MAGIC');

    // Extensão inválida
    const badExtRes = await fetch(`${baseUrl}/api/arcanemp/upload-url`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-super',
        'Content-Type': 'application/octet-stream',
        'X-Archive-Filename': 'arcanemp-client-1.21.1.exe',
      },
      body: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]),
    });
    assert.equal(badExtRes.status, 400);

    // .zip válido com PK\x03\x04
    const fakeZip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('payload-arcanemp-1.21.1')]);
    const expectedSha = crypto.createHash('sha256').update(fakeZip).digest('hex');
    const okRes = await fetch(`${baseUrl}/api/arcanemp/upload-url`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer jwt-super',
        'Content-Type': 'application/zip',
        'X-Archive-Filename': 'arcanemp-client-1.21.1.zip',
      },
      body: fakeZip,
    });
    assert.equal(okRes.status, 201);
    const okData = await okRes.json();
    assert.equal(okData.mode, 'staging');
    assert.equal(okData.archiveSha256, expectedSha);
    assert.equal(okData.suggestedVersion, '1.21.1');
    assert.ok(fs.existsSync(path.join(overridesDir, okData.stagingPath)));

    // Signed URL quando enviado JSON sem base64
    const signRes = await fetch(`${baseUrl}/api/arcanemp/upload-url`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'arcanemp-client-1.21.1.zip',
        contentType: 'application/zip',
        sizeBytes: 363806157,
      }),
    });
    assert.equal(signRes.status, 200);
    const signData = await signRes.json();
    assert.equal(signData.mode, 'supabase_signed');
    assert.equal(signData.bucket, LAUNCHER_BUCKET);
    assert.match(signData.publicUrl, /^https:\/\/mock\.supabase\.co\/storage\/v1\/object\/public\/launcher-updates\/arcanemp\//);
  });

  it('publica somente clientRuntime, preserva demais chaves, valida concorrência otimista, grava sem BOM e suporta undo', async () => {
    const initialRow = harness.getRowState();
    const initialValue = initialRow.value;

    // Concorrência otimista: expectedUpdatedAt obsoleto -> 409
    const conflictRes = await fetch(`${baseUrl}/api/arcanemp`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        arcanempVersion: '1.21.1',
        frameworkVersion: '46.1.0',
        archiveUrl: MANIFEST_HOST_URL_B,
        archiveSha256: VALID_SHA_B,
        requiredFiles: ['ArcaneMPLauncher.exe'],
        expectedUpdatedAt: '1999-01-01T00:00:00.000Z',
      }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictData = await conflictRes.json();
    assert.equal(conflictData.code, 'MANIFEST_CONFLICT');

    // Publicação válida com syncLocalManifest=true
    const putRes = await fetch(`${baseUrl}/api/arcanemp`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        arcanempVersion: '1.21.1',
        frameworkVersion: '46.1.0',
        archiveUrl: MANIFEST_HOST_URL_B,
        archiveSha256: VALID_SHA_B,
        requiredFiles: ['ArcaneMPLauncher.exe', 'ArcaneMPClient.dll'],
        expectedUpdatedAt: initialRow.updated_at,
        reason: 'Virada 1.21.1',
        syncLocalManifest: true,
      }),
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();
    assert.equal(putData.clientRuntime.arcanempVersion, '1.21.1');
    assert.equal(putData.localSynced, true);

    // Manifesto local sincronizado DEVE ser UTF-8 sem BOM
    const rawLocalBytes = fs.readFileSync(localManifestPath);
    assert.notDeepEqual(
      [rawLocalBytes[0], rawLocalBytes[1], rawLocalBytes[2]],
      [0xef, 0xbb, 0xbf],
      'launcher/manifest.json não pode conter BOM',
    );

    // Preservação estrita no Supabase
    const afterPublish = harness.getRowState().value;
    assert.deepEqual(afterPublish.launcher, initialValue.launcher);
    assert.deepEqual(afterPublish.resources, initialValue.resources);
    assert.deepEqual(afterPublish.customPaks, initialValue.customPaks);
    assert.deepEqual(afterPublish.curseforgeMods, initialValue.curseforgeMods);
    assert.deepEqual(afterPublish.servers, initialValue.servers);
    assert.equal(afterPublish.schemaVersion, initialValue.schemaVersion);

    // Simula alteração paralela de resources antes do undo
    const newerResources = [{ name: 'viccs-core', sha256: 'f'.repeat(64) }];
    harness.mutateExternalResources(newerResources);

    // Undo com expectedUpdatedAt antigo -> 409
    const undoConflictRes = await fetch(`${baseUrl}/api/arcanemp/history/${putData.historyEntry.id}/undo`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedUpdatedAt: putData.updatedAt }),
    });
    assert.equal(undoConflictRes.status, 409);

    // Undo com expectedUpdatedAt atual -> 200 e preserva newerResources
    const undoRes = await fetch(`${baseUrl}/api/arcanemp/history/${putData.historyEntry.id}/undo`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedUpdatedAt: '2027-01-01T12:00:00.000Z', reason: 'Rollback teste' }),
    });
    assert.equal(undoRes.status, 200);
    const undoData = await undoRes.json();
    assert.equal(undoData.clientRuntime.arcanempVersion, '1.21.0');
    assert.equal(undoData.historyEntry.action, 'undo');

    const afterUndo = harness.getRowState().value;
    assert.deepEqual(afterUndo.resources, newerResources);
    assert.deepEqual(afterUndo.launcher, initialValue.launcher);
    assert.deepEqual(afterUndo.customPaks, initialValue.customPaks);
    assert.deepEqual(afterUndo.curseforgeMods, initialValue.curseforgeMods);
  });

  it('funciona em fallback offline/read-only quando Supabase não está configurado e mantém cap 50 no histórico', async () => {
    const offlineDir = makeTempDir('accio-arcanemp-offline-');
    try {
      const offlineEngine = createArcaneMpEngine({
        serverRoot,
        overridesDir: offlineDir,
        localManifestPath,
        env: {},
      });
      const status = await offlineEngine.getArcaneMpStatus();
      assert.equal(status.supabaseConfigured, false);
      assert.equal(status.readOnly, true);
      assert.equal(status.mode, 'offline_readonly');
      assert.equal(status.localStatus.serverVersion, '1.21.1.0.0.14r');
      await assert.rejects(
        () => offlineEngine.publishClientRuntime({}),
        (err) => err.status === 503 && err.code === 'SUPABASE_NOT_CONFIGURED',
      );

      // Testa cap 50 do histórico local
      const capDir = makeTempDir('accio-arcanemp-cap-');
      try {
        const capHarness = createMockFetchHarness();
        let capClock = Date.parse('2027-01-03T00:00:00.000Z');
        const capEngine = createArcaneMpEngine({
          serverRoot,
          overridesDir: capDir,
          localManifestPath,
          env: createMockEnv(),
          fetchFn: capHarness.fetchFn,
          nowFn: () => {
            capClock += 1000;
            return new Date(capClock);
          },
        });
        for (let i = 0; i < ARCANEMP_HISTORY_CAP + 5; i += 1) {
          await capEngine.publishClientRuntime({
            arcanempVersion: `1.21.${i}`,
            frameworkVersion: '46.1.0',
            archiveUrl: MANIFEST_HOST_URL_B,
            archiveSha256: VALID_SHA_B,
            requiredFiles: ['ArcaneMPLauncher.exe'],
          });
        }
        const files = fs
          .readdirSync(path.join(capDir, ARCANEMP_HISTORY_REL_DIR))
          .filter((f) => f.endsWith('.json'));
        assert.equal(files.length, ARCANEMP_HISTORY_CAP);
      } finally {
        fs.rmSync(capDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(offlineDir, { recursive: true, force: true });
    }
  });

  it('ArcaneMPSection.tsx não utiliza backdrop-filter / backdrop-blur', () => {
    const uiPath = fileURLToPath(new URL('../src/components/ArcaneMPSection.tsx', import.meta.url));
    const uiSource = fs.readFileSync(uiPath, 'utf8');
    assert.equal(/backdrop-filter|backdrop-blur/i.test(uiSource), false);
  });
});
