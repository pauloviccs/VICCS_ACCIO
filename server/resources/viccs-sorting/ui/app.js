// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sorting Hat CEF App
// Arquivo: ui/app.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const overlay = document.getElementById('overlay');
const panel = document.getElementById('sorting-panel');
const dividerSlot = document.getElementById('divider-slot');
const whisperEl = document.getElementById('hat-whisper');
const stepEl = document.getElementById('step-indicator');
const pauseBtn = document.getElementById('btn-pause');
const quizStage = document.getElementById('quiz-stage');
const choiceStage = document.getElementById('choice-stage');
const delibStage = document.getElementById('deliberation-stage');
const errorStage = document.getElementById('error-stage');
const resultStage = document.getElementById('result-stage');
const optionsList = document.getElementById('options-list');
const choiceOptionsList = document.getElementById('choice-options');
const preferredHintEl = document.getElementById('preferred-hint');
const preferredHintEmblemEl = document.getElementById('preferred-hint-emblem');
const preferredHintTextEl = document.getElementById('preferred-hint-text');
const errorTextEl = document.getElementById('error-text');
const originNoteEl = document.getElementById('result-origin-note');
const robesNoteEl = document.getElementById('result-robes-note');

let isOpen = false;
let currentOptions = [];
let currentChoices = [];
let locked = false;
let currentStatus = null;

window.ViccsOrnaments.injectFrameCorners(panel);
dividerSlot.appendChild(window.ViccsOrnaments.createDivider('sorting-divider'));

function send(eventName, payload = {}) {
    try {
        if (typeof callEvent === 'function') callEvent(eventName, JSON.stringify(payload));
    } catch (_) {}
}

function submitToken(token) {
    if (locked || !token) return;
    locked = true;
    send('answer', { token });
}

function submitHouseChoice(choice) {
    if (locked || !choice) return;
    locked = true;
    send('chooseHouse', { choice });
}

function pauseCeremony() {
    if (!isOpen || currentStatus === 'COMPLETED') return;
    closeModal();
    send('pause');
}

