'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createDatabase } = require('../server/database');
const { createInventoryGridService, WIGGENWELD_ITEM_ID, WIGGENWELD_NAME } = require('../server/inventory-grid-service');
const { createRadialService } = require('../server/radial-service');
const {
    resolveSegmentFromPoint,
    readNativeBroomState,
    readNativeMountState,
    executeLocalFixedSlot,
    createRadialController,
} = require('../client/radial-controller');

function makePlayer(id = 1, charId = 101) {
    const emitted = [];
    const state = { hp: 50, maxHp: 100 };
    const nativeRows = [
        { itemId: WIGGENWELD_ITEM_ID, holder: 'HealthPotionStorage', count: 2, variation: '' },
    ];
    let revision = 1;
    const player = {
        id,
        nickname: `Bruxo${id}`,
        connected: true,
        characterId: charId,
        emitted,
        nativeRows,
        get health() { return state.hp; },
        get maxHealth() { return state.maxHp; },
        isDead: () => false,
        setHealth: (hp) => { state.hp = hp; },
        emit(event, payload) {
            emitted.push({ event, payload: typeof payload === 'string' ? JSON.parse(payload) : payload });
        },
        inventory: {
            get revision() { return revision; },
            list: () => nativeRows.map((r) => ({ ...r })),
            patch(ops, _opts, cb) {
                for (const op of ops) {
                    const row = nativeRows.find((r) => r.itemId === op.itemId);
                    if (op.op === 'remove') {
                        if (!row || row.count < op.count) {
                            cb(Object.assign(new Error('Insufficient'), { code: 'INSUFFICIENT_ITEM' }));
                            return;
                        }
                        row.count -= op.count;
                    } else if (op.op === 'give') {
                        if (row) row.count += op.count;
                        else nativeRows.push({ itemId: op.itemId, holder: 'HealthPotionStorage', count: op.count, variation: '' });
                    }
                }
                revision += 1;
                cb(null, { revision });
            },
            waitForRevision: async () => ({ revision, applyErrors: [] }),
        },
    };
    return player;
}

function makeFixture({ customItems = [], withWand = true, manaLocked = false } = {}) {
    const db = createDatabase({ mysql: null }); // memory fallback
    const customStore = customItems.map((it) => ({ ...it }));
    const logs = [];
    let wandEquipped = false;
    let needsEffects = 0;

    const getItemsForPlayer = (player) => {
        const list = [];
        for (const r of player.nativeRows) {
            if (r.count > 0) {
                list.push({
                    source: 'native',
                    itemId: r.itemId,
                    name: r.itemId === WIGGENWELD_ITEM_ID ? WIGGENWELD_NAME : r.itemId,
                    label: r.itemId === WIGGENWELD_ITEM_ID ? 'Poção Wiggenweld' : r.itemId,
                    holder: r.holder,
                    amount: r.count,
                    count: r.count,
                    usable: r.itemId === WIGGENWELD_ITEM_ID,
                    category: 'Poções',
                });
            }
        }
        for (const c of customStore) {
            if (c.amount > 0) list.push({ ...c, source: 'custom' });
        }
        return list;
    };

    const invApi = {
        inventory: {
            async get(player) {
                return { items: getItemsForPlayer(player) };
            },
            async use(player, target) {
                const row = customStore.find((c) => (target.slot !== undefined && c.slot === target.slot) || c.name === target.name);
                if (!row || row.amount <= 0) return false;
                row.amount -= 1;
                needsEffects += 1;
                return true;
            },
        },
        native: {
            save: async () => true,
        },
    };

    const coreApi = {
        characters: {
            active: (p) => ({ id: p.characterId, name: p.nickname }),
        },
    };

    const pvpApi = {
        vitals: (pid) => {
            const p = currentPlayer;
            if (!p || p.id !== pid) return null;
            return { hp: p.health, max: p.maxHealth };
        },
    };

    const wandApi = {
        isEquipped: () => wandEquipped,
        isManaLocked: () => manaLocked,
    };

    const invGrid = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: { grid: { cols: 10, baseRows: 5, maxRows: 10 }, wiggenweld: { healPercent: 0.5, minHeal: 1 } },
        getDatabase: () => db,
        getInventoryApi: () => invApi,
        getCoreApi: () => coreApi,
        getPvpApi: () => pvpApi,
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => logs.push(m) },
    });

    const radial = createRadialService({
        getCoreApi: () => coreApi,
        getDatabase: () => db,
        getInventoryGrid: () => invGrid,
        getWandApi: () => wandApi,
        getNeedsApi: () => ({ applyEffect: async () => { needsEffects += 1; } }),
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {} },
    });

    let currentPlayer = null;
    return {
        db,
        invGrid,
        radial,
        customStore,
        logs,
        setCurrentPlayer: (p) => { currentPlayer = p; },
        setWandEquipped: (v) => { wandEquipped = v; },
        setManaLocked: (v) => { manaLocked = v; },
        getNeedsEffects: () => needsEffects,
        coreApi,
        wandApi,
    };
}

