// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes da Cerimônia Coletiva do Chapéu Seletor
// Arquivo: server/resources/viccs-sorting/test/ceremony-queue.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const defaultConfig = require('../config/default.json');
const { createDatabase } = require('../server/database');
const { createCeremonyQueueService } = require('../server/ceremony-queue');
const { rankScores, startCeremonySession, submitAnswer, submitFinalChoice } = require('../server/service');
const { planHouseRobePatch } = require('../../viccs-characters/server/service');

function createInMemorySortingMysql() {
    const migrations = [];
    let nextCeremonyId = 1;
    const ceremonies = new Map();
    const queue = new Map(); // key `${cid}:${charId}`
    const sessions = new Map();

    return {
        migrations,
        async migrate(stream, list) {
            migrations.push({ stream, versions: list.map((m) => m.version) });
        },
        async single(sql, params = []) {
            if (sql.includes('FROM viccs_sorting_sessions')) {
                return sessions.get(Number(params[0])) || null;
            }
            if (sql.includes('FROM viccs_sorting_ceremonies WHERE id = ?')) {
                return ceremonies.get(Number(params[0])) || null;
            }
            if (sql.includes('FROM viccs_sorting_ceremonies WHERE status IN')) {
                const active = [...ceremonies.values()].filter((c) => ['draft', 'active', 'paused'].includes(c.status));
                active.sort((a, b) => b.id - a.id);
                return active[0] || null;
            }
            if (sql.includes('FROM viccs_sorting_ceremony_queue WHERE ceremony_id = ? AND character_id = ?')) {
                return queue.get(`${Number(params[0])}:${Number(params[1])}`) || null;
            }
            return null;
        },
        async query(sql, params = []) {
            if (sql.includes('INSERT INTO viccs_sorting_sessions')) {
                const row = {
                    character_id: params[0], status: params[1], question_ids_json: params[2],
                    option_tokens_json: params[3], current_index: params[4], scores_json: params[5],
                    answers_summary_json: params[6], is_hatstall: params[7], preferred_house: params[8],
                    suggested_house: params[9], player_choice: params[10], primary_house: params[11],
                    secondary_house: params[12], score_diff: params[13], completed_at: params[14],
                };
                sessions.set(Number(row.character_id), row);
                return [];
            }
            if (sql.includes('INSERT INTO viccs_sorting_ceremonies')) {
                const id = nextCeremonyId++;
                const row = {
                    id,
                    teacher_character_id: params[0],
                    teacher_name: params[1],
                    status: params[2],
                    send_to_common_rooms_on_end: params[3],
                    started_at: null,
                    ended_at: null,
                    created_at: new Date(),
                };
                ceremonies.set(id, row);
                return { insertId: id };
            }
            if (sql.includes('UPDATE viccs_sorting_ceremonies')) {
                const id = Number(params[params.length - 1]);
                const row = ceremonies.get(id);
                if (row) {
                    row.status = params[0];
                    if (sql.includes('started_at = ?')) row.started_at = params[1];
                    if (sql.includes('ended_at = ?')) row.ended_at = params[sql.includes('started_at = ?') ? 2 : 1];
                }
                return [];
            }
            if (sql.includes('FROM viccs_sorting_ceremony_queue WHERE ceremony_id = ?')) {
                const cid = Number(params[0]);
                return [...queue.values()]
                    .filter((q) => Number(q.ceremony_id) === cid)
                    .sort((a, b) => Number(a.position) - Number(b.position) || Number(a.character_id) - Number(b.character_id));
            }
            if (sql.includes('INSERT INTO viccs_sorting_ceremony_queue')) {
                const row = {
                    ceremony_id: params[0], character_id: params[1], character_name: params[2],
                    position: params[3], status: params[4], suggested_house: params[5],
                    preferred_house: params[6], chosen_house: params[7], player_choice: params[8],
                    called_at: params[9], completed_at: params[10],
                };
                queue.set(`${Number(row.ceremony_id)}:${Number(row.character_id)}`, row);
                return [];
            }
            return [];
        },
        async update() { return 1; },
    };
}

test('Migration v3 registra ceremonies, queue e answers_summary_json + assets HL raw existem', async () => {
    const mysql = createInMemorySortingMysql();
    const db = createDatabase({ mysql, logger: { info() {} } });
    await db.init();
    assert.deepEqual(mysql.migrations[0], { stream: 'viccs-sorting', versions: [1, 2, 3] });

    const hlDir = path.resolve(__dirname, '..', 'ui', 'assets', 'hl');
    assert.ok(fs.existsSync(path.join(hlDir, 'UI_T_SortingHatImage.png')));
    assert.ok(fs.existsSync(path.join(hlDir, 'UI_T_LORE_Grandstaircase_SortingHat.png')));
});

