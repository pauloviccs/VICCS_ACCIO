// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes da Frente B (Localização PT-BR Life Skills)
// Arquivo: server/tests/fix-3012s-ptbr-localization.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createWorldMapBridge } = require('../resources/viccs-ui/server/worldmap-bridge');

const ROOT = path.resolve(__dirname, '..');
const LIFESKILLS_TAB_JS = path.join(ROOT, 'resources/viccs-ui/ui/book/lifeskills-tab.js');
const LIFESKILLS_TAB_CSS = path.join(ROOT, 'resources/viccs-ui/ui/book/lifeskills-tab.css');
const WORLDMAP_BRIDGE_JS = path.join(ROOT, 'resources/viccs-ui/server/worldmap-bridge.js');
const WORLDMAP_APP_JS = path.join(ROOT, 'resources/viccs-ui/ui/worldmap/app.js');
const WORLDMAP_CSS = path.join(ROOT, 'resources/viccs-ui/ui/worldmap/styles.css');
const VICCS_UI_MAIN_JS = path.join(ROOT, 'resources/viccs-ui/server/main.js');
const GATHER_FOCUS_JS = path.join(ROOT, 'resources/viccs-ui/ui/hud/gather-focus.js');
const STATION_APP_JS = path.join(ROOT, 'resources/viccs-lifeskills/ui/station/app.js');
const STATION_HTML = path.join(ROOT, 'resources/viccs-lifeskills/ui/station/index.html');

const FORBIDDEN_VISIBLE_EN = /\b(woodcutting|aptitude|trade skills|life skills|respec|crafting|gathering|loading|carpentry|blacksmithing|herbology|mining|potions)\b/i;

function makeDomNode(tag = 'div') {
    const classes = new Set();
    const listeners = {};
    const node = {
        tagName: String(tag).toUpperCase(),
        className: '',
        textContent: '',
        hidden: false,
        type: '',
        src: '',
        alt: '',
        dataset: {},
        attrs: {},
        style: {
            setProperty(k, v) { this[k] = v; },
        },
        children: [],
        parentNode: null,
        get firstChild() { return node.children[0] || null; },
        get firstElementChild() { return node.children[0] || null; },
        get childElementCount() { return node.children.length; },
        classList: {
            add: (...c) => c.forEach((x) => classes.add(x)),
            remove: (...c) => c.forEach((x) => classes.delete(x)),
            toggle: (c, force) => {
                const add = force === undefined ? !classes.has(c) : Boolean(force);
                if (add) classes.add(c);
                else classes.delete(c);
                return add;
            },
            contains: (c) => classes.has(c),
        },
        setAttribute(k, v) { node.attrs[k] = String(v); },
        getAttribute(k) { return node.attrs[k] ?? null; },
        appendChild(child) {
            if (!child) return child;
            if (child.parentNode && child.parentNode !== node) child.remove?.();
            child.parentNode = node;
            node.children.push(child);
            return child;
        },
        append(...items) {
            for (const item of items) node.appendChild(item);
        },
        insertBefore(child, ref) {
            if (!child) return child;
            const prevIdx = node.children.indexOf(child);
            if (prevIdx >= 0) node.children.splice(prevIdx, 1);
            child.parentNode = node;
            const refIdx = ref ? node.children.indexOf(ref) : -1;
            if (refIdx >= 0) node.children.splice(refIdx, 0, child);
            else node.children.push(child);
            return child;
        },
        replaceChildren(...items) {
            for (const c of node.children) c.parentNode = null;
            node.children = [];
            for (const item of items) node.appendChild(item);
        },
        remove() {
            if (!node.parentNode) return;
            const idx = node.parentNode.children.indexOf(node);
            if (idx >= 0) node.parentNode.children.splice(idx, 1);
            node.parentNode = null;
        },
        addEventListener(type, fn) {
            (listeners[type] ||= []).push(fn);
        },
    };
    return node;
}

function collectVisibleText(node, out = []) {
    if (!node || node.hidden) return out;
    if (node.textContent) out.push(String(node.textContent));
    for (const c of node.children || []) collectVisibleText(c, out);
    return out;
}

