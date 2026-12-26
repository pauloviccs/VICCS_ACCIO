'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const uiServerSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
const uiClientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
const uiCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
const questsServerSrc = fs.readFileSync(path.resolve(__dirname, '../../viccs-quests/server/main.js'), 'utf8');
const questsClientSrc = fs.readFileSync(path.resolve(__dirname, '../../viccs-quests/client/main.js'), 'utf8');
const needsServerSrc = fs.readFileSync(path.resolve(__dirname, '../../viccs-needs/server/main.js'), 'utf8');

function createFakeClock(startMs = 200000) {
    let nowMs = startMs;
    let nextId = 1;
    const timers = new Map();
    const intervals = new Map();

    class FakeDate extends Date {
        static now() {
            return nowMs;
        }
    }

    const setTimeoutFake = (fn, ms = 0) => {
        const id = nextId++;
        timers.set(id, { fn, runAt: nowMs + Math.max(0, Number(ms) || 0) });
        return id;
    };

    const clearTimeoutFake = (id) => {
        timers.delete(id);
    };

    const setIntervalFake = (fn, ms = 180) => {
        const id = nextId++;
        intervals.set(id, { fn, ms: Math.max(1, Number(ms) || 180) });
        return id;
    };

    const clearIntervalFake = (id) => {
        intervals.delete(id);
    };

    const advance = (ms) => {
        const target = nowMs + ms;
        while (true) {
            let earliestId = null;
            let earliest = null;
            for (const [id, entry] of timers.entries()) {
                if (entry.runAt <= target && (!earliest || entry.runAt < earliest.runAt)) {
                    earliest = entry;
                    earliestId = id;
                }
            }
            if (!earliest) break;
            nowMs = earliest.runAt;
            timers.delete(earliestId);
            earliest.fn();
        }
        nowMs = target;
    };

    const tickIntervals = () => {
        for (const entry of [...intervals.values()]) {
            entry.fn();
        }
    };

    return {
        FakeDate,
        setTimeout: setTimeoutFake,
        clearTimeout: clearTimeoutFake,
        setInterval: setIntervalFake,
        clearInterval: clearIntervalFake,
        advance,
        tickIntervals,
        activeTimerCount: () => timers.size,
        activeIntervalCount: () => intervals.size,
    };
}

function loadUiServerEnv(playersById = new Map()) {
    const clock = createFakeClock();
    const serverEvents = new Map();
    const clientEvents = new Map();
    const emittedServer = [];
    const exportsMap = new Map();

    const add = (map, k, fn) => {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(fn);
    };

    const sandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, Error,
        Date: clock.FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval,
        clearInterval: clock.clearInterval,
        PlayerManager: {
            getById: (id) => playersById.get(Number(id)) || null,
            getAll: () => [...playersById.values()],
        },
        require: (id) => require(id.startsWith('.') ? path.resolve(__dirname, '../server', id) : id),
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {}, error: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-ui') return { notify: () => true };
                return {
                    config: { load: () => uiCfg },
                    registry: { register: () => {}, setReady: () => {} },
                    ecosystem: { getApi: () => null },
                    safeImport: () => null,
                };
            },
        },
        Exports: { register: (k, v) => exportsMap.set(k, v) },
        Events: {
            on: (ev, fn) => add(serverEvents, ev, fn),
            onClient: (ev, fn) => add(clientEvents, ev, fn),
            emit: (ev, payload) => emittedServer.push({ ev, payload }),
        },
    };

    vm.runInNewContext(uiServerSrc, sandbox, { filename: 'viccs-ui/server/main.js' });

    return {
        clock,
        exportsMap,
        emittedServer,
        emitServer: (ev, payload) => {
            for (const fn of serverEvents.get(ev) || []) fn(payload);
        },
        emitClient: (ev, player, raw) => {
            for (const fn of clientEvents.get(ev) || []) fn(player, raw);
        },
    };
}

