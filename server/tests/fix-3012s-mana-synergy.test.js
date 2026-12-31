'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const LS_DIR = path.join(ROOT, 'resources', 'viccs-lifeskills');
const defaultConfig = require(path.join(LS_DIR, 'config', 'default.json'));
const manifestPath = path.join(LS_DIR, 'config', 'balance.manifest.json');
const {
    TOOL_TYPE_LABELS_PT,
    formatSkillLabelPt,
    formatToolLabelPt,
    computeGatherManaCost,
} = require(path.join(LS_DIR, 'server', 'scale.js'));
const { createLifeSkillService } = require(path.join(LS_DIR, 'server', 'service.js'));
const { createProceduralNodeRegistry } = require(path.join(LS_DIR, 'server', 'procedural-nodes.js'));
const { placeCraftedFurniture } = require(path.join(LS_DIR, 'server', 'chains', 'woodcutting-carpentry.js'));

function readPath(obj, dotPath) {
    return dotPath.split('.').reduce((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), obj);
}

function createFakeDb() {
    const progress = new Map();
    const discoveries = new Map();
    const ledger = new Map();
    const furniture = [];

    return {
        progress,
        ledger,
        furniture,
        async ensureSchema() {},
        async getProgress(charId, skillId) {
            return progress.get(`${charId}:${skillId}`) || null;
        },
        async listProgress(charId) {
            const out = [];
            for (const [k, v] of progress.entries()) {
                if (k.startsWith(`${charId}:`)) out.push(v);
            }
            return out;
        },
        async upsertProgress(charId, skillId, data) {
            const row = { character_id: charId, skill_id: skillId, ...data };
            progress.set(`${charId}:${skillId}`, row);
            return row;
        },
        async recordDiscovery(charId, nodeId) {
            const key = `${charId}:${nodeId}`;
            const inserted = !discoveries.has(key);
            discoveries.set(key, { character_id: charId, node_id: nodeId });
            return { inserted };
        },
        async listDiscoveries(charId) {
            const out = [];
            for (const [k, v] of discoveries.entries()) {
                if (k.startsWith(`${charId}:`)) out.push(v);
            }
            return out;
        },
        async hasLedgerRef(ref) {
            return ledger.has(ref);
        },
        async appendLedger(entry) {
            ledger.set(entry.ref, entry);
            return entry;
        },
        async listLedger() {
            return [...ledger.values()];
        },
        async insertFurniture(row) {
            const rec = { id: furniture.length + 1, ...row };
            furniture.push(rec);
            return rec;
        },
        async listFurnitureByCharacter(charId) {
            return furniture.filter((f) => f.character_id === charId);
        },
    };
}

