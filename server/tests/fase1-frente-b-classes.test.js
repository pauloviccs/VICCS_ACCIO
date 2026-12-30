// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Fase 1 · Frente B (viccs-classes, Painel
// do Aluno, Jornada Read-Only & Cerimônia botão manual)
// Arquivo: server/tests/fase1-frente-b-classes.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SERVER_ROOT = path.resolve(__dirname, '..');
const CLASSES_ROOT = path.join(SERVER_ROOT, 'resources', 'viccs-classes');
const UI_ROOT = path.join(SERVER_ROOT, 'resources', 'viccs-ui');

const { createClassesDatabase } = require(path.join(CLASSES_ROOT, 'server', 'database'));
const {
    createClassesService,
    LESSON_ICON_CATALOG,
    validateLessonIcon,
} = require(path.join(CLASSES_ROOT, 'server', 'service'));
const { createStudentJourneyService } = require(path.join(UI_ROOT, 'server', 'student-journey-service'));

const CLASSES_CONFIG = require(path.join(CLASSES_ROOT, 'config', 'default.json'));
const PATHS_CONFIG = require(path.join(CLASSES_ROOT, 'config', 'spell-paths.json'));

function createInMemoryClassesMysql() {
    const migrations = [];
    const teachers = new Map();
    const subjects = new Map();
    const lessons = new Map();
    const offerings = new Map();
    const enrollments = new Map();
    const completions = new Map();
    const makeups = [];
    const pointEntries = [];
    const sessions = new Map();
    let offerSeq = 1;

    return {
        migrations,
        _tables: { teachers, subjects, lessons, offerings, enrollments, completions, makeups, pointEntries, sessions },
        async migrate(stream, list) {
            migrations.push({ stream, list });
        },
        async insert(sql, params) {
            if (sql.includes('INSERT INTO viccs_class_offerings')) {
                const id = offerSeq++;
                const [
                    term_id, subject_id, lesson_id, academic_year,
                    teacher_character_id, teacher_name, starts_at,
                    duration_minutes, room, allowed_houses_json,
                    max_seats, materials_text, status,
                ] = params;
                offerings.set(id, {
                    id, term_id, subject_id, lesson_id, academic_year,
                    teacher_character_id, teacher_name, starts_at,
                    duration_minutes, room, allowed_houses_json,
                    max_seats, materials_text, status, cancel_reason: '',
                });
                return id;
            }
            return 1;
        },
        async single(sql, params) {
            if (sql.includes('FROM viccs_class_teachers')) {
                const row = teachers.get(Number(params[0]));
                if (!row) return null;
                if (sql.includes('active = 1') && Number(row.active) !== 1) return null;
                return { ...row };
            }
            if (sql.includes('FROM viccs_class_lessons')) {
                const row = lessons.get(String(params[0]));
                return row ? { ...row } : null;
            }
            if (sql.includes('FROM viccs_class_offerings')) {
                const row = offerings.get(Number(params[0]));
                return row ? { ...row } : null;
            }
            if (sql.includes('COUNT(*) AS cnt FROM viccs_class_enrollments')) {
                const oid = Number(params[0]);
                const cnt = [...enrollments.values()].filter((e) => e.offering_id === oid && e.attendance_status !== 'withdrawn').length;
                return { cnt };
            }
            if (sql.includes('FROM viccs_class_learning_sessions')) {
                const row = sessions.get(String(params[0]));
                return row ? { ...row } : null;
            }
            return null;
        },
        async query(sql, params = []) {
            if (sql.includes('INSERT INTO viccs_class_subjects')) {
                const [id, name, short_name, icon, description, sort_order] = params;
                subjects.set(id, { id, name, short_name, icon, description, sort_order });
                return [];
            }
            if (sql.includes('INSERT IGNORE INTO viccs_class_lessons')) {
                const [id, subject_id, academic_year, lesson_number, title, description, spell_id, sort_order] = params;
                // INSERT IGNORE: NÃO sobrescreve linha já existente (inclusive archived = 1!)
                if (!lessons.has(id)) {
                    lessons.set(id, {
                        id, subject_id, academic_year, lesson_number,
                        title, description, spell_id, icon: null, sort_order, archived: 0,
                    });
                }
                return [];
            }
            if (sql.includes('INSERT INTO viccs_class_lessons')) {
                const [id, subject_id, academic_year, lesson_number, title, description, spell_id, icon, sort_order] = params;
                lessons.set(id, {
                    id, subject_id, academic_year, lesson_number,
                    title, description, spell_id, icon, sort_order, archived: 0,
                });
                return [];
            }
            if (sql.includes('UPDATE viccs_class_lessons SET archived = 1')) {
                const row = lessons.get(String(params[0]));
                if (row) row.archived = 1;
                return [];
            }
            if (sql.includes('UPDATE viccs_class_lessons SET')) {
                const [subject_id, academic_year, lesson_number, title, description, spell_id, icon, id] = params;
                const row = lessons.get(String(id));
                if (row) {
                    Object.assign(row, { subject_id, academic_year, lesson_number, title, description, spell_id, icon });
                }
                return [];
            }
            if (sql.includes('FROM viccs_class_subjects')) {
                return [...subjects.values()].sort((a, b) => a.sort_order - b.sort_order);
            }
            if (sql.includes('FROM viccs_class_lessons')) {
                let rows = [...lessons.values()];
                if (sql.includes('COALESCE(archived, 0) = 0')) {
                    rows = rows.filter((r) => Number(r.archived || 0) === 0);
                }
                if (sql.includes('academic_year = ?')) {
                    rows = rows.filter((r) => Number(r.academic_year) === Number(params[0]));
                }
                return rows.map((r) => ({ ...r }));
            }
            if (sql.includes('UPDATE viccs_class_offerings SET')) {
                const [
                    subject_id, lesson_id, academic_year, starts_at,
                    duration_minutes, room, allowed_houses_json,
                    max_seats, materials_text, status, cancel_reason, id,
                ] = params;
                const row = offerings.get(Number(id));
                if (row) {
                    Object.assign(row, {
                        subject_id, lesson_id, academic_year, starts_at,
                        duration_minutes, room, allowed_houses_json,
                        max_seats, materials_text, status, cancel_reason,
                    });
                }
                return [];
            }
            if (sql.includes('FROM viccs_class_offerings')) {
                let rows = [...offerings.values()];
                let idx = 0;
                if (sql.includes('teacher_character_id = ?')) {
                    const tid = Number(params[idx++]);
                    rows = rows.filter((o) => Number(o.teacher_character_id) === tid);
                }
                if (sql.includes('academic_year = ?')) {
                    const yr = Number(params[idx++]);
                    rows = rows.filter((o) => Number(o.academic_year) === yr);
                }
                if (sql.includes("status <> 'cancelled'")) {
                    rows = rows.filter((o) => o.status !== 'cancelled');
                }
                return rows.map((o) => ({ ...o }));
            }
            if (sql.includes('INSERT INTO viccs_class_enrollments')) {
                const [offering_id, character_id, character_name, house, academic_year, attendance_status] = params;
                enrollments.set(`${offering_id}:${character_id}`, {
                    offering_id, character_id, character_name, house, academic_year, attendance_status,
                });
                return [];
            }
            if (sql.includes('DELETE FROM viccs_class_enrollments')) {
                enrollments.delete(`${Number(params[0])}:${Number(params[1])}`);
                return [];
            }
            if (sql.includes('FROM viccs_class_enrollments WHERE offering_id = ?')) {
                const oid = Number(params[0]);
                return [...enrollments.values()].filter((e) => e.offering_id === oid);
            }
            if (sql.includes('FROM viccs_class_enrollments WHERE character_id = ?')) {
                const cid = Number(params[0]);
                return [...enrollments.values()].filter((e) => e.character_id === cid);
            }
            if (sql.includes('FROM viccs_class_completions')) {
                const cid = Number(params[0]);
                return [...completions.values()].filter((c) => c.character_id === cid);
            }
            if (sql.includes('INSERT INTO viccs_class_completions')) {
                const [character_id, lesson_id, subject_id, offering_id, completion_type, teacher_name] = params;
                const k = `${character_id}:${lesson_id}`;
                if (!completions.has(k)) {
                    completions.set(k, {
                        character_id, lesson_id, subject_id, offering_id, completion_type, teacher_name,
                        completed_at: new Date().toISOString(),
                    });
                }
                return [];
            }
            if (sql.includes('FROM viccs_class_makeups')) {
                return makeups.filter((m) => m.character_id === Number(params[0]));
            }
            if (sql.includes('INSERT INTO viccs_class_makeups')) {
                const [character_id, term_id, subject_id, lesson_id, tutor_label] = params;
                makeups.push({ id: makeups.length + 1, character_id, term_id, subject_id, lesson_id, tutor_label, created_at: new Date().toISOString() });
                return [];
            }
            if (sql.includes('FROM viccs_house_point_entries')) {
                return pointEntries.filter((p) => p.student_character_id === Number(params[0]));
            }
            if (sql.includes('FROM viccs_class_teachers')) {
                return [...teachers.values()].filter((t) => Number(t.active) === 1);
            }
            if (sql.includes('INSERT INTO viccs_class_teachers')) {
                const [character_id, account_id, display_name, subjects_json, office_room, bio, era_id, active, assigned_by] = params;
                teachers.set(Number(character_id), { character_id, account_id, display_name, subjects_json, office_room, bio, era_id, active, assigned_by });
                return [];
            }
            if (sql.includes('FROM viccs_class_learning_sessions')) {
                return [...sessions.values()].filter((s) => Number(s.teacher_character_id) === Number(params[0]));
            }
            return [];
        },
    };
}

