// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Prestige Score, Audit & Anti-Abuse
// Arquivo: server/sanctuaryScore.js
// REGRA ABSOLUTA: Prestígio puro.
//                 ZERO pontos para Taça das Casas (allowHouseCupPoints: false).
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_SANCTUARY_SCORE_CONFIG = Object.freeze({
    objectBasePoints: 10,
    uniqueBonusPerType: 5,
    uniqueBonusCap: Infinity,
    expansionLockBonus: 150,
    maxExpansions: 3,
    vivariumLockBonus: 120,
    maxVivariums: 4,
    lightingBonus: 80,
    dressingPerItemBonus: 10,
    dressingBonusCap: 50,
    beastPoints: 15,
    maxBeastsPerVivarium: 12,
    maxBeastsScoreCap: 720,
    minScale: 0.5,
    maxScale: 2.0,
    maxBoundsAbs: 500000,
    scaleViolationRevokeThreshold: 3,
});

const EXPANSION_LOCK_REGEX = /^nurture_sancexpansion0[1-3]$/i;
const BIOME_UNLOCK_PREFIX = 'nurture_biomeunlock_';

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
        return null;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function getObjectTypeKey(obj) {
    const raw = obj?.mesh
        ?? obj?.meshPath
        ?? obj?.propId
        ?? obj?.prop_id
        ?? obj?.asset
        ?? obj?.type
        ?? obj?.id
        ?? '';
    return String(raw).trim().toLowerCase();
}

function getObjectLabelId(obj, index) {
    return obj?.instanceUid ?? obj?.uid ?? obj?.id ?? `obj_${index}`;
}

function extractScaleValues(obj) {
    const raw = obj?.scale;
    if (raw === undefined || raw === null) {
        const axisValues = [];
        let hasAxis = false;
        for (const k of ['scaleX', 'scaleY', 'scaleZ']) {
            if (obj?.[k] !== undefined && obj?.[k] !== null) {
                hasAxis = true;
                axisValues.push(Number(obj[k]));
            }
        }
        return hasAxis ? axisValues : [1];
    }
    if (typeof raw === 'number' || typeof raw === 'string') {
        return [Number(raw)];
    }
    if (Array.isArray(raw)) {
        return raw.length > 0 ? raw.map((v) => Number(v)) : [1];
    }
    if (typeof raw === 'object') {
        const candidates = [
            raw.x ?? raw.X ?? raw.sx,
            raw.y ?? raw.Y ?? raw.sy,
            raw.z ?? raw.Z ?? raw.sz,
        ].filter((v) => v !== undefined && v !== null);
        return candidates.length > 0 ? candidates.map((v) => Number(v)) : [1];
    }
    return [Number(raw)];
}

function checkScaleBounds(obj, minScale, maxScale) {
    const values = extractScaleValues(obj);
    for (const v of values) {
        if (!Number.isFinite(v) || v < minScale || v > maxScale) {
            return {
                valid: false,
                scale: values.length === 1 ? values[0] : values,
            };
        }
    }
    return {
        valid: true,
        scale: values.length === 1 ? values[0] : values,
    };
}

function extractPositionValues(obj) {
    const nested = obj?.pos ?? obj?.position ?? obj?.location;
    if (nested !== undefined && nested !== null) {
        if (Array.isArray(nested)) {
            return nested.map((v) => Number(v));
        }
        if (typeof nested === 'object') {
            const x = nested.x ?? nested.X;
            const y = nested.y ?? nested.Y;
            const z = nested.z ?? nested.Z;
            return [x, y, z].filter((v) => v !== undefined).map((v) => Number(v));
        }
        return [Number(nested)];
    }

    const flat = [];
    for (const [a, b] of [['posX', 'x'], ['posY', 'y'], ['posZ', 'z']]) {
        const val = obj?.[a] !== undefined ? obj[a] : obj?.[b];
        if (val !== undefined) {
            flat.push(Number(val));
        }
    }
    return flat;
}

function checkPositionBounds(obj, maxBoundsAbs) {
    const coords = extractPositionValues(obj);
    if (coords.length === 0) {
        return { valid: true, position: null };
    }
    for (const c of coords) {
        if (!Number.isFinite(c) || Math.abs(c) > maxBoundsAbs) {
            return { valid: false, position: coords };
        }
    }
    return { valid: true, position: coords };
}

function duplicateMultiplier(occurrence) {
    // 1º..3º = 100%, 4º..6º = 40%, 7º+ = 0%
    if (occurrence <= 3) return 1.0;
    if (occurrence <= 6) return 0.4;
    return 0.0;
}

