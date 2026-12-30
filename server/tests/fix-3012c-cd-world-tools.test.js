// ═══════════════════════════════════════════════════════════════
// Fix 3012c — Frentes C e D (Interacao de Mundo + Ferramentas)
// Testes unitarios completos de:
//   - world-nodes.default.json (nodes: [] vazio, Alt+F default)
//   - worldInteractionService (Alt+F forcado, cooldown,
//     requiredTool, ciclo harvest->remove beacon->respawn->
//     re-register beacon, override, stop() limpa timers)
//   - toolDurabilityService (equip/unequip em viccs:equippedTools
//     sem tocar GEAR_SLOTS, desgaste preservando instanceId,
//     rare/arcane/legendary nunca quebram definitivamente,
//     repairTool via debitWithGuardrail + material, recusa sem
//     Galeoes/material sem perder item)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const defaultNodesConfig = require('../resources/viccs-items/config/world-nodes.default.json');
const {
    createWorldInteractionService,
    normalizeWorldNode,
} = require('../resources/viccs-items/server/worldInteractionService');
const {
    NON_DESTRUCTIBLE_RARITIES,
    EQUIPPED_TOOLS_METADATA_KEY,
    computeRepairQuote,
    createToolDurabilityService,
} = require('../resources/viccs-items/server/toolDurabilityService');

function createMockEvents() {
    const log = [];
    const listeners = new Map();
    return {
        log,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, payload) {
            log.push({ name, payload });
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(payload);
        },
    };
}

function createFakeTimers() {
    let nextId = 1;
    const timers = new Map();
    return {
        timers,
        setTimeoutFn(fn, ms) {
            const id = nextId++;
            timers.set(id, { id, fn, ms });
            return id;
        },
        clearTimeoutFn(id) {
            timers.delete(id);
        },
        fireAll() {
            const pending = [...timers.values()];
            timers.clear();
            for (const t of pending) t.fn();
        },
    };
}

function createFakeInteractApi() {
    const registered = new Map();
    const unregisterCalls = [];
    return {
        registered,
        unregisterCalls,
        points: {
            register(def) {
                registered.set(def.id, def);
                return () => {
                    unregisterCalls.push(def.id);
                    return registered.delete(def.id);
                };
            },
            unregister(id) {
                unregisterCalls.push(id);
                return registered.delete(id);
            },
        },
    };
}

function createFakeCore({ charId = 42, initialMeta = {} } = {}) {
    const charMeta = new Map();
    for (const [k, v] of Object.entries(initialMeta)) {
        charMeta.set(`${charId}:${k}`, structuredClone(v));
    }
    const touchedKeys = [];
    return {
        touchedKeys,
        characters: {
            active() { return { id: charId }; },
        },
        metadata: {
            async getCharacter(id, key) {
                const v = charMeta.get(`${id}:${key}`);
                return v === undefined ? undefined : structuredClone(v);
            },
            async setCharacter(id, key, value) {
                touchedKeys.push(key);
                charMeta.set(`${id}:${key}`, structuredClone(value));
                return structuredClone(value);
            },
        },
        peek(id, key) {
            return charMeta.get(`${id}:${key}`);
        },
    };
}