test('radial: consumível debita do inventário real, aplica efeito, zera sem fantasma e sobrevive a relog', async () => {
    const fx = makeFixture({
        customItems: [
            { slot: 0, name: 'butterbeer', label: 'Cerveja Amanteigada', amount: 1, usable: true, category: 'Consumíveis' },
        ],
    });
    const player = makePlayer(1, 501);
    fx.setCurrentPlayer(player);

    // Equipa Cerveja Amanteigada (slot 4) e Wiggenweld (slot 5)
    const a1 = await fx.radial.handleAssign(player, { slot: 4, key: 'c:butterbeer:0', itemId: 'butterbeer', source: 'custom' });
    assert.equal(a1.ok, true);
    const a2 = await fx.radial.handleAssign(player, { slot: 5, key: `n:${WIGGENWELD_ITEM_ID}:`, itemId: WIGGENWELD_ITEM_ID, source: 'native' });
    assert.equal(a2.ok, true);

    // Simula relog: novo radialService lendo o mesmo DB
    const radialAfterRelog = createRadialService({
        getCoreApi: () => fx.coreApi,
        getDatabase: () => fx.db,
        getInventoryGrid: () => fx.invGrid,
        getWandApi: () => fx.wandApi,
        logger: { info: (m) => fx.logs.push(m), warn: (m) => fx.logs.push(m), debug() {} },
    });
    const stAfterRelog = await radialAfterRelog.buildState(player);
    assert.equal(stAfterRelog.slots[3].kind, 'item');
    assert.equal(stAfterRelog.slots[3].amount, 1);
    assert.equal(stAfterRelog.slots[4].kind, 'item');
    assert.equal(stAfterRelog.slots[4].amount, 2);

    // Usar Cerveja Amanteigada (última unidade): debita, aplica efeito via owner e slot 4 vira vazio (zero fantasma!)
    const useBeer = await radialAfterRelog.handleUse(player, { slot: 4 });
    assert.equal(useBeer.ok, true);
    assert.equal(useBeer.remainingAmount, 0);
    assert.equal(fx.getNeedsEffects(), 1);
    assert.equal(useBeer.state.slots[3].kind, 'empty', 'Item zerado deve sumir do slot sem estado fantasma');
    assert.equal(useBeer.state.slots[3].amount, 0);
    assert.ok(fx.logs.some((l) => l.includes('[viccs-radial][use]') && l.includes('slot=4') && l.includes('accepted=true') && l.includes('remaining=0')));

    // Usar Wiggenweld (slot 5): reutiliza handleWiggenweldUse atômico e cura HP real (50 -> 100)
    const useWig = await radialAfterRelog.handleUse(player, { slot: 5 });
    assert.equal(useWig.ok, true);
    assert.equal(player.health, 100);
    assert.equal(useWig.remainingAmount, 1);
    assert.equal(useWig.state.slots[4].amount, 1);
});

test('radial: slot livre apontando para item inexistente é recusado no servidor com item_missing sem efeito', async () => {
    const fx = makeFixture({
        customItems: [
            { slot: 0, name: 'pumpkin_juice', label: 'Suco de Abóbora', amount: 1, usable: true, category: 'Consumíveis' },
        ],
    });
    const player = makePlayer(2, 502);
    fx.setCurrentPlayer(player);

    await fx.radial.handleAssign(player, { slot: 4, key: 'c:pumpkin_juice:0', itemId: 'pumpkin_juice', source: 'custom' });
    // Jogador perde/consome o item fora do radial
    fx.customStore[0].amount = 0;

    const st = await fx.radial.buildState(player);
    assert.equal(st.slots[3].kind, 'empty');
    assert.equal(st.slots[3].missingBinding, true);

    const res = await fx.radial.handleUse(player, { slot: 4 });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'item_missing');
    assert.equal(fx.getNeedsEffects(), 0);
    assert.ok(fx.logs.some((l) => l.includes('[viccs-radial][use]') && l.includes('slot=4') && l.includes('accepted=false') && l.includes('reason=item_missing')));
});