function renderState(state = {}) {
    isOpen = true;
    locked = false;
    currentStatus = state.status || 'IN_PROGRESS';
    overlay.classList.remove('hidden');
    errorStage.classList.add('hidden');

    if (state.preferredHouse?.slug && currentStatus !== 'COMPLETED') {
        window.ViccsOrnaments.applyHouseTheme(state.preferredHouse.slug);
    }

    if (currentStatus === 'AWAITING_CHOICE') {
        pauseBtn.classList.remove('hidden');
        quizStage.classList.add('hidden');
        delibStage.classList.add('hidden');
        resultStage.classList.add('hidden');
        choiceStage.classList.remove('hidden');

        const suggested = state.choicePrompt?.suggestedHouse;
        const preferred = state.choicePrompt?.preferredHouse;
        stepEl.textContent = 'Decisão Canônica · Escolha Final';
        whisperEl.textContent = 'Hmm... sinto um conflito nobre em sua mente...';

        document.getElementById('choice-intro').textContent = suggested && preferred
            ? `Suas respostas apontam para ${suggested.name}, porém sua matrícula no Portal traz forte chamado para ${preferred.name}. Onde devo colocá-lo?`
            : 'O Chapéu Seletor sempre considera a decisão do bruxo. Qual Casa deseja seguir em Hogwarts?';

        choiceOptionsList.replaceChildren();
        currentChoices = [
            suggested ? { ...suggested, badge: 'Resultado do Minigame' } : null,
            preferred ? { ...preferred, badge: 'Resultado do Website' } : null,
        ].filter(Boolean);

        currentChoices.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'choice-card';
            if (opt.slug) {
                btn.setAttribute('data-house-theme', opt.slug);
            }

            const top = document.createElement('div');
            top.className = 'choice-card-top';

            const keyBadge = document.createElement('span');
            keyBadge.className = 'option-key';
            keyBadge.textContent = String(idx + 1);

            const badge = document.createElement('span');
            badge.className = 'choice-badge';
            badge.textContent = opt.badge;
            top.append(keyBadge, badge);

            const body = document.createElement('div');
            body.className = 'choice-card-body';

            const emblemImg = document.createElement('img');
            emblemImg.className = 'choice-emblem';
            emblemImg.src = window.ViccsOrnaments.getHouseEmblemUrl
                ? window.ViccsOrnaments.getHouseEmblemUrl(opt.slug)
                : `fw://resources/viccs-ui/ui/assets/emblemas/${opt.slug}.png`;
            emblemImg.alt = opt.name || '';

            const textCol = document.createElement('div');
            const titleEl = document.createElement('h3');
            titleEl.className = 'choice-house-name';
            titleEl.textContent = opt.name || '';
            const mottoEl = document.createElement('p');
            mottoEl.className = 'choice-house-motto';
            mottoEl.textContent = opt.motto ? `"${opt.motto}"` : '';
            textCol.append(titleEl, mottoEl);

            body.append(emblemImg, textCol);
            btn.append(top, body);
            btn.addEventListener('mouseenter', () => {
                if (opt.slug) window.ViccsOrnaments.applyHouseTheme(opt.slug);
            });
            btn.addEventListener('click', () => submitHouseChoice(opt.choice));
            choiceOptionsList.appendChild(btn);
        });
        return;
    }

    if (currentStatus === 'DELIBERATING') {
        pauseBtn.classList.remove('hidden');
        quizStage.classList.add('hidden');
        choiceStage.classList.add('hidden');
        resultStage.classList.add('hidden');
        delibStage.classList.remove('hidden');
        stepEl.textContent = 'Deliberando...';
        whisperEl.textContent = state.overrodeQuiz
            ? 'Entendo... a sua vontade é soberana...'
            : 'Difícil... muito difícil...';
        if (state.overrodeQuiz && state.preferredHouse?.name) {
            document.getElementById('deliberation-text').textContent =
                `O Chapéu respeita sua escolha prévia no Portal: preparando a admissão em ${state.preferredHouse.name}...`;
        } else if (state.matchedPreference && state.preferredHouse?.name) {
            document.getElementById('deliberation-text').textContent =
                `Suas respostas e sua pré-seleção no Portal falam em uma só voz por ${state.preferredHouse.name}...`;
        } else {
            document.getElementById('deliberation-text').textContent = state.secondaryHouseName
                ? `Vejo grande afinidade com ${state.secondaryHouseName}... mas há algo mais profundo...`
                : 'Consultando cada recanto da sua mente...';
        }
        return;
    }

    if (currentStatus === 'COMPLETED' && state.result) {
        pauseBtn.classList.add('hidden');
        window.ViccsOrnaments.applyHouseTheme(state.result.house);
        quizStage.classList.add('hidden');
        choiceStage.classList.add('hidden');
        delibStage.classList.add('hidden');
        resultStage.classList.remove('hidden');
        stepEl.textContent = state.isHatstall ? 'Hatstall Histórico' : 'Seleção Concluída';
        whisperEl.textContent = state.result.welcomeTitle || '';

        const emblem = document.getElementById('result-emblem');
        emblem.src = window.ViccsOrnaments.houseEmblemUrl(state.result.house);
        emblem.alt = state.result.houseName;

        document.getElementById('result-house').textContent = state.result.houseName;
        document.getElementById('result-motto').textContent = `"${state.result.motto}"`;

        const lettersEl = document.getElementById('result-letters');
        lettersEl.replaceChildren();
        for (const pText of state.result.letterParagraphs || []) {
            const p = document.createElement('p');
            p.textContent = pText;
            lettersEl.appendChild(p);
        }

        if (state.overrodeQuiz && state.suggestedHouseName) {
            originNoteEl.textContent = `O Chapéu percebeu afinidade com ${state.suggestedHouseName}, mas honrou sua decisão do Portal por ${state.result.houseName}.`;
            originNoteEl.classList.remove('hidden');
        } else if (state.matchedPreference) {
            originNoteEl.textContent = `Veredito confirmado em plena harmonia com sua pré-seleção oficial no Portal (${state.result.houseName}).`;
            originNoteEl.classList.remove('hidden');
        } else {
            originNoteEl.textContent = '';
            originNoteEl.classList.add('hidden');
        }

        if (state.robesNotice) {
            robesNoteEl.textContent = state.robesNotice;
            robesNoteEl.classList.remove('hidden');
        } else {
            robesNoteEl.textContent = '';
            robesNoteEl.classList.add('hidden');
        }
        return;
    }

    pauseBtn.classList.remove('hidden');
    choiceStage.classList.add('hidden');
    delibStage.classList.add('hidden');
    resultStage.classList.add('hidden');
    quizStage.classList.remove('hidden');

    if (state.preferredHouse?.name) {
        preferredHintEmblemEl.src = window.ViccsOrnaments.getHouseEmblemUrl
            ? window.ViccsOrnaments.getHouseEmblemUrl(state.preferredHouse.slug)
            : `fw://resources/viccs-ui/ui/assets/emblemas/${state.preferredHouse.slug}.png`;
        preferredHintEmblemEl.alt = state.preferredHouse.name;
        preferredHintTextEl.textContent = `Pré-seleção do Portal: ${state.preferredHouse.name} (será considerada na decisão final)`;
        preferredHintEl.classList.remove('hidden');
    } else {
        preferredHintEl.classList.add('hidden');
    }

    whisperEl.textContent = state.isHatstall
        ? 'Empate raro... preciso de uma última decisão!'
        : (state.whisper || 'Hmm... interessante...');
    stepEl.textContent = `Dilema ${state.step || 1} de ${state.totalSteps || 8}`;
    document.getElementById('question-category').textContent = state.question?.category || '';
    document.getElementById('question-text').textContent = state.question?.text || '';

    optionsList.replaceChildren();
    currentOptions = state.question?.options || [];

    currentOptions.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'option-btn';

        const keyBadge = document.createElement('span');
        keyBadge.className = 'option-key';
        keyBadge.textContent = String(idx + 1);

        const label = document.createElement('span');
        label.textContent = opt.text;

        btn.append(keyBadge, label);
        btn.addEventListener('click', () => submitToken(opt.token));
        optionsList.appendChild(btn);
    });
}

