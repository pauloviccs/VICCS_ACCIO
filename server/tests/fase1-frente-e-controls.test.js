// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Fase 1 Frente E Tests
// Arquivo: server/tests/fase1-frente-e-controls.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sortingConfig = require('../resources/viccs-sorting/config/default.json');
const { createDatabase: createSortingDb } = require('../resources/viccs-sorting/server/database');
const { createCeremonyQueueService } = require('../resources/viccs-sorting/server/ceremony-queue');

const voiceConfig = require('../resources/viccs-voice/config/default.json');
const { normalizePttKey, RESERVED_PTT_CONFLICTS, createVoiceServer } = require('../resources/viccs-voice/server/main');

const {
    DEFAULT_KEYBIND_CATALOG,
    CRITICAL_RESERVED_KEYS,
    normalizeKeyName,
    validateKeyName,
    createKeybindService,
} = require('../resources/viccs-ui/server/keybind-service');

const { createCameraController, clampDistanceScale } = require('../resources/viccs-ui/client/camera-controller');

const spellsConfig = require('../resources/viccs-spells/config/default.json');
const { createDatabase: createSpellsDb } = require('../resources/viccs-spells/server/database');
const { createLoadoutService, LOADOUT_ROMAN } = require('../resources/viccs-spells/server/loadout-service');

// ── 1. Cerimônia sem teleporte direto para Salão Comunal ───────
test('1. Sorting config & ceremony-queue bloqueiam sendSortedToCommonRooms e nunca teleportam em end()', async () => {
    assert.equal(sortingConfig.ceremony.sendToCommonRoomsOnEnd, false);
    assert.equal(sortingConfig.ceremony.allowManualCommonRoomTeleport, false);

    let nextId = 1;
    const ceremonies = new Map();
    const queue = new Map();
    const mysql = {
        async migrate() {},
        async single(sql, params = []) {
            if (sql.includes('FROM viccs_sorting_ceremonies WHERE id = ?')) return ceremonies.get(Number(params[0])) || null;
            if (sql.includes('FROM viccs_sorting_ceremonies WHERE status IN')) {
                return [...ceremonies.values()].find((c) => ['draft', 'active', 'paused'].includes(c.status)) || null;
            }
            return null;
        },
        async query(sql, params = []) {
            if (sql.includes('INSERT INTO viccs_sorting_ceremonies')) {
                const id = nextId++;
                ceremonies.set(id, {
                    id,
                    teacher_character_id: params[0],
                    teacher_name: params[1],
                    status: params[2],
                    send_to_common_rooms_on_end: params[3],
                });
                return { insertId: id };
            }
            if (sql.includes('UPDATE viccs_sorting_ceremonies')) {
                const row = ceremonies.get(Number(params[params.length - 1]));
                if (row) row.status = params[0];
                return [];
            }
            if (sql.includes('FROM viccs_sorting_ceremony_queue WHERE ceremony_id = ?')) {
                return [...queue.values()].filter((q) => Number(q.ceremony_id) === Number(params[0]));
            }
            if (sql.includes('INSERT INTO viccs_sorting_ceremony_queue')) {
                queue.set(`${params[0]}:${params[1]}`, {
                    ceremony_id: params[0],
                    character_id: params[1],
                    character_name: params[2],
                    position: params[3],
                    status: params[4],
                    chosen_house: params[7],
                });
                return [];
            }
            return [];
        },
    };

    const transports = [];
    const student = { id: 10, connected: true, nickname: 'Aluno 1', emit() {} };
    const db = createSortingDb({ mysql, logger: { info() {} } });
    await db.init();
    const svc = createCeremonyQueueService({
        database: db,
        config: sortingConfig,
        core: { characters: { active: () => ({ id: 101, name: 'Aluno 1', academicYear: 1 }) } },
        houses: { membership: { get: async () => null } },
        getOnlinePlayers: () => [student],
        transportPlayer: async (p, dest) => { transports.push({ p: p.id, dest }); return { ok: true }; },
    });

    const draft = await svc.createDraft({
        teacherCharacterId: 999,
        teacherName: 'Diretor',
        studentCharacterIds: [101],
        sendToCommonRoomsOnEnd: true,
    });
    assert.equal(draft.ok, true);
    assert.equal(draft.ceremony.sendToCommonRoomsOnEnd, false);

    // Força aluno como selecionado
    await db.upsertCeremonyQueueItem({
        ceremonyId: draft.ceremony.id,
        characterId: 101,
        characterName: 'Aluno 1',
        position: 1,
        status: 'sorted',
        chosenHouse: 'gryffindor',
    });

    const manual = await svc.sendSortedToCommonRooms({ ceremonyId: draft.ceremony.id });
    assert.equal(manual.ok, false);
    assert.equal(manual.code, 'common_room_teleport_disabled');
    assert.match(manual.message, /RP|Salão Principal/i);
    assert.equal(transports.length, 0);

    const ended = await svc.end({ ceremonyId: draft.ceremony.id, teacherCharacterId: 999, sendToCommonRooms: true });
    assert.equal(ended.ok, true);
    assert.equal(transports.length, 0);
    assert.equal(ended.dispatchSummary?.skipped, true);
});