test('radial: varinha (slot 1) usa mesmo contrato do F5 e bloqueia saque sem mana; vassoura/montaria são honestas', async () => {
    const fx = makeFixture();
    const player = makePlayer(3, 503);
    fx.setCurrentPlayer(player);

    // Sem mana -> recusa sacar no servidor (com varinha possuída no inventário)
    fx.setManaLocked(true);
    fx.setWandEquipped(false);
    const radialWithWand = require('../server/radial-service').createRadialService({
        getCoreApi: () => ({ characters: { active: () => ({ id: 503 }) } }),
        getDatabase: () => null,
        getInventoryGrid: () => null,
        getWandApi: () => ({
            isEquipped: () => false,
            isManaLocked: () => true,
            canToggle: () => ({ ok: false, code: 'WAND_MANA_LOCKED' }),
        }),
        hasWand: () => true,
    });
    const lockedRes = await radialWithWand.handleUse(player, { slot: 1 });
    assert.equal(lockedRes.ok, false);
    assert.equal(lockedRes.reason, 'WAND_MANA_LOCKED');

    // Com mana -> delega contrato único wand:toggle
    const radialWithWandOk = require('../server/radial-service').createRadialService({
        getCoreApi: () => ({ characters: { active: () => ({ id: 503 }) } }),
        getDatabase: () => null,
        getInventoryGrid: () => null,
        getWandApi: () => ({
            isEquipped: () => false,
            isManaLocked: () => false,
            canToggle: () => ({ ok: true, code: 'OK' }),
        }),
        hasWand: () => true,
    });
    fx.setManaLocked(false);
    const okWand = await radialWithWandOk.handleUse(player, { slot: 1 });
    assert.equal(okWand.ok, true);
    assert.equal(okWand.action, 'wand:toggle');

    // Cliente: slot 1 chama toggleWand (mesma função do F5)
    let f5Calls = 0;
    const toggleRes = executeLocalFixedSlot(1, { toggleWand: () => { f5Calls += 1; return true; } });
    assert.equal(toggleRes.ok, true);
    assert.equal(f5Calls, 1);

    // Vassoura ausente -> honesto desabilitado
    assert.equal(readNativeBroomState(null).apiAvailable, false);
    assert.equal(executeLocalFixedSlot(2, { broom: null }).reason, 'broom_api_unavailable');
    // Vassoura presente mas não equipada -> honesto
    assert.equal(executeLocalFixedSlot(2, { broom: { isEquipped: () => false, isMounted: () => false } }).reason, 'broom_not_equipped');
    // Vassoura equipada -> mount / dismount(true)
    let broomAction = null;
    assert.equal(executeLocalFixedSlot(2, {
        broom: { isEquipped: () => true, isMounted: () => false, mount: () => { broomAction = 'mount'; return true; } },
    }).ok, true);
    assert.equal(broomAction, 'mount');
    assert.equal(executeLocalFixedSlot(2, {
        broom: { isEquipped: () => true, isMounted: () => true, dismount: (ctx) => { broomAction = ctx ? 'dismount_ctx' : 'dismount'; return true; } },
    }).ok, true);
    assert.equal(broomAction, 'dismount_ctx');

    // Montaria ausente -> honesto
    assert.equal(readNativeMountState(null, null).apiAvailable, false);
    assert.equal(executeLocalFixedSlot(3, {}).reason, 'mount_api_unavailable');
    // Montaria voadora equipada -> mount({ transition: true })
    let mountCall = null;
    assert.equal(executeLocalFixedSlot(3, {
        flyingMount: { isEquipped: () => true, isMounted: () => false, summoning: () => false, mount: (opts) => { mountCall = opts; return true; } },
    }).ok, true);
    assert.deepEqual(mountCall, { transition: true });
});

