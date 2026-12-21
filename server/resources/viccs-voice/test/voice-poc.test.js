'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const voiceConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
const accioCatalog = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../viccs-spells/config/default.json'), 'utf8'),
).catalog;
const hmpSpellsServerSrc = fs.readFileSync(
    path.resolve(__dirname, '../../hmp-spells/dist/server.js'),
    'utf8',
);

const {
    SPEECH_INCANTATIONS_1_19_3,
    SPEECH_SPOKEN_PHRASES_1_19_3,
    crossReferenceCatalog,
    createVoiceServer,
} = require('../server/main');

const {
    computeListenableIds,
    createVoiceClient,
} = require('../client/main');

function makePlayer(id = 1) {
    const emitted = [];
    return {
        id,
        nickname: `Wizard${id}`,
        connected: true,
        emitted,
        emit(event, payload) {
            emitted.push({ event, payload: typeof payload === 'string' ? JSON.parse(payload) : payload });
        },
    };
}

function makeViccsSpellsMock({ learned = [], slots = [null, null, null, null, null] } = {}) {
    return {
        async getState() {
            return {
                learned: learned.map((id) => ({ id })),
                slots: slots.map((s, i) => {
                    if (!s) return { slot: i + 1, spellId: null, empty: true };
                    const meta = accioCatalog.find((c) => c.id.toLowerCase() === s.toLowerCase()) || { id: s, name: s, manaCost: 10, nativeCastable: true };
                    return {
                        slot: i + 1,
                        spellId: meta.id,
                        name: meta.name,
                        manaCost: meta.manaCost,
                        nativeCastable: meta.nativeCastable !== false,
                        empty: false,
                    };
                }),
            };
        },
    };
}

test('config default mantém conjuração por voz DESLIGADA (modo sombra / só log)', () => {
    assert.equal(voiceConfig.speechCastEnabled, false);
    assert.equal(voiceConfig.cast, false);
    assert.equal(voiceConfig.minConfidence, null);
    assert.equal(voiceConfig.maxSlots, 4);
    assert.equal(voiceConfig.requirePtt, true);
    assert.equal(voiceConfig.requireWandEquipped, true);
    assert.ok(voiceConfig.globalCooldownMs >= 500);
});

test('cruzamento real: 21 incantations do binário 1.19.3 × catálogo real do Accio × hmp-spells', () => {
    assert.equal(SPEECH_INCANTATIONS_1_19_3.length, 21);

    // Todos os 21 IDs de Speech.incantations() devem existir no catálogo SPELLS do hmp-spells.
    for (const sid of SPEECH_INCANTATIONS_1_19_3) {
        assert.match(hmpSpellsServerSrc, new RegExp(`\\["${sid}",\\s*"Spell_`), `hmp-spells precisa conhecer ${sid}`);
        assert.ok(Array.isArray(SPEECH_SPOKEN_PHRASES_1_19_3[sid]) && SPEECH_SPOKEN_PHRASES_1_19_3[sid].length > 0);
    }

    const xref = crossReferenceCatalog(accioCatalog, voiceConfig.spellIdToSpeechId);
    assert.equal(xref.speechTotal, 21);
    assert.equal(xref.catalogTotal, accioCatalog.length);
    assert.equal(xref.speechOnly.length, 0, 'Todos os 21 IDs nativos do Speech 1.19.3 devem estar cobertos no catálogo Accio');

    // 22 entradas Accio casam (os 21 IDs diretos + Bombarda via alias -> Expulso)
    assert.equal(xref.matched.length, 22);
    const bombarda = xref.matched.find((m) => m.accioId === 'Bombarda');
    assert.ok(bombarda);
    assert.equal(bombarda.speechId, 'Expulso');
    assert.equal(bombarda.viaAlias, true);
    assert.deepEqual(bombarda.spokenPhrases, ['bombarda', 'expulso']);

    // Stupefy, Alohomora e Firestorm NÃO estão em Speech.incantations() 1.19.3
    const unsupportedIds = new Set(xref.unsupported.map((u) => u.accioId));
    assert.ok(unsupportedIds.has('Stupefy'));
    assert.ok(unsupportedIds.has('Alohomora'));
    assert.ok(unsupportedIds.has('Firestorm'));
});

