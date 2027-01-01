// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing On-Demand Virtual World Instances
// Arquivo: server/instances.js
// Faixa VW: 30000 + houseId (isolada de 0, 10000+ creator, 20000+ stage)
// Carregamento/descarga sob demanda — zero custo no mundo aberto.
// ═══════════════════════════════════════════════════════════════

'use strict';

const HOUSING_VW_BASE = 30000;
const EPHEMERAL_VW_MIN = 10000;

function getHouseVirtualWorld(houseId) {
    const hid = Math.trunc(Number(houseId));
    if (!Number.isSafeInteger(hid) || hid <= 0) {
        throw new Error(`houseId inválido para virtualWorld: ${houseId}`);
    }
    return HOUSING_VW_BASE + hid;
}

function getPlayerId(player) {
    if (!player) return '';
    const raw = player.id ?? player.playerId ?? player.characterId ?? player.character_id;
    return raw !== undefined && raw !== null ? String(raw) : '';
}

function readPlayerPosition(player, fallback = { x: 0, y: 0, z: 0 }) {
    if (!player) return { ...fallback };
    const pos = typeof player.getPosition === 'function' ? player.getPosition() : player.position;
    if (pos && Number.isFinite(Number(pos.x))) {
        return { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) };
    }
    if (Number.isFinite(Number(player.x))) {
        return { x: Number(player.x), y: Number(player.y || 0), z: Number(player.z || 0) };
    }
    return { ...fallback };
}

function readPlayerRotation(player, fallback = { pitch: 0, yaw: 0, roll: 0 }) {
    if (!player) return { ...fallback };
    const rot = typeof player.getRotation === 'function' ? player.getRotation() : player.rotation;
    if (rot && Number.isFinite(Number(rot.yaw))) {
        return { pitch: Number(rot.pitch || 0), yaw: Number(rot.yaw || 0), roll: Number(rot.roll || 0) };
    }
    return { ...fallback };
}

function readPlayerVirtualWorld(player) {
    if (!player) return 0;
    const raw = typeof player.getVirtualWorld === 'function'
        ? player.getVirtualWorld()
        : (player.virtualWorld ?? player.dimension ?? 0);
    const vw = Math.trunc(Number(raw));
    if (!Number.isSafeInteger(vw) || vw < 0 || vw >= EPHEMERAL_VW_MIN) return 0;
    return vw;
}

function applyPlayerVirtualWorld(player, vw) {
    if (!player) return;
    if (typeof player.setVirtualWorld === 'function') {
        player.setVirtualWorld(vw);
    } else {
        player.virtualWorld = vw;
    }
}

function applyPlayerTransform(player, pos, rot = null) {
    if (!player || !pos) return;
    if (typeof player.teleport === 'function') {
        player.teleport(pos, rot || undefined);
    } else if (typeof player.setPosition === 'function') {
        player.setPosition(pos.x, pos.y, pos.z);
    } else {
        player.position = { x: pos.x, y: pos.y, z: pos.z };
    }
    if (rot && typeof player.setRotation === 'function') {
        player.setRotation(rot.pitch || 0, rot.yaw || 0, rot.roll || 0);
    } else if (rot && player.rotation !== undefined) {
        player.rotation = { pitch: rot.pitch || 0, yaw: rot.yaw || 0, roll: rot.roll || 0 };
    }
}

function resolveCatalogEntry(catalog, propId) {
    if (!catalog || !propId) return null;
    if (typeof catalog.getById === 'function') return catalog.getById(propId) || null;
    if (typeof catalog.get === 'function') return catalog.get(propId) || null;
    if (catalog instanceof Map) return catalog.get(propId) || null;
    if (Array.isArray(catalog)) return catalog.find((e) => (e?.id || e?.propId) === propId) || null;
    if (catalog.byId && typeof catalog.byId === 'object') return catalog.byId[propId] || null;
    return catalog[propId] || null;
}

function buildLightPropPayload(virtualWorld, item, catalog) {
    const entry = resolveCatalogEntry(catalog, item.propId || item.prop_id);
    const model = entry?.model || entry?.mesh || item.model || String(item.propId || item.prop_id || '');
    return {
        instanceUid: String(item.instanceUid || item.instance_uid || ''),
        propId: String(item.propId || item.prop_id || ''),
        model,
        virtualWorld,
        position: {
            x: Number(item.posX ?? item.pos_x ?? 0),
            y: Number(item.posY ?? item.pos_y ?? 0),
            z: Number(item.posZ ?? item.pos_z ?? 0),
        },
        rotation: {
            pitch: Number(item.rotPitch ?? item.rot_pitch ?? 0),
            yaw: Number(item.rotYaw ?? item.rot_yaw ?? 0),
            roll: Number(item.rotRoll ?? item.rot_roll ?? 0),
        },
        scale: Number(item.scale ?? 1) || 1,
        // Flags estritas: prop leve sem física nem script por peça
        physics: false,
        simulatePhysics: false,
        enableScripts: false,
        hasScript: false,
        static: true,
    };
}

