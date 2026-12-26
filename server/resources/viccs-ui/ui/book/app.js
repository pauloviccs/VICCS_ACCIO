'use strict';

const overlay = document.getElementById('book-overlay');
const crestEl = document.getElementById('house-crest');
const charNameEl = document.getElementById('char-name');
const charSubEl = document.getElementById('char-subtitle');
const navEl = document.getElementById('book-nav');
const menuToggleBtn = document.getElementById('btn-book-menu-toggle');
const menuPrevBtn = document.getElementById('btn-book-prev');
const menuNextBtn = document.getElementById('btn-book-next');
const menuCurrentLabelEl = document.getElementById('book-menu-current-label');
const menuCurrentBadgeEl = document.getElementById('book-menu-current-badge');
const menuCountEl = document.getElementById('book-menu-count');
const menuDrawerEl = document.getElementById('book-menu-drawer');
const menuBackdropEl = document.getElementById('book-menu-backdrop');
const eyebrowEl = document.getElementById('page-eyebrow');
const titleEl = document.getElementById('page-title');
const badgeEl = document.getElementById('page-badge');
const statusEl = document.getElementById('page-status');
const missingEl = document.getElementById('page-missing');
const hubViewEl = document.getElementById('hub-grid-view');
const diamondGridEl = document.getElementById('diamond-grid');
const detailViewEl = document.getElementById('detail-page-view');
const clausesEl = document.getElementById('page-clauses');
const statsEl = document.getElementById('page-stats');
const hudLayoutsEl = document.getElementById('page-hud-layouts');
const standingsEl = document.getElementById('page-standings');
const tagsEl = document.getElementById('page-tags');
const actionsEl = document.getElementById('page-actions');
const feedbackEl = document.getElementById('book-feedback');
const summaryBadgeEl = document.getElementById('summary-house-badge');
const summaryPillEl = document.getElementById('summary-status-pill');
const summaryKvEl = document.getElementById('summary-kv-grid');
const avatarHostEl = document.getElementById('book-avatar-host');
const bookLayoutEl = typeof document.querySelector === 'function' ? document.querySelector('.book-layout') : null;
const voiceTabViewEl = document.getElementById('voice-tab-view');

let currentData = null;
let activePageId = 'hub';
let isOpen = false;
let menuDrawerOpen = false;
let feedbackTimer = null;
let avatarController = null;
let voiceTabController = null;

function getVoiceTabController() {
    if (!voiceTabController && window.ViccsVoiceTab?.mount && voiceTabViewEl) {
        voiceTabController = window.ViccsVoiceTab.mount(voiceTabViewEl, { send });
    }
    return voiceTabController;
}

if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    for (const frame of document.querySelectorAll('[data-frame]')) {
        window.ViccsOrnaments?.injectFrameCorners?.(frame);
    }
}

function send(event, payload = {}) {
    try {
        if (typeof callEvent === 'function') {
            callEvent(event, JSON.stringify(payload));
        }
    } catch (_) {}
}

function getAvatarController() {
    if (!avatarController && window.ViccsAvatarHole?.attach && avatarHostEl) {
        avatarController = window.ViccsAvatarHole.attach(avatarHostEl, {
            owner: 'book',
            framing: 'full',
            allowFramingToggle: true,
            allowStageOverflow: true,
            holeInset: { top: 34, right: 16, bottom: 44, left: 16 },
            yaw: -14,
            surround: '#0A0808',
            backdrop: { match: false, color: '#0A0808' },
            readyTimeoutMs: 5000,
            boundsRetryMs: 450,
            stateLogThrottleMs: 1500,
            settleMs: 120,
            hintText: 'Arraste ou A / D para girar',
        });
    }
    return avatarController;
}

function applyHouseTheme(house) {
    const src = window.ViccsOrnaments?.houseEmblemUrl
        ? window.ViccsOrnaments.houseEmblemUrl(house)
        : `fw://resources/viccs-ui/ui/assets/emblemas/${String(house || 'gryffindor').toLowerCase()}.png`;
    if (crestEl) crestEl.src = src;
    avatarController?.updateFallbackHouse?.(house);
}

