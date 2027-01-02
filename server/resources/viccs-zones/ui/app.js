// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Studio, Debug Canvas & Entry Banner UI
// Arquivo: ui/app.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const params = new URLSearchParams(global.location?.search || '');
    const LAYER = global.document?.body?.dataset?.layer || params.get('layer') || 'dashboard';

    const DANGER_FALLBACK = {
        safe: { id: 'safe', label: 'Santuário Seguro', badge: 'Zona Segura', accentColor: '#7eb87a' },
        caution: { id: 'caution', label: 'Cautela Arcana', badge: 'Cautela', accentColor: '#e2b154' },
        dangerous: { id: 'dangerous', label: 'Território Hostil', badge: 'Perigo', accentColor: '#d95b52' },
        lethal: { id: 'lethal', label: 'Domínio Letal', badge: 'Letal', accentColor: '#b57be8' },
    };

    const state = {
        zones: [],
        presets: {
            archetypes: [],
            resourceProps: [],
            items: null,
            soundEvents: [],
            dangerLevels: DANGER_FALLBACK,
            spellCategories: ['control', 'force', 'damage', 'utility', 'unforgivable', 'transfiguration'],
            houses: ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'],
        },
        draft: createBlankZone(),
        selectedMobIdx: -1,
        selectedResIdx: -1,
        activeTab: 'geometry',
        drawMode: false,
        flyMode: false,
        debugPreview: false,
        showNodes: false,
        nodesCount: 0,
        pendingDeleteId: null,
        bannerVisible: false,
    };

    const $ = (id) => document.getElementById(id);

    function emitToClient(eventName, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, JSON.stringify(payload || {}));
                return;
            }
            if (typeof global.mp !== 'undefined' && typeof global.mp.trigger === 'function') {
                global.mp.trigger(eventName, typeof payload === 'string' ? payload : JSON.stringify(payload || {}));
                return;
            }
            if (typeof global.alt !== 'undefined' && typeof global.alt.emit === 'function') {
                global.alt.emit(eventName, payload || {});
                return;
            }
            if (typeof global.Web !== 'undefined' && typeof global.Web.emit === 'function') {
                global.Web.emit(eventName, payload || {});
            }
        } catch (_) { }
    }

    function onClientEvent(eventName, handler) {
        try {
            global.addEventListener(eventName, (ev) => handler(ev?.detail));
        } catch (_) { }
    }

    function normalizeHexColor(raw) {
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        const m3 = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
        if (m3) {
            const [r, g, b] = m3[1].split('');
            return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
        }
        const m6 = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
        if (m6) return `#${m6[1]}`.toUpperCase();
        return null;
    }

    function resolveZoneColor(zone) {
        const direct = normalizeHexColor(zone?.color) || normalizeHexColor(zone?.borderColor);
        if (direct) return direct;
        const danger = zone?.banner?.dangerLevel || zone?.dangerLevel || 'safe';
        const presetColor = state.presets.dangerLevels?.[danger]?.accentColor || DANGER_FALLBACK[danger]?.accentColor;
        return normalizeHexColor(presetColor) || '#D89B35';
    }

    function applyZoneColorToControls(hexColor) {
        const normalized = normalizeHexColor(hexColor) || '#D89B35';
        const picker = $('inp-zone-color-picker');
        const input = $('inp-zone-color');
        if (picker) picker.value = normalized;
        if (input) input.value = normalized;
        document.querySelectorAll?.('.color-swatch')?.forEach?.((btn) => {
            const btnHex = normalizeHexColor(btn.dataset?.color);
            btn.classList?.toggle?.('is-active', btnHex === normalized);
        });
    }

    function createBlankZone() {
        return {
            zoneId: `zona_${String(Date.now()).slice(-5)}`,
            label: 'Nova Zona',
            type: 'poly',
            enabled: true,
            color: '#D89B35',
            virtualWorld: 0,
            floorId: null,
            minZ: -1800,
            maxZ: 600,
            points: [
                { x: 0, y: 0 },
                { x: 600, y: 0 },
                { x: 600, y: 600 },
                { x: 0, y: 600 },
            ],
            center: { x: 0, y: 0, z: 0 },
            length: 800,
            width: 600,
            heading: 0,
            radius: 600,
            useZ: true,
            banner: {
                enabled: true,
                title: 'Nova Região',
                subtitle: 'Território Mágico Descoberto',
                dangerLevel: 'safe',
                theme: 'dark-arcane',
                durationMs: 4500,
                soundEvent: 'UI_Location_Discover_Safe',
                screenVfx: 'gold_vignette_subtle',
            },
            rules: {
                pvpAllowed: true,
                allowBroomFlight: true,
                blockedSpellCategories: [],
                manaRegenMultiplier: 1.0,
                allowedHouses: [],
            },
            proceduralMobs: [],
            proceduralResources: [],
        };
    }

    function cloneZone(z) {
        return JSON.parse(JSON.stringify(z || createBlankZone()));
    }

    function showFeedback(message, isError = false) {
        const el = $('poly-feedback');
        if (!el) return;
        if (!message) {
            el.classList.add('hidden');
            return;
        }
        el.textContent = String(message);
        el.className = `feedback-bar ${isError ? 'is-error' : 'is-ok'}`;
    }

    function pushPreviewToClient() {
        const previewActive = Boolean(state.debugPreview || state.drawMode || state.flyMode);
        $('poly-overlay')?.classList?.toggle?.('is-previewing', Boolean(state.debugPreview && !state.drawMode && !state.flyMode));
        emitToClient('previewZone', {
            enabled: previewActive,
            zone: state.draft,
            showNodes: state.showNodes,
        });
    }

    function renderGroupedSelect(selectEl, items, selectedValue = '') {
        if (!selectEl) return;
        selectEl.innerHTML = '';
        const groups = new Map();
        for (const item of (Array.isArray(items) ? items : [])) {
            const cat = String(item?.category || 'Geral');
            if (!groups.has(cat)) groups.set(cat, []);
            groups.get(cat).push(item);
        }
        for (const [cat, list] of groups.entries()) {
            const og = document.createElement('optgroup');
            og.label = cat;
            for (const item of list) {
                const opt = document.createElement('option');
                opt.value = item.id;
                opt.textContent = item.label || item.id;
                if (selectedValue && item.id === selectedValue) opt.selected = true;
                og.appendChild(opt);
            }
            selectEl.appendChild(og);
        }
    }

    function applyMobPresetToEntry(mob, presetId, indexHint = 1, forceDefaults = true) {
        const preset = (state.presets.archetypes || []).find((p) => p.id === presetId);
        if (!mob || !preset) return;
        mob.archetypeId = preset.id;
        if (forceDefaults || !mob.displayName || mob.displayName === 'Criatura Hostil') {
            mob.displayName = preset.defaultName || preset.id;
        }
        const slug = preset.spawnerSlug || preset.id.toLowerCase().replace(/[^a-z0-9_]+/g, '_');
        if (forceDefaults || !mob.spawnerId || /^mob_\d+$/.test(mob.spawnerId)) {
            mob.spawnerId = `${slug}_${indexHint}`;
        }
        if (forceDefaults) {
            mob.maxAlive = Number(preset.maxAlive) || mob.maxAlive || 3;
            mob.respawnSec = Number(preset.respawnSec) || mob.respawnSec || 45;
            mob.stats = {
                ...(mob.stats || {}),
                level: Number(preset.level) || 15,
                maxHealth: Number(preset.maxHealth) || 650,
                scale: Number(preset.scale) || 1.0,
            };
            if (Array.isArray(preset.lootTable)) {
                mob.lootTable = preset.lootTable.map((l) => ({ ...l }));
            }
        }
    }

    function applyResourcePresetToEntry(res, presetId, indexHint = 1, forceDefaults = true) {
        const p = (state.presets.resourceProps || []).find((item) => item.id === presetId);
        if (!res || !p) return;
        const poolBase = p.defaultPoolId || p.itemId || p.id;
        if (forceDefaults || !res.nodePoolId || /^veio_\d+$/.test(res.nodePoolId)) {
            res.nodePoolId = `${poolBase}_${indexHint}`;
        }
        if (forceDefaults || !res.label || res.label === 'Veio de Pedra da Lua') {
            res.label = p.defaultLabel || p.label || p.itemId;
        }
        if (forceDefaults) {
            res.harvestMethod = p.harvestMethod || 'spell_or_interact';
            res.requiredSpells = Array.isArray(p.requiredSpells) ? [...p.requiredSpells] : [];
            res.hitsRequired = Math.max(1, Number(p.hitsRequired) || 1);
            res.variants = [{
                weight: 100,
                propAsset: p.propAsset,
                itemId: p.itemId,
                minYield: Number(p.minYield) || 1,
                maxYield: Number(p.maxYield) || 3,
            }];
        }
    }

    // ─── Camada Passiva: Canvas 2D + Banner ────────────────────

    function renderDebugCanvas(frame) {
        const canvas = $('debug-canvas');
        if (!canvas) return;
        if (!frame || !frame.active) {
            canvas.classList.add('hidden');
            return;
        }
        canvas.classList.remove('hidden');

        const w = global.innerWidth || 1280;
        const h = global.innerHeight || 720;
        const dpr = Math.min(2, global.devicePixelRatio || 1);
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
            canvas.width = Math.floor(w * dpr);
            canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const toPx = (pt) => {
            if (!pt || !Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.y))) return null;
            const px = pt.normalized ? Number(pt.x) * w : Number(pt.x);
            const py = pt.normalized ? Number(pt.y) * h : Number(pt.y);
            if (!Number.isFinite(px) || !Number.isFinite(py) || Math.abs(px) > 16384 || Math.abs(py) > 16384) return null;
            return { x: px, y: py };
        };

        const danger = frame.dangerLevel || 'safe';
        const strokeMap = {
            safe: '#7eb87a',
            caution: '#e2b154',
            dangerous: '#e06a61',
            lethal: '#c792f5',
        };
        const color = strokeMap[danger] || '#D89B35';

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineCap = 'round';

        for (const edge of (frame.edges || [])) {
            const a = toPx(edge.a);
            const b = toPx(edge.b);
            if (!a || !b) continue;
            ctx.beginPath();
            ctx.strokeStyle = edge.kind === 'guide' ? '#F5D276' : color;
            ctx.lineWidth = edge.kind === 'bottom' || edge.kind === 'guide' ? 2.4 : 1.4;
            ctx.globalAlpha = edge.kind === 'bottom' ? 0.94 : (edge.kind === 'guide' ? 0.78 : 0.48);
            if (edge.kind === 'vertical' || edge.kind === 'guide') ctx.setLineDash([6, 5]);
            else ctx.setLineDash([]);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }

        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        for (const v of (frame.vertices || [])) {
            const p = toPx(v);
            if (!p) continue;
            ctx.fillStyle = '#0A0808';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#F5D276';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#F5D276';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(v.index), p.x, p.y);
        }

        if (frame.aim) {
            const ap = toPx(frame.aim);
            if (ap) {
                ctx.strokeStyle = '#F5D276';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.arc(ap.x, ap.y, 7, 0, Math.PI * 2);
                ctx.moveTo(ap.x - 12, ap.y);
                ctx.lineTo(ap.x + 12, ap.y);
                ctx.moveTo(ap.x, ap.y - 12);
                ctx.lineTo(ap.x, ap.y + 12);
                ctx.stroke();
            }
        }

        for (const node of (frame.nodes || [])) {
            const isMob = node.kind === 'mob';
            const nodeColor = isMob ? '#f07167' : '#5ce1c6';
            const bp = toPx(node.basePt);
            if (!bp) continue;
            const tp = toPx(node.topPt || node.basePt) || bp;

            if (node.onScreen) {
                ctx.save();
                ctx.strokeStyle = nodeColor;
                ctx.lineWidth = 1.6;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(bp.x, bp.y);
                ctx.lineTo(tp.x, tp.y);
                ctx.stroke();
                ctx.setLineDash([]);

                // Marcador geométrico no ponto exato de spawn (diamante p/ recurso, hexágono/losango duplo p/ mob)
                ctx.translate(bp.x, bp.y);
                ctx.rotate(Math.PI / 4);
                ctx.fillStyle = nodeColor;
                ctx.fillRect(-5, -5, 10, 10);
                ctx.strokeStyle = '#0A0808';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(-5, -5, 10, 10);
                ctx.restore();

                const titleTxt = `${isMob ? '[MOB]' : '[REC]'} ${node.label || node.id}`;
                const subTxt = node.sublabel || `${node.distanceMeters ?? 0}m`;
                ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
                const w1 = ctx.measureText(titleTxt)?.width || 90;
                ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
                const w2 = ctx.measureText(subTxt)?.width || 70;
                const boxW = Math.min(260, Math.max(w1, w2) + 14);
                const boxH = 32;
                const lx = Math.max(8, Math.min(w - boxW - 8, tp.x - (boxW * 0.5)));
                const ly = Math.max(8, Math.min(h - boxH - 8, tp.y - boxH - 6));

                ctx.fillStyle = 'rgba(10, 8, 8, 0.88)';
                ctx.fillRect(lx, ly, boxW, boxH);
                ctx.strokeStyle = nodeColor;
                ctx.lineWidth = 1;
                ctx.strokeRect(lx, ly, boxW, boxH);

                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
                ctx.fillStyle = '#F3EDE2';
                ctx.fillText(titleTxt, lx + 7, ly + 4);
                ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
                ctx.fillStyle = nodeColor;
                ctx.fillText(subTxt, lx + 7, ly + 17);
            } else {
                // Indicador direcional na borda da tela
                const ex = Math.max(18, Math.min(w - 18, bp.x));
                const ey = Math.max(18, Math.min(h - 18, bp.y));
                ctx.fillStyle = nodeColor;
                ctx.beginPath();
                ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        const nodesTotal = Number(frame.totalNodes) || (frame.nodes || []).length;
        const zonePart = frame.hasZone !== false
            ? `PREVIEW 3D: ${frame.label || 'Zona'}${frame.distanceMeters !== null && frame.distanceMeters !== undefined ? ` • ${frame.distanceMeters}m` : ''}${frame.heightMismatch ? ' • Z fora do terreno (clique Auto-Ajustar)' : ((frame.edges || []).length === 0 ? ' • Fora do campo de visão' : '')}`
            : 'INSPETOR DE NODES PROCEDURAIS';
        const nodesPart = nodesTotal > 0 ? ` • ${nodesTotal} node(s) ativo(s)` : (frame.hasZone === false ? ' • Nenhum node vivo perto' : '');
        const badgeLabel = `${zonePart}${nodesPart}`;
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        const metrics = ctx.measureText(badgeLabel);
        const bw = Math.min(w - 32, (metrics?.width || 180) + 22);
        const bx = 18;
        const by = h - 42;
        ctx.fillStyle = 'rgba(10, 8, 8, 0.88)';
        ctx.fillRect(bx, by, bw, 26);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, 26);
        ctx.fillStyle = '#F5D276';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeLabel, bx + 11, by + 13);
        ctx.restore();
    }

    function showBannerOverlay(payload) {
        const overlay = $('banner-overlay');
        const card = $('banner-card');
        const vignette = $('banner-vignette');
        if (!overlay || !card || !vignette || !payload) return;

        const danger = DANGER_FALLBACK[payload.dangerLevel] ? payload.dangerLevel : 'safe';
        card.className = `frame banner-card danger-${danger}`;
        vignette.className = `banner-vignette vfx-${danger}`;

        $('banner-badge').textContent = payload.badge || DANGER_FALLBACK[danger].badge;
        $('banner-title').textContent = payload.title || 'Região Descoberta';
        $('banner-subtitle').textContent = payload.subtitle || '';

        global.ViccsOrnaments?.injectFrameCorners?.(card);
        const divHost = $('banner-divider');
        if (divHost && divHost.childElementCount === 0 && global.ViccsOrnaments?.createDivider) {
            divHost.appendChild(global.ViccsOrnaments.createDivider('banner-ornament-divider'));
        }

        overlay.classList.remove('hidden');
        state.bannerVisible = true;
        global.requestAnimationFrame?.(() => overlay.classList.add('is-visible'));
    }

    function hideBannerOverlay() {
        const overlay = $('banner-overlay');
        if (!overlay) return;
        overlay.classList.remove('is-visible');
        state.bannerVisible = false;
        setTimeout(() => {
            if (!state.bannerVisible) overlay.classList.add('hidden');
        }, 550);
    }

    // ─── Dashboard /poly: Tabs & Form Sync ─────────────────────

    function switchTab(tabId) {
        state.activeTab = tabId;
        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.setAttribute('aria-selected', btn.dataset.tab === tabId ? 'true' : 'false');
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
            panel.classList.toggle('hidden', panel.id !== `tab-${tabId}`);
        });
    }

    function renderZonePicker() {
        const sel = $('sel-zone-picker');
        if (!sel) return;
        sel.innerHTML = '';
        const optNew = document.createElement('option');
        optNew.value = '__new__';
        optNew.textContent = state.zones.some((z) => z.zoneId === state.draft.zoneId)
            ? '— Selecionar ou Criar —'
            : `✦ Rascunho (${state.draft.zoneId})`;
        sel.appendChild(optNew);

        for (const z of state.zones) {
            const opt = document.createElement('option');
            opt.value = z.zoneId;
            opt.textContent = `${z.label} (${z.zoneId})${z.enabled === false ? ' [OFF]' : ''}`;
            if (z.zoneId === state.draft.zoneId) opt.selected = true;
            sel.appendChild(opt);
        }
    }

    function renderVerticesList() {
        const host = $('vertices-list');
        const countEl = $('lbl-poly-count');
        const drawCountEl = $('draw-vertex-count');
        const pts = Array.isArray(state.draft.points) ? state.draft.points : [];
        if (countEl) countEl.textContent = String(pts.length);
        if (drawCountEl) drawCountEl.textContent = `${pts.length} vértices`;
        if (!host) return;
        host.innerHTML = '';

        pts.forEach((pt, idx) => {
            const row = document.createElement('div');
            row.className = 'vertex-row';
            row.innerHTML = `
                <span class="vertex-idx">#${idx + 1}</span>
                <input type="number" class="vx-input" value="${Number(pt.x) || 0}" step="10" aria-label="Vértice ${idx + 1} X" />
                <input type="number" class="vy-input" value="${Number(pt.y) || 0}" step="10" aria-label="Vértice ${idx + 1} Y" />
                <div class="btn-row-tight">
                    <button type="button" class="btn-secondary btn-mini btn-v-up" title="Subir">↑</button>
                    <button type="button" class="btn-secondary btn-mini btn-v-del" title="Remover">✕</button>
                </div>
            `;
            row.querySelector('.vx-input').addEventListener('change', (e) => {
                pts[idx].x = Number(e.target.value) || 0;
                pushPreviewToClient();
            });
            row.querySelector('.vy-input').addEventListener('change', (e) => {
                pts[idx].y = Number(e.target.value) || 0;
                pushPreviewToClient();
            });
            row.querySelector('.btn-v-up').addEventListener('click', () => {
                if (idx === 0) return;
                const tmp = pts[idx - 1];
                pts[idx - 1] = pts[idx];
                pts[idx] = tmp;
                renderVerticesList();
                pushPreviewToClient();
            });
            row.querySelector('.btn-v-del').addEventListener('click', () => {
                pts.splice(idx, 1);
                renderVerticesList();
                pushPreviewToClient();
            });
            host.appendChild(row);
        });
    }

    function renderGeometryTab() {
        const d = state.draft;
        $('inp-zone-id').value = d.zoneId || '';
        $('inp-zone-label').value = d.label || '';
        $('inp-zone-type').value = d.type || 'poly';
        $('inp-zone-enabled').checked = d.enabled !== false;
        const lockChk = $('chk-zone-locked');
        if (lockChk) lockChk.checked = d.locked === true;
        $('inp-zone-vw').value = Number(d.virtualWorld) || 0;
        $('inp-zone-floor').value = d.floorId !== null && d.floorId !== undefined ? String(d.floorId) : '';
        $('inp-zone-minz').value = Number(d.minZ ?? -1800);
        $('inp-zone-maxz').value = Number(d.maxZ ?? 400);
        applyZoneColorToControls(resolveZoneColor(d));
        $('chk-debug-preview').checked = state.debugPreview;

        $('geo-poly-box').classList.toggle('hidden', d.type !== 'poly');
        $('geo-box-box').classList.toggle('hidden', d.type !== 'box');
        $('geo-sphere-box').classList.toggle('hidden', d.type !== 'sphere');

        if (d.type === 'box') {
            $('inp-box-x').value = Number(d.center?.x || 0);
            $('inp-box-y').value = Number(d.center?.y || 0);
            $('inp-box-length').value = Number(d.length || 800);
            $('inp-box-width').value = Number(d.width || 600);
            $('inp-box-heading').value = Number(d.heading || 0);
        } else if (d.type === 'sphere') {
            $('inp-sphere-x').value = Number(d.center?.x || 0);
            $('inp-sphere-y').value = Number(d.center?.y || 0);
            $('inp-sphere-z').value = Number(d.center?.z || 0);
            $('inp-sphere-radius').value = Number(d.radius || 600);
            $('inp-sphere-usez').checked = d.useZ !== false;
        }
        renderVerticesList();
    }

    function renderBannerAndRulesTab() {
        const b = state.draft.banner || {};
        const r = state.draft.rules || {};

        $('inp-banner-enabled').checked = b.enabled !== false;
        $('inp-banner-title').value = b.title || state.draft.label || '';
        $('inp-banner-subtitle').value = b.subtitle || '';
        $('inp-banner-duration').value = Number(b.durationMs) || 4500;
        $('inp-banner-sound').value = b.soundEvent || '';

        const soundSel = $('sel-banner-sound');
        soundSel.innerHTML = '';
        for (const s of (state.presets.soundEvents || [])) {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.label;
            if (s.id === b.soundEvent) opt.selected = true;
            soundSel.appendChild(opt);
        }

        const dangerHost = $('danger-presets');
        dangerHost.innerHTML = '';
        const presets = state.presets.dangerLevels || DANGER_FALLBACK;
        for (const key of ['safe', 'caution', 'dangerous', 'lethal']) {
            const p = presets[key] || DANGER_FALLBACK[key];
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `danger-card ${b.dangerLevel === key ? 'selected' : ''}`;
            card.innerHTML = `<strong style="color:${p.accentColor}">${p.label}</strong><span>${p.badge}</span>`;
            card.addEventListener('click', () => {
                state.draft.banner.dangerLevel = key;
                if (p.defaultSound) state.draft.banner.soundEvent = p.defaultSound;
                if (p.defaultVfx) state.draft.banner.screenVfx = p.defaultVfx;
                renderBannerAndRulesTab();
            });
            dangerHost.appendChild(card);
        }

        $('inp-rule-pvp').checked = r.pvpAllowed !== false;
        $('inp-rule-broom').checked = r.allowBroomFlight !== false;
        const mult = Number(r.manaRegenMultiplier ?? 1.0);
        $('inp-rule-mana').value = String(mult);
        $('lbl-mana-mult').textContent = `${mult.toFixed(1)}x`;

        const catHost = $('rule-spell-cats');
        catHost.innerHTML = '';
        const blocked = new Set(r.blockedSpellCategories || []);
        for (const cat of (state.presets.spellCategories || [])) {
            const lbl = document.createElement('label');
            lbl.className = 'chip-toggle';
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = blocked.has(cat);
            chk.addEventListener('change', () => {
                if (chk.checked) blocked.add(cat);
                else blocked.delete(cat);
                state.draft.rules.blockedSpellCategories = Array.from(blocked);
            });
            lbl.appendChild(chk);
            lbl.appendChild(document.createTextNode(cat));
            catHost.appendChild(lbl);
        }

        const houseHost = $('rule-houses');
        houseHost.innerHTML = '';
        const allowedHouses = new Set(r.allowedHouses || []);
        for (const h of (state.presets.houses || [])) {
            const lbl = document.createElement('label');
            lbl.className = 'chip-toggle';
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = allowedHouses.has(h);
            chk.addEventListener('change', () => {
                if (chk.checked) allowedHouses.add(h);
                else allowedHouses.delete(h);
                state.draft.rules.allowedHouses = Array.from(allowedHouses);
            });
            lbl.appendChild(chk);
            lbl.appendChild(document.createTextNode(h));
            houseHost.appendChild(lbl);
        }
    }

    function getActiveItemCatalog() {
        if (global.ViccsItemCatalog?.getCatalog) {
            return global.ViccsItemCatalog.getCatalog(state.presets.items);
        }
        return Array.isArray(state.presets.items) ? state.presets.items : [];
    }

    function normalizeMobLootSafe(list) {
        if (global.ViccsItemCatalog?.normalizeLootTable) {
            return global.ViccsItemCatalog.normalizeLootTable(list);
        }
        return Array.isArray(list) ? list : [];
    }

    function normalizeResVariantsSafe(list) {
        if (global.ViccsItemCatalog?.normalizeResourceVariants) {
            return global.ViccsItemCatalog.normalizeResourceVariants(list);
        }
        return Array.isArray(list) ? list : [];
    }

    function renderMobsTab() {
        const quickSel = $('sel-mob-quick');
        if (quickSel) {
            const curQuick = quickSel.value || (state.presets.archetypes?.[0]?.id || 'Spider_Venomous');
            renderGroupedSelect(quickSel, state.presets.archetypes || [], curQuick);
        }

        const list = state.draft.proceduralMobs || [];
        const host = $('mobs-list');
        host.innerHTML = '';

        list.forEach((m, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `list-item ${state.selectedMobIdx === idx ? 'selected' : ''}`;
            btn.innerHTML = `<span><strong>${m.displayName || m.archetypeId}</strong><br/><small>Nv.${m.stats?.level || 1} • Máx ${m.maxAlive}</small></span><span class="mono">${m.archetypeId}</span>`;
            btn.addEventListener('click', () => {
                state.selectedMobIdx = idx;
                renderMobsTab();
            });
            host.appendChild(btn);
        });

        const hasSel = state.selectedMobIdx >= 0 && state.selectedMobIdx < list.length;
        $('mob-editor-empty').classList.toggle('hidden', hasSel);
        $('mob-editor-form').classList.toggle('hidden', !hasSel);
        if (!hasSel) return;

        const m = list[state.selectedMobIdx];
        const archSel = $('sel-mob-archetype');
        renderGroupedSelect(archSel, state.presets.archetypes || [], m.archetypeId);

        $('inp-mob-id').value = m.spawnerId || '';
        $('inp-mob-name').value = m.displayName || '';
        $('inp-mob-archetype').value = m.archetypeId || '';
        $('inp-mob-level').value = m.stats?.level || 10;
        $('lbl-mob-level').textContent = String(m.stats?.level || 10);
        $('inp-mob-scale').value = m.stats?.scale || 1.0;
        $('lbl-mob-scale').textContent = `${Number(m.stats?.scale || 1).toFixed(2)}x`;
        $('inp-mob-dmg').value = m.stats?.damageMultiplier || 1.0;
        $('lbl-mob-dmg').textContent = `${Number(m.stats?.damageMultiplier || 1).toFixed(2)}x`;
        $('inp-mob-spd').value = m.stats?.moveSpeedMultiplier || 1.0;
        $('lbl-mob-spd').textContent = `${Number(m.stats?.moveSpeedMultiplier || 1).toFixed(2)}x`;
        $('inp-mob-hp').value = m.stats?.maxHealth || 600;
        $('inp-mob-maxalive').value = m.maxAlive || 3;
        $('inp-mob-respawn').value = m.respawnSec || 45;
        $('inp-mob-patrol').value = m.patrolRadius ?? 800;
        $('inp-mob-aggro').value = m.aggroRadius ?? 1500;
        $('inp-mob-time').value = m.activeTime || 'any';
        m.lootTable = normalizeMobLootSafe(m.lootTable);
        const mobLootHost = $('mob-loot-editor');
        if (mobLootHost && global.ViccsLootEditor?.renderMobLootEditor) {
            global.ViccsLootEditor.renderMobLootEditor({
                container: mobLootHost,
                entries: m.lootTable,
                catalog: getActiveItemCatalog(),
                onChange: (nextLoot) => {
                    m.lootTable = normalizeMobLootSafe(nextLoot);
                },
            });
        }
    }

    function renderResourcesTab() {
        const quickResSel = $('sel-res-quick');
        if (quickResSel) {
            const curQuick = quickResSel.value || (state.presets.resourceProps?.[0]?.id || 'moonstone_small');
            renderGroupedSelect(quickResSel, state.presets.resourceProps || [], curQuick);
        }

        const list = state.draft.proceduralResources || [];
        const host = $('resources-list');
        host.innerHTML = '';

        list.forEach((r, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `list-item ${state.selectedResIdx === idx ? 'selected' : ''}`;
            btn.innerHTML = `<span><strong>${r.label || r.nodePoolId}</strong><br/><small>Máx ${r.maxNodes} nós • ${r.harvestMethod}</small></span><span class="mono">${r.variants?.length || 0} var</span>`;
            btn.addEventListener('click', () => {
                state.selectedResIdx = idx;
                renderResourcesTab();
            });
            host.appendChild(btn);
        });

        const hasSel = state.selectedResIdx >= 0 && state.selectedResIdx < list.length;
        $('res-editor-empty').classList.toggle('hidden', hasSel);
        $('res-editor-form').classList.toggle('hidden', !hasSel);
        if (!hasSel) return;

        const r = list[state.selectedResIdx];
        const presetSel = $('sel-res-preset');
        const currentPresetId = presetSel.value || (state.presets.resourceProps?.[0]?.id || 'moonstone_small');
        renderGroupedSelect(presetSel, state.presets.resourceProps || [], currentPresetId);

        $('inp-res-id').value = r.nodePoolId || '';
        $('inp-res-label').value = r.label || '';
        $('inp-res-max').value = r.maxNodes || 5;
        $('inp-res-spacing').value = r.minSpacingUnits || 400;
        $('inp-res-respawn').value = r.respawnSec || 120;
        $('inp-res-hits').value = r.hitsRequired || 1;
        $('inp-res-method').value = r.harvestMethod || 'spell_or_interact';
        $('inp-res-spells').value = (r.requiredSpells || []).join(', ');
        r.variants = normalizeResVariantsSafe(r.variants);
        const resVariantsHost = $('res-variants-editor');
        if (resVariantsHost && global.ViccsLootEditor?.renderResourceVariantsEditor) {
            global.ViccsLootEditor.renderResourceVariantsEditor({
                container: resVariantsHost,
                variants: r.variants,
                resourcePresets: state.presets.resourceProps || [],
                catalog: getActiveItemCatalog(),
                onChange: (nextVariants) => {
                    r.variants = normalizeResVariantsSafe(nextVariants);
                },
            });
        }
    }

    function renderZonesListTab() {
        const host = $('zones-table-wrap');
        if (!host) return;
        const q = String($('inp-zones-search')?.value || '').trim().toLowerCase();
        const dangerFilter = $('sel-zones-filter-danger')?.value || 'all';

        const filtered = state.zones.filter((z) => {
            if (dangerFilter !== 'all' && (z.banner?.dangerLevel || 'safe') !== dangerFilter) return false;
            if (q && !`${z.zoneId} ${z.label}`.toLowerCase().includes(q)) return false;
            return true;
        });

        if (!filtered.length) {
            host.innerHTML = '<div class="empty-note">Nenhuma zona encontrada para os filtros aplicados.</div>';
            return;
        }

        const table = document.createElement('table');
        table.className = 'zones-table';
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Zona</th>
                    <th>Perigo</th>
                    <th>Centroide</th>
                    <th>Área</th>
                    <th>Mobs</th>
                    <th>Nós</th>
                    <th>Jog.</th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody');

        for (const z of filtered) {
            const tr = document.createElement('tr');
            const c = z.centroid || { x: 0, y: 0, z: 0 };
            const st = z.stats || {};
            const isConfirmDel = state.pendingDeleteId === z.zoneId;
            tr.innerHTML = `
                <td><strong>${z.locked ? '🔒 ' : ''}${z.label}</strong><br/><span class="mono">${z.zoneId}</span></td>
                <td>${z.banner?.dangerLevel || 'safe'}</td>
                <td class="mono">${Math.round(c.x)}, ${Math.round(c.y)}, ${Math.round(c.z)}</td>
                <td class="mono">${z.areaM2 || 0} m²</td>
                <td class="mono">${st.mobsAlive || 0}/${st.mobsMax || 0}</td>
                <td class="mono">${st.nodesAlive || 0}/${st.nodesMax || 0}</td>
                <td class="mono">${st.playersInside || 0}</td>
                <td>
                    <div class="btn-row-tight">
                        <button type="button" class="btn-primary btn-mini act-tp">Teleportar</button>
                        <button type="button" class="btn-secondary btn-mini act-lock">${z.locked ? '🔓 Destrancar' : '🔒 Trancar'}</button>
                        <button type="button" class="btn-secondary btn-mini act-edit" ${z.locked ? 'disabled title="Destranque para editar"' : ''}>Editar</button>
                        <button type="button" class="btn-secondary btn-mini act-dup">Duplicar</button>
                        <button type="button" class="btn-secondary btn-mini act-toggle" ${z.locked ? 'disabled title="Destranque para alterar"' : ''}>${z.enabled === false ? 'Ativar' : 'Desativar'}</button>
                        <button type="button" class="btn-secondary btn-mini act-del" ${z.locked ? 'disabled title="Destranque para excluir"' : ''}>${isConfirmDel ? 'Confirmar?' : 'Excluir'}</button>
                    </div>
                </td>
            `;
            tr.querySelector('.act-tp').addEventListener('click', () => {
                emitToClient('action', { action: 'teleport-zone', zoneId: z.zoneId });
            });
            tr.querySelector('.act-lock').addEventListener('click', () => {
                emitToClient('action', { action: 'lock-zone', zoneId: z.zoneId, locked: z.locked !== true });
            });
            tr.querySelector('.act-edit').addEventListener('click', () => {
                state.draft = cloneZone(z);
                state.selectedMobIdx = state.draft.proceduralMobs.length ? 0 : -1;
                state.selectedResIdx = state.draft.proceduralResources.length ? 0 : -1;
                renderAllDashboard();
                switchTab('geometry');
            });
            tr.querySelector('.act-dup').addEventListener('click', () => {
                emitToClient('action', { action: 'duplicate-zone', zoneId: z.zoneId });
            });
            tr.querySelector('.act-toggle').addEventListener('click', () => {
                emitToClient('action', { action: 'toggle-zone', zoneId: z.zoneId, enabled: z.enabled === false });
            });
            tr.querySelector('.act-del').addEventListener('click', () => {
                if (state.pendingDeleteId !== z.zoneId) {
                    state.pendingDeleteId = z.zoneId;
                    renderZonesListTab();
                    return;
                }
                state.pendingDeleteId = null;
                emitToClient('action', { action: 'delete-zone', zoneId: z.zoneId });
            });
            tbody.appendChild(tr);
        }

        host.innerHTML = '';
        host.appendChild(table);
    }

    function renderAllDashboard() {
        renderZonePicker();
        renderGeometryTab();
        renderBannerAndRulesTab();
        renderMobsTab();
        renderResourcesTab();
        renderZonesListTab();
        pushPreviewToClient();
    }

    function syncDraftFromInputs() {
        const d = state.draft;
        d.zoneId = $('inp-zone-id').value.trim();
        d.label = $('inp-zone-label').value.trim() || d.zoneId;
        d.type = $('inp-zone-type').value;
        d.enabled = $('inp-zone-enabled').checked;
        if ($('chk-zone-locked')) d.locked = Boolean($('chk-zone-locked').checked);
        d.virtualWorld = Number($('inp-zone-vw').value) || 0;
        const floorRaw = $('inp-zone-floor').value.trim();
        d.floorId = floorRaw === '' ? null : Math.trunc(Number(floorRaw));
        d.minZ = Number($('inp-zone-minz').value);
        d.maxZ = Number($('inp-zone-maxz').value);
        d.color = normalizeHexColor($('inp-zone-color')?.value)
            || normalizeHexColor($('inp-zone-color-picker')?.value)
            || resolveZoneColor(d);

        if (d.type === 'box') {
            d.center = { x: Number($('inp-box-x').value) || 0, y: Number($('inp-box-y').value) || 0, z: (d.minZ + d.maxZ) * 0.5 };
            d.length = Number($('inp-box-length').value) || 800;
            d.width = Number($('inp-box-width').value) || 600;
            d.heading = Number($('inp-box-heading').value) || 0;
        } else if (d.type === 'sphere') {
            d.center = { x: Number($('inp-sphere-x').value) || 0, y: Number($('inp-sphere-y').value) || 0, z: Number($('inp-sphere-z').value) || 0 };
            d.radius = Number($('inp-sphere-radius').value) || 600;
            d.useZ = $('inp-sphere-usez').checked;
        }

        d.banner = {
            ...(d.banner || {}),
            enabled: $('inp-banner-enabled').checked,
            title: $('inp-banner-title').value.trim() || d.label,
            subtitle: $('inp-banner-subtitle').value.trim(),
            durationMs: Number($('inp-banner-duration').value) || 4500,
            soundEvent: $('inp-banner-sound').value.trim(),
        };

        d.rules = {
            ...(d.rules || {}),
            pvpAllowed: $('inp-rule-pvp').checked,
            allowBroomFlight: $('inp-rule-broom').checked,
            manaRegenMultiplier: Number($('inp-rule-mana').value) || 1.0,
        };

        if (state.selectedMobIdx >= 0 && d.proceduralMobs[state.selectedMobIdx]) {
            const m = d.proceduralMobs[state.selectedMobIdx];
            m.spawnerId = $('inp-mob-id').value.trim() || m.spawnerId;
            m.displayName = $('inp-mob-name').value.trim() || m.archetypeId;
            m.archetypeId = $('inp-mob-archetype').value.trim() || m.archetypeId;
            m.maxAlive = Number($('inp-mob-maxalive').value) || 1;
            m.respawnSec = Number($('inp-mob-respawn').value) || 45;
            m.patrolRadius = Number($('inp-mob-patrol').value) || 0;
            m.aggroRadius = Number($('inp-mob-aggro').value) || 1500;
            m.activeTime = $('inp-mob-time').value || 'any';
            m.stats = {
                level: Number($('inp-mob-level').value) || 10,
                maxHealth: Number($('inp-mob-hp').value) || 600,
                damageMultiplier: Number($('inp-mob-dmg').value) || 1.0,
                moveSpeedMultiplier: Number($('inp-mob-spd').value) || 1.0,
                scale: Number($('inp-mob-scale').value) || 1.0,
            };
            m.lootTable = normalizeMobLootSafe(m.lootTable);
        }

        if (state.selectedResIdx >= 0 && d.proceduralResources[state.selectedResIdx]) {
            const r = d.proceduralResources[state.selectedResIdx];
            r.nodePoolId = $('inp-res-id').value.trim() || r.nodePoolId;
            r.label = $('inp-res-label').value.trim() || r.nodePoolId;
            r.maxNodes = Number($('inp-res-max').value) || 4;
            r.minSpacingUnits = Number($('inp-res-spacing').value) || 400;
            r.respawnSec = Number($('inp-res-respawn').value) || 120;
            r.hitsRequired = Number($('inp-res-hits').value) || 1;
            r.harvestMethod = $('inp-res-method').value || 'spell_or_interact';
            r.requiredSpells = $('inp-res-spells').value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
            r.variants = normalizeResVariantsSafe(r.variants);
        }
    }

    function bindDashboardControls() {
        const panel = $('poly-panel');
        global.ViccsOrnaments?.injectFrameCorners?.(panel);
        global.ViccsOrnaments?.injectFrameCorners?.($('draw-hud-bar'));
        const divHost = $('poly-divider');
        if (divHost && divHost.childElementCount === 0 && global.ViccsOrnaments?.createDivider) {
            divHost.appendChild(global.ViccsOrnaments.createDivider('poly-ornament-divider'));
        }

        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                syncDraftFromInputs();
                switchTab(btn.dataset.tab);
            });
        });

        $('sel-zone-picker')?.addEventListener('change', (e) => {
            const val = e.target.value;
            if (val === '__new__') return;
            const found = state.zones.find((z) => z.zoneId === val);
            if (found) {
                state.draft = cloneZone(found);
                state.selectedMobIdx = state.draft.proceduralMobs.length ? 0 : -1;
                state.selectedResIdx = state.draft.proceduralResources.length ? 0 : -1;
                renderAllDashboard();
            }
        });

        $('btn-new-zone')?.addEventListener('click', () => {
            state.draft = createBlankZone();
            state.selectedMobIdx = -1;
            state.selectedResIdx = -1;
            renderAllDashboard();
            switchTab('geometry');
        });

        $('btn-save-zone')?.addEventListener('click', () => {
            syncDraftFromInputs();
            emitToClient('action', {
                action: 'save-zone',
                zoneId: state.draft.zoneId,
                definition: state.draft,
            });
        });

        $('btn-close-dashboard')?.addEventListener('click', () => emitToClient('close', {}));
        $('inp-zone-type')?.addEventListener('change', () => {
            syncDraftFromInputs();
            renderGeometryTab();
            pushPreviewToClient();
        });
        $('inp-zone-color-picker')?.addEventListener('input', (e) => {
            const hex = normalizeHexColor(e.target.value);
            if (!hex) return;
            state.draft.color = hex;
            applyZoneColorToControls(hex);
            pushPreviewToClient();
        });
        $('inp-zone-color')?.addEventListener('input', (e) => {
            const hex = normalizeHexColor(e.target.value);
            if (!hex) return;
            state.draft.color = hex;
            const picker = $('inp-zone-color-picker');
            if (picker) picker.value = hex;
            document.querySelectorAll?.('.color-swatch')?.forEach?.((btn) => {
                btn.classList?.toggle?.('is-active', normalizeHexColor(btn.dataset?.color) === hex);
            });
            pushPreviewToClient();
        });
        $('inp-zone-color')?.addEventListener('change', (e) => {
            const hex = normalizeHexColor(e.target.value) || resolveZoneColor(state.draft);
            state.draft.color = hex;
            applyZoneColorToControls(hex);
            pushPreviewToClient();
        });
        document.querySelectorAll?.('.color-swatch')?.forEach?.((btn) => {
            btn.addEventListener('click', () => {
                const hex = normalizeHexColor(btn.dataset?.color);
                if (!hex) return;
                state.draft.color = hex;
                applyZoneColorToControls(hex);
                pushPreviewToClient();
            });
        });
        $('chk-debug-preview')?.addEventListener('change', (e) => {
            state.debugPreview = e.target.checked;
            syncDraftFromInputs();
            pushPreviewToClient();
        });
        $('btn-add-self-pt')?.addEventListener('click', () => emitToClient('sampleSelfPos', {}));
        $('btn-center-self-box')?.addEventListener('click', () => emitToClient('sampleSelfPos', {}));
        $('btn-center-self-sphere')?.addEventListener('click', () => emitToClient('sampleSelfPos', {}));
        $('btn-read-floor')?.addEventListener('click', () => emitToClient('readFloor', {}));
        $('btn-auto-z')?.addEventListener('click', () => {
            const ref = state.draft.type === 'poly' ? state.draft.points?.[0] : state.draft.center;
            emitToClient('autoAdjustZ', ref || {});
        });
        $('btn-enter-draw')?.addEventListener('click', () => {
            syncDraftFromInputs();
            emitToClient('setDrawMode', { enabled: true, zone: state.draft });
        });
        $('btn-draw-return')?.addEventListener('click', () => {
            emitToClient('setDrawMode', { enabled: false });
        });

        const triggerFlyMode = () => {
            syncDraftFromInputs();
            state.debugPreview = true;
            if ($('chk-debug-preview')) $('chk-debug-preview').checked = true;
            pushPreviewToClient();
            emitToClient('setFlyMode', { enabled: true, zone: state.draft });
        };
        $('btn-fly-mode')?.addEventListener('click', triggerFlyMode);
        $('btn-fly-mode-top')?.addEventListener('click', triggerFlyMode);
        $('btn-fly-return')?.addEventListener('click', () => {
            emitToClient('setFlyMode', { enabled: false });
        });

        $('chk-show-nodes')?.addEventListener('change', (e) => {
            state.showNodes = Boolean(e.target.checked);
            emitToClient('setNodesInspector', { enabled: state.showNodes });
        });

        $('sel-banner-sound')?.addEventListener('change', (e) => {
            $('inp-banner-sound').value = e.target.value;
        });
        $('inp-rule-mana')?.addEventListener('input', (e) => {
            $('lbl-mana-mult').textContent = `${Number(e.target.value).toFixed(1)}x`;
        });
        $('btn-test-banner')?.addEventListener('click', () => {
            syncDraftFromInputs();
            emitToClient('action', {
                action: 'test-banner',
                zoneId: state.draft.zoneId,
                definition: state.draft,
            });
        });

        $('btn-add-mob')?.addEventListener('click', () => {
            syncDraftFromInputs();
            const chosenId = $('sel-mob-quick')?.value || state.presets.archetypes?.[0]?.id || 'Spider_Venomous';
            const nextIdx = state.draft.proceduralMobs.length + 1;
            const entry = {
                spawnerId: `mob_${nextIdx}`,
                displayName: 'Criatura Hostil',
                archetypeId: chosenId,
                maxAlive: 3,
                respawnSec: 45,
                activeTime: 'any',
                patrolRadius: 800,
                aggroRadius: 1500,
                stats: { level: 15, maxHealth: 650, damageMultiplier: 1.0, moveSpeedMultiplier: 1.0, scale: 1.0 },
                lootTable: [],
            };
            applyMobPresetToEntry(entry, chosenId, nextIdx, true);
            state.draft.proceduralMobs.push(entry);
            state.selectedMobIdx = state.draft.proceduralMobs.length - 1;
            renderMobsTab();
        });

        $('btn-del-mob')?.addEventListener('click', () => {
            if (state.selectedMobIdx < 0) return;
            state.draft.proceduralMobs.splice(state.selectedMobIdx, 1);
            state.selectedMobIdx = state.draft.proceduralMobs.length ? 0 : -1;
            renderMobsTab();
        });

        $('sel-mob-archetype')?.addEventListener('change', (e) => {
            const m = state.selectedMobIdx >= 0 ? state.draft.proceduralMobs[state.selectedMobIdx] : null;
            if (m) {
                syncDraftFromInputs();
                applyMobPresetToEntry(m, e.target.value, state.selectedMobIdx + 1, true);
                renderMobsTab();
            } else {
                $('inp-mob-archetype').value = e.target.value;
            }
        });

        $('btn-apply-mob-preset')?.addEventListener('click', () => {
            const m = state.selectedMobIdx >= 0 ? state.draft.proceduralMobs[state.selectedMobIdx] : null;
            const archId = $('sel-mob-archetype')?.value;
            if (!m || !archId) return;
            syncDraftFromInputs();
            applyMobPresetToEntry(m, archId, state.selectedMobIdx + 1, true);
            renderMobsTab();
        });

        ['level', 'scale', 'dmg', 'spd'].forEach((k) => {
            $(`inp-mob-${k}`)?.addEventListener('input', (e) => {
                const val = Number(e.target.value);
                $(`lbl-mob-${k}`).textContent = k === 'level' ? String(val) : `${val.toFixed(2)}x`;
            });
        });

        $('btn-add-res')?.addEventListener('click', () => {
            syncDraftFromInputs();
            const chosenResId = $('sel-res-quick')?.value || state.presets.resourceProps?.[0]?.id || 'moonstone_small';
            const nextIdx = state.draft.proceduralResources.length + 1;
            const entry = {
                nodePoolId: `veio_${nextIdx}`,
                label: 'Veio de Pedra da Lua',
                maxNodes: 5,
                minSpacingUnits: 400,
                respawnSec: 120,
                harvestMethod: 'spell_or_interact',
                requiredSpells: ['diffindo', 'confringo'],
                hitsRequired: 2,
                variants: [
                    { weight: 100, propAsset: '/Game/Environment/Props/Moonstone_Cluster_Small', itemId: 'moonstone', minYield: 2, maxYield: 4 },
                ],
            };
            applyResourcePresetToEntry(entry, chosenResId, nextIdx, true);
            state.draft.proceduralResources.push(entry);
            state.selectedResIdx = state.draft.proceduralResources.length - 1;
            renderResourcesTab();
        });

        $('btn-del-res')?.addEventListener('click', () => {
            if (state.selectedResIdx < 0) return;
            state.draft.proceduralResources.splice(state.selectedResIdx, 1);
            state.selectedResIdx = state.draft.proceduralResources.length ? 0 : -1;
            renderResourcesTab();
        });

        $('btn-apply-res-preset')?.addEventListener('click', () => {
            const r = state.selectedResIdx >= 0 ? state.draft.proceduralResources[state.selectedResIdx] : null;
            const presetId = $('sel-res-preset')?.value;
            if (!r || !presetId) return;
            syncDraftFromInputs();
            applyResourcePresetToEntry(r, presetId, state.selectedResIdx + 1, true);
            renderResourcesTab();
        });

        $('btn-add-res-variant')?.addEventListener('click', () => {
            const r = state.selectedResIdx >= 0 ? state.draft.proceduralResources[state.selectedResIdx] : null;
            if (!r) return;
            const presetId = $('sel-res-preset')?.value;
            const p = (state.presets.resourceProps || []).find((item) => item.id === presetId);
            if (!p) return;
            syncDraftFromInputs();
            const nextVariants = normalizeResVariantsSafe([
                ...(Array.isArray(r.variants) ? r.variants : []),
                {
                    weight: 50,
                    propAsset: p.propAsset,
                    itemId: p.itemId,
                    minYield: Number(p.minYield) || 1,
                    maxYield: Number(p.maxYield) || 3,
                },
            ]);
            r.variants = nextVariants;
            renderResourcesTab();
        });

        $('inp-zones-search')?.addEventListener('input', renderZonesListTab);
        $('sel-zones-filter-danger')?.addEventListener('change', renderZonesListTab);
        $('btn-zones-refresh')?.addEventListener('click', () => emitToClient('action', { action: 'refresh' }));

        global.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !$('poly-overlay')?.classList.contains('hidden')) {
                if (global.ViccsLootEditor?.isItemPickerOpen?.()) {
                    e.preventDefault();
                    global.ViccsLootEditor.closeItemPicker();
                    return;
                }
                e.preventDefault();
                emitToClient('close', {});
            }
        });
    }

    // ─── Eventos do Client V8 ──────────────────────────────────

    onClientEvent('viccs:zones:theme', (data) => {
        if (data?.house) global.ViccsOrnaments?.applyHouseTheme?.(data.house);
    });

    onClientEvent('viccs:zones:debugFrame', (frame) => {
        if (LAYER === 'overlay') renderDebugCanvas(frame);
    });

    onClientEvent('viccs:zones:banner:show', (payload) => {
        if (LAYER === 'overlay') showBannerOverlay(payload);
    });

    onClientEvent('viccs:zones:banner:hide', () => {
        if (LAYER === 'overlay') hideBannerOverlay();
    });

    onClientEvent('viccs:zones:openDashboard', (data) => {
        if (LAYER !== 'dashboard') return;
        state.zones = Array.isArray(data?.zones) ? data.zones : [];
        if (data?.presets) state.presets = { ...state.presets, ...data.presets };

        const targetId = data?.selectedZoneId || state.zones[0]?.zoneId;
        const found = state.zones.find((z) => z.zoneId === targetId);
        state.draft = found ? cloneZone(found) : createBlankZone();
        state.selectedMobIdx = state.draft.proceduralMobs.length ? 0 : -1;
        state.selectedResIdx = state.draft.proceduralResources.length ? 0 : -1;

        $('poly-overlay')?.classList.remove('hidden');
        $('draw-hud-bar')?.classList.add('hidden');
        $('fly-hud-bar')?.classList.add('hidden');
        if ($('chk-show-nodes')) $('chk-show-nodes').checked = state.showNodes;
        showFeedback('');
        renderAllDashboard();
    });

    onClientEvent('viccs:zones:closeDashboard', () => {
        $('poly-overlay')?.classList.add('hidden');
        $('draw-hud-bar')?.classList.add('hidden');
        $('fly-hud-bar')?.classList.add('hidden');
        state.drawMode = false;
        state.flyMode = false;
    });

    onClientEvent('viccs:zones:flyModeChanged', (data) => {
        if (LAYER !== 'dashboard') return;
        state.flyMode = Boolean(data?.enabled);
        $('poly-overlay')?.classList.toggle('hidden', state.flyMode || state.drawMode);
        $('fly-hud-bar')?.classList.toggle('hidden', !state.flyMode);
        $('fly-zone-name').textContent = state.draft.label || state.draft.zoneId;
        $('fly-nodes-count').textContent = `${state.nodesCount} node(s)`;
        pushPreviewToClient();
    });

    onClientEvent('viccs:zones:nodesSnapshot', (data) => {
        if (LAYER !== 'dashboard') return;
        state.nodesCount = Number(data?.count) || 0;
        if ($('lbl-nodes-count')) $('lbl-nodes-count').textContent = String(state.nodesCount);
        if ($('fly-nodes-count')) $('fly-nodes-count').textContent = `${state.nodesCount} node(s)`;
    });

    onClientEvent('viccs:zones:nodesInspectorState', (data) => {
        if (LAYER !== 'dashboard') return;
        state.showNodes = Boolean(data?.enabled);
        if ($('chk-show-nodes')) $('chk-show-nodes').checked = state.showNodes;
    });

    onClientEvent('viccs:zones:dashboard:sync', (data) => {
        if (LAYER !== 'dashboard') return;
        state.zones = Array.isArray(data?.zones) ? data.zones : [];
        if (data?.selectedZoneId) {
            const found = state.zones.find((z) => z.zoneId === data.selectedZoneId);
            if (found) state.draft = cloneZone(found);
        }
        renderAllDashboard();
    });

    onClientEvent('viccs:zones:dashboard:feedback', (data) => {
        if (data?.message) showFeedback(data.message, data.ok === false);
    });

    onClientEvent('viccs:zones:drawModeChanged', (data) => {
        if (LAYER !== 'dashboard') return;
        state.drawMode = Boolean(data?.enabled);
        $('poly-overlay')?.classList.toggle('hidden', state.drawMode);
        $('draw-hud-bar')?.classList.toggle('hidden', !state.drawMode);
        $('draw-zone-name').textContent = state.draft.label || state.draft.zoneId;
        $('draw-vertex-count').textContent = `${state.draft.points?.length || 0} vértices`;
        pushPreviewToClient();
    });

    onClientEvent('viccs:zones:sampledPoint', (data) => {
        if (LAYER !== 'dashboard' || !data?.point) return;
        const pt = { x: Math.round(data.point.x * 100) / 100, y: Math.round(data.point.y * 100) / 100 };
        if (state.draft.type === 'poly') {
            state.draft.points = state.draft.points || [];
            state.draft.points.push(pt);
            renderVerticesList();
        } else {
            state.draft.center = { x: pt.x, y: pt.y, z: Math.round((data.point.z || 0) * 100) / 100 };
            renderGeometryTab();
        }
        pushPreviewToClient();
    });

    onClientEvent('viccs:zones:undoPoint', () => {
        if (LAYER !== 'dashboard' || state.draft.type !== 'poly') return;
        if (Array.isArray(state.draft.points) && state.draft.points.length > 0) {
            state.draft.points.pop();
            renderVerticesList();
            pushPreviewToClient();
        }
    });

    onClientEvent('viccs:zones:zBoundsAdjusted', (data) => {
        if (LAYER !== 'dashboard' || !data) return;
        state.draft.minZ = Number(data.minZ);
        state.draft.maxZ = Number(data.maxZ);
        if (data.floorId !== undefined) state.draft.floorId = data.floorId;
        renderGeometryTab();
        pushPreviewToClient();
    });

    onClientEvent('viccs:zones:floorRead', (data) => {
        if (LAYER !== 'dashboard') return;
        state.draft.floorId = data?.floorId ?? null;
        renderGeometryTab();
    });

    function init() {
        if (LAYER === 'dashboard') {
            global.ViccsOrnaments?.enhanceSelects?.(document);
            bindDashboardControls();
            window.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape') {
                    ev.preventDefault();
                    if (global.ViccsLootEditor?.isItemPickerOpen?.()) {
                        global.ViccsLootEditor.closeItemPicker();
                    } else if (state.flyMode) {
                        state.flyMode = false;
                        emitToClient('viccs:zones:flyMode', { enabled: false });
                    } else if (state.drawMode) {
                        state.drawMode = false;
                        emitToClient('viccs:zones:drawMode', { enabled: false });
                    } else {
                        emitToClient('viccs:zones:close', {});
                    }
                }
            });
        }
        emitToClient('ready', { layer: LAYER });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);