test('modo sombra (cast: false): apenas loga e responde, NUNCA conjura nem debita mana', async () => {
    let manaCalls = 0;
    let castCalls = 0;
    const logs = [];
    const player = makePlayer(10);

    const server = createVoiceServer({
        config: { ...voiceConfig, speechCastEnabled: false, cast: false },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos', 'Accio'], slots: ['Lumos', 'Accio', null, null, null] }),
        needs: { consumeMana: async () => { manaCalls++; return { ok: true, remaining: 90 }; } },
        castDispatcher: async () => { castCalls++; return { ok: true }; },
        logger: { info: (m) => logs.push(m), warn() {}, debug() {}, error() {} },
    });

    const res = await server.handleIncantation(player, {
        id: 'Lumos',
        pttHeld: true,
        wandEquipped: true,
        clientLatencyMs: 145,
    });

    assert.equal(res.ok, true);
    assert.equal(res.mode, 'shadow');
    assert.equal(res.cast, false);
    assert.equal(res.spellId, 'Lumos');
    assert.equal(res.slotIndex, 0);
    assert.equal(manaCalls, 0);
    assert.equal(castCalls, 0);
    assert.equal(server.getShadowLog().length, 1);
    assert.ok(logs.some((l) => l.includes('[shadow]') && l.includes('Lumos')));
});

test('listen dinâmico fica restrito aos 4 slots aprendidos (ignora slot 5, não aprendidos e não suportados)', () => {
    const ids = computeListenableIds({
        slots: [
            { slotIndex: 0, spellId: 'Lumos', learned: true, speechId: 'Lumos' },
            { slotIndex: 1, spellId: 'Bombarda', learned: true }, // alias -> Expulso
            { slotIndex: 2, spellId: 'Stupefy', learned: true }, // ausente no Speech 1.19.3
            { slotIndex: 3, spellId: 'Incendio', learned: false }, // não aprendido
            { slotIndex: 4, spellId: 'Accio', learned: true, speechId: 'Accio' }, // slot 5 ignorado!
        ],
        availableIncantations: [...SPEECH_INCANTATIONS_1_19_3],
        aliasMap: voiceConfig.spellIdToSpeechId,
    });

    assert.deepEqual(ids, ['Lumos', 'Expulso']);
});

test('PTT + varinha sacada: só ativa Speech.listen e só encaminha incantation quando ambos estão ativos', () => {
    let clock = 1000;
    const listenCalls = [];
    let stopCalls = 0;
    let wandState = false;
    const emittedToServer = [];

    const client = createVoiceClient({
        now: () => clock,
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_19_3],
            listen: (ids) => listenCalls.push([...ids]),
            stop: () => { stopCalls++; },
        },
        localPlayer: {
            wand: { isEquipped: () => wandState },
        },
        events: {
            emitServer: (ev, raw) => emittedToServer.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [
            { slotIndex: 0, spellId: 'Lumos', learned: true, speechId: 'Lumos' },
            { slotIndex: 1, spellId: 'Accio', learned: true, speechId: 'Accio' },
        ],
        config: { clientDebounceMs: 300 },
    });

    // Nem PTT nem varinha -> não pode ouvir
    assert.equal(client.status().isListening, false);
    assert.equal(listenCalls.length, 0);

    // Só PTT sem varinha -> não pode ouvir nem aceitar
    client.setPttState(true);
    assert.equal(client.status().isListening, false);
    assert.equal(client.handleNativeIncantation({ id: 'Lumos' }).forwarded, false);

    // Só varinha (isEquipped() = null primeiro, depois true) sem PTT -> não pode ouvir
    client.setPttState(false);
    wandState = null;
    client.reconcileListening();
    assert.equal(client.status().isListening, false);
    wandState = true;
    client.reconcileListening();
    assert.equal(client.status().isListening, false);
    assert.equal(client.handleNativeIncantation({ id: 'Lumos' }).forwarded, false);

    // PTT + varinha sacada -> ativa Speech.listen apenas com Lumos e Accio
    clock = 1500;
    client.setPttState(true);
    assert.equal(client.status().isListening, true);
    assert.deepEqual(listenCalls.at(-1), ['Lumos', 'Accio']);

    // Encantamento válido dentro dos 4 slots -> encaminha com latência
    clock = 1820;
    const ok = client.handleNativeIncantation({ id: 'Accio' });
    assert.equal(ok.forwarded, true);
    assert.equal(ok.clientLatencyMs, 320);
    assert.equal(emittedToServer.length, 1);
    assert.equal(emittedToServer[0].data.id, 'Accio');

    // Encantamento fora da lista ou durante debounce -> bloqueado
    assert.equal(client.handleNativeIncantation({ id: 'Crucio' }).forwarded, false);
    clock = 2500;
    assert.equal(client.handleNativeIncantation({ id: 'Crucio' }).forwarded, false);

    // Soltar PTT encerra escuta imediatamente
    client.setPttState(false);
    assert.equal(client.status().isListening, false);
    assert.ok(stopCalls >= 1);
});