function createMainHarness({ mana = 100, inventoryAddFail = false, talentMods = null, xpCalls = null } = {}) {
    const events = new Map();
    const onClientMap = new Map();
    const exportsMap = new Map();
    const emitted = [];
    const playerEmits = [];
    const notifications = [];
    let currentMana = mana;
    let regenPaused = false;
    const consumeCalls = [];
    const refundCalls = [];
    const regenCalls = [];
    let reloadCallback = null;
    const fakeDb = createFakeDb();

    const EventBus = {
        on(name, fn) {
            if (!events.has(name)) events.set(name, []);
            events.get(name).push(fn);
        },
        off(name, fn) {
            const list = events.get(name);
            if (!list) return;
            events.set(name, list.filter((x) => x !== fn));
        },
        onClient(name, fn) {
            if (!onClientMap.has(name)) onClientMap.set(name, []);
            onClientMap.get(name).push(fn);
        },
        offClient() {},
        emit(name, ...args) {
            emitted.push({ name, args });
            if (name === 'viccs:ui:notify') notifications.push(args);
            const list = events.get(name) || [];
            for (const fn of list) {
                fn(...args);
            }
        },
    };

    const invItems = new Map();
    const inventoryApi = {
        inventory: {
            async add(_player, itemId, qty) {
                if (inventoryAddFail) throw Object.assign(new Error('inventory full'), { code: 'HMP_INVENTORY_FULL' });
                invItems.set(itemId, (invItems.get(itemId) || 0) + qty);
                return true;
            },
            async remove(_player, itemId, qty) {
                invItems.set(itemId, Math.max(0, (invItems.get(itemId) || 0) - qty));
                return qty;
            },
            async count(_player, itemId) {
                return invItems.get(itemId) || 0;
            },
        },
    };

    const needsApi = {
        needs: {
            async consumeMana(_player, amount) {
                consumeCalls.push(amount);
                if (currentMana < amount) {
                    return { ok: false, remaining: currentMana, mana: currentMana, reason: 'Mana insuficiente' };
                }
                currentMana -= amount;
                return { ok: true, spent: amount, remaining: currentMana, mana: currentMana };
            },
            async refundMana(_player, amount, reason) {
                refundCalls.push({ amount, reason });
                currentMana += amount;
                return { ok: true, refunded: amount, remaining: currentMana };
            },
            setManaRegenPaused(_player, paused) {
                regenPaused = Boolean(paused);
                regenCalls.push(Boolean(paused));
                return true;
            },
        },
    };

    const talentsApi = {
        talents: {
            async getPlayerModifiers() {
                return talentMods;
            },
        },
    };

    const viccsCore = {
        config: {
            load: () => JSON.parse(JSON.stringify(defaultConfig)),
        },
        safeImport(name) {
            if (name === 'viccs-needs') return needsApi;
            if (name === 'viccs-talents') return talentsApi;
            if (name === 'viccs-core') return viccsCore;
            if (name === 'hmp-inventory') return inventoryApi;
            return null;
        },
        balance: {
            resolveOverridesDir: () => path.join(ROOT, 'data', 'overrides'),
            createOverrideWatcher(opts) {
                if (opts.overrideFile === 'viccs-lifeskills.json') reloadCallback = opts.onReload;
                return { start() {}, stop() {} };
            },
        },
        registry: { register() {}, setReady() {} },
        xp: {
            async grant(payload) {
                if (Array.isArray(xpCalls)) xpCalls.push(payload);
                return { ok: true, granted: true, amount: payload.amount };
            },
        },
        calendar: {
            getModifiers: () => ({ season: 'autumn', herbologyYield: 1.15, classXpMult: 1.1, rareDropChanceBonus: 0.05 }),
        },
    };

    const toolsApi = {
        async getEquippedTool() {
            return { instanceId: 't1', itemId: 'ls_axe_t1', toolType: 'axe', tier: 1, durability: 50, broken: false };
        },
        async wearTool() {
            return { ok: true, durability: 49 };
        },
    };

    const worldNodes = {
        nodes: new Map(),
        registerNode(def) { this.nodes.set(def.id, def); return { ok: true }; },
        removeNode(id) { this.nodes.delete(id); },
        markHarvested() {},
    };

    const viccsItems = {
        catalog: { get: () => null, label: (id) => id },
        tools: toolsApi,
        worldNodes,
    };

    let bookProvider = null;
    const viccsUi = {
        book: {
            registerPageProvider(p) { bookProvider = p; },
        },
    };

    const fakeMysql = {
        async query() { return []; },
        async execute() { return { affectedRows: 1 }; },
    };

    const prevGlobals = {
        Imports: global.Imports,
        Events: global.Events,
        Exports: global.Exports,
    };

    const mainPath = require.resolve(path.join(LS_DIR, 'server', 'main.js'));
    const dbPath = require.resolve(path.join(LS_DIR, 'server', 'database.js'));
    const origDbMod = require.cache[dbPath];
    delete require.cache[mainPath];
    require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: { createLifeSkillsDatabase: () => fakeDb },
    };

    global.Imports = {
        get(name) {
            if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } };
            if (name === 'hmp-mysql') return fakeMysql;
            if (name === 'hmp-inventory') return inventoryApi;
            if (name === 'viccs-core') return viccsCore;
            if (name === 'viccs-items') return viccsItems;
            if (name === 'viccs-ui') return viccsUi;
            return null;
        },
    };
    global.Events = EventBus;
    global.Exports = {
        register(name, val) { exportsMap.set(name, val); },
    };

    try {
        require(mainPath);
    } finally {
        if (origDbMod) require.cache[dbPath] = origDbMod;
        else delete require.cache[dbPath];
    }

    const player = {
        id: 1,
        characterId: 42,
        position: { x: 0, y: 0, z: 0 },
        getPosition() { return this.position; },
        emit(name, payload) {
            playerEmits.push({ name, payload: typeof payload === 'string' ? JSON.parse(payload) : payload });
        },
    };

    return {
        EventBus,
        exportsMap,
        emitted,
        playerEmits,
        notifications,
        consumeCalls,
        refundCalls,
        regenCalls,
        getMana: () => currentMana,
        isRegenPaused: () => regenPaused,
        getBookProvider: () => bookProvider,
        getReloadCallback: () => reloadCallback,
        player,
        setConfigReloadValue(next) {
            viccsCore.config.load = () => next;
        },
        cleanup() {
            EventBus.emit('resourceStop', 'viccs-lifeskills');
            global.Imports = prevGlobals.Imports;
            global.Events = prevGlobals.Events;
            global.Exports = prevGlobals.Exports;
            delete require.cache[mainPath];
        },
    };
}