test('Empate 100% determinístico via tieBreakOrder e prioridade de preferredHouse (zero aleatório)', () => {
    const tied = { G: 5, R: 5, H: 5, S: 5 };
    const r1 = rankScores(tied, { tieBreakOrder: ['G', 'R', 'H', 'S'], preferredHouse: null });
    assert.equal(r1.first.key, 'G');
    const r2 = rankScores(tied, { tieBreakOrder: ['S', 'R', 'H', 'G'], preferredHouse: null });
    assert.equal(r2.first.key, 'S');
    const r3 = rankScores(tied, { tieBreakOrder: ['G', 'R', 'H', 'S'], preferredHouse: 'ravenclaw', preferPreferredHouseOnTie: true });
    assert.equal(r3.first.key, 'R');
});

test('Fluxo completo de fila: recusa aluno com casa, reordena, convoca, desconexão, pulo, escolha final e envio aos Comunais', async () => {
    const mysql = createInMemorySortingMysql();
    const db = createDatabase({ mysql, logger: { info() {} } });
    await db.init();

    const online = [
        { id: 10, nickname: 'a1', connected: true, char: { id: 101, name: 'Aluna Um', academicYear: 1 }, house: null, position: { x: 367954.81, y: -452212.03, z: -81992 }, emits: [] },
        { id: 11, nickname: 'a2', connected: true, char: { id: 102, name: 'Aluno Dois', academicYear: 1 }, house: null, position: { x: 367954.81, y: -452212.03, z: -81992 }, emits: [] },
        { id: 12, nickname: 'a3', connected: true, char: { id: 103, name: 'Aluna Tres', academicYear: 1 }, house: null, position: { x: 367954.81, y: -452212.03, z: -81992 }, emits: [] },
        { id: 13, nickname: 'veterano', connected: true, char: { id: 104, name: 'Ja Tem Casa', academicYear: 2 }, house: 'slytherin', position: { x: 0, y: 0, z: 0 }, emits: [] },
    ];
    for (const p of online) p.emit = (ev, raw) => p.emits.push({ ev, raw });

    const transports = [];
    const audits = [];
    const eventsEmitted = [];
    const q = createCeremonyQueueService({
        database: db,
        config: defaultConfig,
        houses: { membership: { get: async (p) => (p.house ? { house: p.house } : null) } },
        core: { characters: { active: (p) => p.char } },
        viccsUi: { notify() {} },
        viccsCore: { audit: { record: async (a) => { audits.push(a); } } },
        events: { emit: (name, payload) => eventsEmitted.push({ name, payload }) },
        getOnlinePlayers: () => online.filter((p) => p.connected),
        startQuizForPlayer: async () => true,
        transportPlayer: async (p, dest) => { transports.push({ playerId: p.id, dest }); return { ok: true }; },
    });

    // 1. Aluno com casa recusado na criação da fila
    const draft = await q.createDraft({
        teacherCharacterId: 999,
        teacherName: 'Prof. Teste',
        studentCharacterIds: [101, 102, 103, 104],
        sendToCommonRoomsOnEnd: true,
    });
    assert.equal(draft.ok, true);
    assert.equal(draft.queue.length, 3);
    assert.equal(draft.rejected.length, 1);
    assert.equal(draft.rejected[0].reason, 'already_sorted');

    // 2. Reordena antes de iniciar
    const reordered = await q.reorderQueue({ ceremonyId: draft.ceremony.id, orderCharacterIds: [103, 101, 102] });
    assert.equal(reordered.ok, true);
    assert.deepEqual(reordered.queue.map((x) => x.characterId), [103, 101, 102]);

    // 3. Inicia -> convoca 103 (primeiro da fila)
    const started = await q.start({ ceremonyId: draft.ceremony.id });
    assert.equal(started.ok, true);
    assert.equal(started.called.characterId, 103);
    assert.ok(online[2].emits.some((e) => e.ev === 'viccs:sorting:summoned'));

    // 4. Desconexão de 103 avança automaticamente para 101
    online[2].connected = false;
    const afterDisc = await q.onStudentDisconnected({ characterId: 103 });
    assert.equal(afterDisc.called.characterId, 101);

    // 5. Aluno 101 senta no banquinho e conclui seleção -> avança para 102
    const sat = await q.sitOnStool({ player: online[0] });
    assert.equal(sat.ok, true);
    const after101 = await q.onStudentSorted({
        characterId: 101,
        suggestedHouse: 'ravenclaw',
        preferredHouse: 'gryffindor',
        chosenHouse: 'gryffindor',
        playerChoice: 'WEBSITE',
        houseName: 'Grifinória',
    });
    assert.equal(after101.called.characterId, 102);

    // 6. Professor pula 102 -> fila completa
    const skipped = await q.skip({ ceremonyId: draft.ceremony.id, characterId: 102, reason: 'Ausente' });
    assert.equal(skipped.completedQueue, true);

    // 7. Encerrar NÃO teleporta automaticamente ao Salão Comunal (regra de RP no Salão Principal) e audita
    const ended = await q.end({ ceremonyId: draft.ceremony.id, teacherCharacterId: 999, sendToCommonRooms: true });
    assert.equal(ended.ok, true);
    assert.equal(ended.sortedCount, 1);
    const roomTp = transports.find((t) => t.playerId === 10 && t.dest.x === defaultConfig.commonRooms.gryffindor.x);
    assert.equal(roomTp, undefined, 'Aluno 101 não deve ser teleportado automaticamente ao Salão Comunal');
    assert.ok(audits.some((a) => a.action === 'sorting.ceremony.ended'));
});

