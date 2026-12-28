'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const VICCS_UI_ROOT = path.resolve(__dirname, '..');
const SPELLS_ROOT = path.resolve(__dirname, '..', '..', 'viccs-spells');

const { buildPlayerBookPayload } = require('../server/service');
const { createInventoryGridService } = require('../server/inventory-grid-service');
const { createRadialService } = require('../server/radial-service');
const EquipmentAssets = require('../ui/inventory/equipment-assets');

function stripCssComments(css) {
    return String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
}

test('Problema 1: buildPlayerBookPayload deduplica id spells, preserva grimoire e remove Conjuntos Bônus', () => {
    const grimoireSample = {
        learnedCount: 2,
        learned: [
            { id: 'lumos', name: 'Lumos', nativeCastable: true, manaCost: 3, cooldownSeconds: 4 },
            { id: 'incendio', name: 'Incendio', nativeCastable: true, manaCost: 14, cooldownSeconds: 8 },
        ],
        slots: [
            { slot: 1, empty: false, spellId: 'lumos', name: 'Lumos', manaCost: 3 },
            { slot: 2, empty: true, spellId: null },
            { slot: 3, empty: true, spellId: null },
            { slot: 4, empty: true, spellId: null },
        ],
    };

    const payload = buildPlayerBookPayload({
        snapshot: {
            character: { id: 10, name: 'TESTE F', house: 'gryffindor', houseLabel: 'Sem Casa' },
            spells: { available: true, unlockedCount: 2, unlocked: ['Lumos', 'Incendio'], bonusLoadouts: 3 },
            resources: {},
            onboarding: { hasCharacter: true },
        },
        customPages: [
            {
                id: 'spells',
                order: 25,
                title: 'Grimório de Feitiços',
                eyebrow: 'Atalho K • 4 Espaços Rápidos',
                badge: '2 aprendido(s)',
                body: 'Fallback legado preservado.',
                highlights: [{ label: 'Espaço 1', value: 'Lumos (3 Mana)' }],
                providerId: 'viccs-spells:spells',
                grimoire: grimoireSample,
                actions: [{ id: 'open-spell-panel', label: 'Abrir Modal (K)', kind: 'secondary' }],
            },
        ],
    });

    const spellPages = payload.pages.filter((p) => p.id === 'spells');
    assert.equal(spellPages.length, 1, 'Página spells não deve ser duplicada');
    assert.equal(spellPages[0].providerId, 'viccs-spells:spells');
    assert.deepEqual(spellPages[0].grimoire, grimoireSample);
    assert.equal(spellPages[0].statusText, 'Fallback legado preservado.');
    assert.equal(spellPages[0].stats.length, 1);
    assert.equal(JSON.stringify(payload).includes('Conjuntos Bônus'), false);
});

test('Problema 1: fallback sem provider não exibe Conjuntos Bônus e UI do Livro renderiza grimoire', () => {
    const payload = buildPlayerBookPayload({
        snapshot: {
            character: { id: 10, name: 'TESTE F' },
            spells: { available: true, unlockedCount: 1, unlocked: ['Lumos'], bonusLoadouts: 2 },
            resources: {},
            onboarding: { hasCharacter: true },
        },
    });
    const sp = payload.pages.find((p) => p.id === 'spells');
    assert.ok(sp);
    assert.equal(JSON.stringify(sp).includes('Conjuntos Bônus'), false);

    const bookHtml = fs.readFileSync(path.join(VICCS_UI_ROOT, 'ui/book/index.html'), 'utf8');
    const bookApp = fs.readFileSync(path.join(VICCS_UI_ROOT, 'ui/book/app.js'), 'utf8');
    const spellsServer = fs.readFileSync(path.join(SPELLS_ROOT, 'server/main.js'), 'utf8');
    const uiPkg = JSON.parse(fs.readFileSync(path.join(VICCS_UI_ROOT, 'package.json'), 'utf8'));

    assert.match(bookHtml, /id="page-grimoire"/);
    assert.match(bookApp, /function renderGrimoirePage/);
    assert.match(bookApp, /actionId:\s*'assign-slot'/);
    assert.match(bookApp, /actionId:\s*'clear-slot'/);
    assert.match(spellsServer, /grimoire:\s*payload/);
    assert.match(spellsServer, /assign-slot/);
    assert.match(spellsServer, /clear-slot/);
    assert.equal(
        (uiPkg.dependencies || []).includes('viccs-spells'),
        false,
        'viccs-ui não deve criar dependência circular em viccs-spells',
    );
});

