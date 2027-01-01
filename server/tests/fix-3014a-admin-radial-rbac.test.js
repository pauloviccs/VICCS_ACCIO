'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const ADMIN_DIR = path.join(ROOT, 'server/resources/viccs-admin');
const service = require(path.join(ADMIN_DIR, 'server/service.js'));
const defaultConfig = JSON.parse(fs.readFileSync(path.join(ADMIN_DIR, 'config/default.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ADMIN_DIR, 'package.json'), 'utf8'));

function createAdminHarness({ inventoryApi = null, groupsByPlayerId = {} } = {}) {
    const audits = [];
    const notifications = [];
    const clientHandlers = new Map();
    const serverHandlers = new Map();
    const serverEmits = [];
    const registeredExports = new Map();
    let currentInventoryApi = inventoryApi;

    const makePlayer = ({ id, nickname, dead = false, charId = id * 10, charName = `Bruxo ${id}`, invAdd = null } = {}) => {
        const emitted = [];
        let reviveCalled = 0;
        let restoreVitalsCalled = 0;
        let endKneelCalled = 0;
        let healthRecoveryVal = null;
        return {
            id,
            nickname: nickname || `Player${id}`,
            ping: 24,
            connected: true,
            virtualWorld: 0,
            position: { x: 100 * id, y: 200, z: 300 },
            location: () => ({ areaId: 'Overland', regionId: 'Hogwarts', yaw: 0 }),
            isDead: () => dead,
            revive: () => { reviveCalled += 1; return true; },
            endKneel: () => { endKneelCalled += 1; },
            setHealthRecovery: (v) => { healthRecoveryVal = v; },
            restoreVitals: () => { restoreVitalsCalled += 1; },
            emit: (event, payload) => emitted.push({ event, payload: typeof payload === 'string' ? JSON.parse(payload) : payload }),
            inventory: invAdd ? { add: invAdd } : undefined,
            _char: charId ? { id: charId, name: charName } : null,
            _emitted: emitted,
            _stats: () => ({ reviveCalled, restoreVitalsCalled, endKneelCalled, healthRecoveryVal }),
        };
    };

    const user = makePlayer({ id: 1, nickname: 'CommonUser' });
    const mod = makePlayer({ id: 2, nickname: 'ModUser' });
    const admin = makePlayer({ id: 3, nickname: 'AdminUser' });
    const aliveTarget = makePlayer({ id: 4, nickname: 'AliveTarget' });
    const deadTarget = makePlayer({ id: 5, nickname: 'DeadTarget', dead: true });
    const allPlayers = [user, mod, admin, aliveTarget, deadTarget];

    const hmpCore = {
        sessions: { get: (p) => ({ player: p, account: { id: p.id * 100 }, principal: { trust: 'verified' } }) },
        groups: { effective: async (p) => groupsByPlayerId[p.id] || [] },
        characters: { active: (p) => p._char || null },
    };

    const viccsCore = {
        config: { load: (_name, def) => JSON.parse(JSON.stringify(def)) },
        locations: { load: () => ({}) },
        audit: { record: async (entry) => { audits.push(entry); } },
        registry: { register: () => {}, setReady: () => {} },
        ecosystem: {
            getApi: (name) => {
                if (name === 'hmp-inventory') return currentInventoryApi;
                return null;
            },
        },
        safeImport: (name) => (name === 'hmp-inventory' ? currentInventoryApi : null),
        roles: {
            getPlayerRoleInfo: async () => ({ roleKey: 'user', roleLabel: 'Usuário', discordId: null }),
            syncPlayerRole: async () => ({ changed: false }),
        },
    };

    const viccsUi = {
        notify: (p, data) => notifications.push({ playerId: p.id, ...data }),
        audioCue: () => {},
        book: { registerPageProvider: () => () => {} },
    };

    const hmpLib = {
        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
        rateLimit: { create: () => ({ allow: () => true }) },
    };

    const mainPath = path.join(ADMIN_DIR, 'server/main.js');
    const code = fs.readFileSync(mainPath, 'utf8');

    const localRequire = (spec) => {
        if (spec === '../config/default.json') return JSON.parse(JSON.stringify(defaultConfig));
        if (spec.startsWith('./')) {
            if (spec === './commands') return { registerCommands: () => {} };
            return require(path.join(ADMIN_DIR, 'server', spec));
        }
        return require(spec);
    };

    const sandbox = {
        require: localRequire,
        module: { exports: {} },
        exports: {},
        console,
        Date,
        Math,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        RegExp,
        Error,
        Promise,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        ExecutionEnvironment: { maxPlayers: 64 },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') return hmpLib;
                if (name === 'hmp-core') return hmpCore;
                if (name === 'viccs-core') return viccsCore;
                if (name === 'viccs-ui') return viccsUi;
                return null;
            },
        },
        Exports: {
            register: (name, value) => registeredExports.set(name, value),
        },
        Events: {
            onClient: (event, fn) => clientHandlers.set(event, fn),
            on: (event, fn) => {
                const list = serverHandlers.get(event) || [];
                list.push(fn);
                serverHandlers.set(event, list);
            },
            emit: (event, payload) => serverEmits.push({ event, payload }),
        },
        PlayerManager: {
            getAll: () => allPlayers,
            getById: (id) => allPlayers.find((p) => p.id === Number(id)) || null,
        },
    };

    vm.runInNewContext(code, sandbox, { filename: mainPath });

    const fireClient = async (event, player, payload) => {
        const fn = clientHandlers.get(event);
        assert.ok(fn, `handler onClient(${event}) não registrado`);
        await fn(player, JSON.stringify(payload));
        await new Promise((r) => setImmediate(r));
    };

    const fireServer = async (event, payload) => {
        for (const fn of serverHandlers.get(event) || []) {
            await fn(payload);
        }
        await new Promise((r) => setImmediate(r));
    };

    return {
        user,
        mod,
        admin,
        aliveTarget,
        deadTarget,
        audits,
        notifications,
        serverEmits,
        registeredExports,
        fireClient,
        fireServer,
        setInventoryApi: (api) => { currentInventoryApi = api; },
    };
}

test('3014a: capabilities, default.json e package.json incluem RBAC e atalho radial F6', () => {
    assert.ok(service.ALL_CAPABILITIES.includes('admin.heal'));
    assert.ok(service.ALL_CAPABILITIES.includes('admin.heal.all'));
    assert.ok(service.ALL_CAPABILITIES.includes('admin.items.give'));

    assert.equal(defaultConfig.featureToggles.allowHeal, true);
    assert.equal(defaultConfig.featureToggles.allowGiveItems, true);
    assert.equal(defaultConfig.shortcut.radialKey, 'f6');
    assert.equal(defaultConfig.shortcut.radialMode, 'toggle');

    for (const groupName of ['mod', 'moderator']) {
        const rule = defaultConfig.access.roleRules.find((r) => r.group === groupName);
        assert.ok(rule, `roleRule ${groupName} existe`);
        assert.ok(rule.capabilities.includes('admin.heal'));
        assert.ok(!rule.capabilities.includes('admin.heal.all'));
        assert.ok(!rule.capabilities.includes('admin.items.give'));
    }

    for (const groupName of ['admin', 'super_admin']) {
        const rule = defaultConfig.access.roleRules.find((r) => r.group === groupName);
        assert.deepEqual(rule.capabilities, ['*']);
    }

    assert.ok(pkg.mafiahub.exports.includes('radial'));
});

test('3014a: validateGiveItemRequest valida qtd 1..99, motivo >= 3 e catalogo real', () => {
    const catalogIds = ['native:wiggenweld_potion', 'sealed_letter'];

    const valid = service.validateGiveItemRequest({
        targetId: 4,
        itemId: 'NATIVE:WIGGENWELD_POTION',
        quantity: '5',
        reason: 'Evento de aula',
        catalogIds,
    });
    assert.equal(valid.ok, true);
    assert.equal(valid.itemId, 'native:wiggenweld_potion');
    assert.equal(valid.quantity, 5);
    assert.equal(valid.targetId, 4);

    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 1, reason: 'abc', catalogIds }).ok, true);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 99, reason: 'Reposição', catalogIds }).ok, true);

    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 0, reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 100, reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 1.5, reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 'abc', reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 2, reason: 'ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 2, reason: '   ', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 0, itemId: 'sealed_letter', quantity: 2, reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'fake_elder_wand', quantity: 1, reason: 'Motivo ok', catalogIds }).ok, false);
    assert.equal(service.validateGiveItemRequest({ targetId: 4, itemId: 'sealed_letter', quantity: 1, reason: 'Motivo ok', catalogIds: [] }).ok, false);
});

