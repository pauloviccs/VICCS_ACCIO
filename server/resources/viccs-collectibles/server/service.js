// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Colecionáveis, Desafios e Baús Idempotentes
// Arquivo: server/service.js
// Descrição: Cálculo puro 0-100%, anti-farm, concessão idempotente
//            de descobertas/baús/desafios e bloqueio server-authoritative.
// ═══════════════════════════════════════════════════════════════

'use strict';

function clampPct(done, total) {
    const t = Math.max(0, Math.trunc(Number(total) || 0));
    if (t === 0) return 0;
    const d = Math.max(0, Math.min(t, Math.trunc(Number(done) || 0)));
    return Math.max(0, Math.min(100, Math.round((d / t) * 100)));
}

function normalizeCharId(target) {
    if (typeof target === 'number' || typeof target === 'string') {
        const n = Math.trunc(Number(target));
        return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }
    if (target && typeof target === 'object') {
        const n = Math.trunc(Number(target.characterId || target.id || 0));
        return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }
    return 0;
}

function sanitizeRefSegment(value, fallback = 'unknown') {
    const raw = String(value ?? '').trim();
    if (!raw) return fallback;
    const clean = raw.replace(/[^A-Za-z0-9_.-]/g, '_');
    if (clean.length <= 96) return clean;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
        h ^= raw.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const suffix = (h >>> 0).toString(16).padStart(8, '0');
    return `${clean.slice(0, 87)}_${suffix}`;
}

function buildFieldGuideEntryKey(prefix, rawId) {
    const seg = sanitizeRefSegment(rawId);
    const maxSeg = 96 - prefix.length - 1;
    if (seg.length <= maxSeg) return `${prefix}:${seg}`;
    const hashPart = seg.slice(-9);
    return `${prefix}:${seg.slice(0, Math.max(1, maxSeg - hashPart.length))}${hashPart}`;
}

/**
 * Cálculo puro 0–100% por categoria, desafio e progresso geral.
 */
