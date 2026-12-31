'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const EYE_APP_PATH = path.join(REPO_ROOT, 'server', 'resources', 'viccs-ui', 'ui', 'eye', 'app.js');
const HMP_LOOT_DATA_PATH = path.join(REPO_ROOT, 'server', 'data', 'hmp-loot.json');
const ZONES_CONSTANTS_PATH = path.join(REPO_ROOT, 'server', 'resources', 'viccs-zones', 'shared', 'constants.js');
const PROCEDURAL_ENGINE_PATH = path.join(REPO_ROOT, 'server', 'resources', 'viccs-zones', 'server', 'procedural-engine.js');

function createClassList(initial = []) {
    const set = new Set(initial);
    return {
        add: (...names) => names.forEach((n) => set.add(n)),
        remove: (...names) => names.forEach((n) => set.delete(n)),
        contains: (name) => set.has(name),
        toggle: (name, force) => {
            if (force === undefined) {
                if (set.has(name)) {
                    set.delete(name);
                    return false;
                }
                set.add(name);
                return true;
            }
            if (force) set.add(name);
            else set.delete(name);
            return Boolean(force);
        },
        toArray: () => Array.from(set),
    };
}

function createFakeElement(id = '', initialClasses = []) {
    const children = [];
    const attrs = new Map();
    const el = {
        id,
        className: initialClasses.join(' '),
        classList: createClassList(initialClasses),
        style: {},
        textContent: '',
        children,
        append: (...nodes) => children.push(...nodes),
        appendChild: (node) => { children.push(node); return node; },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null,
    };
    Object.defineProperty(el, 'textContent', {
        get() { return this._text ?? ''; },
        set(val) {
            this._text = String(val ?? '');
            if (this._text === '') children.length = 0;
        },
    });
    return el;
}

function createEyeHarness() {
    const elements = new Map([
        ['eye-hud', createFakeElement('eye-hud', ['hidden'])],
        ['eye-nearby', createFakeElement('eye-nearby')],
        ['reticle', createFakeElement('reticle', ['is-idle'])],
        ['eye-callout', createFakeElement('eye-callout', ['is-idle', 'hidden'])],
        ['callout-target', createFakeElement('callout-target', ['hidden'])],
        ['target-name', createFakeElement('target-name')],
        ['target-keycap', createFakeElement('target-keycap')],
        ['target-distance', createFakeElement('target-distance')],
        ['target-reason', createFakeElement('target-reason', ['hidden'])],
        ['eye-feedback', createFakeElement('eye-feedback', ['hidden'])],
    ]);

    const listeners = new Map();
    const timers = new Map();
    let timerSeq = 1;

    const document = {
        documentElement: createFakeElement('html'),
        getElementById: (id) => elements.get(id) || null,
        createElement: (tag) => createFakeElement(tag),
    };

    const window = {
        addEventListener: (eventName, fn) => {
            if (!listeners.has(eventName)) listeners.set(eventName, []);
            listeners.get(eventName).push(fn);
        },
    };

    const sandbox = {
        window,
        document,
        callEvent: () => {},
        setTimeout: (fn) => {
            const id = timerSeq++;
            timers.set(id, fn);
            return id;
        },
        clearTimeout: (id) => {
            timers.delete(id);
        },
    };

    const source = fs.readFileSync(EYE_APP_PATH, 'utf8');
    vm.runInNewContext(source, sandbox, { filename: EYE_APP_PATH });

    function dispatch(eventName, detail = {}) {
        const list = listeners.get(eventName) || [];
        for (const fn of list) fn({ detail });
    }

    return { elements, dispatch };
}