// ── 2. Conflito F8 → F11 e nomes de tecla ArcaneMP 1.20.3 ──────
test('2. viccs-voice usa F11 para diagnóstico (mute mantém F8) e valida teclas da DLL 1.20.3', () => {
    assert.equal(voiceConfig.diagnosticShortcutKey, 'f11');
    assert.equal(RESERVED_PTT_CONFLICTS.f8.toLowerCase().includes('mute'), true);

    const srv = createVoiceServer({ config: voiceConfig });
    assert.equal(srv.getClientConfig().diagnosticShortcutKey, 'f11');

    // Teclas aceitas da 1.20.3
    for (const k of [
        'minus', 'equals', 'leftbracket', 'rightbracket', 'backslash',
        'semicolon', 'quote', 'backquote', 'comma', 'period', 'slash', 'intlbackslash',
        'numpad0', 'numpad9', 'num4', 'numpadadd', 'numpadsubtract',
        'numpadmultiply', 'numpaddivide', 'numpaddecimal',
        'mouse1', 'mouse2', 'mouse3', 'mouse4', 'mouse5',
        'lshift', 'rshift', 'lctrl', 'rctrl', 'lalt', 'ralt', 'f11',
    ]) {
        assert.equal(normalizePttKey(k), k, `Deve aceitar tecla 1.20.3: ${k}`);
    }
    assert.equal(normalizePttKey('equal'), 'equals');
    assert.equal(normalizePttKey('bracketleft'), 'leftbracket');
    assert.equal(normalizePttKey('grave'), 'backquote');

    // Rejeitadas explicitamente
    assert.equal(normalizePttKey('wheelup'), '');
    assert.equal(normalizePttKey('wheeldown'), '');
    assert.equal(normalizePttKey('mousewheelup'), '');
    assert.equal(normalizePttKey('mousewheeldown'), '');
    assert.equal(normalizePttKey('f9'), '');
});

