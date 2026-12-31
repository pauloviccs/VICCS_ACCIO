'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
    createHubService,
    validateProblemReport,
    resolvePlayerLocationLabel,
    clampPct,
} = require('../server/hub-snapshot');
const { createDatabase } = require('../server/database');

const UI_DIR = path.join(__dirname, '../ui');
const HL_ICONS_DIR = path.join(UI_DIR, 'assets/hl/icons');

const EXPECTED_RAW_ICONS = [
    'UI_T_FG_Actions.png',
    'UI_T_Category_Relationships.png',
    'UI_T_Icon_InteractType_InfoHub.png',
    'UI_T_GenericError.png',
    'UI_T_Icon_InteractType_Exit.png',
    'UI_T_MailUnopened.png',
    'UI_T_AesopsSilverBook.png',
    'UI_T_Icon_InteractType_SancExpansions.png',
    'UI_T_FG_Collections.png',
    'UI_T_TalentPointIcon.png',
    'UI_T_MoonstonePowder.png',
    'UI_T_Category_Notes.png',
    'UI_T_FGC_Duel_Techniques.png',
];

function makeFakeCore({ character = { id: 42, name: 'Elena Vance' }, accountId = 7 } = {}) {
    return {
        characters: { active: () => character },
        sessions: { get: () => (accountId ? { account: { id: accountId } } : null) },
    };
}

function makeFakeBookSnapshot(overrides = {}) {
    return {
        character: {
            id: 42,
            name: 'Elena Vance',
            house: 'slytherin',
            houseLabel: 'Sonserina',
            academicYearLabel: '3º Ano',
            ...(overrides.character || {}),
        },
        progression: {
            available: true,
            level: 5,
            experiencePoints: 240,
            talentPoints: 2,
            ...(overrides.progression || {}),
        },
        spells: {
            available: true,
            unlockedCount: 12,
            lessonsCount: 4,
            bonusLoadouts: 3, // nunca deve vazar no snapshot do hub
            ...(overrides.spells || {}),
        },
        resources: {
            inventoryAvailable: true,
            emotesAvailable: true,
            charactersAvailable: true,
            galleons: 1250,
            pendingDuel: false,
            ...(overrides.resources || {}),
        },
    };
}

