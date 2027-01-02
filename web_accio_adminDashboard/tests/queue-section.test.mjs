import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';
import {
  DEFAULT_QUEUE_CONFIG,
  QUEUE_HISTORY_FILENAME,
  QUEUE_HISTORY_MAX_ITEMS,
  QUEUE_OVERRIDE_FILENAME,
  createQueueEngine,
} from '../server/queueEngine.mjs';

function makeTempDir(prefix = 'accio-queue-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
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

describe('queueEngine — unitários', () => {
  it('retorna defaults quando viccs-loading-queue.json não existe', () => {
    const tmp = makeTempDir();
    try {
      const engine = createQueueEngine({ overridesDir: tmp });
      const res = engine.getConfig();
      assert.equal(res.overrideExists, false);
      assert.equal(res.overrideFile, QUEUE_OVERRIDE_FILENAME);
      assert.equal(res.hotReloadSeconds, 5);
      assert.equal(res.config.enabled, DEFAULT_QUEUE_CONFIG.enabled);
      assert.equal(res.config.minLoadScreenMs, 8000);
      assert.equal(res.config.entryIntervalMs, 1500);
      assert.equal(res.config.maxWaitMs, 45000);
      assert.deepEqual(
        res.config.roles.map((r) => r.id),
        ['founder', 'staff', 'vip', 'default'],
      );
      assert.deepEqual(res.config.assignments, []);
      assert.deepEqual(res.history, []);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('valida limites estritos de configuração, cargos e atribuições', () => {
    const tmp = makeTempDir();
    try {
      const engine = createQueueEngine({ overridesDir: tmp });
      const actor = { discordId: '2002', username: 'AdminTester', role: 'admin' };

      // Timings fora do range / não-inteiros
      assert.throws(() => engine.updateConfig({ minLoadScreenMs: -1 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ minLoadScreenMs: 30001 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ minLoadScreenMs: 12.5 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ entryIntervalMs: 199 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ entryIntervalMs: 15001 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ maxWaitMs: 4999 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ maxWaitMs: 180001 }, actor), (e) => e.status === 400);
      assert.throws(() => engine.updateConfig({ enabled: 'yes' }, actor), (e) => e.status === 400);

      // Cargos inválidos
      assert.throws(
        () => engine.createRole({ id: 'bad id!', name: 'Teste', priority: 10, color: '#AABBCC' }, actor),
        (e) => e.code === 'INVALID_ROLE_ID',
      );
      assert.throws(
        () => engine.createRole({ id: 'a'.repeat(33), name: 'Teste', priority: 10, color: '#AABBCC' }, actor),
        (e) => e.code === 'INVALID_ROLE_ID',
      );
      assert.throws(
        () => engine.createRole({ id: 'xss', name: '<b>Hack</b>', priority: 10, color: '#AABBCC' }, actor),
        (e) => e.code === 'INVALID_ROLE_NAME',
      );
      assert.throws(
        () => engine.createRole({ id: 'prio', name: 'Prio', priority: 1001, color: '#AABBCC' }, actor),
        (e) => e.status === 400,
      );
      assert.throws(
        () => engine.createRole({ id: 'cor', name: 'Cor', priority: 10, color: 'red' }, actor),
        (e) => e.code === 'INVALID_ROLE_COLOR',
      );
      assert.throws(
        () => engine.createRole({ id: 'vip', name: 'Duplicado', priority: 50, color: '#112233' }, actor),
        (e) => e.status === 409,
      );
      assert.throws(
        () => engine.deleteRole('default', actor),
        (e) => e.code === 'CANNOT_DELETE_DEFAULT_ROLE',
      );

      // Atribuições inválidas
      assert.throws(
        () => engine.upsertAssignment({ playerKey: '<script>', roleId: 'vip' }, actor),
        (e) => e.code === 'INVALID_PLAYER_KEY',
      );
      assert.throws(
        () => engine.upsertAssignment({ playerKey: 'k'.repeat(81), roleId: 'vip' }, actor),
        (e) => e.code === 'INVALID_PLAYER_KEY',
      );
      assert.throws(
        () => engine.upsertAssignment({ playerKey: '123456', roleId: 'nao_existe' }, actor),
        (e) => e.code === 'ROLE_NOT_FOUND',
      );
      assert.throws(
        () => engine.upsertAssignment({ playerKey: '123456', label: '<i>x</i>', roleId: 'vip' }, actor),
        (e) => e.code === 'INVALID_LABEL',
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('CRUD de cargos, upsert case-insensitive, reatribuição ao excluir, histórico (max 50) e undo', () => {
    const tmp = makeTempDir();
    try {
      const engine = createQueueEngine({ overridesDir: tmp });
      const actor = { discordId: '2002', username: 'AdminTester', role: 'admin' };

      // Create role sorted DESC
      const created = engine.createRole(
        { id: 'patrono', name: 'Patrono', priority: 90, color: '#aabbcc', enabled: true },
        actor,
      );
      assert.equal(created.role.color, '#AABBCC');
      assert.deepEqual(
        created.config.roles.map((r) => r.id),
        ['founder', 'patrono', 'staff', 'vip', 'default'],
      );

      // Upsert assignment + case-insensitive update
      const assign1 = engine.upsertAssignment(
        { playerKey: 'HarryPotter', label: 'Grifinória', roleId: 'patrono' },
        actor,
      );
      assert.equal(assign1.updatedExisting, false);
      const assign2 = engine.upsertAssignment(
        { playerKey: 'harrypotter', label: 'Eleito', roleId: 'staff' },
        actor,
      );
      assert.equal(assign2.updatedExisting, true);
      assert.equal(assign2.config.assignments.length, 1);
      assert.equal(assign2.config.assignments[0].roleId, 'staff');
      assert.equal(assign2.config.assignments[0].label, 'Eleito');

      // Deleting role with assignments reassigns them to default
      engine.upsertAssignment({ playerKey: '99887766', label: 'Apoiador', roleId: 'patrono' }, actor);
      const delRole = engine.deleteRole('patrono', actor);
      assert.equal(delRole.reassignedCount, 1);
      const reassigned = delRole.config.assignments.find((a) => a.playerKey === '99887766');
      assert.equal(reassigned?.roleId, 'default');

      // Undo role deletion restores patrono and its assignment
      const undone = engine.undoHistory(delRole.historyEntry.id, actor);
      assert.ok(undone.config.roles.some((r) => r.id === 'patrono'));
      const restoredAssign = undone.config.assignments.find((a) => a.playerKey === '99887766');
      assert.equal(restoredAssign?.roleId, 'patrono');

      // History caps at 50 items and writes atomically to .history/queue-history.json
      for (let i = 0; i < 60; i += 1) {
        engine.updateConfig({ minLoadScreenMs: 1000 + i * 100 }, actor);
      }
      const histFile = path.join(tmp, '.history', QUEUE_HISTORY_FILENAME);
      assert.equal(fs.existsSync(histFile), true);
      const hist = engine.listHistory(100);
      assert.equal(hist.length, QUEUE_HISTORY_MAX_ITEMS);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('API HTTP — /api/queue/*', () => {
  let tmp;
  let server;
  let baseUrl;
  let auditEvents;

  before(async () => {
    tmp = makeTempDir('accio-queue-http-');
    auditEvents = [];
    const serverRoot = path.join(tmp, 'server');
    const overridesDir = path.join(tmp, 'overrides');
    fs.mkdirSync(path.join(serverRoot, 'resources'), { recursive: true });
    fs.mkdirSync(overridesDir, { recursive: true });

    const engine = createManifestEngine({ serverRoot, overridesDir });
    const queueEngine = createQueueEngine({ overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.co',
      serviceKey: 'mock-service-key',
      fetchImpl: createMockSupabaseFetch(),
    });

    server = createDashboardServer({
      engine,
      queueEngine,
      authenticator,
      auditWebhookUrl: 'https://discord.com/api/webhooks/123/abc',
      webhookFetchImpl: async (_url, init) => {
        auditEvents.push(JSON.parse(init.body));
        return new Response(null, { status: 204 });
      },
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('aplica RBAC (401 sem token, 403 mod em escrita, 200 mod em leitura)', async () => {
    const rAnon = await fetch(`${baseUrl}/api/queue/config`);
    assert.equal(rAnon.status, 401);

    const rPlayer = await fetch(`${baseUrl}/api/queue/config`, {
      headers: { Authorization: 'Bearer jwt-player' },
    });
    assert.equal(rPlayer.status, 403);

    const rModRead = await fetch(`${baseUrl}/api/queue/config`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(rModRead.status, 200);
    const modJson = await rModRead.json();
    assert.equal(modJson.config.minLoadScreenMs, 8000);

    const rModHist = await fetch(`${baseUrl}/api/queue/history`, {
      headers: { Authorization: 'Bearer jwt-mod' },
    });
    assert.equal(rModHist.status, 200);

    const rModWrite = await fetch(`${baseUrl}/api/queue/config`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer jwt-mod',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ minLoadScreenMs: 5000 }),
    });
    assert.equal(rModWrite.status, 403);
  });

  it('executa fluxo completo config + roles + assignments + history + undo e dispara webhooks de auditoria', async () => {
    const headers = {
      Authorization: 'Bearer jwt-admin',
      'Content-Type': 'application/json',
    };

    // PUT /api/queue/config
    const rCfg = await fetch(`${baseUrl}/api/queue/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        enabled: true,
        minLoadScreenMs: 9500,
        entryIntervalMs: 2000,
        maxWaitMs: 60000,
      }),
    });
    assert.equal(rCfg.status, 200);
    const cfgData = await rCfg.json();
    assert.equal(cfgData.config.minLoadScreenMs, 9500);

    // POST /api/queue/roles
    const rRoleCreate = await fetch(`${baseUrl}/api/queue/roles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'streamer',
        name: 'Streamer',
        priority: 70,
        color: '#22AAFF',
        enabled: true,
      }),
    });
    assert.equal(rRoleCreate.status, 201);

    // PUT /api/queue/roles/:id
    const rRoleUpdate = await fetch(`${baseUrl}/api/queue/roles/streamer`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ name: 'Criador', priority: 75 }),
    });
    assert.equal(rRoleUpdate.status, 200);
    assert.equal((await rRoleUpdate.json()).role.name, 'Criador');

    // POST /api/queue/assignments (create + update)
    const rAssign1 = await fetch(`${baseUrl}/api/queue/assignments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        playerKey: '555111222',
        label: 'Bruxo Criador',
        roleId: 'streamer',
      }),
    });
    assert.equal(rAssign1.status, 201);

    const rAssign2 = await fetch(`${baseUrl}/api/queue/assignments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        playerKey: '555111222',
        label: 'Bruxo VIP',
        roleId: 'vip',
      }),
    });
    assert.equal(rAssign2.status, 200);
    assert.equal((await rAssign2.json()).updatedExisting, true);

    // DELETE /api/queue/assignments/:playerKey
    const rAssignDel = await fetch(`${baseUrl}/api/queue/assignments/555111222`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(rAssignDel.status, 200);

    // DELETE /api/queue/roles/default blocked
    const rDelDefault = await fetch(`${baseUrl}/api/queue/roles/default`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(rDelDefault.status, 400);

    // DELETE /api/queue/roles/streamer
    const rDelRole = await fetch(`${baseUrl}/api/queue/roles/streamer`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(rDelRole.status, 200);

    // GET /api/queue/history & POST /api/queue/history/:id/undo
    const rHist = await fetch(`${baseUrl}/api/queue/history`, { headers });
    assert.equal(rHist.status, 200);
    const { history } = await rHist.json();
    assert.ok(history.length >= 6);

    const latestId = history[0].id;
    const rUndo = await fetch(`${baseUrl}/api/queue/history/${encodeURIComponent(latestId)}/undo`, {
      method: 'POST',
      headers,
    });
    assert.equal(rUndo.status, 200);
    const undone = await rUndo.json();
    assert.ok(undone.config.roles.some((r) => r.id === 'streamer'));

    // Aguarda flush assíncrono dos webhooks de auditoria
    await new Promise((r) => setTimeout(r, 30));
    const titles = auditEvents.map((e) => e.embeds?.[0]?.title || '');
    for (const expected of [
      'Auditoria: queue.config.update',
      'Auditoria: queue.role.create',
      'Auditoria: queue.role.update',
      'Auditoria: queue.assignment.upsert',
      'Auditoria: queue.assignment.delete',
      'Auditoria: queue.role.delete',
      'Auditoria: queue.undo',
    ]) {
      assert.ok(titles.includes(expected), `Audit webhook ausente: ${expected}`);
    }
  });
});