function extractUnlockedLockIds(locks) {
    const unlocked = new Set();
    if (!locks) return unlocked;

    if (locks instanceof Set) {
        for (const item of locks) {
            const key = String(item || '').trim().toLowerCase();
            if (key) unlocked.add(key);
        }
        return unlocked;
    }

    if (locks instanceof Map) {
        for (const [k, v] of locks.entries()) {
            const key = String(k || '').trim().toLowerCase();
            if (key && v && v !== '0' && v !== 'false') unlocked.add(key);
        }
        return unlocked;
    }

    if (Array.isArray(locks)) {
        for (const entry of locks) {
            if (typeof entry === 'string') {
                const key = entry.trim().toLowerCase();
                if (key) unlocked.add(key);
            } else if (entry && typeof entry === 'object') {
                const key = String(entry.lockId ?? entry.id ?? entry.name ?? entry.key ?? '').trim().toLowerCase();
                const flag = entry.unlocked ?? entry.open ?? entry.active ?? entry.enabled ?? entry.value ?? true;
                if (key && flag && flag !== '0' && flag !== 'false') unlocked.add(key);
            }
        }
        return unlocked;
    }

    if (typeof locks === 'object') {
        for (const [k, v] of Object.entries(locks)) {
            const key = String(k || '').trim().toLowerCase();
            if (key && v && v !== '0' && v !== 'false') unlocked.add(key);
        }
    }

    return unlocked;
}

function countLocksBonus(locks, cfg) {
    const unlocked = extractUnlockedLockIds(locks);
    const expansions = new Set();
    const vivariums = new Set();

    for (const key of unlocked) {
        if (EXPANSION_LOCK_REGEX.test(key)) {
            expansions.add(key);
        } else if (key.startsWith(BIOME_UNLOCK_PREFIX) && key.length > BIOME_UNLOCK_PREFIX.length) {
            vivariums.add(key);
        }
    }

    const expansionCount = Math.min(cfg.maxExpansions, expansions.size);
    const vivariumCount = Math.min(cfg.maxVivariums, vivariums.size);

    return {
        expansions: expansionCount * cfg.expansionLockBonus,
        vivariums: vivariumCount * cfg.vivariumLockBonus,
    };
}

function computeLightingScore(lighting, cfg) {
    if (lighting === null || lighting === undefined || lighting === false) return 0;
    if (lighting === true) return cfg.lightingBonus;
    if (typeof lighting === 'string') {
        const s = lighting.trim().toLowerCase();
        return (!s || s === 'none' || s === 'off') ? 0 : cfg.lightingBonus;
    }
    if (typeof lighting === 'number') {
        return lighting > 0 ? cfg.lightingBonus : 0;
    }
    if (Array.isArray(lighting)) {
        return lighting.length > 0 ? cfg.lightingBonus : 0;
    }
    if (typeof lighting === 'object') {
        if (lighting.enabled === false) return 0;
        const values = Object.values(lighting);
        if (values.length === 0) return 0;
        const hasActive = values.some((v) => v !== null && v !== undefined && v !== false && v !== '' && v !== 'none' && v !== 'off');
        return hasActive ? cfg.lightingBonus : 0;
    }
    return 0;
}

function computeDressingScore(dressing, cfg) {
    const cap = Math.max(0, Number(cfg.dressingBonusCap) || 0);
    if (!dressing || cap === 0) return 0;
    if (dressing === true) return cap;
    if (typeof dressing === 'number') {
        if (!Number.isFinite(dressing) || dressing <= 0) return 0;
        return Math.min(cap, Math.round(dressing));
    }
    if (typeof dressing === 'string') {
        const s = dressing.trim().toLowerCase();
        if (!s || s === 'none' || s === 'off') return 0;
        return Math.min(cap, cfg.dressingPerItemBonus);
    }
    if (Array.isArray(dressing)) {
        return Math.min(cap, dressing.length * cfg.dressingPerItemBonus);
    }
    if (typeof dressing === 'object') {
        if (dressing.enabled === false) return 0;
        if (typeof dressing.points === 'number' && Number.isFinite(dressing.points)) {
            return Math.min(cap, Math.max(0, Math.round(dressing.points)));
        }
        if (typeof dressing.score === 'number' && Number.isFinite(dressing.score)) {
            return Math.min(cap, Math.max(0, Math.round(dressing.score)));
        }
        const activeCount = Object.values(dressing).filter(
            (v) => v !== null && v !== undefined && v !== false && v !== '' && v !== 'none' && v !== 'off' && v !== 0,
        ).length;
        return Math.min(cap, activeCount * cfg.dressingPerItemBonus);
    }
    return 0;
}

