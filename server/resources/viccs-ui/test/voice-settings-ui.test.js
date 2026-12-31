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
    const docListeners = new Map();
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
            addEventListener: (ev, fn) => {
                if (!docListeners.has(ev)) docListeners.set(ev, []);
                docListeners.get(ev).push(fn);
            },
            removeEventListener: (ev, fn) => {
                const list = docListeners.get(ev);
                if (!list) return;
                const idx = list.indexOf(fn);
                if (idx >= 0) list.splice(idx, 1);
            },
            activeElement: null,
        },
        callEvent: (ev, raw) => calledEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    const fireDoc = (ev, payload) => {
        for (const fn of (docListeners.get(ev) || [])) fn(payload);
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

    return { sandbox, elements, bookLayoutEl, calledEvents, emit, fireDoc };
}

function loadVoiceOverlay() {
    const calledEvents = [];
    const elements = new Map();
    const docListeners = new Map();
    const winListeners = new Map();
    const levelTrackEl = makeEl('div', 'level-track');

    const getOrCreate = (id) => {
        if (!elements.has(id)) elements.set(id, makeEl('div', id));
        return elements.get(id);
    };

    const ids = [
        'voiceOverlay', 'voiceEyebrow', 'modeBadge', 'refreshBtn', 'closeBtn',
        'micFallbackBanner', 'pttConflictBanner',
        'stepMic', 'stepMicSub', 'stepPtt', 'stepPttSub', 'stepSpells', 'stepSpellsSub',
        'speechDot', 'speechStatus', 'pttKeycap', 'pttChangeBtn',
        'pttPill', 'wandPill', 'listenPill', 'gateHint',
        'micSelect', 'micActiveLabel', 'micTestBtn', 'micMode', 'micNote',
        'levelBar', 'levelText', 'slotSourceBadge', 'slotsGrid',
        'heardValue', 'heardMeta', 'clientLatency', 'serverLatency', 'creditBalance',
        'practiceResetBtn', 'practiceVerdict',
    ];
    for (const id of ids) {
        const tag = id.endsWith('Select') ? 'select' : (id.endsWith('Btn') ? 'button' : 'div');
        elements.set(id, makeEl(tag, id));
    }

    const fireDoc = (ev, payload) => {
        for (const fn of (docListeners.get(ev) || [])) fn(payload);
    };

    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        document: {
            getElementById: (id) => (elements.has(id) ? elements.get(id) : null),
            querySelector: (sel) => (sel === '.level-track' ? levelTrackEl : null),
            createElement: (tag) => makeEl(tag),
            addEventListener: (ev, fn) => {
                if (!docListeners.has(ev)) docListeners.set(ev, []);
                docListeners.get(ev).push(fn);
            },
            removeEventListener: (ev, fn) => {
                const list = docListeners.get(ev);
                if (!list) return;
                const idx = list.indexOf(fn);
                if (idx >= 0) list.splice(idx, 1);
            },
        },
        callEvent: (ev, raw) => calledEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        addEventListener: (ev, fn) => {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
    };
    sandbox.self = sandbox.window;

    const appPath = path.join(__dirname, '../../viccs-voice/ui/app.js');
    vm.runInNewContext(fs.readFileSync(appPath, 'utf8'), sandbox, { filename: 'viccs-voice/ui/app.js' });

    const emit = (ev, detail) => {
        for (const fn of (winListeners.get(ev) || [])) fn({ detail });
    };

    const allText = () => [...elements.values()].map(collectText).join(' ');

    return { elements, levelTrackEl, calledEvents, emit, fireDoc, getOrCreate, allText };
}