function setFeedback(message) {
    if (!feedbackEl) return;
    if (!message) {
        feedbackEl.classList.add('hidden');
        feedbackEl.textContent = '';
        return;
    }
    feedbackEl.textContent = String(message);
    feedbackEl.classList.remove('hidden');
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
        feedbackTimer = null;
        feedbackEl.classList.add('hidden');
    }, 5000);
}

function createStatCard(stat) {
    const card = document.createElement('div');
    card.className = 'stat-card';
    if (stat.highlight === 'warn') card.classList.add('is-warn');
    if (stat.highlight === 'ok') card.classList.add('is-ok');

    const lbl = document.createElement('span');
    lbl.textContent = String(stat.label || '');
    const val = document.createElement('strong');
    val.textContent = String(stat.value ?? '-');

    card.append(lbl, val);
    return card;
}

function renderIdentitySummary(data) {
    if (!summaryKvEl) return;
    const ch = data.character || {};
    const onb = data.onboarding || {};
    const robes = data.robes || {};
    const summary = data.summary || {};

    if (summaryBadgeEl) summaryBadgeEl.textContent = ch.houseLabel || 'Hogwarts';
    if (summaryPillEl) {
        summaryPillEl.textContent = robes.needsReapply
            ? 'Vestes Pendentes'
            : (onb.needsLink ? 'Vínculo Pendente' : 'Sincronizado');
    }

    const kvItems = [
        { label: 'Ano Letivo', value: ch.academicYearLabel || '1º Ano' },
        { label: 'Dormitório', value: summary.dormitory || ch.dormitory || 'Comunal' },
        { label: 'Galeões', value: summary.galleons !== null && summary.galleons !== undefined ? String(summary.galleons) : '—' },
        { label: 'Mochila', value: summary.inventoryLabel || '—' },
    ];

    const nodes = kvItems.map((item) => {
        const box = document.createElement('div');
        box.className = 'summary-kv';
        const s = document.createElement('span');
        s.textContent = item.label;
        const v = document.createElement('strong');
        v.textContent = item.value;
        box.append(s, v);
        return box;
    });
    summaryKvEl.replaceChildren(...nodes);
}

function triggerPageAction(actionItem) {
    if (!actionItem) return;
    if (actionItem.openTab) {
        activePageId = actionItem.openTab;
        renderNav();
        renderActivePage();
        return;
    }
    if (actionItem.serviceTarget) {
        send('action', {
            action: 'open-service',
            serviceTarget: actionItem.serviceTarget,
            payload: actionItem.payload || {},
        });
        return;
    }
    if (actionItem.providerId) {
        send('action', {
            action: 'provider-action',
            providerId: actionItem.providerId,
            actionId: actionItem.id,
        });
    }
}