function loadUiClientEnv() {
    const clock = createFakeClock();
    const events = new Map();
    const emittedLocal = [];
    const emittedServer = [];
    const shortcuts = new Map();
    const webEmits = [];
    const notifications = [];
    const castingCalls = [];
    const sounds = [];
    const fxCalls = [];
    const avatarCreates = [];
    const avatarUpdates = [];
    const avatarDestroys = [];
    const emoteCalls = [];
    const warnings = [];
    const infos = [];
    let castBasicCalls = 0;
    let equipCalls = 0;
    let unequipCalls = 0;
    let liveEquipped = false;
    let nextAvatarId = 1;
    let avatarStateObj = { ok: true, ready: false, visible: false, backdrop: false, match: { status: 'off' } };

    const add = (map, k, fn) => {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(fn);
    };

    const sandbox = {
        console: {
            log: () => {},
            info: (...a) => infos.push(a.join(' ')),
            warn: (...a) => warnings.push(a.join(' ')),
            error: (...a) => warnings.push(a.join(' ')),
        },
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Error,
        Date: clock.FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval,
        clearInterval: clock.clearInterval,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {}, error: () => {} }) },
                        input: {
                            controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                            shortcuts: {
                                register: (def) => {
                                    shortcuts.set(def.id, def);
                                    return () => shortcuts.delete(def.id);
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-ui') {
                    return { notify: (p) => notifications.push(p) };
                }
                return {};
            },
        },
        Events: {
            on: (ev, fn) => add(events, ev, fn),
            emit: (ev, raw) => {
                emittedLocal.push({ ev, raw, data: typeof raw === 'string' ? JSON.parse(raw) : raw });
                for (const fn of events.get(ev) || []) fn(raw);
            },
            emitServer: (ev, raw) => {
                emittedServer.push({ ev, raw, data: typeof raw === 'string' ? JSON.parse(raw) : raw });
            },
        },
        Web: {
            createView: () => 5,
            on: () => {},
            emit: (viewId, ev, payload) => webEmits.push({ viewId, ev, payload }),
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setKeySwallowed: () => {},
            areControlsLocked: () => false,
            notify: (m) => notifications.push({ description: m }),
        },
        Audio: {
            playSound: (s) => { sounds.push(s); return 1; },
            setMutedEvents: () => [],
        },
        Fx: {
            spawn: (asset, pos) => { fxCalls.push({ asset, pos }); return 1; },
            destroy: () => {},
        },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        Spells: {
            _castBasic: () => { castBasicCalls += 1; return true; },
        },
        AvatarPreview: {
            create: (cfg) => {
                avatarCreates.push(cfg);
                return nextAvatarId++;
            },
            update: (id, patch) => {
                avatarUpdates.push({ id, patch });
                return true;
            },
            state: () => avatarStateObj,
            destroy: (id) => {
                avatarDestroys.push(id);
            },
        },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            gameplayStat: () => 100,
            setCastingEnabled: (allow) => castingCalls.push(Boolean(allow)),
            emotePreview: (opts) => emoteCalls.push(opts),
            wand: {
                isEquipped: () => liveEquipped,
                equip: () => { equipCalls += 1; },
                unequip: () => { unequipCalls += 1; },
            },
        },
    };

    vm.runInNewContext(uiClientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    for (const fn of events.get('viccs:ui:hud:meta') || []) {
        fn(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Harry' }));
    }

    return {
        clock,
        events,
        emittedLocal,
        emittedServer,
        shortcuts,
        webEmits,
        notifications,
        castingCalls,
        sounds,
        fxCalls,
        avatarCreates,
        avatarUpdates,
        avatarDestroys,
        emoteCalls,
        warnings,
        infos,
        setLiveEquipped: (v) => { liveEquipped = v; },
        setAvatarState: (st) => { avatarStateObj = st; },
        getStats: () => ({ castBasicCalls, equipCalls, unequipCalls, liveEquipped }),
        emitLocal: (ev, raw) => {
            for (const fn of events.get(ev) || []) fn(raw);
        },
    };
}

test('server proof: PlayerWand usa equipped() (sem tocar isEquipped), aplica autoridade de mana e encaminha Olivaras', () => {
    let equippedState = true;
    const playerEmits = [];
    const players = new Map();
    const player = {
        id: 42,
        connected: true,
        wand: {
            equipped: () => equippedState,
            get isEquipped() {
                throw new Error('isEquipped NÃO existe em ArcaneMPServer.exe PlayerWand!');
            },
            equip: (cb) => { equippedState = true; cb(null); },
            unequip: (cb) => { equippedState = false; cb(null); },
        },
        emit: (ev, raw) => playerEmits.push({ ev, data: JSON.parse(raw) }),
    };
    players.set(42, player);

    const env = loadUiServerEnv(players);
    const wandApi = env.exportsMap.get('wand');
    assert.ok(wandApi, 'Exports.wand deve existir');
    assert.equal(wandApi.isEquipped(player), true);
    assert.equal(wandApi.canCast(player).ok, true);
    assert.equal(wandApi.canToggle(player).ok, true);

    // Mana zerada trava autoridade no servidor
    env.emitServer('viccs:needs:manaDepleted', { playerId: 42, manaMax: 100, unlockThreshold: 10 });
    assert.equal(wandApi.isManaLocked(42), true);
    assert.equal(wandApi.canCast(player).code, 'WAND_MANA_LOCKED');
    assert.equal(wandApi.canToggle(player).code, 'WAND_MANA_LOCKED');
    assert.ok(env.emittedServer.some((e) => e.ev === 'viccs:ui:wand:stopToggles' && e.payload.playerId === 42));

    // Recusa equip enquanto mana estiver travada
    equippedState = false;
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: true }));
    assert.equal(equippedState, false);
    assert.equal(playerEmits.at(-1).data.code, 'WAND_MANA_LOCKED');

    // Histerese: 5% não destrava; 10% destrava
    env.emitServer('viccs:needs:updated', { playerId: 42, needs: { mana: 5, manaMax: 100 } });
    assert.equal(wandApi.isManaLocked(42), true);
    env.emitServer('viccs:needs:updated', { playerId: 42, needs: { mana: 10, manaMax: 100 } });
    assert.equal(wandApi.isManaLocked(42), false);

    // Encaminha equip externo do Olivaras
    equippedState = true;
    env.emitServer('viccs:quests:wandEquipped', { playerId: 42, source: 'ollivanders_confirm' });
    const ext = playerEmits.find((e) => e.ev === 'viccs:ui:wand:externalEquip');
    assert.ok(ext);
    assert.equal(ext.data.source, 'ollivanders_confirm');
    assert.equal(ext.data.equipped, true);
});

