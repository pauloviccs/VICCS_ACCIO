// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Gringottes Character-Bound Vault Service
// Arquivo: server/gringottes-vault.js
// Frentes A (Conta & NPC) + B (Transferência Atômica 2 Fases) +
//         C (Capacidade & Expansão Cristais) + F (Exclusão)
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let _fallbackCatalogMap = null;
function getFallbackCatalogMap() {
    if (_fallbackCatalogMap) return _fallbackCatalogMap;
    const map = new Map();
    try {
        const candidates = [
            typeof __dirname === 'string' && __dirname
                ? path.resolve(__dirname, '../../viccs-items/config/catalog.default.json')
                : null,
            path.resolve(process.cwd(), 'server/resources/viccs-items/config/catalog.default.json'),
            path.resolve(process.cwd(), 'resources/viccs-items/config/catalog.default.json'),
        ].filter(Boolean);
        for (const filePath of candidates) {
            if (!fs.existsSync(filePath)) continue;
            const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
            const parsed = JSON.parse(raw);
            const items = Array.isArray(parsed?.items) ? parsed.items : [];
            for (const entry of items) {
                if (!entry || typeof entry !== 'object') continue;
                const id = String(entry.id || '').trim().toLowerCase();
                if (!id) continue;
                const meta = {
                    label: String(entry.label || entry.name || entry.id || '').trim() || null,
                    name: String(entry.name || entry.label || entry.id || '').trim() || null,
                    category: String(entry.category || '').trim() || null,
                    icon: String(entry.icon || entry.image || '').trim() || null,
                };
                map.set(id, meta);
                if (Array.isArray(entry.aliases)) {
                    for (const alias of entry.aliases) {
                        const a = String(alias || '').trim().toLowerCase();
                        if (a && !map.has(a)) map.set(a, meta);
                    }
                }
            }
            break;
        }
    } catch (_) {
        // Fallback silencioso: catálogo opcional quando rodado isolado.
    }
    _fallbackCatalogMap = map;
    return map;
}

function defaultResolveItemMeta(itemId, source = 'custom', viccsCore = null) {
    const rawId = String(itemId || '').trim();
    if (!rawId) return null;
    const stripped = rawId.replace(/^native:/i, '').trim();
    const candidates = source === 'native' || /^native:/i.test(rawId)
        ? [rawId, `native:${stripped}`, stripped]
        : [rawId, stripped];

    // 1. Tenta API viva de viccs-items via viccsCore.ecosystem ou Imports
    try {
        let itemsApi = viccsCore?.ecosystem?.getApi?.('viccs-items') || null;
        if (!itemsApi && typeof globalThis !== 'undefined' && typeof globalThis.Imports?.get === 'function') {
            try { itemsApi = globalThis.Imports.get('viccs-items'); } catch (_) { itemsApi = null; }
        }
        const getter = typeof itemsApi?.catalog?.get === 'function'
            ? (k) => itemsApi.catalog.get(k)
            : (typeof itemsApi?.catalog?.resolve === 'function' ? (k) => itemsApi.catalog.resolve(k) : null);
        if (getter) {
            for (const cand of candidates) {
                const entry = getter(cand);
                if (entry && typeof entry === 'object') {
                    const label = String(entry.label || entry.title || '').trim() || null;
                    const name = String(entry.name || entry.label || cand).trim() || null;
                    const category = String(entry.category || '').trim() || null;
                    const icon = String(entry.icon || entry.image || '').trim() || null;
                    if (label || category || icon) {
                        return { label, name, category, icon };
                    }
                }
            }
        }
    } catch (_) {}

    // 2. Fallback seguro: catalog.default.json em memória
    const fallbackMap = getFallbackCatalogMap();
    for (const cand of candidates) {
        const hit = fallbackMap.get(cand.toLowerCase());
        if (hit) return { ...hit };
    }
    return null;
}

function mergeDisplayMeta(item, metaObj, resolved) {
    const meta = (metaObj && typeof metaObj === 'object') ? metaObj : {};
    const rawId = String(item?.itemId || item?.name || '').trim();
    const pick = (...vals) => {
        for (const v of vals) {
            if (typeof v === 'string') {
                const s = v.trim();
                if (s) return s;
            }
        }
        return '';
    };
    const isRealLabel = (val) => {
        const s = typeof val === 'string' ? val.trim() : '';
        if (!s) return '';
        if (rawId && s.toLowerCase() === rawId.toLowerCase()) return '';
        return s;
    };
    const label = pick(
        isRealLabel(meta.label),
        isRealLabel(item?.label),
        resolved?.label,
        meta.label,
        item?.label,
        resolved?.name,
        rawId,
    );
    const name = pick(
        meta.name,
        item?.name,
        resolved?.name,
        resolved?.label,
        rawId,
    );
    const category = pick(meta.category, item?.category, resolved?.category);
    const icon = pick(meta.icon, item?.icon, resolved?.icon);
    return { label, name, category, icon };
}

const BROOM_ID_PATTERN = /^(?:native:)?(?:mount_)?broom[a-z0-9_]*$/i;
const DEFAULT_LEVEL_STEPS = Object.freeze([20, 40, 60]);
const DEFAULT_GRINGOTTES_CONFIG = Object.freeze({
    enabled: true,
    baseCapacity: 300,
    levelSteps: [20, 40, 60],
    levelStep1: 20,
    levelStep2: 40,
    levelStep3: 60,
    stepBonus: 100,
    expansion: {
      size: 100,
      priceCrystals: 0,
      maxPurchases: 0,
    },
    access: {
      escReadOnly: true,
      maxNpcDistanceCm: 500,
      npcId: 'ragnok_gringottes',
      npcName: 'Ragnok',
      npcModel: 'Ragnok',
      areaId: 'Sil_LondonDungeon_DungeonMap',
      position: { x: 7465.54, y: 11738.5, z: 186.48 },
      yaw: 78.33,
    },
    blockedItemCategories: ['quest'],
    blockedItemIds: ['galleons', 'native:galleons'],
    requireVaultKey: true,
});

const EXPANSION_SKU = 'gringottes_vault_expansion';
const VAULT_KEY_ITEM_ID = 'gringottes_vault_key';
const VAULT_KEY_LABEL = 'Chave do Cofre de Gringottes';
const VAULT_KEY_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/UI_T_Quest_KeyOfAdmittance.png';
const VAULT_KEY_REQUIRED_MSG = 'Você precisa estar com sua Chave do Cofre de Gringottes na mochila para movimentar o cofre.';

function toCharId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toNonNegInt(value, fallback = 0) {
    if (value === undefined || value === null || value === '' || typeof value === 'boolean') return fallback;
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return n < 0 ? 0 : n;
}

function toPosInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return 0;
    return n;
}

function sanitizeIdempotencyKey(raw, prefix, charId) {
    if (typeof raw === 'string' && raw.trim()) {
        return raw.trim().slice(0, 128);
    }
    const suffix = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : crypto.randomBytes(16).toString('hex');
    return `${prefix}:${charId}:${suffix}`.slice(0, 128);
}

function extractGringottesConfig(rootOrGringottes) {
    const raw = (rootOrGringottes && typeof rootOrGringottes === 'object')
        ? (rootOrGringottes.gringottes && typeof rootOrGringottes.gringottes === 'object'
            ? rootOrGringottes.gringottes
            : rootOrGringottes)
        : {};
    const exp = raw.expansion && typeof raw.expansion === 'object' ? raw.expansion : {};
    const acc = raw.access && typeof raw.access === 'object' ? raw.access : {};
    const pos = acc.position && typeof acc.position === 'object' ? acc.position : DEFAULT_GRINGOTTES_CONFIG.access.position;

    return {
        enabled: raw.enabled !== false,
        baseCapacity: toNonNegInt(raw.baseCapacity, DEFAULT_GRINGOTTES_CONFIG.baseCapacity),
        levelSteps: Array.isArray(raw.levelSteps) ? raw.levelSteps : undefined,
        levelStep1: raw.levelStep1,
        levelStep2: raw.levelStep2,
        levelStep3: raw.levelStep3,
        stepBonus: toNonNegInt(raw.stepBonus, DEFAULT_GRINGOTTES_CONFIG.stepBonus),
        expansion: {
            size: toNonNegInt(exp.size, DEFAULT_GRINGOTTES_CONFIG.expansion.size),
            priceCrystals: toNonNegInt(exp.priceCrystals, 0),
            maxPurchases: toNonNegInt(exp.maxPurchases, 0),
        },
        access: {
            escReadOnly: acc.escReadOnly !== false,
            maxNpcDistanceCm: Math.max(1, Number(acc.maxNpcDistanceCm ?? DEFAULT_GRINGOTTES_CONFIG.access.maxNpcDistanceCm) || 500),
            npcId: String(acc.npcId || DEFAULT_GRINGOTTES_CONFIG.access.npcId).trim(),
            npcName: String(acc.npcName || DEFAULT_GRINGOTTES_CONFIG.access.npcName).trim(),
            npcModel: String(acc.npcModel || DEFAULT_GRINGOTTES_CONFIG.access.npcModel).trim(),
            areaId: String(acc.areaId || DEFAULT_GRINGOTTES_CONFIG.access.areaId).trim(),
            position: {
                x: Number.isFinite(Number(pos.x)) ? Number(pos.x) : DEFAULT_GRINGOTTES_CONFIG.access.position.x,
                y: Number.isFinite(Number(pos.y)) ? Number(pos.y) : DEFAULT_GRINGOTTES_CONFIG.access.position.y,
                z: Number.isFinite(Number(pos.z)) ? Number(pos.z) : DEFAULT_GRINGOTTES_CONFIG.access.position.z,
            },
            yaw: Number.isFinite(Number(acc.yaw)) ? Number(acc.yaw) : DEFAULT_GRINGOTTES_CONFIG.access.yaw,
        },
        blockedItemCategories: Array.isArray(raw.blockedItemCategories)
            ? raw.blockedItemCategories.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
            : [...DEFAULT_GRINGOTTES_CONFIG.blockedItemCategories],
        blockedItemIds: Array.isArray(raw.blockedItemIds)
            ? raw.blockedItemIds.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean)
            : [...DEFAULT_GRINGOTTES_CONFIG.blockedItemIds],
        requireVaultKey: raw.requireVaultKey !== false,
    };
}

