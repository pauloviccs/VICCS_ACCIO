'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const defaultConfig = require('../config/default.json');
const {
    QUEST_IDS,
    isTermsAcceptedForVersion,
    evaluateMaterialSteps,
    buildInventoryCountMap,
    validateProximity,
    resolveQuestView,
    parseTermsDecisionPayload,
    applyCentralLocationsToQuestConfig,
    planOllivandersStageMove,
    sanitizeWandSelectionPayload,
    buildPersonalizedWandSummary,
    buildOllivandersMinigamePayload,
} = require('../server/service');

test('Exact coordinates match Londres (Diagon Alley) and Hogsmeade Train Station files', () => {
    const london = defaultConfig.locations.londonSpawn;
    assert.equal(london.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(london.regionId, 'Hogwarts');
    assert.equal(london.virtualWorld, 0);
    assert.deepEqual(london.position, { x: 305.65, y: -1162.27, z: 308.65 });
    assert.equal(london.yaw, 109.96);

    const hogsmeade = defaultConfig.locations.hogsmeadeStation;
    assert.equal(hogsmeade.areaId, 'Overland');
    assert.equal(hogsmeade.regionId, 'RegionNameMouthOfForbiddenForest');
    assert.equal(hogsmeade.virtualWorld, 0);
    assert.deepEqual(hogsmeade.position, { x: 399893.84, y: -486100.69, z: -84959.85 });
    assert.equal(hogsmeade.yaw, -73.38);
});

test('Quest 1 never unlocks before Terms acceptance for current version', () => {
    assert.equal(isTermsAcceptedForVersion(null, '2026.12'), false);
    assert.equal(isTermsAcceptedForVersion({ terms_version: '2025.01', accepted_at: '2025-01-01' }, '2026.12'), false);
    assert.equal(isTermsAcceptedForVersion({ terms_version: '2026.12', accepted_at: '2026-12-01' }, '2026.12'), true);

    const view = resolveQuestView({
        questRow: null,
        termsAccepted: false,
        materialsConfig: defaultConfig.items.materials,
        inventoryPayload: { items: [{ name: 'instructions_letter', quantity: 1 }] },
    });
    assert.equal(view.activeQuest.id, 'terms_pending');
    assert.equal(view.journeyCompleted, false);
});

test('Quest 2 tracks individual materials from real inventory and reverts if removed/sold', () => {
    const fullCounts = buildInventoryCountMap({
        items: [
            { name: 'diagon_apprentice_wand', quantity: 1 },
            { name: 'diagon_pewter_cauldron', quantity: 1 },
            { name: 'diagon_spellbook_y1', quantity: 1 },
            { name: 'diagon_school_robes', quantity: 1 },
        ],
    });
    const fullEval = evaluateMaterialSteps(defaultConfig.items.materials, fullCounts);
    assert.equal(fullEval.allCompleted, true);
    assert.equal(fullEval.completedCount, 4);

    // Simula venda/remoção da túnica antes de finalizar Gringotts
    const missingCounts = buildInventoryCountMap({
        items: [
            { name: 'diagon_apprentice_wand', quantity: 1 },
            { name: 'diagon_pewter_cauldron', quantity: 1 },
            { name: 'diagon_spellbook_y1', quantity: 1 },
        ],
    });
    const revertedView = resolveQuestView({
        questRow: { q1_completed_at: '2026-12-01', q2_completed_at: '2026-12-01', q3_completed_at: null },
        termsAccepted: true,
        materialsConfig: defaultConfig.items.materials,
        inventoryPayload: { items: [...missingCounts.entries()].map(([name, quantity]) => ({ name, quantity })) },
    });
    assert.equal(revertedView.materialsReady, false);
    assert.equal(revertedView.activeQuest.id, QUEST_IDS.Q2);
});

test('Quest 3 Gringotts proximity validates areaId and 3D distance', () => {
    const counter = defaultConfig.locations.gringottsCounter;
    const farRes = validateProximity({
        playerPos: { x: 2000, y: -2000, z: 308.65 },
        targetPos: counter.position,
        maxDistance: counter.maxValidateDistance,
        playerAreaId: 'Sil_LondonDungeon_DungeonMap',
        targetAreaId: counter.areaId,
    });
    assert.equal(farRes.ok, false);

    const wrongArea = validateProximity({
        playerPos: counter.position,
        targetPos: counter.position,
        maxDistance: counter.maxValidateDistance,
        playerAreaId: 'Overland',
        targetAreaId: counter.areaId,
    });
    assert.equal(wrongArea.ok, false);

    const nearRes = validateProximity({
        playerPos: { x: counter.position.x + 120, y: counter.position.y, z: counter.position.z },
        targetPos: counter.position,
        maxDistance: counter.maxValidateDistance,
        playerAreaId: 'Sil_LondonDungeon_DungeonMap',
        targetAreaId: counter.areaId,
    });
    assert.equal(nearRes.ok, true);
});

test('Zero chat commands remain and onboarding travel + HL UI assets are wired properly', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    assert.equal(defaultConfig.locations.londonSpawn.map, '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap');
    assert.equal(defaultConfig.locations.hogsmeadeStation.map, '/Game/Levels/Overland/Overland');
    assert.equal(defaultConfig.shortcuts?.reopenTermsKey, 'f6');

    const serviceSrc = fs.readFileSync(path.join(__dirname, '../server/service.js'), 'utf8');
    const mainSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.doesNotMatch(serviceSrc, /\/termos/i);
    assert.doesNotMatch(mainSrc, /\/termos/i);
    assert.match(mainSrc, /viccs:characters:onboardingReady/);
    assert.match(mainSrc, /travelToMap\(mapTarget,\s*\{\s*position/);
    assert.match(mainSrc, /resetCharacterProgress/);
    assert.match(dbSrc, /deleteCharacterProgress/);
    assert.match(clientSrc, /shortcuts\.register\(/);
    assert.match(clientSrc, /registerTermsShortcut\(['"]f6['"]\)/);

    for (const rel of ['terms/index.html', 'letter/index.html', 'gringotts/index.html']) {
        const html = fs.readFileSync(path.join(__dirname, '../ui', rel), 'utf8');
        assert.match(html, /viccs-ui\/ui\/tokens\.css/);
        assert.match(html, /viccs-ui\/ui\/ornaments\.js/);
        assert.match(html, /viccs-ui\/ui\/assets\/seals\//);
    }
    const spellsHtml = fs.readFileSync(path.join(__dirname, '../../viccs-spells/ui/index.html'), 'utf8');
    assert.match(spellsHtml, /viccs-ui\/ui\/tokens\.css/);
    assert.match(spellsHtml, /viccs-ui\/ui\/assets\/seals\/hogwarts-crest\.png/);
});

test('1.62.1.0.0.5b legal clauses, Terms JSON parsing, London pre-terms spawn, Book provider & central locations work together', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const centralLocs = require('../../../data/viccs-locations.json');

    assert.equal(defaultConfig.terms.version, '2026.12b');
    const clausesJoined = defaultConfig.terms.clauses.join('\n');
    assert.match(clausesJoined, /responsabilidade jur[íi]dica/i);
    assert.match(clausesJoined, /Warner Bros\.|Portkey Games/i);
    assert.match(clausesJoined, /J\.K\. Rowling/i);
    assert.match(clausesJoined, /3 \(três\) horas/i);
    assert.match(clausesJoined, /LGBTQIAPN\+fobia/i);
    assert.match(clausesJoined, /banimento permanente/i);

    assert.equal(parseTermsDecisionPayload(true), true);
    assert.equal(parseTermsDecisionPayload(JSON.stringify({ accepted: true })), true);
    assert.equal(parseTermsDecisionPayload({ accepted: true }), true);
    assert.equal(parseTermsDecisionPayload(JSON.stringify({ accepted: false })), false);

    const mergedCfg = applyCentralLocationsToQuestConfig(defaultConfig, centralLocs);
    assert.deepEqual(mergedCfg.locations.londonSpawn.position, centralLocs.spawns.londonDiagonAlley.position);
    assert.deepEqual(mergedCfg.locations.hogsmeadeStation.position, centralLocs.spawns.hogsmeadeStation.position);

    const questsMain = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const questsClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.match(questsMain, /playerMapTravelComplete/);
    assert.match(questsMain, /clausesTitle:/);
    assert.match(questsMain, /accept-terms/);
    assert.match(questsMain, /afterClose:\s*\(\)\s*=>/);
    assert.match(questsClient, /shortcuts\.register\(\{\s*resource:\s*RESOURCE_NAME/s);
    assert.match(questsClient, /JSON\.stringify\(\{\s*accepted\s*\}\)/);
    assert.match(questsClient, /fw:\/\/resources\/viccs-quests\/ui\/terms\/index\.html/);
    assert.match(questsClient, /fw:\/\/resources\/viccs-quests\/ui\/letter\/index\.html/);
    assert.match(questsClient, /fw:\/\/resources\/viccs-quests\/ui\/gringotts\/index\.html/);
});

test('1.62.1.0.0.5f Diagon Alley shop and Gringotts coordinates sync dynamically from central viccs-locations.json', () => {
    const centralLocs = require('../../../data/viccs-locations.json');
    assert.deepEqual(centralLocs.interactions.gringottsCounter.position, { x: 7465.54, y: 11738.5, z: 186.48 });
    assert.equal(centralLocs.interactions.gringottsCounter.yaw, 78.33);
    assert.ok(centralLocs.diagonShops.ollivanders_diagon, 'Ollivanders deve estar ativo em viccs-locations.json');
    assert.deepEqual(centralLocs.diagonShops.ollivanders_diagon.position, { x: 4171.29, y: 7013.47, z: 189.12 });

    const activeIds = Object.entries(centralLocs.diagonShops || {})
        .filter(([, entry]) => entry && entry.enabled !== false)
        .map(([id]) => id);
    const merged = applyCentralLocationsToQuestConfig(defaultConfig, centralLocs);
    const mergedIds = merged.diagonShops.map((s) => s.id);
    for (const id of activeIds) {
        assert.ok(mergedIds.includes(id), `Loja ativa ${id} de viccs-locations.json deve estar no merge`);
    }
    for (const baseShop of defaultConfig.diagonShops || []) {
        const centralOverride = centralLocs.diagonShops?.[baseShop.id];
        if (centralOverride?.enabled === false) {
            assert.equal(mergedIds.includes(baseShop.id), false, `Loja explicitamente desabilitada ${baseShop.id} deve ser omitida`);
        } else {
            assert.ok(mergedIds.includes(baseShop.id), `Loja base ${baseShop.id} deve ser preservada no merge`);
        }
    }
    assert.deepEqual(merged.locations.gringottsCounter.position, { x: 7465.54, y: 11738.5, z: 186.48 });
    const ollivanders = merged.diagonShops.find((s) => s.id === 'ollivanders_diagon');
    assert.ok(ollivanders);
    assert.deepEqual(ollivanders.position, centralLocs.diagonShops.ollivanders_diagon.position);
});

test('1.62.1.0.0.5h Ollivanders first wand purchase triggers fade + native wand acquisition/flourish cutscene and restores player controls', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const questsServer = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.match(questsServer, /hmp:shop:purchased/);
    assert.match(questsServer, /ollivanders_diagon/);
    assert.match(questsServer, /diagon_apprentice_wand/);
    assert.match(questsServer, /viccs:quests:wandCutscene/);

    const clientEvents = new Map();
    const fades = [];
    const clips = [];
    const abilities = [];
    const camCalls = [];
    const traceCalls = [];
    const fxCalls = [];
    const fxDestroyed = [];
    const soundsPlayed = [];
    let released = 0;
    let wandEquipped = false;
    let controlsHeld = false;
    let restoredInputCount = 0;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: () => () => { } },
                    controls: {
                        held: () => controlsHeld,
                        acquire: () => {
                            controlsHeld = true;
                            return { release: () => { controlsHeld = false; released += 1; } };
                        },
                    },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 1,
            on: () => { },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Input: { showCursor: () => { } },
        Hud: { hideGroup: () => { }, showGroup: () => { } },
        Game: { notify: () => { } },
        World: {
            lineTrace: (start, end) => {
                traceCalls.push({ start, end });
                if (traceCalls.length === 1) {
                    return { hit: true, position: { x: start.x + 20, y: start.y + 10, z: start.z } };
                }
                return { hit: false };
            },
        },
        Fx: {
            spawn: (assetPath, pos, opts) => {
                const handle = fxCalls.length + 101;
                fxCalls.push({ handle, assetPath, pos, opts });
                return handle;
            },
            destroy: (handle) => fxDestroyed.push(handle),
        },
        Audio: {
            playSound: (ev) => {
                soundsPlayed.push(ev);
                return soundsPlayed.length;
            },
        },
        Camera: {
            capture: () => ({ position: { x: 4230, y: 6960, z: 310 }, rotation: { yaw: 20, pitch: 0, roll: 0 } }),
            fade: (opts) => fades.push(opts),
            stopFade: () => { },
            activate: (view, trans) => {
                if (!view || !view.position || !view.rotation) throw new TypeError('view missing position/rotation');
                if (trans !== undefined && typeof trans !== 'object') throw new TypeError('transition must be object');
                camCalls.push({ fn: 'activate', view, trans });
            },
            lookAt: (target) => camCalls.push({ fn: 'lookAt', target }),
            stop: () => camCalls.push({ fn: 'stop' }),
            clearLookAt: () => camCalls.push({ fn: 'clearLookAt' }),
            restore: (trans) => {
                if (trans !== undefined && (typeof trans !== 'object' || trans === null)) {
                    throw new TypeError('restore transition must be object');
                }
                camCalls.push({ fn: 'restore', trans });
            },
        },
        LocalPlayer: {
            getPosition: () => ({ x: 4171.29, y: 7013.47, z: 189.12 }),
            getRotation: () => ({ yaw: 151.11, pitch: 0, roll: 0 }),
            wand: { equip: () => { wandEquipped = true; return 'OK'; } },
            playAbility: (p) => { abilities.push(p); return true; },
            playClip: (p) => { clips.push(p); return true; },
            stopEmote: () => clips.push('STOP_EMOTE'),
            restorePlayerInput: () => { restoredInputCount += 1; },
        },
    };

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-quests/client/main.js' });
    clientEvents.get('viccs:quests:wandExperience:prepare')?.(JSON.stringify({ phase: 'entering', fadeDurationMs: 280 }));
    clientEvents.get('viccs:quests:wandCutscene')?.(JSON.stringify({ label: 'Varinha Escolar de Aprendiz' }));
    clientEvents.get('viccs:quests:wandExperience:restore')?.(JSON.stringify({ fadeDurationMs: 280 }));
    clientEvents.get('viccs:quests:wandExperience:done')?.(JSON.stringify({ fadeDurationMs: 380 }));

    assert.equal(wandEquipped, true);
    assert.ok(fades.some((f) => f.from === 0 && f.to === 1));
    assert.ok(fades.some((f) => f.from === 1 && f.to === 0));
    assert.ok(clips.some((c) => c.includes('Hu_BM_Inv_DH_Wand_Acquire_RF_anm')));
    assert.ok(clips.some((c) => c.includes('Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm')));
    assert.ok(clips.includes('STOP_EMOTE'));
    assert.ok(abilities.some((a) => a.includes('ABL_WandEquip')));
    assert.ok(traceCalls.length >= 2);
    assert.ok(camCalls.some((c) => c.fn === 'activate'));
    assert.equal(camCalls.some((c) => c.fn === 'orbit'), false);
    assert.ok(camCalls.some((c) => c.fn === 'stop'));
    assert.ok(camCalls.some((c) => c.fn === 'restore'));
    assert.ok(fxCalls.length >= 2);
    assert.ok(fxDestroyed.length >= 2);
    assert.ok(soundsPlayed.includes('fgb_magic_item_pickup_Play'));
    assert.ok(soundsPlayed.includes('COM_38_Chest_Appearing_Stinger'));
    assert.ok(restoredInputCount >= 1);
    assert.equal(controlsHeld, false);
    assert.equal(released, 1);
});

test('1.62.1.0.0.5i resolveLowestPricedStarterBroom e tela de recompensa funcionam na conclusao inicial', () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');
    const defaultConfig = require('../config/default.json');
    const {
        resolveLowestPricedStarterBroom,
        buildQuestRewardPayload,
        resolveQuestView,
        createDefaultQuestRow,
    } = require('../server/service');

    const broom = resolveLowestPricedStarterBroom(defaultConfig);
    assert.equal(broom.item, 'native:broommoontrimmer');
    assert.equal(broom.buyPrice, 140);
    assert.ok(broom.icon.includes('moontrimmer.jpg'));

    const qRow = { ...createDefaultQuestRow(10), portkey_used_at: '2026-12-02 10:00:00' };
    const view = resolveQuestView({ questRow: qRow, termsAccepted: true });
    assert.equal(view.portkeyUsed, true);

    const payload = buildQuestRewardPayload({
        title: 'Jornada Concluida!',
        house: 'slytherin',
        rewards: [{ item: broom.item, label: broom.label, icon: broom.icon, qty: 1, highlight: true }],
    });
    assert.equal(payload.house, 'slytherin');
    assert.equal(payload.rewards[0].label, 'Aparadora da Lua');

    for (const f of ['index.html', 'styles.css', 'app.js']) {
        assert.ok(fs.existsSync(path.join(__dirname, `../ui/reward/${f}`)), `Falta arquivo reward UI: ${f}`);
    }

    const clientEvents = new Map();
    const webHandlers = new Map();
    const emittedViews = [];
    const shownViews = [];
    const hiddenViews = [];
    const focusCalls = [];
    let rewardControlsHeld = false;
    const sandbox = {
        console, Date, Math, JSON, Number,
        setTimeout: () => 1,
        clearTimeout: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: () => () => { } },
                    controls: {
                        held: () => rewardControlsHeld,
                        acquire: () => {
                            rewardControlsHeld = true;
                            return { release: () => { rewardControlsHeld = false; } };
                        },
                    },
                },
            }),
        },
        Events: { on: (ev, fn) => clientEvents.set(ev, fn), emit: () => { }, emitServer: () => { } },
        Web: {
            createView: (url) => (String(url).includes('reward') ? 99 : 1),
            on: (id, ev, fn) => {
                webHandlers.set(`${id}:${ev}`, fn);
                if (id === 99 && ev === 'ready') fn();
            },
            emit: (id, ev, p) => emittedViews.push({ id, ev, p }),
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: (id, focus) => focusCalls.push({ id, focus: focus !== false }),
            destroyView: () => { },
        },
        Hud: { hideGroup: () => { }, showGroup: () => { } },
        Game: { notify: () => { } },
        Camera: {},
        LocalPlayer: {},
    };
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-quests/client/main.js' });
    clientEvents.get('viccs:quests:reward:show')?.(JSON.stringify(payload));
    assert.ok(shownViews.includes(99));
    assert.ok(focusCalls.some((f) => f.id === 99 && f.focus === true), 'rewardView precisa focusView(true) para botao Continuar ficar clicavel');
    assert.equal(rewardControlsHeld, true);
    assert.ok(emittedViews.some((e) => e.id === 99 && e.ev === 'viccs:quests:reward:render'));

    webHandlers.get('99:viccs:quests:reward:closed')?.();
    assert.ok(focusCalls.some((f) => f.id === 99 && f.focus === false));
    assert.ok(hiddenViews.includes(99));
    assert.equal(rewardControlsHeld, false);
});

