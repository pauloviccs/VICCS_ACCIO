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
    let minigameView = -1;
    let minigameReady = false;
    let minigameOpen = false;
    let controlLease = null;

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

    function closeTeacher() {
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
            try { Events.emit('viccs:ui:overlayClosed', { owner: 'teacher' }); } catch (_) {}
        }
    }

    function closeMinigame() {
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
            if (!teacherOpen) releaseControls();
            try { Events.emit('viccs:ui:overlayClosed', { owner: 'minigame' }); } catch (_) {}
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
            if (pendingTeacherPayload !== null) {
                const payload = pendingTeacherPayload;
                pendingTeacherPayload = null;
                try { Web.emit(teacherView, 'viccs:classes:teacher:state', payload); } catch (_) {}
            }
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
        if (minigameView < 0) return -1;
        Web.on(minigameView, 'ready', () => { minigameReady = true; });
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
        teacherOpen = true;
        acquireControls('teacher');
        emitMenuState('viccs-classes:teacher', true);
        Web.showView(v);
        Web.focusView(v, true);
        if (teacherReady) {
            pendingTeacherPayload = null;
            Web.emit(v, 'viccs:classes:teacher:state', data);
        } else {
            pendingTeacherPayload = data;
            setTimeout(() => {
                if (teacherOpen && pendingTeacherPayload !== null) {
                    const p = pendingTeacherPayload;
                    pendingTeacherPayload = null;
                    try { Web.emit(v, 'viccs:classes:teacher:state', p); } catch (_) {}
                }
            }, 350);
        }
        logger.info(`[teacher:open] view exibida e focada (viewId=${v}, ready=${teacherReady})`);
    });

    Events.on('viccs:classes:teacherState', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:teacher:state', parse(raw));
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
        minigameOpen = true;
        acquireControls('minigame');
        emitMenuState('viccs-classes:minigame', true);
        Web.showView(v);
        Web.focusView(v, true);
        const push = () => Web.emit(v, 'viccs:classes:minigame:start', data);
        if (minigameReady) push();
        else setTimeout(push, 180);
    });

    Events.on('viccs:classes:minigame:result', (raw) => {
        if (minigameView >= 0 && minigameReady) {
            Web.emit(minigameView, 'viccs:classes:minigame:result', parse(raw));
        }
    });

    Events.on('viccs:classes:minigame:sessionUpdated', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:minigame:sessionUpdated', parse(raw));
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