function computeCompletionSnapshot({
    catalog,
    progressRows = [],
    challengeClaims = [],
    chestClaims = [],
} = {}) {
    const discoveredByCat = new Map();
    const countByCatKey = new Map();

    for (const row of (Array.isArray(progressRows) ? progressRows : [])) {
        const cat = String(row?.category || '').trim().toLowerCase();
        const key = String(row?.entry_key ?? row?.entryKey ?? '').trim();
        const cnt = Math.max(1, Math.trunc(Number(row?.count) || 1));
        if (!cat || !key) continue;
        if (!discoveredByCat.has(cat)) discoveredByCat.set(cat, new Set());
        discoveredByCat.get(cat).add(key);
        countByCatKey.set(`${cat}:${key}`, cnt);
    }

    const claimedSet = new Set();
    for (const row of (Array.isArray(challengeClaims) ? challengeClaims : [])) {
        const id = String(row?.challenge_id ?? row?.challengeId ?? '').trim();
        if (id) claimedSet.add(id);
    }

    const chestKeySet = new Set();
    for (const row of (Array.isArray(chestClaims) ? chestClaims : [])) {
        const k = String(row?.chest_key ?? row?.chestKey ?? '').trim();
        if (k) chestKeySet.add(k);
    }

    let overallDone = 0;
    let overallTotal = 0;
    const categorySnapshots = [];
    const categoryDoneMap = new Map();

    for (const cat of (catalog?.categories || [])) {
        const entryList = Array.isArray(cat.entries) ? cat.entries : [];
        const entryKeySet = new Set(entryList.map((e) => e.key));
        const discoveredSet = discoveredByCat.get(cat.id) || new Set();

        const entries = entryList.map((entry) => {
            const unlocked = discoveredSet.has(entry.key)
                || (cat.id === 'exploration' && entry.kind === 'chest' && chestKeySet.has(entry.chestKey));
            const count = unlocked
                ? Math.max(1, countByCatKey.get(`${cat.id}:${entry.key}`) || 1)
                : 0;
            return {
                key: entry.key,
                label: entry.label,
                icon: entry.icon,
                ...(entry.kind ? { kind: entry.kind } : {}),
                ...(entry.rarity ? { rarity: entry.rarity } : {}),
                unlocked,
                count,
            };
        });

        const done = entries.filter((e) => e.unlocked).length;
        const total = entries.length;
        const pct = clampPct(done, total);

        // Para desafio de categoria, também preserva chaves conhecidas do conjunto oficial
        const doneKeySet = new Set(entries.filter((e) => e.unlocked).map((e) => e.key));
        for (const key of discoveredSet) {
            if (entryKeySet.has(key)) doneKeySet.add(key);
        }
        categoryDoneMap.set(cat.id, { done, total, doneKeySet });

        overallDone += done;
        overallTotal += total;

        categorySnapshots.push({
            id: cat.id,
            label: cat.label,
            icon: cat.icon,
            done,
            total,
            pct,
            entries,
            challenges: [],
        });
    }

    const challengeSnapshots = [];
    let challengesDone = 0;

    for (const ch of (catalog?.challenges || [])) {
        const catInfo = categoryDoneMap.get(ch.category) || { done: 0, total: 0, doneKeySet: new Set() };
        let current = 0;
        if (ch.mode === 'chests') {
            current = chestKeySet.size;
        } else if (Array.isArray(ch.entryKeys) && ch.entryKeys.length > 0) {
            current = ch.entryKeys.filter((k) => catInfo.doneKeySet.has(k)).length;
        } else {
            current = catInfo.done;
        }

        const target = Math.max(1, Math.trunc(Number(ch.target) || 1));
        const completed = current >= target;
        const claimed = claimedSet.has(ch.id);
        if (completed) challengesDone += 1;

        const snap = {
            id: ch.id,
            category: ch.category,
            title: ch.title,
            description: ch.description,
            icon: ch.icon,
            current: Math.min(current, target),
            target,
            pct: clampPct(current, target),
            xpReward: Math.max(0, Math.trunc(Number(ch.xpReward) || 0)),
            completed,
            claimed,
        };
        challengeSnapshots.push(snap);

        const targetCatSnap = categorySnapshots.find((c) => c.id === ch.category);
        if (targetCatSnap) targetCatSnap.challenges.push(snap);
    }

    let fieldGuidePages = 0;
    let fieldGuideCollections = 0;
    for (const key of (discoveredByCat.get('collectibles') || new Set())) {
        if (key.startsWith('fgpage:')) fieldGuidePages += 1;
        else if (key.startsWith('fgcol:')) fieldGuideCollections += 1;
    }

    return {
        overall: {
            done: overallDone,
            total: overallTotal,
            pct: clampPct(overallDone, overallTotal),
        },
        categories: categorySnapshots,
        challenges: {
            done: challengesDone,
            total: challengeSnapshots.length,
            pct: clampPct(challengesDone, challengeSnapshots.length),
            items: challengeSnapshots,
        },
        chestsOpened: chestKeySet.size,
        fieldGuide: {
            pages: fieldGuidePages,
            collections: fieldGuideCollections,
            total: fieldGuidePages + fieldGuideCollections,
        },
    };
}

