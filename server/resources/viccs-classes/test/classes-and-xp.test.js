'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createXpService, computeLevelFromTotalXp, xpRequiredForNextLevel, loadXpConfig } = require('../../viccs-core/server/xpService');
const { createHubService } = require('../../viccs-ui/server/hub-snapshot');
const { createClassesService } = require('../server/service');

const CLASSES_ROOT = path.resolve(__dirname, '..');
const SPELLS_CATALOG = require('../../viccs-spells/config/default.json').catalog;
const CLASSES_CONFIG = require('../config/default.json');
const PATHS_CONFIG = require('../config/spell-paths.json');

function createMockXpDb() {
    const profiles = new Map();
    const ledger = new Map();
    return {
        async getCharacterXp(cid) {
            return profiles.get(Number(cid)) || null;
        },
        async getXpLedgerByReference(ref) {
            return ledger.get(String(ref)) || null;
        },
        async recordXpGrantAtomic(entry) {
            if (ledger.has(entry.reference)) return { duplicate: true };
            ledger.set(entry.reference, { id: ledger.size + 1, ...entry });
            profiles.set(Number(entry.characterId), {
                character_id: Number(entry.characterId),
                xp_total: entry.xpTotalAfter,
                level: entry.levelAfter,
            });
            return { duplicate: false };
        },
        async listXpHistory(cid) {
            return [...ledger.values()].filter((r) => r.characterId === Number(cid)).reverse();
        },
    };
}