function collectVivariumBeastCounts(beasts) {
    const counts = new Map();
    if (!beasts) return counts;

    if (Array.isArray(beasts)) {
        for (const beast of beasts) {
            if (!beast) continue;
            const vivarium = String(
                beast.vivarium
                ?? beast.vivariumId
                ?? beast.biome
                ?? beast.habitat
                ?? beast.enclosure
                ?? beast.pen
                ?? 'default',
            ).trim().toLowerCase() || 'default';
            counts.set(vivarium, (counts.get(vivarium) || 0) + 1);
        }
        return counts;
    }

    if (typeof beasts === 'object') {
        for (const [vivariumKey, value] of Object.entries(beasts)) {
            const vivarium = String(vivariumKey || 'default').trim().toLowerCase() || 'default';
            if (Array.isArray(value)) {
                counts.set(vivarium, (counts.get(vivarium) || 0) + value.length);
            } else {
                const n = toFiniteNumber(value);
                if (n !== null && n > 0) {
                    counts.set(vivarium, (counts.get(vivarium) || 0) + Math.floor(n));
                }
            }
        }
    }

    return counts;
}

function resolveMaxObjects(tierQuota) {
    if (!tierQuota || typeof tierQuota !== 'object') return null;
    const raw = tierQuota.maxObjects ?? tierQuota.maxProps;
    const n = toFiniteNumber(raw);
    return n !== null && n >= 0 ? n : null;
}

function computeSanctuaryScore({ layout = {}, tierQuota = null, config = {} } = {}) {
    const cfg = { ...DEFAULT_SANCTUARY_SCORE_CONFIG, ...(config || {}) };
    const safeLayout = layout && typeof layout === 'object' ? layout : {};
    const objects = Array.isArray(safeLayout.objects) ? safeLayout.objects : [];
    const violations = [];

    const maxObjects = resolveMaxObjects(tierQuota);
    if (maxObjects !== null && objects.length > maxObjects) {
        violations.push({
            code: 'quota_exceeded',
            severity: 'medium',
            count: objects.length,
            max: maxObjects,
            message: `Quantidade de objetos (${objects.length}) excede a cota do tier (${maxObjects}).`,
        });
    }

    const typeCounts = new Map();
    let objectsScore = 0;
    let antiSpamPenalty = 0;

    for (let i = 0; i < objects.length; i += 1) {
        const obj = objects[i];
        if (!obj || typeof obj !== 'object') continue;

        const key = getObjectTypeKey(obj) || `__unknown_${i}`;
        const id = getObjectLabelId(obj, i);

        const scaleCheck = checkScaleBounds(obj, cfg.minScale, cfg.maxScale);
        if (!scaleCheck.valid) {
            violations.push({
                code: 'scale_out_of_bounds',
                severity: 'high',
                index: i,
                id,
                key,
                scale: scaleCheck.scale,
                minScale: cfg.minScale,
                maxScale: cfg.maxScale,
                message: `Escala fora do limite permitido [${cfg.minScale}, ${cfg.maxScale}] em ${id}.`,
            });
            continue;
        }

        const nextCount = (typeCounts.get(key) || 0) + 1;
        typeCounts.set(key, nextCount);

        const baseCandidate = toFiniteNumber(obj.score ?? obj.scorePoints ?? obj.points);
        const basePoints = baseCandidate !== null && baseCandidate >= 0 ? baseCandidate : cfg.objectBasePoints;
        const mult = duplicateMultiplier(nextCount);
        const awarded = basePoints * mult;

        objectsScore += awarded;
        antiSpamPenalty += (basePoints - awarded);
    }

    const uniqueTypes = typeCounts.size;
    const rawUniqueBonus = uniqueTypes * cfg.uniqueBonusPerType;
    const uniqueBonus = Number.isFinite(cfg.uniqueBonusCap)
        ? Math.min(cfg.uniqueBonusCap, rawUniqueBonus)
        : rawUniqueBonus;

    const { expansions, vivariums } = countLocksBonus(safeLayout.locks, cfg);
    const lighting = computeLightingScore(safeLayout.lighting, cfg);
    const dressing = computeDressingScore(safeLayout.dressing, cfg);

    const beastCounts = collectVivariumBeastCounts(safeLayout.beasts);
    let countedBeasts = 0;
    for (const [vivarium, count] of beastCounts.entries()) {
        if (count > cfg.maxBeastsPerVivarium) {
            violations.push({
                code: 'beast_quota_exceeded',
                severity: 'medium',
                vivarium,
                count,
                max: cfg.maxBeastsPerVivarium,
                message: `Viveiro '${vivarium}' excede o limite de criaturas (${count}/${cfg.maxBeastsPerVivarium}).`,
            });
        }
        countedBeasts += Math.min(cfg.maxBeastsPerVivarium, count);
    }
    const beasts = Math.min(cfg.maxBeastsScoreCap, countedBeasts * cfg.beastPoints);

    const roundedObjects = Math.round(objectsScore);
    const roundedPenalty = Math.round(antiSpamPenalty);
    const roundedUnique = Math.round(uniqueBonus);

    const total = Math.max(
        0,
        roundedObjects + roundedUnique + expansions + vivariums + lighting + dressing + beasts,
    );

    return {
        total,
        breakdown: {
            objects: roundedObjects,
            uniqueBonus: roundedUnique,
            expansions,
            vivariums,
            lighting,
            dressing,
            beasts,
            antiSpamPenalty: roundedPenalty,
        },
        violations,
        houseCupPoints: 0,
        allowHouseCupPoints: false,
    };
}