test('ambas UIs de Voz: zero emojis, zero backdrop-filter, zero mafiahub, zero versão hardcoded e bordô/ouro', () => {
    const files = {
        bookCss: fs.readFileSync(path.join(__dirname, '../ui/book/voice-tab.css'), 'utf8'),
        bookJs: fs.readFileSync(path.join(__dirname, '../ui/book/voice-tab.js'), 'utf8'),
        bookHtml: fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8'),
        voiceCss: fs.readFileSync(path.join(__dirname, '../../viccs-voice/ui/styles.css'), 'utf8'),
        voiceJs: fs.readFileSync(path.join(__dirname, '../../viccs-voice/ui/app.js'), 'utf8'),
        voiceHtml: fs.readFileSync(path.join(__dirname, '../../viccs-voice/ui/index.html'), 'utf8'),
    };

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const hardcodedVerRe = /1\.19\.3|1\.20\.0/;

    for (const [name, content] of Object.entries(files)) {
        assert.equal(emojiRe.test(content), false, `ZERO emojis em ${name}`);
        assert.doesNotMatch(content, /backdrop-filter/i, `ZERO backdrop-filter em ${name}`);
        assert.doesNotMatch(content, /window\.mafiahub/i, `ZERO window.mafiahub em ${name}`);
        assert.doesNotMatch(content, hardcodedVerRe, `ZERO versão hardcoded em ${name}`);
    }

    assert.match(files.bookCss, /43,\s*8,\s*10|#2B080A/i, 'Identidade bordô presente em voice-tab.css');
    assert.match(files.bookCss, /#D89B35|#F5D276|216,\s*155,\s*53/i, 'Identidade ouro presente em voice-tab.css');
    assert.match(files.bookCss, /@media\s*\(max-width:\s*760px\)/, 'Layout responsivo para tela estreita em voice-tab.css');
    assert.match(files.bookCss, /\.vt-privacy\s*\{[^}]*flex-shrink:\s*0/i, 'Privacidade não encolhe no Livro');
    assert.match(files.voiceCss, /\.privacy-note\s*\{[^}]*flex-shrink:\s*0/i, 'Privacidade não encolhe em /voice');
    assert.doesNotMatch(files.bookCss, /\.vt-privacy\s*\{[^}]*overflow:\s*hidden/i, 'Privacidade sem corte em voice-tab.css');
    assert.doesNotMatch(files.voiceCss, /\.privacy-note\s*\{[^}]*overflow:\s*hidden/i, 'Privacidade sem corte em /voice');

    assert.match(files.bookJs, /nada é gravado/i);
    assert.match(files.bookJs, /reconhecimento local/i);
    assert.match(files.bookJs, /proximity/i);
    assert.match(files.voiceHtml, /Privacidade:/i);
    assert.match(files.voiceHtml, /nada é gravado/i);
    assert.match(files.voiceHtml, /proximity/i);
    assert.match(files.voiceHtml, /id="pttChangeBtn"[^>]*>Alterar</);
    assert.match(files.voiceHtml, /id="pttConflictBanner"/);
    assert.doesNotMatch(files.voiceHtml, /practiceSelect/i, 'Dropdown antigo substituído por cards interativos');
    assert.doesNotMatch(files.voiceHtml, /Não foi ouvido/i);
    assert.doesNotMatch(files.voiceHtml, /Speech\.isAvailable|cast:\s*false|pushToTalk|voiceActivity/i);
});

test('aba Voz no Livro: runtimeVersion dinâmico, fallback visível, nível 0% em silêncio e ao fechar, Ouvindo… distinto', () => {
    const { elements, bookLayoutEl, calledEvents, emit, fireDoc } = loadBookWithVoiceTab();

    assert.ok(calledEvents.some((e) => e.ev === 'ready'));

    // Abre Livro com aba Sistema
    emit('viccs:ui:book:open', {
        house: 'gryffindor',
        character: { name: 'Harry Potter', houseLabel: 'Grifinória', academicYearLabel: '1º Ano' },
        onboarding: { hasCharacter: true, hasCompletedSorting: true },
        pages: [{ id: 'system', title: 'Sistema & Controles', actions: [] }],
    });

    const navEl = elements.get('book-nav');
    const systemTabBtn = findAll(navEl, (n) => n.getAttribute?.('data-page-id') === 'system')[0];
    assert.ok(systemTabBtn, 'Botão da aba Sistema deve existir no menu do Livro');
    systemTabBtn.dispatch('click');
    assert.ok(!calledEvents.some((e) => e.ev === 'avatar:claim'), 'Avatar 3D NÃO deve abrir na página Sistema (whitelist: apenas character)');

    const voiceTabBtn = findAll(navEl, (n) => n.getAttribute?.('data-page-id') === 'voice')[0];
    assert.ok(voiceTabBtn, 'Botão da aba Voz deve existir no menu do Livro');

    voiceTabBtn.dispatch('click');
    assert.equal(bookLayoutEl.classList.contains('is-voice-tab'), true);
    assert.equal(elements.get('voice-tab-view').classList.contains('hidden'), false);
    assert.ok(calledEvents.some((e) => e.ev === 'voice:tab:visibility' && e.payload.open === true));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:state:request'));
    assert.ok(!calledEvents.some((e) => e.ev === 'avatar:claim'), 'Avatar 3D NÃO deve abrir na aba Voz (whitelist: apenas character)');

    const view = elements.get('voice-tab-view');
    const offlineText = collectText(view);
    assert.match(offlineText, /ainda não respondeu|ponte/i);
    assert.match(offlineText, /Privacidade:/i);
    assert.match(offlineText, /proximity/i);
    assert.doesNotMatch(offlineText, /1\.19\.3|1\.20\.0/);

    // Estado com runtimeVersion dinâmico, fallback de microfone e ruído residual com talking=false
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        pttHeld: false,
        wandEquipped: true,
        isListening: false,
        mic: {
            device: 'Headset Real',
            savedDevice: 'Microfone Antigo',
            deviceLabel: 'Headset Real',
            devices: ['Headset Real', 'Microfone USB'],
            deviceFallback: true,
            deviceFallbackMessage: 'Microfone salvo indisponível. Usando Headset Real.',
            transmitMode: 'pushToTalk',
            talking: false,
            level: 0.08,
            pttKey: 'v',
            testActive: true,
            canSelectDevice: true,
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
                spellId: 'Protego',
                name: 'Protego',
                learned: true,
                nativeCastable: false,
                speechId: null,
                calibrationHits: 0,
                calibrationLabel: 'Não calibrado',
                calibrated: false,
            },
            { slotIndex: 2, spellId: null },
            { slotIndex: 3, spellId: null },
        ],
        calibration: { target: 3, bySpeechId: {}, lastVerdict: null, activeTarget: null, attemptActive: false, state: 'idle' },
    });

    const txt1 = collectText(view);
    assert.match(txt1, /ArcaneMP 1\.20\.4/);
    assert.match(txt1, /Modo Treino/);
    assert.match(txt1, /Apertar para falar/);
    assert.match(txt1, /Usado de forma convencional/);
    assert.match(txt1, /LU-mus/, 'Dica fonética PT-BR deve aparecer no card de Lumos');
    assert.match(txt1, /Microfone salvo indisponível\. Usando Headset Real\./);
    assert.match(txt1, /Em uso: Headset Real/);
    assert.match(txt1, /Nível: 0%/, 'Nível deve ser 0% quando talking=false mesmo com resíduo 0.08 e testActive=true');
    assert.doesNotMatch(txt1, /Speech\.isAvailable|cast:\s*false|pushToTalk|voiceActivity/);

    const fallbackBanner = findAll(view, (n) => String(n.className).includes('vt-fallback-banner'))[0];
    assert.ok(fallbackBanner && !fallbackBanner.classList.contains('hidden'), 'Banner de fallback visível');

    const levelTrack = findAll(view, (n) => n.getAttribute?.('role') === 'progressbar')[0];
    const levelFill = findAll(view, (n) => String(n.className).includes('vt-level-fill'))[0];
    assert.equal(levelTrack.getAttribute('aria-valuenow'), '0');
    assert.equal(levelFill.style.width, '0%');

    // Selecionar outro microfone
    const micSelect = findAll(view, (n) => n.tagName === 'SELECT')[0];
    assert.ok(micSelect);
    micSelect.value = 'Microfone USB';
    micSelect.dispatch('change');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:mic:select' && e.payload.device === 'Microfone USB'));

    // Iniciar calibração de Lumos (3x binária) — garante também que atualizar só o nível do mic NÃO destrói o botão DOM!
    const calBtn = findAll(view, (n) => n.tagName === 'BUTTON' && collectText(n).includes('Calibrar (0/3)'))[0];
    assert.ok(calBtn);
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 18,
        pttHeld: false,
        wandEquipped: true,
        isListening: false,
        mic: { device: 'Headset Real', deviceLabel: 'Headset Real', devices: ['Headset Real', 'Microfone USB'], transmitMode: 'pushToTalk', talking: true, level: 0.35, pttKey: 'v', canSelectDevice: true },
        slots: [
            { slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, nativeCastable: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 0, calibrationLabel: 'Não calibrado', calibrated: false },
            { slotIndex: 1, spellId: 'Protego', name: 'Protego', learned: true, nativeCastable: false, speechId: null, calibrationHits: 0, calibrationLabel: 'Não calibrado', calibrated: false },
            { slotIndex: 2, spellId: null },
            { slotIndex: 3, spellId: null },
        ],
        calibration: { target: 3, bySpeechId: {}, lastVerdict: null, activeTarget: null, attemptActive: false, state: 'idle' },
    });
    const calBtnAfterMicTick = findAll(view, (n) => n.tagName === 'BUTTON' && collectText(n).includes('Calibrar (0/3)'))[0];
    assert.equal(calBtnAfterMicTick, calBtn, 'Atualizar nível do mic NÃO pode recriar/destruir o botão Calibrar');
    calBtn.dispatch('click');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:calibrate:start' && e.payload.speechId === 'Lumos'));
    assert.equal(findAll(view, (n) => String(n.className).includes('vt-verdict-badge'))[0].textContent, 'Ouvindo…', 'Feedback Ouvindo… imediato ao clicar');

    // Estado durante espera de calibração: "Ouvindo…" e botão "Registrar falha" (NUNCA "Não foi ouvido")
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        practiceActive: true,
        practiceTargetSpeechId: 'Lumos',
        mic: { device: 'Headset Real', deviceLabel: 'Headset Real', devices: ['Headset Real'], transmitMode: 'pushToTalk', talking: true, level: 0.72, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 0, calibrationLabel: '0/3', calibrated: false }],
        calibration: { target: 3, lastVerdict: { recognized: false }, activeTarget: 'Lumos', activeSpellId: 'Lumos', attemptActive: true, state: 'listening' },
    });
    const txtListen = collectText(view);
    const verdictBadge = findAll(view, (n) => String(n.className).includes('vt-verdict-badge'))[0];
    assert.equal(verdictBadge.textContent, 'Ouvindo…');
    assert.match(verdictBadge.className, /is-listening/);
    assert.match(txtListen, /Registrar falha/);
    assert.doesNotMatch(txtListen, /Não foi ouvido/i, 'Nunca exibir "Não foi ouvido" durante a espera');
    assert.match(txtListen, /Nível: 72%/);
    assert.equal(levelFill.style.width, '72%');

    // Reconhecido 1/3
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        mic: { device: 'Headset Real', deviceLabel: 'Headset Real', devices: ['Headset Real'], transmitMode: 'pushToTalk', talking: true, level: 0.55, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 1, calibrationLabel: '1/3', calibrated: false }],
        calibration: { target: 3, lastVerdict: { recognized: true }, activeTarget: null, attemptActive: false, state: 'recognized' },
    });
    assert.equal(verdictBadge.textContent, 'Reconhecido');

    // Timeout: "Não foi ouvido"
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        mic: { device: 'Headset Real', deviceLabel: 'Headset Real', devices: ['Headset Real'], transmitMode: 'pushToTalk', talking: false, level: 0.08, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 1, calibrationLabel: '1/3', calibrated: false }],
        calibration: { target: 3, lastVerdict: { recognized: false }, activeTarget: null, attemptActive: false, state: 'not_heard' },
    });
    assert.equal(verdictBadge.textContent, 'Não foi ouvido');
    assert.equal(levelFill.style.width, '0%');
    assert.equal(levelTrack.getAttribute('aria-valuenow'), '0');

    // Calibrado + Não reconhecido no fallback idle
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 21,
        mic: { device: 'Headset Real', deviceLabel: 'Headset Real', devices: ['Headset Real'], transmitMode: 'voiceActivity', talking: true, level: 0.44, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 3, calibrationLabel: 'Calibrado', calibrated: true }],
        calibration: { target: 3, lastVerdict: { recognized: false }, activeTarget: null, attemptActive: false, state: 'idle' },
    });
    const txtCal = collectText(view);
    assert.match(txtCal, /Calibrado/);
    assert.match(txtCal, /Ativação por voz/);
    assert.equal(verdictBadge.textContent, 'Não reconhecido');

    // Captura de PTT e banner de conflito na aba Voz do Livro
    emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.4',
        mode: 'cast',
        speechCastEnabled: true,
        speechAvailable: true,
        supportedCount: 21,
        mic: {
            device: 'Headset Real',
            deviceLabel: 'Headset Real',
            devices: ['Headset Real'],
            transmitMode: 'pushToTalk',
            talking: false,
            level: 0,
            pttKey: 'v',
            pttLabel: 'V',
            pttError: 'F8 já está em uso pelo painel de voz.',
            canSelectDevice: true,
        },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', calibrationHits: 3, calibrationLabel: 'Calibrado', calibrated: true }],
        calibration: { target: 3, state: 'idle', bySpeechId: {} },
    });
    const conflictBanner = findAll(view, (n) => String(n.className).includes('vt-conflict-banner'))[0];
    assert.ok(conflictBanner && !conflictBanner.classList.contains('hidden'), 'Banner de conflito visível na aba Voz do Livro');
    const alterBtn = findAll(view, (n) => n.tagName === 'BUTTON' && n.textContent === 'Alterar')[0];
    assert.ok(alterBtn, 'Botão Alterar PTT deve existir na aba Voz do Livro');
    alterBtn.dispatch('click');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:ptt:capturing' && e.payload.active === true));
    fireDoc('keydown', { key: 'Escape', code: 'Escape', preventDefault() {}, stopPropagation() {} });
    assert.equal(alterBtn.textContent, 'Alterar');
    assert.ok(calledEvents.some((e) => e.ev === 'voice:ptt:capturing' && e.payload.active === false));
    assert.equal(calledEvents.filter((e) => e.ev === 'voice:ptt:set').length, 0);
    alterBtn.dispatch('click');
    fireDoc('mousedown', { button: 4, target: null, preventDefault() {}, stopPropagation() {} });
    assert.ok(calledEvents.some((e) => e.ev === 'voice:ptt:set' && e.payload.pttKey === 'mouse5'));

    // Fechar o Livro zera medidor imediatamente para 0% e notifica encerramento
    elements.get('btn-book-close').dispatch('click');
    assert.equal(levelFill.style.width, '0%', 'Ao fechar o Livro, barra deve zerar imediatamente');
    assert.equal(levelTrack.getAttribute('aria-valuenow'), '0');
    assert.match(collectText(view), /Nível: 0%/);
    assert.ok(calledEvents.some((e) => e.ev === 'voice:calibrate:stop'));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:mic:test' && e.payload.active === false));
    assert.ok(calledEvents.some((e) => e.ev === 'voice:tab:visibility' && e.payload.open === false));
    assert.ok(calledEvents.some((e) => e.ev === 'close'));
});

