// ═══════════════════════════════════════════════════════════════
// VICCS Accio — World Seating & Lying Catalog / Solver
// Arquivo: server/seating.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const { distanceCm } = require('./service');

function normalizeYawDeg(yaw) {
    const num = Number(yaw);
    if (!Number.isFinite(num)) return 0;
    let wrapped = ((num % 360) + 360) % 360;
    if (wrapped > 180) wrapped -= 360;
    return Math.round(wrapped * 100) / 100;
}

function rotateLocalOffset(offset = null, yawDeg = 0) {
    if (!offset || typeof offset !== 'object') return { x: 0, y: 0, z: 0 };
    const forward = Number(offset.forward) || 0;
    const right = Number(offset.right) || 0;
    const z = Number(offset.z) || 0;
    if (forward === 0 && right === 0) return { x: 0, y: 0, z };
    const rad = (Number(yawDeg) || 0) * (Math.PI / 180);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
        x: Math.round(((forward * cos) - (right * sin)) * 100) / 100,
        y: Math.round(((forward * sin) + (right * cos)) * 100) / 100,
        z: Math.round(z * 100) / 100,
    };
}

function addOffset(pos, delta) {
    return {
        x: Math.round(((Number(pos?.x) || 0) + (Number(delta?.x) || 0)) * 100) / 100,
        y: Math.round(((Number(pos?.y) || 0) + (Number(delta?.y) || 0)) * 100) / 100,
        z: Math.round(((Number(pos?.z) || 0) + (Number(delta?.z) || 0)) * 100) / 100,
    };
}

function sanitizeVec3(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return { x, y, z };
}

function extractShortMeshName(meshPath) {
    const clean = String(meshPath || '').trim();
    if (!clean) return '';
    const dotSplit = clean.split('.');
    const tail = dotSplit[dotSplit.length - 1] || clean;
    const slashSplit = tail.split('/');
    return slashSplit[slashSplit.length - 1] || tail;
}

function sanitizeBounds(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const extent = sanitizeVec3(raw.extent || raw.boxExtent);
    if (!extent) return null;
    const center = sanitizeVec3(raw.center || raw.origin);
    return { center, extent };
}

function normalizeRawSeat(raw = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const position = sanitizeVec3(raw.position || raw.pos);
    if (!position) return null;
    const index = Number.isFinite(Number(raw.index)) ? Math.max(0, Math.trunc(Number(raw.index))) : 0;
    const baseKey = String(raw.key || raw.seatKey || raw.levelObjectKey || raw.id || '').trim();
    const key = baseKey || `seat:${Math.round(position.x)},${Math.round(position.y)},${Math.round(position.z)}#${index}`;
    const levelObjectKey = String(raw.levelObjectKey || (key.includes('#') ? key.split('#')[0] : key)).split('.')[0] || key;
    const yawNum = Number(raw.yaw ?? raw.rotation?.yaw);
    const hasStationYaw = Number.isFinite(yawNum) && raw.yaw !== null && raw.yaw !== undefined;
    const probeYawNum = Number(raw.probeYaw);
    const hasProbeYaw = Number.isFinite(probeYawNum) && raw.probeYaw !== null && raw.probeYaw !== undefined;
    const rawDist = raw.distance ?? raw.dist;
    const rawSurfaceZ = Number(raw.surfaceZ);
    const rawRoomFloorZ = Number(raw.roomFloorZ);
    const rawMattressZ = Number(raw.mattressZ);

    return {
        key: key.slice(0, 160),
        levelObjectKey: levelObjectKey.slice(0, 128),
        station: raw.station ? String(raw.station).trim().slice(0, 96) : null,
        index,
        position,
        yaw: hasStationYaw ? normalizeYawDeg(yawNum) : null,
        hasStationYaw,
        probeYaw: hasProbeYaw ? normalizeYawDeg(probeYawNum) : null,
        hasProbeYaw,
        surfaceZ: Number.isFinite(rawSurfaceZ) && raw.surfaceZ !== null && raw.surfaceZ !== undefined ? Math.round(rawSurfaceZ * 100) / 100 : null,
        roomFloorZ: Number.isFinite(rawRoomFloorZ) && raw.roomFloorZ !== null && raw.roomFloorZ !== undefined ? Math.round(rawRoomFloorZ * 100) / 100 : null,
        mattressZ: Number.isFinite(rawMattressZ) && raw.mattressZ !== null && raw.mattressZ !== undefined ? Math.round(rawMattressZ * 100) / 100 : null,
        bounds: sanitizeBounds(raw.bounds),
        bed: Boolean(raw.bed === true || raw.isBed === true || String(raw.kind || raw.propType || '').trim().toLowerCase().includes('bed')),
        propType: String(raw.propType ?? raw.kind ?? raw.type ?? '').trim().toLowerCase().slice(0, 48),
        mesh: String(raw.mesh ?? raw.prop ?? raw.staticMesh ?? raw.model ?? '').trim().slice(0, 200),
        actorName: String(raw.actorName || raw.actor || '').trim().slice(0, 96),
        distance: Number.isFinite(Number(rawDist)) ? Number(rawDist) : null,
        fromObjectFallback: Boolean(raw.fromObjectFallback),
        hitNormal: sanitizeVec3(raw.hitNormal),
    };
}

