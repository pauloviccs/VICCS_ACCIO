// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Pure 3D Gizmo Math
// Arquivo: shared/gizmo-math.js
// Descrição: Projeção câmera-espaço, eixos locais/globais, hit-test
//            2D, arrasto raio×eixo/plano, rotação e snap sem DOM/UE.
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root, factory) {
    const mod = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = mod;
    }
    root.ViccsBuilderGizmoMath = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const DEG2RAD = Math.PI / 180;
    const RAD2DEG = 180 / Math.PI;
    const NEAR_PLANE = 10;

    function dot(a, b) {
        return a.x * b.x + a.y * b.y + a.z * b.z;
    }

    function cross(a, b) {
        return {
            x: a.y * b.z - a.z * b.y,
            y: a.z * b.x - a.x * b.z,
            z: a.x * b.y - a.y * b.x,
        };
    }

    function length(v) {
        return Math.hypot(v.x, v.y, v.z);
    }

    function normalize(v, fallback = { x: 1, y: 0, z: 0 }) {
        const len = length(v);
        if (!Number.isFinite(len) || len < 1e-8) return { ...fallback };
        return { x: v.x / len, y: v.y / len, z: v.z / len };
    }

    function add(a, b) {
        return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
    }

    function sub(a, b) {
        return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
    }

    function scale(v, s) {
        return { x: v.x * s, y: v.y * s, z: v.z * s };
    }

    /**
     * Constrói base ortonormal Unreal (Z-up, +X frente, +Y direita) para câmera.
     * @param {object} cam - { pitch, yaw, roll, fov }
     * @returns {object} { forward, right, up }
     */
    function buildCameraBasis(cam) {
        const pitch = Number(cam?.pitch || 0) * DEG2RAD;
        const yaw = Number(cam?.yaw || 0) * DEG2RAD;
        const roll = Number(cam?.roll || 0) * DEG2RAD;

        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);

        const forward = normalize({
            x: cp * cy,
            y: cp * sy,
            z: sp,
        });

        let right = normalize({ x: -sy, y: cy, z: 0 }, { x: 0, y: 1, z: 0 });
        let up = normalize(cross(forward, right), { x: 0, y: 0, z: 1 });

        if (Math.abs(roll) > 1e-4) {
            const cr = Math.cos(roll);
            const sr = Math.sin(roll);
            const rolledRight = add(scale(right, cr), scale(up, sr));
            const rolledUp = sub(scale(up, cr), scale(right, sr));
            right = normalize(rolledRight, right);
            up = normalize(rolledUp, up);
        }

        return { forward, right, up };
    }

    /**
     * Projeta ponto 3D para 2D em pixels de tela usando apenas Camera.capture() (sem Camera.worldToScreen).
     * @param {object} worldPos - { x, y, z }
     * @param {object} cam - { position|x/y/z, pitch, yaw, roll, fov }
     * @param {number} width - Largura viewport (px)
     * @param {number} height - Altura viewport (px)
     * @returns {object} { visible, x, y, depth, behind }
     */
    function projectWorldToScreen(worldPos, cam, width = 1920, height = 1080) {
        const camPos = cam?.position || cam || { x: 0, y: 0, z: 0 };
        const w = Math.max(1, Number(width) || 1920);
        const h = Math.max(1, Number(height) || 1080);
        const basis = buildCameraBasis(cam);

        const dx = Number(worldPos?.x || 0) - Number(camPos.x || 0);
        const dy = Number(worldPos?.y || 0) - Number(camPos.y || 0);
        const dz = Number(worldPos?.z || 0) - Number(camPos.z || 0);

        const depth = dx * basis.forward.x + dy * basis.forward.y + dz * basis.forward.z;
        if (!Number.isFinite(depth) || depth <= NEAR_PLANE) {
            return { visible: false, behind: true, x: 0, y: 0, depth: Number.isFinite(depth) ? depth : 0 };
        }

        const rx = dx * basis.right.x + dy * basis.right.y + dz * basis.right.z;
        const uz = dx * basis.up.x + dy * basis.up.y + dz * basis.up.z;

        const fovDeg = Math.max(30, Math.min(140, Number(cam?.fov) || 75));
        const halfTan = Math.tan((fovDeg * 0.5) * DEG2RAD);
        const aspect = w / h;

        const ndcX = rx / (depth * halfTan);
        const ndcY = (uz * aspect) / (depth * halfTan);

        const x = (ndcX * 0.5 + 0.5) * w;
        const y = (0.5 - ndcY * 0.5) * h;

        return {
            visible: Number.isFinite(x) && Number.isFinite(y) && x >= -400 && x <= w + 400 && y >= -400 && y <= h + 400,
            behind: false,
            x,
            y,
            depth,
        };
    }

    /**
     * Gera raio 3D a partir de coordenada normalizada (0..1) quando Camera.screenToRay não está disponível.
     * @param {number} normX
     * @param {number} normY
     * @param {object} cam
     * @param {number} width
     * @param {number} height
     * @returns {object} { origin, direction }
     */
    function screenNormalizedToRay(normX, normY, cam, width = 1920, height = 1080) {
        const camPos = cam?.position || cam || { x: 0, y: 0, z: 0 };
        const w = Math.max(1, Number(width) || 1920);
        const h = Math.max(1, Number(height) || 1080);
        const basis = buildCameraBasis(cam);

        const ndcX = (Number(normX) - 0.5) * 2;
        const ndcY = (0.5 - Number(normY)) * 2;

        const fovDeg = Math.max(30, Math.min(140, Number(cam?.fov) || 75));
        const halfTan = Math.tan((fovDeg * 0.5) * DEG2RAD);
        const aspect = w / h;

        const dir = normalize(
            add(
                basis.forward,
                add(scale(basis.right, ndcX * halfTan), scale(basis.up, (ndcY * halfTan) / aspect)),
            ),
            basis.forward,
        );

        return {
            origin: { x: Number(camPos.x || 0), y: Number(camPos.y || 0), z: Number(camPos.z || 0) },
            direction: dir,
        };
    }

    /**
     * Calcula os 3 eixos locais unitários de uma rotação Euler (degrees).
     * @param {object} rot - { pitch, yaw, roll }
     * @returns {object} { xAxis, yAxis, zAxis }
     */
    function localAxesFromRotation(rot = {}) {
        const basis = buildCameraBasis({
            pitch: Number(rot.pitch || 0),
            yaw: Number(rot.yaw || 0),
            roll: Number(rot.roll || 0),
        });
        return {
            xAxis: basis.forward,
            yAxis: basis.right,
            zAxis: basis.up,
        };
    }

    function axesForSpace(space, rot) {
        if (space === 'local') {
            return localAxesFromRotation(rot);
        }
        return {
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 0, y: 1, z: 0 },
            zAxis: { x: 0, y: 0, z: 1 },
        };
    }

    /**
     * Tamanho de eixo em cm para manter aparência visual constante na tela.
     * @param {number} depthCm
     * @param {number} fovDeg
     * @param {number} widthPx
     * @param {number} desiredPx
     * @returns {number} Comprimento em cm
     */
    function computeGizmoWorldLength(depthCm, fovDeg = 75, widthPx = 1920, desiredPx = 76) {
        const d = Math.max(80, Number(depthCm) || 300);
        const halfTan = Math.tan((Math.max(30, Math.min(140, fovDeg)) * 0.5) * DEG2RAD);
        const pxRatio = Math.max(24, Number(desiredPx) || 76) / Math.max(320, Number(widthPx) || 1920);
        return Math.max(25, Math.min(1500, d * halfTan * 2 * pxRatio));
    }

    /**
     * Distância 2D mínima de um ponto até o segmento AB.
     */
    function distance2DToSegment(px, py, ax, ay, bx, by) {
        const abx = bx - ax;
        const aby = by - ay;
        const lenSq = abx * abx + aby * aby;
        if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
        const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
        const cx = ax + t * abx;
        const cy = ay + t * aby;
        return Math.hypot(px - cx, py - cy);
    }

    /**
     * Parâmetro t na reta (lineOrigin + t * lineDir) mais próximo do raio do mouse.
     * Retorna null se as retas forem quase paralelas.
     */
    function rayLineClosestParam(rayOrigin, rayDir, lineOrigin, lineDir) {
        const u = normalize(rayDir);
        const v = normalize(lineDir);
        const w0 = sub(rayOrigin, lineOrigin);

        const a = dot(u, u);
        const b = dot(u, v);
        const c = dot(v, v);
        const d = dot(u, w0);
        const e = dot(v, w0);
        const denom = a * c - b * b;

        if (Math.abs(denom) < 1e-5) {
            return null;
        }
        return (a * e - b * d) / denom;
    }

    /**
     * Interseção de um raio 3D com um plano definido por ponto e normal.
     */
    function rayPlaneIntersection(rayOrigin, rayDir, planeOrigin, planeNormal) {
        const n = normalize(planeNormal);
        const d = normalize(rayDir);
        const denom = dot(n, d);
        if (Math.abs(denom) < 1e-5) {
            return null;
        }
        const t = dot(sub(planeOrigin, rayOrigin), n) / denom;
        if (!Number.isFinite(t) || t < 0) {
            return null;
        }
        return add(rayOrigin, scale(d, t));
    }

    /**
     * Calcula variação angular (em graus) entre dois vetores no plano perpendicular a `axisDir`.
     */
    function signedAngleAroundAxis(vecFrom, vecTo, axisDir) {
        const n = normalize(axisDir);
        const a = normalize(sub(vecFrom, scale(n, dot(vecFrom, n))));
        const b = normalize(sub(vecTo, scale(n, dot(vecTo, n))));
        const cos = Math.max(-1, Math.min(1, dot(a, b)));
        const sin = dot(cross(a, b), n);
        return Math.atan2(sin, cos) * RAD2DEG;
    }

    function snapValue(value, step) {
        const v = Number(value);
        const s = Number(step);
        if (!Number.isFinite(v)) return 0;
        if (!Number.isFinite(s) || s <= 0) return v;
        return Math.round(v / s) * s;
    }

    function normalizeAngle(deg) {
        let a = Number(deg || 0) % 360;
        if (a > 180) a -= 360;
        if (a < -180) a += 360;
        return Math.round(a * 1000) / 1000;
    }

    /**
     * Hit-test 2D das alças projetadas do gizmo.
     * `handles`: lista de { id, kind: 'axis'|'plane'|'ring'|'center', points: [{x,y}, ...] }
     */
    function pickGizmoHandle(mouseX, mouseY, handles, tolerancePx = 12) {
        const tol = Math.max(4, Number(tolerancePx) || 12);
        let bestId = null;
        let bestDist = Infinity;

        for (const h of Array.isArray(handles) ? handles : []) {
            if (!h || !Array.isArray(h.points) || h.points.length === 0) continue;
            let dist = Infinity;
            if (h.points.length === 1) {
                dist = Math.hypot(mouseX - h.points[0].x, mouseY - h.points[0].y);
            } else {
                for (let i = 0; i < h.points.length - 1; i++) {
                    const a = h.points[i];
                    const b = h.points[i + 1];
                    const d = distance2DToSegment(mouseX, mouseY, a.x, a.y, b.x, b.y);
                    if (d < dist) dist = d;
                }
            }
            // Prioridade leve para o centro ou planos quando empata
            const bias = h.kind === 'center' ? -1.5 : h.kind === 'plane' ? -0.5 : 0;
            if (dist <= tol && dist + bias < bestDist) {
                bestDist = dist + bias;
                bestId = h.id;
            }
        }
        return bestId;
    }

    /**
     * Distância mínima 3D entre um raio (origin + t*dir, t >= 0) e um segmento [segA, segB].
     * Retorna { dist, tRay, tSeg, rayPoint, segPoint }.
     */
    function raySegmentClosestDistance(rayOrigin, rayDir, segA, segB) {
        const d1 = normalize(rayDir);
        const d2 = sub(segB, segA);
        const r = sub(rayOrigin, segA);
        const a = dot(d1, d1);
        const e = dot(d2, d2);
        const f = dot(d2, r);
        const c = dot(d1, r);

        let s = 0;
        let t = 0;
        if (e <= 1e-6) {
            s = Math.max(0, -c / Math.max(1e-6, a));
            t = 0;
        } else {
            const b = dot(d1, d2);
            const denom = a * e - b * b;
            s = denom > 1e-6 ? Math.max(0, (b * f - c * e) / denom) : 0;
            t = (b * s + f) / e;
            if (t < 0) {
                t = 0;
                s = Math.max(0, -c / Math.max(1e-6, a));
            } else if (t > 1) {
                t = 1;
                s = Math.max(0, (b - c) / Math.max(1e-6, a));
            }
        }
        const rayPoint = add(rayOrigin, scale(d1, s));
        const segPoint = add(segA, scale(d2, t));
        return {
            dist: length(sub(rayPoint, segPoint)),
            tRay: s,
            tSeg: t,
            rayPoint,
            segPoint,
        };
    }

    /**
     * Calcula os 8 cantos em coordenadas de mundo para uma caixa orientada (OBB).
     * Suporta centro ou origem + offset local, extensão unscaled, rotação Euler e escala.
     * @param {object} originPos - { x, y, z }
     * @param {object} extent - { x, y, z } (meia-extensão em cm)
     * @param {object} rot - { pitch, yaw, roll }
     * @param {object} localOffset - { x, y, z } do centro local relativo ao pivô
     * @param {object|number} scl - escala { x, y, z } ou escalar
     * @returns {object} { center, corners }
     */
    function computeBoxCorners(originPos, extent = { x: 40, y: 40, z: 40 }, rot = {}, localOffset = { x: 0, y: 0, z: 0 }, scl = { x: 1, y: 1, z: 1 }) {
        const p = originPos || { x: 0, y: 0, z: 0 };
        const ex = Math.max(8, Math.abs(Number(extent?.x ?? 40)) || 40);
        const ey = Math.max(8, Math.abs(Number(extent?.y ?? 40)) || 40);
        const ez = Math.max(8, Math.abs(Number(extent?.z ?? 40)) || 40);
        const sx = typeof scl === 'number' ? Math.max(0.05, Math.abs(scl)) : Math.max(0.05, Math.abs(Number(scl?.x ?? 1)) || 1);
        const sy = typeof scl === 'number' ? Math.max(0.05, Math.abs(scl)) : Math.max(0.05, Math.abs(Number(scl?.y ?? 1)) || 1);
        const sz = typeof scl === 'number' ? Math.max(0.05, Math.abs(scl)) : Math.max(0.05, Math.abs(Number(scl?.z ?? 1)) || 1);

        const axes = localAxesFromRotation(rot);
        const ox = Number(localOffset?.x || 0) * sx;
        const oy = Number(localOffset?.y || 0) * sy;
        const oz = Number(localOffset?.z || 0) * sz;

        const center = add(
            { x: Number(p.x || 0), y: Number(p.y || 0), z: Number(p.z || 0) },
            add(scale(axes.xAxis, ox), add(scale(axes.yAxis, oy), scale(axes.zAxis, oz))),
        );

        const hx = scale(axes.xAxis, ex * sx);
        const hy = scale(axes.yAxis, ey * sy);
        const hz = scale(axes.zAxis, ez * sz);

        const signs = [
            [-1, -1, -1],
            [1, -1, -1],
            [1, 1, -1],
            [-1, 1, -1],
            [-1, -1, 1],
            [1, -1, 1],
            [1, 1, 1],
            [-1, 1, 1],
        ];
        const corners = signs.map(([ix, iy, iz]) => add(
            center,
            add(scale(hx, ix), add(scale(hy, iy), scale(hz, iz))),
        ));

        return { center, corners, axes };
    }

    /**
     * Ângulo assinado em 2D (graus) em volta da origem de tela para fallback de rotação em ângulo raso.
     */
    function signedAngleScreen2D(originX, originY, fromX, fromY, toX, toY) {
        const ax = fromX - originX;
        const ay = fromY - originY;
        const bx = toX - originX;
        const by = toY - originY;
        const la = Math.hypot(ax, ay);
        const lb = Math.hypot(bx, by);
        if (la < 4 || lb < 4) return 0;
        const dot2 = (ax * bx + ay * by) / (la * lb);
        const cross2 = (ax * by - ay * bx) / (la * lb);
        return Math.atan2(cross2, Math.max(-1, Math.min(1, dot2))) * RAD2DEG;
    }

    return {
        NEAR_PLANE,
        dot,
        cross,
        length,
        normalize,
        add,
        sub,
        scale,
        buildCameraBasis,
        projectWorldToScreen,
        screenNormalizedToRay,
        localAxesFromRotation,
        axesForSpace,
        computeBoxCorners,
        signedAngleScreen2D,
        computeGizmoWorldLength,
        distance2DToSegment,
        rayLineClosestParam,
        raySegmentClosestDistance,
        rayPlaneIntersection,
        signedAngleAroundAxis,
        snapValue,
        normalizeAngle,
        pickGizmoHandle,
    };
});