test('hub: assets HL originais existem em disco com nome raw e sem dep circular com viccs-voice', () => {
    for (const fileName of EXPECTED_RAW_ICONS) {
        const full = path.join(HL_ICONS_DIR, fileName);
        assert.ok(fs.existsSync(full), `Ícone raw ausente: ${fileName}`);
        assert.ok(fs.statSync(full).size > 500, `Ícone raw vazio/corrompido: ${fileName}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    assert.ok(pkg.mafiahub.exports.includes('hub'), 'package.json deve exportar hub');
    assert.equal(
        pkg.mafiahub.resourceDependencies.some((d) => d.name === 'viccs-voice'),
        false,
        'viccs-ui não pode depender de viccs-voice (criaria ciclo)',
    );
});

test('hub: migration v4 preserva v1-v3 e cria viccs_hub_preferences e viccs_problem_reports', async () => {
    const capturedMigrations = [];
    const queries = [];
    const mysqlMock = {
        async migrate(stream, list) {
            capturedMigrations.push({ stream, list });
        },
        async query(sql, params) {
            queries.push({ sql, params });
            if (sql.includes('INSERT INTO viccs_problem_reports')) return { insertId: 99 };
            if (sql.includes('SELECT pinned_destinations')) {
                return [{ pinned_destinations: '["inventory","map"]', last_destination: 'spells' }];
            }
            return [];
        },
    };
    const db = createDatabase({ mysql: mysqlMock, logger: { info: () => {} } });
    await db.init();

    assert.equal(capturedMigrations.length, 1);
    assert.equal(capturedMigrations[0].stream, 'viccs-ui');
    const versions = capturedMigrations[0].list.map((m) => m.version);
    assert.deepEqual(versions, [1, 2, 3, 4, 5, 6]);
    const v4 = capturedMigrations[0].list.find((m) => m.version === 4);
    assert.ok(v4.name.length <= 128);
    const joined = v4.statements.join('\n');
    assert.match(joined, /CREATE TABLE IF NOT EXISTS viccs_hub_preferences/i);
    assert.match(joined, /CREATE TABLE IF NOT EXISTS viccs_problem_reports/i);
    assert.match(joined, /utf8mb4/i);
    assert.match(joined, /INDEX idx_reports_character/i);
    assert.match(joined, /INDEX idx_reports_status/i);

    const prefs = await db.getHubPreferences(42);
    assert.deepEqual(prefs, { pinnedDestinations: ['inventory', 'map'], lastDestination: 'spells' });

    await db.saveHubLastDestination(42, 'map');
    const report = await db.createProblemReport({
        characterId: 42,
        accountId: 7,
        category: 'bug',
        body: 'Teste de envio válido para o banco.',
        locationLabel: 'Vila de Hogsmeade',
    });
    assert.equal(report.id, 99);
    assert.ok(queries.every((q) => !q.sql.includes('Elena Vance') && Array.isArray(q.params)), 'queries devem usar prepared statements');
});

test('hub: snapshot server-authoritative usa viccs-needs, viccs-voice PTT, mascara bonusLoadouts e respeita cache/invalidação', async () => {
    let now = 10000;
    let bookCalls = 0;
    let currentGalleons = 1250;
    let currentMana = 82;
    let pendingDuel = false;
    let pttKey = 'g';

    const player = {
        id: 1,
        nickname: 'Elena',
        connected: true,
        health: 1, // nunca deve ser lido pelo hub!
        location: () => ({ areaId: 'Hogsmeade', position: { x: 0, y: 0, z: 0 } }),
    };

    const hub = createHubService({
        getBookSnapshot: async () => {
            bookCalls += 1;
            return makeFakeBookSnapshot({ resources: { galleons: currentGalleons, pendingDuel } });
        },
        getNeedsApi: () => ({
            get: async () => ({ health: 90, healthMax: 100, hunger: 75, thirst: 60, manaExact: currentMana, manaMax: 100, shield: 15 }),
        }),
        getEconomyApi: () => ({
            crystals: { getPlayerWallet: async () => ({ ok: true, balance: 300 }) },
        }),
        getVoiceState: () => ({ enabled: true, muted: false, tier: 2, tierLabel: 'Gritar', rangeMeters: 15 }),
        getViccsVoiceApi: () => ({ voice: { loadSavedPttKey: async () => pttKey } }),
        getCoreApi: () => makeFakeCore(),
        nowFn: () => now,
        cacheTtlMs: 2000,
    });

    const snap1 = await hub.buildHubSnapshot(player);
    assert.equal(bookCalls, 1);
    assert.equal(snap1.vitals.healthPct, 90, 'vida deve vir de viccs-needs.needs.get, nunca de player.health');
    assert.equal(snap1.vitals.hungerPct, 75);
    assert.equal(snap1.vitals.thirstPct, 60);
    assert.equal(snap1.vitals.manaPct, 82);
    assert.equal(snap1.vitals.shield, 15);
    assert.equal(snap1.wallet.galleons, 1250);
    assert.equal(snap1.wallet.crystals, 300);
    assert.equal(snap1.voice.pttKey, 'g');
    assert.equal(snap1.voice.pttLabel, 'G');
    assert.equal(snap1.character.locationLabel, 'Vila de Hogsmeade');
    assert.equal(snap1.destinations.length, 20);
    assert.equal('bonusLoadouts' in snap1, false, 'sem conjuntos de feitiços no snapshot');

    const crystalsDest = snap1.destinations.find((d) => d.id === 'crystals');
    assert.equal(crystalsDest.available, false);
    assert.ok(crystalsDest.icon.endsWith('/UI_T_MoonstonePowder.png'));

    const duelsBlocked = snap1.destinations.find((d) => d.id === 'duels');
    assert.equal(duelsBlocked.available, false);
    assert.equal(duelsBlocked.badge, null);

    const idCard = snap1.destinations.find((d) => d.id === 'identity');
    assert.equal(idCard.available, false);
    assert.match(idCard.reason, /Ministério/);

    const mapDest = snap1.destinations.find((d) => d.id === 'map');
    assert.equal(mapDest.available, true);
    assert.equal(mapDest.shortcut, 'M');
    assert.equal(mapDest.action.type, 'internal');

    // Dentro do TTL: usa cache
    now += 1000;
    currentGalleons = 9999;
    const snapCached = await hub.buildHubSnapshot(player);
    assert.equal(bookCalls, 1);
    assert.equal(snapCached.wallet.galleons, 1250);

    // Após invalidação: recalcula imediatamente com duelo pendente
    currentMana = 40;
    pendingDuel = true;
    hub.invalidatePlayer(player);
    const snapFresh = await hub.buildHubSnapshot(player);
    assert.equal(bookCalls, 2);
    assert.equal(snapFresh.wallet.galleons, 9999);
    assert.equal(snapFresh.vitals.manaPct, 40);
    const duelsOpen = snapFresh.destinations.find((d) => d.id === 'duels');
    assert.equal(duelsOpen.available, true);
    assert.equal(duelsOpen.badge, 1);

    // Fallback sem viccs-needs nem viccs-voice: vitais null (nunca inventa 100%)
    const hubFallback = createHubService({
        getBookSnapshot: async () => makeFakeBookSnapshot(),
        getDefaultPttKey: () => 'v',
        getCoreApi: () => makeFakeCore(),
    });
    const snapFb = await hubFallback.buildHubSnapshot(player);
    assert.equal(snapFb.vitals.healthPct, null);
    assert.equal(snapFb.vitals.manaPct, null);
    assert.equal(snapFb.voice.pttKey, 'v');
});

test('hub: registerDestination, bloqueio server-side, badge dinâmico e clearDestinationsForResource', async () => {
    const player = { id: 2, nickname: 'Luna', connected: true };
    let unreadMail = 0;

    const hub = createHubService({
        getBookSnapshot: async () => makeFakeBookSnapshot(),
        getCoreApi: () => makeFakeCore(),
    });

    hub.registerDestination({
        id: 'owl-custom',
        label: 'Corujal',
        group: 'social',
        order: 95,
        available: () => ({ ok: true }),
        badge: () => (unreadMail > 0 ? unreadMail : null),
        action: { type: 'event', target: 'viccs:owl:open' },
    }, 'viccs-mail');

    // Bloqueados nunca passam por resolveDestination
    const blockedRes = await hub.resolveDestination(player, 'library');
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.code, 'destination_blocked');

    const unknownRes = await hub.resolveDestination(player, 'inexistente');
    assert.equal(unknownRes.ok, false);
    assert.equal(unknownRes.code, 'unknown_destination');

    const allowedRes = await hub.resolveDestination(player, 'owl-custom');
    assert.equal(allowedRes.ok, true);
    assert.deepEqual(allowedRes.action, { type: 'event', target: 'viccs:owl:open' });

    unreadMail = 4;
    hub.invalidatePlayer(player);
    const snap = await hub.buildHubSnapshot(player);
    assert.equal(snap.destinations.find((d) => d.id === 'owl-custom').badge, 4);

    assert.equal(hub.clearDestinationsForResource('viccs-mail'), 1);
    const snapAfter = await hub.buildHubSnapshot(player, { bypassCache: true });
    assert.equal(snapAfter.destinations.some((d) => d.id === 'owl-custom'), false);
});

test('hub: relatar problema valida, audita, grava e barra spam por rate-limit', async () => {
    let now = 50000;
    const audited = [];
    const db = createDatabase({ logger: { info: () => {} } });
    await db.init();

    const hub = createHubService({
        getBookSnapshot: async () => makeFakeBookSnapshot(),
        getDatabase: () => db,
        getCoreApi: () => makeFakeCore(),
        getAuditApi: () => ({ record: async (entry) => audited.push(entry) }),
        nowFn: () => now,
        reportRateLimit: 2,
        reportRateWindowMs: 60000,
    });

    const player = { id: 9, nickname: 'Elena', connected: true, location: () => ({ areaId: 'Diagon_Alley' }) };

    const invalid = validateProblemReport({ category: 'hack', body: 'texto valido longo' });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.code, 'invalid_category');

    const tooShort = await hub.handleProblemReport(player, { category: 'bug', body: 'curto' });
    assert.equal(tooShort.ok, false);
    assert.equal(tooShort.code, 'body_too_short');

    const r1 = await hub.handleProblemReport(player, { category: 'bug', body: 'Bug real ocorrido na loja do Beco Diagonal.' });
    const r2 = await hub.handleProblemReport(player, { category: 'ui', body: 'Texto levemente cortado em uma tela interna.' });
    const r3 = await hub.handleProblemReport(player, { category: 'voice', body: 'Spam que deve ser bloqueado pelo rate-limit.' });

    assert.equal(r1.ok, true);
    assert.equal(r1.reportId, 1);
    assert.equal(r2.ok, true);
    assert.equal(r3.ok, false);
    assert.equal(r3.code, 'rate_limited');
    assert.equal(audited.length, 2);
    assert.equal(audited[0].action, 'hub:problem_report');

    now += 61000;
    const r4 = await hub.handleProblemReport(player, { category: 'other', body: 'Após janela de 60s o envio volta a funcionar.' });
    assert.equal(r4.ok, true);
    assert.equal(r4.reportId, 3);
});

test('hub: CEF ui/book oculta avatar na página inicial, bloqueia clique em indisponível e atualiza ao vivo', () => {
    const elements = new Map();
    const windowListeners = new Map();
    const sent = [];
    let avatarHideCalls = 0;
    let avatarOpenCalls = 0;

    const makeEl = (tag = 'div', id = '') => {
        const classes = new Set();
        const attrs = {};
        const listeners = {};
        const el = {
            tagName: String(tag).toUpperCase(),
            id,
            textContent: '',
            value: '',
            src: '',
            title: '',
            className: '',
            style: {},
            children: [],
            listeners,
            classList: {
                add: (...xs) => xs.forEach((x) => classes.add(x)),
                remove: (...xs) => xs.forEach((x) => classes.delete(x)),
                toggle: (x, f) => (f === undefined ? (classes.has(x) ? classes.delete(x) : classes.add(x)) : (f ? classes.add(x) : classes.delete(x))),
                contains: (x) => classes.has(x),
            },
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            addEventListener: (ev, fn) => { listeners[ev] = fn; },
            append: (...ns) => el.children.push(...ns),
            appendChild: (n) => { el.children.push(n); return n; },
            replaceChildren: (...ns) => { el.children = [...ns]; },
            querySelector: () => null,
            querySelectorAll: () => [],
            closest: () => null,
            focus: () => {},
        };
        if (id) elements.set(id, el);
        return el;
    };

    const sandbox = {
        console,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: makeEl('html'),
            activeElement: null,
            getElementById: (id) => elements.get(id) || makeEl('div', id),
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
            querySelectorAll: () => [],
        },
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        ViccsOrnaments: { houseEmblemUrl: (h) => `${h}.png`, injectFrameCorners: () => {} },
        ViccsAvatarHole: {
            attach: () => ({
                open: () => { avatarOpenCalls += 1; },
                hide: () => { avatarHideCalls += 1; },
                updateFallbackHouse: () => {},
            }),
        },
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(UI_DIR, 'book/app.js'), 'utf8'), sandbox, { filename: 'book/app.js' });

    windowListeners.get('viccs:ui:book:open')({
        detail: {
            house: 'gryffindor',
            character: { name: 'Arthur', houseLabel: 'Grifinória', academicYearLabel: '2º Ano' },
            pages: [{ id: 'character', title: 'Personagem', stats: [] }],
            hub: {
                character: { name: 'Arthur', house: 'gryffindor', houseLabel: 'Grifinória', academicYearLabel: '2º Ano', locationLabel: 'Salão Principal' },
                progression: { level: 3, xp: 50, xpNext: 300, xpPct: 17, talentPoints: 1 },
                vitals: { healthPct: 88, hungerPct: 72, thirstPct: 64, manaPct: 55 },
                wallet: { galleons: 420, crystals: null },
                voice: { enabled: true, muted: false, tierLabel: 'Normal', rangeMeters: 7, pttLabel: 'V' },
                destinations: [
                    { id: 'inventory', label: 'Inventário', icon: 'a.svg', shortcut: 'I', available: true, description: 'Baú' },
                    { id: 'mail', label: 'Cartas', icon: 'm.png', available: false, reason: 'em breve' },
                ],
            },
        },
    });

    assert.equal(avatarOpenCalls, 0, 'avatar 3D não deve abrir na página inicial do hub');
    assert.equal(elements.get('hub-galleons').textContent, '420');
    assert.equal(elements.get('hub-location').textContent, 'Salão Principal');

    const gridBtns = elements.get('diamond-grid').children;
    assert.equal(gridBtns.length, 2);

    // Clique em bloqueado NÃO emite evento
    const beforeCount = sent.length;
    gridBtns[1].listeners.click();
    assert.equal(sent.length, beforeCount, 'destino bloqueado nunca deve emitir evento');

    // Clique em disponível emite hub:openDestination
    gridBtns[0].listeners.click();
    assert.equal(sent[sent.length - 1].ev, 'hub:openDestination');
    assert.deepEqual(sent[sent.length - 1].payload, { destinationId: 'inventory' });

    // Atualização ao vivo sem reabrir
    windowListeners.get('viccs:ui:hub:snapshot')({
        detail: {
            character: { name: 'Arthur', house: 'gryffindor', houseLabel: 'Grifinória', academicYearLabel: '2º Ano', locationLabel: 'Beco Diagonal' },
            progression: { level: 4, xp: 10, xpNext: 400, xpPct: 3, talentPoints: 0 },
            vitals: { healthPct: 50, hungerPct: 50, thirstPct: 50, manaPct: 20 },
            wallet: { galleons: 900, crystals: null },
            voice: { enabled: true, muted: false, tierLabel: 'Sussurro', rangeMeters: 3, pttLabel: 'B' },
            destinations: [],
        },
    });
    assert.equal(elements.get('hub-galleons').textContent, '900');
    assert.equal(elements.get('hub-location').textContent, 'Beco Diagonal');
    assert.equal(elements.get('hub-voice-ptt').textContent, 'B');

    // Página profunda reabre o Avatar 3D
    windowListeners.get('viccs:ui:book:navigate')({ detail: { pageId: 'character' } });
    assert.equal(avatarOpenCalls, 1, 'avatar 3D continua ativo nas páginas profundas');
    assert.ok(avatarHideCalls >= 0);

    // Contratos de segurança em disco (ignora comentários CSS)
    const styles = fs.readFileSync(path.join(UI_DIR, 'book/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const html = fs.readFileSync(path.join(UI_DIR, 'book/index.html'), 'utf8');
    const client = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.equal(/backdrop-filter/i.test(styles.slice(styles.indexOf('.book-layout.is-hub-view'))), false);
    assert.equal(html.includes('btn-native-settings'), false);
    assert.match(client, /viccs:ui:overlayClosed[\s\S]{0,80}source:\s*'book'/);
    assert.match(client, /finally\s*\{[\s\S]{0,200}bookLease/);
});

test('hub: helpers clampPct e resolvePlayerLocationLabel são seguros', () => {
    assert.equal(clampPct(150), 100);
    assert.equal(clampPct(-20), 0);
    assert.equal(clampPct('abc'), null);
    assert.equal(resolvePlayerLocationLabel({ location: () => ({ areaId: 'Overland' }) }), 'Terras Altas da Escócia');
    assert.equal(resolvePlayerLocationLabel({ location: () => ({ mapPath: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap' }) }), 'Beco Diagonal');
    assert.equal(resolvePlayerLocationLabel({}), 'Hogwarts');
});