function createMockClassesDb() {
    const teachers = new Map();
    const subjects = CLASSES_CONFIG.subjects.map((s) => ({
        id: s.id, name: s.name, short_name: s.shortName, icon: s.icon, description: s.description, sort_order: s.sortOrder,
    }));
    const lessons = CLASSES_CONFIG.lessons.map((l) => ({
        id: l.id, subject_id: l.subjectId, academic_year: l.academicYear, lesson_number: l.lessonNumber,
        title: l.title, description: l.description, spell_id: l.spellId, sort_order: l.sortOrder,
    }));
    let offerSeq = 1;
    const offerings = new Map();
    const enrollments = new Map(); // `${offerId}:${charId}`
    const completions = new Map(); // `${charId}:${lessonId}`
    const makeups = [];
    const sessions = new Map();
    const pointEntries = [];

    return {
        async getTeacher(cid) { const t = teachers.get(Number(cid)); return (t && t.active) ? t : null; },
        async listTeachers() { return [...teachers.values()].filter((t) => t.active); },
        async upsertTeacher(t) {
            const row = {
                character_id: Number(t.characterId), account_id: t.accountId, display_name: t.displayName,
                subjects_json: JSON.stringify(t.subjects || []), office_room: t.officeRoom || '',
                bio: t.bio || '', era_id: t.eraId || 'post-war-2000s', active: t.active ? 1 : 0,
            };
            teachers.set(row.character_id, row);
            return row;
        },
        async listSubjects() { return subjects; },
        async listLessons(year) { return year ? lessons.filter((l) => l.academic_year === Number(year)) : lessons; },
        async getOffering(id) { return offerings.get(Number(id)) || null; },
        async listOfferings({ teacherCharacterId, academicYear, includeCancelled = true } = {}) {
            return [...offerings.values()].filter((o) => {
                if (teacherCharacterId && o.teacher_character_id !== Number(teacherCharacterId)) return false;
                if (academicYear && o.academic_year !== Number(academicYear)) return false;
                if (!includeCancelled && o.status === 'cancelled') return false;
                return true;
            });
        },
        async createOffering(o) {
            const id = offerSeq++;
            const row = {
                id, term_id: o.termId, subject_id: o.subjectId, lesson_id: o.lessonId,
                academic_year: o.academicYear, teacher_character_id: o.teacherCharacterId,
                teacher_name: o.teacherName, starts_at: o.startsAt, duration_minutes: o.durationMinutes,
                room: o.room, allowed_houses_json: JSON.stringify(o.allowedHouses),
                max_seats: o.maxSeats, materials_text: o.materialsText || '', status: o.status || 'open', cancel_reason: '',
            };
            offerings.set(id, row);
            return row;
        },
        async updateOffering(id, patch) {
            const cur = offerings.get(Number(id));
            const next = {
                ...cur, subject_id: patch.subjectId, lesson_id: patch.lessonId,
                academic_year: patch.academicYear, starts_at: patch.startsAt,
                duration_minutes: patch.durationMinutes, room: patch.room,
                allowed_houses_json: JSON.stringify(patch.allowedHouses),
                max_seats: patch.maxSeats, materials_text: patch.materialsText,
                status: patch.status, cancel_reason: patch.cancelReason,
            };
            offerings.set(Number(id), next);
            return next;
        },
        async listEnrollmentsForOffering(oid) {
            return [...enrollments.values()].filter((e) => e.offering_id === Number(oid));
        },
        async listEnrollmentsForCharacter(cid) {
            return [...enrollments.values()].filter((e) => e.character_id === Number(cid));
        },
        async countEnrollmentsForOffering(oid) {
            return [...enrollments.values()].filter((e) => e.offering_id === Number(oid) && e.attendance_status !== 'withdrawn').length;
        },
        async upsertEnrollment(e) {
            enrollments.set(`${e.offeringId}:${e.characterId}`, {
                offering_id: Number(e.offeringId), character_id: Number(e.characterId),
                character_name: e.characterName, house: e.house, academic_year: e.academicYear,
                attendance_status: e.attendanceStatus,
            });
        },
        async deleteEnrollment(oid, cid) { enrollments.delete(`${oid}:${cid}`); },
        async listCompletionsForCharacter(cid) {
            return [...completions.values()].filter((c) => c.character_id === Number(cid));
        },
        async upsertCompletion(c) {
            const k = `${c.characterId}:${c.lessonId}`;
            if (!completions.has(k)) {
                completions.set(k, {
                    character_id: Number(c.characterId), lesson_id: c.lessonId, subject_id: c.subjectId,
                    offering_id: c.offeringId, completion_type: c.completionType, teacher_name: c.teacherName,
                    completed_at: new Date().toISOString(),
                });
            }
        },
        async listMakeupsForCharacter(cid, termId) {
            return makeups.filter((m) => m.character_id === Number(cid) && (!termId || m.term_id === termId));
        },
        async insertMakeup(m) {
            makeups.push({
                id: makeups.length + 1, character_id: Number(m.characterId), term_id: m.termId,
                subject_id: m.subjectId, lesson_id: m.lessonId, tutor_label: m.tutorLabel,
                created_at: new Date().toISOString(),
            });
        },
        async createLearningSession(s) {
            const row = {
                session_id: s.sessionId, offering_id: s.offeringId, lesson_id: s.lessonId,
                spell_id: s.spellId, teacher_character_id: s.teacherCharacterId,
                student_character_id: s.studentCharacterId, student_name: s.studentName,
                is_practice: s.isPractice ? 1 : 0, attempts_used: s.attemptsUsed,
                max_attempts: s.maxAttempts, status: s.status, last_reason: s.lastReason,
                expires_at: s.expiresAt,
            };
            sessions.set(s.sessionId, row);
            return row;
        },
        async getLearningSession(sid) { return sessions.get(sid) || null; },
        async updateLearningSession(sid, patch) {
            const next = { ...sessions.get(sid), attempts_used: patch.attemptsUsed, status: patch.status, last_reason: patch.lastReason };
            sessions.set(sid, next);
            return next;
        },
        async listLearningSessionsForTeacher(tcid) {
            return [...sessions.values()].filter((s) => s.teacher_character_id === Number(tcid));
        },
        async insertHousePointEntry(e) {
            pointEntries.push({
                id: pointEntries.length + 1, term_id: e.termId, house: e.house,
                student_character_id: e.studentCharacterId, student_name: e.studentName,
                actor_character_id: e.actorCharacterId, actor_name: e.actorName,
                actor_role: e.actorRole, amount: e.amount, reason: e.reason,
                offering_id: e.offeringId, reference: e.reference, created_at: new Date().toISOString(),
            });
        },
        async listHousePointEntriesForStudent(cid) {
            return pointEntries.filter((p) => p.student_character_id === Number(cid));
        },
    };
}

