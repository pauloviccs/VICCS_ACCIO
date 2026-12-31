'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

test('12v #1: buildPlayerBookPayload preserva custom.gringottes sem stripar dados', () => {
    const { buildPlayerBookPayload } = require(path.join(REPO_ROOT, 'server/resources/viccs-ui/server/service.js'));
    const gringottesObj = {
        accountNumber: 'HMP-0000017E',
        accountStatus: 'active',
        verified: true,
        balance: 5108,
        sicklesPerGalleon: 17,
        knutsPerSickle: 29,
        transactions: [{ id: 1, type: 'credit', amount: 120, memo: 'Venda' }],
    };
    const payload = buildPlayerBookPayload({
        snapshot: { character: { id: 32, name: 'Teste G' } },
        customPages: [{
            id: 'economy',
            title: 'Cofre de Gringotts',
            statusText: 'Saldo disponível no cofre pessoal: 5108 Galeões.',
            gringottes: gringottesObj,
        }],
    });
    const eco = payload.pages.find((p) => p.id === 'economy');
    assert.ok(eco, 'página economy deve existir');
    assert.deepEqual(eco.gringottes, gringottesObj, 'page.gringottes não pode ser stripado pelo serializer');
});

test('12v #1 e #4: hub-snapshot expõe atalhos Gringottes e Menu de HUD no ESC e server roteia hudEditor', () => {
    const hubSrc = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/server/hub-snapshot.js'), 'utf8');
    const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/server/main.js'), 'utf8');

    assert.match(hubSrc, /id:\s*'gringottes'/);
    assert.match(hubSrc, /action:\s*\{\s*type:\s*'page',\s*target:\s*'economy'\s*\}/);
    assert.match(hubSrc, /id:\s*'hud-editor'/);
    assert.match(hubSrc, /action:\s*\{\s*type:\s*'internal',\s*target:\s*'hudEditor'\s*\}/);
    assert.match(mainSrc, /target === 'hudEditor' \|\| target === 'hud-editor'/);
    assert.match(mainSrc, /viccs:ui:hud:editor:open/);
});

test('12v #2: worldmap drawPin aplica ctx.clip() circular para directSprite e fallbackSprite', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/ui/worldmap/app.js'), 'utf8');
    const start = src.indexOf('if (directSprite &&');
    const end = src.indexOf('const radius = isSelected ? 12', start);
    assert.ok(start > 0 && end > start, 'bloco de desenho de sprites não encontrado');
    const block = src.slice(start, end);
    const clipMatches = block.match(/ctx\.clip\(\)/g) || [];
    assert.equal(clipMatches.length, 2, 'directSprite e fallbackSprite devem ambos aplicar ctx.clip() circular');
});

test('12v #3: HUD styles.css afasta barra de XP do badge de nível para evitar overlap', () => {
    const css = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/ui/hud/styles.css'), 'utf8');
    const xpBlock = css.match(/\.hud-xp-bar\s*\{([^}]+)\}/);
    assert.ok(xpBlock, '.hud-xp-bar deve existir');
    const marginTopMatch = xpBlock[1].match(/margin-top:\s*(\d+)px/);
    assert.ok(marginTopMatch && Number(marginTopMatch[1]) >= 14, 'margin-top de .hud-xp-bar deve ser >= 14px para dar folga ao badge Nv.');
});

test('12v #5: viccs-spells client ignora sentinela nativo 500ms preso em Transformation (logs/83)', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-spells/client/main.js'), 'utf8');
    let now = 100000;
    const origDateNow = Date.now;
    Date.now = () => now;
    try {
        const events = new Map();
        const logs = [];
        const nativeCooldowns = [{ spell: '/Game/Gameplay/Phoenix/Spells/Transformation/BP_TransformationSpellTool', remaining: 0.5, total: 14 }];
        const ctx = vm.createContext({
            console,
            Date,
            Math,
            JSON,
            Number,
            String,
            Boolean,
            Array,
            Map,
            Set,
            Object,
            setTimeout: () => 1,
            clearTimeout: () => {},
            Imports: {
                get: () => ({
                    logger: { create: () => ({ info: (m) => logs.push(m), warn: () => {}, debug: () => {} }) },
                    input: { controls: { held: () => false }, shortcuts: { register: () => () => {} } },
                }),
            },
            Web: { createView: () => 1, on: () => {}, emit: () => {}, showView: () => {}, focusView: () => {}, hideView: () => {}, destroyView: () => {} },
            Events: {
                on: (k, fn) => events.set(k, fn),
                emit: (k, v) => { if (k === 'viccs:spells:hudSync') ctx.__lastHudSync = v; },
                emitServer: () => {},
            },
            Spells: {
                currentLoadout: () => 1,
                loadout: () => ({ slots: ['AvadaKedavra', 'Depulso', 'Transformation', null] }),
                cooldowns: () => nativeCooldowns,
                cast: () => {},
            },
            LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }), getRotation: () => ({ yaw: 0 }) },
            __lastHudSync: null,
        });
        vm.runInContext(src, ctx, { filename: 'viccs-spells/client/main.js' });

        // Carrega slot 3 = Transformation (cooldownSeconds: 14)
        events.get('viccs:spells:state')(JSON.stringify({
            activeLoadoutIndex: 1,
            slots: [
                { slot: 1, spellId: 'AvadaKedavra', cooldownSeconds: 60, cooldownRemainingMs: 0, cooldownEndsAt: 0 },
                { slot: 2, spellId: 'Depulso', cooldownSeconds: 10, cooldownRemainingMs: 0, cooldownEndsAt: 0 },
                { slot: 3, spellId: 'Transformation', cooldownSeconds: 14, cooldownRemainingMs: 0, cooldownEndsAt: 0 },
                { slot: 4, empty: true },
            ],
        }));

        // Avança além da janela pós-loadout (700ms) e dispara spellCooldownChanged 5 vezes com remaining=0.5
        for (let i = 0; i < 5; i++) {
            now += 610;
            events.get('spellCooldownChanged')();
        }
        const slot3 = ctx.__lastHudSync?.slots?.[2];
        assert.equal(Number(slot3?.cooldownRemainingMs || 0), 0, 'Transformation 500ms sentinela não pode entrar em cooldown no HUD');
        assert.equal(Boolean(slot3?.onCooldown), false);

        const sentinelLogs = logs.filter((l) => l.includes('native_cooldown_sentinel_ignored'));
        assert.equal(sentinelLogs.length, 1, 'Log de sentinela deve ter throttle de 30s (sem spam de 1800 linhas)');
    } finally {
        Date.now = origDateNow;
    }
});