test('lifeskills-tab.js: woodcutting -> "Corte de Madeira", Aptidão 100% PT-BR e zero termos EN visíveis', () => {
    const code = fs.readFileSync(LIFESKILLS_TAB_JS, 'utf8');
    const doc = { createElement: (tag) => makeDomNode(tag) };
    const sandbox = { window: null, document: doc, console, WeakMap };
    sandbox.window = sandbox;
    vm.runInNewContext(code, sandbox, { filename: 'lifeskills-tab.js' });

    const tab = sandbox.window.ViccsLifeSkillsTab;
    const wood = tab.CANONICAL_SKILLS.find((s) => s.id === 'woodcutting');
    assert.ok(wood, 'ID interno woodcutting deve ser preservado');
    assert.equal(wood.label, 'Corte de Madeira');
    assert.ok(wood.aliases.includes('woodcutting') && wood.aliases.includes('lenha'));

    const container = makeDomNode('div');
    tab.render(container, {
        academicYear: 1,
        capForYear: 15,
        skills: [
            { id: 'woodcutting', level: 15, xp: 100, xpNext: 100, atCap: true, aptitude: 2, aptitudeXp: 40, specialized: true },
            { id: 'herbology', level: 15, xp: 100, xpNext: 100, atCap: true, aptitude: 0, aptitudeXp: 25 },
            { id: 'mining', level: 15, xp: 100, xpNext: 100, atCap: true, aptitude: 0, aptitudeXp: 0 },
            { id: 'potions', level: 3, xp: 10, xpNext: 100 },
            { id: 'blacksmithing', level: 2, xp: 5, xpNext: 100 },
            { id: 'carpentry', level: 4, xp: 20, xpNext: 100 },
        ],
        stations: [],
        discoveredNodes: [],
    });

    const texts = collectVisibleText(container);
    const joined = texts.join('\n');
    assert.match(joined, /Corte de Madeira/);
    assert.match(joined, /1º Ano • XP extra gera Aptidão/);
    assert.match(joined, /Aptidão \+2/);
    assert.match(joined, /Aptidão \(25 XP\)/);
    assert.match(joined, /Aptidão Ativa/);
    assert.match(joined, /Pós-teto • 40 XP em Aptidão/);
    assert.doesNotMatch(joined, FORBIDDEN_VISIBLE_EN, `Texto EN visível detectado: ${joined}`);
    assert.doesNotMatch(joined, /\bLenha\b/);
});

