// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Client Dialogue View & Camera Controller
// Arquivo: client/dialogue-view.js
// Descrição: Exibe a UI diegética de diálogo do jogador, foca a
//            câmera suavemente no NPC e garante restauração segura
//            em ESC / saída / resourceStop.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const RESOURCE_NAME = 'viccs-builder';
    const DIALOGUE_URL = 'fw://resources/viccs-builder/ui/dialogue/index.html';
    const LEASE_OWNER = { resource: RESOURCE_NAME, id: 'dialogue' };

    function createDialogueController({ Hmp, events }) {
        let viewId = -1;
        let boundViewId = -1;
        let viewReady = false;
        let isOpen = false;
        let lease = null;
        let cameraFocused = false;
        let pendingPayload = null;

        function bindViewEvents(targetViewId) {
            if (targetViewId < 0 || boundViewId === targetViewId) return;
            if (typeof Web?.on !== 'function') return;
            boundViewId = targetViewId;

            Web.on(targetViewId, 'viccs:builder:dialogue:ready', () => {
                viewReady = true;
                if (pendingPayload) {
                    emitToView('viccs:builder:dialogue:state', pendingPayload);
                }
            });
            Web.on(targetViewId, 'viccs:builder:dialogue:pick', (raw) => {
                if (!isOpen) return;
                let parsed = {};
                try { parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) { }
                if (parsed?.optionId && events?.emitServer) {
                    events.emitServer('viccs:builder:dialogue:choose', JSON.stringify({ optionId: parsed.optionId }));
                }
            });
            Web.on(targetViewId, 'viccs:builder:dialogue:cancel', () => {
                close(true);
            });
        }

        function ensureView() {
            if (viewId >= 0) return viewId;
            if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return -1;
            viewId = Web.createView(DIALOGUE_URL, {
                visible: false,
                focus: false,
                zIndex: 240,
            });
            bindViewEvents(viewId);
            return viewId;
        }

        function emitToView(eventName, payload) {
            if (viewId < 0 || !viewReady || typeof Web?.emit !== 'function') return;
            try {
                Web.emit(viewId, eventName, payload || {});
            } catch (_) { }
        }

        function acquireControls() {
            if (!lease && Hmp?.input?.controls?.acquire) {
                try {
                    lease = Hmp.input.controls.acquire(LEASE_OWNER);
                } catch (_) { }
            }
        }

        function releaseControls() {
            if (lease) {
                try { lease.release(); } catch (_) { }
                lease = null;
            }
        }

        function focusNpcCamera(npcPos) {
            if (!npcPos || typeof Camera === 'undefined') return;
            try {
                if (typeof Camera.lookAt === 'function') {
                    Camera.lookAt({
                        x: Number(npcPos.x || 0),
                        y: Number(npcPos.y || 0),
                        z: Number(npcPos.z || 0) + 150,
                    }, true);
                    cameraFocused = true;
                }
            } catch (_) { }
        }

        function restoreNpcCamera() {
            if (!cameraFocused || typeof Camera === 'undefined') return;
            cameraFocused = false;
            try { Camera.clearLookAt?.(); } catch (_) { }
            try { Camera.restore?.({ duration: 0.35, curve: 'easeInOut' }); } catch (_) {
                try { Camera.restore?.(); } catch (_2) { }
            }
        }

        function showNode(payload) {
            ensureView();
            if (viewId < 0) return;

            pendingPayload = payload;
            if (!isOpen) {
                isOpen = true;
                acquireControls();
                try { Web.showView?.(viewId); } catch (_) { }
                try { Web.focusView?.(viewId); } catch (_) { }
                if (payload?.npcPosition) focusNpcCamera(payload.npcPosition);
            }
            emitToView('viccs:builder:dialogue:state', payload);
        }

        function close(notifyServer = false) {
            const wasOpen = isOpen;
            isOpen = false;
            pendingPayload = null;
            restoreNpcCamera();
            if (viewId >= 0) {
                try { Web.focusView?.(viewId, false); } catch (_) { }
                try { Web.hideView?.(viewId); } catch (_) { }
            }
            releaseControls();
            try { Events.emit?.('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-builder:dialogue' })); } catch (_) { }
            if (wasOpen && notifyServer && events?.emitServer) {
                try { events.emitServer('viccs:builder:dialogue:close', '{}'); } catch (_) { }
            }
        }

        function destroy() {
            close(false);
            if (viewId >= 0 && typeof Web?.destroyView === 'function') {
                try { Web.destroyView(viewId); } catch (_) { }
            }
            viewId = -1;
            boundViewId = -1;
            viewReady = false;
        }

        function registerBindings() {
            // Listeners da WebView são vinculados por viewId dentro de ensureView()
        }

        return {
            registerBindings,
            showNode,
            close,
            destroy,
            isOpen: () => isOpen,
            setTheme: (theme) => emitToView('viccs:builder:theme', { theme }),
        };
    }

    global.__viccsBuilderDialogueClient = {
        createDialogueController,
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);

