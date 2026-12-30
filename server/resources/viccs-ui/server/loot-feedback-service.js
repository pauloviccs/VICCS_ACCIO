// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Loot Feedback Service
// Arquivo: server/loot-feedback-service.js
// Descrição: Fonte única de nomes PT-BR, deduplicação entre
//            auto-loot / hmp-loot / adoção nativa e disparo de
//            toasts semânticos ('reward' / 'warning') com audit log.
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_AUTO_SUPPRESS_MS = 15000;
const DEFAULT_FAIL_COOLDOWN_MS = 10000;
const DEFAULT_DEDUPE_TAKE_MS = 3000;
const DEFAULT_REWARD_DURATION_MS = 3600;
const DEFAULT_WARNING_DURATION_MS = 3400;

const BASE_LOOT_LABELS = Object.freeze({
    galleons: 'Galeões',
    knuts: 'Galeões',
    leapingtoadstool_byproduct: 'Cogumelo Saltador',
    leapingtoadstool: 'Cogumelo Saltador',
    leaping_toadstool_caps: 'Cogumelo Saltador',
    wolf_byproduct: 'Subproduto de Lobo',
    woundcleaning: 'Poção Wiggenweld',
    wiggenweld_potion: 'Poção Wiggenweld',
    spider_fang: 'Presa de Aranha',
    spiderfang: 'Presa de Aranha',
    acromantula_venom: 'Veneno de Acromântula',
    moonstone: 'Pedra da Lua',
});

const CURRENCY_KEYS = new Set(['galleons', 'knuts']);

function normalizeItemKey(rawItemId) {
    const clean = String(rawItemId ?? '').trim().toLowerCase();
    if (!clean) return '';
    return clean.replace(/^native:/, '');
}

function humanizeItemId(rawItemId) {
    const stripped = String(rawItemId ?? '').trim().replace(/^native:/i, '');
    if (!stripped) return 'Item';
    const spaced = stripped
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!spaced) return 'Item';
    return spaced
        .split(' ')
        .map((word) => {
            if (!word) return '';
            const lower = word.toLowerCase();
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(' ');
}

function buildCatalogLabelMap(catalogEntries) {
    const map = new Map();
    if (!Array.isArray(catalogEntries)) return map;
    for (const entry of catalogEntries) {
        if (!entry || typeof entry !== 'object') continue;
        const label = String(entry.label || '').trim();
        if (!label) continue;
        const names = [entry.name, entry.id, entry.itemId, entry.nativeId];
        for (const n of names) {
            const norm = normalizeItemKey(n);
            if (!norm) continue;
            map.set(norm, label);
            map.set(norm.replace(/[_-]+/g, ''), label);
        }
        if (Array.isArray(entry.nativePatterns)) {
            for (const pat of entry.nativePatterns) {
                const rawPat = String(pat || '').trim().toLowerCase().replace(/^native:/, '');
                if (!rawPat || rawPat.includes('*')) continue;
                map.set(rawPat, label);
                map.set(rawPat.replace(/[_-]+/g, ''), label);
            }
        }
    }
    return map;
}

function formatLootItemLabel(itemId, catalogMap = null) {
    const norm = normalizeItemKey(itemId);
    if (!norm) return 'Item';
    if (BASE_LOOT_LABELS[norm]) return BASE_LOOT_LABELS[norm];
    const compact = norm.replace(/[_-]+/g, '');
    if (BASE_LOOT_LABELS[compact]) return BASE_LOOT_LABELS[compact];
    if (catalogMap && typeof catalogMap.get === 'function') {
        const hit = catalogMap.get(norm) || catalogMap.get(compact);
        if (hit) return hit;
    }
    return humanizeItemId(itemId);
}

function isCurrencyItem(itemId) {
    const norm = normalizeItemKey(itemId);
    return CURRENCY_KEYS.has(norm);
}

function normalizeLootItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    const grouped = new Map();
    for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue;
        const rawId = entry.itemId ?? entry.id ?? entry.name ?? entry.item;
        const itemId = String(rawId ?? '').trim();
        const norm = normalizeItemKey(itemId);
        if (!norm) continue;
        const rawCount = entry.count ?? entry.amount ?? entry.qty ?? entry.quantity;
        const count = Math.trunc(Number(rawCount));
        if (!Number.isFinite(count) || count <= 0) continue;
        const existing = grouped.get(norm);
        if (existing) {
            existing.count += count;
        } else {
            grouped.set(norm, { itemId, normItemId: norm, count });
        }
    }
    return Array.from(grouped.values());
}