test('input buffering + invariant: clique esquerdo com varinha GUARDADA bloqueia cast, saca e re-dispara ao chegar em NA_MAO', () => {
    const env = loadUiClientEnv();
    const click = env.shortcuts.get('wand-basic-attack-buffer');
    assert.ok(click, 'atalho mouse1 deve existir');
    assert.equal(click.key, 'mouse1');

    // Garante estado inicial GUARDADA com casting bloqueado
    env.clock.tickIntervals();
    assert.equal(env.castingCalls.at(-1), false, 'varinha guardada deve manter setCastingEnabled(false)');

    // Clique esquerdo com varinha guardada -> SACANDO + cast buffered
    click.handler();
    assert.equal(env.getStats().equipCalls, 1);
    assert.equal(env.getStats().castBasicCalls, 0, 'nunca conjurar antes da varinha estar NA_MAO');
    const sacandoEvt = env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1);
    assert.equal(sacandoEvt.data.state, 'SACANDO');
    assert.equal(sacandoEvt.data.hasBufferedCast, true);

    // Jogo confirma que a varinha chegou NA_MAO -> desbloqueia e dispara cast buffered
    env.setLiveEquipped(true);
    env.clock.tickIntervals();
    assert.equal(env.castingCalls.at(-1), true, 'NA_MAO deve liberar setCastingEnabled(true)');
    assert.equal(env.getStats().castBasicCalls, 1, 'cast buffered deve disparar uma única vez ao chegar em NA_MAO');
    const maoEvt = env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1);
    assert.equal(maoEvt.data.state, 'NA_MAO');

    // Timeout de saque não dispara cast atrasado (liveness)
    env.setLiveEquipped(false);
    env.clock.tickIntervals(); // volta para GUARDADA
    env.clock.advance(400);
    click.handler(); // SACANDO com buffer
    env.clock.advance(2000); // excede WAND_TRANSITION_TIMEOUT_MS (1600ms) e TTL (1800ms)
    assert.equal(env.getStats().castBasicCalls, 1, 'buffer expirado não pode disparar após timeout');
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'GUARDADA');
});

