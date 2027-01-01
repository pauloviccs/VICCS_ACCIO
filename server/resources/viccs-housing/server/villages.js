// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Villages Catalog Service
// Arquivo: server/villages.js
// Descrição: Carrega, valida, expõe e persiste atomicamente o
//            catálogo de vilas externas e lotes do viccs-housing.
//            Dormitórios e interiores de Hogwarts são bloqueados.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const { HOUSING_TIERS } = require('../shared/constants.js');
const { assertOutsideHogwarts } = require('./permissions.js');

const SCHEMA_ID = 'viccs-housing-villages';
const SCHEMA_VERSION = '1.0.0';

const DEFAULT_VILLAGES_PATH = path.resolve(__dirname, '..', 'config', 'villages.default.json');
const DEFAULT_OVERRIDE_PATH = path.resolve(__dirname, '..', '..', '..', 'data', 'viccs-housing-villages.json');

function cloneJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function createError(code, message) {
    const err = new Error(message);
    err.code = code;
    return err;
}

function isStrictFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function normalizePosition(pos, { required = false } = {}) {
    if (pos === null || pos === undefined) {
        if (required) {
            throw createError('invalid_position', 'Posição obrigatória: informe { x, y, z } finitos.');
        }
        return null;
    }

    if (typeof pos !== 'object' || Array.isArray(pos)) {
        throw createError('invalid_position', 'Posição inválida: esperado objeto { x, y, z, yaw? }.');
    }

    if (!isStrictFiniteNumber(pos.x) || !isStrictFiniteNumber(pos.y) || !isStrictFiniteNumber(pos.z)) {
        throw createError('invalid_position', 'Coordenadas inválidas: x, y e z devem ser números finitos.');
    }

    let yaw = 0;
    if (pos.yaw !== undefined && pos.yaw !== null) {
        if (!isStrictFiniteNumber(pos.yaw)) {
            throw createError('invalid_position', 'Coordenada inválida: yaw deve ser um número finito.');
        }
        yaw = pos.yaw;
    }

    return { x: pos.x, y: pos.y, z: pos.z, yaw };
}

function normalizeLot(rawLot, villageId) {
    if (!rawLot || typeof rawLot !== 'object' || !rawLot.id) {
        throw createError('invalid_lot', `Lote inválido na vila ${villageId || 'desconhecida'}.`);
    }

    const tierId = String(rawLot.tierId || '').trim();
    const tier = HOUSING_TIERS[tierId];
    if (!tier) {
        throw createError('invalid_tier', `Tier desconhecido "${tierId}" no lote ${rawLot.id}.`);
    }

    const position = normalizePosition(rawLot.position, { required: false });
    const coordsStatus = position ? 'verified' : 'pending_capture';

    const lot = {
        id: String(rawLot.id).trim(),
        label: String(rawLot.label || rawLot.id).trim(),
        tierId: tier.id,
        maxProps: isStrictFiniteNumber(rawLot.maxProps) ? rawLot.maxProps : tier.maxProps,
        rentGalleons: isStrictFiniteNumber(rawLot.rentGalleons) ? rawLot.rentGalleons : tier.rentGalleons,
        buyGalleons: isStrictFiniteNumber(rawLot.buyGalleons) ? rawLot.buyGalleons : tier.buyGalleons,
        coordsStatus,
        position,
        status: String(rawLot.status || 'available').trim().toLowerCase(),
    };

    if (rawLot.areaId) lot.areaId = String(rawLot.areaId).trim();
    if (rawLot.regionId) lot.regionId = String(rawLot.regionId).trim();
    if (rawLot.pinnedAt) lot.pinnedAt = String(rawLot.pinnedAt);
    if (rawLot.pinnedBy !== undefined && rawLot.pinnedBy !== null) lot.pinnedBy = String(rawLot.pinnedBy);

    return lot;
}

