// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Retest 12d · Frente D
// Minigame gerenciável (PlayerManager.getAll, cancel/delete/
// expire/purge/resend, substituição sem duplicar e reativar 18 lições)
// Arquivo: server/tests/fix-retest-12d-d-minigame.test.js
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
const { createClassesService, evaluateMinigameAttempt } = require(path.join(CLASSES_ROOT, 'server', 'service'));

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

function createInMemoryMinigameMysql({ initialLessons = [], initialTeachers = [], nowRef = () => new Date() } = {}) {
    const teachers = new Map(initialTeachers.map((t) => [Number(t.character_id), { ...t }]));
    const subjects = new Map(CLASSES_CONFIG.subjects.map((s) => [s.id, {
        id: s.id, name: s.name, short_name: s.shortName, icon: s.icon, description: s.description, sort_order: s.sortOrder,
    }]));
    const lessons = new Map(initialLessons.map((l) => [String(l.id), { ...l }]));
    const offerings = new Map();
    const enrollments = new Map();
    const sessions = new Map();
    const sqlLog = [];
    let seq = 1;

    function parseUtcDate(val) {
        if (!val) return NaN;
        const s = String(val);
        if (s.includes('T') || s.endsWith('Z')) return new Date(s).getTime();
        return new Date(s.replace(' ', 'T') + 'Z').getTime();
    }

    return {
        _tables: { teachers, subjects, lessons, offerings, enrollments, sessions },
        _sqlLog: sqlLog,
        async migrate() {},
        async insert(sql, params) {
            sqlLog.push(sql);
            if (sql.includes('INSERT INTO viccs_class_offerings')) {
                const id = seq++;
                offerings.set(id, { id, ...params });
                return id;
            }
            return seq++;
        },
        async single(sql, params = []) {
            sqlLog.push(sql);
            if (sql.includes('COUNT(*) AS total_cnt')) {
                const all = [...lessons.values()];
                const active = all.filter((l) => Number(l.archived || 0) === 0).length;
                return { total_cnt: all.length, active_cnt: active };
            }
            if (sql.includes('FROM viccs_class_teachers')) {
                const row = teachers.get(Number(params[0]));
                if (!row) return null;
                if (sql.includes('active = 1') && Number(row.active) !== 1) return null;
                return { ...row };
            }
            if (sql.includes('FROM viccs_class_learning_sessions')) {
                const row = sessions.get(String(params[0]));
                return row ? { ...row } : null;
            }
            if (sql.includes('FROM viccs_class_lessons')) {
                const row = lessons.get(String(params[0]));
                return row ? { ...row } : null;
            }
            if (sql.includes('COUNT(DISTINCT character_id)')) {
                return { cnt: 0 };
            }
            return null;
        },
        async query(sql, params = []) {
            sqlLog.push(sql);
            if (sql.includes('UPDATE viccs_class_lessons SET archived = 0 WHERE archived = 1')) {
                let affected = 0;
                for (const l of lessons.values()) {
                    if (Number(l.archived || 0) === 1) {
                        l.archived = 0;
                        affected += 1;
                    }
                }
                return { affectedRows: affected, changedRows: affected };
            }
            if (sql.includes('INSERT INTO viccs_class_learning_sessions')) {
                const [
                    session_id, offering_id, lesson_id, spell_id,
                    teacher_character_id, student_character_id, student_name,
                    is_practice, attempts_used, max_attempts, status, last_reason, expires_at,
                ] = params;
                const row = {
                    session_id, offering_id, lesson_id, spell_id,
                    teacher_character_id, student_character_id, student_name,
                    is_practice, attempts_used, max_attempts, status, last_reason, expires_at,
                    created_at: new Date(nowRef().getTime()).toISOString(),
                };
                sessions.set(session_id, row);
                return { affectedRows: 1 };
            }
            if (sql.includes("UPDATE viccs_class_learning_sessions SET status = 'expired'")) {
                const nowMs = nowRef().getTime();
                let affected = 0;
                for (const s of sessions.values()) {
                    if ((s.status === 'waiting' || s.status === 'in_progress') && parseUtcDate(s.expires_at) < nowMs) {
                        s.status = 'expired';
                        if (!s.last_reason) s.last_reason = 'expired';
                        affected += 1;
                    }
                }
                return { affectedRows: affected };
            }
            if (sql.includes("UPDATE viccs_class_learning_sessions SET status = 'cancelled'")) {
                const sid = String(params[0]);
                const row = sessions.get(sid);
                if (!row) return { affectedRows: 0 };
                if (sql.includes('teacher_character_id = ?') && Number(row.teacher_character_id) !== Number(params[1])) {
                    return { affectedRows: 0 };
                }
                if (row.status === 'waiting' || row.status === 'in_progress') {
                    row.status = 'cancelled';
                    row.last_reason = 'cancelled_by_teacher';
                    return { affectedRows: 1 };
                }
                return { affectedRows: 0 };
            }
            if (sql.includes('UPDATE viccs_class_learning_sessions')) {
                const [attempts_used, status, last_reason, session_id] = params;
                const row = sessions.get(String(session_id));
                if (!row) return { affectedRows: 0 };
                row.attempts_used = attempts_used;
                row.status = status;
                row.last_reason = last_reason;
                return { affectedRows: 1 };
            }
            if (sql.includes('DELETE FROM viccs_class_learning_sessions') && sql.includes('session_id = ?')) {
                const sid = String(params[0]);
                const row = sessions.get(sid);
                if (!row) return { affectedRows: 0 };
                if (sql.includes('teacher_character_id = ?') && Number(row.teacher_character_id) !== Number(params[1])) {
                    return { affectedRows: 0 };
                }
                sessions.delete(sid);
                return { affectedRows: 1 };
            }
            if (sql.includes("DELETE FROM viccs_class_learning_sessions") && sql.includes("status IN ('expired', 'cancelled')")) {
                const hasTeacher = sql.includes('teacher_character_id = ?');
                const tid = hasTeacher ? Number(params[0]) : null;
                let deleted = 0;
                for (const [k, s] of [...sessions.entries()]) {
                    if ((s.status === 'expired' || s.status === 'cancelled') && (!hasTeacher || Number(s.teacher_character_id) === tid)) {
                        sessions.delete(k);
                        deleted += 1;
                    }
                }
                return { affectedRows: deleted };
            }
            if (sql.includes('FROM viccs_class_learning_sessions')) {
                let rows = [...sessions.values()].filter((s) => Number(s.teacher_character_id) === Number(params[0]));
                if (sql.includes("status IN ('waiting', 'in_progress')")) {
                    // ORDER BY CASE WHEN ... only when not in WHERE
                    if (sql.includes("WHERE") && sql.split('ORDER BY')[0].includes("status IN ('waiting', 'in_progress')")) {
                        rows = rows.filter((s) => s.status === 'waiting' || s.status === 'in_progress');
                    }
                }
                rows.sort((a, b) => {
                    const rA = (a.status === 'waiting' || a.status === 'in_progress') ? 0 : 1;
                    const rB = (b.status === 'waiting' || b.status === 'in_progress') ? 0 : 1;
                    if (rA !== rB) return rA - rB;
                    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
                });
                return rows.map((r) => ({ ...r }));
            }
            if (sql.includes('FROM viccs_class_subjects')) return [...subjects.values()];
            if (sql.includes('FROM viccs_class_lessons')) {
                const all = [...lessons.values()];
                return sql.includes('COALESCE(archived, 0) = 0')
                    ? all.filter((l) => Number(l.archived || 0) === 0).map((l) => ({ ...l }))
                    : all.map((l) => ({ ...l }));
            }
            if (sql.includes('FROM viccs_class_offerings')) return [...offerings.values()];
            if (sql.includes('FROM viccs_class_enrollments')) return [...enrollments.values()];
            if (sql.includes('FROM viccs_class_teachers')) return [...teachers.values()].filter((t) => Number(t.active) === 1);
            return [];
        },
    };
}