test('débito e reembolso de mana em falha + fizzle (viccs-needs.refundMana nativo + voice_credit_ledger só como fallback)', async () => {
    // 1) Com export real embrulhado ({ needs: { consumeMana, refundMana } }) -> refund nativo, ledger zerado
    let mana = 100;
    const playerA = makePlayer(1);
    const serverNative = createVoiceServer({
        config: { ...voiceConfig, speechCastEnabled: true, globalCooldownMs: 800 },
        viccsSpells: makeViccsSpellsMock({ learned: ['Bombarda'], slots: ['Bombarda', null, null, null, null] }),
        needs: {
            needs: {
                async consumeMana(_p, amt) { mana -= amt; return { ok: true, remaining: mana }; },
                async refundMana(_p, amt) { mana += amt; return { ok: true, refunded: amt, remaining: mana }; },
            },
        },
        castDispatcher: async ({ speechId, slotIndex }) => {
            assert.equal(speechId, 'Expulso');
            assert.equal(slotIndex, 0);
            return { ok: false, reason: 'native_cast_refused' };
        },
    });

    const failNative = await serverNative.handleIncantation(playerA, {
        id: 'Expulso', // Bombarda mapeado!
        pttHeld: true,
        wandEquipped: true,
    });
    assert.equal(failNative.ok, false);
    assert.equal(failNative.fizzled, true);
    assert.equal(mana, 100, 'Mana deve ser totalmente reembolsada via viccs-needs.refundMana nativo');
    assert.equal(failNative.refund.method, 'viccs-needs:refundMana');
    assert.equal(failNative.refund.needsNativeRefundApi, true);
    assert.equal(serverNative.getRefundCredit(playerA), 0, 'Ledger não deve acumular quando refundMana nativo funciona');
    assert.ok(playerA.emitted.some((e) => e.event === 'viccs:voice:fizzle'));

    // 2) Fallback apenas se viccs-needs.refundMana estiver indisponível ou lançar erro
    let manaB = 100;
    let clockB = 5000;
    let shouldFail = true;
    const playerB = makePlayer(2);
    const serverLedger = createVoiceServer({
        now: () => clockB,
        config: { ...voiceConfig, speechCastEnabled: true, globalCooldownMs: 500 },
        viccsSpells: makeViccsSpellsMock({ learned: ['Accio'], slots: ['Accio', null, null, null, null] }),
        needs: {
            async consumeMana(_p, amt) { manaB -= amt; return { ok: true, remaining: manaB }; },
            async refundMana() { throw new Error('refund_offline'); },
        },
        castDispatcher: async () => (shouldFail ? { ok: false, reason: 'wand_stowed_before_cast' } : { ok: true }),
    });

    const r1 = await serverLedger.handleIncantation(playerB, { id: 'Accio', pttHeld: true, wandEquipped: true });
    assert.equal(r1.fizzled, true);
    assert.equal(r1.refund.method, 'voice_credit_ledger_fallback');
    assert.equal(r1.refund.needsNativeRefundApi, false);
    assert.equal(serverLedger.getRefundCredit(playerB), 10);
    assert.equal(manaB, 90);

    // Próximo cast bem-sucedido consome o crédito de fallback de 10 mana sem cobrar de novo
    shouldFail = false;
    clockB += 1000;
    const r2 = await serverLedger.handleIncantation(playerB, { id: 'Accio', pttHeld: true, wandEquipped: true });
    assert.equal(r2.ok, true);
    assert.equal(r2.creditUsed, 10);
    assert.equal(r2.debitedMana, 0);
    assert.equal(manaB, 90);
    assert.equal(serverLedger.getRefundCredit(playerB), 0);
});