// ── 3. keybind-service: defaults sem conflito, reservados, conflito e DB mock ─
test('3. keybind-service valida 1.20.3, bloqueia reservados/conflitos e persiste via mysql mock', async () => {
    // Defaults não conflitam entre si nem com reservados críticos
    const seen = new Set();
    for (const item of DEFAULT_KEYBIND_CATALOG) {
        const key = normalizeKeyName(item.defaultKey);
        assert.ok(key, `Default inválido em ${item.id}: ${item.defaultKey}`);
        assert.equal(Boolean(CRITICAL_RESERVED_KEYS[key]), false, `Default reservado em ${item.id}: ${key}`);
        assert.equal(seen.has(key), false, `Default duplicado: ${item.id} -> ${key}`);
        seen.add(key);
    }

    const byId = new Map(DEFAULT_KEYBIND_CATALOG.map((d) => [d.id, d.defaultKey]));
    assert.equal(byId.get('voice-self-mute'), 'f8');
    assert.equal(byId.get('voice-diagnostic'), 'f11');
    assert.equal(byId.get('talents-toggle'), 't');
    assert.notEqual(byId.get('camera-toggle-fp'), 'v', 'Câmera não pode conflitar com PTT (v)');

    // Validação direta
    assert.equal(validateKeyName('wheelup').ok, false);
    assert.equal(validateKeyName('wheeldown').ok, false);
    assert.equal(validateKeyName('f9').ok, false);
    assert.equal(validateKeyName('escape').ok, false);
    assert.equal(validateKeyName('mouse1').ok, false);
    assert.equal(validateKeyName('mouse2').ok, false);
    assert.equal(validateKeyName('numpadadd').ok, true);

    // Persistência mock MariaDB
    const table = new Map();
    const migrations = [];
    const mysql = {
        async migrate(stream, list) { migrations.push({ stream, versions: list.map((m) => m.version) }); },
        async query(sql, params = []) {
            if (sql.includes('SELECT action_id, key_name')) {
                const cid = Number(params[0]);
                return [...table.values()].filter((r) => r.character_id === cid);
            }
            if (sql.includes('INSERT INTO viccs_player_keybinds')) {
                const [cid, actionId, keyName] = params;
                table.set(`${cid}:${actionId}`, { character_id: Number(cid), action_id: actionId, key_name: keyName, updated_at: '2026-12-30' });
                return [];
            }
            if (sql.includes('DELETE FROM viccs_player_keybinds WHERE character_id = ? AND action_id = ?')) {
                table.delete(`${Number(params[0])}:${params[1]}`);
                return [];
            }
            if (sql.includes('DELETE FROM viccs_player_keybinds WHERE character_id = ?')) {
                for (const k of [...table.keys()]) {
                    if (k.startsWith(`${Number(params[0])}:`)) table.delete(k);
                }
                return [];
            }
            return [];
        },
    };

    const kb = createKeybindService({ mysql });
    await kb.ensureSchema();
    assert.deepEqual(migrations[0], { stream: 'viccs-ui-keybinds', versions: [1] });

    // Conflito com mute (F8)
    const conflict = await kb.setKeybind(42, 'camera-toggle-fp', 'f8');
    assert.equal(conflict.ok, false);
    assert.equal(conflict.code, 'key_conflict');
    assert.equal(conflict.conflictActionId, 'voice-self-mute');

    // Altera câmera para numpadmultiply e confirma persistência
    const saved = await kb.setKeybind(42, 'camera-toggle-fp', 'numpadmultiply');
    assert.equal(saved.ok, true);
    assert.equal((await kb.getEffectiveMap(42))['camera-toggle-fp'], 'numpadmultiply');

    // Reset individual e reset total
    await kb.resetKeybind(42, 'camera-toggle-fp');
    assert.equal((await kb.getEffectiveMap(42))['camera-toggle-fp'], byId.get('camera-toggle-fp'));
    await kb.setKeybind(42, 'talents-toggle', 'g');
    await kb.resetAllKeybinds(42);
    assert.equal((await kb.getEffectiveMap(42))['talents-toggle'], 't');
});

// ── 4. camera-controller: feature-detect + toggle + scale clamp ─
test('4. camera-controller faz feature-detect, alterna 1ª/3ª pessoa e limita escala 0.5..4', () => {
    assert.equal(clampDistanceScale(0.1), 0.5);
    assert.equal(clampDistanceScale(9.5), 4.0);
    assert.equal(clampDistanceScale(1.8), 1.8);

    // Sem API nativa -> fallback seguro
    const unsupported = createCameraController({ cameraApi: {} });
    assert.equal(unsupported.supportsFirstPerson(), false);
    const noToggle = unsupported.toggleFirstPerson();
    assert.equal(noToggle.ok, false);
    assert.equal(noToggle.reason, 'first_person_unsupported');

    // Com API nativa 1.20.3
    let fp = false;
    let scale = 1.0;
    const ctrl = createCameraController({
        cameraApi: {
            getFirstPerson: () => fp,
            setFirstPerson: (v) => { fp = Boolean(v); },
            setDistanceScale: (s) => { scale = s; },
        },
    });
    assert.equal(ctrl.supportsFirstPerson(), true);
    const r1 = ctrl.toggleFirstPerson();
    assert.equal(r1.ok, true);
    assert.equal(r1.firstPerson, true);
    const r2 = ctrl.applyPreset('wide');
    assert.equal(r2.ok, true);
    assert.equal(r2.firstPerson, false);
    assert.equal(scale, 1.8);
});

