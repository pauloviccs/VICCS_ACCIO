// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Painel de Moradia, Permissões e Ranking (Hub UI)
// Arquivo: ui/hub/app.js
// ═══════════════════════════════════════════════════════════════

(function initHousingHub() {
    'use strict';

    const EMPTY_RANKING = {
        label: 'Ranking de Prestígio · Sem Taça das Casas',
        sendsToHouseCup: false,
        houses: [],
    };

    const HOUSE_COLORS = {
        gryffindor: { fill: '#9E2622', accent: '#F0C05A', glyph: 'G' },
        ravenclaw: { fill: '#1E4C80', accent: '#B6CBE8', glyph: 'C' },
        slytherin: { fill: '#1B5E3F', accent: '#9FD3B4', glyph: 'S' },
        hufflepuff: { fill: '#9E7620', accent: '#F7E29C', glyph: 'L' },
    };

    let state = {
        loading: true,
        house: null,
        tiers: [],
        members: [],
        score: {
            total: 0,
            breakdown: {
                rarity: 0,
                setBonus: 0,
                harmony: 0,
                functional: 0,
                antiSpamPct: 100,
                antiSpamVerified: true,
            },
        },
        ranking: structuredClone(EMPTY_RANKING),
        inInstance: false,
        virtualWorld: null,
        permissions: { isOwner: false, canEnter: false, canDecorate: false, canUseChest: false },
    };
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

    function parseIncomingDetail(raw) {
        if (!raw) return null;
        if (typeof raw === 'object') return raw;
        try {
            const parsed = JSON.parse(String(raw));
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function showToast(msg) {
        if (!els.toast) return;
        els.toast.textContent = msg;
        els.toast.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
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

    function normalizeTierId(id) {
        const key = String(id || '').trim().toLowerCase();
        if (key === 'entry' || key === 'starter' || key === 'cottage_entry') return 'cottage_entry';
        if (key === 'hogsmeade' || key === 'mid' || key === 'hogsmeade_home') return 'hogsmeade_home';
        if (key === 'mansion' || key === 'estate' || key === 'manor_prestige') return 'manor_prestige';
        return key;
    }

    function createTierIcon(tierId) {
        const norm = normalizeTierId(tierId);
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(ns, 'path');
        if (norm === 'manor_prestige') {
            path.setAttribute('d', 'M3 20V10l5-3 4-4 4 4 5 3v10h-5v-5h-3v5h-2v-5H8v5H3zm4-8h2v2H7v-2zm8 0h2v2h-2v-2z');
        } else if (norm === 'hogsmeade_home') {
            path.setAttribute('d', 'M2 11.5L12 4l10 7.5-1.5 1.8L19 12.2V20H5v-7.8l-1.5 1.1L2 11.5zm8 2.5v4h4v-4h-4z');
        } else {
            path.setAttribute('d', 'M3 11.5L12 4l9 7.5V20h-6v-5H9v5H3v-8.5z');
        }
        svg.appendChild(path);
        return svg;
    }

    function buildIdempotencyKey(prefix) {
        return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    }

    function renderTiers() {
        if (!els.tierList) return;
        els.tierList.textContent = '';
        const tiers = Array.isArray(state.tiers) ? state.tiers : [];
        if (tiers.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'tier-empty';
            empty.textContent = state.loading
                ? 'Carregando moradias...'
                : 'Nenhuma moradia disponível no momento.';
            els.tierList.appendChild(empty);
            return;
        }

        const activeTierId = state.house ? normalizeTierId(state.house.tierId) : '';
        const isOwned = Boolean(state.house && (state.house.mode === 'buy' || state.house.ownershipType === 'owned'));

        for (const tier of tiers) {
            const tierNorm = normalizeTierId(tier.id);
            const isActive = Boolean(activeTierId && tierNorm === activeTierId);
            const rentPrice = Number(tier.rentGalleons ?? tier.rentPrice ?? 0);
            const buyPrice = Number(tier.buyGalleons ?? tier.buyPrice ?? 0);

            const card = document.createElement('article');
            card.className = `tier-item${isActive ? ' is-active' : ''}`;
            card.dataset.tierId = tier.id;

            const top = document.createElement('div');
            top.className = 'tier-top-row';

            const info = document.createElement('div');
            info.className = 'tier-info';

            const name = document.createElement('div');
            name.className = 'tier-name';
            name.textContent = `${tier.label || tier.name || tier.id} · ${tier.maxProps} peças`;

            const prices = document.createElement('div');
            prices.className = 'tier-prices';
            prices.textContent = `Aluguel: ${formatNumber(rentPrice)} G · Compra: ${formatNumber(buyPrice)} G`;

            info.append(name, prices);

            const iconBox = document.createElement('div');
            iconBox.className = 'tier-icon-box';
            iconBox.appendChild(createTierIcon(tier.id));

            top.append(info, iconBox);

            const actions = document.createElement('div');
            actions.className = 'tier-actions';

            const btnRent = document.createElement('button');
            btnRent.type = 'button';
            btnRent.className = 'btn-hub-secondary tier-action-btn';
            btnRent.dataset.mode = 'rent';
            btnRent.disabled = isActive && isOwned;
            btnRent.textContent = isActive && !isOwned ? 'RENOVAR ALUGUEL' : 'ALUGAR';
            btnRent.addEventListener('click', () => {
                sendAction('housing:selectTier', {
                    houseId: state.house?.id || null,
                    tierId: tier.id,
                    mode: 'rent',
                    currency: 'galleons',
                    idempotencyKey: buildIdempotencyKey('htier_rent'),
                });
                showToast(`Solicitando aluguel: ${tier.label || tier.name}...`);
            });

            const btnBuy = document.createElement('button');
            btnBuy.type = 'button';
            btnBuy.className = 'btn-hub-primary tier-action-btn';
            btnBuy.dataset.mode = 'buy';
            btnBuy.disabled = isActive && isOwned;
            btnBuy.textContent = isActive && isOwned ? 'PROPRIETÁRIO' : 'COMPRAR';
            btnBuy.addEventListener('click', () => {
                sendAction('housing:selectTier', {
                    houseId: state.house?.id || null,
                    tierId: tier.id,
                    mode: 'buy',
                    currency: 'galleons',
                    idempotencyKey: buildIdempotencyKey('htier_buy'),
                });
                showToast(`Solicitando compra: ${tier.label || tier.name}...`);
            });

            actions.append(btnRent, btnBuy);
            card.append(top, actions);

            if (isActive) {
                const badge = document.createElement('span');
                badge.className = 'tier-active-badge';
                badge.textContent = isOwned ? '★ SUA CASA' : '★ ALUGADA';
                card.appendChild(badge);
            }

            els.tierList.appendChild(card);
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
        if (els.aclEmpty) {
            els.aclEmpty.classList.toggle('hidden', members.length > 0);
            if (members.length === 0) {
                els.aclEmpty.textContent = state.loading
                    ? 'Carregando lista de acessos...'
                    : (state.house ? 'Nenhum convidado adicionado ainda.' : 'Adquira ou alugue uma moradia para gerenciar acessos.');
            }
        }
        const canManage = Boolean(state.permissions?.isOwner && state.house?.id);
        if (els.aclInput) els.aclInput.disabled = !canManage;
        const addBtn = document.getElementById('btn-acl-add');
        if (addBtn) addBtn.disabled = !canManage;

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
                sendAction('housing:setGuestPermission', {
                    houseId: state.house?.id,
                    targetCharacterId: m.characterId,
                    characterId: m.characterId,
                    canEnter: next,
                });
            }));

            const tdDeco = document.createElement('td');
            tdDeco.appendChild(createSwitch(m.canDecorate, isOwnerRow || !canManage, `Permitir mover móveis para ${m.characterName}`, (next) => {
                sendAction('housing:setGuestPermission', {
                    houseId: state.house?.id,
                    targetCharacterId: m.characterId,
                    characterId: m.characterId,
                    canDecorate: next,
                    role: next ? 'decorator' : 'visitor',
                });
            }));

            const tdChest = document.createElement('td');
            tdChest.appendChild(createSwitch(m.canUseChest, isOwnerRow || !canManage, `Permitir baús para ${m.characterName}`, (next) => {
                sendAction('housing:setGuestPermission', {
                    houseId: state.house?.id,
                    targetCharacterId: m.characterId,
                    characterId: m.characterId,
                    canUseChest: next,
                });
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
                    sendAction('housing:removeGuest', {
                        houseId: state.house?.id,
                        targetCharacterId: m.characterId,
                        characterId: m.characterId,
                    });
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
            { label: 'Harmonia do conjunto', pct: Number(bd.antiSpamPct ?? 100), verified: Boolean(bd.antiSpamVerified ?? true), isSpam: true },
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
        const ranking = state.ranking || EMPTY_RANKING;
        if (els.rankingLabel) {
            els.rankingLabel.textContent = (ranking.label || 'RANKING DE PRESTÍGIO · SEM TAÇA DAS CASAS').toUpperCase();
        }
        if (!els.rankingList) return;
        els.rankingList.textContent = '';

        const houses = Array.isArray(ranking.houses) ? ranking.houses : [];
        if (houses.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'tier-empty';
            empty.textContent = state.loading ? 'Carregando ranking...' : 'Sem pontuações registradas ainda.';
            els.rankingList.appendChild(empty);
            return;
        }

        for (const h of houses) {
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
        const hasHouse = Boolean(state.house?.id);
        const inside = Boolean(state.inInstance && hasHouse);
        els.statusBar.classList.toggle('is-inside', inside);
        if (inside) {
            els.statusText.textContent = 'Dentro da sua moradia';
            els.btnEnter.textContent = 'SAIR DA MORADIA';
            els.btnEnter.disabled = false;
        } else if (hasHouse) {
            els.statusText.textContent = 'Fora do castelo · Refúgio reservado';
            els.btnEnter.textContent = 'ENTRAR NA MORADIA';
            els.btnEnter.disabled = !Boolean(state.permissions?.canEnter);
        } else {
            els.statusText.textContent = state.loading ? 'Sincronizando dados da moradia...' : 'Nenhuma moradia ativa · Alugue ou compre acima';
            els.btnEnter.textContent = 'ENTRAR NA MORADIA';
            els.btnEnter.disabled = true;
        }
        if (els.btnDecorate) {
            els.btnDecorate.disabled = !hasHouse || !Boolean(state.permissions?.canDecorate);
        }
    }

    function renderAll() {
        renderTiers();
        renderAcl();
        renderScore();
        renderRanking();
        renderInstanceBar();
    }

    function applyPayload(raw) {
        const payload = parseIncomingDetail(raw);
        if (!payload || typeof payload !== 'object') return;
        state = {
            ...state,
            ...payload,
            loading: false,
            house: payload.house !== undefined ? payload.house : state.house,
            tiers: Array.isArray(payload.tiers) ? payload.tiers : state.tiers,
            members: Array.isArray(payload.members) ? payload.members : state.members,
            score: payload.score || state.score,
            ranking: payload.ranking || state.ranking,
            permissions: payload.permissions || state.permissions,
        };
        renderAll();
    }

    function handleResultToast(raw, defaultOk, defaultErr) {
        const r = parseIncomingDetail(raw);
        if (!r) return;
        if (r.ok) {
            showToast(r.message || defaultOk);
        } else {
            showToast(r.message || `${defaultErr}${r.code ? ` (${r.code})` : ''}`);
        }
    }

    // Eventos UI (sem mutações otimistas falsas — aguarda confirmação do servidor)
    els.aclForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!state.house?.id) {
            showToast('Adquira ou alugue uma moradia primeiro.');
            return;
        }
        const rawName = String(els.aclInput?.value || '').trim();
        if (!rawName) return;
        sendAction('housing:addGuest', { houseId: state.house.id, characterName: rawName });
        els.aclInput.value = '';
        showToast(`Enviando convite para ${rawName}...`);
    });

    els.btnEnter?.addEventListener('click', () => {
        if (!state.house?.id) return;
        if (state.inInstance) {
            sendAction('housing:leaveInstance', { houseId: state.house.id });
        } else {
            if (els.statusText) els.statusText.textContent = 'Abrindo as portas da sua moradia...';
            sendAction('housing:enterInstance', { houseId: state.house.id });
        }
    });

    els.btnDecorate?.addEventListener('click', () => {
        if (!state.house?.id) return;
        sendAction('housing:openDecorate', { houseId: state.house.id });
    });

    els.btnClose?.addEventListener('click', () => {
        sendAction('housing:closeHub', {});
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') sendAction('housing:closeHub', {});
    });

    // CEF real (CustomEvent via Web.emit(view, eventName, object))
    window.addEventListener('housing:hub:open', (ev) => applyPayload(ev?.detail));
    window.addEventListener('housing:hub:data', (ev) => applyPayload(ev?.detail));
    window.addEventListener('housing:tier:result', (ev) => {
        const r = parseIncomingDetail(ev?.detail);
        if (r?.house) {
            state.house = r.house;
            if (r.ok) {
                state.permissions = {
                    ...state.permissions,
                    isOwner: true,
                    canEnter: true,
                    canDecorate: true,
                    canUseChest: true,
                };
            }
            renderAll();
        }
        handleResultToast(r, 'Operação de moradia concluída!', 'Não foi possível concluir a operação.');
    });
    window.addEventListener('housing:guest:result', (ev) => {
        handleResultToast(ev?.detail, 'Permissões atualizadas.', 'Não foi possível atualizar convidado.');
    });
    window.addEventListener('housing:house:entered', (ev) => {
        const r = parseIncomingDetail(ev?.detail);
        if (r?.ok !== false && r) {
            state.inInstance = true;
            state.virtualWorld = r.virtualWorld || state.virtualWorld;
            renderInstanceBar();
            showToast('Você entrou na sua moradia.');
        } else if (r) {
            const msg = r.message || 'Não foi possível entrar na moradia.';
            renderInstanceBar();
            if (els.statusText) els.statusText.textContent = msg;
            if (els.btnEnter) els.btnEnter.disabled = !Boolean(state.house?.id && state.permissions?.canEnter);
            showToast(msg);
        }
    });
    window.addEventListener('housing:house:left', (ev) => {
        const r = parseIncomingDetail(ev?.detail);
        if (r?.ok) {
            state.inInstance = false;
            state.virtualWorld = null;
            renderInstanceBar();
            showToast('Você saiu da sua moradia.');
        } else if (r) {
            showToast(r.message || 'Não foi possível sair da moradia.');
        }
    });
    window.addEventListener('housing:error', (ev) => {
        const r = parseIncomingDetail(ev?.detail);
        const msg = r?.message || 'Não foi possível concluir a ação na moradia.';
        renderInstanceBar();
        if (els.statusText && state.house?.id) els.statusText.textContent = msg;
        if (els.btnEnter) els.btnEnter.disabled = !Boolean(state.house?.id && (state.inInstance || state.permissions?.canEnter));
        showToast(msg);
    });

    // Fallback postMessage (testes unitários / iframes)
    window.addEventListener('message', (event) => {
        const msg = parseIncomingDetail(event?.data);
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'housing:hubData' || msg.type === 'housing:update' || msg.type === 'housing:hub:data' || msg.type === 'housing:hub:open') {
            applyPayload(msg.payload || msg.data || msg);
        }
    });

    // Fallback legado mafiahub.onEvent
    if (window.mafiahub && typeof window.mafiahub.onEvent === 'function') {
        window.mafiahub.onEvent('housing:hub:data', applyPayload);
        window.mafiahub.onEvent('housing:hub:open', applyPayload);
        window.mafiahub.onEvent('housing:tier:result', (raw) => handleResultToast(raw, 'Operação de moradia concluída!', 'Não foi possível concluir a operação.'));
        window.mafiahub.onEvent('housing:guest:result', (raw) => handleResultToast(raw, 'Permissões atualizadas.', 'Não foi possível atualizar convidado.'));
    }

    window.housingHub = Object.freeze({
        setData: applyPayload,
        getState: () => structuredClone(state),
    });

    renderAll();
})();
