import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createAuthenticator } from '../server/auth.mjs';
import {
  HOUSING_OVERRIDE_FILENAME,
  HOUSING_VILLAGES_FILENAME,
  createHousingCoordsEngine,
} from '../server/housingCoordsEngine.mjs';
import { createDashboardServer } from '../server/index.mjs';
import { createManifestEngine } from '../server/manifestEngine.mjs';

function makeTempDir(prefix = 'accio-housing-coords-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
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

describe('web_accio_adminDashboard — Aba Moradias (Coordenadas de Housing)', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;
  let housingPath;
  let villagesPath;
  let server;
  let baseUrl;
  let webhookEvents = [];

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
    housingPath = path.join(overridesDir, HOUSING_OVERRIDE_FILENAME);
    villagesPath = path.join(serverRoot, 'data', HOUSING_VILLAGES_FILENAME);

    writeJson(housingPath, {
      $schema: 'viccs-config',
      $resource: 'viccs-housing',
      $version: '1.0.0',
      featureToggles: { enabled: true, shopEnabled: true, rankingEnabled: true },
      economy: { sellBackRatio: 0.5, rentDurationDays: 7 },
      map: { enabled: false, showVillages: true },
      instancing: {
        virtualWorldBase: 30000,
        exteriorDefault: {
          map: '/Game/Levels/Overland/Overland',
          areaId: 'Overland',
          regionId: 'FT_CentralHogsmeade',
          x: 385297,
          y: -521734,
          z: -81896.8,
          yaw: 0,
        },
      },
      tiers: {
        cottage_entry: { maxProps: 60, buyGalleons: 1800 },
      },
    });

    writeJson(villagesPath, {
      $schema: 'viccs-housing-villages',
      $version: '1.0.0',
      hub: { id: 'hogsmeade_hub', coordsStatus: 'disabled', position: null, npcs: [] },
      villages: [
        {
          id: 'vila_ribeirinha',
          pdfNumber: 1,
          label: 'Vila Ribeirinha',
          areaId: 'Overland',
          coordsStatus: 'pending_capture',
          position: null,
          lots: [
            { id: 'vila_ribeirinha_lote_01', tierId: 'cottage_entry', maxProps: 60, position: null },
          ],
        },
        {
          id: 'vilarejo_lago',
          pdfNumber: 6,
          label: 'Vilarejo do Lago',
          areaId: 'Overland',
          coordsStatus: 'pending_capture',
          position: null,
          lots: [],
        },
      ],
    });

    const engine = createManifestEngine({ serverRoot, overridesDir });
    const housingCoordsEngine = createHousingCoordsEngine({ serverRoot, overridesDir });
    const authenticator = createAuthenticator({
      supabaseUrl: 'https://mock.supabase.local',
      serviceKey: 'mock-service-key',
      fetchImpl: createMockSupabaseFetch(),
    });

    server = createDashboardServer({
      engine,
      housingCoordsEngine,
      authenticator,
      distDir: path.join(tmpRoot, 'no-dist'),
      auditWebhookUrl: 'https://discord.com/api/webhooks/123/test-token',
      webhookFetchImpl: async (_url, init) => {
        webhookEvents.push(JSON.parse(init.body));
        return new Response(null, { status: 204 });
      },
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. Graceful sem viccs-housing-villages.json e zero coordenadas inventadas', () => {
    const emptyTmp = makeTempDir('accio-housing-empty-');
    try {
      const eng = createHousingCoordsEngine({
        serverRoot: path.join(emptyTmp, 'server'),
        overridesDir: path.join(emptyTmp, 'overrides'),
      });
      const res = eng.getCoords();
      assert.equal(res.interiorMode, 'sanctuary');
      assert.equal(res.villagesAvailable, false);
      assert.deepEqual(res.villages, []);
      assert.equal(res.anchors.length, 5);
      for (const anchor of res.anchors) {
        assert.equal(anchor.configured, false);
        assert.equal(anchor.status, 'pending');
        assert.equal(anchor.x, null);
      }
    } finally {
      fs.rmSync(emptyTmp, { recursive: true, force: true });
    }
  });

  it('2. RBAC: sem JWT (401), jogador (403), mod lê mas não escreve (403)', async () => {
    assert.equal((await api('/api/housing/coords')).status, 401);
    assert.equal((await api('/api/housing/coords', { token: 'jwt-player' })).status, 403);

    const modGet = await api('/api/housing/coords', { token: 'jwt-mod' });
    assert.equal(modGet.status, 200);
    assert.equal(modGet.data.anchors.length, 5);
    assert.equal(modGet.data.villages.length, 2);
    assert.equal(modGet.data.summary.anchorsConfigured, 1); // only exterior
    assert.equal(modGet.data.summary.villagesConfigured, 0);

    const modHistory = await api('/api/housing/coords/history', { token: 'jwt-mod' });
    assert.equal(modHistory.status, 200);

    const modPut = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-mod',
      body: { x: 385300, y: -521700, z: -81800, yaw: 0, areaId: 'Overland', regionId: 'FT_CentralHogsmeade' },
    });
    assert.equal(modPut.status, 403);
  });

  it('3. Validações rigorosas: origem (0,0,0), Hogwarts, NaN, floor Z, yaw e warning de Overland bounds', async () => {
    // Origem (0,0,0)
    const origin = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 0, y: 0, z: 0, yaw: 0, areaId: 'Overland', regionId: '' },
    });
    assert.equal(origin.status, 400);
    assert.equal(origin.data.code, 'ORIGIN_FORBIDDEN');

    // Próximo da origem (< 10 cm)
    const nearOrigin = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 3, y: 4, z: 0, yaw: 0, areaId: 'Overland', regionId: '' },
    });
    assert.equal(nearOrigin.status, 400);
    assert.equal(nearOrigin.data.code, 'ORIGIN_FORBIDDEN');

    // Hogwarts / dormitórios
    for (const forbidden of [
      { areaId: 'Hogwarts', regionId: '' },
      { areaId: 'Overland', regionId: 'HW_GreatHall' },
      { areaId: 'Overland', regionId: 'gryffindor_dorm' },
      { areaId: 'Overland', regionId: 'common_room_slytherin' },
      { areaId: 'sanctuary_hw', regionId: '' },
      { areaId: 'Overland', regionId: 'hospitalwing' },
      { areaId: 'Overland', regionId: 'ravenclaw_tower' },
      { areaId: 'Overland', regionId: 'hufflepuff_basement' },
    ]) {
      const r = await api('/api/housing/coords/anchor/default', {
        method: 'PUT',
        token: 'jwt-admin',
        body: { x: 385300, y: -521700, z: -81800, yaw: 0, ...forbidden },
      });
      assert.equal(r.status, 400, `Esperava 400 para ${JSON.stringify(forbidden)}`);
      assert.equal(r.data.code, 'HOGWARTS_FORBIDDEN');
    }

    // NaN / string / out of bounds
    const badNum = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 'not-a-number', y: -521700, z: -81800, yaw: 0, areaId: 'Overland' },
    });
    assert.equal(badNum.status, 400);
    assert.equal(badNum.data.code, 'INVALID_COORDINATE');

    const badZ = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 385300, y: -521700, z: -200000, yaw: 0, areaId: 'Overland' },
    });
    assert.equal(badZ.status, 400);
    assert.equal(badZ.data.code, 'FLOOR_Z_OUT_OF_RANGE');

    const badYaw = await api('/api/housing/coords/anchor/default', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 385300, y: -521700, z: -81800, yaw: 400, areaId: 'Overland' },
    });
    assert.equal(badYaw.status, 400);
    assert.equal(badYaw.data.code, 'INVALID_YAW');

    // Fora dos bounds de Overland -> permitido com warning!
    const customInterior = await api('/api/housing/coords/anchor/manor_prestige', {
      method: 'PUT',
      token: 'jwt-admin',
      body: {
        x: 50000,
        y: 50000,
        z: -10000,
        yaw: 45,
        areaId: 'CustomInterior',
        regionId: 'Manor_VW',
      },
    });
    assert.equal(customInterior.status, 200);
    assert.equal(customInterior.data.anchor.configured, true);
    assert.ok(customInterior.data.warnings.length > 0);
  });

  it('4. Update de âncora preserva campos existentes em viccs-housing.json + dispara webhook + histórico/undo', async () => {
    webhookEvents = [];

    const put = await api('/api/housing/coords/anchor/cottage_entry', {
      method: 'PUT',
      token: 'jwt-admin',
      body: {
        x: 385500.25,
        y: -521800.5,
        z: -81890,
        yaw: 90,
        areaId: 'Overland',
        regionId: 'FT_CentralHogsmeade',
        reason: 'Captura oficial da Cottage',
      },
    });
    assert.equal(put.status, 200);
    assert.equal(put.data.anchor.configured, true);
    assert.equal(put.data.anchor.status, 'configured');
    assert.equal(put.data.warnings.length, 0);

    const disk = readJson(housingPath);
    // Preservação estrita de campos existentes
    assert.deepEqual(disk.featureToggles, { enabled: true, shopEnabled: true, rankingEnabled: true });
    assert.deepEqual(disk.economy, { sellBackRatio: 0.5, rentDurationDays: 7 });
    assert.deepEqual(disk.map, { enabled: false, showVillages: true });
    assert.equal(disk.instancing.virtualWorldBase, 30000);
    assert.equal(disk.instancing.exteriorDefault.x, 385297);
    assert.equal(disk.tiers.cottage_entry.maxProps, 60);
    assert.equal(disk.tiers.cottage_entry.buyGalleons, 1800);
    assert.equal(disk.tiers.cottage_entry.interiorAnchor.x, 385500.25);
    assert.equal(disk.tiers.cottage_entry.interiorAnchor.yaw, 90);

    // Webhook enviado
    assert.ok(webhookEvents.some((e) => e.embeds?.[0]?.title?.includes('housing.coords.update')));

    // Histórico & undo
    const histId = put.data.historyEntry.id;
    const hist = await api('/api/housing/coords/history', { token: 'jwt-mod' });
    assert.equal(hist.status, 200);
    assert.ok(hist.data.history.some((h) => h.id === histId));

    webhookEvents = [];
    const undo = await api(`/api/housing/coords/history/${histId}/undo`, {
      method: 'POST',
      token: 'jwt-admin',
      body: { reason: 'Reverter teste' },
    });
    assert.equal(undo.status, 200);
    assert.equal(undo.data.anchor.configured, false);
    assert.ok(webhookEvents.some((e) => e.embeds?.[0]?.title?.includes('housing.coords.undo')));

    const diskAfterUndo = readJson(housingPath);
    assert.equal(diskAfterUndo.tiers.cottage_entry.maxProps, 60);
    assert.equal(diskAfterUndo.tiers.cottage_entry.interiorAnchor, undefined);
  });

  it('5. Update e undo de vila preservam lots[] e hub em viccs-housing-villages.json', async () => {
    const put = await api('/api/housing/coords/village/vila_ribeirinha', {
      method: 'PUT',
      token: 'jwt-admin',
      body: {
        x: 390100,
        y: -510200,
        z: -80500,
        yaw: -45,
        areaId: 'Overland',
        regionId: 'FT_LowerHogsfield',
      },
    });
    assert.equal(put.status, 200);
    assert.equal(put.data.village.configured, true);
    assert.equal(put.data.village.coordsStatus, 'verified');

    const disk = readJson(villagesPath);
    assert.equal(disk.hub.id, 'hogsmeade_hub');
    const v1 = disk.villages.find((v) => v.id === 'vila_ribeirinha');
    assert.equal(v1.coordsStatus, 'verified');
    assert.equal(v1.lots.length, 1);
    assert.equal(v1.lots[0].id, 'vila_ribeirinha_lote_01');
    assert.deepEqual(v1.position, { x: 390100, y: -510200, z: -80500, yaw: -45 });

    const undo = await api(`/api/housing/coords/history/${put.data.historyEntry.id}/undo`, {
      method: 'POST',
      token: 'jwt-super',
    });
    assert.equal(undo.status, 200);
    assert.equal(undo.data.village.configured, false);
    assert.equal(undo.data.village.coordsStatus, 'pending_capture');

    const diskAfterUndo = readJson(villagesPath);
    const v1After = diskAfterUndo.villages.find((v) => v.id === 'vila_ribeirinha');
    assert.equal(v1After.position, null);
    assert.equal(v1After.lots.length, 1);
  });

  it('6. interiorMode reflete sanctuary.default.json e override em viccs-housing.json', async () => {
    const modGetDefault = await api('/api/housing/coords', { token: 'jwt-mod' });
    assert.equal(modGetDefault.status, 200);
    assert.equal(modGetDefault.data.interiorMode, 'sanctuary');

    const localTmp = makeTempDir('accio-housing-mode-');
    try {
      const localServer = path.join(localTmp, 'server');
      const localOverrides = path.join(localTmp, 'overrides');
      writeJson(
        path.join(localServer, 'resources', 'viccs-housing', 'config', 'sanctuary.default.json'),
        { interiorMode: 'legacy' },
      );
      const eng = createHousingCoordsEngine({
        serverRoot: localServer,
        overridesDir: localOverrides,
      });
      assert.equal(eng.getCoords().interiorMode, 'legacy');

      writeJson(path.join(localOverrides, HOUSING_OVERRIDE_FILENAME), {
        interiorMode: 'sanctuary',
      });
      assert.equal(eng.getCoords().interiorMode, 'sanctuary');

      writeJson(path.join(localOverrides, HOUSING_OVERRIDE_FILENAME), {
        interiorMode: 'legacy',
      });
      assert.equal(eng.getCoords().interiorMode, 'legacy');
    } finally {
      fs.rmSync(localTmp, { recursive: true, force: true });
    }
  });

  it('7. Porta de lote: salvar (verified), RBAC, validação, limpar e undo completo', async () => {
    // RBAC: mod não pode escrever nem limpar porta
    const modPut = await api('/api/housing/coords/village/vila_ribeirinha/lot/vila_ribeirinha_lote_01', {
      method: 'PUT',
      token: 'jwt-mod',
      body: { x: 391000, y: -511000, z: -80400, yaw: 15, areaId: 'Overland', regionId: 'FT_LowerHogsfield' },
    });
    assert.equal(modPut.status, 403);

    const modDel = await api('/api/housing/coords/village/vila_ribeirinha/lot/vila_ribeirinha_lote_01', {
      method: 'DELETE',
      token: 'jwt-mod',
    });
    assert.equal(modDel.status, 403);

    // 404 para lote inexistente
    const notFound = await api('/api/housing/coords/village/vila_ribeirinha/lot/lote_inexistente', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 391000, y: -511000, z: -80400, yaw: 0, areaId: 'Overland', regionId: '' },
    });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.data.code, 'LOT_NOT_FOUND');

    // Origem proibida
    const badOrigin = await api('/api/housing/coords/village/vila_ribeirinha/lot/vila_ribeirinha_lote_01', {
      method: 'PUT',
      token: 'jwt-admin',
      body: { x: 0, y: 0, z: 0, yaw: 0, areaId: 'Overland', regionId: '' },
    });
    assert.equal(badOrigin.status, 400);
    assert.equal(badOrigin.data.code, 'ORIGIN_FORBIDDEN');

    // Salvar porta real
    webhookEvents = [];
    const put = await api('/api/housing/coords/village/vila_ribeirinha/lot/vila_ribeirinha_lote_01', {
      method: 'PUT',
      token: 'jwt-admin',
      body: {
        x: 391234.5,
        y: -511234.25,
        z: -80412,
        yaw: 120,
        areaId: 'Overland',
        regionId: 'FT_LowerHogsfield',
        reason: 'Porta principal do lote 01',
      },
    });
    assert.equal(put.status, 200);
    assert.equal(put.data.lot.doorConfigured, true);
    assert.equal(put.data.lot.coordsStatus, 'verified');
    assert.deepEqual(put.data.lot.door, {
      x: 391234.5,
      y: -511234.25,
      z: -80412,
      yaw: 120,
      areaId: 'Overland',
      regionId: 'FT_LowerHogsfield',
    });
    assert.ok(webhookEvents.some((e) => e.embeds?.[0]?.title?.includes('housing.coords.update')));

    const diskAfterPut = readJson(villagesPath);
    const savedLot = diskAfterPut.villages
      .find((v) => v.id === 'vila_ribeirinha')
      .lots.find((l) => l.id === 'vila_ribeirinha_lote_01');
    assert.equal(savedLot.tierId, 'cottage_entry');
    assert.equal(savedLot.maxProps, 60);
    assert.equal(savedLot.coordsStatus, 'verified');
    assert.deepEqual(savedLot.position, { x: 391234.5, y: -511234.25, z: -80412, yaw: 120 });
    assert.deepEqual(savedLot.door, {
      x: 391234.5,
      y: -511234.25,
      z: -80412,
      yaw: 120,
      areaId: 'Overland',
      regionId: 'FT_LowerHogsfield',
    });

    // GET reflete lot doors e summary
    const getAfter = await api('/api/housing/coords', { token: 'jwt-mod' });
    assert.equal(getAfter.status, 200);
    assert.equal(getAfter.data.summary.lotsTotal, 1);
    assert.equal(getAfter.data.summary.lotsDoorsConfigured, 1);

    // Limpar porta via DELETE
    webhookEvents = [];
    const del = await api('/api/housing/coords/village/vila_ribeirinha/lot/vila_ribeirinha_lote_01', {
      method: 'DELETE',
      token: 'jwt-admin',
      body: { reason: 'Recapturar porta' },
    });
    assert.equal(del.status, 200);
    assert.equal(del.data.lot.doorConfigured, false);
    assert.equal(del.data.lot.door, null);
    assert.equal(del.data.lot.position, null);
    assert.equal(del.data.lot.coordsStatus, 'pending_capture');
    assert.ok(webhookEvents.some((e) => e.embeds?.[0]?.title?.includes('housing.coords.clear')));

    // Undo da limpeza restaura porta verified
    const undoClear = await api(`/api/housing/coords/history/${del.data.historyEntry.id}/undo`, {
      method: 'POST',
      token: 'jwt-admin',
    });
    assert.equal(undoClear.status, 200);
    assert.equal(undoClear.data.lot.doorConfigured, true);
    assert.equal(undoClear.data.lot.coordsStatus, 'verified');
    assert.equal(undoClear.data.lot.door.x, 391234.5);

    // Undo do PUT original volta para pending_capture / null
    const undoPut = await api(`/api/housing/coords/history/${put.data.historyEntry.id}/undo`, {
      method: 'POST',
      token: 'jwt-super',
    });
    assert.equal(undoPut.status, 200);
    assert.equal(undoPut.data.lot.doorConfigured, false);
    assert.equal(undoPut.data.lot.door, null);
    assert.equal(undoPut.data.lot.position, null);
    assert.equal(undoPut.data.lot.coordsStatus, 'pending_capture');
  });
});