test('1.62.1.0.0.5j banner epico centralizado, VFX/SFX oficiais do HL e integracao no servidor', () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');

    const rootDir = path.resolve(__dirname, '../../..');
    const cfgPath = path.join(rootDir, 'data/viccs-notifications.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.equal(cfg.questsAudio.enabled, true);
    assert.equal(cfg.questsAudio.questAccepted, 'UI_OwlMail_Envelope_Open');
    assert.equal(cfg.questsAudio.questStep, 'fgb_magic_item_pickup_Play');
    assert.equal(cfg.questsAudio.questCompleted, 'COM_38_Chest_Appearing_Stinger');
    assert.ok(cfg.questsVfx.questCompleteVfx.includes('/Game/VFX/'));
    assert.ok(cfg.questsVfx.wandAcquireVfx.includes('/Game/VFX/'));

    const bannerHtml = fs.readFileSync(path.join(__dirname, '../ui/banner/index.html'), 'utf8');
    const bannerCss = fs.readFileSync(path.join(__dirname, '../ui/banner/styles.css'), 'utf8');
    const bannerApp = fs.readFileSync(path.join(__dirname, '../ui/banner/app.js'), 'utf8');
    assert.ok(bannerHtml.includes('banner-stage'));
    assert.ok(bannerHtml.includes('main-quest.png'));
    assert.ok(bannerCss.includes('.banner-stage'));
    assert.ok(bannerApp.includes('viccs:quests:banner:render'));

    const clientEvents = new Map();
    const webEvents = new Map();
    const shownViews = [];
    const emittedViews = [];
    const fxCalls = [];
    const soundsPlayed = [];
    let viewSeq = 10;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        setTimeout: () => 1,
        clearTimeout: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: () => () => { } },
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: (url) => {
                viewSeq += 1;
                return String(url || '').includes('/ui/banner/') ? 777 : viewSeq;
            },
            on: (id, ev, fn) => webEvents.set(`${id}:${ev}`, fn),
            emit: (id, ev, payload) => emittedViews.push({ id, ev, payload }),
            showView: (id) => shownViews.push(id),
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Fx: {
            spawn: (assetPath, pos, opts) => {
                fxCalls.push({ assetPath, pos, opts });
                return fxCalls.length;
            },
            destroy: () => { },
        },
        Audio: {
            playSound: (ev) => {
                soundsPlayed.push(ev);
                return 1;
            },
        },
        Input: { showCursor: () => { } },
        Hud: { hideGroup: () => { }, showGroup: () => { } },
        Game: { notify: () => { } },
        LocalPlayer: { getPosition: () => ({ x: 100, y: 200, z: 300 }) },
    };

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-quests/client/main.js' });
    webEvents.get('777:ready')?.();
    clientEvents.get('viccs:quests:banner')?.(JSON.stringify({
        variant: 'complete',
        eyebrow: 'MISSÃO CONCLUÍDA',
        title: 'Reunir os Materiais',
        subtitle: 'Todos os suprimentos adquiridos.',
        durationMs: 4200,
    }));
    clientEvents.get('viccs:quests:sfx')?.(JSON.stringify({ event: 'COM_38_Chest_Appearing_Stinger' }));
    clientEvents.get('viccs:quests:vfx')?.(JSON.stringify({ assetPath: cfg.questsVfx.questCompleteVfx, durationMs: 2600 }));

    assert.ok(shownViews.includes(777));
    assert.ok(emittedViews.some((e) => e.id === 777 && e.ev === 'viccs:quests:banner:render' && e.payload.variant === 'complete'));
    assert.ok(soundsPlayed.includes('COM_38_Chest_Appearing_Stinger'));
    assert.ok(fxCalls.some((f) => f.assetPath === cfg.questsVfx.questCompleteVfx));

    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.ok(serverSrc.includes('emitQuestBanner'));
    assert.ok(serverSrc.includes('emitQuestAudio'));
    assert.ok(serverSrc.includes('emitQuestVfx'));
    assert.ok(serverSrc.includes('prevCompletedMaterialsByChar'));
});