function buildHubCards(data) {
    const pages = Array.isArray(data?.pages) ? data.pages : [];
    const onb = data?.onboarding || {};
    const robes = data?.robes || {};
    const summary = data?.summary || {};
    const cards = [];

    cards.push({
        emblem: 'I',
        title: 'Inventário & Equipamento',
        desc: 'Grade tática, compartimento Seguro e vestes no bruxo 3D.',
        badge: summary.inventoryLabel || 'Abrir Baú',
        serviceTarget: 'inventory',
    });

    cards.push({
        emblem: 'II',
        title: 'Ficha 3D & Varinha',
        desc: 'Dados ministeriais, biografia e escolha de madeira/estilo.',
        badge: summary.wandWood || (onb.hasCharacter ? 'Identidade' : 'Pendente'),
        serviceTarget: 'sheet',
    });

    const charPage = pages.find((p) => p.id === 'character');
    if (charPage) {
        cards.push({
            emblem: 'III',
            title: 'Casa & Dormitório',
            desc: charPage.statusText || 'Detalhes acadêmicos, vestes escolares e pontos.',
            badge: data?.character?.houseLabel || 'Casa',
            openTab: 'character',
        });
    }

    const secondaryTab = pages.find((p) => ['grimoire', 'classes', 'spells', 'wand'].includes(p.id));
    if (secondaryTab) {
        cards.push({
            emblem: 'IV',
            title: secondaryTab.title,
            desc: secondaryTab.statusText || 'Consultar registros, cofres e repertório arcano.',
            badge: secondaryTab.badge || 'Registros',
            openTab: secondaryTab.id,
        });
    }

    if (!onb.hasCompletedSorting && onb.hasCharacter) {
        cards.push({
            emblem: '★',
            title: 'Chapéu Seletor',
            desc: 'Retome a cerimônia de seleção da sua Casa em Hogwarts.',
            badge: 'Prioritário',
            highlight: true,
            serviceTarget: 'sorting',
        });
    } else if (robes.canReapply) {
        cards.push({
            emblem: 'V',
            title: 'Vestes Escolares',
            desc: robes.needsReapply ? 'Sincronizar uniforme oficial da Casa no bruxo.' : 'Reaplicar vestes escolares padrão da Casa.',
            badge: robes.needsReapply ? 'Sincronizar' : 'Em dia',
            highlight: Boolean(robes.needsReapply),
            serviceTarget: 'reapply-robes',
        });
    }

    cards.push({
        emblem: 'VI',
        title: 'Expressões & Emotes',
        desc: 'Posturas, gestos sociais e atalhos rápidos de roleplay.',
        badge: 'Roda 8 Slots',
        serviceTarget: 'emotes',
    });

    for (const extra of pages) {
        if (['character', 'wand', 'classes', 'spells', 'grimoire', 'system'].includes(extra.id)) continue;
        cards.push({
            emblem: '✦',
            title: extra.title,
            desc: extra.statusText || 'Módulo estendido do servidor.',
            badge: extra.badge || 'Abrir',
            openTab: extra.id,
        });
    }

    return cards.slice(0, 6);
}

function getAllTabs() {
    const serverPages = Array.isArray(currentData?.pages) ? currentData.pages : [];
    const tabs = [
        { id: 'hub', title: 'Índice', badge: '' },
        ...serverPages,
    ];
    if (window.ViccsVoiceTab && !tabs.some((p) => p.id === 'voice')) {
        tabs.push({
            id: 'voice',
            title: 'Voz',
            eyebrow: 'Configurações de Voz',
            badge: 'Local',
            statusText: 'Microfone, sintonia e calibração local dos 4 espaços de feitiço.',
        });
    }
    return tabs;
}

function formatNavTabTitle(tab) {
    const map = {
        character: 'Personagem',
        classes: 'Aulas',
        grimoire: 'Grimório',
        admin: 'Equipe',
        system: 'Sistema',
    };
    return map[tab?.id] || tab?.title || '';
}

function formatNavTabBadge(tab) {
    const raw = String(tab?.badge || '').trim();
    if (!raw || tab?.id === 'system' || tab?.id === 'admin') return '';
    return raw
        .replace(/\s*feitiço\(s\)/i, '')
        .replace(/\s*registro\(s\)/i, '')
        .replace(/^nível\s*/i, 'Nv ');
}

function setBookMenuOpen(nextOpen) {
    menuDrawerOpen = Boolean(nextOpen);
    menuDrawerEl?.classList?.toggle?.('hidden', !menuDrawerOpen);
    menuBackdropEl?.classList?.toggle?.('hidden', !menuDrawerOpen);
    menuToggleBtn?.setAttribute?.('aria-expanded', menuDrawerOpen ? 'true' : 'false');
}

function stepActivePage(delta) {
    const tabs = getAllTabs();
    if (!tabs.length) return;
    const idx = Math.max(0, tabs.findIndex((p) => p.id === activePageId));
    activePageId = tabs[(idx + delta + tabs.length) % tabs.length].id;
    renderNav();
    renderActivePage();
}

