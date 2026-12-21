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
                        quantity: parsed.quantity !== undefined ? parsed.quantity : 1,
                    }));
                } else {
                    emitToView('viccs:builder:shop:error', { message: 'Item inválido para compra.' });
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
                        quantity: parsed.quantity !== undefined ? parsed.quantity : 1,
                    }));
                } else {
                    emitToView('viccs:builder:shop:error', { message: 'Item inválido para venda.' });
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

        const LOOP_RISK_CUES = new Set([
            'nurturing_brewing_completebrewing_play',
            'nurturing_brewing_cauldronspawn_play',
            'brewdone',
            'cauldron',
        ]);
        const preloadedBanks = new Set();
        let activeSoundHandle = 0;
        let cachedAudioApi;

        function getAudioApi() {
            if (cachedAudioApi !== undefined) return cachedAudioApi;
            try {
                cachedAudioApi = (typeof Imports !== 'undefined' && typeof Imports.get === 'function') ? (Imports.get('hmp-audio') || null) : null;
            } catch (_) {
                cachedAudioApi = null;
            }
            return cachedAudioApi;
        }

        function resolveClientAudioCue(rawCue) {
            const trimmed = String(rawCue || '').trim();
            if (!trimmed) return '';
            const lower = trimmed.toLowerCase();
            if (LOOP_RISK_CUES.has(lower)) {
                return lower === 'cauldron' ? 'COM_38_Chest_Appearing_Stinger' : 'fgb_magic_item_pickup_Play';
            }
            let resolved = trimmed;
            try {
                const audioApi = getAudioApi();
                if (typeof audioApi?.catalog?.resolve === 'function') {
                    resolved = String(audioApi.catalog.resolve(trimmed) || trimmed).trim();
                }
            } catch (_) { }
            if (LOOP_RISK_CUES.has(resolved.toLowerCase())) {
                return 'fgb_magic_item_pickup_Play';
            }
            return resolved;
        }

        function ensureCueBankLoaded(cue, explicitBank = null) {
            if (typeof Audio === 'undefined') return null;
            let bank = explicitBank ? String(explicitBank).trim() : '';
            if (!bank) {
                try {
                    const audioApi = getAudioApi();
                    if (typeof audioApi?.catalog?.bankFor === 'function') {
                        bank = String(audioApi.catalog.bankFor(cue) || '').trim();
                    }
                } catch (_) { bank = ''; }
            }
            if (!bank && typeof Audio.bankFor === 'function') {
                try { bank = String(Audio.bankFor(cue) || '').trim(); } catch (_) { bank = ''; }
            }
            if (!bank) return null;
            try {
                const loaded = typeof Audio.isBankLoaded === 'function' ? Boolean(Audio.isBankLoaded(bank)) : false;
                if (!loaded && typeof Audio.loadBank === 'function') {
                    preloadedBanks.add(bank);
                    Audio.loadBank(bank);
                }
            } catch (_) { }
            return bank;
        }

        function preloadSfxBanks(cues = []) {
            if (typeof Audio === 'undefined' || !Array.isArray(cues)) return 0;
            let count = 0;
            for (const rawCue of cues) {
                const resolved = resolveClientAudioCue(rawCue);
                if (!resolved) continue;
                if (ensureCueBankLoaded(resolved)) count++;
            }
            return count;
        }

        function stopActiveSound() {
            if (!activeSoundHandle) return;
            const prev = activeSoundHandle;
            activeSoundHandle = 0;
            try {
                if (typeof Audio !== 'undefined' && typeof Audio.stopSound === 'function') {
                    Audio.stopSound(prev);
                }
            } catch (_) { }
        }

        function stopSoundAfterDelay(soundHandle, lowerCue, delayMs = 3500) {
            if (!soundHandle && lowerCue !== 'accio_cast') return;
            const stopTimer = setTimeout(() => {
                activeFxTimers.delete(stopTimer);
                try {
                    if (soundHandle && typeof Audio !== 'undefined' && typeof Audio.stopSound === 'function') {
                        Audio.stopSound(soundHandle);
                    }
                    if (activeSoundHandle === soundHandle) activeSoundHandle = 0;
                    if (lowerCue === 'accio_cast' && typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
                        Audio.playSound('accio_release');
                    }
                } catch (_) { }
            }, delayMs);
            activeFxTimers.add(stopTimer);
        }

        function attemptNativeAudioPlay(cleanCue, pos, positional, usePositional) {
            if (usePositional && positional && pos && Number.isFinite(Number(pos.x)) && typeof Audio.playSoundAt === 'function') {
                try {
                    const h = Number(Audio.playSoundAt(cleanCue, Number(pos.x), Number(pos.y), Number(pos.z) + 120)) || 0;
                    if (h > 0) return h;
                } catch (_) { }
            }
            if (typeof Audio.playSound === 'function') {
                try {
                    return Number(Audio.playSound(cleanCue)) || 0;
                } catch (_) {
                    return 0;
                }
            }
            return 0;
        }

        function triggerNativeAudioCue(cue, pos, positional, explicitBank = null) {
            if (!cue) return;
            const cleanCue = resolveClientAudioCue(cue);
            if (!cleanCue) return;
            const lowerCue = cleanCue.toLowerCase();
            const is2dUiCue = /^(?:ui_|fgb_|dueling_|com_)/i.test(cleanCue);

            if (is2dUiCue || !positional) {
                try {
                    const audioApi = getAudioApi();
                    if (typeof audioApi?.sounds?.play === 'function') {
                        const hmpHandle = audioApi.sounds.play({ resource: RESOURCE_NAME, id: 'shop-fx' }, cleanCue, { duration: 3.2 });
                        if (hmpHandle) return;
                    }
                } catch (_) { }
            }

            if (typeof Audio === 'undefined') return;
            ensureCueBankLoaded(cleanCue, explicitBank);
            if (!is2dUiCue) {
                stopActiveSound();
            }

            let soundHandle = attemptNativeAudioPlay(cleanCue, pos, positional, !is2dUiCue);
            if (!soundHandle && !is2dUiCue && positional) {
                soundHandle = attemptNativeAudioPlay(cleanCue, pos, false, false);
            }
            if (soundHandle > 0) {
                if (!is2dUiCue) activeSoundHandle = soundHandle;
                stopSoundAfterDelay(soundHandle, lowerCue, 3500);
                return;
            }

            // Se o soundbank ainda estiver carregando em disco/RAM após a primeira chamada, agenda retentativas em 420ms e 950ms
            [420, 950].forEach((delayMs, idx) => {
                const retryTimer = setTimeout(() => {
                    activeFxTimers.delete(retryTimer);
                    let retryHandle = attemptNativeAudioPlay(cleanCue, pos, positional, !is2dUiCue && idx === 0);
                    if (!retryHandle && !is2dUiCue) {
                        retryHandle = attemptNativeAudioPlay(cleanCue, pos, false, false);
                    }
                    if (retryHandle > 0) {
                        if (!is2dUiCue) activeSoundHandle = retryHandle;
                        stopSoundAfterDelay(retryHandle, lowerCue, 3500);
                    }
                }, delayMs);
                activeFxTimers.add(retryTimer);
            });
        }

        function playWorldEffects(fxPayload = {}) {
            if (!fxPayload || typeof fxPayload !== 'object') return;
            const cue = String(fxPayload.cue || '').trim();
            const pos = fxPayload.position || (typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null);
            if (cue && fxPayload.audioPlayedByServer !== true) {
                triggerNativeAudioCue(cue, pos, Boolean(fxPayload.positional), fxPayload.bank || null);
            }

            const vfxPath = String(fxPayload.vfx || '').trim();
            if (vfxPath && typeof Fx !== 'undefined' && typeof Fx.spawn === 'function') {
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
            try { Events.emit?.('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-builder:shop' })); } catch (_) { }
            if (wasOpen && notifyServer && events?.emitServer) {
                try { events.emitServer('viccs:builder:shop:close', '{}'); } catch (_) { }
            }
        }

        function destroy() {
            close(false);
            stopActiveSound();
            cleanupAllFx();
            if (viewId >= 0 && typeof Web?.destroyView === 'function') {
                try { Web.destroyView(viewId); } catch (_) { }
            }
            viewId = -1;
            boundViewId = -1;
            viewReady = false;
        }

        try {
            setTimeout(() => {
                preloadSfxBanks([
                    'UI_Notification_General',
                    'UI_Menu_Open',
                    'UI_Menu_Select',
                    'UI_Menu_Close',
                    'UI_OwlMail_Envelope_Open',
                    'fgb_magic_item_pickup_Play',
                    'COM_38_Chest_Appearing_Stinger',
                    'UI_Location_Discover_Safe',
                    'UI_Location_Discover_Danger',
                    'UI_Vendor_Not_Enough_Money',
                    'Dueling_Round_Start_Play',
                ]);
            }, 1500);
        } catch (_) { }

        return {
            showShop,
            updateShop,
            showError,
            playWorldEffects,
            preloadSfxBanks,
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

