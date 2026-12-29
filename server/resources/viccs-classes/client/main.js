// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Client Controller (Painel do Professor + Minigame)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(() => {
    let teacherView = -1;
    let teacherReady = false;
    let teacherOpen = false;
    let minigameView = -1;
    let minigameReady = false;
    let minigameOpen = false;
    let controlLease = null;

    function parse(raw) {
        if (raw && typeof raw === 'object') return raw;
        try { return JSON.parse(raw || '{}'); } catch (_) { return {}; }
    }

    function acquireControls() {
        try {
            if (!controlLease && typeof Input?.controls?.acquire === 'function') {
                controlLease = Input.controls.acquire('viccs-classes');
            }
        } catch (_) {}
    }

    function releaseControls() {
        try {
            if (controlLease && typeof controlLease.release === 'function') {
                controlLease.release();
            } else if (typeof Input?.controls?.release === 'function') {
                Input.controls.release('viccs-classes');
            }
        } catch (_) {}
        controlLease = null;
    }

    function closeTeacher() {
        if (!teacherOpen) return;
        teacherOpen = false;
        try {
            if (teacherView >= 0) {
                Web.emit(teacherView, 'viccs:classes:teacher:close', {});
                Web.setVisible?.(teacherView, false);
                Web.setFocused?.(teacherView, false);
            }
        } finally {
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
                Web.setVisible?.(minigameView, false);
                Web.setFocused?.(minigameView, false);
            }
        } finally {
            if (!teacherOpen) releaseControls();
            try { Events.emit('viccs:ui:overlayClosed', { owner: 'minigame' }); } catch (_) {}
        }
    }

    function ensureTeacherView() {
        if (teacherView >= 0) return teacherView;
        teacherView = Web.create('fw://resources/viccs-classes/ui/teacher/index.html');
        Web.on?.(teacherView, 'ready', () => { teacherReady = true; });
        Web.on?.(teacherView, 'close', () => closeTeacher());
        Web.on?.(teacherView, 'action', (raw) => {
            const msg = parse(raw);
            if (!msg.event) return;
            Events.emitServer(String(msg.event), JSON.stringify(msg.payload || {}));
        });
        return teacherView;
    }

    function ensureMinigameView() {
        if (minigameView >= 0) return minigameView;
        minigameView = Web.create('fw://resources/viccs-classes/ui/minigame/index.html');
        Web.on?.(minigameView, 'ready', () => { minigameReady = true; });
        Web.on?.(minigameView, 'close', () => closeMinigame());
        Web.on?.(minigameView, 'submit', (raw) => {
            Events.emitServer('viccs:classes:minigame:submit', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
        });
        return minigameView;
    }

    Events.on('viccs:classes:teacherOpen', (raw) => {
        const data = parse(raw);
        const v = ensureTeacherView();
        teacherOpen = true;
        acquireControls();
        Web.setVisible?.(v, true);
        Web.setFocused?.(v, true);
        const push = () => Web.emit(v, 'viccs:classes:teacher:state', data);
        if (teacherReady) push();
        else setTimeout(push, 180);
    });

    Events.on('viccs:classes:teacherState', (raw) => {
        if (teacherView >= 0 && teacherReady) {
            Web.emit(teacherView, 'viccs:classes:teacher:state', parse(raw));
        }
    });

    Events.on('viccs:classes:minigame:start', (raw) => {
        const data = parse(raw);
        const v = ensureMinigameView();
        minigameOpen = true;
        acquireControls();
        Web.setVisible?.(v, true);
        Web.setFocused?.(v, true);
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
        if (!name || name === 'viccs-classes') {
            closeTeacher();
            closeMinigame();
            releaseControls();
        }
    });

    console.info('[viccs-classes] client ready');
})();

