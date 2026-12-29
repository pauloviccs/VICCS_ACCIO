// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes de Pirâmide de Tiles & Projeção (Todos Mapas)
// Arquivo: server/resources/viccs-ui/test/worldmap-tiles.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORLDMAP_DIR = path.resolve(__dirname, '..', 'ui', 'worldmap');
const TILES_ROOT = path.resolve(__dirname, '..', 'ui', 'assets', 'maps', 'tiles');
const DEFAULT_CFG = require(path.resolve(__dirname, '..', 'config', 'worldmaps.default.json'));

const Proj = require(path.join(WORLDMAP_DIR, 'projection.js'));
const TileLayer = require(path.join(WORLDMAP_DIR, 'tile-layer.js'));

const EXPECTED_PYRAMIDS = [
    { id: 'overland', width: 6144, height: 9216, maxZoom: 3, totalTiles: 342, lastTile: '3/11_17.webp' },
    { id: 'hogsmeade', width: 4096, height: 6144, maxZoom: 2, totalTiles: 126, lastTile: '2/7_11.webp' },
    { id: 'hogwarts', width: 8192, height: 8192, maxZoom: 3, totalTiles: 340, lastTile: '3/15_15.webp' },
    { id: 'hogwarts_subsolo', width: 4096, height: 4096, maxZoom: 2, totalTiles: 84, lastTile: '2/7_7.webp' },
    { id: 'hogwarts_terreo', width: 4096, height: 4096, maxZoom: 2, totalTiles: 84, lastTile: '2/7_7.webp' },
    { id: 'hogwarts_salas', width: 4096, height: 4096, maxZoom: 2, totalTiles: 84, lastTile: '2/7_7.webp' },
    { id: 'hogwarts_torres', width: 4096, height: 4096, maxZoom: 2, totalTiles: 84, lastTile: '2/7_7.webp' },
    { id: 'diagon_alley', width: 8192, height: 8192, maxZoom: 3, totalTiles: 340, lastTile: '3/15_15.webp' },
];

function makeMockImage({ autoLoad = false, width = 512, height = 512 } = {}) {
    return {
        src: '',
        complete: autoLoad,
        naturalWidth: autoLoad ? width : 0,
        naturalHeight: autoLoad ? height : 0,
        onload: null,
        onerror: null,
    };
}

test('TileLayer: seleção de nível z cobre drawW*dpr x drawH*dpr em todas as pirâmides', () => {
    Proj.configure(DEFAULT_CFG);
    for (const [mapId, expectedMaxW, expectedMaxH, expectedMaxZ] of [
        ['overland', 6144, 9216, 3],
        ['hogsmeade', 4096, 6144, 2],
        ['hogwarts', 8192, 8192, 3],
        ['diagon_alley', 8192, 8192, 3],
    ]) {
        const pyramid = TileLayer.normalizeTilePyramid(Proj.getMapSpec(mapId).tilePyramid);
        assert.ok(pyramid, `${mapId} deve possuir tilePyramid`);
        assert.equal(pyramid.tileSize, 512);
        assert.equal(pyramid.minZoom, 0);
        assert.equal(pyramid.maxZoom, expectedMaxZ);
        assert.equal(pyramid.width, expectedMaxW);
        assert.equal(pyramid.height, expectedMaxH);

        // Fit em 1360x768 -> z=0
        assert.equal(TileLayer.selectPyramidLevel(pyramid, 382, 573, 1).z, 0, `${mapId} fit z=0`);
        // Zoom extremo além do teto -> maxZoom
        assert.equal(TileLayer.selectPyramidLevel(pyramid, 9000, 9000, 2).z, expectedMaxZ, `${mapId} cap maxZoom`);
    }

    // Andares de Hogwarts (4096x4096, z=0..2)
    const hwSpec = Proj.getMapSpec('hogwarts');
    assert.ok(hwSpec.floorTilePyramids);
    for (const fKey of ['subsolo', 'terreo', 'salas', 'torres']) {
        const fp = TileLayer.normalizeTilePyramid(hwSpec.floorTilePyramids[fKey]);
        assert.ok(fp, `hogwarts:${fKey} deve possuir pirâmide`);
        assert.equal(fp.width, 4096);
        assert.equal(fp.height, 4096);
        assert.equal(fp.maxZoom, 2);
    }
});