function createFakeInventory(initialItems = []) {
    const items = initialItems.map((it) => ({
        source: 'custom',
        slot: it.slot,
        name: it.name,
        amount: it.amount ?? 1,
        kind: it.kind,
        equipSlot: it.equipSlot,
        metadata: structuredClone(it.metadata || {}),
    }));

    function sameMeta(a, b) {
        const ka = Object.keys(a || {}).sort();
        const kb = Object.keys(b || {}).sort();
        if (ka.length !== kb.length) return false;
        return ka.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
    }

    function nextFreeSlot() {
        const used = new Set(items.map((r) => r.slot));
        let s = 1;
        while (used.has(s)) s++;
        return s;
    }

    return {
        items,
        inventory: {
            async get() {
                return { custom: items.map((r) => ({ ...r, metadata: structuredClone(r.metadata) })) };
            },
            async count(_player, name) {
                return items.filter((r) => r.name === name).reduce((acc, r) => acc + r.amount, 0);
            },
            async add(_player, name, amount = 1, opts = {}) {
                const meta = structuredClone(opts.metadata || {});
                const stack = items.find((r) => r.name === name && sameMeta(r.metadata, meta));
                if (stack && !meta.instanceId) {
                    stack.amount += amount;
                } else {
                    items.push({ source: 'custom', slot: nextFreeSlot(), name, amount, metadata: meta });
                }
                return amount;
            },
            async remove(_player, name, amount = 1, opts = {}) {
                const filterMeta = opts && opts.metadata ? opts.metadata : null;
                let left = amount;
                for (let i = items.length - 1; i >= 0 && left > 0; i--) {
                    const row = items[i];
                    if (row.name !== name) continue;
                    if (filterMeta && !sameMeta(row.metadata, filterMeta)) continue;
                    const take = Math.min(left, row.amount);
                    row.amount -= take;
                    left -= take;
                    if (row.amount <= 0) items.splice(i, 1);
                }
                if (left > 0) throw new Error(`Not enough ${name}`);
                return amount;
            },
            async move(_player, fromSlot, toSlot) {
                const src = items.find((r) => r.slot === fromSlot);
                if (!src || items.some((r) => r.slot === toSlot)) return false;
                src.slot = toSlot;
                return true;
            },
        },
    };
}

function createFakeEconomy({ initialBalance = 100 } = {}) {
    let balance = initialBalance;
    const debits = [];
    const seenRefs = new Set();
    return {
        getBalance: () => balance,
        debits,
        policy: {
            async debitWithGuardrail(_player, amount, opts = {}) {
                const ref = opts.ref || opts.reference || '';
                if (ref && seenRefs.has(ref)) {
                    return { ok: true, idempotent: true, amount };
                }
                if (balance < amount) {
                    return { ok: false, code: 'INSUFFICIENT_FUNDS', reason: 'Saldo insuficiente.' };
                }
                balance -= amount;
                if (ref) seenRefs.add(ref);
                debits.push({ amount, ref, opts });
                return { ok: true, amount, balance };
            },
            async creditWithGuardrail(_player, amount) {
                balance += amount;
                return { ok: true, amount, balance };
            },
        },
    };
}

// ── Frente C: world-nodes.default.json + worldInteractionService ──────────────

test('world-nodes.default.json inicia vazio e travado em Alt+F (standalonePrompt: false)', () => {
    assert.deepEqual(defaultNodesConfig.nodes, []);
    assert.equal(defaultNodesConfig.defaults.interactionKey, 'alt+f');
    assert.equal(defaultNodesConfig.defaults.standalonePrompt, false);
});

test('worldInteractionService: forca Alt+F e standalonePrompt: false mesmo se definicao pedir F direto', () => {
    const normalized = normalizeWorldNode({
        id: 'herb.dittany.1',
        kind: 'node',
        subtype: 'herb',
        label: '<b>Ditamo Selvagem</b>',
        position: { x: 100, y: 200, z: 300 },
        radius: 200,
        promptDistance: 500, // clampado ao radius
        interactionKey: 'f',
        standalonePrompt: true,
    });
    assert.equal(normalized.ok, true);
    assert.equal(normalized.forcedAltF, true);
    assert.equal(normalized.node.interactionKey, 'alt+f');
    assert.equal(normalized.node.standalonePrompt, false);
    assert.equal(normalized.node.label, 'Ditamo Selvagem');
    assert.equal(normalized.node.promptDistance, 200);

    const invalid = normalizeWorldNode({ id: 'bad id!', kind: 'node', subtype: 'ore', position: { x: 0, y: 0, z: 0 } });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.reason, 'invalid_id');
});