function normalizeVillage(rawVillage) {
    if (!rawVillage || typeof rawVillage !== 'object' || !rawVillage.id) {
        throw createError('invalid_village', 'Vila inválida no catálogo.');
    }

    const areaId = String(rawVillage.areaId || 'Overland').trim();
    const regionId = rawVillage.regionId ? String(rawVillage.regionId).trim() : '';
    assertOutsideHogwarts(areaId, `${regionId} ${rawVillage.id}`);

    const position = normalizePosition(rawVillage.position, { required: false });
    const coordsStatus = position ? 'verified' : 'pending_capture';
    const rawLots = Array.isArray(rawVillage.lots) ? rawVillage.lots : [];
    const lots = rawLots.map((lot) => normalizeLot(lot, rawVillage.id));

    const village = {
        id: String(rawVillage.id).trim(),
        pdfNumber: isStrictFiniteNumber(rawVillage.pdfNumber) ? Math.trunc(rawVillage.pdfNumber) : 0,
        label: String(rawVillage.label || rawVillage.id).trim(),
        candidateHlHamlet: String(rawVillage.candidateHlHamlet || '').trim(),
        regionLabel: String(rawVillage.regionLabel || '').trim(),
        description: String(rawVillage.description || '').trim(),
        commonArea: String(rawVillage.commonArea || '').trim(),
        areaId,
        coordsStatus,
        position,
        lots,
    };

    if (regionId) village.regionId = regionId;
    if (rawVillage.pinnedAt) village.pinnedAt = String(rawVillage.pinnedAt);
    if (rawVillage.pinnedBy !== undefined && rawVillage.pinnedBy !== null) village.pinnedBy = String(rawVillage.pinnedBy);

    return village;
}

function normalizeHub(rawHub) {
    if (!rawHub || typeof rawHub !== 'object') {
        throw createError('invalid_hub', 'Hub ausente no catálogo de vilas.');
    }

    const areaId = String(rawHub.areaId || 'Overland').trim();
    const regionId = String(rawHub.regionId || '').trim();
    assertOutsideHogwarts(areaId, `${regionId} ${rawHub.id || ''}`);

    const position = normalizePosition(rawHub.position, { required: false });
    const npcs = Array.isArray(rawHub.npcs)
        ? rawHub.npcs.map((npc) => {
            const npcPos = normalizePosition(npc.position, { required: true });
            return {
                id: String(npc.id || '').trim(),
                label: String(npc.label || npc.id || '').trim(),
                behaviorId: String(npc.behaviorId || '').trim(),
                areaId: String(npc.areaId || areaId).trim(),
                regionId: String(npc.regionId || regionId).trim(),
                coordsStatus: npcPos ? 'verified' : 'pending_capture',
                position: npcPos,
            };
        })
        : [];

    return {
        id: String(rawHub.id || 'hogsmeade_hub').trim(),
        label: String(rawHub.label || '').trim(),
        areaId,
        regionId,
        coordsStatus: position ? 'verified' : 'pending_capture',
        position,
        npcs,
    };
}

function normalizeCatalog(raw) {
    if (!raw || typeof raw !== 'object') {
        throw createError('invalid_catalog', 'Catálogo de vilas inválido.');
    }

    const schema = String(raw.$schema || '').trim();
    if (schema !== SCHEMA_ID) {
        throw createError('invalid_schema', `Schema inválido "${schema}". Esperado "${SCHEMA_ID}".`);
    }

    const rawVillages = Array.isArray(raw.villages) ? raw.villages : [];
    const seenVillageIds = new Set();
    const seenLotIds = new Set();
    const villages = [];

    for (const rawVillage of rawVillages) {
        const village = normalizeVillage(rawVillage);
        if (seenVillageIds.has(village.id)) {
            throw createError('duplicate_village', `Vila duplicada: ${village.id}`);
        }
        seenVillageIds.add(village.id);

        for (const lot of village.lots) {
            if (seenLotIds.has(lot.id)) {
                throw createError('duplicate_lot', `Lote duplicado: ${lot.id}`);
            }
            seenLotIds.add(lot.id);
        }
        villages.push(village);
    }

    return {
        $schema: SCHEMA_ID,
        $version: String(raw.$version || SCHEMA_VERSION),
        $description: raw.$description ? String(raw.$description) : undefined,
        updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
        updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
        hub: normalizeHub(raw.hub),
        villages,
    };
}

function readJsonFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
}

