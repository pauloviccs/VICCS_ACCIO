// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Painel de Moradia, Permissões e Ranking (Hub UI)
// Arquivo: ui/hub/app.js
// ═══════════════════════════════════════════════════════════════

(function initHousingHub() {
    'use strict';

    const DEFAULT_STATE = {
        house: {
            id: 1,
            tierId: 'hogsmeade',
            mode: 'rent',
            title: 'Casa em Hogsmeade',
            locked: false,
            ownerCharacterId: 1,
        },
        tiers: [
            { id: 'entry', name: 'Casa de Entrada', maxProps: 60, rentPrice: 450, buyPrice: 1800 },
            { id: 'hogsmeade', name: 'Casa em Hogsmeade', maxProps: 120, rentPrice: 1200, buyPrice: 5500 },
            { id: 'mansion', name: 'Mansão de Prestígio', maxProps: 220, rentPrice: 3000, buyPrice: 15000 },
        ],
        members: [
            { characterId: 1, characterName: 'Helena Vance', role: 'owner', canEnter: true, canDecorate: true, canUseChest: true },
            { characterId: 2, characterName: 'Lucas Blackwood', role: 'decorator', canEnter: true, canDecorate: true, canUseChest: false },
            { characterId: 3, characterName: 'Marina Thorne', role: 'visitor', canEnter: true, canDecorate: false, canUseChest: false },
            { characterId: 4, characterName: 'Arthur Pendelton', role: 'visitor', canEnter: true, canDecorate: false, canUseChest: false },
        ],
        score: {
            total: 8420,
            breakdown: {
                rarity: 88,
                setBonus: 92,
                harmony: 85,
                functional: 79,
                antiSpamPct: 100,
                antiSpamVerified: true,
            },
        },
        ranking: {
            label: 'Ranking de Prestígio · Sem Taça das Casas',
            sendsToHouseCup: false,
            houses: [
                { house: 'gryffindor', label: 'Grifinória', points: 142850, sharePct: 100 },
                { house: 'ravenclaw', label: 'Corvinal', points: 138400, sharePct: 97 },
                { house: 'slytherin', label: 'Sonserina', points: 131920, sharePct: 92 },
                { house: 'hufflepuff', label: 'Lufa-Lufa', points: 124600, sharePct: 87 },
            ],
        },
        inInstance: false,
        permissions: { isOwner: true, canEnter: true, canDecorate: true, canUseChest: true },
    };

    const HOUSE_COLORS = {
        gryffindor: { fill: '#9E2622', accent: '#F0C05A', glyph: 'G' },
        ravenclaw: { fill: '#1E4C80', accent: '#B6CBE8', glyph: 'C' },
        slytherin: { fill: '#1B5E3F', accent: '#9FD3B4', glyph: 'S' },
        hufflepuff: { fill: '#9E7620', accent: '#F7E29C', glyph: 'L' },
    };

    let state = structuredClone(DEFAULT_STATE);
    let toastTimer = null;

    const els = {
        tierList: document.getElementById('tier-list'),
        aclForm: document.getElementById('acl-add-form'),
        aclInput: document.getElementById('acl-guest-input'),
        aclTbody: document.getElementById('acl-tbody'),
        aclEmpty: document.getElementById('acl-empty'),
        scoreTotal: document.getElementById('score-total-value'),
        scoreBars: document.getElementById('score-bars'),
        rankingLabel: document.getElementById('ranking-label'),
        rankingList: document.getElementById('house-ranking-list'),
        statusBar: document.getElementById('instance-status-bar'),
        statusText: document.getElementById('instance-status-text'),
        btnEnter: document.getElementById('btn-enter-instance'),
        btnDecorate: document.getElementById('btn-decorate-mode'),
        btnClose: document.getElementById('btn-close-hub'),
        toast: document.getElementById('hub-toast'),
    };

    function formatNumber(n) {
        return Math.max(0, Math.round(Number(n) || 0)).toLocaleString('pt-BR');
    }

    function showToast(msg) {
        if (!els.toast) return;
        els.toast.textContent = msg;
        els.toast.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
    }

    function sendAction(eventName, payload = {}) {
        const serialized = JSON.stringify(payload || {});
        try {
            if (window.mafiahub && typeof window.mafiahub.callEvent === 'function') {
                window.mafiahub.callEvent(eventName, serialized);
                return true;
            }
            if (typeof window.callEvent === 'function') {
                window.callEvent(eventName, serialized);
                return true;
            }
            if (window.viccsHousingBridge && typeof window.viccsHousingBridge.send === 'function') {
                window.viccsHousingBridge.send(eventName, payload);
                return true;
            }
            if (window.mp && typeof window.mp.trigger === 'function') {
                window.mp.trigger(eventName, serialized);
                return true;
            }
            window.dispatchEvent(new CustomEvent('viccs:housing:action', { detail: { eventName, payload } }));
            return false;
        } catch (_) {
            return false;
        }
    }

    function createTierIcon(tierId) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(ns, 'path');
        if (tierId === 'mansion' || tierId === 'manor_prestige') {
            path.setAttribute('d', 'M3 20V10l5-3 4-4 4 4 5 3v10h-5v-5h-3v5h-2v-5H8v5H3zm4-8h2v2H7v-2zm8 0h2v2h-2v-2z');
        } else if (tierId === 'hogsmeade' || tierId === 'hogsmeade_home') {
            path.setAttribute('d', 'M2 11.5L12 4l10 7.5-1.5 1.8L19 12.2V20H5v-7.8l-1.5 1.1L2 11.5zm8 2.5v4h4v-4h-4z');
        } else {
            path.setAttribute('d', 'M3 11.5L12 4l9 7.5V20h-6v-5H9v5H3v-8.5z');
        }
        svg.appendChild(path);
        return svg;
    }

    function renderTiers() {
        if (!els.tierList) return;
        els.tierList.textContent = '';
        const activeTierId = state.house?.tierId || 'entry';
        for (const tier of state.tiers || []) {
            const isActive = tier.id === activeTierId;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `tier-item${isActive ? ' is-active' : ''}`;
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', String(isActive));

            const info = document.createElement('div');
            info.className = 'tier-info';

            const name = document.createElement('div');
            name.className = 'tier-name';
            name.textContent = `${tier.name} · ${tier.maxProps} peças`;

            const prices = document.createElement('div');
            prices.className = 'tier-prices';
            prices.textContent = `${formatNumber(tier.rentPrice)} Galeões / mês · Compra: ${formatNumber(tier.buyPrice)} Galeões`;

            info.append(name, prices);

            const iconBox = document.createElement('div');
            iconBox.className = 'tier-icon-box';
            iconBox.appendChild(createTierIcon(tier.id));

            btn.append(info, iconBox);

            if (isActive) {
                const badge = document.createElement('span');
                badge.className = 'tier-active-badge';
                badge.textContent = '★ ATIVA';
                btn.appendChild(badge);
            }

            btn.addEventListener('click', () => {
                if (tier.id === activeTierId) return;
                sendAction('housing:selectTier', { houseId: state.house?.id, tierId: tier.id });
                if (state.house) state.house.tierId = tier.id;
                renderTiers();
                showToast(`Tier selecionado: ${tier.name} (${tier.maxProps} peças)`);
            });

            els.tierList.appendChild(btn);
        }
    }

    function createSwitch(checked, disabled, ariaLabel, onToggle) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hh-switch';
        btn.setAttribute('role', 'switch');
        btn.setAttribute('aria-checked', String(Boolean(checked)));
        btn.setAttribute('aria-label', ariaLabel);
        btn.disabled = Boolean(disabled);
        const thumb = document.createElement('span');
        thumb.className = 'hh-switch-thumb';
        btn.appendChild(thumb);
        if (!disabled) {
            btn.addEventListener('click', () => onToggle(!checked));
        }
        return btn;
    }

    function roleLabel(role) {
        if (role === 'owner') return { text: 'Dono', cls: 'role-owner' };
        if (role === 'decorator') return { text: 'Decorador', cls: 'role-decorator' };
        return { text: 'Visitante', cls: 'role-visitor' };
    }

    function renderAcl() {
        if (!els.aclTbody) return;
        els.aclTbody.textContent = '';
        const members = Array.isArray(state.members) ? state.members : [];
        if (els.aclEmpty) els.aclEmpty.classList.toggle('hidden', members.length > 0);
        const canManage = Boolean(state.permissions?.isOwner);

        for (const m of members) {
            const isOwnerRow = m.role === 'owner';
            const tr = document.createElement('tr');

            const tdName = document.createElement('td');
            tdName.className = 'cell-name';
            tdName.textContent = m.characterName || `Bruxo #${m.characterId}`;

            const tdRole = document.createElement('td');
            const badge = document.createElement('span');
            const rl = roleLabel(m.role);
            badge.className = `role-badge ${rl.cls}`;
            badge.textContent = rl.text;
            tdRole.appendChild(badge);

            const tdEnter = document.createElement('td');
            tdEnter.appendChild(createSwitch(m.canEnter, isOwnerRow || !canManage, `Permitir entrada para ${m.characterName}`, (next) => {
                m.canEnter = next;
                sendAction('housing:setGuestPermission', { houseId: state.house?.id, characterId: m.characterId, canEnter: next });
                renderAcl();
            }));

            const tdDeco = document.createElement('td');
            tdDeco.appendChild(createSwitch(m.canDecorate, isOwnerRow || !canManage, `Permitir mover móveis para ${m.characterName}`, (next) => {
                m.canDecorate = next;
                m.role = next ? 'decorator' : 'visitor';
                sendAction('housing:setGuestPermission', { houseId: state.house?.id, characterId: m.characterId, canDecorate: next, role: m.role });
                renderAcl();
            }));

            const tdChest = document.createElement('td');
            tdChest.appendChild(createSwitch(m.canUseChest, isOwnerRow || !canManage, `Permitir baús para ${m.characterName}`, (next) => {
                m.canUseChest = next;
                sendAction('housing:setGuestPermission', { houseId: state.house?.id, characterId: m.characterId, canUseChest: next });
                renderAcl();
            }));

            const tdRem = document.createElement('td');
            if (!isOwnerRow && canManage) {
                const remBtn = document.createElement('button');
                remBtn.type = 'button';
                remBtn.className = 'btn-acl-remove';
                remBtn.title = `Remover ${m.characterName}`;
                remBtn.setAttribute('aria-label', `Remover ${m.characterName}`);
                remBtn.textContent = '×';
                remBtn.addEventListener('click', () => {
                    state.members = state.members.filter((x) => x.characterId !== m.characterId);
                    sendAction('housing:removeGuest', { houseId: state.house?.id, characterId: m.characterId });
                    renderAcl();
                    showToast(`Acesso removido: ${m.characterName}`);
                });
                tdRem.appendChild(remBtn);
            }

            tr.append(tdName, tdRole, tdEnter, tdDeco, tdChest, tdRem);
            els.aclTbody.appendChild(tr);
        }
    }

    function renderScore() {
        const s = state.score || { total: 0, breakdown: {} };
        const bd = s.breakdown || {};
        if (els.scoreTotal) els.scoreTotal.textContent = formatNumber(s.total);
        if (!els.scoreBars) return;
        els.scoreBars.textContent = '';

        const rows = [
            { label: 'Raridade', pct: Number(bd.rarity) || 0, verified: false },
            { label: 'Conjuntos', pct: Number(bd.setBonus) || 0, verified: false },
            { label: 'Harmonia', pct: Number(bd.harmony) || 0, verified: false },
            { label: 'Uso Funcional', pct: Number(bd.functional) || 0, verified: false },
            { label: 'Anti-spam', pct: Number(bd.antiSpamPct ?? 100), verified: Boolean(bd.antiSpamVerified ?? true), isSpam: true },
        ];

        for (const row of rows) {
            const clamped = Math.max(0, Math.min(100, Math.round(row.pct)));
            const wrap = document.createElement('div');
            wrap.className = 'score-bar-row';

            const lbl = document.createElement('span');
            lbl.className = 'score-bar-label';
            lbl.textContent = row.label;

            const track = document.createElement('div');
            track.className = 'score-bar-track';
            const fill = document.createElement('div');
            fill.className = 'score-bar-fill';
            fill.style.width = `${clamped}%`;
            track.appendChild(fill);

            const val = document.createElement('span');
            val.className = `score-bar-value${row.isSpam && row.verified ? ' is-verified' : ''}`;
            val.textContent = row.isSpam
                ? (row.verified ? `${clamped}% · Verificado ✓` : `${clamped}% · Penalizado`)
                : `${clamped}%`;

            wrap.append(lbl, track, val);
            els.scoreBars.appendChild(wrap);
        }
    }

    function createHouseShieldSvg(houseKey) {
        const colors = HOUSE_COLORS[houseKey] || HOUSE_COLORS.gryffindor;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 28 32');
        svg.setAttribute('class', 'house-shield');
        svg.setAttribute('aria-hidden', 'true');

        const shield = document.createElementNS(ns, 'path');
        shield.setAttribute('d', 'M14 2L25 6V16C25 22.5 20.2 27.3 14 30C7.8 27.3 3 22.5 3 16V6L14 2Z');
        shield.setAttribute('fill', colors.fill);
        shield.setAttribute('stroke', colors.accent);
        shield.setAttribute('stroke-width', '1.6');

        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', '14');
        text.setAttribute('y', '20');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('fill', colors.accent);
        text.setAttribute('font-size', '12');
        text.setAttribute('font-weight', '700');
        text.setAttribute('font-family', 'Cinzel, Georgia, serif');
        text.textContent = colors.glyph;

        svg.append(shield, text);
        return svg;
    }

    function renderRanking() {
        const ranking = state.ranking || DEFAULT_STATE.ranking;
        if (els.rankingLabel) {
            els.rankingLabel.textContent = (ranking.label || 'RANKING DE PRESTÍGIO · SEM TAÇA DAS CASAS').toUpperCase();
        }
        if (!els.rankingList) return;
        els.rankingList.textContent = '';

        for (const h of ranking.houses || []) {
            const row = document.createElement('div');
            row.className = `house-rank-row house-${h.house}`;

            const shield = createHouseShieldSvg(h.house);
            const meta = document.createElement('div');
            meta.className = 'house-rank-meta';

            const top = document.createElement('div');
            top.className = 'house-rank-top';
            const name = document.createElement('span');
            name.className = 'house-rank-name';
            name.textContent = h.label || h.house;
            const pts = document.createElement('span');
            pts.className = 'house-rank-pts';
            pts.textContent = `${formatNumber(h.points)} pts`;
            top.append(name, pts);

            const track = document.createElement('div');
            track.className = 'house-rank-track';
            const fill = document.createElement('div');
            fill.className = 'house-rank-fill';
            fill.style.width = `${Math.max(0, Math.min(100, Number(h.sharePct) || 0))}%`;
            track.appendChild(fill);

            meta.append(top, track);
            row.append(shield, meta);
            els.rankingList.appendChild(row);
        }
    }

    function renderInstanceBar() {
        if (!els.statusBar || !els.statusText || !els.btnEnter) return;
        const inside = Boolean(state.inInstance);
        els.statusBar.classList.toggle('is-inside', inside);
        if (inside) {
            els.statusText.textContent = `Dentro da instância · VW ${state.virtualWorld || (30000 + (state.house?.id || 0))}`;
            els.btnEnter.textContent = 'SAIR DA INSTÂNCIA';
        } else {
            els.statusText.textContent = 'Fora do castelo · Instância sob demanda';
            els.btnEnter.textContent = 'ENTRAR NA INSTÂNCIA';
        }
        if (els.btnDecorate) {
            els.btnDecorate.disabled = !Boolean(state.permissions?.canDecorate);
        }
    }

    function renderAll() {
        renderTiers();
        renderAcl();
        renderScore();
        renderRanking();
        renderInstanceBar();
    }

    function applyPayload(payload) {
        if (!payload || typeof payload !== 'object') return;
        state = {
            ...state,
            ...payload,
            house: payload.house ?? state.house,
            tiers: Array.isArray(payload.tiers) && payload.tiers.length ? payload.tiers : state.tiers,
            members: Array.isArray(payload.members) ? payload.members : state.members,
            score: payload.score || state.score,
            ranking: payload.ranking || state.ranking,
            permissions: payload.permissions || state.permissions,
        };
        renderAll();
    }

    // Eventos UI
    els.aclForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawName = String(els.aclInput?.value || '').trim();
        if (!rawName) return;
        const tempId = Date.now();
        state.members.push({
            characterId: tempId,
            characterName: rawName,
            role: 'visitor',
            canEnter: true,
            canDecorate: false,
            canUseChest: false,
        });
        sendAction('housing:addGuest', { houseId: state.house?.id, characterName: rawName });
        els.aclInput.value = '';
        renderAcl();
        showToast(`Convidado adicionado: ${rawName}`);
    });

    els.btnEnter?.addEventListener('click', () => {
        if (state.inInstance) {
            sendAction('housing:leaveInstance', { houseId: state.house?.id });
            state.inInstance = false;
            renderInstanceBar();
            showToast('Saindo da instância da moradia...');
        } else {
            sendAction('housing:enterInstance', { houseId: state.house?.id });
            state.inInstance = true;
            state.virtualWorld = 30000 + (state.house?.id || 1);
            renderInstanceBar();
            showToast('Entrando na instância dedicada...');
        }
    });

    els.btnDecorate?.addEventListener('click', () => {
        sendAction('housing:openDecorate', { houseId: state.house?.id });
        showToast('Abrindo Modo Decorar...');
    });

    els.btnClose?.addEventListener('click', () => {
        sendAction('housing:closeHub', {});
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') sendAction('housing:closeHub', {});
    });

    window.addEventListener('message', (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'housing:hubData' || msg.type === 'housing:update') {
            applyPayload(msg.payload || msg.data || msg);
        }
    });

    if (window.mafiahub && typeof window.mafiahub.onEvent === 'function') {
        window.mafiahub.onEvent('housing:hub:data', (raw) => {
            try { applyPayload(typeof raw === 'string' ? JSON.parse(raw) : raw); } catch (_) {}
        });
        window.mafiahub.onEvent('housing:hub:open', (raw) => {
            try { applyPayload(typeof raw === 'string' ? JSON.parse(raw) : raw); } catch (_) {}
        });
    }

    window.housingHub = Object.freeze({
        setData: applyPayload,
        getState: () => structuredClone(state),
    });

    renderAll();
})();
