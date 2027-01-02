'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');

const HOUSING_ROOT = path.resolve(__dirname, '../resources/viccs-housing');
const { loadSanctuaryDefaults, resolveSanctuaryConfig, getTierQuota } = require(path.join(HOUSING_ROOT, 'server/sanctuaryConfig'));
const { createMemorySanctuaryDb, SANCTUARY_LOCK_IDS } = require(path.join(HOUSING_ROOT, 'server/sanctuaryDb'));
const { createSanctuaryService } = require(path.join(HOUSING_ROOT, 'server/sanctuaryService'));
const { createSanctuaryAccess } = require(path.join(HOUSING_ROOT, 'server/sanctuaryAccess'));
const { createSanctuaryRecipes } = require(path.join(HOUSING_ROOT, 'server/sanctuaryRecipes'));
const { computeSanctuaryScore, auditLayoutAbuse, enforceAntiAbuse } = require(path.join(HOUSING_ROOT, 'server/sanctuaryScore'));
const expansions = require(path.join(HOUSING_ROOT, 'server/sanctuaryExpansions'));

function makeFakeClock() {
    let now = 1_700_000_000_000;
    const timers = [];
    return {
        now: () => now,
        setTimeoutFn: (fn, ms) => {
            const t = { fn, at: now + ms, cleared: false };
            timers.push(t);
            return t;
        },
        clearTimeoutFn: (t) => {
            if (t) t.cleared = true;
        },
        advance: (ms) => {
            now += ms;
            for (const t of [...timers]) {
                if (!t.cleared && t.at <= now) {
                    t.cleared = true;
                    t.fn();
                }
            }
        },
    };
}

function makePlayer(id, charId, pos = { x: 385297, y: -521734, z: -81896 }) {
    const events = [];
    const teleports = [];
    return {
        id,
        characterId: charId,
        virtualWorld: 0,
        position: { ...pos },
        getPosition() { return { ...this.position }; },
        getRotation() { return { pitch: 0, yaw: 90, roll: 0 }; },
        getVirtualWorld() { return this.virtualWorld; },
        setVirtualWorld(vw) { this.virtualWorld = vw; },
        teleport(x, y, z, opts) {
            this.position = { x, y, z };
            teleports.push({ x, y, z, opts });
        },
        emit(ev, raw) { events.push([ev, raw]); },
        _events: events,
        _teleports: teleports,
    };
}

