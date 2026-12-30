'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SERVER_ROOT = path.resolve(__dirname, '..');
const ITEMS_ROOT = path.join(SERVER_ROOT, 'resources', 'viccs-items');

const pkg = require(path.join(ITEMS_ROOT, 'package.json'));
const defaultCatalog = require(path.join(ITEMS_ROOT, 'config', 'catalog.default.json'));
const defaultConfig = require(path.join(ITEMS_ROOT, 'config', 'default.json'));
const balanceManifest = require(path.join(ITEMS_ROOT, 'config', 'balance.manifest.json'));
const economyConfig = require(path.join(SERVER_ROOT, 'data', 'viccs-economy.json'));

const {
    validateItemInput,
    normalizeItemDef,
    CANONICAL_CATEGORIES,
    STAGES,
    QUALITIES,
    RARITIES,
    KINDS,
    EQUIP_SLOTS,
} = require(path.join(ITEMS_ROOT, 'server', 'item-schema.js'));
const { createItemCatalogService, MAX_SHOP_OFFERS } = require(path.join(ITEMS_ROOT, 'server', 'catalog-service.js'));
const { validateManifest, resolveManifestConfig } = require(path.join(SERVER_ROOT, 'resources', 'viccs-core', 'server', 'balanceManifest.js'));

function makeValidItem(overrides = {}) {
    return {
        id: 'test_herb_raw',
        label: 'Erva de Teste',
        description: 'Material de teste para validação de schema.',
        category: 'Materiais',
        stage: 'raw',
        tier: 2,
        quality: 'fine',
        rarity: 'uncommon',
        kind: 'item',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/items/moonstone.png',
        image: 'fw://resources/viccs-ui/ui/assets/hl/items/moonstone.png',
        w: 1,
        h: 1,
        rotatable: false,
        weightKg: 0.25,
        maxStack: 99,
        buyPrice: 10,
        sellPrice: 4,
        equipable: false,
        equipSlot: null,
        nativeGearId: null,
        consumable: false,
        effect: null,
        recipeMaterial: true,
        durabilityMax: null,
        repairMaterial: null,
        aliases: [],
        nativePatterns: [],
        owner: 'viccs-items',
        crystalAllowed: false,
        ...overrides,
    };
}

test('package.json define contrato correto sem dependências circulares', () => {
    assert.equal(pkg.name, 'viccs-items');
    assert.equal(pkg.version, '1.0.0');
    assert.equal(pkg.mafiahub.priority, 21);
    assert.deepEqual(pkg.mafiahub.serverScripts, ['server/main.js']);
    assert.deepEqual(pkg.mafiahub.exports, ['catalog', 'registry', 'worldNodes', 'tools', 'status']);

    const deps = new Set((pkg.mafiahub.resourceDependencies || []).map((d) => d.name));
    assert.ok(deps.has('hmp-lib'));
    assert.ok(deps.has('hmp-inventory'));
    assert.ok(deps.has('viccs-core'));
    for (const forbidden of ['viccs-ui', 'viccs-zones', 'viccs-quests', 'viccs-needs']) {
        assert.equal(deps.has(forbidden), false, `dependência circular proibida: ${forbidden}`);
    }
});

test('item-schema valida corretamente e bloqueia crystalAllowed=true, currency=crystals, HTML, emoji e path traversal', () => {
    assert.ok(CANONICAL_CATEGORIES.includes('Ferramentas'));
    assert.ok(CANONICAL_CATEGORIES.includes('Materiais'));
    assert.deepEqual(STAGES, ['raw', 'refined', 'final', 'none']);
    assert.deepEqual(QUALITIES, ['common', 'fine', 'superior', 'masterwork']);
    assert.deepEqual(RARITIES, ['common', 'uncommon', 'rare', 'arcane', 'legendary']);
    assert.deepEqual(KINDS, ['item', 'gear', 'tool', 'mount', 'consumable']);
    assert.ok(EQUIP_SLOTS.includes('Tool'));

    assert.equal(validateItemInput(makeValidItem()).ok, true);

    const crystalFlag = validateItemInput(makeValidItem({ crystalAllowed: true }));
    assert.equal(crystalFlag.ok, false);
    assert.match(crystalFlag.errors.join(' '), /crystalAllowed/i);

    const crystalCurrency = validateItemInput(makeValidItem({ currency: 'crystals' }));
    assert.equal(crystalCurrency.ok, false);
    assert.match(crystalCurrency.errors.join(' '), /crystals|Galeões/i);

    // normalizeItemDef sempre força crystalAllowed: false
    const forced = normalizeItemDef(makeValidItem({ crystalAllowed: true }));
    assert.equal(forced.crystalAllowed, false);

    assert.equal(validateItemInput(makeValidItem({ id: 'Invalid_Upper' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ label: '<b>Poção</b>' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ label: 'Poção Mágica 🧪' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ description: 'a'.repeat(401) })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ icon: 'javascript:alert(1)' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ icon: 'data:image/png;base64,aaa' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ image: 'fw://resources/../secret.png' })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ icon: '/assets/hl/moonstone.png' })).ok, true);
    assert.equal(validateItemInput(makeValidItem({ icon: 'assets/hl/moonstone.png' })).ok, true);
    assert.equal(validateItemInput(makeValidItem({ w: 7 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ h: 0 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ tier: 6 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ maxStack: 10001 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ buyPrice: -1 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ sellPrice: 1.5 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ durabilityMax: 0 })).ok, false);
    assert.equal(validateItemInput(makeValidItem({ aliases: Array.from({ length: 17 }, (_, i) => `alias_${i}`) })).ok, false);
});