test('TileLayer: culling de tiles visíveis reduz carga no zoom máximo em todos os mapas', () => {
    Proj.configure(DEFAULT_CFG);
    const cases = [
        ['overland', 3666, 5499, 0.365, 0.286, 36],
        ['hogsmeade', 3666, 5499, 0.5, 0.5, 25],
        ['hogwarts', 5499, 5499, 0.5, 0.5, 36],
        ['diagon_alley', 5499, 5499, 0.5, 0.5, 36],
    ];
    for (const [mapId, drawW, drawH, cu, cv, maxVis] of cases) {
        const pyramid = TileLayer.normalizeTilePyramid(Proj.getMapSpec(mapId).tilePyramid);
        const top = pyramid.levels[pyramid.levels.length - 1];
        const box = { drawW, drawH, ox: 1528 / 2 - cu * drawW, oy: 900 / 2 - cv * drawH };
        const res = TileLayer.computeVisibleTiles(box, top, 512, 1528, 900, 1);
        assert.ok(res.visible.length > 0 && res.visible.length <= maxVis, `${mapId} vis=${res.visible.length}`);
        for (const t of [...res.visible, ...res.prefetch]) {
            assert.ok(t.col >= 0 && t.col < top.cols);
            assert.ok(t.row >= 0 && t.row < top.rows);
        }
    }

    const offscreen = TileLayer.computeVisibleTiles({ drawW: 1000, drawH: 1500, ox: 5000, oy: 5000 }, { z: 3, cols: 12, rows: 18 }, 512, 1528, 900, 1);
    assert.equal(offscreen.visible.length, 0);
    assert.equal(offscreen.prefetch.length, 0);
});

test('TileLayer: cache LRU respeita limite de 96 tiles e mantém z=0 fixado contra evicção', () => {
    const cache = TileLayer.createTileCache({
        maxEntries: 96,
        createImage: () => makeMockImage({ autoLoad: true }),
    });
    const pyramid = TileLayer.normalizeTilePyramid(DEFAULT_CFG.maps.hogwarts.tilePyramid);
    const pinnedCount = TileLayer.preloadBaseLevel(cache, 'hogwarts', pyramid);
    assert.equal(pinnedCount, 4);

    for (let i = 0; i < 160; i += 1) {
        cache.ensure(`hogwarts:3:${i % 16}:${Math.floor(i / 16)}`, `mock://hw/${i}.webp`);
    }
    const st = cache.stats();
    assert.equal(st.size, 96);
    assert.equal(st.pinned, 4);
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
            assert.ok(cache.has(`hogwarts:0:${c}:${r}`), `z=0 (${c},${r}) deve permanecer fixado`);
        }
    }
});

test('TileLayer: fallback progressivo desenha fallback/z=0 enquanto z alto carrega (zero flash preto)', () => {
    const pyramid = TileLayer.normalizeTilePyramid(DEFAULT_CFG.maps.diagon_alley.tilePyramid);
    const cache = TileLayer.createTileCache({
        maxEntries: 96,
        createImage: () => makeMockImage({ autoLoad: false }),
    });
    const drawn = [];
    const ctx = {
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage: (img, x, y, w, h) => drawn.push({ src: img.src, x, y, w, h }),
    };
    const fallbackImg = { src: 'diagon-medieval.jpg', complete: true, naturalWidth: 4096, naturalHeight: 4096 };
    const box = { drawW: 5499, drawH: 5499, ox: -2000, oy: -2000 };

    const r1 = TileLayer.drawTiledMap(ctx, { cache, mapKey: 'diagon_alley', pyramid, box, viewportW: 1528, viewportH: 900, dpr: 2, fallbackImage: fallbackImg });
    assert.equal(r1.level.z, 3);
    assert.equal(r1.fallbackUsed, true);
    assert.equal(drawn[0].src, 'diagon-medieval.jpg');

    drawn.length = 0;
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
            const img = cache.get(`diagon_alley:0:${c}:${r}`);
            img.complete = true;
            img.naturalWidth = 512;
            img.naturalHeight = 512;
        }
    }
    const r2 = TileLayer.drawTiledMap(ctx, { cache, mapKey: 'diagon_alley', pyramid, box, viewportW: 1528, viewportH: 900, dpr: 2, fallbackImage: fallbackImg });
    assert.equal(r2.fallbackUsed, true);
    assert.equal(drawn.length, 4);
    assert.ok(drawn.every((d) => d.src.includes('/0/')));
    assert.equal(ctx.imageSmoothingQuality, 'low');

    drawn.length = 0;
    const vis = TileLayer.computeVisibleTiles(box, pyramid.levels[3], 512, 1528, 900, 0).visible;
    for (const t of vis) {
        const img = cache.get(`diagon_alley:3:${t.col}:${t.row}`);
        img.complete = true;
        img.naturalWidth = 512;
        img.naturalHeight = 512;
    }
    const r3 = TileLayer.drawTiledMap(ctx, { cache, mapKey: 'diagon_alley', pyramid, box, viewportW: 1528, viewportH: 900, dpr: 2, fallbackImage: fallbackImg });
    assert.equal(r3.drawnTargetTiles, vis.length);
    assert.equal(r3.missingTiles, 0);
});

