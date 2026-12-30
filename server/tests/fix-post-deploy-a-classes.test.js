// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Pós-Deploy fb07b9b · Frente A
// Minigame de Ensino + Deduplicação no Painel do Professor
// Arquivo: server/tests/fix-post-deploy-a-classes.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SERVER_ROOT = path.resolve(__dirname, '..');
const CLASSES_ROOT = path.join(SERVER_ROOT, 'resources', 'viccs-classes');

const { createClassesDatabase } = require(path.join(CLASSES_ROOT, 'server', 'database'));
const {
    createClassesService,
    dedupeRosterEntries,
    dedupeLearningSessions,
} = require(path.join(CLASSES_ROOT, 'server', 'service'));

const CLASSES_CONFIG = require(path.join(CLASSES_ROOT, 'config', 'default.json'));
const PATHS_CONFIG = require(path.join(CLASSES_ROOT, 'config', 'spell-paths.json'));

function createFakeDomElement(tag) {
    const node = {
        tagName: String(tag || 'div').toUpperCase(),
        className: '',
        textContent: '',
        type: '',
        value: '',
        checked: false,
        title: '',
        src: '',
        alt: '',
        required: false,
        min: '',
        max: '',
        maxLength: 0,
        placeholder: '',
        dataset: {},
        attrs: {},
        style: {},
        children: [],
        listeners: new Map(),
        classList: {
            _set: new Set(),
            add(...cls) { cls.forEach((c) => this._set.add(c)); syncClassName(); },
            remove(...cls) { cls.forEach((c) => this._set.delete(c)); syncClassName(); },
            toggle(c, force) {
                const shouldAdd = force === undefined ? !this._set.has(c) : Boolean(force);
                if (shouldAdd) this._set.add(c);
                else this._set.delete(c);
                syncClassName();
            },
            contains(c) { return this._set.has(c); },
        },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        appendChild(child) { this.children.push(child); return child; },
        append(...items) { items.forEach((it) => this.appendChild(it)); },
        replaceChildren(...items) { this.children = [...items]; },
        addEventListener(ev, fn) {
            if (!this.listeners.has(ev)) this.listeners.set(ev, []);
            this.listeners.get(ev).push(fn);
        },
        dispatchEvent(ev) {
            const list = this.listeners.get(ev.type) || [];
            list.forEach((fn) => fn(ev));
        },
        click() { this.dispatchEvent({ type: 'click', preventDefault() {} }); },
        getBoundingClientRect() { return { left: 0, top: 0, width: 760, height: 420 }; },
        getContext() {
            return {
                clearRect() {}, save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {},
                fill() {}, moveTo() {}, lineTo() {},
                createRadialGradient: () => ({ addColorStop() {} }),
                strokeStyle: '', fillStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
                shadowColor: '', shadowBlur: 0,
            };
        },
    };
    function syncClassName() { node.className = [...node.classList._set].join(' '); }
    return node;
}

function collectNodes(root, predicate, acc = []) {
    if (!root || typeof root !== 'object') return acc;
    if (predicate(root)) acc.push(root);
    if (Array.isArray(root.children)) {
        for (const ch of root.children) collectNodes(ch, predicate, acc);
    }
    return acc;
}

