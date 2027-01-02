// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Authoritative Spatial Grid Inventory Service
// Arquivo: server/inventory-grid-service.js
// Descrição: Coordena configuração balanceável, persistência de
//            posições (x, y, rotated), registro do Expansor de Mochila
//            Mágica e eventos em tempo real de consumo com VFX/SFX.
// ═══════════════════════════════════════════════════════════════

'use strict';

const GridEngine = require('../ui/inventory/grid-engine');
const { HL_COLLECTIBLES, buildCollectibleGridRules } = require('./hl-collectibles');

const BROOM_ID_PATTERN = /^(?:native:)?(?:mount_)?broom[a-z0-9_]*$/i;
const BROOM_STORAGE_HOLDER = 'BroomStorage';
const BROOM_ACTIVE_HOLDER = 'ActiveBroom';
const BROOM_MOVE_TIMEOUT_MS = 8000;
const BROOM_REVISION_TIMEOUT_MS = 5000;

const WIGGENWELD_ITEM_ID = 'WoundCleaning';
const WIGGENWELD_HOLDER = 'HealthPotionStorage';
const WIGGENWELD_NAME = 'native:wiggenweld_potion';
const WIGGENWELD_REFINED_IDS = new Set([
    'ls_wiggenweld_refined_t2',
    'ls_wiggenweld_refined_t3',
]);
const WIGGENWELD_DEFAULT_HEAL_PERCENT = 0.5;
const WIGGENWELD_ACTION_TIMEOUT_MS = 8000;
const WIGGENWELD_REVISION_TIMEOUT_MS = 5000;
const DEFAULT_DROP_EXPIRE_MS = 190000;
const DEATH_DROP_MIN_SCATTER_CM = 35;
const DEATH_DROP_MAX_SCATTER_CM = 90;

function computeMobilityFromWeight(weightSummary) {
    const src = weightSummary && typeof weightSummary === 'object' ? weightSummary : {};
    const maxKgRaw = Number(src.maxKg);
    const maxKg = Number.isFinite(maxKgRaw) && maxKgRaw > 0 ? Math.round(maxKgRaw * 100) / 100 : 0;
    const usedKgRaw = Number(src.usedKg);
    const usedKg = Number.isFinite(usedKgRaw) && usedKgRaw > 0 ? Math.round(usedKgRaw * 100) / 100 : 0;

    let ratio = 0;
    if (maxKg > 0) {
        ratio = Math.round((usedKg / maxKg) * 10000) / 10000;
    } else if (Number.isFinite(Number(src.ratio)) && Number(src.ratio) >= 0) {
        ratio = Math.round(Number(src.ratio) * 10000) / 10000;
    }

    const overloaded = Boolean(src.overloaded === true || (maxKg > 0 && usedKg > maxKg + 0.001) || ratio >= 1.0);
    let mobilityTier = 'normal';
    let speedMultiplier = 1.0;
    let canJog = true;
    let canSprint = true;

    if (overloaded || ratio >= 1.0) {
        mobilityTier = 'overloaded';
        speedMultiplier = 0.50;
        canJog = false;
        canSprint = false;
    } else if (ratio >= 0.90) {
        mobilityTier = 'burdened';
        speedMultiplier = 0.68;
        canJog = false;
        canSprint = false;
    } else if (ratio >= 0.70) {
        mobilityTier = 'heavy';
        speedMultiplier = 0.85;
        canJog = true;
        canSprint = false;
    }

    return {
        usedKg,
        maxKg,
        ratio,
        overloaded,
        mobilityTier,
        speedMultiplier,
        canJog,
        canSprint,
    };
}

function isWiggenweldItem(item) {
    if (!item || typeof item !== 'object') return false;
    const itemId = String(item.itemId || '').trim().toLowerCase();
    const name = String(item.name || '').trim().toLowerCase();
    const holder = String(item.holder || '').trim().toLowerCase();
    if (WIGGENWELD_REFINED_IDS.has(itemId) || WIGGENWELD_REFINED_IDS.has(name)) {
        return true;
    }
    if (item.source !== 'native') return false;
    return itemId === 'woundcleaning'
        || name === WIGGENWELD_NAME
        || name === 'native:woundcleaning'
        || (holder === 'healthpotionstorage' && (!itemId || itemId === 'woundcleaning'));
}

function readPlayerHealthForPotion(player, { pvpApi = null, pvpGlobal = undefined } = {}) {
    if (!player || typeof player !== 'object') {
        return { ok: false, code: 'HEALTH_UNAVAILABLE', message: 'Não foi possível ler sua vida atual no servidor agora.' };
    }
    let isDead = false;
    try {
        isDead = typeof player.isDead === 'function' ? Boolean(player.isDead()) : player.isDead === true;
    } catch (_) {
        isDead = false;
    }
    if (isDead) {
        return { ok: false, code: 'PLAYER_DEAD', message: 'Você não pode usar Poção Wiggenweld enquanto estiver incapacitado.' };
    }
    if (typeof player.setHealth !== 'function') {
        return { ok: false, code: 'HEAL_UNAVAILABLE', message: 'Cura de vida indisponível neste servidor no momento.' };
    }

    let vitals = null;
    let source = '';
    const pid = player.id;
    if (pid !== undefined && pid !== null) {
        try {
            if (typeof pvpApi?.vitals === 'function') {
                const v = pvpApi.vitals(pid);
                if (v && typeof v === 'object') {
                    vitals = v;
                    source = 'hmp-pvp.vitals';
                }
            }
        } catch (_) { }
        if (!vitals) {
            try {
                const hostPvp = pvpGlobal !== undefined ? pvpGlobal : (typeof Pvp !== 'undefined' ? Pvp : null);
                if (typeof hostPvp?.getVitals === 'function') {
                    const v = hostPvp.getVitals(pid);
                    if (v && typeof v === 'object') {
                        vitals = v;
                        source = 'Pvp.getVitals';
                    }
                }
            } catch (_) { }
        }
    }

    const toFinite = (val) => (typeof val === 'number' && Number.isFinite(val) ? val : NaN);

    let hp = vitals ? toFinite(vitals.hp) : NaN;
    let maxHp = vitals ? (toFinite(vitals.max) > 0 ? toFinite(vitals.max) : toFinite(vitals.maxHealth)) : NaN;

    if (!Number.isFinite(hp)) {
        try {
            const legacyHp = typeof player.health === 'number'
                ? player.health
                : (typeof player.getHealth === 'function' ? Number(player.getHealth()) : NaN);
            if (Number.isFinite(legacyHp)) {
                hp = legacyHp;
                if (!source) source = 'legacy';
            }
        } catch (_) { }
    }
    if (!Number.isFinite(maxHp) || maxHp <= 0) {
        try {
            const legacyMax = typeof player.maxHealth === 'number'
                ? player.maxHealth
                : (typeof player.getMaxHealth === 'function' ? Number(player.getMaxHealth()) : NaN);
            if (Number.isFinite(legacyMax) && legacyMax > 0) {
                maxHp = legacyMax;
            }
        } catch (_) { }
    }

    if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) {
        return {
            ok: false,
            code: 'HEALTH_UNAVAILABLE',
            message: 'Não foi possível ler sua vida atual no servidor agora. Tente novamente em instantes.',
        };
    }
    return {
        ok: true,
        hp: Math.max(0, hp),
        max: maxHp,
        source: source || 'unknown',
    };
}

function mapWiggenweldError(err) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' && err.code.trim()
        ? err.code.trim()
        : 'POTION_USE_FAILED';
    const rawMsg = err instanceof Error ? err.message : String(err?.message || err || '');
    const map = {
        PLAYER_DISCONNECTED: 'Jogador desconectado durante o uso da poção.',
        STALE_REVISION: 'Seu inventário mudou durante o uso da poção; tente novamente sem consumo.',
        REVISION_MISMATCH: 'Seu inventário mudou durante o uso da poção; tente novamente sem consumo.',
        REVISION_NOT_PUBLISHED: 'Não foi possível confirmar a revisão do inventário; nada foi alterado.',
        NATIVE_APPLY_FAILED: 'O jogo recusou consumir a Poção Wiggenweld; sua vida e o item não foram alterados.',
        NATIVE_APPLY_TIMEOUT: 'Tempo esgotado aguardando confirmação do jogo; tente novamente.',
        AMBIGUOUS_ITEM: 'Mais de uma pilha de Poção Wiggenweld encontrada; nada foi consumido.',
        ITEM_NOT_FOUND: 'Você não possui Poção Wiggenweld disponível no inventário.',
        INSUFFICIENT_ITEM: 'Quantidade insuficiente de Poção Wiggenweld no inventário.',
        POTION_USE_TIMEOUT: 'Tempo esgotado ao consumir a Poção Wiggenweld; tente novamente.',
        POTION_CONSUME_UNAVAILABLE: 'Este servidor não permite consumir poções pelo inventário agora.',
        USE_DECLINED: 'O jogo recusou usar a poção agora (verifique se está com vida cheia ou em menu).',
        USE_UNAVAILABLE: 'Uso de poção indisponível no jogo neste momento.',
        USE_MISSING_ITEM: 'Você não possui esta poção no inventário do jogo.',
        USE_TIMEOUT: 'Tempo esgotado aguardando o jogo consumir a poção.',
        USE_IN_PROGRESS: 'Já existe outro uso de item em andamento; aguarde.',
        NATIVE_USE_COUNT_MISMATCH: 'A contagem do inventário não confirmou o consumo de 1 unidade.',
        HMP_INVENTORY_NOT_USABLE: 'Este item não pode ser usado pelo inventário.',
    };
    return {
        code,
        message: map[code] || (rawMsg ? `Falha ao usar Poção Wiggenweld: ${rawMsg}` : 'Não foi possível usar a Poção Wiggenweld agora.'),
    };
}

function invokePlayerInventoryRemove(player, itemId, options = {}, timeoutMs = WIGGENWELD_ACTION_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        const inv = player?.inventory;
        const hasPatch = Boolean(inv && typeof inv.patch === 'function');
        const hasRemove = Boolean(inv && typeof inv.remove === 'function');
        if (!hasPatch && !hasRemove) {
            const err = new Error('player.inventory.patch/remove indisponível.');
            err.code = 'POTION_CONSUME_UNAVAILABLE';
            reject(err);
            return;
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            const err = new Error('Timeout ao consumir item do inventário.');
            err.code = 'POTION_USE_TIMEOUT';
            reject(err);
        }, timeoutMs);

        const done = (error, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(result || {});
        };

        try {
            const removeCount = Math.max(1, Math.trunc(Number(options.count) || 1));
            const removeOp = { op: 'remove', itemId, count: removeCount };
            const itemOpts = {};
            if (options.variation) {
                removeOp.variation = String(options.variation).trim();
                itemOpts.variation = removeOp.variation;
            }
            const patchOpts = {};
            const expectedRev = Number(options.expectedRevision);
            if (Number.isSafeInteger(expectedRev) && expectedRev > 0) {
                patchOpts.expectedRevision = expectedRev;
            }

            const ret = hasPatch
                ? inv.patch([removeOp], patchOpts, (error, result) => done(error, result))
                : inv.remove(itemId, removeCount, itemOpts, (error, result) => done(error, result));

            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => done(null, res),
                    (err) => done(err, null),
                );
            }
        } catch (syncErr) {
            done(syncErr, null);
        }
    });
}

function invokePlayerInventoryGiveBack(player, itemId, options = {}, timeoutMs = WIGGENWELD_ACTION_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        const inv = player?.inventory;
        const hasPatch = Boolean(inv && typeof inv.patch === 'function');
        const hasGive = Boolean(inv && typeof inv.give === 'function');
        if (!hasPatch && !hasGive) {
            reject(new Error('Rollback de item indisponível.'));
            return;
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            const err = new Error('Timeout no rollback da poção.');
            err.code = 'POTION_ROLLBACK_TIMEOUT';
            reject(err);
        }, timeoutMs);

        const done = (error, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(result || {});
        };

        try {
            const giveCount = Math.max(1, Math.trunc(Number(options.count) || 1));
            const giveOp = { op: 'give', itemId, count: giveCount };
            const itemOpts = {};
            if (options.variation) {
                giveOp.variation = String(options.variation).trim();
                itemOpts.variation = giveOp.variation;
            }
            const ret = hasPatch
                ? inv.patch([giveOp], {}, (error, result) => done(error, result))
                : inv.give(itemId, giveCount, itemOpts, (error, result) => done(error, result));
            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => done(null, res),
                    (err) => done(err, null),
                );
            }
        } catch (syncErr) {
            done(syncErr, null);
        }
    });
}

async function waitForInventoryRevisionStrict(player, revision, timeoutMs = WIGGENWELD_REVISION_TIMEOUT_MS) {
    const rev = Number(revision);
    if (!Number.isSafeInteger(rev) || rev <= 0) return null;
    if (typeof player?.inventory?.waitForRevision !== 'function') return null;
    let timer = null;
    try {
        const state = await Promise.race([
            Promise.resolve(player.inventory.waitForRevision(rev)),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    const err = new Error('Tempo esgotado aguardando confirmação da revisão.');
                    err.code = 'NATIVE_APPLY_TIMEOUT';
                    reject(err);
                }, timeoutMs);
            }),
        ]);
        if (Array.isArray(state?.applyErrors) && state.applyErrors.length > 0) {
            const err = new Error('O jogo reportou erros ao aplicar a revisão do inventário.');
            err.code = 'NATIVE_APPLY_FAILED';
            err.applyErrors = state.applyErrors;
            throw err;
        }
        return state;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function isActiveBroomHolder(holder) {
    return String(holder || '').trim().toLowerCase() === 'activebroom';
}

function isStorageBroomHolder(holder) {
    return String(holder || '').trim().toLowerCase() === 'broomstorage';
}

function isBroomItem(item) {
    if (!item || typeof item !== 'object') return false;
    const kind = String(item.kind || '').trim().toLowerCase();
    if (kind === 'mount') return true;
    const holder = String(item.holder || '').trim().toLowerCase();
    if (holder === 'broomstorage' || holder === 'activebroom') return true;
    const itemId = String(item.itemId || '').trim().toLowerCase();
    const name = String(item.name || '').trim().toLowerCase();
    return BROOM_ID_PATTERN.test(itemId) || BROOM_ID_PATTERN.test(name) || name === 'moontrimmer';
}

function isBroomRowEquipped(item) {
    return isActiveBroomHolder(item?.holder) || item?.equipped === true;
}

function buildBroomSummary(items = [], options = {}) {
    const canEquipServerSide = options?.canEquipServerSide === true;
    const ownedMap = new Map();
    const duplicateKeys = [];
    const equippedKeys = [];

    for (const item of Array.isArray(items) ? items : []) {
        if (!isBroomItem(item)) continue;
        const itemId = String(item.itemId || '').trim();
        const name = String(item.name || '').trim();
        const variation = String(item.variation || '').trim();
        const holder = String(item.holder || '').trim();
        const activeHolder = isActiveBroomHolder(holder);
        const storedHolder = isStorageBroomHolder(holder);
        const rowEquipped = isBroomRowEquipped(item);
        const key = item.source === 'native' || (!item.source && itemId)
            ? `n:${(itemId || name).toLowerCase()}:${variation.toLowerCase()}`
            : `c:${name.toLowerCase()}:${item.slot ?? ''}`;

        if (ownedMap.has(key)) {
            if (!duplicateKeys.includes(key)) duplicateKeys.push(key);
            const prev = ownedMap.get(key);
            if (activeHolder && !prev.isActiveHolder) {
                prev.holder = holder;
                prev.isActiveHolder = true;
                prev.isStoredHolder = false;
                prev.equipped = true;
                if (!equippedKeys.includes(key)) equippedKeys.unshift(key);
            } else if (rowEquipped && !prev.equipped) {
                prev.equipped = true;
                if (!equippedKeys.includes(key)) equippedKeys.push(key);
            }
            if (item.unique === true) prev.unique = true;
            continue;
        }

        const entry = {
            key,
            source: item.source === 'native' || (!item.source && itemId) ? 'native' : 'custom',
            itemId: itemId || null,
            name: name || itemId || 'broom',
            label: String(item.label || itemId || name || 'Vassoura'),
            holder: holder || null,
            isActiveHolder: activeHolder,
            isStoredHolder: storedHolder,
            variation: variation || null,
            unique: item.unique === true,
            amount: Math.max(1, Number(item.amount ?? item.count ?? 1) || 1),
            icon: String(item.icon || ''),
            equipped: rowEquipped,
        };
        ownedMap.set(key, entry);
        if (entry.equipped) {
            if (activeHolder) equippedKeys.unshift(key);
            else equippedKeys.push(key);
        }
    }

    const owned = [...ownedMap.values()];
    const hasConflict = equippedKeys.length > 1;
    const equippedKey = equippedKeys.length ? equippedKeys[0] : null;
    const equippedItem = equippedKey ? ownedMap.get(equippedKey) : null;

    return {
        owned,
        count: owned.length,
        equippedKey,
        equippedItem,
        hasConflict,
        duplicateKeys,
        capability: {
            canEquipServerSide,
            knownStorageHolder: BROOM_STORAGE_HOLDER,
            knownEquippedHolder: BROOM_ACTIVE_HOLDER,
            unknownEquippedHolder: false,
            missingContract: canEquipServerSide
                ? null
                : 'player.inventory.move(itemId, { fromHolder: "BroomStorage", toHolder: "ActiveBroom", count: 1 }, callback)',
            reason: canEquipServerSide
                ? 'Troca autoritativa pelo servidor entre BroomStorage e ActiveBroom via player.inventory.move(). Se estiver montado, desmonte antes de trocar.'
                : 'Este host não expõe player.inventory.move(); a troca de vassoura ativa depende do menu nativo do jogo.',
        },
    };
}

function parseBroomKeyParts(rawKey) {
    const k = String(rawKey || '').trim();
    if (!k.toLowerCase().startsWith('n:')) return { itemId: '', variation: '' };
    const rest = k.slice(2);
    const sep = rest.indexOf(':');
    if (sep < 0) return { itemId: rest.trim(), variation: '' };
    return {
        itemId: rest.slice(0, sep).trim(),
        variation: rest.slice(sep + 1).trim(),
    };
}

function mapBroomMoveError(err) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' && err.code.trim()
        ? err.code.trim()
        : 'BROOM_MOVE_FAILED';
    const rawMsg = err instanceof Error ? err.message : String(err?.message || err || '');
    const map = {
        INVALID_HOLDER: 'O host recusou a movimentação entre BroomStorage e ActiveBroom.',
        AMBIGUOUS_ITEM: 'Mais de uma vassoura idêntica encontrada; especifique a variação.',
        PLAYER_DISCONNECTED: 'Jogador desconectado durante a troca de vassoura.',
        NATIVE_APPLY_FAILED: 'O jogo recusou a troca de vassoura (desmonte antes de trocar).',
        NATIVE_APPLY_TIMEOUT: 'Tempo esgotado aguardando confirmação do jogo.',
        STALE_REVISION: 'O inventário mudou durante a troca; tente novamente.',
        REVISION_MISMATCH: 'O inventário mudou durante a troca; tente novamente.',
        BROOM_MOVE_TIMEOUT: 'Tempo esgotado aguardando o servidor confirmar a vassoura.',
    };
    return {
        code,
        message: map[code] || (rawMsg ? `Falha ao trocar vassoura: ${rawMsg}` : 'Não foi possível trocar a vassoura agora.'),
    };
}

