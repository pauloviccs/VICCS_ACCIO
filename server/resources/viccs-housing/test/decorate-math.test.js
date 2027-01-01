'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const GridMath = require('../shared/grid-math');
const { createIsometricCameraController } = require('../client/camera');
const { createDecorateModeController } = require('../client/decorate-mode');

const TEST_BOUNDS = {
    minX: -650,
    maxX: 650,
    minY: -550,
    maxY: 550,
    minZ: -50,
    maxZ: 480,
};

test('constantes de grade e passos existem com valores esperados', () => {
    assert.equal(GridMath.DEFAULT_GRID_SIZE_CM, 50);
    assert.equal(GridMath.ROTATION_STEP_DEG, 15);
    assert.equal(GridMath.ELEVATION_STEP_CM, 10);
    assert.equal(globalThis.ViccsHousingGridMath, GridMath);
});

test('snapToGrid arredonda X/Y quando ligado e preserva quando desligado', () => {
    assert.deepEqual(
        GridMath.snapToGrid({ x: 124, y: -76, z: 12.5 }, 50, true),
        { x: 100, y: -100, z: 12.5 }
    );
    assert.deepEqual(
        GridMath.snapToGrid({ x: 126, y: -74, z: 12.5 }, 50, true),
        { x: 150, y: -50, z: 12.5 }
    );
    assert.deepEqual(
        GridMath.snapToGrid({ x: 124, y: -76, z: 12.5 }, 50, false),
        { x: 124, y: -76, z: 12.5 }
    );
});

test('clampToHouseBounds e clampElevation limitam coordenadas aos bounds', () => {
    assert.deepEqual(
        GridMath.clampToHouseBounds({ x: 999, y: -800, z: 900 }, TEST_BOUNDS),
        { x: 650, y: -550, z: 480 }
    );
    assert.equal(GridMath.clampElevation(-200, TEST_BOUNDS), -50);
    assert.equal(GridMath.clampElevation(120, TEST_BOUNDS), 120);
});

test('computeIsometricCameraPose respeita pitch -38°, yaw 0..360° e zoom 320..1600 cm', () => {
    const poseDefault = GridMath.computeIsometricCameraPose({
        pivot: { x: 0, y: 0, z: 80 },
        bounds: TEST_BOUNDS,
    });
    assert.equal(poseDefault.pitchDeg, -38);
    assert.equal(poseDefault.distanceCm, 760);
    assert.ok(poseDefault.position.z > poseDefault.pivot.z, 'Câmera deve ficar acima do pivot');

    const poseClamped = GridMath.computeIsometricCameraPose({
        pivot: { x: 5000, y: -5000, z: 1000 },
        yawDeg: 405,
        pitchDeg: -5,
        distanceCm: 9999,
        bounds: TEST_BOUNDS,
    });
    assert.deepEqual(poseClamped.pivot, { x: 650, y: -550, z: 480 });
    assert.equal(poseClamped.yawDeg, 45);
    assert.equal(poseClamped.pitchDeg, -16);
    assert.equal(poseClamped.distanceCm, 1600);

    const poseMinZoom = GridMath.computeIsometricCameraPose({
        pivot: { x: 0, y: 0, z: 50 },
        distanceCm: 50,
        bounds: TEST_BOUNDS,
    });
    assert.equal(poseMinZoom.distanceCm, 320);
});

test('createUndoRedoStack suporta push, undo, redo, clear e maxDepth', () => {
    const stack = GridMath.createUndoRedoStack(3);
    assert.equal(stack.canUndo(), false);
    assert.equal(stack.canRedo(), false);

    stack.push({ id: 1 });
    stack.push({ id: 2 });
    stack.push({ id: 3 });
    stack.push({ id: 4 }); // descarta id:1

    assert.equal(stack.snapshot().undoCount, 3);
    assert.deepEqual(stack.undo(), { id: 4 });
    assert.equal(stack.canRedo(), true);
    assert.deepEqual(stack.undo(), { id: 3 });
    assert.deepEqual(stack.redo(), { id: 3 });

    stack.push({ id: 5 }); // limpa redo
    assert.equal(stack.canRedo(), false);
    assert.equal(stack.snapshot().undoCount, 3);

    stack.clear();
    assert.equal(stack.canUndo(), false);
    assert.equal(stack.canRedo(), false);
});

test('validatePlacementInput aceita válido e rejeita fora de bounds/escala', () => {
    const ok = GridMath.validatePlacementInput({
        propId: 'bed_canopy_01',
        position: { x: 100, y: 50, z: 0 },
        rotation: { pitch: 0, yaw: 90, roll: 0 },
        scale: 1.2,
    }, TEST_BOUNDS);
    assert.equal(ok.ok, true);
    assert.equal(ok.errors.length, 0);

    const bad = GridMath.validatePlacementInput({
        propId: '',
        position: { x: 9999, y: 0, z: 0 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        scale: 3.5,
    }, TEST_BOUNDS);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.length >= 3);
});