test('worldInteractionService: cooldown, requiredTool, callbacks, ciclo harvest -> beacon off -> respawn -> beacon on e stop()', async () => {
    let clock = 50_000;
    const events = createMockEvents();
    const fakeTimers = createFakeTimers();
    const interactApi = createFakeInteractApi();
    const nodeHits = [];
    const stationHits = [];

    const svc = createWorldInteractionService({
        defaultNodesConfig,
        getInteractApi: () => interactApi,
        events,
        now: () => clock,
        setTimeoutFn: fakeTimers.setTimeoutFn,
        clearTimeoutFn: fakeTimers.clearTimeoutFn,
        onNodeInteract: (ctx) => nodeHits.push(ctx.nodeId),
        onStationInteract: (ctx) => stationHits.push(ctx.nodeId),
    });

    const nodeReg = svc.registerNode({
        id: 'ore.moonstone.1',
        kind: 'node',
        subtype: 'ore',
        label: 'Veio de Pedra da Lua',
        position: { x: 1000, y: 2000, z: 300 },
        cooldownMs: 3000,
        respawnSec: 30,
        requiredTool: 'iron_pickaxe',
        standalonePrompt: true, // deve ser forcado para false
        interactionKey: 'f',    // deve ser forcado para alt+f
    });
    assert.equal(nodeReg.ok, true);
    assert.equal(nodeReg.forcedAltF, true);
    assert.equal(nodeReg.node.standalonePrompt, false);
    assert.equal(nodeReg.node.interactionKey, 'alt+f');

    svc.registerNode({
        id: 'station.cauldron.1',
        kind: 'station',
        subtype: 'cauldron',
        label: 'Caldeirao de Estanho',
        position: { x: 1200, y: 2100, z: 300 },
        respawnSec: 0,
    });

    const registeredOre = interactApi.registered.get('ore.moonstone.1');
    assert.ok(registeredOre);
    assert.equal(registeredOre.standalonePrompt, false);
    assert.equal(registeredOre.interactionKey, 'alt+f');

    // Beacon diegetico foi registrado
    const regEvents = events.log.filter((e) => e.name === 'viccs:worldDrops:register');
    assert.equal(regEvents.length, 2);
    assert.equal(regEvents[0].payload.id, 'world:ore.moonstone.1');

    // Sem ferramenta -> negado
    const missingTool = await registeredOre.onInteract({ player: { id: 1 } });
    assert.equal(missingTool.ok, false);
    assert.equal(missingTool.reason, 'missing_tool');
    assert.equal(nodeHits.length, 0);

    // Com ferramenta quebrada -> negado
    const brokenTool = await registeredOre.onInteract({
        player: { id: 1, equippedTools: { main: { itemId: 'iron_pickaxe', broken: true, durability: 0 } } },
    });
    assert.equal(brokenTool.ok, false);
    assert.equal(brokenTool.reason, 'tool_broken');

    // Com ferramenta valida -> dispara evento + callback
    const okInteract = await registeredOre.onInteract({
        player: { id: 1, equippedTools: { main: { itemId: 'iron_pickaxe', broken: false, durability: 50 } } },
    });
    assert.equal(okInteract.ok, true);
    assert.deepEqual(nodeHits, ['ore.moonstone.1']);
    assert.equal(events.log.some((e) => e.name === 'viccs:worldInteraction:triggered' && e.payload.nodeId === 'ore.moonstone.1'), true);

    // Cooldown ativo -> negado
    clock += 1000;
    const onCooldown = await registeredOre.onInteract({
        player: { id: 1, equippedTools: { main: { itemId: 'iron_pickaxe', broken: false, durability: 50 } } },
    });
    assert.equal(onCooldown.ok, false);
    assert.equal(onCooldown.reason, 'cooldown');

    // Estacao dispara onStationInteract
    const stRes = await interactApi.registered.get('station.cauldron.1').onInteract({ player: { id: 1 } });
    assert.equal(stRes.ok, true);
    assert.deepEqual(stationHits, ['station.cauldron.1']);

    // markHarvested -> remove beacon + agenda respawn
    const harvested = svc.markHarvested('ore.moonstone.1');
    assert.equal(harvested.ok, true);
    assert.equal(harvested.diegeticRemoved, true);
    assert.equal(events.log.some((e) => e.name === 'viccs:worldDrops:remove' && e.payload.id === 'world:ore.moonstone.1'), true);
    assert.equal(fakeTimers.timers.size, 1);

    // Durante respawn, interacao e bloqueada mesmo apos cooldown
    clock += 5000;
    const respawning = await registeredOre.onInteract({
        player: { id: 1, equippedTools: { main: { itemId: 'iron_pickaxe', broken: false, durability: 50 } } },
    });
    assert.equal(respawning.ok, false);
    assert.equal(respawning.reason, 'respawning');

    // Dispara respawn -> re-registra beacon
    clock += 30_000;
    fakeTimers.fireAll();
    const afterRespawnRegs = events.log.filter((e) => e.name === 'viccs:worldDrops:register' && e.payload.id === 'world:ore.moonstone.1');
    assert.equal(afterRespawnRegs.length, 2);
    assert.equal(events.log.some((e) => e.name === 'viccs:worldInteraction:respawned'), true);

    // stop() cancela timers pendentes e remove registros
    svc.markHarvested('ore.moonstone.1');
    assert.equal(fakeTimers.timers.size, 1);
    svc.stop();
    assert.equal(fakeTimers.timers.size, 0);
    assert.equal(interactApi.registered.size, 0);
    assert.equal(svc.getStats().diegeticActive, 0);
});

