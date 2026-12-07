// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (3D -> 2D Debug Renderer)
// Arquivo: client/debug-renderer.js
// Descrição: Projeção Camera.worldToScreen + fallback matemático,
//            mira Camera.screenToRay + World.lineTrace e piso Minimap.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const DEG_TO_RAD = Math.PI / 180;

    function round2(n) {
        const val = Number(n);
        return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
    }

    function getCurrentCameraPose() {
        try {
            if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
                const cap = Camera.capture();
                if (cap?.position && cap?.rotation) {
                    return { position: cap.position, rotation: cap.rotation };
                }
            }
        } catch (_) {}
        try {
            if (typeof LocalPlayer !== 'undefined') {
                const pos = LocalPlayer.getPosition?.();
                const rot = LocalPlayer.getControlRotation?.() || LocalPlayer.getRotation?.();
                if (pos && rot) {
                    return {
                        position: { x: pos.x, y: pos.y, z: (Number(pos.z) || 0) + 150 },
                        rotation: rot,
                    };
                }
            }
        } catch (_) {}
        return null;
    }

    function buildCameraBasis(cam) {
        if (!cam?.position || !cam?.rotation) return null;
        const pitch = (Number(cam.rotation.pitch) || 0) * DEG_TO_RAD;
        const yaw = (Number(cam.rotation.yaw) || 0) * DEG_TO_RAD;
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);

        const forward = { x: cp * cy, y: cp * sy, z: sp };
        const right = { x: -sy, y: cy, z: 0 };
        const up = {
            x: (forward.y * right.z) - (forward.z * right.y),
            y: (forward.z * right.x) - (forward.x * right.z),
            z: (forward.x * right.y) - (forward.y * right.x),
        };
        return { position: cam.position, forward, right, up };
    }

    function toCameraSpace(pt, basis) {
        const dx = Number(pt.x) - Number(basis.position.x);
        const dy = Number(pt.y) - Number(basis.position.y);
        const dz = (Number(pt.z) || 0) - Number(basis.position.z);
        return {
            fwd: (dx * basis.forward.x) + (dy * basis.forward.y) + (dz * basis.forward.z),
            right: (dx * basis.right.x) + (dy * basis.right.y) + (dz * basis.right.z),
            up: (dx * basis.up.x) + (dy * basis.up.y) + (dz * basis.up.z),
        };
    }

    function projectCameraPoint(camSpace, opts = {}) {
        if (!camSpace || !Number.isFinite(camSpace.fwd) || camSpace.fwd <= 10) return null;
        const fovDeg = Math.max(55, Math.min(130, Number(opts.fovDeg) || 90));
        const tanHalfX = Math.tan((fovDeg * DEG_TO_RAD) * 0.5);
        const aspect = Number(opts.aspect) || (16 / 9);
        const tanHalfY = tanHalfX / Math.max(0.5, aspect);

        const nx = 0.5 + (0.5 * ((camSpace.right / camSpace.fwd) / tanHalfX));
        const ny = 0.5 - (0.5 * ((camSpace.up / camSpace.fwd) / tanHalfY));
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || Math.abs(nx) > 6 || Math.abs(ny) > 6) {
            return null;
        }
        return {
            x: nx,
            y: ny,
            normalized: true,
            onScreen: nx >= -0.25 && nx <= 1.25 && ny >= -0.25 && ny <= 1.25,
        };
    }

    function tryNativeWorldToScreen(pt, basis) {
        if (basis) {
            const cs = toCameraSpace(pt, basis);
            if (cs.fwd <= 12) return null;
        }
        try {
            if (typeof Camera !== 'undefined' && typeof Camera.worldToScreen === 'function') {
                const res = Camera.worldToScreen(pt);
                if (
                    res
                    && res.visible !== false
                    && res.inFront !== false
                    && res.onScreen !== false
                    && res.behind !== true
                    && Number.isFinite(Number(res.x))
                    && Number.isFinite(Number(res.y))
                ) {
                    const rx = Number(res.x);
                    const ry = Number(res.y);
                    const isNormalized = res.normalized === true
                        || (rx >= -0.2 && rx <= 1.2 && ry >= -0.2 && ry <= 1.2 && (rx !== Math.trunc(rx) || ry !== Math.trunc(ry)));
                    return {
                        x: rx,
                        y: ry,
                        normalized: isNormalized,
                        onScreen: rx >= -0.25 && rx <= (isNormalized ? 1.25 : 4096) && ry >= -0.25 && ry <= (isNormalized ? 1.25 : 4096),
                    };
                }
            }
        } catch (_) {}
        return null;
    }

    /**
     * Projeta um ponto 3D do mundo para coordenadas 2D de tela normalizadas (0..1) ou pixels.
     * Usa projeção matemática Unreal Z-up via Camera.capture() por padrão (crash-safe em loops contínuos),
     * permitindo Camera.worldToScreen apenas quando opt-in explícito (opts.useNative === true).
     * @param {{ x: number, y: number, z: number }} worldPos
     * @param {{ fovDeg?: number, camera?: object, basis?: object, useNative?: boolean }} [opts]
     */
    function projectWorldToScreen(worldPos, opts = {}) {
        if (!worldPos || !Number.isFinite(Number(worldPos.x)) || !Number.isFinite(Number(worldPos.y))) {
            return null;
        }
        const pt = {
            x: Number(worldPos.x),
            y: Number(worldPos.y),
            z: Number(worldPos.z) || 0,
        };

        const basis = opts.basis || buildCameraBasis(opts.camera || getCurrentCameraPose());
        if (opts.useNative === true) {
            const nativeProj = tryNativeWorldToScreen(pt, basis);
            if (nativeProj) return nativeProj;
        }

        if (!basis) return null;
        const camSpace = toCameraSpace(pt, basis);
        return projectCameraPoint(camSpace, opts);
    }

    function clipSegmentToNearPlane(pA, pB, basis, near = 14) {
        const aCam = toCameraSpace(pA, basis);
        const bCam = toCameraSpace(pB, basis);
        if (aCam.fwd <= near && bCam.fwd <= near) return null;

        let aClip = aCam;
        let bClip = bCam;

        if (aCam.fwd <= near) {
            const t = (near - aCam.fwd) / Math.max(0.0001, bCam.fwd - aCam.fwd);
            aClip = {
                fwd: near,
                right: aCam.right + ((bCam.right - aCam.right) * t),
                up: aCam.up + ((bCam.up - aCam.up) * t),
            };
        } else if (bCam.fwd <= near) {
            const t = (near - bCam.fwd) / Math.max(0.0001, aCam.fwd - bCam.fwd);
            bClip = {
                fwd: near,
                right: bCam.right + ((aCam.right - bCam.right) * t),
                up: bCam.up + ((aCam.up - bCam.up) * t),
            };
        }

        const projA = projectCameraPoint(aClip);
        const projB = projectCameraPoint(bClip);
        if (!projA || !projB) return null;
        return { a: projA, b: projB };
    }

    function runSingleLineTrace(start, end) {
        if (typeof World === 'undefined' || typeof World.lineTrace !== 'function') return null;
        const attempts = [
            { traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true },
            { traceComplex: false, ignoreLocalPlayer: true },
            { channel: 'camera', ignoreSelf: true },
            null,
        ];
        for (const opts of attempts) {
            try {
                const hit = opts ? World.lineTrace(start, end, opts) : World.lineTrace(start, end);
                if (!hit || hit.hit === false) continue;
                const pt = hit.impactPoint || hit.location || hit.position || hit.hitPoint || null;
                if (pt && Number.isFinite(Number(pt.z))) {
                    return {
                        x: round2(pt.x),
                        y: round2(pt.y),
                        z: round2(pt.z),
                        actorName: String(hit.actor?.name || hit.actorName || ''),
                    };
                }
            } catch (_) {}
        }
        return null;
    }

    function isCanopyOrPropActor(actorName = '') {
        if (!actorName) return false;
        return /(tree|foliage|branch|leaf|leaves|bush|canopy|hedge|shrub|pine|oak|vine|ivy)/i.test(String(actorName));
    }

    /**
     * Executa raycast a partir do centro da mira usando Camera.screenToRay + World.lineTrace.
     * @param {number} [rangeCm=25000]
     */
    function sampleAimWorldPoint(rangeCm = 25000) {
        const maxDist = Math.max(500, Math.min(80000, Number(rangeCm) || 25000));
        let start = null;
        let dir = null;

        try {
            if (typeof Camera !== 'undefined' && typeof Camera.screenToRay === 'function') {
                const ray = Camera.screenToRay({ x: 0.5, y: 0.5 }) || Camera.screenToRay(0.5, 0.5);
                if (ray?.origin && ray?.direction) {
                    start = ray.origin;
                    dir = ray.direction;
                } else if (ray?.start && ray?.end) {
                    start = ray.start;
                    const dx = ray.end.x - ray.start.x;
                    const dy = ray.end.y - ray.start.y;
                    const dz = ray.end.z - ray.start.z;
                    const len = Math.hypot(dx, dy, dz) || 1;
                    dir = { x: dx / len, y: dy / len, z: dz / len };
                }
            }
        } catch (_) {}

        if (!start || !dir) {
            const cam = getCurrentCameraPose();
            if (!cam?.position || !cam?.rotation) return null;
            const pitch = (Number(cam.rotation.pitch) || 0) * DEG_TO_RAD;
            const yaw = (Number(cam.rotation.yaw) || 0) * DEG_TO_RAD;
            const cp = Math.cos(pitch);
            start = cam.position;
            dir = { x: cp * Math.cos(yaw), y: cp * Math.sin(yaw), z: Math.sin(pitch) };
        }

        const end = {
            x: Number(start.x) + (Number(dir.x) * maxDist),
            y: Number(start.y) + (Number(dir.y) * maxDist),
            z: Number(start.z) + (Number(dir.z) * maxDist),
        };

        const hit = runSingleLineTrace(start, end);
        if (hit) {
            return { x: hit.x, y: hit.y, z: hit.z, hit: true };
        }

        try {
            const lp = typeof LocalPlayer !== 'undefined' ? LocalPlayer.getPosition?.() : null;
            if (lp) {
                return { x: round2(lp.x), y: round2(lp.y), z: round2(lp.z), hit: false };
            }
        } catch (_) {}

        return null;
    }

    /**
     * Calcula a altura exata do solo abaixo de (x, y) via World.lineTrace,
     * atravessando até 3 camadas de folhagem/árvore para sempre ancorar no terreno real.
     */
    function traceGroundZAt(x, y, startZ = 15000, endZ = -25000) {
        const px = Number(x);
        const py = Number(y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) return null;

        let curStart = Number.isFinite(Number(startZ)) ? Number(startZ) : 15000;
        const limitEnd = Number.isFinite(Number(endZ)) ? Number(endZ) : (curStart - 35000);

        for (let step = 0; step < 4; step += 1) {
            if (curStart <= limitEnd + 10) break;
            const hit = runSingleLineTrace(
                { x: px, y: py, z: curStart },
                { x: px, y: py, z: limitEnd },
            );
            if (!hit) break;
            if (isCanopyOrPropActor(hit.actorName) && hit.z - 180 > limitEnd) {
                curStart = hit.z - 180;
                continue;
            }
            return round2(hit.z);
        }

        return null;
    }

    function readCurrentFloorId(z) {
        try {
            if (typeof Minimap !== 'undefined' && typeof Minimap.floorAt === 'function') {
                const floor = Minimap.floorAt(Number(z) || 0);
                return Number.isFinite(Number(floor)) ? Math.trunc(Number(floor)) : null;
            }
        } catch (_) {}
        return null;
    }

    function getBoxWorldCorners(center, length, width, headingDeg = 0) {
        const cx = Number(center?.x) || 0;
        const cy = Number(center?.y) || 0;
        const hl = Math.max(10, Number(length) || 200) * 0.5;
        const hw = Math.max(10, Number(width) || 200) * 0.5;
        const rad = (Number(headingDeg) || 0) * DEG_TO_RAD;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        return [
            { lx: -hl, ly: -hw },
            { lx: hl, ly: -hw },
            { lx: hl, ly: hw },
            { lx: -hl, ly: hw },
        ].map(({ lx, ly }) => ({
            x: round2(cx + (lx * cos) - (ly * sin)),
            y: round2(cy + (lx * sin) + (ly * cos)),
        }));
    }

    function buildOffscreenIndicator(pt, basis) {
        if (!basis || !pt) return null;
        const camSpace = toCameraSpace(pt, basis);
        const len = Math.hypot(camSpace.right, camSpace.up) || 1;
        const nx = camSpace.right / len;
        const ny = -camSpace.up / len;
        const pad = 0.04;
        const cx = 0.5;
        const cy = 0.5;
        const sx = Math.abs(nx) < 0.0001 ? Infinity : ((nx > 0 ? (1 - pad - cx) : (pad - cx)) / nx);
        const sy = Math.abs(ny) < 0.0001 ? Infinity : ((ny > 0 ? (1 - pad - cy) : (pad - cy)) / ny);
        const scale = Math.min(Math.abs(sx), Math.abs(sy));
        return {
            x: Math.max(pad, Math.min(1 - pad, cx + (nx * scale))),
            y: Math.max(pad, Math.min(1 - pad, cy + (ny * scale))),
            normalized: true,
        };
    }

    /**
     * Constrói o frame projetado em 2D para o <canvas> do overlay sem sobrecarregar o CEF.
     */
    function buildProjectedDebugFrame(zone, aimPoint = null, camOverride = null, proceduralNodes = []) {
        const nodesList = Array.isArray(proceduralNodes) ? proceduralNodes : [];
        const hasZone = Boolean(zone && typeof zone === 'object');
        if (!hasZone && nodesList.length === 0) {
            return { active: false, edges: [], vertices: [], nodes: [], aim: null, centroid: null };
        }

        const cam = camOverride || getCurrentCameraPose();
        const basis = buildCameraBasis(cam);
        const edges = [];
        const vertices = [];
        const projectedNodes = [];

        let count = 0;
        let distanceMeters = null;
        let heightMismatch = false;

        if (hasZone) {
            const type = String(zone.type || 'poly').toLowerCase();
            const rawMinZ = Number(zone.minZ);
            const rawMaxZ = Number(zone.maxZ);
            const fallbackBaseZ = Number.isFinite(Number(aimPoint?.z))
                ? Number(aimPoint.z)
                : (Number.isFinite(Number(zone.center?.z)) ? Number(zone.center.z) : (Number(cam?.position?.z) || 0) - 160);
            const floorZ = Number.isFinite(rawMinZ) && Math.abs(rawMinZ) <= 900000 ? rawMinZ : fallbackBaseZ - 200;
            const ceilZ = Number.isFinite(rawMaxZ) && Math.abs(rawMaxZ) <= 900000 ? Math.max(floorZ + 40, rawMaxZ) : floorZ + 900;

            let basePoints = [];
            if (type === 'poly' && Array.isArray(zone.points)) {
                basePoints = zone.points;
            } else if (type === 'box' && zone.center) {
                basePoints = getBoxWorldCorners(zone.center, zone.length, zone.width, zone.heading);
            } else if (type === 'sphere' && zone.center) {
                const r = Math.max(20, Number(zone.radius) || 250);
                const segments = 16;
                for (let i = 0; i < segments; i += 1) {
                    const a = (i / segments) * Math.PI * 2;
                    basePoints.push({
                        x: Number(zone.center.x) + (Math.cos(a) * r),
                        y: Number(zone.center.y) + (Math.sin(a) * r),
                    });
                }
            }

            count = basePoints.length;

            if (basis && count > 0) {
                for (let i = 0; i < count; i += 1) {
                    const p = basePoints[i];
                    const bProj = projectWorldToScreen({ x: p.x, y: p.y, z: floorZ }, { camera: cam, basis });
                    if (bProj && bProj.onScreen && type === 'poly') {
                        vertices.push({ index: i + 1, x: bProj.x, y: bProj.y, normalized: bProj.normalized });
                    }
                }

                const pushEdge = (kind, pA, pB) => {
                    const clipped = clipSegmentToNearPlane(pA, pB, basis, 14);
                    if (clipped) {
                        edges.push({ kind, a: clipped.a, b: clipped.b });
                    }
                };

                for (let i = 0; i < count; i += 1) {
                    const cur = basePoints[i];
                    const nextPt = basePoints[(i + 1) % count];
                    if (count > 2 || i === 0) {
                        pushEdge('bottom', { x: cur.x, y: cur.y, z: floorZ }, { x: nextPt.x, y: nextPt.y, z: floorZ });
                        pushEdge('top', { x: cur.x, y: cur.y, z: ceilZ }, { x: nextPt.x, y: nextPt.y, z: ceilZ });
                    }
                    if (type !== 'sphere' || i % 4 === 0) {
                        pushEdge('vertical', { x: cur.x, y: cur.y, z: floorZ }, { x: cur.x, y: cur.y, z: ceilZ });
                    }
                }

                const camZ = Number(basis.position.z);
                const zOutOfView = Number.isFinite(camZ) && (camZ < floorZ - 2500 || camZ > ceilZ + 2500);
                if (zOutOfView && count >= 2) {
                    const guideZ = camZ - 160;
                    for (let i = 0; i < count; i += 1) {
                        const cur = basePoints[i];
                        const nextPt = basePoints[(i + 1) % count];
                        if (count > 2 || i === 0) {
                            pushEdge('guide', { x: cur.x, y: cur.y, z: guideZ }, { x: nextPt.x, y: nextPt.y, z: guideZ });
                        }
                        if (type !== 'sphere' || i % 4 === 0) {
                            const gxProj = projectWorldToScreen({ x: cur.x, y: cur.y, z: guideZ }, { camera: cam, basis });
                            if (gxProj && gxProj.onScreen && type === 'poly' && !vertices.some((v) => v.index === i + 1)) {
                                vertices.push({ index: i + 1, x: gxProj.x, y: gxProj.y, normalized: gxProj.normalized });
                            }
                        }
                    }
                }

                let sx = 0;
                let sy = 0;
                for (const p of basePoints) {
                    sx += Number(p.x) || 0;
                    sy += Number(p.y) || 0;
                }
                const cx = sx / count;
                const cy = sy / count;
                distanceMeters = Math.round(Math.hypot(cx - basis.position.x, cy - basis.position.y) / 100);
                heightMismatch = basis.position.z < floorZ - 2500 || basis.position.z > ceilZ + 2500;
            }
        }

        if (basis && nodesList.length > 0) {
            const nearbyNodes = [];
            for (const n of nodesList) {
                const pos = n?.position;
                if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) continue;
                const distM = Math.round(Math.hypot(
                    Number(pos.x) - basis.position.x,
                    Number(pos.y) - basis.position.y,
                    (Number(pos.z) || 0) - basis.position.z,
                ) / 100);
                if (distM <= 450) {
                    nearbyNodes.push({ n, distM });
                }
            }
            nearbyNodes.sort((a, b) => a.distM - b.distM);

            for (const { n, distM } of nearbyNodes.slice(0, 30)) {
                const pos = n.position;
                const baseWorld = { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) || 0 };
                const topWorld = { x: baseWorld.x, y: baseWorld.y, z: baseWorld.z + (n.kind === 'mob' ? 190 : 140) };
                const baseProj = projectWorldToScreen(baseWorld, { camera: cam, basis });
                const topProj = projectWorldToScreen(topWorld, { camera: cam, basis });

                const sublabel = n.kind === 'mob'
                    ? `Nv.${n.level || 1} • ${n.archetypeId || ''} • ${distM}m`
                    : `${n.itemId || n.poolId || 'node'} (${n.hitsRemaining ?? 1}/${n.hitsRequired ?? 1}) • ${distM}m`;

                if (baseProj && baseProj.onScreen) {
                    projectedNodes.push({
                        kind: n.kind || 'resource',
                        id: n.id,
                        zoneId: n.zoneId,
                        label: n.label || n.id,
                        sublabel,
                        distanceMeters: distM,
                        basePt: baseProj,
                        topPt: (topProj && topProj.onScreen) ? topProj : baseProj,
                        onScreen: true,
                    });
                } else {
                    const edgePt = buildOffscreenIndicator(baseWorld, basis);
                    if (edgePt) {
                        projectedNodes.push({
                            kind: n.kind || 'resource',
                            id: n.id,
                            zoneId: n.zoneId,
                            label: n.label || n.id,
                            sublabel,
                            distanceMeters: distM,
                            basePt: edgePt,
                            topPt: edgePt,
                            onScreen: false,
                        });
                    }
                }
            }
        }

        const aimProj = aimPoint ? projectWorldToScreen(aimPoint, { camera: cam, basis }) : null;

        return {
            active: true,
            hasZone,
            label: hasZone ? (zone.label || zone.zoneId || 'Zona') : 'Nodes Procedurais',
            dangerLevel: zone?.banner?.dangerLevel || 'safe',
            vertexCount: count,
            distanceMeters,
            heightMismatch,
            edges,
            vertices,
            nodes: projectedNodes,
            totalNodes: nodesList.length,
            aim: aimProj ? { ...aimProj, world: aimPoint } : null,
        };
    }

    const api = Object.freeze({
        projectWorldToScreen,
        sampleAimWorldPoint,
        traceGroundZAt,
        readCurrentFloorId,
        buildProjectedDebugFrame,
    });

    global.__viccsZonesDebug = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);

