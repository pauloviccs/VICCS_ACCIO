// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Decorate Mode Client Session Controller
// Arquivo: client/decorate-mode.js
// Descrição: Gerencia sessão local de decoração (ferramentas, seleção,
//            snap-to-grid, undo/redo, preview via WorldObject com
//            cleanup rigoroso, commit para servidor e zero vazamentos).
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    function resolveModule(globalName, requirePath) {
        if (global && global[globalName]) return global[globalName];
        if (typeof require === 'function') {
            try { return require(requirePath); } catch (_) { }
        }
        return null;
    }

    const G = resolveModule('ViccsHousingGridMath', '../shared/grid-math');
    const CamMod = resolveModule('ViccsHousingCamera', './camera');

    const VALID_TOOLS = Object.freeze(['move', 'rotate', 'elevate', 'copy', 'sell']);

    function clone(val) {
        if (val === null || val === undefined || typeof val !== 'object') return val;
        try { return JSON.parse(JSON.stringify(val)); } catch (_) { return Object.assign({}, val); }
    }

    function createDecorateModeController(options = {}) {
        const emitServer = typeof options.emitServer === 'function' ? options.emitServer : () => {};
        const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
        const worldObjectApi = options.worldObjectApi || (typeof WorldObject !== 'undefined' ? WorldObject : null);
        const cameraCtrl = options.cameraController || (
            CamMod && typeof CamMod.createIsometricCameraController === 'function'
                ? CamMod.createIsometricCameraController(options.cameraOptions || {})
                : null
        );

        let active = false;
        let house = null;
        let bounds = G ? G.normalizeBounds(options.bounds) : {
            minX: -650, maxX: 650, minY: -550, maxY: 550, minZ: -50, maxZ: 480,
        };
        let gridEnabled = options.gridEnabled !== false;
        let gridSizeCm = Number(options.gridSizeCm || G?.DEFAULT_GRID_SIZE_CM || 50);
        let activeTool = 'move';
        let activeCategory = 'mobilia';
        let selectedItemId = null;
        let placedItems = [];
        let preview = null; // { propId, position, rotation, scale, meta, handle }
        let undoRedo = G ? G.createUndoRedoStack(options.maxUndoDepth || 50) : null;
        let timers = new Set();

        function clearAllTimers() {
            for (const id of timers) {
                try { clearTimeout(id); } catch (_) { }
                try { clearInterval(id); } catch (_) { }
            }
            timers.clear();
        }

        function destroyPreviewHandle() {
            if (!preview || preview.handle === null || preview.handle === undefined) return;
            const handle = preview.handle;
            preview.handle = null;
            if (worldObjectApi && typeof worldObjectApi.destroy === 'function') {
                try { worldObjectApi.destroy(handle); } catch (_) { }
            }
        }

        function syncPreviewHandle() {
            if (!preview) return;
            if (!worldObjectApi) return;

            if (preview.handle === null || preview.handle === undefined) {
                if (typeof worldObjectApi.create === 'function') {
                    try {
                        preview.handle = worldObjectApi.create(
                            preview.propId,
                            preview.position,
                            preview.rotation,
                            preview.scale
                        );
                    } catch (_) {
                        preview.handle = null;
                    }
                }
            } else {
                try {
                    if (typeof worldObjectApi.setTransform === 'function') {
                        worldObjectApi.setTransform(preview.handle, preview.position, preview.rotation, preview.scale);
                    } else {
                        if (typeof worldObjectApi.setPosition === 'function') {
                            worldObjectApi.setPosition(preview.handle, preview.position);
                        }
                        if (typeof worldObjectApi.setRotation === 'function') {
                            worldObjectApi.setRotation(preview.handle, preview.rotation);
                        }
                    }
                } catch (_) { }
            }
        }

        function getSelectedItem() {
            if (!selectedItemId) return null;
            return placedItems.find((it) => it.id === selectedItemId) || null;
        }

        function emitState() {
            try {
                onStateChange(getSnapshot());
            } catch (_) { }
        }

        function getSnapshot() {
            const maxProps = Number(house?.maxProps || 60);
            const prestigeScore = Number(house?.prestigeScore || 0);
            return {
                active,
                house: house ? clone(house) : null,
                bounds: clone(bounds),
                tool: activeTool,
                category: activeCategory,
                gridEnabled,
                gridSizeCm,
                selectedItemId,
                selectedItem: clone(getSelectedItem()),
                placedCount: placedItems.length,
                maxProps,
                prestigeScore,
                hasPreview: Boolean(preview),
                preview: preview ? {
                    propId: preview.propId,
                    position: clone(preview.position),
                    rotation: clone(preview.rotation),
                    scale: preview.scale,
                    meta: clone(preview.meta || {}),
                } : null,
                canUndo: Boolean(undoRedo && undoRedo.canUndo()),
                canRedo: Boolean(undoRedo && undoRedo.canRedo()),
            };
        }

        function normalizeTransform(pos, rot, scale) {
            const snapped = G ? G.snapToGrid(pos, gridSizeCm, gridEnabled) : clone(pos);
            const clamped = G ? G.clampToHouseBounds(snapped, bounds) : snapped;
            const yaw = G
                ? G.snapRotation(typeof rot === 'number' ? rot : rot?.yaw, G.ROTATION_STEP_DEG, gridEnabled)
                : Number(typeof rot === 'number' ? rot : (rot?.yaw || 0));
            const rotation = {
                pitch: Number(typeof rot === 'object' && rot ? (rot.pitch || 0) : 0),
                yaw,
                roll: Number(typeof rot === 'object' && rot ? (rot.roll || 0) : 0),
            };
            const finalScale = Math.min(2.0, Math.max(0.5, Number(scale || 1)));
            return { position: clamped, rotation, scale: finalScale };
        }

        function pushHistory(action) {
            if (!undoRedo) return;
            undoRedo.push(action);
        }

        function enter(session = {}) {
            if (active) exit({ silent: true });

            house = session.house ? clone(session.house) : {
                id: 'default',
                tierId: 'cottage_entry',
                tierLabel: 'Casa de Entrada',
                maxProps: 60,
                prestigeScore: 0,
            };
            bounds = G
                ? G.normalizeBounds(session.bounds || house.bounds || bounds)
                : (session.bounds || house.bounds || bounds);
            placedItems = Array.isArray(session.items) ? session.items.map(clone) : [];
            gridSizeCm = Number(session.gridSizeCm || G?.DEFAULT_GRID_SIZE_CM || 50);
            gridEnabled = session.gridEnabled !== false;
            activeTool = VALID_TOOLS.includes(session.tool) ? session.tool : 'move';
            selectedItemId = null;
            if (undoRedo) undoRedo.clear();

            active = true;

            if (cameraCtrl && typeof cameraCtrl.start === 'function') {
                cameraCtrl.start({
                    bounds,
                    pivot: session.cameraPivot || { x: 0, y: 0, z: 80 },
                    autoTick: session.autoTickCamera !== false,
                });
            }

            emitServer('housing:decorate:enter', { houseId: house.id });
            emitState();
            return getSnapshot();
        }

        function exit(exitOptions = {}) {
            const wasActive = active;
            active = false;
            selectedItemId = null;

            destroyPreviewHandle();
            preview = null;
            clearAllTimers();

            if (cameraCtrl && typeof cameraCtrl.stop === 'function') {
                cameraCtrl.stop({ restoreDuration: exitOptions.restoreDuration ?? 0.14 });
            }

            if (wasActive && !exitOptions.silent) {
                emitServer('housing:decorate:exit', { houseId: house?.id || null });
            }
            emitState();
            return true;
        }

        function setTool(tool) {
            if (!VALID_TOOLS.includes(tool)) return false;
            activeTool = tool;
            emitState();
            return true;
        }

        function setCategory(categoryId) {
            if (!categoryId) return false;
            activeCategory = String(categoryId);
            emitState();
            return true;
        }

        function toggleGrid(forceState) {
            gridEnabled = typeof forceState === 'boolean' ? forceState : !gridEnabled;
            emitState();
            return gridEnabled;
        }

        function selectItem(itemId) {
            if (!itemId) {
                selectedItemId = null;
                emitState();
                return null;
            }
            const found = placedItems.find((it) => it.id === itemId);
            selectedItemId = found ? found.id : null;
            if (found) {
                destroyPreviewHandle();
                preview = null;
            }
            emitState();
            return clone(found || null);
        }

        function beginPlacement(propId, initialTransform = {}, meta = {}) {
            if (!active || !propId) return null;
            destroyPreviewHandle();
            selectedItemId = null;

            const startPos = initialTransform.position || (cameraCtrl?.getState?.()?.pivot) || { x: 0, y: 0, z: 0 };
            const norm = normalizeTransform(startPos, initialTransform.rotation || 0, initialTransform.scale || 1);

            preview = {
                propId: String(propId),
                position: norm.position,
                rotation: norm.rotation,
                scale: norm.scale,
                meta: clone(meta || {}),
                handle: null,
            };
            syncPreviewHandle();
            emitState();
            return getSnapshot().preview;
        }

        function cancelPlacement() {
            if (!preview) return false;
            destroyPreviewHandle();
            preview = null;
            emitState();
            return true;
        }

        function updateTransform(delta = {}) {
            if (!active) return null;
            const target = preview || getSelectedItem();
            if (!target) return null;

            const before = {
                position: clone(target.position),
                rotation: clone(target.rotation),
                scale: target.scale,
            };

            const nextPosRaw = {
                x: delta.position ? delta.position.x : target.position.x + Number(delta.dx || 0),
                y: delta.position ? delta.position.y : target.position.y + Number(delta.dy || 0),
                z: delta.position ? delta.position.z : target.position.z + Number(delta.dz || 0),
            };
            const nextYaw = delta.rotation !== undefined
                ? (typeof delta.rotation === 'number' ? delta.rotation : delta.rotation.yaw)
                : (Number(target.rotation?.yaw || 0) + Number(delta.dyaw || 0));

            const norm = normalizeTransform(nextPosRaw, nextYaw, delta.scale ?? target.scale);

            if (preview) {
                preview.position = norm.position;
                preview.rotation = norm.rotation;
                preview.scale = norm.scale;
                syncPreviewHandle();
            } else {
                target.position = norm.position;
                target.rotation = norm.rotation;
                target.scale = norm.scale;
                pushHistory({
                    type: 'move',
                    itemId: target.id,
                    before,
                    after: clone(norm),
                });
            }

            emitState();
            return clone(norm);
        }

        function duplicateSelected() {
            if (!active) return null;
            const src = getSelectedItem();
            if (!src) return null;
            const copy = G
                ? G.buildCopyTransform(src, gridSizeCm, bounds)
                : {
                    propId: src.propId,
                    position: { x: src.position.x + gridSizeCm, y: src.position.y + gridSizeCm, z: src.position.z },
                    rotation: clone(src.rotation),
                    scale: src.scale,
                };
            activeTool = 'copy';
            return beginPlacement(copy.propId, copy, { copiedFrom: src.id, label: src.label });
        }

        function sellSelected() {
            if (!active) return false;
            const idx = placedItems.findIndex((it) => it.id === selectedItemId);
            if (idx === -1) return false;

            const removed = placedItems[idx];
            placedItems.splice(idx, 1);
            selectedItemId = null;

            pushHistory({
                type: 'remove',
                itemId: removed.id,
                before: clone(removed),
                after: null,
            });

            emitServer('housing:decorate:remove', {
                houseId: house?.id || null,
                itemId: removed.id,
                propId: removed.propId,
            });
            emitState();
            return true;
        }

        function commit() {
            if (!active) return { ok: false, error: 'Sessão de decoração inativa.' };

            if (preview) {
                const payload = {
                    propId: preview.propId,
                    position: clone(preview.position),
                    rotation: clone(preview.rotation),
                    scale: preview.scale,
                };

                if (G && typeof G.validatePlacementInput === 'function') {
                    const check = G.validatePlacementInput(payload, bounds);
                    if (!check.ok) {
                        return { ok: false, errors: check.errors };
                    }
                }

                const newId = `local_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
                const placed = Object.assign({ id: newId, label: preview.meta?.label || preview.propId }, payload);
                placedItems.push(placed);
                selectedItemId = placed.id;

                pushHistory({
                    type: 'place',
                    itemId: placed.id,
                    before: null,
                    after: clone(placed),
                });

                destroyPreviewHandle();
                preview = null;

                emitServer('housing:decorate:place', {
                    houseId: house?.id || null,
                    item: clone(payload),
                    tempId: newId,
                });
                emitState();
                return { ok: true, mode: 'place', item: clone(placed) };
            }

            const sel = getSelectedItem();
            if (!sel) {
                return { ok: false, error: 'Nenhum item ou preview selecionado para confirmar.' };
            }

            const payload = {
                itemId: sel.id,
                propId: sel.propId,
                position: clone(sel.position),
                rotation: clone(sel.rotation),
                scale: sel.scale,
            };

            if (G && typeof G.validatePlacementInput === 'function') {
                const check = G.validatePlacementInput(payload, bounds);
                if (!check.ok) {
                    return { ok: false, errors: check.errors };
                }
            }

            emitServer('housing:decorate:update', {
                houseId: house?.id || null,
                item: payload,
            });
            emitState();
            return { ok: true, mode: 'update', item: clone(sel) };
        }

        function applyUndoRedo(entry, direction) {
            if (!entry) return false;
            if (entry.type === 'move') {
                const target = placedItems.find((it) => it.id === entry.itemId);
                if (!target) return false;
                const snap = direction === 'undo' ? entry.before : entry.after;
                target.position = clone(snap.position);
                target.rotation = clone(snap.rotation);
                target.scale = snap.scale;
                selectedItemId = target.id;
                emitServer('housing:decorate:update', { houseId: house?.id || null, item: clone(target) });
                return true;
            }
            if (entry.type === 'place') {
                if (direction === 'undo') {
                    const idx = placedItems.findIndex((it) => it.id === entry.itemId);
                    if (idx !== -1) placedItems.splice(idx, 1);
                    if (selectedItemId === entry.itemId) selectedItemId = null;
                    emitServer('housing:decorate:remove', { houseId: house?.id || null, itemId: entry.itemId });
                } else if (entry.after) {
                    placedItems.push(clone(entry.after));
                    selectedItemId = entry.itemId;
                    emitServer('housing:decorate:place', { houseId: house?.id || null, item: clone(entry.after) });
                }
                return true;
            }
            if (entry.type === 'remove') {
                if (direction === 'undo' && entry.before) {
                    placedItems.push(clone(entry.before));
                    selectedItemId = entry.itemId;
                    emitServer('housing:decorate:place', { houseId: house?.id || null, item: clone(entry.before) });
                } else {
                    const idx = placedItems.findIndex((it) => it.id === entry.itemId);
                    if (idx !== -1) placedItems.splice(idx, 1);
                    if (selectedItemId === entry.itemId) selectedItemId = null;
                    emitServer('housing:decorate:remove', { houseId: house?.id || null, itemId: entry.itemId });
                }
                return true;
            }
            return false;
        }

        function undo() {
            if (!active || !undoRedo) return false;
            const entry = undoRedo.undo();
            if (!entry) return false;
            const ok = applyUndoRedo(entry, 'undo');
            emitState();
            return ok;
        }

        function redo() {
            if (!active || !undoRedo) return false;
            const entry = undoRedo.redo();
            if (!entry) return false;
            const ok = applyUndoRedo(entry, 'redo');
            emitState();
            return ok;
        }

        return {
            enter,
            exit,
            setTool,
            setCategory,
            toggleGrid,
            selectItem,
            beginPlacement,
            cancelPlacement,
            updateTransform,
            duplicateSelected,
            sellSelected,
            commit,
            undo,
            redo,
            getSnapshot,
            isActive: () => active,
            camera: cameraCtrl,
        };
    }

    const api = Object.freeze({
        VALID_TOOLS,
        createDecorateModeController,
    });

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global && typeof global === 'object') {
        global.ViccsHousingDecorateMode = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