test('server/main.js usa PlayerManager.getAll/getById (sem Player.all) e encontra Teste G online', async () => {
    const serverMainPath = path.join(CLASSES_ROOT, 'server', 'main.js');
    const serverSrc = fs.readFileSync(serverMainPath, 'utf8');
    assert.equal(/\bPlayer\.all\b/.test(serverSrc), false, 'viccs-classes/server/main.js não pode mais depender de Player.all()');
    assert.ok(serverSrc.includes('PlayerManager.getAll'), 'deve usar PlayerManager.getAll()');
    assert.ok(serverSrc.includes('PlayerManager.getById'), 'deve usar PlayerManager.getById()');

    const teacher = { id: 1, connected: true, nickname: 'Prof. Elias', emit() {}, _char: { id: 10, name: 'Prof. Elias' } };
    const receivedG = [];
    const testeG = { id: 7, connected: true, nickname: 'Teste G', emit: (ev, raw) => receivedG.push({ ev, raw }), _char: { id: 27, name: 'Teste G' } };
    const serverEvents = new Map();
    const clientEvents = new Map();
    const notifies = [];
    const teacherEmits = [];
    teacher.emit = (ev, raw) => teacherEmits.push({ ev, payload: JSON.parse(raw) });

    const mysql = createInMemoryMinigameMysql({
        initialTeachers: [{ character_id: 10, display_name: 'Prof. Elias', active: 1, subjects_json: '["charms"]' }],
    });

    const mockExports = {
        'hmp-lib': { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } },
        'hmp-mysql': mysql,
        'hmp-core': { characters: { active: (p) => p?._char || null } },
        'hmp-houses': { points: { standings: async () => [] } },
        'viccs-core': { xp: { get: async () => null }, roles: { isStaff: () => false } },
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
        Events: {
            on(ev, fn) { serverEvents.set(ev, fn); },
            onClient(ev, fn) { clientEvents.set(ev, fn); },
            emit() {},
        },
        // Deliberadamente SEM global Player! Somente PlayerManager!
        PlayerManager: {
            getAll: () => [teacher, testeG],
            getById: (id) => [teacher, testeG].find((p) => Number(p.id) === Number(id)) || null,
        },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(serverSrc, ctx, { filename: serverMainPath });
    await new Promise((r) => setTimeout(r, 25));

    // resolvePlayerFromEvent (via openTeacher do Hub) usa PlayerManager.getById
    serverEvents.get('viccs:classes:openTeacher')({ playerId: 1, source: 'hub' });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(teacherEmits.some((e) => e.ev === 'viccs:classes:teacherOpen'));

    // Start minigame encontra Teste G (char #27) via PlayerManager.getAll e NÃO cria sessão para offline (#999)
    clientEvents.get('viccs:classes:startLessonMinigame')(teacher, JSON.stringify({
        spellId: 'Lumos',
        studentCharacterIds: [27, 999],
        maxAttempts: 3,
    }));
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(receivedG.filter((m) => m.ev === 'viccs:classes:minigame:start').length, 1);
    assert.equal(mysql._tables.sessions.size, 1, 'aluno offline #999 NÃO deve gerar sessão órfã waiting no DB');
    const summary = teacherEmits.find((e) => e.ev === 'viccs:classes:minigame:deliverySummary');
    assert.ok(summary);
    assert.equal(summary.payload.deliveredCount, 1);
    assert.equal(summary.payload.totalRequested, 2);
    assert.deepEqual(summary.payload.offlineStudentIds, [999]);

    // Apenas aluno offline => erro honesto e ZERO nova sessão criada
    clientEvents.get('viccs:classes:startLessonMinigame')(teacher, JSON.stringify({
        spellId: 'Reparo',
        studentCharacterIds: [888],
    }));
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(mysql._tables.sessions.size, 1);
    assert.ok(notifies.some((n) => n.message.includes('offline')));

    // Todos os 5 novos listeners Events.onClient estão registrados
    for (const ev of [
        'viccs:classes:minigame:cancelSession',
        'viccs:classes:minigame:deleteSession',
        'viccs:classes:minigame:clearExpired',
        'viccs:classes:minigame:resendSession',
        'viccs:classes:lessons:reactivateAll',
    ]) {
        assert.equal(typeof clientEvents.get(ev), 'function', `Listener ausente: ${ev}`);
    }
});