function renderError(data = {}) {
    isOpen = true;
    locked = false;
    currentStatus = 'ERROR';
    overlay.classList.remove('hidden');
    quizStage.classList.add('hidden');
    choiceStage.classList.add('hidden');
    delibStage.classList.add('hidden');
    resultStage.classList.add('hidden');
    errorStage.classList.remove('hidden');
    pauseBtn.classList.remove('hidden');
    stepEl.textContent = 'Atenção na Seleção';
    errorTextEl.textContent = data.message || 'Falha momentânea ao registrar sua Casa. Tente confirmar novamente ou pause com segurança.';
    document.getElementById('btn-error-retry').classList.toggle('hidden', data.canRetry === false);
}

function closeModal() {
    isOpen = false;
    locked = false;
    overlay.classList.add('hidden');
}

pauseBtn.addEventListener('click', pauseCeremony);
document.getElementById('btn-error-pause').addEventListener('click', pauseCeremony);
document.getElementById('btn-error-retry').addEventListener('click', () => {
    if (locked) return;
    locked = true;
    send('retryConfirm');
});

document.getElementById('btn-finish').addEventListener('click', () => {
    closeModal();
    send('close');
});

window.addEventListener('viccs:sorting:state', (event) => renderState(event.detail));
window.addEventListener('viccs:sorting:error', (event) => renderError(event.detail));
window.addEventListener('viccs:sorting:close', () => closeModal());

window.addEventListener('keydown', (event) => {
    if (!isOpen) return;
    const num = Number(event.key);
    if (num >= 1 && num <= currentOptions.length && !quizStage.classList.contains('hidden')) {
        event.preventDefault();
        submitToken(currentOptions[num - 1].token);
    } else if (num >= 1 && num <= currentChoices.length && !choiceStage.classList.contains('hidden')) {
        event.preventDefault();
        submitHouseChoice(currentChoices[num - 1].choice);
    } else if (event.key === 'F10') {
        event.preventDefault();
        if (currentStatus === 'COMPLETED') {
            closeModal();
            send('close');
        } else {
            pauseCeremony();
        }
        send('nativeSettings');
    } else if (event.key === 'Escape') {
        event.preventDefault();
        if (currentStatus === 'COMPLETED') {
            closeModal();
            send('close');
        } else {
            pauseCeremony();
        }
    }
});

send('ready');
