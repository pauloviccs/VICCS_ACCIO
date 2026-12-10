// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Client Shop View, Camera & HL FX Controller
// Arquivo: client/shop-view.js
// Descrição: Exibe a NUI diegética de loja de NPC, foca a câmera
//            no comerciante e executa SFX/VFX nativos de HL.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const RESOURCE_NAME = 'viccs-builder';
    const SHOP_URL = 'fw://resources/viccs-builder/ui/shop/index.html';
    const LEASE_OWNER = { resource: RESOURCE_NAME, id: 'shop' };

    function createShopController({ Hmp, events }) {
        let viewId = -1;
        let boundViewId = -1;
        let viewReady = false;
        let isOpen = false;
        let lease = null;
        let cameraFocused = false;
        let pendingPayload = null;
        const activeFxTimers = new Set();
        const activeFxHandles = new Set();

        function bindViewEvents(targetViewId) {
            if (targetViewId < 0 || boundViewId === targetViewId) return;
            if (typeof Web?.on !== 'function') return;
            boundViewId = targetViewId;

            Web.on(targetViewId, 'viccs:builder:shop:ready', () => {
                viewReady = true;
                if (pendingPayload) {
                    emitToView('viccs:builder:shop:state', pendingPayload);
                }
            });
            Web.on(targetViewId, 'viccs:builder:shop:buy', (raw) => {
                if (!isOpen) return;
                let parsed = {};
                try { parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) { }
                if (parsed?.offerId && events?.emitServer) {
                    events.emitServer('viccs:builder:shop:buy', JSON.stringify({
                        shopId: parsed.shopId,
                        offerId: parsed.offerId,
                        quantity: parsed.quantity || 1,
                    }));
                }
            });
            Web.on(targetViewId, 'viccs:builder:shop:sell', (raw) => {
                if (!isOpen) return;
                let parsed = {};
                try { parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) { }
                if (parsed?.offerId && events?.emitServer) {
                    events.emitServer('viccs:builder:shop:sell', JSON.stringify({
                        shopId: parsed.shopId,
                        offerId: parsed.offerId,
                        quantity: parsed.quantity || 1,
                    }));
                }
            });
            Web.on(targetViewId, 'viccs:builder:shop:cancel', () => {
                close(true);
            });
        }

        function ensureView() {
            if (viewId >= 0) return viewId;
            if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return -1;
            viewId = Web.createView(SHOP_URL, {
                visible: false,
                focus: false,
                zIndex: 245,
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
                        z: Number(npcPos.z || 0) + 148,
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

        function cleanupAllFx() {
            for (const timer of activeFxTimers) {
                clearTimeout(timer);
            }
            activeFxTimers.clear();
            for (const handle of activeFxHandles) {
                try {
                    if (typeof Fx !== 'undefined' && typeof Fx.destroy === 'function') {
                        Fx.destroy(handle);
                    }
                } catch (_) { }
            }
            activeFxHandles.clear();
        }

        function playWorldEffects(fxPayload = {}) {
            if (!fxPayload || typeof fxPayload !== 'object') return;
            const cue = String(fxPayload.cue || '').trim();
            if (cue && typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
                try { Audio.playSound(cue); } catch (_) { }
            }

            const vfxPath = String(fxPayload.vfx || '').trim();
            if (vfxPath && typeof Fx !== 'undefined' && typeof Fx.spawn === 'function') {
                const pos = fxPayload.position || (typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null);
                if (pos && Number.isFinite(Number(pos.x))) {
                    try {
                        const spawnPos = {
                            x: Number(pos.x),
                            y: Number(pos.y),
                            z: Number(pos.z) + 110,
                        };
                        const handle = Fx.spawn(vfxPath, spawnPos, {
                            pitch: 0,
                            yaw: 0,
                            roll: 0,
                            scale: Number(fxPayload.scale) || 0.85,
                        });
                        if (handle !== null && handle !== undefined) {
                            activeFxHandles.add(handle);
                            const t = setTimeout(() => {
                                activeFxTimers.delete(t);
                                activeFxHandles.delete(handle);
                                try { Fx.destroy?.(handle); } catch (_) { }
                            }, Math.max(900, Math.min(5000, Number(fxPayload.durationMs) || 2200)));
                            activeFxTimers.add(t);
                        }
                    } catch (_) { }
                }
            }
        }

        function showShop(payload) {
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
            emitToView('viccs:builder:shop:state', payload);
        }

        function updateShop(payload) {
            if (!isOpen) {
                showShop(payload);
                return;
            }
            pendingPayload = payload;
            emitToView('viccs:builder:shop:state', payload);
        }

        function showError(payload) {
            emitToView('viccs:builder:shop:error', payload || {});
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
            if (wasOpen && notifyServer && events?.emitServer) {
                try { events.emitServer('viccs:builder:shop:close', '{}'); } catch (_) { }
            }
        }

        function destroy() {
            close(false);
            cleanupAllFx();
            if (viewId >= 0 && typeof Web?.destroyView === 'function') {
                try { Web.destroyView(viewId); } catch (_) { }
            }
            viewId = -1;
            boundViewId = -1;
            viewReady = false;
        }

        return {
            showShop,
            updateShop,
            showError,
            playWorldEffects,
            close,
            destroy,
            isOpen: () => isOpen,
            setTheme: (theme) => emitToView('viccs:builder:theme', { theme }),
        };
    }

    global.__viccsBuilderShopClient = {
        createShopController,
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);