function renderNav() {
    const tabs = getAllTabs();
    const activeTab = tabs.find((p) => p.id === activePageId) || tabs[0] || { id: 'hub', title: 'Índice' };
    if (menuCurrentLabelEl) {
        menuCurrentLabelEl.textContent = formatNavTabTitle(activeTab) || 'Índice';
    }
    if (menuCurrentBadgeEl) {
        const activeBadge = formatNavTabBadge(activeTab);
        if (activeBadge) {
            menuCurrentBadgeEl.textContent = activeBadge;
            menuCurrentBadgeEl.classList?.remove?.('hidden');
        } else {
            menuCurrentBadgeEl.textContent = '';
            menuCurrentBadgeEl.classList?.add?.('hidden');
        }
    }
    if (menuCountEl) {
        menuCountEl.textContent = `${tabs.length} ${tabs.length === 1 ? 'página' : 'páginas'}`;
    }
    if (!navEl) return;

    const nodes = tabs.map((tab) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `nav-tab ${tab.id === activePageId ? 'is-active' : ''}`.trim();
        btn.setAttribute('data-page-id', tab.id);
        btn.setAttribute('aria-current', tab.id === activePageId ? 'page' : 'false');

        const top = document.createElement('span');
        top.className = 'nav-tab-top';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'nav-tab-title';
        titleSpan.textContent = formatNavTabTitle(tab);
        top.appendChild(titleSpan);

        const compactBadge = formatNavTabBadge(tab);
        if (compactBadge) {
            const b = document.createElement('span');
            b.className = 'nav-tab-badge';
            b.textContent = compactBadge;
            top.appendChild(b);
        }
        btn.appendChild(top);

        const descText = tab.id === 'hub'
            ? 'Atalhos principais e resumo do bruxo'
            : String(tab.statusText || tab.eyebrow || '').trim();
        if (descText) {
            const desc = document.createElement('span');
            desc.className = 'nav-tab-desc';
            desc.textContent = descText;
            btn.appendChild(desc);
        }

        btn.addEventListener('click', () => {
            activePageId = tab.id;
            setBookMenuOpen(false);
            renderNav();
            renderActivePage();
        });
        return btn;
    });
    navEl.replaceChildren(...nodes);
}

