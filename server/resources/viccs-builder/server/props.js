// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Prop Service & Asset Catalog
// Arquivo: server/props.js
// Descrição: Catálogo pesquisável, spawn via WorldObject.create,
//            transformação live por Gizmo, undo/redo e persistência.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const { normalizePropInput, normalizePosition, normalizeRotation, normalizeScale, cleanText } = require('../shared/validation');

function createPropService({
    config,
    database,
    spatialIndex,
    worldStreamer,
    worldObjectApi,
    levelObjectsApi,
    colliderSync = null,
    viccsCore,
    logger,
    catalogPath = null,
}) {
    const catalog = [];
    const catalogMap = new Map();
    const props = new Map(); // propId -> record
    const levelOverrides = new Map(); // overrideKey -> { overrideKey, action, propId, ... }
    const levelKeyToPropId = new Map(); // sourceLevelKey -> propId
    const entityIdToPropId = new Map(); // host WorldObject.id -> propId
    const liveHandles = new Map(); // propId -> WorldObject handle
    const handleSignatures = new Map(); // propId -> signature completa
    const handleStaticSignatures = new Map(); // propId -> model/world/collision/material
    const propBoundsMap = new Map(); // propId -> { offset, extent }
    const modelBoundsMap = new Map(); // modelPath -> { offset, extent }
    const locks = new Map(); // propId -> { playerId, actorName, lockedAt }
    const undoStacks = new Map(); // playerId -> { undo: [], redo: [] }
    const pendingCommits = new Map(); // group/prop debounce timers
    const pendingColliderSyncs = new Map(); // propId -> timeout

    function clearPendingColliderSync(propId) {
        const t = pendingColliderSyncs.get(propId);
        if (t) {
            clearTimeout(t);
            pendingColliderSyncs.delete(propId);
        }
    }

    function getPropBounds(prop) {
        if (!prop) return null;
        return prop.bounds || propBoundsMap.get(prop.propId) || modelBoundsMap.get(prop.model) || null;
    }

    function scheduleColliderSync(propId, delayMs = 160) {
        clearPendingColliderSync(propId);
        const t = setTimeout(() => {
            pendingColliderSyncs.delete(propId);
            const p = props.get(propId);
            if (!p || !liveHandles.has(propId)) return;
            colliderSync?.syncProp?.(p, getPropBounds(p));
        }, delayMs);
        if (typeof t?.unref === 'function') t.unref();
        pendingColliderSyncs.set(propId, t);
    }

    function loadCatalog() {
        const resolved = catalogPath || path.resolve(process.cwd(), 'data', 'viccs-builder-catalog.json');
        const exampleFallback = path.resolve(process.cwd(), 'data', 'viccs-builder-catalog.example.json');
        let raw = null;
        for (const p of [resolved, exampleFallback]) {
            if (fs.existsSync(p)) {
                try {
                    raw = JSON.parse(fs.readFileSync(p, 'utf8'));
                    break;
                } catch (err) {
                    logger?.warn?.(`[viccs-builder] Erro ao ler catálogo ${p}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }
        catalog.length = 0;
        catalogMap.clear();
        const list = Array.isArray(raw?.items) ? raw.items : [];
        for (const item of list) {
            if (!item || !item.id || !item.model) continue;
            const clean = {
                id: String(item.id),
                label: String(item.label || item.id),
                category: String(item.category || 'Decoração Geral'),
                tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()) : [],
                model: String(item.model),
                defaults: item.defaults || { scale: 1.0, collision: true },
                validated: item.validated !== false,
                source: String(item.source || 'catalog'),
            };
            catalog.push(clean);
            catalogMap.set(clean.id, clean);
        }
        return catalog.length;
    }

    function saveCatalog(targetPath = null) {
        const p = targetPath || catalogPath || path.resolve(process.cwd(), 'data', 'viccs-builder-catalog.json');
        try {
            database.exportSnapshotAtomic(p, {
                $schema: 'viccs-builder-catalog',
                $version: '1.0.0',
                items: catalog,
            });
            return true;
        } catch (_) {
            return false;
        }
    }

    function queryCatalog({ query = '', category = '', offset = 0, limit = 60 } = {}) {
        const q = String(query || '').trim().toLowerCase();
        const cat = String(category || '').trim();
        const maxLim = Math.min(80, Math.max(1, Number(limit) || Number(config?.limits?.catalogQueryLimit) || 60));
        const off = Math.max(0, Math.trunc(Number(offset) || 0));

        const categories = [...new Set(catalog.map((c) => c.category))].sort();
        const matches = catalog.filter((entry) => {
            if (cat && entry.category !== cat) return false;
            if (!q) return true;
            return (
                entry.label.toLowerCase().includes(q) ||
                entry.id.toLowerCase().includes(q) ||
                entry.category.toLowerCase().includes(q) ||
                entry.model.toLowerCase().includes(q) ||
                entry.tags.some((t) => t.includes(q))
            );
        });

        return {
            total: matches.length,
            offset: off,
            limit: maxLim,
            categories,
            items: matches.slice(off, off + maxLim),
        };
    }

    function worldKey(propId) {
        return `viccs-builder:prop:${propId}`;
    }

    function buildStaticSignature(prop) {
        return JSON.stringify([
            prop.model,
            prop.map || '',
            prop.areaId || '',
            Number(prop.virtualWorld || 0),
            prop.collision !== false,
            prop.material || '',
            Number(prop.drawDistance || 0),
        ]);
    }

    function buildPropSignature(prop) {
        return JSON.stringify([
            buildStaticSignature(prop),
            Number(prop.position?.x || 0),
            Number(prop.position?.y || 0),
            Number(prop.position?.z || 0),
            Number(prop.rotation?.pitch || 0),
            Number(prop.rotation?.yaw || 0),
            Number(prop.rotation?.roll || 0),
            Number(prop.scale?.x || 1),
            Number(prop.scale?.y || 1),
            Number(prop.scale?.z || 1),
        ]);
    }

    function destroyRuntimeProp(propId) {
        clearPendingColliderSync(propId);
        colliderSync?.removeProp?.(propId);
        const key = worldKey(propId);
        const existing = liveHandles.get(propId);
        if (existing?.id !== undefined) {
            entityIdToPropId.delete(Number(existing.id));
        }
        liveHandles.delete(propId);
        handleSignatures.delete(propId);
        handleStaticSignatures.delete(propId);
        if (existing && typeof existing.destroy === 'function') {
            try {
                existing.destroy();
            } catch (_) { }
        }
        if (worldObjectApi && typeof worldObjectApi.destroy === 'function') {
            try {
                worldObjectApi.destroy(key);
            } catch (_) { }
        }
    }

    function serializeProp(prop) {
        if (!prop) return null;
        const h = liveHandles.get(prop.propId);
        const eid = h?.id !== undefined ? Number(h.id) : null;
        const cachedBounds = prop.bounds || propBoundsMap.get(prop.propId) || modelBoundsMap.get(prop.model) || null;
        return {
            ...prop,
            bounds: cachedBounds,
            entityId: Number.isFinite(eid) ? eid : null,
        };
    }

    function toEnginePosition(pos) {
        const x = Number(pos?.x || 0);
        const y = Number(pos?.y || 0);
        const z = Number(pos?.z || 0);
        if (typeof Vector3 === 'function') {
            try { return new Vector3(x, y, z); } catch (_) { }
        }
        return { x, y, z };
    }

    function toEngineRotation(rot) {
        const pitch = Number(rot?.pitch || 0);
        const yaw = Number(rot?.yaw || 0);
        const roll = Number(rot?.roll || 0);
        const DEG2RAD = Math.PI / 180;
        if (typeof Quaternion !== 'undefined' && typeof Quaternion.fromEuler === 'function') {
            try {
                return Quaternion.fromEuler(pitch * DEG2RAD, yaw * DEG2RAD, roll * DEG2RAD);
            } catch (_) { }
        }
        if (typeof Vector3 === 'function') {
            try { return new Vector3(pitch, yaw, roll); } catch (_) { }
        }
        return { x: pitch, y: yaw, z: roll };
    }

    function applyPropTransformInPlace(handle, prop) {
        if (!handle || !prop) return false;
        let movedPos = false;
        try {
            if (typeof handle.setPosition === 'function') {
                handle.setPosition(prop.position.x, prop.position.y, prop.position.z);
                movedPos = true;
            } else if ('position' in handle) {
                handle.position = toEnginePosition(prop.position);
                movedPos = true;
            }
        } catch (_) {
            return false;
        }
        if (!movedPos) return false;

        try {
            if (typeof handle.setRotation === 'function') {
                handle.setRotation(prop.rotation.pitch, prop.rotation.yaw, prop.rotation.roll);
            } else if ('rotation' in handle) {
                handle.rotation = toEngineRotation(prop.rotation);
            }
        } catch (_) { }

        try {
            if (typeof handle.setScale === 'function') {
                handle.setScale(prop.scale.x, prop.scale.y, prop.scale.z);
            } else if ('scale' in handle && handle.scale !== undefined) {
                if (typeof handle.scale === 'number') {
                    handle.scale = prop.scale.x;
                } else {
                    handle.scale = toEnginePosition(prop.scale);
                }
            }
        } catch (_) { }

        return true;
    }

    function spawnRuntimeProp(prop) {
        if (!prop || !worldObjectApi || typeof worldObjectApi.create !== 'function') return false;
        const fullSig = buildPropSignature(prop);
        const staticSig = buildStaticSignature(prop);
        const existingHandle = liveHandles.get(prop.propId);

        if (existingHandle && handleSignatures.get(prop.propId) === fullSig) {
            return true;
        }

        const hasPosSetter = Boolean(
            existingHandle
            && (typeof existingHandle.setPosition === 'function' || existingHandle.position !== undefined || 'position' in existingHandle),
        );
        const canMoveInPlace = Boolean(
            existingHandle
            && handleStaticSignatures.get(prop.propId) === staticSig
            && hasPosSetter,
        );
        if (canMoveInPlace && applyPropTransformInPlace(existingHandle, prop)) {
            handleSignatures.set(prop.propId, fullSig);
            scheduleColliderSync(prop.propId, 160);
            return true;
        }

        destroyRuntimeProp(prop.propId);
        const streamRange = Math.min(45000, Math.max(1000, Number(config?.streaming?.defaultStreamRangeCm) || 45000));
        const vw = Math.max(0, Math.trunc(Number(prop.virtualWorld) || 0));
        const mapName = String(prop.map || '').trim();
        const needsCustomScope = vw > 0 || Boolean(mapName && mapName.toLowerCase() !== 'overland');
        const safeScale = Math.max(0.1, Number(prop.scale?.x || 1));
        const opts = {
            x: prop.position.x,
            y: prop.position.y,
            z: prop.position.z,
            pitch: prop.rotation.pitch,
            yaw: prop.rotation.yaw,
            roll: prop.rotation.roll,
            scale: safeScale,
            collision: prop.collision !== false,
            streamRange,
        };
        if (needsCustomScope) {
            opts.virtualWorld = vw;
            if (mapName) opts.map = mapName;
        }
        if (prop.drawDistance > 0) opts.drawDistance = prop.drawDistance;
        if (prop.material) opts.material = prop.material;

        try {
            const handle = worldObjectApi.create(worldKey(prop.propId), prop.model, opts);
            if (!handle) return false;
            if (needsCustomScope && typeof handle.setVirtualWorld === 'function') {
                try {
                    if (mapName && mapName.toLowerCase() !== 'overland') handle.setVirtualWorld(vw, mapName);
                    else handle.setVirtualWorld(vw);
                } catch (_) { }
            }
            if (typeof handle.setScale === 'function' && (safeScale !== prop.scale.y || safeScale !== prop.scale.z)) {
                try {
                    handle.setScale(safeScale, Math.max(0.1, Number(prop.scale.y || safeScale)), Math.max(0.1, Number(prop.scale.z || safeScale)));
                } catch (_) { }
            }
            liveHandles.set(prop.propId, handle);
            if (handle.id !== undefined && Number.isFinite(Number(handle.id))) {
                entityIdToPropId.set(Number(handle.id), prop.propId);
            }
            handleSignatures.set(prop.propId, fullSig);
            handleStaticSignatures.set(prop.propId, staticSig);
            colliderSync?.syncProp?.(prop, getPropBounds(prop));
            return true;
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Falha ao spawnar prop '${prop.propId}' (${prop.model}): ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    function pushUndo(playerId, action) {
        const depth = Math.max(5, Number(config?.limits?.undoDepth) || 50);
        let stack = undoStacks.get(playerId);
        if (!stack) {
            stack = { undo: [], redo: [] };
            undoStacks.set(playerId, stack);
        }
        stack.undo.push(action);
        if (stack.undo.length > depth) stack.undo.shift();
        stack.redo.length = 0;
    }

    function cloneProp(p) {
        return JSON.parse(JSON.stringify(p));
    }

    function validateDistance(player, targetPos) {
        if (!player?.position) return true;
        const maxDist = Math.max(500, Number(config?.limits?.maxEditDistanceCm) || 35000);
        const d = Math.hypot(
            Number(player.position.x) - Number(targetPos.x),
            Number(player.position.y) - Number(targetPos.y),
            Number(player.position.z) - Number(targetPos.z),
        );
        return d <= maxDist;
    }

    async function hydrateFromDb() {
        const [rows, ovRows] = await Promise.all([
            database.listProps(),
            typeof database.listLevelOverrides === 'function' ? database.listLevelOverrides() : Promise.resolve([]),
        ]);
        props.clear();
        levelKeyToPropId.clear();
        levelOverrides.clear();
        for (const row of rows) {
            props.set(row.propId, row);
            if (row.sourceLevelKey) levelKeyToPropId.set(row.sourceLevelKey, row.propId);
            spatialIndex.upsert(row.propId, 'prop', row);
        }
        for (const ov of ovRows) {
            if (!ov?.overrideKey) continue;
            levelOverrides.set(ov.overrideKey, ov);
            if (ov.propId) levelKeyToPropId.set(ov.overrideKey, ov.propId);
            try {
                levelObjectsApi?.hide?.(ov.overrideKey);
            } catch (_) { }
        }
        return rows.length;
    }

    async function hideLevelObject(player, rawInput, actorName = 'Admin') {
        const key = cleanText(rawInput?.levelObjectKey || rawInput?.overrideKey || '', 160);
        if (!key) return { ok: false, error: 'Chave LevelObject inválida.' };
        const pos = rawInput?.position ? normalizePosition(rawInput.position) : null;
        if (pos && !validateDistance(player, pos)) {
            return { ok: false, error: 'Objeto nativo fora do alcance máximo de edição.' };
        }
        const ov = {
            overrideKey: key,
            action: 'hide',
            propId: null,
            levelName: cleanText(rawInput?.level || rawInput?.levelName || '', 120) || null,
            meshPath: cleanText(rawInput?.mesh || '', 255) || null,
            actorName: cleanText(rawInput?.label || rawInput?.actor || key, 160) || key,
            position: pos,
            updatedBy: actorName,
        };
        try {
            levelObjectsApi?.hide?.(key);
        } catch (err) {
            return { ok: false, error: `Falha ao ocultar objeto do mundo: ${err instanceof Error ? err.message : String(err)}` };
        }
        levelOverrides.set(key, ov);
        await database.upsertLevelOverride?.(ov);
        if (player?.id !== undefined) {
            pushUndo(player.id, { type: 'hideLevel', overrideKey: key, before: null, after: ov });
        }
        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'levelObject.hide',
                actorName,
                reason: key,
                after: { levelName: ov.levelName, actorName: ov.actorName },
            });
        } catch (_) { }
        return { ok: true, override: ov };
    }

    async function claimLevelObject(player, rawInput, actorName = 'Admin') {
        if (config?.featureToggles?.enableProps === false) {
            return { ok: false, error: 'Módulo de props desativado.' };
        }
        const key = cleanText(rawInput?.levelObjectKey || '', 160);
        if (!key) return { ok: false, error: 'Chave LevelObject inválida.' };

        const existingId = levelKeyToPropId.get(key);
        if (existingId && props.has(existingId)) {
            return { ok: true, prop: serializeProp(props.get(existingId)), alreadyClaimed: true, spawned: true };
        }

        const mesh = cleanText(rawInput?.mesh || '', 255);
        if (!mesh || !mesh.startsWith('/Game/')) {
            return { ok: false, error: 'Esse objeto nativo não expõe malha /Game/ editável; use Ocultar/Remover [DEL] para apagá-lo.' };
        }

        const norm = normalizePropInput({
            catalogId: 'world_level_object',
            label: cleanText(rawInput?.label || rawInput?.actor || mesh.split('.').pop(), 120),
            model: mesh,
            position: rawInput?.rootPosition || rawInput?.position,
            rotation: rawInput?.rotation || { pitch: 0, yaw: Number(rawInput?.yaw || 0), roll: 0 },
            scale: rawInput?.scale || { x: 1, y: 1, z: 1 },
            map: rawInput?.map || rawInput?.level || 'Overland',
            areaId: rawInput?.areaId || null,
            virtualWorld: Number(rawInput?.virtualWorld || 0),
            collision: true,
            bounds: rawInput?.bounds || null,
            sourceLevelKey: key,
        }, { config, catalogMap: null, actorName });
        if (!norm.ok) return norm;
        const rec = norm.value;
        if (rec.bounds) {
            propBoundsMap.set(rec.propId, rec.bounds);
            modelBoundsMap.set(rec.model, rec.bounds);
        }

        if (!validateDistance(player, rec.position)) {
            return { ok: false, error: 'Objeto fora do alcance máximo de edição.' };
        }

        const spawned = spawnRuntimeProp(rec);
        if (!spawned && worldObjectApi?.create) {
            return { ok: false, error: 'O host não conseguiu clonar a malha desse ator nativo; tente Ocultar [DEL].' };
        }

        try {
            levelObjectsApi?.hide?.(key);
        } catch (_) { }

        props.set(rec.propId, rec);
        levelKeyToPropId.set(key, rec.propId);
        const idxCell = spatialIndex.upsert(rec.propId, 'prop', rec);
        worldStreamer.notifyItemUpdated('prop', rec.propId, idxCell, spawned);

        const ov = {
            overrideKey: key,
            action: 'replace',
            propId: rec.propId,
            levelName: cleanText(rawInput?.level || rec.map || '', 120) || null,
            meshPath: rec.model,
            actorName: rec.label,
            position: rec.position,
            updatedBy: actorName,
        };
        levelOverrides.set(key, ov);
        await Promise.all([
            database.insertProp(rec),
            database.upsertLevelOverride?.(ov),
        ]);

        if (player?.id !== undefined) {
            pushUndo(player.id, { type: 'claimLevel', propId: rec.propId, overrideKey: key, before: null, after: cloneProp(rec), override: ov });
        }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'levelObject.claim',
                actorName,
                reason: key,
                after: { propId: rec.propId, model: rec.model, position: rec.position },
            });
        } catch (_) { }

        return { ok: true, prop: serializeProp(rec), override: ov, spawned };
    }

    async function restoreLevelObject(player, overrideKey, actorName = 'Admin') {
        const key = cleanText(overrideKey || '', 160);
        if (!key) return { ok: false, error: 'Chave inválida.' };
        const ov = levelOverrides.get(key) || null;
        const linkedPropId = levelKeyToPropId.get(key) || ov?.propId || null;

        if (linkedPropId && props.has(linkedPropId)) {
            const p = props.get(linkedPropId);
            props.delete(linkedPropId);
            spatialIndex.remove(linkedPropId, 'prop');
            worldStreamer.notifyItemRemoved('prop', linkedPropId);
            destroyRuntimeProp(linkedPropId);
            locks.delete(linkedPropId);
            await database.softDeleteProp(linkedPropId, actorName);
            if (p?.sourceLevelKey) levelKeyToPropId.delete(p.sourceLevelKey);
        }
        levelKeyToPropId.delete(key);
        levelOverrides.delete(key);
        try {
            levelObjectsApi?.show?.(key);
        } catch (_) { }
        await database.softDeleteLevelOverride?.(key, actorName);
        return { ok: true, overrideKey: key, propId: linkedPropId };
    }

    async function placeProp(player, rawInput, actorName = 'Admin') {
        if (config?.featureToggles?.enableProps === false) {
            return { ok: false, error: 'Módulo de props desativado.' };
        }
        const maxTotal = Math.max(10, Number(config?.limits?.maxPropsTotal) || 5000);
        if (props.size >= maxTotal) {
            return { ok: false, error: `Limite global de props (${maxTotal}) atingido.` };
        }

        const norm = normalizePropInput(rawInput, { config, catalogMap, actorName });
        if (!norm.ok) return norm;
        const rec = norm.value;

        if (!validateDistance(player, rec.position)) {
            return { ok: false, error: 'Posição além do alcance máximo de edição permitido.' };
        }

        const cellKey = spatialIndex.cellKeyForRecord(rec);
        const maxCell = Math.max(10, Number(config?.limits?.maxPropsPerCell) || 400);
        if (spatialIndex.countInCell(cellKey, 'prop') >= maxCell) {
            return { ok: false, error: `Célula espacial atingiu limite (${maxCell} props).` };
        }

        props.set(rec.propId, rec);
        if (rec.bounds) {
            propBoundsMap.set(rec.propId, rec.bounds);
            modelBoundsMap.set(rec.model, rec.bounds);
        }
        const idxCell = spatialIndex.upsert(rec.propId, 'prop', rec);
        const spawned = spawnRuntimeProp(rec);
        worldStreamer.notifyItemUpdated('prop', rec.propId, idxCell, spawned);
        await database.insertProp(rec);

        if (player?.id !== undefined) {
            pushUndo(player.id, { type: 'place', propId: rec.propId, before: null, after: cloneProp(rec) });
        }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'prop.place',
                actorName,
                reason: rec.catalogId,
                after: { propId: rec.propId, model: rec.model, position: rec.position },
            });
        } catch (_) { }

        return { ok: true, prop: serializeProp(rec), spawned };
    }

    function applyLiveTransform(player, payload, actorName = 'Admin') {
        const propId = String(payload?.propId || '').trim();
        const prop = props.get(propId);
        if (!prop) return { ok: false, error: 'Prop não encontrado.' };
        if (prop.locked) return { ok: false, error: 'Este prop está travado.' };

        const lockOwner = locks.get(propId);
        if (lockOwner && player?.id !== undefined && lockOwner.playerId !== player.id) {
            return { ok: false, error: `Prop em edição por ${lockOwner.actorName}.` };
        }

        const nextPos = payload.position ? normalizePosition(payload.position) : prop.position;
        if (!nextPos || !validateDistance(player, nextPos)) {
            return { ok: false, error: 'Posição fora de alcance.' };
        }

        prop.position = nextPos;
        prop.rotation = payload.rotation ? normalizeRotation(payload.rotation) : prop.rotation;
        prop.scale = payload.scale !== undefined ? normalizeScale(payload.scale, config?.limits) : prop.scale;
        if (payload.collision !== undefined) prop.collision = Boolean(payload.collision);
        if (payload.label !== undefined) prop.label = cleanText(payload.label, 120) || prop.label;
        prop.updatedBy = actorName;

        const cellKey = spatialIndex.upsert(propId, 'prop', prop);
        const spawned = spawnRuntimeProp(prop);
        worldStreamer.notifyItemUpdated('prop', propId, cellKey, spawned);
        return { ok: true, prop: serializeProp(prop) };
    }

    async function commitProp(player, payload, actorName = 'Admin') {
        const propId = String(payload?.propId || '').trim();
        const existing = props.get(propId);
        if (!existing) return { ok: false, error: 'Prop não encontrado.' };
        if (existing.locked && payload.locked !== false) {
            return { ok: false, error: 'Prop está travado; destrave antes de editar.' };
        }

        const before = cloneProp(existing);
        const live = applyLiveTransform(player, payload, actorName);
        if (!live.ok) return live;

        if (payload.locked !== undefined) existing.locked = Boolean(payload.locked);
        if (payload.groupId !== undefined) existing.groupId = cleanText(payload.groupId || '', 40) || null;
        if (payload.material !== undefined) existing.material = cleanText(payload.material || '', 200) || null;
        clearPendingColliderSync(existing.propId);
        if (liveHandles.has(existing.propId)) {
            colliderSync?.syncProp?.(existing, getPropBounds(existing));
        }

        const dbRes = await database.updatePropWithRev(existing, existing.rev);
        if (dbRes.conflict) {
            return { ok: false, error: 'Conflito de revisão (rev) — outro admin alterou este prop.' };
        }
        existing.rev = dbRes.rev;

        if (player?.id !== undefined) {
            pushUndo(player.id, { type: 'update', propId, before, after: cloneProp(existing) });
        }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'prop.commit',
                actorName,
                reason: propId,
                after: { rev: existing.rev, position: existing.position, rotation: existing.rotation, scale: existing.scale },
            });
        } catch (_) { }

        return { ok: true, prop: serializeProp(existing) };
    }

    async function removeProp(player, propId, actorName = 'Admin') {
        const id = String(propId || '').trim();
        const existing = props.get(id);
        if (!existing) return { ok: false, error: 'Prop não encontrado.' };
        if (existing.locked) return { ok: false, error: 'Prop está travado.' };

        const before = cloneProp(existing);
        props.delete(id);
        spatialIndex.remove(id, 'prop');
        worldStreamer.notifyItemRemoved('prop', id);
        destroyRuntimeProp(id);
        locks.delete(id);
        await database.softDeleteProp(id, actorName);
        if (existing.sourceLevelKey) {
            levelKeyToPropId.delete(existing.sourceLevelKey);
            const ov = levelOverrides.get(existing.sourceLevelKey);
            if (ov) {
                ov.action = 'hide';
                ov.propId = null;
                await database.upsertLevelOverride?.(ov);
            }
        }

        if (player?.id !== undefined) {
            pushUndo(player.id, { type: 'remove', propId: id, before, after: null });
        }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'prop.remove',
                actorName,
                reason: id,
            });
        } catch (_) { }

        return { ok: true, propId: id };
    }

    async function undo(player, actorName = 'Admin') {
        const stack = player?.id !== undefined ? undoStacks.get(player.id) : null;
        if (!stack || stack.undo.length === 0) {
            return { ok: false, error: 'Nada para desfazer.' };
        }
        const entry = stack.undo.pop();
        stack.redo.push(entry);

        if (entry.type === 'hideLevel') {
            levelOverrides.delete(entry.overrideKey);
            try { levelObjectsApi?.show?.(entry.overrideKey); } catch (_) { }
            await database.softDeleteLevelOverride?.(entry.overrideKey, actorName);
            return { ok: true, action: 'restored_level', overrideKey: entry.overrideKey };
        }
        if (entry.type === 'claimLevel') {
            await restoreLevelObject(player, entry.overrideKey, actorName);
            return { ok: true, action: 'restored_level', overrideKey: entry.overrideKey, propId: entry.propId };
        }
        if (entry.type === 'place') {
            props.delete(entry.propId);
            spatialIndex.remove(entry.propId, 'prop');
            worldStreamer.notifyItemRemoved('prop', entry.propId);
            destroyRuntimeProp(entry.propId);
            await database.softDeleteProp(entry.propId, actorName);
            return { ok: true, action: 'removed', propId: entry.propId };
        }
        if (entry.type === 'remove' && entry.before) {
            const restored = cloneProp(entry.before);
            props.set(restored.propId, restored);
            const c = spatialIndex.upsert(restored.propId, 'prop', restored);
            const spawned = spawnRuntimeProp(restored);
            worldStreamer.notifyItemUpdated('prop', restored.propId, c, spawned);
            await database.restoreProp(restored.propId, actorName);
            return { ok: true, action: 'restored', prop: restored };
        }
        if (entry.type === 'update' && entry.before) {
            const prev = cloneProp(entry.before);
            const cur = props.get(entry.propId);
            prev.rev = cur ? cur.rev : prev.rev;
            props.set(prev.propId, prev);
            const c = spatialIndex.upsert(prev.propId, 'prop', prev);
            const spawned = spawnRuntimeProp(prev);
            worldStreamer.notifyItemUpdated('prop', prev.propId, c, spawned);
            const dbRes = await database.updatePropWithRev(prev, prev.rev);
            if (dbRes.ok) prev.rev = dbRes.rev;
            return { ok: true, action: 'reverted', prop: prev };
        }
        return { ok: false, error: 'Operação de undo desconhecida.' };
    }

    async function redo(player, actorName = 'Admin') {
        const stack = player?.id !== undefined ? undoStacks.get(player.id) : null;
        if (!stack || stack.redo.length === 0) {
            return { ok: false, error: 'Nada para refazer.' };
        }
        const entry = stack.redo.pop();
        stack.undo.push(entry);

        if (entry.type === 'remove') {
            props.delete(entry.propId);
            spatialIndex.remove(entry.propId, 'prop');
            worldStreamer.notifyItemRemoved('prop', entry.propId);
            destroyRuntimeProp(entry.propId);
            await database.softDeleteProp(entry.propId, actorName);
            return { ok: true, action: 'removed', propId: entry.propId };
        }
        if ((entry.type === 'place' || entry.type === 'update') && entry.after) {
            const next = cloneProp(entry.after);
            const cur = props.get(next.propId);
            next.rev = cur ? cur.rev : next.rev;
            props.set(next.propId, next);
            const c = spatialIndex.upsert(next.propId, 'prop', next);
            const spawned = spawnRuntimeProp(next);
            worldStreamer.notifyItemUpdated('prop', next.propId, c, spawned);
            if (entry.type === 'place') await database.restoreProp(next.propId, actorName);
            else {
                const dbRes = await database.updatePropWithRev(next, next.rev);
                if (dbRes.ok) next.rev = dbRes.rev;
            }
            return { ok: true, action: 'reapplied', prop: next };
        }
        return { ok: false, error: 'Operação de redo desconhecida.' };
    }

    function probeModel(target, origin = { x: 0, y: 0, z: -9000 }) {
        const entry = catalogMap.get(target) || catalog.find((c) => c.model === target);
        const model = entry ? entry.model : String(target || '').trim();
        if (/_ConvSocket|_COL\b/i.test(model)) {
            return {
                ok: false,
                model,
                reason: 'Asset é apenas helper de colisão/socket (_COL/_ConvSocket) e não possui malha visível.',
            };
        }
        if (!model || !worldObjectApi?.create) {
            return { ok: false, model, reason: 'WorldObject API indisponível.' };
        }
        const key = `viccs-builder:probe:${Date.now()}`;
        try {
            const obj = worldObjectApi.create(key, model, {
                x: Number(origin.x || 0),
                y: Number(origin.y || 0),
                z: Number(origin.z || 0),
                collision: false,
            });
            const ok = Boolean(obj);
            try { worldObjectApi.destroy(key); } catch (_) { }
            if (entry) {
                entry.validated = ok;
                saveCatalog();
            }
            const inferredRisk = entry?.renderRisk
                || (/_C$/i.test(model) ? 'blueprint' : (/\/Levels\/|SUB_/i.test(model) ? 'sublevel' : null));
            const warning = inferredRisk === 'sublevel'
                ? 'Aceito pelo servidor, mas luminárias/assets de Hogwarts podem parecer invisíveis fora de subníveis do Castelo.'
                : (inferredRisk === 'blueprint' ? 'Blueprint pode depender de ator/subnível específico do mapa.' : null);
            return { ok, model, warning };
        } catch (err) {
            if (entry) {
                entry.validated = false;
                saveCatalog();
            }
            return { ok: false, model, reason: err instanceof Error ? err.message : String(err) };
        }
    }

    function listNearbyProps(position, mapId = 'Overland', virtualWorld = 0, maxDistCm = 15000, limit = 80) {
        const pos = position || { x: 0, y: 0, z: 0 };
        const items = [];
        for (const p of props.values()) {
            if (Number(p.virtualWorld || 0) !== Number(virtualWorld || 0)) continue;
            const dist = Math.hypot(p.position.x - pos.x, p.position.y - pos.y, p.position.z - pos.z);
            if (dist <= maxDistCm || (mapId && p.map === mapId && maxDistCm >= 50000)) {
                items.push({ ...serializeProp(p), distanceCm: Math.round(dist), active: liveHandles.has(p.propId) });
            }
        }
        items.sort((a, b) => a.distanceCm - b.distanceCm);
        return items.slice(0, limit);
    }

    function destroyAllRuntime() {
        for (const propId of [...liveHandles.keys()]) {
            destroyRuntimeProp(propId);
        }
        for (const t of pendingColliderSyncs.values()) clearTimeout(t);
        pendingColliderSyncs.clear();
        for (const t of pendingCommits.values()) clearTimeout(t);
        pendingCommits.clear();
        locks.clear();
    }

    return {
        loadCatalog,
        saveCatalog,
        queryCatalog,
        getCatalogEntry: (id) => catalogMap.get(id) || null,
        getProp: (id) => serializeProp(props.get(String(id || '')) || null),
        getPropByEntityId: (entityId) => {
            const propId = entityIdToPropId.get(Number(entityId));
            return propId ? serializeProp(props.get(propId) || null) : null;
        },
        listAllProps: () => [...props.values()].map(serializeProp),
        listLevelOverrides: () => [...levelOverrides.values()],
        listNearbyProps,
        hydrateFromDb,
        placeProp,
        hideLevelObject,
        claimLevelObject,
        restoreLevelObject,
        applyLiveTransform,
        commitProp,
        removeProp,
        undo,
        redo,
        probeModel,
        activateProp: (id) => {
            const p = props.get(id);
            return p ? spawnRuntimeProp(p) : false;
        },
        hibernateProp: (id) => {
            destroyRuntimeProp(id);
            return true;
        },
        lockProp: (id, player, actorName) => {
            if (!props.has(id)) return false;
            locks.set(id, { playerId: player?.id, actorName, lockedAt: Date.now() });
            return true;
        },
        unlockPlayerLocks: (playerId) => {
            for (const [k, v] of locks.entries()) {
                if (v.playerId === playerId) locks.delete(k);
            }
        },
        destroyAllRuntime,
        stats: () => ({
            catalogCount: catalog.length,
            totalProps: props.size,
            activeRuntimeProps: liveHandles.size,
            totalLevelOverrides: levelOverrides.size,
        }),
    };
}

module.exports = {
    createPropService,
};