test('radial controller: ESC e soltar no centro cancelam sem usar; 1–8 seleciona; contextos bloqueados impedem abertura', () => {
    // Geometria de segmentos (slot 1 no topo, horário 1..8)
    assert.equal(resolveSegmentFromPoint(0, 0, 60), null, 'Centro cancela');
    assert.equal(resolveSegmentFromPoint(0, -180, 60), 1, 'Topo = slot 1');
    assert.equal(resolveSegmentFromPoint(180, 0, 60), 3, 'Direita = slot 3');
    assert.equal(resolveSegmentFromPoint(0, 180, 60), 5, 'Baixo = slot 5');
    assert.equal(resolveSegmentFromPoint(-180, 0, 60), 7, 'Esquerda = slot 7');

    let blocked = true;
    const used = [];
    const cancels = [];
    const ctrl = createRadialController({
        canOpen: () => !blocked,
        onRequestUse: (slot) => used.push(slot),
        onCancel: (reason) => cancels.push(reason),
    });

    // Contexto builder/zones/menu bloqueia abertura
    assert.equal(ctrl.open(), false);
    assert.equal(ctrl.isOpen(), false);

    // Livre -> abre; soltar no centro cancela sem usar
    blocked = false;
    assert.equal(ctrl.open(), true);
    assert.deepEqual(ctrl.release(), { action: 'cancel', slot: null });
    assert.equal(used.length, 0);
    assert.equal(cancels.at(-1), 'release_center');

    // ESC cancela sem usar
    ctrl.open();
    ctrl.setSelectedSlot(4);
    ctrl.cancel('escape');
    assert.equal(ctrl.isOpen(), false);
    assert.equal(used.length, 0);
    assert.equal(cancels.at(-1), 'escape');

    // Tecla 1..8 seleciona e usa direto
    ctrl.open();
    assert.deepEqual(ctrl.selectByNumber(6), { action: 'use', slot: 6 });
    assert.deepEqual(used, [6]);
    assert.equal(ctrl.isOpen(), false);
});

