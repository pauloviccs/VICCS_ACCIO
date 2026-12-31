// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Nós Procedurais Reais (Cliente V8)
// Arquivo: server/resources/viccs-lifeskills/client/procedural-nodes.js
// APIs reais usadas: LevelObjects.near, LevelObjects.describe, World.lineTrace
// Proibido inventar APIs (World.raycast, World.overlap, Foliage.*, getNearbyActors).
// ═══════════════════════════════════════════════════════════════

'use strict';

(function initProceduralNodesModule(root) {
    const DEFAULT_CONFIG = Object.freeze({
        resource: 'viccs-lifeskills',
        intervalMs: 2500,
        minScanIntervalMs: 2000,
        nearRadiusCm: 1800,
        nearLimit: 64,
        maxDescribePerScan: 12,
        maxLineTracesPerScan: 6,
        lineTraceLengthCm: 1400,
        maxCandidatesPerScan: 8,
        dedupCellCm: 200,
        dedupTtlMs: 30000,
        dedupCacheMax: 256,
        describeCacheTtlMs: 60000,
        describeCacheMax: 128,
        diagIntervalMs: 15000,
        emitEvent: 'lifeskill:procedural:candidates',
        openWorldMap: 'Overland',
    });

    // Tokens de arquitetura/mobília ignorados antes da classificação positiva.
    const IGNORE_TOKEN_RE = /\b(chair|chairs|bench|benches|stool|stools|table|tables|desk|desks|bed|beds|bunk|cot|mattress|sofa|couch|cabinet|wardrobe|shelf|shelves|bookshelf|bookcase|chest|crate|barrel|door|doors|gate|gates|window|windows|wall|walls|floor|floors|ceiling|ceilings|roof|roofs|stair|stairs|staircase|step|steps|ledge|parapet|railing|banister|carpet|rug|curtain|lamp|candle|candles|chandelier|frame|painting|statue|fountain|pillar|column|arch|bridge|fence|road|path|pavement|cobblestone|flagstone|sidewalk|wheel|cart|wagon|sign|banner|flag|pot|potted|vase|plate|cup|mug|book|scroll|brazier|fireplace)\b/i;
    const PATH_PREFIX_ONLY_RE = /\b(road|path|pavement|cobblestone|flagstone|sidewalk)\b/i;
    const STRONG_POSITIVE_TOKEN_RE = /\b(tree|trees|pine|pines|oak|oaks|birch|birches|spruce|spruces|willow|willows|beech|beeches|boulder|boulders|rock|rocks|ore|ores|stone|stones|vein|veins|crystal|crystals|fern|ferns|herb|herbs|plant|plants|bush|bushes|shrub|shrubs|dittany|mallowsweet|fluxweed|mushroom|mushrooms|toadstool|toadstools)\b/i;

    // Tokens positivos reais exigidos para classificar nós coletáveis (singular + plural).
    const WOOD_TOKEN_RE = /\b(tree|trees|oak|oaks|ash|yew|birch|birches|pine|pines|elm|cypress|spruce|spruces|willow|willows|beech|beeches|log|logs|trunk|trunks|stump|stumps|wood)\b/i;
    const MINING_TOKEN_RE = /\b(rock|rocks|boulder|boulders|stone|stones|ore|ores|vein|veins|cliff|cliffs|quartz|moonstone|crystal|crystals|mineral|minerals)\b/i;
    const HERB_TOKEN_RE = /\b(herb|herbs|dittany|mallowsweet|fluxweed|mandrake|fern|ferns|flora|plant|plants|bush|bushes|shrub|shrubs|mushroom|mushrooms|toadstool|toadstools)\b/i;

    const OAK_LOG_HINT_RE = /\b(oak|oaks|yew|pine|pines|cypress|spruce|spruces|willow|willows|beech|beeches)\b/i;
    const IRON_ORE_HINT_RE = /\b(ore|ores|vein|veins|quartz|moonstone|crystal|crystals|mineral|minerals)\b/i;
    const MALLOW_HINT_RE = /\b(mallowsweet|fluxweed|mandrake|mushroom|mushrooms|toadstool|toadstools)\b/i;

    const INTERMEDIATE_SUB_AREA_RE = /\b(interior|indoor|dungeon|instance|sanctuary|gringotts|azkaban|chamber|vault|crypt|dorm|commonroom)\b/i;
    const OPEN_WORLD_AREA_RE = /\b(overland|hogwarts|hogsmeade|forbiddenforest|forest|highlands|valley|bog|coast)\b/i;

    function nowPerf() {
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now();
        }
        return Date.now();
    }

    function normalizeSearchText(raw) {
        if (!raw) return '';
        return String(raw)
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
            .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
            .replace(/[^a-zA-Z0-9]+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function extractCandidateText(entry) {
        if (!entry || typeof entry !== 'object') return '';
        const comp = entry.component;
        const parts = [
            entry.actor && typeof entry.actor === 'object' ? entry.actor.name : entry.actor,
            entry.actorName,
            entry.class,
            comp && typeof comp === 'object' ? comp.name : comp,
            comp && typeof comp === 'object' ? comp.class : null,
            entry.key,
            entry.levelObject,
            entry.mesh,
            entry.staticMesh,
            entry.model,
            entry.prop,
            entry.label,
            entry.name,
        ];
        let combined = '';
        for (let i = 0; i < parts.length; i += 1) {
            const p = parts[i];
            if (typeof p === 'string' && p.length > 0) {
                combined += (combined ? ' ' : '') + p;
            }
        }
        return normalizeSearchText(combined);
    }

    function classifyCandidate(entry) {
        const text = typeof entry === 'string' ? normalizeSearchText(entry) : extractCandidateText(entry);
        if (!text) return null;

        if (IGNORE_TOKEN_RE.test(text)) {
            // Não descartar árvore/rocha/erva só por conter 'path'/'road' no prefixo
            // quando houver um token positivo forte no mesmo nome.
            const strippedPathRoad = text.replace(/\b(road|path|pavement|cobblestone|flagstone|sidewalk)\b/gi, ' ');
            const hasOnlyPathRoadIgnore = PATH_PREFIX_ONLY_RE.test(text) && !IGNORE_TOKEN_RE.test(strippedPathRoad);
            if (!(hasOnlyPathRoadIgnore && STRONG_POSITIVE_TOKEN_RE.test(text))) {
                return null;
            }
        }

        if (HERB_TOKEN_RE.test(text)) {
            const isMallow = MALLOW_HINT_RE.test(text);
            return {
                skillId: 'herbology',
                subtype: 'herb',
                itemId: isMallow ? 'ls_mallowsweet_raw' : 'ls_dittany_raw',
                matchedText: text.slice(0, 96),
            };
        }

        if (MINING_TOKEN_RE.test(text)) {
            const isOre = IRON_ORE_HINT_RE.test(text);
            return {
                skillId: 'mining',
                subtype: 'rock',
                itemId: isOre ? 'ls_iron_ore' : 'ls_rough_stone',
                matchedText: text.slice(0, 96),
            };
        }

        if (WOOD_TOKEN_RE.test(text)) {
            const isOak = OAK_LOG_HINT_RE.test(text);
            return {
                skillId: 'woodcutting',
                subtype: 'tree',
                itemId: isOak ? 'ls_oak_log' : 'ls_ash_log',
                matchedText: text.slice(0, 96),
            };
        }

        return null;
    }

    function extractPosition(entry) {
        if (!entry || typeof entry !== 'object') return null;
        const raw = entry.position || entry.pos || entry.location || entry.impactPoint || entry.point || entry.bounds?.origin || entry.bounds?.center;
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    }

    function spatialDedupKey(pos, skillId, cellCm = DEFAULT_CONFIG.dedupCellCm) {
        const cell = Number(cellCm) > 0 ? Number(cellCm) : DEFAULT_CONFIG.dedupCellCm;
        const gx = Math.round(Number(pos.x) / cell);
        const gy = Math.round(Number(pos.y) / cell);
        return `${gx},${gy},${String(skillId || '').trim().toLowerCase()}`;
    }

    function isOpenWorldArea(areaId, openWorldMap = DEFAULT_CONFIG.openWorldMap) {
        const clean = String(areaId || '').trim();
        if (!clean) return true;
        if (clean.toLowerCase() === String(openWorldMap).toLowerCase()) return true;
        const normalized = normalizeSearchText(clean);
        if (INTERMEDIATE_SUB_AREA_RE.test(normalized)) return false;
        if (OPEN_WORLD_AREA_RE.test(normalized)) return true;
        return true;
    }

    function parseJsonSafe(raw) {
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : null;
            } catch (_) {
                return null;
            }
        }
        return raw && typeof raw === 'object' ? raw : null;
    }

    function resolveDiagLogger(options = {}) {
        if (options.logger && typeof options.logger.info === 'function') {
            return options.logger;
        }
        if (typeof options.getLogger === 'function') {
            try {
                const provided = options.getLogger();
                if (provided && typeof provided.info === 'function') return provided;
            } catch (_) {}
        }
        try {
            if (typeof Imports !== 'undefined' && Imports && typeof Imports.get === 'function') {
                const hmp = Imports.get('hmp-lib');
                if (hmp && hmp.logger && typeof hmp.logger.create === 'function') {
                    const created = hmp.logger.create(options.resource || DEFAULT_CONFIG.resource);
                    if (created && typeof created.info === 'function') return created;
                }
            }
        } catch (_) {}
        if (typeof console !== 'undefined' && typeof console.info === 'function') {
            return {
                info: (msg) => {
                    try { console.info(msg); } catch (_) {}
                },
                warn: (msg) => {
                    try { (console.warn || console.info)(msg); } catch (_) {}
                },
            };
        }
        return null;
    }

    function createProceduralNodeScanner(options = {}) {
        const cfg = {
            ...DEFAULT_CONFIG,
            ...(options && typeof options === 'object' ? options : {}),
        };
        const maxTraces = Math.max(0, Math.min(6, Math.trunc(Number(cfg.maxLineTracesPerScan)) || 6));
        const maxPerScan = Math.max(1, Math.min(8, Math.trunc(Number(cfg.maxCandidatesPerScan)) || 8));
        const maxDescribe = Math.max(0, Math.min(24, Math.trunc(Number(cfg.maxDescribePerScan)) || 12));
        const intervalMs = Math.max(1000, Math.trunc(Number(cfg.intervalMs)) || 2500);
        const minScanIntervalMs = Math.max(0, Math.trunc(Number(cfg.minScanIntervalMs)) || 0);
        const dedupTtlMs = Math.max(1000, Math.trunc(Number(cfg.dedupTtlMs)) || 30000);
        const describeTtlMs = Math.max(1000, Math.trunc(Number(cfg.describeCacheTtlMs)) || 60000);
        let diagLogger = resolveDiagLogger({
            resource: cfg.resource,
            logger: options.logger,
            getLogger: options.getLogger,
        });

        const getLevelObjects = typeof options.getLevelObjects === 'function'
            ? options.getLevelObjects
            : () => (typeof LevelObjects !== 'undefined' ? LevelObjects : null);
        const getWorld = typeof options.getWorld === 'function'
            ? options.getWorld
            : () => (typeof World !== 'undefined' ? World : null);
        const getLocalPlayer = typeof options.getLocalPlayer === 'function'
            ? options.getLocalPlayer
            : () => (typeof LocalPlayer !== 'undefined' ? LocalPlayer : null);
        const getEvents = typeof options.getEvents === 'function'
            ? options.getEvents
            : () => (typeof Events !== 'undefined' ? Events : null);
        const getGame = typeof options.getGame === 'function'
            ? options.getGame
            : () => (typeof Game !== 'undefined' ? Game : null);
        const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
        const perfFn = typeof options.perfNow === 'function' ? options.perfNow : nowPerf;
        const setIntervalFn = typeof options.setIntervalFn === 'function' ? options.setIntervalFn : (fn, ms) => setInterval(fn, ms);
        const clearIntervalFn = typeof options.clearIntervalFn === 'function' ? options.clearIntervalFn : (id) => clearInterval(id);
        const externalGetAreaId = typeof options.getAreaId === 'function' ? options.getAreaId : null;
        const externalIsMenuOpen = typeof options.isMenuOpen === 'function' ? options.isMenuOpen : null;

        let timerHandle = null;
        let stopped = false;
        let currentAreaId = String(options.initialAreaId || cfg.openWorldMap);
        const openMenuSources = new Set();
        const sentDedupCache = new Map(); // dedupKey -> expiresAtMs
        const describeCache = new Map(); // objKey -> { value, expiresAtMs }
        const eventDisposers = [];

        let lastScanAt = 0;
        let lastScanMs = 0;
        let scansCount = 0;
        let totalEmitted = 0;
        let nearObjectsLastScan = 0;
        let lineTracesLastScan = 0;
        let lastDiagAt = 0;
        let lastDiagArea = '';
        let firstScanDiagEmitted = false;
        const diagIntervalMs = Math.max(1000, Math.trunc(Number(cfg.diagIntervalMs)) || 15000);

        function pruneMap(map, nowTs, maxSize) {
            if (map.size === 0) return;
            for (const [k, v] of map.entries()) {
                const exp = typeof v === 'number' ? v : v.expiresAtMs;
                if (nowTs >= exp) map.delete(k);
            }
            if (map.size > maxSize) {
                const excess = map.size - maxSize;
                let removed = 0;
                for (const k of map.keys()) {
                    map.delete(k);
                    removed += 1;
                    if (removed >= excess) break;
                }
            }
        }

        function readPlayerPosition() {
            const lp = getLocalPlayer();
            if (!lp) return null;
            try {
                if (typeof lp.getPosition === 'function') {
                    const p = lp.getPosition();
                    if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Number.isFinite(Number(p.z))) {
                        return { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
                    }
                }
            } catch (_) {}
            try {
                const fallback = lp.position || lp.location;
                if (fallback && Number.isFinite(Number(fallback.x)) && Number.isFinite(Number(fallback.y)) && Number.isFinite(Number(fallback.z))) {
                    return { x: Number(fallback.x), y: Number(fallback.y), z: Number(fallback.z) };
                }
            } catch (_) {}
            return null;
        }

        function readPlayerYawDeg() {
            const lp = getLocalPlayer();
            if (!lp) return 0;
            try {
                if (typeof lp.getControlRotation === 'function') {
                    const r = lp.getControlRotation();
                    if (Number.isFinite(Number(r?.yaw))) return Number(r.yaw);
                }
            } catch (_) {}
            try {
                if (typeof lp.getRotation === 'function') {
                    const r = lp.getRotation();
                    if (Number.isFinite(Number(r?.yaw))) return Number(r.yaw);
                }
            } catch (_) {}
            return 0;
        }

        function checkMenuOpen() {
            if (externalIsMenuOpen) {
                try { if (externalIsMenuOpen()) return true; } catch (_) {}
            }
            if (openMenuSources.size > 0) return true;
            const game = getGame();
            if (game && typeof game.menuPageState === 'function') {
                try {
                    const state = game.menuPageState();
                    if (state && state.open === true) return true;
                } catch (_) {}
            }
            return false;
        }

        function getActiveAreaId() {
            if (externalGetAreaId) {
                try {
                    const id = externalGetAreaId();
                    if (id !== undefined && id !== null && String(id).trim() !== '') {
                        return String(id).trim();
                    }
                } catch (_) {}
            }
            return currentAreaId;
        }

        function safeDescribe(levelObjects, key, nowTs, budgetState) {
            const cleanKey = String(key || '').trim();
            if (!cleanKey) return null;
            const cached = describeCache.get(cleanKey);
            if (cached && nowTs < cached.expiresAtMs) {
                return cached.value;
            }
            if (budgetState.used >= maxDescribe) return null;
            if (!levelObjects || typeof levelObjects.describe !== 'function') return null;
            budgetState.used += 1;
            let desc = null;
            try {
                desc = levelObjects.describe(cleanKey) || null;
            } catch (_) {
                desc = null;
            }
            describeCache.set(cleanKey, { value: desc, expiresAtMs: nowTs + describeTtlMs });
            return desc;
        }

        function emitDiag(area, extra = {}) {
            if (!diagLogger || typeof diagLogger.info !== 'function') return;
            const nowTs = extra.nowTs !== undefined ? extra.nowTs : nowFn();
            const areaChanged = area !== lastDiagArea;
            const isFirst = !firstScanDiagEmitted;
            if (!isFirst && !areaChanged && lastDiagAt > 0 && (nowTs - lastDiagAt) < diagIntervalMs) {
                return;
            }
            firstScanDiagEmitted = true;
            lastDiagAt = nowTs;
            lastDiagArea = area;
            const menuOpen = extra.menuOpen !== undefined ? Boolean(extra.menuOpen) : checkMenuOpen();
            const nearCount = Number(extra.nearCount) || 0;
            const traceHits = Number(extra.traceHits) || 0;
            const accepted = Number(extra.accepted) || 0;
            const rejected = Number(extra.rejected) || 0;
            const sample = Array.isArray(extra.sample) ? extra.sample.slice(0, 5) : [];
            const reasonPart = extra.reason ? ` reason=${extra.reason}` : '';
            const errPart = ` err=${JSON.stringify(extra.err ? String(extra.err).slice(0, 160) : '')}`;
            try {
                diagLogger.info(
                    `[procedural-diag] area=${area} menuOpen=${menuOpen}${reasonPart} nearCount=${nearCount} traceHits=${traceHits} accepted=${accepted} rejected=${rejected} sample=${JSON.stringify(sample)}${errPart}`,
                );
            } catch (_) {}
        }

        function runScan(scanOpts = {}) {
            if (stopped) {
                return { ok: false, reason: 'stopped', emitted: 0, candidates: [], scanMs: 0 };
            }
            const nowTs = nowFn();
            const force = scanOpts.force === true;
            if (!force && minScanIntervalMs > 0 && lastScanAt > 0 && (nowTs - lastScanAt) < minScanIntervalMs) {
                return { ok: false, reason: 'throttled', emitted: 0, candidates: [], scanMs: lastScanMs };
            }

            const areaId = getActiveAreaId();
            const menuOpen = checkMenuOpen();
            if (!isOpenWorldArea(areaId, cfg.openWorldMap)) {
                emitDiag(areaId, { nowTs, menuOpen, reason: 'not_overland' });
                return { ok: false, reason: 'not_overland', areaId, emitted: 0, candidates: [], scanMs: lastScanMs };
            }

            if (menuOpen) {
                emitDiag(areaId, { nowTs, menuOpen: true, reason: 'menu_open' });
                return { ok: false, reason: 'menu_open', emitted: 0, candidates: [], scanMs: lastScanMs };
            }

            const playerPos = scanOpts.position || readPlayerPosition();
            if (!playerPos || !Number.isFinite(Number(playerPos.x))) {
                emitDiag(areaId, { nowTs, menuOpen: false, reason: 'no_position' });
                return { ok: false, reason: 'no_position', emitted: 0, candidates: [], scanMs: lastScanMs };
            }

            const t0 = perfFn();
            lastScanAt = nowTs;
            pruneMap(sentDedupCache, nowTs, cfg.dedupCacheMax);
            pruneMap(describeCache, nowTs, cfg.describeCacheMax);

            const levelObjects = getLevelObjects();
            const world = getWorld();
            const describeBudget = { used: 0 };
            const seenObjKeys = new Set();
            const batchDedup = new Set();
            const candidates = [];
            let nearCount = 0;
            let traceCount = 0;
            let traceHits = 0;
            let acceptedCount = 0;
            let rejectedCount = 0;
            const seenSamples = [];
            const diagErrors = [];
            let traceErrRecorded = false;
            const recordSample = (entry) => {
                if (seenSamples.length >= 5 || !entry || typeof entry !== 'object') return;
                const sample = String(
                    entry.class
                    || (entry.component && typeof entry.component === 'object' ? (entry.component.class || entry.component.name) : entry.component)
                    || (entry.actor && typeof entry.actor === 'object' ? entry.actor.name : entry.actor)
                    || entry.actorName
                    || entry.staticMesh
                    || entry.mesh
                    || entry.key
                    || entry.levelObject
                    || entry.label
                    || '',
                ).trim();
                if (sample && !seenSamples.includes(sample)) {
                    seenSamples.push(sample.slice(0, 80));
                }
            };

            const tryAccept = (sourceEntry, fallbackPos, objKeyHint) => {
                recordSample(sourceEntry);
                if (candidates.length >= maxPerScan) return;
                const pos = extractPosition(sourceEntry) || fallbackPos;
                if (!pos) {
                    rejectedCount += 1;
                    return;
                }
                const cls = classifyCandidate(sourceEntry);
                if (!cls) {
                    rejectedCount += 1;
                    return;
                }
                const dedupKey = spatialDedupKey(pos, cls.skillId, cfg.dedupCellCm);
                if (batchDedup.has(dedupKey)) return;
                const sentExp = sentDedupCache.get(dedupKey);
                if (sentExp !== undefined && nowTs < sentExp) return;
                batchDedup.add(dedupKey);
                sentDedupCache.set(dedupKey, nowTs + dedupTtlMs);
                acceptedCount += 1;
                candidates.push({
                    dedupKey,
                    sourceKey: String(objKeyHint || sourceEntry?.levelObject || sourceEntry?.key || sourceEntry?.levelObjectKey || '').slice(0, 96),
                    skillId: cls.skillId,
                    subtype: cls.subtype,
                    itemId: cls.itemId,
                    x: Math.round(pos.x),
                    y: Math.round(pos.y),
                    z: Math.round(pos.z),
                });
            };

            // 1) LevelObjects.near + LevelObjects.describe (APIs reais provadas em produção)
            if (levelObjects && typeof levelObjects.near === 'function') {
                let nearList = [];
                try {
                    const res = levelObjects.near({
                        center: playerPos,
                        radius: cfg.nearRadiusCm,
                        limit: cfg.nearLimit,
                        instances: true,
                    });
                    if (Array.isArray(res)) nearList = res;
                } catch (err) {
                    nearList = [];
                    diagErrors.push(`near:${err instanceof Error ? err.message : String(err)}`);
                }
                nearCount = nearList.length;
                for (let i = 0; i < nearList.length && candidates.length < maxPerScan; i += 1) {
                    const obj = nearList[i];
                    if (!obj || typeof obj !== 'object') continue;
                    const objKey = String(obj.key || obj.levelObject || obj.levelObjectKey || '').trim();
                    if (objKey) seenObjKeys.add(objKey);

                    const directText = extractCandidateText(obj);
                    let enriched = obj;
                    if ((!directText || (!obj.mesh && !obj.staticMesh)) && objKey) {
                        const desc = safeDescribe(levelObjects, objKey, nowTs, describeBudget);
                        if (desc && typeof desc === 'object') {
                            enriched = { ...obj, ...desc, position: extractPosition(desc) || extractPosition(obj) };
                        }
                    } else if (objKey && !directText) {
                        rejectedCount += 1;
                        continue;
                    }

                    tryAccept(enriched, extractPosition(obj), objKey);
                }
            }

            // 2) Leque curto de no máximo 6 World.lineTrace (APIs reais provadas em produção)
            if (world && typeof world.lineTrace === 'function' && maxTraces > 0 && candidates.length < maxPerScan) {
                const baseYawRad = (readPlayerYawDeg() * Math.PI) / 180;
                const start = { x: playerPos.x, y: playerPos.y, z: playerPos.z + 90 };
                const len = Number(cfg.lineTraceLengthCm) || 1400;
                // Leque frontal/lateral com até 6 raios (0°, ±35°, ±70°, 180°).
                const offsetsDeg = [0, -35, 35, -70, 70, 180];
                for (let i = 0; i < maxTraces && candidates.length < maxPerScan; i += 1) {
                    const rad = baseYawRad + ((offsetsDeg[i] || 0) * Math.PI) / 180;
                    const end = {
                        x: start.x + Math.cos(rad) * len,
                        y: start.y + Math.sin(rad) * len,
                        z: start.z - 60,
                    };
                    let hit = null;
                    traceCount += 1;
                    try {
                        hit = world.lineTrace(start, end, { complex: false, ignoreSelf: true });
                    } catch (err) {
                        hit = null;
                        if (!traceErrRecorded) {
                            traceErrRecorded = true;
                            diagErrors.push(`trace:${err instanceof Error ? err.message : String(err)}`);
                        }
                    }
                    if (!hit || hit.hit === false) continue;
                    traceHits += 1;
                    const hitKey = String(hit.levelObject || hit.levelObjectKey || hit.key || '').trim();
                    if (hitKey && seenObjKeys.has(hitKey)) continue;
                    if (hitKey) seenObjKeys.add(hitKey);

                    let candidateObj = hit;
                    if (hitKey && (!hit.mesh && !hit.staticMesh && !hit.actorName)) {
                        const desc = safeDescribe(levelObjects, hitKey, nowTs, describeBudget);
                        if (desc && typeof desc === 'object') {
                            candidateObj = { ...hit, ...desc, position: extractPosition(desc) || extractPosition(hit) };
                        }
                    }
                    tryAccept(candidateObj, extractPosition(hit), hitKey);
                }
            }

            // Telemetria throttled (1x a cada 15s ou quando mudar de área)
            emitDiag(areaId, {
                nowTs,
                menuOpen: false,
                nearCount,
                traceHits,
                accepted: acceptedCount,
                rejected: rejectedCount,
                sample: seenSamples,
                err: diagErrors.length > 0 ? diagErrors.join(' | ') : '',
            });

            const elapsedMs = Math.max(0, perfFn() - t0);
            lastScanMs = elapsedMs;
            scansCount += 1;
            nearObjectsLastScan = nearCount;
            lineTracesLastScan = traceCount;

            let emitted = 0;
            if (candidates.length > 0) {
                const events = getEvents();
                if (events && typeof events.emitServer === 'function') {
                    const payload = {
                        mapId: areaId || cfg.openWorldMap,
                        scanMs: Math.round(elapsedMs * 1000) / 1000,
                        candidates,
                    };
                    try {
                        events.emitServer(cfg.emitEvent, JSON.stringify(payload));
                        emitted = candidates.length;
                        totalEmitted += emitted;
                    } catch (_) {
                        emitted = 0;
                    }
                }
            }

            return {
                ok: true,
                areaId,
                emitted,
                candidates,
                nearCount,
                traceCount,
                traceHits,
                accepted: acceptedCount,
                rejected: rejectedCount,
                describeCount: describeBudget.used,
                scanMs: elapsedMs,
            };
        }

        function attachEventListeners() {
            const events = getEvents();
            if (!events || typeof events.on !== 'function') return;

            const onMenuState = (raw) => {
                const data = parseJsonSafe(raw);
                if (!data) return;
                const src = String(data.source || 'default').trim();
                if (data.open === true) openMenuSources.add(src);
                else if (data.open === false) openMenuSources.delete(src);
            };

            const onAreaUpdate = (raw) => {
                const data = parseJsonSafe(raw);
                const next = String(data?.areaId || data?.mapId || data?.location?.areaId || (typeof raw === 'string' && !raw.startsWith('{') ? raw : '')).trim();
                if (next) currentAreaId = next;
            };

            const onResourceStop = (name) => {
                if (!name || name === cfg.resource) stop();
            };

            const bindings = [
                ['viccs:ui:menuState', onMenuState],
                ['hmp-spawn:complete', onAreaUpdate],
                ['viccs:area:changed', onAreaUpdate],
                ['resourceStop', onResourceStop],
            ];
            for (let i = 0; i < bindings.length; i += 1) {
                const [evName, fn] = bindings[i];
                try {
                    events.on(evName, fn);
                    eventDisposers.push({ evName, fn });
                } catch (_) {}
            }
        }

        function start() {
            if (timerHandle !== null) return false;
            stopped = false;
            attachEventListeners();
            if (diagLogger && typeof diagLogger.info === 'function') {
                try {
                    diagLogger.info(
                        `[procedural-diag] scanner started area=${getActiveAreaId()} intervalMs=${intervalMs} nearRadiusCm=${cfg.nearRadiusCm} maxTraces=${maxTraces} maxCandidates=${maxPerScan}`,
                    );
                } catch (_) {}
            }
            timerHandle = setIntervalFn(() => {
                if (stopped) return;
                runScan();
            }, intervalMs);
            if (timerHandle && typeof timerHandle.unref === 'function') {
                timerHandle.unref();
            }
            return true;
        }

        function stop() {
            stopped = true;
            if (timerHandle !== null) {
                try { clearIntervalFn(timerHandle); } catch (_) {}
                timerHandle = null;
            }
            const events = getEvents();
            if (events && typeof events.off === 'function') {
                for (let i = 0; i < eventDisposers.length; i += 1) {
                    const entry = eventDisposers[i];
                    try { events.off(entry.evName, entry.fn); } catch (_) {}
                }
            }
            eventDisposers.length = 0;
            openMenuSources.clear();
            sentDedupCache.clear();
            describeCache.clear();
            if (root && typeof root === 'object' && root.__viccsProceduralNodes && root.__viccsProceduralNodes.scanner === instance) {
                root.__viccsProceduralNodes.scanner = null;
            }
        }

        function setLogger(nextLogger) {
            if (nextLogger && typeof nextLogger.info === 'function') {
                diagLogger = nextLogger;
            }
        }

        function setMenuOpen(source, isOpen) {
            const src = String(source || 'default').trim();
            if (isOpen) openMenuSources.add(src);
            else openMenuSources.delete(src);
        }

        function setAreaId(areaId) {
            const clean = String(areaId || '').trim();
            if (clean) currentAreaId = clean;
        }

        function getStats() {
            return {
                running: timerHandle !== null && !stopped,
                stopped,
                areaId: getActiveAreaId(),
                menuOpen: checkMenuOpen(),
                intervalMs,
                maxLineTracesPerScan: maxTraces,
                maxCandidatesPerScan: maxPerScan,
                scansCount,
                lastScanMs,
                totalEmitted,
                nearObjectsLastScan,
                lineTracesLastScan,
                dedupCacheSize: sentDedupCache.size,
                describeCacheSize: describeCache.size,
            };
        }

        const instance = Object.freeze({
            start,
            stop,
            scan: runScan,
            setMenuOpen,
            setAreaId,
            setLogger,
            getStats,
        });
        return instance;
    }

    function ensureStarted(opts = {}) {
        const holder = root && typeof root === 'object'
            ? (root.__viccsProceduralNodes && typeof root.__viccsProceduralNodes === 'object'
                ? root.__viccsProceduralNodes
                : (root.__viccsProceduralNodes = { ...exported, scanner: null }))
            : null;
        if (holder && holder.scanner) {
            if (opts && opts.logger && typeof holder.scanner.setLogger === 'function') {
                holder.scanner.setLogger(opts.logger);
            }
            const stats = typeof holder.scanner.getStats === 'function' ? holder.scanner.getStats() : null;
            if (!stats || !stats.running) {
                holder.scanner.start();
            }
            return holder.scanner;
        }
        const scannerOpts = opts && typeof opts === 'object' ? { ...opts } : {};
        const scanner = createProceduralNodeScanner(scannerOpts);
        if (holder) {
            holder.scanner = scanner;
        }
        scanner.start();
        return scanner;
    }

    const exported = {
        DEFAULT_CONFIG,
        IGNORE_TOKEN_RE,
        WOOD_TOKEN_RE,
        MINING_TOKEN_RE,
        HERB_TOKEN_RE,
        classifyCandidate,
        spatialDedupKey,
        isOpenWorldArea,
        createProceduralNodeScanner,
        ensureStarted,
    };

    const existingScanner = root && typeof root === 'object' && root.__viccsProceduralNodes
        ? root.__viccsProceduralNodes.scanner || null
        : null;

    if (root && typeof root === 'object') {
        root.__viccsProceduralNodes = { ...exported, scanner: existingScanner };
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }

    const shouldAutoStart = typeof module === 'undefined'
        || !module.exports
        || typeof LocalPlayer !== 'undefined';

    if (shouldAutoStart && !existingScanner) {
        ensureStarted();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