test('computeGatherManaCost respeita cadeia, tier, desabilitação, desconto de talentos e piso >= 1', () => {
    assert.equal(computeGatherManaCost({ skillId: 'herbology', tier: 1, config: defaultConfig }), 6);
    assert.equal(computeGatherManaCost({ skillId: 'woodcutting', tier: 1, config: defaultConfig }), 8);
    assert.equal(computeGatherManaCost({ skillId: 'mining', tier: 1, config: defaultConfig }), 10);
    assert.equal(computeGatherManaCost({ skillId: 'mining', tier: 3, config: defaultConfig }), 16);

    const disabledCfg = { ...defaultConfig, mana: { ...defaultConfig.mana, enabled: false } };
    assert.equal(computeGatherManaCost({ skillId: 'mining', tier: 5, config: disabledCfg }), 0);

    assert.equal(
        computeGatherManaCost({ skillId: 'mining', tier: 1, config: defaultConfig, talentModifiers: { spells: { manaCostMult: 0.7 } } }),
        7,
    );
    // Clamp mínimo de multiplicador 0.55 e máximo 1.6
    assert.equal(
        computeGatherManaCost({ skillId: 'mining', tier: 1, config: defaultConfig, talentModifiers: { spells: { manaCostMult: 0.1 } } }),
        6,
    );
    assert.equal(
        computeGatherManaCost({ skillId: 'mining', tier: 1, config: defaultConfig, talentModifiers: { spells: { manaCostMult: 5 } } }),
        16,
    );
    // Piso >= 1 quando mana.enabled === true
    const zeroBaseCfg = {
        ...defaultConfig,
        mana: { ...defaultConfig.mana, baseCostBySkill: { herbology: 0 }, tierStepCost: 0 },
    };
    assert.equal(computeGatherManaCost({ skillId: 'herbology', tier: 1, config: zeroBaseCfg }), 1);
});

test('labels PT-BR canônicos para skills e ferramentas', () => {
    assert.equal(TOOL_TYPE_LABELS_PT.axe, 'Machado');
    assert.equal(TOOL_TYPE_LABELS_PT.pickaxe, 'Picareta');
    assert.equal(TOOL_TYPE_LABELS_PT.sickle, 'Foice');
    assert.equal(formatToolLabelPt('ls_axe_t1'), 'Machado (T1)');
    assert.equal(formatToolLabelPt('pickaxe_t3'), 'Picareta (T3)');
    assert.equal(formatToolLabelPt('ls_sickle_t2'), 'Foice (T2)');
    assert.equal(formatToolLabelPt('axe'), 'Machado');
    assert.equal(formatSkillLabelPt('woodcutting'), 'Corte de Madeira');
});

