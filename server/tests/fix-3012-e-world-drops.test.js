// ═══════════════════════════════════════════════════════════════
// Fix 3012 — Frente E: Item Dropado Sinalizado Diegetico
// Testes de prefs clamping, filtro <= 35m / distanceM, gating de
// `[F] <Nome>` por aim/proximidade <= 2.8m, SFX discreto com
// cooldown 8s, parada de timer ocioso, pool fixo de 12 nos,
// zero backdrop-filter e zero emojis.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    DEFAULT_WORLD_DROP_PREFS: SERVER_DEFAULT_PREFS,
    normalizeWorldDropPrefs: normalizeServerPrefs,
    createWorldDropService,
} = require('../resources/viccs-ui/server/world-drop-service');

const {
    DEFAULT_WORLD_DROP_PREFS: BRIDGE_DEFAULT_PREFS,
    DEFAULT_SFX_NAME,
    DEFAULT_SFX_COOLDOWN_MS,
    normalizeWorldDropPrefs: normalizeBridgePrefs,
    createWorldDropBridge,
} = require('../resources/viccs-ui/client/world-drop-bridge');

const {
    POOL_SIZE,
    createWorldDropsController,
} = require('../resources/viccs-ui/ui/hud/world-drops');

const UI_ROOT = path.resolve(__dirname, '../resources/viccs-ui');

function createMockEvents() {
    const listeners = new Map();
    return {
        listenerCount(name) {
            return listeners.get(name)?.size || 0;
        },
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, ...args) {
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(...args);
        },
    };
}

function createFakeDomEnvironment() {
    function createEl(tag) {
        const styles = {};
        const el = {
            tagName: tag.toUpperCase(),
            className: '',
            textContent: '',
            dataset: {},
            style: Object.assign(styles, {
                setProperty(k, v) { styles[k] = String(v); },
                getPropertyValue(k) { return styles[k] || ''; },
            }),
            children: [],
            parentNode: null,
            attributes: {},
            setAttribute(k, v) { this.attributes[k] = String(v); },
            appendChild(child) {
                child.parentNode = this;
                this.children.push(child);
                return child;
            },
            removeChild(child) {
                const idx = this.children.indexOf(child);
                if (idx >= 0) this.children.splice(idx, 1);
                child.parentNode = null;
                return child;
            },
        };
        return el;
    }
    const prevDoc = globalThis.document;
    globalThis.document = { createElement: createEl };
    const container = createEl('div');
    return {
        container,
        restore() {
            if (prevDoc === undefined) delete globalThis.document;
            else globalThis.document = prevDoc;
        },
    };
}

test('prefs clamping (server + bridge): defaults { enabled: true, distanceM: 12, intensity: 0.7 }, distanceM 3..30, intensity 0.1..1.0', () => {
    assert.deepEqual(SERVER_DEFAULT_PREFS, { enabled: true, distanceM: 12, intensity: 0.7 });
    assert.deepEqual(BRIDGE_DEFAULT_PREFS, { enabled: true, distanceM: 12, intensity: 0.7 });

    for (const normalize of [normalizeServerPrefs, normalizeBridgePrefs]) {
        assert.deepEqual(normalize({}), { enabled: true, distanceM: 12, intensity: 0.7 });
        assert.deepEqual(normalize({ enabled: false, distanceM: 1, intensity: 0.01 }), { enabled: false, distanceM: 3, intensity: 0.1 });
        assert.deepEqual(normalize({ enabled: true, distanceM: 99, intensity: 4.5 }), { enabled: true, distanceM: 30, intensity: 1.0 });
        assert.deepEqual(normalize({ distanceM: 'invalid', intensity: null }), { enabled: true, distanceM: 12, intensity: 0.7 });
        assert.deepEqual(normalize({ distanceM: 18.6, intensity: 0.556 }), { enabled: true, distanceM: 19, intensity: 0.56 });
    }
});

