import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { ITEMS_OVERRIDE_FILENAME, createItemsEngine } from '../server/itemsEngine.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-items-test-') {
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

describe('web_accio_adminDashboard — Frente A2: Seção Itens (CRUD, Validação, Cristais, Histórico & RBAC)', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let server;
  let baseUrl;

  const seedItem = {
    id: 'spider_fang',
    label: 'Presa de Aranha',
    description: 'Ingrediente colhido de aracnídeos.',
    category: 'Ingredientes & Outros',
    stage: 'raw',
    tier: 1,
    quality: 'common',
    rarity: 'common',
    kind: 'item',
    icon: 'fw://resources/viccs-ui/ui/assets/hl/spider_fang.png',
    image: 'fw://resources/viccs-ui/ui/assets/hl/spider_fang.png',
    w: 1,
    h: 2,
    rotatable: true,
    weightKg: 0.3,
    maxStack: 999,
    buyPrice: 28,
    sellPrice: 12,
    equipable: false,
    equipSlot: null,
    nativeGearId: null,
    consumable: false,
    effect: null,
    recipeMaterial: true,
    durabilityMax: null,
    repairMaterial: null,
    aliases: ['fang_old'],
    nativePatterns: [],
    owner: 'viccs-ui',
    crystalAllowed: false,
  };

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

    // Seed com um item base
    writeJson(
      path.join(serverRoot, 'resources', 'viccs-items', 'config', 'catalog.default.json'),
      { items: [seedItem] },
    );

    // Recurso de balanceamento mínimo para provar que /api/resources não quebra
    writeJson(path.join(serverRoot, 'resources', 'viccs-sample', 'config', 'default.json'), { rate: 1 });
    writeJson(path.join(serverRoot, 'resources', 'viccs-sample', 'config', 'balance.manifest.json'), {
      $schema: 'viccs-balance-manifest',
      resource: 'viccs-sample',
      label: 'Sample',
      defaultFile: 'default.json',
      fields: [{ path: 'rate', label: 'Rate', type: 'number', min: 0, max: 10 }],
    });

    const engine = createManifestEngine({ serverRoot, overridesDir });
    const itemsEngine = createItemsEngine({ serverRoot, overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-service-key',
      fetchImpl: createMockSupabaseFetch(),
    });
    server = createDashboardServer({
      engine,
      itemsEngine,
      authenticator,
      distDir: path.join(tmpRoot, 'no-dist'),
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. Graceful seed ausente: createItemsEngine funciona sem catalog.default.json', () => {
    const emptyTmp = makeTempDir('accio-items-empty-');
    try {
      const eng = createItemsEngine({
        serverRoot: path.join(emptyTmp, 'server'),
        overridesDir: path.join(emptyTmp, 'overrides'),
      });
      const res = eng.listItems();
      assert.equal(res.seedAvailable, false);
      assert.equal(res.total, 0);
      assert.deepEqual(res.items, []);
    } finally {
      fs.rmSync(emptyTmp, { recursive: true, force: true });
    }
  });

  it('2. RBAC: sem JWT (401), jogador (403), mod só lê, admin cria/edita mas não deleta, super_admin deleta', async () => {
    assert.equal((await api('/api/items')).status, 401);
    assert.equal((await api('/api/items', { token: 'jwt-player' })).status, 403);

    const modRead = await api('/api/items', { token: 'jwt-mod' });
    assert.equal(modRead.status, 200);
    assert.equal(modRead.data.total, 1);

    const modHist = await api('/api/items/history', { token: 'jwt-mod' });
    assert.equal(modHist.status, 200);

    const modCreate = await api('/api/items', {
      method: 'POST',
      token: 'jwt-mod',
      body: { id: 'oak_log', label: 'Tora de Carvalho', category: 'Ingredientes & Outros' },
    });
    assert.equal(modCreate.status, 403);

    const adminCreate = await api('/api/items', {
      method: 'POST',
      token: 'jwt-admin',
      body: {
        id: 'iron_pickaxe_t2',
        label: 'Picareta de Ferro',
        description: 'Ferramenta de coleta intermediária.',
        category: 'Ferramentas',
        stage: 'final',
        tier: 2,
        quality: 'fine',
        rarity: 'uncommon',
        kind: 'tool',
        icon: '/assets/tools/iron_pickaxe.png',
        image: 'ui/assets/tools/iron_pickaxe.png',
        w: 1,
        h: 3,
        rotatable: true,
        weightKg: 2.5,
        maxStack: 1,
        buyPrice: 120,
        sellPrice: 45,
        equipable: true,
        equipSlot: 'main_tool',
        recipeMaterial: false,
        durabilityMax: 80,
        repairMaterial: 'iron_ingot',
        aliases: ['pickaxe_t2'],
        reason: 'Criação de ferramenta base',
      },
    });
    assert.equal(adminCreate.status, 201);
    assert.equal(adminCreate.data.item.owner, 'viccs-items');
    assert.equal(adminCreate.data.item.crystalAllowed, false);

    // Admin não pode deletar
    const adminDelete = await api('/api/items/iron_pickaxe_t2', {
      method: 'DELETE',
      token: 'jwt-admin',
      body: { reason: 'tentativa admin' },
    });
    assert.equal(adminDelete.status, 403);

    // Mod não pode fazer undo
    const histId = adminCreate.data.historyEntry.id;
    const modUndo = await api(`/api/items/history/${histId}/undo`, {
      method: 'POST',
      token: 'jwt-mod',
    });
    assert.equal(modUndo.status, 403);

    // Super admin não pode apagar item base puro sem override
    const deleteBase = await api('/api/items/spider_fang', {
      method: 'DELETE',
      token: 'jwt-super',
      body: { reason: 'tentar apagar base' },
    });
    assert.equal(deleteBase.status, 409);
  });

  it('3. Proibição de Cristais (400 CRYSTALS_FORBIDDEN) e validação estrita de campos', async () => {
    const withCrystalTrue = await api('/api/items', {
      method: 'POST',
      token: 'jwt-admin',
      body: {
        id: 'forbidden_crystal_item',
        label: 'Item Proibido',
        category: 'Ingredientes & Outros',
        crystalAllowed: true,
      },
    });
    assert.equal(withCrystalTrue.status, 400);
    assert.equal(withCrystalTrue.data.code, 'CRYSTALS_FORBIDDEN');

    const withCurrencyCrystals = await api('/api/items/spider_fang', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { buyPrice: 10, currency: 'crystals' },
    });
    assert.equal(withCurrencyCrystals.status, 400);
    assert.equal(withCurrencyCrystals.data.code, 'CRYSTALS_FORBIDDEN');

    // ID inválido
    assert.equal(
      (await api('/api/items', { method: 'POST', token: 'jwt-admin', body: { id: 'Bad ID!', label: 'Teste' } })).status,
      400,
    );
    // HTML no label
    assert.equal(
      (await api('/api/items', { method: 'POST', token: 'jwt-admin', body: { id: 'html_item', label: '<script>alert(1)</script>' } })).status,
      400,
    );
    // Path traversal / javascript: / data:
    for (const badPath of ['../secret.png', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://evil.com/x.png', '/etc/passwd']) {
      const badIcon = await api('/api/items', {
        method: 'POST',
        token: 'jwt-admin',
        body: { id: 'bad_asset_item', label: 'Asset Inválido', icon: badPath },
      });
      assert.equal(badIcon.status, 400, `Esperava rejeição para icon="${badPath}"`);
    }
    // Limites numéricos
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { w: 7 } })).status,
      400,
    );
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { tier: 6 } })).status,
      400,
    );
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { buyPrice: -5 } })).status,
      400,
    );
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { sellPrice: 12.5 } })).status,
      400,
    );
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { weightKg: 1500 } })).status,
      400,
    );
    assert.equal(
      (await api('/api/items/spider_fang', { method: 'PUT', token: 'jwt-admin', body: { maxStack: 20000 } })).status,
      400,
    );
  });

  it('4. CRUD completo, filtros, escrita atômica, histórico, undo e preservação de /api/resources', async () => {
    // Filtros
    const byStage = await api('/api/items?stage=final&tier=2&rarity=uncommon&owner=viccs-items', { token: 'jwt-mod' });
    assert.equal(byStage.status, 200);
    assert.equal(byStage.data.items.length, 1);
    assert.equal(byStage.data.items[0].id, 'iron_pickaxe_t2');

    const bySearchAlias = await api('/api/items?q=fang_old', { token: 'jwt-mod' });
    assert.equal(bySearchAlias.status, 200);
    assert.equal(bySearchAlias.data.items.length, 1);
    assert.equal(bySearchAlias.data.items[0].id, 'spider_fang');

    // Update em item base (cria override preservando owner original)
    const updBase = await api('/api/items/spider_fang', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { buyPrice: 35, sellPrice: 15, reason: 'Balanceamento de presa' },
    });
    assert.equal(updBase.status, 200);
    assert.equal(updBase.data.item.buyPrice, 35);
    assert.equal(updBase.data.item.owner, 'viccs-ui');
    assert.equal(updBase.data.item.source, 'override');
    assert.equal(updBase.data.item.crystalAllowed, false);

    // Verifica arquivo atômico no disco (sem .tmp sobrando)
    const files = fs.readdirSync(overridesDir);
    assert.equal(files.some((f) => f.endsWith('.tmp')), false);
    assert.equal(files.includes(ITEMS_OVERRIDE_FILENAME), true);
    const savedOnDisk = JSON.parse(fs.readFileSync(path.join(overridesDir, ITEMS_OVERRIDE_FILENAME), 'utf8'));
    assert.equal(savedOnDisk.crystalPolicy, 'FORBIDDEN');
    assert.equal(savedOnDisk.items.spider_fang.crystalAllowed, false);
    assert.equal(savedOnDisk.items.iron_pickaxe_t2.crystalAllowed, false);

    // Undo do update em item base restaura 28G
    const undoRes = await api(`/api/items/history/${updBase.data.historyEntry.id}/undo`, {
      method: 'POST',
      token: 'jwt-admin',
      body: { reason: 'Reverter preço' },
    });
    assert.equal(undoRes.status, 200);
    const spiderAfterUndo = await api('/api/items/spider_fang', { token: 'jwt-mod' });
    assert.equal(spiderAfterUndo.status, 200);
    assert.equal(spiderAfterUndo.data.item.buyPrice, 28);
    assert.equal(spiderAfterUndo.data.item.source, 'base');

    // Super admin deleta item custom e depois undo restaura
    const delRes = await api('/api/items/iron_pickaxe_t2', {
      method: 'DELETE',
      token: 'jwt-super',
      body: { reason: 'Teste delete custom' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.mode, 'custom_deleted');
    assert.equal((await api('/api/items/iron_pickaxe_t2', { token: 'jwt-mod' })).status, 404);

    const undoDel = await api(`/api/items/history/${delRes.data.historyEntry.id}/undo`, {
      method: 'POST',
      token: 'jwt-admin',
    });
    assert.equal(undoDel.status, 200);
    assert.equal((await api('/api/items/iron_pickaxe_t2', { token: 'jwt-mod' })).status, 200);

    // /api/resources continua íntegro
    const resourcesRes = await api('/api/resources', { token: 'jwt-mod' });
    assert.equal(resourcesRes.status, 200);
    assert.equal(resourcesRes.data.resources.length, 1);
    assert.equal(resourcesRes.data.resources[0].resource, 'viccs-sample');
  });
});