test('liveness + BLOQUEADA_MANA: para toggles, guarda, backoff crescente se BT re-sacar e histerese sem re-sacar', () => {
    const env = loadUiClientEnv();
    env.setLiveEquipped(true);
    env.clock.tickIntervals(); // sincroniza NA_MAO

    // Liga um toggle válido em NA_MAO
    env.emitLocal('localSpellCast', JSON.stringify({ spell: 'lumos', toggle: true }));
    assert.equal(env.emittedLocal.some((e) => e.ev === 'viccs:ui:wand:toggleDenied'), false);

    // Mana zera -> BLOQUEADA_MANA, para toggles, fizzle, bloqueia casting e tenta guardar
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 0, manaMax: 100 }));
    assert.equal(env.castingCalls.at(-1), false);
    assert.ok(env.emittedLocal.some((e) => e.ev === 'viccs:ui:wand:stopToggles'));
    assert.ok(env.emittedServer.some((e) => e.ev === 'viccs:ui:wand:stopToggles'));
    assert.ok(env.emittedLocal.some((e) => e.ev === 'viccs:ui:wand:fizzle'));
    assert.equal(env.getStats().unequipCalls, 1);

    // Toggle enquanto BLOQUEADA_MANA é recusado
    env.emitLocal('localSpellCast', JSON.stringify({ spell: 'disillusionment', toggle: true }));
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:toggleDenied').at(-1).data.code, 'WAND_MANA_LOCKED');

    // BT re-saca a varinha (WAND_REVERTED): NÃO luta em loop, marca btCombatOwned e escala backoff
    env.emitLocal('viccs:ui:wand:toggle:result', JSON.stringify({ ok: false, code: 'WAND_REVERTED', equipped: true, retryAfterMs: 1800 }));
    const btEvt = env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1);
    assert.equal(btEvt.data.state, 'BLOQUEADA_MANA');
    assert.equal(btEvt.data.btCombatOwned, true);
    assert.equal(btEvt.data.canCast, false);

    // Em 1000ms (< 1800ms), não retenta unequip()
    env.clock.advance(1000);
    assert.equal(env.getStats().unequipCalls, 1);

    // Em +900ms (total 1900ms), retenta 1x (2º attempt)
    env.clock.advance(900);
    assert.equal(env.getStats().unequipCalls, 2);

    // BT re-saca de novo dentro de 60 ticks -> detecta no poll e dobra backoff (3600ms)
    env.emitLocal('viccs:ui:wand:toggle:result', JSON.stringify({ ok: false, code: 'WAND_REVERTED', equipped: true, retryAfterMs: 1800 }));
    env.clock.advance(2500);
    assert.equal(env.getStats().unequipCalls, 2, 'backoff crescente deve esperar > 2500ms na segunda reversão');
    env.clock.advance(2000);
    assert.equal(env.getStats().unequipCalls, 3);

    // Recuperação abaixo da histerese (9%) continua BLOQUEADA_MANA
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 9, manaMax: 100 }));
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'BLOQUEADA_MANA');

    // Recuperação acima da histerese (10%) com varinha guardada vai para GUARDADA sem re-sacar
    const equipsBefore = env.getStats().equipCalls;
    env.setLiveEquipped(false);
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 10, manaMax: 100 }));
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'GUARDADA');
    assert.equal(env.getStats().equipCalls, equipsBefore, 'não deve re-sacar sozinha ao recuperar mana');

    // Se recuperar com a BT ainda segurando sacada, vai para NA_MAO
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 0, manaMax: 100 }));
    env.setLiveEquipped(true);
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 15, manaMax: 100 }));
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'NA_MAO');
    assert.equal(env.castingCalls.at(-1), true);
});

