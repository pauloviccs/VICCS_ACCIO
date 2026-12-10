// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Collider Sync Manager
// Arquivo: server/colliders.js
// Descrição: Garante colisão física server-authoritative via API
//            nativa Collider.create para NPCs e Props/Assets
//            colocados ou modificados, respeitando noclip de staff.
// ═══════════════════════════════════════════════════════════════

'use strict';

const SMALL_BEAST_IDS = new Set([
    'niffler', 'niffleroffspring', 'puffskein', 'puffskeinoffspring',
    'mooncalf', 'mooncalfoffspring', 'kneazle', 'kneazleoffspring',
    'diricawl', 'diricawloffspring', 'fwooper', 'fwooperoffspring',
    'jobberknoll', 'jobberknolloffspring', 'giantpurpletoad', 'giantpurpletoadoffspring',
]);

const LARGE_BEAST_IDS = new Set([
    'hippogriff', 'thestral', 'unicorn', 'graphorn', 'phoenix', 'dragon_greenwelsh', 'troll_forest',
]);

const PASSABLE_PROP_TOKENS = ['arch', 'archway', 'gate', 'doorway', 'bridge', 'stair', 'stairs', 'ladder', 'tunnel'];

function clamp(n, min, max) {
    const v = Number(n);
    if (!Number.isFinite(v)) return min;
    return Math.max(min, Math.min(max, v));
}

function defaultPropBoundsFromHint(prop) {
    const hint = `${prop?.label || ''} ${prop?.model || ''} ${prop?.catalogId || ''}`.toLowerCase();
    if (hint.includes('wall') || hint.includes('fence')) {
        return { offset: { x: 0, y: 0, z: 120 }, extent: { x: 100, y: 28, z: 120 } };
    }
    if (hint.includes('table') || hint.includes('desk') || hint.includes('bench') || hint.includes('bed') || hint.includes('sofa') || hint.includes('couch')) {
        return { offset: { x: 0, y: 0, z: 42 }, extent: { x: 70, y: 38, z: 42 } };
    }
    if (hint.includes('chair') || hint.includes('stool') || hint.includes('chest') || hint.includes('cauldron') || hint.includes('barrel')) {
        return { offset: { x: 0, y: 0, z: 40 }, extent: { x: 32, y: 32, z: 40 } };
    }
    if (hint.includes('book') || hint.includes('potion') || hint.includes('candle') || hint.includes('mug') || hint.includes('cup')) {
        return { offset: { x: 0, y: 0, z: 12 }, extent: { x: 12, y: 12, z: 12 } };
    }
    return { offset: { x: 0, y: 0, z: 38 }, extent: { x: 38, y: 38, z: 38 } };
}

function computeNpcColliderShape(npc) {
    if (!npc?.position) return null;
    const s = clamp(npc.scale ?? 1, 0.25, 4);
    if (npc.engine === 'beast') {
        const key = String(npc.modelId || '').toLowerCase();
        if (SMALL_BEAST_IDS.has(key)) {
            return {
                type: 'cylinder',
                center: { x: Number(npc.position.x), y: Number(npc.position.y), z: Number(npc.position.z) - 4 },
                radius: Math.round(clamp(30 * s, 22, 95)),
                height: Math.round(clamp(75 * s, 45, 220)),
            };
        }
        if (LARGE_BEAST_IDS.has(key)) {
            return {
                type: 'cylinder',
                center: { x: Number(npc.position.x), y: Number(npc.position.y), z: Number(npc.position.z) - 6 },
                radius: Math.round(clamp(92 * s, 45, 240)),
                height: Math.round(clamp(205 * s, 95, 520)),
            };
        }
        return {
            type: 'cylinder',
            center: { x: Number(npc.position.x), y: Number(npc.position.y), z: Number(npc.position.z) - 5 },
            radius: Math.round(clamp(58 * s, 32, 160)),
            height: Math.round(clamp(135 * s, 70, 360)),
        };
    }

    return {
        type: 'cylinder',
        center: { x: Number(npc.position.x), y: Number(npc.position.y), z: Number(npc.position.z) - 6 },
        radius: Math.round(clamp(38 * s, 26, 120)),
        height: Math.round(clamp(188 * s, 90, 480)),
    };
}

function computePropColliderShape(prop, boundsSpec = null) {
    if (!prop?.position || prop.collision === false) return null;
    const hint = `${prop.label || ''} ${prop.model || ''} ${prop.catalogId || ''}`.toLowerCase();
    if (PASSABLE_PROP_TOKENS.some((tok) => hint.includes(tok))) {
        return null;
    }

    const pitch = Math.abs(Number(prop.rotation?.pitch || 0));
    const roll = Math.abs(Number(prop.rotation?.roll || 0));
    // BoxCollider nativo rotaciona apenas em Z (yaw); malhas inclinadas usam colisão da própria StaticMesh
    if (pitch > 22 || roll > 22) {
        return null;
    }

    const spec = boundsSpec?.extent ? boundsSpec : defaultPropBoundsFromHint(prop);
    const sx = Math.abs(Number(prop.scale?.x ?? 1)) || 1;
    const sy = Math.abs(Number(prop.scale?.y ?? 1)) || 1;
    const sz = Math.abs(Number(prop.scale?.z ?? 1)) || 1;

    const ex = Math.abs(Number(spec.extent?.x || 0)) * sx;
    const ey = Math.abs(Number(spec.extent?.y || 0)) * sy;
    const ez = Math.abs(Number(spec.extent?.z || 0)) * sz;
    if (Math.max(ex, ey, ez) < 16) {
        return null;
    }

    const ox = Number(spec.offset?.x || 0) * sx;
    const oy = Number(spec.offset?.y || 0) * sy;
    const oz = Number(spec.offset?.z || 0) * sz;
    const yawDeg = Number(prop.rotation?.yaw || 0);
    const yawRad = yawDeg * (Math.PI / 180);
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);

    // Aplica yaw ao offset local para alinhar centro físico à rotação Z do prop
    const cx = Number(prop.position.x) + (ox * cosY - oy * sinY);
    const cy = Number(prop.position.y) + (ox * sinY + oy * cosY);
    const cz = Number(prop.position.z) + oz;

    return {
        type: 'box',
        center: {
            x: Math.round(cx * 100) / 100,
            y: Math.round(cy * 100) / 100,
            z: Math.round(cz * 100) / 100,
        },
        size: {
            x: Math.round(clamp(ex * 2 * 0.92, 14, 12000) * 100) / 100,
            y: Math.round(clamp(ey * 2 * 0.92, 14, 12000) * 100) / 100,
            z: Math.round(clamp(ez * 2 * 0.96, 14, 12000) * 100) / 100,
        },
        yaw: Math.round(yawDeg * 100) / 100,
    };
}