function renderActivePage() {
    const pages = Array.isArray(currentData?.pages) ? currentData.pages : [];
    const isVoiceTab = activePageId === 'voice';

    bookLayoutEl?.classList?.toggle?.('is-voice-tab', isVoiceTab);
    voiceTabViewEl?.classList?.toggle?.('hidden', !isVoiceTab);

    if (isVoiceTab) {
        hubViewEl?.classList.add('hidden');
        detailViewEl?.classList.add('hidden');
        missingEl?.classList.add('hidden');
        eyebrowEl.textContent = 'Configurações de Voz';
        titleEl.textContent = 'Sintonia Vocal';
        const voiceSnap = getVoiceTabController()?.getState?.();
        const isVoiceCast = voiceSnap?.mode === 'cast' && voiceSnap?.speechCastEnabled === true;
        badgeEl.textContent = isVoiceCast ? 'Conjuração Ativa' : 'Modo Treino';
        badgeEl.classList.remove('hidden');
        statusEl.textContent = 'Reconhecimento local no seu computador. Calibrar nunca conjura feitiço nem consome mana.';
        avatarController?.hide?.();
        getVoiceTabController()?.setVisible?.(isOpen);
        return;
    }

    voiceTabController?.setVisible?.(false);
    if (isOpen && avatarController) {
        avatarController.open?.({
            house: currentData?.house || currentData?.character?.house || 'gryffindor',
            framing: 'full',
            settleMs: 90,
            subText: 'Projeção viva do seu bruxo',
        });
    }

    if (activePageId === 'hub') {
        eyebrowEl.textContent = 'ÍNDICE ARCANO';
        titleEl.textContent = 'Guia do Bruxo';
        badgeEl.textContent = currentData?.character?.houseLabel || 'Hogwarts';
        badgeEl.classList.remove('hidden');

        const stepText = currentData?.onboarding?.nextStep || 'Escolha um tomo abaixo ou inspecione seu bruxo em tempo real.';
        statusEl.textContent = stepText;

        const firstMissing = pages.find((p) => p.missingRequirement)?.missingRequirement || null;
        if (firstMissing) {
            missingEl.textContent = firstMissing;
            missingEl.classList.remove('hidden');
        } else {
            missingEl.classList.add('hidden');
        }

        const cards = buildHubCards(currentData);
        const cardNodes = cards.map((card) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `hub-card ${card.highlight ? 'is-highlight' : ''}`.trim();

            const diamond = document.createElement('div');
            diamond.className = 'hub-diamond-emblem';
            const inner = document.createElement('span');
            inner.className = 'hub-diamond-inner';
            inner.textContent = card.emblem;
            diamond.appendChild(inner);

            const t = document.createElement('div');
            t.className = 'hub-card-title';
            t.textContent = card.title;

            const d = document.createElement('div');
            d.className = 'hub-card-desc';
            d.textContent = card.desc;

            btn.append(diamond, t, d);
            if (card.badge) {
                const b = document.createElement('span');
                b.className = 'hub-card-badge';
                b.textContent = card.badge;
                btn.appendChild(b);
            }

            btn.addEventListener('click', () => triggerPageAction(card));
            return btn;
        });

        diamondGridEl?.replaceChildren(...cardNodes);
        hubViewEl?.classList.remove('hidden');
        detailViewEl?.classList.add('hidden');
        return;
    }

    const page = pages.find((p) => p.id === activePageId) || pages[0];
    if (!page) return;
    activePageId = page.id;

    hubViewEl?.classList.add('hidden');
    detailViewEl?.classList.remove('hidden');

    eyebrowEl.textContent = String(page.eyebrow || 'Livro do Jogador');
    titleEl.textContent = String(page.title || '');

    if (page.badge) {
        badgeEl.textContent = String(page.badge);
        badgeEl.classList.remove('hidden');
    } else {
        badgeEl.classList.add('hidden');
    }

    statusEl.textContent = String(page.statusText ?? page.body ?? '');

    if (page.missingRequirement) {
        missingEl.textContent = String(page.missingRequirement);
        missingEl.classList.remove('hidden');
    } else {
        missingEl.classList.add('hidden');
    }

    if (clausesEl) {
        const clauses = Array.isArray(page.clauses) ? page.clauses : [];
        if (clauses.length > 0) {
            const cTitle = document.createElement('div');
            cTitle.className = 'clauses-box-title';
            cTitle.textContent = String(page.clausesTitle || 'Diretrizes & Cláusulas Obrigatórias');
            const cList = document.createElement('ul');
            cList.className = 'clauses-list';
            for (const clause of clauses) {
                const li = document.createElement('li');
                li.textContent = String(clause);
                cList.appendChild(li);
            }
            clausesEl.replaceChildren(cTitle, cList);
            clausesEl.classList.remove('hidden');
        } else {
            clausesEl.classList.add('hidden');
            clausesEl.replaceChildren();
        }
    }

    const statItems = Array.isArray(page.stats) ? page.stats : (Array.isArray(page.highlights) ? page.highlights : []);
    statsEl.replaceChildren(...statItems.map(createStatCard));

    if (hudLayoutsEl) {
        const hl = page.hudLayouts;
        if (hl && Number(hl.maxSlots) > 0) {
            const header = document.createElement('div');
            header.className = 'hud-layouts-head';
            const hTitle = document.createElement('div');
            hTitle.className = 'hud-layouts-title';
            hTitle.textContent = 'Interfaces & HUDs Personalizadas (Salvas no Banco)';
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'btn-secondary btn-sm';
            resetBtn.textContent = 'Usar Padrão';
            resetBtn.addEventListener('click', () => {
                send('action', { action: 'hud-slot-reset', slotIndex: 0 });
            });
            header.append(hTitle, resetBtn);

            const list = document.createElement('div');
            list.className = 'hud-slots-list';
            const savedMap = new Map((Array.isArray(hl.slots) ? hl.slots : []).map((s) => [Number(s.slotIndex), s]));
            const maxSlots = Math.max(1, Math.min(8, Number(hl.maxSlots) || 5));

            for (let i = 1; i <= maxSlots; i += 1) {
                const slot = savedMap.get(i) || null;
                const isActive = slot && (Number(hl.activeSlotIndex) === i || slot.isActive);
                const row = document.createElement('div');
                row.className = `hud-slot-row${isActive ? ' is-active' : ''}`;

                const meta = document.createElement('div');
                meta.className = 'hud-slot-meta';
                const num = document.createElement('span');
                num.className = 'hud-slot-num';
                num.textContent = isActive ? `SLOT ${i} · ATIVO` : `SLOT ${i}`;
                meta.appendChild(num);

                const btns = document.createElement('div');
                btns.className = 'hud-slot-btns';

                if (slot) {
                    const input = document.createElement('input');
                    input.type = 'text';
                    input.maxLength = 40;
                    input.className = 'hud-slot-input';
                    input.value = slot.slotName || `Slot ${i}`;
                    input.setAttribute('aria-label', `Nome do Slot ${i}`);
                    meta.appendChild(input);

                    const renameBtn = document.createElement('button');
                    renameBtn.type = 'button';
                    renameBtn.className = 'btn-secondary';
                    renameBtn.textContent = 'Renomear';
                    renameBtn.addEventListener('click', () => {
                        send('action', {
                            action: 'hud-slot-rename',
                            slotIndex: i,
                            slotName: input.value.trim() || `Slot ${i}`,
                        });
                    });

                    const loadBtn = document.createElement('button');
                    loadBtn.type = 'button';
                    loadBtn.className = isActive ? 'btn-secondary' : 'btn-primary';
                    loadBtn.textContent = isActive ? 'Aplicado' : 'Carregar';
                    loadBtn.addEventListener('click', () => {
                        send('action', { action: 'hud-slot-load', slotIndex: i });
                    });

                    btns.append(renameBtn, loadBtn);
                } else {
                    const empty = document.createElement('span');
                    empty.className = 'hud-slot-empty';
                    empty.textContent = 'Slot vazio — configure e salve no Editor Visual';
                    meta.appendChild(empty);
                }

                row.append(meta, btns);
                list.appendChild(row);
            }

            hudLayoutsEl.replaceChildren(header, list);
            hudLayoutsEl.classList.remove('hidden');
        } else {
            hudLayoutsEl.classList.add('hidden');
            hudLayoutsEl.replaceChildren();
        }
    }

    if (Array.isArray(page.standings) && page.standings.length > 0) {
        const heading = document.createElement('div');
        heading.className = 'standings-title';
        heading.textContent = 'Taça das Casas';
        const rows = page.standings.map((row) => {
            const line = document.createElement('div');
            line.className = 'standings-row';
            const left = document.createElement('span');
            left.textContent = String(row.houseName || row.house || '');
            const right = document.createElement('strong');
            right.textContent = `${Number(row.points || 0)} pts`;
            line.append(left, right);
            return line;
        });
        standingsEl.replaceChildren(heading, ...rows);
        standingsEl.classList.remove('hidden');
    } else {
        standingsEl.classList.add('hidden');
        standingsEl.replaceChildren();
    }

    if (Array.isArray(page.tags) && page.tags.length > 0) {
        tagsEl.replaceChildren(
            ...page.tags.map((tag) => {
                const chip = document.createElement('span');
                chip.className = 'spell-tag';
                chip.textContent = String(tag);
                return chip;
            })
        );
        tagsEl.classList.remove('hidden');
    } else {
        tagsEl.classList.add('hidden');
        tagsEl.replaceChildren();
    }

    const rawActions = Array.isArray(page.actions) ? [...page.actions] : [];
    if (page.id === 'system' && !rawActions.some((a) => a.openTab === 'voice')) {
        rawActions.unshift({
            id: 'open-voice-settings',
            label: 'Configurações de Voz',
            kind: 'primary',
            openTab: 'voice',
            hint: 'Microfone, diagnóstico e calibração local dos 4 espaços de feitiço.',
        });
    }

    const actionNodes = rawActions.map((act) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isPrimary = act.kind === 'primary' || act.tone === 'primary';
        btn.className = `${isPrimary ? 'btn-primary' : 'btn-secondary'} btn-action`;
        btn.textContent = String(act.label || 'Abrir');
        if (act.hint) btn.title = String(act.hint);
        btn.addEventListener('click', () => {
            if (act.action && !act.providerId && !act.serviceTarget && !act.openTab) {
                send('action', { action: act.action });
                return;
            }
            triggerPageAction(act);
        });
        return btn;
    });
    actionsEl.replaceChildren(...actionNodes);
}