// ── 5. loadout-service: 4×4 sem zerar loadouts 1–3 + ciclo ──────
test('5. loadout-service migra slot legado, preserva loadouts 1–3 no sync nativo e faz ciclo 0..3', async () => {
    const loadoutsTable = new Map();
    const legacySlots = new Map([[7, { character_id: 7, slot_1: 'Lumos', slot_2: 'Accio', slot_3: null, slot_4: null }]]);
    const migrations = [];
    const mysql = {
        async migrate(stream, list) { migrations.push({ stream, versions: list.map((m) => m.version) }); },
        async single(sql, params = []) {
            if (sql.includes('FROM viccs_character_spell_slots')) return legacySlots.get(Number(params[0])) || null;
            return null;
        },
        async query(sql, params = []) {
            if (sql.includes('FROM viccs_character_spell_loadouts')) {
                const cid = Number(params[0]);
                return [...loadoutsTable.values()]
                    .filter((r) => r.character_id === cid)
                    .sort((a, b) => a.loadout_index - b.loadout_index);
            }
            if (sql.includes('INSERT INTO viccs_character_spell_loadouts')) {
                const [cid, idx, s1, s2, s3, s4] = params;
                loadoutsTable.set(`${cid}:${idx}`, {
                    character_id: Number(cid),
                    loadout_index: Number(idx),
                    slot_1: s1, slot_2: s2, slot_3: s3, slot_4: s4,
                });
                return [];
            }
            if (sql.includes('INSERT INTO viccs_character_spell_slots')) {
                const [cid, s1, s2, s3, s4] = params;
                legacySlots.set(Number(cid), { character_id: Number(cid), slot_1: s1, slot_2: s2, slot_3: s3, slot_4: s4 });
                return [];
            }
            if (sql.includes('DELETE FROM viccs_character_spell_loadouts')) {
                for (const k of [...loadoutsTable.keys()]) {
                    if (k.startsWith(`${Number(params[0])}:`)) loadoutsTable.delete(k);
                }
                return [];
            }
            return [];
        },
    };

    const syncedAssignments = [];
    const db = createSpellsDb({ mysql, logger: { info() {} } });
    await db.init();
    assert.deepEqual(migrations[0], { stream: 'viccs-spells', versions: [1, 2, 3] });

    const service = createLoadoutService({
        database: db,
        hmpSpells: {
            loadouts: {
                setAssignments: async (_p, grid) => { syncedAssignments.push(grid); return true; },
            },
        },
    });
    const player = { id: 1, connected: true };
    const loaded = await service.getLoadouts(7);
    assert.deepEqual(loaded.loadouts[0], ['Lumos', 'Accio', null, null]);
    assert.deepEqual(loaded.activeLoadoutRoman, 'I');

    // Configura loadout 1 (II) e 3 (IV) sem zerar o 0 (I)
    await service.setLoadout(7, 1, ['Levioso', 'Depulso', null, null], { player });
    await service.setLoadout(7, 3, ['Incendio', 'Confringo', 'Glacius', 'Diffindo'], { player });

    // Troca para loadout 1 (II): projeta o conjunto ativo no diamante nativo 0 sem perder os 4 conjuntos em DB/RAM
    const cycled1 = await service.cycleLoadout(7, 1, { player });
    assert.equal(cycled1.activeLoadoutIndex, 1);
    assert.equal(cycled1.activeLoadoutRoman, 'II');
    const lastSync = syncedAssignments[syncedAssignments.length - 1];
    assert.deepEqual(lastSync[0], ['Levioso', 'Depulso', null, null]);
    assert.deepEqual(lastSync[1], [null, null, null, null]);
    assert.deepEqual(lastSync[3], [null, null, null, null]);
    const savedAll = await service.getLoadouts(7);
    assert.deepEqual(savedAll.loadouts[0], ['Lumos', 'Accio', null, null]);
    assert.deepEqual(savedAll.loadouts[1], ['Levioso', 'Depulso', null, null]);
    assert.deepEqual(savedAll.loadouts[3], ['Incendio', 'Confringo', 'Glacius', 'Diffindo']);

    // Ciclo reverso 0 - 1 -> 3 (IV)
    await service.setActiveLoadout(7, 0, { player });
    const prev = await service.cycleLoadout(7, -1, { player });
    assert.equal(prev.activeLoadoutIndex, 3);
    assert.equal(prev.activeLoadoutRoman, LOADOUT_ROMAN[3]);

    // Feitiço aprendido continua usável fora dos 4×4 slots
    assert.equal(service.canUseLearnedSpell(['Lumos', 'Reparo'], 'Reparo'), true);
    assert.equal(service.canUseLearnedSpell(['Lumos'], 'AvadaKedavra'), false);
});

