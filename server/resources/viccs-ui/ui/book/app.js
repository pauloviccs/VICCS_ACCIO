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
const classesBookEl = document.getElementById('page-classes-book');
const lifeskillsBookEl = document.getElementById('page-lifeskills-book');
const collectiblesBookEl = document.getElementById('page-collectibles-book');
const gringottesBookEl = document.getElementById('page-gringottes-book');
const grimoireEl = document.getElementById('page-grimoire');
const reportFormEl = document.getElementById('page-report-form');
const systemSettingsEl = document.getElementById('page-system-settings');
const hudLayoutsEl = document.getElementById('page-hud-layouts');
const standingsEl = document.getElementById('page-standings');
const tagsEl = document.getElementById('page-tags');
const actionsEl = document.getElementById('page-actions');
const feedbackEl = document.getElementById('book-feedback');
const summaryWrapEl = document.getElementById('identity-summary');
const summaryBadgeEl = document.getElementById('summary-house-badge');
const summaryPillEl = document.getElementById('summary-status-pill');
const summaryKvEl = document.getElementById('summary-kv-grid');
const avatarColEl = document.getElementById('book-avatar-col');
const avatarHostEl = document.getElementById('book-avatar-host');
const legendAvatarRotateEl = document.getElementById('legend-avatar-rotate');
const hubProfileColEl = document.getElementById('hub-profile-col');
const hubCrestEl = document.getElementById('hub-crest');
const hubHouseYearEl = document.getElementById('hub-house-year');
const hubCharNameEl = document.getElementById('hub-char-name');
const hubLocationEl = document.getElementById('hub-location');
const hubLevelEl = document.getElementById('hub-level');
const hubXpBarEl = document.getElementById('hub-xp-bar');
const hubXpTextEl = document.getElementById('hub-xp-text');
const hubTalentTextEl = document.getElementById('hub-talent-text');
const hubVitalsGridEl = document.getElementById('hub-vitals-grid');
const hubGalleonsEl = document.getElementById('hub-galleons');
const hubCrystalsRowEl = document.getElementById('hub-crystals-row');
const hubCrystalsEl = document.getElementById('hub-crystals');
const hubVoiceStatusEl = document.getElementById('hub-voice-status');
const hubVoiceTierEl = document.getElementById('hub-voice-tier');
const hubVoicePttEl = document.getElementById('hub-voice-ptt');
const bookLayoutEl = (typeof document.querySelector === 'function' ? document.querySelector('.book-layout') : null)
    || document.getElementById('book-layout');
const voiceTabViewEl = document.getElementById('voice-tab-view');

const AVATAR_PAGE_IDS = new Set(['character']);

const VITAL_META = Object.freeze([
    { key: 'healthPct', label: 'Vida', icon: 'fw://resources/viccs-ui/ui/assets/hud/vital-health.svg', cls: 'is-health' },
    { key: 'hungerPct', label: 'Fome', icon: 'fw://resources/viccs-ui/ui/assets/hud/vital-hunger.svg', cls: 'is-hunger' },
    { key: 'thirstPct', label: 'Sede', icon: 'fw://resources/viccs-ui/ui/assets/hud/vital-thirst.svg', cls: 'is-thirst' },
    { key: 'manaPct', label: 'Mana', icon: 'fw://resources/viccs-ui/ui/assets/hud/vital-mana.svg', cls: 'is-mana' },
]);