test('buildCopyTransform desloca sem sobrepor e mantém dentro dos bounds', () => {
    const copy = GridMath.buildCopyTransform({
        propId: 'chair_velvet',
        position: { x: 100, y: 100, z: 0 },
        rotation: { pitch: 0, yaw: 30, roll: 0 },
        scale: 1.1,
    }, 50, TEST_BOUNDS);
    assert.deepEqual(copy.position, { x: 150, y: 150, z: 0 });
    assert.equal(copy.rotation.yaw, 30);
    assert.equal(copy.scale, 1.1);

    const edgeCopy = GridMath.buildCopyTransform({
        propId: 'chair_velvet',
        position: { x: 640, y: 540, z: 0 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        scale: 1,
    }, 50, TEST_BOUNDS);
    assert.ok(edgeCopy.position.x <= TEST_BOUNDS.maxX);
    assert.ok(edgeCopy.position.y <= TEST_BOUNDS.maxY);
    assert.notDeepEqual(edgeCopy.position, { x: 640, y: 540, z: 0 });
});

test('camera controller ativa, faz pan/orbit/zoom e libera sempre em stop()', () => {
    const calls = [];
    const camApi = {
        activate: (p) => calls.push(['activate', p]),
        setPose: (p) => calls.push(['setPose', p]),
        restore: () => calls.push(['restore']),
        clearLookAt: () => calls.push(['clearLookAt']),
    };
    const cam = createIsometricCameraController({
        cameraApi: camApi,
        bounds: TEST_BOUNDS,
    });

    cam.start({ pivot: { x: 0, y: 0, z: 80 }, autoTick: false });
    assert.equal(cam.isActive(), true);

    const afterPan = cam.pan(1, 0, 0.5);
    assert.ok(afterPan.pivot.x !== 0 || afterPan.pivot.y !== 0);

    const afterOrbit = cam.orbit(45, -5);
    assert.equal(afterOrbit.yawDeg, 90);
    assert.equal(afterOrbit.pitchDeg, -43);

    const afterZoom = cam.zoom(-2);
    assert.ok(afterZoom.distanceCm < 760);

    cam.stop({ restoreDuration: 0 });
    assert.equal(cam.isActive(), false);
    assert.ok(calls.some((c) => c[0] === 'restore'));
});

test('decorate-mode gerencia preview, commit, undo/redo, duplicate e cleanup em exit()', () => {
    const emitted = [];
    const worldCalls = [];
    const fakeWorld = {
        create: (propId, pos) => {
            worldCalls.push(['create', propId, pos]);
            return 42;
        },
        setTransform: (handle) => worldCalls.push(['setTransform', handle]),
        destroy: (handle) => worldCalls.push(['destroy', handle]),
    };

    const ctrl = createDecorateModeController({
        bounds: TEST_BOUNDS,
        worldObjectApi: fakeWorld,
        emitServer: (ev, payload) => emitted.push([ev, payload]),
    });

    ctrl.enter({
        house: { id: 'h1', tierLabel: 'Casa de Entrada', maxProps: 60, prestigeScore: 420 },
        items: [],
        autoTickCamera: false,
    });
    assert.equal(ctrl.isActive(), true);

    ctrl.beginPlacement('bed_canopy', { position: { x: 12, y: 27, z: 0 } }, { label: 'Cama Dossel' });
    assert.equal(ctrl.getSnapshot().hasPreview, true);
    assert.deepEqual(ctrl.getSnapshot().preview.position, { x: 0, y: 50, z: 0 });

    ctrl.updateTransform({ dx: 100, dy: 50, dyaw: 15 });
    const committed = ctrl.commit();
    assert.equal(committed.ok, true);
    assert.equal(ctrl.getSnapshot().placedCount, 1);
    assert.ok(worldCalls.some((c) => c[0] === 'destroy' && c[1] === 42));

    assert.equal(ctrl.undo(), true);
    assert.equal(ctrl.getSnapshot().placedCount, 0);
    assert.equal(ctrl.redo(), true);
    assert.equal(ctrl.getSnapshot().placedCount, 1);

    ctrl.duplicateSelected();
    assert.equal(ctrl.getSnapshot().hasPreview, true);

    ctrl.exit();
    assert.equal(ctrl.isActive(), false);
    assert.equal(ctrl.getSnapshot().hasPreview, false);
    assert.ok(emitted.some((e) => e[0] === 'housing:decorate:exit'));
});