function pickClipForGender(clipSpec, gender = 'male') {
    if (!clipSpec) return null;
    if (typeof clipSpec === 'string') return clipSpec.trim() || null;
    if (typeof clipSpec !== 'object') return null;
    const normalizedGender = String(gender || 'male').toLowerCase() === 'female' ? 'female' : 'male';
    return clipSpec[normalizedGender] || clipSpec.neutral || clipSpec.male || clipSpec.female || null;
}

function lookupModelConfig(meshPath, models = {}) {
    if (!meshPath || !models || typeof models !== 'object') return null;
    if (models[meshPath]) return models[meshPath];
    const shortName = extractShortMeshName(meshPath);
    if (shortName && models[shortName]) return models[shortName];
    const lowerMesh = meshPath.toLowerCase();
    for (const [k, v] of Object.entries(models)) {
        if (String(k).toLowerCase() === lowerMesh) return v;
    }
    return null;
}

function computeFallbackYaw(seat, playerPos = null, categoryKey = 'chair') {
    if (seat.hasProbeYaw && Number.isFinite(seat.probeYaw)) {
        return seat.probeYaw;
    }

    const extent = seat.bounds?.extent;
    const center = seat.bounds?.center || seat.position;
    if (extent && Math.max(Math.abs(extent.x), Math.abs(extent.y)) > Math.min(Math.abs(extent.x), Math.abs(extent.y)) * 1.22) {
        const ex = Math.abs(extent.x);
        const ey = Math.abs(extent.y);
        const px = playerPos ? (Number(playerPos.x) || 0) - center.x : 0;
        const py = playerPos ? (Number(playerPos.y) || 0) - center.y : 0;
        if (categoryKey === 'bed') {
            // Deitar ao longo do eixo mais longo da cama (pés apontando para a extremidade oposta)
            if (ex >= ey) {
                return px >= 0 ? 180 : 0;
            }
            return py >= 0 ? -90 : 90;
        }
        if (categoryKey === 'bench' || categoryKey === 'couch' || categoryKey === 'desk') {
            // Sentar perpendicular ao comprimento, voltado para o lado do jogador (evita sentar na diagonal)
            if (ex >= ey) {
                return py >= 0 ? 90 : -90;
            }
            return px >= 0 ? 0 : 180;
        }
    }

    if (seat.hitNormal) {
        const nx = Number(seat.hitNormal.x) || 0;
        const ny = Number(seat.hitNormal.y) || 0;
        if (Math.hypot(nx, ny) > 0.25) {
            return normalizeYawDeg((Math.atan2(ny, nx) * 180) / Math.PI);
        }
    }
    if (playerPos) {
        const dx = (Number(playerPos.x) || 0) - (Number(seat.position.x) || 0);
        const dy = (Number(playerPos.y) || 0) - (Number(seat.position.y) || 0);
        if (Math.hypot(dx, dy) > 5) {
            return normalizeYawDeg((Math.atan2(dy, dx) * 180) / Math.PI);
        }
    }
    return 0;
}