test('Problema 2: modal K contém overflow em .spell-modal-scroll com cards consistentes e alvos >=44px', () => {
    const html = fs.readFileSync(path.join(SPELLS_ROOT, 'ui/index.html'), 'utf8');
    const css = stripCssComments(fs.readFileSync(path.join(SPELLS_ROOT, 'ui/styles.css'), 'utf8'));

    assert.match(html, /class="spell-modal-scroll"/);
    assert.match(css, /\.spell-modal\s*\{[^}]*overflow:\s*hidden;/);
    assert.match(css, /\.spell-modal-scroll\s*\{[^}]*overflow-y:\s*auto;/);
    assert.match(css, /\.learned-card\s*\{[^}]*height:\s*100%;/);
    assert.match(css, /\.equip-btn\s*\{[^}]*min-height:\s*44px;/);
    assert.match(css, /\.slot-clear\s*\{[^}]*min-height:\s*44px;/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
    assert.equal(/backdrop-filter/i.test(css), false, 'Sem backdrop-filter no CEF');
});

test('Problema 3: grid state expõe radialBindings (slots 4..8 apenas) e radial dispara onBindingsChanged', async () => {
    const items = [
        { source: 'custom', name: 'butterbeer', slot: 'drink', label: 'Cerveja Amanteigada', amount: 3, usable: true },
        { source: 'native', itemId: 'BroomMoonTrimmer', holder: 'ActiveBroom', amount: 1, kind: 'mount' },
    ];
    let storedLayout = { bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };
    const bindings = [
        { slotIndex: 1, key: 'wand', itemId: 'wand', source: 'native', variation: '' },
        { slotIndex: 2, key: 'n:BroomMoonTrimmer:', itemId: 'BroomMoonTrimmer', source: 'native', variation: '' },
        { slotIndex: 4, key: 'c:butterbeer:drink', itemId: 'butterbeer', source: 'custom', variation: '' },
    ];
    const db = {
        async getInventoryLayout() { return storedLayout; },
        async saveInventoryLayout(_cid, patch) { storedLayout = { ...storedLayout, ...patch }; },
        async getRadialBindings() { return bindings; },
        async saveRadialBinding() {},
        async clearRadialBinding() {},
    };
    const emitted = [];
    const player = {
        id: 7,
        connected: true,
        nickname: 'TESTE F',
        house: 'gryffindor',
        emit(evt, data) { emitted.push({ evt, data: JSON.parse(data) }); },
    };

    const gridSvc = createInventoryGridService({
        getDatabase: () => db,
        getInventoryApi: () => ({ inventory: { async get() { return { items }; } } }),
        getCoreApi: () => ({ characters: { active() { return { id: 42, name: 'TESTE F' }; } } }),
        notify: () => {},
        audioCue: () => {},
        logger: { info() {}, warn() {}, debug() {} },
    });

    const state = await gridSvc.buildPlayerGridState(player);
    assert.equal(state.radialBindings.length, 1, 'Somente slots livres 4..8 devem vir em radialBindings');
    assert.equal(state.radialBindings[0].slot, 4);
    assert.equal(state.radialBindings[0].key, 'c:butterbeer:drink');

    let changedCalls = 0;
    const radialSvc = createRadialService({
        getCoreApi: () => ({ characters: { active() { return { id: 42, name: 'TESTE F' }; } } }),
        getDatabase: () => db,
        getInventoryGrid: () => gridSvc,
        onBindingsChanged: () => { changedCalls += 1; },
        notify: () => {},
        audioCue: () => {},
        logger: { info() {}, warn() {}, debug() {} },
    });

    const assignRes = await radialSvc.handleAssign(player, {
        slot: 4,
        key: 'c:butterbeer:drink',
        itemId: 'butterbeer',
        source: 'custom',
    });
    assert.equal(assignRes.ok, true);
    assert.equal(changedCalls, 1);

    const clearRes = await radialSvc.handleClear(player, { slot: 4 });
    assert.equal(clearRes.ok, true);
    assert.equal(changedCalls, 2);

    const invApp = fs.readFileSync(path.join(VICCS_UI_ROOT, 'ui/inventory/app.js'), 'utf8');
    assert.match(invApp, /TAB \$\{radialSlot\}/);
    assert.match(invApp, /Equipado no radial, slot \$\{selectedRadialSlot\}/);
    assert.match(invApp, /is-bound/);
});

test('Problema 4: Compartimento Seguro valida motivos reais, recusa 5º item e loga estruturado', async () => {
    const items = [1, 2, 3, 4, 5].map((i) => ({
        source: 'custom',
        name: `potion_${i}`,
        slot: 'consumable',
        label: `Poção ${i}`,
        amount: 1,
        usable: true,
    }));
    let storedLayout = { bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };
    const logs = [];
    const db = {
        async getInventoryLayout() { return storedLayout; },
        async saveInventoryLayout(_cid, patch) { storedLayout = { ...storedLayout, ...patch }; },
        async getRadialBindings() { return []; },
    };
    const player = {
        id: 9,
        connected: true,
        nickname: 'TESTE F',
        house: 'gryffindor',
        emit() {},
    };
    const gridSvc = createInventoryGridService({
        getDatabase: () => db,
        getInventoryApi: () => ({ inventory: { async get() { return { items }; } } }),
        getCoreApi: () => ({ characters: { active() { return { id: 99, name: 'TESTE F' }; } } }),
        notify: () => {},
        audioCue: () => {},
        logger: { info: (msg) => logs.push(String(msg)), warn() {}, debug() {} },
    });

    // Item inexistente
    const missingRes = await gridSvc.handleGridAction(player, { action: 'safe', key: 'c:ghost:none', safe: true });
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.reason, 'item_missing');

    // Fixar 4 itens válidos
    for (let i = 1; i <= 4; i++) {
        const res = await gridSvc.handleGridAction(player, { action: 'safe', key: `c:potion_${i}:consumable`, safe: true });
        assert.equal(res.ok, true);
    }
    assert.equal(storedLayout.safePins.length, 4);

    // Duplicado
    const dupRes = await gridSvc.handleGridAction(player, { action: 'safe', key: 'c:potion_1:consumable', safe: true });
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.reason, 'already_pinned');

    // 5º item deve ser recusado sem expulsar o 4º
    const fullRes = await gridSvc.handleGridAction(player, { action: 'safe', key: 'c:potion_5:consumable', safe: true });
    assert.equal(fullRes.ok, false);
    assert.equal(fullRes.reason, 'safe_full');
    assert.match(fullRes.error, /cheio \(4\/4\)/i);
    assert.deepEqual(storedLayout.safePins, [
        'c:potion_1:consumable',
        'c:potion_2:consumable',
        'c:potion_3:consumable',
        'c:potion_4:consumable',
    ]);

    // Log estruturado obrigatório
    assert.ok(logs.some((l) => l.includes('[viccs-ui][safe]') && l.includes('reason=safe_full')));
    assert.ok(logs.some((l) => l.includes('[viccs-ui][safe]') && l.includes('reason=already_pinned')));
    assert.ok(logs.some((l) => l.includes('[viccs-ui][safe]') && l.includes('reason=item_missing')));

    // Remover 1 item e fixar o 5º
    const unpinRes = await gridSvc.handleGridAction(player, { action: 'safe', key: 'c:potion_2:consumable', safe: false });
    assert.equal(unpinRes.ok, true);
    const fifthOk = await gridSvc.handleGridAction(player, { action: 'safe', key: 'c:potion_5:consumable', safe: true });
    assert.equal(fifthOk.ok, true);
    assert.equal(storedLayout.safePins.includes('c:potion_5:consumable'), true);

    const invApp = fs.readFileSync(path.join(VICCS_UI_ROOT, 'ui/inventory/app.js'), 'utf8');
    assert.match(invApp, /function hitTestSafeDropZone/);
    assert.match(invApp, /target\.safeDrop/);
});