function formatLootSummary(items, options = {}) {
    const catalogMap = options && options.catalogMap
        ? options.catalogMap
        : (Array.isArray(options?.catalogEntries) ? buildCatalogLabelMap(options.catalogEntries) : null);
    const normalized = normalizeLootItems(items);
    const parts = [];
    for (const item of normalized) {
        const label = isCurrencyItem(item.itemId) && item.count === 1
            ? 'Galeão'
            : formatLootItemLabel(item.itemId, catalogMap);
        if (isCurrencyItem(item.itemId)) {
            parts.push(`+${item.count} ${label}`);
        } else {
            parts.push(`+${item.count}x ${label}`);
        }
    }
    return parts.join(', ');
}

function translateFailureReason(reason, suppressedByAuto = false) {
    const key = String(reason || '').trim().toLowerCase();
    if (key === 'not_allowlisted' && suppressedByAuto) {
        return 'O espólio deste item já foi entregue automaticamente.';
    }
    if (key === 'not_allowlisted') {
        return 'Este item do mundo ainda não está liberado para coleta.';
    }
    if (key === 'rate_limited') {
        return 'Aguarde um instante antes de coletar mais deste item.';
    }
    if (key === 'max_count_exceeded') {
        return 'Limite de coleta atingido para este item.';
    }
    if (key === 'stale_native_delta') {
        return 'A coleta expirou antes de ser confirmada. Tente novamente.';
    }
    if (key === 'native_delta_not_found') {
        return 'Este espólio não está mais disponível no mundo.';
    }
    if (key === 'native_delta_not_allowed') {
        return 'Esta coleta não foi autorizada pelo servidor.';
    }
    if (key === 'player_disconnected') {
        return 'Coleta interrompida pela desconexão.';
    }
    return 'Não foi possível concluir a coleta deste item agora.';
}

function defaultTitleForSource(source) {
    const key = String(source || '').trim().toLowerCase();
    if (key === 'native') return 'Espólio Coletado';
    if (key === 'lootable' || key === 'spot' || key === 'hmp-loot') return 'Loot Coletado';
    return 'Item Coletado';
}

function parseMaybeJson(raw) {
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}