function resolveSeatProfile(rawSeat, config = {}, context = {}) {
    const seat = normalizeRawSeat(rawSeat);
    if (!seat) return null;
    const settings = config?.settings || {};
    if (settings.enabled === false) return null;

    const categories = config?.categories || {};
    const propTypes = config?.propTypes || {};
    const models = config?.models || {};
    const patterns = Array.isArray(config?.patterns) ? config.patterns : [];
    const excludeProps = new Set(
        (Array.isArray(settings.excludePropTypes) ? settings.excludePropTypes : [])
            .map((p) => String(p || '').trim().toLowerCase())
            .filter(Boolean),
    );

    const modelOverride = lookupModelConfig(seat.mesh, models);
    if (modelOverride && modelOverride.enabled === false) return null;

    if (!modelOverride && seat.propType && excludeProps.has(seat.propType)) {
        return null;
    }
    if (!seat.mesh && settings.includeProplessSeats === false && !modelOverride) {
        return null;
    }
    if (seat.fromObjectFallback && seat.mesh.toLowerCase().includes('/stations/stand/props/') && !modelOverride) {
        return null;
    }

    const propOverride = seat.propType && propTypes[seat.propType] ? propTypes[seat.propType] : null;
    if (propOverride && propOverride.enabled === false) return null;

    let patternMatch = null;
    if (!modelOverride && !propOverride) {
        const haystack = `${seat.mesh} ${seat.propType} ${seat.actorName}`.toLowerCase();
        for (const rule of patterns) {
            const keywords = Array.isArray(rule?.match) ? rule.match : [];
            if (keywords.some((kw) => kw && haystack.includes(String(kw).toLowerCase()))) {
                patternMatch = rule;
                break;
            }
        }
    }

    let categoryKey = modelOverride?.category || (seat.bed ? 'bed' : null) || propOverride?.category || patternMatch?.category || null;
    if (!categoryKey) {
        if (!seat.fromObjectFallback && seat.hasStationYaw) {
            categoryKey = 'chair';
        } else {
            return null;
        }
    }
    if (seat.fromObjectFallback && (categoryKey === 'wall' || categoryKey === 'stairs' || categoryKey === 'ground')) {
        return null;
    }

    const category = categories[categoryKey] || categories.chair;
    if (!category || typeof category !== 'object') return null;

    const gender = String(context.gender || 'male').toLowerCase() === 'female' ? 'female' : 'male';
    const action = modelOverride?.action || propOverride?.action || category.action || (categoryKey === 'bed' ? 'lie' : 'sit');
    const verb = modelOverride?.verb || propOverride?.verb || category.verb || (action === 'lie' ? 'Deitar' : 'Sentar');
    const label = modelOverride?.label || propOverride?.label || patternMatch?.label || category.label || (action === 'lie' ? 'Cama' : 'Assento');

    const useMattressOverlay = Boolean(action === 'lie' && (seat.fromObjectFallback || seat.mattressZ !== null || seat.bounds));
    const baseYaw = useMattressOverlay
        ? ((seat.hasProbeYaw || seat.bounds?.extent)
            ? computeFallbackYaw(seat, context.playerPos, 'bed')
            : (seat.hasStationYaw ? seat.yaw : computeFallbackYaw(seat, context.playerPos, 'bed')))
        : (seat.hasStationYaw ? seat.yaw : computeFallbackYaw(seat, context.playerPos, categoryKey));
    const yawOffset = (Number(category.yawOffset) || 0)
        + (Number(propOverride?.yawOffset) || 0)
        + (Number(modelOverride?.yawOffset) || 0);
    const finalYaw = normalizeYawDeg(baseYaw + yawOffset);

    const posOffset = modelOverride?.positionOffset || propOverride?.positionOffset || category.positionOffset || null;
    const exitOffset = modelOverride?.exitOffset || propOverride?.exitOffset || category.exitOffset || { forward: 60, right: 0, z: 0 };

    let anchorBasePos = seat.position;
    if (useMattressOverlay) {
        const bedCenter = seat.bounds?.center || seat.position;
        const floorFallback = seat.roomFloorZ !== null
            ? seat.roomFloorZ
            : ((seat.bounds?.center && seat.bounds?.extent) ? (seat.bounds.center.z - Math.abs(seat.bounds.extent.z)) : seat.position.z);
        const bedZ = seat.mattressZ !== null
            ? seat.mattressZ
            : (seat.surfaceZ !== null && seat.surfaceZ >= floorFallback + 25 && seat.surfaceZ <= floorFallback + 95
                ? seat.surfaceZ
                : Math.round((floorFallback + 52) * 100) / 100);
        anchorBasePos = { x: bedCenter.x, y: bedCenter.y, z: bedZ };
    } else if (seat.fromObjectFallback) {
        const seatCenter = seat.bounds?.center || seat.position;
        const floorZ = seat.roomFloorZ !== null
            ? seat.roomFloorZ
            : ((seat.bounds?.center && seat.bounds?.extent) ? Math.round((seat.bounds.center.z - Math.abs(seat.bounds.extent.z)) * 100) / 100 : seat.position.z);
        const extent = seat.bounds?.extent;
        const rad = finalYaw * (Math.PI / 180);
        const halfProj = extent
            ? (Math.abs(Math.cos(rad)) * Math.abs(extent.x) + Math.abs(Math.sin(rad)) * Math.abs(extent.y))
            : (categoryKey === 'stool' ? 20 : 28);
        const frontOffset = categoryKey === 'stool'
            ? Math.max(18, Math.min(34, halfProj + 8))
            : Math.max(30, Math.min(54, halfProj + 14));
        const frontDelta = rotateLocalOffset({ forward: frontOffset, right: 0, z: 0 }, finalYaw);
        anchorBasePos = {
            x: Math.round((seatCenter.x + frontDelta.x) * 100) / 100,
            y: Math.round((seatCenter.y + frontDelta.y) * 100) / 100,
            z: floorZ,
        };
    } else if (seat.roomFloorZ !== null && (seat.position.z < seat.roomFloorZ - 18 || seat.position.z > seat.roomFloorZ + 45)) {
        anchorBasePos = {
            x: seat.position.x,
            y: seat.position.y,
            z: seat.roomFloorZ,
        };
    }

    const sitPosition = addOffset(anchorBasePos, rotateLocalOffset(posOffset, finalYaw));
    const exitBase = seat.roomFloorZ !== null
        ? { x: anchorBasePos.x, y: anchorBasePos.y, z: seat.roomFloorZ }
        : seat.position;
    const exitPosition = addOffset(exitBase, rotateLocalOffset(exitOffset, finalYaw));

    const loopSpec = (useMattressOverlay && category.fallbackLoop)
        ? category.fallbackLoop
        : (modelOverride?.loop || category.loop);

    return {
        key: seat.key,
        levelObjectKey: seat.levelObjectKey,
        actorName: seat.actorName || null,
        category: categoryKey,
        action,
        verb,
        label,
        propType: seat.propType || 'none',
        mesh: seat.mesh || null,
        bed: action === 'lie' || seat.bed,
        fromObjectFallback: seat.fromObjectFallback,
        position: sitPosition,
        exitPosition,
        yaw: finalYaw,
        enterClip: useMattressOverlay ? null : pickClipForGender(modelOverride?.enter || category.enter, gender),
        enterDurationMs: useMattressOverlay ? 0 : Math.max(0, Number(modelOverride?.enterDurationMs ?? category.enterDurationMs) || 0),
        loopClip: pickClipForGender(loopSpec, gender),
        exitClip: useMattressOverlay ? null : pickClipForGender(modelOverride?.exit || category.exit, gender),
        exitDurationMs: useMattressOverlay ? 0 : Math.max(0, Number(modelOverride?.exitDurationMs ?? category.exitDurationMs) || 0),
        lockSpells: settings.lockSpellsWhileSeated !== false,
        alignCamera: Boolean(modelOverride?.alignCamera ?? category.alignCamera ?? settings.alignCameraOnSit),
    };
}