test('catalog.default.json migra >= 75 itens únicos, reconcilia preços com viccs-economy e preserva aliases/labels PT-BR', () => {
    const items = defaultCatalog.items;
    assert.ok(Array.isArray(items));
    assert.ok(items.length >= 75, `esperado >= 75 itens, obtido ${items.length}`);

    const seen = new Set();
    for (const item of items) {
        assert.equal(seen.has(item.id), false, `ID duplicado: ${item.id}`);
        seen.add(item.id);
        const check = validateItemInput(item);
        assert.equal(check.ok, true, `item inválido ${item.id}: ${check.errors.join('; ')}`);
        assert.equal(item.crystalAllowed, false);
    }

    const svc = createItemCatalogService({ defaultCatalog });

    // Alias legado diagon_cauldron -> diagon_pewter_cauldron (case-insensitive)
    assert.equal(svc.get('diagon_cauldron')?.id, 'diagon_pewter_cauldron');
    assert.equal(svc.get('DIAGON_CAULDRON')?.id, 'diagon_pewter_cauldron');

    // Labels PT-BR
    assert.equal(svc.label('wiggenweld_potion'), 'Poção Wiggenweld');
    assert.equal(svc.label('native:wiggenweld_potion'), 'Poção Wiggenweld');
    assert.equal(svc.label('horklump_juice'), 'Suco de Horklump');
    assert.equal(svc.label('native:horklump_juice'), 'Suco de Horklump');

    // Preços reconciliados com viccs-economy.json (incluindo correção 8x de horklump_juice)
    for (const [econId, econPrice] of Object.entries(economyConfig.items)) {
        const item = svc.get(econId);
        assert.ok(item, `item de viccs-economy ausente no catálogo: ${econId}`);
        assert.equal(item.buyPrice, econPrice.buyPrice, `buyPrice divergente em ${econId}`);
        assert.equal(item.sellPrice, econPrice.sellPrice, `sellPrice divergente em ${econId}`);
    }
    assert.deepEqual(svc.price('horklump_juice'), {
        id: 'horklump_juice',
        buyPrice: 2,
        sellPrice: 1,
        currency: 'galleons',
        crystalAllowed: false,
    });

    // Owners preservados e robes equipáveis
    assert.equal(svc.get('sealed_letter')?.owner, 'hmp-inventory');
    assert.equal(svc.get('evidence_bag')?.owner, 'hmp-inventory');
    assert.equal(svc.get('butterbeer')?.owner, 'viccs-needs');
    assert.equal(svc.get('moonstone')?.owner, 'viccs-ui');
    const robes = svc.get('diagon_school_robes');
    assert.equal(robes?.owner, 'viccs-quests');
    assert.equal(robes?.equipable, true);
    assert.equal(robes?.equipSlot, 'Back');
    assert.equal(robes?.nativeGearId, 'Back_001_Basic');

    // Vassouras migradas
    const brooms = svc.list({ kind: 'mount' });
    assert.equal(brooms.length, 9);
});

