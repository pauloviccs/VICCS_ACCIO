import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { DENIED_FILENAMES, createManifestEngine, isDeniedFile } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-admin-test-') {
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

describe('web_accio_adminDashboard — Manifest Sync, Overrides, Denylist & RBAC', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let server;
  let baseUrl;

  const resourceDir = () => path.join(serverRoot, 'resources', 'viccs-testmod', 'config');

  const writeSampleResource = ({ defaultData, manifest }) => {
    writeJson(path.join(resourceDir(), 'default.json'), defaultData);
    writeJson(path.join(resourceDir(), 'balance.manifest.json'), manifest);
  };

  const baseDefault = () => ({
    global: {
      manaMultiplier: 1.0,
      debugEnabled: false,
      mode: 'balanced',
      dangerousRate: 1,
    },
    spells: {
      Lumos: { manaCost: 3, damage: 0 },
      Incendio: { manaCost: 14, damage: 32 },
    },
  });

  const baseManifest = () => ({
    $schema: 'viccs-balance-manifest',
    $version: '1.0.0',
    resource: 'viccs-testmod',
    label: 'Teste Balance',
    category: 'Combate',
    requiresRestart: true,
    defaultFile: 'default.json',
    fields: [
      {
        path: 'global.manaMultiplier',
        label: 'Multiplicador de Mana',
        type: 'number',
        min: 0.5,
        max: 3.0,
        step: 0.25,
        unit: 'x',
      },
      {
        path: 'global.debugEnabled',
        label: 'Modo Debug',
        type: 'boolean',
      },
      {
        path: 'global.mode',
        label: 'Perfil',
        type: 'enum',
        options: ['relaxed', 'balanced', 'hardcore'],
      },
      {
        path: 'global.dangerousRate',
        label: 'Taxa Crítica',
        type: 'integer',
        min: 1,
        max: 5,
        step: 1,
        critical: true,
      },
    ],
    collections: [
      {
        path: 'spells',
        label: 'Feitiços',
        kind: 'map',
        itemFields: [
          { key: 'manaCost', label: 'Mana', type: 'number', min: 0, max: 100, step: 1, unit: 'MP' },
          { key: 'damage', label: 'Dano', type: 'number', min: 0, max: 200, step: 1 },
        ],
      },
    ],
  });

  async function api(urlPath, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  before(async () => {
    tmpRoot = makeTempDir();
    serverRoot = path.join(tmpRoot, 'server');
    overridesDir = path.join(tmpRoot, 'overrides');

    writeSampleResource({ defaultData: baseDefault(), manifest: baseManifest() });

    // Create a secret resource trying to use a denylisted defaultFile (must be ignored!)
    const badDir = path.join(serverRoot, 'resources', 'viccs-sneaky', 'config');
    writeJson(path.join(badDir, 'viccs-core.json'), { secret: 'nope' });
    writeJson(path.join(badDir, 'balance.manifest.json'), {
      $schema: 'viccs-balance-manifest',
      resource: 'viccs-sneaky',
      label: 'Sneaky',
      defaultFile: 'viccs-core.json',
      fields: [{ path: 'secret', label: 'Secret', type: 'string' }],
    });

    const engine = createManifestEngine({ serverRoot, overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-service-key',
      fetchImpl: createMockSupabaseFetch(),
    });
    server = createDashboardServer({ engine, authenticator, distDir: path.join(tmpRoot, 'no-dist') });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. Auth & RBAC: recusa sem JWT (401), jogador sem role (403) e mod em escrita (403)', async () => {
    const noJwt = await api('/api/resources');
    assert.equal(noJwt.status, 401);

    const badJwt = await api('/api/resources', { token: 'invalid-jwt' });
    assert.equal(badJwt.status, 401);

    const player = await api('/api/resources', { token: 'jwt-player' });
    assert.equal(player.status, 403);

    const modRead = await api('/api/resources', { token: 'jwt-mod' });
    assert.equal(modRead.status, 200);

    const modWrite = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-mod',
      body: { path: 'global.manaMultiplier', value: 1.5, reason: 'tentativa mod' },
    });
    assert.equal(modWrite.status, 403);

    const modHistory = await api('/api/resources/viccs-testmod/history', { token: 'jwt-mod' });
    assert.equal(modHistory.status, 200);
  });

  it('2. Descoberta dinâmica: parâmetro novo no manifesto e coleções aparecem na API', async () => {
    const listRes = await api('/api/resources', { token: 'jwt-admin' });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.resources.length, 1);
    assert.equal(listRes.data.resources[0].resource, 'viccs-testmod');

    const detail = await api('/api/resources/viccs-testmod', { token: 'jwt-admin' });
    assert.equal(detail.status, 200);
    assert.ok(detail.data.resource.fields.some((f) => f.path === 'global.manaMultiplier'));
    assert.equal(detail.data.resource.collections[0].count, 2);
    const allPaths = detail.data.resource.collections[0].items.flatMap((i) => i.fields.map((f) => f.path));
    assert.ok(allPaths.includes('spells.Lumos.manaCost'));
    assert.ok(allPaths.includes('spells.Incendio.damage'));
  });

  it('3. Denylist: bloqueia arquivos sensíveis e ignora manifestos apontando para segredos', async () => {
    for (const file of DENIED_FILENAMES) {
      assert.equal(isDeniedFile(file), true, `Esperava ${file} bloqueado`);
      assert.equal(isDeniedFile(`config/${file}`), true);
    }
    assert.equal(isDeniedFile('../hmp-mysql.json'), true);

    const listRes = await api('/api/resources', { token: 'jwt-admin' });
    assert.equal(listRes.data.resources.some((r) => r.resource === 'viccs-sneaky'), false);

    const denyRes = await api('/api/resources/hmp-mysql', { token: 'jwt-admin' });
    assert.equal(denyRes.status, 403);

    const denyFiles = await api('/api/files?path=viccs-core.json', { token: 'jwt-admin' });
    assert.equal(denyFiles.status, 403);
  });

  it('4. Validação de limites e RBAC critical: rejeita 400 fora dos limites e 403 para admin em critical', async () => {
    const tooHigh = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', value: 9.0 },
    });
    assert.equal(tooHigh.status, 400);

    const flexibleStep = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', value: 1.1 },
    });
    assert.equal(flexibleStep.status, 200);
    assert.equal(
      flexibleStep.data.resource.fields.find((f) => f.path === 'global.manaMultiplier').effectiveValue,
      1.1,
    );
    // Restaura para default para manter o estado limpo para o teste 5
    await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', reset: true },
    });

    const badType = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.debugEnabled', value: 'yes' },
    });
    assert.equal(badType.status, 400);

    const badEnum = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.mode', value: 'godmode' },
    });
    assert.equal(badEnum.status, 400);

    const adminCritical = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.dangerousRate', value: 3 },
    });
    assert.equal(adminCritical.status, 403);

    const superCritical = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-super',
      body: { path: 'global.dangerousRate', value: 3, reason: 'ajuste fundador' },
    });
    assert.equal(superCritical.status, 200);
    assert.equal(
      superCritical.data.resource.fields.find((f) => f.path === 'global.dangerousRate').effectiveValue,
      3,
    );
  });

  it('5. Escrita atômica + histórico + desfazer (undo)', async () => {
    const save = await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', value: 1.75, reason: 'Evento XP/Mana' },
    });
    assert.equal(save.status, 200);
    assert.equal(save.data.historyEntry.actor.discordId, '2002');
    assert.equal(save.data.historyEntry.actor.role, 'admin');
    assert.equal(save.data.historyEntry.reason, 'Evento XP/Mana');
    assert.equal(save.data.historyEntry.diff.to, 1.75);

    // Garante que não sobrou arquivo .tmp no diretório de overrides
    const filesInOverrides = fs.readdirSync(overridesDir);
    assert.equal(filesInOverrides.some((f) => f.endsWith('.tmp')), false);
    assert.equal(filesInOverrides.includes('viccs-testmod.json'), true);

    const historyId = save.data.historyEntry.id;
    const undo = await api(`/api/resources/viccs-testmod/history/${historyId}/undo`, {
      method: 'POST',
      token: 'jwt-admin',
      body: { reason: 'Reverter evento' },
    });
    assert.equal(undo.status, 200);
    const manaField = undo.data.resource.fields.find((f) => f.path === 'global.manaMultiplier');
    assert.equal(manaField.status, 'default');
    assert.equal(manaField.effectiveValue, 1.0);

    const histList = await api('/api/resources/viccs-testmod/history', { token: 'jwt-admin' });
    assert.equal(histList.status, 200);
    assert.equal(histList.data.history[0].action, 'undo');
    assert.equal(histList.data.history[0].undoneHistoryId, historyId);
  });

  it('6. Conflito 3 vias: default alterado com override existente gera conflict=true e resolve', async () => {
    // Salva override com defaultSnapshot=1.0
    await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', value: 1.5, reason: 'Ajuste equipe' },
    });

    // Atualiza default.json para 2.0 (simulando novo release do servidor)
    const updatedDefault = baseDefault();
    updatedDefault.global.manaMultiplier = 2.0;
    writeJson(path.join(resourceDir(), 'default.json'), updatedDefault);

    const checkConflict = await api('/api/resources/viccs-testmod', { token: 'jwt-admin' });
    const manaField = checkConflict.data.resource.fields.find((f) => f.path === 'global.manaMultiplier');
    assert.equal(manaField.conflict, true);
    assert.equal(manaField.status, 'conflict');
    assert.equal(manaField.defaultSnapshot, 1.0);
    assert.equal(manaField.defaultValue, 2.0);
    assert.equal(manaField.overrideValue, 1.5);

    // Resolve mantendo ajuste da equipe
    const resolved = await api('/api/resources/viccs-testmod/resolve-conflict', {
      method: 'POST',
      token: 'jwt-admin',
      body: { path: 'global.manaMultiplier', action: 'keep_override' },
    });
    assert.equal(resolved.status, 200);
    const afterKeep = resolved.data.resource.fields.find((f) => f.path === 'global.manaMultiplier');
    assert.equal(afterKeep.conflict, false);
    assert.equal(afterKeep.status, 'override');
    assert.equal(afterKeep.defaultSnapshot, 2.0);
    assert.equal(afterKeep.effectiveValue, 1.5);
  });

  it('7. Órfã + Arquivamento: parâmetro removido do manifesto vira órfã e arquiva em archived/', async () => {
    // Salva override em spells.Lumos.manaCost
    await api('/api/resources/viccs-testmod/overrides', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { path: 'spells.Lumos.manaCost', value: 9, reason: 'nerf lumos' },
    });

    // Remove Lumos do default.json (simulando remoção no manifesto)
    const nextDefault = baseDefault();
    delete nextDefault.spells.Lumos;
    writeJson(path.join(resourceDir(), 'default.json'), nextDefault);

    const checkOrphan = await api('/api/resources/viccs-testmod', { token: 'jwt-admin' });
    assert.equal(checkOrphan.data.resource.stats.orphanCount, 1);
    assert.equal(checkOrphan.data.resource.orphans[0].key, 'spells.Lumos.manaCost');

    // Arquiva explicitamente
    const archived = await api('/api/resources/viccs-testmod/orphans/archive', {
      method: 'POST',
      token: 'jwt-admin',
      body: { key: 'spells.Lumos.manaCost', reason: 'Feitiço movido' },
    });
    assert.equal(archived.status, 200);
    assert.equal(archived.data.resource.stats.orphanCount, 0);
    assert.match(archived.data.archiveFile, /^archived\/viccs-testmod\/.*\.json$/);

    const archivedFullPath = path.join(overridesDir, archived.data.archiveFile);
    assert.equal(fs.existsSync(archivedFullPath), true);
  });
});