test('Escolha final: divergência minigame vs website, sem resultado prévio, iguais (MATCHED) e cachecol Neck_001_Basic', () => {
    // 1. Sem resultado prévio -> segue direto para DELIBERATING (QUIZ)
    let sNoPref = startCeremonySession({
        characterId: 50,
        questionBank: defaultConfig.questionBank,
        questionsPerSession: 2,
        preferredHouse: null,
        housesMeta: defaultConfig.houses,
        rng: () => 0.01,
    });
    sNoPref = submitAnswer({
        session: sNoPref, token: sNoPref.currentOptions[0].token,
        questionBank: defaultConfig.questionBank, hatstallQuestion: defaultConfig.hatstallQuestion,
        hatstallThreshold: 0, rng: () => 0.01,
    });
    sNoPref = submitAnswer({
        session: sNoPref, token: sNoPref.currentOptions[0].token,
        questionBank: defaultConfig.questionBank, hatstallQuestion: defaultConfig.hatstallQuestion,
        hatstallThreshold: 0, rng: () => 0.01,
    });
    assert.equal(sNoPref.status, 'DELIBERATING');
    assert.equal(sNoPref.playerChoice, 'QUIZ');
    assert.equal(sNoPref.answersSummary.length, 2);

    // 2. Divergente -> AWAITING_CHOICE e jogador decide WEBSITE
    const awaiting = submitFinalChoice({
        session: {
            characterId: 51, status: 'AWAITING_CHOICE', suggestedHouse: 'R', preferredHouse: 'S', secondaryHouse: 'G',
        },
        choice: 'WEBSITE',
        housesMeta: defaultConfig.houses,
    });
    assert.equal(awaiting.primaryHouse, 'S');
    assert.equal(awaiting.playerChoice, 'WEBSITE');

    // 3. Iguais -> MATCHED sem escolha artificial
    let sMatch = startCeremonySession({
        characterId: 52,
        questionBank: defaultConfig.questionBank,
        questionsPerSession: 1,
        preferredHouse: 'G',
        housesMeta: defaultConfig.houses,
        rng: () => 0.01,
    });
    const pickedQ = defaultConfig.questionBank.find((q) => q.id === sMatch.questionIds[0]);
    const gIdx = pickedQ.options.reduce((best, opt, idx) => (opt.weights.G > pickedQ.options[best].weights.G ? idx : best), 0);
    sMatch = submitAnswer({
        session: sMatch, token: sMatch.currentOptions.find((o) => o.optionIndex === gIdx).token,
        questionBank: defaultConfig.questionBank, hatstallQuestion: defaultConfig.hatstallQuestion,
        hatstallThreshold: 0, rng: () => 0.01,
    });
    assert.equal(sMatch.status, 'DELIBERATING');
    assert.equal(sMatch.playerChoice, 'MATCHED');

    // 4. Cachecol Neck_001_Basic incluído automaticamente junto de Outfit_001_Basic e Back_001_Basic
    const patch = planHouseRobePatch({
        nativeRows: [],
        house: 'gryffindor',
        outfitItemId: 'Outfit_001_Basic',
        backItemId: 'Back_001_Basic',
        neckItemId: 'Neck_001_Basic',
    });
    assert.equal(patch.ok, true);
    assert.deepEqual(patch.items, ['Outfit_001_Basic', 'Back_001_Basic', 'Neck_001_Basic']);
    assert.equal(patch.operations.length, 3);
});