test('Olivaras equip é absorvido na FSM (sem bypass de BLOQUEADA_MANA) e resourceStop libera castingLock', () => {
    const env = loadUiClientEnv();
    env.setLiveEquipped(true);
    env.emitLocal('viccs:quests:wandEquipped', JSON.stringify({ source: 'ollivanders_confirm' }));
    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'NA_MAO');

    // Se mana estiver zerada, equip externo NÃO bypassa BLOQUEADA_MANA
    env.emitLocal('viccs:needs:manaState', JSON.stringify({ locked: true, reason: 'mana_depleted' }));
    env.setLiveEquipped(true);
    env.emitLocal('viccs:ui:wand:externalEquip', JSON.stringify({ source: 'ollivanders_preview' }));
    const st = env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1);
    assert.equal(st.data.state, 'BLOQUEADA_MANA');
    assert.equal(st.data.canCast, false);

    // resourceStop sempre devolve setCastingEnabled(true)
    env.emitLocal('resourceStop', 'viccs-ui');
    assert.equal(env.castingCalls.at(-1), true);
    assert.equal(env.clock.activeTimerCount(), 0);

    // Hooks presentes nos arquivos fonte de viccs-quests e viccs-needs
    assert.match(questsServerSrc, /viccs:quests:wandEquipped/);
    assert.match(questsClientSrc, /viccs:quests:wandEquipped/);
    assert.match(needsServerSrc, /viccs:needs:manaDepleted/);
    assert.match(needsServerSrc, /viccs:needs:manaRecovered/);
});

test('patch frente-t AvatarPreview: backdrop.match=false, depth=120, alerta backdrop=false, emote no reuso e cooldown destroy->create', () => {
    const env = loadUiClientEnv();
    env.setAvatarState({ ok: true, ready: false, visible: false, backdrop: false, match: { status: 'off' } });

    env.emitLocal('viccs:ui:avatar:claim', JSON.stringify({ owner: 'book', viewId: 7 }));
    assert.equal(env.avatarCreates.length, 1);
    assert.equal(env.avatarCreates[0].backdrop.match, false, 'default de backdrop.match deve ser false');
    assert.equal(env.avatarCreates[0].world.depth, 120, 'world.depth deve permanecer 120');
    assert.ok(env.warnings.some((w) => w.includes('slab inativo') && w.includes('backdrop=false')), 'deve alertar quando backdrop === false');

    // Sem dupla emissão quando targetViewId >= 0
    const viewEmits = env.webEmits.filter((e) => e.viewId === 7 && e.ev === 'viccs:avatar:state').length;
    const busEmits = env.emittedLocal.filter((e) => e.ev === 'viccs:ui:avatar:state:book').length;
    assert.ok(viewEmits >= 1);
    assert.equal(busEmits, 0, 'não deve duplicar via Events.emit quando viewId >= 0');

    // Reuso também desliga emotePreview
    const emotesBeforeReuse = env.emoteCalls.length;
    env.emitLocal('viccs:ui:avatar:claim', JSON.stringify({ owner: 'book', viewId: 7, framing: 'head' }));
    assert.equal(env.avatarUpdates.length, 1);
    assert.equal(env.emoteCalls.length, emotesBeforeReuse + 1, 'reuso deve desligar emotePreview');

    // Troca imediata de dono aplica cooldown destroy->create
    env.emitLocal('viccs:ui:avatar:claim', JSON.stringify({ owner: 'inventory', viewId: 9 }));
    assert.equal(env.avatarDestroys.length, 1);
    assert.equal(env.avatarCreates.length, 1, 'não deve chamar create na mesma tick após destroy');
    env.clock.advance(300);
    assert.equal(env.avatarCreates.length, 2, 'deve criar após cooldown de 280ms');

    env.emitLocal('resourceStop', 'viccs-ui');
    assert.equal(env.clock.activeTimerCount(), 0);
});