test('painel /voice: runtimeVersion, fallback, nível 0% ao fechar, Ouvindo…, latências, reembolso e captura de PTT', () => {
    const { elements, levelTrackEl, calledEvents, emit, fireDoc, allText } = loadVoiceOverlay();
    assert.ok(calledEvents.some((e) => e.ev === 'viccs:voice:ui:ready'));

    emit('viccs:voice:ui:state', {
        open: true,
        runtimeVersion: '1.20.4',
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: true,
        supportedCount: 18,
        pttHeld: true,
        wandEquipped: true,
        isListening: true,
        practiceActive: true,
        practiceTargetSpeechId: 'Lumos',
        pendingRefundCredit: 15,
        mic: {
            device: 'Headset Ativo',
            deviceLabel: 'Headset Ativo',
            devices: ['Headset Ativo'],
            deviceFallback: true,
            deviceFallbackMessage: '',
            transmitMode: 'pushToTalk',
            talking: false,
            level: 0.08,
            pttKey: 'mouse5',
            pttLabel: 'Mouse 5',
            pttError: 'F5 já está em uso para sacar a varinha.',
            testActive: true,
            canSelectDevice: true,
        },
        lastHeard: {
            id: 'Lumos',
            spellId: 'Lumos',
            clientLatencyMs: 142.4,
            serverRttMs: 68.7,
            serverProcessedMs: 9.2,
            manaDebited: 10,
            refund: { refunded: 10, method: 'viccs-needs:refundMana', balance: 100 },
            cast: false,
            practice: true,
            reason: 'verificação',
        },
        slots: [
            { slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'], calibrationHits: 1, calibrationLabel: '1/3', calibrated: false },
            { slotIndex: 1, spellId: 'Stupefy', name: 'Estupefaça', learned: true, speechId: null },
        ],
        calibration: { target: 3, lastVerdict: { recognized: false }, activeTarget: 'Lumos', attemptActive: true, state: 'listening' },
    });

    assert.equal(elements.get('voiceEyebrow').textContent, 'Sintonia Vocal Local · ArcaneMP 1.20.4');
    assert.equal(elements.get('modeBadge').textContent, 'Modo Treino');
    assert.equal(elements.get('micFallbackBanner').classList.contains('hidden'), false, 'Fallback textual seguro deve aparecer mesmo sem mensagem customizada');
    assert.equal(elements.get('pttConflictBanner').classList.contains('hidden'), false, 'Banner de conflito de PTT deve aparecer');
    assert.equal(elements.get('pttKeycap').textContent, 'Mouse 5', 'Keycap deve refletir PTT salvo');
    assert.equal(elements.get('pttPill').textContent, 'Mouse 5 segurado');
    assert.equal(elements.get('stepPttSub').textContent, 'Tecla: Mouse 5');
    assert.match(elements.get('micActiveLabel').textContent, /Headset Ativo/);
    assert.equal(elements.get('levelBar').style.width, '0%');
    assert.equal(levelTrackEl.getAttribute('aria-valuenow'), '0');
    assert.equal(elements.get('levelText').textContent, 'Nível: 0%');
    assert.equal(elements.get('practiceVerdict').textContent, 'Ouvindo…');
    assert.match(elements.get('practiceVerdict').className, /verdict-listening/);
    const cardButtons = findAll(elements.get('slotsGrid'), (n) => n.tagName === 'BUTTON');
    assert.ok(cardButtons.some((b) => b.textContent === 'Registrar falha'), 'Botão Registrar falha visível no card em calibração');
    assert.match(collectText(elements.get('slotsGrid')), /LU-mus/, 'Dica fonética PT-BR no card /voice');
    assert.doesNotMatch(allText(), /Não foi ouvido/i);
    assert.doesNotMatch(allText(), /1\.19\.3|1\.20\.0/);
    assert.doesNotMatch(allText(), /Speech\.isAvailable|cast:\s*false|pushToTalk|voiceActivity/);
    assert.equal(elements.get('clientLatency').textContent, '142 ms');
    assert.equal(elements.get('serverLatency').textContent, '69 ms');
    assert.equal(elements.get('creditBalance').textContent, '15 mana');
    assert.match(elements.get('heardMeta').textContent, /mana: -10/);
    assert.match(elements.get('heardMeta').textContent, /reembolso: \+10 mana/);
    assert.match(elements.get('heardMeta').textContent, /proc\.: 9 ms/);

    // Modo captura de PTT: clicar Alterar -> Esc cancela sem salvar -> Alterar -> mouse5 envia setPttKey
    elements.get('pttChangeBtn').dispatch('click');
    assert.equal(elements.get('pttChangeBtn').textContent, 'Cancelar');
    assert.ok(calledEvents.some((e) => e.ev === 'viccs:voice:ui:clearPttError'));
    fireDoc('keydown', { key: 'Escape', code: 'Escape', preventDefault() {}, stopPropagation() {} });
    assert.equal(elements.get('pttChangeBtn').textContent, 'Alterar');
    assert.equal(calledEvents.filter((e) => e.ev === 'viccs:voice:ui:setPttKey').length, 0, 'Esc deve cancelar captura sem aplicar');

    elements.get('pttChangeBtn').dispatch('click');
    fireDoc('mousedown', { button: 4, target: null, preventDefault() {}, stopPropagation() {} });
    assert.ok(calledEvents.some((e) => e.ev === 'viccs:voice:ui:setPttKey' && e.payload.pttKey === 'mouse5'));

    // Falando agora: mostra nível real
    emit('viccs:voice:ui:state', {
        open: true,
        runtimeVersion: '1.20.4',
        mode: 'cast',
        speechCastEnabled: true,
        speechAvailable: true,
        supportedCount: 18,
        mic: { device: 'Headset Ativo', deviceLabel: 'Headset Ativo', devices: ['Headset Ativo'], transmitMode: 'voiceActivity', talking: true, level: 0.63, pttKey: 'v' },
        calibration: { target: 3, lastVerdict: { recognized: false }, activeTarget: null, attemptActive: false, state: 'not_heard' },
    });
    assert.equal(elements.get('modeBadge').textContent, 'Conjuração Ativa');
    assert.equal(elements.get('levelBar').style.width, '63%');
    assert.equal(elements.get('practiceVerdict').textContent, 'Não foi ouvido');
    assert.match(elements.get('practiceVerdict').className, /verdict-no/);

    // Fechando o painel: zera medidor imediatamente
    emit('viccs:voice:ui:state', {
        open: false,
        mic: { talking: true, level: 0.63 },
    });
    assert.equal(elements.get('voiceOverlay').classList.contains('hidden'), true);
    assert.equal(elements.get('levelBar').style.width, '0%');
    assert.equal(levelTrackEl.getAttribute('aria-valuenow'), '0');
    assert.equal(elements.get('levelText').textContent, 'Nível: 0%');
});

test('aba Voz e painel /voice: listam os 18 feitiços, aprendidos fora dos slots calibram, não aprendidos ficam bloqueados sem botão Calibrar', () => {
    const names = [
        'Accio', 'ArrestoMomentum', 'AvadaKedavra', 'Bombarda', 'Confringo', 'Crucio',
        'Depulso', 'Descendo', 'Diffindo', 'Expelliarmus', 'Flipendo', 'Glacius',
        'Imperius', 'Incendio', 'Levioso', 'Lumos', 'Reparo', 'Wingardium',
    ];
    const voiceSpells = names.map((id) => ({
        spellId: id,
        name: id,
        speechId: id,
        learned: id === 'Lumos' || id === 'Incendio',
        equipped: id === 'Lumos',
        slotIndex: id === 'Lumos' ? 0 : null,
        nativeCastable: true,
        calibrationHits: id === 'Glacius' ? 3 : 0, // calibração preservada em não aprendido
        calibrationTarget: 3,
        calibrationLabel: id === 'Glacius' ? 'Calibrado' : 'Não calibrado',
        calibrated: id === 'Glacius',
    }));

    // 1) Aba Voz no Livro
    const book = loadBookWithVoiceTab();
    book.emit('viccs:ui:book:open', {
        house: 'gryffindor',
        character: { name: 'Harry', houseLabel: 'Grifinória', academicYearLabel: '1º Ano' },
        onboarding: { hasCharacter: true, hasCompletedSorting: true },
        pages: [{ id: 'system', title: 'Sistema', actions: [] }],
    });
    const voiceTabBtn = findAll(book.elements.get('book-nav'), (n) => n.getAttribute?.('data-page-id') === 'voice')[0];
    voiceTabBtn.dispatch('click');
    book.emit('viccs:ui:book:voice:state', {
        runtimeVersion: '1.20.0-dyn',
        mode: 'cast',
        speechCastEnabled: true,
        speechAvailable: true,
        supportedCount: 18,
        mic: { device: 'Mic', deviceLabel: 'Mic', devices: ['Mic'], transmitMode: 'pushToTalk', talking: false, level: 0, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, equipped: true, speechId: 'Lumos' }],
        voiceSpells,
        calibration: { target: 3, state: 'idle', bySpeechId: {} },
    });

    const view = book.elements.get('voice-tab-view');
    const bookCards = findAll(view, (n) => String(n.className).includes('vt-slot-card'));
    assert.equal(bookCards.length, 18, 'Aba Voz deve listar todos os 18 feitiços públicos');
    const bookCalButtons = findAll(view, (n) => n.tagName === 'BUTTON' && /Calibrar|Testar novamente/.test(collectText(n)));
    assert.equal(bookCalButtons.length, 2, 'Somente os 2 aprendidos (Lumos e Incendio) devem ter botão Calibrar ativo');
    const incCard = bookCards.find((c) => collectText(c).includes('Incendio'));
    assert.match(collectText(incCard), /Grimório/, 'Feitiço aprendido fora dos slots deve mostrar origem Grimório');
    const glaciusCard = bookCards.find((c) => collectText(c).includes('Glacius'));
    assert.match(glaciusCard.className, /is-locked/);
    assert.match(collectText(glaciusCard), /Ainda não aprendido/i);
    assert.match(collectText(glaciusCard), /calibração preservada: 3\/3/i);
    assert.equal(findAll(glaciusCard, (n) => n.tagName === 'BUTTON').length, 0, 'Não aprendido nunca exibe botão Calibrar ativo');
    assert.match(collectText(view), /0\/2 calibrados/, 'Contador conta somente feitiços aprendidos');

    // 2) Painel /voice
    const overlay = loadVoiceOverlay();
    overlay.emit('viccs:voice:ui:state', {
        open: true,
        runtimeVersion: '1.20.0-dyn',
        mode: 'cast',
        speechCastEnabled: true,
        speechAvailable: true,
        supportedCount: 18,
        mic: { device: 'Mic', deviceLabel: 'Mic', devices: ['Mic'], transmitMode: 'pushToTalk', talking: false, level: 0, pttKey: 'v', canSelectDevice: true },
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, equipped: true, speechId: 'Lumos' }],
        voiceSpells,
        calibration: { target: 3, state: 'idle', bySpeechId: {} },
    });
    const ovCards = findAll(overlay.elements.get('slotsGrid'), (n) => String(n.className).includes('slot-item'));
    assert.equal(ovCards.length, 18, 'Painel /voice deve listar todos os 18 feitiços públicos');
    const ovCalButtons = findAll(overlay.elements.get('slotsGrid'), (n) => n.tagName === 'BUTTON' && /Calibrar|Testar novamente/.test(collectText(n)));
    assert.equal(ovCalButtons.length, 2, 'Somente os 2 aprendidos devem ter botão Calibrar em /voice');
    const ovGlacius = ovCards.find((c) => collectText(c).includes('Glacius'));
    assert.match(ovGlacius.className, /is-locked/);
    assert.match(collectText(ovGlacius), /Ainda não aprendido/i);
    assert.equal(findAll(ovGlacius, (n) => n.tagName === 'BUTTON').length, 0);
});