test('database.js: listEnrollmentsForOffering, countEnrollmentsForOffering e listLearningSessionsForTeacher deduplicam linhas', async () => {
    const executedSql = [];
    const fakeMysql = {
        async query(sql) {
            executedSql.push(sql);
            if (sql.includes('FROM viccs_class_enrollments')) {
                return [
                    { offering_id: 1, character_id: 101, character_name: 'Harry', house: 'gryffindor', academic_year: 1, attendance_status: 'enrolled' },
                    { offering_id: 1, character_id: 101, character_name: 'Harry', house: 'gryffindor', academic_year: 1, attendance_status: 'present' },
                    { offering_id: 1, character_id: '102', character_name: 'Hermione', house: 'gryffindor', academic_year: 1, attendance_status: 'enrolled' },
                ];
            }
            if (sql.includes('FROM viccs_class_learning_sessions')) {
                return [
                    { session_id: 'mg_1', student_character_id: 101, spell_id: 'Lumos', status: 'in_progress' },
                    { session_id: 'mg_1', student_character_id: 101, spell_id: 'Lumos', status: 'waiting' },
                    { session_id: 'mg_2', student_character_id: 102, spell_id: 'Lumos', status: 'waiting' },
                ];
            }
            return [];
        },
        async single(sql) {
            executedSql.push(sql);
            return { cnt: 2 };
        },
    };

    const db = createClassesDatabase({ mysql: fakeMysql, logger: { info() {} } });
    const roster = await db.listEnrollmentsForOffering(1);
    assert.equal(roster.length, 2, 'roster deve deduplicar character_id repetido');
    assert.deepEqual(roster.map((r) => Number(r.character_id)), [101, 102]);

    const cnt = await db.countEnrollmentsForOffering(1);
    assert.equal(cnt, 2);
    assert.ok(
        executedSql.some((s) => /COUNT\(DISTINCT\s+character_id\)/i.test(s)),
        'countEnrollmentsForOffering deve usar COUNT(DISTINCT character_id)',
    );

    const sessions = await db.listLearningSessionsForTeacher(10);
    assert.equal(sessions.length, 2, 'sessions deve deduplicar session_id repetido');
    assert.deepEqual(sessions.map((s) => s.session_id), ['mg_1', 'mg_2']);
});