function createAntiFarmLimiter(config = {}, nowFn = () => Date.now()) {
    const state = new Map(); // Map<`${charId}:${bucket}`, { lastAt: number, timestamps: number[] }>

    function checkAndConsume(characterId, bucket, { cooldownMs = 0, maxPerMinute = 60 } = {}) {
        const key = `${characterId}:${bucket}`;
        const now = nowFn();
        let entry = state.get(key);
        if (!entry) {
            entry = { lastAt: 0, timestamps: [] };
            state.set(key, entry);
        }

        if (cooldownMs > 0 && entry.lastAt > 0 && (now - entry.lastAt) < cooldownMs) {
            return { allowed: false, reason: 'cooldown', retryAfterMs: cooldownMs - (now - entry.lastAt) };
        }

        const cutoff = now - 60_000;
        entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
        if (maxPerMinute > 0 && entry.timestamps.length >= maxPerMinute) {
            return { allowed: false, reason: 'rate_limit', retryAfterMs: Math.max(0, 60_000 - (now - entry.timestamps[0])) };
        }

        entry.lastAt = now;
        entry.timestamps.push(now);
        return { allowed: true, reason: null, retryAfterMs: 0 };
    }

    function clearPlayer(characterId) {
        const prefix = `${characterId}:`;
        for (const k of Array.from(state.keys())) {
            if (k.startsWith(prefix)) state.delete(k);
        }
    }

    return { checkAndConsume, clearPlayer };
}