test('Ollivanders stage plan, minigame payload, and personalized summary preserve canonical wand separately', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const centralLocs = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-locations.json'), 'utf8'));
    const mergedCfg = applyCentralLocationsToQuestConfig(defaultConfig, centralLocs);

    assert.equal(mergedCfg.locations.ollivandersStage.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.deepEqual(mergedCfg.locations.ollivandersStage.position, { x: 4196.0, y: 6993.0, z: 189.12 });
    assert.equal(mergedCfg.locations.ollivandersStage.yaw, -39.0);

    const inShopPlan = planOllivandersStageMove({
        currentPosition: { x: 4171.29, y: 7013.47, z: 189.12 },
        currentLocation: { areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 151.11 },
        currentVirtualWorld: 0,
        playerId: 42,
        stageConfig: mergedCfg.locations.ollivandersStage,
    });
    assert.equal(inShopPlan.sameArea, true);
    assert.equal(inShopPlan.shouldTeleport, true);
    assert.equal(inShopPlan.shouldTravelToMap, false);
    assert.equal(inShopPlan.stageVirtualWorld, 20042);
    assert.equal(inShopPlan.origin.virtualWorld, 0);
    assert.deepEqual({ x: inShopPlan.origin.x, y: inShopPlan.origin.y, z: inShopPlan.origin.z, yaw: inShopPlan.origin.yaw }, {
        x: 4171.29,
        y: 7013.47,
        z: 189.12,
        yaw: 151.11,
    });

    const staffHogwartsPlan = planOllivandersStageMove({
        currentPosition: { x: 366784, y: -461527, z: -82610 },
        currentLocation: { areaId: 'Overland', yaw: 45 },
        currentVirtualWorld: 0,
        playerId: 7,
        stageConfig: mergedCfg.locations.ollivandersStage,
    });
    assert.equal(staffHogwartsPlan.sameArea, false);
    assert.equal(staffHogwartsPlan.shouldTravelToMap, true);
    assert.equal(staffHogwartsPlan.origin.map, '/Game/Levels/Overland/Overland');

    const canonical = {
        wood: 'Azinheiro',
        core: 'Fibra de Coração de Dragão',
        length: '12.5 polegadas',
        flexibility: 'Rígida',
        handle_id: 'botanical-gold',
        ingame_style_id: 'Spiral_Grey',
    };
    const payload = buildOllivandersMinigamePayload({
        character: { id: 88, name: 'Cedric Black' },
        canonicalWand: canonical,
        house: 'hufflepuff',
        questMediaConfig: { questsVfx: { wandAcquireVfx: '/Game/VFX/Muzzle' }, questsAudio: { wandAcquired: 'COM_38' } },
        testMode: true,
    });
    assert.equal(payload.house, 'hufflepuff');
    assert.equal(payload.testMode, true);
    assert.equal(payload.canonical.wood, 'Azinheiro');
    assert.equal(payload.initial.wood, 'Azinheiro');
    assert.equal(payload.initial.styleId, 'Spiral_Grey');
    assert.ok(payload.catalog.woods.includes('Azinheiro'));

    const sanitized = sanitizeWandSelectionPayload({ styleId: 'Natural_Warm', wood: 'Salgueiro' }, canonical);
    const summary = buildPersonalizedWandSummary(sanitized, canonical);
    assert.equal(summary.title, 'Varinha de Salgueiro');
    assert.equal(summary.styleId, 'Natural_Warm');
    assert.ok(summary.canonicalLabel.includes('Azinheiro'));
});