test('service.js: startLessonMinigame entrega para TODOS os alunos selecionados (string/number + fallback hmp-core.characters.active) e zero duplicatas', async () => {
    const emittedByPlayer = new Map();
    const recordEmit = (pid, ev, raw) => {
        if (!emittedByPlayer.has(pid)) emittedByPlayer.set(pid, []);
        emittedByPlayer.get(pid).push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw });
    };

    const teacherPlayer = { id: 1, connected: true, nickname: 'Prof. Elias', _char: { id: 10, name: 'Prof. Elias', house: 'ravenclaw', academicYear: 7 } };
    const studentA = { id: 2, connected: true, nickname: 'Ana', emit: (ev, raw) => recordEmit(2, ev, raw), _char: { id: 201, name: 'Ana', house: 'gryffindor', academicYear: 1 } };
    const studentB = { id: 3, connected: true, nickname: 'Bia', emit: (ev, raw) => recordEmit(3, ev, raw), _char: { id: '202', name: 'Bia', house: 'hufflepuff', academicYear: 1 } };
    const studentC = { id: 4, connected: true, nickname: 'Caio', emit: (ev, raw) => recordEmit(4, ev, raw), characterId: 203 };
    const allPlayers = [teacherPlayer, studentA, studentB, studentC];

    const storedSessions = [];
    const logs = [];
    const dbMock = {
        async getTeacher(cid) {
            return Number(cid) === 10 ? { character_id: 10, display_name: 'Prof. Elias', active: 1, subjects_json: '["charms"]' } : null;
        },
        async listSubjects() {
            return CLASSES_CONFIG.subjects.map((s) => ({ id: s.id, name: s.name, short_name: s.shortName, icon: s.icon, description: s.description, sort_order: s.sortOrder }));
        },
        async listLessons() {
            return CLASSES_CONFIG.lessons.map((l) => ({ id: l.id, subject_id: l.subjectId, academic_year: l.academicYear, lesson_number: l.lessonNumber, title: l.title, description: l.description, spell_id: l.spellId, sort_order: l.sortOrder }));
        },
        async listOfferings() {
            return [
                { id: 1, subject_id: 'charms', lesson_id: 'charms-1-1', academic_year: 1, teacher_character_id: 10, teacher_name: 'Prof. Elias', starts_at: '2026-12-31 18:00:00', duration_minutes: 60, room: 'Sala de Feitiços', allowed_houses_json: '["all"]', max_seats: 25, materials_text: '', status: 'open', cancel_reason: '' },
                { id: 1, subject_id: 'charms', lesson_id: 'charms-1-1', academic_year: 1, teacher_character_id: 10, teacher_name: 'Prof. Elias', starts_at: '2026-12-31 18:00:00', duration_minutes: 60, room: 'Sala de Feitiços', allowed_houses_json: '["all"]', max_seats: 25, materials_text: '', status: 'open', cancel_reason: '' },
            ];
        },
        async listEnrollmentsForOffering() {
            return [
                { offering_id: 1, character_id: 201, character_name: 'Ana', house: 'gryffindor', academic_year: 1, attendance_status: 'enrolled' },
                { offering_id: 1, character_id: 201, character_name: 'Ana', house: 'gryffindor', academic_year: 1, attendance_status: 'present' },
                { offering_id: 1, character_id: '202', character_name: 'Bia', house: 'hufflepuff', academic_year: 1, attendance_status: 'enrolled' },
                { offering_id: 1, character_id: 203, character_name: 'Caio', house: 'ravenclaw', academic_year: 1, attendance_status: 'enrolled' },
            ];
        },
        async createLearningSession(s) {
            const row = { ...s, is_practice: s.isPractice ? 1 : 0, attempts_used: s.attemptsUsed, max_attempts: s.maxAttempts, student_character_id: s.studentCharacterId, student_name: s.studentName, spell_id: s.spellId, session_id: s.sessionId, offering_id: s.offeringId, lesson_id: s.lessonId, teacher_character_id: s.teacherCharacterId };
            storedSessions.unshift(row);
            return row;
        },
        async listLearningSessionsForTeacher() {
            // Inclui sessão antiga para o mesmo aluno+feitiço e duplicata de session_id
            return [
                ...storedSessions,
                { session_id: storedSessions[0]?.session_id, offering_id: 1, lesson_id: 'charms-1-1', spell_id: 'Lumos', teacher_character_id: 10, student_character_id: 203, student_name: 'Caio', is_practice: 0, attempts_used: 0, max_attempts: 3, status: 'waiting', last_reason: '' },
                { session_id: 'mg_old_201', offering_id: 1, lesson_id: 'charms-1-1', spell_id: 'Lumos', teacher_character_id: 10, student_character_id: 201, student_name: 'Ana', is_practice: 0, attempts_used: 3, max_attempts: 3, status: 'failed', last_reason: 'timeout' },
            ];
        },
    };

    // Mock proposital onde getOnlinePlayerByCharId só acha string e deixa o fallback getOnlinePlayers resolver os demais
    const svc = createClassesService({
        database: dbMock,
        config: CLASSES_CONFIG,
        pathsConfig: PATHS_CONFIG,
        getCoreApi: () => ({
            characters: {
                active: (p) => p?._char || null,
            },
        }),
        getSpellsApi: () => ({
            spells: {
                getCatalog: () => [{ id: 'Lumos', name: 'Lumos', category: 'Utilitária' }],
                hasSpell: async () => false,
            },
        }),
        getOnlinePlayerByCharId: (cid) => (typeof cid === 'string' && cid === '202' ? studentB : null),
        getOnlinePlayers: () => allPlayers,
        logger: {
            info: (m) => logs.push(['info', String(m)]),
            warn: (m) => logs.push(['warn', String(m)]),
            debug() {},
        },
    });

    // Helpers puros de deduplicação
    const rDeduped = dedupeRosterEntries([
        { character_id: 10, attendance_status: 'enrolled' },
        { character_id: '10', attendance_status: 'completed' },
        { character_id: 11, attendance_status: 'enrolled' },
    ]);
    assert.equal(rDeduped.length, 2);
    assert.equal(rDeduped[0].attendance_status, 'completed');

    const sDeduped = dedupeLearningSessions([
        { sessionId: 'a', studentCharacterId: 10, spellId: 'Lumos', status: 'waiting' },
        { sessionId: 'a', studentCharacterId: 10, spellId: 'Lumos', status: 'failed' },
        { sessionId: 'b', studentCharacterId: 10, spellId: 'lumos', status: 'failed' },
        { sessionId: 'c', studentCharacterId: 10, spellId: 'Reparo', status: 'completed' },
    ]);
    assert.equal(sDeduped.length, 2);
    assert.deepEqual(sDeduped.map((x) => x.sessionId), ['a', 'c']);

    // Enviar com IDs duplicados e mistos (string/number) + 1 aluno offline (999)
    const startRes = await svc.startLessonMinigame(teacherPlayer, {
        offeringId: 1,
        lessonId: 'charms-1-1',
        spellId: 'Lumos',
        studentCharacterIds: [201, '201', '202', 202, 203, 999],
        maxAttempts: 3,
    });

    assert.equal(startRes.ok, true);
    assert.equal(startRes.sessions.length, 3, 'IDs duplicados devem virar 3 sessões online (201, 202, 203), sem sessão órfã para 999');
    assert.equal(startRes.deliveredCount, 3, 'Todos os 3 alunos online devem receber o evento');
    assert.deepEqual(startRes.offlineStudentIds, [999]);
    assert.deepEqual(startRes.emitFailedStudentIds, []);

    for (const pid of [2, 3, 4]) {
        const msgs = (emittedByPlayer.get(pid) || []).filter((e) => e.ev === 'viccs:classes:minigame:start');
        assert.equal(msgs.length, 1, `player #${pid} deve receber exatamente 1 viccs:classes:minigame:start`);
        assert.equal(msgs[0].payload.spellId, 'Lumos');
        assert.ok(Array.isArray(msgs[0].payload.path) && msgs[0].payload.path.length >= 2);
    }
    assert.ok(logs.some((l) => l[0] === 'warn' && l[1].includes('char=#999')));

    // buildTeacherState deduplica offerings, roster e sessions (mesmo com histórico antigo do mesmo aluno+feitiço)
    const tState = await svc.buildTeacherState(teacherPlayer);
    assert.equal(tState.ok, true);
    assert.equal(tState.offerings.length, 1);
    assert.equal(tState.offerings[0].roster.length, 3);
    assert.deepEqual(tState.offerings[0].roster.map((r) => r.characterId), [201, 202, 203]);
    assert.equal(tState.offerings[0].roster[0].attendanceStatus, 'present');
    assert.equal(tState.sessions.length, 3, 'sessão antiga duplicada de 201+Lumos não deve aparecer e 999 offline não cria sessão');
});