function fwUrlToDiskPath(url) {
    if (url.startsWith('fw://resources/viccs-classes/')) {
        return path.join(CLASSES_ROOT, url.slice('fw://resources/viccs-classes/'.length).replace(/\//g, path.sep));
    }
    if (url.startsWith('fw://resources/viccs-ui/')) {
        return path.join(UI_ROOT, url.slice('fw://resources/viccs-ui/'.length).replace(/\//g, path.sep));
    }
    throw new Error(`URL não permitida: ${url}`);
}

test('Migration v3 (icon/archived) + CRUD completo de aulas + allowlist de ícones HL + soft-delete não ressuscita no restart', async () => {
    const mysql = createInMemoryClassesMysql();
    const db = createClassesDatabase({ mysql, logger: { info() {} } });
    await db.init();

    // Verifica migration v3 com icon e archived
    const v3 = mysql.migrations[0].list.find((m) => m.version === 3);
    assert.ok(v3, 'Migration v3 deve existir');
    const joined = v3.statements.join('\n');
    assert.match(joined, /ADD COLUMN IF NOT EXISTS icon VARCHAR\(255\) DEFAULT NULL/i);
    assert.match(joined, /ADD COLUMN IF NOT EXISTS archived TINYINT\(1\) NOT NULL DEFAULT 0/i);

    // Todos os ícones da allowlist existem no disco
    assert.ok(LESSON_ICON_CATALOG.length >= 10);
    for (const ic of LESSON_ICON_CATALOG) {
        const disk = fwUrlToDiskPath(ic.url);
        assert.ok(fs.existsSync(disk), `Ícone da allowlist ausente no disco: ${disk}`);
    }
    assert.equal(validateLessonIcon('https://evil.example/x.png').ok, false);
    assert.equal(validateLessonIcon('fw://resources/viccs-classes/ui/assets/hl/../../secret.png').ok, false);
    assert.equal(validateLessonIcon(LESSON_ICON_CATALOG[0].url).ok, true);
    assert.equal(validateLessonIcon(null).ok, true);

    await db.seedCatalog(CLASSES_CONFIG.subjects, CLASSES_CONFIG.lessons);

    const audits = [];
    const emitted = [];
    const teacherPlayer = { id: 1, _char: { id: 10, name: 'Profa. Minerva', house: 'gryffindor', academicYear: 7 } };
    const studentPlayer = { id: 2, _char: { id: 20, name: 'Aluno Novo', house: 'gryffindor', academicYear: 1 } };
    await db.upsertTeacher({ characterId: 10, displayName: 'Profa. Minerva', subjects: ['charms'], active: true });

    const svc = createClassesService({
        database: db,
        config: CLASSES_CONFIG,
        pathsConfig: PATHS_CONFIG,
        getCoreApi: () => ({ characters: { active: (p) => p?._char || null } }),
        getAuditApi: () => ({ async record(entry) { audits.push(entry); } }),
        events: { emit: (ev, payload) => emitted.push({ ev, payload }) },
    });

    // Aluno não pode criar nem deletar
    assert.equal((await svc.createLesson(studentPlayer, { subjectId: 'charms', title: 'Hack' })).ok, false);
    assert.equal((await svc.deleteLesson(studentPlayer, { lessonId: 'charms-1-1' })).ok, false);

    // Ícone fora da allowlist é recusado no createLesson e updateLesson
    const badIconCreate = await svc.createLesson(teacherPlayer, {
        subjectId: 'charms',
        title: 'Aula Inválida',
        icon: 'https://evil.example/icon.png',
    });
    assert.equal(badIconCreate.ok, false);
    assert.equal(badIconCreate.reason, 'invalid_icon');

    const badIconUpd = await svc.updateLesson(teacherPlayer, {
        lessonId: 'charms-1-1',
        title: 'Tentativa',
        icon: 'fw://resources/unknown/foo.png',
    });
    assert.equal(badIconUpd.ok, false);
    assert.equal(badIconUpd.reason, 'invalid_icon');

    // Criar aula válida com ícone HL da allowlist
    const chosenIcon = LESSON_ICON_CATALOG[5].url;
    const created = await svc.createLesson(teacherPlayer, {
        lessonId: 'charms-1-custom',
        subjectId: 'charms',
        academicYear: 1,
        lessonNumber: 4,
        title: 'Levitação Avançada',
        description: 'Controle preciso de trajetória e altitude.',
        spellId: 'Wingardium',
        icon: chosenIcon,
    });
    assert.equal(created.ok, true);
    assert.equal(created.lesson.icon, chosenIcon);
    assert.ok(audits.some((a) => a.action === 'classes.lesson.create'));
    assert.ok(emitted.some((e) => e.ev === 'viccs:classes:curriculumUpdated' && e.payload.action === 'create'));

    // Atualizar título e ícone
    const newIcon = LESSON_ICON_CATALOG[1].url;
    const updated = await svc.updateLesson(teacherPlayer, {
        lessonId: 'charms-1-custom',
        title: 'Levitação Revisada',
        icon: newIcon,
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.lesson.title, 'Levitação Revisada');
    assert.equal(updated.lesson.icon, newIcon);
    assert.ok(emitted.some((e) => e.ev === 'viccs:classes:curriculumUpdated' && e.payload.action === 'update'));

    // Soft-delete (archived = 1) de uma aula do seed oficial ('charms-1-1')
    const archived = await svc.deleteLesson(teacherPlayer, { lessonId: 'charms-1-1' });
    assert.equal(archived.ok, true);
    assert.equal(archived.lesson.archived, true);
    assert.equal(mysql._tables.lessons.get('charms-1-1').archived, 1);
    assert.ok(audits.some((a) => a.action === 'classes.lesson.archive'));
    assert.ok(emitted.some((e) => e.ev === 'viccs:classes:curriculumUpdated' && e.payload.action === 'archive'));

    // Simula restart do servidor: seedCatalog com INSERT IGNORE NÃO ressuscita 'charms-1-1'
    await db.seedCatalog(CLASSES_CONFIG.subjects, CLASSES_CONFIG.lessons);
    assert.equal(mysql._tables.lessons.get('charms-1-1').archived, 1);
    const teacherState = await svc.buildTeacherState(teacherPlayer);
    assert.equal(teacherState.lessons.some((l) => l.id === 'charms-1-1'), false, 'Aula arquivada não deve aparecer para o professor');
    assert.equal(teacherState.lessons.some((l) => l.id === 'charms-1-custom'), true);
    assert.ok(Array.isArray(teacherState.iconCatalog) && teacherState.iconCatalog.length >= 10);

    const studentState = await svc.buildStudentState(studentPlayer);
    const charmsSubj = studentState.myClasses.subjects.find((s) => s.id === 'charms');
    assert.equal(charmsSubj.lessons.some((l) => l.id === 'charms-1-1'), false, 'Aula arquivada não deve aparecer para o aluno');
    assert.equal(charmsSubj.lessons.find((l) => l.id === 'charms-1-custom').icon, newIcon);
});

test('provider-action ponta a ponta (viccs-classes:classes), academicYear/allowedHouses e bloqueio duplo de sendToCommonRooms', async () => {
    const mysql = createInMemoryClassesMysql();
    const serverMainPath = path.join(CLASSES_ROOT, 'server', 'main.js');
    const serverSrc = fs.readFileSync(serverMainPath, 'utf8');

    const bookProviders = new Map();
    const clientEvents = new Map();
    const serverEvents = [];
    const notifies = [];
    const ceremonyCalls = [];

    const teacherPlayer = { id: 1, connected: true, nickname: 'Prof. Elias', emit() {}, _char: { id: 10, name: 'Prof. Elias', house: 'ravenclaw', academicYear: 7 } };
    const studentGryff = { id: 2, connected: true, nickname: 'Harry', emit() {}, _char: { id: 20, name: 'Harry', house: 'gryffindor', academicYear: 2 } };
    const studentSlyth = { id: 3, connected: true, nickname: 'Draco', emit() {}, _char: { id: 30, name: 'Draco', house: 'slytherin', academicYear: 2 } };

    const mockExports = {
        'hmp-lib': { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } },
        'hmp-mysql': mysql,
        'hmp-core': { characters: { active: (p) => p?._char || null } },
        'hmp-houses': { points: { standings: async () => [{ house: 'gryffindor', points: 40 }] } },
        'viccs-core': { xp: { get: async () => ({ level: 2, xpTotal: 120, xpIntoLevel: 20, xpForNextLevel: 175, xpPct: 11 }) } },
        'viccs-ui': {
            book: {
                registerPageProvider(spec) {
                    const key = `${spec.resource || 'custom'}:${spec.id}`;
                    bookProviders.set(key, spec);
                },
            },
            hub: { registerDestination() {} },
            notify: (p, payload) => notifies.push({ playerId: p.id, ...payload }),
        },
        'viccs-spells': { spells: { getCatalog: () => [] } },
        'viccs-sorting': {
            ceremony: {
                queue: {
                    getCeremonyView: async () => ({ ceremony: { id: 9, status: 'active' }, queue: [], eligibleStudents: [] }),
                    createDraft: async (args) => { ceremonyCalls.push(['createDraft', args]); return { ok: true, queue: [] }; },
                    sendSortedToCommonRooms: async (args) => { ceremonyCalls.push(['sendRooms', args]); return { ok: true, sent: [20] }; },
                    end: async (args) => { ceremonyCalls.push(['end', args]); return { ok: true, sortedCount: 1 }; },
                },
            },
        },
    };

    const registeredExports = new Map();
    const ctx = vm.createContext({
        require: (id) => (id.startsWith('.') ? require(path.resolve(path.dirname(serverMainPath), id)) : require(id)),
        __dirname: path.dirname(serverMainPath),
        __filename: serverMainPath,
        Imports: { get: (name) => mockExports[name] || null },
        Exports: { register: (name, val) => registeredExports.set(name, val) },
        Events: {
            on() {},
            onClient(ev, fn) { clientEvents.set(ev, fn); },
            emit(ev, payload) { serverEvents.push({ ev, payload }); },
        },
        Player: { all: () => [teacherPlayer, studentGryff, studentSlyth] },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(serverSrc, ctx, { filename: serverMainPath });
    await new Promise((r) => setTimeout(r, 30));

    // Cadastra professor
    await registeredExports.get('teachers').assignTeacher(teacherPlayer, { characterId: 10, displayName: 'Prof. Elias', subjects: ['charms'] });

    // 1) Verifica provider registrado EXATAMENTE como 'viccs-classes:classes' com onAction
    const provider = bookProviders.get('viccs-classes:classes');
    assert.ok(provider, 'Provider deve estar registrado sob viccs-classes:classes');
    assert.equal(typeof provider.onAction, 'function');

    // 2) Criar sessão com academicYear = 2 e allowedHouses = ['gryffindor', 'ravenclaw'] (não forçado 1 / all)
    const futureIso = new Date(Date.now() + 86400000).toISOString();
    const offRes = await registeredExports.get('classes').createOffering(teacherPlayer, {
        subjectId: 'charms',
        lessonId: 'charms-1-1',
        academicYear: 2,
        allowedHouses: ['gryffindor', 'ravenclaw'],
        room: 'Sala de Feitiços',
        startsAt: futureIso,
        durationMinutes: 60,
        maxSeats: 15,
    });
    assert.equal(offRes.ok, true);
    assert.equal(offRes.offering.academic_year, 2);
    assert.deepEqual(JSON.parse(offRes.offering.allowed_houses_json), ['gryffindor', 'ravenclaw']);
    assert.ok(serverEvents.some((e) => e.ev === 'viccs:classes:curriculumUpdated' && e.payload.action === 'offering_created'));

    // 3) Inscrição via provider-action: Grifinória aceito, Sonserina recusado pela restrição de casa
    const enrollOk = await provider.onAction(studentGryff, {
        actionId: 'viccs:classes:enroll',
        payload: { offeringId: offRes.offering.id },
    });
    assert.equal(enrollOk.ok, true);

    const enrollDenied = await provider.onAction(studentSlyth, {
        actionId: 'viccs:classes:enroll',
        payload: { offeringId: offRes.offering.id },
    });
    assert.equal(enrollDenied.ok, false);
    assert.equal(enrollDenied.reason, 'house_restricted');

    // Cancelar inscrição via provider-action
    const unenrollOk = await provider.onAction(studentGryff, {
        actionId: 'viccs:classes:unenroll',
        payload: { offeringId: offRes.offering.id },
    });
    assert.equal(unenrollOk.ok, true);

    // 4) Cerimônia: bloqueio server-side de sendToCommonRooms
    clientEvents.get('viccs:classes:ceremony:sendRooms')(teacherPlayer, JSON.stringify({ ceremonyId: 9 }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ceremonyCalls.some((c) => c[0] === 'sendRooms'), false, 'Disparo manual sendRooms deve ser bloqueado no servidor');
    assert.ok(notifies.some((n) => n.playerId === 1 && n.message.includes('desativado')));

    clientEvents.get('viccs:classes:ceremony:createDraft')(teacherPlayer, JSON.stringify({ studentCharacterIds: [20], sendToCommonRoomsOnEnd: true }));
    clientEvents.get('viccs:classes:ceremony:end')(teacherPlayer, JSON.stringify({ ceremonyId: 9, sendToCommonRooms: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ceremonyCalls.find((c) => c[0] === 'createDraft')[1].sendToCommonRoomsOnEnd, false);
    assert.equal(ceremonyCalls.find((c) => c[0] === 'end')[1].sendToCommonRooms, false);

    // 5) Checagem estática das UIs (sem botão manual / checkbox e sem classes-forward / callEvent morto)
    const teacherAppSrc = fs.readFileSync(path.join(CLASSES_ROOT, 'ui', 'teacher', 'app.js'), 'utf8');
    assert.equal(teacherAppSrc.includes('Enviar alunos às salas comunais ao encerrar'), false);
    assert.equal(teacherAppSrc.includes('Enviar às Casas'), false);
    assert.equal(teacherAppSrc.includes('viccs:classes:ceremony:sendRooms'), false);
    assert.ok(teacherAppSrc.includes('academicYear: Number(yearSel.value)'));
    assert.ok(teacherAppSrc.includes('allowedHouses: housePicker.getValue()'));

    const classesTabSrc = fs.readFileSync(path.join(UI_ROOT, 'ui', 'book', 'classes-tab.js'), 'utf8');
    assert.equal(classesTabSrc.includes('classes-forward'), false, 'classes-tab.js não deve usar classes-forward morto');
    assert.equal(classesTabSrc.includes("callEvent("), false, 'classes-tab.js não deve usar callEvent direto');
    assert.ok(classesTabSrc.includes("action: 'provider-action'"));
    assert.ok(classesTabSrc.includes("providerId: PROVIDER_ID"));
    assert.ok(classesTabSrc.includes("viccs-classes:classes"));
    assert.ok(classesTabSrc.includes('scrollIntoView'));
});

test('student-journey-service: agregação read-only completa + tolerância a falha parcial via Promise.allSettled', async () => {
    const player = { id: 7, nickname: 'Luna' };
    const activeChar = { id: 42, name: 'Luna Lovegood', house: 'ravenclaw', academicYear: 2 };

    // Cenário 1: Todos os 8 recursos disponíveis
    const fullApis = {
        'viccs-classes': {
            classes: {
                buildStudentState: async () => ({
                    register: { name: 'Luna Lovegood', house: 'ravenclaw', academicYear: 2, level: 3 },
                    myClasses: { summary: { completed: 4, totalGiven: 6, totalProgram: 18, pct: 67, missed: 2, upcoming: 12 } },
                    offerings: { myEnrollments: [], openOfferings: [{ id: 10 }] },
                    makeup: { pagesRemaining: 5, pagesTotal: 6 },
                }),
            },
        },
        'viccs-core': {
            xp: { get: async () => ({ level: 4, xpTotal: 520, xpIntoLevel: 95, xpForNextLevel: 325, xpPct: 29 }) },
        },
        'hmp-houses': {
            points: {
                standings: async () => [
                    { house: 'gryffindor', points: 110 },
                    { house: 'ravenclaw', points: 145 },
                    { house: 'slytherin', points: 90 },
                ],
            },
        },
        'viccs-characters': {
            profiles: { get: async () => ({ display_name: 'Luna Lovegood', house: 'ravenclaw', academic_year: 2 }) },
            wands: { get: async () => ({ wood: 'Salgueiro', core: 'Pelo de Unicórnio' }) },
        },
        'viccs-spells': {
            spells: {
                getState: async () => ({ learned: ['Lumos', 'Reparo', 'Wingardium'] }),
                getCatalog: () => new Array(39).fill({ id: 'x' }),
            },
        },
        'viccs-quests': {
            quests: {
                getState: async () => ({
                    journeyCompleted: false,
                    activeQuest: { id: 'q2', title: 'Materiais do 1º Ano', objective: 'Visite o Beco Diagonal.' },
                }),
            },
        },
        'viccs-collectibles': {
            collectibles: { getProgress: async () => ({ overall: { done: 12, total: 60, pct: 20 } }) },
        },
        'viccs-talents': {
            talents: {
                getPlayerState: async (_cid, opts) => {
                    assert.equal(opts.level, 4, 'talents deve receber o level vindo de viccs-core');
                    return { pointsEarned: 3, pointsSpent: 1, pointsRemaining: 2 };
                },
            },
        },
    };

    const svcFull = createStudentJourneyService({
        getCoreApi: () => ({ characters: { active: () => activeChar } }),
        getOptApi: (name) => fullApis[name] || null,
    });
    const j = await svcFull.buildJourney(player);
    assert.equal(j.available, true);
    assert.equal(j.character.houseLabel, 'Corvinal');
    assert.equal(j.character.wandSummary, 'Salgueiro · Pelo de Unicórnio');
    assert.equal(j.houseStanding.rank, 1);
    assert.equal(j.houseStanding.points, 145);
    assert.equal(j.progression.level, 4);
    assert.equal(j.classes.completed, 4);
    assert.equal(j.spells.learnedCount, 3);
    assert.equal(j.spells.totalCatalog, 39);
    assert.equal(j.quest.activeTitle, 'Materiais do 1º Ano');
    assert.equal(j.collectibles.pct, 20);
    assert.equal(j.talents.pointsRemaining, 2);
    assert.ok(j.nextSteps.length >= 2 && j.nextSteps.length <= 4);
    assert.ok(Object.values(j.sources).every((s) => s === 'ok'));

    // Cenário 2: Falha parcial (quests rejeita, collectibles rejeita, talents indisponível)
    const partialApis = {
        ...fullApis,
        'viccs-quests': { quests: { getState: async () => { throw new Error('DB timeout'); } } },
        'viccs-collectibles': { collectibles: { getProgress: async () => { throw new Error('Unavailable'); } } },
        'viccs-talents': null,
    };
    const svcPartial = createStudentJourneyService({
        getCoreApi: () => ({ characters: { active: () => activeChar } }),
        getOptApi: (name) => partialApis[name] || null,
    });
    const jp = await svcPartial.buildJourney(player);
    assert.equal(jp.available, true);
    assert.equal(jp.sources.quests, 'error');
    assert.equal(jp.sources.collectibles, 'error');
    assert.equal(jp.sources.talents, 'unavailable');
    assert.equal(jp.sources.classes, 'ok');
    assert.equal(jp.sources.xp, 'ok');
    assert.equal(jp.collectibles.pct, 0);
    assert.equal(jp.quest.activeTitle, null);
    assert.equal(jp.progression.level, 4);
});