test('Ollivanders client camera frames chest height (never forehead), avoids walls via lineTrace, and runs 2-stage cutscene', () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    const path = require('node:path');

    const clientEvents = new Map();
    const webEvents = new Map();
    const clientEmitsToServer = [];
    const shownViews = [];
    const hiddenViews = [];
    const emittedViews = [];
    const cameraActivations = [];
    const cameraAnimations = [];
    const cameraPaths = [];
    const cameraLookAts = [];
    const cameraFades = [];
    const wandSetStyles = [];
    const playedClips = [];
    const fxCalls = [];
    const soundsPlayed = [];
    const lineTraceCalls = [];
    const scheduledTimeouts = [];
    let cameraRestoredCount = 0;
    let controlsReleased = 0;
    let wandEquippedCount = 0;
    let hudHiddenCalls = [];
    let viewSeq = 10;
    let timerSeq = 1;

    // Jogador em Sil_LondonDungeon_DungeonMap no centro da capsula (z = 189 + ~90 = 279)
    const playerPos = { x: 4196.0, y: 6993.0, z: 279.12 };
    const playerRot = { yaw: -39.0, pitch: 0, roll: 0 };

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        String,
        Array,
        Set,
        Map,
        Boolean,
        setTimeout: (fn, delay) => {
            const id = timerSeq++;
            scheduledTimeouts.push({ id, delay: Number(delay) || 0, fn, cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const entry = scheduledTimeouts.find((t) => t.id === id);
            if (entry) entry.cleared = true;
        },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: () => () => { } },
                    controls: {
                        held: () => false,
                        acquire: () => ({ release: () => { controlsReleased += 1; } }),
                    },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, data) => clientEmitsToServer.push({ ev, data }),
        },
        Web: {
            createView: (url) => {
                viewSeq += 1;
                return String(url || '').includes('/ui/wand/') ? 999 : viewSeq;
            },
            on: (id, ev, fn) => webEvents.set(`${id}:${ev}`, fn),
            emit: (id, ev, payload) => emittedViews.push({ id, ev, payload }),
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: () => { },
            destroyView: () => { },
        },
        World: {
            lineTrace: (start, end, opts) => {
                lineTraceCalls.push({ start, end, opts });
                // Simula uma parede no primeiro angulo (+22deg / +18deg), e corredor livre no segundo angulo
                return lineTraceCalls.length === 1
                    ? { hit: true, distance: 45, impactPoint: { x: start.x + 20, y: start.y + 20, z: start.z } }
                    : { hit: false };
            },
        },
        Camera: {
            activate: (view, opts) => cameraActivations.push({ view, opts }),
            animateTo: (view, opts) => cameraAnimations.push({ view, opts }),
            playPath: (points, opts) => cameraPaths.push({ points, opts }),
            lookAt: (target, smooth) => cameraLookAts.push({ target, smooth }),
            fade: (opts) => cameraFades.push(opts),
            stopFade: () => { },
            restore: () => { cameraRestoredCount += 1; },
        },
        Fx: {
            spawn: (assetPath, pos, opts) => {
                fxCalls.push({ assetPath, pos, opts });
                return fxCalls.length;
            },
            destroy: () => { },
        },
        Audio: {
            playSound: (ev) => {
                soundsPlayed.push(ev);
                return 1;
            },
        },
        Input: { showCursor: () => { } },
        Hud: {
            hideGroup: (g) => hudHiddenCalls.push({ action: 'hide', g }),
            showGroup: (g) => hudHiddenCalls.push({ action: 'show', g }),
        },
        Game: { notify: () => { } },
        LocalPlayer: {
            getPosition: () => ({ ...playerPos }),
            getRotation: () => ({ ...playerRot }),
            stopPlayerInput: () => { },
            restorePlayerInput: () => { },
            stopEmote: () => { },
            playAbility: () => true,
            playClip: (clip) => { playedClips.push(clip); return true; },
            wand: {
                equip: () => { wandEquippedCount += 1; },
                style: () => 'Classic_Default',
                styles: () => ['Classic_Default', 'Spiral_Grey', 'Natural_Warm'],
                setStyle: (s) => wandSetStyles.push(s),
            },
        },
    };

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-quests/client/main.js' });

    webEvents.get('999:ready')?.();
    clientEvents.get('viccs:quests:wandExperience:prepare')?.(JSON.stringify({ phase: 'entering', fadeDurationMs: 280 }));
    assert.ok(cameraFades.some((f) => f.from === 0 && f.to === 1 && f.hold === true));

    clientEvents.get('viccs:quests:wandMinigame:open')?.(JSON.stringify({
        house: 'ravenclaw',
        testMode: true,
        canonical: { wood: 'Carvalho Inglês', core: 'Pena de Fênix', length: '11 polegadas', flexibility: 'Firme' },
        initial: { styleId: 'Spiral_Grey', wood: 'Carvalho Inglês', core: 'Pena de Fênix', length: '11 polegadas', flexibility: 'Firme' },
    }));

    assert.ok(shownViews.includes(999));
    assert.ok(wandSetStyles.includes('Spiral_Grey'));
    assert.ok(wandEquippedCount >= 1);
    assert.ok(lineTraceCalls.length >= 2, 'lineTrace deve testar outro angulo quando o primeiro colidir');
    assert.ok(cameraActivations.length >= 1);

    // Corpo Inteiro inicial (16:9 FOV 58deg -> cabeca + mao/varinha visiveis na direita sem cortar testa)
    const minigamePose = cameraActivations[0].view;
    const minigameLookAt = cameraLookAts[0].target;
    assert.ok(minigameLookAt.z >= playerPos.z + 10 && minigameLookAt.z <= playerPos.z + 25);
    assert.ok(minigamePose.position.z >= playerPos.z + 10 && minigamePose.position.z <= playerPos.z + 25);
    assert.equal(minigamePose.lens.fov, 58);
    assert.ok(hudHiddenCalls.some((h) => h.action === 'hide'));

    // Foco na Varinha desloca mira para a mao direita + haste (abaixo do quadril ~pz-12)
    webEvents.get('999:wand:cameraFraming')?.(JSON.stringify({ framing: 'hand' }));
    const handLookAt = cameraLookAts[cameraLookAts.length - 1].target;
    const handPose = cameraAnimations[cameraAnimations.length - 1].view;
    assert.ok(handLookAt.z < playerPos.z, 'Foco na Varinha deve apontar para a mao direita / varinha');
    assert.equal(handPose.lens.fov, 48);

    // Erguer Varinha dispara o clip de elevacao da varinha na mao
    webEvents.get('999:wand:flourishPreview')?.('{}');
    assert.ok(playedClips.some((c) => c.includes('Wand_Acquire')));

    // Preview de estilo dentro do minigame repassa ao servidor e aplica localmente
    webEvents.get('999:wand:previewStyle')?.(JSON.stringify({ styleId: 'Natural_Warm' }));
    assert.ok(wandSetStyles.includes('Natural_Warm'));
    assert.ok(clientEmitsToServer.some((e) => e.ev === 'viccs:quests:wandMinigame:previewStyle'));

    // Cutscene em 2 estagios + legenda diegetica + VFX azul-dourado + stinger
    clientEvents.get('viccs:quests:wandCutscene')?.(JSON.stringify({
        vfx: {
            wandAcquireVfx: '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle',
            questCompleteVfx: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
            wandSparkleVfx: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
            questBannerVfx: '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local',
        },
        audio: {
            wandPickup: 'fgb_magic_item_pickup_Play',
            wandAcquired: 'COM_38_Chest_Appearing_Stinger',
        },
    }));

    assert.ok(playedClips.some((c) => c.includes('Wand_Acquire')));
    const heroCutStart = cameraActivations[cameraActivations.length - 1].view;
    assert.ok(heroCutStart.position.z <= playerPos.z + 32, 'camera inicial da cutscene deve enquadrar tronco/rosto/varinha');
    assert.equal(heroCutStart.lens.fov, 56);

    // Executa timers pendentes da cutscene (momento 1 glide, legendas, momento 2a/2b/2c, encerramento 6500ms)
    for (const t of scheduledTimeouts) {
        if (!t.cleared && t.delay <= 6500) t.fn();
    }

    assert.ok(cameraAnimations.length >= 3, 'Foco hand + Momento 1 glide + Momento 2 push-in devem animar a camera');
    const moment2Cam = cameraAnimations[cameraAnimations.length - 1].view;
    assert.ok(moment2Cam.position.z < playerPos.z + 20, 'Momento 2 deve usar angulo heroico baixo (camZOffset ~10)');
    assert.equal(moment2Cam.lens.fov, 55);
    assert.ok(emittedViews.some((e) => e.ev === 'viccs:quests:wandCutscene:subtitle' && e.payload?.text?.includes('varinha escolheu o bruxo')));
    assert.ok(soundsPlayed.includes('COM_38_Chest_Appearing_Stinger'));
    assert.ok(fxCalls.some((f) => f.assetPath.includes('Lumos_LensFlare_Muzzle')));
    assert.ok(fxCalls.some((f) => f.assetPath.includes('VFX_NS_Accio_AOE')));
    assert.ok(clientEmitsToServer.some((e) => e.ev === 'viccs:quests:wandCutscene:finished'));

    // Restauracao e conclusao do servidor liberam camera, controles e HUD
    clientEvents.get('viccs:quests:wandExperience:restore')?.(JSON.stringify({ fadeDurationMs: 280 }));
    clientEvents.get('viccs:quests:wandExperience:done')?.(JSON.stringify({ fadeDurationMs: 380 }));
    assert.ok(hiddenViews.includes(999));
    assert.ok(cameraRestoredCount >= 1);
    assert.ok(controlsReleased >= 1);
    assert.ok(hudHiddenCalls.some((h) => h.action === 'show'));
});