test('service.js: expire automático, substituir sessão travada, cancelar, deletar, limpar expiradas e reenviar sem duplicatas', async () => {
    let clockMs = Date.UTC(2026, 11, 30, 12, 0, 0);
    const nowFn = () => new Date(clockMs);
    const mysql = createInMemoryMinigameMysql({
        initialTeachers: [
            { character_id: 10, display_name: 'Prof. Elias', active: 1, subjects_json: '["charms"]' },
            { character_id: 20, display_name: 'Outro Prof.', active: 1, subjects_json: '["dada"]' },
        ],
        nowRef: nowFn,
    });
    const db = createClassesDatabase({ mysql, logger: { info() {}, warn() {} } });
    const audits = [];
    const receivedByG = [];

    const teacherA = { id: 1, connected: true, nickname: 'Prof. Elias', _char: { id: 10, name: 'Prof. Elias' } };
    const teacherB = { id: 2, connected: true, nickname: 'Outro Prof.', _char: { id: 20, name: 'Outro Prof.' } };
    const staffTeacher = { id: 3, connected: true, nickname: 'Staff', isStaff: true, _char: { id: 20, name: 'Staff' } };
    const studentG = { id: 7, connected: true, nickname: 'Teste G', emit: (ev, raw) => receivedByG.push({ ev, payload: JSON.parse(raw) }), _char: { id: 27, name: 'Teste G' } };

    const svc = createClassesService({
        database: db,
        config: CLASSES_CONFIG,
        pathsConfig: PATHS_CONFIG,
        nowFn,
        getCoreApi: () => ({ characters: { active: (p) => p?._char || null } }),
        getSpellsApi: () => ({ spells: { getCatalog: () => [{ id: 'Lumos', name: 'Lumos', category: 'Utilitária' }, { id: 'Reparo', name: 'Reparo', category: 'Utilitária' }], hasSpell: async () => false } }),
        getAuditApi: () => ({ async record(e) { audits.push(e); } }),
        isStaffFn: (p) => Boolean(p?.isStaff),
        getOnlinePlayers: () => [teacherA, teacherB, studentG],
        logger: { info() {}, warn() {}, debug() {} },
    });

    // 1) Iniciar minigame para Teste G
    const s1 = await svc.startLessonMinigame(teacherA, { spellId: 'Lumos', studentCharacterIds: [27], maxAttempts: 3 });
    assert.equal(s1.ok, true);
    const sid1 = s1.sessions[0].session_id;
    assert.equal(receivedByG.length, 1);

    // 2) Reiniciar para o mesmo (27, Lumos) substitui/cancela sessão travada sem empilhar nem bloquear
    const s2 = await svc.startLessonMinigame(teacherA, { spellId: 'Lumos', studentCharacterIds: [27], maxAttempts: 3 });
    assert.equal(s2.ok, true);
    const sid2 = s2.sessions[0].session_id;
    assert.notEqual(sid1, sid2);
    assert.equal(mysql._tables.sessions.get(sid1).status, 'cancelled');
    assert.equal(mysql._tables.sessions.get(sid1).last_reason, 'replaced_by_new_session');
    assert.equal(mysql._tables.sessions.get(sid2).status, 'waiting');

    // buildTeacherState deduplica e mostra somente a sessão ativa para (27, Lumos)
    const state1 = await svc.buildTeacherState(teacherA);
    assert.equal(state1.sessions.length, 1);
    assert.equal(state1.sessions[0].sessionId, sid2);
    assert.equal(state1.activeSessions.length, 1);
    assert.equal(state1.historySessions.length, 0);

    // 3) Outro professor NÃO pode cancelar/deletar sessão do Prof. Elias
    const deniedCancel = await svc.cancelLearningSession(teacherB, { sessionId: sid2 });
    assert.equal(deniedCancel.ok, false);
    assert.equal(deniedCancel.reason, 'forbidden');
    const deniedDel = await svc.deleteLearningSession(teacherB, { sessionId: sid2 });
    assert.equal(deniedDel.ok, false);
    assert.equal(deniedDel.reason, 'forbidden');

    // 4) Reenviar sessão cria nova sessão limpa e cancela a anterior
    const resend = await svc.resendLearningSession(teacherA, { sessionId: sid2 });
    assert.equal(resend.ok, true);
    assert.equal(resend.deliveredCount, 1);
    const sid3 = resend.sessions[0].session_id;
    assert.equal(mysql._tables.sessions.get(sid2).status, 'cancelled');
    assert.equal(mysql._tables.sessions.get(sid3).status, 'waiting');

    // 5) Cancelar pelo dono (marca cancelled + cancelled_by_teacher) e avaliador recusa tentativa
    const cancelRes = await svc.cancelLearningSession(teacherA, { sessionId: sid3 });
    assert.equal(cancelRes.ok, true);
    assert.equal(mysql._tables.sessions.get(sid3).status, 'cancelled');
    assert.equal(mysql._tables.sessions.get(sid3).last_reason, 'cancelled_by_teacher');
    const evalCancelled = evaluateMinigameAttempt({ session: mysql._tables.sessions.get(sid3), telemetry: {}, now: nowFn() });
    assert.equal(evalCancelled.ok, false);
    assert.equal(evalCancelled.code, 'session_cancelled');

    // 6) Expiração automática antes de buildTeacherState
    const sExp = await svc.startLessonMinigame(teacherA, { spellId: 'Reparo', studentCharacterIds: [27], maxAttempts: 3 });
    const sidExp = sExp.sessions[0].session_id;
    clockMs += 10 * 60 * 1000; // avança 10 min (> TTL 180s)
    const stateAfterExp = await svc.buildTeacherState(teacherA);
    assert.equal(mysql._tables.sessions.get(sidExp).status, 'expired', 'sessão vencida deve expirar automaticamente');
    assert.equal(stateAfterExp.activeSessions.length, 0);
    assert.ok(stateAfterExp.historySessions.some((s) => s.sessionId === sidExp && s.status === 'expired'));

    // 7) Limpar expiradas remove expired e cancelled, preservando completed
    const sKeep = await svc.startLessonMinigame(teacherA, { spellId: 'Reparo', studentCharacterIds: [27], maxAttempts: 3 });
    mysql._tables.sessions.get(sKeep.sessions[0].session_id).status = 'completed';
    const purge = await svc.purgeExpiredSessions(teacherA, {});
    assert.equal(purge.ok, true);
    assert.equal(purge.deleted, 4, 'deve remover sid1, sid2, sid3 (cancelled) e sidExp (expired)');
    assert.equal(mysql._tables.sessions.size, 1, 'sessão completed deve permanecer');

    // 8) Staff pode remover sessão de outro professor
    const staffDel = await svc.deleteLearningSession(staffTeacher, { sessionId: sKeep.sessions[0].session_id });
    assert.equal(staffDel.ok, true);
    assert.equal(mysql._tables.sessions.size, 0);

    // Auditoria registrada para cancel/resend/purge/delete
    const actions = audits.map((a) => a.action);
    assert.ok(actions.includes('classes.minigame.cancel'));
    assert.ok(actions.includes('classes.minigame.resend'));
    assert.ok(actions.includes('classes.minigame.purge_expired'));
    assert.ok(actions.includes('classes.minigame.delete'));
});

