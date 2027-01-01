// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Global Market & Player-to-Player Service
// Arquivo: server/market-service.js
// Frentes A–E: Escrow, Order Book, Price Discovery, Compra Atômica,
//              Cancelamento/Expiração e Entregas (Offline/Mochila cheia).
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');
const {
    deriveItemKey,
    checkItemAllowed,
    defaultResolveItemMeta,
    mergeDisplayMeta,
} = require('./gringottes-vault');

const DEFAULT_MARKET_CONFIG = Object.freeze({
    enabled: true,
    feePercent: 5,
    minFeeGalleons: 0,
    maxActiveListingsPerChar: 20,
    listingDurationHours: 72,
    minUnitPrice: 1,
    maxUnitPrice: 100000,
    priceHistoryDays: 7,
    escReadOnly: true,
    maxNpcDistanceCm: 500,
});

const ALLOWED_GALLEON_CURRENCIES = new Set(['', 'galleons', 'galleon', 'galeoes', 'galeões', 'galeao', 'galeão']);

function toCharId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toPosInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return 0;
    return n;
}

function toNonNegInt(value, fallback = 0) {
    if (value === undefined || value === null || value === '' || typeof value === 'boolean') return fallback;
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return n < 0 ? 0 : n;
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

function extractMarketConfig(rootOrMarket) {
    const raw = (rootOrMarket && typeof rootOrMarket === 'object')
        ? (rootOrMarket.market && typeof rootOrMarket.market === 'object'
            ? rootOrMarket.market
            : rootOrMarket)
        : {};
    const feePctRaw = Number(raw.feePercent);
    const feePercent = Number.isFinite(feePctRaw) ? Math.max(0, Math.min(50, feePctRaw)) : DEFAULT_MARKET_CONFIG.feePercent;
    const minUnitPrice = Math.max(1, toNonNegInt(raw.minUnitPrice, DEFAULT_MARKET_CONFIG.minUnitPrice));
    const maxUnitPrice = Math.max(minUnitPrice, toNonNegInt(raw.maxUnitPrice, DEFAULT_MARKET_CONFIG.maxUnitPrice));
    return {
        enabled: raw.enabled !== false,
        feePercent,
        minFeeGalleons: toNonNegInt(raw.minFeeGalleons, DEFAULT_MARKET_CONFIG.minFeeGalleons),
        maxActiveListingsPerChar: Math.max(1, toNonNegInt(raw.maxActiveListingsPerChar, DEFAULT_MARKET_CONFIG.maxActiveListingsPerChar)),
        listingDurationHours: Math.max(1, toNonNegInt(raw.listingDurationHours, DEFAULT_MARKET_CONFIG.listingDurationHours)),
        minUnitPrice,
        maxUnitPrice,
        priceHistoryDays: Math.max(1, toNonNegInt(raw.priceHistoryDays, DEFAULT_MARKET_CONFIG.priceHistoryDays)),
        escReadOnly: raw.escReadOnly !== false,
        maxNpcDistanceCm: Math.max(1, Number(raw.maxNpcDistanceCm ?? DEFAULT_MARKET_CONFIG.maxNpcDistanceCm) || 500),
    };
}

function computeMarketFee(grossTotal, cfg) {
    const gross = Math.max(0, Math.trunc(Number(grossTotal) || 0));
    if (gross <= 0) return { grossTotal: 0, feeGalleons: 0, netSeller: 0 };
    const pctFee = Math.floor((gross * cfg.feePercent) / 100);
    const rawFee = Math.max(cfg.minFeeGalleons, pctFee);
    const feeGalleons = Math.min(gross, Math.max(0, rawFee));
    return {
        grossTotal: gross,
        feeGalleons,
        netSeller: Math.max(0, gross - feeGalleons),
    };
}

function checkCurrencyAllowed(currency) {
    if (currency === undefined || currency === null) return { ok: true };
    const normalized = String(currency).trim().toLowerCase();
    if (ALLOWED_GALLEON_CURRENCIES.has(normalized)) return { ok: true };
    return {
        ok: false,
        code: 'crystals_forbidden',
        message: 'O Mercado Global aceita exclusivamente Galeões. Cristais e outras moedas são estritamente proibidos.',
    };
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

function toTimestampMs(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value instanceof Date) return value.getTime();
    if (!value) return 0;
    const raw = String(value).trim();
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
        ? `${raw.replace(' ', 'T')}Z`
        : raw;
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : 0;
}

function createMarketService({
    repo,
    getConfig = () => DEFAULT_MARKET_CONFIG,
    getNpcPrice = null,
    core = null,
    viccsCore = null,
    viccsUi = null,
    banking = null,
    inventoryBridge = null,
    resolveItemMeta = null,
    notify = null,
    events = null,
    logger = null,
    getConnectedPlayers = null,
} = {}) {
    if (!repo) {
        throw new Error('createMarketService requer um repositório (repo).');
    }

    const charLocks = new Map();
    const listingLocks = new Map();
    const npcMarketSessions = new Map();
    const NPC_SESSION_TTL_MS = 15 * 60 * 1000;

    function getCfg() {
        return extractMarketConfig(getConfig());
    }

    async function runWithLock(map, key, fn) {
        if (!key) return fn();
        const prev = map.get(key) || Promise.resolve();
        let release;
        const next = new Promise((resolve) => { release = resolve; });
        const chained = prev.then(() => next);
        map.set(key, chained);
        await prev;
        try {
            return await fn();
        } finally {
            release();
            if (map.get(key) === chained) map.delete(key);
        }
    }

    function withCharLock(charId, fn) {
        return runWithLock(charLocks, toCharId(charId), fn);
    }

    function withListingLock(listingId, fn) {
        return runWithLock(listingLocks, toId(listingId), fn);
    }

    function resolveActiveCharacter(player) {
        if (!player) return null;
        try {
            const active = core?.characters?.active?.(player);
            if (active && toCharId(active.id)) return active;
        } catch (_) {}
        return null;
    }

    function findOnlinePlayerByCharId(charId) {
        const cid = toCharId(charId);
        if (!cid || typeof getConnectedPlayers !== 'function') return null;
        let players = [];
        try { players = getConnectedPlayers() || []; } catch (_) { players = []; }
        for (const p of players) {
            if (!p || p.connected === false) continue;
            const c = resolveActiveCharacter(p);
            if (toCharId(c?.id) === cid) return p;
        }
        return null;
    }

    function recordNpcSession(player, activeChar, npcId = '') {
        const cid = toCharId(activeChar?.id);
        if (!cid) return;
        const pos = readPlayerPosition(player);
        const areaId = String(player?.areaId || player?.map || '').trim();
        npcMarketSessions.set(cid, {
            npcId: String(npcId || '').trim(),
            areaId,
            position: pos ? { x: pos.x, y: pos.y, z: pos.z } : null,
            expiresAt: Date.now() + NPC_SESSION_TTL_MS,
        });
    }

    function getActiveNpcSession(charId) {
        const cid = toCharId(charId);
        if (!cid) return null;
        const sess = npcMarketSessions.get(cid);
        if (!sess) return null;
        if (Date.now() > sess.expiresAt) {
            npcMarketSessions.delete(cid);
            return null;
        }
        return sess;
    }

    function closeNpcSession(playerOrCharId) {
        const cid = typeof playerOrCharId === 'number' || typeof playerOrCharId === 'string'
            ? toCharId(playerOrCharId)
            : toCharId(resolveActiveCharacter(playerOrCharId)?.id);
        if (cid) npcMarketSessions.delete(cid);
    }

    function checkNpcSessionAccess(player, activeChar, cfg) {
        const cid = toCharId(activeChar?.id);
        const sess = getActiveNpcSession(cid);
        if (!sess) {
            return {
                ok: false,
                code: 'npc_session_required',
                message: 'Compareça a um corretor do Mercado Global para anunciar, comprar, cancelar ou resgatar entregas.',
            };
        }
        const playerArea = String(player?.areaId || player?.map || '').trim();
        if (playerArea && sess.areaId && playerArea.toLowerCase() !== sess.areaId.toLowerCase()) {
            npcMarketSessions.delete(cid);
            return {
                ok: false,
                code: 'wrong_area',
                message: 'Você se afastou do corretor do Mercado Global. Fale novamente com o NPC para negociar.',
            };
        }
        if (sess.position) {
            const pos = readPlayerPosition(player);
            if (!pos) {
                return {
                    ok: false,
                    code: 'position_unavailable',
                    message: 'Não foi possível confirmar sua distância até o corretor do Mercado Global.',
                };
            }
            const dist = Math.hypot(pos.x - sess.position.x, pos.y - sess.position.y, pos.z - sess.position.z);
            if (dist > cfg.maxNpcDistanceCm) {
                npcMarketSessions.delete(cid);
                return {
                    ok: false,
                    code: 'npc_too_far',
                    message: `Você se afastou demais do corretor do Mercado Global (${Math.round(dist)} cm; máximo ${cfg.maxNpcDistanceCm} cm).`,
                };
            }
        }
        return { ok: true, session: sess };
    }

    function resolveInventoryBridge() {
        if (typeof inventoryBridge === 'function') {
            try { return inventoryBridge() || null; } catch (_) { return null; }
        }
        if (inventoryBridge && typeof inventoryBridge === 'object') return inventoryBridge;
        return viccsUi?.inventoryGrid?.vaultBridge || viccsUi?.inventoryGrid || null;
    }

    function lookupItemMeta(itemId, source = 'custom') {
        if (typeof resolveItemMeta === 'function') {
            try {
                const custom = resolveItemMeta(itemId, source);
                if (custom && typeof custom === 'object') return custom;
            } catch (_) {}
        }
        return defaultResolveItemMeta(itemId, source, viccsCore);
    }

    function buildEnrichedMetadata(item, itemId, source) {
        const rawMeta = item?.metadata && typeof item.metadata === 'object' ? item.metadata : {};
        const resolved = lookupItemMeta(itemId, source);
        const display = mergeDisplayMeta({ ...item, itemId }, rawMeta, resolved);
        const nextMeta = { ...rawMeta };
        if (display.label && (!nextMeta.label || String(nextMeta.label).trim().toLowerCase() === String(itemId || '').trim().toLowerCase())) {
            nextMeta.label = display.label;
        }
        if (display.name && !nextMeta.name) nextMeta.name = display.name;
        if (display.category && !nextMeta.category) nextMeta.category = display.category;
        if (display.icon && !nextMeta.icon) nextMeta.icon = display.icon;
        return { metadata: nextMeta, display };
    }

    function enrichMarketEntry(row) {
        if (!row || typeof row !== 'object') return row;
        if (row.kind === 'galleons') {
            return {
                ...row,
                label: `${row.galleons} Galeões`,
                name: 'galleons',
                category: 'Moeda',
                icon: '',
            };
        }
        const { metadata, display } = buildEnrichedMetadata(row, row.itemId, row.source);
        return {
            ...row,
            label: display.label || row.label || row.itemId,
            name: display.name || row.name || row.itemId,
            category: display.category || row.category || '',
            icon: display.icon || row.icon || '',
            metadata,
        };
    }

    function readNpcReferencePrice(itemId) {
        const cleanId = String(itemId || '').trim();
        if (!cleanId) return { buyPrice: null, sellPrice: null };
        if (typeof getNpcPrice === 'function') {
            try {
                const entry = getNpcPrice(cleanId);
                if (entry && typeof entry === 'object') {
                    return {
                        buyPrice: entry.buyPrice !== null && entry.buyPrice !== undefined ? Number(entry.buyPrice) : null,
                        sellPrice: entry.sellPrice !== null && entry.sellPrice !== undefined ? Number(entry.sellPrice) : null,
                    };
                }
            } catch (_) {}
        }
        const root = getConfig();
        const table = root?.items && typeof root.items === 'object' ? root.items : {};
        const hit = table[cleanId] || table[cleanId.toLowerCase()] || null;
        if (!hit || typeof hit !== 'object') return { buyPrice: null, sellPrice: null };
        return {
            buyPrice: hit.buyPrice !== undefined ? Number(hit.buyPrice) : null,
            sellPrice: hit.sellPrice !== undefined ? Number(hit.sellPrice) : null,
        };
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

    async function callEmitRefresh(bridge, player) {
        if (!bridge || typeof bridge.emitVaultRefresh !== 'function' || !player) return;
        try {
            await Promise.resolve(bridge.emitVaultRefresh(player));
        } catch (err) {
            logger?.warn?.(`[market] Falha ao atualizar inventário: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    async function readBalanceGalleons(player) {
        if (!player || !banking || typeof banking.balance !== 'function') return null;
        try {
            const bal = await Promise.resolve(banking.balance(player));
            return Number.isFinite(Number(bal)) ? Math.max(0, Math.trunc(Number(bal))) : null;
        } catch (_) {
            return null;
        }
    }

    async function bankingDebit(player, amount, context) {
        if (!banking || typeof banking.debit !== 'function') {
            return { ok: false, code: 'banking_unavailable', message: 'Serviço bancário indisponível no momento.' };
        }
        try {
            const res = await Promise.resolve(banking.debit(player, amount, context));
            if (res === true) return { ok: true };
            if (res === false || !res) return { ok: false, code: 'insufficient_funds', message: 'Saldo insuficiente de Galeões.' };
            if (res.ok === true) return res;
            return {
                ok: false,
                code: res.code || 'insufficient_funds',
                message: res.message || res.reason || 'Saldo insuficiente de Galeões.',
            };
        } catch (err) {
            return {
                ok: false,
                code: 'banking_debit_error',
                message: err instanceof Error ? err.message : 'Falha ao debitar Galeões.',
            };
        }
    }

    async function bankingCredit(player, amount, context) {
        if (!banking || typeof banking.credit !== 'function') return false;
        try {
            const res = await Promise.resolve(banking.credit(player, amount, context));
            if (res === true) return true;
            if (res && typeof res === 'object' && res.ok === true) return true;
            return false;
        } catch (err) {
            logger?.warn?.(`[market] Falha ao creditar ${amount} G: ${err instanceof Error ? err.message : String(err)}`);
            return false;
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

    async function loadBackpackItems(bridge, player, activeChar) {
        if (!bridge || typeof bridge.listItemsForVault !== 'function' || !player) return [];
        try {
            const raw = await Promise.resolve(bridge.listItemsForVault(player, activeChar));
            const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : []);
            return list.filter((it) => it && typeof it === 'object').map(enrichMarketEntry);
        } catch (err) {
            logger?.warn?.(`[market] Falha ao listar mochila: ${err instanceof Error ? err.message : String(err)}`);
            return [];
        }
    }

    async function sweepExpiredListings() {
        const expired = await repo.expireActiveListings(Date.now());
        if (!expired.length) return 0;
        for (const row of expired) {
            try {
                await repo.createDelivery({
                    recipientCharId: row.sellerCharId,
                    kind: 'item',
                    source: row.source,
                    itemId: row.itemId,
                    itemKey: row.itemKey,
                    variation: row.variation,
                    quantity: row.quantity,
                    galleons: 0,
                    reason: 'expired',
                    refListingId: row.id,
                    metadata: row.metadata || {},
                });
            } catch (err) {
                logger?.error?.(`[market] Falha ao criar entrega de anúncio expirado #${row.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return expired.length;
    }

    async function listOrderBook(opts = {}) {
        const cfg = getCfg();
        await sweepExpiredListings();
        const search = String(opts.search || '').trim().toLowerCase();
        const category = String(opts.category || '').trim().toLowerCase();
        const sort = String(opts.sort || 'price_asc').trim().toLowerCase();

        const rawListings = await repo.listActiveListings({ limit: opts.limit || 500 });
        const enriched = rawListings.map(enrichMarketEntry);

        const filtered = enriched.filter((entry) => {
            if (category && category !== 'all' && category !== 'todas') {
                if (String(entry.category || '').trim().toLowerCase() !== category) return false;
            }
            if (search) {
                const hay = `${entry.label || ''} ${entry.name || ''} ${entry.itemId || ''} ${entry.sellerName || ''} ${entry.category || ''}`.toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        const itemIds = [...new Set(filtered.map((e) => e.itemId).filter(Boolean))];
        const priceStatsByItem = await repo.getPriceStatsBulk(itemIds, cfg.priceHistoryDays);

        const withStats = filtered.map((entry) => ({
            ...entry,
            priceStats: priceStatsByItem[entry.itemId] || { avg: null, min: null, max: null, totalQty: 0, tradeCount: 0 },
        }));

        if (sort === 'price_desc') {
            withStats.sort((a, b) => (b.unitPrice - a.unitPrice) || (a.id - b.id));
        } else if (sort === 'newest') {
            withStats.sort((a, b) => (toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt)) || (b.id - a.id));
        } else if (sort === 'volume') {
            withStats.sort((a, b) => {
                const volDiff = (b.priceStats?.totalQty || 0) - (a.priceStats?.totalQty || 0);
                return volDiff !== 0 ? volDiff : ((a.unitPrice - b.unitPrice) || (a.id - b.id));
            });
        } else {
            withStats.sort((a, b) => (a.unitPrice - b.unitPrice) || (a.id - b.id));
        }

        return { listings: withStats, priceStatsByItem };
    }

    async function buildStateForChar(player, activeChar, opts = {}) {
        const cfg = getCfg();
        const charId = toCharId(activeChar?.id);
        const isServerNpc = opts.fromNpc === true;
        const sessCheck = isServerNpc ? { ok: true } : checkNpcSessionAccess(player, activeChar, cfg);
        const nearNpc = isServerNpc || sessCheck.ok;
        const requestedReadOnly = opts.readOnly === true;
        const readOnly = requestedReadOnly || !nearNpc || !cfg.enabled;

        const { listings, priceStatsByItem } = await listOrderBook({
            search: opts.search,
            category: opts.category,
            sort: opts.sort,
            limit: opts.limit,
        });

        const [myListingsRaw, myDeliveriesRaw, myTradesRaw, balance] = await Promise.all([
            charId ? repo.listListingsBySeller(charId, { includeClosed: true, limit: 100 }) : Promise.resolve([]),
            charId ? repo.listDeliveries(charId, { status: 'pending', limit: 100 }) : Promise.resolve([]),
            charId ? repo.listTradesForChar(charId, { limit: 50 }) : Promise.resolve([]),
            readBalanceGalleons(player),
        ]);

        const bridge = resolveInventoryBridge();
        const backpackItems = (!readOnly && nearNpc)
            ? await loadBackpackItems(bridge, player, activeChar)
            : [];

        return {
            enabled: cfg.enabled,
            characterId: charId,
            characterName: String(activeChar?.name || player?.nickname || 'Bruxo(a)'),
            readOnly,
            escReadOnly: cfg.escReadOnly,
            nearNpc,
            feePercent: cfg.feePercent,
            minFeeGalleons: cfg.minFeeGalleons,
            maxActiveListingsPerChar: cfg.maxActiveListingsPerChar,
            listingDurationHours: cfg.listingDurationHours,
            minUnitPrice: cfg.minUnitPrice,
            maxUnitPrice: cfg.maxUnitPrice,
            priceHistoryDays: cfg.priceHistoryDays,
            currency: 'galleons',
            balance,
            listings,
            priceStatsByItem,
            myListings: myListingsRaw.map(enrichMarketEntry),
            myDeliveries: myDeliveriesRaw.map(enrichMarketEntry),
            myTrades: myTradesRaw.map(enrichMarketEntry),
            backpackItems,
        };
    }

    async function getState(player, opts = {}) {
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para consultar o Mercado Global.' };
        }
        const state = await buildStateForChar(player, activeChar, opts);
        return { ok: true, state };
    }

    async function getPriceDiscovery(itemId) {
        const cfg = getCfg();
        const cleanId = String(itemId || '').trim();
        if (!cleanId) {
            return { ok: false, code: 'invalid_item_id', message: 'Informe um item válido para consultar o preço.' };
        }
        await sweepExpiredListings();
        const [stats, activeForItem] = await Promise.all([
            repo.getPriceStats(cleanId, cfg.priceHistoryDays),
            repo.listActiveListings({ itemId: cleanId, limit: 100 }),
        ]);
        const lowestAsk = activeForItem.length
            ? activeForItem.reduce((min, r) => (r.unitPrice < min ? r.unitPrice : min), activeForItem[0].unitPrice)
            : null;
        const resolved = lookupItemMeta(cleanId, cleanId.startsWith('native:') ? 'native' : 'custom');
        const npcReference = readNpcReferencePrice(cleanId);
        return {
            ok: true,
            itemId: cleanId,
            label: resolved?.label || cleanId,
            category: resolved?.category || '',
            icon: resolved?.icon || '',
            days: cfg.priceHistoryDays,
            stats,
            npcReference,
            lowestAsk,
            activeListingsCount: activeForItem.length,
        };
    }

    async function createListing(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'market_disabled', message: 'O Mercado Global está temporariamente fechado.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para anunciar itens.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return { ok: false, code: 'esc_read_only', message: 'Consulta pelo ESC é somente leitura. Fale com o corretor do Mercado Global para anunciar.' };
        }
        const currencyCheck = checkCurrencyAllowed(params.currency);
        if (!currencyCheck.ok) return currencyCheck;

        const isServerNpc = params.fromNpc === true;
        if (!isServerNpc) {
            const sessCheck = checkNpcSessionAccess(player, activeChar, cfg);
            if (!sessCheck.ok) return sessCheck;
        }

        const charId = toCharId(activeChar.id);
        const requestedKey = String(params.key || params.itemKey || '').trim();
        const qty = toPosInt(params.quantity);
        const unitPrice = toPosInt(params.unitPrice);

        if (!requestedKey) {
            return { ok: false, code: 'invalid_item_key', message: 'Item inválido para anúncio.' };
        }
        if (qty <= 0) {
            return { ok: false, code: 'invalid_quantity', message: 'Informe uma quantidade inteira maior que zero.' };
        }
        if (unitPrice < cfg.minUnitPrice || unitPrice > cfg.maxUnitPrice) {
            return {
                ok: false,
                code: 'invalid_unit_price',
                message: `O preço unitário deve estar entre ${cfg.minUnitPrice} G e ${cfg.maxUnitPrice} G.`,
            };
        }
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'mkt-list', charId);

        return withCharLock(charId, async () => {
            const existingOp = await repo.getOp(idempotencyKey);
            if (existingOp) {
                if (existingOp.characterId !== charId) {
                    return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de operação inválida para este personagem.' };
                }
                const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
                if (existingOp.status === 'committed') {
                    return { ok: true, idempotent: true, opType: 'createListing', ...existingOp.payload, state };
                }
                return {
                    ok: false,
                    idempotent: true,
                    code: existingOp.errorCode || 'op_rolled_back',
                    message: existingOp.payload?.message || 'Anúncio anterior não foi concluído.',
                    state,
                };
            }

            const activeCount = await repo.countActiveListingsBySeller(charId);
            if (activeCount >= cfg.maxActiveListingsPerChar) {
                return {
                    ok: false,
                    code: 'max_listings_reached',
                    message: `Você atingiu o limite de ${cfg.maxActiveListingsPerChar} anúncios ativos simultâneos.`,
                };
            }

            const bridge = resolveInventoryBridge();
            if (!bridge || (typeof bridge.inspectItem !== 'function' && typeof bridge.listItemsForVault !== 'function') || typeof bridge.removeItemForVault !== 'function') {
                return { ok: false, code: 'inventory_bridge_unavailable', message: 'A ponte de inventário não está disponível neste servidor.' };
            }

            const { item, safePins } = await inspectBackpackItem(bridge, player, activeChar, charId, requestedKey);
            if (!item) {
                return { ok: false, code: 'item_not_found', message: 'Item não encontrado na sua mochila.' };
            }
            const allowCheck = checkItemAllowed(item, safePins, getConfig());
            if (!allowCheck.allowed) {
                return { ok: false, code: allowCheck.code, message: allowCheck.message };
            }
            if (item.tradable === false || item.metadata?.nonTradable === true) {
                return {
                    ok: false,
                    code: 'blocked_non_tradable',
                    message: 'Este item não pode ser negociado no Mercado Global.',
                };
            }

            const availableQty = toNonNegInt(item.quantity ?? item.amount ?? item.count, 0);
            if (availableQty < qty) {
                return { ok: false, code: 'insufficient_item', message: 'Quantidade insuficiente na mochila.' };
            }

            const itemKey = deriveItemKey(item) || requestedKey;
            const source = String(item.source || 'custom').trim().toLowerCase() === 'native' ? 'native' : 'custom';
            const itemId = String(item.itemId || item.name || '').trim();
            const variation = String(item.variation || '').trim();
            const { metadata, display } = buildEnrichedMetadata(item, itemId, source);
            const totalPrice = unitPrice * qty;

            const intentPayload = { itemKey, source, itemId, variation, quantity: qty, unitPrice, totalPrice, metadata, step: 'intent' };
            const { inserted } = await repo.createOpIntent({
                idempotencyKey,
                characterId: charId,
                opType: 'createListing',
                status: 'pending',
                payload: intentPayload,
            });
            if (!inserted) {
                return { ok: false, code: 'duplicate_in_flight', message: 'Anúncio já em processamento.' };
            }

            // Fase 1: remover item da mochila (escrow)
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
                }, qty));
            } catch (err) {
                remRes = { ok: false, code: 'inventory_remove_error', message: err instanceof Error ? err.message : 'Falha ao retirar item da mochila.' };
            }
            if (!remRes?.ok) {
                const msg = remRes?.message || 'Não foi possível reservar o item na mochila.';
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

            // Fase 2: criar anúncio no MySQL/repo
            let listing;
            try {
                const expiresAt = Date.now() + cfg.listingDurationHours * 3600 * 1000;
                listing = await repo.createListing({
                    sellerCharId: charId,
                    sellerName: String(activeChar?.name || player?.nickname || 'Bruxo(a)'),
                    itemKey,
                    source,
                    itemId,
                    variation,
                    quantity: qty,
                    unitPrice,
                    totalPrice,
                    currency: 'galleons',
                    metadata,
                    expiresAt,
                });
            } catch (err) {
                logger?.error?.(`[market] Falha SQL ao criar anúncio char=#${charId} key=${itemKey}: ${err instanceof Error ? err.message : String(err)}`);
                let refundOk = false;
                if (typeof bridge.giveItemForVault === 'function') {
                    try {
                        const back = await Promise.resolve(bridge.giveItemForVault(player, {
                            key: itemKey,
                            source,
                            itemId,
                            name: display.name || itemId,
                            label: display.label,
                            category: display.category,
                            icon: display.icon,
                            variation,
                            metadata,
                            idempotencyKey: `${idempotencyKey}:refund`,
                            activeChar,
                        }, qty));
                        refundOk = Boolean(back?.ok);
                    } catch (_) {
                        refundOk = false;
                    }
                }
                if (!refundOk) {
                    // Nunca perde o item: cria entrega pendente para resgate seguro!
                    await repo.createDelivery({
                        recipientCharId: charId,
                        kind: 'item',
                        source,
                        itemId,
                        itemKey,
                        variation,
                        quantity: qty,
                        galleons: 0,
                        reason: 'listing_rollback',
                        metadata,
                    }).catch(() => {});
                }
                const msg = refundOk
                    ? 'Erro ao registrar o anúncio; o item foi devolvido à sua mochila.'
                    : 'Erro ao registrar o anúncio; o item foi enviado para suas Entregas do Mercado.';
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: 'listing_write_failed',
                    payload: { ...intentPayload, message: msg, refundOk },
                });
                return { ok: false, code: 'listing_write_failed', message: msg };
            }

            const enrichedListing = enrichMarketEntry(listing);
            const msg = `Anúncio publicado: ${qty}x ${enrichedListing.label} por ${unitPrice} G cada (${totalPrice} G total).`;
            await repo.updateOpStatus(idempotencyKey, {
                status: 'committed',
                errorCode: null,
                payload: { listing: enrichedListing, message: msg },
            });
            await callEmitRefresh(bridge, player);
            sendNotify(player, 'Mercado Global', msg, 'success');
            try { events?.emit?.('viccs:market:listingCreated', { listing: enrichedListing }); } catch (_) {}

            const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
            return { ok: true, idempotent: false, opType: 'createListing', listing: enrichedListing, message: msg, state };
        });
    }

    async function buyListing(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'market_disabled', message: 'O Mercado Global está temporariamente fechado.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para comprar no Mercado Global.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return { ok: false, code: 'esc_read_only', message: 'Consulta pelo ESC é somente leitura. Fale com o corretor do Mercado Global para comprar.' };
        }
        const currencyCheck = checkCurrencyAllowed(params.currency);
        if (!currencyCheck.ok) return currencyCheck;

        const isServerNpc = params.fromNpc === true;
        if (!isServerNpc) {
            const sessCheck = checkNpcSessionAccess(player, activeChar, cfg);
            if (!sessCheck.ok) return sessCheck;
        }

        const buyerCharId = toCharId(activeChar.id);
        const listingId = toId(params.listingId);
        if (!listingId) {
            return { ok: false, code: 'invalid_listing_id', message: 'Anúncio inválido.' };
        }
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'mkt-buy', buyerCharId);

        return withCharLock(buyerCharId, () => withListingLock(listingId, async () => {
            const existingOp = await repo.getOp(idempotencyKey);
            if (existingOp) {
                if (existingOp.characterId !== buyerCharId) {
                    return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de operação inválida para este personagem.' };
                }
                const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
                if (existingOp.status === 'committed') {
                    return { ok: true, idempotent: true, opType: 'buyListing', ...existingOp.payload, state };
                }
                return {
                    ok: false,
                    idempotent: true,
                    code: existingOp.errorCode || 'op_rolled_back',
                    message: existingOp.payload?.message || 'Compra anterior não foi concluída.',
                    state,
                };
            }

            const preview = await repo.getListing(listingId);
            if (!preview) {
                return { ok: false, code: 'listing_not_found', message: 'Anúncio não encontrado.' };
            }
            const listingCurrCheck = checkCurrencyAllowed(preview.currency);
            if (!listingCurrCheck.ok) return listingCurrCheck;

            if (preview.sellerCharId === buyerCharId) {
                return {
                    ok: false,
                    code: 'self_purchase_forbidden',
                    message: 'Você não pode comprar o próprio anúncio. Use Cancelar para recolher o item.',
                };
            }
            if (preview.status !== 'active') {
                return { ok: false, code: 'listing_not_active', message: 'Este anúncio não está mais disponível.' };
            }
            if (params.quantity !== undefined && params.quantity !== null && Number(params.quantity) !== preview.quantity) {
                return {
                    ok: false,
                    code: 'partial_buy_not_supported',
                    message: `Compra parcial não permitida neste anúncio. Compre o lote completo (${preview.quantity}x).`,
                };
            }
            if (
                params.expectedUnitPrice !== undefined
                && params.expectedUnitPrice !== null
                && Number(params.expectedUnitPrice) !== preview.unitPrice
            ) {
                return {
                    ok: false,
                    code: 'price_mismatch',
                    message: 'O preço deste anúncio mudou. Atualize o livro de ordens antes de confirmar.',
                };
            }
            if (toTimestampMs(preview.expiresAt) > 0 && toTimestampMs(preview.expiresAt) <= Date.now()) {
                await sweepExpiredListings();
                return { ok: false, code: 'listing_expired', message: 'Este anúncio acabou de expirar.' };
            }

            // Claim atômico condicional: active -> purchasing
            const claim = await repo.claimListingForPurchase(listingId, 'active');
            if (!claim.ok || !claim.listing) {
                return { ok: false, code: 'listing_unavailable', message: 'Este anúncio acabou de ser comprado ou cancelado.' };
            }
            const listing = claim.listing;
            if (listing.sellerCharId === buyerCharId) {
                await repo.releaseListingToActive(listingId);
                return { ok: false, code: 'self_purchase_forbidden', message: 'Você não pode comprar o próprio anúncio.' };
            }

            const { grossTotal, feeGalleons, netSeller } = computeMarketFee(listing.unitPrice * listing.quantity, cfg);
            const intentPayload = { listingId, buyerCharId, sellerCharId: listing.sellerCharId, grossTotal, feeGalleons, netSeller, step: 'claimed' };
            const { inserted } = await repo.createOpIntent({
                idempotencyKey,
                characterId: buyerCharId,
                opType: 'buyListing',
                status: 'pending',
                payload: intentPayload,
            });
            if (!inserted) {
                await repo.releaseListingToActive(listingId);
                return { ok: false, code: 'duplicate_in_flight', message: 'Compra já em processamento.' };
            }

            // Fase 1: debitar comprador (Galeões)
            const debitRes = await bankingDebit(player, grossTotal, {
                reference: `mktb:${listingId}:${idempotencyKey.slice(-16)}`,
                memo: `Compra Mercado Global #${listingId}`,
                shop: { id: 'viccs_market', label: 'Mercado Global' },
                listingId,
            });
            if (!debitRes.ok) {
                await repo.releaseListingToActive(listingId);
                const msg = debitRes.message || `Saldo insuficiente (${grossTotal} G necessários).`;
                await repo.updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: debitRes.code || 'insufficient_funds',
                    payload: { ...intentPayload, message: msg },
                });
                return { ok: false, code: debitRes.code || 'insufficient_funds', message: msg };
            }

            // Fase 2: finalizar anúncio como sold e registrar trade
            await repo.finalizeListingSold(listingId);
            const enrichedListing = enrichMarketEntry(listing);
            const trade = await repo.recordTrade({
                listingId,
                sellerCharId: listing.sellerCharId,
                buyerCharId,
                itemId: listing.itemId,
                itemKey: listing.itemKey,
                variation: listing.variation,
                quantity: listing.quantity,
                unitPrice: listing.unitPrice,
                grossTotal,
                feeGalleons,
                netSeller,
                currency: 'galleons',
                metadata: enrichedListing.metadata,
            });

            // Fase 3: pagar vendedor (online direto OU entrega pendente)
            let sellerPaidOnline = false;
            let sellerDelivery = null;
            if (netSeller > 0) {
                const sellerPlayer = findOnlinePlayerByCharId(listing.sellerCharId);
                if (sellerPlayer) {
                    sellerPaidOnline = await bankingCredit(sellerPlayer, netSeller, {
                        reference: `mkts:${listingId}:${trade.id || idempotencyKey.slice(-10)}`,
                        memo: `Venda Mercado Global #${listingId}`,
                        shop: { id: 'viccs_market', label: 'Mercado Global' },
                        listingId,
                    });
                    if (sellerPaidOnline) {
                        sendNotify(
                            sellerPlayer,
                            'Mercado Global',
                            `Você vendeu ${listing.quantity}x ${enrichedListing.label} por ${grossTotal} G (líquido ${netSeller} G após taxa de ${feeGalleons} G).`,
                            'success',
                        );
                    }
                }
                if (!sellerPaidOnline) {
                    sellerDelivery = await repo.createDelivery({
                        recipientCharId: listing.sellerCharId,
                        kind: 'galleons',
                        source: 'currency',
                        itemId: 'galleons',
                        itemKey: 'galleons',
                        variation: '',
                        quantity: 0,
                        galleons: netSeller,
                        reason: 'sale_proceeds',
                        refListingId: listingId,
                        metadata: {
                            label: `${netSeller} Galeões`,
                            grossTotal,
                            feeGalleons,
                            soldItemLabel: enrichedListing.label,
                            soldItemId: listing.itemId,
                            soldQuantity: listing.quantity,
                        },
                    });
                }
            }

            // Fase 4: entregar item ao comprador (direto na mochila OU entrega pendente)
            const bridge = resolveInventoryBridge();
            let itemDeliveredDirect = false;
            let buyerDelivery = null;
            if (bridge && typeof bridge.giveItemForVault === 'function') {
                try {
                    const giveRes = await Promise.resolve(bridge.giveItemForVault(player, {
                        key: listing.itemKey,
                        source: listing.source,
                        itemId: listing.itemId,
                        name: enrichedListing.name || listing.itemId,
                        label: enrichedListing.label,
                        category: enrichedListing.category,
                        icon: enrichedListing.icon,
                        variation: listing.variation,
                        metadata: enrichedListing.metadata,
                        idempotencyKey,
                        activeChar,
                    }, listing.quantity));
                    itemDeliveredDirect = Boolean(giveRes?.ok);
                } catch (_) {
                    itemDeliveredDirect = false;
                }
            }
            if (itemDeliveredDirect) {
                await callEmitRefresh(bridge, player);
            } else {
                buyerDelivery = await repo.createDelivery({
                    recipientCharId: buyerCharId,
                    kind: 'item',
                    source: listing.source,
                    itemId: listing.itemId,
                    itemKey: listing.itemKey,
                    variation: listing.variation,
                    quantity: listing.quantity,
                    galleons: 0,
                    reason: 'purchase_delivery',
                    refListingId: listingId,
                    metadata: enrichedListing.metadata,
                });
            }

            const deliveryMode = itemDeliveredDirect ? 'backpack' : 'delivery';
            const msg = itemDeliveredDirect
                ? `Compra concluída: ${listing.quantity}x ${enrichedListing.label} por ${grossTotal} G.`
                : `Compra concluída por ${grossTotal} G! Sua mochila está cheia; resgate ${listing.quantity}x ${enrichedListing.label} na aba Entregas.`;

            const resultPayload = {
                listing: { ...enrichedListing, status: 'sold' },
                trade,
                grossTotal,
                feeGalleons,
                netSeller,
                sellerPaidOnline,
                sellerDeliveryId: sellerDelivery?.id || null,
                deliveryMode,
                buyerDeliveryId: buyerDelivery?.id || null,
                message: msg,
            };

            await repo.updateOpStatus(idempotencyKey, {
                status: 'committed',
                errorCode: null,
                payload: resultPayload,
            });
            sendNotify(player, 'Mercado Global', msg, itemDeliveredDirect ? 'success' : 'warning');
            try { events?.emit?.('viccs:market:tradeCompleted', { trade, listing: resultPayload.listing }); } catch (_) {}

            const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
            return { ok: true, idempotent: false, opType: 'buyListing', ...resultPayload, state };
        }));
    }

    async function cancelListing(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'market_disabled', message: 'O Mercado Global está temporariamente fechado.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para cancelar anúncios.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return { ok: false, code: 'esc_read_only', message: 'Consulta pelo ESC é somente leitura. Fale com o corretor do Mercado Global para cancelar.' };
        }
        const isServerNpc = params.fromNpc === true;
        if (!isServerNpc) {
            const sessCheck = checkNpcSessionAccess(player, activeChar, cfg);
            if (!sessCheck.ok) return sessCheck;
        }

        const charId = toCharId(activeChar.id);
        const listingId = toId(params.listingId);
        if (!listingId) {
            return { ok: false, code: 'invalid_listing_id', message: 'Anúncio inválido.' };
        }

        return withCharLock(charId, () => withListingLock(listingId, async () => {
            const res = await repo.cancelListingAtomic(listingId, charId);
            if (!res.ok) {
                if (!res.listing) return { ok: false, code: 'listing_not_found', message: 'Anúncio não encontrado.' };
                if (res.listing.sellerCharId !== charId) {
                    return { ok: false, code: 'not_listing_owner', message: 'Você só pode cancelar seus próprios anúncios.' };
                }
                return { ok: false, code: 'listing_not_active', message: 'Este anúncio não está mais ativo.' };
            }
            const enriched = enrichMarketEntry(res.listing);
            const delivery = await repo.createDelivery({
                recipientCharId: charId,
                kind: 'item',
                source: res.listing.source,
                itemId: res.listing.itemId,
                itemKey: res.listing.itemKey,
                variation: res.listing.variation,
                quantity: res.listing.quantity,
                galleons: 0,
                reason: 'cancelled',
                refListingId: res.listing.id,
                metadata: enriched.metadata,
            });
            const msg = `Anúncio cancelado. Resgate ${res.listing.quantity}x ${enriched.label} na aba Entregas.`;
            sendNotify(player, 'Mercado Global', msg, 'info');
            const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
            return { ok: true, listing: enriched, delivery: enrichMarketEntry(delivery), message: msg, state };
        }));
    }

    async function claimDelivery(player, params = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'market_disabled', message: 'O Mercado Global está temporariamente fechado.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para resgatar entregas.' };
        }
        if (params.readOnly === true || params.fromEsc === true) {
            return { ok: false, code: 'esc_read_only', message: 'Consulta pelo ESC é somente leitura. Fale com o corretor do Mercado Global para resgatar.' };
        }
        const isServerNpc = params.fromNpc === true;
        if (!isServerNpc) {
            const sessCheck = checkNpcSessionAccess(player, activeChar, cfg);
            if (!sessCheck.ok) return sessCheck;
        }

        const charId = toCharId(activeChar.id);
        const deliveryId = toId(params.deliveryId);
        if (!deliveryId) {
            return { ok: false, code: 'invalid_delivery_id', message: 'Entrega inválida.' };
        }

        return withCharLock(charId, async () => {
            const claim = await repo.claimDelivery(deliveryId, charId);
            if (!claim.ok || !claim.delivery) {
                const existing = await repo.getDelivery(deliveryId);
                if (!existing || existing.recipientCharId !== charId) {
                    return { ok: false, code: 'delivery_not_found', message: 'Entrega não encontrada.' };
                }
                return { ok: false, code: 'delivery_already_claimed', message: 'Esta entrega já foi resgatada.' };
            }

            const delivery = enrichMarketEntry(claim.delivery);
            if (delivery.kind === 'galleons') {
                const credited = await bankingCredit(player, delivery.galleons, {
                    reference: `mktd:${delivery.id}:${charId}`,
                    memo: `Resgate Mercado Global #${delivery.id}`,
                    shop: { id: 'viccs_market', label: 'Mercado Global' },
                    deliveryId: delivery.id,
                });
                if (!credited) {
                    await repo.revertDeliveryToPending(deliveryId, charId);
                    return { ok: false, code: 'banking_credit_failed', message: 'Não foi possível creditar os Galeões agora. Tente novamente em instantes.' };
                }
                const msg = `Resgatado: ${delivery.galleons} G creditados em sua conta de Gringotts.`;
                sendNotify(player, 'Mercado Global', msg, 'success');
                const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
                return { ok: true, delivery, message: msg, state };
            }

            const bridge = resolveInventoryBridge();
            if (!bridge || typeof bridge.giveItemForVault !== 'function') {
                await repo.revertDeliveryToPending(deliveryId, charId);
                return { ok: false, code: 'inventory_bridge_unavailable', message: 'A ponte de inventário não está disponível neste servidor.' };
            }
            let giveRes;
            try {
                giveRes = await Promise.resolve(bridge.giveItemForVault(player, {
                    key: delivery.itemKey,
                    source: delivery.source,
                    itemId: delivery.itemId,
                    name: delivery.name || delivery.itemId,
                    label: delivery.label,
                    category: delivery.category,
                    icon: delivery.icon,
                    variation: delivery.variation,
                    metadata: delivery.metadata,
                    idempotencyKey: `mkt-claim:${delivery.id}`,
                    activeChar,
                }, delivery.quantity));
            } catch (err) {
                giveRes = { ok: false, code: 'inventory_give_error', message: err instanceof Error ? err.message : 'Mochila cheia ou sem espaço.' };
            }
            if (!giveRes?.ok) {
                await repo.revertDeliveryToPending(deliveryId, charId);
                const msg = `Não foi possível resgatar: ${giveRes?.message || 'mochila cheia ou pesada. Libere espaço e tente novamente.'}`;
                const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
                return { ok: false, code: giveRes?.code || 'inventory_give_failed', message: msg, state };
            }

            await callEmitRefresh(bridge, player);
            const msg = `Resgatado: ${delivery.quantity}x ${delivery.label}.`;
            sendNotify(player, 'Mercado Global', msg, 'success');
            const state = await buildStateForChar(player, activeChar, { fromNpc: isServerNpc });
            return { ok: true, delivery, message: msg, state };
        });
    }

    async function openMarketForNpc(player, { npcId = '', fromNpc = false } = {}) {
        const cfg = getCfg();
        if (!cfg.enabled) {
            return { ok: false, code: 'market_disabled', message: 'O Mercado Global está temporariamente fechado.' };
        }
        const activeChar = resolveActiveCharacter(player);
        if (!activeChar) {
            return { ok: false, code: 'no_character', message: 'Selecione um personagem para acessar o Mercado Global.' };
        }
        if (fromNpc === true) {
            recordNpcSession(player, activeChar, npcId);
        } else {
            const sessCheck = checkNpcSessionAccess(player, activeChar, cfg);
            if (!sessCheck.ok) return sessCheck;
        }
        const state = await buildStateForChar(player, activeChar, { readOnly: false, fromNpc: true });
        emitToPlayer(player, 'viccs:market:open', { ok: true, state });
        return { ok: true, state };
    }

    async function handleCharacterDeleted(characterId) {
        const cid = toCharId(characterId);
        if (!cid) return { ok: true, cancelledListings: 0, deletedDeliveries: 0, deletedOps: 0 };
        return withCharLock(cid, async () => {
            npcMarketSessions.delete(cid);
            const res = await repo.deleteCharacterMarketData(cid);
            charLocks.delete(cid);
            return { ok: true, ...res };
        });
    }

    return Object.freeze({
        getConfig: getCfg,
        sweepExpiredListings,
        listOrderBook,
        getState,
        getPriceDiscovery,
        createListing,
        buyListing,
        cancelListing,
        claimDelivery,
        openMarketForNpc,
        closeNpcSession,
        handleCharacterDeleted,
        checkNpcSessionAccess: (player) => {
            const activeChar = resolveActiveCharacter(player);
            if (!activeChar) return { ok: false, code: 'no_character', message: 'Selecione um personagem.' };
            return checkNpcSessionAccess(player, activeChar, getCfg());
        },
    });
}

module.exports = {
    DEFAULT_MARKET_CONFIG,
    extractMarketConfig,
    computeMarketFee,
    checkCurrencyAllowed,
    createMarketService,
};
