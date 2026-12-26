(function (root) {
    'use strict';

    const DEFAULT_FALLBACK_MSG = 'O microfone salvo não está disponível no momento. Usando o dispositivo substituto automaticamente.';
    const DEFAULT_MIC_NOTE = 'Em silêncio — o nível sobe apenas enquanto o microfone estiver captando sua voz.';

    const DEFAULT_STATE = Object.freeze({
        connected: false,
        runtimeVersion: null,
        mode: 'shadow',
        speechCastEnabled: false,
        cast: false,
        speechAvailable: false,
        unavailableReason: 'Aguardando resposta do módulo de voz local.',
        supportedCount: 0,
        pttHeld: false,
        wandEquipped: false,
        isListening: false,
        practiceActive: false,
        practiceTargetSpeechId: null,
        mic: {
            device: '',
            savedDevice: '',
            deviceLabel: 'Padrão do sistema',
            devices: [],
            deviceFallback: false,
            deviceFallbackMessage: null,
            transmitMode: 'unknown',
            talking: false,
            level: 0,
            pttKey: 'v',
            testActive: false,
            levelNote: DEFAULT_MIC_NOTE,
            lastError: null,
            canSelectDevice: false,
        },
        slots: [],
        calibration: {
            target: 3,
            bySpeechId: {},
            lastVerdict: null,
            activeTarget: null,
            activeSpellId: null,
            attemptActive: false,
            state: 'idle',
        },
        privacy: 'Reconhecimento local no seu computador. Nada é gravado. Quem está perto ouve pelo proximity.',
    });

    function createVoiceTab(deps = {}) {
        const container = deps.container || null;
        const send = typeof deps.send === 'function' ? deps.send : () => {};

        let state = cloneDefaultState();
        let tabVisible = false;
        let domReady = false;
        let els = {};
        let lastDevicesKey = '';

        function cloneDefaultState() {
            return {
                ...DEFAULT_STATE,
                mic: { ...DEFAULT_STATE.mic, devices: [] },
                slots: [],
                calibration: { ...DEFAULT_STATE.calibration, bySpeechId: {} },
            };
        }

        function el(tag, className, text) {
            const node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined && text !== null) node.textContent = String(text);
            return node;
        }

        function formatRuntimeLabel(runtimeVersion) {
            const ver = typeof runtimeVersion === 'string' ? runtimeVersion.trim() : '';
            return ver ? `Sintonia Vocal Local · ArcaneMP ${ver}` : 'Sintonia Vocal Local';
        }

        function formatTransmitMode(mode) {
            if (mode === 'pushToTalk') return 'Apertar para falar';
            if (mode === 'voiceActivity') return 'Ativação por voz';
            return 'Modo indefinido';
        }

        function computeMicPercent(mic) {
            if (!mic || mic.talking !== true) return 0;
            return Math.round(Math.max(0, Math.min(1, Number(mic.level) || 0)) * 100);
        }

        function resetMicMeter() {
            if (els.levelFill) els.levelFill.style.width = '0%';
            if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', '0');
            if (els.levelText) els.levelText.textContent = 'Nível: 0%';
        }

        function calibrationLabel(slot) {
            if (slot?.calibrationLabel) return String(slot.calibrationLabel);
            const hits = Math.max(0, Math.min(3, Math.trunc(Number(slot?.calibrationHits) || 0)));
            if (hits <= 0) return 'Não calibrado';
            if (hits >= 3) return 'Calibrado';
            return `${hits}/3`;
        }

        function calibrationClass(label, calibrated) {
            if (calibrated || label === 'Calibrado') return 'is-done';
            if (label && label.includes('/')) return 'is-mid';
            return 'is-none';
        }

        function ensureDom() {
            if (!container || domReady) return;
            domReady = true;

            const runtimeBar = el('div', 'vt-runtime-bar');
            els.runtimeLabel = el('span', 'vt-runtime-pill', 'Sintonia Vocal Local');
            runtimeBar.appendChild(els.runtimeLabel);

            const banner = el('div', 'vt-bridge-banner hidden', '');
            els.banner = banner;

            // Diagnóstico
            const diagGrid = el('div', 'vt-diag-grid');
            const makeDiagCard = (labelText) => {
                const card = el('article', 'vt-diag-card');
                const lbl = el('span', 'vt-diag-label', labelText);
                const valRow = el('div', 'vt-diag-value');
                const dot = el('span', 'vt-dot vt-dot-off');
                const val = el('span', '', '—');
                valRow.append(dot, val);
                const hint = el('p', 'vt-diag-hint', '');
                card.append(lbl, valRow, hint);
                diagGrid.appendChild(card);
                return { dot, val, hint };
            };
            els.diagSpeech = makeDiagCard('Sintonia Local');
            els.diagPtt = makeDiagCard('Tecla de Voz');
            els.diagWand = makeDiagCard('Varinha');
            els.diagMode = makeDiagCard('Modo de Conjuração');

            // Microfone
            const micPanel = el('section', 'vt-panel');
            const micHead = el('div', 'vt-panel-head');
            micHead.appendChild(el('h3', 'vt-panel-title', 'Microfone e Teste de Nível'));
            els.micMode = el('span', 'vt-mono', '—');
            micHead.appendChild(els.micMode);

            const micFallbackBanner = el('div', 'vt-fallback-banner hidden', '');
            micFallbackBanner.setAttribute('role', 'alert');
            els.micFallbackBanner = micFallbackBanner;

            const micRow = el('div', 'vt-mic-row');
            const micSelect = el('select', 'vt-select');
            micSelect.setAttribute('aria-label', 'Selecionar microfone');
            micSelect.addEventListener('change', () => {
                send('voice:mic:select', { device: micSelect.value || '' });
            });
            els.micSelect = micSelect;

            const micTestBtn = el('button', 'btn-secondary vt-btn', 'Testar nível');
            micTestBtn.type = 'button';
            micTestBtn.addEventListener('click', () => {
                send('voice:mic:test', { active: !Boolean(state.mic?.testActive) });
            });
            els.micTestBtn = micTestBtn;

            const refreshBtn = el('button', 'btn-secondary vt-btn', 'Atualizar');
            refreshBtn.type = 'button';
            refreshBtn.addEventListener('click', () => send('voice:state:request', {}));
            micRow.append(micSelect, micTestBtn, refreshBtn);

            els.micActiveLabel = el('span', 'vt-mono vt-mic-active', 'Em uso: Padrão do sistema');

            const levelTrack = el('div', 'vt-level-track');
            levelTrack.setAttribute('role', 'progressbar');
            levelTrack.setAttribute('aria-label', 'Nível do microfone');
            levelTrack.setAttribute('aria-valuemin', '0');
            levelTrack.setAttribute('aria-valuemax', '100');
            levelTrack.setAttribute('aria-valuenow', '0');
            const levelFill = el('div', 'vt-level-fill');
            levelFill.style.width = '0%';
            levelTrack.appendChild(levelFill);
            els.levelTrack = levelTrack;
            els.levelFill = levelFill;

            const levelFoot = el('div', 'vt-level-foot');
            els.levelText = el('span', 'vt-mono', 'Nível: 0%');
            els.levelNote = el('span', 'vt-diag-hint', DEFAULT_MIC_NOTE);
            levelFoot.append(els.levelText, els.levelNote);

            micPanel.append(micHead, micFallbackBanner, micRow, els.micActiveLabel, levelTrack, levelFoot);

            // 4 Slots e Calibração 3x binária
            const slotsPanel = el('section', 'vt-panel');
            const slotsHead = el('div', 'vt-panel-head');
            slotsHead.appendChild(el('h3', 'vt-panel-title', '4 Espaços Equipados e Calibração (3x Binária)'));
            const resetAllBtn = el('button', 'btn-secondary vt-btn', 'Zerar calibrações');
            resetAllBtn.type = 'button';
            resetAllBtn.addEventListener('click', () => send('voice:calibrate:reset', {}));
            slotsHead.appendChild(resetAllBtn);

            const slotsGrid = el('div', 'vt-slots-grid');
            els.slotsGrid = slotsGrid;

            const verdictRow = el('div', 'vt-verdict-row');
            els.verdictCopy = el(
                'p',
                'vt-verdict-copy',
                'Fale cada encantamento 3 vezes para verificar se o reconhecedor fixo do cliente ouviu a palavra. Resultado estritamente binário (Reconhecido / Não reconhecido) — não treina nem adapta o modelo e nunca conjura de verdade.'
            );
            els.verdictBadge = el('span', 'vt-verdict-badge', 'Aguardando');
            verdictRow.append(els.verdictCopy, els.verdictBadge);

            slotsPanel.append(slotsHead, slotsGrid, verdictRow);

            // Privacidade
            const privacy = el('p', 'vt-privacy');
            const privLead = el('strong', '', 'Privacidade: ');
            privacy.append(
                privLead,
                'reconhecimento local no seu computador, nada gravado. Quem está perto ouve sua voz pelo proximity.'
            );
            els.privacy = privacy;

            container.replaceChildren(runtimeBar, banner, diagGrid, micPanel, slotsPanel, privacy);
        }

        function syncMicSelect() {
            const micSelect = els.micSelect;
            if (!micSelect) return;
            const devices = Array.isArray(state.mic?.devices) ? state.mic.devices.filter(Boolean) : [];
            const current = String(state.mic?.device || '');
            const key = `${devices.join('|')}::${current}::${Boolean(state.mic?.canSelectDevice)}`;
            if (key === lastDevicesKey) return;
            lastDevicesKey = key;

            const nodes = [];
            const defOpt = el('option', '', current ? 'Padrão do sistema' : 'Padrão do sistema (ativo)');
            defOpt.value = '';
            nodes.push(defOpt);
            for (const dev of devices) {
                const opt = el('option', '', dev);
                opt.value = dev;
                nodes.push(opt);
            }
            if (current && !devices.includes(current)) {
                const curOpt = el('option', '', current);
                curOpt.value = current;
                nodes.push(curOpt);
            }
            micSelect.replaceChildren(...nodes);
            micSelect.value = current;
            micSelect.disabled = !state.connected || state.mic?.canSelectDevice === false;
        }

        function renderSlots() {
            if (!els.slotsGrid) return;
            const rawSlots = Array.isArray(state.slots) ? state.slots.slice(0, 4) : [];
            const isAttemptActive = Boolean(state.practiceActive || state.calibration?.attemptActive);
            const activeTarget = isAttemptActive
                ? (state.calibration?.activeTarget || state.practiceTargetSpeechId || null)
                : null;
            const cards = [];

            for (let i = 0; i < 4; i++) {
                const slot = rawSlots[i] || { slotIndex: i, spellId: null };
                const label = calibrationLabel(slot);
                const hits = Math.max(0, Math.min(3, Math.trunc(Number(slot.calibrationHits) || 0)));
                const hasSpell = Boolean(slot.spellId);
                const supported = hasSpell && Boolean(slot.speechId) && slot.learned !== false;
                const isCalibratingThis = Boolean(activeTarget && slot.speechId && activeTarget === slot.speechId);

                const card = el(
                    'article',
                    `vt-slot-card${supported ? ' is-supported' : ''}${slot.calibrated ? ' is-calibrated' : ''}${isCalibratingThis ? ' is-active is-listening' : ''}`
                );

                const top = el('div', 'vt-slot-top');
                top.appendChild(el('span', 'vt-slot-idx', `Espaço ${i + 1}`));
                if (supported) {
                    const pillClass = isCalibratingThis ? 'is-listening' : calibrationClass(label, slot.calibrated);
                    const pillText = isCalibratingThis ? 'Ouvindo…' : label;
                    top.appendChild(el('span', `vt-cal-pill ${pillClass}`, pillText));
                }
                card.appendChild(top);

                card.appendChild(el('div', 'vt-slot-name', hasSpell ? (slot.name || slot.spellId) : 'Vazio'));

                let phraseText = 'Sem feitiço equipado';
                if (hasSpell && slot.learned === false) {
                    phraseText = 'Não aprendido';
                } else if (supported) {
                    const phrases = Array.isArray(slot.spokenPhrases) && slot.spokenPhrases.length
                        ? slot.spokenPhrases.map((p) => `"${p}"`).join(' / ')
                        : `"${slot.speechId}"`;
                    phraseText = isCalibratingThis
                        ? `Ouvindo… diga: ${phrases}`
                        : `Diga: ${phrases}`;
                } else if (hasSpell) {
                    phraseText = 'Fora do repertório vocal atual';
                }
                card.appendChild(el('div', 'vt-slot-phrase', phraseText));

                if (supported) {
                    const steps = el('div', 'vt-cal-steps');
                    for (let s = 1; s <= 3; s++) {
                        steps.appendChild(el('span', `vt-step-bar${hits >= s ? ' is-hit' : ''}`));
                    }
                    card.appendChild(steps);

                    const actions = el('div', 'vt-slot-actions');
                    if (isCalibratingThis) {
                        const missBtn = el('button', 'btn-secondary vt-btn vt-btn-miss', 'Registrar falha');
                        missBtn.type = 'button';
                        missBtn.title = 'Encerrar esta tentativa marcando que o encantamento não foi reconhecido';
                        missBtn.setAttribute('aria-label', 'Registrar falha nesta tentativa de calibração');
                        missBtn.addEventListener('click', () => {
                            send('voice:calibrate:stop', { miss: true, speechId: slot.speechId });
                        });
                        const cancelBtn = el('button', 'btn-secondary vt-btn', 'Cancelar');
                        cancelBtn.type = 'button';
                        cancelBtn.addEventListener('click', () => {
                            send('voice:calibrate:stop', { miss: false, speechId: slot.speechId });
                        });
                        actions.append(missBtn, cancelBtn);
                    } else {
                        const calBtn = el(
                            'button',
                            `${slot.calibrated ? 'btn-secondary' : 'btn-primary'} vt-btn`,
                            slot.calibrated ? 'Testar novamente' : `Calibrar (${hits}/3)`
                        );
                        calBtn.type = 'button';
                        calBtn.disabled = !state.connected;
                        calBtn.addEventListener('click', () => {
                            send('voice:calibrate:start', { speechId: slot.speechId, spellId: slot.spellId || slot.speechId });
                        });
                        actions.appendChild(calBtn);

                        if (hits > 0) {
                            const resetBtn = el('button', 'btn-secondary vt-btn', 'Zerar');
                            resetBtn.type = 'button';
                            resetBtn.addEventListener('click', () => {
                                send('voice:calibrate:reset', { speechId: slot.speechId });
                            });
                            actions.appendChild(resetBtn);
                        }
                    }
                    card.appendChild(actions);
                }

                cards.push(card);
            }

            els.slotsGrid.replaceChildren(...cards);
        }

        function renderVerdict() {
            if (!els.verdictBadge) return;
            const isAttemptActive = Boolean(state.practiceActive || state.calibration?.attemptActive);
            const calState = state.calibration?.state || null;
            const lastVerdict = state.calibration?.lastVerdict || null;

            if (isAttemptActive || calState === 'listening') {
                els.verdictBadge.textContent = 'Ouvindo…';
                els.verdictBadge.className = 'vt-verdict-badge is-listening';
            } else if (calState === 'recognized' || (lastVerdict && lastVerdict.recognized === true)) {
                els.verdictBadge.textContent = 'Reconhecido';
                els.verdictBadge.className = 'vt-verdict-badge is-ok';
            } else if (calState === 'not_heard') {
                els.verdictBadge.textContent = 'Não foi ouvido';
                els.verdictBadge.className = 'vt-verdict-badge is-no';
            } else if (calState === 'error') {
                els.verdictBadge.textContent = 'Erro na leitura';
                els.verdictBadge.className = 'vt-verdict-badge is-no';
            } else if (lastVerdict && lastVerdict.recognized === false) {
                els.verdictBadge.textContent = 'Não reconhecido';
                els.verdictBadge.className = 'vt-verdict-badge is-no';
            } else {
                els.verdictBadge.textContent = 'Aguardando';
                els.verdictBadge.className = 'vt-verdict-badge';
            }
        }

        function render() {
            ensureDom();
            if (!container || !domReady) return;

            els.runtimeLabel.textContent = formatRuntimeLabel(state.runtimeVersion);

            if (!state.connected) {
                els.banner.textContent = 'Módulo de voz ainda não respondeu ou ponte do cliente não está ativa. Nenhum controle foi travado.';
                els.banner.classList.remove('hidden');
            } else if (!state.speechAvailable) {
                els.banner.textContent = state.unavailableReason || 'Reconhecimento local indisponível neste ambiente.';
                els.banner.classList.remove('hidden');
            } else {
                els.banner.classList.add('hidden');
            }

            // Diagnóstico
            const avail = Boolean(state.speechAvailable);
            const count = Number(state.supportedCount) || 0;
            els.diagSpeech.dot.className = `vt-dot ${avail ? 'vt-dot-ok' : 'vt-dot-off'}`;
            els.diagSpeech.val.textContent = avail ? `Disponível (${count})` : 'Indisponível';
            els.diagSpeech.hint.textContent = avail ? 'Modelo local pronto' : 'Sem sessão de voz ou modelo';

            const pttKey = String(state.mic?.pttKey || 'v').toUpperCase();
            els.diagPtt.dot.className = `vt-dot ${state.pttHeld ? 'vt-dot-ok' : 'vt-dot-warn'}`;
            els.diagPtt.val.textContent = `${pttKey} · ${state.pttHeld ? 'Segurada' : 'Solta'}`;
            els.diagPtt.hint.textContent = state.isListening ? 'Escuta ativa' : 'Escuta em repouso';

            els.diagWand.dot.className = `vt-dot ${state.wandEquipped ? 'vt-dot-ok' : 'vt-dot-warn'}`;
            els.diagWand.val.textContent = state.wandEquipped ? 'Sacada' : 'Guardada';
            els.diagWand.hint.textContent = 'Exigida fora da calibração';

            const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
            els.diagMode.dot.className = `vt-dot ${isCast ? 'vt-dot-ok' : 'vt-dot-warn'}`;
            els.diagMode.val.textContent = isCast ? 'Conjuração Ativa' : 'Modo Treino';
            els.diagMode.hint.textContent = isCast ? 'Servidor valida mana' : 'Calibrar nunca conjura';

            // Microfone
            syncMicSelect();
            const modeLabel = formatTransmitMode(state.mic?.transmitMode);
            els.micMode.textContent = `${modeLabel} · ${state.mic?.talking ? 'captando' : 'em silêncio'}`;

            const activeDeviceLabel = String(state.mic?.deviceLabel || state.mic?.device || 'Padrão do sistema');
            els.micActiveLabel.textContent = `Em uso: ${activeDeviceLabel}`;

            const hasFallback = state.connected && state.mic?.deviceFallback === true;
            els.micFallbackBanner.classList.toggle('hidden', !hasFallback);
            els.micFallbackBanner.textContent = hasFallback
                ? String(state.mic?.deviceFallbackMessage || DEFAULT_FALLBACK_MSG)
                : '';

            const pct = computeMicPercent(state.mic);
            els.levelFill.style.width = `${pct}%`;
            els.levelTrack.setAttribute('aria-valuenow', String(pct));
            els.levelText.textContent = `Nível: ${pct}%`;
            els.levelNote.textContent = state.mic?.lastError
                ? `Erro: ${state.mic.lastError}`
                : (state.mic?.levelNote || DEFAULT_MIC_NOTE);

            const testActive = Boolean(state.mic?.testActive);
            els.micTestBtn.textContent = testActive ? 'Parar teste' : 'Testar nível';
            els.micTestBtn.classList.toggle('is-active', testActive);
            els.micTestBtn.disabled = !state.connected;

            // Slots e veredito binário
            renderSlots();
            renderVerdict();
        }

        function setState(incoming) {
            if (!incoming || typeof incoming !== 'object') return;
            state = {
                ...cloneDefaultState(),
                ...incoming,
                connected: true,
                mic: {
                    ...DEFAULT_STATE.mic,
                    ...(incoming.mic || {}),
                    devices: Array.isArray(incoming.mic?.devices) ? incoming.mic.devices : [],
                },
                slots: Array.isArray(incoming.slots) ? incoming.slots.slice(0, 4) : [],
                calibration: {
                    ...DEFAULT_STATE.calibration,
                    ...(incoming.calibration || {}),
                    bySpeechId: incoming.calibration?.bySpeechId || {},
                },
            };
            render();
        }

        function setVisible(open) {
            const next = Boolean(open);
            const changed = next !== tabVisible;
            tabVisible = next;
            if (!tabVisible) {
                state.mic = { ...state.mic, talking: false, level: 0, testActive: false };
                resetMicMeter();
            }
            if (changed) {
                send('voice:tab:visibility', { open: tabVisible });
                if (tabVisible) {
                    send('voice:state:request', {});
                }
            }
            if (tabVisible) render();
        }

        function onBookClose() {
            const shouldNotify = tabVisible || state.practiceActive || state.calibration?.attemptActive || state.mic?.testActive;
            tabVisible = false;
            state.mic = { ...state.mic, talking: false, level: 0, testActive: false };
            resetMicMeter();
            if (shouldNotify) {
                send('voice:calibrate:stop', { miss: false });
                send('voice:mic:test', { active: false });
                send('voice:tab:visibility', { open: false });
            }
        }

        return Object.freeze({
            render,
            setState,
            setVisible,
            onBookClose,
            getState: () => state,
        });
    }

    const instances = new WeakMap();
    const api = Object.freeze({
        create: createVoiceTab,
        mount(container, deps) {
            if (!container) return null;
            let inst = instances.get(container);
            if (!inst) {
                inst = createVoiceTab({ ...deps, container });
                instances.set(container, inst);
            }
            inst.render();
            return inst;
        },
    });

    if (root) root.ViccsVoiceTab = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
