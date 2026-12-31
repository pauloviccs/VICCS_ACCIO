'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SERVER_ROOT = path.resolve(__dirname, '..');
const { createLifeSkillsDatabase } = require(path.join(SERVER_ROOT, 'resources', 'viccs-lifeskills', 'server', 'database.js'));
const { createLifeSkillService, translateInventoryError } = require(path.join(SERVER_ROOT, 'resources', 'viccs-lifeskills', 'server', 'service.js'));

const HMP_INV_SERVER = path.join(SERVER_ROOT, 'resources', 'hmp-inventory', 'dist', 'server.js');

function makeService({ addImpl, removeImpl, countImpl } = {}) {
    const database = createLifeSkillsDatabase({ mysql: null });
    const invApi = {
        inventory: {
            async count(_p, _id) { return countImpl ? countImpl() : 10; },
            async add(...args) {
                if (addImpl) return addImpl(...args);
                return true;
            },
            async remove(...args) {
                if (removeImpl) return removeImpl(...args);
                return args[2] || 1;
            },
        },
    };
    const toolsApi = {
        async getEquippedTool() {
            return {
                toolSlot: 'main',
                instanceId: 't_1',
                itemId: 'ls_sickle_t1',
                toolType: 'sickle',
                tier: 1,
                durability: 20,
                maxDurability: 20,
                broken: false,
            };
        },
        async wearTool() {
            return { ok: true, durability: 19 };
        },
    };
    return createLifeSkillService({
        database,
        getInventoryApi: () => invApi,
        getToolsApi: () => toolsApi,
        getCharactersApi: () => ({ profiles: { async get() { return { academic_year: 6 }; } } }),
        getClassesApi: () => ({ professions: { async get() { return null; } } }),
        rng: () => 0.1,
    });
}

test('viccs-lifeskills: gatherFromNode traduz HMP_INVENTORY_OVERWEIGHT para PT-BR claro', async () => {
    const service = makeService({
        addImpl: async () => {
            const err = new Error('The inventory cannot carry that much weight');
            err.code = 'HMP_INVENTORY_OVERWEIGHT';
            throw err;
        },
    });
    const node = {
        id: 'herb_overweight_test',
        skillId: 'herbology',
        label: 'Dittany',
        toolType: 'sickle',
        tier: 1,
        minLevel: 1,
        xp: 10,
        drops: [{ itemId: 'ls_dittany_raw', min: 1, max: 1 }],
    };

    const res = await service.gatherFromNode({ id: 1, characterId: 10 }, node);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'DELIVERY_FAILED');
    assert.doesNotMatch(res.reason, /cannot carry/i);
    assert.doesNotMatch(res.reason, /\bweight\b/i);
    assert.match(res.reason, /pesada|peso/i);
});

test('viccs-lifeskills: HMP_INVENTORY_FULL e fallback regex em inglês retornam PT-BR', async () => {
    const service = makeService({
        addImpl: async () => {
            throw new Error('There are not enough inventory slots');
        },
    });
    const node = {
        id: 'herb_full_test',
        skillId: 'herbology',
        label: 'Dittany',
        toolType: 'sickle',
        tier: 1,
        minLevel: 1,
        xp: 10,
        drops: [{ itemId: 'ls_dittany_raw', min: 1, max: 1 }],
    };
    const res = await service.gatherFromNode({ id: 1, characterId: 11 }, node);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'DELIVERY_FAILED');
    assert.doesNotMatch(res.reason, /not enough inventory slots/i);
    assert.match(res.reason, /espaço livre/i);

    // Regex fallback sem código (case-insensitive)
    assert.match(translateInventoryError(new Error('CANNOT CARRY THAT MUCH WEIGHT')), /pesada/i);
    assert.match(translateInventoryError(new Error('Player is OVERWEIGHT')), /pesada/i);
    assert.match(translateInventoryError(new Error('Inventory FULL')), /espaço livre/i);
    assert.match(translateInventoryError(new Error('Not enough Dittany')), /insuficiente/i);
    assert.match(translateInventoryError(new Error("Unknown item 'foo'")), /desconhecido/i);
    assert.match(translateInventoryError(new Error('No character is active')), /personagem ativo/i);
    assert.match(translateInventoryError(new Error('Native items require an online player')), /conectado/i);
    assert.match(translateInventoryError(new Error('That slot is empty')), /vazio/i);
    assert.match(translateInventoryError(new Error('That item cannot be used')), /usado agora/i);

    // Mapeamento direto por err.code
    for (const code of [
        'HMP_INVENTORY_OVERWEIGHT',
        'HMP_INVENTORY_FULL',
        'HMP_INVENTORY_NOT_ENOUGH',
        'HMP_INVENTORY_ITEM_UNKNOWN',
        'HMP_INVENTORY_NO_CHARACTER',
        'HMP_INVENTORY_NATIVE_OFFLINE',
        'HMP_INVENTORY_SLOT_EMPTY',
        'HMP_INVENTORY_NOT_USABLE',
    ]) {
        const msg = translateInventoryError({ code, message: 'English raw error' });
        assert.doesNotMatch(msg, /English raw error/i);
        assert.ok(msg.length > 5);
    }
});