function createColliderSyncManager({ colliderApi, maxPropColliders = 720, streamRangeCm = 45000, logger = null } = {}) {
    const npcColliders = new Map(); // key -> { handle, map, virtualWorld }
    const propColliders = new Map();
    const passPlayers = new Map(); // playerId -> player

    function applyPassStateToHandle(handle) {
        if (!handle || typeof handle.setCollisionFor !== 'function') return;
        for (const [pid, player] of passPlayers.entries()) {
            if (!player || player.connected === false) {
                passPlayers.delete(pid);
                continue;
            }
            try {
                handle.setCollisionFor(player, false);
            } catch (_) { }
        }
    }

    function upsert(bucket, key, shape, meta = {}) {
        if (!colliderApi || typeof colliderApi.create !== 'function') return false;
        if (!shape) {
            remove(bucket, key);
            return false;
        }
        if (bucket === propColliders && !bucket.has(key) && bucket.size >= maxPropColliders) {
            return false;
        }
        const range = Math.max(500, Math.min(200000, Number(meta.streamRange || streamRangeCm) || 45000));
        try {
            const handle = colliderApi.create(key, shape, {
                blocks: ['characters', 'spells'],
                color: null,
                virtualWorld: Number(meta.virtualWorld || 0),
                map: String(meta.map || 'Overland') || 'Overland',
                streamRange: range,
            });
            if (!handle) return false;
            bucket.set(key, handle);
            applyPassStateToHandle(handle);
            return true;
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Falha ao criar Collider '${key}': ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    function remove(bucket, key) {
        const existing = bucket.get(key);
        bucket.delete(key);
        if (existing) {
            try { existing.destroy?.(); } catch (_) { }
        }
        if (colliderApi && typeof colliderApi.destroy === 'function') {
            try { colliderApi.destroy(key); } catch (_) { }
        }
    }

    function syncNpc(npc) {
        if (!npc?.npcId) return false;
        const key = `vb_npc:${npc.npcId}`;
        if (!npc.enabled) {
            remove(npcColliders, key);
            return false;
        }
        const shape = computeNpcColliderShape(npc);
        return upsert(npcColliders, key, shape, {
            virtualWorld: npc.virtualWorld,
            map: npc.map,
        });
    }

    function removeNpc(npcId) {
        if (!npcId) return;
        remove(npcColliders, `vb_npc:${String(npcId).trim()}`);
    }

    function syncProp(prop, boundsSpec = null) {
        if (!prop?.propId) return false;
        const key = `vb_prop:${prop.propId}`;
        if (prop.collision === false) {
            remove(propColliders, key);
            return false;
        }
        const shape = computePropColliderShape(prop, boundsSpec);
        if (!shape) {
            remove(propColliders, key);
            return false;
        }
        return upsert(propColliders, key, shape, {
            virtualWorld: prop.virtualWorld,
            map: prop.map,
        });
    }

    function removeProp(propId) {
        if (!propId) return;
        remove(propColliders, `vb_prop:${String(propId).trim()}`);
    }

    function setPlayerNoclipPass(player, bypassEnabled) {
        if (!player || player.id === undefined) return;
        const bypass = Boolean(bypassEnabled);
        if (bypass) passPlayers.set(player.id, player);
        else passPlayers.delete(player.id);

        for (const bucket of [npcColliders, propColliders]) {
            for (const handle of bucket.values()) {
                if (typeof handle?.setCollisionFor !== 'function') continue;
                try {
                    handle.setCollisionFor(player, !bypass);
                } catch (_) { }
            }
        }
    }

    function handleDisconnect(playerId) {
        passPlayers.delete(playerId);
    }

    function destroyAll() {
        for (const key of [...npcColliders.keys()]) remove(npcColliders, key);
        for (const key of [...propColliders.keys()]) remove(propColliders, key);
        passPlayers.clear();
    }

    return {
        syncNpc,
        removeNpc,
        syncProp,
        removeProp,
        setPlayerNoclipPass,
        handleDisconnect,
        destroyAll,
        stats: () => ({
            npcColliders: npcColliders.size,
            propColliders: propColliders.size,
        }),
    };
}

module.exports = {
    SMALL_BEAST_IDS,
    LARGE_BEAST_IDS,
    PASSABLE_PROP_TOKENS,
    defaultPropBoundsFromHint,
    computeNpcColliderShape,
    computePropColliderShape,
    createColliderSyncManager,
};