function buildSeatingEyeCandidates({
    seats = [],
    config = {},
    playerId = 0,
    gender = 'male',
    playerPos = null,
    tracker = null,
} = {}) {
    const settings = config?.settings || {};
    if (settings.enabled === false) return [];

    const scanRadiusCm = Math.max(200, Number(settings.scanRadiusCm) || 900);
    const interactRadiusCm = Math.max(120, Math.min(scanRadiusCm, Number(settings.interactRadiusCm) || 260));
    const pid = Number(playerId);
    const activeSeat = tracker ? tracker.getActiveSeat(pid) : null;
    const seenKeys = new Set();
    const candidates = [];

    if (activeSeat) {
        const standPos = activeSeat.position || playerPos || null;
        if (standPos) {
            candidates.push({
                id: `seating:stand:${activeSeat.key}`,
                kind: 'seating',
                providerId: 'viccs-ui:seating',
                label: `${activeSeat.label || 'Assento'} — Levantar`,
                actionLabel: 'Levantar',
                controlHint: 'F',
                position: standPos,
                promptDistance: interactRadiusCm + 120,
                priority: 30,
                levelObjectKey: activeSeat.levelObjectKey || null,
                actorName: activeSeat.actorName || null,
                requiresCharacter: true,
                seatAction: {
                    mode: 'stand',
                    seatKey: activeSeat.key,
                    action: activeSeat.action,
                    label: activeSeat.label,
                    exitPosition: activeSeat.exitPosition,
                    exitClip: activeSeat.exitClip,
                    exitDurationMs: activeSeat.exitDurationMs,
                },
            });
        }
    }

    for (const rawSeat of Array.isArray(seats) ? seats : []) {
        const resolved = resolveSeatProfile(rawSeat, config, { gender, playerPos });
        if (!resolved || !resolved.loopClip) continue;
        if (seenKeys.has(resolved.key)) continue;
        seenKeys.add(resolved.key);

        if (activeSeat && activeSeat.key === resolved.key) continue;

        const dist = playerPos ? distanceCm(playerPos, resolved.position) : Number(rawSeat?.distance);
        if (Number.isFinite(dist) && dist > scanRadiusCm) continue;

        const occupant = tracker ? tracker.getOccupant(resolved.key) : null;
        const occupiedByOther = Boolean(occupant && Number(occupant.playerId) !== pid);
        const visualZOffset = resolved.action === 'lie' ? 50 : 42;
        const visualPosition = {
            x: resolved.position.x,
            y: resolved.position.y,
            z: Math.round((resolved.position.z + visualZOffset) * 100) / 100,
        };

        candidates.push({
            id: `seating:use:${resolved.key}`,
            kind: 'seating',
            providerId: 'viccs-ui:seating',
            label: `${resolved.verb} · ${resolved.label}`,
            actionLabel: resolved.verb,
            controlHint: 'F',
            position: visualPosition,
            promptDistance: interactRadiusCm,
            priority: resolved.fromObjectFallback ? 6 : 14,
            levelObjectKey: resolved.levelObjectKey,
            actorName: resolved.actorName,
            requiresCharacter: true,
            blocked: occupiedByOther,
            reason: occupiedByOther ? 'Este lugar ja esta ocupado por outro bruxo.' : null,
            seatAction: {
                mode: resolved.action,
                seatKey: resolved.key,
                levelObjectKey: resolved.levelObjectKey,
                category: resolved.category,
                action: resolved.action,
                verb: resolved.verb,
                label: resolved.label,
                position: resolved.position,
                exitPosition: resolved.exitPosition,
                yaw: resolved.yaw,
                enterClip: resolved.enterClip,
                enterDurationMs: resolved.enterDurationMs,
                loopClip: resolved.loopClip,
                exitClip: resolved.exitClip,
                exitDurationMs: resolved.exitDurationMs,
                lockSpells: resolved.lockSpells,
                alignCamera: resolved.alignCamera,
            },
        });
    }

    return candidates;
}