function createLootFeedbackService({
    events = null,
    getLootApi = null,
    getCatalogEntries = null,
    getItemsCatalog = null,
    notify = null,
    logger = null,
    now = () => Date.now(),
    resolvePlayer = null,
    autoSuppressMs = DEFAULT_AUTO_SUPPRESS_MS,
    failCooldownMs = DEFAULT_FAIL_COOLDOWN_MS,
    dedupeTakeMs = DEFAULT_DEDUPE_TAKE_MS,
} = {}) {
    const safeAutoSuppressMs = Math.max(0, Number(autoSuppressMs) || 0);
    const safeFailCooldownMs = Math.max(0, Number(failCooldownMs) || 0);
    const safeDedupeTakeMs = Math.max(0, Number(dedupeTakeMs) || 0);

    // Map<playerId, Map<normItemId, expiresAt>>
    const autoGrantedByPlayer = new Map();
    // Map<dedupeKey, ts>
    const recentTakes = new Map();
    // Map<`${playerId}:${normItemId}:${reason}`, lastTs>
    const failCooldownAt = new Map();

    let started = false;
    let lootUnsub = null;
    let eventDisposers = [];

    function resolveUnifiedLabel(itemId, fallbackMap = null) {
        if (typeof getItemsCatalog === 'function') {
            try {
                const api = getItemsCatalog();
                if (typeof api?.label === 'function') {
                    const hit = api.label(itemId, null);
                    if (hit && typeof hit === 'string' && hit.trim()) return hit.trim();
                }
            } catch (_) {}
        }
        return formatLootItemLabel(itemId, fallbackMap);
    }

    function getCatalogMap() {
        const base = typeof getCatalogEntries === 'function'
            ? (() => { try { return buildCatalogLabelMap(getCatalogEntries()); } catch (_) { return null; } })()
            : null;
        if (typeof getItemsCatalog !== 'function') return base;
        try {
            const api = getItemsCatalog();
            const list = typeof api?.list === 'function' ? api.list() : null;
            if (!Array.isArray(list) || list.length === 0) return base;
            const merged = new Map(base ? base.entries() : []);
            for (const item of list) {
                if (!item || !item.id || !item.label) continue;
                const label = String(item.label).trim();
                if (!label) continue;
                const norm = normalizeItemKey(item.id);
                if (norm) {
                    merged.set(norm, label);
                    merged.set(norm.replace(/[_-]+/g, ''), label);
                }
                if (Array.isArray(item.aliases)) {
                    for (const alias of item.aliases) {
                        const aNorm = normalizeItemKey(alias);
                        if (aNorm) {
                            merged.set(aNorm, label);
                            merged.set(aNorm.replace(/[_-]+/g, ''), label);
                        }
                    }
                }
            }
            return merged;
        } catch (_) {
            return base;
        }
    }

    function resolveTargetPlayer(payload) {
        if (payload?.player && typeof payload.player === 'object') return payload.player;
        const candidateId = payload?.playerId !== undefined && payload?.playerId !== null
            ? payload.playerId
            : (payload?.player !== undefined && payload?.player !== null ? payload.player : null);
        if (typeof resolvePlayer === 'function' && candidateId !== null) {
            try {
                return resolvePlayer(candidateId) || null;
            } catch (_) {
                return null;
            }
        }
        return null;
    }

    function pruneAutoGranted(playerId, ts) {
        const map = autoGrantedByPlayer.get(playerId);
        if (!map) return null;
        for (const [normId, expiresAt] of map.entries()) {
            if (expiresAt <= ts) map.delete(normId);
        }
        if (map.size === 0) {
            autoGrantedByPlayer.delete(playerId);
            return null;
        }
        return map;
    }

    function isAutoGranted(playerId, itemId, ts = now()) {
        const pid = Number(playerId);
        if (!Number.isFinite(pid)) return false;
        const map = pruneAutoGranted(pid, ts);
        if (!map) return false;
        const norm = normalizeItemKey(itemId);
        if (!norm) return false;
        const expiresAt = map.get(norm);
        return typeof expiresAt === 'number' && expiresAt > ts;
    }

    function recordAutoGranted({ playerId, drops, displayName = null, ts = now() } = {}) {
        const pid = Number(playerId);
        if (!Number.isFinite(pid) || safeAutoSuppressMs <= 0) return { recorded: 0 };
        const items = normalizeLootItems(drops);
        if (items.length === 0) return { recorded: 0 };
        const stamp = Number.isFinite(Number(ts)) ? Number(ts) : now();
        let map = autoGrantedByPlayer.get(pid);
        if (!map) {
            map = new Map();
            autoGrantedByPlayer.set(pid, map);
        }
        const expiresAt = stamp + safeAutoSuppressMs;
        for (const item of items) {
            map.set(item.normItemId, expiresAt);
        }
        logger?.debug?.(
            `[loot-feedback] autoGranted player=#${pid} source=${displayName || 'n/a'} items=${items.map((i) => `${i.normItemId}:${i.count}`).join(',')}`,
        );
        return { recorded: items.length };
    }

    function pruneRecentTakes(ts) {
        if (recentTakes.size === 0) return;
        for (const [k, prevTs] of recentTakes.entries()) {
            if (ts - prevTs >= safeDedupeTakeMs) recentTakes.delete(k);
        }
    }

    function handleLootCollected(rawPayload) {
        const payload = parseMaybeJson(rawPayload);
        if (!payload || typeof payload !== 'object') return { notified: false, reason: 'invalid_payload' };
        const player = resolveTargetPlayer(payload);
        if (!player || player.connected === false) return { notified: false, reason: 'player_invalid' };

        const ts = Number.isFinite(Number(payload.ts)) ? Number(payload.ts) : now();
        const items = normalizeLootItems(payload.items);
        if (items.length === 0) return { notified: false, reason: 'empty_items' };

        const source = String(payload.source || 'hmp-loot').trim().toLowerCase();
        const actorKey = payload.charId ?? payload.characterId ?? player.characterId ?? player.id;
        const takeKey = String(payload.key ?? payload.spotId ?? payload.adoptionId ?? '').trim();
        const sortedSig = items
            .map((i) => `${i.normItemId}:${i.count}`)
            .sort()
            .join('|');

        if (safeDedupeTakeMs > 0 && (takeKey || source !== 'native')) {
            pruneRecentTakes(ts);
            const dedupeKey = `${actorKey}:${takeKey || source}:${sortedSig}`;
            const prevTs = recentTakes.get(dedupeKey);
            if (typeof prevTs === 'number' && ts - prevTs < safeDedupeTakeMs) {
                return { notified: false, reason: 'deduped_take' };
            }
            recentTakes.set(dedupeKey, ts);
        }

        const filtered = items.filter((item) => !isAutoGranted(player.id, item.normItemId, ts));
        if (filtered.length === 0) {
            return { notified: false, reason: 'suppressed_auto_loot' };
        }

        const catalogMap = getCatalogMap();
        const summary = formatLootSummary(filtered, { catalogMap });
        if (!summary) return { notified: false, reason: 'empty_summary' };

        const title = String(payload.title || '').trim() || defaultTitleForSource(source);
        const sent = typeof notify === 'function'
            ? Boolean(notify(player, {
                title,
                description: summary,
                tone: 'reward',
                duration: DEFAULT_REWARD_DURATION_MS,
            }))
            : false;

        logger?.info?.(
            `[loot-feedback] collected player=#${player.id} source=${source} items=${filtered.map((i) => `${i.normItemId}:${i.count}`).join(',')} summary="${summary}"`,
        );

        return { notified: sent, items: filtered, summary };
    }

    function handleLootFailed(rawPayload) {
        const payload = parseMaybeJson(rawPayload);
        if (!payload || typeof payload !== 'object') return { notified: false, reason: 'invalid_payload' };
        const player = resolveTargetPlayer(payload);
        if (!player || player.connected === false) return { notified: false, reason: 'player_invalid' };

        const ts = Number.isFinite(Number(payload.ts)) ? Number(payload.ts) : now();
        const rawItemId = String(payload.itemId || '').trim();
        const normItemId = normalizeItemKey(rawItemId);
        const reason = String(payload.reason || 'unknown').trim().toLowerCase();

        const cooldownKey = `${player.id}:${normItemId || 'none'}:${reason}`;
        if (safeFailCooldownMs > 0) {
            for (const [k, prevTs] of failCooldownAt.entries()) {
                if (ts - prevTs >= safeFailCooldownMs) failCooldownAt.delete(k);
            }
        }
        const lastTs = failCooldownAt.get(cooldownKey);
        if (safeFailCooldownMs > 0 && typeof lastTs === 'number' && ts - lastTs < safeFailCooldownMs) {
            return { notified: false, reason: 'cooldown' };
        }
        failCooldownAt.set(cooldownKey, ts);

        const suppressedByAuto = normItemId ? isAutoGranted(player.id, normItemId, ts) : false;
        const description = translateFailureReason(reason, suppressedByAuto);

        const sent = typeof notify === 'function'
            ? Boolean(notify(player, {
                title: 'Coleta Indisponível',
                description,
                tone: 'warning',
                duration: DEFAULT_WARNING_DURATION_MS,
            }))
            : false;

        logger?.warn?.(
            `[loot-feedback] rejected player=#${player.id} source=${String(payload.source || 'native')} item=${normItemId || 'n/a'} reason=${reason} autoSuppressed=${suppressedByAuto}${payload.detail ? ` detail="${String(payload.detail)}"` : ''}`,
        );

        return { notified: sent, reason, description, suppressedByAuto };
    }

    function attachLootApi() {
        if (lootUnsub || typeof getLootApi !== 'function') return false;
        let lootApi = null;
        try {
            lootApi = getLootApi();
        } catch (_) {
            lootApi = null;
        }
        if (typeof lootApi?.lootables?.onTaken !== 'function') return false;
        try {
            const unsub = lootApi.lootables.onTaken((record) => {
                handleLootCollected({
                    player: record?.player,
                    items: record?.items,
                    source: 'lootable',
                    key: record?.key,
                    charId: record?.characterId,
                    ts: record?.takenAt ?? now(),
                });
            });
            lootUnsub = typeof unsub === 'function' ? unsub : () => {};
            return true;
        } catch (err) {
            logger?.warn?.(`[loot-feedback] falha ao assinar hmp-loot.lootables.onTaken: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    function bindEvent(eventName, handler) {
        if (!events || typeof events.on !== 'function') return;
        const ret = events.on(eventName, handler);
        if (typeof ret === 'function') {
            eventDisposers.push(ret);
        } else {
            eventDisposers.push(() => {
                if (typeof events.off === 'function') {
                    try { events.off(eventName, handler); } catch (_) {}
                }
            });
        }
    }

    function start() {
        if (started) return false;
        started = true;
        attachLootApi();
        bindEvent('hmp:loot:spotTaken', (payload) => {
            const data = parseMaybeJson(payload);
            if (!data || typeof data !== 'object') return;
            handleLootCollected({
                player: data.player,
                items: data.items,
                source: 'spot',
                key: data.spotId ?? data.key,
                charId: data.characterId,
                ts: data.takenAt ?? now(),
            });
        });
        bindEvent('viccs:loot:collected', (payload) => {
            handleLootCollected(payload);
        });
        bindEvent('viccs:loot:collectFailed', (payload) => {
            handleLootFailed(payload);
        });
        bindEvent('viccs:loot:autoGranted', (payload) => {
            const data = parseMaybeJson(payload);
            if (!data || typeof data !== 'object') return;
            recordAutoGranted(data);
        });
        return true;
    }

    function detachLootApi() {
        if (!lootUnsub) return false;
        try { lootUnsub(); } catch (_) {}
        lootUnsub = null;
        return true;
    }

    function stop() {
        if (!started && !lootUnsub && eventDisposers.length === 0) return false;
        detachLootApi();
        for (const dispose of eventDisposers) {
            try { dispose(); } catch (_) {}
        }
        eventDisposers = [];
        autoGrantedByPlayer.clear();
        recentTakes.clear();
        failCooldownAt.clear();
        started = false;
        return true;
    }

    function clearPlayer(playerOrId) {
        const pid = Number(typeof playerOrId === 'object' && playerOrId !== null ? playerOrId.id : playerOrId);
        if (!Number.isFinite(pid)) return;
        autoGrantedByPlayer.delete(pid);
        const prefix = `${pid}:`;
        for (const k of Array.from(failCooldownAt.keys())) {
            if (k.startsWith(prefix)) failCooldownAt.delete(k);
        }
        for (const k of Array.from(recentTakes.keys())) {
            if (k.startsWith(prefix)) recentTakes.delete(k);
        }
    }

    return Object.freeze({
        start,
        stop,
        attachLootApi,
        detachLootApi,
        clearPlayer,
        recordAutoGranted,
        isAutoGranted,
        handleLootCollected,
        handleLootFailed,
        formatLootItemLabel: (itemId) => resolveUnifiedLabel(itemId, getCatalogMap()),
        formatLootSummary: (items) => formatLootSummary(items, { catalogMap: getCatalogMap() }),
    });
}

module.exports = {
    createLootFeedbackService,
    formatLootItemLabel,
    formatLootSummary,
};