function normalizeStepsList(list) {
    const out = [];
    const seen = new Set();
    for (const raw of list) {
        const n = Math.floor(Number(raw));
        if (!Number.isFinite(n) || n <= 0 || seen.has(n)) continue;
        seen.add(n);
        out.push(n);
    }
    return out.sort((a, b) => a - b);
}

function resolveLevelSteps(gringottesCfg) {
    const hasIndividual = gringottesCfg.levelStep1 !== undefined
        || gringottesCfg.levelStep2 !== undefined
        || gringottesCfg.levelStep3 !== undefined;
    const arr = Array.isArray(gringottesCfg.levelSteps) ? normalizeStepsList(gringottesCfg.levelSteps) : [];

    if (!hasIndividual) {
        return arr.length ? arr : [...DEFAULT_LEVEL_STEPS];
    }

    const ind = normalizeStepsList([
        gringottesCfg.levelStep1 ?? arr[0] ?? DEFAULT_LEVEL_STEPS[0],
        gringottesCfg.levelStep2 ?? arr[1] ?? DEFAULT_LEVEL_STEPS[1],
        gringottesCfg.levelStep3 ?? arr[2] ?? DEFAULT_LEVEL_STEPS[2],
    ]);

    // Se o array foi customizado diretamente enquanto os campos individuais permanecem no default [20, 40, 60]
    const indMatchesDefault = ind.length === 3 && ind[0] === 20 && ind[1] === 40 && ind[2] === 60;
    const arrDiffersDefault = arr.length > 0 && !(arr.length === 3 && arr[0] === 20 && arr[1] === 40 && arr[2] === 60);
    if (indMatchesDefault && arrDiffersDefault) {
        return arr;
    }
    return ind.length ? ind : [...DEFAULT_LEVEL_STEPS];
}

function computeCapacity(level, expansionsPurchased, rootOrGringottesCfg) {
    const cfg = extractGringottesConfig(rootOrGringottesCfg);
    const safeLevel = Math.max(1, Math.floor(Number(level ?? 1) || 1));
    const safeExpansions = toNonNegInt(expansionsPurchased, 0);
    const levelSteps = resolveLevelSteps(cfg);
    const unlockedSteps = levelSteps.filter((step) => safeLevel >= step).length;
    const baseCapacity = Math.max(0, cfg.baseCapacity);
    const stepBonus = Math.max(0, cfg.stepBonus);
    const levelBonus = unlockedSteps * stepBonus;
    const expansionSize = Math.max(0, cfg.expansion.size);
    const expansionBonus = safeExpansions * expansionSize;
    const total = Math.max(0, baseCapacity + levelBonus + expansionBonus);
    const nextStep = levelSteps.find((step) => safeLevel < step) || null;

    return {
        total,
        baseCapacity,
        level: safeLevel,
        levelSteps,
        stepBonus,
        unlockedSteps,
        levelBonus,
        nextStep,
        expansionsPurchased: safeExpansions,
        expansionSize,
        expansionBonus,
    };
}

function buildWelcomeDialog(cfg) {
    const steps = resolveLevelSteps(cfg).join(', ');
    const expAvailable = cfg.expansion.priceCrystals > 0 && cfg.expansion.maxPurchases > 0;
    const expansionLine = expAvailable
        ? `Expansões extras podem ser adquiridas aqui por ${cfg.expansion.priceCrystals} Cristais (+${cfg.expansion.size} espaços, até ${cfg.expansion.maxPurchases} compras).`
        : 'Expansões extras com Cristais estarão disponíveis assim que o preço e o limite forem definidos pela direção.';
    return [
        `Bem-vindo ao guichê de ${cfg.access.npcName}, em Gringotts.`,
        `Seu cofre pessoal é vinculado a este personagem e começa com ${cfg.baseCapacity} espaços (1 pilha por espaço).`,
        `Ao alcançar os níveis ${steps}, você recebe automaticamente +${cfg.stepBonus} espaços por degrau.`,
        expansionLine,
        'Morte em combate não toca nos itens guardados. O cofre só é removido se o personagem for excluído.',
        'Este banco não oferece juros nem empréstimos.',
    ].join(' ');
}

function deriveItemKey(item) {
    if (!item || typeof item !== 'object') return '';
    if (typeof item.key === 'string' && item.key.trim()) return item.key.trim().slice(0, 191);
    if (typeof item.itemKey === 'string' && item.itemKey.trim()) return item.itemKey.trim().slice(0, 191);
    const source = String(item.source || 'custom').trim().toLowerCase() === 'native' ? 'native' : 'custom';
    const id = String(item.itemId || item.name || '').trim();
    const variation = String(item.variation || '').trim();
    if (!id) return '';
    if (source === 'native') {
        return `n:${id}:${variation}`.slice(0, 191);
    }
    const instanceId = item.metadata && typeof item.metadata === 'object'
        ? String(item.metadata.instanceId ?? '').trim()
        : '';
    if (instanceId) return `c:${id}:id:${instanceId}`.slice(0, 191);
    return `c:${id}:${variation}`.slice(0, 191);
}

function isBroomItem(item) {
    if (!item || typeof item !== 'object') return false;
    const kind = String(item.kind || '').trim().toLowerCase();
    if (kind === 'mount') return true;
    const holder = String(item.holder || '').trim().toLowerCase();
    if (holder === 'broomstorage' || holder === 'activebroom') return true;
    const itemId = String(item.itemId || '').trim().toLowerCase();
    const name = String(item.name || '').trim().toLowerCase();
    return BROOM_ID_PATTERN.test(itemId) || BROOM_ID_PATTERN.test(name);
}

function checkItemAllowed(item, safePins = [], rootOrGringottesCfg = {}) {
    const cfg = extractGringottesConfig(rootOrGringottesCfg);
    if (!item || typeof item !== 'object') {
        return { allowed: false, code: 'invalid_item', message: 'Item inválido.' };
    }
    const key = deriveItemKey(item);
    const itemId = String(item.itemId || item.name || '').trim().toLowerCase();
    const itemName = String(item.name || '').trim().toLowerCase();
    const category = String(item.category || item.metadata?.category || '').trim().toLowerCase();
    const blockedCats = new Set(cfg.blockedItemCategories);
    const blockedIds = new Set(cfg.blockedItemIds);

    // 0. Itens soulbound / Chave do Cofre
    if (
        item.soulbound === true
        || item.metadata?.soulbound === true
        || item.metadata?.vaultKey === true
        || itemId === VAULT_KEY_ITEM_ID
        || itemName === VAULT_KEY_ITEM_ID
    ) {
        return {
            allowed: false,
            code: 'blocked_soulbound',
            message: 'Itens vinculados ao personagem (como a Chave do Cofre) não podem ser guardados no cofre.',
        };
    }

    // 1. Itens de missão
    const QUEST_CATEGORIES = new Set(['quest', 'quests', 'missão', 'missões', 'missao', 'missoes']);
    if (
        blockedCats.has(category)
        || QUEST_CATEGORIES.has(category)
        || item.isQuest === true
        || item.quest === true
        || item.metadata?.quest === true
        || item.metadata?.isQuest === true
    ) {
        return {
            allowed: false,
            code: 'blocked_quest_item',
            message: 'Itens de missão não podem ser guardados no cofre de Gringotts.',
        };
    }

    // 2. Itens fixados no Compartimento Seguro
    const pinsSet = new Set(Array.isArray(safePins) ? safePins.map((p) => String(p || '').trim()) : []);
    if (item.isPinned === true || item.metadata?.safe === true || item.metadata?.isPinned === true || (key && pinsSet.has(key))) {
        return {
            allowed: false,
            code: 'blocked_safe_pinned',
            message: 'Itens fixados no Compartimento Seguro não podem ser guardados no cofre. Remova o pino primeiro.',
        };
    }

    // 3. Moedas físicas (galeons / native:galleons)
    if (
        blockedIds.has(itemId)
        || blockedIds.has(itemName)
        || blockedIds.has(`native:${itemId}`)
        || itemId === 'galleons'
        || itemId === 'native:galleons'
        || itemName === 'galleons'
        || itemName === 'native:galleons'
    ) {
        return {
            allowed: false,
            code: 'blocked_currency',
            message: 'Moedas físicas (Galeões) não podem ser guardadas em espaços de itens do cofre.',
        };
    }

    // 4. Vassoura equipada
    const holder = String(item.holder || '').trim().toLowerCase();
    if (isBroomItem(item) && (item.equipped === true || holder === 'activebroom')) {
        return {
            allowed: false,
            code: 'blocked_equipped_broom',
            message: 'Desequipe a vassoura antes de guardá-la no cofre de Gringotts.',
        };
    }

    return { allowed: true, code: 'ok', message: '' };
}

