'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const defaultConfig = require('../config/default.json');
const { CURATED_NPC_INTERACT_ANIMATIONS } = require('../shared/constants');
const { normalizeNpcInput, normalizeDialogueInput, normalizeShopInput } = require('../shared/validation');
const { createNpcService } = require('../server/npcs');
const { createDialogueService } = require('../server/dialogues');
const { createShopService } = require('../server/shops');

test('interactAnim padrão é none e migra legado gesture_greet_ronen sem opt-in na leitura/normalização', async () => {
    for (const rawAnim of [undefined, null, '', '   ', 'none', 'NONE']) {
        const res = normalizeNpcInput({
            npcId: 'npc_default_check',
            name: 'Teste',
            modelId: 'GerboldOllivander',
            position: { x: 0, y: 0, z: 0 },
            interaction: rawAnim === undefined ? {} : { interactAnim: rawAnim },
        });
        assert.equal(res.ok, true);
        assert.equal(res.value.interaction.interactAnim, 'none');
        assert.equal(res.value.interaction.interactAnimOptIn, false);
    }

    // Legado salvo sem interactAnimOptIn: true é migrado para 'none'
    const logs = [];
    const svc = createNpcService({
        config: defaultConfig,
        database: {
            listNpcs: async () => [
                {
                    npcId: 'npc_legacy_vps',
                    name: 'Legado VPS',
                    modelId: 'AbrahamRonen',
                    position: { x: 10, y: 20, z: 30 },
                    interaction: { interactAnim: 'gesture_greet_ronen' },
                },
                {
                    npcId: 'npc_optin_vps',
                    name: 'OptIn VPS',
                    modelId: 'AbrahamRonen',
                    position: { x: 40, y: 50, z: 60 },
                    interaction: { interactAnim: 'gesture_greet_ronen', interactAnimOptIn: true },
                },
                {
                    npcId: 'npc_other_optin',
                    name: 'Outro Gesto',
                    modelId: 'EleazarFig',
                    position: { x: 70, y: 80, z: 90 },
                    interaction: { interactAnim: 'gesture_think' },
                },
            ],
            upsertNpc: async () => true,
        },
        spatialIndex: { upsert: () => '0:0', remove: () => {} },
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        listPlayers: () => [],
        logger: { info: (m) => logs.push(m), warn: () => {} },
    });

    const count = await svc.hydrateFromDb();
    assert.equal(count, 3);
    assert.equal(svc.getNpc('npc_legacy_vps').interaction.interactAnim, 'none');
    assert.equal(svc.getNpc('npc_legacy_vps').interaction.interactAnimOptIn, false);
    assert.equal(svc.getNpc('npc_optin_vps').interaction.interactAnim, 'gesture_greet_ronen');
    assert.equal(svc.getNpc('npc_optin_vps').interaction.interactAnimOptIn, true);
    assert.equal(svc.getNpc('npc_other_optin').interaction.interactAnim, 'gesture_think');
    assert.equal(svc.getNpc('npc_other_optin').interaction.interactAnimOptIn, true);
    assert.ok(logs.some((m) => m.includes('Migrados 1 NPC(s) legado(s)')));
});

test('diálogo não dispara gesture_speak_casual nem gesto full-body sem opt-in explícito', async () => {
    const animCalls = [];
    const dlgSvc = createDialogueService({
        config: defaultConfig,
        database: { listDialogues: async () => [], upsertDialogue: async () => true, getClaim: async () => null, recordClaim: async () => true },
        rewardService: { validateAgainstLimits: () => ({ ok: true }) },
        coreApi: { characters: { active: () => ({ id: 1, name: 'Harry' }) } },
        onNodeAnimation: (npcId, anim) => animCalls.push({ npcId, anim }),
    });

    const dlg = normalizeDialogueInput({
        dialogueId: 'dlg_no_forced_anim',
        label: 'Sem gesto forçado',
        start: 'n1',
        nodes: {
            n1: {
                speaker: '{npc.name}',
                text: 'Olá!',
                options: [{ id: 'o1', label: 'Sair', end: true }],
            },
        },
    });
    assert.equal(dlg.ok, true);
    await dlgSvc.saveDialogue(dlg.value, 'Tester');

    const player = { id: 10, connected: true, nickname: 'Harry', position: { x: 0, y: 0, z: 0 }, emit: () => {} };

    // NPC sem interactAnim e com interactAnim='none' -> zero animações
    await dlgSvc.openDialogue(player, { npcId: 'npc_plain', name: 'Plain', links: { dialogueId: 'dlg_no_forced_anim' }, interaction: {} }, { testMode: true });
    await dlgSvc.openDialogue(player, { npcId: 'npc_none', name: 'None', links: { dialogueId: 'dlg_no_forced_anim' }, interaction: { interactAnim: 'none' } }, { testMode: true });
    assert.equal(animCalls.length, 0);

    // NPC com opt-in explícito -> dispara apenas a animação configurada
    await dlgSvc.openDialogue(player, { npcId: 'npc_optin', name: 'OptIn', links: { dialogueId: 'dlg_no_forced_anim' }, interaction: { interactAnim: 'gesture_think', interactAnimOptIn: true } }, { testMode: true });
    assert.deepEqual(animCalls, [{ npcId: 'npc_optin', anim: 'gesture_think' }]);
});