function renderBook(data, preservePage = true) {
    currentData = data || {};
    applyHouseTheme(currentData.house || 'gryffindor');

    const ch = currentData.character || {};
    charNameEl.textContent = ch.name || 'Bruxo';
    charSubEl.textContent = [ch.houseLabel, ch.academicYearLabel].filter(Boolean).join(' • ') || 'Hogwarts';

    const tabs = getAllTabs();
    const fallbackId = currentData.activePage && currentData.activePage !== 'character'
        ? currentData.activePage
        : 'hub';

    if (!preservePage || !tabs.some((p) => p.id === activePageId)) {
        activePageId = tabs.some((p) => p.id === fallbackId) ? fallbackId : 'hub';
    }

    renderIdentitySummary(currentData);
    renderNav();
    renderActivePage();
}

function openBook(data) {
    isOpen = true;
    setBookMenuOpen(false);
    setFeedback('');
    renderBook(data, false);
    overlay.classList.remove('hidden');
    if (activePageId !== 'voice') {
        getAvatarController()?.open({
            house: data?.house || data?.character?.house || 'gryffindor',
            framing: 'full',
            settleMs: 90,
            subText: 'Projeção viva do seu bruxo',
        });
    }
}

function closeBook(notifyClient = true) {
    if (!isOpen) return;
    isOpen = false;
    setBookMenuOpen(false);
    voiceTabController?.onBookClose?.();
    avatarController?.hide?.();
    overlay.classList.add('hidden');
    if (notifyClient) send('close');
}