test('world-drop-service: combina hmp-loot e drops dinamicos, filtra <= 35m (3500cm), reage a eventos e stop() limpo', () => {
    const events = createMockEvents();
    let clock = 10_000;
    let nextTimerId = 1;
    const timers = new Map();
    const emitted = [];

    const player = {
        id: 7,
        connected: true,
        pos: { x: 0, y: 0, z: 0 },
        getPosition() { return { ...this.pos }; },
        emit(name, payload) { emitted.push({ name, payload: JSON.parse(payload) }); },
    };

    const service = createWorldDropService({
        getLootApi: () => ({
            lootables: {
                list: () => [
                    { key: 'chest_near', kind: 'chest', position: { x: 1200, y: 0, z: 0 }, items: [{ itemId: 'wiggenweld_potion', count: 1 }], taken: false },
                    { key: 'chest_taken', kind: 'chest', position: { x: 200, y: 0, z: 0 }, items: [{ itemId: 'gold_pouch', count: 1 }], taken: true },
                    { key: 'chest_far', kind: 'chest', position: { x: 3501, y: 0, z: 0 }, items: [{ itemId: 'ancient_relic', count: 1 }], taken: false },
                ],
            },
        }),
        events,
        listPlayers: () => [player],
        now: () => clock,
        setIntervalFn: (fn, ms) => {
            const id = nextTimerId++;
            timers.set(id, { fn, ms });
            return id;
        },
        clearIntervalFn: (id) => { timers.delete(id); },
    });

    service.start();
    assert.equal(events.listenerCount('hmp:loot:spotTaken'), 1);
    assert.equal(events.listenerCount('viccs:worldDrops:register'), 1);
    assert.equal(events.listenerCount('viccs:worldDrops:remove'), 1);
    assert.equal(service.status().timerActive, true);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].name, 'viccs:ui:hud:worldDrops');
    assert.deepEqual(emitted[0].payload.items.map((i) => i.id), ['loot:chest_near']);
    assert.equal(emitted[0].payload.items[0].label, 'Wiggenweld Potion');

    // Registra drop dinamico dentro de 35m e outro fora (40m)
    events.emit('viccs:worldDrops:register', JSON.stringify({
        id: 'dyn_herb',
        label: 'Fluxweed',
        kind: 'herb',
        pos: { x: 500, y: 0, z: 0 },
        expiresAt: clock + 5000,
    }));
    events.emit('viccs:worldDrops:register', JSON.stringify({
        id: 'dyn_far',
        label: 'Longe Demais',
        kind: 'drop',
        pos: { x: 4000, y: 0, z: 0 },
    }));

    const latest = emitted.at(-1).payload.items;
    assert.deepEqual(latest.map((i) => i.id), ['dyn_herb', 'loot:chest_near']);

    // spotTaken remove drop correspondente
    events.emit('hmp:loot:spotTaken', { spotId: 'dyn_herb' });
    assert.deepEqual(emitted.at(-1).payload.items.map((i) => i.id), ['loot:chest_near']);

    // Drop com TTL expirado e descartado automaticamente
    service.registerDrop({ id: 'expiring', label: 'Pena', pos: { x: 300, y: 0, z: 0 }, expiresAt: clock + 2000 });
    assert.equal(service.listDrops(clock).some((d) => d.id === 'expiring'), true);
    clock += 2500;
    assert.equal(service.listDrops(clock).some((d) => d.id === 'expiring'), false);
    assert.ok(service.status().droppedExpired >= 1);

    // Remocao explicita via evento (JSON string)
    service.registerDrop({ id: 'temp_1', label: 'Frasco', pos: { x: 300, y: 0, z: 0 } });
    assert.equal(service.status().dynamicCount, 2); // dyn_far + temp_1
    events.emit('viccs:worldDrops:remove', JSON.stringify({ id: 'temp_1' }));
    assert.equal(service.status().dynamicCount, 1); // apenas dyn_far (40m) permanece
    assert.equal(service.listDrops(clock).some((d) => d.id === 'temp_1'), false);

    // stop() limpa listeners e timer (idempotente)
    service.stop();
    service.stop();
    assert.equal(service.status().started, false);
    assert.equal(service.status().timerActive, false);
    assert.equal(timers.size, 0);
    assert.equal(events.listenerCount('hmp:loot:spotTaken'), 0);
    assert.equal(events.listenerCount('viccs:worldDrops:register'), 0);
    assert.equal(events.listenerCount('viccs:worldDrops:remove'), 0);
});

