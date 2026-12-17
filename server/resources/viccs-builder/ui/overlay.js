// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Overlay Canvas Renderer (3D Gizmo + Ghost)
// Arquivo: ui/overlay.js
// Descrição: Desenha eixos X/Y/Z, planos XY/XZ/YZ, anéis de
//            rotação, caixa fantasma e gerencia arrasto do mouse.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const G = global.ViccsBuilderGizmoMath || {};
    const canvas = document.getElementById('gizmo-canvas');
    const ctx = canvas.getContext('2d');
    const hudModeBadge = document.getElementById('hud-mode-badge');
    const hudTargetName = document.getElementById('hud-target-name');
    const hudKeysLegend = document.getElementById('hud-keys-legend');
    const aimReticle = document.getElementById('aim-reticle');
    const btnHudPanel = document.getElementById('btn-hud-panel');

    const COLORS = {
        x: '#e85d54',
        y: '#65c96e',
        z: '#5ca9e6',
        hover: '#ead6a6',
        ghost: '#ead6a6',
        nativeTarget: '#5ce1e6',
        builderTarget: '#8fd48b',
        npcTarget: '#e5b85c',
        entityTarget: '#f08a5d',
    };

    let lastFrame = null;
    let cachedHandles = [];
    let hoveredHandle = null;
    let draggingHandle = null;
    let cameraHold = false;
    const heldMoveKeys = new Set();

    function normalizeMoveKey(ev) {
        const k = String(ev?.key || '').toLowerCase();
        if (k === ' ' || ev?.code === 'Space') return 'space';
        if (k === 'control') return 'control';
        if (k === 'shift') return 'shift';
        if (k === 'alt') return 'alt';
        if (['w', 'a', 's', 'd', 'e', 'q', 'c'].includes(k)) return k;
        return null;
    }

    function pushFlyKeys() {
        emitToClient('viccs:builder:overlay:flyKeys', { keys: [...heldMoveKeys] });
    }

    function emitToClient(eventName, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, JSON.stringify(payload || {}));
            }
        } catch (_) { }
    }

    function resizeCanvas() {
        const w = window.innerWidth || 1920;
        const h = window.innerHeight || 1080;
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
    }

    function drawSegment(ax, ay, bx, by, color, width = 3) {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.stroke();
    }

    function drawArrowTip(x, y, dx, dy, color, label, active) {
        const angle = Math.atan2(dy, dx);
        const size = active ? 13 : 10;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-size, -size * 0.52);
        ctx.lineTo(-size, size * 0.52);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();

        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = color;
        ctx.fillText(label, x + 10, y - 6);
    }

    function renderFrame(frame) {
        resizeCanvas();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        cachedHandles = [];
        if (!frame) return;

        const wRatio = canvas.width / Math.max(1, frame.viewport?.width || canvas.width);
        const hRatio = canvas.height / Math.max(1, frame.viewport?.height || canvas.height);
        const toPx = (pt) => ({ x: pt.x * wRatio, y: pt.y * hRatio, visible: pt.visible });

        // HUD top bar
        const speedTag = frame.flyMode ? ` · VOO ${Math.round((Number(frame.flySpeed || 3800)) / 100)}m/s` : '';
        const snapTag = frame.snapEnabled === false ? ' · LIVRE' : '';
        const modeLabel = frame.mode === 'aim'
            ? (frame.flyMode ? `Mira + Voo Noclip${speedTag}${snapTag}` : `Mira Universal${snapTag}`)
            : (frame.mode === 'gizmo'
                ? `Gizmo 3D · ${frame.gizmoMode === 'rotate' ? 'Rotacionar' : frame.gizmoMode === 'scale' ? 'Escalar' : 'Mover'} (${frame.gizmoSpace === 'local' ? 'Local' : 'Mundo'})${speedTag}${snapTag}`
                : 'Painel Ativo');
        hudModeBadge.textContent = modeLabel;

        let targetText = 'Nenhum prop selecionado';
        if (frame.mode === 'gizmo' && frame.gizmo?.label) {
            targetText = frame.gizmo.targetKind === 'npc' ? `[NPC] ${frame.gizmo.label}` : frame.gizmo.label;
        } else if (frame.mode === 'aim' && frame.aimTarget) {
            const prefix = frame.aimTarget.kind === 'builderProp'
                ? '[Editável]'
                : frame.aimTarget.kind === 'builderNpc'
                    ? '[NPC Builder]'
                    : frame.aimTarget.kind === 'worldEntity'
                        ? '[Entidade]'
                        : (frame.aimTarget.editable ? '[Mundo HL]' : '[Ator Nativo]');
            targetText = `${prefix} ${frame.aimTarget.label}`;
        } else if (frame.mode === 'aim' && frame.ghost?.label) {
            const surf = frame.ghost.surfaceHint ? ` · ${frame.ghost.surfaceHint}` : '';
            targetText = `${frame.ghost.label}${surf}`;
        }
        hudTargetName.textContent = targetText;
        aimReticle.classList.toggle('hidden', frame.mode !== 'aim');

        if (hudKeysLegend) {
            if (frame.mode === 'gizmo') {
                hudKeysLegend.innerHTML = '<span><kbd>RMB</kbd>Câmera</span><span><kbd>WASD/E/Q</kbd>Voar</span><span><kbd>1/2/3</kbd>Modo</span><span><kbd>O</kbd>Espaço</span><span><kbd>B</kbd>Snap</span><span><kbd>G</kbd>Chão</span><span><kbd>Ctrl+D</kbd>Dup</span><span><kbd>DEL</kbd>Del</span><span><kbd>TAB</kbd>Painel</span>';
            } else {
                const delLabel = frame.aimTarget?.kind === 'builderNpc' || frame.aimTarget?.kind === 'builderProp' ? 'Remover' : 'Ocultar';
                const actionLabel = frame.aimTarget
                    ? (frame.aimTarget.kind === 'worldEntity' ? 'Inspecionar' : 'Selecionar')
                    : 'Colocar';
                const extra = !frame.aimTarget && frame.hasActiveCatalog ? '<span><kbd>R</kbd>/<kbd>Scroll</kbd>Girar</span>' : '';
                hudKeysLegend.innerHTML = `<span><kbd>E</kbd>/<kbd>LMB</kbd>${actionLabel}</span>${extra}<span><kbd>WASD</kbd>Mover</span><span><kbd>B</kbd>Snap</span><span><kbd>N</kbd>Voo</span><span><kbd>DEL</kbd>${delLabel}</span><span><kbd>TAB</kbd>Painel</span>`;
            }
        }

        // Marcadores discretos apenas no modo Mira
        if (frame.mode === 'aim') {
            for (const m of frame.markers || []) {
                const mp = toPx(m);
                ctx.beginPath();
                ctx.arc(mp.x, mp.y, m.kind === 'npc' ? 4.5 : 4, 0, Math.PI * 2);
                ctx.fillStyle = m.kind === 'npc' ? 'rgba(229, 184, 92, 0.86)' : 'rgba(201, 176, 122, 0.72)';
                ctx.fill();
            }
        }

        // Caixa 3D no modo Mira (alvo do mundo, NPC ou fantasma de colocação)
        if (frame.mode === 'aim' && frame.ghost && frame.ghost.center?.visible) {
            const c = frame.ghost.corners.map(toPx);
            const edges = [
                [0, 1], [1, 2], [2, 3], [3, 0],
                [4, 5], [5, 6], [6, 7], [7, 4],
                [0, 4], [1, 5], [2, 6], [3, 7],
            ];
            const kind = frame.ghost.kind || 'place';
            const strokeColor = kind === 'builderProp'
                ? COLORS.builderTarget
                : kind === 'builderNpc'
                    ? COLORS.npcTarget
                    : kind === 'worldEntity'
                        ? COLORS.entityTarget
                        : (kind === 'levelObject' ? COLORS.nativeTarget : 'rgba(234, 214, 166, 0.85)');
            ctx.save();
            if (kind === 'place' || kind === 'empty') ctx.setLineDash([5, 5]);
            for (const [i, j] of edges) {
                if (c[i]?.visible && c[j]?.visible) {
                    drawSegment(c[i].x, c[i].y, c[j].x, c[j].y, strokeColor, (kind === 'levelObject' || kind === 'builderProp' || kind === 'builderNpc' || kind === 'worldEntity') ? 2.2 : 1.8);
                }
            }
            ctx.restore();
            const cp = toPx(frame.ghost.center);
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = strokeColor;
            ctx.fill();
        }

        // Gizmo 3D apenas quando em modo Gizmo e com alvo válido
        const gz = frame.gizmo;
        if (frame.mode !== 'gizmo' || !gz || !gz.origin?.visible) return;
        const o = toPx(gz.origin);

        if (gz.ghost && Array.isArray(gz.ghost.corners)) {
            const c = gz.ghost.corners.map(toPx);
            const edges = [
                [0, 1], [1, 2], [2, 3], [3, 0],
                [4, 5], [5, 6], [6, 7], [7, 4],
                [0, 4], [1, 5], [2, 6], [3, 7],
            ];
            const boxStroke = gz.targetKind === 'prop' ? 'rgba(143, 212, 139, 0.85)' : 'rgba(229, 184, 92, 0.85)';
            ctx.save();
            ctx.setLineDash([5, 4]);
            for (const [i, j] of edges) {
                if (c[i]?.visible && c[j]?.visible) {
                    drawSegment(c[i].x, c[i].y, c[j].x, c[j].y, boxStroke, 1.8);
                }
            }
            ctx.restore();
        }
        if (gz.facingEnd?.visible) {
            const fp = toPx(gz.facingEnd);
            drawSegment(o.x, o.y, fp.x, fp.y, '#ead6a6', 2);
            drawArrowTip(fp.x, fp.y, fp.x - o.x, fp.y - o.y, '#ead6a6', 'FRENTE', true);
        }

        // Anéis de rotação
        if (frame.gizmoMode === 'rotate' && gz.rings) {
            for (const axis of ['x', 'y', 'z']) {
                const handleId = `ring_${axis}`;
                const active = hoveredHandle === handleId || draggingHandle === handleId;
                const color = active ? COLORS.hover : COLORS[axis];
                const pts = (gz.rings[axis] || []).map(toPx);

                ctx.beginPath();
                let started = false;
                for (const pt of pts) {
                    if (!pt.visible) { started = false; continue; }
                    if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
                    else ctx.lineTo(pt.x, pt.y);
                }
                ctx.strokeStyle = color;
                ctx.lineWidth = active ? 4 : 2.5;
                ctx.stroke();

                cachedHandles.push({ id: handleId, kind: 'ring', points: pts.filter((p) => p.visible) });
            }
        }

        // Planos XY / XZ / YZ para Translate
        if (frame.gizmoMode === 'translate' && gz.planes) {
            for (const pKey of ['xy', 'xz', 'yz']) {
                const pt = gz.planes[pKey];
                if (!pt?.visible) continue;
                const sp = toPx(pt);
                const handleId = `plane_${pKey}`;
                const active = hoveredHandle === handleId || draggingHandle === handleId;
                ctx.fillStyle = active ? 'rgba(234, 214, 166, 0.75)' : 'rgba(201, 176, 122, 0.28)';
                ctx.strokeStyle = active ? COLORS.hover : 'rgba(234, 214, 166, 0.85)';
                ctx.lineWidth = 1.5;
                ctx.fillRect(sp.x - 8, sp.y - 8, 16, 16);
                ctx.strokeRect(sp.x - 8, sp.y - 8, 16, 16);
                cachedHandles.push({ id: handleId, kind: 'plane', points: [{ x: sp.x, y: sp.y }] });
            }
        }

        // Eixos X / Y / Z (Translate e Scale)
        for (const axis of ['x', 'y', 'z']) {
            const end = gz.screenAxes?.[axis];
            if (!end?.visible) continue;
            const ep = toPx(end);
            const handleId = `axis_${axis}`;
            const active = hoveredHandle === handleId || draggingHandle === handleId;
            const color = active ? COLORS.hover : COLORS[axis];

            drawSegment(o.x, o.y, ep.x, ep.y, color, active ? 4.5 : 3);
            if (frame.gizmoMode === 'scale') {
                const sz = active ? 11 : 8;
                ctx.fillStyle = color;
                ctx.fillRect(ep.x - sz / 2, ep.y - sz / 2, sz, sz);
            } else {
                drawArrowTip(ep.x, ep.y, ep.x - o.x, ep.y - o.y, color, axis.toUpperCase(), active);
            }

            cachedHandles.push({
                id: handleId,
                kind: 'axis',
                points: [{ x: o.x, y: o.y }, { x: ep.x, y: ep.y }],
            });
        }

        // Centro livre / Escala uniforme
        const centerActive = hoveredHandle === 'center' || draggingHandle === 'center';
        ctx.beginPath();
        ctx.arc(o.x, o.y, centerActive ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = centerActive ? COLORS.hover : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#090e17';
        ctx.lineWidth = 2;
        ctx.stroke();
        cachedHandles.push({ id: 'center', kind: 'center', points: [{ x: o.x, y: o.y }] });
    }

    canvas.addEventListener('mousemove', (ev) => {
        if (cameraHold && (ev.buttons & 2) === 0) {
            cameraHold = false;
            canvas.style.cursor = hoveredHandle ? 'grab' : 'default';
            emitToClient('viccs:builder:overlay:cameraHold', { active: false });
        }
        const w = Math.max(1, canvas.width);
        const h = Math.max(1, canvas.height);
        const normX = ev.clientX / w;
        const normY = ev.clientY / h;

        if (draggingHandle) {
            emitToClient('viccs:builder:overlay:dragMove', {
                normX,
                normY,
                shiftKey: ev.shiftKey,
                ctrlKey: ev.ctrlKey,
            });
            return;
        }

        const picked = G.pickGizmoHandle ? G.pickGizmoHandle(ev.clientX, ev.clientY, cachedHandles, 14) : null;
        if (picked !== hoveredHandle) {
            hoveredHandle = picked;
            canvas.style.cursor = picked ? 'grab' : 'default';
            emitToClient('viccs:builder:overlay:hover', { handleId: picked });
            if (lastFrame) renderFrame(lastFrame);
        }
    });

    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    canvas.addEventListener('mousedown', (ev) => {
        if (ev.button === 2) {
            ev.preventDefault();
            cameraHold = true;
            draggingHandle = null;
            canvas.style.cursor = 'none';
            emitToClient('viccs:builder:overlay:cameraHold', { active: true });
            return;
        }
        if (ev.button !== 0 || !hoveredHandle) return;
        draggingHandle = hoveredHandle;
        canvas.style.cursor = 'grabbing';
        emitToClient('viccs:builder:overlay:dragStart', {
            handleId: draggingHandle,
            normX: ev.clientX / Math.max(1, canvas.width),
            normY: ev.clientY / Math.max(1, canvas.height),
        });
    });

    window.addEventListener('mouseup', (ev) => {
        if (ev?.button === 2 && cameraHold) {
            cameraHold = false;
            canvas.style.cursor = hoveredHandle ? 'grab' : 'default';
            emitToClient('viccs:builder:overlay:cameraHold', { active: false });
        }
        if (!draggingHandle) return;
        draggingHandle = null;
        canvas.style.cursor = hoveredHandle ? 'grab' : 'default';
        emitToClient('viccs:builder:overlay:dragEnd', {});
    });

    window.addEventListener('keydown', (ev) => {
        const mv = normalizeMoveKey(ev);
        if (mv) {
            const added = !heldMoveKeys.has(mv);
            heldMoveKeys.add(mv);
            if (added) pushFlyKeys();
        }

        if (ev.ctrlKey && !ev.repeat) {
            const lk = String(ev.key || '').toLowerCase();
            if (lk === 'z') {
                ev.preventDefault();
                emitToClient('viccs:builder:overlay:hotkey', { key: 'undo' });
                return;
            }
            if (lk === 'y') {
                ev.preventDefault();
                emitToClient('viccs:builder:overlay:hotkey', { key: 'redo' });
                return;
            }
            if (lk === 'd') {
                ev.preventDefault();
                emitToClient('viccs:builder:overlay:hotkey', { key: 'duplicate' });
                return;
            }
        }

        if (ev.repeat) return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'tab') {
            ev.preventDefault();
            emitToClient('viccs:builder:overlay:hotkey', { key: 'tab' });
        } else if (k === 'escape') {
            ev.preventDefault();
            emitToClient('viccs:builder:overlay:hotkey', { key: 'escape' });
        } else if (k === '1' || k === '2' || k === '3' || k === 'o' || k === 'g' || k === 'n' || k === 'b' || k === 'r') {
            emitToClient('viccs:builder:overlay:hotkey', { key: k });
        } else if (k === 'delete' || k === 'backspace') {
            emitToClient('viccs:builder:overlay:hotkey', { key: 'delete' });
        } else if (k === 'enter') {
            emitToClient('viccs:builder:overlay:hotkey', { key: 'enter' });
        }
    });

    canvas.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        emitToClient('viccs:builder:overlay:wheel', { deltaY: ev.deltaY, shiftKey: ev.shiftKey });
    }, { passive: false });

    window.addEventListener('keyup', (ev) => {
        const mv = normalizeMoveKey(ev);
        if (mv && heldMoveKeys.delete(mv)) {
            pushFlyKeys();
        }
    });

    window.addEventListener('blur', () => {
        // IMPORTANTE: Web.focusView(overlayView, false) durante RMB (cameraHold) dispara blur do Chromium;
        // nunca cancelar cameraHold nem zerar teclas aqui enquanto cameraHold estiver ativo.
        if (cameraHold) return;
        if (heldMoveKeys.size > 0) {
            heldMoveKeys.clear();
            pushFlyKeys();
        }
    });

    btnHudPanel.addEventListener('click', () => {
        emitToClient('viccs:builder:ui:setMode', { mode: 'panel' });
    });

    window.addEventListener('viccs:builder:overlay:frame', (ev) => {
        lastFrame = ev?.detail || null;
        renderFrame(lastFrame);
    });

    window.addEventListener('viccs:builder:theme', (ev) => {
        const theme = ev?.detail?.theme;
        if (theme) document.documentElement.setAttribute('data-house-theme', theme);
    });

    window.addEventListener('resize', () => {
        if (lastFrame) renderFrame(lastFrame);
    });

    emitToClient('viccs:builder:overlay:ready', {});
})(typeof globalThis !== 'undefined' ? globalThis : this);