test('UI radial: bordô/ouro HBO, zero emojis, zero backdrop-filter e nome central sem truncar', () => {
    const html = fs.readFileSync(path.join(__dirname, '../ui/radial/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '../ui/radial/styles.css'), 'utf8');
    const js = fs.readFileSync(path.join(__dirname, '../ui/radial/app.js'), 'utf8');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const [name, content] of [['html', html], ['css', css], ['js', js]]) {
        assert.equal(emojiRe.test(content), false, `ZERO emojis em radial/${name}`);
        assert.doesNotMatch(content, /backdrop-filter/i, `ZERO backdrop-filter em radial/${name}`);
    }
    assert.match(css, /#2B080A|43,\s*8,\s*10/i);
    assert.match(css, /#D89B35|#F5D276|216,\s*155,\s*53/i);
    assert.doesNotMatch(css, /text-overflow:\s*ellipsis/i, 'Defeito de truncamento no centro é proibido');
    assert.match(css, /\.center-title\s*\{[^}]*white-space:\s*normal/i);
    assert.match(css, /\.center-title\s*\{[^}]*overflow:\s*visible/i);
});

test('radial movimento: openRadialMenu não adquire controls.acquire (lockControls) e limpa foco ao fechar', () => {
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const openMatch = clientSrc.match(/function openRadialMenu\(\) \{[\s\S]*?\n\}/);
    assert.ok(openMatch, 'openRadialMenu deve existir');
    const codeOnly = openMatch[0].replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(codeOnly, /controls\.acquire/, 'openRadialMenu não deve chamar controls.acquire/Game.lockControls(true)');
    assert.match(clientSrc, /closeRadialMenu\('resourceStop'\)/, 'resourceStop deve limpar foco/estado do radial');
    assert.match(clientSrc, /radialKeyHeld = false;/, 'releaseRadialFocusAndLease deve resetar radialKeyHeld');
});

test('SFX consumível: sem stingers, sem empilhar uiConfirm/WebAudio, alternância sem repetição e cooldown', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/inventory-grid.default.json'), 'utf8'));
    const stingerRe = /COM_38_Chest_Appearing_Stinger|UI_Location_Discover_Safe|fgb_magic_item_pickup_Play/i;
    assert.equal(stingerRe.test(JSON.stringify(cfg.consumeDefaults)), false, 'consumeDefaults sem stingers');
    assert.equal(stingerRe.test(String(cfg.expanderItem?.useSfx || '')), false, 'expanderItem sem stinger');
    for (const [itemKey, rule] of Object.entries(cfg.items || {})) {
        if (rule.useSfx) {
            assert.equal(stingerRe.test(rule.useSfx), false, `item ${itemKey} não deve usar stinger (${rule.useSfx})`);
        }
    }

    const GridEngine = require('../ui/inventory/grid-engine');
    assert.equal(GridEngine.resolveItemSpec({ name: 'cauldron_cake', category: 'Consumíveis' }, cfg).sfxCategory, 'comer');
    assert.equal(GridEngine.resolveItemSpec({ name: 'spring_water_flask', category: 'Consumíveis' }, cfg).sfxCategory, 'beber');
    assert.equal(GridEngine.resolveItemSpec({ name: 'wiggenweld_potion', category: 'Poções' }, cfg).sfxCategory, 'pocao');
    assert.equal(GridEngine.resolveItemSpec({ name: 'dittany_leaf', category: 'Ingredientes & Outros' }, cfg).sfxCategory, 'planta');
    assert.equal(GridEngine.resolveItemSpec({ name: 'magic_bag_expander', category: 'Equipamentos' }, cfg).sfxCategory, 'expansor');

    const invAppSrc = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    const consumedHandler = invAppSrc.match(/addEventListener\('viccs:inventory:consumed',[\s\S]*?\}\);/);
    assert.ok(consumedHandler);
    assert.doesNotMatch(consumedHandler[0], /playUiMicroChime/, 'viccs:inventory:consumed não deve empilhar WebAudio chime');
    assert.match(invAppSrc, /tile-head/);
    assert.match(invAppSrc, /tile-icon-wrap/);
    assert.match(invAppSrc, /tile-foot/);

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.match(clientSrc, /CONSUME_SFX_COOLDOWN_MS = 450/);
    assert.match(clientSrc, /CONSUME_SFX_POOLS/);

    // Testa alternância sem repetição e cooldown no sandbox do cliente
    const vm = require('node:vm');
    let fakeNow = 10000;
    const played = [];
    const handlers = new Map();
    const sandbox = {
        console: { info() {}, warn() {}, error() {}, debug() {} },
        Date: { now: () => fakeNow },
        Math,
        JSON,
        String,
        Number,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        RegExp,
        Error,
        setTimeout: () => 1,
        clearTimeout() {},
        setInterval: () => 1,
        clearInterval() {},
        Audio: { playSound: (ev) => { played.push(ev); return played.length; }, stopSound() {} },
        Events: { on: (ev, fn) => handlers.set(ev, fn), emit() {}, emitServer() {} },
        Web: { createView: () => 1, on() {}, emit() {}, showView() {}, hideView() {}, focusView() {}, resizeView() {}, setViewPosition() {}, isViewVisible: () => false, getScreenSize: () => ({ width: 1360, height: 768 }), destroyView() {} },
        Game: { lockControls() {}, areControlsLocked: () => false, setKeySwallowed() {}, setPauseMenuEnabled() {}, setMenuPageEnabled() {} },
        Key: { bind: () => () => {} },
        Hmp: { input: { shortcuts: { register: () => () => {} }, controls: { acquire: () => ({ release() {} }), held: () => false } } },
        Fx: { spawn: () => 0, destroy() {} },
        Chat: { isOpen: () => false },
        Nametags: { setVisible() {} },
        Imports: {
            get: (name) => (name === 'hmp-lib'
                ? {
                    input: {
                        shortcuts: { register: () => () => {} },
                        controls: { acquire: () => ({ release() {} }), held: () => false },
                    },
                    ui: { overlays: { register: () => () => {}, isOpen: () => false } },
                }
                : null),
        },
        globalThis: null,
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(clientSrc, sandbox);
    const onConsumeFx = handlers.get('viccs:inventory:consumeFx');
    assert.equal(typeof onConsumeFx, 'function');

    // Primeiro disparo toca
    onConsumeFx(JSON.stringify({ sfx: 'UI_Menu_Select', sfxCategory: 'comer' }));
    assert.equal(played.length, 1);

    // Spam imediato (< 450ms) é suprimido pelo cooldown
    fakeNow += 120;
    onConsumeFx(JSON.stringify({ sfx: 'UI_Menu_Select', sfxCategory: 'comer' }));
    assert.equal(played.length, 1, 'spam dentro do cooldown não deve tocar');

    // Após cooldown, toca variante DIFERENTE da anterior
    fakeNow += 500;
    onConsumeFx(JSON.stringify({ sfx: 'UI_Menu_Select', sfxCategory: 'comer' }));
    assert.equal(played.length, 2);
    assert.notEqual(played[1], played[0], 'não deve repetir o mesmo som consecutivamente');
});