test('database.js: init() reativa automaticamente as 18 lições quando activeCount === 0 && totalCount > 0 (e não mexe se já houver ativa)', async () => {
    const allArchived = CLASSES_CONFIG.lessons.map((l) => ({
        id: l.id, subject_id: l.subjectId, academic_year: l.academicYear,
        lesson_number: l.lessonNumber, title: l.title, description: l.description,
        spell_id: l.spellId, sort_order: l.sortOrder, archived: 1,
    }));
    assert.equal(allArchived.length, 18);

    const mysql1 = createInMemoryMinigameMysql({ initialLessons: allArchived });
    const db1 = createClassesDatabase({ mysql: mysql1, logger: { info() {}, warn() {} } });
    await db1.init();

    const activeAfter = await db1.listLessons();
    assert.equal(activeAfter.length, 18, 'todas as 18 lições arquivadas devem ser reativadas no init()');

    // Quando há pelo menos 1 ativa, init() NÃO deve reativar as outras arquivadas
    const mixed = allArchived.map((l, i) => ({ ...l, archived: i === 0 ? 0 : 1 }));
    const mysql2 = createInMemoryMinigameMysql({ initialLessons: mixed });
    const db2 = createClassesDatabase({ mysql: mysql2, logger: { info() {}, warn() {} } });
    await db2.init();
    assert.equal((await db2.listLessons()).length, 1, 'não deve reativar automaticamente quando activeCount > 0');

    // Action manual reactivateArchivedLessons restaura as restantes
    const manual = await db2.reactivateArchivedLessons();
    assert.equal(manual.affected, 17);
    assert.equal((await db2.listLessons()).length, 18);
});

