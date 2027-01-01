// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Grid Math & Isometric Camera Kinematics
// Arquivo: shared/grid-math.js
// Descrição: Matemática pura (CommonJS + globalThis) para snap-to-grid,
//            bounds da moradia, câmera isométrica estilo The Sims 3,
//            pilha undo/redo, validação de colocação e duplicação.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const DEFAULT_GRID_SIZE_CM = 50;
    const ROTATION_STEP_DEG = 15;
    const ELEVATION_STEP_CM = 10;

    const CAMERA_DEFAULTS = Object.freeze({
        pitchDeg: -38,
        minPitchDeg: -72,
        maxPitchDeg: -16,
        yawDeg: 45,
        distanceCm: 760,
        minDistanceCm: 320,
        maxDistanceCm: 1600,
        fov: 55,
        pivotHeightOffsetCm: 80,
    });

    const DEFAULT_BOUNDS = Object.freeze({
        minX: -650,
        maxX: 650,
        minY: -550,
        maxY: 550,
        minZ: -50,
        maxZ: 480,
    });

    const DEFAULT_PLACEMENT_LIMITS = Object.freeze({
        minScale: 0.5,
        maxScale: 2.0,
    });

    const DEG_TO_RAD = Math.PI / 180;

    function toFiniteNumber(value, fallback = 0) {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    }

    function clamp(value, min, max) {
        if (!Number.isFinite(min) || !Number.isFinite(max)) return value;
        const lo = Math.min(min, max);
        const hi = Math.max(min, max);
        return Math.min(hi, Math.max(lo, value));
    }

    function normalizeAngleDeg(angleDeg) {
        let a = toFiniteNumber(angleDeg, 0) % 360;
        if (a < 0) a += 360;
        return a === 0 ? 0 : a;
    }

    function normalizeBounds(bounds) {
        const b = bounds && typeof bounds === 'object' ? bounds : DEFAULT_BOUNDS;
        const minX = toFiniteNumber(b.minX, DEFAULT_BOUNDS.minX);
        const maxX = toFiniteNumber(b.maxX, DEFAULT_BOUNDS.maxX);
        const minY = toFiniteNumber(b.minY, DEFAULT_BOUNDS.minY);
        const maxY = toFiniteNumber(b.maxY, DEFAULT_BOUNDS.maxY);
        const minZ = toFiniteNumber(b.minZ, DEFAULT_BOUNDS.minZ);
        const maxZ = toFiniteNumber(b.maxZ, DEFAULT_BOUNDS.maxZ);
        return {
            minX: Math.min(minX, maxX),
            maxX: Math.max(minX, maxX),
            minY: Math.min(minY, maxY),
            maxY: Math.max(minY, maxY),
            minZ: Math.min(minZ, maxZ),
            maxZ: Math.max(minZ, maxZ),
        };
    }

    function roundTo(value, decimals = 3) {
        const factor = Math.pow(10, decimals);
        const rounded = Math.round(toFiniteNumber(value, 0) * factor) / factor;
        return Object.is(rounded, -0) ? 0 : rounded;
    }

    function snapScalar(value, step) {
        const n = toFiniteNumber(value, 0);
        const s = toFiniteNumber(step, DEFAULT_GRID_SIZE_CM);
        if (s <= 0) return roundTo(n);
        return roundTo(Math.round(n / s) * s);
    }

    /**
     * Arredonda X/Y para a grade (mantém Z preservado ou arredonda se desejado via opção).
     */
    function snapToGrid(pos, gridSizeCm = DEFAULT_GRID_SIZE_CM, enabled = true) {
        const src = pos && typeof pos === 'object' ? pos : {};
        const x = toFiniteNumber(src.x, 0);
        const y = toFiniteNumber(src.y, 0);
        const z = toFiniteNumber(src.z, 0);
        const step = toFiniteNumber(gridSizeCm, DEFAULT_GRID_SIZE_CM);

        if (!enabled || step <= 0) {
            return { x: roundTo(x), y: roundTo(y), z: roundTo(z) };
        }
        return {
            x: snapScalar(x, step),
            y: snapScalar(y, step),
            z: roundTo(z),
        };
    }

    /**
     * Arredonda rotação (yaw) ao passo angular (padrão 15°).
     */
    function snapRotation(yawDeg, stepDeg = ROTATION_STEP_DEG, enabled = true) {
        const raw = normalizeAngleDeg(yawDeg);
        const step = toFiniteNumber(stepDeg, ROTATION_STEP_DEG);
        if (!enabled || step <= 0) return roundTo(raw);
        return normalizeAngleDeg(Math.round(raw / step) * step);
    }

    /**
     * Arredonda elevação Z ao passo vertical (padrão 10 cm).
     */
    function snapElevation(z, stepCm = ELEVATION_STEP_CM, enabled = true) {
        const n = toFiniteNumber(z, 0);
        const step = toFiniteNumber(stepCm, ELEVATION_STEP_CM);
        if (!enabled || step <= 0) return roundTo(n);
        return snapScalar(n, step);
    }

    function clampElevation(z, bounds) {
        const b = normalizeBounds(bounds);
        return roundTo(clamp(toFiniteNumber(z, 0), b.minZ, b.maxZ));
    }

    function clampToHouseBounds(pos, bounds) {
        const src = pos && typeof pos === 'object' ? pos : {};
        const b = normalizeBounds(bounds);
        return {
            x: roundTo(clamp(toFiniteNumber(src.x, 0), b.minX, b.maxX)),
            y: roundTo(clamp(toFiniteNumber(src.y, 0), b.minY, b.maxY)),
            z: clampElevation(src.z, b),
        };
    }

    /**
     * Calcula a pose orbital da câmera isométrica estilo The Sims 3.
     * - pitch padrão: -38° (negativo olhando para baixo)
     * - yaw orbital: 0..360°
     * - distanceCm: 320..1600 cm
     * - pivot é limitado suavemente aos bounds da moradia
     */
    function computeIsometricCameraPose(options = {}) {
        const opts = options && typeof options === 'object' ? options : {};
        const b = normalizeBounds(opts.bounds);
        const rawPivot = opts.pivot && typeof opts.pivot === 'object' ? opts.pivot : {};

        const pivot = {
            x: roundTo(clamp(toFiniteNumber(rawPivot.x, 0), b.minX, b.maxX)),
            y: roundTo(clamp(toFiniteNumber(rawPivot.y, 0), b.minY, b.maxY)),
            z: roundTo(clamp(toFiniteNumber(rawPivot.z, CAMERA_DEFAULTS.pivotHeightOffsetCm), b.minZ, b.maxZ)),
        };

        const yawDeg = normalizeAngleDeg(
            opts.yawDeg !== undefined ? opts.yawDeg : CAMERA_DEFAULTS.yawDeg
        );
        const pitchDeg = roundTo(clamp(
            opts.pitchDeg !== undefined ? toFiniteNumber(opts.pitchDeg, CAMERA_DEFAULTS.pitchDeg) : CAMERA_DEFAULTS.pitchDeg,
            CAMERA_DEFAULTS.minPitchDeg,
            CAMERA_DEFAULTS.maxPitchDeg
        ));
        const distanceCm = roundTo(clamp(
            opts.distanceCm !== undefined ? toFiniteNumber(opts.distanceCm, CAMERA_DEFAULTS.distanceCm) : CAMERA_DEFAULTS.distanceCm,
            CAMERA_DEFAULTS.minDistanceCm,
            CAMERA_DEFAULTS.maxDistanceCm
        ));
        const fov = roundTo(clamp(
            opts.fov !== undefined ? toFiniteNumber(opts.fov, CAMERA_DEFAULTS.fov) : CAMERA_DEFAULTS.fov,
            35,
            85
        ));

        // Em Unreal: forward(yaw, pitch) = (cos(p)*cos(y), cos(p)*sin(y), sin(p))
        // Câmera posicionada em pivot - forward * distanceCm
        const yawRad = yawDeg * DEG_TO_RAD;
        const pitchRad = pitchDeg * DEG_TO_RAD;
        const cosPitch = Math.cos(pitchRad);

        const forward = {
            x: cosPitch * Math.cos(yawRad),
            y: cosPitch * Math.sin(yawRad),
            z: Math.sin(pitchRad),
        };

        const position = {
            x: roundTo(pivot.x - forward.x * distanceCm),
            y: roundTo(pivot.y - forward.y * distanceCm),
            z: roundTo(pivot.z - forward.z * distanceCm),
        };

        const rotation = {
            pitch: pitchDeg,
            yaw: yawDeg,
            roll: 0,
        };

        return {
            position,
            rotation,
            pivot,
            yawDeg,
            pitchDeg,
            distanceCm,
            lens: { fov },
            fov,
        };
    }

    /**
     * Desloca o pivot no plano horizontal (XY) relativo ao yaw atual da câmera.
     * forwardInput: +1 = frente (W), -1 = trás (S)
     * rightInput:   +1 = direita (D), -1 = esquerda (A)
     */
    function panPivotHorizontal(pivot, yawDeg, forwardInput, rightInput, speedCm, bounds) {
        const b = normalizeBounds(bounds);
        const src = pivot && typeof pivot === 'object' ? pivot : {};
        const fwd = toFiniteNumber(forwardInput, 0);
        const right = toFiniteNumber(rightInput, 0);
        const speed = Math.max(0, toFiniteNumber(speedCm, 0));

        if ((fwd === 0 && right === 0) || speed === 0) {
            return clampToHouseBounds(src, b);
        }

        const yawRad = normalizeAngleDeg(yawDeg) * DEG_TO_RAD;
        const fwdX = Math.cos(yawRad);
        const fwdY = Math.sin(yawRad);
        // Right em coords Unreal (X frente, Y direita, Z cima)
        const rightX = -Math.sin(yawRad);
        const rightY = Math.cos(yawRad);

        let dirX = fwdX * fwd + rightX * right;
        let dirY = fwdY * fwd + rightY * right;
        const len = Math.hypot(dirX, dirY);
        if (len > 1e-6) {
            dirX /= len;
            dirY /= len;
        }

        return clampToHouseBounds({
            x: toFiniteNumber(src.x, 0) + dirX * speed,
            y: toFiniteNumber(src.y, 0) + dirY * speed,
            z: toFiniteNumber(src.z, 0),
        }, b);
    }

    /**
     * Pilha imutável de desfazer/refazer com profundidade máxima limitada.
     */
    function createUndoRedoStack(maxDepth = 50) {
        const limit = Math.max(1, Math.floor(toFiniteNumber(maxDepth, 50)));
        let undoStack = [];
        let redoStack = [];

        function cloneEntry(entry) {
            if (entry === null || entry === undefined || typeof entry !== 'object') return entry;
            try {
                return JSON.parse(JSON.stringify(entry));
            } catch (_) {
                return Object.assign({}, entry);
            }
        }

        return {
            push(entry) {
                undoStack.push(cloneEntry(entry));
                if (undoStack.length > limit) {
                    undoStack.splice(0, undoStack.length - limit);
                }
                redoStack = [];
                return undoStack.length;
            },
            undo() {
                if (undoStack.length === 0) return null;
                const entry = undoStack.pop();
                redoStack.push(cloneEntry(entry));
                return cloneEntry(entry);
            },
            redo() {
                if (redoStack.length === 0) return null;
                const entry = redoStack.pop();
                undoStack.push(cloneEntry(entry));
                return cloneEntry(entry);
            },
            canUndo() {
                return undoStack.length > 0;
            },
            canRedo() {
                return redoStack.length > 0;
            },
            clear() {
                undoStack = [];
                redoStack = [];
            },
            snapshot() {
                return {
                    maxDepth: limit,
                    undoCount: undoStack.length,
                    redoCount: redoStack.length,
                    undo: undoStack.map(cloneEntry),
                    redo: redoStack.map(cloneEntry),
                };
            },
        };
    }

    /**
     * Valida dados de colocação/edição de mobília contra os limites da moradia.
     */
    function validatePlacementInput(input, bounds, options = {}) {
        const errors = [];
        const data = input && typeof input === 'object' ? input : null;
        const b = normalizeBounds(bounds);
        const minScale = toFiniteNumber(options.minScale, DEFAULT_PLACEMENT_LIMITS.minScale);
        const maxScale = toFiniteNumber(options.maxScale, DEFAULT_PLACEMENT_LIMITS.maxScale);

        if (!data) {
            return { ok: false, errors: ['Entrada de colocação inválida.'], normalized: null };
        }

        const propId = typeof data.propId === 'string' ? data.propId.trim() : '';
        if (!propId) {
            errors.push('propId é obrigatório.');
        }

        const pos = data.position;
        if (!pos || typeof pos !== 'object') {
            errors.push('position é obrigatório.');
        }
        const px = Number(pos?.x);
        const py = Number(pos?.y);
        const pz = Number(pos?.z);
        if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
            errors.push('position deve conter coordenadas x, y e z numéricas.');
        } else {
            if (px < b.minX || px > b.maxX) {
                errors.push(`Posição X (${px}) fora dos limites da moradia [${b.minX}, ${b.maxX}].`);
            }
            if (py < b.minY || py > b.maxY) {
                errors.push(`Posição Y (${py}) fora dos limites da moradia [${b.minY}, ${b.maxY}].`);
            }
            if (pz < b.minZ || pz > b.maxZ) {
                errors.push(`Elevação Z (${pz}) fora dos limites da moradia [${b.minZ}, ${b.maxZ}].`);
            }
        }

        let rot = { pitch: 0, yaw: 0, roll: 0 };
        if (data.rotation !== undefined && data.rotation !== null) {
            if (typeof data.rotation === 'number') {
                if (!Number.isFinite(data.rotation)) {
                    errors.push('rotation numérica inválida.');
                } else {
                    rot.yaw = normalizeAngleDeg(data.rotation);
                }
            } else if (typeof data.rotation === 'object') {
                const pitch = Number(data.rotation.pitch ?? 0);
                const yaw = Number(data.rotation.yaw ?? 0);
                const roll = Number(data.rotation.roll ?? 0);
                if (!Number.isFinite(pitch) || !Number.isFinite(yaw) || !Number.isFinite(roll)) {
                    errors.push('rotation deve conter pitch, yaw e roll numéricos.');
                } else {
                    rot = {
                        pitch: roundTo(clamp(pitch, -89, 89)),
                        yaw: normalizeAngleDeg(yaw),
                        roll: roundTo(clamp(roll, -89, 89)),
                    };
                }
            } else {
                errors.push('rotation inválida.');
            }
        }

        const scaleRaw = data.scale === undefined || data.scale === null ? 1 : Number(data.scale);
        if (!Number.isFinite(scaleRaw)) {
            errors.push('scale deve ser um número válido.');
        } else if (scaleRaw < minScale || scaleRaw > maxScale) {
            errors.push(`scale (${scaleRaw}) fora do intervalo permitido [${minScale}, ${maxScale}].`);
        }

        const ok = errors.length === 0;
        return {
            ok,
            errors,
            normalized: ok ? {
                propId,
                position: { x: roundTo(px), y: roundTo(py), z: roundTo(pz) },
                rotation: rot,
                scale: roundTo(scaleRaw),
            } : null,
        };
    }

    /**
     * Gera a transformação de cópia deslocada na grade para evitar sobreposição.
     */
    function buildCopyTransform(srcItem, gridSizeCm = DEFAULT_GRID_SIZE_CM, bounds = null) {
        const src = srcItem && typeof srcItem === 'object' ? srcItem : {};
        const step = Math.max(10, toFiniteNumber(gridSizeCm, DEFAULT_GRID_SIZE_CM));
        const pos = src.position && typeof src.position === 'object' ? src.position : {};
        const rotSrc = src.rotation;

        const baseX = toFiniteNumber(pos.x, 0);
        const baseY = toFiniteNumber(pos.y, 0);
        const baseZ = toFiniteNumber(pos.z, 0);

        let nextPos = {
            x: roundTo(baseX + step),
            y: roundTo(baseY + step),
            z: roundTo(baseZ),
        };

        if (bounds && typeof bounds === 'object') {
            const b = normalizeBounds(bounds);
            if (nextPos.x > b.maxX) nextPos.x = roundTo(clamp(baseX - step, b.minX, b.maxX));
            if (nextPos.y > b.maxY) nextPos.y = roundTo(clamp(baseY - step, b.minY, b.maxY));
            nextPos = clampToHouseBounds(nextPos, b);
        }

        let rotation;
        if (typeof rotSrc === 'number') {
            rotation = { pitch: 0, yaw: normalizeAngleDeg(rotSrc), roll: 0 };
        } else if (rotSrc && typeof rotSrc === 'object') {
            rotation = {
                pitch: roundTo(toFiniteNumber(rotSrc.pitch, 0)),
                yaw: normalizeAngleDeg(rotSrc.yaw),
                roll: roundTo(toFiniteNumber(rotSrc.roll, 0)),
            };
        } else {
            rotation = { pitch: 0, yaw: 0, roll: 0 };
        }

        const scale = roundTo(clamp(toFiniteNumber(src.scale, 1), DEFAULT_PLACEMENT_LIMITS.minScale, DEFAULT_PLACEMENT_LIMITS.maxScale));

        return {
            propId: typeof src.propId === 'string' ? src.propId : null,
            position: nextPos,
            rotation,
            scale,
        };
    }

    const api = Object.freeze({
        DEFAULT_GRID_SIZE_CM,
        ROTATION_STEP_DEG,
        ELEVATION_STEP_CM,
        CAMERA_DEFAULTS,
        DEFAULT_BOUNDS,
        DEFAULT_PLACEMENT_LIMITS,
        normalizeAngleDeg,
        normalizeBounds,
        snapToGrid,
        snapRotation,
        snapElevation,
        clampElevation,
        clampToHouseBounds,
        computeIsometricCameraPose,
        panPivotHorizontal,
        createUndoRedoStack,
        validatePlacementInput,
        buildCopyTransform,
    });

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global && typeof global === 'object') {
        global.ViccsHousingGridMath = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