test('loja não dispara gesture_greet_ronen nem thanksAnim por padrão; opt-in explícito continua funcionando', async () => {
    assert.equal(defaultConfig.shop.defaultThanksAnim, 'none');

    const normShopDefault = normalizeShopInput({
        shopId: 'shop_default_no_anim',
        label: 'Loja Sem Gesto',
        offers: [{ item: 'wiggenweld_potion', buyPrice: 10 }],
    });
    assert.equal(normShopDefault.ok, true);
    assert.equal(normShopDefault.value.thanksAnim, 'none');

    const reactions = [];
    const registered = new Map();
    const fakeShopsApi = {
        shops: { register: (def) => registered.set(def.id, def), get: (id) => registered.get(id) || null },
        currencies: { balance: async () => ({ balance: 100 }) },
        transactions: { buy: async (_p, _s, offerId, qty) => ({ item: offerId, quantity: qty, total: 10 }) },
    };
    const shopSvc = createShopService({
        config: defaultConfig,
        database: { listShops: async () => [], upsertShop: async () => true, softDeleteShop: async () => true },
        getShopsApi: () => fakeShopsApi,
        getInventoryApi: () => ({ items: { get: () => null }, inventory: { get: async () => ({ items: [] }) } }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 2, name: 'Hermione' }) }, groups: { has: async () => true } }),
        getAudioApi: () => null,
        getViccsUiApi: () => null,
        onNpcReaction: (npcId, anim) => reactions.push({ npcId, anim }),
    });

    const saved = await shopSvc.saveShop(normShopDefault.value, 'Tester');
    assert.equal(saved.ok, true);

    const player = { id: 11, connected: true, position: { x: 0, y: 0, z: 0 }, emit: () => {} };
    const npc = { npcId: 'npc_merchant', name: 'Mercador', position: { x: 0, y: 0, z: 0 }, interaction: { interactAnim: 'none' } };

    await shopSvc.openShopForPlayer(player, 'shop_default_no_anim', npc);
    await shopSvc.executeBuy(player, 'shop_default_no_anim', saved.shop.offers[0].id, 1);
    assert.equal(reactions.length, 0);

    // Opt-in explícito de thanksAnim
    const savedOptIn = await shopSvc.saveShop({
        shopId: 'shop_optin_anim',
        label: 'Loja OptIn',
        thanksAnim: 'gesture_cheer',
        offers: [{ item: 'wiggenweld_potion', buyPrice: 10 }],
    }, 'Tester');
    assert.equal(savedOptIn.ok, true);
    await shopSvc.openShopForPlayer(player, 'shop_optin_anim', npc);
    assert.equal(reactions.length, 0, 'Abertura da loja com NPC interactAnim=none não deve disparar animação');
    await shopSvc.executeBuy(player, 'shop_optin_anim', savedOptIn.shop.offers[0].id, 1);
    assert.deepEqual(reactions, [{ npcId: 'npc_merchant', anim: 'gesture_cheer' }]);
});

test('main.js, Studio e catálogo não impõem gesture_greet_ronen como padrão', () => {
    const mainSrc = fs.readFileSync(path.resolve(__dirname, '../server/main.js'), 'utf8');
    const dialoguesSrc = fs.readFileSync(path.resolve(__dirname, '../server/dialogues.js'), 'utf8');
    const shopsSrc = fs.readFileSync(path.resolve(__dirname, '../server/shops.js'), 'utf8');
    const studioAppSrc = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const studioHtmlSrc = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');

    assert.equal(mainSrc.includes('gesture_greet_ronen'), false);
    assert.equal(dialoguesSrc.includes('gesture_speak_casual'), false);
    assert.equal(shopsSrc.includes('gesture_greet_ronen'), false);
    assert.equal(shopsSrc.includes('gesture_cheer'), false);

    assert.match(studioAppSrc, /interactAnim:\s*'none',\s*interactAnimOptIn:\s*false/);
    assert.match(studioAppSrc, /interactAnimOptIn:\s*\(\$\('sel-npc-interact-anim'\)\?\.value\s*\|\|\s*'none'\)\s*!==\s*'none'/);
    assert.match(studioAppSrc, /thanksAnim:\s*'none'/);
    assert.match(studioAppSrc, /thanksAnim:\s*\$\('sel-shop-thanks-anim'\)\?\.value\s*\|\|\s*'none'/);
    assert.equal(/currentValue:[^\n]*gesture_greet_ronen/.test(studioAppSrc), false);
    assert.equal(/value\s*\|\|\s*'gesture_greet_ronen'/.test(studioAppSrc), false);
    assert.equal(studioAppSrc.includes('gesture_greet_wave'), false);
    assert.match(studioAppSrc, /const thanksAnim = \$\('sel-shop-thanks-anim'\)\?\.value;\s*emitToClient\('viccs:builder:fx:preview',[\s\S]*?anim:\s*thanksAnim && thanksAnim !== 'none' \? thanksAnim : null/);
    assert.match(studioHtmlSrc, /Padrão seguro:/);

    const noneEntry = CURATED_NPC_INTERACT_ANIMATIONS.find((a) => a.id === 'none');
    const ronenEntry = CURATED_NPC_INTERACT_ANIMATIONS.find((a) => a.id === 'gesture_greet_ronen');
    assert.ok(noneEntry && /Padrão seguro/.test(noneEntry.label));
    assert.ok(ronenEntry && !/Padrão/.test(ronenEntry.label));
});