test('client/main.js: closeMinigame() restaura foco no teacherView quando teacherOpen', () => {
    const clientMainPath = path.join(CLASSES_ROOT, 'client', 'main.js');
    const clientSrc = fs.readFileSync(clientMainPath, 'utf8');
    const events = new Map();
    const webHandlers = new Map();
    const webCalls = [];
    let viewSeq = 0;

    const ctx = vm.createContext({
        Imports: { get: () => ({ logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) }, input: { controls: { acquire: () => ({ release() {} }) } } }) },
        Events: { on: (ev, fn) => events.set(ev, fn), emit() {}, emitServer() {} },
        Web: {
            createView: () => ++viewSeq,
            on: (v, ev, fn) => webHandlers.set(`${v}:${ev}`, fn),
            emit: (v, ev, d) => webCalls.push(['emit', v, ev, d]),
            showView: (v) => webCalls.push(['showView', v]),
            hideView: (v) => webCalls.push(['hideView', v]),
            focusView: (v, f) => webCalls.push(['focusView', v, f]),
        },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(clientSrc, ctx, { filename: clientMainPath });
    events.get('viccs:classes:teacherOpen')('{}'); // view 1
    events.get('viccs:classes:minigame:start')(JSON.stringify({ sessionId: 'mg_1', spellId: 'Lumos' })); // view 2
    webHandlers.get('1:ready')();
    webHandlers.get('2:ready')();
    webCalls.length = 0;

    // Fecha minigame -> foco volta para teacherView (1)
    webHandlers.get('2:close')();
    assert.ok(webCalls.some((c) => c[0] === 'focusView' && c[1] === 1 && c[2] === true), 'deve restaurar Web.focusView(teacherView, true)');

    // Forward de deliverySummary para teacherView
    events.get('viccs:classes:minigame:deliverySummary')(JSON.stringify({ deliveredCount: 1, totalRequested: 2 }));
    assert.ok(webCalls.some((c) => c[0] === 'emit' && c[1] === 1 && c[2] === 'viccs:classes:minigame:deliverySummary'));
});

