// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing On-Demand Virtual World Instances
// Arquivo: server/instances.js
// Faixa VW: 30000 + houseId (isolada de 0, 10000+ creator, 20000+ stage)
// Carregamento/descarga sob demanda — zero custo no mundo aberto.
// ═══════════════════════════════════════════════════════════════

'use strict';

const HOUSING_VW_BASE = 30000;
const EPHEMERAL_VW_MIN = 10000;
const COORD_ABS_MAX = 2_000_000;
const FLOOR_Z_MIN = -150_000;
const FLOOR_Z_MAX = 150_000;
const FORBIDDEN_HOGWARTS_RE = /(hogwarts|hw_|dorm|common[_\s-]?room|hospital[_\s-]?wing|great[_\s-]?hall|sanctuary_hw|grifin[oó]ria|sonserina|corvinal|lufa|gryffindor|slytherin|ravenclaw|hufflepuff)/i;
// Fallback legado verificado em server/data/viccs-locations.json (hogsmeade-three-broomsticks)
const VERIFIED_LEGACY_INTERIOR_ANCHOR = Object.freeze({
    map: '/Game/Levels/Overland/Overland',
    areaId: 'Overland',
    regionId: 'M_FT_OLI_3Broomsticks',
    x: 388944.63,
    y: -514514.63,
    z: -83260.55,
    yaw: 0,
});

function isValidHousingAnchor(anchor) {
    if (!anchor || typeof anchor !== 'object') return false;
    const x = Number(anchor.x);
    const y = Number(anchor.y);
    const z = Number(anchor.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
    // Bloqueia origem vazia (0,0,0) que causou TP para o meio do nada em logs/91
    if (Math.hypot(x, y, z) < 10) return false;
    if (Math.abs(x) > COORD_ABS_MAX || Math.abs(y) > COORD_ABS_MAX) return false;
    if (z < FLOOR_Z_MIN || z > FLOOR_Z_MAX) return false;
    const meta = `${anchor.areaId || ''} ${anchor.regionId || ''}`;
    if (FORBIDDEN_HOGWARTS_RE.test(meta)) return false;
    return true;
}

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
    const x = Number(pos.x);
    const y = Number(pos.y);
    const z = Number(pos.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const yaw = Number.isFinite(Number(rot?.yaw ?? pos?.yaw))
        ? Number(rot?.yaw ?? pos?.yaw)
        : 0;
    const teleportOpts = {
        yaw,
        snapToGround: true,
        groundSnapDistance: 2000,
    };
    if (typeof player.teleport === 'function') {
        try {
            // ArcaneMP 1.21.1: player.teleport(x, y, z, opts) — evita erro "rotation must be a Vector3 or Quaternion" (logs/91:L88903)
            player.teleport(x, y, z, teleportOpts);
            return;
        } catch (_) {
            try {
                player.teleport({ x, y, z });
                if (typeof player.setHeading === 'function') player.setHeading(yaw);
                return;
            } catch (_) { }
        }
    }
    if (typeof player.setPosition === 'function') {
        player.setPosition(x, y, z);
    } else {
        player.position = { x, y, z };
    }
    if (typeof player.setHeading === 'function') {
        try { player.setHeading(yaw); } catch (_) { }
    } else if (typeof player.setRotation === 'function' && rot) {
        try { player.setRotation(rot.pitch || 0, yaw, rot.roll || 0); } catch (_) { }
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
    interiorAnchor = VERIFIED_LEGACY_INTERIOR_ANCHOR,
    allowLegacyFallback = false,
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
                    try { handle.setVirtualWorld(payload.virtualWorld); } catch (_) { }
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

    let liveInteriorAnchor = interiorAnchor || null;
    let liveExteriorDefault = exteriorDefault || null;

    function resolveAnchorForTier(tierId) {
        const tier = tiers && tierId ? tiers[tierId] : null;
        if (isValidHousingAnchor(tier?.interiorAnchor)) return tier.interiorAnchor;
        if (isValidHousingAnchor(liveInteriorAnchor)) return liveInteriorAnchor;
        if (allowLegacyFallback && isValidHousingAnchor(VERIFIED_LEGACY_INTERIOR_ANCHOR)) {
            return VERIFIED_LEGACY_INTERIOR_ANCHOR;
        }
        return null;
    }

    function updateAnchors({ interiorAnchor: nextInterior, exteriorDefault: nextExterior, tiers: nextTiers } = {}) {
        if (nextInterior && typeof nextInterior === 'object') {
            liveInteriorAnchor = { ...(liveInteriorAnchor || {}), ...nextInterior };
        }
        if (nextExterior && typeof nextExterior === 'object') {
            liveExteriorDefault = { ...(liveExteriorDefault || {}), ...nextExterior };
        }
        if (nextTiers && tiers && typeof nextTiers === 'object') {
            for (const [tid, patch] of Object.entries(nextTiers)) {
                if (tiers[tid] && patch?.interiorAnchor && typeof patch.interiorAnchor === 'object') {
                    tiers[tid].interiorAnchor = { ...(tiers[tid].interiorAnchor || {}), ...patch.interiorAnchor };
                }
            }
        }
        return {
            interiorAnchor: liveInteriorAnchor ? { ...liveInteriorAnchor } : null,
            exteriorDefault: liveExteriorDefault ? { ...liveExteriorDefault } : null,
            interiorConfigured: isValidHousingAnchor(liveInteriorAnchor) || (allowLegacyFallback && isValidHousingAnchor(VERIFIED_LEGACY_INTERIOR_ANCHOR)),
        };
    }

    async function enter(player, house, layoutItems = [], catalog = null) {
        const pid = getPlayerId(player);
        const hid = Math.trunc(Number(house?.id));
        if (!pid || !Number.isSafeInteger(hid) || hid <= 0) {
            return { ok: false, code: 'invalid_enter_args' };
        }

        const targetAnchor = resolveAnchorForTier(String(house?.tierId || 'cottage_entry'));
        if (!targetAnchor) {
            logger?.warn?.(`[viccs-housing][instances] Entrada bloqueada na casa #${hid} (tier=${house?.tierId || '-'}): interiorAnchor não configurado ou inválido (0,0,0). Ajuste em Dashboard → Moradias ou /housinganchor.`);
            return {
                ok: false,
                code: 'interior_not_configured',
                message: 'As portas desta moradia ainda estão sendo preparadas pelo Ministério. Tente novamente em breve.',
            };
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

        const returnPos = readPlayerPosition(player, liveExteriorDefault || exteriorDefault);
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
        applyPlayerTransform(player, targetAnchor);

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
        const restorePos = isValidHousingAnchor(state.returnPos)
            ? state.returnPos
            : (isValidHousingAnchor(liveExteriorDefault) ? liveExteriorDefault : (exteriorDefault || null));
        if (restorePos) {
            applyPlayerTransform(targetPlayer, restorePos, state.returnRot || null);
        }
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
        isValidHousingAnchor,
        updateAnchors,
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
    VERIFIED_LEGACY_INTERIOR_ANCHOR,
    getHouseVirtualWorld,
    isValidHousingAnchor,
    createInstanceManager,
};
