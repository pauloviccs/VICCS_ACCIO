// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Life Skill Crafting Station Client Bridge
// Arquivo: server/resources/viccs-lifeskills/client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(() => {
    const RESOURCE_NAME = 'viccs-lifeskills';
    const STATION_URL = 'fw://resources/viccs-lifeskills/ui/station/index.html';
    const Hmp = Imports.get('hmp-lib');
    const logger = Hmp.logger.create(RESOURCE_NAME);

    let stationView = -1;
    let stationReady = false;
    let stationOpen = false;
    let pendingPayload = null;
    let pendingResult = null;
    let pendingTimer = null;
    let controlLease = null;
    let escapeDisposer = null;
    const eventDisposers = [];

    function parseJsonSafe(raw, fallback = {}) {
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw || '{}');
                return parsed && typeof parsed === 'object' ? parsed : fallback;
            } catch (_) {
                return fallback;
            }
        }
        return raw && typeof raw === 'object' ? raw : fallback;
    }

    function trackEvent(eventName, handler) {
        if (typeof Events === 'undefined' || typeof Events.on !== 'function') return;
        Events.on(eventName, handler);
        eventDisposers.push({ eventName, handler });
    }

    function clearPendingTimer() {
        if (pendingTimer) {
            clearTimeout(pendingTimer);
            pendingTimer = null;
        }
    }

    function acquireControls() {
        try {
            if (!controlLease && typeof Hmp?.input?.controls?.acquire === 'function') {
                controlLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'station' });
            }
        } catch (err) {
            logger.warn(`Erro ao capturar controles da estação: ${err instanceof Error ? err.message : String(err)}`);
        }
        try {
            if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
                Input.showCursor(true);
            }
        } catch (_) {}
    }

    function releaseControls() {
        try {
            if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
                Input.showCursor(false);
            }
        } catch (_) {}
        if (controlLease) {
            try {
                if (typeof controlLease === 'function') controlLease();
                else if (typeof controlLease.release === 'function') controlLease.release();
            } catch (_) {}
            controlLease = null;
        }
    }

    function emitMenuState(open) {
        try {
            Events.emit('viccs:ui:menuState', JSON.stringify({
                source: 'viccs-lifeskills:station',
                open: Boolean(open),
            }));
        } catch (_) {}
    }

    function unbindEscapeKey() {
        if (!escapeDisposer) return;
        try {
            if (typeof escapeDisposer === 'function') escapeDisposer();
            else if (typeof escapeDisposer.dispose === 'function') escapeDisposer.dispose();
        } catch (_) {}
        escapeDisposer = null;
    }

    function bindEscapeKey() {
        if (escapeDisposer) return;
        try {
            if (typeof Hmp?.input?.shortcuts?.register === 'function') {
                const handle = Hmp.input.shortcuts.register({
                    resource: RESOURCE_NAME,
                    id: 'station-close-esc',
                    key: 'escape',
                    state: 'down',
                    priority: 68,
                    when: () => stationOpen,
                    handler: () => {
                        if (stationOpen) closeStation();
                    },
                });
                escapeDisposer = typeof handle === 'function'
                    ? handle
                    : (typeof handle?.dispose === 'function' ? () => handle.dispose() : null);
            }
        } catch (err) {
            logger.warn(`Erro ao registrar Escape da estação: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    function flushPending() {
        if (stationView < 0) return;
        clearPendingTimer();
        if (pendingPayload !== null) {
            const payload = pendingPayload;
            pendingPayload = null;
            try {
                Web.emit(stationView, 'lifeskill:station', payload);
            } catch (err) {
                logger.warn(`Erro ao enviar dados à WebView da estação: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (pendingResult !== null) {
            const result = pendingResult;
            pendingResult = null;
            try {
                Web.emit(stationView, 'lifeskill:station:result', result);
            } catch (err) {
                logger.warn(`Erro ao enviar resultado à WebView da estação: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }

    function schedulePendingFlush() {
        clearPendingTimer();
        pendingTimer = setTimeout(() => {
            pendingTimer = null;
            if (!stationOpen || stationView < 0) return;
            if (pendingPayload !== null || pendingResult !== null) {
                flushPending();
            }
        }, 350);
    }

    function ensureView() {
        if (stationView >= 0) return true;
        if (typeof Web === 'undefined' || typeof Web.createView !== 'function') {
            logger.error('API Web.createView indisponível para abrir a estação.');
            return false;
        }
        try {
            stationView = Web.createView(STATION_URL, {
                visible: false,
                focus: false,
                zIndex: 225,
            });
        } catch (err) {
            logger.error(`Falha ao criar WebView da estação: ${err instanceof Error ? err.message : String(err)}`);
            stationView = -1;
            return false;
        }
        if (stationView < 0) {
            logger.error(`Web.createView retornou handle inválido para ${STATION_URL}`);
            return false;
        }

        Web.on(stationView, 'ready', () => {
            stationReady = true;
            if (stationOpen) flushPending();
        });

        Web.on(stationView, 'lifeskill:station:craft', (raw) => {
            const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
            try {
                Events.emitServer('lifeskill:station:craft', serialized);
            } catch (err) {
                logger.warn(`Erro ao encaminhar lifeskill:station:craft: ${err instanceof Error ? err.message : String(err)}`);
            }
        });

        Web.on(stationView, 'lifeskill:station:close', () => {
            closeStation();
        });

        return true;
    }

    function openStation(data) {
        if (!ensureView()) return;
        try { Events.emit('viccs:ui:book:close', '{}'); } catch (_) {}

        stationOpen = true;
        acquireControls();
        emitMenuState(true);
        bindEscapeKey();

        try {
            Web.showView(stationView);
            Web.focusView(stationView, true);
        } catch (err) {
            logger.warn(`Erro ao exibir/focar WebView da estação: ${err instanceof Error ? err.message : String(err)}`);
        }

        pendingPayload = data;
        if (stationReady) {
            flushPending();
        } else {
            schedulePendingFlush();
        }
    }

    function closeStation() {
        clearPendingTimer();
        pendingPayload = null;
        pendingResult = null;
        const wasOpen = stationOpen;
        stationOpen = false;
        unbindEscapeKey();

        if (stationView >= 0) {
            try {
                Web.focusView(stationView, false);
                Web.hideView(stationView);
            } catch (_) {}
        }

        releaseControls();
        if (wasOpen) {
            emitMenuState(false);
            try {
                Events.emit('viccs:ui:overlayClosed', JSON.stringify({
                    source: 'viccs-lifeskills:station',
                    owner: 'station',
                }));
            } catch (_) {}
        }
    }

    function destroyView() {
        closeStation();
        if (stationView >= 0) {
            try { Web.destroyView(stationView); } catch (_) {}
            stationView = -1;
            stationReady = false;
        }
    }

    trackEvent('lifeskill:station', (raw) => {
        const data = parseJsonSafe(raw, {});
        if (data && data.open === false) {
            closeStation();
            return;
        }
        if (stationOpen && stationView >= 0) {
            if (stationReady) {
                try {
                    Web.emit(stationView, 'lifeskill:station', data);
                } catch (err) {
                    logger.warn(`Erro ao atualizar dados da WebView da estação: ${err instanceof Error ? err.message : String(err)}`);
                }
            } else {
                pendingPayload = data;
                schedulePendingFlush();
            }
            return;
        }
        openStation(data);
    });

    trackEvent('lifeskill:station:result', (raw) => {
        const data = parseJsonSafe(raw, {});
        if (stationView >= 0 && stationReady) {
            try {
                Web.emit(stationView, 'lifeskill:station:result', data);
            } catch (err) {
                logger.warn(`Erro ao repassar lifeskill:station:result: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else if (stationOpen) {
            pendingResult = data;
            schedulePendingFlush();
        }
    });

    Events.on('resourceStop', (name) => {
        if (name && name !== RESOURCE_NAME) return;
        destroyView();
        if (typeof Events !== 'undefined' && typeof Events.off === 'function') {
            for (const entry of eventDisposers) {
                try { Events.off(entry.eventName, entry.handler); } catch (_) {}
            }
        }
        eventDisposers.length = 0;
        logger.info('client stopped');
    });

    logger.info('client ready');
})();