test('registerWithInventory só registra owner=viccs-items e hot-reload/override/lojas funcionam sem erro', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-items-test-'));
    const overridePath = path.join(tmpDir, 'viccs-items-catalog.json');

    try {
        // Arquivo inválido não pode quebrar boot
        fs.writeFileSync(overridePath, '{json invalido', 'utf8');

        const registered = [];
        const fakeInv = {
            items: {
                register(def) {
                    registered.push(def);
                },
            },
        };

        const svc = createItemCatalogService({
            defaultCatalog,
            overridePath,
            getInventoryApi: () => fakeInv,
        });

        const expectedViccsItemsCount = defaultCatalog.items.filter((i) => i.owner === 'viccs-items').length;
        const initialReg = svc.registerWithInventory(fakeInv);
        assert.equal(initialReg.ok, true);
        assert.equal(initialReg.registered, expectedViccsItemsCount, 'somente itens owner=viccs-items devem ser registrados por viccs-items');
        assert.equal(initialReg.skipped, defaultCatalog.items.length - expectedViccsItemsCount);
        registered.length = 0;

        // Cria item novo via upsert (owner default: viccs-items)
        const upRes = svc.upsert(makeValidItem({
            id: 'iron_pickaxe_t1',
            label: 'Picareta de Ferro',
            category: 'Ferramentas',
            kind: 'tool',
            stage: 'final',
            equipable: true,
            equipSlot: 'Tool',
            durabilityMax: 80,
            buyPrice: 30,
            sellPrice: 10,
            maxStack: 1,
        }));
        assert.equal(upRes.ok, true);
        assert.equal(registered.length, expectedViccsItemsCount + 1);
        const createdDef = registered.find((d) => d.name === 'iron_pickaxe_t1');
        assert.ok(createdDef, 'item criado via upsert deve ser registrado no inventário');
        assert.equal(createdDef.resource, 'viccs-items');

        // Rejeita tentativa de upsert com crystalAllowed: true
        const badUpsert = svc.upsert(makeValidItem({ id: 'forbidden_crystal_item', crystalAllowed: true }));
        assert.equal(badUpsert.ok, false);

        // Simula reload a partir do disco (novo serviço lendo overridePath)
        const svc2 = createItemCatalogService({
            defaultCatalog,
            overridePath,
            getInventoryApi: () => fakeInv,
        });
        assert.equal(svc2.get('iron_pickaxe_t1')?.label, 'Picareta de Ferro');
        assert.ok(svc2.search('picareta').some((i) => i.id === 'iron_pickaxe_t1'), 'busca por picareta deve incluir iron_pickaxe_t1');

        // Edição externa + reload (formato objeto indexado por id, compatível com itemsEngine.mjs)
        const disk = JSON.parse(fs.readFileSync(overridePath, 'utf8'));
        assert.equal(Array.isArray(disk.items), false);
        disk.items.iron_pickaxe_t1.buyPrice = 45;
        fs.writeFileSync(overridePath, JSON.stringify(disk), 'utf8');
        const reloaded = svc2.reload();
        assert.equal(reloaded.ok, true);
        assert.equal(svc2.price('iron_pickaxe_t1')?.buyPrice, 45);

        // Ofertas dinâmicas de loja respeitam teto de 24
        const manyIds = defaultCatalog.items.slice(0, 30).map((i) => i.id);
        const offers = svc2.buildDynamicShopOffers(manyIds, { buyMultiplier: 1.5, sellMultiplier: 1.0 });
        assert.equal(offers.length, MAX_SHOP_OFFERS);

        // Não remove item de outro owner sem force
        assert.equal(svc2.remove('moonstone').ok, false);
        assert.equal(svc2.remove('iron_pickaxe_t1').ok, true);
        assert.equal(svc2.get('iron_pickaxe_t1'), null);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('balance.manifest.json e config/default.json são válidos no motor de manifestos', () => {
    assert.doesNotThrow(() => validateManifest(balanceManifest));
    assert.equal(balanceManifest.resource, 'viccs-items');
    assert.equal(balanceManifest.overrideFile, 'viccs-items.json');
    assert.equal(balanceManifest.defaultFile, 'config/default.json');
    assert.equal(balanceManifest.hotReload, true);
    assert.equal(balanceManifest.restartRequired, false);

    const resolved = resolveManifestConfig({
        manifest: balanceManifest,
        defaultConfig,
        overrideData: {
            gathering: { yieldMultiplier: 1.5 },
            tools: { rareNeverBreaksPermanently: false },
        },
    });
    assert.equal(resolved.effective.gathering.yieldMultiplier, 1.5);
    assert.equal(resolved.effective.tools.rareNeverBreaksPermanently, false);
    assert.equal(resolved.effective.crafting.stationFeeGalleons, 2);
});