class SeatingOccupancyTracker {
    constructor() {
        this.bySeatKey = new Map();
        this.byPlayerId = new Map();
    }

    claim(playerId, seatData) {
        const pid = Number(playerId);
        if (!pid || !seatData?.seatKey) return false;
        const currentOwner = this.bySeatKey.get(seatData.seatKey);
        if (currentOwner && Number(currentOwner.playerId) !== pid) {
            return false;
        }
        this.releasePlayer(pid);
        const record = {
            playerId: pid,
            key: seatData.seatKey,
            levelObjectKey: seatData.levelObjectKey || null,
            actorName: seatData.actorName || null,
            action: seatData.action || 'sit',
            label: seatData.label || 'Assento',
            position: seatData.position || null,
            exitPosition: seatData.exitPosition || null,
            exitClip: seatData.exitClip || null,
            exitDurationMs: Number(seatData.exitDurationMs) || 0,
            claimedAt: Date.now(),
        };
        this.bySeatKey.set(seatData.seatKey, record);
        this.byPlayerId.set(pid, record);
        return true;
    }

    releasePlayer(playerId) {
        const pid = Number(playerId);
        const prev = this.byPlayerId.get(pid);
        if (!prev) return null;
        this.byPlayerId.delete(pid);
        const owner = this.bySeatKey.get(prev.key);
        if (owner && Number(owner.playerId) === pid) {
            this.bySeatKey.delete(prev.key);
        }
        return prev;
    }

    getOccupant(seatKey) {
        return this.bySeatKey.get(seatKey) || null;
    }

    getActiveSeat(playerId) {
        return this.byPlayerId.get(Number(playerId)) || null;
    }

    clear() {
        this.bySeatKey.clear();
        this.byPlayerId.clear();
    }
}

module.exports = {
    normalizeYawDeg,
    rotateLocalOffset,
    normalizeRawSeat,
    computeFallbackYaw,
    resolveSeatProfile,
    buildSeatingEyeCandidates,
    SeatingOccupancyTracker,
};