test('worldmap-bridge.js e worldmap/app.js: woodcutting unificado em "Corte de Madeira"', async () => {
    const lsApi = {
        stations: {
            list: () => [],
            listNodes: () => [
                {
                    id: 'node_wood_test',
                    label: 'Freixo',
                    skillId: 'woodcutting',
                    mapId: 'Overland',
                    tier: 1,
                    position: { x: 387300, y: -513900, z: -83200 },
                },
            ],
            listProceduralNodes: async () => [],
        },
        skills: {
            getDiscoveredNodeIds: async () => ['node_wood_test'],
        },
    };
    const emitted = [];
    const bridge = createWorldMapBridge({
        getOptApi: (name) => (name === 'viccs-lifeskills' ? lsApi : null),
        logger: { warn() {}, info() {} },
    });
    await bridge.syncPlayer({
        id: 1,
        connected: true,
        location: () => ({ areaId: 'Overland', position: { x: 387240, y: -513920, z: -83219 } }),
        emit(event, raw) { emitted.push({ event, data: JSON.parse(raw) }); },
    });
    const data = emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;
    const node = data.custom.find((b) => b.nodeId === 'node_wood_test');
    assert.equal(node.skillId, 'woodcutting', 'ID interno preservado');
    assert.equal(node.skillLabel, 'Corte de Madeira');
    assert.match(node.description, /Corte de Madeira/);

    const bridgeSrc = fs.readFileSync(WORLDMAP_BRIDGE_JS, 'utf8');
    const appSrc = fs.readFileSync(WORLDMAP_APP_JS, 'utf8');
    assert.doesNotMatch(bridgeSrc, /['"]Lenha['"]/);
    assert.doesNotMatch(appSrc, /['"]Lenha['"]/);
    assert.match(appSrc, /woodcutting:\s*'Corte de Madeira'/);
    assert.match(appSrc, /if\s*\(\/WoodResource\/i\.test\(icon\)\)\s*return\s*'Corte de Madeira'/);
});

test('viccs-ui/server/main.js: Aptidão, Corte de Madeira e sufixo opcional de Mana nos toasts', () => {
    const src = fs.readFileSync(VICCS_UI_MAIN_JS, 'utf8');
    assert.match(src, /woodcutting:\s*'Corte de Madeira'/);
    assert.doesNotMatch(src, /Aptitude \+1/);
    assert.doesNotMatch(src, /\+1 Aptitude/);
    assert.match(src, /Aptidão \+1 em \$\{skillName\}!/);
    assert.match(src, /\+1 Aptidão em \$\{skillName\}/);
    assert.match(src, /manaSpent > 0 \? ` · -\$\{manaSpent\} Mana` : ''/);
    const gatheredIdx = src.indexOf("Events.on('viccs:lifeskill:gathered'");
    assert.ok(gatheredIdx > 0);
    assert.match(src.slice(gatheredIdx, gatheredIdx + 1200), /manaSpent/);
    const craftIdx = src.indexOf('function notifyLifeSkillCraft');
    assert.ok(craftIdx > 0);
    assert.match(src.slice(craftIdx, craftIdx + 950), /manaSpent/);
});

test('gather-focus.js: nunca expõe IDs técnicos EN no label visível', () => {
    const code = fs.readFileSync(GATHER_FOCUS_JS, 'utf8');
    const doc = { createElement: (tag) => makeDomNode(tag) };
    const sandbox = { window: undefined, document: doc, console, performance: { now: () => 0 } };
    const api = vm.runInNewContext(`${code}\nViccsGatherFocus`, sandbox, { filename: 'gather-focus.js' });
    const host = makeDomNode('div');
    const ctrl = api.createGatherFocusController();
    ctrl.init(host);
    ctrl.update([
        { id: 'n1', skillId: 'woodcutting', label: 'woodcutting', screenX: 100, screenY: 100, ritual: { mode: 'hand' } },
        { id: 'n2', skillId: 'herbology', label: 'herbology', screenX: 200, screenY: 100, ritual: { mode: 'orbit' } },
        { id: 'n3', skillId: 'mining', label: 'mining', screenX: 300, screenY: 100, ritual: { mode: 'wand_only' } },
    ]);
    const nodes = ctrl.getNodes();
    assert.equal(nodes[0]._badgeLabel.textContent, 'Corte de Madeira');
    assert.equal(nodes[1]._badgeLabel.textContent, 'Herbologia');
    assert.equal(nodes[2]._badgeLabel.textContent, 'Mineração');
});

test('viccs-lifeskills/ui/station: zero inglês visível em HTML/JS e eyebrow localizado', () => {
    const html = fs.readFileSync(STATION_HTML, 'utf8');
    const js = fs.readFileSync(STATION_APP_JS, 'utf8');
    const visibleHtml = html
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<script[\s\S]*?<\/script>/g, '')
        .replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(visibleHtml, FORBIDDEN_VISIBLE_EN);
    assert.doesNotMatch(js, /'TRADE SKILLS'|'LIFE SKILLS'|'Aptitude'|'Lenha'/i);
    assert.match(js, /woodcutting:\s*'Corte de Madeira'/);
    assert.match(js, /localizeSkillLabel\(st\.skillLabel \|\| st\.skillName \|\| st\.skillId/);
});

test('CSS: sem ellipsis truncando Corte de Madeira em lifeskills-tab e worldmap', () => {
    const lsCss = fs.readFileSync(LIFESKILLS_TAB_CSS, 'utf8');
    const wmCss = fs.readFileSync(WORLDMAP_CSS, 'utf8');
    assert.match(lsCss, /\.ls-skill-name\s*\{[^}]*overflow-wrap:\s*break-word/s);
    assert.doesNotMatch(lsCss, /\.ls-skill-name\s*\{[^}]*text-overflow:\s*ellipsis/s);
    assert.doesNotMatch(wmCss, /\.wm-legend-name\s*\{[^}]*text-overflow:\s*ellipsis/s);
    assert.doesNotMatch(wmCss, /\.wm-legend-sub\s*\{[^}]*text-overflow:\s*ellipsis/s);
});
