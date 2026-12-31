import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import {
  LAUNCHER_BUCKET,
  LAUNCHER_SETTINGS_KEY,
  createLauncherEngine,
  sanitizeInstallerFileName,
  validateInstallerSha256,
  validateInstallerUrl,
} from '../server/launcherEngine.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-launcher-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

const VALID_SHA_A = 'a'.repeat(64);
const VALID_SHA_B = 'b'.repeat(64);
const VALID_URL_A =
  'https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/releases/2026-12-31/Accio_RP_Launcher_0.0.10_x64-setup.exe';
const VALID_URL_B =
  'https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/releases/2026-12-31/Accio_RP_Launcher_0.0.11_x64-setup.exe';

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
      githubRepo: 'viccs/accio-launcher',
      releaseTag: 'launcher-v0.0.10',
      installerUrl: VALID_URL_A,
      installerSha256: VALID_SHA_A,
      releaseNotes: 'Notas iniciais.',
    },
    resources: [{ name: 'viccs-core', sha256: 'c'.repeat(64) }],
    customPaks: [{ file: 'accio_world.pak', size: 1024 }],
    clientRuntime: { arcaneVersion: '1.2.3' },
    curseforgeMods: [{ id: 12345, name: 'TestMod' }],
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
    updated_at: '2026-12-31T20:00:00.000Z',
  };

  const calls = [];

  const fetchFn = async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push({ method: init.method || 'GET', url: parsed.toString(), init });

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

    // Supabase Storage signed upload URL
    if (
      parsed.pathname.startsWith(`/storage/v1/object/upload/sign/${LAUNCHER_BUCKET}/`) &&
      init.method === 'POST'
    ) {
      const suffix = parsed.pathname.slice(`/storage/v1/object/upload/sign/${LAUNCHER_BUCKET}/`.length);
      return new Response(
        JSON.stringify({
          url: `/object/upload/sign/${LAUNCHER_BUCKET}/${suffix}?token=signed-mock-token`,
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

    return new Response('Not Found', { status: 404 });
  };

  return {
    fetchFn,
    calls,
    getRowState: () => structuredClone(rowState),
    mutateExternalResources: (nextResources) => {
      rowState.value.resources = nextResources;
      rowState.updated_at = '2026-12-31T21:30:00.000Z';
    },
  };
}

describe('Frente G — Launcher Upload, Manifesto Atômico, Histórico & RBAC', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let server;
  let baseUrl;
  let harness;

  before(async () => {
    tmpRoot = makeTempDir();
    serverRoot = path.join(tmpRoot, 'server');
    overridesDir = path.join(serverRoot, 'data', 'overrides');
    fs.mkdirSync(path.join(serverRoot, 'resources'), { recursive: true });
    fs.mkdirSync(overridesDir, { recursive: true });

    harness = createMockFetchHarness();
    const env = createMockEnv();
    const manifestEngine = createManifestEngine({ serverRoot, overridesDir });
    const launcherEngine = createLauncherEngine({
      overridesDir,
      env,
      fetchFn: harness.fetchFn,
      nowFn: () => new Date('2026-12-31T21:15:00.000Z'),
    });
    const authenticator = createAuthenticator({
      supabaseUrl: env.VICCS_SUPABASE_URL,
      serviceKey: env.VICCS_SUPABASE_SERVICE_KEY,
      fetchImpl: harness.fetchFn,
    });

    server = createDashboardServer({
      engine: manifestEngine,
      launcherEngine,
      authenticator,
      distDir: path.join(tmpRoot, 'no-dist'),
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('sanitiza nome de arquivo e valida extensões permitidas (.exe, .msi, .zip, .sig)', () => {
    assert.deepEqual(sanitizeInstallerFileName('Accio_RP_Launcher_0.0.10_x64-setup.exe'), {
      safeName: 'Accio_RP_Launcher_0.0.10_x64-setup.exe',
      ext: '.exe',
    });
    assert.deepEqual(sanitizeInstallerFileName('Accio_RP_Launcher_0.0.10_x64-setup.exe.sig'), {
      safeName: 'Accio_RP_Launcher_0.0.10_x64-setup.exe.sig',
      ext: '.sig',
    });
    assert.deepEqual(sanitizeInstallerFileName('My Launcher (v1).zip'), {
      safeName: 'My-Launcher-v1.zip',
      ext: '.zip',
    });
    assert.throws(() => sanitizeInstallerFileName('../evil.exe'), /caminhos/);
    assert.throws(() => sanitizeInstallerFileName('sub/evil.exe'), /caminhos/);
    assert.throws(() => sanitizeInstallerFileName('latest.json'), /latest\.json/);
    assert.throws(() => sanitizeInstallerFileName('script.bat'), /Extensão não permitida/);
  });

  it('valida URL HTTP(S) e SHA-256 (64 chars hex lowercase)', () => {
    assert.equal(validateInstallerUrl(VALID_URL_A), VALID_URL_A);
    assert.throws(() => validateInstallerUrl('javascript:alert(1)'), /https:\/\//);
    assert.throws(() => validateInstallerUrl('ftp://example.com/a.exe'), /https:\/\//);
    assert.equal(validateInstallerSha256(VALID_SHA_A.toUpperCase()), VALID_SHA_A);
    assert.throws(() => validateInstallerSha256('abc123'), /64 caracteres/);
    assert.throws(() => validateInstallerSha256('z'.repeat(64)), /64 caracteres/);
  });

  it('aplica RBAC: mod e admin leem GET /api/launcher mas são bloqueados (403) em escrita', async () => {
    for (const token of ['jwt-mod', 'jwt-admin', 'jwt-super']) {
      const res = await fetch(`${baseUrl}/api/launcher`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200, `GET /api/launcher falhou para ${token}`);
      const data = await res.json();
      assert.equal(data.bucket, LAUNCHER_BUCKET);
      assert.equal(data.launcher.displayVersion, 'v0.0.10.a');
      assert.ok(data.preservedKeys.includes('resources'));
      assert.ok(data.preservedKeys.includes('customPaks'));
      assert.ok(data.preservedKeys.includes('clientRuntime'));
    }

    for (const token of ['jwt-mod', 'jwt-admin']) {
      const signRes = await fetch(`${baseUrl}/api/launcher/upload-url`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'Accio_RP_Launcher_0.0.11_x64-setup.exe',
          contentType: 'application/octet-stream',
          sizeBytes: 9_200_000,
        }),
      });
      assert.equal(signRes.status, 403, `POST upload-url deveria bloquear ${token}`);

      const putRes = await fetch(`${baseUrl}/api/launcher`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          semver: '0.0.11',
          displayVersion: 'v0.0.11.a',
          channel: 'alpha',
          installerUrl: VALID_URL_B,
          installerSha256: VALID_SHA_B,
        }),
      });
      assert.equal(putRes.status, 403, `PUT /api/launcher deveria bloquear ${token}`);

      const undoRes = await fetch(`${baseUrl}/api/launcher/history/fake-id/undo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(undoRes.status, 403, `POST undo deveria bloquear ${token}`);
    }
  });

  it('gera signed upload URL no bucket launcher-updates para super_admin sem expor service key', async () => {
    const res = await fetch(`${baseUrl}/api/launcher/upload-url`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'Accio_RP_Launcher_0.0.11_x64-setup.exe',
        contentType: 'application/vnd.microsoft.portable-executable',
        sizeBytes: 9_437_184,
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.bucket, 'launcher-updates');
    assert.match(body.objectPath, /^releases\/2026-12-31\/\d+-[a-f0-9]+-Accio_RP_Launcher_0\.0\.11_x64-setup\.exe$/);
    assert.match(body.signedUrl, /^https:\/\/mock\.supabase\.co\/storage\/v1\/object\/upload\/sign\/launcher-updates\//);
    assert.match(body.publicUrl, /^https:\/\/mock\.supabase\.co\/storage\/v1\/object\/public\/launcher-updates\//);
    assert.equal(JSON.stringify(body).includes('service-role-secret-never-exposed'), false);
  });

  it('atualiza somente .launcher de forma atômica, preserva resources/customPaks/clientRuntime/curseforgeMods e permite undo', async () => {
    const beforeState = harness.getRowState().value;

    const putRes = await fetch(`${baseUrl}/api/launcher`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        semver: '0.0.11',
        displayVersion: 'v0.0.11.a',
        channel: 'beta',
        releaseTag: 'launcher-v0.0.11',
        installerUrl: VALID_URL_B,
        installerSha256: VALID_SHA_B.toUpperCase(),
        releaseNotes: 'Correção do updater.',
        reason: 'Publicação de teste v0.0.11.a',
      }),
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();

    assert.equal(putData.launcher.semver, '0.0.11');
    assert.equal(putData.launcher.displayVersion, 'v0.0.11.a');
    assert.equal(putData.launcher.channel, 'beta');
    assert.equal(putData.launcher.installerSha256, VALID_SHA_B);
    assert.equal(putData.launcher.githubRepo, 'viccs/accio-launcher');

    const afterState = harness.getRowState().value;
    assert.deepEqual(afterState.resources, beforeState.resources);
    assert.deepEqual(afterState.customPaks, beforeState.customPaks);
    assert.deepEqual(afterState.clientRuntime, beforeState.clientRuntime);
    assert.deepEqual(afterState.curseforgeMods, beforeState.curseforgeMods);
    assert.equal(afterState.schemaVersion, beforeState.schemaVersion);

    // Simula atualização paralela de resources antes do undo para provar que undo preserva resources mais novos!
    const newerResources = [{ name: 'viccs-core', sha256: 'd'.repeat(64) }];
    harness.mutateExternalResources(newerResources);

    const historyId = putData.historyEntry.id;
    const undoRes = await fetch(`${baseUrl}/api/launcher/history/${historyId}/undo`, {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt-super', 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Rollback teste' }),
    });
    assert.equal(undoRes.status, 200);
    const undoData = await undoRes.json();

    assert.equal(undoData.launcher.semver, '0.0.10');
    assert.equal(undoData.launcher.displayVersion, 'v0.0.10.a');
    assert.equal(undoData.launcher.installerSha256, VALID_SHA_A);
    assert.equal(undoData.historyEntry.action, 'undo');
    assert.equal(undoData.historyEntry.undoneHistoryId, historyId);

    const afterUndoState = harness.getRowState().value;
    assert.deepEqual(afterUndoState.resources, newerResources);
    assert.deepEqual(afterUndoState.customPaks, beforeState.customPaks);
    assert.deepEqual(afterUndoState.clientRuntime, beforeState.clientRuntime);
    assert.deepEqual(afterUndoState.curseforgeMods, beforeState.curseforgeMods);
    assert.equal(afterUndoState.schemaVersion, beforeState.schemaVersion);
  });
});