function mergeCatalog(baseCatalog, overrideCatalog) {
    const overrideVillageById = new Map(overrideCatalog.villages.map((v) => [v.id, v]));
    const mergedVillages = baseCatalog.villages.map((baseVillage) => {
        const ovVillage = overrideVillageById.get(baseVillage.id);
        if (!ovVillage) return cloneJson(baseVillage);

        const ovLotById = new Map(ovVillage.lots.map((l) => [l.id, l]));
        const mergedLots = baseVillage.lots.map((baseLot) => {
            const ovLot = ovLotById.get(baseLot.id);
            return ovLot ? cloneJson(ovLot) : cloneJson(baseLot);
        });

        // Preserve any extra lots explicitly defined in override
        const baseLotIds = new Set(baseVillage.lots.map((l) => l.id));
        for (const ovLot of ovVillage.lots) {
            if (!baseLotIds.has(ovLot.id)) {
                mergedLots.push(cloneJson(ovLot));
            }
        }

        return {
            ...cloneJson(baseVillage),
            ...cloneJson(ovVillage),
            lots: mergedLots,
        };
    });

    // Preserve any extra villages explicitly defined in override
    const baseVillageIds = new Set(baseCatalog.villages.map((v) => v.id));
    for (const ovVillage of overrideCatalog.villages) {
        if (!baseVillageIds.has(ovVillage.id)) {
            mergedVillages.push(cloneJson(ovVillage));
        }
    }

    return {
        $schema: SCHEMA_ID,
        $version: overrideCatalog.$version || baseCatalog.$version || SCHEMA_VERSION,
        $description: overrideCatalog.$description || baseCatalog.$description,
        updatedAt: overrideCatalog.updatedAt,
        updatedBy: overrideCatalog.updatedBy,
        hub: overrideCatalog.hub ? cloneJson(overrideCatalog.hub) : cloneJson(baseCatalog.hub),
        villages: mergedVillages,
    };
}