test('ui/teacher/app.js e ui/minigame/app.js: controles de sessão, limpar expiradas, troca de turma, estado vazio de aulas e guard idempotente', () => {
    const teacherPath = path.join(CLASSES_ROOT, 'ui', 'teacher', 'app.js');
    const teacherSrc = fs.readFileSync(teacherPath, 'utf8');

    const contentEl = createFakeDomElement('div');
    const metaEl = createFakeDomElement('span');
    const closeBtn = createFakeDomElement('button');
    const makeTab = (id) => { const b = createFakeDomElement('button'); b.dataset.tab = id; return b; };
    const turmasTab = makeTab('turmas');
    const calTab = makeTab('calendario');
    const ensinarTab = makeTab('ensinar');

    const webOn = new Map();
    const calls = [];
    const ctx = vm.createContext({
        document: {
            getElementById: (id) => (id === 'tchContent' ? contentEl : (id === 'tchTeacherMeta' ? metaEl : closeBtn)),
            createElement: (tag) => createFakeDomElement(tag),
            createTextNode: (t) => ({ textContent: String(t), children: [] }),
            querySelectorAll: (sel) => (sel === '.tch-tab' ? [turmasTab, calTab, ensinarTab] : []),
            addEventListener() {},
        },
        window: { ViccsOrnaments: { injectFrameCorners() {} }, addEventListener() {} },
        Web: { on: (ev, fn) => webOn.set(ev, fn) },
        callEvent: (name, payload) => calls.push({ name, payload: JSON.parse(payload || '{}') }),
        console,
    });
    vm.runInContext(teacherSrc, ctx, { filename: teacherPath });

    // Calendário sem aulas => estado vazio honesto + botão Reativar Aulas Padrão
    calTab.click();
    webOn.get('viccs:classes:teacher:state')({
        teacher: { displayName: 'Prof. Elias', subjects: ['Feitiços'] },
        subjects: [{ id: 'charms', name: 'Feitiços' }],
        lessons: [],
        spellCatalog: [{ id: 'Lumos', name: 'Lumos', category: 'Utilitária' }],
        offerings: [
            { id: 1, subjectName: 'Feitiços', lessonTitle: 'L1', isMine: true, roster: [{ characterId: 101, characterName: 'Ana', houseLabel: 'Grifinória', academicYear: 1 }] },
            { id: 2, subjectName: 'Feitiços', lessonTitle: 'L2', isMine: true, roster: [{ characterId: 102, characterName: 'Bia', houseLabel: 'Corvinal', academicYear: 1 }] },
        ],
        sessions: [
            { sessionId: 'act_1', studentCharacterId: 101, studentName: 'Ana', spellId: 'Lumos', attemptsUsed: 0, maxAttempts: 3, status: 'waiting' },
            { sessionId: 'exp_1', studentCharacterId: 102, studentName: 'Bia', spellId: 'Reparo', attemptsUsed: 0, maxAttempts: 3, status: 'expired' },
        ],
    });
    const restoreBtn = collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent === 'Reativar Aulas Padrão')[0];
    assert.ok(restoreBtn, 'deve exibir botão Reativar Aulas Padrão quando lessons.length === 0');
    restoreBtn.click();
    assert.ok(calls.some((c) => c.name === 'action' && c.payload.event === 'viccs:classes:lessons:reactivateAll'));

    // Aba Ensinar: botões Reenviar/Cancelar/Remover/Limpar Expiradas + badges Ativas vs Histórico/Expiradas
    ensinarTab.click();
    const btns = collectNodes(contentEl, (n) => n.tagName === 'BUTTON').map((b) => b.textContent);
    assert.ok(btns.includes('Limpar Expiradas'));
    assert.ok(btns.includes('Reenviar'));
    assert.ok(btns.includes('Cancelar'));
    assert.ok(btns.includes('Remover'));
    const badges = collectNodes(contentEl, (n) => String(n.className).includes('tch-badge')).map((b) => b.textContent);
    assert.ok(badges.some((t) => t.startsWith('Ativas (1)')));
    assert.ok(badges.some((t) => t.startsWith('Histórico / Expiradas (1)')));

    // Seleciona aluno Ana na turma 1, troca para turma 2 -> selectedStudents é limpo
    const chkAna = collectNodes(contentEl, (n) => n.tagName === 'INPUT' && n.type === 'checkbox')[0];
    chkAna.checked = true;
    chkAna.dispatchEvent({ type: 'change' });
    const offSel = collectNodes(contentEl, (n) => n.tagName === 'SELECT')[0];
    offSel.value = '2';
    offSel.dispatchEvent({ type: 'change' });
    const chkBia = collectNodes(contentEl, (n) => n.tagName === 'INPUT' && n.type === 'checkbox')[0];
    assert.equal(chkBia.checked, false);

    // Clicar em Start após trocar turma NÃO deve enviar Ana (101)
    const startBtn = collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent.includes('Iniciar Minigame'))[0];
    startBtn.click();
    const startCall = calls.filter((c) => c.payload.event === 'viccs:classes:startLessonMinigame').at(-1);
    assert.deepEqual(startCall.payload.payload.studentCharacterIds, []);

    // Delivery summary honesto aparece
    webOn.get('viccs:classes:minigame:deliverySummary')({ deliveredCount: 1, totalRequested: 2, offlineStudentIds: [999], emitFailedStudentIds: [] });
    const texts = collectNodes(contentEl, (n) => n.textContent).map((n) => n.textContent);
    assert.ok(texts.some((t) => t.includes('1/2 entregue(s)') && t.includes('1 offline')));

    // Action de Cancelar / Remover / Limpar Expiradas / Reenviar disparam eventos corretos
    collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent === 'Limpar Expiradas')[0].click();
    collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent === 'Cancelar')[0].click();
    collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent === 'Reenviar')[0].click();
    collectNodes(contentEl, (n) => n.tagName === 'BUTTON' && n.textContent === 'Remover')[0].click();
    const eventsSent = calls.map((c) => c.payload.event);
    assert.ok(eventsSent.includes('viccs:classes:minigame:clearExpired'));
    assert.ok(eventsSent.includes('viccs:classes:minigame:cancelSession'));
    assert.ok(eventsSent.includes('viccs:classes:minigame:resendSession'));
    assert.ok(eventsSent.includes('viccs:classes:minigame:deleteSession'));

    // Guard idempotente no minigame/app.js
    const mgSrc = fs.readFileSync(path.join(CLASSES_ROOT, 'ui', 'minigame', 'app.js'), 'utf8');
    assert.ok(mgSrc.includes('__viccsClassesMinigameListenersBound'));
    assert.ok(mgSrc.includes('lastResultKey'));
});