function readPlayerPosition(player) {
    if (!player || typeof player !== 'object') return null;
    let raw = null;
    if (typeof player.getPosition === 'function') {
        try { raw = player.getPosition(); } catch (_) { raw = null; }
    } else if (player.position && typeof player.position === 'object') {
        raw = player.position;
    } else if (player.pos && typeof player.pos === 'object') {
        raw = player.pos;
    }
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return { x, y, z };
}

function createGringottesVaultService({
    repo,
    getConfig = () => DEFAULT_GRINGOTTES_CONFIG,
    core = null,
    viccsCore = null,
    viccsUi = null,
    crystals = null,
    inventoryBridge = null,
    resolveItemMeta = null,
    notify = null,
    events = null,
    logger = null,
    getConnectedPlayers = null,
} = {}) {
    if (!repo) {
        throw new Error('createGringottesVaultService requer um repositório (repo).');
    }

    function lookupItemMeta(itemId, source) {
        if (typeof resolveItemMeta === 'function') {
            try {
                const custom = resolveItemMeta(itemId, source);
                if (custom && typeof custom === 'object') return custom;
            } catch (_) {}
        }
        return defaultResolveItemMeta(itemId, source, viccsCore);
    }

    function enrichVaultItem(row) {
        if (!row || typeof row !== 'object') return row;
        const baseMeta = (row.metadata && typeof row.metadata === 'object') ? row.metadata : {};
        const resolved = lookupItemMeta(row.itemId, row.source);
        const display = mergeDisplayMeta(row, baseMeta, resolved);
        const nextMeta = { ...baseMeta };
        if (display.label && (!nextMeta.label || String(nextMeta.label).trim().toLowerCase() === String(row.itemId || '').trim().toLowerCase())) {
            nextMeta.label = display.label;
        }
        if (display.name && !nextMeta.name) nextMeta.name = display.name;
        if (display.category && !nextMeta.category) nextMeta.category = display.category;
        if (display.icon && !nextMeta.icon) nextMeta.icon = display.icon;
        return {
            ...row,
            label: display.label || row.label || row.itemId,
            name: display.name || row.name || row.itemId,
            category: display.category || row.category || '',
            icon: display.icon || row.icon || '',
            metadata: nextMeta,
        };
    }

    const charLocks = new Map();
    const npcVaultSessions = new Map();
    const NPC_SESSION_TTL_MS = 15 * 60 * 1000;

    function recordNpcSession(player, activeChar, npcId) {
        const cid = toCharId(activeChar?.id);
        if (!cid) return;
        const pos = readPlayerPosition(player);
        const areaId = String(player?.areaId || player?.map || '').trim();
        npcVaultSessions.set(cid, {
            npcId: String(npcId || '').trim(),
            areaId,
            position: pos ? { x: pos.x, y: pos.y, z: pos.z } : null,
            expiresAt: Date.now() + NPC_SESSION_TTL_MS,
        });
    }

    function getActiveNpcSession(charId) {
        const cid = toCharId(charId);
        if (!cid) return null;
        const sess = npcVaultSessions.get(cid);
        if (!sess) return null;
        if (Date.now() > sess.expiresAt) {
            npcVaultSessions.delete(cid);
            return null;
        }
        return sess;
    }

    function closeNpcSession(playerOrCharId) {
        const cid = typeof playerOrCharId === 'number' || typeof playerOrCharId === 'string'
            ? toCharId(playerOrCharId)
            : toCharId(resolveActiveCharacter(playerOrCharId)?.id);
        if (cid) npcVaultSessions.delete(cid);
    }

    function resolveInventoryBridge() {
        if (typeof inventoryBridge === 'function') {
            try { return inventoryBridge() || null; } catch (_) { return null; }
        }
        if (inventoryBridge && typeof inventoryBridge === 'object') return inventoryBridge;
        return viccsUi?.inventoryGrid?.vaultBridge || viccsUi?.inventoryGrid || null;
    }

    async function callEmitVaultRefresh(bridge, player) {
        if (!bridge || typeof bridge.emitVaultRefresh !== 'function' || !player) return;
        try {
            await Promise.resolve(bridge.emitVaultRefresh(player));
        } catch (err) {
            logger?.warn?.(`[gringottes] Falha ao atualizar inventário pós-baú: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    async function inspectBackpackItem(bridge, player, activeChar, charId, requestedKey) {
        if (typeof bridge?.inspectItem === 'function') {
            const item = await Promise.resolve(bridge.inspectItem(player, requestedKey, activeChar));
            const safePins = typeof bridge.getSafePins === 'function'
                ? await Promise.resolve(bridge.getSafePins(player, charId)).catch(() => [])
                : [];
            return { item: item || null, safePins: Array.isArray(safePins) ? safePins : [] };
        }
        if (typeof bridge?.listItemsForVault === 'function') {
            const raw = await Promise.resolve(bridge.listItemsForVault(player, activeChar));
            const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : []);
            const safePins = Array.isArray(raw?.safePins)
                ? raw.safePins
                : (typeof bridge.getSafePins === 'function'
                    ? await Promise.resolve(bridge.getSafePins(player, charId)).catch(() => [])
                    : []);
            const reqLower = String(requestedKey || '').trim().toLowerCase();
            const item = list.find((it) => deriveItemKey(it) === requestedKey || String(it?.key || '') === requestedKey)
                || list.find((it) => String(it?.itemId || '').trim().toLowerCase() === reqLower || String(it?.name || '').trim().toLowerCase() === reqLower)
                || null;
            return { item, safePins: Array.isArray(safePins) ? safePins : [] };
        }
        return { item: null, safePins: [] };
    }

    function getCfg() {
        return extractGringottesConfig(getConfig());
    }

    async function withCharLock(characterId, fn) {
        const cid = toCharId(characterId);
        if (!cid) return fn();
        const prev = charLocks.get(cid) || Promise.resolve();
        let release;
        const next = new Promise((resolve) => { release = resolve; });
        const chained = prev.then(() => next);
        charLocks.set(cid, chained);
        await prev;
        try {
            return await fn();
        } finally {
            release();
            if (charLocks.get(cid) === chained) {
                charLocks.delete(cid);
            }
        }
    }

    function resolveActiveCharacter(player) {
        if (!player) return null;
        try {
            const active = core?.characters?.active?.(player);
            if (active && toCharId(active.id)) return active;
        } catch (_) {}
        return null;
    }

    async function resolvePlayerLevel(player, characterId, activeChar = null) {
        const cid = toCharId(characterId || activeChar?.id);
        if (cid && typeof viccsCore?.xp?.get === 'function') {
            try {
                const profile = await Promise.resolve(viccsCore.xp.get(cid));
                const lvl = Number(profile?.level);
                if (Number.isFinite(lvl) && lvl >= 1) return Math.floor(lvl);
            } catch (_) {}
        }
        const charLvl = Number(activeChar?.level ?? player?.level);
        if (Number.isFinite(charLvl) && charLvl >= 1) return Math.floor(charLvl);
        return 1;
    }

    function checkNpcDistance(player, cfg, opts = {}) {
        const maxDist = cfg.access.maxNpcDistanceCm;
        if (typeof opts.distanceOverride === 'number' && Number.isFinite(opts.distanceOverride)) {
            const d = Math.max(0, opts.distanceOverride);
            if (d > maxDist) {
                return {
                    ok: false,
                    distanceCm: Math.round(d),
                    maxDistanceCm: maxDist,
                    code: 'npc_too_far',
                    message: `Você precisa estar diante de ${cfg.access.npcName} no guichê de Gringotts (${Math.round(d)} cm; máximo ${maxDist} cm).`,
                };
            }
            return { ok: true, distanceCm: Math.round(d), maxDistanceCm: maxDist };
        }

        const checkAnchor = (anchorArea, anchorPos) => {
            const playerArea = String(player?.areaId || player?.map || '').trim();
            if (playerArea && anchorArea && playerArea.toLowerCase() !== anchorArea.toLowerCase()) {
                return {
                    ok: false,
                    distanceCm: null,
                    maxDistanceCm: maxDist,
                    code: 'wrong_area',
                    message: `Compareça a Gringotts (${anchorArea}) para movimentar seu cofre com ${cfg.access.npcName}.`,
                };
            }
            const pos = readPlayerPosition(player);
            if (!pos) {
                return {
                    ok: false,
                    distanceCm: null,
                    maxDistanceCm: maxDist,
                    code: 'position_unavailable',
                    message: `Não foi possível confirmar sua distância até ${cfg.access.npcName} em Gringotts.`,
                };
            }
            const dist = Math.hypot(pos.x - anchorPos.x, pos.y - anchorPos.y, pos.z - anchorPos.z);
            if (dist > maxDist) {
                return {
                    ok: false,
                    distanceCm: Math.round(dist),
                    maxDistanceCm: maxDist,
                    code: 'npc_too_far',
                    message: `Você precisa estar diante de ${cfg.access.npcName} no guichê de Gringotts (${Math.round(dist)} cm; máximo ${maxDist} cm).`,
                };
            }
            return { ok: true, distanceCm: Math.round(dist), maxDistanceCm: maxDist };
        };

        const fixedCheck = checkAnchor(cfg.access.areaId, cfg.access.position);
        if (fixedCheck.ok) return fixedCheck;

        // Sessão server-side criada exclusivamente por NPC vinculado no Builder (issueKeyForNpc/openVaultForNpc)
        const activeChar = resolveActiveCharacter(player);
        const sess = getActiveNpcSession(activeChar?.id);
        if (sess && sess.position) {
            const sessCheck = checkAnchor(sess.areaId, sess.position);
            if (sessCheck.ok) return sessCheck;
            npcVaultSessions.delete(toCharId(activeChar?.id));
            return sessCheck;
        }
        return fixedCheck;
    }

    function sendNotify(player, title, description, tone = 'info') {
        if (typeof notify === 'function' && player) {
            try {
                notify(player, { title, description, tone, duration: 4500 });
            } catch (_) {}
        }
    }

    function emitToPlayer(player, eventName, payload) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return;
        try {
            player.emit(eventName, JSON.stringify(payload));
        } catch (_) {}
    }

    async function reconcileSingleOp(charId, op, player = null) {
        if (!op || op.status !== 'pending') return op;
        const payload = op.payload && typeof op.payload === 'object' ? op.payload : {};

        if (op.opType === 'deposit') {
            if (payload.step === 'removed_from_bag') {
                // Item já foi removido da mochila antes da queda: conclui entrada no cofre para evitar perda/dupe.
                await repo.upsertItemAdd({
                    characterId: charId,
                    itemKey: payload.itemKey,
                    source: payload.source || 'custom',
                    itemId: payload.itemId || '',
                    variation: payload.variation || '',
                    quantity: Math.max(1, Math.trunc(Number(payload.quantity) || 1)),
                    metadata: payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {},
                });
                return repo.updateOpStatus(op.idempotencyKey, {
                    status: 'committed',
                    payload: {
                        ...payload,
                        reconciled: true,
                        message: 'Depósito anterior concluído na reconciliação do cofre.',
                    },
                    errorCode: null,
                });
            }
            return repo.updateOpStatus(op.idempotencyKey, {
                status: 'rolled_back',
                payload: {
                    ...payload,
                    reconciled: true,
                    message: 'Depósito interrompido antes da retirada da mochila.',
                },
                errorCode: 'interrupted_before_remove',
            });
        }

        if (op.opType === 'withdraw') {
            if (payload.step === 'debited_from_vault') {
                // Item já saiu do cofre antes da confirmação da mochila: devolve com segurança ao cofre.
                await repo.upsertItemAdd({
                    characterId: charId,
                    itemKey: payload.itemKey,
                    source: payload.source || 'custom',
                    itemId: payload.itemId || '',
                    variation: payload.variation || '',
                    quantity: Math.max(1, Math.trunc(Number(payload.quantity) || 1)),
                    metadata: payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {},
                    slotIndex: Number.isInteger(payload.slotIndex) ? payload.slotIndex : null,
                });
                return repo.updateOpStatus(op.idempotencyKey, {
                    status: 'rolled_back',
                    payload: {
                        ...payload,
                        reconciled: true,
                        message: 'Saque interrompido; o item foi devolvido ao cofre de Gringotts.',
                    },
                    errorCode: 'interrupted_returned_to_vault',
                });
            }
            return repo.updateOpStatus(op.idempotencyKey, {
                status: 'rolled_back',
                payload: {
                    ...payload,
                    reconciled: true,
                    message: 'Saque interrompido antes da movimentação.',
                },
                errorCode: 'interrupted_before_debit',
            });
        }

        if (op.opType === 'expansion') {
            if (payload.crystalsSpent === true || payload.step === 'crystals_spent') {
                const account = await repo.getAccount(charId);
                if (account) {
                    await repo.incrementExpansionsPurchased(charId, 1);
                    return repo.updateOpStatus(op.idempotencyKey, {
                        status: 'committed',
                        payload: {
                            ...payload,
                            reconciled: true,
                            message: 'Expansão anterior aplicada na reconciliação do cofre.',
                        },
                        errorCode: null,
                    });
                }
                return repo.updateOpStatus(op.idempotencyKey, {
                    status: 'needs_reconcile',
                    errorCode: 'account_missing_after_spend',
                });
            }
            return repo.updateOpStatus(op.idempotencyKey, {
                status: 'rolled_back',
                payload: {
                    ...payload,
                    reconciled: true,
                    message: 'Expansão interrompida antes da cobrança.',
                },
                errorCode: 'interrupted_before_spend',
            });
        }

        return op;
    }

    async function reconcilePendingOps(characterId, player = null) {
        const cid = toCharId(characterId);
        if (!cid) return [];
        const pending = await repo.listPendingOps(cid);
        if (!pending.length) return [];
        const results = [];
        for (const op of pending) {
            try {
                const updated = await reconcileSingleOp(cid, op, player);
                if (updated) results.push(updated);
            } catch (err) {
                logger?.error?.(`[gringottes] Falha ao reconciliar op '${op.idempotencyKey}' char=#${cid}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return results;
    }

    async function loadBackpackItemsForVault(bridge, player, activeChar) {
        if (!bridge || typeof bridge.listItemsForVault !== 'function' || !player) return [];
        try {
            const raw = await Promise.resolve(bridge.listItemsForVault(player, activeChar));
            const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : []);
            return list.filter((it) => it && typeof it === 'object');
        } catch (err) {
            logger?.warn?.(`[gringottes] Falha ao listar mochila para cofre: ${err instanceof Error ? err.message : String(err)}`);
            return [];
        }
    }

    async function findValidVaultKey(bridge, player, activeChar, charId) {
        const targetCharId = toCharId(charId);
        if (!targetCharId || !bridge || typeof bridge.listItemsForVault !== 'function' || !player) {
            return null;
        }
        const list = await loadBackpackItemsForVault(bridge, player, activeChar);
        for (const it of list) {
            const itemId = String(it?.itemId || '').trim().toLowerCase();
            const itemName = String(it?.name || '').trim().toLowerCase();
            if (itemId !== VAULT_KEY_ITEM_ID && itemName !== VAULT_KEY_ITEM_ID) continue;
            const qty = toNonNegInt(it?.quantity ?? it?.amount ?? it?.count, 0);
            if (qty < 1) continue;
            const ownerId = toCharId(it?.ownerCharacterId ?? it?.metadata?.ownerCharacterId);
            if (ownerId === targetCharId) {
                return it;
            }
        }
        return null;
    }

    async function buildStateForChar(player, activeChar, opts = {}) {
        const cfg = getCfg();
        const charId = toCharId(activeChar?.id);
        const level = await resolvePlayerLevel(player, charId, activeChar);
        const account = charId ? await repo.getAccount(charId) : null;
        const opened = Boolean(account);
        const items = opened ? (await repo.listItems(charId)).map(enrichVaultItem) : [];
        const cap = computeCapacity(level, opened ? account.expansionsPurchased : 0, cfg);
        const fromNpc = opts.fromNpc === true;
        const distCheck = checkNpcDistance(player, cfg, opts);
        const nearNpc = fromNpc || distCheck.ok;
        const requestedReadOnly = opts.readOnly === true;
        const readOnly = requestedReadOnly || !nearNpc || !opened || !cfg.enabled;
        const bridge = resolveInventoryBridge();
        const validKey = await findValidVaultKey(bridge, player, activeChar, charId);
        const backpackItems = (opened && !requestedReadOnly && nearNpc)
            ? await loadBackpackItemsForVault(bridge, player, activeChar)
            : [];

        return {
            enabled: cfg.enabled,
            opened,
            hasKey: Boolean(validKey),
            keyRequired: cfg.requireVaultKey !== false,
            characterId: charId,
            characterName: String(activeChar?.name || player?.nickname || 'Bruxo(a)'),
            readOnly,
            escReadOnly: cfg.access.escReadOnly,
            nearNpc,
            npcDistanceCm: distCheck.distanceCm,
            maxNpcDistanceCm: distCheck.maxDistanceCm,
            npcId: cfg.access.npcId,
            npcName: cfg.access.npcName,
            areaId: cfg.access.areaId,
            used: items.length,
            total: cap.total,
            baseCapacity: cap.baseCapacity,
            level: cap.level,
            levelSteps: cap.levelSteps,
            stepBonus: cap.stepBonus,
            unlockedSteps: cap.unlockedSteps,
            levelBonus: cap.levelBonus,
            nextStep: cap.nextStep,
            expansionsPurchased: cap.expansionsPurchased,
            expansionSize: cap.expansionSize,
            expansionBonus: cap.expansionBonus,
            priceCrystals: cfg.expansion.priceCrystals,
            maxPurchases: cfg.expansion.maxPurchases,
            expansionAvailable: Boolean(
                cfg.expansion.priceCrystals > 0
                && cfg.expansion.maxPurchases > 0
                && cap.expansionsPurchased < cfg.expansion.maxPurchases
            ),
            items,
            backpackItems,
            blockedItemCategories: [...cfg.blockedItemCategories],
            blockedItemIds: [...cfg.blockedItemIds],
            account: opened ? account : null,
            dialog: buildWelcomeDialog(cfg),
        };
    }

    async function getState(player, opts = {}) {
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return {
                ok: false,
                code: 'no_character',
                message: 'Selecione um personagem para consultar o cofre de Gringotts.',
            };
        }
        const charId = toCharId(activeChar.id);
        await withCharLock(charId, () => reconcilePendingOps(charId, player));
        const state = await buildStateForChar(player, activeChar, opts);
        return { ok: true, state };
    }

    async function buildBookSummary(player) {
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) return null;
        const charId = toCharId(activeChar.id);
        const cfg = getCfg();
        const level = await resolvePlayerLevel(player, charId, activeChar);
        const account = await repo.getAccount(charId);
        const opened = Boolean(account);
        const used = opened ? await repo.countItems(charId) : 0;
        const cap = computeCapacity(level, opened ? account.expansionsPurchased : 0, cfg);
        return {
            opened,
            used,
            total: cap.total,
            baseCapacity: cap.baseCapacity,
            levelBonus: cap.levelBonus,
            unlockedSteps: cap.unlockedSteps,
            expansionsPurchased: cap.expansionsPurchased,
            expansionSize: cap.expansionSize,
            priceCrystals: cfg.expansion.priceCrystals,
            maxPurchases: cfg.expansion.maxPurchases,
            levelSteps: cap.levelSteps,
            npcName: cfg.access.npcName,
        };
    }

    async function openAccount(player, opts = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para abrir seu cofre em Gringotts.' };
        }
        const charId = toCharId(activeChar.id);
        const dist = checkNpcDistance(player, cfg, opts);
        if (!dist.ok) {
            return { ok: false, code: dist.code, message: dist.message };
        }
        const requestedNpcId = opts.npcId ? String(opts.npcId).trim() : cfg.access.npcId;
        if (requestedNpcId && cfg.access.npcId && requestedNpcId !== cfg.access.npcId) {
            return {
                ok: false,
                code: 'invalid_npc',
                message: `Procure ${cfg.access.npcName} no guichê de Gringotts para abrir seu cofre.`,
            };
        }

        return withCharLock(charId, async () => {
            await reconcilePendingOps(charId, player);
            const { created } = await repo.openAccountIdempotent(charId, requestedNpcId || cfg.access.npcId);
            const state = await buildStateForChar(player, activeChar, opts);
            const dialog = buildWelcomeDialog(cfg);
            const message = created
                ? `Cofre pessoal aberto em Gringotts (${state.total} espaços iniciais).`
                : `Seu cofre de Gringotts já está aberto (${state.used} / ${state.total} espaços usados).`;
            if (created) {
                try {
                    events?.emit?.('viccs:gringottes:accountOpened', {
                        characterId: charId,
                        npcId: requestedNpcId || cfg.access.npcId,
                        capacity: state.total,
                    });
                } catch (_) {}
                sendNotify(player, 'Gringotts', message, 'success');
            }
            return {
                ok: true,
                created,
                alreadyOpen: !created,
                dialog,
                message,
                state,
            };
        });
    }

    async function issueKeyForNpc(player, opts = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para retirar sua chave do cofre.' };
        }
        const fromNpc = opts.fromNpc === true;
        if (fromNpc) {
            recordNpcSession(player, activeChar, opts.npcId || cfg.access.npcId);
        } else {
            const dist = checkNpcDistance(player, cfg, opts);
            if (!dist.ok) {
                return { ok: false, code: dist.code, message: dist.message };
            }
        }
        const charId = toCharId(activeChar.id);
        const npcId = opts.npcId ? String(opts.npcId).trim() : cfg.access.npcId;

        return withCharLock(charId, async () => {
            await reconcilePendingOps(charId, player);
            const { created } = await repo.openAccountIdempotent(charId, npcId || cfg.access.npcId);
            const bridge = resolveInventoryBridge();
            if (!bridge || typeof bridge.giveItemForVault !== 'function') {
                return {
                    ok: false,
                    code: 'inventory_bridge_unavailable',
                    message: 'A ponte de inventário de Gringotts não está disponível neste servidor.',
                };
            }

            const existingKey = await findValidVaultKey(bridge, player, activeChar, charId);
            let keyIssued = false;
            let message;

            if (existingKey) {
                message = 'Você já possui sua Chave do Cofre de Gringottes na mochila.';
                sendNotify(player, 'Gringotts', message, 'info');
            } else {
                const giveRes = await Promise.resolve(bridge.giveItemForVault(player, {
                    source: 'custom',
                    itemId: VAULT_KEY_ITEM_ID,
                    name: VAULT_KEY_ITEM_ID,
                    label: VAULT_KEY_LABEL,
                    category: 'Missão & Cartas',
                    icon: VAULT_KEY_ICON,
                    metadata: {
                        soulbound: true,
                        nonDroppable: true,
                        nonDeletable: true,
                        nonTradable: true,
                        nonSellable: true,
                        ownerCharacterId: charId,
                        vaultKey: true,
                        label: VAULT_KEY_LABEL,
                    },
                }, 1));
                if (!giveRes?.ok) {
                    const errMsg = giveRes?.message || 'Não foi possível entregar sua Chave do Cofre de Gringottes. Libere espaço na mochila e tente novamente.';
                    sendNotify(player, 'Gringotts', errMsg, 'warning');
                    return {
                        ok: false,
                        code: giveRes?.code || 'inventory_give_failed',
                        notified: true,
                        message: errMsg,
                    };
                }
                keyIssued = true;
                message = created
                    ? 'Cofre aberto em Gringotts! Sua Chave do Cofre foi entregue na mochila.'
                    : 'Sua Chave do Cofre de Gringottes foi entregue na mochila.';
                await callEmitVaultRefresh(bridge, player);
                sendNotify(player, 'Gringotts', message, 'success');
            }

            const state = await buildStateForChar(player, activeChar, { ...opts, readOnly: false, fromNpc });
            if (fromNpc) {
                recordNpcSession(player, activeChar, npcId || cfg.access.npcId);
            }
            if (created) {
                try {
                    events?.emit?.('viccs:gringottes:accountOpened', {
                        characterId: charId,
                        npcId: npcId || cfg.access.npcId,
                        capacity: state.total,
                    });
                } catch (_) {}
            }
            if (opts.openAfter !== false && state.opened && state.hasKey) {
                emitToPlayer(player, 'viccs:gringottes:open', { ok: true, state });
            }
            return {
                ok: true,
                created,
                keyIssued,
                notified: true,
                state,
                message,
            };
        });
    }

    async function openVaultForNpc(player, opts = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para acessar seu cofre.' };
        }
        const fromNpc = opts.fromNpc === true;
        if (fromNpc) {
            recordNpcSession(player, activeChar, opts.npcId || cfg.access.npcId);
        } else {
            const dist = checkNpcDistance(player, cfg, opts);
            if (!dist.ok) {
                return { ok: false, code: dist.code, message: dist.message };
            }
        }
        const res = await getState(player, { ...opts, readOnly: false, fromNpc });
        if (!res.ok) return res;
        const state = res.state;

        if (!state.opened) {
            const message = 'Você ainda não possui um cofre aberto nem uma Chave do Cofre. Fale com o banqueiro de Gringottes para emitir sua chave.';
            sendNotify(player, 'Gringotts', message, 'warning');
            logger?.info?.(`[gringottes-diag] openVaultForNpc denied_no_account char=#${state.characterId || 0} hasKey=${Boolean(state.hasKey)} nearNpc=${Boolean(state.nearNpc)}`);
            return {
                ok: false,
                code: 'vault_key_required',
                opened: false,
                notified: true,
                message,
                state,
            };
        }

        if (cfg.requireVaultKey !== false && !state.hasKey) {
            sendNotify(player, 'Gringotts', VAULT_KEY_REQUIRED_MSG, 'warning');
            logger?.info?.(`[gringottes-diag] openVaultForNpc denied_no_key char=#${state.characterId || 0} opened=true hasKey=false nearNpc=${Boolean(state.nearNpc)} backpackCount=${state.backpackItems.length}`);
            return {
                ok: false,
                code: 'vault_key_required',
                notified: true,
                message: VAULT_KEY_REQUIRED_MSG,
                state,
            };
        }

        logger?.info?.(`[gringottes-diag] openVaultForNpc ok char=#${state.characterId || 0} opened=true hasKey=${Boolean(state.hasKey)} nearNpc=${Boolean(state.nearNpc)} backpackCount=${state.backpackItems.length} vaultCount=${state.items.length}`);
        emitToPlayer(player, 'viccs:gringottes:open', { ok: true, state });
        return { ok: true, notified: false, state };
    }

    async function deposit(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para depositar itens.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return {
                ok: false,
                code: 'esc_read_only',
                message: `Consulta pelo ESC é somente leitura. Fale com ${cfg.access.npcName} em Gringotts para depositar itens.`,
            };
        }
        if (params.fromNpc !== true) {
            const dist = checkNpcDistance(player, cfg, params);
            if (!dist.ok) {
                return { ok: false, code: dist.code, message: dist.message };
            }
        }

        const charId = toCharId(activeChar.id);
        const requestedKey = String(params.key || params.itemKey || '').trim();
        const reqQty = toPosInt(params.quantity);
        if (!requestedKey) {
            return { ok: false, code: 'invalid_item_key', message: 'Item inválido para depósito.' };
        }
        if (reqQty <= 0) {
            return { ok: false, code: 'invalid_quantity', message: 'Informe uma quantidade inteira maior que zero.' };
        }
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'dep', charId);

        return withCharLock(charId, async () => {
            const existingOp = await repo.getOp(idempotencyKey);
            if (existingOp) {
                if (existingOp.characterId !== charId) {
                    return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de operação inválida para este personagem.' };
                }
                if (existingOp.status === 'pending') {
                    const reconciled = await reconcileSingleOp(charId, existingOp, player);
                    const state = await buildStateForChar(player, activeChar, params);
                    return reconciled?.status === 'committed'
                        ? { ok: true, idempotent: true, opType: 'deposit', ...reconciled.payload, state }
                        : { ok: false, idempotent: true, code: reconciled?.errorCode || 'op_rolled_back', message: reconciled?.payload?.message || 'Depósito anterior não pôde ser concluído.', state };
                }
                const state = await buildStateForChar(player, activeChar, params);
                if (existingOp.status === 'committed') {
                    return { ok: true, idempotent: true, opType: 'deposit', ...existingOp.payload, state };
                }
                return {
                    ok: false,
                    idempotent: true,
                    code: existingOp.errorCode || 'op_rolled_back',
                    message: existingOp.payload?.message || 'Depósito anterior foi recusado ou estornado.',
                    state,
                };
            }

            const account = await repo.getAccount(charId);
            if (!account) {
                return {
                    ok: false,
                    code: 'account_not_open',
                    message: `Você ainda não possui um cofre aberto. Fale com ${cfg.access.npcName} em Gringotts primeiro.`,
                };
            }

            const bridge = resolveInventoryBridge();
            if (!bridge || (typeof bridge.inspectItem !== 'function' && typeof bridge.listItemsForVault !== 'function') || typeof bridge.removeItemForVault !== 'function') {
                return {
                    ok: false,
                    code: 'inventory_bridge_unavailable',
                    message: 'A ponte de inventário de Gringotts não está disponível neste servidor.',
                };
            }

            if (cfg.requireVaultKey !== false) {
                const validKey = await findValidVaultKey(bridge, player, activeChar, charId);
                if (!validKey) {
                    return { ok: false, code: 'vault_key_required', message: VAULT_KEY_REQUIRED_MSG };
                }
            }

            const { item, safePins } = await inspectBackpackItem(bridge, player, activeChar, charId, requestedKey);
            if (!item) {
                return { ok: false, code: 'item_not_found', message: 'Item não encontrado na sua mochila.' };
            }
            const allowCheck = checkItemAllowed(item, safePins, cfg);
            if (!allowCheck.allowed) {
                return { ok: false, code: allowCheck.code, message: allowCheck.message };
            }

            const availableQty = toNonNegInt(item.quantity ?? item.amount ?? item.count, 0);
            if (availableQty < reqQty) {
                return { ok: false, code: 'insufficient_item', message: 'Quantidade insuficiente na mochila.' };
            }

            const itemKey = deriveItemKey(item) || requestedKey;
            const source = String(item.source || 'custom').trim().toLowerCase() === 'native' ? 'native' : 'custom';
            const itemId = String(item.itemId || item.name || '').trim();
            const variation = String(item.variation || '').trim();
            const rawMeta = item.metadata && typeof item.metadata === 'object' ? item.metadata : {};
            const resolvedMeta = lookupItemMeta(itemId, source);
            const displaySnap = mergeDisplayMeta({ ...item, itemId }, rawMeta, resolvedMeta);
            const metadata = { ...rawMeta };
            if (displaySnap.label && (!metadata.label || String(metadata.label).trim().toLowerCase() === itemId.toLowerCase())) {
                metadata.label = displaySnap.label;
            }
            if (displaySnap.name && !metadata.name) metadata.name = displaySnap.name;
            if (displaySnap.category && !metadata.category) metadata.category = displaySnap.category;
            if (displaySnap.icon && !metadata.icon) metadata.icon = displaySnap.icon;

            const level = await resolvePlayerLevel(player, charId, activeChar);
            const cap = computeCapacity(level, account.expansionsPurchased, cfg);
            const existingVaultItem = await repo.getItem(charId, itemKey);
            const used = await repo.countItems(charId);
            if (!existingVaultItem && used >= cap.total) {
                return {
                    ok: false,
                    code: 'vault_full',
                    message: `Cofre cheio (${used} / ${cap.total} espaços).`,
                };
            }

            // Fase 1: gravar intenção pendente
            const intentPayload = {
                itemKey,
                source,
                itemId,
                variation,
                quantity: reqQty,
                metadata,
                step: 'intent',
            };
            const { inserted } = await repo.createOpIntent({
                idempotencyKey,
                characterId: charId,
                opType: 'deposit',
                status: 'pending',
                payload: intentPayload,
            });
            if (!inserted) {
                const state = await buildStateForChar(player, activeChar, params);
                return { ok: false, code: 'duplicate_in_flight', message: 'Operação já em andamento; tente novamente em instantes.', state };
            }

            // Fase 2a: remover da mochila (contrato 3 args: player, itemOrKey, quantity)
            let remRes;
            try {
                remRes = await Promise.resolve(bridge.removeItemForVault(player, {
                    key: itemKey,
                    requestedKey,
                    source,
                    itemId,
                    name: item.name || itemId,
                    variation,
                    metadata,
                    idempotencyKey,
                    activeChar,
                }, reqQty));
            } catch (err) {
                remRes = { ok: false, code: 'inventory_remove_error', message: err instanceof Error ? err.message : 'Falha ao retirar item da mochila.' };
            }
            if (!remRes?.ok) {
                const msg = remRes?.message || 'Não foi possível retirar o item da mochila.';
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: remRes?.code || 'inventory_remove_failed',
                    payload: { ...intentPayload, message: msg },
                });
                return { ok: false, code: remRes?.code || 'inventory_remove_failed', message: msg };
            }

            await repo.updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: { ...intentPayload, step: 'removed_from_bag' },
            });

            // Fase 2b: adicionar ao cofre
            try {
                await repo.upsertItemAdd({
                    characterId: charId,
                    itemKey,
                    source,
                    itemId,
                    variation,
                    quantity: reqQty,
                    metadata,
                });
            } catch (err) {
                logger?.error?.(`[gringottes] Falha SQL no depósito char=#${charId} key=${itemKey}: ${err instanceof Error ? err.message : String(err)}`);
                let refundOk = false;
                if (typeof bridge.giveItemForVault === 'function') {
                    try {
                        const refund = await Promise.resolve(bridge.giveItemForVault(player, {
                            key: itemKey,
                            source,
                            itemId,
                            name: item.name || itemId,
                            label: item.label,
                            category: item.category,
                            icon: item.icon,
                            variation,
                            metadata,
                            idempotencyKey: `${idempotencyKey}:refund`,
                            activeChar,
                        }, reqQty));
                        refundOk = Boolean(refund?.ok);
                    } catch (_) {
                        refundOk = false;
                    }
                }
                const msg = refundOk
                    ? 'Erro ao gravar no cofre; o item foi devolvido à sua mochila.'
                    : 'Erro ao gravar no cofre; operação marcada para reconciliação automática.';
                await repo.updateOpStatus(idempotencyKey, {
                    status: refundOk ? 'rolled_back' : 'pending',
                    errorCode: 'vault_write_failed',
                    payload: { ...intentPayload, step: 'removed_from_bag', message: msg, refundOk },
                });
                return { ok: false, code: 'vault_write_failed', message: msg };
            }

            const state = await buildStateForChar(player, activeChar, params);
            const msg = `Guardado no cofre: ${reqQty}x ${itemId || itemKey} (${state.used} / ${state.total} espaços).`;
            await repo.updateOpStatus(idempotencyKey, {
                status: 'committed',
                errorCode: null,
                payload: {
                    itemKey,
                    source,
                    itemId,
                    variation,
                    quantity: reqQty,
                    used: state.used,
                    total: state.total,
                    message: msg,
                },
            });

            await callEmitVaultRefresh(bridge, player);

            return {
                ok: true,
                idempotent: false,
                opType: 'deposit',
                itemKey,
                quantity: reqQty,
                message: msg,
                state,
            };
        });
    }

    async function withdraw(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para retirar itens.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return {
                ok: false,
                code: 'esc_read_only',
                message: `Consulta pelo ESC é somente leitura. Fale com ${cfg.access.npcName} em Gringotts para retirar itens.`,
            };
        }
        if (params.fromNpc !== true) {
            const dist = checkNpcDistance(player, cfg, params);
            if (!dist.ok) {
                return { ok: false, code: dist.code, message: dist.message };
            }
        }

        const charId = toCharId(activeChar.id);
        const itemKey = String(params.itemKey || params.key || '').trim();
        const reqQty = toPosInt(params.quantity);
        if (!itemKey) {
            return { ok: false, code: 'invalid_item_key', message: 'Item inválido para saque.' };
        }
        if (reqQty <= 0) {
            return { ok: false, code: 'invalid_quantity', message: 'Informe uma quantidade inteira maior que zero.' };
        }
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'wdr', charId);

        return withCharLock(charId, async () => {
            const existingOp = await repo.getOp(idempotencyKey);
            if (existingOp) {
                if (existingOp.characterId !== charId) {
                    return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de operação inválida para este personagem.' };
                }
                if (existingOp.status === 'pending') {
                    const reconciled = await reconcileSingleOp(charId, existingOp, player);
                    const state = await buildStateForChar(player, activeChar, params);
                    return reconciled?.status === 'committed'
                        ? { ok: true, idempotent: true, opType: 'withdraw', ...reconciled.payload, state }
                        : { ok: false, idempotent: true, code: reconciled?.errorCode || 'op_rolled_back', message: reconciled?.payload?.message || 'Saque anterior não pôde ser concluído.', state };
                }
                const state = await buildStateForChar(player, activeChar, params);
                if (existingOp.status === 'committed') {
                    return { ok: true, idempotent: true, opType: 'withdraw', ...existingOp.payload, state };
                }
                return {
                    ok: false,
                    idempotent: true,
                    code: existingOp.errorCode || 'op_rolled_back',
                    message: existingOp.payload?.message || 'Saque anterior foi recusado ou estornado.',
                    state,
                };
            }

            const account = await repo.getAccount(charId);
            if (!account) {
                return {
                    ok: false,
                    code: 'account_not_open',
                    message: `Você ainda não possui um cofre aberto. Fale com ${cfg.access.npcName} em Gringotts primeiro.`,
                };
            }

            const bridge = resolveInventoryBridge();
            if (!bridge || typeof bridge.giveItemForVault !== 'function') {
                return {
                    ok: false,
                    code: 'inventory_bridge_unavailable',
                    message: 'A ponte de inventário de Gringotts não está disponível neste servidor.',
                };
            }

            if (cfg.requireVaultKey !== false) {
                const validKey = await findValidVaultKey(bridge, player, activeChar, charId);
                if (!validKey) {
                    return { ok: false, code: 'vault_key_required', message: VAULT_KEY_REQUIRED_MSG };
                }
            }

            const vaultItem = await repo.getItem(charId, itemKey);
            if (!vaultItem || vaultItem.quantity < reqQty) {
                return { ok: false, code: 'insufficient_vault_quantity', message: 'Quantidade insuficiente no cofre.' };
            }

            const intentPayload = {
                itemKey: vaultItem.itemKey,
                source: vaultItem.source,
                itemId: vaultItem.itemId,
                variation: vaultItem.variation,
                quantity: reqQty,
                metadata: vaultItem.metadata,
                slotIndex: vaultItem.slotIndex,
                step: 'intent',
            };
            const { inserted } = await repo.createOpIntent({
                idempotencyKey,
                characterId: charId,
                opType: 'withdraw',
                status: 'pending',
                payload: intentPayload,
            });
            if (!inserted) {
                const state = await buildStateForChar(player, activeChar, params);
                return { ok: false, code: 'duplicate_in_flight', message: 'Operação já em andamento; tente novamente em instantes.', state };
            }

            // Fase 2a: debitar do cofre com WHERE quantity >= ?
            const debitRes = await repo.debitItemQuantity(charId, vaultItem.itemKey, reqQty);
            if (!debitRes.ok) {
                const msg = 'Quantidade insuficiente no cofre.';
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: 'insufficient_vault_quantity',
                    payload: { ...intentPayload, message: msg },
                });
                return { ok: false, code: 'insufficient_vault_quantity', message: msg };
            }

            await repo.updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: { ...intentPayload, step: 'debited_from_vault' },
            });

            // Fase 2b: entregar na mochila (contrato 3 args: player, itemEntry, quantity)
            let giveRes;
            try {
                giveRes = await Promise.resolve(bridge.giveItemForVault(player, {
                    key: vaultItem.itemKey,
                    source: vaultItem.source,
                    itemId: vaultItem.itemId,
                    name: vaultItem.metadata?.name || vaultItem.itemId,
                    variation: vaultItem.variation,
                    metadata: vaultItem.metadata,
                    idempotencyKey,
                    activeChar,
                }, reqQty));
            } catch (err) {
                giveRes = { ok: false, code: 'inventory_give_error', message: err instanceof Error ? err.message : 'Mochila cheia ou sem espaço.' };
            }

            if (!giveRes?.ok) {
                await repo.upsertItemAdd({
                    characterId: charId,
                    itemKey: vaultItem.itemKey,
                    source: vaultItem.source,
                    itemId: vaultItem.itemId,
                    variation: vaultItem.variation,
                    quantity: reqQty,
                    metadata: vaultItem.metadata,
                    slotIndex: vaultItem.slotIndex,
                });
                const msg = `Não foi possível retirar: ${giveRes?.message || 'mochila cheia ou pesada.'}`;
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: giveRes?.code || 'inventory_give_failed',
                    payload: { ...intentPayload, message: msg },
                });
                const state = await buildStateForChar(player, activeChar, params);
                return { ok: false, code: giveRes?.code || 'inventory_give_failed', message: msg, state };
            }

            const state = await buildStateForChar(player, activeChar, params);
            const msg = `Retirado do cofre: ${reqQty}x ${vaultItem.itemId || vaultItem.itemKey} (${state.used} / ${state.total} espaços).`;
            await repo.updateOpStatus(idempotencyKey, {
                status: 'committed',
                errorCode: null,
                payload: {
                    itemKey: vaultItem.itemKey,
                    source: vaultItem.source,
                    itemId: vaultItem.itemId,
                    variation: vaultItem.variation,
                    quantity: reqQty,
                    used: state.used,
                    total: state.total,
                    message: msg,
                },
            });

            await callEmitVaultRefresh(bridge, player);

            return {
                ok: true,
                idempotent: false,
                opType: 'withdraw',
                itemKey: vaultItem.itemKey,
                quantity: reqQty,
                message: msg,
                state,
            };
        });
    }

    async function buyExpansion(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'gringottes_disabled', message: 'Os cofres de Gringotts estão temporariamente fechados.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para expandir o cofre.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return {
                ok: false,
                code: 'esc_read_only',
                message: `Consulta pelo ESC é somente leitura. Fale com ${cfg.access.npcName} em Gringotts para expandir o cofre.`,
            };
        }
        if (params.fromNpc !== true) {
            const dist = checkNpcDistance(player, cfg, params);
            if (!dist.ok) {
                return { ok: false, code: dist.code, message: dist.message };
            }
        }

        const charId = toCharId(activeChar.id);
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'exp', charId);

        return withCharLock(charId, async () => {
            const existingOp = await repo.getOp(idempotencyKey);
            if (existingOp) {
                if (existingOp.characterId !== charId) {
                    return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de operação inválida para este personagem.' };
                }
                if (existingOp.status === 'pending') {
                    const reconciled = await reconcileSingleOp(charId, existingOp, player);
                    const state = await buildStateForChar(player, activeChar, params);
                    return reconciled?.status === 'committed'
                        ? { ok: true, idempotent: true, opType: 'expansion', ...reconciled.payload, state }
                        : { ok: false, idempotent: true, code: reconciled?.errorCode || 'op_rolled_back', message: reconciled?.payload?.message || 'Expansão anterior não pôde ser concluída.', state };
                }
                const state = await buildStateForChar(player, activeChar, params);
                if (existingOp.status === 'committed') {
                    return { ok: true, idempotent: true, opType: 'expansion', ...existingOp.payload, state };
                }
                return {
                    ok: false,
                    idempotent: true,
                    code: existingOp.errorCode || 'op_rolled_back',
                    message: existingOp.payload?.message || 'Expansão anterior foi recusada.',
                    state,
                };
            }

            const account = await repo.getAccount(charId);
            if (!account) {
                return {
                    ok: false,
                    code: 'account_not_open',
                    message: `Você ainda não possui um cofre aberto. Fale com ${cfg.access.npcName} em Gringotts primeiro.`,
                };
            }

            if (cfg.requireVaultKey !== false) {
                const validKey = await findValidVaultKey(resolveInventoryBridge(), player, activeChar, charId);
                if (!validKey) {
                    return { ok: false, code: 'vault_key_required', message: VAULT_KEY_REQUIRED_MSG };
                }
            }

            const priceCrystals = cfg.expansion.priceCrystals;
            const maxPurchases = cfg.expansion.maxPurchases;
            const expansionSize = cfg.expansion.size;
            if (priceCrystals <= 0 || maxPurchases <= 0) {
                return {
                    ok: false,
                    code: 'expansion_not_configured',
                    message: 'A expansão do cofre com Cristais ainda não está disponível (preço ou limite ainda não definido pela equipe).',
                };
            }

            if (account.expansionsPurchased >= maxPurchases) {
                return {
                    ok: false,
                    code: 'expansion_max_reached',
                    message: `Você já atingiu o limite máximo de expansões deste cofre (${account.expansionsPurchased}/${maxPurchases}).`,
                };
            }

            if (!crystals || (typeof crystals.spendForPlayer !== 'function' && typeof crystals.spendAuthoritative !== 'function')) {
                return {
                    ok: false,
                    code: 'crystals_unavailable',
                    message: 'Serviço de Cristais indisponível no momento.',
                };
            }

            const intentPayload = {
                priceCrystals,
                expansionSize,
                itemSku: EXPANSION_SKU,
                step: 'intent',
                crystalsSpent: false,
            };
            const { inserted } = await repo.createOpIntent({
                idempotencyKey,
                characterId: charId,
                opType: 'expansion',
                status: 'pending',
                payload: intentPayload,
            });
            if (!inserted) {
                const state = await buildStateForChar(player, activeChar, params);
                return { ok: false, code: 'duplicate_in_flight', message: 'Compra de expansão já em andamento.', state };
            }

            let spendRes;
            try {
                if (typeof crystals.spendForPlayer === 'function') {
                    spendRes = await crystals.spendForPlayer(player, {
                        characterId: charId,
                        amount: priceCrystals,
                        itemSku: EXPANSION_SKU,
                        idempotencyKey,
                        reason: `Expansão de Cofre de Gringotts (+${expansionSize} espaços)`,
                        metadata: { expansionSize, characterId: charId },
                    });
                } else {
                    const discordId = typeof crystals.resolvePlayerDiscordId === 'function'
                        ? crystals.resolvePlayerDiscordId(player)
                        : null;
                    if (!discordId) {
                        spendRes = { ok: false, code: 'discord_unlinked', reason: 'Conta Discord não vinculada à sessão.' };
                    } else {
                        spendRes = await crystals.spendAuthoritative({
                            discordId,
                            characterId: charId,
                            amount: priceCrystals,
                            itemSku: EXPANSION_SKU,
                            idempotencyKey,
                            reason: `Expansão de Cofre de Gringotts (+${expansionSize} espaços)`,
                            metadata: { expansionSize, characterId: charId },
                        });
                    }
                }
            } catch (err) {
                spendRes = { ok: false, code: 'crystals_spend_error', reason: err instanceof Error ? err.message : 'Erro ao cobrar Cristais.' };
            }

            if (!spendRes?.ok) {
                const isInsufficient = spendRes?.code === 'insufficient_crystals';
                const msg = isInsufficient
                    ? `Saldo insuficiente de Cristais para expandir o cofre (necessário: ${priceCrystals} Cristais).`
                    : (spendRes?.reason || 'Não foi possível concluir a compra da expansão com Cristais.');
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: spendRes?.code || 'crystal_spend_failed',
                    payload: { ...intentPayload, message: msg },
                });
                return { ok: false, code: spendRes?.code || 'crystal_spend_failed', message: msg };
            }

            // Cristais já foram debitados — protege contra double-spend registrando no intent
            await repo.updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: {
                    ...intentPayload,
                    step: 'crystals_spent',
                    crystalsSpent: true,
                    crystalsBalance: spendRes.balance ?? null,
                },
            });

            try {
                const updatedAcc = await repo.incrementExpansionsPurchased(charId, 1);
                if (!updatedAcc) throw new Error('Conta de cofre não encontrada ao aplicar expansão.');
            } catch (err) {
                logger?.error?.(`[gringottes] CRÍTICO: Cristais debitados (${priceCrystals}) mas SQL falhou para expansão char=#${charId} op=${idempotencyKey}: ${err instanceof Error ? err.message : String(err)}`);
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'pending',
                    errorCode: 'expansion_sql_failed',
                    payload: {
                        ...intentPayload,
                        step: 'crystals_spent',
                        crystalsSpent: true,
                        crystalsBalance: spendRes.balance ?? null,
                        message: 'Cristais debitados, aguardando reconciliação automática do espaço extra.',
                    },
                });
                return {
                    ok: false,
                    code: 'expansion_sql_failed',
                    message: 'Os Cristais foram debitados, mas houve falha ao atualizar o cofre. O espaço será reconciliado automaticamente sem nova cobrança.',
                };
            }

            const state = await buildStateForChar(player, activeChar, params);
            const msg = `Cofre expandido em +${expansionSize} espaços! Capacidade atual: ${state.total} espaços.`;
            await repo.updateOpStatus(idempotencyKey, {
                status: 'committed',
                errorCode: null,
                payload: {
                    spentCrystals: priceCrystals,
                    crystalsBalance: spendRes.balance ?? null,
                    expansionSize,
                    expansionsPurchased: state.expansionsPurchased,
                    total: state.total,
                    message: msg,
                },
            });

            sendNotify(player, 'Gringotts', msg, 'success');
            return {
                ok: true,
                idempotent: false,
                opType: 'expansion',
                spentCrystals: priceCrystals,
                crystalsBalance: spendRes.balance ?? null,
                expansionSize,
                message: msg,
                state,
            };
        });
    }

    async function onPlayerLevelChanged(player, characterId, levelBefore, levelAfter) {
        const cid = toCharId(characterId);
        const before = Math.max(1, Math.floor(Number(levelBefore) || 1));
        const after = Math.max(1, Math.floor(Number(levelAfter) || 1));
        if (!cid || after <= before) return { crossedSteps: [] };

        const cfg = getCfg();
        const steps = resolveLevelSteps(cfg);
        const crossedSteps = steps.filter((s) => before < s && after >= s);
        if (!crossedSteps.length) return { crossedSteps: [] };

        const account = await repo.getAccount(cid);
        const cap = computeCapacity(after, account ? account.expansionsPurchased : 0, cfg);
        const bonusTotal = crossedSteps.length * cfg.stepBonus;
        const msg = account
            ? `Degrau de Gringotts liberado (nível ${crossedSteps.join(', ')})! Seu cofre ganhou +${bonusTotal} espaços (capacidade: ${cap.total}).`
            : `Degrau de Gringotts liberado (nível ${crossedSteps.join(', ')})! Ao abrir seu cofre com ${cfg.access.npcName}, você já terá ${cap.total} espaços.`;

        if (player && player.connected !== false) {
            sendNotify(player, 'Gringotts', msg, 'success');
            if (account) {
                const activeChar = resolveActiveCharacter(player) || { id: cid };
                const state = await buildStateForChar(player, activeChar, { readOnly: true });
                emitToPlayer(player, 'viccs:gringottes:state', { ok: true, state });
            }
        }
        return { crossedSteps, capacity: cap, message: msg };
    }

    async function onConfigReloaded() {
        if (typeof getConnectedPlayers !== 'function') return;
        let players = [];
        try { players = getConnectedPlayers() || []; } catch (_) { players = []; }
        for (const player of players) {
            if (!player || player.connected === false) continue;
            try {
                const activeChar = resolveActiveCharacter(player);
                if (!activeChar) continue;
                const account = await repo.getAccount(toCharId(activeChar.id));
                if (!account) continue;
                const state = await buildStateForChar(player, activeChar, { readOnly: true });
                emitToPlayer(player, 'viccs:gringottes:state', { ok: true, state });
            } catch (_) {}
        }
    }

    async function handleCharacterDeleted(characterId) {
        const cid = toCharId(characterId);
        if (!cid) return { ok: true, deletedItems: 0, deletedOps: 0, deletedAccounts: 0 };
        return withCharLock(cid, async () => {
            const res = await repo.deleteCharacterVault(cid);
            charLocks.delete(cid);
            npcVaultSessions.delete(cid);
            return { ok: true, ...res };
        });
    }

    return Object.freeze({
        EXPANSION_SKU,
        VAULT_KEY_ITEM_ID,
        getConfig: getCfg,
        computeCapacity: (level, expansionsPurchased, overrideCfg) => computeCapacity(level, expansionsPurchased, overrideCfg || getCfg()),
        resolveLevelSteps: (overrideCfg) => resolveLevelSteps(overrideCfg || getCfg()),
        checkItemAllowed: (item, safePins, overrideCfg) => checkItemAllowed(item, safePins, overrideCfg || getCfg()),
        checkNpcDistance: (player, opts = {}) => checkNpcDistance(player, getCfg(), opts),
        reconcilePendingOps,
        getState,
        buildBookSummary,
        openAccount,
        issueKeyForNpc,
        openVaultForNpc,
        closeNpcSession,
        deposit,
        withdraw,
        buyExpansion,
        onPlayerLevelChanged,
        onConfigReloaded,
        handleCharacterDeleted,
    });
}

module.exports = {
    DEFAULT_GRINGOTTES_CONFIG,
    EXPANSION_SKU,
    VAULT_KEY_ITEM_ID,
    VAULT_KEY_ICON,
    extractGringottesConfig,
    resolveLevelSteps,
    computeCapacity,
    buildWelcomeDialog,
    deriveItemKey,
    checkItemAllowed,
    defaultResolveItemMeta,
    mergeDisplayMeta,
    createGringottesVaultService,
};