test('balance.manifest.json sem BOM, válido, PT-BR e defaults sincronizados com default.json', () => {
    const rawBuf = fs.readFileSync(manifestPath);
    assert.ok(!(rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf), 'balance.manifest.json não pode ter BOM');
    const manifest = JSON.parse(rawBuf.toString('utf8'));
    assert.equal(manifest.hotReload, true);
    assert.equal(manifest.restartRequired, false);

    const requiredPaths = [
        'mana.enabled',
        'mana.tierStepCost',
        'mana.talentDiscountEnabled',
        'mana.pauseRegenWhileGathering',
        'mana.baseCostBySkill.herbology',
        'mana.baseCostBySkill.mining',
        'mana.baseCostBySkill.woodcutting',
        'integration.characterXpRatio',
        'integration.applyTalentModifiers',
        'integration.applySeasonModifiers',
        'integration.applyEconomyModifiers',
        'integration.furniturePlaceXp',
        'gather.progressMsBase',
        'gather.respawnSec',
        'gather.interactRadiusCm',
    ];

    for (const p of requiredPaths) {
        const field = manifest.fields.find((f) => f.path === p);
        assert.ok(field, `Campo ausente no manifesto: ${p}`);
        assert.deepEqual(field.default, readPath(defaultConfig, p), `Default divergente para ${p}`);
        assert.ok(!/woodcutting/i.test(field.label), `Label não pode expor 'woodcutting' cru: ${field.label}`);
    }

    const wcField = manifest.fields.find((f) => f.path === 'mana.baseCostBySkill.woodcutting');
    assert.equal(wcField.label, 'Custo base de mana — Corte de Madeira');
});

test('main.js: bloqueia coleta sem mana em PT-BR e não expõe TRADE SKILLS no eyebrow', async () => {
    const h = createMainHarness({ mana: 3 });
    try {
        h.EventBus.emit('resourceStart', 'viccs-lifeskills');
        await new Promise((r) => setTimeout(r, 20));
        const bp = h.getBookProvider();
        assert.ok(bp, 'Book provider deve ser registrado no resourceStart');
        assert.equal(bp.eyebrow, 'OFÍCIOS & ARTESANATO • ACCIO');
        const resolved = await bp.resolve(h.player);
        assert.equal(resolved.eyebrow, 'OFÍCIOS & ARTESANATO • ACCIO');

        const woodNode = h.exportsMap.get('stations').listNodes().find((n) => (n.skillId || n.skill) === 'woodcutting');
        assert.ok(woodNode, 'Nó de woodcutting deve existir');

        h.EventBus.emit('viccs:worldInteraction:triggered', { player: h.player, id: woodNode.id });
        await new Promise((r) => setTimeout(r, 40));

        assert.equal(h.getMana(), 3);
        const cancelEvt = h.emitted.find((e) => e.name === 'viccs:lifeskill:gatherCancelled');
        assert.ok(cancelEvt, 'Deve emitir gatherCancelled');
        assert.equal(cancelEvt.args[0].reason, 'insufficient_mana');
        const msg = h.notifications[0]?.[1]?.description || '';
        assert.match(msg, /Mana insuficiente \(3 \/ \d+ necessários\)/);
    } finally {
        h.cleanup();
    }
});