test('world-drop-bridge: distancia prefs, z+28 projecao, aimed gating, SFX unico com cooldown 8s e zero idle timer', () => {
    const events = createMockEvents();
    const hudEmits = [];
    const sfxCalls = [];
    const screenCoords = new Map();
    const worldToScreenCalls = [];
    let clock = 50_000;
    let playerPos = { x: 0, y: 0, z: 0 };
    let nextTimerId = 1;
    const timers = new Map();

    const bridge = createWorldDropBridge({
        events,
        camera: {
            worldToScreen: (pos) => {
                worldToScreenCalls.push({ ...pos });
                return screenCoords.get(`${pos.x},${pos.y},${pos.z}`) || null;
            },
        },
        localPlayer: { getPosition: () => ({ ...playerPos }) },
        audio: {
            playSound: (name) => {
                sfxCalls.push({ name, ts: clock });
                return 101;
            },
        },
        emitToHud: (name, payload) => hudEmits.push({ name, payload }),
        now: () => clock,
        setIntervalFn: (fn, ms) => {
            const id = nextTimerId++;
            timers.set(id, { fn, ms });
            return id;
        },
        clearIntervalFn: (id) => { timers.delete(id); },
    });

    bridge.start();
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(DEFAULT_SFX_NAME, 'fgb_magic_item_pickup_Play');
    assert.equal(DEFAULT_SFX_COOLDOWN_MS, 8000);

    // Item A (6m, no centro da mira), Item B (5m, fora do centro), Item C (15m > distanceM=12)
    screenCoords.set('600,0,28', { x: 0.50, y: 0.49 });
    screenCoords.set('500,100,28', { x: 0.18, y: 0.22 });
    screenCoords.set('1500,0,28', { x: 0.50, y: 0.50 });

    events.emit('viccs:ui:hud:worldDrops', JSON.stringify({
        items: [
            { id: 'drop_a', label: 'Calice', kind: 'drop', pos: { x: 600, y: 0, z: 0 } },
            { id: 'drop_b', label: 'Raiz', kind: 'herb', pos: { x: 500, y: 100, z: 0 } },
            { id: 'drop_c', label: 'Muito Longe', kind: 'drop', pos: { x: 1500, y: 0, z: 0 } },
        ],
    }));

    // Projecao usa z + 28
    assert.ok(worldToScreenCalls.some((p) => p.x === 600 && p.y === 0 && p.z === 28));
    assert.equal(bridge.isTimerActive(), true);

    const first = hudEmits.at(-1).payload.items;
    assert.equal(first.length, 2, 'Item a 15m deve ser filtrado por distanceM=12');
    assert.equal(first.find((i) => i.id === 'drop_a').aimed, true, 'Item no centro da mira deve ter aimed=true');
    assert.equal(first.find((i) => i.id === 'drop_b').aimed, false, 'Item fora da mira e > 2.8m deve ter aimed=false');

    // SFX disparado exatamente 1 vez na entrada (mesmo com 2 itens entrando juntos)
    assert.equal(sfxCalls.length, 1);
    assert.equal(sfxCalls[0].name, 'fgb_magic_item_pickup_Play');

    // Mantem em alcance em ticks seguintes -> NAO spama SFX
    clock += 1000;
    bridge.projectAndEmit(false);
    bridge.projectAndEmit(false);
    assert.equal(sfxCalls.length, 1);

    // Sai de alcance e re-entra antes de 8s -> cooldown bloqueia
    playerPos = { x: -2000, y: 0, z: 0 };
    bridge.projectAndEmit(false);
    clock += 3000; // total 4s < 8s
    playerPos = { x: 0, y: 0, z: 0 };
    bridge.projectAndEmit(false);
    assert.equal(sfxCalls.length, 1);

    // Sai de alcance e re-entra apos >= 8s -> toca novamente uma unica vez
    playerPos = { x: -2000, y: 0, z: 0 };
    bridge.projectAndEmit(false);
    clock += 5000; // total 9s >= 8s
    playerPos = { x: 0, y: 0, z: 0 };
    bridge.projectAndEmit(false);
    assert.equal(sfxCalls.length, 2);

    // Close-range aim (<= 2.8m) mesmo com reticle fora do centro
    screenCoords.set('600,0,28', { x: 0.85, y: 0.25 });
    screenCoords.set('220,0,28', { x: 0.80, y: 0.80 });
    events.emit('viccs:ui:hud:worldDrops', JSON.stringify({
        items: [
            { id: 'drop_a', label: 'Calice', kind: 'drop', pos: { x: 600, y: 0, z: 0 } },
            { id: 'drop_close', label: 'Moeda', kind: 'drop', pos: { x: 220, y: 0, z: 0 } },
        ],
    }));
    const closeList = hudEmits.at(-1).payload.items;
    assert.equal(closeList.find((i) => i.id === 'drop_close').aimed, true);
    assert.equal(closeList.find((i) => i.id === 'drop_a').aimed, false);

    // Desativar via prefs para timer imediatamente e limpa HUD
    events.emit('viccs:ui:worldDrops:prefs', JSON.stringify({ enabled: false, distanceM: 25, intensity: 0.4 }));
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(timers.size, 0);
    assert.equal(hudEmits.at(-1).payload.items.length, 0);

    // Reativa com items vazios -> timer permanece desligado (zero idle cost)
    events.emit('viccs:ui:worldDrops:prefs', JSON.stringify({ enabled: true }));
    assert.equal(bridge.isTimerActive(), true);
    events.emit('viccs:ui:hud:worldDrops', JSON.stringify({ items: [] }));
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(timers.size, 0);

    bridge.stop();
    assert.equal(events.listenerCount('viccs:ui:hud:worldDrops'), 0);
    assert.equal(events.listenerCount('viccs:ui:worldDrops:prefs'), 0);
});