let currentData = null;
let currentHubSnapshot = null;
let activePageId = 'hub';
let lastRenderedPageId = null;
let pageTransitionTimer = null;
let isOpen = false;
let menuDrawerOpen = false;
let feedbackTimer = null;
let avatarController = null;
let voiceTabController = null;
let classesBookController = null;
let reportFormState = { category: 'bug', body: '', status: null, busy: false };
let grimoireSelectedSlotIndex = 0;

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
    const raw = String(house || '').trim().toLowerCase();
    const valid = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(raw);
    const theme = valid ? raw : 'gryffindor';
    if (document.documentElement?.setAttribute) {
        document.documentElement.setAttribute('data-house-theme', theme);
    }
    const src = window.ViccsOrnaments?.houseEmblemUrl
        ? window.ViccsOrnaments.houseEmblemUrl(raw)
        : (valid
            ? `fw://resources/viccs-ui/ui/assets/emblemas/${raw}.png`
            : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');
    if (crestEl) crestEl.src = src;
    if (hubCrestEl) hubCrestEl.src = src;
    avatarController?.updateFallbackHouse?.(raw);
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

function formatIntegerPt(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    return Math.trunc(num).toLocaleString('pt-BR');
}

function resolveHubSnapshotForRender() {
    if (currentHubSnapshot && typeof currentHubSnapshot === 'object') return currentHubSnapshot;
    const data = currentData || {};
    if (data.hub && typeof data.hub === 'object') return data.hub;
    const ch = data.character || {};
    const summary = data.summary || {};
    return {
        character: {
            id: ch.id ?? null,
            name: ch.name || 'Bruxo',
            house: data.house || ch.house || 'gryffindor',
            houseLabel: ch.houseLabel || 'Hogwarts',
            academicYearLabel: ch.academicYearLabel || '1º Ano',
            locationLabel: ch.locationLabel || 'Hogwarts',
        },
        progression: { level: 1, xp: 0, xpNext: 100, xpPct: 0, talentPoints: 0 },
        vitals: { healthPct: null, hungerPct: null, thirstPct: null, manaPct: null },
        wallet: {
            galleons: summary.galleons !== undefined ? summary.galleons : null,
            crystals: null,
        },
        voice: { enabled: true, muted: false, tierLabel: 'Voz Normal', rangeMeters: 7, pttLabel: 'V' },
        destinations: [],
    };
}

let lastHubProfileSig = '';
let lastHubDestinationsSig = '';

function renderHubProfile(hub) {
    const ch = hub?.character || {};
    const prog = hub?.progression || {};
    const vitals = hub?.vitals || {};
    const wallet = hub?.wallet || {};
    const voice = hub?.voice || {};
    const sig = JSON.stringify({ ch, prog, vitals, wallet, voice });
    if (sig === lastHubProfileSig) return;
    lastHubProfileSig = sig;

    if (hubHouseYearEl) {
        hubHouseYearEl.textContent = [ch.houseLabel || 'Hogwarts', ch.academicYearLabel || '1º Ano', ch.professionLabel || null].filter(Boolean).join(' • ');
    }
    if (hubCharNameEl) {
        const name = String(ch.name || 'Bruxo');
        hubCharNameEl.textContent = name;
        hubCharNameEl.title = name;
    }
    if (hubLocationEl) {
        const loc = String(ch.locationLabel || 'Hogwarts');
        hubLocationEl.textContent = loc;
        hubLocationEl.title = loc;
    }
    if (hubLevelEl) {
        hubLevelEl.textContent = `Nv ${Math.max(1, Number(prog.level) || 1)}`;
    }
    if (hubXpBarEl) {
        const pct = Math.max(0, Math.min(100, Number(prog.xpPct) || 0));
        hubXpBarEl.style.width = `${pct}%`;
    }
    if (hubXpTextEl) {
        const xp = Math.max(0, Number(prog.xp) || 0);
        const xpNext = Math.max(1, Number(prog.xpNext) || 100);
        const xpDisplay = Number.isFinite(Number(prog.xpIntoLevel)) ? Math.max(0, Number(prog.xpIntoLevel)) : xp;
        hubXpTextEl.textContent = `${xpDisplay} / ${xpNext} XP`;
    }
    if (hubTalentTextEl) {
        const tp = Math.max(0, Number(prog.talentPoints) || 0);
        if (tp > 0) {
            hubTalentTextEl.textContent = `${tp} pt${tp === 1 ? '' : 's'} de talento`;
            hubTalentTextEl.classList.remove('hidden');
        } else {
            hubTalentTextEl.classList.add('hidden');
        }
    }

    if (hubVitalsGridEl) {
        const vitalNodes = VITAL_META.map((meta) => {
            const rawVal = vitals[meta.key];
            const hasVal = rawVal !== null && rawVal !== undefined && Number.isFinite(Number(rawVal));
            const pct = hasVal ? Math.max(0, Math.min(100, Math.round(Number(rawVal)))) : 0;

            const card = document.createElement('div');
            card.className = `hub-vital-card ${meta.cls}`;
            if (hasVal && pct <= 25) card.classList.add('is-critical');

            const top = document.createElement('div');
            top.className = 'hub-vital-top';

            const icon = document.createElement('img');
            icon.className = 'hub-vital-icon';
            icon.src = meta.icon;
            icon.alt = '';
            icon.setAttribute('aria-hidden', 'true');

            const label = document.createElement('span');
            label.className = 'hub-vital-label';
            label.textContent = meta.label;

            const val = document.createElement('strong');
            val.className = 'hub-vital-val';
            val.textContent = hasVal ? `${pct}%` : '—';

            top.append(icon, label, val);

            const track = document.createElement('div');
            track.className = 'hub-bar-track hub-vital-track';
            const fill = document.createElement('div');
            fill.className = `hub-bar-fill ${meta.cls}`;
            fill.style.width = `${hasVal ? pct : 0}%`;
            track.appendChild(fill);

            card.append(top, track);
            return card;
        });
        hubVitalsGridEl.replaceChildren(...vitalNodes);
    }

    if (hubGalleonsEl) {
        hubGalleonsEl.textContent = wallet.galleons !== null && wallet.galleons !== undefined
            ? formatIntegerPt(wallet.galleons)
            : '—';
    }
    if (hubCrystalsRowEl && hubCrystalsEl) {
        if (wallet.crystals !== null && wallet.crystals !== undefined && Number.isFinite(Number(wallet.crystals))) {
            hubCrystalsEl.textContent = formatIntegerPt(wallet.crystals);
            hubCrystalsRowEl.classList.remove('hidden');
        } else {
            hubCrystalsRowEl.classList.add('hidden');
        }
    }

    if (hubVoiceStatusEl) {
        if (voice.enabled === false) {
            hubVoiceStatusEl.textContent = 'Desligado';
            hubVoiceStatusEl.className = 'hub-voice-status is-off';
        } else if (voice.muted) {
            hubVoiceStatusEl.textContent = 'Mutado';
            hubVoiceStatusEl.className = 'hub-voice-status is-muted';
        } else {
            hubVoiceStatusEl.textContent = 'Ligado';
            hubVoiceStatusEl.className = 'hub-voice-status is-on';
        }
    }
    if (hubVoiceTierEl) {
        const rangeTxt = Number.isFinite(Number(voice.rangeMeters)) ? `${voice.rangeMeters} m` : '7 m';
        hubVoiceTierEl.textContent = `${voice.tierLabel || 'Normal'} · ${rangeTxt}`;
    }
    if (hubVoicePttEl) {
        hubVoicePttEl.textContent = String(voice.pttLabel || voice.pttKey || 'V').toUpperCase();
    }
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

function handleDestinationClick(dest) {
    if (!dest || dest.available !== true) return;
    send('hub:openDestination', { destinationId: dest.id });
}

function renderHubDestinations(hub) {
    if (!diamondGridEl) return;
    const list = Array.isArray(hub?.destinations) && hub.destinations.length > 0
        ? hub.destinations
        : buildFallbackDestinations(currentData);
    const sig = JSON.stringify(list);
    if (sig === lastHubDestinationsSig) return;
    lastHubDestinationsSig = sig;

    const nodes = list.map((dest) => {
        const isAvailable = dest.available !== false;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hub-dest-card ${isAvailable ? 'is-available' : 'is-blocked'}`.trim();
        btn.setAttribute('data-destination-id', String(dest.id || ''));
        btn.setAttribute('role', 'gridcell');
        if (!isAvailable) {
            btn.setAttribute('aria-disabled', 'true');
            btn.title = dest.reason ? `${dest.label} — ${dest.reason}` : `${dest.label} — Indisponível`;
        } else if (dest.description) {
            btn.title = `${dest.label} — ${dest.description}`;
        } else {
            btn.title = String(dest.label || '');
        }

        const iconWrap = document.createElement('span');
        iconWrap.className = 'hub-dest-icon-wrap';
        if (dest.icon) {
            const img = document.createElement('img');
            img.className = 'hub-dest-icon';
            img.src = String(dest.icon);
            img.alt = '';
            img.setAttribute('aria-hidden', 'true');
            iconWrap.appendChild(img);
        }

        const copy = document.createElement('span');
        copy.className = 'hub-dest-copy';

        const titleRow = document.createElement('span');
        titleRow.className = 'hub-dest-title-row';

        const title = document.createElement('strong');
        title.className = 'hub-dest-title';
        title.textContent = String(dest.label || dest.id || '');
        titleRow.appendChild(title);

        if (dest.shortcut) {
            const chip = document.createElement('kbd');
            chip.className = 'hub-key-chip hub-dest-key';
            chip.textContent = String(dest.shortcut).toUpperCase();
            titleRow.appendChild(chip);
        }

        copy.appendChild(titleRow);

        const sub = document.createElement('span');
        sub.className = `hub-dest-sub ${isAvailable ? '' : 'is-reason'}`.trim();
        sub.textContent = isAvailable
            ? String(dest.description || '')
            : String(dest.reason || 'em breve');
        copy.appendChild(sub);

        btn.append(iconWrap, copy);

        if (isAvailable && dest.badge !== null && dest.badge !== undefined && dest.badge !== '' && dest.badge !== 0) {
            const b = document.createElement('span');
            b.className = 'hub-dest-badge';
            b.textContent = String(dest.badge);
            btn.appendChild(b);
        }

        btn.addEventListener('click', () => {
            if (!isAvailable) return;
            handleDestinationClick(dest);
        });

        return btn;
    });

    diamondGridEl.replaceChildren(...nodes);
}

function buildFallbackDestinations(data) {
    const base = 'fw://resources/viccs-ui/ui/assets';
    const pages = Array.isArray(data?.pages) ? data.pages : [];
    const list = [
        { id: 'inventory', label: 'Inventário', icon: `${base}/hud/action-bag.svg`, shortcut: 'I', description: 'Baú, grade e equipamentos', available: true },
        { id: 'spells', label: 'Feitiços', icon: `${base}/hud/action-spells.svg`, description: 'Repertório aprendido', available: pages.some((p) => p.id === 'spells'), reason: 'Indisponível no momento' },
        { id: 'emotes', label: 'Animações', icon: `${base}/hl/icons/UI_T_FG_Actions.png`, description: 'Posturas e gestos RP', available: true },
        { id: 'characters', label: 'Trocar de Personagem', icon: `${base}/hl/icons/UI_T_Category_Relationships.png`, description: 'Alternar bruxo', available: true },
        { id: 'classes', label: 'Livro do Aluno', icon: `${base}/hud/action-book.svg`, description: 'Aulas e evolução', available: pages.some((p) => p.id === 'classes'), reason: 'Indisponível no momento' },
        { id: 'lifeskills', label: 'Ofícios & Artesanato', icon: `${base}/hl/lifeskills/UI_T_HerbologyStationClassroom.png`, description: 'Cadeias de coleta, produção e especialização', available: pages.some((p) => p.id === 'lifeskills'), reason: 'Indisponível no momento' },
        { id: 'map', label: 'Mapa', icon: `${base}/hud/action-map.svg`, shortcut: 'M', description: 'Atlas cartográfico 2D', available: true },
        { id: 'voice', label: 'Voz', icon: `${base}/hud/action-voice.svg`, description: 'Microfone, PTT e calibração', available: true },
        { id: 'keybinds', label: 'Atalhos & Câmera', icon: `${base}/hl/icons/UI_T_TUT_AimMode.png`, description: 'Remapear teclas e câmera', available: true },
        { id: 'help', label: 'Ajuda', icon: `${base}/hl/icons/UI_T_Icon_InteractType_InfoHub.png`, description: 'Controles e regras', available: true },
        { id: 'report', label: 'Relatar Problema', icon: `${base}/hl/icons/UI_T_GenericError.png`, description: 'Suporte e denúncia', available: true },
    ];
    return list;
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
        economy: 'Gringottes',
        admin: 'Equipe',
        system: 'Sistema',
        help: 'Ajuda',
        report: 'Relatar',
    };
    return map[tab?.id] || tab?.title || '';
}

function formatNavTabBadge(tab) {
    const raw = String(tab?.badge || '').trim();
    if (!raw || tab?.id === 'system' || tab?.id === 'admin' || tab?.id === 'report' || tab?.id === 'help') return '';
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

function navigateToPage(pageId) {
    const targetId = String(pageId || 'hub').trim();
    const tabs = getAllTabs();
    if (targetId === 'help' && !tabs.some((t) => t.id === 'help')) {
        activePageId = 'hub';
    } else if (targetId === 'report' && !tabs.some((t) => t.id === 'report')) {
        activePageId = 'hub';
    } else if (tabs.some((t) => t.id === targetId)) {
        activePageId = targetId;
    } else {
        activePageId = 'hub';
    }
    setBookMenuOpen(false);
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
            ? 'Perfil, vitais, voz e grade de destinos'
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

function renderReportForm(page) {
    if (!reportFormEl) return;
    const cfg = page?.reportForm;
    if (!cfg) {
        reportFormEl.classList.add('hidden');
        reportFormEl.replaceChildren();
        return;
    }

    const categories = Array.isArray(cfg.categories) && cfg.categories.length
        ? cfg.categories
        : [{ id: 'bug', label: 'Falha técnica / bug' }, { id: 'other', label: 'Outro assunto' }];
    const minLen = Number(cfg.minLength) || 10;
    const maxLen = Number(cfg.maxLength) || 1000;

    const wrap = document.createElement('form');
    wrap.className = 'report-form';
    wrap.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (reportFormState.busy) return;
        const body = String(textarea.value || '').trim();
        const cat = String(select.value || 'bug');
        if (body.length < minLen) {
            reportFormState.status = { ok: false, message: `Descreva o problema com pelo menos ${minLen} caracteres.` };
            renderReportForm(page);
            return;
        }
        reportFormState.category = cat;
        reportFormState.body = body;
        reportFormState.busy = true;
        reportFormState.status = { ok: true, message: 'Enviando relato...' };
        send('hub:reportProblem', { category: cat, body });
        renderReportForm(page);
    });

    const catRow = document.createElement('div');
    catRow.className = 'report-field';
    const catLbl = document.createElement('label');
    catLbl.className = 'report-label';
    catLbl.textContent = 'Categoria';
    const select = document.createElement('select');
    select.className = 'report-select';
    select.setAttribute('aria-label', 'Categoria do problema');
    for (const c of categories) {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = String(c.label);
        if (String(c.id) === String(reportFormState.category)) opt.selected = true;
        select.appendChild(opt);
    }
    select.addEventListener('change', () => { reportFormState.category = select.value; });
    catRow.append(catLbl, select);

    const bodyRow = document.createElement('div');
    bodyRow.className = 'report-field';
    const bodyHead = document.createElement('div');
    bodyHead.className = 'report-label-row';
    const bodyLbl = document.createElement('label');
    bodyLbl.className = 'report-label';
    bodyLbl.textContent = 'Descrição';
    const counter = document.createElement('span');
    counter.className = 'report-counter';
    counter.textContent = `${String(reportFormState.body || '').length} / ${maxLen}`;
    bodyHead.append(bodyLbl, counter);

    const textarea = document.createElement('textarea');
    textarea.className = 'report-textarea';
    textarea.maxLength = maxLen;
    textarea.rows = 5;
    textarea.placeholder = 'Explique o que aconteceu, o que você estava fazendo e se apareceu alguma mensagem.';
    textarea.value = String(reportFormState.body || '');
    textarea.addEventListener('input', () => {
        reportFormState.body = textarea.value;
        counter.textContent = `${textarea.value.length} / ${maxLen}`;
    });
    bodyRow.append(bodyHead, textarea);

    const footer = document.createElement('div');
    footer.className = 'report-actions';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn-secondary btn-action';
    backBtn.textContent = 'Voltar ao Hub';
    backBtn.addEventListener('click', () => navigateToPage('hub'));

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn-primary btn-action';
    submitBtn.disabled = Boolean(reportFormState.busy);
    submitBtn.textContent = reportFormState.busy ? 'Enviando...' : 'Enviar Relato';
    footer.append(backBtn, submitBtn);

    wrap.append(catRow, bodyRow);

    if (reportFormState.status?.message) {
        const msg = document.createElement('div');
        msg.className = `report-status ${reportFormState.status.ok ? 'is-ok' : 'is-error'}`;
        msg.setAttribute('role', 'status');
        msg.textContent = String(reportFormState.status.message);
        wrap.appendChild(msg);
    }

    wrap.appendChild(footer);
    reportFormEl.replaceChildren(wrap);
    reportFormEl.classList.remove('hidden');
    window.ViccsOrnaments?.enhanceSelects?.(wrap);
}

function renderGrimoirePage(page) {
    if (!grimoireEl) return;
    const grimoire = page?.grimoire;
    if (!grimoire || typeof grimoire !== 'object') {
        grimoireEl.classList?.add?.('hidden');
        grimoireEl.replaceChildren();
        return;
    }

    const NON_EQUIPPABLE_BOOK_SPELLS = new Set(['expulso', 'protego', 'stupefy', 'revelio']);
    const NATIVE_SHORTCUT_LABELS = {
        revelio: 'R',
        protego: 'Q',
        stupefy: 'LMB (Segurar Q)',
        expulso: 'Fixo',
    };
    const isSpellEquippable = (spell) => {
        if (!spell) return false;
        if (spell.equippable === false) return false;
        return !NON_EQUIPPABLE_BOOK_SPELLS.has(String(spell.id || '').trim().toLowerCase());
    };

    const slots = Array.isArray(grimoire.slots) ? grimoire.slots.slice(0, 4) : [];
    const learned = Array.isArray(grimoire.learned) ? grimoire.learned : [];
    const equippableLearned = learned.filter((s) => isSpellEquippable(s));
    const fixedNativeLearned = learned.filter((s) => !isSpellEquippable(s));
    const providerId = page.providerId || 'viccs-spells:spells';
    const loadoutRomans = ['I', 'II', 'III', 'IV'];
    const rawLoadoutIdx = Math.trunc(Number(grimoire.activeLoadoutIndex ?? 0));
    const activeLoadoutIdx = Number.isInteger(rawLoadoutIdx) && rawLoadoutIdx >= 0 && rawLoadoutIdx < 4 ? rawLoadoutIdx : 0;
    const activeLoadoutRoman = (typeof grimoire.activeLoadoutRoman === 'string' && grimoire.activeLoadoutRoman.trim())
        ? grimoire.activeLoadoutRoman.trim()
        : (loadoutRomans[activeLoadoutIdx] || 'I');
    const loadoutCount = Math.max(1, Math.min(4, Number(grimoire.loadoutCount) || 4));
    if (grimoireSelectedSlotIndex < 0 || grimoireSelectedSlotIndex >= Math.max(1, slots.length || 4)) {
        grimoireSelectedSlotIndex = 0;
    }

    const assignSpellToSlot = (slotIdx, spellId) => {
        const safeIdx = Math.max(0, Math.min(3, Math.trunc(Number(slotIdx) || 0)));
        send('action', {
            action: 'provider-action',
            providerId,
            actionId: 'assign-slot',
            slotIndex: safeIdx,
            spellId,
        });
    };

    const getQuickTargetSlot = () => {
        const emptyIdx = slots.findIndex((s) => !s || s.empty || !s.spellId);
        return emptyIdx >= 0 ? emptyIdx : grimoireSelectedSlotIndex;
    };

    const slotBySpellId = new Map();
    slots.forEach((s, idx) => {
        if (s && !s.empty && s.spellId) slotBySpellId.set(String(s.spellId).toLowerCase(), idx);
    });

    const wrap = document.createElement('div');
    wrap.className = 'grimoire-content';

    const slotsHead = document.createElement('div');
    slotsHead.className = 'grimoire-head-row';
    const slotsTitle = document.createElement('span');
    slotsTitle.className = 'grimoire-section-title';
    slotsTitle.textContent = `4 Espaços Rápidos — Conjunto ${activeLoadoutRoman} (Teclas 1–4)`;
    const slotsNote = document.createElement('span');
    slotsNote.className = 'grimoire-note';
    slotsNote.textContent = 'Clique no feitiço, use os botões 1–4 ou arraste direto para um espaço • X / U alternam I–IV.';
    slotsHead.append(slotsTitle, slotsNote);

    const loadoutBar = document.createElement('div');
    loadoutBar.className = 'grimoire-loadout-bar';
    loadoutBar.setAttribute('role', 'tablist');
    loadoutBar.setAttribute('aria-label', 'Conjuntos de feitiços');
    loadoutBar.style.display = 'flex';
    loadoutBar.style.gap = '8px';
    loadoutBar.style.flexWrap = 'wrap';
    loadoutBar.style.marginBottom = '10px';
    for (let i = 0; i < loadoutCount; i += 1) {
        const roman = loadoutRomans[i] || String(i + 1);
        const isCurrent = i === activeLoadoutIdx;
        const tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.className = `${isCurrent ? 'btn-primary' : 'btn-secondary'} grimoire-loadout-btn${isCurrent ? ' is-active' : ''}`;
        tabBtn.setAttribute('role', 'tab');
        tabBtn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        tabBtn.setAttribute('data-loadout-index', String(i));
        tabBtn.textContent = `Conjunto ${roman}`;
        tabBtn.addEventListener('click', () => {
            if (i === activeLoadoutIdx) return;
            send('action', {
                action: 'provider-action',
                providerId,
                actionId: 'set-loadout',
                loadoutIndex: i,
            });
        });
        loadoutBar.appendChild(tabBtn);
    }

    let draggedSpellId = null;

    const slotsGrid = document.createElement('div');
    slotsGrid.className = 'grimoire-slots-grid';
    slots.forEach((slot, idx) => {
        const isNative = !slot.empty && slot.spellId && slot.nativeCastable !== false;
        const card = document.createElement('div');
        card.className = `grimoire-slot-card${idx === grimoireSelectedSlotIndex ? ' is-selected' : ''}`;
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-pressed', idx === grimoireSelectedSlotIndex ? 'true' : 'false');
        card.setAttribute('data-slot-drop', String(idx));
        const selectSlot = () => {
            grimoireSelectedSlotIndex = idx;
            renderGrimoirePage(page);
        };
        card.addEventListener('click', selectSlot);
        card.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                selectSlot();
            }
        });
        card.addEventListener('dragover', (ev) => {
            ev.preventDefault?.();
            card.classList?.add?.('is-drop-target');
        });
        card.addEventListener('dragleave', () => {
            card.classList?.remove?.('is-drop-target');
        });
        card.addEventListener('drop', (ev) => {
            ev.preventDefault?.();
            card.classList?.remove?.('is-drop-target');
            const droppedId = ev.dataTransfer?.getData?.('text/plain') || draggedSpellId;
            draggedSpellId = null;
            if (droppedId) {
                grimoireSelectedSlotIndex = idx;
                assignSpellToSlot(idx, droppedId);
            }
        });

        const num = document.createElement('span');
        num.className = 'grimoire-slot-num';
        num.textContent = `Espaço ${slot.slot || idx + 1}`;
        card.appendChild(num);

        if (slot.empty || !slot.spellId) {
            const emptyLbl = document.createElement('span');
            emptyLbl.className = 'grimoire-slot-name grimoire-slot-empty';
            emptyLbl.textContent = 'Solte ou clique em um feitiço';
            card.appendChild(emptyLbl);
        } else {
            const img = document.createElement('img');
            img.className = 'grimoire-slot-icon';
            img.src = slot.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            img.alt = '';
            img.onerror = () => {
                img.onerror = null;
                img.src = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            };
            card.appendChild(img);

            const nameEl = document.createElement('span');
            nameEl.className = 'grimoire-slot-name';
            nameEl.textContent = String(slot.name || slot.spellId);
            card.appendChild(nameEl);

            const modeBadge = document.createElement('span');
            modeBadge.className = `grimoire-mode-badge ${isNative ? 'mode-native' : 'mode-custom'}`;
            modeBadge.textContent = isNative ? 'Nativo' : 'Custom';
            card.appendChild(modeBadge);

            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'grimoire-slot-clear';
            clearBtn.textContent = 'Remover';
            clearBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                send('action', {
                    action: 'provider-action',
                    providerId,
                    actionId: 'clear-slot',
                    slotIndex: idx,
                    spellId: null,
                });
            });
            card.appendChild(clearBtn);
        }
        slotsGrid.appendChild(card);
    });

    const learnedHead = document.createElement('div');
    learnedHead.className = 'grimoire-head-row';
    const learnedTitle = document.createElement('span');
    learnedTitle.className = 'grimoire-section-title';
    learnedTitle.textContent = 'Feitiços Equipáveis';
    const learnedCount = document.createElement('span');
    learnedCount.className = 'grimoire-note';
    learnedCount.textContent = `${equippableLearned.length} equipável(eis) • Clique rápido ou arraste`;
    learnedHead.append(learnedTitle, learnedCount);

    const learnedGrid = document.createElement('div');
    learnedGrid.className = 'grimoire-learned-grid';
    equippableLearned.forEach((spell) => {
        const isNative = spell.nativeCastable !== false;
        const equippedIdx = slotBySpellId.has(String(spell.id || '').toLowerCase())
            ? slotBySpellId.get(String(spell.id || '').toLowerCase())
            : -1;
        const card = document.createElement('div');
        card.className = `grimoire-learned-card is-quick-equip${equippedIdx >= 0 ? ' is-equipped' : ''}`;
        card.draggable = true;
        card.addEventListener('dragstart', (ev) => {
            draggedSpellId = spell.id;
            ev.dataTransfer?.setData?.('text/plain', String(spell.id || ''));
            card.classList?.add?.('is-dragging');
        });
        card.addEventListener('dragend', () => {
            draggedSpellId = null;
            card.classList?.remove?.('is-dragging');
        });
        card.addEventListener('click', (ev) => {
            if (ev.target?.closest?.('button')) return;
            const targetIdx = getQuickTargetSlot();
            grimoireSelectedSlotIndex = targetIdx;
            assignSpellToSlot(targetIdx, spell.id);
        });

        const img = document.createElement('img');
        img.className = 'grimoire-learned-icon';
        img.src = spell.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
        img.alt = '';
        img.onerror = () => {
            img.onerror = null;
            img.src = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
        };
        card.appendChild(img);

        const body = document.createElement('div');
        body.className = 'grimoire-learned-body';

        const titleRow = document.createElement('div');
        titleRow.className = 'grimoire-learned-title';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = String(spell.name || spell.id);
        const badge = document.createElement('span');
        badge.className = `grimoire-mode-badge ${isNative ? 'mode-native' : 'mode-custom'}`;
        badge.textContent = isNative ? 'Nativo' : 'Custom';
        titleRow.append(nameSpan, badge);
        if (equippedIdx >= 0) {
            const eqBadge = document.createElement('span');
            eqBadge.className = 'grimoire-mode-badge mode-equipped';
            eqBadge.textContent = `Slot ${equippedIdx + 1}`;
            titleRow.appendChild(eqBadge);
        }
        body.appendChild(titleRow);

        const meta = document.createElement('div');
        meta.className = 'grimoire-learned-meta';
        const parts = [
            spell.category || 'Arcana',
            `Mana ${spell.manaCost || 0}`,
            ...(Number(spell.manaDrainPerSecond) > 0 ? [`Dreno ${spell.manaDrainPerSecond}/s`] : []),
            `Recarga ${spell.cooldownSeconds || 0}s`,
            ...(Number(spell.damage) > 0 ? [`Dano ${spell.damage}`] : []),
        ];
        meta.textContent = parts.join(' • ');
        body.appendChild(meta);

        if (spell.description) {
            const desc = document.createElement('p');
            desc.className = 'grimoire-learned-desc';
            desc.textContent = String(spell.description);
            body.appendChild(desc);
        }

        const quickBar = document.createElement('div');
        quickBar.className = 'grimoire-quick-slots';
        for (let sIdx = 0; sIdx < 4; sIdx += 1) {
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = `grimoire-quick-pill${equippedIdx === sIdx ? ' is-active' : ''}${sIdx === grimoireSelectedSlotIndex ? ' is-selected' : ''}`;
            pill.textContent = `${sIdx + 1}`;
            pill.title = `Equipar direto no Conjunto ${activeLoadoutRoman} · Espaço ${sIdx + 1}`;
            pill.addEventListener('click', (ev) => {
                ev.stopPropagation();
                grimoireSelectedSlotIndex = sIdx;
                assignSpellToSlot(sIdx, spell.id);
            });
            quickBar.appendChild(pill);
        }
        body.appendChild(quickBar);

        card.appendChild(body);
        learnedGrid.appendChild(card);
    });

    if (equippableLearned.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'grimoire-note';
        empty.textContent = 'Nenhum feitiço equipável aprendido ainda.';
        learnedGrid.appendChild(empty);
    }

    wrap.append(slotsHead, loadoutBar, slotsGrid, learnedHead, learnedGrid);

    if (fixedNativeLearned.length > 0) {
        const nativeHead = document.createElement('div');
        nativeHead.className = 'grimoire-head-row grimoire-native-head';
        const nativeTitle = document.createElement('span');
        nativeTitle.className = 'grimoire-section-title';
        nativeTitle.textContent = 'Feitiços Nativos · Atalhos Fixos';
        const nativeNote = document.createElement('span');
        nativeNote.className = 'grimoire-note';
        nativeNote.textContent = 'Usados pelos atalhos nativos (não ocupam os 4 espaços rápidos).';
        nativeHead.append(nativeTitle, nativeNote);

        const nativeGrid = document.createElement('div');
        nativeGrid.className = 'grimoire-learned-grid grimoire-native-grid';
        fixedNativeLearned.forEach((spell) => {
            const card = document.createElement('div');
            card.className = 'grimoire-learned-card is-native-fixed';
            const img = document.createElement('img');
            img.className = 'grimoire-learned-icon';
            img.src = spell.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            img.alt = '';
            img.onerror = () => {
                img.onerror = null;
                img.src = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            };
            card.appendChild(img);

            const body = document.createElement('div');
            body.className = 'grimoire-learned-body';
            const titleRow = document.createElement('div');
            titleRow.className = 'grimoire-learned-title';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = String(spell.name || spell.id);
            const keyBadge = document.createElement('span');
            keyBadge.className = 'grimoire-keycap-badge';
            const sid = String(spell.id || '').toLowerCase();
            keyBadge.textContent = String(spell.nativeShortcut || NATIVE_SHORTCUT_LABELS[sid] || 'Fixo');
            titleRow.append(nameSpan, keyBadge);
            body.appendChild(titleRow);

            const meta = document.createElement('div');
            meta.className = 'grimoire-learned-meta';
            meta.textContent = `Mana ${spell.manaCost || 0} • Recarga ${spell.cooldownSeconds || 0}s`;
            body.appendChild(meta);

            card.appendChild(body);
            nativeGrid.appendChild(card);
        });
        wrap.append(nativeHead, nativeGrid);
    }

    grimoireEl.replaceChildren(wrap);
    grimoireEl.classList?.remove?.('hidden');
}

function playPageTransition(targetEl) {
    if (!targetEl || !isOpen) return;
    if (lastRenderedPageId === activePageId) return;
    lastRenderedPageId = activePageId;
    try {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    } catch (_) {}
    if (pageTransitionTimer) {
        clearTimeout(pageTransitionTimer);
        pageTransitionTimer = null;
    }
    targetEl.classList?.remove?.('is-page-entering');
    const applyEnter = () => {
        targetEl.classList?.add?.('is-page-entering');
        pageTransitionTimer = setTimeout(() => {
            pageTransitionTimer = null;
            targetEl.classList?.remove?.('is-page-entering');
        }, 140);
    };
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(applyEnter);
    } else {
        applyEnter();
    }
}

function renderActivePage() {
    const pages = Array.isArray(currentData?.pages) ? currentData.pages : [];
    const isHub = activePageId === 'hub';
    const isVoiceTab = activePageId === 'voice';

    if (isVoiceTab) {
        avatarController?.hide?.();
        bookLayoutEl?.classList?.toggle?.('is-hub-view', false);
        bookLayoutEl?.classList?.toggle?.('is-voice-tab', true);
        bookLayoutEl?.classList?.toggle?.('is-no-avatar', true);
        hubProfileColEl?.classList?.toggle?.('hidden', true);
        avatarColEl?.classList?.toggle?.('hidden', true);
        legendAvatarRotateEl?.classList?.toggle?.('hidden', true);
        summaryWrapEl?.classList?.toggle?.('hidden', false);
        voiceTabViewEl?.classList?.toggle?.('hidden', false);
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
        getVoiceTabController()?.setVisible?.(isOpen);
        playPageTransition(voiceTabViewEl);
        return;
    }

    voiceTabController?.setVisible?.(false);

    if (isHub) {
        avatarController?.hide?.();
        bookLayoutEl?.classList?.toggle?.('is-hub-view', true);
        bookLayoutEl?.classList?.toggle?.('is-voice-tab', false);
        bookLayoutEl?.classList?.toggle?.('is-no-avatar', false);
        hubProfileColEl?.classList?.toggle?.('hidden', false);
        avatarColEl?.classList?.toggle?.('hidden', true);
        legendAvatarRotateEl?.classList?.toggle?.('hidden', true);
        summaryWrapEl?.classList?.toggle?.('hidden', true);
        voiceTabViewEl?.classList?.toggle?.('hidden', true);

        const hub = resolveHubSnapshotForRender();
        renderHubProfile(hub);
        eyebrowEl.textContent = 'MENU DE PAUSA';
        titleEl.textContent = 'Destinos & Sistemas';
        badgeEl.textContent = hub?.character?.houseLabel || currentData?.character?.houseLabel || 'Hogwarts';
        badgeEl.classList.remove('hidden');
        statusEl.textContent = 'Escolha um destino ao lado ou use Q / E para abrir as páginas detalhadas do Livro.';

        const firstMissing = pages.find((p) => p.missingRequirement)?.missingRequirement || null;
        if (firstMissing) {
            missingEl.textContent = firstMissing;
            missingEl.classList.remove('hidden');
        } else {
            missingEl.classList.add('hidden');
        }

        renderHubDestinations(hub);
        hubViewEl?.classList.remove('hidden');
        detailViewEl?.classList.add('hidden');
        playPageTransition(hubViewEl);
        return;
    }

    const page = pages.find((p) => p.id === activePageId) || pages[0];
    if (!page) {
        avatarController?.hide?.();
        bookLayoutEl?.classList?.toggle?.('is-hub-view', false);
        bookLayoutEl?.classList?.toggle?.('is-voice-tab', false);
        bookLayoutEl?.classList?.toggle?.('is-no-avatar', true);
        avatarColEl?.classList?.toggle?.('hidden', true);
        legendAvatarRotateEl?.classList?.toggle?.('hidden', true);
        return;
    }
    activePageId = page.id;

    // Whitelist estrita: preview 3D dentro do Livro existe apenas na aba Personagem.
    const showAvatar = AVATAR_PAGE_IDS.has(activePageId);
    if (!showAvatar) {
        avatarController?.hide?.();
    }

    bookLayoutEl?.classList?.toggle?.('is-hub-view', false);
    bookLayoutEl?.classList?.toggle?.('is-voice-tab', false);
    bookLayoutEl?.classList?.toggle?.('is-no-avatar', !showAvatar);
    hubProfileColEl?.classList?.toggle?.('hidden', true);
    avatarColEl?.classList?.toggle?.('hidden', !showAvatar);
    legendAvatarRotateEl?.classList?.toggle?.('hidden', !showAvatar);
    summaryWrapEl?.classList?.toggle?.('hidden', false);
    voiceTabViewEl?.classList?.toggle?.('hidden', true);

    if (isOpen && showAvatar) {
        const ctrl = avatarController || getAvatarController();
        ctrl?.open?.({
            house: currentData?.house || currentData?.character?.house || 'gryffindor',
            framing: 'full',
            settleMs: 90,
            subText: 'Projeção viva do seu bruxo',
        });
    }

    hubViewEl?.classList.add('hidden');
    detailViewEl?.classList.remove('hidden');
    playPageTransition(detailViewEl);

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
    if (page.classesView && classesBookEl && window.ViccsClassesBook?.createClassesBookRenderer) {
        lifeskillsBookEl?.classList?.add?.('hidden');
        collectiblesBookEl?.classList?.add?.('hidden');
        gringottesBookEl?.classList?.add?.('hidden');
        statsEl.classList?.add?.('hidden');
        statsEl.replaceChildren();
        classesBookEl.classList?.remove?.('hidden');
        if (!classesBookController) {
            classesBookController = window.ViccsClassesBook.createClassesBookRenderer({ container: classesBookEl, send });
        }
        classesBookController.render(page.classesView);
    } else if (page.id === 'lifeskills' || page.lifeskillsView) {
        classesBookEl?.classList?.add?.('hidden');
        collectiblesBookEl?.classList?.add?.('hidden');
        gringottesBookEl?.classList?.add?.('hidden');
        statsEl.classList?.add?.('hidden');
        statsEl.replaceChildren();
        const renderLifeskillsFallback = (message) => {
            if (!lifeskillsBookEl) {
                statsEl.classList?.remove?.('hidden');
                statsEl.replaceChildren(createStatCard({ label: 'Ofícios & Artesanato', value: message }));
                return;
            }
            const box = document.createElement('div');
            box.className = 'ls-empty';
            box.setAttribute('role', 'status');
            box.textContent = message;
            lifeskillsBookEl.replaceChildren(box);
            lifeskillsBookEl.classList?.remove?.('hidden');
        };
        if (!lifeskillsBookEl) {
            console.warn('[viccs-ui][book] contêiner #page-lifeskills-book não encontrado.');
            renderLifeskillsFallback('Não foi possível abrir o painel de Ofícios & Artesanato porque o contêiner da aba não está disponível.');
        } else if (!page.lifeskillsView) {
            console.warn('[viccs-ui][book] página lifeskills recebida sem lifeskillsView.');
            renderLifeskillsFallback('Os dados de Ofícios & Artesanato não foram carregados pelo servidor. Tente reabrir o livro em alguns instantes.');
        } else if (typeof window.ViccsLifeSkillsTab?.render !== 'function') {
            console.warn('[viccs-ui][book] window.ViccsLifeSkillsTab.render indisponível.');
            renderLifeskillsFallback('O módulo visual de Ofícios & Artesanato não foi carregado. Recarregue a interface para tentar novamente.');
        } else {
            lifeskillsBookEl.classList?.remove?.('hidden');
            try {
                window.ViccsLifeSkillsTab.render(lifeskillsBookEl, page.lifeskillsView, (actionId, payload) => {
                    send('action', {
                        action: 'provider-action',
                        providerId: page.providerId || 'viccs-lifeskills:lifeskills',
                        actionId,
                        payload,
                    });
                });
            } catch (err) {
                console.warn('[viccs-ui][book] erro ao renderizar aba de Ofícios & Artesanato:', err);
                renderLifeskillsFallback('Ocorreu um erro ao exibir Ofícios & Artesanato. Tente fechar e reabrir o livro.');
            }
        }
    } else if (page.id === 'collectibles' || page.collectiblesView) {
        classesBookEl?.classList?.add?.('hidden');
        lifeskillsBookEl?.classList?.add?.('hidden');
        gringottesBookEl?.classList?.add?.('hidden');
        statsEl.classList?.add?.('hidden');
        statsEl.replaceChildren();
        const renderCollectiblesFallback = (message) => {
            if (!collectiblesBookEl) {
                statsEl.classList?.remove?.('hidden');
                statsEl.replaceChildren(createStatCard({ label: 'Guia de Colecionáveis', value: message }));
                return;
            }
            const box = document.createElement('div');
            box.className = 'ct-empty';
            box.setAttribute('role', 'status');
            box.textContent = message;
            collectiblesBookEl.replaceChildren(box);
            collectiblesBookEl.classList?.remove?.('hidden');
        };
        if (!collectiblesBookEl) {
            console.warn('[viccs-ui][book] contêiner #page-collectibles-book não encontrado.');
            renderCollectiblesFallback('Não foi possível abrir o Guia de Colecionáveis porque o contêiner da aba não está disponível.');
        } else if (!page.collectiblesView) {
            console.warn('[viccs-ui][book] página collectibles recebida sem collectiblesView.');
            renderCollectiblesFallback('Os dados do Guia de Colecionáveis não foram carregados pelo servidor. Tente reabrir o livro em alguns instantes.');
        } else if (typeof window.ViccsCollectiblesTab?.render !== 'function') {
            console.warn('[viccs-ui][book] window.ViccsCollectiblesTab.render indisponível.');
            renderCollectiblesFallback('O módulo visual do Guia de Colecionáveis não foi carregado. Recarregue a interface para tentar novamente.');
        } else {
            collectiblesBookEl.classList?.remove?.('hidden');
            try {
                window.ViccsCollectiblesTab.render(collectiblesBookEl, page.collectiblesView, (actionId, payload) => {
                    if (['select-category', 'select-entry', 'filter', 'clear-filters'].includes(actionId)) return;
                    send('action', {
                        action: 'provider-action',
                        providerId: page.providerId || 'viccs-collectibles:collectibles',
                        actionId,
                        payload,
                    });
                });
            } catch (err) {
                console.warn('[viccs-ui][book] erro ao renderizar aba de Guia de Colecionáveis:', err);
                renderCollectiblesFallback('Ocorreu um erro ao exibir o Guia de Colecionáveis. Tente fechar e reabrir o livro.');
            }
        }
    } else if (page.gringottes || page.id === 'economy') {
        classesBookEl?.classList?.add?.('hidden');
        lifeskillsBookEl?.classList?.add?.('hidden');
        collectiblesBookEl?.classList?.add?.('hidden');
        clausesEl?.classList?.add?.('hidden');
        clausesEl?.replaceChildren?.();
        statsEl.classList?.add?.('hidden');
        statsEl.replaceChildren();
        const renderGringottesFallback = (message) => {
            if (!gringottesBookEl) {
                statsEl.classList?.remove?.('hidden');
                statsEl.replaceChildren(createStatCard({ label: 'Cofre de Gringotts', value: message }));
                return;
            }
            const box = document.createElement('div');
            box.className = 'gv-ledger-empty';
            box.setAttribute('role', 'status');
            box.textContent = message;
            gringottesBookEl.replaceChildren(box);
            gringottesBookEl.classList?.remove?.('hidden');
        };
        if (!gringottesBookEl) {
            renderGringottesFallback('Não foi possível abrir o Cofre de Gringotts porque o contêiner da aba não está disponível.');
        } else if (typeof window.ViccsGringottesTab?.render !== 'function') {
            renderGringottesFallback('O módulo visual do Cofre de Gringotts não foi carregado. Recarregue a interface para tentar novamente.');
        } else {
            gringottesBookEl.classList?.remove?.('hidden');
            try {
                window.ViccsGringottesTab.render(gringottesBookEl, page.gringottes || {}, (actionId, payload) => {
                    if (payload?.physicalOnly) return;
                    send('action', {
                        action: 'provider-action',
                        providerId: page.providerId || 'viccs-economy:economy',
                        actionId,
                        payload,
                    });
                });
            } catch (err) {
                console.warn('[viccs-ui][book] erro ao renderizar Cofre de Gringotts:', err);
                renderGringottesFallback('Ocorreu um erro ao exibir o Cofre de Gringotts. Tente fechar e reabrir o livro.');
            }
        }
    } else if (page.grimoire && typeof page.grimoire === 'object') {
        classesBookEl?.classList?.add?.('hidden');
        lifeskillsBookEl?.classList?.add?.('hidden');
        collectiblesBookEl?.classList?.add?.('hidden');
        gringottesBookEl?.classList?.add?.('hidden');
        statsEl.classList?.add?.('hidden');
        statsEl.replaceChildren();
    } else {
        classesBookEl?.classList?.add?.('hidden');
        lifeskillsBookEl?.classList?.add?.('hidden');
        collectiblesBookEl?.classList?.add?.('hidden');
        gringottesBookEl?.classList?.add?.('hidden');
        statsEl.classList?.remove?.('hidden');
        statsEl.replaceChildren(...statItems.map(createStatCard));
    }
    renderGrimoirePage(page);
    renderReportForm(page);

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

    if (page.id === 'system' && systemSettingsEl && window.ViccsSystemSettings?.render) {
        window.ViccsSystemSettings.render(systemSettingsEl, currentData.systemPrefs || {}, {
            onSave: (nextPrefs) => {
                currentData.systemPrefs = nextPrefs;
                send('system:prefs:save', nextPrefs);
            },
        });
    } else if (systemSettingsEl) {
        systemSettingsEl.classList.add('hidden');
        systemSettingsEl.replaceChildren();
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
    if (page.id === 'system' && !rawActions.some((a) => a.id === 'open-keybinds-settings' || a.action === 'open-keybinds')) {
        rawActions.push({
            id: 'open-keybinds-settings',
            label: 'Atalhos & Câmera',
            kind: 'secondary',
            action: 'open-keybinds',
            hint: 'Remapear teclas, alternar 1ª/3ª pessoa e ajustar distância da câmera.',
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
    if (currentData.hub && typeof currentData.hub === 'object') {
        currentHubSnapshot = currentData.hub;
    }
    applyHouseTheme(currentData.house || currentHubSnapshot?.character?.house || 'gryffindor');

    const ch = currentData.character || currentHubSnapshot?.character || {};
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
    lastRenderedPageId = null;
    lastHubProfileSig = '';
    lastHubDestinationsSig = '';
    setBookMenuOpen(false);
    setFeedback('');
    reportFormState = { category: 'bug', body: '', status: null, busy: false };
    renderBook(data, false);
    overlay.classList.remove('hidden');
}

function closeBook(notifyClient = true) {
    if (!isOpen) return;
    isOpen = false;
    lastRenderedPageId = null;
    if (pageTransitionTimer) {
        clearTimeout(pageTransitionTimer);
        pageTransitionTimer = null;
    }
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
document.getElementById('btn-hub-continue')?.addEventListener('click', () => closeBook(true));
document.getElementById('btn-hub-help')?.addEventListener('click', () => navigateToPage('help'));
document.getElementById('btn-hub-report')?.addEventListener('click', () => navigateToPage('report'));
document.getElementById('btn-hub-voice-config')?.addEventListener('click', () => navigateToPage('voice'));
document.getElementById('btn-hub-logout')?.addEventListener('click', () => {
    send('action', { action: 'start-logout-ritual' });
});
document.getElementById('btn-quick-inventory')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'inventory' });
});
document.getElementById('btn-quick-sheet')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'sheet' });
});
document.getElementById('btn-quick-emotes')?.addEventListener('click', () => {
    triggerPageAction({ serviceTarget: 'emotes' });
});

function handleHubGridArrowNav(event) {
    if (activePageId !== 'hub' || !diamondGridEl) return false;
    const focused = document.activeElement;
    if (!focused?.closest?.('#diamond-grid')) return false;
    const buttons = typeof diamondGridEl.querySelectorAll === 'function'
        ? [...diamondGridEl.querySelectorAll('.hub-dest-card')]
        : [];
    if (!buttons.length) return false;
    const idx = buttons.indexOf(focused);
    if (idx < 0) return false;

    const cols = 2;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = Math.min(buttons.length - 1, idx + 1);
    else if (event.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
    else if (event.key === 'ArrowDown') nextIdx = Math.min(buttons.length - 1, idx + cols);
    else if (event.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);
    if (nextIdx >= 0 && nextIdx !== idx) {
        event.preventDefault();
        buttons[nextIdx]?.focus?.();
        return true;
    }
    return false;
}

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
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
        return;
    }

    if (handleHubGridArrowNav(event)) return;

    const tabs = getAllTabs();
    if (!tabs.length) return;
    const idx = Math.max(0, tabs.findIndex((p) => p.id === activePageId));
    const k = String(event.key || '').toLowerCase();

    if (k === 'q' || k === 'e') {
        event.preventDefault();
        stepActivePage(k === 'e' ? 1 : -1);
        return;
    }

    if (AVATAR_PAGE_IDS.has(activePageId)) {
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
window.addEventListener('viccs:ui:hub:snapshot', (ev) => {
    const raw = ev?.detail;
    const snap = typeof raw === 'string'
        ? (() => { try { return JSON.parse(raw); } catch (_) { return null; } })()
        : raw;
    if (!snap || typeof snap !== 'object') return;
    currentHubSnapshot = snap;
    if (!isOpen || activePageId !== 'hub') return;
    renderHubProfile(snap);
    renderHubDestinations(snap);
});
window.addEventListener('viccs:ui:book:navigate', (ev) => {
    const raw = ev?.detail;
    const payload = typeof raw === 'string'
        ? (() => { try { return JSON.parse(raw); } catch (_) { return {}; } })()
        : (raw || {});
    if (payload.pageId) navigateToPage(payload.pageId);
});
window.addEventListener('viccs:ui:hub:reportResult', (ev) => {
    const raw = ev?.detail;
    const res = typeof raw === 'string'
        ? (() => { try { return JSON.parse(raw); } catch (_) { return null; } })()
        : raw;
    if (!res) return;
    reportFormState.busy = false;
    reportFormState.status = { ok: Boolean(res.ok), message: String(res.message || '') };
    if (res.ok) {
        reportFormState.body = '';
        setFeedback(res.message || 'Relato registrado.');
    }
    if (activePageId === 'report') {
        const page = (Array.isArray(currentData?.pages) ? currentData.pages : []).find((p) => p.id === 'report');
        if (page) renderReportForm(page);
    }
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
