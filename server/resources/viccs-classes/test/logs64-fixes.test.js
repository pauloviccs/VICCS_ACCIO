// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes de Regressão logs/64 + Adendo XP
// Arquivo: server/resources/viccs-classes/test/logs64-fixes.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RESOURCES_DIR = path.resolve(__dirname, '..', '..');
const VICCS_UI_ASSETS = path.join(RESOURCES_DIR, 'viccs-ui', 'ui', 'assets');

const { createClassesDatabase } = require('../server/database');
const { createClassesService } = require('../server/service');
const { createHubService } = require(path.join(RESOURCES_DIR, 'viccs-ui', 'server', 'hub-snapshot'));
const { createXpService, loadXpConfig } = require(path.join(RESOURCES_DIR, 'viccs-core', 'server', 'xpService'));
const { normalizeDialogueInput } = require(path.join(RESOURCES_DIR, 'viccs-builder', 'shared', 'validation'));
const { createRewardService } = require(path.join(RESOURCES_DIR, 'viccs-builder', 'server', 'rewards'));

function fwUrlToDiskPath(url) {
    const prefix = 'fw://resources/viccs-ui/ui/assets/';
    assert.ok(url.startsWith(prefix), `URL inesperada: ${url}`);
    return path.join(VICCS_UI_ASSETS, url.slice(prefix.length).replace(/\//g, path.sep));
}

function loadOrnamentsInSandbox() {
    const code = fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-ui', 'ui', 'ornaments.js'), 'utf8');
    const doc = {
        documentElement: {
            attrs: {},
            setAttribute(k, v) { this.attrs[k] = v; },
        },
        querySelectorAll: () => [],
        addEventListener: () => {},
        body: { appendChild: () => {} },
        createElement: () => ({ className: '', style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } }),
    };
    const sandbox = { window: {}, document: doc, MutationObserver: class { observe() {} }, console };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(code, sandbox);
    return { ornaments: sandbox.window.ViccsOrnaments, doc };
}

test('Brasões: todos os 5 estados (4 casas + Sem Casa) apontam para PNGs reais', () => {
    const { ornaments } = loadOrnamentsInSandbox();
    const cases = [
        ['gryffindor', 'emblemas/gryffindor.png'],
        ['hufflepuff', 'emblemas/hufflepuff.png'],
        ['ravenclaw', 'emblemas/ravenclaw.png'],
        ['slytherin', 'emblemas/slytherin.png'],
        ['unaffiliated', 'seals/hogwarts-crest.png'],
        ['', 'seals/hogwarts-crest.png'],
        [null, 'seals/hogwarts-crest.png'],
    ];

    for (const [input, expectedTail] of cases) {
        const url = ornaments.getHouseEmblemUrl(input);
        assert.ok(url.endsWith(expectedTail), `Para '${String(input)}' esperado '${expectedTail}', recebido '${url}'`);
        const diskPath = fwUrlToDiskPath(url);
        assert.ok(fs.existsSync(diskPath), `Asset inexistente no disco: ${diskPath}`);
        assert.equal(ornaments.houseEmblemUrl(input), url);
    }

    // Garante que classes-tab.js não monta emblemas/${reg.house}.png cru
    const classesTabSrc = fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-ui', 'ui', 'book', 'classes-tab.js'), 'utf8');
    assert.ok(!classesTabSrc.includes('emblemas/${String(reg.house'), 'classes-tab.js ainda usa path cru de house');
    assert.ok(classesTabSrc.includes('seals/hogwarts-crest.png'), 'classes-tab.js deve ter fallback para hogwarts-crest.png');
    assert.ok(classesTabSrc.includes('reg.profession?.label'), 'classes-tab.js deve exibir profissão no Meu Registro');
});

test('Migration v2 + profissões + cargo de professor em viccs-classes refletidos no Livro e Hub ao vivo', async () => {
    const migrations = [];
    const teachersMap = new Map();
    const professionsMap = new Map();
    const fakeMysql = {
        async migrate(stream, list) { migrations.push({ stream, versions: list.map((m) => m.version) }); },
        async single(sql, params) {
            if (sql.includes('FROM viccs_class_teachers')) {
                const row = teachersMap.get(Number(params[0]));
                if (!row) return null;
                if (sql.includes('active = 1') && Number(row.active) !== 1) return null;
                return row;
            }
            if (sql.includes('FROM viccs_character_professions')) {
                return professionsMap.get(Number(params[0])) || null;
            }
            return null;
        },
        async query(sql, params) {
            if (sql.includes('INSERT INTO viccs_class_teachers')) {
                const [character_id, account_id, display_name, subjects_json, office_room, bio, era_id, active, assigned_by] = params;
                teachersMap.set(Number(character_id), { character_id, account_id, display_name, subjects_json, office_room, bio, era_id, active, assigned_by });
                return [];
            }
            if (sql.includes('INSERT INTO viccs_character_professions')) {
                const [character_id, profession_id, profession_label, profession_category, assigned_by, reason] = params;
                professionsMap.set(Number(character_id), { character_id, profession_id, profession_label, profession_category, assigned_by, reason });
                return [];
            }
            if (sql.includes('DELETE FROM viccs_character_professions')) {
                professionsMap.delete(Number(params[0]));
                return [];
            }
            if (sql.includes('FROM viccs_class_teachers')) return [...teachersMap.values()].filter((r) => Number(r.active) === 1);
            return [];
        },
    };

    const db = createClassesDatabase({ mysql: fakeMysql, logger: { info() {} } });
    await db.init();
    assert.deepEqual(migrations[0], { stream: 'viccs-classes', versions: [1, 2, 3] });

    const emitted = [];
    const events = { emit(name, payload) { emitted.push({ name, payload }); } };
    const char = { id: 42, name: 'TESTE F', house: 'unaffiliated', academicYear: 1 };
    const player = { id: 7, nickname: 'teste', connected: true };
    const service = createClassesService({
        database: db,
        events,
        getCoreApi: () => ({ characters: { active: () => char } }),
        getXpApi: () => ({ get: async () => ({ level: 2, xpTotal: 150, xpIntoLevel: 50, xpForNextLevel: 175, xpPct: 29 }) }),
    });

    // Atribuir profissão pelo catálogo
    const profRes = await service.setProfession({ id: 1 }, { characterId: 42, professionId: 'auror', reason: 'Nomeação F4' });
    assert.equal(profRes.ok, true);
    assert.equal(profRes.after.label, 'Auror');
    assert.ok(emitted.some((e) => e.name === 'viccs:classes:professionChanged' && e.payload.characterId === 42));

    // Atribuir professor (sem tocar Supabase)
    const teachRes = await service.assignTeacher({ id: 1 }, { characterId: 42, displayName: 'TESTE F', subjects: ['DCAT'], active: true });
    assert.equal(teachRes.ok, true);
    assert.equal(await service.isTeacher(42), true);
    assert.ok(emitted.some((e) => e.name === 'viccs:classes:teacherChanged' && e.payload.active === true));

    // Livro do Aluno reflete profissão + cargo de professor em register.roles
    const studentState = await service.buildStudentState(player);
    assert.equal(studentState.register.profession.label, 'Auror');
    assert.equal(studentState.register.isTeacher, true);
    assert.ok(studentState.register.roles.some((r) => r.kind === 'teacher' && r.detail.includes('DCAT')));
    assert.ok(studentState.register.roles.some((r) => r.kind === 'profession' && r.label === 'Auror'));

    // Hub reflete profissão + destino teacher visível ao vivo
    const hub = createHubService({
        getBookSnapshot: async () => ({ character: { id: 42, name: 'TESTE F', house: 'unaffiliated', houseLabel: 'Sem Casa' }, resources: { galleons: 100 }, spells: { available: true } }),
        getClassesApi: () => ({
            professions: { get: (id) => service.getProfession(id) },
            teachers: { isTeacher: (id) => service.isTeacher(id) },
        }),
        getCoreApi: () => ({ characters: { active: () => char } }),
        cacheTtlMs: 0,
    });
    hub.registerDestination({
        id: 'teacher',
        label: 'Painel do Professor',
        group: 'academic',
        order: 55,
        hiddenWhenUnavailable: true,
        visible: async (_ctx, p) => service.isTeacher(p),
        available: async (_ctx, p) => (await service.isTeacher(p)) ? { ok: true } : { ok: false, reason: 'Restrito' },
        action: { type: 'event', target: 'viccs:classes:openTeacher' },
        resource: 'viccs-classes',
    });

    const snap1 = await hub.buildHubSnapshot(player, { bypassCache: true });
    assert.equal(snap1.character.professionLabel, 'Auror');
    assert.equal(snap1.character.isTeacher, true);
    assert.ok(snap1.destinations.some((d) => d.id === 'teacher'), 'Destino teacher deve aparecer imediatamente');

    // Remover professor -> some ao vivo
    await service.assignTeacher({ id: 1 }, { characterId: 42, active: false });
    const snap2 = await hub.buildHubSnapshot(player, { bypassCache: true });
    assert.equal(snap2.character.isTeacher, false);
    assert.ok(!snap2.destinations.some((d) => d.id === 'teacher'), 'Destino teacher deve sumir após remoção');

    // Profissão inválida recusada
    const badProf = await service.setProfession({ id: 1 }, { characterId: 42, professionId: 'nao_existe' });
    assert.equal(badProf.ok, false);
});

test('XP em quests/diálogos: padrão viccs-xp.json, limite máximo, idempotência e quests legadas', async () => {
    const xpCfg = loadXpConfig();
    assert.equal(xpCfg.sources.quest_completed.defaultAmount, 80);
    assert.equal(xpCfg.sources.quest_completed.ready, true);
    assert.equal(xpCfg.limits.maxQuestXp, 500);
    assert.equal(xpCfg.limits.maxStepXp, 200);

    // Normalização de diálogo respeita cap de etapa (200) e quest (500)
    const normalized = normalizeDialogueInput({
        dialogueId: 'missao_teste',
        label: 'Missão Teste',
        start: 'n1',
        nodes: {
            n1: {
                speaker: 'Mentor',
                text: 'Teste',
                options: [
                    {
                        id: 'opt_step',
                        label: 'Concluir etapa',
                        end: true,
                        rewards: [
                            { type: 'xp', scope: 'step', amount: 999 },
                            { type: 'xp', scope: 'quest', amount: 999 },
                        ],
                    },
                ],
            },
        },
    }, { config: { rewards: { maxStepXp: 200, maxQuestXp: 500 } } });
    assert.equal(normalized.ok, true);
    assert.equal(normalized.value.nodes.n1.options[0].rewards[0].amount, 200);
    assert.equal(normalized.value.nodes.n1.options[0].rewards[1].amount, 500);

    // Engine de recompensas + XP service em memória com idempotência
    const ledger = new Map();
    const xpTotals = new Map();
    const fakeXpDb = {
        async getCharacterXp(cid) { return { xp_total: xpTotals.get(cid) || 0 }; },
        async getXpLedgerByReference(ref) { return ledger.get(ref) || null; },
        async recordXpGrantAtomic(entry) {
            if (ledger.has(entry.reference)) return { duplicate: true };
            ledger.set(entry.reference, entry);
            xpTotals.set(entry.characterId, entry.xpTotalAfter);
            return { duplicate: false };
        },
    };
    const xpService = createXpService({ database: fakeXpDb, config: xpCfg });
    const rewardSvc = createRewardService({
        config: { rewards: { maxStepXp: 200, maxQuestXp: 500 } },
        viccsCore: { xp: xpService, audit: { record() {} } },
        viccsUiApi: { notify() {} },
        logger: { warn() {}, info() {} },
    });

    const player = { id: 9, nickname: 'aluno' };
    // Exceder limite é recusado
    const overCap = await rewardSvc.grantAll(player, 42, [{ type: 'xp', scope: 'step', amount: 250 }], { dialogueId: 'd1', optionId: 'o1' });
    assert.equal(overCap.ok, false);

    // Quest/recompensa sem campo amount usa padrão (80) e credita 1 única vez mesmo em retry
    const g1 = await rewardSvc.grantAll(player, 42, [{ type: 'xp', scope: 'quest' }], { dialogueId: 'd1', optionId: 'o1' });
    assert.equal(g1.ok, true);
    assert.equal((await xpService.get(42)).xpTotal, 80);

    const g2 = await rewardSvc.grantAll(player, 42, [{ type: 'xp', scope: 'quest' }], { dialogueId: 'd1', optionId: 'o1' });
    assert.equal(g2.ok, true);
    assert.equal((await xpService.get(42)).xpTotal, 80, 'Concessão repetida não deve duplicar XP');

    // Etapa separada soma corretamente
    const g3 = await rewardSvc.grantAll(player, 42, [{ type: 'xp', scope: 'step', amount: 45 }], { dialogueId: 'd1', optionId: 'o2' });
    assert.equal(g3.ok, true);
    assert.equal((await xpService.get(42)).xpTotal, 125);
});