function createInstanceManager({
    worldObjectApi = null,
    logger = null,
    tiers = {},
    exteriorDefault = { x: 0, y: 0, z: 0 },
    interiorAnchor = { x: 0, y: 0, z: 100 },
} = {}) {
    const activeInstances = new Map(); // houseId -> { houseId, virtualWorld, tierId, occupants: Set, handles: Map, createdAt }
    const playerState = new Map(); // playerId -> { player, houseId, virtualWorld, returnPos, returnRot, returnVirtualWorld }
    let syntheticHandleSeq = 1;

    async function spawnLightProp(virtualWorld, item, catalog) {
        const payload = buildLightPropPayload(virtualWorld, item, catalog);
        if (worldObjectApi && typeof worldObjectApi.create === 'function') {
            const key = payload.key || `viccs_house_${virtualWorld}_${item?.instanceUid || syntheticHandleSeq++}`;
            let handle = null;
            // ArcaneMP real usa create(key, model, { x, y, z, pitch, yaw, roll, scale, collision, virtualWorld, streamRange })
            // Mocks legados em testes declaram create(payload) com aridade 1.
            const isSinglePayloadMock = worldObjectApi.create.length === 1;
            if (!isSinglePayloadMock) {
                const flatOpts = {
                    x: payload.position.x,
                    y: payload.position.y,
                    z: payload.position.z,
                    pitch: payload.rotation.pitch,
                    yaw: payload.rotation.yaw,
                    roll: payload.rotation.roll,
                    scale: payload.scale,
                    collision: true,
                    virtualWorld: payload.virtualWorld,
                    streamRange: 45000,
                };
                handle = await worldObjectApi.create(key, payload.model, flatOpts);
                if (handle && typeof handle.setVirtualWorld === 'function') {
                    try { handle.setVirtualWorld(payload.virtualWorld); } catch (_) {}
                }
            } else {
                handle = await worldObjectApi.create(payload);
            }
            return handle ?? { id: key, key, ...payload };
        }
        return { id: `sim_${virtualWorld}_${syntheticHandleSeq++}`, ...payload };
    }

    async function destroyHandle(handle) {
        if (!handle) return;
        try {
            const isSinglePayloadMock = worldObjectApi?.create?.length === 1;
            const key = typeof handle === 'string' ? handle : (handle.key || handle.id || handle);
            if (worldObjectApi && typeof worldObjectApi.destroy === 'function') {
                await worldObjectApi.destroy(isSinglePayloadMock ? handle : key);
            } else if (worldObjectApi && typeof worldObjectApi.remove === 'function') {
                await worldObjectApi.remove(handle);
            } else if (typeof handle.destroy === 'function') {
                await handle.destroy();
            }
        } catch (error) {
            logger?.warn?.(`[viccs-housing][instances] Erro ao destruir handle: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    function resolveAnchorForTier(tierId) {
        const tier = tiers && tierId ? tiers[tierId] : null;
        return tier?.interiorAnchor || interiorAnchor || { x: 0, y: 0, z: 100 };
    }

    async function enter(player, house, layoutItems = [], catalog = null) {
        const pid = getPlayerId(player);
        const hid = Math.trunc(Number(house?.id));
        if (!pid || !Number.isSafeInteger(hid) || hid <= 0) {
            return { ok: false, code: 'invalid_enter_args' };
        }

        const currentState = playerState.get(pid);
        if (currentState && currentState.houseId === hid) {
            return {
                ok: true,
                houseId: hid,
                virtualWorld: currentState.virtualWorld,
                occupants: activeInstances.get(hid)?.occupants.size || 1,
                spawnedProps: activeInstances.get(hid)?.handles.size || 0,
                spawnedOnEnter: false,
            };
        }

        if (currentState && currentState.houseId !== hid) {
            await leave(player);
        }

        const returnPos = readPlayerPosition(player, exteriorDefault);
        const returnRot = readPlayerRotation(player);
        const returnVirtualWorld = readPlayerVirtualWorld(player);

        let instance = activeInstances.get(hid);
        let spawnedOnEnter = false;

        if (!instance) {
            const virtualWorld = getHouseVirtualWorld(hid);
            instance = {
                houseId: hid,
                virtualWorld,
                tierId: String(house?.tierId || 'entry'),
                occupants: new Set(),
                handles: new Map(),
                createdAt: Date.now(),
            };
            activeInstances.set(hid, instance);
            spawnedOnEnter = true;

            for (const item of Array.isArray(layoutItems) ? layoutItems : []) {
                const uid = String(item.instanceUid || item.instance_uid || '');
                if (!uid) continue;
                const handle = await spawnLightProp(virtualWorld, item, catalog);
                instance.handles.set(uid, handle);
            }
            logger?.info?.(`[viccs-housing][instances] Casa #${hid} carregada em VW=${virtualWorld} (${instance.handles.size} props leves).`);
        }

        instance.occupants.add(pid);
        playerState.set(pid, {
            player,
            houseId: hid,
            virtualWorld: instance.virtualWorld,
            returnPos,
            returnRot,
            returnVirtualWorld,
        });

        applyPlayerVirtualWorld(player, instance.virtualWorld);
        applyPlayerTransform(player, resolveAnchorForTier(instance.tierId));

        return {
            ok: true,
            houseId: hid,
            virtualWorld: instance.virtualWorld,
            occupants: instance.occupants.size,
            spawnedProps: instance.handles.size,
            spawnedOnEnter,
        };
    }

    async function leave(player) {
        const pid = getPlayerId(player);
        const state = playerState.get(pid);
        if (!state) {
            return { ok: false, code: 'not_in_instance' };
        }

        const targetPlayer = player || state.player;
        const restoreVw = Number.isSafeInteger(state.returnVirtualWorld) && state.returnVirtualWorld >= 0 && state.returnVirtualWorld < EPHEMERAL_VW_MIN
            ? state.returnVirtualWorld
            : 0;
        applyPlayerVirtualWorld(targetPlayer, restoreVw);
        applyPlayerTransform(targetPlayer, state.returnPos || exteriorDefault, state.returnRot || null);
        playerState.delete(pid);

        const instance = activeInstances.get(state.houseId);
        let remainingOccupants = 0;
        let unloaded = false;

        if (instance) {
            instance.occupants.delete(pid);
            remainingOccupants = instance.occupants.size;
            if (remainingOccupants === 0) {
                for (const handle of instance.handles.values()) {
                    await destroyHandle(handle);
                }
                instance.handles.clear();
                activeInstances.delete(state.houseId);
                unloaded = true;
                logger?.info?.(`[viccs-housing][instances] Casa #${state.houseId} descarregada (último ocupante saiu).`);
            }
        }

        return {
            ok: true,
            houseId: state.houseId,
            restoredVirtualWorld: restoreVw,
            remainingOccupants,
            unloaded,
        };
    }

    async function syncPiece(houseId, action, item, catalog = null) {
        const hid = Math.trunc(Number(houseId));
        const instance = activeInstances.get(hid);
        if (!instance) {
            return { ok: true, skipped: true, reason: 'instance_inactive' };
        }
        const uid = String(item?.instanceUid || item?.instance_uid || '');
        if (!uid) {
            return { ok: false, code: 'missing_instance_uid' };
        }

        const verb = String(action || '').trim().toLowerCase();
        if (verb === 'remove' || verb === 'delete' || verb === 'store') {
            const handle = instance.handles.get(uid);
            if (handle) {
                await destroyHandle(handle);
                instance.handles.delete(uid);
            }
            return { ok: true, action: 'remove', instanceUid: uid, activeProps: instance.handles.size };
        }

        if (verb === 'move' || verb === 'update' || verb === 'rotate') {
            const existing = instance.handles.get(uid);
            const payload = buildLightPropPayload(instance.virtualWorld, item, catalog);
            if (existing && worldObjectApi && typeof worldObjectApi.update === 'function') {
                await worldObjectApi.update(existing, payload);
                return { ok: true, action: 'update', instanceUid: uid, activeProps: instance.handles.size };
            }
            if (existing) await destroyHandle(existing);
            const nextHandle = await spawnLightProp(instance.virtualWorld, item, catalog);
            instance.handles.set(uid, nextHandle);
            return { ok: true, action: 'update', instanceUid: uid, activeProps: instance.handles.size };
        }

        // place / add / create
        const prev = instance.handles.get(uid);
        if (prev) await destroyHandle(prev);
        const handle = await spawnLightProp(instance.virtualWorld, item, catalog);
        instance.handles.set(uid, handle);
        return { ok: true, action: 'place', instanceUid: uid, activeProps: instance.handles.size };
    }

    function getPlayerInstance(playerId) {
        const state = playerState.get(String(playerId ?? ''));
        if (!state) return null;
        return { houseId: state.houseId, virtualWorld: state.virtualWorld };
    }

    function isHouseActive(houseId) {
        return activeInstances.has(Math.trunc(Number(houseId)));
    }

    function getActiveStats() {
        let activeProps = 0;
        let totalOccupants = 0;
        for (const inst of activeInstances.values()) {
            activeProps += inst.handles.size;
            totalOccupants += inst.occupants.size;
        }
        return {
            activeHouses: activeInstances.size,
            activeProps,
            totalOccupants,
        };
    }

    async function unloadAll() {
        for (const state of [...playerState.values()]) {
            applyPlayerVirtualWorld(state.player, state.returnVirtualWorld || 0);
            applyPlayerTransform(state.player, state.returnPos || exteriorDefault, state.returnRot || null);
        }
        playerState.clear();
        for (const inst of activeInstances.values()) {
            for (const handle of inst.handles.values()) {
                await destroyHandle(handle);
            }
            inst.handles.clear();
        }
        activeInstances.clear();
    }

    return Object.freeze({
        HOUSING_VW_BASE,
        getHouseVirtualWorld,
        enter,
        leave,
        syncPiece,
        getPlayerInstance,
        isHouseActive,
        getActiveStats,
        unloadAll,
    });
}

module.exports = {
    HOUSING_VW_BASE,
    getHouseVirtualWorld,
    createInstanceManager,
};
