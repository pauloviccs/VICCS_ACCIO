// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Árvore de Talentos Radial UI (CEF + Preview Local)
// Arquivo: ui/app.js
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const CX = 640;
    const CY = 640;
    const MIN_ZOOM = 0.45;
    const MAX_ZOOM = 1.75;

    const HOOK_META = {
        'spells.damageMult': { label: 'Dano de Feitiços', kind: 'pct', posGood: true },
        'spells.pvpDamageMult': { label: 'Dano em Duelo (PvP)', kind: 'pct', posGood: true },
        'spells.healMult': { label: 'Eficiência de Cura', kind: 'pct', posGood: true },
        'spells.manaCostMult': { label: 'Custo de Mana', kind: 'pct', posGood: false },
        'spells.cooldownMult': { label: 'Tempo de Recarga', kind: 'pct', posGood: false },
        'spells.drainMult': { label: 'Dreno Arcano', kind: 'pct', posGood: true },
        'needs.manaMaxBonus': { label: 'Mana Máxima', kind: 'flat', unit: '', posGood: true },
        'needs.manaRegenMult': { label: 'Regeneração de Mana', kind: 'pct', posGood: true },
        'needs.shieldMaxBonus': { label: 'Escudo Máximo', kind: 'flat', unit: '', posGood: true },
        'needs.hungerDecayMult': { label: 'Desgaste de Fome', kind: 'pct', posGood: false },
        'needs.thirstDecayMult': { label: 'Desgaste de Sede', kind: 'pct', posGood: false },
        'xp.sourceMult.spell_learned': { label: 'XP por Feitiço Aprendido', kind: 'pct', posGood: true },
        'xp.sourceMult.lesson_completed': { label: 'XP por Aula Concluída', kind: 'pct', posGood: true },
        'xp.sourceMult.quest_completed': { label: 'XP por Missão Concluída', kind: 'pct', posGood: true },
        'xp.sourceMult.mob_defeated': { label: 'XP por Criatura Derrotada', kind: 'pct', posGood: true },
        'xp.sourceMult.item_collected': { label: 'XP por Coleta', kind: 'pct', posGood: true },
        'broom.speedMult': { label: 'Velocidade na Vassoura', kind: 'pct', posGood: true },
        'broom.upgradeTierBonus': { label: 'Tier de Vassoura', kind: 'flat', unit: ' tier', posGood: true },
        'economy.questBonusPct': { label: 'Galeões em Missões', kind: 'pctRaw', posGood: true },
    };

    const TIER_LABELS = {
        minor: 'Menor',
        notable: 'Notável',
        keystone: 'Chave',
    };

    const isCefHost = Boolean(
        (typeof callEvent === 'function')
        || (typeof window.Web !== 'undefined' && typeof window.Web.emit === 'function')
        || (typeof window.mafiahub !== 'undefined')
        || (typeof window.hmp !== 'undefined' && typeof window.hmp.emit === 'function')
    );

    const els = {
        stage: document.getElementById('canvas-stage'),
        world: document.getElementById('canvas-world'),
        svgRings: document.getElementById('svg-rings'),
        svgSectorLabels: document.getElementById('svg-sector-labels'),
        svgEdges: document.getElementById('svg-edges'),
        nodesLayer: document.getElementById('nodes-layer'),
        sectorBar: document.getElementById('sector-bar'),
        pointsFraction: document.getElementById('points-fraction'),
        pointsFill: document.getElementById('points-fill'),
        pointsAvailable: document.getElementById('points-available-pill'),
        levelPill: document.getElementById('level-pill'),
        personalityChipBtn: document.getElementById('btn-personality-chip'),
        personalityDot: document.getElementById('personality-dot'),
        personalityChipName: document.getElementById('personality-chip-name'),
        toast: document.getElementById('toast-banner'),
        previewTag: document.getElementById('preview-tag'),
        zoomOut: document.getElementById('btn-zoom-out'),
        zoomIn: document.getElementById('btn-zoom-in'),
        zoomReset: document.getElementById('btn-zoom-reset'),
        zoomReadout: document.getElementById('zoom-readout'),
        btnClose: document.getElementById('btn-close'),
        tabNode: document.getElementById('tab-node'),
        tabBuild: document.getElementById('tab-build'),
        panelNode: document.getElementById('panel-node'),
        panelBuild: document.getElementById('panel-build'),
        detailIconWrap: document.getElementById('detail-icon-wrap'),
        detailIcon: document.getElementById('detail-icon'),
        detailSector: document.getElementById('detail-sector'),
        detailTier: document.getElementById('detail-tier'),
        detailCost: document.getElementById('detail-cost'),
        detailName: document.getElementById('detail-name'),
        detailStatus: document.getElementById('detail-status'),
        detailDesc: document.getElementById('detail-desc'),
        detailEffects: document.getElementById('detail-effects'),
        detailTradeoffBox: document.getElementById('detail-tradeoff-box'),
        detailTradeoffText: document.getElementById('detail-tradeoff-text'),
        detailPrereqs: document.getElementById('detail-prereqs'),
        btnUnlock: document.getElementById('btn-unlock'),
        detailUnlockHint: document.getElementById('detail-unlock-hint'),
        buildArchetypeName: document.getElementById('build-archetype-name'),
        buildArchetypeDesc: document.getElementById('build-archetype-desc'),
        buildTags: document.getElementById('build-tags'),
        buildDistBars: document.getElementById('build-dist-bars'),
        buildModsGrid: document.getElementById('build-mods-grid'),
        walletGalleons: document.getElementById('wallet-galleons'),
        btnRespec: document.getElementById('btn-respec'),
    };

    let state = null;
    let selectedNodeId = null;
    let activeSectorFilter = 'all';
    let zoom = 0.62;
    let panX = 0;
    let panY = 6;
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOriginX = 0;
    let dragOriginY = 0;
    let respecConfirmTimer = null;
    let respecArmed = false;
    let toastTimer = null;

    function emitToHost(eventName, payload) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(eventName, JSON.stringify(payload || {}));
                return true;
            }
            if (typeof window.Web !== 'undefined' && typeof window.Web.emit === 'function') {
                window.Web.emit(eventName, payload || {});
                return true;
            }
            if (typeof window.hmp !== 'undefined' && typeof window.hmp.emit === 'function') {
                window.hmp.emit(eventName, payload || {});
                return true;
            }
        } catch (_) {}
        return false;
    }

    function onFromHost(eventName, handler) {
        try {
            if (typeof window.addEventListener === 'function') {
                window.addEventListener(eventName, (ev) => handler(ev?.detail));
            } else if (typeof window.Web !== 'undefined' && typeof window.Web.on === 'function') {
                window.Web.on(eventName, handler);
            } else if (typeof window.hmp !== 'undefined' && typeof window.hmp.on === 'function') {
                window.hmp.on(eventName, handler);
            }
        } catch (_) {}
    }

    function showToast(message, tone) {
        if (!message) return;
        els.toast.textContent = message;
        els.toast.className = 'toast-banner' + (tone === 'error' ? ' is-error' : (tone === 'success' ? ' is-success' : ''));
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            els.toast.classList.add('hidden');
        }, 3200);
    }

    function applyTransform() {
        zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
        els.world.style.transform = `translate(${Math.round(panX)}px, ${Math.round(panY)}px) scale(${zoom.toFixed(3)})`;
        els.zoomReadout.textContent = `${Math.round(zoom * 100)}%`;
    }

    function fitDefaultZoom() {
        const rect = els.stage.getBoundingClientRect();
        const avail = Math.min(rect.width || 920, rect.height || 660);
        zoom = Math.max(0.45, Math.min(0.78, avail / 1380));
        panX = 0;
        panY = -10;
        applyTransform();
    }

    function focusSector(sectorId) {
        activeSectorFilter = sectorId;
        if (sectorId === 'all') {
            fitDefaultZoom();
        } else {
            const sector = (state?.sectors || []).find((s) => s.id === sectorId);
            if (sector) {
                const rad = (sector.angleDeg * Math.PI) / 180;
                const targetZoom = 0.88;
                zoom = targetZoom;
                panX = -Math.cos(rad) * 265 * targetZoom;
                panY = -Math.sin(rad) * 265 * targetZoom;
                applyTransform();
            }
        }
        renderSectorBar();
        renderConstellationHighlight();
    }

    function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    function switchTab(tab) {
        const isNode = tab === 'node';
        els.tabNode.classList.toggle('is-active', isNode);
        els.tabNode.setAttribute('aria-selected', String(isNode));
        els.tabBuild.classList.toggle('is-active', !isNode);
        els.tabBuild.setAttribute('aria-selected', String(!isNode));
        els.panelNode.classList.toggle('hidden', !isNode);
        els.panelBuild.classList.toggle('hidden', isNode);
    }

    function renderStaticSvgRings() {
        els.svgRings.innerHTML = '';
        els.svgSectorLabels.innerHTML = '';
        const rings = [142, 232, 322, 418, 510];
        rings.forEach((r, idx) => {
            els.svgRings.appendChild(svgEl('circle', {
                cx: 0,
                cy: 0,
                r,
                class: idx === 0 || idx === 4 ? 'ring-line ring-line-strong' : 'ring-line',
            }));
        });

        for (const sector of state?.sectors || []) {
            const spokeRad = ((sector.angleDeg + 36) * Math.PI) / 180;
            els.svgRings.appendChild(svgEl('line', {
                x1: Math.cos(spokeRad) * 84,
                y1: Math.sin(spokeRad) * 84,
                x2: Math.cos(spokeRad) * 575,
                y2: Math.sin(spokeRad) * 575,
                class: 'sector-spoke',
            }));

            const lblRad = (sector.angleDeg * Math.PI) / 180;
            const lx = Math.cos(lblRad) * 650;
            const ly = Math.sin(lblRad) * 604;
            const text = svgEl('text', {
                x: Math.round(lx),
                y: Math.round(ly),
                fill: sector.colorBright || sector.color,
                class: 'sector-svg-label',
            });
            text.textContent = sector.label;
            els.svgSectorLabels.appendChild(text);
        }
    }

    function renderEdges() {
        els.svgEdges.innerHTML = '';
        const unlockedSet = new Set(state?.unlockedIds || []);
        const nodeById = new Map((state?.nodes || []).map((n) => [n.id, n]));

        for (const edge of state?.edges || []) {
            const fromUnlocked = unlockedSet.has(edge.from);
            const toUnlocked = unlockedSet.has(edge.to);
            const toNode = nodeById.get(edge.to);
            const isAvail = fromUnlocked && !toUnlocked && toNode?.status === 'available';

            let cls = 'edge-line';
            if (fromUnlocked && toUnlocked) cls += ' is-unlocked';
            else if (isAvail) cls += ' is-available';
            if (activeSectorFilter !== 'all' && edge.sector !== activeSectorFilter) cls += ' is-dimmed';

            els.svgEdges.appendChild(svgEl('line', {
                x1: edge.x1,
                y1: edge.y1,
                x2: edge.x2,
                y2: edge.y2,
                class: cls,
            }));
        }
    }

    function renderNodes() {
        els.nodesLayer.innerHTML = '';
        const sectorMap = new Map((state?.sectors || []).map((s) => [s.id, s]));

        for (const node of state?.nodes || []) {
            const sector = sectorMap.get(node.sector);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.dataset.nodeId = node.id;
            btn.dataset.sector = node.sector;
            btn.style.left = `${CX + node.x}px`;
            btn.style.top = `${CY + node.y}px`;
            btn.style.setProperty('--node-color', sector?.colorBright || '#D89B35');
            btn.setAttribute('aria-label', `${node.name} (${TIER_LABELS[node.tier] || node.tier}, ${node.cost} pt)`);
            btn.title = `${node.name} · ${sector?.label || node.sector} (${node.cost} pt)`;

            let cls = `talent-node tier-${node.tier}`;
            if (node.status === 'unlocked') cls += ' is-unlocked';
            else if (node.status === 'available') cls += ' is-available';
            else if (node.status === 'reachable_no_points') cls += ' is-reachable-no-points';
            if (node.id === selectedNodeId) cls += ' is-selected';
            if (activeSectorFilter !== 'all' && node.sector !== activeSectorFilter) cls += ' is-dimmed';
            btn.className = cls;

            const img = document.createElement('img');
            img.className = 'node-img';
            img.src = `assets/hl/talents/${node.icon}`;
            img.alt = '';
            img.draggable = false;
            btn.appendChild(img);

            const pip = document.createElement('span');
            pip.className = 'node-cost-pip';
            pip.textContent = node.status === 'unlocked' ? '✓' : String(node.cost);
            btn.appendChild(pip);

            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                selectedNodeId = node.id;
                switchTab('node');
                renderConstellationHighlight();
                renderNodeDetail();
            });

            els.nodesLayer.appendChild(btn);
        }
    }

    function renderConstellationHighlight() {
        renderEdges();
        const buttons = els.nodesLayer.querySelectorAll('.talent-node');
        buttons.forEach((btn) => {
            const id = btn.dataset.nodeId;
            const sec = btn.dataset.sector;
            btn.classList.toggle('is-selected', id === selectedNodeId);
            btn.classList.toggle('is-dimmed', activeSectorFilter !== 'all' && sec !== activeSectorFilter);
        });
    }

    function renderSectorBar() {
        els.sectorBar.innerHTML = '';
        const unlockedCounts = {};
        for (const n of state?.nodes || []) {
            if (n.status === 'unlocked') unlockedCounts[n.sector] = (unlockedCounts[n.sector] || 0) + 1;
        }

        const makeBtn = (id, label, color, countLabel) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sector-btn' + (activeSectorFilter === id ? ' is-active' : '');
            if (color) {
                const sw = document.createElement('span');
                sw.className = 'sector-swatch';
                sw.style.background = color;
                b.appendChild(sw);
            }
            const t = document.createElement('span');
            t.textContent = label;
            b.appendChild(t);
            const c = document.createElement('span');
            c.className = 'sector-count';
            c.textContent = countLabel;
            b.appendChild(c);
            b.addEventListener('click', () => focusSector(id));
            return b;
        };

        const totalUnlocked = (state?.unlockedIds || []).length;
        const totalNodes = (state?.nodes || []).length;
        els.sectorBar.appendChild(makeBtn('all', 'Todos', '#F5D276', `${totalUnlocked}/${totalNodes}`));

        for (const s of state?.sectors || []) {
            const totalInSec = (state?.nodes || []).filter((n) => n.sector === s.id).length;
            els.sectorBar.appendChild(makeBtn(s.id, s.shortLabel || s.label, s.colorBright || s.color, `${unlockedCounts[s.id] || 0}/${totalInSec}`));
        }
    }

    function renderHeaderAndFooter() {
        const spent = Number(state?.pointsSpent || 0);
        const earned = Number(state?.pointsEarned || 1);
        const remaining = Number(state?.pointsRemaining || 0);
        const maxPts = Number(state?.maxTalentPoints || 60);
        const level = Number(state?.level || 1);

        els.pointsFraction.textContent = `${spent} / ${maxPts}`;
        els.pointsFill.style.width = `${Math.min(100, Math.round((spent / Math.max(1, maxPts)) * 100))}%`;
        els.pointsAvailable.textContent = remaining === 1 ? '1 disponível' : `${remaining} disponíveis`;
        els.levelPill.textContent = `Nível ${level} (${earned} ganhos)`;

        const pers = state?.personality || {};
        els.personalityChipName.textContent = pers.archetypeLabel || 'Aprendiz em Despertar';
        els.personalityDot.style.background = pers.accentColor || '#F5D276';
        els.personalityDot.style.color = pers.accentColor || '#F5D276';

        const galleons = state?.galleons;
        els.walletGalleons.textContent = galleons !== null && galleons !== undefined && Number.isFinite(Number(galleons))
            ? `${Math.trunc(Number(galleons))} Galeões`
            : '— Galeões';

        const cost = Number(state?.respecCostGalleons || 0);
        resetRespecArm();
        if (spent <= 0) {
            els.btnRespec.disabled = true;
            els.btnRespec.textContent = 'Nada para redefinir';
        } else {
            els.btnRespec.disabled = false;
            els.btnRespec.textContent = `Redefinir (${cost} Galeões)`;
        }
    }

    function resetRespecArm() {
        respecArmed = false;
        if (respecConfirmTimer) {
            clearTimeout(respecConfirmTimer);
            respecConfirmTimer = null;
        }
        els.btnRespec.classList.remove('is-confirm');
    }

    function renderNodeDetail() {
        const nodes = state?.nodes || [];
        const node = nodes.find((n) => n.id === selectedNodeId) || nodes[0];
        if (!node) return;
        selectedNodeId = node.id;

        const sector = (state?.sectors || []).find((s) => s.id === node.sector);
        els.detailIconWrap.className = `node-hero-icon-wrap is-${node.tier}`;
        els.detailIconWrap.style.borderColor = node.status === 'unlocked' ? '#F5D276' : (sector?.color || '#D89B35');
        els.detailIcon.src = `assets/hl/talents/${node.icon}`;
        els.detailSector.textContent = sector?.label || node.sector;
        els.detailSector.style.color = sector?.colorBright || '#F5D276';
        els.detailTier.textContent = TIER_LABELS[node.tier] || node.tier;
        els.detailCost.textContent = `${node.cost} pt${node.cost === 1 ? '' : 's'}`;
        els.detailName.textContent = node.name;
        els.detailDesc.textContent = node.description;

        const statusMap = {
            unlocked: { text: '✓ Desbloqueado', cls: 'is-unlocked' },
            available: { text: '◆ Disponível para desbloqueio', cls: 'is-available' },
            reachable_no_points: { text: '◇ Caminho aberto — pontos insuficientes', cls: 'is-locked' },
            locked: { text: '○ Bloqueado (requer pré-requisito)', cls: 'is-locked' },
        };
        const st = statusMap[node.status] || statusMap.locked;
        els.detailStatus.textContent = st.text;
        els.detailStatus.className = `node-status-line ${st.cls}`;

        els.detailEffects.innerHTML = '';
        for (const eff of node.effectsFormatted || []) {
            const li = document.createElement('li');
            if (eff.isNegative) li.className = 'is-negative';
            li.textContent = eff.text;
            els.detailEffects.appendChild(li);
        }

        if (node.tradeOff) {
            els.detailTradeoffBox.classList.remove('hidden');
            els.detailTradeoffText.textContent = node.tradeOff;
        } else {
            els.detailTradeoffBox.classList.add('hidden');
            els.detailTradeoffText.textContent = '';
        }

        els.detailPrereqs.innerHTML = '';
        if (node.isRoot || !(node.requires || []).length) {
            const li = document.createElement('li');
            li.className = 'is-met';
            li.textContent = '✓ Nó raiz do setor — sem pré-requisito';
            els.detailPrereqs.appendChild(li);
        } else {
            const nodeMap = new Map(nodes.map((n) => [n.id, n]));
            const unlockedSet = new Set(state?.unlockedIds || []);
            for (const reqId of node.requires) {
                const reqNode = nodeMap.get(reqId);
                const met = unlockedSet.has(reqId);
                const li = document.createElement('li');
                li.className = met ? 'is-met' : '';
                li.textContent = `${met ? '✓' : '○'} ${reqNode?.name || reqId}`;
                els.detailPrereqs.appendChild(li);
            }
        }

        if (node.status === 'unlocked') {
            els.btnUnlock.disabled = true;
            els.btnUnlock.textContent = 'Talento Desbloqueado';
            els.detailUnlockHint.textContent = 'Efeito já ativo no seu personagem.';
        } else if (node.status === 'available') {
            els.btnUnlock.disabled = false;
            els.btnUnlock.textContent = `Desbloquear (${node.cost} pt${node.cost === 1 ? '' : 's'})`;
            els.detailUnlockHint.textContent = 'Gasta pontos conquistados por nível.';
        } else {
            els.btnUnlock.disabled = true;
            els.btnUnlock.textContent = 'Bloqueado';
            els.detailUnlockHint.textContent = node.unlockError || 'Desbloqueie o caminho até este nó primeiro.';
        }
    }

    function renderBuildPanel() {
        const pers = state?.personality || {};
        els.buildArchetypeName.textContent = pers.archetypeLabel || 'Aprendiz em Despertar';
        els.buildArchetypeName.style.color = pers.accentColor || '#F5D276';
        els.buildArchetypeDesc.textContent = pers.description || '';

        els.buildTags.innerHTML = '';
        for (const tag of pers.tags || []) {
            const span = document.createElement('span');
            span.className = 'tag-pill';
            span.textContent = tag;
            els.buildTags.appendChild(span);
        }

        els.buildDistBars.innerHTML = '';
        const dist = pers.distribution || {};
        for (const s of state?.sectors || []) {
            const pct = Number(dist[s.id] || 0);
            const row = document.createElement('div');
            row.className = 'dist-row';
            row.innerHTML = `
                <div class="dist-head">
                    <span>${s.label}</span>
                    <strong>${pct}%</strong>
                </div>
                <div class="dist-track">
                    <div class="dist-fill" style="width:${pct}%; background:${s.colorBright || s.color};"></div>
                </div>
            `;
            els.buildDistBars.appendChild(row);
        }

        els.buildModsGrid.innerHTML = '';
        const flat = state?.modifiers?.flat || {};
        const entries = Object.entries(flat).filter(([hook, val]) => {
            const meta = HOOK_META[hook];
            if (!meta) return false;
            return meta.kind === 'pct' ? Math.abs(Number(val) - 1) > 0.001 : Math.abs(Number(val)) > 0.001;
        });

        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.style.fontSize = '12px';
            empty.style.color = '#8F8073';
            empty.textContent = 'Nenhum modificador ativo ainda.';
            els.buildModsGrid.appendChild(empty);
        } else {
            for (const [hook, val] of entries) {
                const meta = HOOK_META[hook];
                const num = Number(val);
                let text;
                let isGood;
                if (meta.kind === 'pct') {
                    const pct = Math.round((num - 1) * 100);
                    text = `${pct > 0 ? '+' : ''}${pct}%`;
                    isGood = meta.posGood ? pct > 0 : pct < 0;
                } else if (meta.kind === 'pctRaw') {
                    text = `${num > 0 ? '+' : ''}${Math.round(num)}%`;
                    isGood = meta.posGood ? num > 0 : num < 0;
                } else {
                    text = `${num > 0 ? '+' : ''}${num}${meta.unit || ''}`;
                    isGood = meta.posGood ? num > 0 : num < 0;
                }
                const row = document.createElement('div');
                row.className = `mod-row ${isGood ? 'is-pos' : 'is-neg'}`;
                row.innerHTML = `<span>${meta.label}</span><strong>${text}</strong>`;
                els.buildModsGrid.appendChild(row);
            }
        }
    }

    function renderAll() {
        if (!state) return;
        renderStaticSvgRings();
        renderHeaderAndFooter();
        renderEdges();
        renderNodes();
        renderSectorBar();
        renderNodeDetail();
        renderBuildPanel();
    }

    function handleUnlockClick() {
        if (!selectedNodeId) return;
        if (isCefHost) {
            emitToHost('viccs:talents:ui:unlock', { nodeId: selectedNodeId });
            return;
        }
        // Fallback interativo em preview local
        const res = mockUnlock(selectedNodeId);
        showToast(res.message, res.ok ? 'success' : 'error');
        renderAll();
    }

    function handleRespecClick() {
        const spent = Number(state?.pointsSpent || 0);
        const cost = Number(state?.respecCostGalleons || 0);
        if (spent <= 0) return;

        if (!respecArmed) {
            respecArmed = true;
            els.btnRespec.classList.add('is-confirm');
            els.btnRespec.textContent = `Confirmar? (${cost} G)`;
            respecConfirmTimer = setTimeout(() => {
                resetRespecArm();
                els.btnRespec.textContent = `Redefinir (${cost} Galeões)`;
            }, 4000);
            return;
        }

        resetRespecArm();
        if (isCefHost) {
            emitToHost('viccs:talents:ui:respec', { currency: 'galleons' });
            return;
        }
        const res = mockRespec();
        showToast(res.message, res.ok ? 'success' : 'error');
        renderAll();
    }

    function bindInteractions() {
        els.btnClose.addEventListener('click', () => {
            if (isCefHost) emitToHost('viccs:talents:ui:close', {});
        });

        window.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                ev.preventDefault();
                if (respecArmed) {
                    resetRespecArm();
                    els.btnRespec.textContent = `Redefinir (${Number(state?.respecCostGalleons || 0)} Galeões)`;
                    return;
                }
                if (isCefHost) emitToHost('viccs:talents:ui:close', {});
            }
        });

        els.tabNode.addEventListener('click', () => switchTab('node'));
        els.tabBuild.addEventListener('click', () => switchTab('build'));
        els.personalityChipBtn.addEventListener('click', () => switchTab('build'));
        els.btnUnlock.addEventListener('click', handleUnlockClick);
        els.btnRespec.addEventListener('click', handleRespecClick);

        els.zoomIn.addEventListener('click', () => { zoom += 0.14; applyTransform(); });
        els.zoomOut.addEventListener('click', () => { zoom -= 0.14; applyTransform(); });
        els.zoomReset.addEventListener('click', () => { activeSectorFilter = 'all'; fitDefaultZoom(); renderSectorBar(); renderConstellationHighlight(); });

        els.stage.addEventListener('wheel', (ev) => {
            ev.preventDefault();
            const delta = ev.deltaY < 0 ? 0.1 : -0.1;
            zoom += delta;
            applyTransform();
        }, { passive: false });

        els.stage.addEventListener('pointerdown', (ev) => {
            if (ev.target.closest('.talent-node, .zoom-controls, .sector-bar')) return;
            dragging = true;
            dragStartX = ev.clientX;
            dragStartY = ev.clientY;
            dragOriginX = panX;
            dragOriginY = panY;
            els.stage.classList.add('is-dragging');
            els.stage.setPointerCapture?.(ev.pointerId);
        });

        els.stage.addEventListener('pointermove', (ev) => {
            if (!dragging) return;
            panX = dragOriginX + (ev.clientX - dragStartX);
            panY = dragOriginY + (ev.clientY - dragStartY);
            applyTransform();
        });

        const endDrag = () => {
            dragging = false;
            els.stage.classList.remove('is-dragging');
        };
        els.stage.addEventListener('pointerup', endDrag);
        els.stage.addEventListener('pointercancel', endDrag);

        window.addEventListener('resize', () => {
            if (activeSectorFilter === 'all') fitDefaultZoom();
        });
    }

    // ─── Standalone Browser Preview Mock (somente fora do CEF) ───
    let mockState = null;

    function buildPreviewState() {
        const sectors = [
            { id: 'core', label: 'Essencial', shortLabel: 'Essencial', angleDeg: -90, color: '#D89B35', colorBright: '#F5D276', archetype: { id: 'aegis_keeper', label: 'Guardião da Égide', description: 'Sustenta duelos longos combinando reserva arcana e escudo sólido.' } },
            { id: 'spells', label: 'Feitiços', shortLabel: 'Feitiços', angleDeg: -18, color: '#7CC4FF', colorBright: '#B8E0FF', archetype: { id: 'arcane_duelist', label: 'Arquimago de Cadência', description: 'Domina o ritmo do combate com feitiços amplificados e recargas curtas.' } },
            { id: 'curses', label: 'Arte das Trevas', shortLabel: 'Trevas', angleDeg: 54, color: '#C84E57', colorBright: '#F08F86', archetype: { id: 'dark_weaver', label: 'Tecelão das Sombras', description: 'Sacrifica segurança por pressão devastadora em duelos.' } },
            { id: 'infiltration', label: 'Furtividade', shortLabel: 'Furtividade', angleDeg: 126, color: '#6FC28B', colorBright: '#A6E6BA', archetype: { id: 'night_runner', label: 'Andarilho dos Ventos', description: 'Privilegia velocidade na vassoura e astúcia de deslocamento.' } },
            { id: 'sanctuary', label: 'Sala Precisa', shortLabel: 'Sala Precisa', angleDeg: 198, color: '#C19BE3', colorBright: '#E4CEF7', archetype: { id: 'sanctuary_scholar', label: 'Erudito da Sala Precisa', description: 'Transforma conhecimento, poções e coleta em crescimento acelerado.' } },
        ];
        const polar = (ang, r, d) => {
            const rad = ((ang + d) * Math.PI) / 180;
            return { x: Math.round(Math.cos(rad) * r), y: Math.round(Math.sin(rad) * r) };
        };
        const mk = (sec, id, tier, r, d, name, desc, icon, req, effects, tradeOff, tags) => {
            const s = sectors.find((x) => x.id === sec);
            const p = polar(s.angleDeg, r, d);
            return {
                id, sector: sec, tier, cost: tier === 'keystone' ? 3 : (tier === 'notable' ? 2 : 1),
                isRoot: req.length === 0, name, description: desc, icon, x: p.x, y: p.y,
                requires: req, effects, tradeOff: tradeOff || null, personalityTags: tags || [],
            };
        };

        const nodes = [
            // Core
            mk('core', 'core_focus_root', 'minor', 142, 0, 'Foco Primordial', 'Estabiliza o fluxo de magia básica, ampliando a reserva máxima de mana.', 'UI_T_Talent_Skill_FocusGain.png', [], { 'needs.manaMaxBonus': 10 }),
            mk('core', 'core_revelio_sense', 'minor', 232, -17, 'Olhar Vigilante', 'A leitura atenta do ambiente amplia a experiência obtida em missões.', 'UI_T_Talent_Core_RevelioUpgrade.png', ['core_focus_root'], { 'xp.sourceMult.quest_completed': 0.06 }),
            mk('core', 'core_dodge_flow', 'minor', 232, 17, 'Respiração Firme', 'Ritmo constante que acelera levemente a regeneração de mana.', 'UI_T_Talent_Core_DodgeFast.png', ['core_focus_root'], { 'needs.manaRegenMult': 0.08 }),
            mk('core', 'core_dodge_am', 'minor', 325, -23, 'Esquiva Canalizada', 'Reduz o desgaste de mana ao sustentar sequências defensivas.', 'UI_T_Talent_Core_DodgeAM.png', ['core_revelio_sense'], { 'spells.manaCostMult': -0.04 }),
            mk('core', 'core_jinx_am', 'minor', 310, 0, 'Postura de Duelo', 'Fortalece o escudo arcano e prepara o corpo contra impactos.', 'UI_T_Talent_Core_JinxAM.png', ['core_revelio_sense'], { 'needs.shieldMaxBonus': 10 }),
            mk('core', 'core_oppugno_weak', 'minor', 325, 23, 'Disciplina de Sobrevivência', 'Raciona a energia vital, reduzindo o ritmo de perda de fome.', 'UI_T_Talent_Core_OppugnoWeak.png', ['core_dodge_flow'], { 'needs.hungerDecayMult': -0.08 }),
            mk('core', 'core_stupefy_aoe', 'minor', 420, -24, 'Experiência de Combate', 'Aprende mais rápido ao superar criaturas perigosas.', 'UI_T_Talent_Core_StupefyAOE.png', ['core_dodge_am'], { 'xp.sourceMult.mob_defeated': 0.08 }),
            mk('core', 'core_duel_deflect', 'notable', 418, -8, 'Bastião da Defesa', 'Rebates precisos fortalecem o escudo e a eficácia de cura.', 'UI_T_Talent_Duel_Deflect1.png', ['core_dodge_am', 'core_jinx_am'], { 'needs.shieldMaxBonus': 18, 'spells.healMult': 0.08, 'spells.pvpDamageMult': -0.04 }, 'Postura defensiva reduz dano em duelo em 4%.'),
            mk('core', 'core_protego_blast', 'notable', 418, 14, 'Reserva Inesgotável', 'Expande a mana máxima e o ritmo de recuperação.', 'UI_T_Talent_Protegoblast.png', ['core_oppugno_weak'], { 'needs.manaMaxBonus': 22, 'needs.manaRegenMult': 0.12, 'xp.sourceMult.lesson_completed': 0.06 }),
            mk('core', 'core_aegis_sovereign', 'keystone', 510, 0, 'Égide Soberana', 'Fortaleza arcana viva, com escudo massivo e recuperação superior.', 'UI_T_Challenge_TierReward_AncientMagicBar.png', ['core_duel_deflect', 'core_protego_blast'], { 'needs.shieldMaxBonus': 35, 'needs.manaRegenMult': 0.22, 'needs.manaMaxBonus': 25, 'broom.speedMult': -0.07 }, 'A densidade da barreira reduz a velocidade na vassoura em 7%.'),
            // Spells
            mk('spells', 'spells_accio_root', 'minor', 142, 0, 'Centelha de Conjuração', 'Aprimora o domínio básico da varinha, aumentando o dano de feitiços.', 'UI_T_Talent_Accio_Mastery.png', [], { 'spells.damageMult': 0.05 }),
            mk('spells', 'spells_levioso', 'minor', 232, -17, 'Levitação Fluida', 'Execução leve que encurta o tempo de recarga entre feitiços.', 'UI_T_Talent_Levioso_Mastery.png', ['spells_accio_root'], { 'spells.cooldownMult': -0.04 }),
            mk('spells', 'spells_depulso', 'minor', 232, 17, 'Pulso de Força', 'Reforça o impacto cinético de magias ofensivas.', 'UI_T_Talent_Depulso_Mastery.png', ['spells_accio_root'], { 'spells.damageMult': 0.06 }),
            mk('spells', 'spells_incendio', 'minor', 325, -23, 'Brasa Econômica', 'Canalização mais limpa que reduz o custo de mana.', 'UI_T_Talent_Incendio_Mastery.png', ['spells_levioso'], { 'spells.manaCostMult': -0.05 }),
            mk('spells', 'spells_confringo', 'minor', 310, 0, 'Estudo de Encantamentos', 'Retém melhor cada lição prática de feitiçaria concluída.', 'UI_T_Talent_Confringo_Mastery.png', ['spells_levioso'], { 'xp.sourceMult.spell_learned': 0.1 }),
            mk('spells', 'spells_diffindo', 'minor', 325, 23, 'Corte de Precisão', 'Ajusta a trajetória do feitiço para ferir melhor em duelo.', 'UI_T_Talent_Diffindo_Mastery.png', ['spells_depulso'], { 'spells.pvpDamageMult': 0.05 }),
            mk('spells', 'spells_expelliarmus', 'minor', 420, -24, 'Cadência de Desarme', 'Reduz o intervalo necessário para encadear um novo feitiço.', 'UI_T_Talent_Expelliarmus_Mastery.png', ['spells_incendio'], { 'spells.cooldownMult': -0.05 }),
            mk('spells', 'spells_glacius', 'notable', 418, -8, 'Maestria Glacial', 'Estende a reserva de mana e aprimora as recargas arcanas.', 'UI_T_Talent_Glacius_Mastery.png', ['spells_incendio', 'spells_confringo'], { 'needs.manaMaxBonus': 18, 'spells.cooldownMult': -0.06, 'spells.manaCostMult': -0.04 }),
            mk('spells', 'spells_bombarda', 'notable', 418, 14, 'Detonação Arcana', 'Sobrecarga violenta que amplifica o dano geral às custas de mais mana.', 'UI_T_Talent_Bombarda_Mastery.png', ['spells_diffindo'], { 'spells.damageMult': 0.14, 'spells.manaCostMult': 0.08 }, 'A sobrecarga eleva o custo de mana em 8%.'),
            mk('spells', 'spells_archmage_keystone', 'keystone', 510, 0, 'Transmutação Suprema', 'Dano brutal e recargas mínimas em fluxo contínuo.', 'UI_T_Talent_Transformation_Mastery.png', ['spells_glacius', 'spells_bombarda'], { 'spells.damageMult': 0.2, 'spells.cooldownMult': -0.1, 'spells.manaCostMult': 0.15, 'needs.shieldMaxBonus': -12 }, 'Exige +15% de custo de mana e reduz o escudo máximo em 12.'),
            // Curses
            mk('curses', 'curses_jinx_root', 'minor', 142, 0, 'Eco da Maldição', 'Encurta levemente a recarga de azarações ofensivas.', 'UI_T_Talent_JinxCooldown.png', [], { 'spells.cooldownMult': -0.04 }),
            mk('curses', 'curses_long', 'minor', 232, -17, 'Marca Persistente', 'Maldições machucam com mais intensidade em duelos.', 'UI_T_Talent_Curse_Long.png', ['curses_jinx_root'], { 'spells.pvpDamageMult': 0.05 }),
            mk('curses', 'curses_health', 'minor', 232, 17, 'Colheita Sombria', 'Aumenta o dreno arcano extraído de feitiços ofensivos.', 'UI_T_Talent_Curse_Health.png', ['curses_jinx_root'], { 'spells.drainMult': 0.06 }),
            mk('curses', 'curses_stupefy', 'minor', 325, -23, 'Caça às Criaturas', 'Derrotar criaturas perigosas rende experiência adicional.', 'UI_T_Talent_CurseStupefy.png', ['curses_long'], { 'xp.sourceMult.mob_defeated': 0.1 }),
            mk('curses', 'curses_blood', 'minor', 310, 0, 'Vínculo de Sangue', 'Intensifica o dano contra alvos expostos à pressão arcana.', 'UI_T_Talent_BloodCurse.png', ['curses_long'], { 'spells.damageMult': 0.06 }),
            mk('curses', 'curses_oppugno_quick', 'minor', 325, 23, 'Sifão Ágil', 'Aprofunda o dreno arcano sem sacrificar a cadência.', 'UI_T_Talent_OppugnoQuick.png', ['curses_health'], { 'spells.drainMult': 0.07 }),
            mk('curses', 'curses_fiendfyre', 'minor', 420, -24, 'Brasa Maldita', 'Eleva o dano bruto com pequeno esforço extra de mana.', 'UI_T_Talent_FiendFyre_Mastery.png', ['curses_stupefy'], { 'spells.damageMult': 0.09, 'spells.manaCostMult': 0.03 }, 'Aumenta o custo de mana em 3%.'),
            mk('curses', 'curses_crucio', 'notable', 418, -8, 'Suplício Arcano', 'Amplia dano em duelo em detrimento da sua própria cura.', 'UI_T_Talent_Crucio_Mastery.png', ['curses_stupefy', 'curses_blood'], { 'spells.pvpDamageMult': 0.14, 'spells.healMult': -0.08 }, 'Reduz sua própria eficiência de cura em 8%.'),
            mk('curses', 'curses_imperio', 'notable', 418, 14, 'Domínio Parasitário', 'Extrai energia vital e mana com mais força.', 'UI_T_Talent_Imperio_Mastery.png', ['curses_oppugno_quick'], { 'spells.drainMult': 0.14, 'needs.manaRegenMult': 0.08, 'spells.manaCostMult': 0.05 }, 'Aumenta o custo de mana em 5%.'),
            mk('curses', 'curses_blood_pact_keystone', 'keystone', 510, 0, 'Pacto da Maldição', 'Dano em duelo e dreno extraordinários com custo severo.', 'UI_T_Talent_Curse_AvadaKedavra.png', ['curses_crucio', 'curses_imperio'], { 'spells.pvpDamageMult': 0.24, 'spells.drainMult': 0.18, 'spells.healMult': -0.18, 'spells.manaCostMult': 0.14 }, 'Reduz cura em 18% e eleva o custo de mana em 14%.'),
            // Infiltration
            mk('infiltration', 'infil_evasion_root', 'minor', 142, 0, 'Passo Silencioso', 'Economiza esforço reduzindo o desgaste de sede.', 'UI_T_Talent_Infil_Evasion1.png', [], { 'needs.thirstDecayMult': -0.06 }),
            mk('infiltration', 'infil_evasion_two', 'minor', 232, -17, 'Aerodinâmica Sutil', 'Melhora o equilíbrio no voo, acelerando a vassoura.', 'UI_T_Talent_Infil_Evasion2.png', ['infil_evasion_root'], { 'broom.speedMult': 0.05 }),
            mk('infiltration', 'infil_swift', 'minor', 232, 17, 'Reflexo Furtivo', 'Agiliza a execução de feitiços de apoio e controle.', 'UI_T_Talent_INF_Swift.png', ['infil_evasion_root'], { 'spells.cooldownMult': -0.04 }),
            mk('infiltration', 'infil_petrificus', 'minor', 325, -23, 'Vento Cortante', 'Incremento adicional na velocidade de deslocamento aéreo.', 'UI_T_Talent_Infil_PetrificusTotalus.png', ['infil_evasion_two'], { 'broom.speedMult': 0.06 }),
            mk('infiltration', 'infil_stupefy_stun', 'minor', 310, 0, 'Rota do Explorador', 'Aprimora experiência recebida ao coletar materiais.', 'UI_T_Talent_StupefyStun.png', ['infil_evasion_two'], { 'xp.sourceMult.item_collected': 0.1 }),
            mk('infiltration', 'infil_aresto', 'minor', 325, 23, 'Pragmatismo de Campo', 'Aumenta o retorno em Galeões ao concluir missões.', 'UI_T_Talent_Aresto_Mastery.png', ['infil_swift'], { 'economy.questBonusPct': 5 }),
            mk('infiltration', 'infil_decendo', 'minor', 420, -24, 'Vigor da Estrada', 'Reduz ainda mais o desgaste de sede em expedições.', 'UI_T_Talent_Decendo_Mastery.png', ['infil_petrificus'], { 'needs.thirstDecayMult': -0.09 }),
            mk('infiltration', 'infil_flipendo', 'notable', 418, -8, 'Ajuste de Vassoura', 'Eleva o tier da vassoura e o ritmo de voo.', 'UI_T_Talent_Flipendo_Mastery.png', ['infil_petrificus', 'infil_stupefy_stun'], { 'broom.upgradeTierBonus': 1, 'broom.speedMult': 0.06 }),
            mk('infiltration', 'infil_loadout_one', 'notable', 418, 14, 'Batedor de Contratos', 'Mais Galeões e XP em missões, fora do duelo direto.', 'UI_T_Gen_SpellLoadouts_1.png', ['infil_aresto'], { 'economy.questBonusPct': 8, 'xp.sourceMult.quest_completed': 0.1, 'spells.damageMult': -0.04 }, 'Foco em contratos reduz o dano bruto de feitiços em 4%.'),
            mk('infiltration', 'infil_phantom_keystone', 'keystone', 510, 0, 'Fantasma dos Céus', 'Velocidade aérea superior e tier extra às custas de escudo.', 'UI_T_Gen_SpellLoadouts_2.png', ['infil_flipendo', 'infil_loadout_one'], { 'broom.speedMult': 0.16, 'broom.upgradeTierBonus': 1, 'needs.thirstDecayMult': -0.14, 'needs.shieldMaxBonus': -18 }, 'Equipamento leve reduz o escudo máximo em 18.'),
            // Sanctuary
            mk('sanctuary', 'sanc_av_root', 'minor', 142, 0, 'Sopro do Santuário', 'Aumenta a eficácia de cura em poções e magias.', 'UI_T_Talent_Sanc_AVPotion.png', [], { 'spells.healMult': 0.06 }),
            mk('sanctuary', 'sanc_edurus', 'minor', 232, -17, 'Preparo Edurus', 'Fortalece o escudo máximo com técnicas defensivas.', 'UI_T_Talent_Sanc_EdurusPotion.png', ['sanc_av_root'], { 'needs.shieldMaxBonus': 12 }),
            mk('sanctuary', 'sanc_maxima', 'minor', 232, 17, 'Método de Estudo', 'Acelera o ganho de experiência em aulas.', 'UI_T_Talent_Sanc_MaximaPotion.png', ['sanc_av_root'], { 'xp.sourceMult.lesson_completed': 0.1 }),
            mk('sanctuary', 'sanc_invis', 'minor', 325, -23, 'Sustento Equilibrado', 'Reduz o desgaste de fome através de bons hábitos.', 'UI_T_Talent_Sanc_InvisibilityPotion.png', ['sanc_edurus'], { 'needs.hungerDecayMult': -0.09 }),
            mk('sanctuary', 'sanc_autodmg', 'minor', 310, 0, 'Mente Serena', 'Expande a mana máxima durante o estudo.', 'UI_T_Talent_Sanc_AutoDamagePotion.png', ['sanc_edurus'], { 'needs.manaMaxBonus': 14 }),
            mk('sanctuary', 'sanc_cabbage', 'minor', 325, 23, 'Mão para Coleta', 'Aproveita melhor cada recurso coletado em campo.', 'UI_T_Talent_Sanc_Cabbage.png', ['sanc_maxima'], { 'xp.sourceMult.item_collected': 0.12 }),
            mk('sanctuary', 'sanc_mandrake', 'minor', 420, -24, 'Regeneração Tranquila', 'Aumenta a velocidade natural de recuperação de mana.', 'UI_T_Talent_Sanc_Mandrake.png', ['sanc_invis'], { 'needs.manaRegenMult': 0.09 }),
            mk('sanctuary', 'sanc_venomous', 'notable', 418, -8, 'Boticário Meticuloso', 'Potencializa curas e reduz desgaste de fome e sede.', 'UI_T_Talent_Sanc_Venomous.png', ['sanc_invis', 'sanc_autodmg'], { 'spells.healMult': 0.12, 'needs.hungerDecayMult': -0.07, 'needs.thirstDecayMult': -0.07 }),
            mk('sanctuary', 'sanc_inventory', 'notable', 418, 14, 'Curador de Acervo', 'Gera mais Galeões e acelera aprendizado de feitiços.', 'UI_T_Challenge_TierReward_AddInventory.png', ['sanc_cabbage'], { 'economy.questBonusPct': 10, 'xp.sourceMult.spell_learned': 0.12 }),
            mk('sanctuary', 'sanc_scholar_keystone', 'keystone', 510, 0, 'Erudito da Sala Precisa', 'Multiplica estudo, aprendizado e Galeões em missões.', 'UI_T_LOW_WoundCleaningUpgrade1.png', ['sanc_venomous', 'sanc_inventory'], { 'xp.sourceMult.lesson_completed': 0.22, 'xp.sourceMult.spell_learned': 0.18, 'economy.questBonusPct': 12, 'spells.damageMult': -0.09, 'spells.pvpDamageMult': -0.08 }, 'Vocação acadêmica reduz dano de feitiços em 9% e duelo em 8%.'),
        ];

        const edges = [];
        const nodeMap = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
            for (const req of n.requires) {
                const p = nodeMap.get(req);
                if (p) edges.push({ id: `${req}->${n.id}`, from: req, to: n.id, sector: n.sector, x1: p.x, y1: p.y, x2: n.x, y2: n.y });
            }
        }

        mockState = {
            level: 24,
            maxTalentPoints: 60,
            galleons: 480,
            unlockedIds: [
                'core_focus_root',
                'core_dodge_flow',
                'spells_accio_root',
                'spells_levioso',
                'spells_depulso',
                'spells_incendio',
                'spells_confringo',
                'spells_diffindo',
                'spells_glacius',
                'curses_jinx_root',
                'curses_long',
            ],
            sectors,
            nodes,
            edges,
        };
        recomputeMockState();
    }

    function recomputeMockState() {
        const unlocked = new Set(mockState.unlockedIds);
        const nodeMap = new Map(mockState.nodes.map((n) => [n.id, n]));
        const pointsSpent = mockState.unlockedIds.reduce((acc, id) => acc + (nodeMap.get(id)?.cost || 0), 0);
        const pointsEarned = Math.min(60, mockState.level);
        const pointsRemaining = Math.max(0, pointsEarned - pointsSpent);
        const flat = {};
        for (const k of Object.keys(HOOK_META)) flat[k] = HOOK_META[k].kind === 'pct' ? 1 : 0;
        const secPts = { core: 0, spells: 0, curses: 0, infiltration: 0, sanctuary: 0 };

        for (const id of mockState.unlockedIds) {
            const n = nodeMap.get(id);
            if (!n) continue;
            secPts[n.sector] += n.cost;
            for (const [h, d] of Object.entries(n.effects)) {
                flat[h] = (flat[h] || 0) + d;
            }
        }

        const distribution = {};
        for (const s of mockState.sectors) {
            distribution[s.id] = pointsSpent > 0 ? Math.round((secPts[s.id] / pointsSpent) * 100) : 0;
        }
        const dominant = [...mockState.sectors].sort((a, b) => secPts[b.id] - secPts[a.id])[0];

        const decoratedNodes = mockState.nodes.map((n) => {
            const isU = unlocked.has(n.id);
            const prereqsMet = n.isRoot || n.requires.every((r) => unlocked.has(r));
            const status = isU ? 'unlocked' : (prereqsMet && pointsRemaining >= n.cost ? 'available' : (prereqsMet ? 'reachable_no_points' : 'locked'));
            return {
                ...n,
                status,
                unlockError: !isU && !prereqsMet ? 'Requer conexão ativa desde a raiz.' : (!isU && pointsRemaining < n.cost ? `Necessário ${n.cost} ponto(s).` : null),
                effectsFormatted: Object.entries(n.effects).map(([h, v]) => {
                    const m = HOOK_META[h];
                    const sign = v > 0 ? '+' : '';
                    const text = m.kind === 'pct' ? `${sign}${Math.round(v * 100)}% ${m.label}` : (m.kind === 'pctRaw' ? `${sign}${Math.round(v)}% ${m.label}` : `${sign}${v}${m.unit} ${m.label}`);
                    return { hook: h, value: v, text, isNegative: m.posGood ? v < 0 : v > 0 };
                }),
            };
        });

        state = {
            characterId: 0,
            level: mockState.level,
            maxTalentPoints: 60,
            pointsEarned,
            pointsSpent,
            pointsRemaining,
            unlockedIds: [...mockState.unlockedIds],
            respecCostGalleons: pointsSpent > 0 ? Math.min(600, Math.max(25, pointsSpent * 15)) : 0,
            galleons: mockState.galleons,
            sectors: mockState.sectors,
            edges: mockState.edges,
            nodes: decoratedNodes,
            modifiers: { flat },
            personality: {
                archetypeId: pointsSpent > 0 ? dominant.archetype.id : 'awakening_apprentice',
                archetypeLabel: pointsSpent > 0 ? dominant.archetype.label : 'Aprendiz em Despertar',
                description: pointsSpent > 0 ? dominant.archetype.description : 'Escolha uma raiz para moldar o seu estilo bruxo.',
                accentColor: pointsSpent > 0 ? dominant.colorBright : '#D89B35',
                distribution,
                tags: pointsSpent > 0 ? ['cadencia', 'conjurador', 'disciplina', 'controle'] : [],
            },
        };
    }

    function mockUnlock(nodeId) {
        const node = state.nodes.find((n) => n.id === nodeId);
        if (!node || node.status !== 'available') return { ok: false, message: node?.unlockError || 'Não foi possível desbloquear.' };
        mockState.unlockedIds.push(node.id);
        recomputeMockState();
        return { ok: true, message: `Talento "${node.name}" desbloqueado!` };
    }

    function mockRespec() {
        const cost = state.respecCostGalleons;
        if (mockState.galleons < cost) return { ok: false, message: `Galeões insuficientes (necessário ${cost} G).` };
        mockState.galleons -= cost;
        const refunded = state.pointsSpent;
        mockState.unlockedIds = [];
        recomputeMockState();
        return { ok: true, message: `Árvore redefinida! ${refunded} ponto(s) devolvido(s) por ${cost} Galeões.` };
    }

    // ─── Boot ───
    bindInteractions();

    if (isCefHost) {
        onFromHost('viccs:talents:ui:state', (payload) => {
            try {
                state = typeof payload === 'string' ? JSON.parse(payload || '{}') : payload;
                if (!selectedNodeId && state?.nodes?.length) {
                    const firstAvail = state.nodes.find((n) => n.status === 'available');
                    selectedNodeId = firstAvail?.id || state.nodes[0].id;
                }
                renderAll();
                fitDefaultZoom();
            } catch (_) {}
        });
        onFromHost('viccs:talents:ui:feedback', (payload) => {
            try {
                const msg = typeof payload === 'string' ? JSON.parse(payload || '{}') : payload;
                showToast(msg?.message, msg?.ok ? 'success' : 'error');
            } catch (_) {}
        });
        onFromHost('viccs:talents:ui:opened', () => {
            fitDefaultZoom();
        });
        emitToHost('viccs:talents:ui:ready', {});
    } else {
        els.previewTag.classList.remove('hidden');
        buildPreviewState();
        selectedNodeId = 'spells_bombarda';
        renderAll();
        fitDefaultZoom();
    }
})();