menuToggleBtn?.addEventListener?.('click', () => setBookMenuOpen(!menuDrawerOpen));
menuBackdropEl?.addEventListener?.('click', () => setBookMenuOpen(false));
menuPrevBtn?.addEventListener?.('click', () => stepActivePage(-1));
menuNextBtn?.addEventListener?.('click', () => stepActivePage(1));
document.getElementById('btn-book-close')?.addEventListener('click', () => closeBook(true));
document.getElementById('btn-quick-inventory')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'inventory' });
});
document.getElementById('btn-quick-sheet')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'sheet' });
});
document.getElementById('btn-quick-emotes')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'emotes' });
});

window.addEventListener('keydown', (event) => {
    if (!isOpen) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        if (menuDrawerOpen) {
            setBookMenuOpen(false);
            return;
        }
        closeBook(true);
        return;
    }

    const activeTag = String(document.activeElement?.tagName || '').toUpperCase();
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
    }

    const tabs = getAllTabs();
    if (!tabs.length) return;
    const idx = Math.max(0, tabs.findIndex((p) => p.id === activePageId));
    const k = String(event.key || '').toLowerCase();

    if (k === 'q' || k === 'e') {
        event.preventDefault();
        stepActivePage(k === 'e' ? 1 : -1);
        return;
    }

    if (k === 'a' || k === 'd') {
        event.preventDefault();
        avatarController?.rotateBy?.(k === 'a' ? -24 : 24);
        return;
    }

    if (k === 'r') {
        event.preventDefault();
        if (typeof avatarController?.resetYaw === 'function') {
            avatarController.resetYaw();
        } else {
            avatarController?.setYaw?.(-14);
        }
        return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        if (document.activeElement?.closest?.('#book-nav')) {
            event.preventDefault();
            const delta = event.key === 'ArrowRight' ? 1 : -1;
            const next = tabs[(idx + delta + tabs.length) % tabs.length];
            activePageId = next.id;
            renderNav();
            renderActivePage();
            navEl?.querySelector?.(`[data-page-id="${next.id}"]`)?.focus?.();
        }
    }
});

window.addEventListener('viccs:ui:book:open', (ev) => openBook(ev.detail || {}));
window.addEventListener('viccs:ui:book:update', (ev) => {
    if (!isOpen) return;
    renderBook(ev.detail || {}, true);
});
window.addEventListener('viccs:ui:book:feedback', (ev) => {
    if (ev.detail?.message) setFeedback(ev.detail.message);
});
window.addEventListener('viccs:ui:book:voice:state', (ev) => {
    const raw = ev?.detail;
    const payload = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (_) { return null; } })() : raw;
    if (payload) getVoiceTabController()?.setState?.(payload);
});
window.addEventListener('viccs:ui:book:close', () => closeBook(false));
window.addEventListener('viccs:ui:theme', (ev) => applyHouseTheme(ev.detail?.house));

send('ready');