test('regressão F5 rápido (sessão 58): draw -> stow -> WAND_REVERTED atrasado é ignorado por seq sem reverter guarda nem bloquear F5', () => {
    const serverPlayers = new Map();
    const serverEmits = [];
    let serverEquipped = false;
    const player = {
        id: 77,
        connected: true,
        wand: {
            equipped: () => serverEquipped,
            equip: (cb) => { serverEquipped = true; cb(null); },
            unequip: (cb) => { serverEquipped = false; cb(null); },
        },
        emit: (ev, raw) => serverEmits.push({ ev, data: JSON.parse(raw) }),
    };
    serverPlayers.set(77, player);
    const srv = loadUiServerEnv(serverPlayers);

    // Servidor ecoa seq monotônico em clientApplied:true e em WAND_REVERTED
    srv.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: true, clientApplied: true, seq: 11 }));
    assert.equal(serverEmits.at(-1).data.seq, 11);
    srv.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: true, clientApplied: true, reverted: true, seq: 12 }));
    assert.equal(serverEmits.at(-1).data.code, 'WAND_REVERTED');
    assert.equal(serverEmits.at(-1).data.seq, 12);

    // Client reproduz exatamente o F5 rápido da sessão 58:
    // 18:43:27.614 draw (seq=1) -> +601ms stow (seq=2) -> +208ms WAND_REVERTED atrasado (seq=1)
    const env = loadUiClientEnv();
    const f5 = env.shortcuts.get('wand-equip-toggle');
    assert.ok(f5, 'atalho F5 deve existir');

    f5.handler(); // GUARDADA -> SACANDO
    env.setLiveEquipped(true);
    env.clock.tickIntervals(); // SACANDO -> NA_MAO
    const drawToggle = env.emittedServer.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1);
    assert.equal(drawToggle.data.equipped, true);
    assert.ok(Number.isSafeInteger(drawToggle.data.seq) && drawToggle.data.seq >= 1, 'draw deve enviar seq monotônico');

    env.clock.advance(601);
    f5.handler(); // NA_MAO -> GUARDANDO
    env.setLiveEquipped(false);
    env.clock.tickIntervals(); // GUARDANDO -> GUARDADA
    const stowToggle = env.emittedServer.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1);
    assert.equal(stowToggle.data.equipped, false);
    assert.equal(stowToggle.data.seq, drawToggle.data.seq + 1, 'stow deve incrementar seq');

    // Chega WAND_REVERTED atrasado do draw (seq antigo) +208ms depois
    env.clock.advance(208);
    env.emitLocal('viccs:ui:wand:toggle:result', JSON.stringify({
        ok: false,
        code: 'WAND_REVERTED',
        equipped: true,
        desired: true,
        retryAfterMs: 1800,
        seq: drawToggle.data.seq,
    }));

    assert.equal(env.emittedLocal.filter((e) => e.ev === 'viccs:ui:wand:fsmState').at(-1).data.state, 'GUARDADA', 'WAND_REVERTED antigo não pode reverter guarda');
    assert.equal(env.infos.some((l) => /cause=stale_server_result_ignored/.test(l)), true, 'deve logar stale_server_result_ignored');
    assert.equal(env.infos.some((l) => /cause=bt_revert/.test(l)), false, 'não deve disparar bt_revert por pacote atrasado');

    // Também ignora WAND_REVERTED com seq atual que contradiz uma guarda confirmada (equipped=false, live=false, sem mana lock)
    env.emitLocal('viccs:ui:wand:toggle:result', JSON.stringify({
        ok: false,
        code: 'WAND_REVERTED',
        equipped: false,
        desired: false,
        retryAfterMs: 1800,
        seq: stowToggle.data.seq,
    }));
    assert.equal(env.infos.some((l) => /cause=server_revert_contradicts_stow_ignored/.test(l)), true);
    assert.equal(env.infos.some((l) => /cause=bt_revert/.test(l)), false);

    // Próximo F5 (sacar -> guardar) NÃO pode cair em stow_skipped_backoff:f5
    env.clock.advance(400);
    f5.handler(); // saca
    env.setLiveEquipped(true);
    env.clock.tickIntervals();
    env.clock.advance(400);
    f5.handler(); // guarda
    assert.equal(env.infos.some((l) => /cause=stow_skipped_backoff:f5/.test(l)), false, 'F5 não deve ficar travado em backoff por resultado stale');
});