test('XP: curva de nível configurável em viccs-xp.json, idempotência e fontes futuras prontas', async () => {
    const cfg = loadXpConfig();
    assert.equal(cfg.curve.baseLevelXp, 100);
    assert.equal(cfg.curve.stepXpPerLevel, 75);
    assert.equal(cfg.sources.spell_learned.defaultAmount, 50);
    assert.equal(cfg.sources.lesson_completed.defaultAmount, 40);

    assert.equal(xpRequiredForNextLevel(1, cfg), 100);
    assert.equal(xpRequiredForNextLevel(2, cfg), 175);
    assert.equal(computeLevelFromTotalXp(0, cfg).level, 1);
    assert.equal(computeLevelFromTotalXp(100, cfg).level, 2);
    assert.equal(computeLevelFromTotalXp(275, cfg).level, 3);

    const xpDb = createMockXpDb();
    const emitted = [];
    const logs = [];
    const xpSvc = createXpService({
        database: xpDb,
        config: cfg,
        events: { emit: (ev, p) => emitted.push({ ev, p }) },
        logger: { info: (m) => logs.push(String(m)), warn() {}, debug() {} },
    });

    const g1 = await xpSvc.grant({ characterId: 10, source: 'spell_learned', reason: 'Reparo', reference: 'spell:10:Reparo' });
    assert.equal(g1.ok, true);
    assert.equal(g1.granted, true);
    assert.equal(g1.amount, 50);
    assert.equal(g1.profile.level, 1);

    // Duplicado -> idempotente
    const gDup = await xpSvc.grant({ characterId: 10, source: 'spell_learned', reason: 'Reparo', reference: 'spell:10:Reparo' });
    assert.equal(gDup.duplicate, true);
    assert.equal(gDup.granted, false);
    assert.equal((await xpSvc.get(10)).xpTotal, 50);

    // Gancho futuro (mob_defeated + item_collected + quest_completed)
    await xpSvc.grant({ characterId: 10, source: 'mob_defeated', reason: 'Trasgo', reference: 'mob:10:1' });
    await xpSvc.grant({ characterId: 10, source: 'item_collected', reason: 'Ditamno', reference: 'item:10:1' });
    const gQuest = await xpSvc.grant({ characterId: 10, source: 'quest_completed', reason: 'Beco', reference: 'quest:10:1' });
    assert.equal(gQuest.profile.xpTotal, 165);
    assert.equal(gQuest.profile.level, 2); // 85 + 80 >= 100
    assert.equal(gQuest.leveledUp, true);
    assert.ok(emitted.some((e) => e.ev === 'viccs:xp:changed' && e.p.levelAfter === 2));
    assert.ok(logs.some((l) => l.includes('[viccs-core][xp]') && l.includes('accepted=true')));
});

test('Hub: nível/XP do viccs-core refletem no hub e destino teacher é invisível para aluno', async () => {
    const xpDb = createMockXpDb();
    const xpSvc = createXpService({ database: xpDb, config: loadXpConfig(), logger: { info() {}, warn() {}, debug() {} } });
    await xpSvc.grant({ characterId: 20, source: 'milestone_completed', reason: 'Marco', reference: 'ms:20:1' }); // 100 XP => Nv 2

    const isTeacherByChar = new Map([[99, true], [20, false]]);
    const hub = createHubService({
        getBookSnapshot: async (p) => ({ character: { id: p.characterId, name: p.nickname, house: 'gryffindor', houseLabel: 'Grifinória' }, progression: { available: true, level: 1, experiencePoints: 0 }, resources: {}, spells: { available: true, unlockedCount: 1 } }),
        getXpApi: () => xpSvc,
        getCoreApi: () => ({ characters: { active: (p) => ({ id: p.characterId, name: p.nickname }) } }),
    });
    hub.registerDestination({
        id: 'teacher',
        label: 'Painel do Professor',
        hiddenWhenUnavailable: true,
        visible: async (_ctx, p) => Boolean(isTeacherByChar.get(p.characterId)),
        available: async (_ctx, p) => Boolean(isTeacherByChar.get(p.characterId)),
        action: { type: 'event', target: 'viccs:classes:openTeacher' },
    }, 'viccs-classes');

    const studentSnap = await hub.buildHubSnapshot({ id: 1, characterId: 20, nickname: 'Aluno' }, { bypassCache: true });
    assert.equal(studentSnap.progression.level, 2);
    assert.equal(studentSnap.progression.xp, 100);
    assert.equal(studentSnap.destinations.some((d) => d.id === 'teacher'), false, 'Aluno nunca deve ver o destino teacher');

    const teacherSnap = await hub.buildHubSnapshot({ id: 2, characterId: 99, nickname: 'Prof' }, { bypassCache: true });
    assert.equal(teacherSnap.destinations.some((d) => d.id === 'teacher'), true, 'Professor deve ver o destino teacher');
});