test('server/main.js: lookup de aluno online e notificação precisa de entrega parcial/offline em startLessonMinigame', async () => {
    const serverMainPath = path.join(CLASSES_ROOT, 'server', 'main.js');
    const serverSrc = fs.readFileSync(serverMainPath, 'utf8');
    const clientEvents = new Map();
    const notifies = [];
    const receivedByStudent = [];

    const teacher = { id: 1, connected: true, nickname: 'Prof', emit() {}, _char: { id: 10, name: 'Prof' } };
    const stuOnline = { id: 2, connected: true, nickname: 'Aluno Online', emit: (ev, raw) => receivedByStudent.push({ ev, raw }), _char: { id: '55', name: 'Aluno Online' } };

    const mockExports = {
        'hmp-lib': { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } },
        'hmp-mysql': {
            async migrate() {},
            async query() { return []; },
            async single(sql, params) {
                if (String(sql).includes('viccs_class_teachers') && Number(params?.[0]) === 10) {
                    return { character_id: 10, display_name: 'Prof', active: 1, subjects_json: '[]' };
                }
                return null;
            },
            async insert() { return 1; },
        },
        'hmp-core': { characters: { active: (p) => p?._char || null } },
        'hmp-houses': { points: { standings: async () => [] } },
        'viccs-core': { xp: { get: async () => null } },
        'viccs-ui': {
            book: { registerPageProvider() {} },
            hub: { registerDestination() {} },
            notify: (p, msg) => notifies.push({ playerId: p.id, ...msg }),
        },
        'viccs-spells': { spells: { getCatalog: () => [{ id: 'Lumos', name: 'Lumos', category: 'Utilitária' }], hasSpell: async () => false } },
    };

    const ctx = vm.createContext({
        require: (id) => (id.startsWith('.') ? require(path.resolve(path.dirname(serverMainPath), id)) : require(id)),
        __dirname: path.dirname(serverMainPath),
        __filename: serverMainPath,
        Imports: { get: (n) => mockExports[n] || null },
        Exports: { register() {} },
        Events: { on() {}, onClient(ev, fn) { clientEvents.set(ev, fn); }, emit() {} },
        PlayerManager: {
            getAll: () => [teacher, stuOnline],
            getById: (id) => [teacher, stuOnline].find((p) => Number(p.id) === Number(id)) || null,
        },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(serverSrc, ctx, { filename: serverMainPath });
    await new Promise((r) => setTimeout(r, 25));

    // Entrega parcial: 1 online (characterId string '55') + 1 offline (77)
    clientEvents.get('viccs:classes:startLessonMinigame')(teacher, JSON.stringify({
        spellId: 'Lumos',
        studentCharacterIds: [55, 77],
    }));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(receivedByStudent.filter((m) => m.ev === 'viccs:classes:minigame:start').length, 1);
    const notif = notifies.find((n) => n.playerId === 1);
    assert.ok(notif);
    assert.equal(notif.tone, 'warning');
    assert.match(notif.message, /1\/2/);
});

test('client/main.js: enfileira pendingMinigamePayload até ready mesmo >180ms, fecha livro, foca view e entrega pendingMinigameResult', async () => {
    const clientMainPath = path.join(CLASSES_ROOT, 'client', 'main.js');
    const clientSrc = fs.readFileSync(clientMainPath, 'utf8');

    const clientEvents = new Map();
    const emittedLocal = [];
    const webHandlers = new Map();
    const webCalls = [];
    let viewSeq = 0;

    const clientCtx = vm.createContext({
        Imports: {
            get: () => ({
                logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
                input: { controls: { acquire: () => ({ release() {} }) } },
            }),
        },
        Events: {
            on(ev, fn) { clientEvents.set(ev, fn); },
            emit(ev, payload) { emittedLocal.push({ ev, payload }); },
            emitServer() {},
        },
        Web: {
            createView(url, opts) {
                viewSeq += 1;
                webCalls.push(['createView', viewSeq, url, opts]);
                return viewSeq;
            },
            on(v, ev, fn) { webHandlers.set(`${v}:${ev}`, fn); },
            emit(v, ev, data) { webCalls.push(['emit', v, ev, data]); },
            showView(v) { webCalls.push(['showView', v]); },
            hideView(v) { webCalls.push(['hideView', v]); },
            focusView(v, f) { webCalls.push(['focusView', v, f]); },
        },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(clientSrc, clientCtx, { filename: clientMainPath });

    // Simula chegada de start antes da WebView ficar pronta
    clientEvents.get('viccs:classes:minigame:start')(JSON.stringify({
        sessionId: 'mg_slow_1',
        spellId: 'Lumos',
        spellName: 'Lumos',
        attempt: 1,
        maxAttempts: 3,
    }));

    // Deve ter pedido fechamento do livro e exibido/focado a view do minigame
    assert.ok(emittedLocal.some((e) => e.ev === 'viccs:ui:book:close'), 'deve fechar o livro ao abrir minigame');
    assert.ok(webCalls.some((c) => c[0] === 'createView' && String(c[2]).includes('ui/minigame/index.html')));
    assert.ok(webCalls.some((c) => c[0] === 'showView' && c[1] === 1));
    assert.ok(webCalls.some((c) => c[0] === 'focusView' && c[1] === 1 && c[2] === true));

    // Também enfileira result que chegue antes de ready
    clientEvents.get('viccs:classes:minigame:result')(JSON.stringify({
        sessionId: 'mg_slow_1',
        passed: false,
        attemptsLeft: 2,
        reason: 'timeout',
    }));

    // Espera 260ms (>180ms do bug antigo!) — ainda NÃO deve ter emitido para a view unready nem descartado
    await new Promise((r) => setTimeout(r, 260));
    assert.equal(webCalls.some((c) => c[0] === 'emit' && c[2] === 'viccs:classes:minigame:start'), false, 'não deve emitir antes de ready');

    // Agora a WebView finalmente emite 'ready' aos ~260ms+
    webHandlers.get('1:ready')();

    const startEmits = webCalls.filter((c) => c[0] === 'emit' && c[1] === 1 && c[2] === 'viccs:classes:minigame:start');
    assert.equal(startEmits.length, 1, 'pendingMinigamePayload deve ser entregue exatamente 1 vez ao receber ready');
    assert.equal(startEmits[0][3].sessionId, 'mg_slow_1');

    const resultEmits = webCalls.filter((c) => c[0] === 'emit' && c[1] === 1 && c[2] === 'viccs:classes:minigame:result');
    assert.equal(resultEmits.length, 1, 'pendingMinigameResult deve ser entregue ao receber ready');

    // Se um novo start chegar com a view já pronta, entrega imediatamente
    clientEvents.get('viccs:classes:minigame:start')(JSON.stringify({ sessionId: 'mg_fast_2', spellId: 'Reparo' }));
    const fastEmits = webCalls.filter((c) => c[0] === 'emit' && c[2] === 'viccs:classes:minigame:start' && c[3].sessionId === 'mg_fast_2');
    assert.equal(fastEmits.length, 1);

    // Fechamento envia source compatível com viccs-ui
    webHandlers.get('1:close')();
    assert.ok(emittedLocal.some((e) => e.ev === 'viccs:ui:overlayClosed' && String(e.payload).includes('viccs-classes:minigame')));
});

test('ui/minigame/app.js: emite ready, recebe start (objeto e string JSON) e evita reset duplo', () => {
    const appPath = path.join(CLASSES_ROOT, 'ui', 'minigame', 'app.js');
    const src = fs.readFileSync(appPath, 'utf8');

    const elements = new Map();
    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, createFakeDomElement(id === 'mgCanvas' ? 'canvas' : 'div'));
        return elements.get(id);
    };
    const windowListeners = new Map();
    const webOnListeners = new Map();
    const calledEvents = [];

    const ctx = vm.createContext({
        document: {
            getElementById: getEl,
            querySelectorAll: () => [],
            addEventListener() {},
        },
        window: {
            ViccsOrnaments: { injectFrameCorners() {} },
            addEventListener(ev, fn) { windowListeners.set(ev, fn); },
        },
        Web: {
            on(ev, fn) { webOnListeners.set(ev, fn); },
        },
        callEvent: (name, payload) => calledEvents.push({ name, payload }),
        setInterval: () => 1,
        clearInterval() {},
        Date,
        Math,
        console,
    });

    vm.runInContext(src, ctx, { filename: appPath });

    assert.ok(calledEvents.some((c) => c.name === 'ready'), 'minigame app deve emitir ready via callEvent');
    assert.equal(typeof windowListeners.get('viccs:classes:minigame:start'), 'function');
    assert.equal(typeof webOnListeners.get('viccs:classes:minigame:start'), 'function');

    // Entrega via window CustomEvent como string JSON
    windowListeners.get('viccs:classes:minigame:start')({
        detail: JSON.stringify({
            sessionId: 'mg_ui_1',
            spellId: 'Reparo',
            spellName: 'Reparo',
            category: 'Utilitária',
            attempt: 1,
            maxAttempts: 3,
            durationSeconds: 22,
            path: [[0.2, 0.7], [0.5, 0.3], [0.8, 0.7]],
        }),
    });

    assert.equal(getEl('mgSpellName').textContent, 'Reparo');
    assert.equal(getEl('mgAttempts').textContent, 'Tentativa 1 de 3');
    assert.equal(getEl('mgTimer').textContent, '22s');

    // Reenvio idêntico via Web.on enquanto ativo não altera/reseta estado
    webOnListeners.get('viccs:classes:minigame:start')({
        sessionId: 'mg_ui_1',
        spellId: 'Reparo',
        spellName: 'IGNORADO_SE_DUPLICADO',
        attempt: 1,
        maxAttempts: 3,
        durationSeconds: 22,
        path: [[0.2, 0.7], [0.5, 0.3], [0.8, 0.7]],
    });
    assert.equal(getEl('mgSpellName').textContent, 'Reparo');
});

test('ui/teacher/app.js: deduplica checkboxes de alunos e sessões no render e em onSessionUpdated', () => {
    const appPath = path.join(CLASSES_ROOT, 'ui', 'teacher', 'app.js');
    const src = fs.readFileSync(appPath, 'utf8');

    const contentEl = createFakeDomElement('div');
    const metaEl = createFakeDomElement('span');
    const closeBtn = createFakeDomElement('button');
    const ensinarTab = createFakeDomElement('button');
    ensinarTab.dataset.tab = 'ensinar';
    const turmasTab = createFakeDomElement('button');
    turmasTab.dataset.tab = 'turmas';

    const elements = new Map([
        ['tchContent', contentEl],
        ['tchTeacherMeta', metaEl],
        ['tchClose', closeBtn],
    ]);
    const webOnListeners = new Map();
    const calledEvents = [];

    const ctx = vm.createContext({
        document: {
            getElementById: (id) => elements.get(id) || createFakeDomElement('div'),
            createElement: (tag) => createFakeDomElement(tag),
            createTextNode: (t) => ({ textContent: String(t), children: [] }),
            querySelectorAll: (sel) => (sel === '.tch-tab' ? [turmasTab, ensinarTab] : []),
            addEventListener() {},
        },
        window: {
            ViccsOrnaments: { injectFrameCorners() {} },
            addEventListener() {},
        },
        Web: {
            on(ev, fn) { webOnListeners.set(ev, fn); },
        },
        callEvent: (name, payload) => calledEvents.push({ name, payload }),
        console,
    });

    vm.runInContext(src, ctx, { filename: appPath });
    assert.ok(calledEvents.some((c) => c.name === 'ready'));

    // Vai para a aba Ensinar Feitiço
    ensinarTab.click();

    // Estado com roster e sessions propositalmente duplicados
    webOnListeners.get('viccs:classes:teacher:state')({
        teacher: { displayName: 'Prof. Elias', subjects: ['Feitiços'] },
        subjects: [{ id: 'charms', name: 'Feitiços' }],
        lessons: [{ id: 'charms-1-1', subjectId: 'charms', title: 'Lumos', academicYear: 1, lessonNumber: 1, spellId: 'Lumos' }],
        spellCatalog: [{ id: 'Lumos', name: 'Lumos', category: 'Utilitária' }],
        offerings: [
            {
                id: 1,
                subjectName: 'Feitiços',
                lessonTitle: 'Lumos',
                lessonId: 'charms-1-1',
                spellId: 'Lumos',
                isMine: true,
                roster: [
                    { characterId: 201, characterName: 'Ana', houseLabel: 'Grifinória', academicYear: 1, attendanceStatus: 'enrolled' },
                    { characterId: '201', characterName: 'Ana', houseLabel: 'Grifinória', academicYear: 1, attendanceStatus: 'enrolled' },
                    { characterId: 202, characterName: 'Bia', houseLabel: 'Lufa-Lufa', academicYear: 1, attendanceStatus: 'enrolled' },
                ],
            },
        ],
        sessions: [
            { sessionId: 'mg_1', studentCharacterId: 201, studentName: 'Ana', spellId: 'Lumos', attemptsUsed: 0, maxAttempts: 3, status: 'waiting' },
            { sessionId: 'mg_1', studentCharacterId: 201, studentName: 'Ana', spellId: 'Lumos', attemptsUsed: 0, maxAttempts: 3, status: 'waiting' },
            { sessionId: 'mg_old', studentCharacterId: 201, studentName: 'Ana', spellId: 'lumos', attemptsUsed: 3, maxAttempts: 3, status: 'failed' },
        ],
    });

    const checkboxes = collectNodes(contentEl, (n) => n.tagName === 'INPUT' && n.type === 'checkbox');
    assert.equal(checkboxes.length, 2, 'devem existir exatamente 2 checkboxes únicos (Ana e Bia)');

    const sessionPills = collectNodes(contentEl, (n) => String(n.className).includes('tch-status-pill'));
    assert.equal(sessionPills.length, 1, 'deve existir exatamente 1 card de sessão para Ana+Lumos');

    // Novo sessionUpdated para o mesmo studentCharacterId + spellId deve substituir sem duplicar
    webOnListeners.get('viccs:classes:minigame:sessionUpdated')({
        sessionId: 'mg_new_201',
        studentCharacterId: 201,
        studentName: 'Ana',
        spellId: 'Lumos',
        attemptsUsed: 1,
        maxAttempts: 3,
        status: 'in_progress',
    });
    const sessionPillsAfter = collectNodes(contentEl, (n) => String(n.className).includes('tch-status-pill'));
    assert.equal(sessionPillsAfter.length, 1, 'onSessionUpdated não deve acumular sessão duplicada para Ana+Lumos');
    assert.equal(sessionPillsAfter[0].textContent, 'Em andamento');
});