// ── 6. Nox + supressão 1x/sessão de warnings ABL_WandCastFail / VFX_P_BasicCast_Fizzle ─
test('6. viccs-spells client desliga Lumos via Spells.castRecord("Nox") com fallback e silencia warnings repetidos', () => {
    assert.equal(spellsConfig.nox?.nativeRecordId, 'Nox');
    assert.equal(spellsConfig.nox?.icon, 'fw://resources/viccs-ui/ui/assets/hl/spells/lumos.png');
    assert.equal(spellsConfig.nox?.iconIsProvisional, true);

    const clientSrc = fs.readFileSync(
        path.resolve(__dirname, '../resources/viccs-spells/client/main.js'),
        'utf8',
    );

    const loadClientHarness = (spellsMock, { playAbility = () => false, fxSpawn = () => null } = {}) => {
        const handlers = new Map();
        const warns = [];
        let abilityCalls = 0;
        let fxCalls = 0;
        let nowMs = 10000;
        const origNow = Date.now;
        const ctx = {
            console,
            Math,
            Number,
            String,
            Boolean,
            Array,
            Object,
            JSON,
            Map,
            Set,
            Date: Object.assign(function FakeDate() { return new origNow(); }, { now: () => nowMs }),
            setTimeout: () => 1,
            clearTimeout: () => {},
            Imports: { get: () => ({ logger: { create: () => ({ info() {}, warn: (m) => warns.push(m), debug() {} }) }, input: {} }) },
            Web: { createView: () => -1, on() {}, emit() {}, showView() {}, focusView() {}, hideView() {}, destroyView() {} },
            Events: { on: (ev, fn) => handlers.set(ev, fn), emit() {}, emitServer() {} },
            Spells: spellsMock,
            LocalPlayer: {
                getPosition: () => ({ x: 0, y: 0, z: 0 }),
                getRotation: () => ({ yaw: 0 }),
                playAbility: (...args) => { abilityCalls += 1; return playAbility(...args); },
            },
            Fx: { spawn: (...args) => { fxCalls += 1; return fxSpawn(...args); } },
            Audio: { playSound: () => true },
        };
        vm.runInNewContext(clientSrc, ctx, { filename: 'viccs-spells-client-main.js' });
        return {
            emit: (ev, payload) => handlers.get(ev)?.(typeof payload === 'string' ? payload : JSON.stringify(payload)),
            warns,
            getAbilityCalls: () => abilityCalls,
            getFxCalls: () => fxCalls,
            advanceTime: (ms) => { nowMs += ms; },
        };
    };

    // Caso A: castRecord("Nox") funciona mesmo com Lumos fora do diamante
    const recordCalls = [];
    const h1 = loadClientHarness({
        castRecord: (id) => { recordCalls.push(id); return true; },
        cast: () => { throw new Error('não deveria cair no fallback'); },
        currentLoadout: () => 0,
        loadout: () => ({ slots: [null, null, null, null] }),
    });
    h1.emit('localSpellCast', '/Game/Spells/Lumos/LumosSpellTool');
    h1.emit('viccs:spells:forceStop', { spellId: 'Lumos' });
    assert.deepEqual(recordCalls, ['Nox']);

    // Caso B: castRecord ausente/falha -> fallback para Spells.cast(lumosSlot)
    const castSlots = [];
    const h2 = loadClientHarness({
        castRecord: () => false,
        cast: (slot) => { castSlots.push(slot); return true; },
        currentLoadout: () => 0,
        loadout: () => ({ slots: [null, '/Game/Spells/Lumos/Lumos', null, null] }),
    });
    h2.emit('localSpellCast', '/Game/Spells/Lumos/LumosSpellTool');
    h2.emit('viccs:spells:forceStop', { spellId: 'Lumos' });
    assert.deepEqual(castSlots, [1]);

    // Caso C: warnings de ABL_WandCastFail e VFX_P_BasicCast_Fizzle ocorrem no máx 1x/sessão
    h2.emit('viccs:spells:castFailed', { code: 'insufficient_mana' });
    h2.advanceTime(500);
    h2.emit('viccs:spells:castFailed', { code: 'insufficient_mana' });
    h2.advanceTime(500);
    h2.emit('viccs:spells:castFailed', { code: 'cooldown' });
    assert.equal(h2.getAbilityCalls(), 1, 'ABL_WandCastFail não deve repetir após falhar 1x');
    assert.equal(h2.getFxCalls(), 1, 'VFX_P_BasicCast_Fizzle não deve repetir após falhar 1x');
    assert.equal(h2.warns.filter((w) => w.includes('ABL_WandCastFail')).length, 1);
    assert.equal(h2.warns.filter((w) => w.includes('VFX_P_BasicCast_Fizzle')).length, 1);
});

// ── 7. HUD preserva 5 presets de layout + 4 slots de magia + indicador I–IV ──
test('7. viccs-ui/ui/hud/app.js preserva editorMaxSlots=5 (presets HUD), 4 slots de magia e indicador I–IV', () => {
    const hudApp = fs.readFileSync(
        path.resolve(__dirname, '../resources/viccs-ui/ui/hud/app.js'),
        'utf8',
    );
    assert.match(hudApp, /let editorMaxSlots = 5;/);
    assert.match(hudApp, /const MAX_SPELL_SLOTS = 4;/);
    assert.match(hudApp, /hud-spell-loadout-badge/);
    assert.match(hudApp, /spells:loadout:cycle/);
});