test('worldInteractionService: reload() le overridePath e mantem Alt+F', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-nodes-'));
    const overrideFile = path.join(tmpDir, 'viccs-world-nodes.json');
    try {
        fs.writeFileSync(overrideFile, JSON.stringify({
            nodes: [
                {
                    id: 'tree.ash.1',
                    kind: 'node',
                    subtype: 'tree',
                    label: 'Freixo',
                    position: { x: 1, y: 2, z: 3 },
                    standalonePrompt: true,
                },
            ],
        }));
        const svc = createWorldInteractionService({ defaultNodesConfig, overridePath: overrideFile });
        assert.equal(svc.list().length, 1);
        assert.equal(svc.get('tree.ash.1').standalonePrompt, false);
        assert.equal(svc.get('tree.ash.1').interactionKey, 'alt+f');
        svc.stop();
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// ── Frente D: toolDurabilityService ───────────────────────────────────────────

test('toolDurabilityService: equip/unequip em viccs:equippedTools sem tocar GEAR_SLOTS nem viccs:lastEquippedGear', async () => {
    const events = createMockEvents();
    const core = createFakeCore({
        charId: 99,
        initialMeta: { 'viccs:lastEquippedGear': { Back: { itemId: 'Back_001_Basic' } } },
    });
    const inv = createFakeInventory([
        {
            slot: 3,
            name: 'rare_sickle',
            amount: 1,
            metadata: { instanceId: 'tool-inst-001', durability: 50, maxDurability: 50, tier: 3, quality: 'fine' },
        },
        {
            slot: 4,
            name: 'spider_fang',
            amount: 5,
            metadata: {},
        },
    ]);
    const catalog = {
        rare_sickle: { id: 'rare_sickle', label: 'Foice de Prata', kind: 'tool', equipSlot: 'Tool', rarity: 'rare', durabilityMax: 50, buyPrice: 80 },
        spider_fang: { id: 'spider_fang', label: 'Presa de Aranha', kind: 'item', rarity: 'common' },
    };

    const svc = createToolDurabilityService({
        getCoreApi: () => core,
        getInventoryApi: () => inv,
        getCatalogApi: () => ({ get: (id) => catalog[id] || null }),
        events,
    });

    const player = { id: 10 };

    // Nao pode equipar em slot reservado HL (ex: Back / Head)
    const reserved = await svc.equipTool(player, 'tool-inst-001', 'Back');
    assert.equal(reserved.ok, false);
    assert.equal(reserved.code, 'INVALID_TOOL_SLOT');

    // Nao pode equipar item que nao e ferramenta
    const notTool = await svc.equipTool(player, 4, 'main');
    assert.equal(notTool.ok, false);
    assert.equal(notTool.code, 'NOT_A_TOOL');

    // Equipa ferramenta no slot main
    const eq = await svc.equipTool(player, 'tool-inst-001', 'main');
    assert.equal(eq.ok, true);
    assert.equal(core.touchedKeys.includes('viccs:lastEquippedGear'), false);
    assert.equal(core.touchedKeys.includes(EQUIPPED_TOOLS_METADATA_KEY), true);
    assert.deepEqual(core.peek(99, 'viccs:lastEquippedGear'), { Back: { itemId: 'Back_001_Basic' } });

    const equipped = await svc.getEquippedTool(player, 'main');
    assert.equal(equipped.instanceId, 'tool-inst-001');
    assert.equal(equipped.itemId, 'rare_sickle');
    assert.equal(equipped.durability, 50);

    // Unequip remove apenas o slot de ferramenta
    const un = await svc.unequipTool(player, 'main');
    assert.equal(un.ok, true);
    assert.equal(un.removed, true);
    assert.equal(await svc.getEquippedTool(player, 'main'), null);

    // Re-equipa, remove do inventario e verifica limpeza de fantasma
    await svc.equipTool(player, 'tool-inst-001', 'main');
    inv.items.splice(0, 1);
    assert.equal(await svc.getEquippedTool(player, 'main'), null);
    assert.deepEqual(core.peek(99, EQUIPPED_TOOLS_METADATA_KEY), {});
});

test('toolDurabilityService: rare/arcane/legendary zeram para broken: true e PERMANECEM no inventario; reparo debita Galeoes + material', async () => {
    assert.equal(NON_DESTRUCTIBLE_RARITIES.has('rare'), true);
    assert.equal(NON_DESTRUCTIBLE_RARITIES.has('arcane'), true);
    assert.equal(NON_DESTRUCTIBLE_RARITIES.has('legendary'), true);

    for (const rarity of ['rare', 'arcane', 'legendary']) {
        const events = createMockEvents();
        const core = createFakeCore({ charId: 7 });
        const inv = createFakeInventory([
            {
                slot: 2,
                name: `pick_${rarity}`,
                amount: 1,
                metadata: { instanceId: `inst-${rarity}`, tier: 4, quality: 'superior', durability: 10, maxDurability: 40, wearPerUse: 1, breakOnZero: true },
            },
            {
                slot: 5,
                name: 'iron_ingot',
                amount: 1,
                metadata: {},
            },
        ]);
        const catalog = {
            [`pick_${rarity}`]: {
                id: `pick_${rarity}`,
                label: `Picareta ${rarity}`,
                kind: 'tool',
                rarity,
                buyPrice: 100,
                durabilityMax: 40,
                repairMaterial: { itemId: 'iron_ingot', amount: 1 },
                breakOnZero: true, // mesmo com breakOnZero: true, rare/arcane/legendary NUNCA destroem
            },
        };
        const economy = createFakeEconomy({ initialBalance: 100 });
        const svc = createToolDurabilityService({
            getCoreApi: () => core,
            getInventoryApi: () => inv,
            getEconomyApi: () => economy,
            getCatalogApi: () => ({ get: (id) => catalog[id] || null }),
            events,
            now: () => 123_456,
        });
        const player = { id: 1 };
        await svc.equipTool(player, `inst-${rarity}`, 'main');

        // Desgaste parcial preserva instanceId e slot
        const w1 = await svc.wearTool(player, 'main', 6);
        assert.equal(w1.ok, true);
        assert.equal(w1.durability, 4);
        assert.equal(w1.broken, false);
        assert.equal(w1.instanceId, `inst-${rarity}`);
        assert.equal(w1.slot, 2);

        // Desgaste ate 0 -> broken: true, NAO destruido, permanece no inventario
        const w2 = await svc.wearTool(player, 'main', 10);
        assert.equal(w2.ok, true);
        assert.equal(w2.durability, 0);
        assert.equal(w2.broken, true);
        assert.equal(w2.destroyed, false);
        assert.equal(w2.protected, true);
        assert.equal(inv.items.some((r) => r.metadata?.instanceId === `inst-${rarity}`), true);
        assert.equal(events.log.some((e) => e.name === 'viccs:tools:broken' && e.payload.destroyed === false), true);

        // Usar ferramenta quebrada e bloqueado
        const wBlocked = await svc.wearTool(player, 'main', 1);
        assert.equal(wBlocked.ok, false);
        assert.equal(wBlocked.code, 'TOOL_BROKEN');

        // Reparo restaura durabilidade, debita via debitWithGuardrail e consome material
        const quote = computeRepairQuote(catalog[`pick_${rarity}`], w2.metadata);
        assert.equal(quote.needsRepair, true);
        assert.ok(quote.galleons > 0);

        const rep = await svc.repairTool(player, `inst-${rarity}`);
        assert.equal(rep.ok, true);
        assert.equal(rep.durability, 40);
        assert.equal(rep.maxDurability, 40);
        assert.equal(rep.broken, false);
        assert.equal(rep.instanceId, `inst-${rarity}`);
        assert.equal(economy.debits.length, 1);
        assert.equal(economy.debits[0].amount, quote.galleons);
        assert.ok(economy.debits[0].ref.startsWith('tool-repair:'));
        assert.equal(await inv.inventory.count(player, 'iron_ingot'), 0);
        assert.equal(events.log.some((e) => e.name === 'viccs:tools:repaired'), true);
    }
});

test('toolDurabilityService: recusa reparo sem Galeoes ou sem material sem perder o item', async () => {
    const core = createFakeCore({ charId: 5 });
    const inv = createFakeInventory([
        {
            slot: 1,
            name: 'rare_cauldron_spoon',
            amount: 1,
            metadata: { instanceId: 'spoon-1', durability: 0, maxDurability: 50, broken: true },
        },
    ]);
    const catalog = {
        rare_cauldron_spoon: {
            id: 'rare_cauldron_spoon',
            label: 'Colher de Prata',
            kind: 'tool',
            rarity: 'rare',
            buyPrice: 120,
            durabilityMax: 50,
            repairMaterial: { itemId: 'silver_dust', amount: 2 },
        },
    };
    const poorEconomy = createFakeEconomy({ initialBalance: 2 });
    const svc = createToolDurabilityService({
        getCoreApi: () => core,
        getInventoryApi: () => inv,
        getEconomyApi: () => poorEconomy,
        getCatalogApi: () => ({ get: (id) => catalog[id] || null }),
    });
    const player = { id: 1 };

    // Sem material -> recusa antes de debitar Galeoes
    const noMat = await svc.repairTool(player, 'spoon-1');
    assert.equal(noMat.ok, false);
    assert.equal(noMat.code, 'INSUFFICIENT_MATERIAL');
    assert.equal(poorEconomy.debits.length, 0);
    assert.equal(inv.items.length, 1);

    // Com material, mas sem Galeoes -> recusa e mantem material + ferramenta
    await inv.inventory.add(player, 'silver_dust', 2);
    const noFunds = await svc.repairTool(player, 'spoon-1');
    assert.equal(noFunds.ok, false);
    assert.equal(noFunds.code, 'INSUFFICIENT_FUNDS');
    assert.equal(await inv.inventory.count(player, 'silver_dust'), 2);
    assert.equal(inv.items.some((r) => r.metadata?.instanceId === 'spoon-1'), true);
});