test('Ciclo completo: papel docente, criar aula, inscrição, minigame (sucesso/falha/prática) e XP', async () => {
    const db = createMockClassesDb();
    const xpDb = createMockXpDb();
    const xpSvc = createXpService({ database: xpDb, config: loadXpConfig(), logger: { info() {}, warn() {}, debug() {} } });
    const learnedSpells = new Map(); // charId -> Set
    const playersByChar = new Map();
    const teacherUpdates = [];

    const teacherPlayer = { id: 1, characterId: 100, nickname: 'Prof. Elias', house: 'ravenclaw', academicYear: 7, emit: (e, d) => { if (e.includes('sessionUpdated')) teacherUpdates.push(JSON.parse(d)); } };
    const studentPlayer = { id: 2, characterId: 200, nickname: 'Ana Souza', house: 'gryffindor', academicYear: 1, emit() {} };
    playersByChar.set(100, teacherPlayer);
    playersByChar.set(200, studentPlayer);

    const svc = createClassesService({
        database: db,
        config: CLASSES_CONFIG,
        pathsConfig: PATHS_CONFIG,
        getCoreApi: () => ({ characters: { active: (p) => ({ id: p.characterId, name: p.nickname, house: p.house, academicYear: p.academicYear }) } }),
        getSpellsApi: () => ({
            spells: {
                getCatalog: () => SPELLS_CATALOG,
                async hasSpell(p, sp) { return Boolean(learnedSpells.get(p.characterId)?.has(sp)); },
                async learnSpell(p, sp, src) {
                    assert.equal(src, 'lesson');
                    if (!learnedSpells.has(p.characterId)) learnedSpells.set(p.characterId, new Set());
                    learnedSpells.get(p.characterId).add(sp);
                    return { ok: true };
                },
            },
        }),
        getHousesApi: () => ({ points: { award: async () => ({ ok: true }), deduct: async () => ({ ok: true }), standings: async () => [{ house: 'gryffindor', points: 10 }] } }),
        getXpApi: () => xpSvc,
        getOnlinePlayerByCharId: (cid) => playersByChar.get(Number(cid)) || null,
        logger: { info() {}, warn() {}, debug() {} },
    });

    // Todos os 39 feitiços possuem traçado válido
    assert.equal(SPELLS_CATALOG.length, 39);
    for (const sp of SPELLS_CATALOG) {
        const pts = svc.resolveSpellPath(sp.id, sp.category);
        assert.ok(Array.isArray(pts) && pts.length >= 2, `Sem traçado para ${sp.id}`);
    }

    // Aluno recusado no painel docente
    const denied = await svc.buildTeacherState(studentPlayer);
    assert.equal(denied.ok, false);
    assert.equal(denied.reason, 'forbidden_not_teacher');

    // Cadastrar professor
    await svc.assignTeacher(teacherPlayer, { characterId: 100, displayName: 'Prof. Elias', subjects: ['charms'] });
    assert.equal(await svc.isTeacher(teacherPlayer), true);
    assert.equal(await svc.isTeacher(studentPlayer), false);

    // Criar aula futura e inscrever aluno
    const futureIso = new Date(Date.now() + 86400000).toISOString();
    const offerRes = await svc.createOffering(teacherPlayer, {
        subjectId: 'charms', lessonId: 'charms-1-2', room: 'Sala de Feitiços',
        startsAt: futureIso, durationMinutes: 60, maxSeats: 20, materialsText: 'Capítulo 2 do manual',
    });
    assert.equal(offerRes.ok, true);
    assert.equal((await svc.enrollStudent(studentPlayer, offerRes.offering.id)).ok, true);

    // Pontos de casa com motivo e limite
    const overLimit = await svc.awardHousePoints(teacherPlayer, { house: 'gryffindor', amount: 99, reason: 'Teste' });
    assert.equal(overLimit.ok, false);
    const ptsOk = await svc.awardHousePoints(teacherPlayer, { house: 'gryffindor', amount: 15, reason: 'Excelente postura', studentCharacterId: 200, offeringId: offerRes.offering.id });
    assert.equal(ptsOk.ok, true);

    // Iniciar minigame para Reparo (3 tentativas)
    const startRes = await svc.startLessonMinigame(teacherPlayer, {
        offeringId: offerRes.offering.id, lessonId: 'charms-1-2', spellId: 'Reparo', studentCharacterIds: [200], maxAttempts: 3,
    });
    assert.equal(startRes.ok, true);
    const sid = startRes.sessions[0].session_id;

    // Telemetria de aluno errado recusada
    const forged = await svc.submitMinigameAttempt(teacherPlayer, { sessionId: sid, status: 'completed', checkpointsHit: 7, totalCheckpoints: 7, coveragePct: 95, avgDeviation: 0.02, durationMs: 4000 });
    assert.equal(forged.ok, false);

    // 1 falha por desvio -> restam 2 tentativas, sem conceder feitiço nem XP
    const fail1 = await svc.submitMinigameAttempt(studentPlayer, { sessionId: sid, status: 'deviation', checkpointsHit: 2, totalCheckpoints: 7, coveragePct: 40, avgDeviation: 0.2, durationMs: 3000 });
    assert.equal(fail1.passed, false);
    assert.equal(fail1.attemptsLeft, 2);
    assert.equal(learnedSpells.get(200)?.has('Reparo') || false, false);
    assert.equal((await xpSvc.get(200)).xpTotal, 0);

    // Sucesso na 2ª tentativa -> concede Reparo (source='lesson'), conclui lição e credita 50+40 = 90 XP
    const ok1 = await svc.submitMinigameAttempt(studentPlayer, { sessionId: sid, status: 'completed', checkpointsHit: 7, totalCheckpoints: 7, coveragePct: 92, avgDeviation: 0.03, durationMs: 5200 });
    assert.equal(ok1.passed, true);
    assert.equal(ok1.spellGranted, true);
    assert.equal(ok1.lessonCompleted, true);
    assert.equal(ok1.xpAwarded, 90);
    assert.equal((await xpSvc.get(200)).xpTotal, 90);
    assert.ok(teacherUpdates.some((u) => u.status === 'completed'));

    // Aula concluída não permite nova inscrição
    const reEnroll = await svc.enrollStudent(studentPlayer, offerRes.offering.id);
    assert.equal(reEnroll.ok, false);
    assert.equal(reEnroll.reason, 'already_completed');

    // Prática do feitiço já aprendido NÃO duplica XP nem feitiço
    const prac = await svc.startLessonMinigame(teacherPlayer, { offeringId: offerRes.offering.id, spellId: 'Reparo', studentCharacterIds: [200], maxAttempts: 2 });
    assert.equal(Boolean(prac.sessions[0].is_practice), true);
    const pracOk = await svc.submitMinigameAttempt(studentPlayer, { sessionId: prac.sessions[0].session_id, status: 'completed', checkpointsHit: 7, totalCheckpoints: 7, coveragePct: 95, avgDeviation: 0.02, durationMs: 4200 });
    assert.equal(pracOk.passed, true);
    assert.equal(pracOk.isPractice, true);
    assert.equal(pracOk.xpAwarded, 0);
    assert.equal((await xpSvc.get(200)).xpTotal, 90);

    // Estado do aluno reflete 6 páginas no Caderno de Reposições
    const st = await svc.buildStudentState(studentPlayer);
    assert.equal(st.makeup.pagesTotal, 6);
    assert.equal(st.register.pointsContributed, 15);
    assert.equal(st.register.lessonsCompleted, 1);
});