test('world-drops UI controller: pool fixo de exatamente 12 nos, [F] <Nome> apenas em .is-aimed e intensity var', () => {
    assert.equal(POOL_SIZE, 12);
    const fakeDom = createFakeDomEnvironment();
    try {
        const ctrl = createWorldDropsController();
        assert.equal(ctrl.init(fakeDom.container), true);

        const layer = fakeDom.container.children[0];
        assert.equal(layer.className, 'hud-world-drops-layer');
        assert.equal(layer.children.length, 12);
        for (const node of layer.children) {
            assert.ok(node.className.includes('viccs-drop-node'));
        }

        // Passa 20 itens -> deve limitar exatamente aos 12 nos reutilizaveis
        const many = [];
        for (let i = 0; i < 20; i += 1) {
            many.push({
                id: `d-${i}`,
                label: `Item ${i}`,
                screenX: 0.1 + (i % 5) * 0.15,
                screenY: 0.2 + (i % 4) * 0.15,
                normalized: true,
                visible: true,
                aimed: i === 2,
            });
        }

        const res = ctrl.update(many, { intensity: 0.5, viewport: { width: 1920, height: 1080 } });
        assert.equal(res.activeCount, 12);
        assert.equal(res.poolSize, 12);
        assert.equal(layer.children.length, 12, 'Nunca deve criar mais de 12 nos DOM');
        assert.equal(layer.style.getPropertyValue('--drop-intensity'), '0.5');

        // Apenas o item 2 tem is-aimed e nome preenchido
        const aimedNodes = layer.children.filter((n) => n.className.includes('is-aimed'));
        assert.equal(aimedNodes.length, 1);
        assert.equal(aimedNodes[0].dataset.dropId, 'd-2');
        assert.equal(aimedNodes[0]._nameEl.textContent, 'Item 2');

        const nonAimedNodes = layer.children.filter((n) => !n.className.includes('is-aimed'));
        for (const node of nonAimedNodes) {
            assert.equal(node._nameEl.textContent, '');
        }

        // enabled: false limpa todos os nos
        ctrl.update(many, { enabled: false });
        assert.equal(ctrl.getStats().activeCount, 0);
        assert.equal(layer.children.every((n) => n.className.includes('is-hidden')), true);

        ctrl.destroy();
    } finally {
        fakeDom.restore();
    }
});

test('arquivos da Frente E: zero backdrop-filter e zero emojis', () => {
    const files = [
        path.join(UI_ROOT, 'server/world-drop-service.js'),
        path.join(UI_ROOT, 'client/world-drop-bridge.js'),
        path.join(UI_ROOT, 'ui/hud/world-drops.js'),
        path.join(UI_ROOT, 'ui/hud/world-drops.css'),
    ];
    const emojiRe = /\p{Extended_Pictographic}/u;

    for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        assert.equal(/backdrop-filter/i.test(content), false, `backdrop-filter proibido em ${path.basename(file)}`);
        assert.equal(emojiRe.test(content), false, `emoji proibido em ${path.basename(file)}`);
    }
});