test('Extra: Equipamento 3D bloqueia hashes, formata estilo da varinha e todos os PNGs raw existem no disco', () => {
    assert.equal(EquipmentAssets.isHashLike('2b95319b1caf401ab4c5b4abcdef0123'), true);
    assert.equal(EquipmentAssets.isHashLike('Outfit_028_Common'), false);

    assert.equal(
        EquipmentAssets.formatGearLabel('Outfit', 'Outfit_028_Common', '2b95319b1caf401ab4c5b4abcdef0123'),
        'Traje 028 (Comum)',
    );
    assert.equal(
        EquipmentAssets.formatGearLabel('Back', '201551edc5324a39b4f9012345', '201551edc5324a39b4f9012345'),
        'Capa / Túnica',
    );
    assert.equal(
        EquipmentAssets.formatWandStyleLabel('T000_M02_H002_1234'),
        'Estilo T000 · Madeira M02 · Cabo H002',
    );

    const outfitIcon = EquipmentAssets.resolveGearIcon('Outfit', 'Outfit_028_Common');
    assert.equal(outfitIcon.isFallback, false);
    assert.match(outfitIcon.src, /UI_T_GA_Outfit_028_/);

    const wandIcon = EquipmentAssets.resolveWandStyleIcon('T000_M02_H002_1234');
    assert.equal(wandIcon.isFallback, false);
    assert.match(wandIcon.src, /UI_T_T000_M02\.png$/);

    const fallbackBack = EquipmentAssets.resolveGearIcon('Back', '201551edc5324a39b4f9012345');
    assert.equal(fallbackBack.isFallback, true);
    assert.match(fallbackBack.src, /UI_T_FG_Gear_Back\.png$/);

    // Verificar existência física de 100% dos arquivos raw referenciados
    const gearDir = path.join(VICCS_UI_ROOT, 'ui/assets/hl/gear');
    for (const file of Object.values(EquipmentAssets.EQUIPMENT_GEAR_ICONS)) {
        assert.equal(fs.existsSync(path.join(gearDir, file)), true, `Gear PNG ausente: ${file}`);
    }
    const wandsDir = path.join(VICCS_UI_ROOT, 'ui/assets/hl/wands');
    for (const key of EquipmentAssets.EQUIPMENT_WAND_STYLES) {
        assert.equal(fs.existsSync(path.join(wandsDir, `UI_T_${key}.png`)), true, `Wand PNG ausente: UI_T_${key}.png`);
    }
    for (const url of Object.values(EquipmentAssets.EQUIPMENT_CATEGORY_ICONS)) {
        const rel = url.replace(/^fw:\/\/resources\/viccs-ui\//, '');
        assert.equal(fs.existsSync(path.join(VICCS_UI_ROOT, rel)), true, `Categoria PNG ausente: ${rel}`);
    }
});