test('Higiene UI: sem backdrop-filter, prefers-reduced-motion e alvos >=44px nos novos painéis', () => {
    for (const rel of ['ui/teacher/styles.css', 'ui/minigame/styles.css']) {
        const css = fs.readFileSync(path.join(CLASSES_ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        assert.equal(/backdrop-filter/i.test(css), false, `backdrop-filter encontrado em ${rel}`);
        assert.match(css, /prefers-reduced-motion:\s*reduce/, `sem prefers-reduced-motion em ${rel}`);
        assert.match(css, /min-height:\s*44px/, `alvo >=44px ausente em ${rel}`);
    }
});

test('Regressão logs/63: boot local de server/main.js e client/main.js no padrão real (Imports.get, Hmp.logger, Web.createView)', async () => {
    const vm = require('node:vm');
    const serverMainPath = path.join(CLASSES_ROOT, 'server', 'main.js');
    const clientMainPath = path.join(CLASSES_ROOT, 'client', 'main.js');
    const serverSrc = fs.readFileSync(serverMainPath, 'utf8');
    const clientSrc = fs.readFileSync(clientMainPath, 'utf8');

    // Nenhum uso legado/inexistente no resource inteiro
    for (const rel of ['server/main.js', 'server/database.js', 'server/service.js', 'client/main.js']) {
        const src = fs.readFileSync(path.join(CLASSES_ROOT, rel), 'utf8');
        assert.equal(/Exports\.import\b/.test(src), false, `Exports.import proibido em ${rel}`);
        assert.equal(/Hmp\.log\./.test(src), false, `Hmp.log proibido em ${rel} (use Hmp.logger)`);
    }

    // Simular host ArcaneMP real para server/main.js (SEM Exports.import!)
    const registeredExports = new Map();
    const bookProviders = [];
    const hubDestinations = [];
    const loggerCalls = [];
    let migratedStream = null;
    const importedNames = [];

    const mockExportsMap = {
        'hmp-lib': {
            logger: {
                create(name) {
                    return {
                        info: (m) => loggerCalls.push(['info', name, String(m)]),
                        warn: (m) => loggerCalls.push(['warn', name, String(m)]),
                        error: (m) => loggerCalls.push(['error', name, String(m)]),
                        debug: (m) => loggerCalls.push(['debug', name, String(m)]),
                    };
                },
            },
        },
        'hmp-mysql': {
            async migrate(stream) { migratedStream = stream; },
            async query() { return []; },
            async single() { return null; },
            async insert() { return 1; },
        },
        'hmp-core': { characters: { active: () => null } },
        'hmp-houses': { points: { standings: async () => [] } },
        'viccs-core': { xp: { get: async () => null, grant: async () => ({ ok: true }) } },
        'viccs-ui': {
            book: { registerPageProvider: (p) => bookProviders.push(p) },
            hub: { registerDestination: (d) => hubDestinations.push(d) },
            notify: () => {},
        },
        'viccs-spells': { spells: { getCatalog: () => [] } },
    };

    const serverCtx = vm.createContext({
        require: (id) => (id.startsWith('.') ? require(path.resolve(path.dirname(serverMainPath), id)) : require(id)),
        __dirname: path.dirname(serverMainPath),
        __filename: serverMainPath,
        Imports: {
            get(name) {
                importedNames.push(name);
                if (!mockExportsMap[name]) throw new Error(`Missing mock import: ${name}`);
                return mockExportsMap[name];
            },
        },
        Exports: {
            register(name, value) { registeredExports.set(name, value); },
        },
        Events: { on() {}, onClient() {}, emit() {} },
        Player: { all: () => [] },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(serverSrc, serverCtx, { filename: serverMainPath });
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setTimeout(r, 20));

    assert.deepEqual(
        importedNames,
        ['hmp-lib', 'hmp-mysql', 'hmp-core', 'hmp-houses', 'viccs-core', 'viccs-ui', 'viccs-spells'],
    );
    assert.deepEqual([...registeredExports.keys()].sort(), ['classes', 'minigame', 'professions', 'status', 'teachers']);
    assert.equal(migratedStream, 'viccs-classes');
    assert.equal(bookProviders.length, 1);
    assert.equal(hubDestinations.length, 1);
    assert.equal(hubDestinations[0].id, 'teacher');
    assert.equal(hubDestinations[0].hiddenWhenUnavailable, true);
    assert.equal(registeredExports.get('status')().ready, true);
    assert.equal(loggerCalls.some((c) => c[0] === 'error'), false, `Erro no boot: ${JSON.stringify(loggerCalls)}`);

    // Simular host ArcaneMP real para client/main.js (SEM Web.create/setVisible/setFocused!)
    const clientEvents = new Map();
    const webHandlers = new Map();
    const webCalls = [];
    let viewSeq = 0;
    let leaseAcquired = 0;
    let leaseReleased = 0;

    const clientCtx = vm.createContext({
        Imports: {
            get(name) {
                assert.equal(name, 'hmp-lib');
                return {
                    logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
                    input: {
                        controls: {
                            acquire() {
                                leaseAcquired += 1;
                                return { release() { leaseReleased += 1; } };
                            },
                        },
                    },
                };
            },
        },
        Events: {
            on(ev, fn) { clientEvents.set(ev, fn); },
            emit() {},
            emitServer() {},
        },
        Web: {
            createView(url, opts) {
                viewSeq += 1;
                webCalls.push(['createView', url, opts]);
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
    clientEvents.get('viccs:classes:teacherOpen')('{}');
    assert.equal(leaseAcquired, 1);
    assert.ok(webCalls.some((c) => c[0] === 'createView' && c[1].includes('ui/teacher/index.html')));
    assert.ok(webCalls.some((c) => c[0] === 'showView' && c[1] === 1));
    assert.ok(webCalls.some((c) => c[0] === 'focusView' && c[1] === 1 && c[2] === true));
    webHandlers.get('1:close')();
    assert.equal(leaseReleased, 1);
    assert.ok(webCalls.some((c) => c[0] === 'hideView' && c[1] === 1));
});

test('logs/66: Painel do Professor abre via evento server-to-server do Hub, aluno não vê destino e recusa gera log + mensagem', async () => {
    const vm = require('node:vm');
    const serverMainPath = path.resolve(__dirname, '../server/main.js');
    const serverSrc = fs.readFileSync(serverMainPath, 'utf8');
    const serverEvents = new Map();
    const clientEvents = new Map();
    const hubDestinations = [];
    const logs = [];
    const notifies = [];
    const emittedToPlayer = new Map();

    const makePlayer = (id, charId, name) => ({
        id,
        connected: true,
        nickname: name,
        emit(ev, raw) {
            if (!emittedToPlayer.has(id)) emittedToPlayer.set(id, []);
            emittedToPlayer.get(id).push({ ev, raw });
        },
        _char: { id: charId, name, house: 'unaffiliated', academicYear: 1 },
    });

    const teacherPlayer = makePlayer(4, 26, 'TESTE F');
    const studentPlayer = makePlayer(5, 99, 'Aluno Comum');
    const teacherRecord = { character_id: 26, display_name: 'TESTE F', active: 1, subjects_json: '["feitiços"]' };

    const mockExportsMap = {
        'hmp-lib': {
            logger: {
                create: () => ({
                    info: (m) => logs.push(['info', String(m)]),
                    warn: (m) => logs.push(['warn', String(m)]),
                    error: (m) => logs.push(['error', String(m)]),
                    debug: () => {},
                }),
            },
        },
        'hmp-mysql': {
            async migrate() {},
            async query() { return []; },
            async single(sql, params) {
                if (String(sql).includes('viccs_class_teachers') && Number(params?.[0]) === 26) {
                    return teacherRecord;
                }
                return null;
            },
            async insert() { return 1; },
        },
        'hmp-core': { characters: { active: (p) => p?._char || null } },
        'hmp-houses': { points: { standings: async () => [] } },
        'viccs-core': { xp: { get: async () => null, grant: async () => ({ ok: true }) } },
        'viccs-ui': {
            book: { registerPageProvider: () => {} },
            hub: { registerDestination: (d) => hubDestinations.push(d) },
            notify: (p, payload) => notifies.push({ playerId: p.id, ...payload }),
        },
        'viccs-spells': { spells: { getCatalog: () => [] } },
    };

    const serverCtx = vm.createContext({
        require: (id) => (id.startsWith('.') ? require(path.resolve(path.dirname(serverMainPath), id)) : require(id)),
        __dirname: path.dirname(serverMainPath),
        __filename: serverMainPath,
        Imports: { get: (name) => mockExportsMap[name] },
        Exports: { register() {} },
        Events: {
            on(ev, fn) { serverEvents.set(ev, fn); },
            onClient(ev, fn) { clientEvents.set(ev, fn); },
            emit() {},
        },
        Player: { all: () => [teacherPlayer, studentPlayer] },
        console,
        setTimeout,
        clearTimeout,
    });

    vm.runInContext(serverSrc, serverCtx, { filename: serverMainPath });
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setTimeout(r, 20));

    // 1) Listener server-to-server do Hub registrado (causa raiz de logs/66)
    assert.equal(typeof serverEvents.get('viccs:classes:openTeacher'), 'function');
    assert.equal(typeof clientEvents.get('viccs:classes:openTeacher'), 'function');

    // 2) Visibilidade no Hub: professor vê, aluno comum não vê
    const teacherDest = hubDestinations.find((d) => d.id === 'teacher');
    assert.ok(teacherDest);
    assert.equal(await teacherDest.visible({}, teacherPlayer), true);
    assert.equal(await teacherDest.visible({}, studentPlayer), false);
    assert.equal((await teacherDest.available({}, studentPlayer)).ok, false);

    // 3) Clique do professor pelo Hub abre o Painel do Professor com log estruturado
    serverEvents.get('viccs:classes:openTeacher')({ player: teacherPlayer, playerId: teacherPlayer.id, source: 'hub' });
    await new Promise((r) => setTimeout(r, 30));
    const opened = (emittedToPlayer.get(4) || []).filter((e) => e.ev === 'viccs:classes:teacherOpen');
    assert.equal(opened.length, 1, 'professor deve receber viccs:classes:teacherOpen via evento do Hub');
    assert.ok(logs.some((l) => l[0] === 'info' && l[1].includes('[teacher:open] autorizado') && l[1].includes('source=hub')));

    // 4) Tentativa recusada para aluno gera log warn + notify + feedback do hub
    serverEvents.get('viccs:classes:openTeacher')({ player: studentPlayer, playerId: studentPlayer.id, source: 'hub' });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal((emittedToPlayer.get(5) || []).some((e) => e.ev === 'viccs:classes:teacherOpen'), false);
    assert.ok((emittedToPlayer.get(5) || []).some((e) => e.ev === 'viccs:ui:book:feedback'), 'recusa via hub deve exibir motivo na tela');
    assert.ok(notifies.some((n) => n.playerId === 5 && n.message.includes('restrito')));
    assert.ok(logs.some((l) => l[0] === 'warn' && l[1].includes('[teacher:open] recusado') && l[1].includes('forbidden_not_teacher')));
});

test('logs/67: Painel do Professor lista todas as aulas marcadas e 18 do programa com ícones HL, e edita lição com auditoria', async () => {
    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    assert.ok(dbSrc.includes('INSERT IGNORE INTO viccs_class_lessons'), 'seedCatalog não deve sobrescrever edições docentes');

    const { createClassesService } = require('../server/service');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const pathsCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/spell-paths.json'), 'utf8'));

    const lessonsStore = cfg.lessons.map((l) => ({
        id: l.id,
        subject_id: l.subjectId,
        academic_year: l.academicYear,
        lesson_number: l.lessonNumber,
        title: l.title,
        description: l.description,
        spell_id: l.spellId,
        sort_order: l.sortOrder,
    }));
    const offeringsStore = [
        { id: 1, subject_id: 'charms', lesson_id: 'charms-1-1', academic_year: 1, teacher_character_id: 26, teacher_name: 'TESTE F', starts_at: '2026-12-30 15:00:00', duration_minutes: 60, room: 'Sala de Feitiços', allowed_houses_json: '["all"]', max_seats: 25, materials_text: '', status: 'open', cancel_reason: '' },
        { id: 2, subject_id: 'dada', lesson_id: 'dada-1-1', academic_year: 1, teacher_character_id: 77, teacher_name: 'Outro Docente', starts_at: '2026-12-30 18:00:00', duration_minutes: 60, room: 'Sala de Defesa', allowed_houses_json: '["all"]', max_seats: 25, materials_text: '', status: 'open', cancel_reason: '' },
    ];
    const audits = [];
    const emitted = [];

    const dbMock = {
        async getTeacher(cid) {
            return Number(cid) === 26 ? { character_id: 26, display_name: 'TESTE F', active: 1, subjects_json: '[]' } : null;
        },
        async listSubjects() {
            return cfg.subjects.map((s) => ({ id: s.id, name: s.name, short_name: s.shortName, icon: s.icon, description: s.description, sort_order: s.sortOrder }));
        },
        async listLessons() { return lessonsStore.map((l) => ({ ...l })); },
        async getLesson(id) { return lessonsStore.find((l) => l.id === id) || null; },
        async updateLesson(id, patch) {
            const l = lessonsStore.find((x) => x.id === id);
            if (!l) return null;
            Object.assign(l, {
                subject_id: patch.subjectId,
                academic_year: patch.academicYear,
                lesson_number: patch.lessonNumber,
                title: patch.title,
                description: patch.description,
                spell_id: patch.spellId,
            });
            return { ...l };
        },
        async listOfferings({ teacherCharacterId = null } = {}) {
            return teacherCharacterId ? offeringsStore.filter((o) => o.teacher_character_id === teacherCharacterId) : offeringsStore.slice();
        },
        async listEnrollmentsForOffering() { return []; },
        async listLearningSessionsForTeacher() { return []; },
    };

    const svc = createClassesService({
        database: dbMock,
        config: cfg,
        pathsConfig: pathsCfg,
        getCoreApi: () => ({ characters: { active: (p) => p?._char || null } }),
        getAuditApi: () => ({ async record(entry) { audits.push(entry); } }),
        events: { emit(ev, payload) { emitted.push({ ev, payload }); } },
    });

    const teacher = { id: 4, _char: { id: 26, name: 'TESTE F' } };
    const student = { id: 5, _char: { id: 99, name: 'Aluno' } };

    // 1) Professor vê TODAS as aulas marcadas (2, incluindo de outro docente) e TODAS as 18 do programa com ícones HL
    const state = await svc.buildTeacherState(teacher);
    assert.equal(state.ok, true);
    assert.equal(state.offerings.length, 2);
    assert.equal(state.offerings.find((o) => o.id === 1).isMine, true);
    assert.equal(state.offerings.find((o) => o.id === 2).isMine, false);
    assert.equal(state.lessons.length, 18);
    assert.ok(state.lessons.every((l) => l.source === 'curriculum' && l.subjectIcon && l.subjectIcon.endsWith('.png')));

    // 2) Aluno é recusado ao tentar editar aula do programa
    const denied = await svc.updateLesson(student, { lessonId: 'charms-1-1', title: 'Hack' });
    assert.equal(denied.ok, false);

    // 3) Professor autorizado edita aula do programa com auditoria e evento de sync ao vivo
    const upd = await svc.updateLesson(teacher, {
        lessonId: 'charms-1-1',
        title: 'Luz, foco e postura revisada',
        description: 'Nova ementa revisada pela coordenação.',
        spellId: 'Lumos',
    });
    assert.equal(upd.ok, true);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, 'classes.lesson.update');
    assert.equal(audits[0].after.title, 'Luz, foco e postura revisada');
    assert.ok(emitted.some((e) => e.ev === 'viccs:classes:curriculumUpdated' && e.payload.lessonId === 'charms-1-1'));

    const stateAfter = await svc.buildTeacherState(teacher);
    assert.equal(stateAfter.lessons.find((l) => l.id === 'charms-1-1').title, 'Luz, foco e postura revisada');
});