test('viccs-lifeskills: executeRecipe traduz erros de inventário no consumo e na entrega', async () => {
    const station = { id: 'hog_bench', skillId: 'potions', hub: 'hogwarts', tier: 1 };
    const recipe = {
        id: 'rec_test_ptbr',
        skillId: 'potions',
        tier: 1,
        minLevel: 1,
        inputs: [{ itemId: 'ls_dittany_raw', qty: 1 }],
        output: { itemId: 'wiggenweld_potion', qty: 1 },
    };

    const svcConsume = makeService({
        removeImpl: async () => {
            const err = new Error('Not enough ls_dittany_raw');
            err.code = 'HMP_INVENTORY_NOT_ENOUGH';
            throw err;
        },
    });
    const resConsume = await svcConsume.executeRecipe({ id: 2, characterId: 20 }, recipe, station);
    assert.equal(resConsume.ok, false);
    assert.equal(resConsume.code, 'INGREDIENT_CONSUME_ERROR');
    assert.doesNotMatch(resConsume.reason, /not enough/i);
    assert.match(resConsume.reason, /insuficiente/i);

    const svcOutput = makeService({
        addImpl: async (_p, itemId) => {
            if (itemId === 'wiggenweld_potion') {
                return { ok: false, code: 'HMP_INVENTORY_OVERWEIGHT', reason: 'The inventory cannot carry that much weight' };
            }
            return true;
        },
    });
    const resOutput = await svcOutput.executeRecipe({ id: 2, characterId: 21 }, recipe, station);
    assert.equal(resOutput.ok, false);
    assert.equal(resOutput.code, 'OUTPUT_DELIVERY_FAILED');
    assert.doesNotMatch(resOutput.reason, /cannot carry/i);
    assert.doesNotMatch(resOutput.reason, /\bweight\b/i);
    assert.match(resOutput.reason, /pesada/i);
});

test('hmp-inventory/dist/server.js preserva códigos HMP_INVENTORY_* e remove mensagens antigas em inglês', () => {
    const src = fs.readFileSync(HMP_INV_SERVER, 'utf8');

    // Códigos devem permanecer intactos
    for (const code of [
        'HMP_INVENTORY_NO_CHARACTER',
        'HMP_INVENTORY_ITEM_UNKNOWN',
        'HMP_INVENTORY_NATIVE_OFFLINE',
        'HMP_INVENTORY_FULL',
        'HMP_INVENTORY_OVERWEIGHT',
        'HMP_INVENTORY_NOT_ENOUGH',
        'HMP_INVENTORY_SLOT_EMPTY',
        'HMP_INVENTORY_NOT_USABLE',
        'HMP_INVENTORY_CONTAINER_NOT_FOUND',
        'HMP_INVENTORY_SLOT_INVALID',
        'HMP_INVENTORY_SLOT_OCCUPIED',
        'HMP_INVENTORY_SAME_CONTAINER',
        'HMP_INVENTORY_NATIVE_TRANSFER_UNSUPPORTED',
    ]) {
        assert.match(src, new RegExp(`"${code}"`), `código ausente em hmp-inventory: ${code}`);
    }

    // Nenhuma string antiga em inglês em inventoryError / transferError
    for (const oldMsg of [
        'No character is active',
        "Unknown item '",
        'Native items require an online player',
        'There are not enough inventory slots',
        'The inventory cannot carry that much weight',
        'Not enough ${definition.label}',
        'The source slot is empty',
        'That slot is empty',
        'That native item cannot be used',
        'That item cannot be used',
        'The destination does not have enough inventory slots',
        'The destination cannot carry that much weight',
        'The destination slot is outside that container',
        'The destination slot contains a different or full stack',
        'Source and destination must be different containers',
        'Native game items cannot cross a database-container boundary',
        'The source stack contains only',
        "Inventory container '",
    ]) {
        assert.equal(src.includes(oldMsg), false, `string antiga em inglês encontrada em hmp-inventory: ${oldMsg}`);
    }
});
