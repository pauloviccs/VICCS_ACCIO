'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeEl(tag = 'div', id = '') {
    const classes = new Set();
    const attrs = {};
    const listeners = new Map();
    const el = {
        tagName: String(tag).toUpperCase(),
        id,
        className: '',
        textContent: '',
        value: '',
        src: '',
        alt: '',
        title: '',
        type: '',
        disabled: false,
        dataset: {},
        children: [],
        style: {},
        classList: {
            add: (...xs) => xs.forEach((x) => classes.add(x)),
            remove: (...xs) => xs.forEach((x) => classes.delete(x)),
            toggle: (x, force) => (force === undefined
                ? (classes.has(x) ? classes.delete(x) : classes.add(x))
                : (force ? classes.add(x) : classes.delete(x))),
            contains: (x) => classes.has(x),
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k] ?? null,
        addEventListener: (ev, fn) => {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
        },
        dispatch(ev, payload) {
            for (const fn of (listeners.get(ev) || [])) fn(payload);
        },
        append: (...nodes) => el.children.push(...nodes),
        appendChild: (node) => { el.children.push(node); return node; },
        replaceChildren: (...nodes) => { el.children = [...nodes]; },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        focus: () => {},
    };
    return el;
}

function collectText(node) {
    if (typeof node === 'string') return node;
    if (!node) return '';
    const own = node.textContent ? String(node.textContent) : '';
    const kids = Array.isArray(node.children) ? node.children.map(collectText).join(' ') : '';
    return `${own} ${kids}`.trim();
}

function findAll(node, predicate, out = []) {
    if (!node || typeof node === 'string') return out;
    if (predicate(node)) out.push(node);
    for (const child of (node.children || [])) findAll(child, predicate, out);
    return out;
}

function loadBookWithVoiceTab() {
    const calledEvents = [];
    const elements = new Map();
    const bookLayoutEl = makeEl('div', 'book-layout');
    bookLayoutEl.className = 'book-layout';

    const getOrCreate = (id) => {
        if (!elements.has(id)) elements.set(id, makeEl('div', id));
        return elements.get(id);
    };

    const windowListeners = new Map();
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: makeEl('html'),
            getElementById: (id) => getOrCreate(id),
            querySelector: (sel) => (sel === '.book-layout' ? bookLayoutEl : null),
            querySelectorAll: () => [],
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
            activeElement: null,
        },
        callEvent: (ev, raw) => calledEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/book/voice-tab.js'), 'utf8'), sandbox, { filename: 'book/voice-tab.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8'), sandbox, { filename: 'book/app.js' });

    const emit = (ev, detail) => {
        for (const fn of (windowListeners.get(ev) || [])) fn({ detail });
    };

    return { sandbox, elements, bookLayoutEl, calledEvents, emit };
}

