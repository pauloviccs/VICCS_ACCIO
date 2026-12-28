(function (root) {
    'use strict';

    const DEFAULT_STATE = Object.freeze({
        connected: false,
        runtimeVersion: '',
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
            savedDevice: null,
            deviceLabel: 'Padrão do sistema',
            devices: [],
            deviceFallback: false,
            deviceFallbackMessage: null,
            transmitMode: 'unknown',
            talking: false,
            level: 0,
            pttKey: 'v',
            pttLabel: 'V',
            pttError: null,
            testActive: false,
            levelNote: 'Em silêncio — o nível aparece enquanto o microfone transmite.',
            lastError: null,
            canSelectDevice: false,
            canChangePtt: true,
        },
        slots: [],
        voiceSpells: [],
        calibration: {
            target: 3,
            state: 'idle',
            bySpeechId: {},
            lastVerdict: null,
            activeTarget: null,
            attemptActive: false,
        },
        privacy: 'Reconhecimento local no seu computador, nada é gravado. Quem está perto ouve sua voz pelo proximity.',
    });

    const SPELL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/spells';
    const SPELL_ICON_FILE_MAP = Object.freeze({
        arrestomomentum: 'arresto_momentum.png',
        expectopatronum: 'expectopatronum.png',
    });

    const SPELL_PHONETIC_HINTS = Object.freeze({
        accio: 'Á-cio',
        arrestomomentum: 'a-RÊS-to mo-MEN-tum',
        avadakedavra: 'a-VA-da que-DA-vra',
        bombarda: 'bom-BAR-da',
        confringo: 'con-FRIN-go',
        crucio: 'CRÚ-cio',
        depulso: 'de-PUL-so',
        descendo: 'de-SEN-do',
        diffindo: 'di-FIN-do',
        disillusionment: 'de-si-lu-ZÃO',
        expelliarmus: 'ex-pe-li-AR-mus',
        expulso: 'ex-PUL-so',
        flipendo: 'fli-PEN-do',
        glacius: 'GLÁ-cius',
        imperius: 'im-PÉ-rius',
        incendio: 'in-SÊN-dio',
        levioso: 'le-vi-Ó-so',
        lumos: 'LU-mus',
        petrificus: 'pe-TRI-fi-cus to-TA-lus',
        protego: 'pro-TÊ-go',
        reparo: 're-PA-ro',
        revelio: 're-VÉ-lio',
        wingardium: 'uin-GAR-dium le-vi-Ó-za',
    });

    function resolvePhoneticHint(slot) {
        const key = String(slot?.spellId || slot?.speechId || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return SPELL_PHONETIC_HINTS[key] || '';
    }

    function resolveSpellIcon(slot) {
        if (slot && typeof slot.iconUrl === 'string' && slot.iconUrl.trim()) return slot.iconUrl.trim();
        const raw = String(slot?.spellId || slot?.speechId || '').trim().toLowerCase();
        if (!raw) return '';
        if (SPELL_ICON_FILE_MAP[raw]) return `${SPELL_ICON_BASE}/${SPELL_ICON_FILE_MAP[raw]}`;
        const safe = raw.replace(/[^a-z0-9_]/g, '');
        return safe ? `${SPELL_ICON_BASE}/${safe}.png` : '';
    }

    function formatPttLabel(raw) {
        const k = String(raw || 'v').trim().toLowerCase();
        if (k === 'mouse4') return 'Mouse 4';
        if (k === 'mouse5') return 'Mouse 5';
        if (k === 'mouse3') return 'Mouse 3';
        if (k === 'capslock') return 'Caps Lock';
        if (k === 'space') return 'Espaço';
        return k.toUpperCase();
    }

    function keyFromKeyboardEvent(ev) {
        if (!ev) return '';
        const code = String(ev.code || '');
        const key = String(ev.key || '').toLowerCase();
        if (code.startsWith('Key') && code.length === 4) return code.slice(3).toLowerCase();
        if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
        if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
        if (code === 'CapsLock') return 'capslock';
        if (code === 'Space' || key === ' ') return 'space';
        if (code === 'Tab') return 'tab';
        if (code === 'Escape') return 'escape';
        if (code === 'ShiftLeft') return 'lshift';
        if (code === 'ShiftRight') return 'rshift';
        if (code === 'ControlLeft') return 'lctrl';
        if (code === 'ControlRight') return 'rctrl';
        if (code === 'AltLeft') return 'lalt';
        if (code === 'AltRight') return 'ralt';
        if (/^[a-z0-9]$/.test(key)) return key;
        if (/^f([1-9]|1[0-2])$/.test(key)) return key;
        return '';
    }

    function keyFromMouseEvent(ev) {
        if (!ev || typeof ev.button !== 'number') return '';
        if (ev.button === 3) return 'mouse4';
        if (ev.button === 4) return 'mouse5';
        if (ev.button === 1) return 'mouse3';
        if (ev.button === 0) return 'mouse1';
        if (ev.button === 2) return 'mouse2';
        return '';
    }

    function createVoiceTab(deps = {}) {
        const container = deps.container || null;
        const send = typeof deps.send === 'function' ? deps.send : () => {};

        let state = cloneDefaultState();
        let tabVisible = false;
        let domReady = false;
        let els = {};
        let lastDevicesKey = '';
        let lastSlotsKey = '';
        let capturingPtt = false;
        let cleanupCaptureListeners = null;

        function cloneDefaultState() {
            return {
                ...DEFAULT_STATE,
                mic: { ...DEFAULT_STATE.mic, devices: [] },
                slots: [],
                voiceSpells: [],
                calibration: { ...DEFAULT_STATE.calibration, bySpeechId: {} },
            };
        }

        function el(tag, className, text) {
            const node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined && text !== null) node.textContent = String(text);
            return node;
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

        function formatTransmitMode(mode) {
            if (mode === 'pushToTalk') return 'Apertar para falar';
            if (mode === 'voiceActivity') return 'Ativação por voz';
            return 'Sintonia direta';
        }

        function formatFallbackMessage(mic) {
            const custom = typeof mic?.deviceFallbackMessage === 'string' ? mic.deviceFallbackMessage.trim() : '';
            if (custom) return custom;
            const active = mic?.deviceLabel || mic?.device || 'Padrão do sistema';
            return `Microfone salvo não encontrado; usando "${active}".`;
        }

        function calibrationLabel(slot) {
            if (slot?.calibrationLabel) return String(slot.calibrationLabel);
            const target = Math.max(1, Number(slot?.calibrationTarget) || 3);
            const hits = Math.max(0, Math.min(target, Math.trunc(Number(slot?.calibrationHits) || 0)));
            if (hits <= 0) return 'Não calibrado';
            if (hits >= target) return 'Calibrado';
            return `${hits}/${target}`;
        }

        function calibrationClass(label, calibrated) {
            if (calibrated || label === 'Calibrado') return 'is-done';
            if (label && label.includes('/')) return 'is-mid';
            return 'is-none';
        }

        function stopPttCapture() {
            const wasCapturing = capturingPtt;
            capturingPtt = false;
            if (typeof cleanupCaptureListeners === 'function') {
                cleanupCaptureListeners();
                cleanupCaptureListeners = null;
            }
            if (wasCapturing) send('voice:ptt:capturing', { active: false });
            if (els.pttBtn) {
                els.pttBtn.textContent = 'Alterar';
                els.pttBtn.classList.remove('is-capturing');
            }
            if (els.pttHint) {
                const pttLbl = state.mic?.pttLabel || formatPttLabel(state.mic?.pttKey);
                els.pttHint.textContent = `Segure ${pttLbl} com a varinha sacada para conjurar.`;
            }
        }

        function startPttCapture() {
            if (capturingPtt) {
                stopPttCapture();
                return;
            }
            capturingPtt = true;
            send('voice:ptt:clearError', {});
            send('voice:ptt:capturing', { active: true });
            if (els.pttBtn) {
                els.pttBtn.textContent = 'Cancelar';
                els.pttBtn.classList.add('is-capturing');
            }
            if (els.pttHint) {
                els.pttHint.textContent = 'Pressione uma tecla ou botão lateral do mouse… (Esc cancela)';
            }

            if (typeof document === 'undefined' || !document.addEventListener) return;
            const onKeyDown = (ev) => {
                if (!capturingPtt) return;
                ev.preventDefault?.();
                ev.stopPropagation?.();
                const captured = keyFromKeyboardEvent(ev);
                if (captured === 'escape') {
                    stopPttCapture();
                    return;
                }
                if (captured) {
                    stopPttCapture();
                    send('voice:ptt:set', { pttKey: captured });
                }
            };
            const onMouseDown = (ev) => {
                if (!capturingPtt) return;
                // Ignora clique no próprio botão Cancelar
                if (ev.target === els.pttBtn) return;
                ev.preventDefault?.();
                ev.stopPropagation?.();
                const captured = keyFromMouseEvent(ev);
                if (captured) {
                    stopPttCapture();
                    send('voice:ptt:set', { pttKey: captured });
                }
            };
            const onContextMenu = (ev) => {
                if (!capturingPtt) return;
                ev.preventDefault?.();
                ev.stopPropagation?.();
            };
            document.addEventListener('keydown', onKeyDown, true);
            document.addEventListener('mousedown', onMouseDown, true);
            document.addEventListener('contextmenu', onContextMenu, true);
            cleanupCaptureListeners = () => {
                document.removeEventListener('keydown', onKeyDown, true);
                document.removeEventListener('mousedown', onMouseDown, true);
                document.removeEventListener('contextmenu', onContextMenu, true);
            };
        }

        function ensureDom() {
            if (!container || domReady) return;
            domReady = true;

            const banner = el('div', 'vt-bridge-banner hidden', '');
            els.banner = banner;

            const fallbackBanner = el('div', 'vt-fallback-banner hidden', '');
            fallbackBanner.setAttribute('role', 'alert');
            els.fallbackBanner = fallbackBanner;

            const pttErrorBanner = el('div', 'vt-conflict-banner hidden', '');
            pttErrorBanner.setAttribute('role', 'alert');
            els.pttErrorBanner = pttErrorBanner;

            // Fluxo guiado 1 -> 2 -> 3
            const stepsBar = el('nav', 'vt-steps-bar');
            stepsBar.setAttribute('aria-label', 'Passos da sintonia vocal');
            const makeStep = (num, title) => {
                const item = el('div', 'vt-step-item');
                const badge = el('span', 'vt-step-num', String(num));
                const meta = el('div', 'vt-step-meta');
                const t = el('strong', 'vt-step-title', title);
                const sub = el('span', 'vt-step-sub', '—');
                meta.append(t, sub);
                item.append(badge, meta);
                stepsBar.appendChild(item);
                return { item, sub };
            };
            els.stepMic = makeStep(1, 'Microfone');
            els.stepPtt = makeStep(2, 'Tecla de Fala');
            els.stepSpells = makeStep(3, 'Calibrar Feitiços');

            // Faixa compacta: Microfone + Tecla PTT
            const controlsRow = el('div', 'vt-controls-grid');

            const micPanel = el('section', 'vt-panel');
            const micHead = el('div', 'vt-panel-head');
            micHead.appendChild(el('h3', 'vt-panel-title', 'Microfone'));
            els.micMode = el('span', 'vt-mono', '—');
            micHead.appendChild(els.micMode);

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
            micRow.append(micSelect, micTestBtn);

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
            els.micActiveLabel = el('span', 'vt-diag-hint', 'Em uso: Padrão do sistema');
            levelFoot.append(els.levelText, els.micActiveLabel);
            els.levelNote = el('span', 'vt-diag-hint vt-level-note', 'Em silêncio — o nível aparece enquanto o microfone transmite.');

            micPanel.append(micHead, micRow, levelTrack, levelFoot, els.levelNote);

            // Card Tecla de Fala (PTT configurável)
            const pttPanel = el('section', 'vt-panel vt-ptt-panel');
            const pttHead = el('div', 'vt-panel-head');
            pttHead.appendChild(el('h3', 'vt-panel-title', 'Tecla de Fala'));
            els.runtimeLabel = el('span', 'vt-mono', 'Sintonia Local');
            pttHead.appendChild(els.runtimeLabel);

            const pttMain = el('div', 'vt-ptt-main');
            els.pttKeycap = el('kbd', 'vt-ptt-keycap', 'V');
            const pttBtn = el('button', 'btn-primary vt-btn', 'Alterar');
            pttBtn.type = 'button';
            pttBtn.addEventListener('click', () => startPttCapture());
            els.pttBtn = pttBtn;
            pttMain.append(els.pttKeycap, pttBtn);

            els.pttHint = el('p', 'vt-diag-hint', 'Segure V com a varinha sacada para conjurar.');
            const gatePills = el('div', 'vt-gate-pills');
            els.pillPtt = el('span', 'vt-gate-pill', 'Solto');
            els.pillWand = el('span', 'vt-gate-pill', 'Varinha guardada');
            els.pillMode = el('span', 'vt-gate-pill', 'Modo Treino');
            gatePills.append(els.pillPtt, els.pillWand, els.pillMode);
            pttPanel.append(pttHead, pttMain, els.pttHint, gatePills);

            controlsRow.append(micPanel, pttPanel);

            // Studio de Feitiços (Chronix-inspired) — lista os 18 feitiços vocais (aprendido = calibrável)
            const slotsPanel = el('section', 'vt-panel vt-studio-panel');
            const slotsHead = el('div', 'vt-panel-head');
            slotsHead.appendChild(el('h3', 'vt-panel-title', 'Feitiços Vocais'));
            const headBtns = el('div', 'vt-head-actions');
            const refreshBtn = el('button', 'btn-secondary vt-btn', 'Atualizar');
            refreshBtn.type = 'button';
            refreshBtn.addEventListener('click', () => send('voice:state:request', {}));
            const resetAllBtn = el('button', 'btn-secondary vt-btn', 'Zerar calibrações');
            resetAllBtn.type = 'button';
            resetAllBtn.addEventListener('click', () => send('voice:calibrate:reset', {}));
            headBtns.append(refreshBtn, resetAllBtn);
            slotsHead.appendChild(headBtns);

            const slotsGrid = el('div', 'vt-slots-grid');
            els.slotsGrid = slotsGrid;

            const verdictRow = el('div', 'vt-verdict-row');
            els.verdictBadge = el('span', 'vt-verdict-badge', 'Pronto');
            els.verdictCopy = el('p', 'vt-verdict-copy', 'Clique em Calibrar em um feitiço aprendido e pronuncie o nome 3 vezes. Calibrar nunca conjura nem gasta mana.');
            verdictRow.append(els.verdictBadge, els.verdictCopy);

            slotsPanel.append(slotsHead, slotsGrid, verdictRow);

            // Privacidade
            const privacy = el('p', 'vt-privacy');
            const privLead = el('strong', '', 'Privacidade: ');
            privacy.append(privLead, 'reconhecimento local no seu computador, nada é gravado. Quem está perto ouve sua voz pelo proximity.');
            els.privacy = privacy;

            container.replaceChildren(banner, fallbackBanner, pttErrorBanner, stepsBar, controlsRow, slotsPanel, privacy);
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

        function getDisplayedSpellList() {
            const voiceList = Array.isArray(state.voiceSpells) ? state.voiceSpells : [];
            if (voiceList.length > 0) {
                return [...voiceList].sort((a, b) => {
                    const al = a?.learned === true ? 1 : 0;
                    const bl = b?.learned === true ? 1 : 0;
                    if (al !== bl) return bl - al;
                    const ae = Number.isInteger(Number(a?.slotIndex)) && a.slotIndex !== null ? Number(a.slotIndex) : 99;
                    const be = Number.isInteger(Number(b?.slotIndex)) && b.slotIndex !== null ? Number(b.slotIndex) : 99;
                    if (ae !== be) return ae - be;
                    return String(a?.name || a?.speechId || '').localeCompare(String(b?.name || b?.speechId || ''));
                });
            }
            return Array.isArray(state.slots) ? state.slots.slice(0, 4) : [];
        }

        function renderSlots() {
            if (!els.slotsGrid) return;
            const usingVoiceList = Array.isArray(state.voiceSpells) && state.voiceSpells.length > 0;
            const list = getDisplayedSpellList();
            const count = usingVoiceList ? list.length : 4;
            const activeTarget = state.calibration?.attemptActive ? state.calibration?.activeTarget : null;
            const slotsKey = [
                state.connected ? 1 : 0,
                usingVoiceList ? 'v' : 's',
                activeTarget || '',
                ...Array.from({ length: count }, (_, i) => {
                    const s = list[i] || {};
                    return `${i}:${s.spellId || ''}:${s.speechId || ''}:${s.learned !== false ? 1 : 0}:${s.equipped ? 1 : 0}:${s.slotIndex ?? '-'}:${s.nativeCastable !== false ? 1 : 0}:${s.calibrationHits || 0}:${s.calibrationTarget || 3}:${s.calibrated ? 1 : 0}`;
                }),
            ].join('|');
            if (slotsKey === lastSlotsKey) return;
            lastSlotsKey = slotsKey;
            const cards = [];

            for (let i = 0; i < count; i++) {
                const slot = list[i] || { slotIndex: usingVoiceList ? null : i, spellId: null };
                const label = calibrationLabel(slot);
                const target = Math.max(1, Number(slot.calibrationTarget) || 3);
                const hits = Math.max(0, Math.min(target, Math.trunc(Number(slot.calibrationHits) || 0)));
                const hasSpell = Boolean(slot.spellId);
                const isEquippable = slot.nativeCastable !== false;
                const isLearned = hasSpell && slot.learned !== false;
                const supported = hasSpell && isEquippable && Boolean(slot.speechId) && isLearned;
                const isLockedUnlearned = hasSpell && isEquippable && Boolean(slot.speechId) && !isLearned;
                const isCalibratingThis = Boolean(supported && activeTarget && slot.speechId && activeTarget === slot.speechId);
                const hasSlotIdx = slot.slotIndex !== null && slot.slotIndex !== undefined && Number.isInteger(Number(slot.slotIndex)) && Number(slot.slotIndex) >= 0;
                const isEquipped = usingVoiceList ? Boolean(slot.equipped && hasSlotIdx) : hasSlotIdx;
                const iconUrl = resolveSpellIcon(slot);

                const card = el(
                    'article',
                    `vt-slot-card${supported ? ' is-supported' : ''}${isLockedUnlearned ? ' is-locked' : ''}${supported && slot.calibrated ? ' is-calibrated' : ''}${isCalibratingThis ? ' is-active is-listening' : ''}${!hasSpell ? ' is-empty' : ''}`
                );

                // Medalhão com ícone oficial do jogo
                const hero = el('div', 'vt-card-hero');
                const ring = el('div', `vt-spell-ring${supported && slot.calibrated ? ' is-done' : ''}${isCalibratingThis ? ' is-listening' : ''}${isLockedUnlearned ? ' is-locked' : ''}`);
                if (hasSpell && iconUrl) {
                    const img = document.createElement('img');
                    img.className = 'vt-spell-icon';
                    img.src = iconUrl;
                    img.alt = String(slot.name || slot.spellId);
                    img.addEventListener?.('error', () => {
                        img.classList.add('hidden');
                        ring.textContent = String(slot.name || slot.spellId).slice(0, 1).toUpperCase();
                    });
                    ring.appendChild(img);
                } else {
                    ring.textContent = hasSpell ? String(slot.name || slot.spellId).slice(0, 1).toUpperCase() : String(i + 1);
                }

                const info = el('div', 'vt-card-info');
                const top = el('div', 'vt-slot-top');
                let idxLabel = `Espaço ${i + 1}`;
                if (usingVoiceList) {
                    idxLabel = isEquipped ? `Espaço ${Number(slot.slotIndex) + 1}` : (isLearned ? 'Grimório' : 'Bloqueado');
                }
                top.appendChild(el('span', `vt-slot-idx${isLockedUnlearned ? ' is-locked' : ''}`, idxLabel));
                if (supported) {
                    const pillTxt = isCalibratingThis ? 'Ouvindo…' : label;
                    const pillCls = isCalibratingThis ? 'is-listening' : calibrationClass(label, slot.calibrated);
                    top.appendChild(el('span', `vt-cal-pill ${pillCls}`, pillTxt));
                } else if (isLockedUnlearned) {
                    top.appendChild(el('span', 'vt-cal-pill is-locked', 'Ainda não aprendido'));
                }
                info.appendChild(top);
                info.appendChild(el('div', 'vt-slot-name', hasSpell ? (slot.name || slot.spellId) : 'Vazio'));

                let phraseText = 'Equipe um feitiço no Grimório';
                if (hasSpell && !isEquippable) phraseText = 'Usado de forma convencional';
                else if (hasSpell && !isLearned) {
                    phraseText = hits > 0
                        ? `Ainda não aprendido (calibração preservada: ${hits}/${target})`
                        : 'Ainda não aprendido';
                } else if (supported) {
                    const hint = resolvePhoneticHint(slot);
                    if (hint) {
                        phraseText = `Pronúncia: ${hint}`;
                    } else {
                        const phrases = Array.isArray(slot.spokenPhrases) && slot.spokenPhrases.length
                            ? slot.spokenPhrases.map((p) => `"${p}"`).join(' / ')
                            : `"${slot.speechId}"`;
                        phraseText = `Diga: ${phrases}`;
                    }
                } else if (hasSpell) phraseText = 'Sem encantamento de voz';
                info.appendChild(el('div', `vt-slot-phrase${supported && resolvePhoneticHint(slot) ? ' is-phonetic' : ''}`, phraseText));

                hero.append(ring, info);
                card.appendChild(hero);

                if (supported) {
                    const steps = el('div', 'vt-cal-steps');
                    for (let s = 1; s <= target; s++) {
                        steps.appendChild(el('span', `vt-step-bar${hits >= s ? ' is-hit' : ''}${isCalibratingThis && s === hits + 1 ? ' is-pulse' : ''}`));
                    }
                    card.appendChild(steps);

                    const actions = el('div', 'vt-slot-actions');
                    if (isCalibratingThis) {
                        const missBtn = el('button', 'btn-secondary vt-btn', 'Registrar falha');
                        missBtn.type = 'button';
                        missBtn.setAttribute('aria-label', 'Registrar falha na tentativa atual');
                        missBtn.title = 'Marca esta tentativa como não ouvida';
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
                            slot.calibrated ? 'Testar novamente' : `Calibrar (${hits}/${target})`
                        );
                        calBtn.type = 'button';
                        calBtn.disabled = !state.connected;
                        calBtn.addEventListener('click', () => {
                            state.calibration = {
                                ...state.calibration,
                                attemptActive: true,
                                activeTarget: slot.speechId,
                                state: 'listening',
                            };
                            state.practiceActive = true;
                            state.practiceTargetSpeechId = slot.speechId;
                            lastSlotsKey = '';
                            render();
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

        function render() {
            ensureDom();
            if (!container || !domReady) return;

            if (!state.connected) {
                els.banner.textContent = 'Módulo de voz ainda não respondeu. Nenhum controle foi travado.';
                els.banner.classList.remove('hidden');
            } else if (!state.speechAvailable) {
                els.banner.textContent = state.unavailableReason || 'Sintonia vocal em repouso neste ambiente.';
                els.banner.classList.remove('hidden');
            } else {
                els.banner.classList.add('hidden');
            }

            if (state.mic?.deviceFallback === true) {
                els.fallbackBanner.textContent = formatFallbackMessage(state.mic);
                els.fallbackBanner.classList.remove('hidden');
            } else {
                els.fallbackBanner.textContent = '';
                els.fallbackBanner.classList.add('hidden');
            }

            if (state.mic?.pttError) {
                els.pttErrorBanner.textContent = String(state.mic.pttError);
                els.pttErrorBanner.classList.remove('hidden');
            } else {
                els.pttErrorBanner.textContent = '';
                els.pttErrorBanner.classList.add('hidden');
            }

            const pttLabel = state.mic?.pttLabel || formatPttLabel(state.mic?.pttKey);
            const displayList = getDisplayedSpellList();
            const supportedSlots = displayList.filter((s) => s && s.spellId && s.speechId && s.learned !== false && s.nativeCastable !== false);
            const calibratedCount = supportedSlots.filter((s) => s.calibrated).length;

            // Passos 1 -> 2 -> 3
            const micReady = Boolean(state.speechAvailable);
            els.stepMic.item.className = `vt-step-item${micReady ? ' is-done' : ''}`;
            els.stepMic.sub.textContent = micReady ? (state.mic?.deviceFallback ? 'Alternativo' : 'Pronto') : 'Indisponível';

            els.stepPtt.item.className = `vt-step-item${state.pttHeld ? ' is-active' : ' is-done'}`;
            els.stepPtt.sub.textContent = `Tecla: ${pttLabel}`;

            const allCal = supportedSlots.length > 0 && calibratedCount === supportedSlots.length;
            els.stepSpells.item.className = `vt-step-item${allCal ? ' is-done' : (state.calibration?.attemptActive ? ' is-active' : '')}`;
            els.stepSpells.sub.textContent = supportedSlots.length ? `${calibratedCount}/${supportedSlots.length} calibrados` : 'Sem feitiços';

            // Runtime label dinâmico (zero versão hardcoded!)
            const rv = typeof state.runtimeVersion === 'string' ? state.runtimeVersion.trim() : '';
            els.runtimeLabel.textContent = rv ? `ArcaneMP ${rv}` : 'Sintonia Local';

            // Microfone
            syncMicSelect();
            els.micMode.textContent = `${formatTransmitMode(state.mic?.transmitMode)} · ${state.mic?.talking ? 'captando' : 'em silêncio'}`;
            const activeLabel = state.mic?.deviceLabel || state.mic?.device || 'Padrão do sistema';
            els.micActiveLabel.textContent = `Em uso: ${activeLabel}`;

            const pct = computeMicPercent(state.mic);
            els.levelFill.style.width = `${pct}%`;
            els.levelTrack.setAttribute('aria-valuenow', String(pct));
            els.levelText.textContent = `Nível: ${pct}%`;
            els.levelNote.textContent = state.mic?.lastError
                ? `Erro: ${state.mic.lastError}`
                : (state.mic?.levelNote || 'Em silêncio — o nível aparece enquanto o microfone transmite.');

            const testActive = Boolean(state.mic?.testActive);
            els.micTestBtn.textContent = testActive ? 'Parar teste' : 'Testar nível';
            els.micTestBtn.classList.toggle('is-active', testActive);
            els.micTestBtn.disabled = !state.connected;

            // PTT card
            els.pttKeycap.textContent = pttLabel;
            if (!capturingPtt) {
                els.pttHint.textContent = `Segure ${pttLabel} com a varinha sacada para conjurar.`;
            }
            els.pillPtt.textContent = state.pttHeld ? `${pttLabel} segurado` : `${pttLabel} solto`;
            els.pillPtt.className = `vt-gate-pill${state.pttHeld ? ' is-on' : ''}`;
            els.pillWand.textContent = state.wandEquipped ? 'Varinha sacada' : 'Varinha guardada';
            els.pillWand.className = `vt-gate-pill${state.wandEquipped ? ' is-on' : ''}`;
            const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
            els.pillMode.textContent = isCast ? 'Conjuração Ativa' : 'Modo Treino';
            els.pillMode.className = `vt-gate-pill${isCast ? ' is-on' : ' is-warn'}`;

            // Cards
            renderSlots();

            // Veredito
            const calState = String(state.calibration?.state || '');
            const isListeningAttempt = Boolean(state.calibration?.attemptActive || state.practiceActive || calState === 'listening');
            const lastVerdict = state.calibration?.lastVerdict || null;
            if (isListeningAttempt) {
                els.verdictBadge.textContent = 'Ouvindo…';
                els.verdictBadge.className = 'vt-verdict-badge is-listening';
                els.verdictCopy.textContent = 'Pronuncie o encantamento agora com clareza. Calibrar nunca conjura nem consome mana.';
            } else if (calState === 'not_heard') {
                els.verdictBadge.textContent = 'Não foi ouvido';
                els.verdictBadge.className = 'vt-verdict-badge is-no';
                els.verdictCopy.textContent = 'Tente falar mais perto do microfone ou clique em Testar nível.';
            } else if (calState === 'error') {
                els.verdictBadge.textContent = 'Erro na leitura';
                els.verdictBadge.className = 'vt-verdict-badge is-no';
            } else if (lastVerdict) {
                els.verdictBadge.textContent = lastVerdict.recognized ? 'Reconhecido' : 'Não reconhecido';
                els.verdictBadge.className = `vt-verdict-badge ${lastVerdict.recognized ? 'is-ok' : 'is-no'}`;
                els.verdictCopy.textContent = lastVerdict.recognized
                    ? 'Encantamento confirmado com sucesso!'
                    : 'Não correspondeu ao feitiço esperado. Tente novamente.';
            } else {
                els.verdictBadge.textContent = 'Pronto';
                els.verdictBadge.className = 'vt-verdict-badge';
                els.verdictCopy.textContent = 'Clique em Calibrar em um feitiço aprendido e pronuncie o nome 3 vezes. Calibrar nunca conjura nem gasta mana.';
            }
        }

        function setState(incoming) {
            if (!incoming || typeof incoming !== 'object') return;
            const prevMic = incoming.mic || {};
            const normalizedTalking = prevMic.talking === true;
            state = {
                ...cloneDefaultState(),
                ...incoming,
                connected: true,
                mic: {
                    ...DEFAULT_STATE.mic,
                    ...prevMic,
                    talking: normalizedTalking,
                    level: normalizedTalking ? (Number(prevMic.level) || 0) : 0,
                    devices: Array.isArray(prevMic.devices) ? prevMic.devices : [],
                },
                slots: Array.isArray(incoming.slots) ? incoming.slots.slice(0, 4) : [],
                voiceSpells: Array.isArray(incoming.voiceSpells) ? incoming.voiceSpells : [],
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
            if (!next) {
                stopPttCapture();
                state.mic.talking = false;
                state.mic.level = 0;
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
            stopPttCapture();
            state.mic.talking = false;
            state.mic.level = 0;
            resetMicMeter();
            if (tabVisible || state.calibration?.attemptActive || state.mic?.testActive) {
                tabVisible = false;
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