test('showFeedback nao exibe texto duplicado quando targetReason ja mostra o mesmo texto', () => {
    const { elements, dispatch } = createEyeHarness();
    const targetReason = elements.get('target-reason');
    const feedbackEl = elements.get('eye-feedback');

    dispatch('viccs:ui:eye:open', {
        target: {
            label: 'Veio de Pedra da Lua',
            controlHint: 'Alt+F',
            distanceLabel: '4m',
            state: 'unavailable',
            reason: 'Aproxime-se para interagir',
        },
    });

    assert.equal(targetReason.classList.contains('hidden'), false);
    assert.equal(targetReason.textContent, 'Aproxime-se para interagir');

    dispatch('viccs:ui:eye:feedback', { reason: '  aproxime-se para interagir  ' });
    assert.equal(feedbackEl.classList.contains('hidden'), true);
    assert.equal(feedbackEl.textContent, '');

    dispatch('viccs:ui:eye:feedback', { message: 'Recurso em recarga' });
    assert.equal(feedbackEl.classList.contains('hidden'), false);
    assert.equal(feedbackEl.textContent, 'Recurso em recarga');
});

test('renderTarget limpa feedbackEl quando target.reason atualizado coincide com o texto exibido', () => {
    const { elements, dispatch } = createEyeHarness();
    const targetReason = elements.get('target-reason');
    const feedbackEl = elements.get('eye-feedback');

    dispatch('viccs:ui:eye:open', { target: null });
    dispatch('viccs:ui:eye:feedback', { reason: 'Aproxime-se para interagir' });
    assert.equal(feedbackEl.classList.contains('hidden'), false);

    dispatch('viccs:ui:eye:update', {
        target: {
            label: 'Veio de Pedra da Lua',
            controlHint: 'Alt+F',
            distanceLabel: '5m',
            state: 'unavailable',
            reason: 'Aproxime-se para interagir',
        },
    });
    assert.equal(targetReason.classList.contains('hidden'), false);
    assert.equal(feedbackEl.classList.contains('hidden'), true);
    assert.equal(feedbackEl.textContent, '');
});

test('renderNearbyPoints deduplica glints com mesma label em posicao proxima (<= 4%)', () => {
    const { elements, dispatch } = createEyeHarness();
    const nearbyLayer = elements.get('eye-nearby');

    dispatch('viccs:ui:eye:open', {
        target: null,
        nearbyPoints: [
            { label: 'Veio de Pedra da Lua', xPct: 50, yPct: 48, state: 'available' },
            { label: 'veio de pedra da lua', xPct: 53.5, yPct: 51, state: 'available' },
            { label: 'Veio de Pedra da Lua', xPct: 60, yPct: 48, state: 'available' },
            { label: 'Colônia de Horklumps', xPct: 50, yPct: 48, state: 'available' },
        ],
    });

    assert.equal(nearbyLayer.children.length, 3);
});

test('hmp-loot.json suprime moonstones nativas e presets moonstone usam rota unica interact/1 hit', () => {
    const raw = fs.readFileSync(HMP_LOOT_DATA_PATH);
    assert.equal(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, false, 'hmp-loot.json nao deve ter BOM');
    const lootCfg = JSON.parse(raw.toString('utf8'));
    assert.equal(lootCfg.suppressGameLoot.moonstones, true);
    assert.equal(lootCfg.gameLoot.moonstones, 'suppressed');

    const { RESOURCE_PROP_PRESETS } = require(ZONES_CONSTANTS_PATH);
    for (const presetId of ['moonstone_small', 'moonstone_medium', 'moonstone_large']) {
        const preset = RESOURCE_PROP_PRESETS.find((p) => p.id === presetId);
        assert.ok(preset, `preset ${presetId} deve existir`);
        assert.equal(preset.harvestMethod, 'interact');
        assert.deepEqual(preset.requiredSpells, []);
        assert.equal(preset.hitsRequired, 1);
    }

    const engineSrc = fs.readFileSync(PROCEDURAL_ENGINE_PATH, 'utf8');
    assert.match(engineSrc, /Pressione Alt\+F \(Olho Mágico\) para coletar/);
    assert.doesNotMatch(engineSrc, /ou use magia/i);
});