function createCollectiblesService({
    database,
    catalogProvider,
    config = {},
    getXpApi = () => null,
    resolveCharacterId = (playerOrId) => normalizeCharId(playerOrId),
    resolveOnlinePlayer = () => null,
    events = null,
    notify = null,
    logger = null,
    nowFn = () => Date.now(),
} = {}) {
    let currentConfig = config && typeof config === 'object' ? config : {};
    const limiter = createAntiFarmLimiter(currentConfig.antiFarm || {}, nowFn);
    const seenFieldGuideByChar = new Map(); // Map<charId, Set<entryKey>>

    function getSeenFieldGuideSet(charId) {
        let set = seenFieldGuideByChar.get(charId);
        if (!set) {
            set = new Set();
            seenFieldGuideByChar.set(charId, set);
        }
        return set;
    }

    function emitRewardToast(player, characterId, toast, metadata = {}) {
        try {
            events?.emit?.('viccs:collectibles:reward', {
                characterId,
                playerId: player?.id ?? null,
                ...toast,
                ...metadata,
            });
        } catch (_) {}
        if (player && typeof notify === 'function') {
            try {
                notify(player, toast);
            } catch (_) {}
        }
    }

    function setConfig(nextConfig) {
        if (nextConfig && typeof nextConfig === 'object') {
            currentConfig = nextConfig;
        }
        return currentConfig;
    }

    function getCatalog() {
        return typeof catalogProvider === 'function' ? catalogProvider() : catalogProvider;
    }

    function isEnabled(toggleKey = null) {
        if (currentConfig.featureToggles?.enabled === false) return false;
        if (toggleKey && currentConfig.featureToggles?.[toggleKey] === false) return false;
        return true;
    }

    async function grantXpSafe({ characterId, player = null, source, amount, reason, reference, metadata = {} }) {
        if (currentConfig.featureToggles?.grantXp === false) {
            return { ok: false, skipped: true, reason: 'xp_disabled' };
        }
        const xpApi = getXpApi?.();
        if (!xpApi || typeof xpApi.grant !== 'function') {
            return { ok: false, skipped: true, reason: 'xp_api_unavailable' };
        }
        try {
            return await xpApi.grant({
                characterId,
                player,
                source,
                amount,
                reason,
                reference,
                metadata,
            });
        } catch (error) {
            logger?.warn?.(`[viccs-collectibles] Falha ao conceder XP (${reference}): ${error instanceof Error ? error.message : String(error)}`);
            return { ok: false, skipped: false, reason: 'xp_grant_error' };
        }
    }

    async function getProgress(target) {
        const charId = normalizeCharId(resolveCharacterId(target) || target);
        const catalog = getCatalog();
        if (!charId) {
            return { characterId: 0, ...computeCompletionSnapshot({ catalog }) };
        }
        const [progressRows, challengeClaims, chestClaims] = await Promise.all([
            database.listProgress(charId),
            database.listChallengeClaims(charId),
            database.listChestClaims(charId),
        ]);
        return {
            characterId: charId,
            ...computeCompletionSnapshot({ catalog, progressRows, challengeClaims, chestClaims }),
        };
    }

    async function evaluateAndClaimChallenges(characterId, player = null) {
        const catalog = getCatalog();
        const [progressRows, challengeClaims, chestClaims] = await Promise.all([
            database.listProgress(characterId),
            database.listChallengeClaims(characterId),
            database.listChestClaims(characterId),
        ]);
        const snapshot = computeCompletionSnapshot({ catalog, progressRows, challengeClaims, chestClaims });
        const newlyClaimed = [];

        for (const ch of snapshot.challenges.items) {
            if (!ch.completed || ch.claimed) continue;
            const xpRef = `challenge:${sanitizeRefSegment(ch.id)}:${characterId}`;
            const xpAmount = ch.xpReward > 0
                ? ch.xpReward
                : Math.max(0, Math.trunc(Number(currentConfig.xp?.challengeCompleteBonus ?? 150)));
            const claimRes = await database.claimChallenge({
                characterId,
                challengeId: ch.id,
                xpAwarded: xpAmount,
                xpReference: xpRef,
            });
            if (!claimRes.claimed) continue;

            let xpResult = null;
            if (xpAmount > 0) {
                xpResult = await grantXpSafe({
                    characterId,
                    player,
                    source: 'milestone_completed',
                    amount: xpAmount,
                    reason: `Desafio concluído: ${ch.title}`,
                    reference: xpRef,
                    metadata: { challengeId: ch.id, category: ch.category },
                });
            }

            const item = { challengeId: ch.id, title: ch.title, xpAwarded: xpAmount, xpReference: xpRef, xpResult };
            newlyClaimed.push(item);
            try {
                events?.emit?.('viccs:collectibles:challengeCompleted', {
                    characterId,
                    playerId: player?.id ?? null,
                    ...item,
                });
            } catch (_) {}
        }

        return { snapshot, newlyClaimed };
    }

    async function handleResourceHarvest(payload = {}) {
        if (!isEnabled('recordExploration') && !isEnabled('recordCollectibles')) {
            return { ok: false, reason: 'disabled' };
        }
        const player = payload.player || resolveOnlinePlayer?.(payload.playerId);
        const charId = normalizeCharId(payload.characterId || resolveCharacterId(player));
        if (!charId) return { ok: false, reason: 'invalid_character' };

        const catalog = getCatalog();
        const zoneId = sanitizeRefSegment(payload.zoneId, 'world');
        const nodeId = sanitizeRefSegment(payload.nodeId ?? payload.nodePoolId ?? payload.itemId, 'node');
        const ts = Math.trunc(Number(payload.timestamp || nowFn()));
        const itemId = String(payload.itemId || '').trim();
        const recorded = [];

        if (isEnabled('recordCollectibles') && itemId) {
            const colKey = catalog.resolveCollectibleKey(itemId);
            if (colKey) {
                const res = await database.recordProgress({
                    characterId: charId,
                    category: 'collectibles',
                    entryKey: colKey,
                    delta: Math.max(1, Math.trunc(Number(payload.amount) || 1)),
                    source: 'harvest',
                    metadata: { zoneId, nodeId },
                });
                if (res.ok) recorded.push(res);
            }
        }

        if (isEnabled('recordExploration') && itemId) {
            const veinKey = catalog.resolveExplorationVeinKey(itemId);
            if (veinKey) {
                const res = await database.recordProgress({
                    characterId: charId,
                    category: 'exploration',
                    entryKey: veinKey,
                    delta: 1,
                    source: 'harvest',
                    metadata: { zoneId, nodeId },
                });
                if (res.ok) recorded.push(res);
            }
        }

        const antiFarm = currentConfig.antiFarm || {};
        const limitCheck = limiter.checkAndConsume(charId, 'harvest', {
            cooldownMs: Math.max(0, Number(antiFarm.harvestCooldownMs ?? 1500)),
            maxPerMinute: Math.max(1, Number(antiFarm.maxHarvestXpPerMinute ?? 20)),
        });

        let xpResult = null;
        if (limitCheck.allowed) {
            const reference = `harvest:${zoneId}:${nodeId}:${ts}:${charId}`;
            xpResult = await grantXpSafe({
                characterId: charId,
                player,
                source: 'item_collected',
                amount: Math.max(1, Math.trunc(Number(currentConfig.xp?.itemCollected ?? 10))),
                reason: `Coleta de recurso: ${itemId || nodeId}`,
                reference,
                metadata: { zoneId, nodeId, itemId, amount: Number(payload.amount) || 1 },
            });
        }

        const { newlyClaimed } = await evaluateAndClaimChallenges(charId, player);
        return {
            ok: true,
            characterId: charId,
            recorded,
            xpGranted: Boolean(xpResult?.granted),
            xpThrottled: !limitCheck.allowed,
            xpResult,
            challengesCompleted: newlyClaimed,
        };
    }

    async function handleMobKilled(payload = {}) {
        if (!isEnabled('recordCombat')) {
            return { ok: false, reason: 'disabled' };
        }
        const player = payload.player || resolveOnlinePlayer?.(payload.playerId);
        const charId = normalizeCharId(payload.characterId || resolveCharacterId(player));
        if (!charId) return { ok: false, reason: 'invalid_character' };

        const catalog = getCatalog();
        const zoneId = sanitizeRefSegment(payload.zoneId, 'world');
        const npcId = sanitizeRefSegment(payload.npcId ?? payload.spawnerId ?? payload.archetypeId, 'mob');
        const ts = Math.trunc(Number(payload.timestamp || nowFn()));
        const archetypeId = String(payload.archetypeId || '').trim();
        const recorded = [];

        const combatKey = catalog.resolveCombatEntryKey(archetypeId);
        if (combatKey) {
            const res = await database.recordProgress({
                characterId: charId,
                category: 'combat',
                entryKey: combatKey,
                delta: 1,
                source: 'mob_killed',
                metadata: { zoneId, npcId, archetypeId },
            });
            if (res.ok) recorded.push(res);
        }

        if (isEnabled('recordCollectibles') && Array.isArray(payload.drops)) {
            for (const drop of payload.drops) {
                const colKey = catalog.resolveCollectibleKey(drop?.itemId);
                if (!colKey) continue;
                const res = await database.recordProgress({
                    characterId: charId,
                    category: 'collectibles',
                    entryKey: colKey,
                    delta: Math.max(1, Math.trunc(Number(drop.amount || drop.count) || 1)),
                    source: 'mob_drop',
                    metadata: { zoneId, archetypeId },
                });
                if (res.ok) recorded.push(res);
            }
        }

        const antiFarm = currentConfig.antiFarm || {};
        const limitCheck = limiter.checkAndConsume(charId, 'mob', {
            cooldownMs: Math.max(0, Number(antiFarm.mobKillCooldownMs ?? 500)),
            maxPerMinute: Math.max(1, Number(antiFarm.maxMobXpPerMinute ?? 30)),
        });

        let xpResult = null;
        if (limitCheck.allowed) {
            const reference = `mob:${zoneId}:${npcId}:${ts}:${charId}`;
            xpResult = await grantXpSafe({
                characterId: charId,
                player,
                source: 'mob_defeated',
                amount: Math.max(1, Math.trunc(Number(currentConfig.xp?.mobDefeated ?? 25))),
                reason: `Criatura derrotada: ${archetypeId || npcId}`,
                reference,
                metadata: { zoneId, npcId, archetypeId, level: Number(payload.level) || 1 },
            });
        }

        const { newlyClaimed } = await evaluateAndClaimChallenges(charId, player);
        return {
            ok: true,
            characterId: charId,
            recorded,
            xpGranted: Boolean(xpResult?.granted),
            xpThrottled: !limitCheck.allowed,
            xpResult,
            challengesCompleted: newlyClaimed,
        };
    }

    async function handleChestTaken(payload = {}) {
        if (!isEnabled('recordChests')) {
            return { ok: false, reason: 'disabled' };
        }
        const player = payload.player || resolveOnlinePlayer?.(payload.playerId);
        const charId = normalizeCharId(payload.characterId || resolveCharacterId(player));
        if (!charId) return { ok: false, reason: 'invalid_character' };

        const rawChestKey = String(payload.chestKey || payload.key || payload.spotId || '').trim();
        if (!rawChestKey) return { ok: false, reason: 'missing_chest_key' };
        const sourceKind = String(payload.sourceKind || 'lootable').trim().slice(0, 32);
        const chestKey = rawChestKey.slice(0, 128);
        const xpAmount = Math.max(0, Math.trunc(Number(currentConfig.xp?.chestOpened ?? 100)));
        const reference = `chest:${sanitizeRefSegment(chestKey, 'chest')}:${charId}`;

        // 1x por personagem garantido por PRIMARY KEY (character_id, chest_key)
        const claimRes = await database.claimChest({
            characterId: charId,
            chestKey,
            sourceKind,
            xpAwarded: xpAmount,
            xpReference: reference,
        });

        const catalog = getCatalog();
        const recorded = [];
        if (isEnabled('recordCollectibles') && Array.isArray(payload.items)) {
            for (const item of payload.items) {
                const colKey = catalog.resolveCollectibleKey(item?.itemId || item?.name);
                if (!colKey) continue;
                const res = await database.recordProgress({
                    characterId: charId,
                    category: 'collectibles',
                    entryKey: colKey,
                    delta: Math.max(1, Math.trunc(Number(item?.count || item?.amount) || 1)),
                    source: 'chest',
                    metadata: { chestKey },
                });
                if (res.ok) recorded.push(res);
            }
        }

        if (claimRes.alreadyClaimed) {
            return {
                ok: true,
                characterId: charId,
                chestKey,
                duplicate: true,
                xpGranted: false,
                recorded,
                challengesCompleted: [],
            };
        }

        if (isEnabled('recordExploration')) {
            const res = await database.recordProgress({
                characterId: charId,
                category: 'exploration',
                entryKey: `chest:${chestKey}`.slice(0, 96),
                delta: 1,
                source: sourceKind,
                metadata: { chestKey },
            });
            if (res.ok) recorded.push(res);
        }

        let xpResult = null;
        if (xpAmount > 0) {
            xpResult = await grantXpSafe({
                characterId: charId,
                player,
                source: 'item_collected',
                amount: xpAmount,
                reason: `Baú oficial aberto: ${chestKey}`,
                reference,
                metadata: { chestKey, sourceKind },
            });
        }

        const { newlyClaimed } = await evaluateAndClaimChallenges(charId, player);
        return {
            ok: true,
            characterId: charId,
            chestKey,
            duplicate: false,
            xpGranted: Boolean(xpResult?.granted),
            xpResult,
            recorded,
            challengesCompleted: newlyClaimed,
        };
    }

    async function handleBeastCaptured(payload = {}) {
        if (!isEnabled('recordBeasts')) {
            return { ok: false, reason: 'disabled' };
        }
        const player = payload.player || resolveOnlinePlayer?.(payload.playerId);
        const charId = normalizeCharId(payload.characterId || resolveCharacterId(player));
        if (!charId) return { ok: false, reason: 'invalid_character' };

        const beast = payload.beast || {};
        const species = String(beast.species || payload.species || '').trim();
        if (!species) return { ok: false, reason: 'missing_species' };

        const catalog = getCatalog();
        const beastKey = catalog.resolveBeastKey(species) || species.slice(0, 96);
        const recorded = [];

        const res = await database.recordProgress({
            characterId: charId,
            category: 'beasts',
            entryKey: beastKey,
            delta: 1,
            source: 'beast_captured',
            metadata: { species, uid: beast.uid || null },
        });
        if (res.ok) recorded.push(res);

        const antiFarm = currentConfig.antiFarm || {};
        const limitCheck = limiter.checkAndConsume(charId, 'beast', {
            cooldownMs: Math.max(0, Number(antiFarm.beastCaptureCooldownMs ?? 1000)),
            maxPerMinute: Math.max(1, Number(antiFarm.maxBeastXpPerMinute ?? 15)),
        });

        let xpResult = null;
        const beastXp = Math.max(0, Math.trunc(Number(currentConfig.xp?.beastCaptured ?? 30)));
        if (limitCheck.allowed && beastXp > 0) {
            const uidSeg = sanitizeRefSegment(beast.uid || nowFn(), 'capture');
            const reference = `beast:${sanitizeRefSegment(beastKey, 'beast')}:${uidSeg}:${charId}`;
            xpResult = await grantXpSafe({
                characterId: charId,
                player,
                source: 'item_collected',
                amount: beastXp,
                reason: `Fera mágica capturada: ${species}`,
                reference,
                metadata: { species, uid: beast.uid || null },
            });
        }

        const { newlyClaimed } = await evaluateAndClaimChallenges(charId, player);
        return {
            ok: true,
            characterId: charId,
            species: beastKey,
            recorded,
            xpGranted: Boolean(xpResult?.granted),
            xpThrottled: !limitCheck.allowed,
            xpResult,
            challengesCompleted: newlyClaimed,
        };
    }

    async function handleFieldGuideUpdated(payload = {}) {
        if (!isEnabled('recordCollectibles')) {
            return { ok: false, reason: 'disabled' };
        }
        const player = payload.player || resolveOnlinePlayer?.(payload.playerId);
        const charId = normalizeCharId(payload.characterId || resolveCharacterId(player));
        if (!charId) return { ok: false, reason: 'invalid_character' };

        const newPages = Array.isArray(payload.newPages) ? payload.newPages : [];
        const newCollections = Array.isArray(payload.newCollections) ? payload.newCollections : [];
        const seen = getSeenFieldGuideSet(charId);

        const pageXp = Math.max(0, Math.trunc(Number(currentConfig.xp?.fieldGuidePage ?? 45)));
        const colXp = Math.max(0, Math.trunc(Number(currentConfig.xp?.fieldGuideCollection ?? 50)));

        const recorded = [];
        const pagesAwarded = [];
        const collectionsAwarded = [];
        let duplicatesSkipped = 0;
        let xpTotalGranted = 0;

        for (const page of newPages) {
            const pageId = String(typeof page === 'string' ? page : page?.id || '').trim();
            if (!pageId) continue;
            const entryKey = buildFieldGuideEntryKey('fgpage', pageId);
            if (seen.has(entryKey)) {
                duplicatesSkipped += 1;
                continue;
            }
            const res = await database.recordProgress({
                characterId: charId,
                category: 'collectibles',
                entryKey,
                delta: 1,
                source: 'field_guide_page',
                metadata: { pageId, count: Math.max(1, Math.trunc(Number(page?.count || 1))) },
            });
            if (res?.ok === false) continue;
            seen.add(entryKey);
            if (res?.alreadyExisted === true || res?.isNew === false) {
                duplicatesSkipped += 1;
                continue;
            }
            recorded.push(res);

            const rawPageRef = `${entryKey}:${charId}`;
            const reference = rawPageRef.length <= 96
                ? rawPageRef
                : `${buildFieldGuideEntryKey('fgpage', `${pageId}:${charId}`).slice(0, Math.max(1, 95 - String(charId).length))}:${charId}`.slice(0, 96);
            let xpResult = null;
            if (pageXp > 0) {
                xpResult = await grantXpSafe({
                    characterId: charId,
                    player,
                    source: 'item_collected',
                    amount: pageXp,
                    reason: `Página do Guia descoberta: ${pageId}`,
                    reference,
                    metadata: { kind: 'field_guide_page', pageId },
                });
            }

            if (xpResult?.granted) {
                xpTotalGranted += pageXp;
                pagesAwarded.push({ id: pageId, entryKey, reference, xpAwarded: pageXp });
                emitRewardToast(
                    player,
                    charId,
                    {
                        tone: 'reward',
                        title: 'Guia de Campo',
                        description: `+${pageXp} XP · Nova página descoberta`,
                    },
                    { kind: 'field_guide_page', id: pageId, entryKey, reference, xpAwarded: pageXp },
                );
            } else if (xpResult?.duplicate) {
                duplicatesSkipped += 1;
            }
        }

        for (const col of newCollections) {
            const colId = String(typeof col === 'string' ? col : col?.id || '').trim();
            if (!colId) continue;
            const entryKey = buildFieldGuideEntryKey('fgcol', colId);
            if (seen.has(entryKey)) {
                duplicatesSkipped += 1;
                continue;
            }
            const res = await database.recordProgress({
                characterId: charId,
                category: 'collectibles',
                entryKey,
                delta: 1,
                source: 'field_guide_collection',
                metadata: { colId, category: col?.category || null, subcategory: col?.subcategory || null },
            });
            if (res?.ok === false) continue;
            seen.add(entryKey);
            if (res?.alreadyExisted === true || res?.isNew === false) {
                duplicatesSkipped += 1;
                continue;
            }
            recorded.push(res);

            const rawColRef = `${entryKey}:${charId}`;
            const reference = rawColRef.length <= 96
                ? rawColRef
                : `${buildFieldGuideEntryKey('fgcol', `${colId}:${charId}`).slice(0, Math.max(1, 95 - String(charId).length))}:${charId}`.slice(0, 96);
            let xpResult = null;
            if (colXp > 0) {
                xpResult = await grantXpSafe({
                    characterId: charId,
                    player,
                    source: 'item_collected',
                    amount: colXp,
                    reason: `Coleção do Guia descoberta: ${colId}`,
                    reference,
                    metadata: { kind: 'field_guide_collection', colId },
                });
            }

            if (xpResult?.granted) {
                xpTotalGranted += colXp;
                collectionsAwarded.push({ id: colId, entryKey, reference, xpAwarded: colXp });
                emitRewardToast(
                    player,
                    charId,
                    {
                        tone: 'reward',
                        title: 'Guia de Campo',
                        description: `+${colXp} XP · Nova coleção obtida`,
                    },
                    { kind: 'field_guide_collection', id: colId, entryKey, reference, xpAwarded: colXp },
                );
            } else if (xpResult?.duplicate) {
                duplicatesSkipped += 1;
            }
        }

        const { newlyClaimed } = await evaluateAndClaimChallenges(charId, player);
        return {
            ok: true,
            characterId: charId,
            pagesAwarded,
            collectionsAwarded,
            duplicatesSkipped,
            xpTotalGranted,
            recorded,
            challengesCompleted: newlyClaimed,
        };
    }

    function rejectClientMutation(player, action = 'unknown') {
        const playerId = player?.id ?? 'unknown';
        logger?.warn?.(`[viccs-collectibles] Tentativa de mutação pelo cliente rejeitada (player=#${playerId}, action=${String(action).slice(0, 48)})`);
        return {
            ok: false,
            reason: 'server_authoritative',
            message: 'Progresso de colecionáveis é 100% server-authoritative.',
        };
    }

    return Object.freeze({
        getProgress,
        getCatalog,
        setConfig,
        getConfig: () => currentConfig,
        handleResourceHarvest,
        handleMobKilled,
        handleChestTaken,
        handleBeastCaptured,
        handleFieldGuideUpdated,
        evaluateAndClaimChallenges,
        rejectClientMutation,
        clearPlayer: (charId) => {
            const id = normalizeCharId(charId);
            limiter.clearPlayer(id);
            seenFieldGuideByChar.delete(id);
        },
    });
}

module.exports = {
    clampPct,
    computeCompletionSnapshot,
    createAntiFarmLimiter,
    createCollectiblesService,
};
