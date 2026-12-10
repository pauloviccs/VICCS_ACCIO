// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Client 3D Gizmo & Raycast Renderer
// Arquivo: client/gizmo-renderer.js
// Descrição: Captura de câmera crash-safe (Camera.capture),
//            projeção nativa Unreal (Camera.worldToScreen),
//            raycast híbrido (Camera.screenToRay + World.lineTrace
//            visibility + pawn), OBB 3D encaixada em Props e NPCs.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const G = global.ViccsBuilderGizmoMath || {};
    const FOLIAGE_TOKENS = ['tree', 'foliage', 'leaf', 'leaves', 'branch', 'bush', 'canopy', 'shrub', 'fern', 'pine', 'oak', 'birch'];
    const SMALL_BEAST_IDS = new Set(['niffler', 'niffleroffspring', 'puffskein', 'puffskeinoffspring', 'mooncalf', 'mooncalfoffspring', 'kneazle', 'kneazleoffspring', 'diricawl', 'diricawloffspring', 'fwooper', 'fwooperoffspring', 'jobberknoll', 'jobberknolloffspring', 'giantpurpletoad', 'giantpurpletoadoffspring']);
    const LARGE_BEAST_IDS = new Set(['hippogriff', 'thestral', 'unicorn', 'graphorn', 'phoenix', 'dragon_greenwelsh', 'troll_forest']);
    const modelBoundsCache = new Map();

    function getCameraPose() {
        try {
            if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
                const cap = Camera.capture();
                if (cap?.position && cap?.rotation) {
                    return {
                        position: {
                            x: Number(cap.position.x || 0),
                            y: Number(cap.position.y || 0),
                            z: Number(cap.position.z || 0),
                        },
                        pitch: Number(cap.rotation.pitch || 0),
                        yaw: Number(cap.rotation.yaw || 0),
                        roll: Number(cap.rotation.roll || 0),
                        fov: Number(cap.fov || 75),
                    };
                }
            }
        } catch (_) { }

        try {
            if (typeof LocalPlayer !== 'undefined') {
                const pos = LocalPlayer.getPosition?.();
                const rot = LocalPlayer.getControlRotation?.() || LocalPlayer.getRotation?.();
                if (pos && rot) {
                    return {
                        position: { x: Number(pos.x || 0), y: Number(pos.y || 0), z: Number(pos.z || 0) + 145 },
                        pitch: Number(rot.pitch || 0),
                        yaw: Number(rot.yaw || 0),
                        roll: Number(rot.roll || 0),
                        fov: 75,
                    };
                }
            }
        } catch (_) { }

        return null;
    }

    function getViewportSize() {
        try {
            if (typeof Game !== 'undefined' && typeof Game.getScreenSize === 'function') {
                const sz = Game.getScreenSize();
                if (sz?.x > 0 && sz?.y > 0) return { width: Number(sz.x), height: Number(sz.y) };
            }
        } catch (_) { }
        return { width: 1920, height: 1080 };
    }

    function projectPoint(worldPos, cam, vp) {
        const p = worldPos || { x: 0, y: 0, z: 0 };
        const w = Math.max(1, Number(vp?.width) || 1920);
        const h = Math.max(1, Number(vp?.height) || 1080);

        let depth = 0;
        let behind = false;
        if (cam && G.buildCameraBasis) {
            const camPos = cam.position || cam;
            const basis = G.buildCameraBasis(cam);
            const dx = Number(p.x || 0) - Number(camPos.x || 0);
            const dy = Number(p.y || 0) - Number(camPos.y || 0);
            const dz = Number(p.z || 0) - Number(camPos.z || 0);
            depth = dx * basis.forward.x + dy * basis.forward.y + dz * basis.forward.z;
            if (!Number.isFinite(depth) || depth <= (G.NEAR_PLANE || 10)) {
                behind = true;
            }
        }

        if (!behind && typeof Camera !== 'undefined' && typeof Camera.worldToScreen === 'function') {
            try {
                const norm = Camera.worldToScreen({ x: Number(p.x || 0), y: Number(p.y || 0), z: Number(p.z || 0) });
                if (norm && Number.isFinite(Number(norm.x)) && Number.isFinite(Number(norm.y))) {
                    const sx = Number(norm.x) * w;
                    const sy = Number(norm.y) * h;
                    if (Number.isFinite(sx) && Number.isFinite(sy)) {
                        return {
                            visible: sx >= -400 && sx <= w + 400 && sy >= -400 && sy <= h + 400,
                            behind: false,
                            x: sx,
                            y: sy,
                            depth: Math.max(20, depth || 300),
                        };
                    }
                }
            } catch (_) { }
        }

        if (G.projectWorldToScreen) {
            return G.projectWorldToScreen(p, cam, w, h);
        }
        return { visible: false, behind: true, x: 0, y: 0, depth: 0 };
    }

    function isFoliageHit(hit) {
        if (!hit) return false;
        const hint = `${hit.actorName || ''} ${hit.actor?.name || hit.actor || ''} ${hit.mesh || ''} ${hit.staticMesh || ''} ${hit.component?.name || hit.component || ''}`.toLowerCase();
        return hint ? FOLIAGE_TOKENS.some((tok) => hint.includes(tok)) : false;
    }

    function extractHitPoint(hit) {
        const pt = hit?.impactPoint || hit?.location || hit?.position || hit?.hitPoint || null;
        if (pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y)) && Number.isFinite(Number(pt.z))) {
            return { x: Number(pt.x), y: Number(pt.y), z: Number(pt.z) };
        }
        return null;
    }

    function runLineTrace(start, end, optsList) {
        if (typeof World === 'undefined' || typeof World.lineTrace !== 'function') return null;
        for (const opts of optsList) {
            try {
                const hit = opts ? World.lineTrace(start, end, opts) : World.lineTrace(start, end);
                if (!hit || hit.hit === false) continue;
                const pt = extractHitPoint(hit);
                if (pt) return { ...hit, position: pt };
            } catch (_) { }
        }
        return null;
    }

    function lineTraceValid(start, end) {
        const solidHit = runLineTrace(start, end, [
            { traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true },
            { traceComplex: false, ignoreLocalPlayer: true },
            { channel: 'camera', ignoreLocalPlayer: true },
            null,
        ]);
        const pawnHit = runLineTrace(start, end, [
            { traceComplex: false, objectTypes: ['pawn'], ignoreLocalPlayer: true },
        ]);

        if (!solidHit) return pawnHit;
        if (!pawnHit) return solidHit;

        const dSolid = Number.isFinite(Number(solidHit.distance))
            ? Number(solidHit.distance)
            : Math.hypot(solidHit.position.x - start.x, solidHit.position.y - start.y, solidHit.position.z - start.z);
        const dPawn = Number.isFinite(Number(pawnHit.distance))
            ? Number(pawnHit.distance)
            : Math.hypot(pawnHit.position.x - start.x, pawnHit.position.y - start.y, pawnHit.position.z - start.z);

        // Pawn vence se estiver na frente ou dentro de 35 cm da superfície de impacto
        return dPawn <= dSolid + 35 ? pawnHit : solidHit;
    }

    function traceGroundZAt(x, y, refZ) {
        let topZ = Number(refZ || 0) + 1200;
        const floorLimit = Number(refZ || 0) - 8000;
        for (let attempt = 0; attempt < 5; attempt++) {
            const hit = runLineTrace({ x, y, z: topZ }, { x, y, z: floorLimit }, [
                { traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true },
                { traceComplex: false, ignoreLocalPlayer: true },
                null,
            ]);
            const hitPos = hit?.position || hit?.impactPoint || hit?.location || hit?.hitPoint;
            if (!hitPos || !Number.isFinite(Number(hitPos.z))) break;
            if (!isFoliageHit(hit)) {
                return Number(hitPos.z);
            }
            topZ = Number(hitPos.z) - 25;
            if (topZ <= floorLimit + 50) break;
        }
        return Number(refZ || 0);
    }

    function computeRay(normX = 0.5, normY = 0.5, cam = null) {
        try {
            if (typeof Camera !== 'undefined' && typeof Camera.screenToRay === 'function') {
                let ray = null;
                try { ray = Camera.screenToRay({ x: normX, y: normY }); } catch (_) { }
                if (!ray) {
                    try { ray = Camera.screenToRay(normX, normY); } catch (_) { }
                }
                const dirVec = ray?.dir || ray?.direction;
                if (ray?.origin && dirVec) {
                    const len = Math.hypot(Number(dirVec.x), Number(dirVec.y), Number(dirVec.z)) || 1;
                    return {
                        origin: { x: Number(ray.origin.x), y: Number(ray.origin.y), z: Number(ray.origin.z) },
                        direction: { x: Number(dirVec.x) / len, y: Number(dirVec.y) / len, z: Number(dirVec.z) / len },
                    };
                }
                if (ray?.start && ray?.end) {
                    const dx = Number(ray.end.x) - Number(ray.start.x);
                    const dy = Number(ray.end.y) - Number(ray.start.y);
                    const dz = Number(ray.end.z) - Number(ray.start.z);
                    const len = Math.hypot(dx, dy, dz) || 1;
                    return {
                        origin: { x: Number(ray.start.x), y: Number(ray.start.y), z: Number(ray.start.z) },
                        direction: { x: dx / len, y: dy / len, z: dz / len },
                    };
                }
            }
        } catch (_) { }

        const pose = cam || getCameraPose();
        if (!pose || typeof G.screenNormalizedToRay !== 'function') return null;
        const vp = getViewportSize();
        return G.screenNormalizedToRay(normX, normY, pose, vp.width, vp.height);
    }

    function formatTargetLabel(rawName, fallback = 'Objeto do Mundo') {
        const base = String(rawName || '').split('.').pop().split('/').pop();
        const cleaned = base
            .replace(/^(SM_|BP_|SK_|MI_)/i, '')
            .replace(/_\d+$/g, '')
            .replace(/_/g, ' ')
            .trim();
        return cleaned || fallback;
    }

    function getNpcCapsuleDims(npc) {
        const scl = Math.max(0.25, Math.min(4, Number(npc?.scale || 1)));
        const mid = String(npc?.modelId || '').toLowerCase();
        if (npc?.engine === 'beast' || npc?.engine === 'archetype') {
            if (SMALL_BEAST_IDS.has(mid)) {
                return { r: 30 * scl, halfH: 30 * scl, pivotZ: 30 * scl };
            }
            if (LARGE_BEAST_IDS.has(mid)) {
                return { r: 85 * scl, halfH: 85 * scl, pivotZ: 85 * scl };
            }
            if (npc?.engine === 'beast') {
                return { r: 64 * scl, halfH: 64 * scl, pivotZ: 64 * scl };
            }
        }
        return { r: 35 * scl, halfH: 89 * scl, pivotZ: 90 * scl };
    }

    function buildNpcBoundsSpec(npc) {
        const d = getNpcCapsuleDims(npc);
        return {
            offset: { x: 0, y: 0, z: d.halfH },
            extent: { x: d.r, y: d.r, z: d.halfH },
            pivotOffsetZ: d.pivotZ,
        };
    }

    function estimateDefaultPropBounds(prop) {
        const hint = `${prop?.label || ''} ${prop?.model || ''} ${prop?.catalogId || ''}`.toLowerCase();
        if (hint.includes('arch') || hint.includes('wall') || hint.includes('gate')) {
            return { offset: { x: 0, y: 0, z: 130 }, extent: { x: 110, y: 36, z: 130 } };
        }
        if (hint.includes('table') || hint.includes('desk') || hint.includes('bench') || hint.includes('bed')) {
            return { offset: { x: 0, y: 0, z: 45 }, extent: { x: 75, y: 42, z: 45 } };
        }
        if (hint.includes('chair') || hint.includes('stool') || hint.includes('chest') || hint.includes('cauldron')) {
            return { offset: { x: 0, y: 0, z: 42 }, extent: { x: 34, y: 34, z: 42 } };
        }
        if (hint.includes('book') || hint.includes('potion') || hint.includes('candle') || hint.includes('bucket')) {
            return { offset: { x: 0, y: 0, z: 20 }, extent: { x: 20, y: 20, z: 20 } };
        }
        return { offset: { x: 0, y: 0, z: 42 }, extent: { x: 42, y: 42, z: 42 } };
    }

    function buildPropBoundsSpec(prop) {
        if (prop?.bounds?.extent) {
            return {
                offset: prop.bounds.offset || { x: 0, y: 0, z: prop.bounds.extent.z || 42 },
                extent: prop.bounds.extent,
            };
        }
        if (prop?.model && modelBoundsCache.has(prop.model)) {
            return modelBoundsCache.get(prop.model);
        }
        return estimateDefaultPropBounds(prop);
    }

    function buildNpcBounds(npc) {
        const p = npc?.position || { x: 0, y: 0, z: 0 };
        const spec = buildNpcBoundsSpec(npc);
        return {
            center: { x: Number(p.x), y: Number(p.y), z: Number(p.z) + spec.offset.z },
            extent: { ...spec.extent },
        };
    }

    function toNpcAimTarget(npc) {
        const label = npc.title ? `${npc.name} (${npc.title})` : (npc.name || npc.modelId || npc.npcId);
        return {
            kind: 'builderNpc',
            npcId: npc.npcId,
            npc,
            entityId: npc.entityId || null,
            label,
            position: { x: Number(npc.position.x), y: Number(npc.position.y), z: Number(npc.position.z) },
            rotation: { pitch: 0, yaw: Number(npc.yaw || 0), roll: 0 },
            scale: { x: 1, y: 1, z: 1 },
            boundsSpec: buildNpcBoundsSpec(npc),
            bounds: buildNpcBounds(npc),
            editable: true,
        };
    }

    function toPropAimTarget(prop) {
        const spec = buildPropBoundsSpec(prop);
        return {
            kind: 'builderProp',
            propId: prop.propId,
            prop,
            entityId: prop.entityId || null,
            label: prop.label || prop.catalogId || prop.propId,
            position: { ...prop.position },
            rotation: prop.rotation || { pitch: 0, yaw: 0, roll: 0 },
            scale: prop.scale || { x: 1, y: 1, z: 1 },
            boundsSpec: spec,
            editable: true,
        };
    }

    function matchBuilderNpcFromRay(ray, hit, hitPos, maxRayDistCm, nearbyNpcs) {
        const npcList = Array.isArray(nearbyNpcs) ? nearbyNpcs : [];
        if (npcList.length === 0) return null;

        const entType = String(hit?.entity?.type || '').toLowerCase();
        if (hit?.entity?.id !== undefined && ['character', 'npc', 'beast'].includes(entType)) {
            const eid = Number(hit.entity.id);
            const byId = npcList.find((n) => n?.entityId !== null && n?.entityId !== undefined && Number(n.entityId) === eid);
            if (byId && byId.position) return toNpcAimTarget(byId);
        }

        if (ray && G.raySegmentClosestDistance) {
            let bestNpc = null;
            let bestTRay = Infinity;
            for (const n of npcList) {
                if (!n || n.enabled === false || !n.position) continue;
                const d = getNpcCapsuleDims(n);
                const capH = d.halfH * 2;
                const capR = d.r + 22;
                const segA = { x: Number(n.position.x), y: Number(n.position.y), z: Number(n.position.z) - 8 };
                const segB = { x: Number(n.position.x), y: Number(n.position.y), z: Number(n.position.z) + capH };
                const res = G.raySegmentClosestDistance(ray.origin, ray.direction, segA, segB);
                if (res.tRay >= 25 && res.tRay <= maxRayDistCm && res.dist <= capR && res.tRay < bestTRay) {
                    bestTRay = res.tRay;
                    bestNpc = n;
                }
            }
            if (bestNpc) return toNpcAimTarget(bestNpc);
        }

        if (hitPos && ['character', 'npc', 'beast'].includes(entType)) {
            let closest = null;
            let closestDist = 160;
            for (const n of npcList) {
                if (!n?.position) continue;
                const d = Math.hypot(
                    Number(n.position.x) - Number(hitPos.x),
                    Number(n.position.y) - Number(hitPos.y),
                    (Number(n.position.z) + 85) - Number(hitPos.z),
                );
                if (d < closestDist) {
                    closestDist = d;
                    closest = n;
                }
            }
            if (closest) return toNpcAimTarget(closest);
        }

        return null;
    }

    function matchTargetFromHit(hit, hitPos, nearbyProps, nearbyNpcs, ray, worldHitDistCm) {
        const list = Array.isArray(nearbyProps) ? nearbyProps : [];
        const npcMatch = matchBuilderNpcFromRay(ray, hit, hitPos, worldHitDistCm, nearbyNpcs);
        if (npcMatch) return npcMatch;

        const entType = String(hit?.entity?.type || '').toLowerCase();
        if (entType === 'worldobject' && hit.entity.id !== undefined) {
            const eid = Number(hit.entity.id);
            const byId = list.find((p) => Number(p.entityId) === eid);
            if (byId) return toPropAimTarget(byId);
        }

        if (hit?.entity && ['character', 'npc', 'beast', 'remoteplayer'].includes(entType)) {
            const rawEntName = hit.entity.name || hit.actor?.name || hit.entity.model || hit.entity.species || `${entType} #${hit.entity.id ?? '?'}`;
            const ePos = hitPos || { x: 0, y: 0, z: 0 };
            return {
                kind: 'worldEntity',
                entityId: hit.entity.id !== undefined ? Number(hit.entity.id) : null,
                entityType: entType,
                label: formatTargetLabel(rawEntName, 'Entidade do Mundo'),
                position: { x: Number(ePos.x), y: Number(ePos.y), z: Number(ePos.z) },
                bounds: { center: { x: Number(ePos.x), y: Number(ePos.y), z: Number(ePos.z) + 55 }, extent: { x: 42, y: 42, z: 85 } },
                editable: false,
            };
        }

        if (hitPos && list.length > 0) {
            let bestProp = null;
            let bestDist = entType === 'worldobject' ? 280 : 120;
            for (const p of list) {
                if (!p?.position) continue;
                const d = Math.hypot(
                    Number(p.position.x) - Number(hitPos.x),
                    Number(p.position.y) - Number(hitPos.y),
                    Number(p.position.z) - Number(hitPos.z),
                );
                if (d < bestDist) {
                    bestDist = d;
                    bestProp = p;
                }
            }
            if (bestProp && (entType === 'worldobject' || !hit?.levelObject)) {
                return toPropAimTarget(bestProp);
            }
        }

        const levelKey = hit?.levelObject || hit?.levelObjectKey || null;
        if (levelKey && typeof LevelObjects !== 'undefined') {
            let desc = null;
            try {
                desc = typeof LevelObjects.describe === 'function' ? LevelObjects.describe(String(levelKey)) : null;
            } catch (_) { }
            const mesh = desc?.mesh ? String(desc.mesh) : null;
            const rootPos = desc?.position && Number.isFinite(Number(desc.position.x))
                ? { x: Number(desc.position.x), y: Number(desc.position.y), z: Number(desc.position.z) }
                : hitPos;
            const rawBounds = desc?.bounds?.center && desc?.bounds?.extent ? desc.bounds : null;
            const relativeBounds = rawBounds && rootPos ? {
                offset: {
                    x: Math.round((Number(rawBounds.center.x) - rootPos.x) * 100) / 100,
                    y: Math.round((Number(rawBounds.center.y) - rootPos.y) * 100) / 100,
                    z: Math.round((Number(rawBounds.center.z) - rootPos.z) * 100) / 100,
                },
                extent: {
                    x: Math.max(8, Math.abs(Number(rawBounds.extent.x))),
                    y: Math.max(8, Math.abs(Number(rawBounds.extent.y))),
                    z: Math.max(8, Math.abs(Number(rawBounds.extent.z))),
                },
            } : null;
            if (mesh && relativeBounds) {
                modelBoundsCache.set(mesh, relativeBounds);
            }
            const rawActor = desc?.actor || hit?.actor?.name || String(levelKey).split(':').pop();
            const label = formatTargetLabel(mesh || rawActor, 'Prop Nativo');
            return {
                kind: 'levelObject',
                levelObjectKey: String(levelKey),
                label,
                actor: String(rawActor || ''),
                className: String(desc?.class || hit?.actor?.class || ''),
                level: desc?.level ? String(desc.level) : null,
                mesh,
                position: rootPos,
                bounds: rawBounds,
                boundsSpec: relativeBounds,
                editable: Boolean(mesh && mesh.startsWith('/Game/')),
            };
        }

        return null;
    }

    function sampleAimWorldPoint(maxDistCm = 12000, nearbyProps = [], nearbyNpcs = []) {
        const pose = getCameraPose();
        const ray = computeRay(0.5, 0.5, pose);
        if (!ray) return null;

        const start = {
            x: ray.origin.x + ray.direction.x * 65,
            y: ray.origin.y + ray.direction.y * 65,
            z: ray.origin.z + ray.direction.z * 65,
        };
        const end = {
            x: ray.origin.x + ray.direction.x * maxDistCm,
            y: ray.origin.y + ray.direction.y * maxDistCm,
            z: ray.origin.z + ray.direction.z * maxDistCm,
        };
        const hit = lineTraceValid(start, end);
        const hitPos = hit?.position || hit?.location;
        if (hitPos && Number.isFinite(Number(hitPos.x))) {
            const hitDistCm = Math.hypot(
                Number(hitPos.x) - Number(ray.origin.x),
                Number(hitPos.y) - Number(ray.origin.y),
                Number(hitPos.z) - Number(ray.origin.z),
            ) + 35;
            const target = matchTargetFromHit(hit, hitPos, nearbyProps, nearbyNpcs, ray, hitDistCm);
            const focusPos = target?.kind === 'builderNpc' && target.position ? target.position : hitPos;
            const impactNormal = hit?.impactNormal || hit?.normal || null;
            return {
                x: Math.round(Number(focusPos.x) * 100) / 100,
                y: Math.round(Number(focusPos.y) * 100) / 100,
                z: Math.round(Number(focusPos.z) * 100) / 100,
                yaw: pose ? Math.round(pose.yaw * 10) / 10 : 0,
                impactNormal: impactNormal ? {
                    x: Number(impactNormal.x || 0),
                    y: Number(impactNormal.y || 0),
                    z: Number(impactNormal.z || 1),
                } : { x: 0, y: 0, z: 1 },
                hitSurface: true,
                target,
            };
        }

        const airNpc = matchBuilderNpcFromRay(ray, null, null, maxDistCm, nearbyNpcs);
        if (airNpc?.position) {
            return {
                x: Math.round(Number(airNpc.position.x) * 100) / 100,
                y: Math.round(Number(airNpc.position.y) * 100) / 100,
                z: Math.round(Number(airNpc.position.z) * 100) / 100,
                yaw: pose ? Math.round(pose.yaw * 10) / 10 : 0,
                impactNormal: { x: 0, y: 0, z: 1 },
                hitSurface: false,
                target: airNpc,
            };
        }

        return {
            x: Math.round((ray.origin.x + ray.direction.x * 600) * 100) / 100,
            y: Math.round((ray.origin.y + ray.direction.y * 600) * 100) / 100,
            z: Math.round((ray.origin.z + ray.direction.z * 600) * 100) / 100,
            yaw: pose ? Math.round(pose.yaw * 10) / 10 : 0,
            impactNormal: { x: 0, y: 0, z: 1 },
            hitSurface: false,
            target: null,
        };
    }

    function projectOrientedBox(originPos, extent, rot, offset, scl, cam, vp) {
        if (typeof G.computeBoxCorners === 'function') {
            const box = G.computeBoxCorners(originPos, extent, rot, offset, scl);
            const c = projectPoint(box.center, cam, vp);
            const corners = box.corners.map((pt) => projectPoint(pt, cam, vp));
            return { center: c, corners, world: box.center };
        }
        return projectWireBox({ center: originPos, extent }, originPos, cam, vp);
    }

    function projectWireBox(bounds, fallbackPos, cam, vp) {
        const centerWorld = bounds?.center || fallbackPos;
        const c = projectPoint(centerWorld, cam, vp);
        let minX; let maxX; let minY; let maxY; let minZ; let maxZ;
        if (bounds?.center && bounds?.extent) {
            const bc = bounds.center;
            const be = bounds.extent;
            minX = bc.x - Math.max(8, Math.abs(be.x));
            maxX = bc.x + Math.max(8, Math.abs(be.x));
            minY = bc.y - Math.max(8, Math.abs(be.y));
            maxY = bc.y + Math.max(8, Math.abs(be.y));
            minZ = bc.z - Math.max(8, Math.abs(be.z));
            maxZ = bc.z + Math.max(8, Math.abs(be.z));
        } else {
            const r = 38;
            minX = fallbackPos.x - r;
            maxX = fallbackPos.x + r;
            minY = fallbackPos.y - r;
            maxY = fallbackPos.y + r;
            minZ = fallbackPos.z;
            maxZ = fallbackPos.z + 76;
        }
        const corners = [
            { x: minX, y: minY, z: minZ },
            { x: maxX, y: minY, z: minZ },
            { x: maxX, y: maxY, z: minZ },
            { x: minX, y: maxY, z: minZ },
            { x: minX, y: minY, z: maxZ },
            { x: maxX, y: minY, z: maxZ },
            { x: maxX, y: maxY, z: maxZ },
            { x: minX, y: maxY, z: maxZ },
        ].map((pt) => projectPoint(pt, cam, vp));
        return { center: c, corners, world: centerWorld };
    }

    function projectTargetWireBox(target, fallbackPos, cam, vp) {
        if (!target) return projectWireBox(null, fallbackPos, cam, vp);
        if (target.kind === 'builderProp' || target.kind === 'prop') {
            const raw = target.rawProp || target.prop || target;
            const spec = target.boundsSpec || buildPropBoundsSpec(raw);
            return projectOrientedBox(
                target.position || raw.position || fallbackPos,
                spec.extent,
                target.rotation || raw.rotation || {},
                spec.offset,
                target.scale || raw.scale || { x: 1, y: 1, z: 1 },
                cam,
                vp,
            );
        }
        if (target.kind === 'builderNpc' || target.kind === 'npc') {
            const raw = target.rawNpc || target.npc || target;
            const spec = target.boundsSpec || buildNpcBoundsSpec(raw);
            return projectOrientedBox(
                target.position || raw.position || fallbackPos,
                spec.extent,
                { pitch: 0, yaw: Number(target.rotation?.yaw ?? raw.yaw ?? 0), roll: 0 },
                spec.offset,
                { x: 1, y: 1, z: 1 },
                cam,
                vp,
            );
        }
        return projectWireBox(target.bounds, target.position || fallbackPos, cam, vp);
    }

    function buildGizmoOverlayPayload({
        mode,
        gizmoMode,
        gizmoSpace,
        selectedProp,
        selectedTarget,
        aimPoint,
        aimLabel,
        aimPreviewCatalog,
        aimPreviewYaw,
        snapEnabled,
        flySpeed,
        nearbyProps,
        nearbyNpcs,
        flyMode,
        cameraHold,
        hasActiveCatalog,
        hoveredHandle,
        activeHandle,
    }) {
        const cam = getCameraPose();
        const vp = getViewportSize();
        if (!cam || !G.projectWorldToScreen) return null;

        const activeTarget = selectedTarget || (selectedProp ? {
            kind: 'prop',
            id: selectedProp.propId,
            label: selectedProp.label || selectedProp.catalogId,
            position: selectedProp.position,
            rotation: selectedProp.rotation || { pitch: 0, yaw: 0, roll: 0 },
            scale: selectedProp.scale || { x: 1, y: 1, z: 1 },
            rawProp: selectedProp,
        } : null);

        const payload = {
            mode,
            gizmoMode,
            gizmoSpace,
            flyMode: Boolean(flyMode),
            flySpeed: Number(flySpeed || 3800),
            snapEnabled: snapEnabled !== false,
            cameraHold: Boolean(cameraHold),
            hasActiveCatalog: Boolean(hasActiveCatalog),
            viewport: vp,
            camera: cam,
            hoveredHandle: hoveredHandle || null,
            activeHandle: activeHandle || null,
            aimTarget: null,
            gizmo: null,
            ghost: null,
            markers: [],
        };

        if (mode === 'aim' && aimPoint) {
            const tgt = aimPoint.target || null;
            if (tgt) {
                payload.aimTarget = {
                    kind: tgt.kind,
                    propId: tgt.propId || null,
                    npcId: tgt.npcId || null,
                    entityId: tgt.entityId || null,
                    levelObjectKey: tgt.levelObjectKey || null,
                    label: tgt.label,
                    editable: Boolean(tgt.editable),
                    hasMesh: Boolean(tgt.mesh),
                };
                payload.ghost = {
                    ...projectTargetWireBox(tgt, aimPoint, cam, vp),
                    kind: tgt.kind,
                    label: tgt.label,
                };
            } else {
                const placeSpec = aimPreviewCatalog
                    ? buildPropBoundsSpec(aimPreviewCatalog)
                    : { offset: { x: 0, y: 0, z: 36 }, extent: { x: 36, y: 36, z: 36 } };
                const previewYaw = Number.isFinite(Number(aimPreviewYaw)) ? Number(aimPreviewYaw) : Number(aimPoint.yaw || 0);
                payload.ghost = {
                    ...projectOrientedBox(aimPoint, placeSpec.extent, { pitch: 0, yaw: previewYaw, roll: 0 }, placeSpec.offset, { x: 1, y: 1, z: 1 }, cam, vp),
                    kind: hasActiveCatalog ? 'place' : 'empty',
                    label: aimLabel || 'Sem asset no slot',
                    surfaceHint: aimPoint.hitSurface
                        ? (Math.abs(Number(aimPoint.impactNormal?.z ?? 1)) >= 0.65 ? 'Chão/Piso' : 'Parede/Vertical')
                        : 'Ar Livre',
                };
            }
        }

        if (mode === 'gizmo' && activeTarget && activeTarget.position) {
            let origin = activeTarget.position;
            if (activeTarget.kind === 'npc') {
                const spec = buildNpcBoundsSpec(activeTarget.rawNpc || activeTarget);
                origin = {
                    x: Number(activeTarget.position.x),
                    y: Number(activeTarget.position.y),
                    z: Number(activeTarget.position.z) + spec.pivotOffsetZ,
                };
            } else if (activeTarget.kind === 'prop') {
                const spec = buildPropBoundsSpec(activeTarget.rawProp || activeTarget);
                const box = G.computeBoxCorners
                    ? G.computeBoxCorners(activeTarget.position, spec.extent, activeTarget.rotation || {}, spec.offset, activeTarget.scale || { x: 1, y: 1, z: 1 })
                    : null;
                if (box?.center) origin = box.center;
            }

            const originProj = projectPoint(origin, cam, vp);
            if (originProj.visible) {
                const lenCm = G.computeGizmoWorldLength(originProj.depth, cam.fov, vp.width, 82);
                const axes = G.axesForSpace(gizmoSpace || 'world', activeTarget.rotation || {});

                const projAxis = (axisVec) => projectPoint(
                    G.add(origin, G.scale(axisVec, lenCm)),
                    cam,
                    vp,
                );

                const xEnd = projAxis(axes.xAxis);
                const yEnd = projAxis(axes.yAxis);
                const zEnd = projAxis(axes.zAxis);

                const buildRing = (uAxis, vAxis) => {
                    const pts = [];
                    const segs = 24;
                    const rad = lenCm * 0.88;
                    for (let i = 0; i <= segs; i++) {
                        const theta = (i / segs) * Math.PI * 2;
                        const pt = G.add(
                            origin,
                            G.add(G.scale(uAxis, Math.cos(theta) * rad), G.scale(vAxis, Math.sin(theta) * rad)),
                        );
                        const pr = projectPoint(pt, cam, vp);
                        pts.push({ x: pr.x, y: pr.y, visible: pr.visible });
                    }
                    return pts;
                };

                const planeTab = (a1, a2) => projectPoint(
                    G.add(origin, G.add(G.scale(a1, lenCm * 0.34), G.scale(a2, lenCm * 0.34))),
                    cam,
                    vp,
                );

                const ghostBox = projectTargetWireBox(activeTarget, activeTarget.position, cam, vp);

                payload.gizmo = {
                    targetKind: activeTarget.kind,
                    propId: activeTarget.kind === 'prop' ? activeTarget.id : null,
                    npcId: activeTarget.kind === 'npc' ? activeTarget.id : null,
                    label: activeTarget.label,
                    worldOrigin: origin,
                    origin: originProj,
                    lenCm,
                    axes,
                    screenAxes: { x: xEnd, y: yEnd, z: zEnd },
                    ghost: ghostBox,
                    facingEnd: (() => {
                        const yr = Number(activeTarget.rotation?.yaw || 0) * Math.PI / 180;
                        const fwdLen = activeTarget.kind === 'npc' ? 95 : Math.max(55, Math.min(140, lenCm * 0.95));
                        const fwd = { x: Math.cos(yr) * fwdLen, y: Math.sin(yr) * fwdLen, z: 0 };
                        return projectPoint(G.add(origin, fwd), cam, vp);
                    })(),
                    planes: {
                        xy: planeTab(axes.xAxis, axes.yAxis),
                        xz: planeTab(axes.xAxis, axes.zAxis),
                        yz: planeTab(axes.yAxis, axes.zAxis),
                    },
                    rings: gizmoMode === 'rotate' ? {
                        x: buildRing(axes.yAxis, axes.zAxis),
                        y: buildRing(axes.xAxis, axes.zAxis),
                        z: buildRing(axes.xAxis, axes.yAxis),
                    } : null,
                };
            }
        }

        if (mode === 'aim') {
            for (const p of (Array.isArray(nearbyProps) ? nearbyProps : []).slice(0, 35)) {
                if (!p?.position) continue;
                if (activeTarget?.kind === 'prop' && p.propId === activeTarget.id) continue;
                const sp = projectPoint(p.position, cam, vp);
                if (!sp.visible || sp.depth > 6000) continue;
                payload.markers.push({
                    kind: 'prop',
                    propId: p.propId,
                    label: p.label || p.catalogId,
                    x: sp.x,
                    y: sp.y,
                    depth: sp.depth,
                });
            }
            for (const n of (Array.isArray(nearbyNpcs) ? nearbyNpcs : []).slice(0, 25)) {
                if (!n?.position || n.enabled === false) continue;
                if (activeTarget?.kind === 'npc' && n.npcId === activeTarget.id) continue;
                const sp = projectPoint({ x: n.position.x, y: n.position.y, z: Number(n.position.z) + 95 }, cam, vp);
                if (!sp.visible || sp.depth > 6000) continue;
                payload.markers.push({
                    kind: 'npc',
                    npcId: n.npcId,
                    label: n.name || n.npcId,
                    x: sp.x,
                    y: sp.y,
                    depth: sp.depth,
                });
            }
        }

        return payload;
    }

    global.__viccsBuilderGizmo = {
        getCameraPose,
        getViewportSize,
        projectPoint,
        traceGroundZAt,
        computeRay,
        sampleAimWorldPoint,
        buildGizmoOverlayPayload,
        buildNpcBoundsSpec,
        buildPropBoundsSpec,
        cacheModelBounds: (model, spec) => {
            if (model && spec?.extent) modelBoundsCache.set(String(model), spec);
        },
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