function auditLayoutAbuse({
    layout = {},
    tierQuota = null,
    minScale = DEFAULT_SANCTUARY_SCORE_CONFIG.minScale,
    maxScale = DEFAULT_SANCTUARY_SCORE_CONFIG.maxScale,
    maxBoundsAbs = DEFAULT_SANCTUARY_SCORE_CONFIG.maxBoundsAbs,
} = {}) {
    const safeLayout = layout && typeof layout === 'object' ? layout : {};
    const objects = Array.isArray(safeLayout.objects) ? safeLayout.objects : [];
    const violations = [];

    const maxObjects = resolveMaxObjects(tierQuota);
    if (maxObjects !== null && objects.length > maxObjects) {
        violations.push({
            code: 'quota_exceeded',
            severity: 'medium',
            count: objects.length,
            max: maxObjects,
            message: `Quantidade de objetos (${objects.length}) excede a cota do tier (${maxObjects}).`,
        });
    }

    let scaleViolations = 0;
    let outOfBoundsViolations = 0;

    for (let i = 0; i < objects.length; i += 1) {
        const obj = objects[i];
        if (!obj || typeof obj !== 'object') continue;

        const id = getObjectLabelId(obj, i);
        const key = getObjectTypeKey(obj) || `__unknown_${i}`;

        const scaleCheck = checkScaleBounds(obj, minScale, maxScale);
        if (!scaleCheck.valid) {
            scaleViolations += 1;
            violations.push({
                code: 'scale_out_of_bounds',
                severity: 'high',
                index: i,
                id,
                key,
                scale: scaleCheck.scale,
                minScale,
                maxScale,
                message: `Escala fora do limite [${minScale}, ${maxScale}] em ${id}.`,
            });
        }

        const posCheck = checkPositionBounds(obj, maxBoundsAbs);
        if (!posCheck.valid) {
            outOfBoundsViolations += 1;
            violations.push({
                code: 'out_of_bounds',
                severity: 'critical',
                index: i,
                id,
                key,
                position: posCheck.position,
                maxBoundsAbs,
                message: `Posição inválida ou fora dos limites (±${maxBoundsAbs}) em ${id}.`,
            });
        }
    }

    const beastCounts = collectVivariumBeastCounts(safeLayout.beasts);
    const maxBeasts = DEFAULT_SANCTUARY_SCORE_CONFIG.maxBeastsPerVivarium;
    for (const [vivarium, count] of beastCounts.entries()) {
        if (count > maxBeasts) {
            violations.push({
                code: 'beast_quota_exceeded',
                severity: 'medium',
                vivarium,
                count,
                max: maxBeasts,
                message: `Viveiro '${vivarium}' excede o limite de criaturas (${count}/${maxBeasts}).`,
            });
        }
    }

    const shouldRevokeEditor = outOfBoundsViolations > 0
        || scaleViolations > DEFAULT_SANCTUARY_SCORE_CONFIG.scaleViolationRevokeThreshold;

    return {
        ok: violations.length === 0,
        violations,
        shouldRevokeEditor,
    };
}

function enforceAntiAbuse({ accessApi, houseId, player, auditResult } = {}) {
    if (!auditResult || !auditResult.shouldRevokeEditor || !player) {
        return {
            revoked: false,
            reason: !auditResult?.shouldRevokeEditor ? 'not_required' : 'missing_player',
        };
    }

    if (!accessApi || typeof accessApi.revokeEditor !== 'function') {
        return {
            revoked: false,
            reason: 'missing_access_api',
        };
    }

    const callResult = accessApi.revokeEditor(houseId, player);
    if (callResult && typeof callResult.then === 'function') {
        return callResult.then((resolved) => ({
            revoked: true,
            houseId,
            player,
            result: resolved,
        }));
    }

    return {
        revoked: true,
        houseId,
        player,
        result: callResult,
    };
}

module.exports = {
    DEFAULT_SANCTUARY_SCORE_CONFIG,
    computeSanctuaryScore,
    auditLayoutAbuse,
    enforceAntiAbuse,
};