test('cooldown global curto bloqueia segunda conjuração seguida e libera após janela', async () => {
    let clock = 10_000;
    let casts = 0;
    const player = makePlayer(3);

    const server = createVoiceServer({
        now: () => clock,
        config: { ...voiceConfig, speechCastEnabled: true, globalCooldownMs: 1200 },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos', 'Accio'], slots: ['Lumos', 'Accio', null, null, null] }),
        needs: { async consumeMana() { return { ok: true, remaining: 90 }; } },
        castDispatcher: async () => { casts++; return { ok: true }; },
    });

    const first = await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, wandEquipped: true });
    assert.equal(first.ok, true);
    assert.equal(casts, 1);

    clock += 400;
    const blocked = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, wandEquipped: true });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, 'global_cooldown');
    assert.equal(casts, 1);

    clock += 900; // total 1300ms > 1200ms
    const second = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, wandEquipped: true });
    assert.equal(second.ok, true);
    assert.equal(casts, 2);
});

test('modo prática retorna feedback estritamente binário (reconhecido / não reconhecido) sem conjurar', async () => {
    const player = makePlayer(4);
    let casts = 0;
    const server = createVoiceServer({
        config: { ...voiceConfig, speechCastEnabled: true },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos'], slots: ['Lumos', null, null, null, null] }),
        castDispatcher: async () => { casts++; return { ok: true }; },
    });

    const ok = await server.handleIncantation(player, { id: 'Revelio', practice: true });
    assert.equal(ok.practice, true);
    assert.equal(ok.recognized, true);
    assert.equal(ok.cast, false);
    assert.equal(casts, 0);

    const bad = await server.handleIncantation(player, { id: 'Stupefy', practice: true });
    assert.equal(bad.practice, true);
    assert.equal(bad.recognized, false);
    assert.equal(bad.cast, false);
    assert.equal(casts, 0);
});

test('cleanup em resourceStop encerra escuta nativa e limpa estado de cliente e servidor', async () => {
    let stopCalls = 0;
    const client = createVoiceClient({
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_19_3],
            listen: () => {},
            stop: () => { stopCalls++; },
        },
        localPlayer: { wand: { isEquipped: () => true } },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [{ slotIndex: 0, spellId: 'Lumos', learned: true, speechId: 'Lumos' }],
    });
    client.setPttState(true);
    assert.equal(client.status().isListening, true);

    client.stop();
    assert.equal(client.status().stopped, true);
    assert.equal(client.status().isListening, false);
    assert.deepEqual(client.status().activeListenIds, []);
    assert.ok(stopCalls >= 1);

    const server = createVoiceServer({ config: { ...voiceConfig, speechCastEnabled: true } });
    server.stop();
    assert.equal(server.status().stopped, true);
    const afterStop = await server.handleIncantation(makePlayer(9), { id: 'Lumos', pttHeld: true, wandEquipped: true });
    assert.equal(afterStop.ok, false);
    assert.equal(afterStop.reason, 'stopped');
});