test('main.js: consome mana, pausa/despausa regen e estorna 100% sem dobro em movimento e falha de entrega', async () => {
    // 1) Cancelamento por movimento
    const hMove = createMainHarness({ mana: 50, talentMods: { spells: { manaCostMult: 0.75 } } });
    try {
        const woodNode = hMove.exportsMap.get('stations').listNodes().find((n) => (n.skillId || n.skill) === 'woodcutting' && (n.tier || 1) === 1);
        hMove.EventBus.emit('viccs:worldInteraction:triggered', { player: hMove.player, id: woodNode.id });
        await new Promise((r) => setTimeout(r, 40));

        assert.equal(hMove.consumeCalls.length, 1);
        assert.equal(hMove.consumeCalls[0], 6); // 8 * 0.75 = 6
        assert.equal(hMove.isRegenPaused(), true);
        assert.equal(hMove.getMana(), 44);
        const started = hMove.playerEmits.find((e) => e.name === 'viccs:lifeskill:gatherStarted');
        assert.equal(started.payload.manaCost, 6);

        // Move jogador > 90cm e dispara cancelamento + disconnect duplicado
        hMove.player.position = { x: 250, y: 0, z: 0 };
        await new Promise((r) => setTimeout(r, 220));
        hMove.EventBus.emit('playerDisconnect', hMove.player);
        await new Promise((r) => setTimeout(r, 20));

        assert.equal(hMove.refundCalls.length, 1, 'Nunca pode estornar mana em dobro');
        assert.equal(hMove.refundCalls[0].amount, 6);
        assert.equal(hMove.getMana(), 50);
        assert.equal(hMove.isRegenPaused(), false);
    } finally {
        hMove.cleanup();
    }

    // 2) Falha na entrega de item -> estorno total + despausa regen
    const hFail = createMainHarness({ mana: 50, inventoryAddFail: true });
    try {
        const woodNode = hFail.exportsMap.get('stations').listNodes().find((n) => (n.skillId || n.skill) === 'woodcutting' && (n.tier || 1) === 1);
        const origMs = Number(woodNode.progressMs) || 2200;
        hFail.EventBus.emit('viccs:worldInteraction:triggered', { player: hFail.player, id: woodNode.id });
        await new Promise((r) => setTimeout(r, origMs + 350));

        assert.equal(hFail.refundCalls.length, 1);
        assert.equal(hFail.refundCalls[0].amount, 8);
        assert.equal(hFail.getMana(), 50);
        assert.equal(hFail.isRegenPaused(), false);
    } finally {
        hFail.cleanup();
    }

    // 3) Sucesso -> manaSpent no evento gathered e regen despausada sem estorno
    const hOk = createMainHarness({ mana: 50 });
    try {
        const woodNode = hOk.exportsMap.get('stations').listNodes().find((n) => (n.skillId || n.skill) === 'woodcutting' && (n.tier || 1) === 1);
        const origMs = Number(woodNode.progressMs) || 2200;
        hOk.EventBus.emit('viccs:worldInteraction:triggered', { player: hOk.player, id: woodNode.id });
        await new Promise((r) => setTimeout(r, origMs + 350));

        assert.equal(hOk.refundCalls.length, 0);
        assert.equal(hOk.getMana(), 42);
        assert.equal(hOk.isRegenPaused(), false);
        const gathered = hOk.playerEmits.find((e) => e.name === 'viccs:lifeskill:gathered');
        assert.ok(gathered, 'Deve emitir viccs:lifeskill:gathered');
        assert.equal(gathered.payload.manaSpent, 8);
    } finally {
        hOk.cleanup();
    }
});

test('main.js: balanceWatcher onReload propaga config.gather para proceduralNodes', () => {
    const h = createMainHarness();
    try {
        const nextCfg = JSON.parse(JSON.stringify(defaultConfig));
        nextCfg.gather = { progressMsBase: 3300, respawnSec: 240, interactRadiusCm: 750 };
        h.setConfigReloadValue(nextCfg);
        const reload = h.getReloadCallback();
        assert.equal(typeof reload, 'function');
        reload({});
        const reloadedEvt = h.emitted.find((e) => e.name === 'viccs:lifeskill:configReloaded');
        assert.ok(reloadedEvt, 'Deve emitir configReloaded');
        assert.equal(reloadedEvt.args[0].config.gather.respawnSec, 240);
    } finally {
        h.cleanup();
    }
});