test('Ollivanders wand minigame UI runs 3 steps, previews 3D styles, restores canonical values, and shows bottom subtitles', () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    const path = require('node:path');

    const html = fs.readFileSync(path.join(__dirname, '../ui/wand/index.html'), 'utf8');
    assert.ok(html.includes('id="wand-minigame"'));
    assert.ok(html.includes('id="cutscene-subtitle"'));
    assert.ok(html.includes('Gerbold Olivaras'));

    function makeClassList(initial = []) {
        const set = new Set(initial.filter(Boolean));
        return {
            add: (...names) => names.forEach((n) => set.add(n)),
            remove: (...names) => names.forEach((n) => set.delete(n)),
            toggle: (name, force) => {
                if (force === undefined) {
                    if (set.has(name)) set.delete(name); else set.add(name);
                } else if (force) {
                    set.add(name);
                } else {
                    set.delete(name);
                }
            },
            contains: (name) => set.has(name),
        };
    }

    const elementsById = new Map();
    const selectors = new Map([['.step-btn', []], ['.arrow-btn', []]]);
    function makeEl(tag, id = '', initialClasses = [], dataset = {}) {
        const listeners = new Map();
        const attrs = new Map();
        const el = {
            tagName: String(tag || 'div').toUpperCase(),
            id,
            textContent: '',
            value: '',
            title: '',
            type: 'button',
            style: {},
            dataset: { ...dataset },
            children: [],
            classList: makeClassList(initialClasses),
            set className(val) {
                this.classList = makeClassList(String(val || '').split(/\s+/));
            },
            setAttribute: (k, v) => attrs.set(k, String(v)),
            getAttribute: (k) => attrs.get(k) || null,
            append: (...nodes) => { el.children.push(...nodes); },
            appendChild: (node) => { el.children.push(node); return node; },
            replaceChildren: (...nodes) => { el.children = [...nodes]; },
            addEventListener: (ev, fn) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev).push(fn);
            },
            click: () => {
                for (const fn of (listeners.get('click') || [])) fn({ preventDefault: () => { }, target: el });
            },
            dispatchInput: (val) => {
                el.value = val;
                for (const fn of (listeners.get('input') || [])) fn({ target: el });
            },
        };
        if (id) elementsById.set(id, el);
        return el;
    }

    for (const id of [
        'wand-minigame', 'wand-panel', 'wand-divider', 'wand-canonical-badge',
        'btn-wand-cancel', 'btn-confirm-wand', 'btn-next-step', 'btn-restore-canonical',
        'step-style', 'step-craft', 'step-core', 'inp-style-search', 'style-family-chips',
        'style-grid', 'style-cat-title', 'style-counter', 'btn-style-prev', 'btn-style-next',
        'style-pager', 'btn-page-prev', 'btn-page-next', 'lbl-page-info',
        'lbl-active-style', 'val-wood', 'val-length', 'val-flex',
        'dots-wood', 'dots-length', 'dots-flex', 'core-cards-grid', 'core-rare-row',
        'core-rare-chips', 'core-desc-box', 'summary-title', 'summary-sub',
        'btn-cam-rot-left', 'btn-cam-rot-right', 'btn-cam-framing', 'btn-wand-wave',
        'cutscene-overlay', 'cutscene-subtitle', 'subtitle-speaker', 'subtitle-text',
    ]) {
        makeEl(id === 'inp-style-search' ? 'input' : 'div', id, id === 'wand-minigame' || id === 'cutscene-overlay' ? ['hidden'] : []);
    }
    selectors.set('.step-btn', [
        makeEl('button', '', ['step-btn', 'active'], { step: 'style' }),
        makeEl('button', '', ['step-btn'], { step: 'craft' }),
        makeEl('button', '', ['step-btn'], { step: 'core' }),
    ]);
    selectors.set('.arrow-btn', [
        makeEl('button', '', ['arrow-btn'], { target: 'wood', dir: '1' }),
    ]);

    const winListeners = new Map();
    const sentEvents = [];
    const windowObj = {
        ViccsOrnaments: {
            injectFrameCorners: () => { },
            createDivider: () => makeEl('div'),
            applyHouseTheme: () => { },
        },
        addEventListener: (ev, fn) => {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
    };
    const appSrc = fs.readFileSync(path.join(__dirname, '../ui/wand/app.js'), 'utf8');
    vm.runInNewContext(appSrc, {
        console,
        JSON,
        Array,
        Set,
        String,
        Number,
        Object,
        document: {
            getElementById: (id) => elementsById.get(id) || makeEl('div', id),
            querySelectorAll: (sel) => selectors.get(sel) || [],
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
        },
        window: windowObj,
        callEvent: (name, json) => sentEvents.push({ name, data: JSON.parse(json || '{}') }),
    }, { filename: 'viccs-quests/ui/wand/app.js' });

    assert.ok(sentEvents.some((e) => e.name === 'ready'));

    const payload = buildOllivandersMinigamePayload({
        character: { id: 10, name: 'Elena' },
        canonicalWand: { wood: 'Videira', core: 'Pena de Fênix', length: '11 polegadas', flexibility: 'Maleável' },
        house: 'slytherin',
        testMode: true,
    });
    for (const fn of (winListeners.get('viccs:quests:wandMinigame:render') || [])) {
        fn({
            detail: {
                ...payload,
                currentStyle: 'T000_M00_H000_M00',
                styles: ['T000_M00_H000_M00', 'T000_M01_H000_M02', 'T001_M00_H001_M00'],
            },
        });
    }

    assert.equal(elementsById.get('wand-minigame').classList.contains('hidden'), false);
    assert.ok(elementsById.get('wand-canonical-badge').textContent.includes('Videira'));
    assert.equal(elementsById.get('summary-title').textContent, 'Varinha de Videira');
    assert.equal(elementsById.get('lbl-active-style').textContent, 'Modelo #01');

    // Seleciona segunda tile numerada ('02') -> nunca exibe texto T000 cru, envia previewStyle
    const styleTiles = elementsById.get('style-grid').children;
    assert.equal(styleTiles.length, 3);
    assert.equal(styleTiles[0].children[1].textContent, '01');
    assert.equal(styleTiles[1].children[1].textContent, '02');
    styleTiles[1].click();
    assert.ok(sentEvents.some((e) => e.name === 'wand:previewStyle' && e.data.styleId === 'T000_M01_H000_M02'));
    assert.equal(elementsById.get('lbl-active-style').textContent, 'Modelo #02');

    // Erguer varinha e seta '>' navegam modelos numerados
    elementsById.get('btn-wand-wave').click();
    assert.ok(sentEvents.some((e) => e.name === 'wand:flourishPreview'));
    elementsById.get('btn-style-next').click();
    assert.equal(elementsById.get('lbl-active-style').textContent, 'Modelo #03');

    // Muda madeira na etapa 2 e depois restaura canonica da ficha
    selectors.get('.arrow-btn')[0].click();
    assert.notEqual(elementsById.get('summary-title').textContent, 'Varinha de Videira');
    elementsById.get('btn-restore-canonical').click();
    assert.equal(elementsById.get('summary-title').textContent, 'Varinha de Videira');

    // Confirmar envia modelo escolhido e fecha minigame
    elementsById.get('btn-confirm-wand').click();
    const confirmEv = sentEvents.find((e) => e.name === 'wand:confirm');
    assert.ok(confirmEv);
    assert.equal(confirmEv.data.styleId, 'T001_M00_H001_M00');
    assert.equal(confirmEv.data.wood, 'Videira');

    // Legenda diegetica durante cutscene exibe speaker e frase sem bloquear viewport
    for (const fn of (winListeners.get('viccs:quests:wandCutscene:subtitle') || [])) {
        fn({ detail: { visible: true, speaker: 'Gerbold Olivaras', text: 'A varinha escolheu o bruxo!' } });
    }
    assert.equal(elementsById.get('cutscene-overlay').classList.contains('hidden'), false);
    assert.equal(elementsById.get('subtitle-speaker').textContent, 'Gerbold Olivaras:');
    assert.equal(elementsById.get('subtitle-text').textContent, 'A varinha escolheu o bruxo!');
});