test('aba Voz em book/: zero emojis, bordô/ouro e sem promessa de treino de modelo', () => {
    const css = fs.readFileSync(path.join(__dirname, '../ui/book/voice-tab.css'), 'utf8');
    const js = fs.readFileSync(path.join(__dirname, '../ui/book/voice-tab.js'), 'utf8');
    const html = fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8');

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRe.test(css), false, 'ZERO emojis em voice-tab.css');
    assert.equal(emojiRe.test(js), false, 'ZERO emojis em voice-tab.js');
    assert.equal(emojiRe.test(html), false, 'ZERO emojis em book/index.html');

    assert.match(css, /43,\s*8,\s*10|#2B080A/i, 'Identidade bordô presente em voice-tab.css');
    assert.match(css, /#D89B35|#F5D276|216,\s*155,\s*53/i, 'Identidade ouro presente em voice-tab.css');
    const jsWithoutDisclaimer = js.replace(/não\s+treina\s+nem\s+adapta\s+o\s+modelo/gi, '');
    assert.doesNotMatch(jsWithoutDisclaimer, /treina\s+o\s+modelo|adapta\s+o\s+modelo|aprende\s+sua\s+voz/i);
    assert.match(js, /não treina nem adapta o modelo/i);
    assert.match(js, /reconhecimento local/i);
    assert.match(js, /proximity/i);
    assert.match(css, /@media\s*\(max-width:\s*680px\)/, 'Layout responsivo para tela estreita');
});

test('aba Voz no Livro: abre, degrada graciosamente sem ponte, calibra 3x binário, seleciona microfone e fecha limpo', () => {
    const { elements, bookLayoutEl, calledEvents, emit } = loadBookWithVoiceTab();

    assert.ok(calledEvents.some((e) => e.ev === 'ready'));

    // Abre Livro com aba Sistema
    emit('viccs:ui:book:open', {
        house: 'gryffindor',
        character: { name: 'Harry Potter', houseLabel: 'Grifinória', academicYearLabel: '1º Ano' },
        onboarding: { hasCharacter: true, hasCompletedSorting: true },
        pages: [{ id: 'system', title: 'Sistema & Controles', actions: [] }],
    });

    // Verifica que a aba Voz foi adicionada ao menu de navegação do Livro
    const navEl = elements.get('book-nav');
    const voiceTabBtn = findAll(navEl, (n) => n.getAttribute?.('data-page-id') === 'voice')[0];
    assert.ok(voiceTabBtn, 'Botão da aba Voz deve existir no menu do Livro');

    // Abre a aba Voz
    voiceTabBtn.dispatch('click');
    assert.equal(bookLayoutEl.classList.contains('is-voice-tab'), true);
    assert.equal(elements.get('voice-tab-view').classList.contains('hidden'), false);
    assert.ok(calledEvents.some((e) => e.ev === 'voice:tab:visibility' && e.payload.open === true));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:state:request'));
    assert.ok(calledEvents.some((e) => e.ev === 'avatar:release'), 'Avatar 3D deve liberar o cutout na aba Voz');

    // Sem resposta da ponte ainda: mostra aviso honesto sem quebrar
    const offlineText = collectText(elements.get('voice-tab-view'));
    assert.match(offlineText, /ainda não respondeu|ponte/i);
    assert.match(offlineText, /Privacidade:/i);
    assert.match(offlineText, /proximity/i);

    // Recebe estado real do viccs-voice (modo sombra cast: false)
    emit('viccs:ui:book:voice:state', {
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        pttHeld: false,
        wandEquipped: true,
        isListening: false,
        mic: {
            device: 'Microfone USB',
            devices: ['Microfone USB', 'Headset'],
            transmitMode: 'pushToTalk',
            talking: false,
            level: 0,
            pttKey: 'v',
            testActive: false,
            canSelectDevice: true,
            levelNote: 'Em silêncio — o ArcaneMP só reporta nível durante transmissão ativa.',
        },
        slots: [
            {
                slotIndex: 0,
                spellId: 'Lumos',
                name: 'Lumos',
                learned: true,
                speechId: 'Lumos',
                spokenPhrases: ['lumos'],
                calibrationHits: 0,
                calibrationLabel: 'Não calibrado',
                calibrated: false,
            },
            {
                slotIndex: 1,
                spellId: 'Stupefy',
                name: 'Estupefaça',
                learned: true,
                speechId: null,
                calibrationHits: 0,
                calibrationLabel: 'Não calibrado',
                calibrated: false,
            },
            { slotIndex: 2, spellId: null },
            { slotIndex: 3, spellId: null },
        ],
        calibration: { target: 3, bySpeechId: {}, lastVerdict: null, activeTarget: null, attemptActive: false },
    });

    const view = elements.get('voice-tab-view');
    const txt1 = collectText(view);
    assert.match(txt1, /Não calibrado/);
    assert.match(txt1, /Sombra \(cast: false\)/);
    assert.match(txt1, /Ausente no Speech 1\.20\.0/);

    // Selecionar outro microfone
    const micSelect = findAll(view, (n) => n.tagName === 'SELECT')[0];
    assert.ok(micSelect);
    micSelect.value = 'Headset';
    micSelect.dispatch('change');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:mic:select' && e.payload.device === 'Headset'));

    // Iniciar calibração de Lumos (3x binária)
    const calBtn = findAll(view, (n) => n.tagName === 'BUTTON' && collectText(n).includes('Calibrar (0/3)'))[0];
    assert.ok(calBtn);
    calBtn.dispatch('click');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:calibrate:start' && e.payload.speechId === 'Lumos'));

    // Simula 1/3 Reconhecido, depois Não reconhecido, depois Calibrado
    emit('viccs:ui:book:voice:state', {
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        mic: { device: 'Headset', devices: ['Microfone USB', 'Headset'], transmitMode: 'pushToTalk', talking: true, level: 0.72, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 1, calibrationLabel: '1/3', calibrated: false }],
        calibration: { target: 3, lastVerdict: { recognized: true, verdict: 'Reconhecido' }, activeTarget: null, attemptActive: false },
    });
    const txt2 = collectText(view);
    assert.match(txt2, /1\/3/);
    assert.match(txt2, /Reconhecido/);
    assert.match(txt2, /Nível: 72%/);

    emit('viccs:ui:book:voice:state', {
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        mic: { device: 'Headset', devices: ['Microfone USB', 'Headset'], transmitMode: 'pushToTalk', talking: false, level: 0, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 3, calibrationLabel: 'Calibrado', calibrated: true }],
        calibration: { target: 3, lastVerdict: { recognized: false, verdict: 'Não reconhecido' }, activeTarget: null, attemptActive: false },
    });
    const txt3 = collectText(view);
    assert.match(txt3, /Calibrado/);
    assert.match(txt3, /Não reconhecido/);

    // Fechar o Livro encerra teste de microfone, calibração e notifica visibility=false
    elements.get('btn-book-close').dispatch('click');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:calibrate:stop'));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:mic:test' && e.payload.active === false));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:tab:visibility' && e.payload.open === false));
    assert.ok(calledEvents.some((e) => e.ev === 'close'));
});