test('proceduralNodes.updateConfig atualiza respawnSec, raios e progressMs em hot-reload', () => {
    const reg = createProceduralNodeRegistry({
        getWorldNodes: () => ({ registerNode() { return { ok: true }; }, removeNode() {} }),
    });
    const res = reg.registerCandidate(
        { id: 1, characterId: 10, position: { x: 0, y: 0, z: 0 } },
        { skillId: 'woodcutting', x: 100, y: 0, z: 0 },
    );
    assert.equal(res.ok, true);
    const upd = reg.updateConfig({ respawnSec: 300, radiusCm: 800, promptDistanceCm: 800, progressMs: 3100 });
    assert.equal(upd.ok, true);
    assert.equal(upd.respawnSec, 300);
    assert.equal(upd.updatedNodes, 1);
    const node = reg.getNode(res.id);
    assert.equal(node.respawnSec, 300);
    assert.equal(node.radius, 800);
    assert.equal(node.promptDistance, 800);
    assert.equal(node.progressMs, 3100);
    reg.stop();
});

test('service.js: XP de personagem, talentos, calendário, economia e bloqueio de Cristais', async () => {
    const xpCalls = [];
    const db = createFakeDb();
    const inv = new Map([['ls_dittany_raw', 10]]);
    const service = createLifeSkillService({
        database: db,
        config: defaultConfig,
        getInventoryApi: () => ({
            inventory: {
                async add(_p, id, qty) { inv.set(id, (inv.get(id) || 0) + qty); return true; },
                async remove(_p, id, qty) { inv.set(id, Math.max(0, (inv.get(id) || 0) - qty)); return qty; },
                async count(_p, id) { return inv.get(id) || 0; },
            },
        }),
        getToolsApi: () => ({
            async getEquippedTool() {
                return { instanceId: 't1', itemId: 'ls_sickle_t1', toolType: 'sickle', tier: 1, durability: 20, broken: false };
            },
            async wearTool() { return { ok: true, durability: 19 }; },
        }),
        getEconomyApi: () => ({
            policy: {
                computeStationFee: (base) => Math.round(base * 1.25),
                computeRepairCost: (miss, max, base) => Math.round(base * (miss / max) * 1.5),
                async debitWithGuardrail() { return { ok: true }; },
            },
        }),
        getTalentsApi: () => ({
            talents: {
                async getPlayerModifiers() {
                    return { xp: { sourceMult: { item_collected: 1.5 } } };
                },
            },
        }),
        getXpApi: () => ({
            async grant(payload) {
                xpCalls.push(payload);
                return { ok: true, granted: true, amount: payload.amount };
            },
        }),
        rng: () => 0.1,
    });

    const player = { id: 1, characterId: 99 };
    // Economia viva nas taxas e reparo
    assert.equal(service.computeStationFee({ id: 'st_hm', hub: 'hogsmeade', feeGalleons: 20 }), 25);
    assert.equal(service.computeStationFee({ id: 'st_hw', hub: 'hogwarts', feeGalleons: 20 }), 0);
    assert.equal(service.computeRepairCost(50, 100, 40), 30);

    // Coleta com talento 1.5x + calendário 1.1x (qty e XP) + XP de personagem (0.25)
    const g1 = await service.gatherFromNode(
        player,
        { id: 'n1', skillId: 'herbology', tier: 1, xp: 40, drops: [{ itemId: 'ls_dittany_raw', min: 2, max: 2 }] },
        { calendarModifiers: { season: 'autumn', herbologyYield: 2.0, classXpMult: 1.0 } },
    );
    assert.equal(g1.ok, true);
    assert.equal(g1.items[0].qty, 4);
    assert.equal(g1.xpResult.amount, 60); // 40 * 1.5 talento
    assert.equal(xpCalls.length, 1);
    assert.equal(xpCalls[0].source, 'item_collected');
    assert.equal(xpCalls[0].amount, 15); // 60 * 0.25

    // Desabilita sazonalidade e economia
    service.updateConfig({
        ...defaultConfig,
        integration: { ...defaultConfig.integration, applySeasonModifiers: false, applyEconomyModifiers: false },
    });
    assert.equal(service.computeStationFee({ id: 'st_hm', hub: 'hogsmeade', feeGalleons: 20 }), 20);
    assert.equal(service.computeRepairCost(50, 100, 40), 20);
    const g2 = await service.gatherFromNode(
        player,
        { id: 'n2', skillId: 'herbology', tier: 1, xp: 20, drops: [{ itemId: 'ls_dittany_raw', min: 2, max: 2 }] },
        { calendarModifiers: { season: 'autumn', herbologyYield: 2.0 } },
    );
    assert.equal(g2.ok, true);
    assert.equal(g2.items[0].qty, 2, 'Com applySeasonModifiers=false não deve multiplicar rendimento');
    assert.equal(g2.seasonModifiers, undefined);

    // Bloqueio de Cristais
    const bad = await service.gatherFromNode(
        player,
        { id: 'n3', skillId: 'herbology', tier: 1, drops: [{ itemId: 'ls_dittany_raw', min: 1, max: 1 }] },
        { talentModifiers: { crystalAllowed: true } },
    );
    assert.equal(bad.ok, false);
    assert.equal(bad.code, 'CRYSTALS_FORBIDDEN');

    // Mensagem PT-BR sem termo cru 'axe'
    const serviceWrongTool = createLifeSkillService({
        database: db,
        config: defaultConfig,
        getToolsApi: () => ({ async getEquippedTool() { return null; } }),
    });
    const noTool = await serviceWrongTool.gatherFromNode(player, {
        id: 'n_wood',
        skillId: 'woodcutting',
        tier: 1,
        requiredTool: 'ls_axe_t1',
        drops: [{ itemId: 'ls_ash_log', min: 1, max: 1 }],
    });
    assert.equal(noTool.ok, false);
    assert.match(noTool.reason, /Machado/);
    assert.ok(!/\baxe\b/i.test(noTool.reason));
});

