// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Client Controller (Painel do Professor + Minigame)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(() => {
    const RESOURCE_NAME = 'viccs-classes';
    const Hmp = Imports.get('hmp-lib');
    const logger = Hmp.logger.create(RESOURCE_NAME);

    let teacherView = -1;
    let teacherReady = false;
    let teacherOpen = false;
    let pendingTeacherPayload = null;
    let pendingTeacherTimer = null;
    let minigameView = -1;
    let minigameReady = false;
    let minigameOpen = false;
    let pendingMinigamePayload = null;
    let pendingMinigameResult = null;
    let pendingMinigameTimer = null;
    let pendingMinigameRetries = 0;
    let controlLease = null;

    const MINIGAME_RETRY_MS = 450;
    const MINIGAME_MAX_RETRY_LOGS = 12;

    function parse(raw) {
        if (raw && typeof raw === 'object') return raw;
        try { return JSON.parse(raw || '{}'); } catch (_) { return {}; }
    }

    function acquireControls(id) {
        try {
            if (!controlLease && typeof Hmp?.input?.controls?.acquire === 'function') {
                controlLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: id || 'school' });
            }
        } catch (_) {}
    }

    function releaseControls() {
        try {
            if (typeof controlLease === 'function') {
                controlLease();
            } else if (controlLease && typeof controlLease.release === 'function') {
                controlLease.release();
            }
        } catch (_) {}
        controlLease = null;
    }

    function emitMenuState(source, open) {
        try {
            Events.emit('viccs:ui:menuState', JSON.stringify({ source, open: Boolean(open) }));
        } catch (_) {}
    }

    function clearTeacherTimer() {
        if (pendingTeacherTimer) {
            clearTimeout(pendingTeacherTimer);
            pendingTeacherTimer = null;
        }
    }

    function clearMinigameTimer() {
        if (pendingMinigameTimer) {
            clearTimeout(pendingMinigameTimer);
            pendingMinigameTimer = null;
        }
    }

    function flushPendingTeacher() {
        if (teacherView < 0 || !teacherReady || pendingTeacherPayload === null) return;
        clearTeacherTimer();
        const payload = pendingTeacherPayload;
        pendingTeacherPayload = null;
        try { Web.emit(teacherView, 'viccs:classes:teacher:state', payload); } catch (_) {}
    }

    function flushPendingMinigame() {
        if (minigameView < 0 || !minigameReady) return;
        clearMinigameTimer();
        pendingMinigameRetries = 0;
        if (pendingMinigamePayload !== null) {
            const payload = pendingMinigamePayload;
            pendingMinigamePayload = null;
            try {
                Web.showView(minigameView);
                Web.focusView(minigameView, true);
                Web.emit(minigameView, 'viccs:classes:minigame:start', payload);
                logger.info(`[minigame:start] payload entregue na WebView (viewId=${minigameView}, session=${payload.sessionId || '-'})`);
            } catch (err) {
                logger.error(`[minigame:start] erro ao emitir start na WebView: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (pendingMinigameResult !== null) {
            const result = pendingMinigameResult;
            pendingMinigameResult = null;
            try { Web.emit(minigameView, 'viccs:classes:minigame:result', result); } catch (_) {}
        }
    }

    function scheduleMinigameRetry(viewId) {
        clearMinigameTimer();
        pendingMinigameTimer = setTimeout(() => {
            pendingMinigameTimer = null;
            if (!minigameOpen || pendingMinigamePayload === null) return;
            if (minigameReady) {
                flushPendingMinigame();
                return;
            }
            pendingMinigameRetries += 1;
            try {
                Web.showView(viewId);
                Web.focusView(viewId, true);
            } catch (_) {}
            if (pendingMinigameRetries === 1 || pendingMinigameRetries % 4 === 0) {
                logger.warn(`[minigame:start] aguardando WebView ficar pronta (tentativa=${pendingMinigameRetries}, viewId=${viewId})`);
            }
            if (pendingMinigameRetries < MINIGAME_MAX_RETRY_LOGS) {
                scheduleMinigameRetry(viewId);
            }
        }, MINIGAME_RETRY_MS);
    }

    function closeTeacher() {
        clearTeacherTimer();
        pendingTeacherPayload = null;
        if (!teacherOpen) return;
        teacherOpen = false;
        try {
            if (teacherView >= 0) {
                Web.emit(teacherView, 'viccs:classes:teacher:close', {});
                Web.focusView(teacherView, false);
                Web.hideView(teacherView);
            }
        } finally {
            emitMenuState('viccs-classes:teacher', false);
            if (!minigameOpen) releaseControls();
            try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-classes:teacher', owner: 'teacher' })); } catch (_) {}
        }
    }

    function closeMinigame() {
        clearMinigameTimer();
        pendingMinigamePayload = null;
        pendingMinigameResult = null;
        pendingMinigameRetries = 0;
        if (!minigameOpen) return;
        minigameOpen = false;
        try {
            if (minigameView >= 0) {
                Web.emit(minigameView, 'viccs:classes:minigame:close', {});
                Web.focusView(minigameView, false);
                Web.hideView(minigameView);
            }
        } finally {
            emitMenuState('viccs-classes:minigame', false);
            if (teacherOpen && teacherView >= 0) {
                try { Web.focusView(teacherView, true); } catch (_) {}
            } else if (!teacherOpen) {
                releaseControls();
            }
            try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-classes:minigame', owner: 'minigame' })); } catch (_) {}
        }
    }

    function ensureTeacherView() {
        if (teacherView >= 0) return teacherView;
        teacherView = Web.createView('fw://resources/viccs-classes/ui/teacher/index.html', {
            visible: false,
            focus: false,
            zIndex: 220,
        });
        if (teacherView < 0) {
            logger.error('[teacher:open] Web.createView falhou para ui/teacher/index.html');
            return -1;
        }
        Web.on(teacherView, 'ready', () => {
            teacherReady = true;
            flushPendingTeacher();
        });
        Web.on(teacherView, 'close', () => closeTeacher());
        Web.on(teacherView, 'action', (raw) => {
            const msg = parse(raw);
            if (!msg.event) return;
            Events.emitServer(String(msg.event), JSON.stringify(msg.payload || {}));
        });
        return teacherView;
    }

    function ensureMinigameView() {
        if (minigameView >= 0) return minigameView;
        minigameView = Web.createView('fw://resources/viccs-classes/ui/minigame/index.html', {
            visible: false,
            focus: false,
            zIndex: 230,
        });
        if (minigameView < 0) {
            logger.error('[minigame:start] Web.createView falhou para ui/minigame/index.html');
            return -1;
        }
        Web.on(minigameView, 'ready', () => {
            minigameReady = true;
            logger.info(`[minigame] view pronta (viewId=${minigameView}, pending=${pendingMinigamePayload !== null})`);
            flushPendingMinigame();
        });
        Web.on(minigameView, 'close', () => closeMinigame());
        Web.on(minigameView, 'submit', (raw) => {
            Events.emitServer('viccs:classes:minigame:submit', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
        });
        return minigameView;
    }

    Events.on('viccs:classes:teacherOpen', (raw) => {
        const data = parse(raw);
        const v = ensureTeacherView();
        if (v < 0) {
            logger.error('[teacher:open] abortado: teacherView inválida');
            return;
        }
        try { Events.emit('viccs:ui:book:close', '{}'); } catch (_) {}
        teacherOpen = true;
        acquireControls('teacher');
        emitMenuState('viccs-classes:teacher', true);
        Web.showView(v);
        Web.focusView(v, true);
        pendingTeacherPayload = data;
        if (teacherReady) {
            flushPendingTeacher();
        } else {
            clearTeacherTimer();
            pendingTeacherTimer = setTimeout(() => {
                pendingTeacherTimer = null;
                if (teacherOpen && teacherReady && pendingTeacherPayload !== null) {
                    flushPendingTeacher();
                } else if (teacherOpen && pendingTeacherPayload !== null) {
                    logger.warn(`[teacher:open] aguardando ready da view (viewId=${v})`);
                }
            }, 400);
        }
        logger.info(`[teacher:open] view exibida e focada (viewId=${v}, ready=${teacherReady})`);
    });

    Events.on('viccs:classes:teacherState', (raw) => {
        const data = parse(raw);
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:teacher:state', data);
        } else if (teacherOpen) {
            pendingTeacherPayload = data;
        }
    });

    Events.on('viccs:classes:ceremonyState', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:ceremony:state', parse(raw));
        }
    });

    Events.on('viccs:classes:minigame:start', (raw) => {
        const data = parse(raw);
        const v = ensureMinigameView();
        if (v < 0) return;
        try { Events.emit('viccs:ui:book:close', '{}'); } catch (_) {}
        if (teacherOpen && teacherView >= 0) {
            try { Web.focusView(teacherView, false); } catch (_) {}
        }
        minigameOpen = true;
        acquireControls('minigame');
        emitMenuState('viccs-classes:minigame', true);
        Web.showView(v);
        Web.focusView(v, true);
        pendingMinigamePayload = data;
        pendingMinigameResult = null;
        pendingMinigameRetries = 0;
        if (minigameReady) {
            flushPendingMinigame();
        } else {
            logger.info(`[minigame:start] enfileirado ate ready (viewId=${v}, session=${data.sessionId || '-'})`);
            scheduleMinigameRetry(v);
        }
    });

    Events.on('viccs:classes:minigame:result', (raw) => {
        const data = parse(raw);
        if (minigameView >= 0 && minigameReady) {
            Web.emit(minigameView, 'viccs:classes:minigame:result', data);
        } else if (minigameOpen) {
            pendingMinigameResult = data;
        }
    });

    Events.on('viccs:classes:minigame:sessionUpdated', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:minigame:sessionUpdated', parse(raw));
        }
    });

    Events.on('viccs:classes:minigame:deliverySummary', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:minigame:deliverySummary', parse(raw));
        }
    });

    Events.on('resourceStop', (name) => {
        if (!name || name === RESOURCE_NAME) {
            closeTeacher();
            closeMinigame();
            releaseControls();
        }
    });

    logger.info('client ready');
})();