test('Ollivanders server integration handles Virtual World isolation, hide/show visibility, canonical preservation, and F4 test export', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    assert.ok(Array.isArray(pkg.mafiahub?.files) && pkg.mafiahub.files.includes('ui/**/*'));

    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.ok(serverSrc.includes('startOllivandersExperience'));
    assert.ok(serverSrc.includes('restoreOllivandersSession'));
    assert.ok(serverSrc.includes('triggerTestWandFlow'));
    assert.ok(serverSrc.includes('setVirtualWorld'));
    assert.ok(serverSrc.includes('setVisibleFor'));
    assert.ok(serverSrc.includes('saveIngameModel'));
    assert.ok(serverSrc.includes('viccs:quests:wandCutscene:finished'));
});

test('1.17.4.0.0.7k Hogsmeade Portkey travel fixes control lock, fade polarity, banner gradient, and exports location interactions', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    const questsServer = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const questsClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const bannerCss = fs.readFileSync(path.join(__dirname, '../ui/banner/styles.css'), 'utf8');
    const invClient = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/client.js'), 'utf8');

    // Polaridade correta de ViccsUi.fade ('in' cobre a tela antes do LoadMap, 'out' descobre apos playerMapTravelComplete)
    assert.match(questsServer, /ViccsUi\?\.fade\?\.\(player,\s*\{\s*direction:\s*'in'/);
    assert.match(questsServer, /pendingHogsmeadeArrivalByPlayer/);
    assert.match(questsServer, /finalizeHogsmeadeArrival/);
    assert.match(questsServer, /ViccsUi\?\.fade\?\.\(player,\s*\{\s*direction:\s*'out'/);
    assert.match(questsServer, /hmp-inventory:close/);

    // Client cleanup ao concluir LoadMap (worldReady + playerMapTravelComplete)
    assert.match(questsClient, /Events\.on\('worldReady'/);
    assert.match(questsClient, /Events\.on\('playerMapTravelComplete'/);
    assert.match(questsClient, /closeRewardOverlay/);

    // hmp-inventory deve soltar foco CEF em hide() e limpar em worldReady/loadingFinished/playerMapTravelComplete
    assert.match(invClient, /Web\.focusView\(view,\s*false\)/);
    assert.match(invClient, /Events\.on\("worldReady"/);
    assert.match(invClient, /Events\.on\("playerMapTravelComplete"/);

    // Banner de missao concluida deve desvanecer suavemente em radial-gradient + mask-image antes das bordas
    assert.match(bannerCss, /radial-gradient\(closest-side/);
    assert.match(bannerCss, /mask-image:\s*radial-gradient\(closest-side/);

    // Exportacoes de comportamentos dinamicos de viccs-locations para NPC Creator
    assert.match(questsServer, /Exports\.register\('listLocationInteractions',\s*listLocationInteractions\)/);
    assert.match(questsServer, /Exports\.register\('triggerLocationInteraction',\s*triggerLocationInteraction\)/);
    assert.match(questsServer, /activeGringottsAnchorByPlayer/);
});

test('1.17.4.0.0.7l Hogsmeade journey removes broom reward, generates automatic quest blips and catalogs custom viccs-locations interactions', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const {
        QUEST_IDS,
        applyCentralLocationsToQuestConfig,
        buildQuestMapData,
        buildLocationInteractionsCatalog,
        resolveQuestView,
        createDefaultQuestRow,
    } = require('../server/service');
    const defaultCfg = require('../config/default.json');

    const questsServer = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.equal(questsServer.includes('grantedBroom'), false, 'Reward inicial de vassoura deve ter sido removido de Hogsmeade');
    assert.equal(questsServer.includes('Primeira Vassoura Adquirida!'), false);
    assert.match(questsServer, /syncPlayerQuestBlip/);
    assert.match(questsServer, /UI_T_MiniMap_Waypoint/);

    const merged = applyCentralLocationsToQuestConfig(defaultCfg, {
        interactions: {
            ollivandersStage: { label: 'Olivaras', areaId: 'Sil_LondonDungeon_DungeonMap', position: { x: 4196, y: 6993, z: 189 } },
            gringottsCounter: { label: 'Gringotts', areaId: 'Sil_LondonDungeon_DungeonMap', position: { x: 7465, y: 11738, z: 186 } },
            secretLibrary: { label: 'Biblioteca Restrita', description: 'Acesso especial', areaId: 'Overland', position: { x: 368500, y: -451000, z: 100 } },
        },
        diagonShops: {
            ollivanders_diagon: { id: 'ollivanders_diagon', label: 'Olivaras', position: { x: 4171, y: 7013, z: 188 } },
        },
        spawns: {
            londonDiagonAlley: { label: 'Beco', areaId: 'Sil_LondonDungeon_DungeonMap', position: { x: 305, y: -1162, z: 308 } },
            hogsmeadeStation: { label: 'Estacao de Hogsmeade', areaId: 'Overland', position: { x: 399893, y: -486100, z: -84959 } },
        },
    });

    const catalog = buildLocationInteractionsCatalog(merged);
    assert.ok(catalog.some((e) => e.id === 'ollivanders_stage'));
    assert.ok(catalog.some((e) => e.id === 'gringotts_counter'));
    assert.ok(catalog.some((e) => e.id === 'interaction:secretLibrary' && e.label.includes('Biblioteca Restrita')));

    const materialsCfg = [{ item: 'school_wand', label: 'Varinha', shopId: 'ollivanders_diagon', requiredQty: 1 }];
    const invFull = { items: [{ name: 'school_wand', quantity: 1 }] };

    const row = createDefaultQuestRow(99);
    const vQ1 = resolveQuestView({ questRow: row, termsAccepted: true, materialsConfig: materialsCfg });
    const mQ1 = buildQuestMapData(vQ1, merged);
    assert.equal(mQ1.activeTarget?.id, QUEST_IDS.Q1);
    assert.equal(mQ1.questMarkers.length, 1);

    const vQ2 = resolveQuestView({
        questRow: { ...row, q1_completed_at: '2026-12-01' },
        termsAccepted: true,
        materialsConfig: materialsCfg,
        inventoryPayload: { items: [] },
    });
    const mQ2 = buildQuestMapData(vQ2, merged);
    assert.equal(mQ2.activeTarget?.id, 'ollivanders_diagon');
    assert.equal(mQ2.questMarkers[0]?.primary, true);

    const vQ3 = resolveQuestView({
        questRow: { ...row, q1_completed_at: '2026-12-01', q2_completed_at: '2026-12-01' },
        termsAccepted: true,
        materialsConfig: materialsCfg,
        inventoryPayload: invFull,
    });
    const mQ3 = buildQuestMapData(vQ3, merged);
    assert.equal(mQ3.activeTarget?.id, 'gringotts');

    const vPortkey = resolveQuestView({
        questRow: { ...row, q1_completed_at: '2026-12-01', q2_completed_at: '2026-12-01', q3_completed_at: '2026-12-01' },
        termsAccepted: true,
        materialsConfig: materialsCfg,
        inventoryPayload: invFull,
    });
    const mPortkey = buildQuestMapData(vPortkey, merged);
    assert.equal(mPortkey.activeTarget?.id, 'hogsmeade_station');
    assert.equal(mPortkey.activeTarget?.areaId, 'Overland');

    const vDone = resolveQuestView({
        questRow: { ...row, q1_completed_at: '2026-12-01', q2_completed_at: '2026-12-01', q3_completed_at: '2026-12-01', portkey_used_at: '2026-12-01' },
        termsAccepted: true,
        materialsConfig: materialsCfg,
        inventoryPayload: invFull,
    });
    const mDone = buildQuestMapData(vDone, merged);
    assert.equal(mDone.activeTarget, null);
    assert.equal(mDone.questMarkers.length, 0);
});