describe('Wave 14o — Integração Ponta-a-Ponta Housing Sala Precisa (Frentes A–F)', () => {
    it('ciclo completo: entrada/ACL, visita+desconexão, escritura Ala I/II em cadeia, mercado 5%, score sem Taça das Casas e backup legado', async () => {
        const clock = makeFakeClock();
        const cfg = resolveSanctuaryConfig(loadSanctuaryDefaults(), null);
        assert.equal(cfg.interiorMode, 'sanctuary');
        assert.equal(cfg.wallpaperFloorPromised, false);
        assert.equal(SANCTUARY_LOCK_IDS.length, 13);

        const loadedLayouts = new Map();
        const destinations = new Map();
        const editors = new Map();
        const sanctuaryApi = {
            load: (roomId, layout) => { loadedLayouts.set(roomId, JSON.parse(JSON.stringify(layout))); },
            get: (roomId) => loadedLayouts.get(roomId) || null,
            setDestination: (player, roomId) => { destinations.set(player.id, roomId); },
            setEditor: (roomId, player, enabled) => { editors.set(`${roomId}:${player.id}`, Boolean(enabled)); },
        };

        const db = createMemorySanctuaryDb();
        await db.initSchema();
        const service = createSanctuaryService({
            db,
            sanctuaryApi,
            config: cfg,
            nowFn: clock.now,
            setTimeoutFn: clock.setTimeoutFn,
            clearTimeoutFn: clock.clearTimeoutFn,
        });

        const house = {
            id: 42,
            ownerCharacterId: 1001,
            tierId: 'hogsmeade_home',
            mode: 'buy',
            locked: false,
            rentExpiresAt: null,
        };
        const members = new Map([['42:1002', { canDecorate: false }]]);
        const repository = {
            getMember: async (hid, cid) => members.get(`${hid}:${cid}`) || null,
        };
        const access = createSanctuaryAccess({ sanctuaryService: service, repository, config: cfg, sanctuaryApi });
        const recipes = createSanctuaryRecipes({});

        const owner = makePlayer(1, 1001);
        const visitor = makePlayer(2, 1002);

        // Backup legado não-destrutivo
        await service.backupLegacyLayout(42, [{ instanceUid: 'old-1', propId: 'chair_01' }]);
        const hist = await db.listHistory(42, 10);
        assert.ok(hist.some((h) => h.reason === 'legacy_backup'));

        // Login sincroniza starter locks
        const starterLocks = await recipes.getPlayerUnlockedLocks(1001);
        recipes.syncPlayerLocks(owner, starterLocks);
        assert.ok(owner._events.some(([ev]) => ev === 'viccs:housing:syncRecipeLocks'));

        // Dono e visitante entram pela porta real
        const rOwner = await access.enterHouse({ player: owner, house, returnDoor: { x: 385297, y: -521734, z: -81896, yaw: 15, virtualWorld: 0 } });
        assert.equal(rOwner.ok, true);
        assert.equal(rOwner.canEdit, true);
        assert.equal(editors.get('house:42:1'), true);
        assert.equal(destinations.get(1), 'house:42');
        assert.equal(Object.keys(loadedLayouts.get('house:42').locks).length, 13, 'Todos os 13 locks devem estar presentes');

        const rVis = await access.enterHouse({ player: visitor, house, returnDoor: { x: 385297, y: -521734, z: -81896, yaw: 15, virtualWorld: 0 } });
        assert.equal(rVis.ok, true);
        assert.equal(rVis.canEdit, false);
        assert.equal(editors.get('house:42:2'), false);

        // Dono desconecta com visita dentro -> visita fica read-only e NÃO vira dona
        await access.handleDisconnect(owner);
        assert.equal(editors.get('house:42:1'), false);
        assert.equal(access.getOccupants(42).length, 1);
        assert.equal(access.getSession(visitor).role, 'visitor');
        assert.equal(access.getSession(visitor).canEdit, false);

        // Escritura Ala I: Cristais proibidos; Galeões permitido e negociável antes de aplicar
        let balance = 25000;
        const inv = [];
        const badCrystal = await expansions.buyExpansionDeed({
            player: owner,
            expansionId: 'ala_1',
            sellerAction: 'housing_broker',
            currency: 'crystals',
            balanceGalleons: balance,
            debitGalleons: async () => true,
            grantItem: async () => true,
            config: cfg,
        });
        assert.equal(badCrystal.ok, false);
        assert.equal(badCrystal.code || badCrystal.reason, 'crystals_forbidden_for_progression');

        const boughtAla1 = await expansions.buyExpansionDeed({
            player: owner,
            expansionId: 'ala_1',
            sellerAction: 'housing_broker',
            currency: 'galleons',
            balanceGalleons: balance,
            debitGalleons: async (amt) => { balance -= amt; return { ok: true }; },
            grantItem: async (item) => { inv.push(item); return { ok: true }; },
            config: cfg,
        });
        assert.equal(boughtAla1.ok, true);
        assert.equal(balance, 21000);
        assert.equal(expansions.canListOnMarket({ item: boughtAla1.item, applied: false }).ok, true);

        // Aplicar Ala II sem Ala I é recusado
        const boughtAla2 = await expansions.buyExpansionDeed({
            player: owner,
            expansionId: 'ala_2',
            sellerAction: 'housing_broker',
            currency: 'galleons',
            balanceGalleons: balance,
            debitGalleons: async (amt) => { balance -= amt; return { ok: true }; },
            grantItem: async (item) => { inv.push(item); return { ok: true }; },
            config: cfg,
        });
        const tierQuota = getTierQuota(cfg, 'hogsmeade_home');
        const curLocks = loadedLayouts.get('house:42').locks;
        const blockedAla2 = await expansions.applyExpansionDeed({
            player: owner,
            house,
            opId: 'op-ala2-early',
            item: boughtAla2.item,
            currentLocks: curLocks,
            tierQuota,
            sanctuaryService: service,
            db,
            consumeItem: async () => ({ ok: true }),
            refundItem: async () => ({ ok: true }),
        });
        assert.equal(blockedAla2.ok, false);

        // Aplicar Ala I com sucesso -> abre Nurture_SancExpansion01 mantendo todos os 13 locks
        const appliedAla1 = await expansions.applyExpansionDeed({
            player: owner,
            house,
            opId: 'op-ala1-ok',
            item: boughtAla1.item,
            currentLocks: curLocks,
            tierQuota,
            sanctuaryService: service,
            db,
            consumeItem: async () => ({ ok: true }),
            refundItem: async () => ({ ok: true }),
        });
        assert.equal(appliedAla1.ok, true);
        assert.equal(loadedLayouts.get('house:42').locks.Nurture_SancExpansion01, true);
        assert.equal(expansions.canListOnMarket({ item: boughtAla1.item, applied: true }).ok, false);

        // Score sem Taça das Casas + antiabuso revogando editor
        const score = computeSanctuaryScore({
            layout: {
                objects: [
                    { type: 'chair_01', scale: 1 },
                    { type: 'chair_01', scale: 1 },
                    { type: 'chair_01', scale: 1 },
                    { type: 'chair_01', scale: 1 },
                    { type: 'chair_giant', scale: 4.5 },
                ],
                locks: loadedLayouts.get('house:42').locks,
                lighting: 'warm',
                beasts: [],
            },
            tierQuota,
            config: cfg,
        });
        assert.equal(score.allowHouseCupPoints, false);
        assert.ok(score.total > 0);
        const abuse = auditLayoutAbuse({
            layout: { objects: [{ pos: { x: 9999999, y: 0, z: 0 }, scale: 1 }], beasts: [] },
            tierQuota,
            minScale: cfg.minScale,
            maxScale: cfg.maxScale,
        });
        assert.equal(abuse.shouldRevokeEditor, true);
        await enforceAntiAbuse({ accessApi: access, houseId: 42, player: owner, auditResult: abuse });

        // Visitante sai -> volta para porta exata e descarrega sala
        const exitRes = await access.exitHouse(visitor, { reason: 'door_exit' });
        assert.equal(exitRes.ok, true);
        assert.equal(visitor._teleports.at(-1).x, 385297);
        assert.equal(access.getOccupants(42).length, 0);
    });

    it('package.json registra client/sanctuary-locks.js e export sanctuary', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(HOUSING_ROOT, 'package.json'), 'utf8'));
        assert.ok(pkg.mafiahub.clientScripts.includes('client/sanctuary-locks.js'));
        assert.ok(pkg.mafiahub.exports.includes('sanctuary'));
    });
});