test('3014a: filterRadialActionsForAccess aplica RBAC por cargo', () => {
    const userAccess = service.resolveStaffAccess({ groups: [], roleRules: defaultConfig.access.roleRules });
    assert.deepEqual(service.filterRadialActionsForAccess(userAccess), []);

    const modAccess = service.resolveStaffAccess({
        groups: [{ key: 'mod', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    const modIds = service.filterRadialActionsForAccess(modAccess).map((a) => a.id);
    assert.ok(modIds.includes('heal-player'));
    assert.ok(!modIds.includes('heal-all'));
    assert.ok(!modIds.includes('give-item'));

    const adminAccess = service.resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    const adminIds = service.filterRadialActionsForAccess(adminAccess).map((a) => a.id);
    assert.ok(adminIds.includes('heal-player'));
    assert.ok(adminIds.includes('heal-all'));
    assert.ok(adminIds.includes('give-item'));
    assert.ok(!adminIds.includes('open-polyzone'), 'admin comum nao deve ver PolyZone Studio');

    const superAccess = service.resolveStaffAccess({
        groups: [{ key: 'super_admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    const superIds = service.filterRadialActionsForAccess(superAccess).map((a) => a.id);
    assert.ok(superIds.includes('open-polyzone'));

    // Alinhamento estrito entre RADIAL_ACTION_DEFS (servidor) e ACTIONS_DEF (UI)
    const radialUiSrc = fs.readFileSync(path.join(ADMIN_DIR, 'ui/radial/app.js'), 'utf8');
    const uiBlockMatch = /const ACTIONS_DEF = \[([\s\S]*?)\n    \];/.exec(radialUiSrc);
    assert.ok(uiBlockMatch, 'ACTIONS_DEF deve existir em ui/radial/app.js');
    const uiIds = [...uiBlockMatch[1].matchAll(/^\s*id:\s*'([^']+)'/gm)].map((m) => m[1]);
    const srvIds = service.RADIAL_ACTION_DEFS.map((a) => a.id);
    assert.equal(service.RADIAL_ACTION_DEFS.length, 13);
    assert.deepEqual(srvIds, uiIds);

    // FAV_STORAGE_KEY escopado por personagem + ESC 1 nivel
    assert.match(radialUiSrc, /\$\{FAV_STORAGE_KEY\}:char:\$\{cid\}/);
    assert.match(radialUiSrc, /viccs:admin:radial:esc/);
});

test('3014a: server/main.js recusa e audita jogador comum (admin.radial.denied) e respeita RBAC', async () => {
    const delivered = [];
    const realCatalog = [
        { name: 'native:wiggenweld_potion', label: 'Poção Wiggenweld', category: 'Poções', kind: 'item', maxStack: 25, native: true, nativeId: 'HealthPotion' },
        { name: 'sealed_letter', label: 'Carta Selada', category: 'Correspondência', kind: 'item', maxStack: 20, native: false },
    ];
    const h = createAdminHarness({
        groupsByPlayerId: {
            2: [{ key: 'mod', grade: 1 }],
            3: [{ key: 'admin', grade: 1 }],
        },
        inventoryApi: {
            items: { list: () => realCatalog },
            inventory: {
                add: async (target, itemId, qty) => {
                    delivered.push({ targetId: target.id, itemId, qty });
                    return qty;
                },
            },
        },
    });

    // Jogador comum tentando ações do radial -> recusado + auditado admin.radial.denied
    await h.fireClient('viccs:admin:action', h.user, { action: 'heal-player', targetId: h.aliveTarget.id });
    await h.fireClient('viccs:admin:action', h.user, { action: 'give-item', targetId: h.aliveTarget.id, itemId: 'sealed_letter', quantity: 1, reason: 'exploit' });
    await h.fireClient('viccs:admin:action', h.user, { action: 'open-radial' });

    const deniedAudits = h.audits.filter((a) => a.action === 'admin.radial.denied');
    assert.equal(deniedAudits.length, 3);
    assert.equal(delivered.length, 0);

    // Permissões expõem radialShortcut e itemCatalog SOMENTE para quem tem admin.items.give
    await h.fireServer('hmp:session:ready', { player: h.mod });
    await h.fireServer('hmp:session:ready', { player: h.admin });

    const modPerm = h.mod._emitted.find((e) => e.event === 'viccs:admin:permissions')?.payload;
    assert.deepEqual(modPerm.radialShortcut, { enabled: true, key: 'f6', mode: 'toggle' });
    assert.equal('itemCatalog' in modPerm, false);

    const adminPerm = h.admin._emitted.find((e) => e.event === 'viccs:admin:permissions')?.payload;
    assert.deepEqual(adminPerm.radialShortcut, { enabled: true, key: 'f6', mode: 'toggle' });
    assert.equal(adminPerm.itemCatalog.length, 2);

    // Mod cura jogador vivo (sem chamar revive) e é bloqueado em jogador morto
    await h.fireClient('viccs:admin:action', h.mod, { action: 'heal-player', targetId: h.aliveTarget.id, reason: 'Teste mod' });
    assert.equal(h.aliveTarget._stats().restoreVitalsCalled, 1);
    assert.equal(h.aliveTarget._stats().reviveCalled, 0);
    assert.ok(h.audits.some((a) => a.action === 'admin.heal.player'));

    await h.fireClient('viccs:admin:action', h.mod, { action: 'heal-player', targetId: h.deadTarget.id });
    const modDeadFeedback = h.mod._emitted.filter((e) => e.event === 'viccs:admin:feedback').at(-1).payload;
    assert.equal(modDeadFeedback.ok, false);
    assert.match(modDeadFeedback.message, /Reviver/i);
    assert.equal(h.deadTarget._stats().reviveCalled, 0);

    // Mod não pode heal-all nem give-item nem list-items
    await h.fireClient('viccs:admin:action', h.mod, { action: 'heal-all' });
    assert.equal(h.mod._emitted.filter((e) => e.event === 'viccs:admin:feedback').at(-1).payload.ok, false);
    await h.fireClient('viccs:admin:action', h.mod, { action: 'give-item', targetId: h.aliveTarget.id, itemId: 'sealed_letter', quantity: 1, reason: 'Tentativa mod' });
    assert.equal(h.mod._emitted.filter((e) => e.event === 'viccs:admin:feedback').at(-1).payload.ok, false);
    assert.equal(delivered.length, 0);

    // Admin executa heal-all -> cura vivos, ignora mortos
    const radialExport = h.registeredExports.get('radial');
    const healAllRes = await radialExport.healAllPlayers(h.admin, 'Evento finalizado');
    assert.equal(healAllRes.ok, true);
    assert.equal(healAllRes.count, 4); // user, mod, admin, aliveTarget
    assert.equal(healAllRes.skippedDead, 1); // deadTarget
    assert.equal(h.deadTarget._stats().reviveCalled, 0);
    assert.ok(h.audits.some((a) => a.action === 'admin.heal.all'));

    // Admin: give-item recusa item inventado, aceita real e audita itemId/quantity/reason
    await h.fireClient('viccs:admin:action', h.admin, {
        action: 'give-item',
        targetId: h.aliveTarget.id,
        itemId: 'varinha_inventada',
        quantity: 1,
        reason: 'Teste falso',
    });
    assert.equal(h.admin._emitted.filter((e) => e.event === 'viccs:admin:feedback').at(-1).payload.ok, false);
    assert.equal(delivered.length, 0);

    await h.fireClient('viccs:admin:action', h.admin, {
        action: 'give-item',
        targetId: h.aliveTarget.id,
        itemId: 'sealed_letter',
        quantity: 3,
        reason: 'Prêmio RP',
    });
    assert.equal(h.admin._emitted.filter((e) => e.event === 'viccs:admin:feedback').at(-1).payload.ok, true);
    assert.deepEqual(delivered, [{ targetId: h.aliveTarget.id, itemId: 'sealed_letter', qty: 3 }]);
    const giveAudit = h.audits.find((a) => a.action === 'admin.items.give');
    assert.ok(giveAudit);
    assert.equal(giveAudit.after.itemId, 'sealed_letter');
    assert.equal(giveAudit.after.quantity, 3);
    assert.equal(giveAudit.after.reason, 'Prêmio RP');

    // Admin: radial-sync retorna ações + states + players
    await h.fireClient('viccs:admin:action', h.admin, { action: 'radial-sync' });
    const syncPayload = h.admin._emitted.find((e) => e.event === 'viccs:admin:radial:sync')?.payload;
    assert.ok(syncPayload);
    assert.equal(syncPayload.radialShortcut.key, 'f6');
    assert.ok(syncPayload.radialActions.some((a) => a.id === 'give-item'));
    assert.equal(syncPayload.selfCharacterId, 30);
    assert.equal(syncPayload.players.length, 5);

    // Fallback limpo vazio quando hmp-inventory estiver indisponível
    h.setInventoryApi(null);
    const emptyCat = await radialExport.listItems(h.admin);
    assert.equal(emptyCat.ok, true);
    assert.equal(emptyCat.available, false);
    assert.equal(emptyCat.items.length, 0);
});
