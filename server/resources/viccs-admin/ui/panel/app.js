// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Painel Administrativo CEF (App)
// Arquivo: ui/panel/app.js
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const overlay = document.getElementById('admin-overlay');
    const panel = document.getElementById('admin-panel');
    const emblem = document.getElementById('admin-emblem');
    const subtitle = document.getElementById('admin-subtitle');
    const dividerHost = document.getElementById('admin-divider');
    const quickPills = document.getElementById('quick-pills');
    const feedbackEl = document.getElementById('admin-feedback');
    const kbdShortcut = document.getElementById('kbd-shortcut');

    const tabButtons = [...document.querySelectorAll('.tab-btn')];
    const tabPanels = {
        powers: document.getElementById('tab-powers'),
        teleports: document.getElementById('tab-teleports'),
        players: document.getElementById('tab-players'),
        coords: document.getElementById('tab-coords'),
        inspect: document.getElementById('tab-inspect'),
        gringotts: document.getElementById('tab-gringotts'),
    };

    const badgeGod = document.getElementById('badge-god');
    const badgeNoclip = document.getElementById('badge-noclip');
    const badgeWall = document.getElementById('badge-wall');
    const btnToggleGod = document.getElementById('btn-toggle-god');
    const btnToggleNoclip = document.getElementById('btn-toggle-noclip');
    const btnToggleWall = document.getElementById('btn-toggle-wall');

    const inpNoclipSpeed = document.getElementById('inp-noclip-speed');
    const lblNoclipSpeed = document.getElementById('lbl-noclip-speed');
    const chkNoclipHide = document.getElementById('chk-noclip-hide');
    const inpWallRange = document.getElementById('inp-wall-range');
    const lblWallRange = document.getElementById('lbl-wall-range');
    const inpWallFov = document.getElementById('inp-wall-fov');
    const lblWallFov = document.getElementById('lbl-wall-fov');
    const chkWallLabels = document.getElementById('chk-wall-labels');

    const inpPlayerSearch = document.getElementById('inp-player-search');
    const btnReviveAll = document.getElementById('btn-revive-all');
    const playersCount = document.getElementById('players-count');
    const playersList = document.getElementById('players-list');
    const coordsGrid = document.getElementById('coords-grid');
    const btnCopyAllCoords = document.getElementById('btn-copy-all-coords');
    const inpTpX = document.getElementById('inp-tp-x');
    const inpTpY = document.getElementById('inp-tp-y');
    const inpTpZ = document.getElementById('inp-tp-z');
    const inpTpPaste = document.getElementById('inp-tp-paste');
    const chkTpMeters = document.getElementById('chk-tp-meters');
    const selTpCoordsTarget = document.getElementById('sel-tp-coords-target');
    const btnTpCoords = document.getElementById('btn-tp-coords');
    const badgeWaypoint = document.getElementById('badge-waypoint');
    const lblWaypointInfo = document.getElementById('lbl-waypoint-info');
    const btnTpWaypoint = document.getElementById('btn-tp-waypoint');
    const selInspectPlayer = document.getElementById('sel-inspect-player');
    const inpInspectFilter = document.getElementById('inp-inspect-filter');
    const inspectContent = document.getElementById('inspect-content');

    const inpGringottsSearch = document.getElementById('inp-gringotts-search');
    const selGringottsCharacter = document.getElementById('sel-gringotts-character');
    const btnGringottsConsult = document.getElementById('btn-gringotts-consult');
    const btnGringottsRefresh = document.getElementById('btn-gringotts-refresh');
    const gringottsCount = document.getElementById('gringotts-count');
    const gringottsCharName = document.getElementById('gringotts-char-name');
    const gringottsCharMeta = document.getElementById('gringotts-char-meta');
    const gringottsOnlinePill = document.getElementById('gringotts-online-pill');
    const gringottsBalance = document.getElementById('gringotts-balance');
    const gringottsAccountNumber = document.getElementById('gringotts-account-number');
    const gringottsHouseLabel = document.getElementById('gringotts-house-label');
    const inpGringottsAmount = document.getElementById('inp-gringotts-amount');
    const inpGringottsReason = document.getElementById('inp-gringotts-reason');
    const btnGringottsGive = document.getElementById('btn-gringotts-give');
    const btnGringottsTake = document.getElementById('btn-gringotts-take');
    const gringottsCharactersList = document.getElementById('gringotts-characters-list');

    const badgeCurrentArea = document.getElementById('badge-current-area');
    const selTpPresetTarget = document.getElementById('sel-tp-preset-target');
    const selTestWandTarget = document.getElementById('sel-test-wand-target');
    const chkTestWandSkip = document.getElementById('chk-test-wand-skip');
    const btnTestWandCeremony = document.getElementById('btn-test-wand-ceremony');
    const btnToggleNativeMenu = document.getElementById('btn-toggle-native-menu');
    const cardPolyzoneSuper = document.getElementById('card-polyzone-super');
    const btnOpenPolyzone = document.getElementById('btn-open-polyzone');
    const cardBuilder = document.getElementById('card-builder');
    const btnOpenBuilder = document.getElementById('btn-open-builder');
    const cardBuilderRequestsSuper = document.getElementById('card-builder-requests-super');
    const badgeBuilderRequestsCount = document.getElementById('badge-builder-requests-count');
    const btnRefreshBuilderRequests = document.getElementById('btn-refresh-builder-requests');
    const builderRequestsList = document.getElementById('builder-requests-list');
    const builderGateBackdrop = document.getElementById('builder-gate-modal-backdrop');
    const builderGateModalEl = document.getElementById('builder-gate-modal');
    const builderGateDivider = document.getElementById('builder-gate-divider');
    const btnCloseBuilderGate = document.getElementById('btn-close-builder-gate');
    const inpBuilderPin = document.getElementById('inp-builder-pin');
    const btnBuilderUnlock = document.getElementById('btn-builder-unlock');
    const inpBuilderReqPin = document.getElementById('inp-builder-req-pin');
    const inpBuilderReqReason = document.getElementById('inp-builder-req-reason');
    const btnBuilderRequest = document.getElementById('btn-builder-request');
    const builderMyReqPill = document.getElementById('builder-my-req-pill');
    const builderMyReqDetail = document.getElementById('builder-my-req-detail');
    const builderGateFeedback = document.getElementById('builder-gate-feedback');
    const btnOpenSpellsModal = document.getElementById('btn-open-spells-modal');
    const spellsModalBackdrop = document.getElementById('spells-modal-backdrop');
    const spellsModalEl = document.getElementById('spells-modal');
    const selSpellsTarget = document.getElementById('sel-spells-target');
    const btnRefreshPlayerSpells = document.getElementById('btn-refresh-player-spells');
    const btnCloseSpellsModal = document.getElementById('btn-close-spells-modal');
    const inpSpellsSearch = document.getElementById('inp-spells-search');
    const spellsFilterChips = document.getElementById('spells-filter-chips');
    const spellsModalGrid = document.getElementById('spells-modal-grid');
    const spellsModalSummary = document.getElementById('spells-modal-summary');
    const spellsModalCount = document.getElementById('spells-modal-count');
    const spellsModalFeedback = document.getElementById('spells-modal-feedback');
    const btnTpReturnHogwarts = document.getElementById('btn-tp-return-hogwarts');
    const inpTpSearch = document.getElementById('inp-tp-search');
    const tpCatalogCount = document.getElementById('tp-catalog-count');
    const tpCategoryFilters = document.getElementById('tp-category-filters');
    const tpCatalogGrid = document.getElementById('tp-catalog-grid');

    let isOpen = false;
    let activeTab = 'powers';
    let capabilities = new Set();
    let actorRoleKey = 'user';
    let isBootstrapped = false;
    let roleOptions = [
        { key: 'user', label: 'Usuário', isStaff: false, rank: 0 },
        { key: 'student', label: 'Estudante', isStaff: false, rank: 1 },
        { key: 'mod', label: 'Moderador', isStaff: true, rank: 2 },
        { key: 'admin', label: 'Administrador', isStaff: true, rank: 3 },
        { key: 'super_admin', label: 'Super Admin', isStaff: true, rank: 4 },
    ];
    let states = { godMode: false, noclip: false, wallLines: false };
    let players = [];
    let coordsData = null;
    let waypointData = null;
    let teleportCatalog = [];
    let activeTeleportCategory = 'all';
    let isTraveling = false;
    let inspectionData = null;
    let feedbackTimer = null;
    let pendingResetTargetId = null;
    let pendingResetTimer = null;
    let spellsModalOpen = false;
    let spellsCatalogCache = [];
    let playerSpellsData = null;
    let activeSpellFilter = 'all';
    let spellsFeedbackTimer = null;
    let builderGateOpen = false;
    let builderGateFeedbackTimer = null;
    let myBuilderRequest = null;
    let builderRequests = [];
    let gringottsCharacters = [];
    let selectedGringottsCharId = null;
    let gringottsDetail = null;

    if (window.ViccsOrnaments) {
        window.ViccsOrnaments.injectFrameCorners(panel);
        if (spellsModalEl) window.ViccsOrnaments.injectFrameCorners(spellsModalEl);
        if (builderGateModalEl) window.ViccsOrnaments.injectFrameCorners(builderGateModalEl);
        if (dividerHost) dividerHost.replaceWith(window.ViccsOrnaments.createDivider());
        if (builderGateDivider) builderGateDivider.replaceWith(window.ViccsOrnaments.createDivider());
    }

    function send(eventName, payload = {}) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(eventName, JSON.stringify(payload));
            }
        } catch (_) {}
    }

    function showFeedback(message, isError = false) {
        if (!message) return;
        if (feedbackTimer) clearTimeout(feedbackTimer);
        feedbackEl.textContent = String(message);
        feedbackEl.classList.toggle('error', Boolean(isError));
        feedbackEl.classList.remove('hidden');
        feedbackTimer = setTimeout(() => {
            feedbackEl.classList.add('hidden');
        }, 4500);

        if (spellsModalOpen && spellsModalFeedback) {
            if (spellsFeedbackTimer) clearTimeout(spellsFeedbackTimer);
            spellsModalFeedback.textContent = String(message);
            spellsModalFeedback.classList.toggle('error', Boolean(isError));
            spellsModalFeedback.classList.remove('hidden');
            spellsFeedbackTimer = setTimeout(() => {
                spellsModalFeedback.classList.add('hidden');
            }, 4500);
        }

        if (builderGateOpen && builderGateFeedback) {
            if (builderGateFeedbackTimer) clearTimeout(builderGateFeedbackTimer);
            builderGateFeedback.textContent = String(message);
            builderGateFeedback.classList.toggle('error', Boolean(isError));
            builderGateFeedback.classList.remove('hidden');
            builderGateFeedbackTimer = setTimeout(() => {
                builderGateFeedback.classList.add('hidden');
            }, 4500);
        }
    }

    function copyTextSafe(text) {
        if (!text) return false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                void navigator.clipboard.writeText(text);
            }
        } catch (_) {}
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    }

    function applyHouse(house) {
        if (!house) return;
        if (window.ViccsOrnaments) {
            emblem.src = window.ViccsOrnaments.houseEmblemUrl(house);
            emblem.classList.remove('hidden');
        } else {
            document.documentElement.setAttribute('data-house-theme', String(house).toLowerCase());
        }
    }

    function switchTab(tabId) {
        activeTab = tabPanels[tabId] ? tabId : 'powers';
        for (const btn of tabButtons) {
            btn.setAttribute('aria-selected', String(btn.dataset.tab === activeTab));
        }
        for (const [id, el] of Object.entries(tabPanels)) {
            el.classList.toggle('hidden', id !== activeTab);
        }
        if (activeTab === 'players') send('action', { action: 'refresh-players' });
        if (activeTab === 'teleports') {
            send('action', { action: 'refresh-players' });
            renderTeleports();
        }
        if (activeTab === 'coords') send('action', { action: 'refresh-coords' });
        if (activeTab === 'gringotts') {
            renderGringotts();
            send('action', { action: 'gringotts-list' });
        }
    }

    function renderStates() {
        const setBadge = (el, active) => {
            el.textContent = active ? 'Ativo' : 'Desligado';
            el.classList.toggle('active', Boolean(active));
        };
        setBadge(badgeGod, states.godMode);
        setBadge(badgeNoclip, states.noclip);
        setBadge(badgeWall, states.wallLines);

        btnToggleGod.textContent = states.godMode ? 'Desativar God Powers' : 'Ativar God Powers';
        btnToggleNoclip.textContent = states.noclip ? 'Desativar NoClip' : 'Ativar NoClip';
        btnToggleWall.textContent = states.wallLines ? 'Desativar Wall Lines' : 'Ativar Wall Lines';

        btnToggleGod.disabled = !capabilities.has('admin.god');
        btnToggleNoclip.disabled = !capabilities.has('admin.noclip');
        btnToggleWall.disabled = !capabilities.has('admin.walllines');
        if (btnTestWandCeremony) {
            btnTestWandCeremony.disabled = !capabilities.has('admin.quests.testWand');
        }
        if (btnOpenSpellsModal) {
            btnOpenSpellsModal.disabled = !capabilities.has('admin.spells.manage');
        }
        const canOpenPolyzone = (isBootstrapped || actorRoleKey === 'super_admin') && capabilities.has('admin.zones.manage');
        if (cardPolyzoneSuper) {
            cardPolyzoneSuper.classList.toggle('hidden', !canOpenPolyzone);
        }
        if (btnOpenPolyzone) {
            btnOpenPolyzone.disabled = !canOpenPolyzone;
        }
        const canOpenBuilder = capabilities.has('admin.panel');
        if (cardBuilder) {
            cardBuilder.classList.toggle('hidden', !canOpenBuilder);
        }
        if (btnOpenBuilder) {
            btnOpenBuilder.disabled = !canOpenBuilder;
        }
        const canReviewBuilder = isBootstrapped || actorRoleKey === 'super_admin';
        if (cardBuilderRequestsSuper) {
            cardBuilderRequestsSuper.classList.toggle('hidden', !canReviewBuilder);
        }
        const canGringotts = capabilities.has('admin.gringotts.manage');
        const grgTabBtn = tabButtons.find((b) => b?.dataset?.tab === 'gringotts');
        if (grgTabBtn) grgTabBtn.classList.toggle('hidden', !canGringotts);
        if (btnGringottsGive) btnGringottsGive.disabled = !canGringotts;
        if (btnGringottsTake) btnGringottsTake.disabled = !canGringotts;
        if (btnGringottsConsult) btnGringottsConsult.disabled = !canGringotts;

        quickPills.textContent = '';
        const items = [
            { label: 'God', on: states.godMode },
            { label: 'NoClip', on: states.noclip },
            { label: 'Wall', on: states.wallLines },
        ];
        for (const it of items) {
            const span = document.createElement('span');
            span.className = `state-pill${it.on ? ' active' : ''}`;
            span.textContent = `${it.label}: ${it.on ? 'ON' : 'OFF'}`;
            quickPills.appendChild(span);
        }
    }

    function renderPlayers() {
        const query = String(inpPlayerSearch.value || '').trim().toLowerCase();
        const filtered = players.filter((p) => {
            if (!query) return true;
            const hay = `${p.playerId} ${p.nickname} ${p.characterName || ''} ${p.characterId || ''} ${p.houseLabel || ''} ${p.areaId || ''}`.toLowerCase();
            return hay.includes(query);
        });

        playersCount.textContent = `${filtered.length} de ${players.length} jogador(es) online`;
        playersList.textContent = '';

        // Atualiza selects das abas Inspecionar, Teleporte por Coordenadas e Teleports de Mapas
        const prevSelected = selInspectPlayer.value;
        const prevTpTarget = selTpCoordsTarget ? selTpCoordsTarget.value : '';
        const prevPresetTarget = selTpPresetTarget ? selTpPresetTarget.value : '';
        const prevWandTarget = selTestWandTarget ? selTestWandTarget.value : '';
        const prevSpellsTarget = selSpellsTarget ? selSpellsTarget.value : '';
        selInspectPlayer.textContent = '';
        if (selTpCoordsTarget) selTpCoordsTarget.textContent = '';
        if (selTpPresetTarget) selTpPresetTarget.textContent = '';
        if (selTestWandTarget) selTestWandTarget.textContent = '';
        if (selSpellsTarget) selSpellsTarget.textContent = '';
        for (const p of players) {
            const opt = document.createElement('option');
            opt.value = String(p.playerId);
            opt.textContent = `#${p.playerId} · ${p.characterName || p.nickname}${p.characterId ? ` (Char #${p.characterId})` : ' (Sem personagem)'}`;
            selInspectPlayer.appendChild(opt);

            if (selTpCoordsTarget) {
                const tpOpt = document.createElement('option');
                tpOpt.value = String(p.playerId);
                tpOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTpCoordsTarget.appendChild(tpOpt);
            }
            if (selTpPresetTarget) {
                const presetOpt = document.createElement('option');
                presetOpt.value = String(p.playerId);
                presetOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTpPresetTarget.appendChild(presetOpt);
            }
            if (selTestWandTarget) {
                const wandOpt = document.createElement('option');
                wandOpt.value = String(p.playerId);
                wandOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTestWandTarget.appendChild(wandOpt);
            }
            if (selSpellsTarget) {
                const spOpt = document.createElement('option');
                spOpt.value = String(p.playerId);
                spOpt.textContent = `${p.isSelf ? 'Você · ' : ''}${p.characterName || p.nickname} (#${p.playerId})`;
                selSpellsTarget.appendChild(spOpt);
            }
        }
        if (prevSelected && players.some((p) => String(p.playerId) === prevSelected)) {
            selInspectPlayer.value = prevSelected;
        }
        if (selTpCoordsTarget && prevTpTarget && players.some((p) => String(p.playerId) === prevTpTarget)) {
            selTpCoordsTarget.value = prevTpTarget;
        }
        if (selTpPresetTarget && prevPresetTarget && players.some((p) => String(p.playerId) === prevPresetTarget)) {
            selTpPresetTarget.value = prevPresetTarget;
        }
        if (selTestWandTarget && prevWandTarget && players.some((p) => String(p.playerId) === prevWandTarget)) {
            selTestWandTarget.value = prevWandTarget;
        }
        if (selSpellsTarget) {
            if (playerSpellsData?.targetPlayerId && players.some((p) => Number(p.playerId) === Number(playerSpellsData.targetPlayerId))) {
                selSpellsTarget.value = String(playerSpellsData.targetPlayerId);
            } else if (prevSpellsTarget && players.some((p) => String(p.playerId) === prevSpellsTarget)) {
                selSpellsTarget.value = prevSpellsTarget;
            }
        }
        renderTeleports();

        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum jogador encontrado com esse filtro.';
            playersList.appendChild(empty);
            return;
        }

        const canTpTo = capabilities.has('admin.teleport.to');
        const canTpMe = capabilities.has('admin.teleport.me');
        const canInspect = capabilities.has('admin.inspect.inventory');
        const canRevive = capabilities.has('admin.revive');
        const canResetCreation = capabilities.has('admin.characters.resetCreation');
        const canManageRoles = capabilities.has('admin.roles.manage');
        const canManageSpells = capabilities.has('admin.spells.manage');
        if (btnReviveAll) btnReviveAll.disabled = !capabilities.has('admin.revive.all') || !players.length;

        const isActorSuper = isBootstrapped || actorRoleKey === 'super_admin';

        for (const p of filtered) {
            const row = document.createElement('article');
            row.className = 'player-row';

            const info = document.createElement('div');
            info.className = 'player-main';

            const nameRow = document.createElement('div');
            nameRow.className = 'player-name-row';

            const nameEl = document.createElement('div');
            nameEl.className = 'player-name';
            nameEl.textContent = `${p.characterName || p.nickname} (#${p.playerId})${p.isSelf ? ' · Você' : ''}`;

            const targetRoleKey = String(p.roleKey || 'user');
            const roleBadge = document.createElement('span');
            roleBadge.className = `state-pill role-pill role-${targetRoleKey}`;
            roleBadge.textContent = p.roleLabel || 'Usuário';

            nameRow.append(nameEl, roleBadge);

            const metaEl = document.createElement('div');
            metaEl.className = 'player-meta';
            const flags = [
                p.houseLabel,
                p.characterId ? `Char #${p.characterId}` : 'Sem personagem',
                p.areaId || 'Sem área',
                `VW ${p.virtualWorld}`,
                `${p.ping}ms`,
            ];
            if (p.discordId) flags.push(`Discord ${p.discordId}`);
            if (p.dead) flags.push('CAÍDO');
            if (p.godActive) flags.push('GOD');
            if (p.noclipActive) flags.push('NOCLIP');
            metaEl.textContent = flags.join(' · ');

            info.append(nameRow, metaEl);

            const actions = document.createElement('div');
            actions.className = 'player-actions';

            const mkBtn = (label, cls, disabled, onClick) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `${cls} btn-compact`;
                b.textContent = label;
                b.disabled = Boolean(disabled);
                b.addEventListener('click', onClick);
                return b;
            };

            actions.appendChild(mkBtn('Ir até', 'btn-secondary', !canTpTo || p.isSelf, () => {
                send('action', { action: 'teleport-to', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Trazer até mim', 'btn-secondary', !canTpMe || p.isSelf, () => {
                send('action', { action: 'teleport-me', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn(p.dead ? 'Reviver (Caído)' : 'Reviver & Curar', 'btn-secondary', !canRevive, () => {
                send('action', { action: 'revive-player', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Inspecionar', 'btn-primary', !canInspect || !p.characterId, () => {
                selInspectPlayer.value = String(p.playerId);
                switchTab('inspect');
                send('action', { action: 'inspect-inventory', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Magias', 'btn-primary', !canManageSpells || !p.characterId, () => {
                openSpellsModal(p.playerId);
            }));

            if (canManageRoles && !p.isSelf) {
                const targetLockedForActor = !isActorSuper && (targetRoleKey === 'admin' || targetRoleKey === 'super_admin');
                const roleGroup = document.createElement('div');
                roleGroup.className = 'role-assign-group';

                const selRole = document.createElement('select');
                selRole.className = 'arcane-select role-select';
                selRole.setAttribute('aria-label', `Cargo de ${p.characterName || p.nickname}`);
                selRole.disabled = targetLockedForActor;
                for (const r of roleOptions) {
                    const opt = document.createElement('option');
                    opt.value = r.key;
                    opt.textContent = r.label;
                    if (!isActorSuper && (r.key === 'admin' || r.key === 'super_admin')) {
                        opt.disabled = true;
                    }
                    if (r.key === targetRoleKey) opt.selected = true;
                    selRole.appendChild(opt);
                }

                const btnApplyRole = mkBtn('Aplicar Cargo', 'btn-primary', targetLockedForActor, () => {
                    send('action', {
                        action: 'set-player-role',
                        targetId: p.playerId,
                        roleKey: selRole.value,
                    });
                });
                roleGroup.append(selRole, btnApplyRole);
                actions.appendChild(roleGroup);
            }

            const isConfirmingReset = Number(pendingResetTargetId) === Number(p.playerId);
            actions.appendChild(mkBtn(
                isConfirmingReset ? 'Confirmar Reset?' : 'Reiniciar Criação',
                isConfirmingReset ? 'btn-warning confirming' : 'btn-warning',
                !canResetCreation,
                () => {
                    if (Number(pendingResetTargetId) !== Number(p.playerId)) {
                        pendingResetTargetId = p.playerId;
                        if (pendingResetTimer) clearTimeout(pendingResetTimer);
                        pendingResetTimer = setTimeout(() => {
                            pendingResetTargetId = null;
                            renderPlayers();
                        }, 6000);
                        renderPlayers();
                        showFeedback(`Clique novamente em "Confirmar Reset?" para reiniciar a criação de ${p.characterName || p.nickname} (#${p.playerId}) mantendo a chave do site vinculada.`, false);
                        return;
                    }
                    pendingResetTargetId = null;
                    if (pendingResetTimer) {
                        clearTimeout(pendingResetTimer);
                        pendingResetTimer = null;
                    }
                    send('action', { action: 'reset-character-creation', targetId: p.playerId });
                },
            ));

            row.append(info, actions);
            playersList.appendChild(row);
        }
    }

    function renderWaypoint() {
        const canWaypoint = capabilities.has('admin.teleport.waypoint');
        const hasWp = Boolean(waypointData && Number.isFinite(Number(waypointData.x)));
        if (badgeWaypoint) {
            badgeWaypoint.textContent = hasWp ? 'Marcado' : 'Sem Marcação';
            badgeWaypoint.classList.toggle('active', hasWp);
        }
        if (lblWaypointInfo) {
            if (!hasWp) {
                lblWaypointInfo.textContent = 'Nenhuma marcação ativa no mapa do jogo.';
            } else {
                const x = Math.round(Number(waypointData.x) * 100) / 100;
                const y = Math.round(Number(waypointData.y) * 100) / 100;
                const z = Math.round(Number(waypointData.z) * 100) / 100;
                const details = [
                    waypointData.target ? `Ícone: ${waypointData.target}` : 'Ponto livre no mapa',
                    waypointData.areaId ? `Área: ${waypointData.areaId}` : null,
                    `(${x}, ${y}, ${z})`,
                ].filter(Boolean);
                lblWaypointInfo.textContent = details.join(' · ');
            }
        }
        if (btnTpWaypoint) {
            btnTpWaypoint.disabled = !canWaypoint || !hasWp;
        }
        if (btnTpCoords) {
            btnTpCoords.disabled = !capabilities.has('admin.teleport.coords');
        }
        syncCopyAllCoordsButton();
    }

    function tryApplyQuickPaste(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return;
        let x;
        let y;
        let z;
        if (text.startsWith('{')) {
            try {
                const parsed = JSON.parse(text);
                const pos = parsed.position && typeof parsed.position === 'object' ? parsed.position : parsed;
                x = Number(pos.x);
                y = Number(pos.y);
                z = Number(pos.z);
            } catch (_) {}
        } else {
            const parts = text.split(/[\s,;]+/).filter(Boolean);
            if (parts.length >= 3) {
                x = Number(parts[0]);
                y = Number(parts[1]);
                z = Number(parts[2]);
            }
        }
        if ([x, y, z].every(Number.isFinite)) {
            inpTpX.value = String(x);
            inpTpY.value = String(y);
            inpTpZ.value = String(z);
        }
    }

    function formatAllCoordsCopyText(data, waypoint) {
        const blocks = [];
        const entries = Array.isArray(data?.entries) ? data.entries : [];
        for (const entry of entries) {
            if (!entry?.copyText) continue;
            blocks.push(`[${entry.label || entry.id}]\n${entry.copyText}`);
        }
        if (waypoint?.active && waypoint?.position) {
            blocks.push(`[Marcação no Mapa]\n${JSON.stringify({
                position: waypoint.position,
                areaId: waypoint.areaId || null,
            })}`);
        }
        return blocks.join('\n\n');
    }

    function syncCopyAllCoordsButton() {
        if (!btnCopyAllCoords) return;
        btnCopyAllCoords.disabled = !formatAllCoordsCopyText(coordsData, waypointData);
    }

    function renderCoords() {
        renderWaypoint();
        syncCopyAllCoordsButton();
        coordsGrid.textContent = '';
        const entries = coordsData?.entries || [];
        if (!entries.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Aguardando telemetria de coordenadas...';
            coordsGrid.appendChild(empty);
            return;
        }

        for (const entry of entries) {
            const card = document.createElement('article');
            card.className = 'coord-card';

            const head = document.createElement('div');
            head.className = 'coord-head';

            const lbl = document.createElement('span');
            lbl.className = 'coord-label';
            lbl.textContent = entry.label;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-secondary btn-copy';
            btn.textContent = 'Copiar';
            btn.disabled = !entry.copyText;
            btn.addEventListener('click', () => {
                const ok = copyTextSafe(entry.copyText);
                btn.textContent = ok ? 'Copiado!' : 'Selecionado';
                showFeedback(`${entry.label} copiado para a área de transferência.`);
                setTimeout(() => { btn.textContent = 'Copiar'; }, 1400);
            });

            head.append(lbl, btn);

            const val = document.createElement('pre');
            val.className = 'coord-value';
            val.textContent = entry.value || '-';

            card.append(head, val);
            coordsGrid.appendChild(card);
        }
    }

    function renderInspect() {
        inspectContent.textContent = '';
        if (!inspectionData || !inspectionData.target) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Selecione um jogador conectado e clique em Inspecionar.';
            inspectContent.appendChild(empty);
            return;
        }

        const t = inspectionData.target;
        const s = inspectionData.summary || {};
        const filter = String(inpInspectFilter.value || '').trim().toLowerCase();

        const summaryGrid = document.createElement('div');
        summaryGrid.className = 'inspect-summary';
        const stats = [
            ['Personagem', `${t.characterName || t.nickname} (#${t.playerId})`],
            ['Casa / CharID', `${t.houseLabel} · Char #${t.characterId || '-'}`],
            ['Slots & Peso', `${s.usedSlots}/${s.totalSlots} slots · ${s.weight || 0}/${s.maxWeight || 0} kg`],
            ['Gringotes / Varinha', `${s.galleons !== null ? `${s.galleons} Galeões` : '—'} · ${s.wandSummary || 'Sem varinha'}`],
        ];
        for (const [k, v] of stats) {
            const box = document.createElement('div');
            box.className = 'stat-box';
            const sk = document.createElement('span');
            sk.textContent = k;
            const sv = document.createElement('strong');
            sv.textContent = v;
            box.append(sk, sv);
            summaryGrid.appendChild(box);
        }
        inspectContent.appendChild(summaryGrid);

        const cols = document.createElement('div');
        cols.className = 'inspect-columns';

        const buildSection = (title, items, mapper) => {
            const sec = document.createElement('section');
            sec.className = 'inspect-section';
            const h3 = document.createElement('h3');
            const filtered = items.filter((it) => {
                if (!filter) return true;
                return JSON.stringify(it).toLowerCase().includes(filter);
            });
            h3.textContent = `${title} (${filtered.length})`;
            sec.appendChild(h3);

            const list = document.createElement('div');
            list.className = 'item-list';
            if (!filtered.length) {
                const emp = document.createElement('div');
                emp.className = 'empty-box';
                emp.textContent = 'Nenhum item encontrado.';
                list.appendChild(emp);
            } else {
                for (const item of filtered) {
                    const mapped = mapper(item);
                    const row = document.createElement('div');
                    row.className = 'item-row';
                    const left = document.createElement('div');
                    const titleEl = document.createElement('div');
                    titleEl.className = 'item-title';
                    titleEl.textContent = mapped.title;
                    const subEl = document.createElement('div');
                    subEl.className = 'item-sub';
                    subEl.textContent = mapped.sub;
                    left.append(titleEl, subEl);
                    const qty = document.createElement('span');
                    qty.className = 'item-qty';
                    qty.textContent = mapped.qty;
                    row.append(left, qty);
                    list.appendChild(row);
                }
            }
            sec.appendChild(list);
            return sec;
        };

        cols.appendChild(buildSection('Itens Customizados', inspectionData.custom || [], (item) => ({
            title: `${item.label} (${item.name})`,
            sub: `Slot ${item.slot} · ${item.category} · ${item.weight} kg`,
            qty: `x${item.amount}`,
        })));

        cols.appendChild(buildSection('Itens Nativos & Vestes', inspectionData.native || [], (item) => ({
            title: `${item.label}`,
            sub: `${item.itemId} · ${item.holder}${item.variation ? ` · ${item.variation}` : ''}${item.equipped ? ' · EQUIPADO' : ''}`,
            qty: `x${item.amount}`,
        })));

        inspectContent.appendChild(cols);
    }

    function foldText(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function getSelectedPresetTargetPlayer() {
        const targetId = selTpPresetTarget?.value ? Number(selTpPresetTarget.value) : null;
        if (targetId) {
            const found = players.find((p) => Number(p.playerId) === targetId);
            if (found) return found;
        }
        return players.find((p) => p.isSelf) || players[0] || null;
    }

    function triggerPresetTeleport(presetId) {
        if (!presetId || isTraveling) return;
        isTraveling = true;
        renderTeleports();
        send('action', {
            action: 'teleport-preset',
            presetId,
            targetId: selTpPresetTarget?.value ? Number(selTpPresetTarget.value) : null,
        });
    }

    function renderTeleports() {
        if (!tpCatalogGrid) return;

        const canMaps = capabilities.has('admin.teleport.maps');
        const targetPlayer = getSelectedPresetTargetPlayer();
        const currentArea = targetPlayer?.areaId || coordsData?.raw?.areaId || 'Desconhecida';
        if (badgeCurrentArea) {
            badgeCurrentArea.textContent = `Área: ${currentArea}`;
            badgeCurrentArea.classList.toggle('active', String(currentArea).toLowerCase() === 'overland');
        }
        if (btnTpReturnHogwarts) {
            btnTpReturnHogwarts.disabled = !canMaps || isTraveling;
            btnTpReturnHogwarts.textContent = isTraveling ? 'Viajando...' : 'Voltar para Hogwarts';
        }

        const list = Array.isArray(teleportCatalog) ? teleportCatalog : [];
        const categoryOrder = [
            { id: 'all', label: 'Todos' },
            { id: 'special', label: 'Azkaban, Beco & Gringotes' },
            { id: 'trials', label: 'Provas & História' },
            { id: 'corridors', label: 'Corredores & Minas' },
            { id: 'dungeons', label: 'Tumbas, Castelos & Cavernas' },
            { id: 'hogwarts', label: 'Hogwarts & Hogsmeade' },
            { id: 'arenas', label: 'Arenas' },
        ];

        const counts = new Map();
        counts.set('all', list.length);
        for (const item of list) {
            counts.set(item.category, (counts.get(item.category) || 0) + 1);
        }

        if (tpCategoryFilters) {
            tpCategoryFilters.textContent = '';
            for (const cat of categoryOrder) {
                const cnt = counts.get(cat.id) || 0;
                if (cat.id !== 'all' && cnt === 0) continue;
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `filter-chip${activeTeleportCategory === cat.id ? ' active' : ''}`;
                chip.setAttribute('aria-pressed', String(activeTeleportCategory === cat.id));
                chip.textContent = `${cat.label} (${cnt})`;
                chip.addEventListener('click', () => {
                    activeTeleportCategory = cat.id;
                    renderTeleports();
                });
                tpCategoryFilters.appendChild(chip);
            }
        }

        const query = foldText(inpTpSearch?.value || '');
        const filtered = list.filter((item) => {
            if (activeTeleportCategory !== 'all' && item.category !== activeTeleportCategory) {
                return false;
            }
            if (!query) return true;
            const hay = foldText([
                item.id,
                item.name,
                item.subtitle,
                item.categoryLabel,
                item.areaId,
                item.map,
                item.place,
                item.coordSummary,
                ...(item.tags || []),
            ].filter(Boolean).join(' '));
            return hay.includes(query);
        });

        const categoryRank = {
            special: 0,
            trials: 1,
            corridors: 2,
            dungeons: 3,
            hogwarts: 4,
            arenas: 5,
        };
        const ordered = [...filtered].sort((a, b) => {
            if (activeTeleportCategory === 'all') {
                const ra = categoryRank[a.category] ?? 9;
                const rb = categoryRank[b.category] ?? 9;
                if (ra !== rb) return ra - rb;
            }
            if (a.isReturnHome !== b.isReturnHome) return a.isReturnHome ? -1 : 1;
            return 0;
        });

        if (tpCatalogCount) {
            tpCatalogCount.textContent = `${ordered.length} de ${list.length} localidade(s)`;
        }

        tpCatalogGrid.textContent = '';
        if (!ordered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhuma localidade encontrada para este filtro.';
            tpCatalogGrid.appendChild(empty);
            return;
        }

        for (const item of ordered) {
            const card = document.createElement('article');
            card.className = `tp-dest-card${item.isReturnHome ? ' is-home' : ''}`;

            const head = document.createElement('div');
            head.className = 'tp-dest-head';

            const titleEl = document.createElement('h3');
            titleEl.className = 'tp-dest-title';
            titleEl.textContent = item.name;

            const badges = document.createElement('div');
            badges.className = 'tp-dest-badges';

            const catBadge = document.createElement('span');
            catBadge.className = 'state-pill';
            catBadge.textContent = item.areaId || (item.method === 'place' ? 'RootLevel' : 'Mapa');
            badges.appendChild(catBadge);

            if (item.requiresMod) {
                const modBadge = document.createElement('span');
                modBadge.className = 'state-pill warn';
                modBadge.textContent = item.requiresMod.label;
                badges.appendChild(modBadge);
            }

            if (item.isReturnHome) {
                const homeBadge = document.createElement('span');
                homeBadge.className = 'state-pill active';
                homeBadge.textContent = 'Hogwarts';
                badges.appendChild(homeBadge);
            }

            head.append(titleEl, badges);

            const descEl = document.createElement('p');
            descEl.className = 'tp-dest-desc';
            descEl.textContent = item.subtitle || item.categoryLabel;

            const specEl = document.createElement('pre');
            specEl.className = 'tp-dest-spec';
            const pathLine = item.map ? item.map : `travelToPlace("${item.place}")`;
            specEl.textContent = `${pathLine}\n${item.coordSummary}`;

            const footer = document.createElement('div');
            footer.className = 'tp-dest-footer';

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'btn-secondary btn-copy';
            copyBtn.textContent = item.position ? 'Copiar XYZ' : 'Copiar Path';
            copyBtn.addEventListener('click', () => {
                const copyValue = item.position ? JSON.stringify(item.position) : (item.map || item.place || '');
                const ok = copyTextSafe(copyValue);
                copyBtn.textContent = ok ? 'Copiado!' : 'Selecionado';
                showFeedback(`${item.name}: ${copyValue} copiado.`);
                setTimeout(() => {
                    copyBtn.textContent = item.position ? 'Copiar XYZ' : 'Copiar Path';
                }, 1400);
            });

            const goBtn = document.createElement('button');
            goBtn.type = 'button';
            goBtn.className = 'btn-primary btn-compact btn-tp-go';
            goBtn.textContent = isTraveling ? 'Aguarde...' : 'Teleportar';
            goBtn.disabled = !canMaps || isTraveling;
            goBtn.addEventListener('click', () => triggerPresetTeleport(item.id));

            footer.append(copyBtn, goBtn);
            card.append(head, descEl, specEl, footer);
            tpCatalogGrid.appendChild(card);
        }
    }

    function renderGringottsDetail() {
        const canGrg = capabilities.has('admin.gringotts.manage');
        const d = gringottsDetail || gringottsCharacters.find((c) => Number(c.characterId) === Number(selectedGringottsCharId)) || null;
        if (!d) {
            if (gringottsCharName) gringottsCharName.textContent = 'Selecione um Personagem';
            if (gringottsCharMeta) gringottsCharMeta.textContent = 'Escolha um personagem criado na lista (somente personagens ativos).';
            if (gringottsOnlinePill) {
                gringottsOnlinePill.textContent = 'Offline';
                gringottsOnlinePill.classList.remove('active');
            }
            if (gringottsBalance) gringottsBalance.textContent = '— Galeões';
            if (gringottsAccountNumber) gringottsAccountNumber.textContent = 'Cofre: —';
            if (gringottsHouseLabel) gringottsHouseLabel.textContent = 'Casa: —';
            if (btnGringottsGive) btnGringottsGive.disabled = true;
            if (btnGringottsTake) btnGringottsTake.disabled = true;
            return;
        }
        if (gringottsCharName) gringottsCharName.textContent = `${d.name} (Char #${d.characterId})`;
        if (gringottsCharMeta) {
            const metaParts = [
                d.accountId ? `Conta #${d.accountId}` : null,
                d.slot ? `Slot ${d.slot}` : null,
                d.online && d.playerId ? `Online (#${d.playerId})` : 'Offline (banco atualizado diretamente)',
            ].filter(Boolean);
            gringottsCharMeta.textContent = metaParts.join(' · ');
        }
        if (gringottsOnlinePill) {
            gringottsOnlinePill.textContent = d.online ? 'Online' : 'Offline';
            gringottsOnlinePill.classList.toggle('active', Boolean(d.online));
        }
        if (gringottsBalance) gringottsBalance.textContent = `${Number(d.balance || 0)} Galeões`;
        if (gringottsAccountNumber) gringottsAccountNumber.textContent = `Cofre: ${d.bankAccountNumber || (d.bankAccountId ? `GRG-${String(d.bankAccountId).padStart(6, '0')}` : 'Ativo')}`;
        if (gringottsHouseLabel) gringottsHouseLabel.textContent = `Casa: ${d.houseLabel || 'Sem Casa'}`;
        if (btnGringottsGive) btnGringottsGive.disabled = !canGrg;
        if (btnGringottsTake) btnGringottsTake.disabled = !canGrg || Number(d.balance || 0) <= 0;
    }

    function renderGringotts() {
        if (!selGringottsCharacter || !gringottsCharactersList) return;
        const q = String(inpGringottsSearch?.value || '').trim().toLowerCase();
        const filtered = gringottsCharacters.filter((c) => {
            if (!q) return true;
            return `${c.characterId} ${c.name} ${c.houseLabel} ${c.bankAccountNumber || ''}`.toLowerCase().includes(q);
        });
        if (gringottsCount) {
            gringottsCount.textContent = `${filtered.length} de ${gringottsCharacters.length} personagem(ns) ativos`;
        }

        const prevId = selectedGringottsCharId ? String(selectedGringottsCharId) : String(selGringottsCharacter.value || '');
        selGringottsCharacter.textContent = '';
        for (const c of filtered) {
            const opt = document.createElement('option');
            opt.value = String(c.characterId);
            opt.textContent = `${c.online ? '● ' : ''}${c.name} (#${c.characterId}) · ${c.houseLabel} · ${c.balance} G`;
            selGringottsCharacter.appendChild(opt);
        }
        if (filtered.length > 0) {
            const keep = filtered.some((c) => String(c.characterId) === prevId);
            const nextId = keep ? Number(prevId) : Number(filtered[0].characterId);
            selectedGringottsCharId = nextId;
            selGringottsCharacter.value = String(nextId);
        } else {
            selectedGringottsCharId = null;
        }
        try { window.ViccsOrnaments?.enhanceSelects?.(document); } catch (_) { }

        gringottsCharactersList.textContent = '';
        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = gringottsCharacters.length
                ? 'Nenhum personagem ativo corresponde à busca.'
                : 'Nenhum personagem criado ativo encontrado.';
            gringottsCharactersList.appendChild(empty);
            renderGringottsDetail();
            return;
        }

        for (const c of filtered) {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = `gringotts-char-row${Number(selectedGringottsCharId) === Number(c.characterId) ? ' is-selected' : ''}`;
            const main = document.createElement('div');
            main.className = 'gringotts-char-row-main';
            const nameEl = document.createElement('span');
            nameEl.className = 'gringotts-char-row-name';
            nameEl.textContent = `${c.online ? '● ' : ''}${c.name}`;
            const subEl = document.createElement('span');
            subEl.className = 'gringotts-char-row-sub';
            subEl.textContent = `Char #${c.characterId} · ${c.houseLabel}${c.online ? ' · Online' : ' · Offline'}`;
            main.append(nameEl, subEl);
            const balEl = document.createElement('span');
            balEl.className = 'gringotts-char-row-bal';
            balEl.textContent = `${Number(c.balance || 0)} G`;
            row.append(main, balEl);
            row.addEventListener('click', () => {
                selectedGringottsCharId = Number(c.characterId);
                if (selGringottsCharacter) selGringottsCharacter.value = String(c.characterId);
                try { window.ViccsOrnaments?.enhanceSelects?.(document); } catch (_) { }
                gringottsDetail = c;
                renderGringottsDetail();
                renderGringotts();
                send('action', { action: 'gringotts-inspect', characterId: c.characterId });
            });
            gringottsCharactersList.appendChild(row);
        }
        renderGringottsDetail();
    }

    function openPanel(data) {
        const payload = data || {};
        applyHouse(payload.house);
        capabilities = new Set(Array.isArray(payload.capabilities) ? payload.capabilities : []);
        actorRoleKey = String(payload.roleKey || 'user');
        isBootstrapped = Boolean(payload.isBootstrapped);
        if (Array.isArray(payload.roleOptions) && payload.roleOptions.length) {
            roleOptions = payload.roleOptions;
        }
        states = { ...states, ...(payload.states || {}) };
        players = Array.isArray(payload.players) ? payload.players : [];
        coordsData = payload.coords || coordsData;
        waypointData = payload.waypoint !== undefined ? payload.waypoint : waypointData;
        if (Array.isArray(payload.teleportCatalog)) teleportCatalog = payload.teleportCatalog;
        if (Array.isArray(payload.spellsCatalog)) spellsCatalogCache = payload.spellsCatalog;
        if (Array.isArray(payload.gringottsCharacters)) {
            gringottsCharacters = payload.gringottsCharacters;
            gringottsDetail = gringottsCharacters.find((c) => Number(c.characterId) === Number(selectedGringottsCharId)) || gringottsCharacters[0] || null;
        }
        myBuilderRequest = payload.myBuilderRequest || null;
        if (Array.isArray(payload.builderRequests)) builderRequests = payload.builderRequests;
        isTraveling = false;
        if (payload.inspection) inspectionData = payload.inspection;

        subtitle.textContent = `Cargo ativo: ${payload.roleLabel || 'Equipe'} · ${players.length} conectado(s)`;
        if (payload.settings) {
            inpNoclipSpeed.value = String(payload.settings.noclipSpeed || 4500);
            lblNoclipSpeed.textContent = inpNoclipSpeed.value;
            chkNoclipHide.checked = payload.settings.noclipHide !== false;

            const rangeM = Math.round((Number(payload.settings.wallMaxRangeCm) || 25000) / 100);
            inpWallRange.value = String(rangeM);
            lblWallRange.textContent = String(rangeM);

            inpWallFov.value = String(payload.settings.wallFovDeg || 90);
            lblWallFov.textContent = inpWallFov.value;
            chkWallLabels.checked = payload.settings.wallShowLabels !== false;
            kbdShortcut.textContent = payload.settings.shortcutKey || 'F4';
        }

        renderStates();
        renderBuilderRequests();
        renderMyBuilderRequest();
        renderPlayers();
        renderTeleports();
        renderCoords();
        renderInspect();
        renderGringotts();
        switchTab(payload.initialTab || activeTab);

        isOpen = true;
        overlay.classList.remove('hidden');
    }

    function openSpellsModal(targetPlayerId = null) {
        if (!capabilities.has('admin.spells.manage') || !spellsModalBackdrop) return;
        const defaultTarget = players.find((p) => p.isSelf)?.playerId || players[0]?.playerId || null;
        const resolvedId = Number(targetPlayerId || selSpellsTarget?.value || defaultTarget || 0);
        spellsModalOpen = true;
        spellsModalBackdrop.classList.remove('hidden');
        if (selSpellsTarget && resolvedId > 0) {
            selSpellsTarget.value = String(resolvedId);
        }
        renderSpellsModal();
        if (resolvedId > 0) {
            send('action', { action: 'get-player-spells', targetId: resolvedId });
        }
    }

    function closeSpellsModal() {
        spellsModalOpen = false;
        if (spellsModalBackdrop) spellsModalBackdrop.classList.add('hidden');
    }

    function openBuilderGateModal() {
        if (!capabilities.has('admin.panel') || !builderGateBackdrop) return;
        builderGateOpen = true;
        if (inpBuilderPin) inpBuilderPin.value = '';
        if (builderGateFeedback) builderGateFeedback.classList.add('hidden');
        renderMyBuilderRequest();
        builderGateBackdrop.classList.remove('hidden');
        setTimeout(() => {
            try { inpBuilderPin?.focus(); } catch (_) {}
        }, 40);
    }

    function closeBuilderGateModal() {
        builderGateOpen = false;
        if (builderGateBackdrop) builderGateBackdrop.classList.add('hidden');
    }

    function renderMyBuilderRequest() {
        if (!builderMyReqPill || !builderMyReqDetail) return;
        if (!myBuilderRequest) {
            builderMyReqPill.classList.add('hidden');
            builderMyReqDetail.classList.add('hidden');
            return;
        }
        const statusMap = {
            pending: { label: 'Pedido Pendente', cls: 'state-pill warn' },
            approved: { label: 'Senha Aprovada!', cls: 'state-pill active' },
            rejected: { label: 'Pedido Recusado', cls: 'state-pill' },
        };
        const st = statusMap[myBuilderRequest.status] || statusMap.pending;
        builderMyReqPill.className = st.cls;
        builderMyReqPill.textContent = st.label;
        builderMyReqPill.classList.remove('hidden');

        builderMyReqDetail.textContent = `Último pedido (#${myBuilderRequest.id}): senha cadastrada **** · ${myBuilderRequest.reason || 'Acesso ao Build Mode'}`;
        builderMyReqDetail.classList.remove('hidden');
    }

    function renderBuilderRequests() {
        if (!builderRequestsList) return;
        const canReview = isBootstrapped || actorRoleKey === 'super_admin';
        if (!canReview) return;

        const pendingCount = builderRequests.filter((r) => r.status === 'pending').length;
        if (badgeBuilderRequestsCount) {
            badgeBuilderRequestsCount.textContent = `${pendingCount} pendente(s) · ${builderRequests.length} total`;
            badgeBuilderRequestsCount.classList.toggle('warn', pendingCount > 0);
        }

        builderRequestsList.textContent = '';
        if (!builderRequests.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum requerimento de acesso ao Build Mode registrado até o momento.';
            builderRequestsList.appendChild(empty);
            return;
        }

        for (const req of builderRequests) {
            const row = document.createElement('div');
            row.className = `builder-req-row ${req.status || 'pending'}`;
            row.setAttribute('role', 'listitem');

            const info = document.createElement('div');
            info.className = 'builder-req-info';

            const title = document.createElement('div');
            title.className = 'builder-req-title';
            const strongName = document.createElement('strong');
            strongName.textContent = req.accountName || 'Equipe';
            const rolePill = document.createElement('span');
            rolePill.className = 'state-pill';
            rolePill.textContent = `${req.roleLabel || req.roleKey || 'Staff'}`;
            const pinBadge = document.createElement('span');
            pinBadge.className = 'pin-badge';
            pinBadge.textContent = `Senha: ${req.requestedPin || '----'}`;
            const statusPill = document.createElement('span');
            statusPill.className = req.status === 'approved' ? 'state-pill active' : (req.status === 'pending' ? 'state-pill warn' : 'state-pill');
            statusPill.textContent = req.status === 'approved' ? 'Aprovado' : (req.status === 'rejected' ? 'Recusado' : 'Pendente');
            title.append(strongName, rolePill, pinBadge, statusPill);

            const meta = document.createElement('div');
            meta.className = 'builder-req-meta';
            meta.textContent = `Pedido #${req.id} · Conta ID: ${req.accountId ?? '—'} · Sessão #${req.playerId ?? '—'} · Personagem: ${req.characterName || 'Sem Personagem'} (#${req.characterId ?? '—'}) · Casa: ${req.houseLabel || 'Sem Casa'}`;

            const reason = document.createElement('div');
            reason.className = 'builder-req-reason';
            reason.textContent = req.reason || 'Solicitou acesso ao Build Mode pelo Painel F4.';

            info.append(title, meta, reason);
            row.appendChild(info);

            const actions = document.createElement('div');
            actions.className = 'builder-req-actions';
            if (req.status !== 'approved') {
                const btnApprove = document.createElement('button');
                btnApprove.type = 'button';
                btnApprove.className = 'btn-primary btn-compact';
                btnApprove.textContent = 'Aprovar Senha';
                btnApprove.addEventListener('click', () => {
                    send('action', { action: 'review-builder-request', requestId: req.id, decision: 'approved' });
                });
                actions.appendChild(btnApprove);
            }
            if (req.status !== 'rejected') {
                const btnReject = document.createElement('button');
                btnReject.type = 'button';
                btnReject.className = 'btn-secondary btn-compact';
                btnReject.textContent = req.status === 'approved' ? 'Revogar' : 'Recusar';
                btnReject.addEventListener('click', () => {
                    send('action', { action: 'review-builder-request', requestId: req.id, decision: 'rejected' });
                });
                actions.appendChild(btnReject);
            }
            row.appendChild(actions);
            builderRequestsList.appendChild(row);
        }
    }

    function renderSpellsModal() {
        if (!spellsModalGrid || !spellsFilterChips) return;
        const catalog = Array.isArray(playerSpellsData?.catalog) && playerSpellsData.catalog.length
            ? playerSpellsData.catalog
            : spellsCatalogCache;
        const learnedSet = new Set((playerSpellsData?.learnedIds || []).map((s) => String(s).toLowerCase()));
        const targetId = Number(playerSpellsData?.targetPlayerId || selSpellsTarget?.value || 0);
        const canEditTarget = capabilities.has('admin.spells.manage') && targetId > 0 && Boolean(playerSpellsData?.characterId);

        if (spellsModalSummary) {
            spellsModalSummary.textContent = playerSpellsData?.targetName
                ? `Alvo: ${playerSpellsData.targetName}${playerSpellsData.isSelf ? ' (Você)' : ''} · ${learnedSet.size} feitiço(s) aprendido(s)`
                : 'Carregando grimório do jogador...';
        }

        const categories = [...new Set(catalog.map((s) => String(s.category || 'Avançada')))];
        const filterDefs = [
            { id: 'all', label: `Todos (${catalog.length})` },
            { id: 'learned', label: `Aprendidos (${catalog.filter((s) => learnedSet.has(s.id.toLowerCase())).length})` },
            { id: 'locked', label: `Bloqueados (${catalog.filter((s) => !learnedSet.has(s.id.toLowerCase())).length})` },
            ...categories.map((cat) => ({ id: `cat:${cat}`, label: cat })),
        ];

        spellsFilterChips.textContent = '';
        for (const f of filterDefs) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `filter-chip spell-filter-chip${activeSpellFilter === f.id ? ' active' : ''}`;
            chip.textContent = f.label;
            chip.addEventListener('click', () => {
                activeSpellFilter = f.id;
                renderSpellsModal();
            });
            spellsFilterChips.appendChild(chip);
        }

        const q = foldText(inpSpellsSearch?.value || '');
        const visibleSpells = catalog.filter((sp) => {
            const isLearned = learnedSet.has(sp.id.toLowerCase());
            if (activeSpellFilter === 'learned' && !isLearned) return false;
            if (activeSpellFilter === 'locked' && isLearned) return false;
            if (activeSpellFilter.startsWith('cat:') && String(sp.category || 'Avançada') !== activeSpellFilter.slice(4)) {
                return false;
            }
            if (!q) return true;
            const hay = foldText(`${sp.id} ${sp.name} ${sp.category} ${sp.description || ''} ${sp.manaCost || 0}`);
            return hay.includes(q);
        });

        visibleSpells.sort((a, b) => {
            const aOn = learnedSet.has(a.id.toLowerCase()) ? 0 : 1;
            const bOn = learnedSet.has(b.id.toLowerCase()) ? 0 : 1;
            if (aOn !== bOn) return aOn - bOn;
            return a.name.localeCompare(b.name, 'pt-BR');
        });

        if (spellsModalCount) {
            spellsModalCount.textContent = `${visibleSpells.length} de ${catalog.length} feitiço(s) exibido(s)`;
        }

        spellsModalGrid.textContent = '';
        if (!visibleSpells.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum feitiço encontrado para este filtro.';
            spellsModalGrid.appendChild(empty);
            return;
        }

        for (const sp of visibleSpells) {
            const isLearned = learnedSet.has(sp.id.toLowerCase());
            const card = document.createElement('article');
            card.className = `spell-admin-card${isLearned ? ' is-learned' : ''}`;
            card.setAttribute('role', 'listitem');

            const head = document.createElement('div');
            head.className = 'spell-admin-head';

            const iconBox = document.createElement('div');
            iconBox.className = 'spell-admin-icon-box';
            const fallbackGlyph = document.createElement('span');
            fallbackGlyph.className = 'spell-admin-glyph hidden';
            fallbackGlyph.textContent = sp.name.slice(0, 2).toUpperCase();
            const img = document.createElement('img');
            img.className = 'spell-admin-icon';
            img.src = sp.icon || '';
            img.alt = sp.name;
            img.addEventListener('error', () => {
                img.classList.add('hidden');
                fallbackGlyph.classList.remove('hidden');
            });
            if (!sp.icon) {
                img.classList.add('hidden');
                fallbackGlyph.classList.remove('hidden');
            }
            iconBox.append(img, fallbackGlyph);

            const titleCol = document.createElement('div');
            titleCol.className = 'spell-admin-titles';
            const nameEl = document.createElement('h3');
            nameEl.className = 'spell-admin-name';
            nameEl.textContent = sp.name;

            const metaLine = document.createElement('div');
            metaLine.className = 'spell-admin-meta';
            const catSpan = document.createElement('span');
            catSpan.textContent = sp.category || 'Arcana';
            const statusPill = document.createElement('span');
            statusPill.className = `state-pill${isLearned ? ' active' : ''}`;
            statusPill.textContent = isLearned ? 'Aprendido' : 'Bloqueado';
            metaLine.append(catSpan, statusPill);

            titleCol.append(nameEl, metaLine);
            head.append(iconBox, titleCol);

            const descEl = document.createElement('p');
            descEl.className = 'spell-admin-desc';
            descEl.textContent = sp.description || 'Feitiço disponível no mundo bruxo.';

            const footer = document.createElement('div');
            footer.className = 'spell-admin-footer';

            const statsSpan = document.createElement('span');
            statsSpan.className = 'spell-admin-stats';
            statsSpan.textContent = `${Number(sp.manaCost) || 0} Mana · ${Number(sp.cooldownSeconds) || 0}s CD`;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = isLearned ? 'btn-warning btn-compact spell-admin-btn' : 'btn-primary btn-compact spell-admin-btn';
            btn.textContent = isLearned ? 'Remover Acesso' : 'Ensinar Feitiço';
            btn.disabled = !canEditTarget;
            btn.addEventListener('click', () => {
                send('action', {
                    action: 'manage-player-spell',
                    targetId,
                    spellId: sp.id,
                    mode: isLearned ? 'revoke' : 'grant',
                });
            });

            footer.append(statsSpan, btn);
            card.append(head, descEl, footer);
            spellsModalGrid.appendChild(card);
        }
    }

    function closePanel(notifyClient = true) {
        if (spellsModalOpen) closeSpellsModal();
        if (builderGateOpen) closeBuilderGateModal();
        if (!isOpen) return;
        isOpen = false;
        overlay.classList.add('hidden');
        if (notifyClient) send('close');
    }

    for (const btn of tabButtons) {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    }

    document.getElementById('btn-admin-close').addEventListener('click', () => closePanel(true));

    btnToggleGod.addEventListener('click', () => {
        send('action', { action: 'toggle-god', enabled: !states.godMode });
    });

    btnToggleNoclip.addEventListener('click', () => {
        send('action', {
            action: 'toggle-noclip',
            enabled: !states.noclip,
            speed: Number(inpNoclipSpeed.value) || 4500,
            hideFromPlayers: chkNoclipHide.checked,
        });
    });

    btnToggleWall.addEventListener('click', () => {
        send('action', {
            action: 'toggle-wall',
            enabled: !states.wallLines,
            maxRangeCm: (Number(inpWallRange.value) || 250) * 100,
            fovDeg: Number(inpWallFov.value) || 90,
            showLabels: chkWallLabels.checked,
        });
    });

    inpNoclipSpeed.addEventListener('input', () => {
        lblNoclipSpeed.textContent = inpNoclipSpeed.value;
    });

    const syncWallVisuals = () => {
        lblWallRange.textContent = inpWallRange.value;
        lblWallFov.textContent = inpWallFov.value;
        if (states.wallLines) {
            send('action', {
                action: 'update-wall-settings',
                maxRangeCm: (Number(inpWallRange.value) || 250) * 100,
                fovDeg: Number(inpWallFov.value) || 90,
                showLabels: chkWallLabels.checked,
            });
        }
    };
    inpWallRange.addEventListener('input', syncWallVisuals);
    inpWallFov.addEventListener('input', syncWallVisuals);
    chkWallLabels.addEventListener('change', syncWallVisuals);

    inpPlayerSearch.addEventListener('input', renderPlayers);
    if (btnReviveAll) {
        btnReviveAll.addEventListener('click', () => {
            send('action', { action: 'revive-all' });
        });
    }
    document.getElementById('btn-refresh-players').addEventListener('click', () => {
        send('action', { action: 'refresh-players' });
    });
    document.getElementById('btn-refresh-coords').addEventListener('click', () => {
        send('action', { action: 'refresh-coords' });
    });
    if (btnCopyAllCoords) {
        btnCopyAllCoords.addEventListener('click', () => {
            const payloadText = formatAllCoordsCopyText(coordsData, waypointData);
            if (!payloadText) {
                showFeedback('Nenhuma coordenada disponível para copiar.', true);
                return;
            }
            const ok = copyTextSafe(payloadText);
            btnCopyAllCoords.textContent = ok ? 'Copiado!' : 'Selecionado';
            showFeedback('Todas as coordenadas disponíveis foram copiadas para a área de transferência.');
            setTimeout(() => { btnCopyAllCoords.textContent = 'Copiar Todas'; }, 1400);
        });
    }
    if (inpTpPaste) {
        inpTpPaste.addEventListener('input', () => tryApplyQuickPaste(inpTpPaste.value));
    }
    if (btnTpCoords) {
        btnTpCoords.addEventListener('click', () => {
            const rawPaste = String(inpTpPaste?.value || '').trim();
            const hasManual = inpTpX?.value !== '' && inpTpY?.value !== '' && inpTpZ?.value !== '';
            const coords = hasManual
                ? { x: Number(inpTpX.value), y: Number(inpTpY.value), z: Number(inpTpZ.value) }
                : rawPaste;
            send('action', {
                action: 'teleport-coords',
                coords,
                inMeters: Boolean(chkTpMeters?.checked),
                targetId: selTpCoordsTarget?.value ? Number(selTpCoordsTarget.value) : null,
            });
        });
    }
    if (btnTpWaypoint) {
        btnTpWaypoint.addEventListener('click', () => {
            send('action', { action: 'teleport-waypoint' });
        });
    }
    if (btnTpReturnHogwarts) {
        btnTpReturnHogwarts.addEventListener('click', () => {
            triggerPresetTeleport('hogwarts-courtyard');
        });
    }
    if (btnTestWandCeremony) {
        btnTestWandCeremony.addEventListener('click', () => {
            send('action', {
                action: 'test-ollivanders-wand',
                targetId: selTestWandTarget?.value ? Number(selTestWandTarget.value) : null,
                skipMinigame: Boolean(chkTestWandSkip?.checked),
            });
        });
    }
    if (btnToggleNativeMenu) {
        btnToggleNativeMenu.addEventListener('click', () => {
            send('nativeSettings');
        });
    }
    if (btnOpenPolyzone) {
        btnOpenPolyzone.addEventListener('click', () => {
            send('action', { action: 'open-polyzone' });
        });
    }
    if (btnOpenBuilder) {
        btnOpenBuilder.addEventListener('click', () => {
            openBuilderGateModal();
        });
    }
    if (btnCloseBuilderGate) {
        btnCloseBuilderGate.addEventListener('click', () => closeBuilderGateModal());
    }
    if (builderGateBackdrop) {
        builderGateBackdrop.addEventListener('click', (e) => {
            if (e.target === builderGateBackdrop) closeBuilderGateModal();
        });
    }
    if (btnBuilderUnlock) {
        btnBuilderUnlock.addEventListener('click', () => {
            send('action', { action: 'unlock-builder', pin: String(inpBuilderPin?.value || '').trim() });
        });
    }
    if (inpBuilderPin) {
        inpBuilderPin.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                send('action', { action: 'unlock-builder', pin: String(inpBuilderPin.value || '').trim() });
            }
        });
    }
    if (btnBuilderRequest) {
        btnBuilderRequest.addEventListener('click', () => {
            send('action', {
                action: 'request-builder-access',
                requestedPin: String(inpBuilderReqPin?.value || '').trim(),
                reason: String(inpBuilderReqReason?.value || '').trim(),
            });
        });
    }
    if (btnRefreshBuilderRequests) {
        btnRefreshBuilderRequests.addEventListener('click', () => {
            send('action', { action: 'refresh-builder-requests' });
        });
    }
    if (btnOpenSpellsModal) {
        btnOpenSpellsModal.addEventListener('click', () => openSpellsModal(null));
    }
    if (btnCloseSpellsModal) {
        btnCloseSpellsModal.addEventListener('click', () => closeSpellsModal());
    }
    if (spellsModalBackdrop) {
        spellsModalBackdrop.addEventListener('click', (e) => {
            if (e.target === spellsModalBackdrop) closeSpellsModal();
        });
    }
    if (selSpellsTarget) {
        selSpellsTarget.addEventListener('change', () => {
            const id = Number(selSpellsTarget.value);
            if (id > 0) send('action', { action: 'get-player-spells', targetId: id });
        });
    }
    if (btnRefreshPlayerSpells) {
        btnRefreshPlayerSpells.addEventListener('click', () => {
            const id = Number(selSpellsTarget?.value || 0);
            if (id > 0) send('action', { action: 'get-player-spells', targetId: id });
        });
    }
    if (inpSpellsSearch) {
        inpSpellsSearch.addEventListener('input', renderSpellsModal);
    }
    if (inpTpSearch) {
        inpTpSearch.addEventListener('input', renderTeleports);
    }
    if (selTpPresetTarget) {
        selTpPresetTarget.addEventListener('change', renderTeleports);
    }
    document.getElementById('btn-inspect-load').addEventListener('click', () => {
        const id = Number(selInspectPlayer.value);
        if (id > 0) send('action', { action: 'inspect-inventory', targetId: id });
    });
    inpInspectFilter.addEventListener('input', renderInspect);

    if (inpGringottsSearch) {
        inpGringottsSearch.addEventListener('input', renderGringotts);
    }
    if (selGringottsCharacter) {
        selGringottsCharacter.addEventListener('change', () => {
            const cid = Number(selGringottsCharacter.value);
            if (!cid) return;
            selectedGringottsCharId = cid;
            gringottsDetail = gringottsCharacters.find((c) => Number(c.characterId) === cid) || null;
            renderGringottsDetail();
            renderGringotts();
            send('action', { action: 'gringotts-inspect', characterId: cid });
        });
    }
    if (btnGringottsConsult) {
        btnGringottsConsult.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            if (!cid) {
                showFeedback('Selecione um personagem criado primeiro.', true);
                return;
            }
            send('action', { action: 'gringotts-inspect', characterId: cid });
        });
    }
    if (btnGringottsRefresh) {
        btnGringottsRefresh.addEventListener('click', () => {
            send('action', { action: 'gringotts-list' });
        });
    }
    for (const chip of document.querySelectorAll('.gringotts-chip')) {
        chip.addEventListener('click', () => {
            if (inpGringottsAmount) inpGringottsAmount.value = String(chip.dataset.grgAmt || '50');
        });
    }
    if (btnGringottsGive) {
        btnGringottsGive.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            const amount = Math.trunc(Number(inpGringottsAmount?.value || 0));
            if (!cid) return showFeedback('Selecione um personagem na lista.', true);
            if (!Number.isFinite(amount) || amount <= 0) return showFeedback('Informe uma quantidade positiva de Galeões.', true);
            send('action', {
                action: 'gringotts-give',
                characterId: cid,
                amount,
                reason: String(inpGringottsReason?.value || '').trim(),
            });
        });
    }
    if (btnGringottsTake) {
        btnGringottsTake.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            const amount = Math.trunc(Number(inpGringottsAmount?.value || 0));
            if (!cid) return showFeedback('Selecione um personagem na lista.', true);
            if (!Number.isFinite(amount) || amount <= 0) return showFeedback('Informe uma quantidade positiva de Galeões.', true);
            send('action', {
                action: 'gringotts-take',
                characterId: cid,
                amount,
                reason: String(inpGringottsReason?.value || '').trim(),
            });
        });
    }

    window.addEventListener('viccs:admin:gringottsList', (e) => {
        if (Array.isArray(e.detail?.characters)) {
            gringottsCharacters = e.detail.characters;
            renderGringotts();
        }
    });
    window.addEventListener('viccs:admin:gringottsDetail', (e) => {
        if (e.detail?.detail) {
            gringottsDetail = e.detail.detail;
            selectedGringottsCharId = Number(gringottsDetail.characterId);
            const idx = gringottsCharacters.findIndex((c) => Number(c.characterId) === selectedGringottsCharId);
            if (idx >= 0) gringottsCharacters[idx] = { ...gringottsCharacters[idx], ...gringottsDetail };
            renderGringotts();
        }
    });

    window.addEventListener('viccs:admin:open', (e) => openPanel(e.detail));
    window.addEventListener('viccs:admin:close', () => closePanel(false));
    window.addEventListener('viccs:admin:theme', (e) => applyHouse(e.detail?.house));
    window.addEventListener('viccs:admin:players', (e) => {
        players = Array.isArray(e.detail?.players) ? e.detail.players : [];
        renderPlayers();
    });
    window.addEventListener('viccs:admin:coords', (e) => {
        if (e.detail?.coords) coordsData = e.detail.coords;
        if (e.detail && 'waypoint' in e.detail) waypointData = e.detail.waypoint;
        if (e.detail?.coords || (e.detail && 'waypoint' in e.detail)) renderCoords();
    });
    window.addEventListener('viccs:admin:waypoint', (e) => {
        if (e.detail && 'waypoint' in e.detail) {
            waypointData = e.detail.waypoint;
            renderWaypoint();
        }
    });
    window.addEventListener('viccs:admin:inspect', (e) => {
        if (e.detail?.inspection) {
            inspectionData = e.detail.inspection;
            renderInspect();
        }
    });
    window.addEventListener('viccs:admin:builderRequests', (e) => {
        builderRequests = Array.isArray(e.detail?.requests) ? e.detail.requests : [];
        renderBuilderRequests();
    });
    window.addEventListener('viccs:admin:myBuilderRequest', (e) => {
        myBuilderRequest = e.detail?.request || null;
        renderMyBuilderRequest();
    });
    window.addEventListener('viccs:admin:playerSpells', (e) => {
        if (e.detail?.playerSpells) {
            playerSpellsData = e.detail.playerSpells;
            if (Array.isArray(playerSpellsData.catalog) && playerSpellsData.catalog.length) {
                spellsCatalogCache = playerSpellsData.catalog;
            }
            if (selSpellsTarget && playerSpellsData.targetPlayerId) {
                selSpellsTarget.value = String(playerSpellsData.targetPlayerId);
            }
            renderSpellsModal();
        }
    });
    window.addEventListener('viccs:admin:feedback', (e) => {
        const d = e.detail || {};
        if (!d.pending && isTraveling) {
            isTraveling = false;
            renderTeleports();
        }
        if (d.states) {
            states = { ...states, ...d.states };
            renderStates();
        }
        if (d.message) showFeedback(d.message, d.ok === false);
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'F10' && isOpen) {
            e.preventDefault();
            send('nativeSettings');
            return;
        }
        if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            if (builderGateOpen) {
                closeBuilderGateModal();
            } else if (spellsModalOpen) {
                closeSpellsModal();
            } else {
                closePanel(true);
            }
        }
    });

    send('ready');
})();