test('placeCraftedFurniture emite viccs:lifeskill:furniturePlaced com ref idempotente e xp', async () => {
    const db = createFakeDb();
    const emitted = [];
    const inv = new Map([['ls_wooden_bench_t1', 1]]);
    const res = await placeCraftedFurniture({
        player: { id: 1, characterId: 77, name: 'Test' },
        characterId: 77,
        itemId: 'ls_wooden_bench_t1',
        position: { x: 10, y: 20, z: 30 },
        invApi: {
            inventory: {
                async count(_p, id) { return inv.get(id) || 0; },
                async remove(_p, id, qty) { inv.set(id, (inv.get(id) || 0) - qty); return true; },
                async add(_p, id, qty) { inv.set(id, (inv.get(id) || 0) + qty); return true; },
            },
        },
        builderApi: {
            async placeProp(_p, input) { return { ok: true, propId: input.propId, prop: input }; },
        },
        database: db,
        events: { emit: (name, payload) => emitted.push({ name, payload }) },
        furniturePlaceXp: 12,
    });
    assert.equal(res.ok, true);
    const evt = emitted.find((e) => e.name === 'viccs:lifeskill:furniturePlaced');
    assert.ok(evt, 'Deve emitir viccs:lifeskill:furniturePlaced');
    assert.equal(evt.payload.characterId, 77);
    assert.equal(evt.payload.itemId, 'ls_wooden_bench_t1');
    assert.equal(evt.payload.propId, res.propId);
    assert.equal(evt.payload.xp, 12);
    assert.ok(evt.payload.ref && evt.payload.ref.startsWith('ls:furn:77:'));
});