test('Projeção, contratos, dungeon oculto, manifests em disco e zero emoji/backdrop-filter', () => {
    Proj.configure(DEFAULT_CFG);

    // dungeon / tactical_grid oculto e FORA da pirâmide
    assert.equal(fs.existsSync(path.join(TILES_ROOT, 'dungeon')), false);
    assert.equal(fs.existsSync(path.join(TILES_ROOT, 'tactical_grid')), false);
    assert.equal(Proj.WORLD_MAPS.tactical_grid.tilePyramid, null);

    // Round-trip nos 4 cantos extremos (0..1) e centro, fallback image e radarImage preservados
    for (const mapId of ['overland', 'hogwarts', 'hogsmeade', 'diagon_alley']) {
        const spec = Proj.getMapSpec(mapId);
        assert.ok(spec.image && spec.radarImage && spec.tilePyramid);
        assert.ok(spec.radarImage.includes('/radar/'));
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
            const world = Proj.unprojectUVToWorld(u, v, spec);
            const back = Proj.projectWorldToUV(world.x, world.y, spec);
            assert.ok(Math.abs(back.u - u) < 1e-4, `${mapId} u drift: ${back.u} vs ${u}`);
            assert.ok(Math.abs(back.v - v) < 1e-4, `${mapId} v drift: ${back.v} vs ${v}`);
        }
    }

    // Geofence e resolução de andares de Hogwarts intactos
    assert.equal(Proj.inMapGeofence({ x: 357000, y: -457000, z: -82000 }, 'hogwarts'), true);
    assert.equal(Proj.resolveHogwartsFloor(-85000), 'subsolo');
    assert.equal(Proj.resolveHogwartsFloor(-82000), 'terreo');
    assert.equal(Proj.resolveHogwartsFloor(-79000), 'salas');
    assert.equal(Proj.resolveHogwartsFloor(-74000), 'torres');

    // Todos os 8 manifests gerados e tiles WebP íntegros
    for (const exp of EXPECTED_PYRAMIDS) {
        const mPath = path.join(TILES_ROOT, exp.id, 'manifest.json');
        assert.ok(fs.existsSync(mPath), `Manifest ausente: ${exp.id}`);
        const manifest = JSON.parse(fs.readFileSync(mPath, 'utf8'));
        assert.equal(manifest.width, exp.width, `${exp.id} width`);
        assert.equal(manifest.height, exp.height, `${exp.id} height`);
        assert.equal(manifest.maxZoom, exp.maxZoom, `${exp.id} maxZoom`);
        assert.equal(manifest.totalTiles, exp.totalTiles, `${exp.id} totalTiles`);
        assert.ok(fs.existsSync(path.join(TILES_ROOT, exp.id, '0', '0_0.webp')), `${exp.id} z0`);
        assert.ok(fs.existsSync(path.join(TILES_ROOT, exp.id, exp.lastTile)), `${exp.id} lastTile`);
    }

    // Zero emojis/dingbats e zero backdrop-filter nos arquivos do worldmap
    for (const f of ['app.js', 'index.html', 'styles.css', 'projection.js', 'tile-layer.js']) {
        const content = fs.readFileSync(path.join(WORLDMAP_DIR, f), 'utf8');
        assert.doesNotMatch(content, /backdrop-filter|backdropFilter/i, `backdrop-filter proibido em ${f}`);
        const emojiMatch = content.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu);
        assert.equal(emojiMatch, null, `Emoji/dingbat encontrado em ${f}: ${emojiMatch}`);
    }
});