function invokePlayerInventoryMove(player, itemId, moveOptions, timeoutMs = BROOM_MOVE_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        if (!player?.inventory || typeof player.inventory.move !== 'function') {
            const err = new Error('player.inventory.move indisponível.');
            err.code = 'BROOM_MOVE_UNAVAILABLE';
            reject(err);
            return;
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            const err = new Error('Timeout em player.inventory.move.');
            err.code = 'BROOM_MOVE_TIMEOUT';
            reject(err);
        }, timeoutMs);

        const done = (error, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(result || {});
        };

        try {
            const ret = player.inventory.move(itemId, moveOptions, (error, result) => done(error, result));
            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => done(null, res),
                    (err) => done(err, null),
                );
            }
        } catch (syncErr) {
            done(syncErr, null);
        }
    });
}

async function waitForInventoryRevisionSafe(player, revision, timeoutMs = BROOM_REVISION_TIMEOUT_MS) {
    const rev = Number(revision);
    if (!Number.isSafeInteger(rev) || rev <= 0) return null;
    if (typeof player?.inventory?.waitForRevision !== 'function') return null;
    let timer = null;
    try {
        return await Promise.race([
            Promise.resolve(player.inventory.waitForRevision(rev)),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve(null), timeoutMs);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function mergeCategoriesWithDefaults(rawCategories) {
    const base = Array.isArray(rawCategories) && rawCategories.length
        ? [...rawCategories]
        : [...GridEngine.DEFAULT_CATEGORIES];
    if (!base.includes('Ferramentas')) {
        const eqIdx = base.indexOf('Equipamentos');
        if (eqIdx >= 0) base.splice(eqIdx + 1, 0, 'Ferramentas');
        else base.push('Ferramentas');
    }
    if (!base.includes('Materiais')) {
        const ingIdx = base.indexOf('Ingredientes & Outros');
        if (ingIdx >= 0) base.splice(ingIdx, 0, 'Materiais');
        else base.push('Materiais');
    }
    return base;
}

function deepMergeConfig(base, override) {
    if (!override || typeof override !== 'object') {
        return {
            ...base,
            categories: mergeCategoriesWithDefaults(base.categories),
        };
    }
    const collectibleRules = buildCollectibleGridRules();
    const mergedItems = { ...collectibleRules, ...(base.items || {}), ...(override.items || {}) };
    const wiggenRule = mergedItems.wiggenweld_potion || {
        w: 1,
        h: 1,
        weightKg: 0.25,
        rotatable: false,
        category: 'Poções',
        rarity: 'uncommon',
        sfxCategory: 'pocao',
        useSfx: 'UI_ActionSelection_Open',
        useVfx: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
    };
    const nativeWiggenRule = { ...wiggenRule, label: wiggenRule.label || 'Poção Wiggenweld', category: wiggenRule.category || 'Poções' };
    if (!mergedItems[WIGGENWELD_NAME]) mergedItems[WIGGENWELD_NAME] = nativeWiggenRule;
    if (!mergedItems.woundcleaning) mergedItems.woundcleaning = nativeWiggenRule;
    const defaultNewAliases = {
        materiais: 'Materiais',
        material: 'Materiais',
        materials: 'Materiais',
        ferramenta: 'Ferramentas',
        ferramentas: 'Ferramentas',
        tools: 'Ferramentas',
    };
    return {
        ...base,
        ...override,
        grid: { ...(base.grid || {}), ...(override.grid || {}) },
        weight: { ...(base.weight || {}), ...(override.weight || {}) },
        expanderItem: { ...(base.expanderItem || {}), ...(override.expanderItem || {}) },
        wiggenweld: { healPercent: WIGGENWELD_DEFAULT_HEAL_PERCENT, minHeal: 1, ...(base.wiggenweld || {}), ...(override.wiggenweld || {}) },
        consumeDefaults: { ...(base.consumeDefaults || {}), ...(override.consumeDefaults || {}) },
        categoryAliases: { ...defaultNewAliases, ...(base.categoryAliases || {}), ...(override.categoryAliases || {}) },
        items: mergedItems,
        categories: mergeCategoriesWithDefaults(
            Array.isArray(override.categories) && override.categories.length
                ? override.categories
                : base.categories,
        ),
    };
}

function isSoulboundItem(item, metadata = item?.metadata) {
    const meta = metadata && typeof metadata === 'object' ? metadata : {};
    const itemName = String(item?.name || '').trim().toLowerCase();
    const itemId = String(item?.itemId || '').trim().toLowerCase();
    return Boolean(
        item?.soulbound === true
        || meta.soulbound === true
        || meta.vaultKey === true
        || itemName === 'gringottes_vault_key'
        || itemId === 'gringottes_vault_key',
    );
}

function createInventoryGridService({
    resourceName = 'viccs-ui',
    defaultConfig = {},
    loadConfigOverride = null,
    getDatabase,
    getInventoryApi,
    getCoreApi,
    getCharactersApi = null,
    getPvpApi = null,
    getDownedService = null,
    getItemsCatalog = null,
    getLifeskillsApi = null,
    getWorldDropService = null,
    worldDropService = null,
    downedService = null,
    notify,
    audioCue,
    logger,
    now = () => Date.now(),
    dropExpireMs = DEFAULT_DROP_EXPIRE_MS,
    dropCooldownMs = 350,
    pickupMaxDistanceCm = 450,
    dropForwardOffsetCm = 75,
} = {}) {
    let config = deepMergeConfig({}, defaultConfig);
    const broomMoveInFlight = new Set();
    const wiggenweldUseInFlight = new Set();
    const inFlightPickups = new Set();
    const dropInFlight = new Set();
    const lastDropAtByPlayer = new Map();
    let broomActionSeq = 0;
    let dropSeq = 0;

    function resolveDownedService() {
        if (typeof getDownedService === 'function') {
            try {
                const svc = getDownedService();
                if (svc) return svc;
            } catch (_) { }
        }
        if (downedService && typeof downedService === 'object') return downedService;
        try {
            if (typeof ViccsCore !== 'undefined' && ViccsCore?.downed) return ViccsCore.downed;
        } catch (_) { }
        return null;
    }

    function resolveWiggenweldTarget(player, payload, svc) {
        if (payload?.targetPlayer && typeof payload.targetPlayer === 'object') {
            return payload.targetPlayer;
        }
        const targetId = Number(payload?.targetPlayerId ?? payload?.targetId ?? 0);
        if (Number.isSafeInteger(targetId) && targetId > 0 && targetId !== Number(player?.id)) {
            if (typeof svc?.resolvePlayer === 'function') {
                try {
                    const found = svc.resolvePlayer(targetId);
                    if (found) return found;
                } catch (_) { }
            }
            if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function') {
                try {
                    const found = PlayerManager.getById(targetId);
                    if (found) return found;
                } catch (_) { }
            }
        }
        return player;
    }

    function isTargetDownedForWiggenweld(targetPlayer, svc) {
        if (!targetPlayer || !svc) return false;
        try {
            if (typeof svc.isDowned === 'function' && svc.isDowned(targetPlayer)) return true;
        } catch (_) { }
        try {
            const dead = typeof targetPlayer.isDead === 'function'
                ? Boolean(targetPlayer.isDead())
                : targetPlayer.isDead === true;
            if (dead && typeof svc.getState === 'function') {
                const st = svc.getState(targetPlayer);
                if (st && !st.disconnectedWhileDowned) return true;
            }
        } catch (_) { }
        return false;
    }

    function nextBroomActionResult(payload) {
        broomActionSeq += 1;
        return {
            seq: broomActionSeq,
            timestamp: Date.now(),
            ...payload,
        };
    }

    function canMoveBrooms(player) {
        return Boolean(player?.inventory && typeof player.inventory.move === 'function');
    }

    function readAuthoritativeBroomRows(player, fallbackItems = []) {
        if (typeof player?.inventory?.list === 'function') {
            try {
                const raw = player.inventory.list();
                if (Array.isArray(raw)) {
                    return raw.filter((row) => row && typeof row === 'object' && isBroomItem(row));
                }
            } catch (_) { }
        }
        return (Array.isArray(fallbackItems) ? fallbackItems : [])
            .filter((row) => row && typeof row === 'object' && row.source === 'native' && isBroomItem(row));
    }

    function findMatchingBroomRows(rows, { itemId, variation, key }, holderFilterFn) {
        const keyParts = parseBroomKeyParts(key);
        const wantedId = String(itemId || keyParts.itemId || '').trim().toLowerCase();
        const wantedVar = String(variation ?? keyParts.variation ?? '').trim().toLowerCase();
        if (!wantedId) return [];
        return rows.filter((row) => {
            if (!holderFilterFn(row.holder)) return false;
            const rowId = String(row.itemId || '').trim().toLowerCase();
            if (rowId !== wantedId) return false;
            if (wantedVar) {
                return String(row.variation || '').trim().toLowerCase() === wantedVar;
            }
            return true;
        });
    }

    async function handleBroomHolderAction(player, payload, currentState, { activeChar, action }) {
        const isEquip = action === 'broom:equip';
        const key = String(payload?.key || '').trim();
        const rawItemId = String(payload?.itemId || '').trim();
        const rawVariation = payload?.variation !== undefined && payload?.variation !== null
            ? String(payload.variation).trim()
            : '';

        if (!canMoveBrooms(player)) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: 'BROOM_MOVE_UNAVAILABLE',
                message: 'Este host não expõe player.inventory.move(); troque a vassoura pelo menu nativo do jogo.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        const pid = player.id;
        if (broomMoveInFlight.has(pid)) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: 'BROOM_MOVE_IN_FLIGHT',
                message: 'Já existe uma troca de vassoura em andamento. Aguarde a confirmação.',
            });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: currentState };
        }

        const rows = readAuthoritativeBroomRows(player, currentState.items);
        const query = { itemId: rawItemId, variation: rawVariation, key };

        if (isEquip) {
            const alreadyActive = findMatchingBroomRows(rows, query, isActiveBroomHolder);
            if (alreadyActive.length > 0) {
                const chosen = alreadyActive[0];
                const lastAction = nextBroomActionResult({
                    ok: true,
                    action,
                    key,
                    itemId: String(chosen.itemId || rawItemId),
                    code: 'ALREADY_EQUIPPED',
                    alreadyEquipped: true,
                    message: 'Esta vassoura já está equipada em ActiveBroom.',
                });
                const nextState = await emitGridState(player, { lastAction });
                return { ok: true, alreadyEquipped: true, state: nextState };
            }
        } else {
            const activeMatches = findMatchingBroomRows(rows, query, isActiveBroomHolder);
            if (activeMatches.length === 0) {
                const storedMatches = findMatchingBroomRows(rows, query, isStorageBroomHolder);
                if (storedMatches.length > 0) {
                    const lastAction = nextBroomActionResult({
                        ok: true,
                        action,
                        key,
                        itemId: String(storedMatches[0].itemId || rawItemId),
                        code: 'ALREADY_STORED',
                        alreadyStored: true,
                        message: 'Esta vassoura já está guardada em BroomStorage.',
                    });
                    const nextState = await emitGridState(player, { lastAction });
                    return { ok: true, alreadyStored: true, state: nextState };
                }
            }
        }

        const sourceMatches = findMatchingBroomRows(
            rows,
            query,
            isEquip ? isStorageBroomHolder : isActiveBroomHolder,
        );

        if (sourceMatches.length === 0) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: isEquip ? 'BROOM_NOT_STORED' : 'BROOM_NOT_EQUIPPED',
                message: isEquip
                    ? 'Vassoura não encontrada em BroomStorage.'
                    : 'Vassoura não está equipada em ActiveBroom.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        if (sourceMatches.length > 1) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: String(sourceMatches[0].itemId || rawItemId),
                code: 'AMBIGUOUS_ITEM',
                message: 'Mais de uma vassoura correspondente encontrada; especifique variação.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        const targetRow = sourceMatches[0];
        const canonicalItemId = String(targetRow.itemId || '').trim();
        const moveOptions = {
            fromHolder: isEquip ? BROOM_STORAGE_HOLDER : BROOM_ACTIVE_HOLDER,
            toHolder: isEquip ? BROOM_ACTIVE_HOLDER : BROOM_STORAGE_HOLDER,
            count: 1,
        };
        if (targetRow.variation) {
            moveOptions.variation = String(targetRow.variation).trim();
        }
        if (targetRow.unique === true) {
            moveOptions.unique = true;
        }

        broomMoveInFlight.add(pid);
        try {
            const result = await invokePlayerInventoryMove(player, canonicalItemId, moveOptions);
            await waitForInventoryRevisionSafe(player, result?.revision);
            const invApi = getInventoryApi?.();
            if (invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }
            audioCue?.(player, 'uiConfirm', 1.1);
            const lastAction = nextBroomActionResult({
                ok: true,
                action,
                key,
                itemId: canonicalItemId,
                fromHolder: moveOptions.fromHolder,
                toHolder: moveOptions.toHolder,
                revision: result?.revision ?? null,
                code: isEquip ? 'BROOM_EQUIPPED' : 'BROOM_STORED',
                message: isEquip
                    ? 'Vassoura equipada em ActiveBroom!'
                    : 'Vassoura guardada em BroomStorage.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: true, state: nextState, result };
        } catch (err) {
            const mapped = mapBroomMoveError(err);
            logger?.warn?.(`[viccs-ui] broom move recusado player=#${pid} item=${canonicalItemId} ${moveOptions.fromHolder}->${moveOptions.toHolder} (${mapped.code}: ${mapped.message})`);
            audioCue?.(player, 'denied', 1.1);
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: canonicalItemId,
                code: mapped.code,
                message: mapped.message,
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: mapped.code, error: mapped.message, state: nextState };
        } finally {
            broomMoveInFlight.delete(pid);
        }
    }

    function readAuthoritativeWiggenweldRows(player, fallbackItems = []) {
        const rows = [];
        const hasNativeList = typeof player?.inventory?.list === 'function';
        if (hasNativeList) {
            try {
                const raw = player.inventory.list();
                if (Array.isArray(raw)) {
                    for (const row of raw) {
                        if (!row || typeof row !== 'object') continue;
                        const rowId = String(row.itemId || '').trim().toLowerCase();
                        const count = Math.trunc(Number(row.count) || 0);
                        if (count <= 0) continue;
                        if (rowId === 'woundcleaning' || WIGGENWELD_REFINED_IDS.has(rowId)) {
                            rows.push(row);
                        }
                    }
                }
            } catch (_) { }
        }
        const fallbacks = (Array.isArray(fallbackItems) ? fallbackItems : [])
            .filter((row) => {
                if (!row || typeof row !== 'object') return false;
                if (Math.trunc(Number(row.amount ?? row.count) || 0) <= 0) return false;
                if (!isWiggenweldItem(row)) return false;
                const rowId = String(row.itemId || row.name || '').trim().toLowerCase();
                if (hasNativeList && !WIGGENWELD_REFINED_IDS.has(rowId)) return false;
                return true;
            });
        for (const row of fallbacks) {
            const rowId = String(row.itemId || row.name || '').trim().toLowerCase();
            const rowVar = String(row.variation || '').trim().toLowerCase();
            const existingIdx = rows.findIndex((r) => {
                const rId = String(r.itemId || r.name || '').trim().toLowerCase();
                const rVar = String(r.variation || '').trim().toLowerCase();
                return rId === rowId && rVar === rowVar;
            });
            if (existingIdx >= 0) {
                const existing = rows[existingIdx];
                if (row.metadata && typeof row.metadata === 'object') {
                    rows[existingIdx] = {
                        ...existing,
                        metadata: {
                            ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
                            ...row.metadata,
                        },
                    };
                }
            } else {
                rows.push(row);
            }
        }
        return rows;
    }

    function filterWiggenweldMatches(rows, payload, key, rawVariation) {
        let matches = rows.filter((row) => !rawVariation || String(row.variation || '').trim().toLowerCase() === rawVariation.toLowerCase());
        if (matches.length > 1) {
            const requestedId = String(payload?.itemId || '').trim().toLowerCase();
            const keyParts = String(key || '').split(':');
            const keyId = keyParts.length >= 2 ? String(keyParts[1] || '').trim().toLowerCase() : '';
            const targetId = requestedId || keyId;
            if (targetId) {
                const idMatches = matches.filter((row) => {
                    const rowItemId = String(row.itemId || '').trim().toLowerCase();
                    const rowName = String(row.name || '').trim().toLowerCase();
                    return rowItemId === targetId || rowName === targetId;
                });
                if (idMatches.length >= 1) matches = idMatches;
            }
        }
        if (matches.length > 1) {
            const storageMatches = matches.filter((row) => String(row.holder || '').trim().toLowerCase() === 'healthpotionstorage');
            if (storageMatches.length === 1) matches = storageMatches;
        }
        return matches;
    }

    async function handleWiggenweldUse(player, payload, currentState, { activeChar }) {
        const pid = player.id;
        const key = String(payload?.key || `n:${WIGGENWELD_ITEM_ID}:`).trim();
        const rawVariation = payload?.variation !== undefined && payload?.variation !== null
            ? String(payload.variation).trim()
            : '';

        const fail = async (code, message, extra = {}) => {
            audioCue?.(player, 'denied', 1.1);
            const lastAction = nextBroomActionResult({
                ok: false,
                action: 'potion:use',
                key,
                itemId: WIGGENWELD_ITEM_ID,
                code,
                message,
                ...extra,
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code, error: message, state: nextState };
        };

        if (wiggenweldUseInFlight.has(pid)) {
            const message = 'Já existe um uso de Poção Wiggenweld em andamento. Aguarde a confirmação.';
            const lastAction = nextBroomActionResult({
                ok: false,
                action: 'potion:use',
                key,
                itemId: WIGGENWELD_ITEM_ID,
                code: 'POTION_USE_IN_FLIGHT',
                message,
            });
            return { ok: false, code: 'POTION_USE_IN_FLIGHT', error: message, state: currentState, lastAction };
        }

        const downedSvc = resolveDownedService();
        const targetPlayer = resolveWiggenweldTarget(player, payload, downedSvc);
        const shouldReviveDowned = Boolean(
            downedSvc
            && typeof downedSvc.reviveByHelper === 'function'
            && isTargetDownedForWiggenweld(targetPlayer, downedSvc),
        );

        if (shouldReviveDowned) {
            if (targetPlayer && targetPlayer !== player && downedSvc?.isDowned?.(player)) {
                return fail('HELPER_DOWNED', 'Você não pode reanimar outro bruxo enquanto estiver desmaiado.');
            }
            if (targetPlayer && targetPlayer !== player) {
                const helperPos = player?.position || player?.location?.()?.position || null;
                const targetPos = targetPlayer?.position || targetPlayer?.location?.()?.position || null;
                if (helperPos && targetPos) {
                    const maxRangeCm = Math.max(200, Number(config.wiggenweld?.reviveRangeCm) || 800);
                    const distCm = Math.hypot(
                        Number(targetPos.x) - Number(helperPos.x),
                        Number(targetPos.y) - Number(helperPos.y),
                        Number(targetPos.z) - Number(helperPos.z),
                    );
                    if (Number.isFinite(distCm) && distCm > maxRangeCm) {
                        return fail('OUT_OF_RANGE', 'Aproxime-se do bruxo caído para aplicar a Poção Wiggenweld.');
                    }
                }
            }
            const rows = readAuthoritativeWiggenweldRows(player, currentState.items);
            const matches = filterWiggenweldMatches(rows, payload, key, rawVariation);
            if (matches.length === 0) {
                return fail('ITEM_NOT_FOUND', 'Você não possui Poção Wiggenweld disponível no inventário.');
            }
            if (matches.length > 1) {
                return fail('AMBIGUOUS_ITEM', 'Mais de uma pilha de Poção Wiggenweld encontrada; nada foi consumido.');
            }

            const targetRow = matches[0];
            const canonicalItemId = String(targetRow.itemId || targetRow.name || WIGGENWELD_ITEM_ID).trim() || WIGGENWELD_ITEM_ID;
            const isCustomWiggenweld = String(targetRow.source || '').toLowerCase() !== 'native' && WIGGENWELD_REFINED_IDS.has(canonicalItemId.toLowerCase());
            const targetItemName = isCustomWiggenweld ? canonicalItemId : WIGGENWELD_NAME;
            const targetLabel = String(targetRow.label || 'Poção Wiggenweld');
            const targetMeta = targetRow?.metadata && typeof targetRow.metadata === 'object' ? { ...targetRow.metadata } : {};
            const variation = rawVariation || String(targetRow.variation || '').trim();
            const countBefore = Math.trunc(Number(targetRow.count ?? targetRow.amount) || 0);
            if (countBefore < 1) {
                return fail('ITEM_NOT_FOUND', 'Você não possui Poção Wiggenweld disponível no inventário.');
            }

            const fallbackPct = Math.max(0.05, Math.min(1, Number(config.wiggenweld?.healPercent ?? WIGGENWELD_DEFAULT_HEAL_PERCENT) || WIGGENWELD_DEFAULT_HEAL_PERCENT));
            let healPct = fallbackPct;
            let bonusReviveHp = null;
            try {
                const bonus = getLifeskillsApi?.()?.getPotionBonus?.(player, canonicalItemId, targetMeta);
                if (bonus && Number.isFinite(Number(bonus.healMultiplier))) {
                    healPct = Math.max(0.05, Math.min(1, Number(bonus.healMultiplier)));
                }
                if (bonus && Number.isFinite(Number(bonus.reviveHealth))) {
                    bonusReviveHp = Math.max(35, Math.min(85, Math.round(Number(bonus.reviveHealth))));
                }
            } catch (_) {}
            const minHeal = Math.max(1, Math.round(Number(config.wiggenweld?.minHeal ?? 1) || 1));
            const rawMax = Number(targetPlayer?.maxHealth ?? (typeof targetPlayer?.getMaxHealth === 'function' ? targetPlayer.getMaxHealth() : NaN));
            const reviveOptions = bonusReviveHp !== null
                ? { health: bonusReviveHp }
                : (Number.isFinite(rawMax) && rawMax > 0
                    ? { health: Math.max(minHeal, Math.round(rawMax * healPct)) }
                    : {});

            const expectedRevision = Number(player?.inventory?.revision);
            wiggenweldUseInFlight.add(pid);
            try {
                const invApiForUse = getInventoryApi?.();
                let removeRes = null;
                if (isCustomWiggenweld) {
                    if (typeof invApiForUse?.inventory?.remove !== 'function') {
                        return fail('INVENTORY_UNAVAILABLE', 'Inventário custom indisponível para consumir a poção.');
                    }
                    const rem = await Promise.resolve(invApiForUse.inventory.remove(player, canonicalItemId, 1, { metadata: targetMeta }));
                    const remCount = typeof rem === 'boolean' ? (rem ? 1 : 0) : Math.trunc(Number(rem) || 0);
                    if (remCount < 1) {
                        return fail('ITEM_NOT_FOUND', 'Não foi possível consumir a poção refinada do inventário.');
                    }
                    removeRes = { ok: true, removed: remCount };
                } else {
                    removeRes = await invokePlayerInventoryRemove(player, canonicalItemId, {
                        variation,
                        expectedRevision: Number.isSafeInteger(expectedRevision) && expectedRevision > 0 ? expectedRevision : undefined,
                    });
                    await waitForInventoryRevisionStrict(player, removeRes?.revision);
                }

                let reviveRes = null;
                try {
                    reviveRes = await Promise.resolve(downedSvc.reviveByHelper(targetPlayer, player, 'wiggenweld', reviveOptions));
                    if (!reviveRes?.ok) {
                        throw new Error(reviveRes?.reason || 'revive_failed');
                    }
                } catch (revErr) {
                    logger?.error?.(`[viccs-ui] reviveByHelper falhou após consumir ${canonicalItemId} para player=#${pid}: ${revErr?.message || revErr}`);
                    let rolledBack = false;
                    try {
                        if (isCustomWiggenweld && typeof invApiForUse?.inventory?.add === 'function') {
                            await Promise.resolve(invApiForUse.inventory.add(player, canonicalItemId, 1, { metadata: targetMeta }));
                        } else {
                            const rbRes = await invokePlayerInventoryGiveBack(player, canonicalItemId, { variation });
                            await waitForInventoryRevisionStrict(player, rbRes?.revision);
                        }
                        rolledBack = true;
                    } catch (rbErr) {
                        logger?.error?.(`[viccs-ui] Rollback de ${canonicalItemId} falhou após falha de reanimação para player=#${pid}: ${rbErr?.message || rbErr}`);
                    }
                    return fail(
                        'REVIVE_APPLY_FAILED',
                        rolledBack
                            ? 'Não foi possível reanimar o alvo; a Poção Wiggenweld foi devolvida ao inventário.'
                            : 'Não foi possível reanimar após consumir a poção; avise a equipe.',
                    );
                }

                const invApi = invApiForUse || getInventoryApi?.();
                if (!isCustomWiggenweld && invApi?.native?.save && activeChar?.id) {
                    await Promise.resolve(invApi.native.save(player, activeChar)).catch((saveErr) => {
                        logger?.warn?.(`[viccs-ui] Falha ao persistir inventário após Wiggenweld revive player=#${pid}: ${saveErr?.message || saveErr}`);
                    });
                }

                const remainingAmount = isCustomWiggenweld
                    ? Math.max(0, countBefore - 1)
                    : (typeof player?.inventory?.list === 'function'
                        ? readAuthoritativeWiggenweldRows(player, []).reduce((sum, r) => sum + Math.max(0, Math.trunc(Number(r.count) || 0)), 0)
                        : Math.max(0, countBefore - 1));

                const spec = GridEngine.resolveItemSpec(
                    { source: isCustomWiggenweld ? 'custom' : 'native', name: targetItemName, itemId: canonicalItemId, label: targetLabel, category: 'Poções' },
                    config,
                );
                const reviveHp = Number(reviveRes?.health ?? reviveOptions.health ?? 35);
                try {
                    player.emit('viccs:inventory:consumed', JSON.stringify({
                        key,
                        itemName: targetItemName,
                        itemId: canonicalItemId,
                        label: spec.label || targetLabel,
                        deltaAmount: 1,
                        consumed: true,
                        remainingAmount,
                        floatingText: 'Reanimado!',
                        rarity: spec.rarity,
                        vfx: spec.useVfx,
                        sfx: spec.useSfx,
                        sfxCategory: spec.sfxCategory || 'pocao',
                        isExpander: false,
                        isPotion: true,
                        revived: true,
                        targetPlayerId: targetPlayer?.id ?? null,
                        healthAfter: reviveHp,
                        timestamp: Date.now(),
                    }));
                } catch (_) { }

                try {
                    player.emit('viccs:inventory:consumeFx', JSON.stringify({
                        itemName: targetItemName,
                        label: spec.label || targetLabel,
                        sfx: spec.useSfx,
                        sfxCategory: spec.sfxCategory || 'pocao',
                        vfx: spec.useVfx,
                        isExpander: false,
                    }));
                } catch (_) { }

                const reviveMsg = targetPlayer === player
                    ? `Poção Wiggenweld usada: você foi reanimado (${reviveHp} de vida).`
                    : `Poção Wiggenweld usada: ${targetPlayer?.nickname || 'aliado'} foi reanimado (${reviveHp} de vida).`;
                const lastAction = nextBroomActionResult({
                    ok: true,
                    action: 'potion:use',
                    key,
                    itemId: canonicalItemId,
                    revision: removeRes?.revision ?? null,
                    remainingAmount,
                    revived: true,
                    targetPlayerId: targetPlayer?.id ?? null,
                    healthAfter: reviveHp,
                    code: 'WIGGENWELD_REVIVED',
                    message: reviveMsg,
                });
                const nextState = await emitGridState(player, { lastAction });
                return {
                    ok: true,
                    code: 'WIGGENWELD_REVIVED',
                    revived: true,
                    targetPlayerId: targetPlayer?.id ?? null,
                    healthAfter: reviveHp,
                    remainingAmount,
                    state: nextState,
                    result: removeRes,
                    reviveResult: reviveRes,
                };
            } catch (err) {
                const mapped = mapWiggenweldError(err);
                logger?.warn?.(`[viccs-ui] wiggenweld revive recusado player=#${pid} item=${canonicalItemId} (${mapped.code}: ${mapped.message})`);
                return fail(mapped.code, mapped.message);
            } finally {
                wiggenweldUseInFlight.delete(pid);
            }
        }

        const healthSnap = readPlayerHealthForPotion(player, { pvpApi: getPvpApi?.() || null });
        if (!healthSnap.ok) {
            return fail(healthSnap.code, healthSnap.message);
        }

        if (healthSnap.hp >= healthSnap.max - 0.01) {
            return fail('HEALTH_FULL', 'Sua vida já está cheia; nenhuma Poção Wiggenweld foi consumida.');
        }

        const rows = readAuthoritativeWiggenweldRows(player, currentState.items);
        const matches = filterWiggenweldMatches(rows, payload, key, rawVariation);
        if (matches.length === 0) {
            return fail('ITEM_NOT_FOUND', 'Você não possui Poção Wiggenweld disponível no inventário.');
        }
        if (matches.length > 1) {
            return fail('AMBIGUOUS_ITEM', 'Mais de uma pilha de Poção Wiggenweld encontrada; nada foi consumido.');
        }

        const targetRow = matches[0];
        const canonicalItemId = String(targetRow.itemId || targetRow.name || WIGGENWELD_ITEM_ID).trim() || WIGGENWELD_ITEM_ID;
        const isCustomWiggenweld = String(targetRow.source || '').toLowerCase() !== 'native' && WIGGENWELD_REFINED_IDS.has(canonicalItemId.toLowerCase());
        const targetItemName = isCustomWiggenweld ? canonicalItemId : WIGGENWELD_NAME;
        const targetLabel = String(targetRow.label || 'Poção Wiggenweld');
        const targetMeta = targetRow?.metadata && typeof targetRow.metadata === 'object' ? { ...targetRow.metadata } : {};
        const variation = rawVariation || String(targetRow.variation || '').trim();
        const countBefore = Math.trunc(Number(targetRow.count ?? targetRow.amount) || 0);
        if (countBefore < 1) {
            return fail('ITEM_NOT_FOUND', 'Você não possui Poção Wiggenweld disponível no inventário.');
        }

        let healPct = Math.max(0.05, Math.min(1, Number(config.wiggenweld?.healPercent ?? WIGGENWELD_DEFAULT_HEAL_PERCENT) || WIGGENWELD_DEFAULT_HEAL_PERCENT));
        try {
            const bonus = getLifeskillsApi?.()?.getPotionBonus?.(player, canonicalItemId, targetMeta);
            if (bonus && Number.isFinite(Number(bonus.healMultiplier))) {
                healPct = Math.max(0.05, Math.min(1, Number(bonus.healMultiplier)));
            }
        } catch (_) {}
        const minHeal = Math.max(1, Math.round(Number(config.wiggenweld?.minHeal ?? 1) || 1));
        const desiredHeal = Math.max(minHeal, Math.round(healthSnap.max * healPct));
        const nextHp = Math.min(healthSnap.max, Math.round((healthSnap.hp + desiredHeal) * 100) / 100);
        const healed = Math.round((nextHp - healthSnap.hp) * 100) / 100;
        if (healed <= 0) {
            return fail('HEALTH_FULL', 'Sua vida já está cheia; nenhuma Poção Wiggenweld foi consumida.');
        }

        const expectedRevision = Number(player?.inventory?.revision);
        wiggenweldUseInFlight.add(pid);
        try {
            const invApiForUse = getInventoryApi?.();
            let removeRes = null;
            if (isCustomWiggenweld) {
                if (typeof invApiForUse?.inventory?.remove !== 'function') {
                    return fail('INVENTORY_UNAVAILABLE', 'Inventário custom indisponível para consumir a poção.');
                }
                const rem = await Promise.resolve(invApiForUse.inventory.remove(player, canonicalItemId, 1, { metadata: targetMeta }));
                const remCount = typeof rem === 'boolean' ? (rem ? 1 : 0) : Math.trunc(Number(rem) || 0);
                if (remCount < 1) {
                    return fail('ITEM_NOT_FOUND', 'Não foi possível consumir a poção refinada do inventário.');
                }
                removeRes = { ok: true, removed: remCount };
            } else {
                removeRes = await invokePlayerInventoryRemove(player, canonicalItemId, {
                    variation,
                    expectedRevision: Number.isSafeInteger(expectedRevision) && expectedRevision > 0 ? expectedRevision : undefined,
                });
                await waitForInventoryRevisionStrict(player, removeRes?.revision);
            }

            try {
                player.setHealth(nextHp);
            } catch (healErr) {
                logger?.error?.(`[viccs-ui] setHealth falhou após consumir ${canonicalItemId} para player=#${pid}: ${healErr?.message || healErr}`);
                let rolledBack = false;
                try {
                    if (isCustomWiggenweld && typeof invApiForUse?.inventory?.add === 'function') {
                        await Promise.resolve(invApiForUse.inventory.add(player, canonicalItemId, 1, { metadata: targetMeta }));
                    } else {
                        const rbRes = await invokePlayerInventoryGiveBack(player, canonicalItemId, { variation });
                        await waitForInventoryRevisionStrict(player, rbRes?.revision);
                    }
                    rolledBack = true;
                } catch (rbErr) {
                    logger?.error?.(`[viccs-ui] Rollback de ${canonicalItemId} falhou para player=#${pid}: ${rbErr?.message || rbErr}`);
                }
                return fail(
                    'HEAL_APPLY_FAILED',
                    rolledBack
                        ? 'Não foi possível aplicar a cura; a Poção Wiggenweld foi devolvida ao inventário.'
                        : 'Não foi possível aplicar a cura após consumir a poção; avise a equipe.',
                );
            }

            const invApi = invApiForUse || getInventoryApi?.();
            if (!isCustomWiggenweld && invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch((saveErr) => {
                    logger?.warn?.(`[viccs-ui] Falha ao persistir inventário após Wiggenweld player=#${pid}: ${saveErr?.message || saveErr}`);
                });
            }

            const remainingAmount = isCustomWiggenweld
                ? Math.max(0, countBefore - 1)
                : (typeof player?.inventory?.list === 'function'
                    ? readAuthoritativeWiggenweldRows(player, []).reduce((sum, r) => sum + Math.max(0, Math.trunc(Number(r.count) || 0)), 0)
                    : Math.max(0, countBefore - 1));

            const spec = GridEngine.resolveItemSpec(
                { source: isCustomWiggenweld ? 'custom' : 'native', name: targetItemName, itemId: canonicalItemId, label: targetLabel, category: 'Poções' },
                config,
            );
            const floatingText = `+${Math.round(healed)} Vida`;

            try {
                player.emit('viccs:inventory:consumed', JSON.stringify({
                    key,
                    itemName: targetItemName,
                    itemId: canonicalItemId,
                    label: spec.label || targetLabel,
                    deltaAmount: 1,
                    consumed: true,
                    remainingAmount,
                    floatingText,
                    rarity: spec.rarity,
                    vfx: spec.useVfx,
                    sfx: spec.useSfx,
                    sfxCategory: spec.sfxCategory || 'pocao',
                    isExpander: false,
                    isPotion: true,
                    healed,
                    healthBefore: healthSnap.hp,
                    healthAfter: nextHp,
                    maxHealth: healthSnap.max,
                    timestamp: Date.now(),
                }));
            } catch (_) { }

            try {
                player.emit('viccs:inventory:consumeFx', JSON.stringify({
                    itemName: targetItemName,
                    label: spec.label || targetLabel,
                    sfx: spec.useSfx,
                    sfxCategory: spec.sfxCategory || 'pocao',
                    vfx: spec.useVfx,
                    isExpander: false,
                }));
            } catch (_) { }

            notify?.(player, {
                title: 'Poção Wiggenweld',
                description: `+${Math.round(healed)} de vida restaurada (${Math.round(nextHp)}/${Math.round(healthSnap.max)}).`,
                tone: 'success',
                duration: 3200,
            });

            const lastAction = nextBroomActionResult({
                ok: true,
                action: 'potion:use',
                key,
                itemId: canonicalItemId,
                revision: removeRes?.revision ?? null,
                remainingAmount,
                healed,
                healthBefore: healthSnap.hp,
                healthAfter: nextHp,
                maxHealth: healthSnap.max,
                code: 'WIGGENWELD_USED',
                message: `Poção Wiggenweld usada: +${Math.round(healed)} de vida (${Math.round(healthSnap.hp)} → ${Math.round(nextHp)}/${Math.round(healthSnap.max)}).`,
            });
            const nextState = await emitGridState(player, { lastAction });
            return {
                ok: true,
                code: 'WIGGENWELD_USED',
                healed,
                healthBefore: healthSnap.hp,
                healthAfter: nextHp,
                maxHealth: healthSnap.max,
                remainingAmount,
                state: nextState,
                result: removeRes,
            };
        } catch (err) {
            const mapped = mapWiggenweldError(err);
            logger?.warn?.(`[viccs-ui] wiggenweld recusado player=#${pid} item=${canonicalItemId} (${mapped.code}: ${mapped.message})`);
            return fail(mapped.code, mapped.message);
        } finally {
            wiggenweldUseInFlight.delete(pid);
        }
    }
    try {
        if (typeof loadConfigOverride === 'function') {
            const custom = loadConfigOverride();
            if (custom && typeof custom === 'object') {
                config = deepMergeConfig(config, custom);
            }
        }
    } catch (error) {
        logger?.warn?.(`[viccs-ui] Fallback na config de inventário: ${error instanceof Error ? error.message : String(error)}`);
    }

    function getGridBounds(bonusRows = 0) {
        const cols = Math.max(6, Math.min(12, Math.trunc(Number(config.grid?.cols) || 10)));
        const baseRows = Math.max(3, Math.min(12, Math.trunc(Number(config.grid?.baseRows) || 5)));
        const maxRows = Math.max(baseRows, Math.min(16, Math.trunc(Number(config.grid?.maxRows) || 10)));
        const safeBonus = Math.max(0, Math.min(maxRows - baseRows, Math.trunc(Number(bonusRows) || 0)));
        const rows = baseRows + safeBonus;
        const step = Math.max(1, Math.trunc(Number(config.grid?.expanderRowStep) || 1));
        const maxExpansions = Math.floor((maxRows - baseRows) / step);
        const appliedExpansions = Math.floor(safeBonus / step);
        return {
            cols,
            baseRows,
            maxRows,
            bonusRows: safeBonus,
            rows,
            expanderRowStep: step,
            appliedExpansions,
            maxExpansions,
            safeCols: Math.max(2, Math.min(8, Math.trunc(Number(config.grid?.safeCols) || 4))),
            safeRows: Math.max(1, Math.min(2, Math.trunc(Number(config.grid?.safeRows) || 1))),
        };
    }

    function resolveCatalogEntry(item) {
        if (typeof getItemsCatalog !== 'function' || !item || typeof item !== 'object') return null;
        let catalog = null;
        try {
            catalog = getItemsCatalog();
        } catch (_) {
            return null;
        }
        if (!catalog) return null;

        const candidates = [];
        const pushCandidate = (v) => {
            const s = String(v || '').trim();
            if (!s) return;
            if (!candidates.includes(s)) candidates.push(s);
            if (s.toLowerCase().startsWith('native:')) {
                const stripped = s.slice(7).trim();
                if (stripped && !candidates.includes(stripped)) candidates.push(stripped);
            }
        };
        pushCandidate(item.name);
        pushCandidate(item.itemId);
        if (item.metadata && typeof item.metadata === 'object') {
            pushCandidate(item.metadata.catalogId);
        }

        const lookupByKey = (key) => {
            try {
                if (typeof catalog.get === 'function') {
                    const hit = catalog.get(key);
                    if (hit && typeof hit === 'object') return hit;
                }
                if (typeof catalog.resolve === 'function') {
                    const hit = catalog.resolve(key);
                    if (hit && typeof hit === 'object') return hit;
                }
                if (catalog instanceof Map) {
                    const hit = catalog.get(key) || catalog.get(key.toLowerCase());
                    if (hit && typeof hit === 'object') return hit;
                } else if (Array.isArray(catalog)) {
                    const low = key.toLowerCase();
                    const hit = catalog.find((entry) => {
                        if (!entry || typeof entry !== 'object') return false;
                        if (String(entry.id || '').trim().toLowerCase() === low) return true;
                        if (String(entry.name || '').trim().toLowerCase() === low) return true;
                        if (Array.isArray(entry.aliases) && entry.aliases.some((a) => String(a || '').trim().toLowerCase() === low)) return true;
                        return false;
                    });
                    if (hit) return hit;
                } else if (typeof catalog === 'object') {
                    const hit = catalog[key] || catalog[key.toLowerCase()];
                    if (hit && typeof hit === 'object') return hit;
                }
            } catch (_) { }
            return null;
        };

        for (const key of candidates) {
            const hit = lookupByKey(key);
            if (hit) return hit;
        }
        return null;
    }

    function enrichItemWithCatalog(item) {
        if (!item || typeof item !== 'object') return item;
        const base = isWiggenweldItem(item) && item.usable !== true
            ? { ...item, usable: true }
            : { ...item };
        const meta = base.metadata && typeof base.metadata === 'object' ? base.metadata : {};
        const cat = resolveCatalogEntry(base);

        const toFiniteOpt = (v) => {
            if (v === null || v === undefined || v === '') return NaN;
            const n = Number(v);
            return Number.isFinite(n) ? n : NaN;
        };
        const instanceIdRaw = meta.instanceId !== undefined && meta.instanceId !== null
            ? String(meta.instanceId).trim()
            : '';

        const maxDurMeta = toFiniteOpt(meta.maxDurability);
        const maxDurCat = cat ? toFiniteOpt(cat.durabilityMax ?? cat.maxDurability) : NaN;
        const maxDurBase = toFiniteOpt(base.maxDurability ?? base.durabilityMax);
        const rawMaxDur = Number.isFinite(maxDurMeta)
            ? maxDurMeta
            : (Number.isFinite(maxDurCat) ? maxDurCat : maxDurBase);
        const maxDurability = Number.isFinite(rawMaxDur) && rawMaxDur > 0 ? Math.round(rawMaxDur * 100) / 100 : null;

        const durMeta = toFiniteOpt(meta.durability);
        const durBase = toFiniteOpt(base.durability);
        const rawDur = Number.isFinite(durMeta) ? durMeta : durBase;
        let durability = Number.isFinite(rawDur)
            ? Math.max(0, Math.round(rawDur * 100) / 100)
            : (maxDurability !== null ? maxDurability : null);
        if (durability !== null && maxDurability !== null) {
            durability = Math.min(maxDurability, durability);
        }
        const broken = Boolean(
            meta.broken === true
            || base.broken === true
            || (maxDurability !== null && maxDurability > 0 && durability !== null && durability <= 0),
        );

        if (cat) {
            if (cat.label) base.label = String(cat.label);
            if (cat.icon) base.icon = String(cat.icon);
            if (cat.description && !base.description) base.description = String(cat.description);
            if (cat.category) base.category = String(cat.category);
            const catWeight = toFiniteOpt(cat.weightKg ?? cat.weight);
            if (Number.isFinite(catWeight) && catWeight >= 0) {
                base.weightKg = catWeight;
            }
            if (cat.rarity) base.rarity = String(cat.rarity);
            if (meta.stage !== undefined && meta.stage !== null && meta.stage !== '') base.stage = meta.stage;
            else if (cat.stage !== undefined && cat.stage !== null && cat.stage !== '') base.stage = cat.stage;
            if (meta.tier !== undefined && meta.tier !== null && meta.tier !== '') base.tier = meta.tier;
            else if (cat.tier !== undefined && cat.tier !== null && cat.tier !== '') base.tier = cat.tier;
            if (meta.quality !== undefined && meta.quality !== null && meta.quality !== '') base.quality = meta.quality;
            else if (cat.quality !== undefined && cat.quality !== null && cat.quality !== '') base.quality = cat.quality;
            const catMaxStack = toFiniteOpt(cat.maxStack);
            if (Number.isFinite(catMaxStack) && catMaxStack >= 1) {
                base.maxStack = Math.trunc(catMaxStack);
            }
            const catBuy = toFiniteOpt(cat.buyPrice);
            if (Number.isFinite(catBuy) && catBuy >= 0) {
                base.buyPrice = catBuy;
            }
            const catSell = toFiniteOpt(cat.sellPrice);
            if (Number.isFinite(catSell) && catSell >= 0) {
                base.sellPrice = catSell;
            }
            for (const flag of ['soulbound', 'droppable', 'deletable', 'tradable', 'sellable']) {
                if (typeof cat[flag] === 'boolean') base[flag] = cat[flag];
            }
        } else {
            if (meta.stage !== undefined && meta.stage !== null && meta.stage !== '') base.stage = meta.stage;
            if (meta.tier !== undefined && meta.tier !== null && meta.tier !== '') base.tier = meta.tier;
            if (meta.quality !== undefined && meta.quality !== null && meta.quality !== '') base.quality = meta.quality;
        }

        if (instanceIdRaw) base.instanceId = instanceIdRaw;
        if (maxDurability !== null) base.maxDurability = maxDurability;
        if (durability !== null) base.durability = durability;
        if (maxDurability !== null || meta.broken === true || base.broken === true) {
            base.broken = broken;
        }

        return base;
    }

    function buildItemSpecsMap(items = []) {
        const specs = {};
        for (const item of items) {
            const key = GridEngine.itemInstanceKey(item);
            if (!key) continue;
            const resolved = GridEngine.resolveItemSpec(item, config);
            const enrichedSpec = { ...resolved };
            if (item.icon) enrichedSpec.icon = String(item.icon);
            if (item.instanceId) enrichedSpec.instanceId = String(item.instanceId);
            if (item.buyPrice !== undefined && item.buyPrice !== null && Number.isFinite(Number(item.buyPrice))) enrichedSpec.buyPrice = Number(item.buyPrice);
            if (item.sellPrice !== undefined && item.sellPrice !== null && Number.isFinite(Number(item.sellPrice))) enrichedSpec.sellPrice = Number(item.sellPrice);
            specs[key] = enrichedSpec;
        }
        return specs;
    }

    async function buildPlayerGridState(player, options = {}) {
        const coreApi = getCoreApi?.();
        const invApi = getInventoryApi?.();
        const db = getDatabase?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const charName = String(activeChar?.name || player?.nickname || 'Bruxo(a)');

        let invData = { items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 36, maxWeight: 60 } };
        if (options.invData) {
            invData = options.invData;
        } else if (invApi?.inventory?.get && player) {
            try {
                invData = await invApi.inventory.get(player);
            } catch (_) { }
        }

        const stored = charId && db?.getInventoryLayout
            ? await db.getInventoryLayout(charId)
            : { characterId: charId, bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };

        const bounds = getGridBounds(stored?.bonusRows || 0);
        const rawItems = Array.isArray(invData?.items) ? invData.items : [];
        const items = rawItems.map((it) => enrichItemWithCatalog(it));
        const reconciled = GridEngine.reconcilePlacements(items, stored?.placements || {}, bounds.cols, bounds.rows, config);

        // Persiste caso itens novos tenham recebido posição automática
        if (charId && db?.saveInventoryLayout && JSON.stringify(reconciled.placements) !== JSON.stringify(stored?.placements || {})) {
            await db.saveInventoryLayout(charId, { placements: reconciled.placements }).catch(() => { });
        }

        const baseWeight = GridEngine.computeWeightSummary(items, config, stored?.bonusWeightKg || 0);
        const mobility = computeMobilityFromWeight(baseWeight);
        const weight = { ...baseWeight, mobility };
        const itemSpecs = buildItemSpecsMap(items);
        const brooms = buildBroomSummary(items, { canEquipServerSide: canMoveBrooms(player) });
        const totalCells = bounds.cols * bounds.rows;
        let occupiedCells = 0;
        for (const p of Object.values(reconciled.placements)) {
            const d = GridEngine.getEffectiveDimensions(p, p.rotated);
            occupiedCells += d.width * d.height;
        }

        const rawRadialBindings = charId && db?.getRadialBindings
            ? await db.getRadialBindings(charId).catch(() => [])
            : [];
        const radialBindings = (Array.isArray(rawRadialBindings) ? rawRadialBindings : [])
            .filter((b) => b && Number(b.slotIndex) >= 4 && Number(b.slotIndex) <= 8)
            .map((b) => ({
                slot: Number(b.slotIndex),
                key: String(b.key || ''),
                itemId: b.itemId ? String(b.itemId) : null,
                source: b.source ? String(b.source) : 'custom',
                variation: b.variation ? String(b.variation) : '',
            }));

        return {
            characterId: charId,
            characterName: charName,
            house: String(player?.house || 'gryffindor').toLowerCase(),
            grid: {
                ...bounds,
                renderRows: Math.max(bounds.rows, reconciled.effectiveRows),
                totalCells,
                occupiedCells,
            },
            weight,
            categories: [...(config.categories || GridEngine.DEFAULT_CATEGORIES)],
            placements: reconciled.placements,
            itemSpecs,
            brooms,
            radialBindings,
            safePins: Array.isArray(stored?.safePins) ? stored.safePins : [],
            items,
            lastAction: options.lastAction || null,
            expanderConfig: {
                name: String(config.expanderItem?.name || 'magic_bag_expander'),
                label: String(config.expanderItem?.label || 'Expansor de Mochila Mágica'),
                rowBonus: bounds.expanderRowStep,
                weightBonusKg: Number(config.weight?.expanderBonusKg ?? config.expanderItem?.weightBonusKg ?? 10),
            },
        };
    }

    function emitWeightState(player, weightOrMobility) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return null;
        const mobility = weightOrMobility && typeof weightOrMobility.mobilityTier === 'string'
            ? weightOrMobility
            : computeMobilityFromWeight(weightOrMobility);
        try {
            player.emit('viccs:ui:weightState', JSON.stringify(mobility));
        } catch (_) { }
        return mobility;
    }

    async function emitGridState(player, options = {}) {
        if (!player || player.connected === false) return null;
        const state = await buildPlayerGridState(player, options);
        try {
            player.emit('viccs:inventory:grid:state', JSON.stringify(state));
        } catch (_) { }
        emitWeightState(player, state?.weight?.mobility || state?.weight);
        return state;
    }

    async function handleGridAction(player, rawPayload) {
        if (!player || player.connected === false) return { ok: false, error: 'Jogador desconectado.' };
        let payload = rawPayload || {};
        if (typeof rawPayload === 'string') {
            try { payload = JSON.parse(rawPayload || '{}'); } catch (_) { payload = {}; }
        }
        const action = String(payload?.action || 'request').trim().toLowerCase();
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const db = getDatabase?.();

        if (!charId) {
            return { ok: false, error: 'Nenhum personagem ativo selecionado.' };
        }

        const currentState = await buildPlayerGridState(player);
        if (action === 'request') {
            await emitGridState(player);
            return { ok: true, state: currentState };
        }

        if (action === 'place') {
            const key = String(payload.key || '').trim();
            const existingPlacement = currentState.placements?.[key];
            const matchedItem = currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key);
            if (!existingPlacement || !matchedItem) {
                return { ok: false, error: 'Item não encontrado na mochila.' };
            }
            const spec = GridEngine.resolveItemSpec(matchedItem, config);
            const nextRotated = spec.rotatable ? Boolean(payload.rotated) : false;
            const dim = GridEngine.getEffectiveDimensions(spec, nextRotated);
            const nx = Math.trunc(Number(payload.x));
            const ny = Math.trunc(Number(payload.y));
            const maxRows = Math.max(currentState.grid.rows, currentState.grid.renderRows);

            if (!GridEngine.canPlaceItem(currentState.placements, currentState.grid.cols, maxRows, {
                x: nx,
                y: ny,
                width: dim.width,
                height: dim.height,
            }, key)) {
                await emitGridState(player);
                return { ok: false, error: 'Espaço inválido ou ocupado na grade da mochila.' };
            }

            const nextPlacements = {
                ...currentState.placements,
                [key]: {
                    key,
                    x: nx,
                    y: ny,
                    w: spec.w,
                    h: spec.h,
                    rotated: nextRotated,
                },
            };
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: nextPlacements });
            }
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'rotate') {
            const key = String(payload.key || '').trim();
            const matchedItem = currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key);
            const spec = matchedItem ? GridEngine.resolveItemSpec(matchedItem, config) : null;
            const maxRows = Math.max(currentState.grid.rows, currentState.grid.renderRows);
            const rotatedRes = GridEngine.rotatePlacement(currentState.placements, key, currentState.grid.cols, maxRows, spec);
            if (!rotatedRes.ok) {
                return { ok: false, error: rotatedRes.reason || 'Não foi possível rotacionar o item.' };
            }
            const nextPlacements = {
                ...currentState.placements,
                [key]: rotatedRes.placement,
            };
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: nextPlacements });
            }
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'organize') {
            const packed = GridEngine.autoPackItems(
                currentState.items,
                currentState.grid.cols,
                currentState.grid.rows,
                config,
            );
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: packed.placements });
            }
            audioCue?.(player, 'parchmentOpen', 1.4);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'safe') {
            const key = String(payload.key || '').trim();
            const wantSafe = Boolean(payload.safe);
            const curPins = Array.isArray(currentState.safePins) ? [...currentState.safePins] : [];
            const pid = Number(player?.id ?? 0);
            const maxSafe = Math.max(1, Math.trunc(Number(currentState.grid?.safeCols) || 4));
            const logSafe = (accepted, reason) => {
                logger?.info?.(
                    `[viccs-ui][safe] player=#${pid} char=#${charId} key=${key || '-'} safe=${wantSafe} accepted=${accepted} reason=${reason}`,
                );
            };
            const matchedItem = key
                ? currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key)
                : null;

            if (wantSafe && !matchedItem) {
                const msg = 'Item não encontrado na mochila para fixar no compartimento seguro.';
                logSafe(false, 'item_missing');
                const nextState = await emitGridState(player, {
                    lastAction: nextBroomActionResult({ action: 'safe', ok: false, reason: 'item_missing', message: msg }),
                });
                return { ok: false, reason: 'item_missing', error: msg, state: nextState };
            }

            if (wantSafe && curPins.includes(key)) {
                const msg = 'Este item já está fixado no compartimento seguro.';
                logSafe(false, 'already_pinned');
                const nextState = await emitGridState(player, {
                    lastAction: nextBroomActionResult({ action: 'safe', ok: false, reason: 'already_pinned', message: msg }),
                });
                return { ok: false, reason: 'already_pinned', error: msg, state: nextState };
            }

            if (wantSafe && curPins.length >= maxSafe) {
                const msg = `Compartimento seguro cheio (${curPins.length}/${maxSafe}). Remova um item antes de fixar outro.`;
                logSafe(false, 'safe_full');
                const nextState = await emitGridState(player, {
                    lastAction: nextBroomActionResult({ action: 'safe', ok: false, reason: 'safe_full', message: msg }),
                });
                return { ok: false, reason: 'safe_full', error: msg, state: nextState };
            }

            const nextPins = wantSafe
                ? [...curPins, key]
                : curPins.filter((x) => x !== key);
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { safePins: nextPins });
            }
            const okMsg = wantSafe
                ? 'Item fixado no compartimento seguro.'
                : 'Item removido do compartimento seguro.';
            logSafe(true, wantSafe ? 'pinned' : 'unpinned');
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'safe', ok: true, reason: wantSafe ? 'pinned' : 'unpinned', message: okMsg }),
            });
            return { ok: true, state: nextState };
        }

        if (action === 'broom:equip' || action === 'broom:unequip') {
            return handleBroomHolderAction(player, payload, currentState, { activeChar, action });
        }

        if (action === 'potion:use' || action === 'wiggenweld:use') {
            return handleWiggenweldUse(player, payload, currentState, { activeChar });
        }

        if (action === 'drop') {
            return dropItem(player, { key: payload.key, quantity: payload.quantity });
        }

        return { ok: false, error: 'Ação de inventário desconhecida.' };
    }

    function registerExpanderItem() {
        const invApi = getInventoryApi?.();
        const db = getDatabase?.();
        const expCfg = config.expanderItem || {};
        const itemName = String(expCfg.name || 'magic_bag_expander').trim();
        if (!invApi?.items?.register) return false;

        try {
            if (typeof invApi.items.get === 'function' && invApi.items.get(itemName)) {
                return true;
            }
            invApi.items.register({
                name: itemName,
                label: String(expCfg.label || 'Expansor de Mochila Mágica'),
                description: String(expCfg.description || 'Expande permanentemente a capacidade da sua mochila mágica.'),
                icon: String(expCfg.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png'),
                category: String(expCfg.category || 'Equipamentos'),
                kind: 'item',
                weight: Number(expCfg.weightKg ?? 0.45),
                maxStack: Math.max(1, Math.trunc(Number(expCfg.maxStack) || 5)),
                referenceValue: Math.max(10, Number(expCfg.referenceValue) || 180),
                usable: true,
                consumable: true,
                resource: resourceName,
                async use(ctx) {
                    const p = ctx?.player;
                    const charId = Number(ctx?.character?.id || getCoreApi?.()?.characters?.active?.(p)?.id || 0);
                    if (!p || !charId || !db?.getInventoryLayout) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        return;
                    }
                    const layout = await db.getInventoryLayout(charId);
                    const bounds = getGridBounds(layout?.bonusRows || 0);
                    const maxBonusRows = Math.max(0, bounds.maxRows - bounds.baseRows);
                    if ((layout?.bonusRows || 0) >= maxBonusRows) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        notify?.(p, {
                            title: expCfg.label || 'Expansor de Mochila Mágica',
                            description: `Sua mochila já atingiu a expansão arcana máxima (${bounds.maxRows} linhas / ${bounds.cols * bounds.maxRows} espaços).`,
                            tone: 'warning',
                            duration: 3600,
                        });
                        return;
                    }

                    const stepRows = bounds.expanderRowStep;
                    const weightStep = Number(config.weight?.expanderBonusKg ?? expCfg.weightBonusKg ?? 10);
                    const nextBonusRows = Math.min(maxBonusRows, (layout?.bonusRows || 0) + stepRows);
                    const maxBonusWeight = Math.max(0, (Number(config.weight?.maxCapKg) || 85) - (Number(config.weight?.baseMaxKg) || 35));
                    const nextBonusWeight = Math.min(maxBonusWeight, (Number(layout?.bonusWeightKg) || 0) + weightStep);

                    await db.saveInventoryLayout(charId, {
                        bonusRows: nextBonusRows,
                        bonusWeightKg: nextBonusWeight,
                    });
                    ctx.consume = true;

                    const afterBounds = getGridBounds(nextBonusRows);
                    try {
                        p.emit('viccs:inventory:expanded', JSON.stringify({
                            bonusRows: nextBonusRows,
                            bonusWeightKg: nextBonusWeight,
                            rows: afterBounds.rows,
                            cols: afterBounds.cols,
                        }));
                    } catch (_) { }

                    notify?.(p, {
                        title: 'Mochila Expandida!',
                        description: `Extensão Indetectável aplicada: agora ${afterBounds.cols * afterBounds.rows} espaços e +${weightStep.toFixed(0)} kg de carga.`,
                        tone: 'success',
                        duration: 4200,
                    });
                },
            });
            return true;
        } catch (error) {
            logger?.warn?.(`[viccs-ui] Falha ao registrar '${itemName}': ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    function registerCollectibleItems() {
        const invApi = getInventoryApi?.();
        if (!invApi?.items?.register) return 0;
        let registered = 0;
        for (const entry of HL_COLLECTIBLES) {
            try {
                if (typeof invApi.items.get === 'function' && invApi.items.get(entry.name)) {
                    continue;
                }
                invApi.items.register({
                    name: entry.name,
                    label: entry.label,
                    description: entry.description,
                    icon: entry.icon,
                    category: entry.category,
                    kind: 'item',
                    weight: Number(entry.weightKg) || 0.2,
                    maxStack: Math.max(1, Math.trunc(Number(entry.maxStack) || 99)),
                    referenceValue: Math.max(1, Math.trunc(Number(entry.referenceValue) || 25)),
                    usable: false,
                    consumable: false,
                    resource: resourceName,
                });
                registered += 1;
            } catch (error) {
                logger?.warn?.(`[viccs-ui] Coletável '${entry.name}' ignorado no registro: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return registered;
    }

    async function handleItemUsed(context) {
        const player = context?.player;
        if (!player || player.connected === false) return;
        const invApi = getInventoryApi?.();
        let invData = null;
        if (invApi?.inventory?.get) {
            try { invData = await invApi.inventory.get(player); } catch (_) { }
        }

        const item = context?.item || {};
        const key = context?.source === 'native'
            ? `n:${String(context.itemId || item.nativeId || item.name || '').trim()}:${String(context.variation || '').trim()}`
            : `c:${String(item.name || '').trim()}:${context.slot ?? ''}`;
        const spec = GridEngine.resolveItemSpec(item, config);
        const expName = String(config.expanderItem?.name || 'magic_bag_expander').toLowerCase();
        const isExpander = String(item.name || '').toLowerCase() === expName;

        const matchingRow = Array.isArray(invData?.items)
            ? invData.items.find((r) => GridEngine.itemInstanceKey(r) === key)
            : null;
        const remainingAmount = matchingRow ? Math.max(0, Number(matchingRow.amount) || 0) : 0;

        let floatingText = '-1';
        if (isExpander) {
            floatingText = `+${getGridBounds().expanderRowStep * 10} Espaços`;
        } else if (spec.category === 'Consumíveis' || spec.category === 'Poções') {
            floatingText = 'Consumido';
        }

        const wasConsumed = context?.consume === true
            || (context?.source === 'native' && context?.cancelled !== true && context?.item?.consumable !== false);

        try {
            player.emit('viccs:inventory:consumed', JSON.stringify({
                key,
                itemName: String(item.name || ''),
                label: spec.label,
                deltaAmount: wasConsumed ? 1 : 0,
                consumed: wasConsumed,
                remainingAmount,
                floatingText,
                rarity: spec.rarity,
                vfx: spec.useVfx,
                sfx: spec.useSfx,
                sfxCategory: spec.sfxCategory || 'comer',
                isExpander,
                timestamp: Date.now(),
            }));
        } catch (_) { }

        try {
            player.emit('viccs:inventory:consumeFx', JSON.stringify({
                itemName: String(item.name || ''),
                label: spec.label,
                sfx: spec.useSfx,
                sfxCategory: spec.sfxCategory || 'comer',
                vfx: spec.useVfx,
                isExpander,
            }));
        } catch (_) { }

        await emitGridState(player, { invData });
    }

    function findMatchingInventoryRow(items = [], query = {}) {
        const wantKey = String(query.key || '').trim();
        const wantItemId = String(query.itemId || '').trim().toLowerCase();
        const wantSource = query.source ? String(query.source).trim().toLowerCase() : '';
        const wantVariation = String(query.variation || '').trim().toLowerCase();
        const list = Array.isArray(items) ? items : [];

        if (wantKey) {
            const exact = list.find((it) => GridEngine.itemInstanceKey(it) === wantKey);
            if (exact) return exact;
        }

        if (wantItemId) {
            const byId = list.find((it) => {
                const itSource = String(it?.source || 'custom').toLowerCase();
                if (wantSource && itSource !== wantSource) return false;
                const itId = String(it?.itemId || it?.name || '').trim().toLowerCase();
                const itVar = String(it?.variation || '').trim().toLowerCase();
                if (itId !== wantItemId) return false;
                if (wantVariation && itVar !== wantVariation) return false;
                return true;
            });
            if (byId) return byId;
        }

        return null;
    }

    async function resolveRadialItem(player, binding = {}, options = {}) {
        const state = options.gridState || await buildPlayerGridState(player, options);
        const items = Array.isArray(state?.items) ? state.items : [];
        const matched = findMatchingInventoryRow(items, binding);
        if (!matched) {
            return {
                available: false,
                amount: 0,
                key: String(binding.key || ''),
                itemId: binding.itemId || null,
                source: binding.source === 'native' ? 'native' : 'custom',
                variation: String(binding.variation || ''),
                label: null,
                name: null,
                icon: null,
                category: null,
                usable: false,
                state,
            };
        }

        const key = GridEngine.itemInstanceKey(matched);
        const spec = GridEngine.resolveItemSpec(matched, config);
        const amount = Math.max(0, Math.trunc(Number(matched.amount ?? matched.count ?? 0) || 0));
        const usable = Boolean(isWiggenweldItem(matched) || matched.usable === true);
        return {
            available: amount > 0,
            amount,
            key,
            itemId: String(matched.itemId || matched.name || '').trim() || null,
            name: String(matched.name || matched.itemId || '').trim() || null,
            slot: matched.slot ?? null,
            source: matched.source === 'native' ? 'native' : 'custom',
            variation: String(matched.variation || ''),
            label: String(matched.label || spec.label || matched.name || matched.itemId || 'Item'),
            icon: String(matched.icon || spec.icon || ''),
            category: String(matched.category || spec.category || 'Outros'),
            rarity: String(spec.rarity || 'common'),
            usable,
            item: matched,
            state,
        };
    }

    async function useConsumableForRadial(player, binding = {}) {
        if (!player || player.connected === false) {
            return { ok: false, code: 'PLAYER_DISCONNECTED', reason: 'Jogador desconectado.', remainingAmount: 0 };
        }
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        if (!activeChar?.id) {
            return { ok: false, code: 'NO_CHARACTER', reason: 'Nenhum personagem ativo.', remainingAmount: 0 };
        }

        const resolved = await resolveRadialItem(player, binding);
        if (!resolved.available || !resolved.item || resolved.amount <= 0) {
            return {
                ok: false,
                code: 'item_missing',
                reason: 'Você não possui mais este item no inventário.',
                itemId: resolved.itemId || binding.itemId || null,
                remainingAmount: 0,
                state: resolved.state,
            };
        }

        if (isWiggenweldItem(resolved.item)) {
            const wigRes = await handleWiggenweldUse(
                player,
                { key: resolved.key, variation: resolved.variation },
                resolved.state,
                { activeChar },
            );
            return {
                ...wigRes,
                reason: wigRes.ok ? null : (wigRes.code || wigRes.error || 'wiggenweld_refused'),
                itemId: WIGGENWELD_ITEM_ID,
                remainingAmount: wigRes.remainingAmount !== undefined
                    ? wigRes.remainingAmount
                    : (await resolveRadialItem(player, binding)).amount,
            };
        }

        if (!resolved.usable) {
            return {
                ok: false,
                code: 'item_not_usable',
                reason: 'Este item não pode ser usado pelo radial.',
                itemId: resolved.itemId,
                remainingAmount: resolved.amount,
                state: resolved.state,
            };
        }

        const invApi = getInventoryApi?.();
        if (!invApi?.inventory?.use) {
            return {
                ok: false,
                code: 'item_use_unavailable',
                reason: 'Uso deste item indisponível neste servidor.',
                itemId: resolved.itemId,
                remainingAmount: resolved.amount,
                state: resolved.state,
            };
        }

        try {
            const target = resolved.source === 'native'
                ? { source: 'native', itemId: resolved.itemId, variation: resolved.variation }
                : { slot: resolved.slot, name: resolved.name || resolved.itemId };
            const used = await invApi.inventory.use(player, target);
            if (used === false) {
                const after = await resolveRadialItem(player, binding);
                return {
                    ok: false,
                    code: 'item_use_cancelled',
                    reason: 'Uso do item cancelado pelo inventário.',
                    itemId: resolved.itemId,
                    remainingAmount: after.amount,
                    state: after.state,
                };
            }
            const after = await resolveRadialItem(player, binding);
            return {
                ok: true,
                code: 'ITEM_USED',
                reason: null,
                itemId: resolved.itemId,
                label: resolved.label,
                remainingAmount: after.amount,
                state: after.state,
            };
        } catch (err) {
            const code = String(err?.code || 'item_use_failed');
            const message = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[viccs-ui] radial use falhou player=#${player.id} item=${resolved.itemId} (${code}: ${message})`);
            const after = await resolveRadialItem(player, binding);
            return {
                ok: false,
                code,
                reason: message || code,
                itemId: resolved.itemId,
                remainingAmount: after.amount,
                state: after.state,
            };
        }
    }

    function resolveCharactersApiForPurge() {
        if (typeof getCharactersApi === 'function') {
            try {
                const api = getCharactersApi();
                if (api) return api;
            } catch (_) { }
        }
        try {
            if (typeof ViccsCore !== 'undefined') {
                const api = ViccsCore.ecosystem?.getApi
                    ? ViccsCore.ecosystem.getApi('viccs-characters')
                    : (typeof ViccsCore.safeImport === 'function' ? ViccsCore.safeImport('viccs-characters') : null);
                if (api) return api;
            }
        } catch (_) { }
        return null;
    }

    function readEquippedGearEntries(player) {
        const g = player?.gear;
        if (!g || !('equipped' in g)) return [];
        let raw = null;
        try {
            raw = typeof g.equipped === 'function' ? g.equipped() : g.equipped;
        } catch (_) {
            return [];
        }
        if (!raw || typeof raw !== 'object') return [];
        const entries = [];
        const pushEntry = (slotRaw, val) => {
            const slot = String(slotRaw || '').trim();
            if (!slot || !val) return;
            if (typeof val === 'string') {
                const itemId = val.trim();
                if (itemId) entries.push({ slot, itemId, variation: '' });
                return;
            }
            if (typeof val === 'object') {
                const itemId = String(val.itemId || val.id || val.name || '').trim();
                if (!itemId) return;
                const variation = String(val.variation || '').trim();
                entries.push({ slot, itemId, variation });
            }
        };
        if (Array.isArray(raw)) {
            for (const row of raw) {
                if (!row || typeof row !== 'object') continue;
                const slot = row.slot || row.gearSlot || row.slotName || row.equipSlot || '';
                pushEntry(slot, row);
            }
        } else {
            for (const [slot, val] of Object.entries(raw)) {
                pushEntry(slot, val);
            }
        }
        return entries;
    }

    function buildSafeSetMatchers(safePins = []) {
        const exact = new Set();
        const lower = new Set();
        for (const raw of safePins) {
            const pin = String(raw || '').trim();
            if (!pin) continue;
            exact.add(pin);
            lower.add(pin.toLowerCase());
        }
        return { exact, lower };
    }

    function isItemProtectedBySafeSet(itemOrEntry, key, matchers) {
        if (!matchers || matchers.exact.size === 0) return false;
        if (key && (matchers.exact.has(key) || matchers.lower.has(key.toLowerCase()))) return true;
        const itemId = String(itemOrEntry?.itemId || '').trim();
        const variation = String(itemOrEntry?.variation || '').trim();
        if (!itemId) return false;
        const lowerId = itemId.toLowerCase();
        const lowerVar = variation.toLowerCase();
        if (matchers.lower.has(`n:${lowerId}:${lowerVar}`)) return true;
        if (matchers.lower.has(`n:${lowerId}:`)) return true;
        if (matchers.lower.has(lowerId)) return true;
        return false;
    }

    function invokePlayerGearApply(player, patch, timeoutMs = 5000) {
        return new Promise((resolve, reject) => {
            if (!player?.gear || typeof player.gear.apply !== 'function') {
                resolve({ skipped: true });
                return;
            }
            let settled = false;
            const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                reject(new Error('gear_apply_timeout'));
            }, timeoutMs);
            if (typeof timer.unref === 'function') timer.unref();
            const finish = (err, res) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (err) reject(err);
                else resolve(res || {});
            };
            try {
                const ret = player.gear.apply(patch, (err, res) => finish(err, res));
                if (ret && typeof ret.then === 'function') {
                    Promise.resolve(ret).then((res) => finish(null, res), (err) => finish(err, null));
                }
            } catch (syncErr) {
                finish(syncErr, null);
            }
        });
    }

    async function purgeUnsafeItems(characterId, player, options = {}) {
        const cid = Number(characterId || getCoreApi?.()?.characters?.active?.(player)?.id || 0);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return {
                ok: false,
                reason: 'invalid_character',
                characterId: cid,
                keepSafeSlots: options.keepSafeSlots !== false,
                maxSafeSlots: 0,
                keptCount: 0,
                removedCount: 0,
                kept: [],
                removed: [],
                unequippedSlots: [],
                keptEquippedSlots: [],
                errors: [],
            };
        }

        const keepSafeSlots = options.keepSafeSlots !== false;
        const maxSafeSlots = Math.max(0, Math.trunc(Number(options.maxSafeSlots ?? 4) || 0));
        const db = getDatabase?.();
        const invApi = getInventoryApi?.();
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || (cid ? { id: cid } : null);

        let storedLayout = { placements: {}, safePins: [] };
        if (db?.getInventoryLayout) {
            try {
                const fetched = await db.getInventoryLayout(cid);
                if (fetched && typeof fetched === 'object') storedLayout = fetched;
            } catch (_) { }
        }

        const rawSafePins = Array.isArray(options.safePins)
            ? options.safePins
            : (Array.isArray(storedLayout.safePins) ? storedLayout.safePins : []);
        const effectiveSafePins = keepSafeSlots
            ? [...new Set(rawSafePins.map((k) => String(k || '').trim()).filter(Boolean))].slice(0, maxSafeSlots)
            : [];
        const safeSet = new Set(effectiveSafePins);
        const safeMatchers = buildSafeSetMatchers(effectiveSafePins);

        const equippedEntries = readEquippedGearEntries(player);
        const unequipPatch = {};
        const unequippedSlots = [];
        const keptEquippedSlots = [];
        const keptEquippedMap = {};
        for (const entry of equippedEntries) {
            const entryKey = GridEngine.itemInstanceKey({ source: 'native', itemId: entry.itemId, variation: entry.variation });
            if (keepSafeSlots && isItemProtectedBySafeSet(entry, entryKey, safeMatchers)) {
                keptEquippedSlots.push(entry.slot);
                keptEquippedMap[entry.slot] = entry.variation
                    ? { itemId: entry.itemId, variation: entry.variation }
                    : { itemId: entry.itemId };
            } else {
                unequipPatch[entry.slot] = null;
                unequippedSlots.push(entry.slot);
            }
        }

        let items = [];
        if (Array.isArray(options.items)) {
            items = options.items;
        } else if (invApi?.inventory?.get && player) {
            try {
                const invData = await invApi.inventory.get(player);
                if (Array.isArray(invData?.items)) items = invData.items;
            } catch (_) { }
        }
        if (!items.length && typeof player?.inventory?.list === 'function') {
            try {
                const nativeList = player.inventory.list();
                if (Array.isArray(nativeList)) {
                    items = nativeList.map((row) => ({ ...row, source: row.source || 'native' }));
                }
            } catch (_) { }
        }

        const kept = [];
        const toRemove = [];
        const removed = [];
        const errors = [];

        for (const raw of items) {
            if (!raw || typeof raw !== 'object') continue;
            const normalized = raw.source
                ? raw
                : (raw.itemId ? { ...raw, source: 'native' } : { ...raw, source: 'custom' });
            const key = GridEngine.itemInstanceKey(normalized);
            if (keepSafeSlots && (safeSet.has(key) || isItemProtectedBySafeSet(normalized, key, safeMatchers))) {
                kept.push({ ...normalized, key });
            } else {
                toRemove.push({ ...normalized, key });
            }
        }

        const nativeOps = [];
        const nativeItems = [];
        const customItems = [];
        for (const item of toRemove) {
            const count = Math.max(1, Math.trunc(Number(item.count ?? item.amount ?? 1) || 1));
            if (item.source === 'native' && item.itemId) {
                const op = { op: 'remove', itemId: String(item.itemId).trim(), count };
                if (item.variation) op.variation = String(item.variation).trim();
                nativeOps.push(op);
                nativeItems.push({ item, count });
            } else {
                customItems.push({ item, count });
            }
        }

        if (nativeOps.length > 0 && player?.inventory) {
            if (typeof player.inventory.patch === 'function') {
                try {
                    const patchRes = await new Promise((resolve, reject) => {
                        let done = false;
                        const finish = (err, res) => {
                            if (done) return;
                            done = true;
                            if (err) reject(err);
                            else resolve(res || {});
                        };
                        const ret = player.inventory.patch(nativeOps, {}, (err, res) => finish(err, res));
                        if (ret && typeof ret.then === 'function') {
                            Promise.resolve(ret).then((res) => finish(null, res), (err) => finish(err, null));
                        }
                    });
                    await waitForInventoryRevisionSafe(player, patchRes?.revision);
                    for (const { item } of nativeItems) removed.push(item);
                } catch (err) {
                    errors.push({ scope: 'native_patch', message: err instanceof Error ? err.message : String(err) });
                }
            } else if (typeof player.inventory.remove === 'function') {
                for (const { item, count } of nativeItems) {
                    try {
                        const opts = item.variation ? { variation: String(item.variation).trim() } : {};
                        await Promise.resolve(player.inventory.remove(String(item.itemId).trim(), count, opts));
                        removed.push(item);
                    } catch (err) {
                        errors.push({ scope: 'native_remove', key: item.key, message: err instanceof Error ? err.message : String(err) });
                    }
                }
            } else {
                for (const { item } of nativeItems) removed.push(item);
            }
        }

        if (customItems.length > 0) {
            for (const { item, count } of customItems) {
                try {
                    if (typeof invApi?.inventory?.remove === 'function') {
                        const itemName = String(item.name || item.itemId || '').trim();
                        const itemOptions = item.metadata && typeof item.metadata === 'object'
                            ? { metadata: item.metadata }
                            : {};
                        await Promise.resolve(invApi.inventory.remove(player, itemName, count, itemOptions));
                        removed.push(item);
                    } else {
                        errors.push({ scope: 'custom_remove_unavailable', key: item.key, message: 'invApi.inventory.remove indisponível' });
                    }
                } catch (err) {
                    errors.push({ scope: 'custom_remove', key: item.key, message: err instanceof Error ? err.message : String(err) });
                }
            }
        }

        if (unequippedSlots.length > 0 && player) {
            try {
                await invokePlayerGearApply(player, unequipPatch);
            } catch (err) {
                errors.push({ scope: 'gear_unequip', slots: [...unequippedSlots], message: err instanceof Error ? err.message : String(err) });
            }
            const charsApi = resolveCharactersApiForPurge();
            if (typeof charsApi?.wardrobe?.syncGearSnapshot === 'function') {
                await Promise.resolve(charsApi.wardrobe.syncGearSnapshot(player, activeChar, { allowAllEmpty: true })).catch((err) => {
                    errors.push({ scope: 'gear_snapshot_sync', message: err instanceof Error ? err.message : String(err) });
                });
            }
            if (typeof player.emit === 'function') {
                try {
                    player.emit('viccs:ui:equipment:snapshot', JSON.stringify({
                        equipped: keptEquippedMap,
                        unequippedSlots,
                        keptEquippedSlots,
                        reason: String(options.reason || 'unspecified'),
                    }));
                } catch (_) { }
                try {
                    player.emit('viccs:ui:equipment:result', JSON.stringify({
                        ok: errors.length === 0,
                        kind: 'gear',
                        action: 'purge_unequip',
                        unequippedSlots,
                        keptEquippedSlots,
                        reason: String(options.reason || 'unspecified'),
                    }));
                } catch (_) { }
            }
        }

        if (db?.saveInventoryLayout) {
            const keptKeySet = new Set(kept.map((it) => it.key));
            const nextPlacements = {};
            const oldPlacements = storedLayout.placements && typeof storedLayout.placements === 'object'
                ? storedLayout.placements
                : {};
            for (const [pk, pv] of Object.entries(oldPlacements)) {
                if (keptKeySet.has(pk)) nextPlacements[pk] = pv;
            }
            const nextSafePins = keepSafeSlots
                ? effectiveSafePins.filter((pin) => {
                    if (keptKeySet.has(pin)) return true;
                    const lowerPin = pin.toLowerCase();
                    return kept.some((it) => {
                        const id = String(it.itemId || '').trim().toLowerCase();
                        const v = String(it.variation || '').trim().toLowerCase();
                        return id && (lowerPin === id || lowerPin === `n:${id}:` || lowerPin === `n:${id}:${v}`);
                    });
                })
                : [];
            await db.saveInventoryLayout(cid, {
                placements: nextPlacements,
                safePins: nextSafePins,
            }).catch((err) => {
                errors.push({ scope: 'layout_save', message: err instanceof Error ? err.message : String(err) });
            });
        }

        if (invApi?.native?.save && activeChar?.id && player) {
            await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
        }

        if (player && player.connected !== false) {
            const nextWeight = GridEngine.computeWeightSummary(kept, config, storedLayout?.bonusWeightKg || 0);
            emitWeightState(player, nextWeight);
        }

        logger?.info?.(
            `[viccs-ui] purgeUnsafeItems char=#${cid} reason=${options.reason || 'unspecified'} keepSafe=${keepSafeSlots} kept=${kept.length} removed=${removed.length} unequipped=${unequippedSlots.length} keptEquipped=${keptEquippedSlots.length} errors=${errors.length}`,
        );

        return {
            ok: errors.length === 0,
            characterId: cid,
            reason: String(options.reason || 'unspecified'),
            keepSafeSlots,
            maxSafeSlots,
            keptCount: kept.length,
            removedCount: removed.length,
            kept,
            removed,
            unequippedSlots,
            keptEquippedSlots,
            errors,
        };
    }

    function normalizeDropPosition(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    }

    function scatterDeathDropPosition(basePos, index, randomFn = Math.random) {
        const minCm = DEATH_DROP_MIN_SCATTER_CM;
        const maxCm = DEATH_DROP_MAX_SCATTER_CM;
        const r = Math.max(0, Math.min(1, Number(randomFn()) || 0));
        const rAngle = Math.max(0, Math.min(1, Number(randomFn()) || 0));
        const dist = minCm + r * (maxCm - minCm);
        const goldenAngle = 2.399963229728653;
        const angle = (index * goldenAngle) + (rAngle * 0.45);
        return {
            x: Math.round((basePos.x + Math.cos(angle) * dist) * 100) / 100,
            y: Math.round((basePos.y + Math.sin(angle) * dist) * 100) / 100,
            z: Math.round(basePos.z * 100) / 100,
        };
    }

    function registerDeathDropRecord(registerPayload, eventsBus = null) {
        const wds = resolveWorldDropService();
        if (wds && typeof wds.registerDrop === 'function') {
            try {
                const res = wds.registerDrop(registerPayload);
                if (res && res.ok) {
                    return { ok: true, via: 'worldDropService', drop: res.drop || registerPayload };
                }
            } catch (err) {
                logger?.warn?.(`[viccs-ui] worldDropService.registerDrop falhou no death_drop: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        const ev = eventsBus || (typeof Events !== 'undefined' ? Events : null);
        if (ev && typeof ev.emit === 'function') {
            try {
                ev.emit('viccs:worldDrops:register', registerPayload);
                return { ok: true, via: 'events', drop: registerPayload };
            } catch (err) {
                logger?.warn?.(`[viccs-ui] Events.emit(viccs:worldDrops:register) falhou no death_drop: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return { ok: false, via: 'none', drop: null };
    }

    async function dropUnsafeItemsToGround(playerOrCharId, playerOrOpts = {}, maybeOpts = {}) {
        let cid = 0;
        let player = null;
        let options = {};
        if (playerOrCharId && typeof playerOrCharId === 'object') {
            player = playerOrCharId;
            options = (playerOrOpts && typeof playerOrOpts === 'object') ? playerOrOpts : {};
            cid = Number(options.characterId || getCoreApi?.()?.characters?.active?.(player)?.id || 0);
        } else {
            cid = Number(playerOrCharId || 0);
            player = (playerOrOpts && typeof playerOrOpts === 'object') ? playerOrOpts : null;
            options = (maybeOpts && typeof maybeOpts === 'object') ? maybeOpts : {};
            if (!cid && player) {
                cid = Number(options.characterId || getCoreApi?.()?.characters?.active?.(player)?.id || 0);
            }
        }

        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return {
                ok: false,
                reason: 'invalid_character',
                characterId: cid,
                keepSafeSlots: options.keepSafeSlots !== false,
                maxSafeSlots: 0,
                keptCount: 0,
                removedCount: 0,
                droppedCount: 0,
                kept: [],
                removed: [],
                dropped: [],
                unequippedSlots: [],
                keptEquippedSlots: [],
                errors: [],
                fallbackToPurge: false,
            };
        }

        if (options.dropToGround === false) {
            const purgeRes = await purgeUnsafeItems(cid, player, options);
            return { ...purgeRes, droppedCount: 0, dropped: [], fallbackToPurge: true };
        }

        const basePos = normalizeDropPosition(options.pos || options.position) || readPlayerPosForDrop(player);
        if (!basePos) {
            const purgeRes = await purgeUnsafeItems(cid, player, options);
            return { ...purgeRes, droppedCount: 0, dropped: [], fallbackToPurge: true };
        }

        const keepSafeSlots = options.keepSafeSlots !== false;
        const maxSafeSlots = Math.max(0, Math.trunc(Number(options.maxSafeSlots ?? 4) || 0));
        const db = getDatabase?.();
        const invApi = getInventoryApi?.();
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || (cid ? { id: cid } : null);
        const ts = now();
        const ttlMs = Math.max(10000, Number(options.dropExpireMs ?? dropExpireMs) || DEFAULT_DROP_EXPIRE_MS);
        const expiresAt = ts + ttlMs;
        const rawVw = options.virtualWorld ?? player?.virtualWorld ?? player?.dimension ?? 0;
        const virtualWorld = Number.isFinite(Number(rawVw)) ? Math.trunc(Number(rawVw)) : 0;
        const randomFn = typeof options.randomFn === 'function' ? options.randomFn : Math.random;
        const eventsBus = options.events || null;

        let storedLayout = { placements: {}, safePins: [], bonusWeightKg: 0 };
        if (db?.getInventoryLayout) {
            try {
                const fetched = await db.getInventoryLayout(cid);
                if (fetched && typeof fetched === 'object') storedLayout = fetched;
            } catch (_) { }
        }

        const rawSafePins = Array.isArray(options.safePins)
            ? options.safePins
            : (Array.isArray(storedLayout.safePins) ? storedLayout.safePins : []);
        const effectiveSafePins = keepSafeSlots
            ? [...new Set(rawSafePins.map((k) => String(k || '').trim()).filter(Boolean))].slice(0, maxSafeSlots)
            : [];
        const safeSet = new Set(effectiveSafePins);
        const safeMatchers = buildSafeSetMatchers(effectiveSafePins);

        const equippedEntries = readEquippedGearEntries(player);
        const unequipPatch = {};
        const unequippedSlots = [];
        const unequippedEntries = [];
        const keptEquippedSlots = [];
        const keptEquippedMap = {};
        for (const entry of equippedEntries) {
            const entryKey = GridEngine.itemInstanceKey({ source: 'native', itemId: entry.itemId, variation: entry.variation });
            if (keepSafeSlots && isItemProtectedBySafeSet(entry, entryKey, safeMatchers)) {
                keptEquippedSlots.push(entry.slot);
                keptEquippedMap[entry.slot] = entry.variation
                    ? { itemId: entry.itemId, variation: entry.variation }
                    : { itemId: entry.itemId };
            } else {
                unequipPatch[entry.slot] = null;
                unequippedSlots.push(entry.slot);
                unequippedEntries.push({ ...entry, key: entryKey });
            }
        }

        let items = [];
        if (Array.isArray(options.items)) {
            items = options.items;
        } else if (invApi?.inventory?.get && player) {
            try {
                const invData = await invApi.inventory.get(player);
                if (Array.isArray(invData?.items)) items = invData.items;
            } catch (_) { }
        }
        if (!items.length && typeof player?.inventory?.list === 'function') {
            try {
                const nativeList = player.inventory.list();
                if (Array.isArray(nativeList)) {
                    items = nativeList.map((row) => ({ ...row, source: row.source || 'native' }));
                }
            } catch (_) { }
        }

        const kept = [];
        const toRemove = [];
        const removed = [];
        const dropped = [];
        const errors = [];

        for (const raw of items) {
            if (!raw || typeof raw !== 'object') continue;
            const normalized = raw.source
                ? raw
                : (raw.itemId ? { ...raw, source: 'native' } : { ...raw, source: 'custom' });
            const key = GridEngine.itemInstanceKey(normalized);
            if (keepSafeSlots && (safeSet.has(key) || isItemProtectedBySafeSet(normalized, key, safeMatchers))) {
                kept.push({ ...normalized, key });
            } else {
                toRemove.push({ ...normalized, key });
            }
        }

        // Constrói lista de drops (inventário + gear equipado não protegido que não duplique item já listado).
        const seenDropKeys = new Set(toRemove.map((it) => String(it.key || '').toLowerCase()).filter(Boolean));
        const dropCandidates = [...toRemove];
        for (const gEntry of unequippedEntries) {
            const gKey = String(gEntry.key || '').toLowerCase();
            if (gKey && seenDropKeys.has(gKey)) continue;
            if (gKey) seenDropKeys.add(gKey);
            dropCandidates.push({
                source: 'native',
                itemId: gEntry.itemId,
                name: gEntry.itemId,
                variation: gEntry.variation || '',
                count: 1,
                key: gEntry.key,
                gearSlot: gEntry.slot,
            });
        }

        // 1) Registrar todos os drops no chão ANTES de remover do inventário.
        const ownerNickname = String(activeChar?.name || player?.nickname || '');
        const promptDistance = Math.max(100, Math.trunc(Number(pickupMaxDistanceCm) || 450));
        for (let i = 0; i < dropCandidates.length; i += 1) {
            const candidate = dropCandidates[i];
            const enriched = enrichItemWithCatalog(candidate);
            const spec = GridEngine.resolveItemSpec(enriched, config);
            const qty = Math.max(1, Math.trunc(Number(candidate.count ?? candidate.amount ?? candidate.quantity ?? 1) || 1));
            const label = String(enriched.label || spec.label || candidate.name || candidate.itemId || 'Item');
            const dropPos = scatterDeathDropPosition(basePos, i, randomFn);
            dropSeq += 1;
            const dropId = `death:${cid}:${ts}:${dropSeq}:${Math.floor(randomFn() * 10000)}`;

            const itemEntry = {
                source: candidate.source === 'native' ? 'native' : 'custom',
                itemId: candidate.itemId ? String(candidate.itemId).trim() : null,
                name: String(candidate.name || candidate.itemId || '').trim(),
                label,
                quantity: qty,
                metadata: candidate.metadata && typeof candidate.metadata === 'object' ? { ...candidate.metadata } : {},
            };
            if (candidate.variation) itemEntry.variation = String(candidate.variation).trim();
            if (candidate.holder) itemEntry.holder = String(candidate.holder).trim();
            if (enriched.icon) itemEntry.icon = String(enriched.icon).trim();

            const registerPayload = {
                id: dropId,
                dropId,
                kind: 'drop',
                source: 'death_drop',
                interactionKey: 'f',
                label: qty > 1 ? `${qty}x ${label}` : label,
                itemId: itemEntry.itemId || itemEntry.name,
                pos: dropPos,
                position: dropPos,
                virtualWorld,
                items: [itemEntry],
                droppedBy: {
                    id: player?.id ?? '',
                    characterId: cid,
                    nickname: ownerNickname,
                },
                expiresAt,
                promptDistance,
                beacon: true,
            };
            if (itemEntry.icon && itemEntry.icon.startsWith('fw://')) {
                registerPayload.icon = itemEntry.icon;
            }

            const reg = registerDeathDropRecord(registerPayload, eventsBus);
            if (reg.ok) {
                dropped.push({ dropId, pos: dropPos, virtualWorld, expiresAt, via: reg.via, source: 'death_drop', item: itemEntry });
            } else {
                errors.push({ scope: 'death_drop_register', key: candidate.key, message: 'Não foi possível registrar drop de morte no chão.' });
            }
        }

        // 2) Remover itens não protegidos do inventário (native + custom).
        const nativeOps = [];
        const nativeItems = [];
        const customItems = [];
        for (const item of toRemove) {
            const count = Math.max(1, Math.trunc(Number(item.count ?? item.amount ?? 1) || 1));
            if (item.source === 'native' && item.itemId) {
                const op = { op: 'remove', itemId: String(item.itemId).trim(), count };
                if (item.variation) op.variation = String(item.variation).trim();
                nativeOps.push(op);
                nativeItems.push({ item, count });
            } else {
                customItems.push({ item, count });
            }
        }

        if (nativeOps.length > 0 && player?.inventory) {
            if (typeof player.inventory.patch === 'function') {
                try {
                    const patchRes = await new Promise((resolve, reject) => {
                        let done = false;
                        const finish = (err, res) => {
                            if (done) return;
                            done = true;
                            if (err) reject(err);
                            else resolve(res || {});
                        };
                        const ret = player.inventory.patch(nativeOps, {}, (err, res) => finish(err, res));
                        if (ret && typeof ret.then === 'function') {
                            Promise.resolve(ret).then((res) => finish(null, res), (err) => finish(err, null));
                        }
                    });
                    await waitForInventoryRevisionSafe(player, patchRes?.revision);
                    for (const { item } of nativeItems) removed.push(item);
                } catch (err) {
                    errors.push({ scope: 'native_patch', message: err instanceof Error ? err.message : String(err) });
                }
            } else if (typeof player.inventory.remove === 'function') {
                for (const { item, count } of nativeItems) {
                    try {
                        const opts = item.variation ? { variation: String(item.variation).trim() } : {};
                        await Promise.resolve(player.inventory.remove(String(item.itemId).trim(), count, opts));
                        removed.push(item);
                    } catch (err) {
                        errors.push({ scope: 'native_remove', key: item.key, message: err instanceof Error ? err.message : String(err) });
                    }
                }
            } else {
                for (const { item } of nativeItems) removed.push(item);
            }
        }

        if (customItems.length > 0) {
            for (const { item, count } of customItems) {
                try {
                    if (typeof invApi?.inventory?.remove === 'function') {
                        const itemName = String(item.name || item.itemId || '').trim();
                        const itemOptions = item.metadata && typeof item.metadata === 'object'
                            ? { metadata: item.metadata }
                            : {};
                        await Promise.resolve(invApi.inventory.remove(player, itemName, count, itemOptions));
                        removed.push(item);
                    } else {
                        errors.push({ scope: 'custom_remove_unavailable', key: item.key, message: 'invApi.inventory.remove indisponível' });
                    }
                } catch (err) {
                    errors.push({ scope: 'custom_remove', key: item.key, message: err instanceof Error ? err.message : String(err) });
                }
            }
        }

        // 3) Desequipar gear não protegido.
        if (unequippedSlots.length > 0 && player) {
            try {
                await invokePlayerGearApply(player, unequipPatch);
            } catch (err) {
                errors.push({ scope: 'gear_unequip', slots: [...unequippedSlots], message: err instanceof Error ? err.message : String(err) });
            }
            const charsApi = resolveCharactersApiForPurge();
            if (typeof charsApi?.wardrobe?.syncGearSnapshot === 'function') {
                await Promise.resolve(charsApi.wardrobe.syncGearSnapshot(player, activeChar, { allowAllEmpty: true })).catch((err) => {
                    errors.push({ scope: 'gear_snapshot_sync', message: err instanceof Error ? err.message : String(err) });
                });
            }
            if (typeof player.emit === 'function') {
                try {
                    player.emit('viccs:ui:equipment:snapshot', JSON.stringify({
                        equipped: keptEquippedMap,
                        unequippedSlots,
                        keptEquippedSlots,
                        reason: String(options.reason || 'death_drop'),
                    }));
                } catch (_) { }
                try {
                    player.emit('viccs:ui:equipment:result', JSON.stringify({
                        ok: errors.length === 0,
                        kind: 'gear',
                        action: 'death_drop_unequip',
                        unequippedSlots,
                        keptEquippedSlots,
                        reason: String(options.reason || 'death_drop'),
                    }));
                } catch (_) { }
            }
        }

        // 4) Persistir layout mantendo somente itens protegidos (safePins intactos).
        if (db?.saveInventoryLayout) {
            const keptKeySet = new Set(kept.map((it) => it.key));
            const nextPlacements = {};
            const oldPlacements = storedLayout.placements && typeof storedLayout.placements === 'object'
                ? storedLayout.placements
                : {};
            for (const [pk, pv] of Object.entries(oldPlacements)) {
                if (keptKeySet.has(pk)) nextPlacements[pk] = pv;
            }
            const nextSafePins = keepSafeSlots
                ? effectiveSafePins.filter((pin) => {
                    if (keptKeySet.has(pin)) return true;
                    const lowerPin = pin.toLowerCase();
                    return kept.some((it) => {
                        const id = String(it.itemId || '').trim().toLowerCase();
                        const v = String(it.variation || '').trim().toLowerCase();
                        return id && (lowerPin === id || lowerPin === `n:${id}:` || lowerPin === `n:${id}:${v}`);
                    });
                })
                : [];
            await db.saveInventoryLayout(cid, {
                placements: nextPlacements,
                safePins: nextSafePins,
            }).catch((err) => {
                errors.push({ scope: 'layout_save', message: err instanceof Error ? err.message : String(err) });
            });
        }

        if (invApi?.native?.save && activeChar?.id && player) {
            await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
        }

        const wds = resolveWorldDropService();
        if (dropped.length > 0 && typeof wds?.broadcast === 'function') {
            wds.broadcast({ force: true });
        }

        if (player && player.connected !== false) {
            const nextWeight = GridEngine.computeWeightSummary(kept, config, storedLayout?.bonusWeightKg || 0);
            emitWeightState(player, nextWeight);
        }

        logger?.info?.(
            `[viccs-ui] dropUnsafeItemsToGround char=#${cid} reason=${options.reason || 'death_drop'} keepSafe=${keepSafeSlots} kept=${kept.length} dropped=${dropped.length} removed=${removed.length} unequipped=${unequippedSlots.length} keptEquipped=${keptEquippedSlots.length} errors=${errors.length}`,
        );

        return {
            ok: errors.length === 0,
            characterId: cid,
            reason: String(options.reason || 'death_drop'),
            keepSafeSlots,
            maxSafeSlots,
            keptCount: kept.length,
            removedCount: removed.length,
            droppedCount: dropped.length,
            kept,
            removed,
            dropped,
            unequippedSlots,
            keptEquippedSlots,
            errors,
            fallbackToPurge: false,
        };
    }

    function resolveWorldDropService() {
        if (typeof getWorldDropService === 'function') {
            try {
                const svc = getWorldDropService();
                if (svc) return svc;
            } catch (_) { }
        }
        if (worldDropService && typeof worldDropService === 'object') return worldDropService;
        return null;
    }

    function readPlayerPosForDrop(player) {
        if (!player || typeof player !== 'object') return null;
        let raw = null;
        try {
            if (typeof player.getPosition === 'function') raw = player.getPosition();
        } catch (_) { }
        if (!raw) raw = player.position || player.pos || null;
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    }

    function readPlayerYawDeg(player) {
        if (!player || typeof player !== 'object') return null;
        let rot = null;
        try {
            if (typeof player.getRotation === 'function') rot = player.getRotation();
        } catch (_) { }
        if (!rot && player.rotation && typeof player.rotation === 'object') rot = player.rotation;
        const candidates = [rot?.yaw, player.yaw, player.heading];
        for (const c of candidates) {
            if (c !== null && c !== undefined && c !== '' && Number.isFinite(Number(c))) {
                return Number(c);
            }
        }
        return null;
    }

    function computeGroundDropPosition(player) {
        const pos = readPlayerPosForDrop(player);
        if (!pos) return null;
        const yawDeg = readPlayerYawDeg(player);
        if (yawDeg === null) return { ...pos };
        const rad = yawDeg * (Math.PI / 180);
        const dist = Math.max(0, Number(dropForwardOffsetCm) || 75);
        return {
            x: Math.round((pos.x + Math.cos(rad) * dist) * 100) / 100,
            y: Math.round((pos.y + Math.sin(rad) * dist) * 100) / 100,
            z: Math.round(pos.z * 100) / 100,
        };
    }

    async function removeItemExactForDrop(player, item, quantity) {
        const invApi = getInventoryApi?.();
        if (item.source === 'native') {
            const itemId = String(item.itemId || item.name || '').trim();
            const variation = String(item.variation || '').trim();
            if (!itemId) return { ok: false, code: 'INVALID_ITEM_ID', message: 'Item nativo inválido.' };
            if (player?.inventory && (typeof player.inventory.patch === 'function' || typeof player.inventory.remove === 'function')) {
                const expectedRevision = Number(player.inventory.revision);
                const removeRes = await invokePlayerInventoryRemove(player, itemId, {
                    count: quantity,
                    variation,
                    expectedRevision: Number.isSafeInteger(expectedRevision) && expectedRevision > 0 ? expectedRevision : undefined,
                });
                await waitForInventoryRevisionStrict(player, removeRes?.revision);
                return { ok: true, removed: quantity, revision: removeRes?.revision ?? null };
            }
            if (typeof invApi?.native?.remove === 'function') {
                const rem = await Promise.resolve(invApi.native.remove(player, itemId, quantity, variation ? { variation } : {}));
                const remCount = typeof rem === 'boolean' ? (rem ? quantity : 0) : Math.trunc(Number(rem) || 0);
                if (remCount < quantity) {
                    return { ok: false, code: 'INSUFFICIENT_ITEM', message: 'Quantidade insuficiente para largar.' };
                }
                return { ok: true, removed: remCount };
            }
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', message: 'Remoção de item nativo indisponível neste servidor.' };
        }

        if (typeof invApi?.inventory?.remove !== 'function') {
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', message: 'Remoção de item indisponível neste servidor.' };
        }
        const itemName = String(item.name || item.itemId || '').trim();
        const opts = item.metadata && typeof item.metadata === 'object' ? { metadata: { ...item.metadata } } : {};
        const rem = await Promise.resolve(invApi.inventory.remove(player, itemName, quantity, opts));
        const remCount = typeof rem === 'boolean' ? (rem ? quantity : 0) : Math.trunc(Number(rem) || 0);
        if (remCount < quantity) {
            return { ok: false, code: 'INSUFFICIENT_ITEM', message: 'Quantidade insuficiente para largar.' };
        }
        return { ok: true, removed: remCount };
    }

    async function giveItemExact(player, itemEntry, quantity) {
        const invApi = getInventoryApi?.();
        const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
        if (itemEntry.source === 'native') {
            const itemId = String(itemEntry.itemId || itemEntry.name || '').trim();
            const variation = String(itemEntry.variation || '').trim();
            if (!itemId) return { ok: false, code: 'INVALID_ITEM_ID', message: 'Item nativo inválido.' };
            if (player?.inventory && (typeof player.inventory.patch === 'function' || typeof player.inventory.give === 'function')) {
                const giveRes = await invokePlayerInventoryGiveBack(player, itemId, { count: qty, variation });
                await waitForInventoryRevisionStrict(player, giveRes?.revision);
                return { ok: true, added: qty, revision: giveRes?.revision ?? null };
            }
            if (typeof invApi?.native?.give === 'function') {
                const res = await Promise.resolve(invApi.native.give(player, itemId, qty, variation ? { variation } : {}));
                const added = typeof res === 'boolean' ? (res ? qty : 0) : Math.trunc(Number(res) || 0);
                if (added < qty) {
                    return { ok: false, code: 'INVENTORY_FULL', message: 'Mochila cheia ou sem espaço para receber este item.' };
                }
                return { ok: true, added };
            }
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', message: 'Entrega de item nativo indisponível.' };
        }

        if (typeof invApi?.inventory?.add !== 'function') {
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', message: 'Entrega de item indisponível neste servidor.' };
        }
        const itemName = String(itemEntry.name || itemEntry.itemId || '').trim();
        const opts = itemEntry.metadata && typeof itemEntry.metadata === 'object' ? { metadata: { ...itemEntry.metadata } } : {};
        const res = await Promise.resolve(invApi.inventory.add(player, itemName, qty, opts));
        const added = typeof res === 'boolean' ? (res ? qty : 0) : Math.trunc(Number(res) || 0);
        if (added < qty) {
            return { ok: false, code: 'INVENTORY_FULL', message: 'Mochila cheia ou sem espaço para receber este item.' };
        }
        return { ok: true, added };
    }

    async function dropItem(player, rawOpts = {}) {
        if (!player || player.connected === false) {
            return { ok: false, code: 'PLAYER_DISCONNECTED', error: 'Jogador desconectado.' };
        }
        const pid = player.id;
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        if (!charId) {
            return { ok: false, code: 'NO_CHARACTER', error: 'Nenhum personagem ativo selecionado.' };
        }

        const ts = now();
        const safeCooldown = Math.max(0, Number(dropCooldownMs) || 0);
        if (safeCooldown > 0) {
            const lastAt = lastDropAtByPlayer.get(pid) || 0;
            if (ts - lastAt < safeCooldown) {
                return { ok: false, code: 'RATE_LIMITED', error: 'Aguarde um instante antes de largar outro item.' };
            }
        }
        if (dropInFlight.has(pid)) {
            return { ok: false, code: 'DROP_IN_PROGRESS', error: 'Já existe uma operação de largar em andamento.' };
        }

        const wds = resolveWorldDropService();
        if (!wds || typeof wds.registerDrop !== 'function') {
            return { ok: false, code: 'WORLD_DROP_UNAVAILABLE', error: 'Sistema de itens no chão indisponível no momento.' };
        }

        const currentState = await buildPlayerGridState(player);
        const key = String(rawOpts?.key || '').trim();
        const matchedItem = key
            ? currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key)
            : null;
        if (!matchedItem) {
            const msg = 'Item não encontrado na mochila.';
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'ITEM_NOT_FOUND', message: msg }),
            });
            return { ok: false, code: 'ITEM_NOT_FOUND', error: msg, state: nextState };
        }

        const safePins = Array.isArray(currentState.safePins) ? currentState.safePins : [];
        if (safePins.includes(key) || matchedItem.metadata?.safe === true) {
            const msg = 'Item fixado no Compartimento Seguro. Solte-o do Seguro antes de largar no chão.';
            audioCue?.(player, 'denied', 1.1);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'ITEM_PINNED_SAFE', message: msg }),
            });
            return { ok: false, code: 'ITEM_PINNED_SAFE', error: msg, state: nextState };
        }

        if (isBroomItem(matchedItem) && isBroomRowEquipped(matchedItem)) {
            const msg = 'Desequipe a vassoura antes de largá-la no chão.';
            audioCue?.(player, 'denied', 1.1);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'ITEM_EQUIPPED', message: msg }),
            });
            return { ok: false, code: 'ITEM_EQUIPPED', error: msg, state: nextState };
        }

        if (isSoulboundItem(matchedItem, matchedItem.metadata)) {
            const msg = 'Este item está vinculado ao personagem e não pode ser largado, deletado ou negociado.';
            audioCue?.(player, 'denied', 1.1);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'ITEM_SOULBOUND', message: msg }),
            });
            return { ok: false, code: 'ITEM_SOULBOUND', error: msg, state: nextState };
        }

        if (
            matchedItem.droppable === false
            || matchedItem.metadata?.droppable === false
            || matchedItem.metadata?.nonDroppable === true
        ) {
            const msg = 'Este item não pode ser largado no chão.';
            audioCue?.(player, 'denied', 1.1);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'ITEM_NOT_DROPPABLE', message: msg }),
            });
            return { ok: false, code: 'ITEM_NOT_DROPPABLE', error: msg, state: nextState };
        }

        const stack = Math.max(1, Math.trunc(Number(matchedItem.amount ?? matchedItem.count ?? 1) || 1));
        const rawQty = rawOpts?.quantity;
        const parsedQty = rawQty === undefined || rawQty === null || rawQty === '' ? 1 : Number(rawQty);
        if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > stack) {
            const msg = `Quantidade inválida para largar (escolha entre 1 e ${stack}).`;
            audioCue?.(player, 'denied', 1.1);
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'INVALID_QUANTITY', message: msg }),
            });
            return { ok: false, code: 'INVALID_QUANTITY', error: msg, state: nextState };
        }
        const qty = parsedQty;

        const dropPos = computeGroundDropPosition(player);
        if (!dropPos) {
            const msg = 'Não foi possível determinar sua posição para largar o item.';
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'POSITION_UNAVAILABLE', message: msg }),
            });
            return { ok: false, code: 'POSITION_UNAVAILABLE', error: msg, state: nextState };
        }

        dropInFlight.add(pid);
        lastDropAtByPlayer.set(pid, ts);
        try {
            const removeRes = await removeItemExactForDrop(player, matchedItem, qty);
            if (!removeRes?.ok) {
                const msg = removeRes?.message || 'Não foi possível remover o item da mochila.';
                audioCue?.(player, 'denied', 1.1);
                const nextState = await emitGridState(player, {
                    lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: removeRes?.code || 'REMOVE_FAILED', message: msg }),
                });
                return { ok: false, code: removeRes?.code || 'REMOVE_FAILED', error: msg, state: nextState };
            }

            const spec = GridEngine.resolveItemSpec(matchedItem, config);
            const label = String(matchedItem.label || spec.label || matchedItem.name || matchedItem.itemId || 'Item');
            dropSeq += 1;
            const dropId = `drop:${ts}:${dropSeq}:${Math.floor(Math.random() * 10000)}`;
            const itemEntry = {
                source: matchedItem.source === 'native' ? 'native' : 'custom',
                itemId: matchedItem.itemId ? String(matchedItem.itemId).trim() : null,
                name: String(matchedItem.name || matchedItem.itemId || '').trim(),
                label,
                quantity: qty,
                metadata: matchedItem.metadata && typeof matchedItem.metadata === 'object' ? { ...matchedItem.metadata } : {},
            };
            if (matchedItem.variation) itemEntry.variation = String(matchedItem.variation).trim();
            if (matchedItem.holder) itemEntry.holder = String(matchedItem.holder).trim();
            if (matchedItem.icon) itemEntry.icon = String(matchedItem.icon).trim();

            const registerPayload = {
                id: dropId,
                dropId,
                kind: 'drop',
                interactionKey: 'f',
                label: qty > 1 ? `${qty}x ${label}` : label,
                itemId: itemEntry.itemId || itemEntry.name,
                pos: dropPos,
                position: dropPos,
                items: [itemEntry],
                droppedBy: {
                    id: player.id,
                    characterId: charId,
                    nickname: String(activeChar?.name || player.nickname || ''),
                },
                expiresAt: ts + Math.max(10000, Number(dropExpireMs) || DEFAULT_DROP_EXPIRE_MS),
                promptDistance: Math.max(100, Math.trunc(Number(pickupMaxDistanceCm) || 450)),
                beacon: true,
            };
            if (itemEntry.icon && itemEntry.icon.startsWith('fw://')) {
                registerPayload.icon = itemEntry.icon;
            }

            let regRes = null;
            let regErr = null;
            try {
                regRes = wds.registerDrop(registerPayload);
            } catch (err) {
                regErr = err;
            }

            if (regErr || !regRes?.ok) {
                let refunded = false;
                try {
                    const rb = await giveItemExact(player, itemEntry, qty);
                    refunded = Boolean(rb?.ok);
                } catch (rbErr) {
                    logger?.error?.(`[viccs-ui] Refund após falha ao registrar drop falhou player=#${pid} item=${itemEntry.name}: ${rbErr?.message || rbErr}`);
                }
                const msg = refunded
                    ? 'Não foi possível largar o item no chão. Ele foi devolvido à sua mochila.'
                    : 'Falha crítica ao registrar o drop no chão; contate a equipe.';
                audioCue?.(player, 'denied', 1.1);
                const nextState = await emitGridState(player, {
                    lastAction: nextBroomActionResult({ action: 'drop', ok: false, code: 'DROP_REGISTER_FAILED', refunded, message: msg }),
                });
                return { ok: false, code: 'DROP_REGISTER_FAILED', refunded, error: msg, state: nextState };
            }

            const db = getDatabase?.();
            if (qty >= stack && charId && db?.saveInventoryLayout) {
                const nextPlacements = { ...(currentState.placements || {}) };
                if (Object.prototype.hasOwnProperty.call(nextPlacements, key)) {
                    delete nextPlacements[key];
                }
                const nextSafePins = safePins.filter((pin) => pin !== key);
                await db.saveInventoryLayout(charId, { placements: nextPlacements, safePins: nextSafePins }).catch(() => { });
            }

            const invApi = getInventoryApi?.();
            if (itemEntry.source === 'native' && invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }

            if (typeof wds.broadcast === 'function') {
                wds.broadcast({ force: true });
            }

            const msg = qty > 1
                ? `Você largou ${qty}x ${label} no chão.`
                : `Você largou ${label} no chão.`;
            audioCue?.(player, 'uiClick', 1.0);
            notify?.(player, {
                title: 'Item Largado',
                description: msg,
                tone: 'inform',
                duration: 2600,
            });
            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'drop', ok: true, code: 'ITEM_DROPPED', dropId, quantity: qty, message: msg }),
            });
            return {
                ok: true,
                code: 'ITEM_DROPPED',
                dropId,
                drop: regRes.drop,
                quantity: qty,
                position: dropPos,
                state: nextState,
            };
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[viccs-ui] dropItem falhou player=#${pid} key=${key}: ${msg}`);
            return { ok: false, code: 'DROP_FAILED', error: 'Falha ao largar o item no chão.' };
        } finally {
            dropInFlight.delete(pid);
        }
    }

    async function pickupWorldDrop(player, rawDropId) {
        if (!player || player.connected === false) {
            return { ok: false, code: 'PLAYER_DISCONNECTED', error: 'Jogador desconectado.' };
        }
        const dropId = typeof rawDropId === 'object' && rawDropId !== null
            ? String(rawDropId.dropId ?? rawDropId.id ?? '').trim()
            : String(rawDropId ?? '').trim();
        if (!dropId) {
            return { ok: false, code: 'INVALID_DROP_ID', error: 'Identificador de drop inválido.' };
        }

        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        if (!charId) {
            return { ok: false, code: 'NO_CHARACTER', error: 'Nenhum personagem ativo selecionado.' };
        }

        if (inFlightPickups.has(dropId)) {
            return { ok: false, code: 'PICKUP_IN_PROGRESS', error: 'Outro bruxo já está coletando este item.' };
        }

        const wds = resolveWorldDropService();
        if (!wds || typeof wds.getDrop !== 'function' || typeof wds.removeDrop !== 'function') {
            return { ok: false, code: 'WORLD_DROP_UNAVAILABLE', error: 'Sistema de coleta no chão indisponível.' };
        }

        inFlightPickups.add(dropId);
        try {
            const drop = wds.getDrop(dropId);
            if (!drop || drop.kind !== 'drop' || !Array.isArray(drop.items) || drop.items.length === 0) {
                return { ok: false, code: 'DROP_NOT_FOUND', error: 'Este item não está mais disponível no chão.' };
            }

            const playerPos = readPlayerPosForDrop(player);
            const dropPos = drop.pos || drop.position;
            const maxDistCm = Math.max(100, Number(pickupMaxDistanceCm) || 450);
            if (!playerPos || !dropPos) {
                return { ok: false, code: 'OUT_OF_RANGE', error: 'Não foi possível validar sua distância até o item.' };
            }
            const distCm = Math.hypot(
                Number(dropPos.x) - Number(playerPos.x),
                Number(dropPos.y) - Number(playerPos.y),
                Number(dropPos.z) - Number(playerPos.z),
            );
            if (!Number.isFinite(distCm) || distCm > maxDistCm) {
                const msg = 'Aproxime-se mais do item para coletar (máx. 4,5 m).';
                notify?.(player, { title: 'Longe Demais', description: msg, tone: 'warning', duration: 2400 });
                return { ok: false, code: 'OUT_OF_RANGE', distanceCm: Math.round(distCm), error: msg };
            }

            const currentState = await buildPlayerGridState(player);
            const stored = getDatabase?.()?.getInventoryLayout
                ? await getDatabase().getInventoryLayout(charId).catch(() => ({ bonusWeightKg: 0, bonusRows: 0 }))
                : { bonusWeightKg: 0, bonusRows: 0 };
            const weightBefore = GridEngine.computeWeightSummary(currentState.items, config, stored?.bonusWeightKg || 0);
            let addedWeight = 0;
            for (const entry of drop.items) {
                const spec = GridEngine.resolveItemSpec(entry, config);
                addedWeight += (Number(spec.weightKg) || 0) * Math.max(1, Math.trunc(Number(entry.quantity) || 1));
            }
            if ((weightBefore.usedKg + addedWeight) > (weightBefore.maxKg + 0.001)) {
                const freeStr = weightBefore.freeKg.toFixed(1).replace('.', ',');
                const msg = `Mochila cheia: peso insuficiente para coletar (${freeStr} kg livres).`;
                audioCue?.(player, 'denied', 1.1);
                notify?.(player, { title: 'Mochila Cheia', description: msg, tone: 'warning', duration: 3200 });
                return { ok: false, code: 'INVENTORY_FULL_WEIGHT', error: msg };
            }

            const bounds = getGridBounds(stored?.bonusRows || 0);
            const simPlacements = { ...(currentState.placements || {}) };
            for (const entry of drop.items) {
                const existsInInv = currentState.items.some((it) => {
                    if (entry.source === 'native' && it.source === 'native') {
                        return String(it.itemId || '').toLowerCase() === String(entry.itemId || '').toLowerCase()
                            && String(it.variation || '').toLowerCase() === String(entry.variation || '').toLowerCase();
                    }
                    return it.source !== 'native'
                        && String(it.name || '').toLowerCase() === String(entry.name || '').toLowerCase();
                });
                if (!existsInInv) {
                    const spec = GridEngine.resolveItemSpec(entry, config);
                    const spot = GridEngine.findFirstFreeSpot(simPlacements, bounds.cols, bounds.rows, spec, false);
                    if (!spot) {
                        const msg = 'Mochila cheia: sem espaço livre na grade para coletar este item.';
                        audioCue?.(player, 'denied', 1.1);
                        notify?.(player, { title: 'Mochila Cheia', description: msg, tone: 'warning', duration: 3200 });
                        return { ok: false, code: 'INVENTORY_FULL_SPACE', error: msg };
                    }
                    simPlacements[`__tmp__:${entry.name || entry.itemId}`] = {
                        x: spot.x,
                        y: spot.y,
                        w: spec.w,
                        h: spec.h,
                        rotated: spot.rotated,
                    };
                }
            }

            const delivered = [];
            let deliveryFailedMsg = '';
            for (const entry of drop.items) {
                const qty = Math.max(1, Math.trunc(Number(entry.quantity) || 1));
                try {
                    const res = await giveItemExact(player, entry, qty);
                    if (!res?.ok) {
                        deliveryFailedMsg = res?.message || 'Mochila cheia ou sem espaço para receber este item.';
                        break;
                    }
                    delivered.push({ entry, qty });
                } catch (err) {
                    deliveryFailedMsg = err instanceof Error ? err.message : 'Mochila cheia ou sem espaço para receber este item.';
                    break;
                }
            }

            if (deliveryFailedMsg || delivered.length !== drop.items.length) {
                for (const d of delivered) {
                    await removeItemExactForDrop(player, d.entry, d.qty).catch(() => { });
                }
                const msg = deliveryFailedMsg.includes('Mochila')
                    ? deliveryFailedMsg
                    : 'Não foi possível coletar: mochila cheia ou sem espaço disponível.';
                audioCue?.(player, 'denied', 1.1);
                notify?.(player, { title: 'Coleta Recusada', description: msg, tone: 'warning', duration: 3200 });
                return { ok: false, code: 'INVENTORY_ADD_FAILED', error: msg };
            }

            wds.removeDrop(dropId);
            if (typeof wds.broadcast === 'function') {
                wds.broadcast({ force: true });
            }

            const invApi = getInventoryApi?.();
            if (drop.items.some((e) => e.source === 'native') && invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }

            const summary = drop.items
                .map((e) => (e.quantity > 1 ? `${e.quantity}x ${e.label}` : e.label))
                .join(', ');
            const msg = `Você coletou ${summary} do chão.`;
            audioCue?.(player, 'uiConfirm', 1.0);
            notify?.(player, { title: 'Item Coletado', description: msg, tone: 'success', duration: 2800 });

            const nextState = await emitGridState(player, {
                lastAction: nextBroomActionResult({ action: 'pickup', ok: true, code: 'DROP_PICKED_UP', dropId, message: msg }),
            });
            return { ok: true, code: 'DROP_PICKED_UP', dropId, items: drop.items, state: nextState };
        } finally {
            inFlightPickups.delete(dropId);
        }
    }

    function sanitizeVaultMetadata(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        try {
            return JSON.parse(JSON.stringify(raw));
        } catch (_) {
            return { ...raw };
        }
    }

    function isQuestItemEntry(item, category, metadata) {
        const catLow = String(category || '').trim().toLowerCase();
        return Boolean(
            item?.isQuest === true
            || item?.quest === true
            || metadata?.isQuest === true
            || metadata?.quest === true
            || catLow === 'missão'
            || catLow === 'missões'
            || catLow === 'missao'
            || catLow === 'missoes'
            || catLow === 'quest'
            || catLow === 'quests',
        );
    }

    function sanitizeItemForVault(item, safePinSet) {
        const key = GridEngine.itemInstanceKey(item);
        const source = item?.source === 'native' ? 'native' : 'custom';
        const itemId = item?.itemId ? String(item.itemId).trim() : null;
        const name = String(item?.name || item?.itemId || '').trim();
        const spec = GridEngine.resolveItemSpec(item, config);
        const label = String(item?.label || spec.label || name || 'Item');
        const variation = item?.variation ? String(item.variation).trim() : '';
        const quantity = Math.max(0, Math.trunc(Number(item?.amount ?? item?.count ?? item?.quantity ?? 0) || 0));
        const category = String(item?.category || spec.category || 'Outros');
        const icon = String(item?.icon || spec.icon || '');
        const metadata = sanitizeVaultMetadata(item?.metadata);
        const isPinned = Boolean((safePinSet && safePinSet.has(key)) || metadata.safe === true);
        const equipped = Boolean((isBroomItem(item) && isBroomRowEquipped(item)) || item?.equipped === true);
        const isQuest = isQuestItemEntry(item, category, metadata);
        const soulbound = isSoulboundItem(item, metadata);
        const droppable = !soulbound
            && item?.droppable !== false
            && metadata.droppable !== false
            && metadata.nonDroppable !== true;
        const ownerCharacterId = Number(item?.ownerCharacterId ?? metadata.ownerCharacterId ?? 0) || null;
        return {
            key,
            source,
            itemId,
            name,
            label,
            variation,
            quantity,
            category,
            icon,
            metadata,
            isPinned,
            equipped,
            isQuest,
            soulbound,
            droppable,
            ownerCharacterId,
        };
    }

    async function listItemsForVault(player) {
        if (!player || player.connected === false) return [];
        const state = await buildPlayerGridState(player);
        const safePinSet = new Set(Array.isArray(state?.safePins) ? state.safePins : []);
        const rawItems = Array.isArray(state?.items) ? state.items : [];
        return rawItems
            .filter((it) => it && typeof it === 'object')
            .map((it) => sanitizeItemForVault(it, safePinSet))
            .filter((it) => it.quantity > 0);
    }

    async function removeItemForVault(player, itemOrKey, quantity) {
        if (!player || player.connected === false) {
            return { ok: false, removed: 0, item: null, message: 'Jogador desconectado.' };
        }
        const rawQty = Number(quantity);
        if (!Number.isInteger(rawQty) || rawQty < 1) {
            return { ok: false, removed: 0, item: null, message: 'Quantidade inválida para depositar no cofre.' };
        }
        const qty = rawQty;
        const currentState = await buildPlayerGridState(player);
        const items = Array.isArray(currentState?.items) ? currentState.items : [];
        const query = typeof itemOrKey === 'string'
            ? { key: itemOrKey.trim() }
            : (itemOrKey && typeof itemOrKey === 'object' ? itemOrKey : {});
        const matchedItem = findMatchingInventoryRow(items, query);
        if (!matchedItem) {
            return { ok: false, removed: 0, item: null, message: 'Item não encontrado na mochila.' };
        }

        const safePins = Array.isArray(currentState?.safePins) ? currentState.safePins : [];
        const safePinSet = new Set(safePins);
        const sanitized = sanitizeItemForVault(matchedItem, safePinSet);
        if (sanitized.soulbound || isSoulboundItem(matchedItem, sanitized.metadata)) {
            return {
                ok: false,
                removed: 0,
                item: null,
                code: 'ITEM_SOULBOUND',
                message: 'Itens vinculados ao personagem (como a Chave do Cofre) não podem ser guardados no cofre.',
            };
        }
        if (sanitized.isPinned) {
            return {
                ok: false,
                removed: 0,
                item: null,
                message: 'Item fixado no Compartimento Seguro. Solte-o antes de depositar no cofre.',
            };
        }
        if (sanitized.equipped) {
            return {
                ok: false,
                removed: 0,
                item: null,
                message: 'Desequipe este item antes de depositá-lo no cofre.',
            };
        }
        if (qty > sanitized.quantity) {
            return {
                ok: false,
                removed: 0,
                item: null,
                message: `Quantidade insuficiente na mochila (disponível: ${sanitized.quantity}).`,
            };
        }

        try {
            const removeRes = await removeItemExactForDrop(player, matchedItem, qty);
            if (!removeRes?.ok) {
                return {
                    ok: false,
                    removed: 0,
                    item: null,
                    message: removeRes?.message || 'Não foi possível remover o item da mochila.',
                };
            }

            const removedQty = Math.trunc(Number(removeRes.removed ?? qty) || qty);
            const coreApi = getCoreApi?.();
            const activeChar = coreApi?.characters?.active?.(player) || null;
            const charId = Number(activeChar?.id || 0);
            const db = getDatabase?.();
            if (removedQty >= sanitized.quantity && charId && db?.saveInventoryLayout) {
                const nextPlacements = { ...(currentState.placements || {}) };
                if (Object.prototype.hasOwnProperty.call(nextPlacements, sanitized.key)) {
                    delete nextPlacements[sanitized.key];
                }
                const nextSafePins = safePins.filter((pin) => pin !== sanitized.key);
                await db.saveInventoryLayout(charId, { placements: nextPlacements, safePins: nextSafePins }).catch(() => { });
            }

            const invApi = getInventoryApi?.();
            if (sanitized.source === 'native' && invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }

            if (player && player.connected !== false) {
                const storedAfter = charId && db?.getInventoryLayout
                    ? await db.getInventoryLayout(charId).catch(() => ({ bonusWeightKg: 0 }))
                    : { bonusWeightKg: 0 };
                const remainingItems = items
                    .map((it) => {
                        if (GridEngine.itemInstanceKey(it) !== sanitized.key) return it;
                        const nextAmt = Math.max(0, Math.trunc(Number(it.amount ?? it.count ?? 0) || 0) - removedQty);
                        return nextAmt > 0 ? { ...it, amount: nextAmt, count: nextAmt } : null;
                    })
                    .filter(Boolean);
                emitWeightState(player, GridEngine.computeWeightSummary(remainingItems, config, storedAfter?.bonusWeightKg || 0));
            }

            return {
                ok: true,
                removed: removedQty,
                item: { ...sanitized, quantity: removedQty },
                message: `${removedQty}x ${sanitized.label} removido(s) da mochila.`,
            };
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[viccs-ui] removeItemForVault falhou player=#${player.id} key=${sanitized.key}: ${msg}`);
            return {
                ok: false,
                removed: 0,
                item: null,
                message: 'Não foi possível concluir a remoção do item na mochila. Tente novamente.',
            };
        }
    }

    async function giveItemForVault(player, itemEntry, quantity) {
        if (!player || player.connected === false) {
            return { ok: false, added: 0, message: 'Jogador desconectado.' };
        }
        if (!itemEntry || typeof itemEntry !== 'object') {
            return { ok: false, added: 0, message: 'Item inválido para retirada do cofre.' };
        }
        const rawQty = Number(quantity);
        if (!Number.isInteger(rawQty) || rawQty < 1) {
            return { ok: false, added: 0, message: 'Quantidade inválida para retirar do cofre.' };
        }
        const qty = rawQty;
        const source = itemEntry.source === 'native' ? 'native' : 'custom';
        const itemId = itemEntry.itemId ? String(itemEntry.itemId).trim() : null;
        const name = String(itemEntry.name || itemEntry.itemId || '').trim();
        if ((source === 'native' && !itemId && !name) || (source !== 'native' && !name)) {
            return { ok: false, added: 0, message: 'Item inválido para retirada do cofre.' };
        }

        const normalizedEntry = {
            source,
            itemId,
            name,
            variation: itemEntry.variation ? String(itemEntry.variation).trim() : '',
            metadata: sanitizeVaultMetadata(itemEntry.metadata),
            label: itemEntry.label ? String(itemEntry.label) : undefined,
            category: itemEntry.category ? String(itemEntry.category) : undefined,
            icon: itemEntry.icon ? String(itemEntry.icon) : undefined,
        };
        const enrichedEntry = enrichItemWithCatalog(normalizedEntry);
        const spec = GridEngine.resolveItemSpec(enrichedEntry, config);
        const label = String(enrichedEntry.label || spec.label || name || itemId || 'Item');

        const currentState = await buildPlayerGridState(player);
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const db = getDatabase?.();
        const stored = charId && db?.getInventoryLayout
            ? await db.getInventoryLayout(charId).catch(() => ({ bonusWeightKg: 0, bonusRows: 0 }))
            : { bonusWeightKg: 0, bonusRows: 0 };

        const weightBefore = GridEngine.computeWeightSummary(
            currentState?.items || [],
            config,
            stored?.bonusWeightKg || 0,
        );
        const addedWeight = (Number(spec.weightKg) || 0) * qty;
        if ((weightBefore.usedKg + addedWeight) > (weightBefore.maxKg + 0.001)) {
            const freeStr = weightBefore.freeKg.toFixed(1).replace('.', ',');
            return {
                ok: false,
                added: 0,
                message: `Mochila pesada demais: espaço de peso insuficiente para retirar (${freeStr} kg livres).`,
            };
        }

        const bounds = getGridBounds(stored?.bonusRows || 0);
        const cols = Number(currentState?.grid?.cols) || bounds.cols;
        const rows = Number(currentState?.grid?.rows) || bounds.rows;
        const existsInInv = (Array.isArray(currentState?.items) ? currentState.items : []).some((it) => {
            if (source === 'native' && it.source === 'native') {
                return String(it.itemId || '').toLowerCase() === String(itemId || name).toLowerCase()
                    && String(it.variation || '').toLowerCase() === String(normalizedEntry.variation || '').toLowerCase();
            }
            return source !== 'native'
                && it.source !== 'native'
                && String(it.name || '').toLowerCase() === name.toLowerCase();
        });
        if (!existsInInv) {
            const spot = GridEngine.findFirstFreeSpot(currentState?.placements || {}, cols, rows, spec, false);
            if (!spot) {
                return {
                    ok: false,
                    added: 0,
                    message: 'Mochila cheia: sem espaço livre na grade para retirar este item.',
                };
            }
        }

        try {
            const giveRes = await giveItemExact(player, normalizedEntry, qty);
            if (!giveRes?.ok) {
                return {
                    ok: false,
                    added: 0,
                    message: giveRes?.message || 'Mochila cheia ou sem espaço para receber este item.',
                };
            }
            const invApi = getInventoryApi?.();
            if (source === 'native' && invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }
            const addedQty = Math.trunc(Number(giveRes.added ?? qty) || qty);
            if (player && player.connected !== false) {
                const nextItems = [...(Array.isArray(currentState?.items) ? currentState.items : []), { ...enrichedEntry, amount: addedQty, count: addedQty }];
                emitWeightState(player, GridEngine.computeWeightSummary(nextItems, config, stored?.bonusWeightKg || 0));
            }
            return {
                ok: true,
                added: addedQty,
                message: `${addedQty}x ${label} adicionado(s) à mochila.`,
            };
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[viccs-ui] giveItemForVault falhou player=#${player.id} item=${name || itemId}: ${msg}`);
            const isUnknown = /item desconhecido|unknown item/i.test(msg);
            return {
                ok: false,
                added: 0,
                code: isUnknown ? 'UNKNOWN_ITEM' : 'INVENTORY_GIVE_ERROR',
                message: isUnknown
                    ? `Item não registrado no servidor: ${name || itemId}.`
                    : 'Não foi possível entregar o item na mochila. Tente novamente.',
            };
        }
    }

    async function emitVaultRefresh(player) {
        if (!player || player.connected === false) return null;
        return emitGridState(player);
    }

    function reloadConfig(overrideData = undefined) {
        let nextOverride = null;
        if (overrideData !== undefined) {
            nextOverride = overrideData && typeof overrideData === 'object' ? overrideData : null;
        } else if (typeof loadConfigOverride === 'function') {
            try {
                const loaded = loadConfigOverride();
                nextOverride = loaded && typeof loaded === 'object' ? loaded : null;
            } catch (error) {
                logger?.warn?.(`[viccs-ui] Fallback ao recarregar config de inventário: ${error instanceof Error ? error.message : String(error)}`);
                return { ok: false, error: error instanceof Error ? error.message : String(error) };
            }
        }
        config = deepMergeConfig({}, defaultConfig);
        if (nextOverride) {
            config = deepMergeConfig(config, nextOverride);
        }
        const bounds = getGridBounds(0);
        return { ok: true, config, bounds };
    }

    return Object.freeze({
        getConfig: () => config,
        getGridBounds,
        reloadConfig,
        registerExpanderItem,
        registerCollectibleItems,
        buildPlayerGridState,
        emitGridState,
        handleGridAction,
        handleItemUsed,
        dropItem,
        pickupWorldDrop,
        resolveRadialItem,
        useConsumableForRadial,
        purgeUnsafeItems,
        dropUnsafeItemsToGround,
        computeMobilityFromWeight,
        listItemsForVault,
        removeItemForVault,
        giveItemForVault,
        emitVaultRefresh,
    });
}

module.exports = {
    createInventoryGridService,
    deepMergeConfig,
    isBroomItem,
    isActiveBroomHolder,
    isStorageBroomHolder,
    isBroomRowEquipped,
    isSoulboundItem,
    buildBroomSummary,
    isWiggenweldItem,
    readPlayerHealthForPotion,
    mapWiggenweldError,
    computeMobilityFromWeight,
    DEFAULT_DROP_EXPIRE_MS,
    BROOM_STORAGE_HOLDER,
    BROOM_ACTIVE_HOLDER,
    WIGGENWELD_ITEM_ID,
    WIGGENWELD_HOLDER,
    WIGGENWELD_NAME,
};