function createVillagesCatalog({
    defaultPath = DEFAULT_VILLAGES_PATH,
    overridePath = DEFAULT_OVERRIDE_PATH,
    logger = console,
} = {}) {
    let state = null;
    let source = 'default';

    function logWarn(msg) {
        if (logger && typeof logger.warn === 'function') {
            logger.warn(msg);
        }
    }

    function load() {
        const baseRaw = readJsonFile(defaultPath);
        const baseCatalog = normalizeCatalog(baseRaw);

        let merged = baseCatalog;
        source = 'default';

        if (overridePath && fs.existsSync(overridePath)) {
            try {
                const overrideRaw = readJsonFile(overridePath);
                const overrideCatalog = normalizeCatalog(overrideRaw);
                merged = mergeCatalog(baseCatalog, overrideCatalog);
                source = 'override';
            } catch (err) {
                logWarn(`[viccs-housing:villages] Override ignorado (${overridePath}): ${err.message}`);
            }
        }

        state = merged;
        return summary();
    }

    function ensureLoaded() {
        if (!state) load();
    }

    function saveOverride() {
        ensureLoaded();
        if (!overridePath) {
            throw createError('override_path_missing', 'Caminho de override não configurado.');
        }

        const dir = path.dirname(overridePath);
        fs.mkdirSync(dir, { recursive: true });

        const payload = {
            $schema: SCHEMA_ID,
            $version: state.$version || SCHEMA_VERSION,
            $description: state.$description,
            updatedAt: state.updatedAt || new Date().toISOString(),
            updatedBy: state.updatedBy || null,
            hub: state.hub,
            villages: state.villages,
        };

        const tmpPath = `${overridePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
        const serialized = `${JSON.stringify(payload, null, 2)}\n`;

        try {
            fs.writeFileSync(tmpPath, serialized, 'utf8');
            fs.renameSync(tmpPath, overridePath);
        } catch (err) {
            try {
                if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
            } catch (_) {
                // ignore cleanup failure
            }
            throw err;
        }

        source = 'override';
        return {
            ok: true,
            path: overridePath,
            savedAt: payload.updatedAt,
        };
    }

    function getHub() {
        ensureLoaded();
        return cloneJson(state.hub);
    }

    function listVillages() {
        ensureLoaded();
        return cloneJson(state.villages);
    }

    function getVillage(id) {
        ensureLoaded();
        const key = String(id || '').trim();
        if (!key) return null;
        const found = state.villages.find((v) => v.id === key);
        return found ? cloneJson(found) : null;
    }

    function listLots({ villageId = null, confirmedOnly = false } = {}) {
        ensureLoaded();
        const targetVillageId = villageId ? String(villageId).trim() : null;
        const results = [];

        for (const village of state.villages) {
            if (targetVillageId && village.id !== targetVillageId) continue;
            for (const lot of village.lots) {
                const isVerified = lot.coordsStatus === 'verified' && lot.position !== null;
                if (confirmedOnly && !isVerified) continue;
                results.push({
                    ...cloneJson(lot),
                    villageId: village.id,
                    villageLabel: village.label,
                    areaId: lot.areaId || village.areaId || 'Overland',
                    regionId: lot.regionId || village.regionId || null,
                });
            }
        }

        return results;
    }

    function pinPosition({
        villageId,
        lotId = null,
        position,
        areaId = 'Overland',
        regionId = '',
        actor = null,
    } = {}) {
        ensureLoaded();

        const vId = String(villageId || '').trim();
        const village = state.villages.find((v) => v.id === vId);
        if (!village) {
            throw createError('village_not_found', `Vila não encontrada: ${vId}`);
        }

        const lId = lotId ? String(lotId).trim() : null;
        let lot = null;
        if (lId) {
            lot = village.lots.find((l) => l.id === lId);
            if (!lot) {
                throw createError('lot_not_found', `Lote "${lId}" não encontrado na vila "${vId}".`);
            }
        }

        const cleanAreaId = String(areaId || 'Overland').trim();
        const cleanRegionId = String(regionId || '').trim();

        // Bloqueia terminantemente dormitórios, salas comunais e interior de Hogwarts.
        assertOutsideHogwarts(cleanAreaId, cleanRegionId);

        const cleanPosition = normalizePosition(position, { required: true });
        const now = new Date().toISOString();
        const cleanActor = actor !== undefined && actor !== null && String(actor).trim() ? String(actor).trim() : null;

        const target = lot || village;
        const previousTarget = cloneJson(target);
        const previousMeta = { updatedAt: state.updatedAt, updatedBy: state.updatedBy };

        target.position = cleanPosition;
        target.coordsStatus = 'verified';
        target.areaId = cleanAreaId;
        if (cleanRegionId) {
            target.regionId = cleanRegionId;
        }
        target.pinnedAt = now;
        target.pinnedBy = cleanActor;

        state.updatedAt = now;
        state.updatedBy = cleanActor;

        try {
            saveOverride();
        } catch (err) {
            // Reverte mutação em memória caso a gravação atômica falhe.
            Object.keys(target).forEach((key) => delete target[key]);
            Object.assign(target, previousTarget);
            state.updatedAt = previousMeta.updatedAt;
            state.updatedBy = previousMeta.updatedBy;
            throw err;
        }

        return {
            ok: true,
            target: lot ? 'lot' : 'village',
            village: cloneJson(village),
            lot: lot ? cloneJson(lot) : null,
            pinnedAt: now,
            pinnedBy: cleanActor,
        };
    }

    function summary() {
        ensureLoaded();
        let villagesVerified = 0;
        let lotsTotal = 0;
        let lotsVerified = 0;
        const lotsByTier = {};
        const lotsByStatus = {};

        for (const village of state.villages) {
            if (village.coordsStatus === 'verified' && village.position !== null) {
                villagesVerified++;
            }
            for (const lot of village.lots) {
                lotsTotal++;
                if (lot.coordsStatus === 'verified' && lot.position !== null) {
                    lotsVerified++;
                }
                lotsByTier[lot.tierId] = (lotsByTier[lot.tierId] || 0) + 1;
                lotsByStatus[lot.status] = (lotsByStatus[lot.status] || 0) + 1;
            }
        }

        return {
            schema: state.$schema,
            version: state.$version,
            source,
            hubVerified: state.hub.coordsStatus === 'verified' && state.hub.position !== null,
            hubRegionId: state.hub.regionId || null,
            villagesTotal: state.villages.length,
            villagesVerified,
            villagesPendingCapture: state.villages.length - villagesVerified,
            lotsTotal,
            lotsVerified,
            lotsPendingCapture: lotsTotal - lotsVerified,
            lotsByTier,
            lotsByStatus,
        };
    }

    load();

    return Object.freeze({
        load,
        saveOverride,
        getHub,
        listVillages,
        getVillage,
        listLots,
        pinPosition,
        summary,
    });
}

module.exports = {
    SCHEMA_ID,
    SCHEMA_VERSION,
    DEFAULT_VILLAGES_PATH,
    DEFAULT_OVERRIDE_PATH,
    createVillagesCatalog,
};
