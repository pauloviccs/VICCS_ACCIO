// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sorting Hat Client Bridge
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const Hmp = Imports.get('hmp-lib');

const VIEW_URL = 'fw://resources/viccs-sorting/ui/index.html';
const OWNER = { resource: 'viccs-sorting', id: 'sorting-hat' };

let view = -1;
let ready = false;
let focused = false;
let lease = null;
let pendingState = null;
let cameraFramed = false;
const SORTING_HUD_GROUPS = ['minimap', 'status', 'spellbar'];

function setSortingHudHidden(hidden) {
    if (typeof Hud === 'undefined') return;
    for (const grp of SORTING_HUD_GROUPS) {
        try {
            if (hidden && typeof Hud.hideGroup === 'function') Hud.hideGroup(grp);
            else if (!hidden && typeof Hud.showGroup === 'function') Hud.showGroup(grp);
        } catch (_) {}
    }
}

function setSortingCamera(active) {
    try {
        if (active && !cameraFramed) {
            const pos = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null;
            const rot = typeof LocalPlayer?.getRotation === 'function' ? LocalPlayer.getRotation() : null;
            if (pos && typeof Camera?.orbit === 'function') {
                Camera.orbit(
                    { x: pos.x, y: pos.y, z: pos.z + 58 },
                    { distance: 250, pitch: -8, yaw: (Number(rot?.yaw) || 0) + 150, shift: -55 }
                );
                cameraFramed = true;
            }
        } else if (!active && cameraFramed) {
            cameraFramed = false;
            if (typeof Camera?.restore === 'function') Camera.restore(0.45);
        }
    } catch (_) {
        cameraFramed = false;
    }
}

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

function ensureView() {
    if (view >= 0) return true;
    view = Web.createView(VIEW_URL, { visible: false, focus: false, zIndex: 220 });
    if (view < 0) return false;

    Web.on(view, 'ready', () => {
        ready = true;
        if (pendingState) {
            const p = pendingState;
            pendingState = null;
            openWithState(p);
        }
    });

    Web.on(view, 'answer', (raw) => {
        const payload = parseJsonSafe(raw, {});
        if (payload?.token) {
            Events.emitServer('viccs:sorting:answer', JSON.stringify({ token: payload.token }));
        }
    });

    Web.on(view, 'chooseHouse', (raw) => {
        const payload = parseJsonSafe(raw, {});
        if (payload?.choice) {
            Events.emitServer('viccs:sorting:chooseHouse', JSON.stringify({ choice: payload.choice }));
        }
    });

    Web.on(view, 'pause', () => {
        closeModal();
        Events.emitServer('viccs:sorting:pause', '{}');
    });

    Web.on(view, 'retryConfirm', () => {
        Events.emitServer('viccs:sorting:retryConfirm', '{}');
    });

    Web.on(view, 'close', () => {
        closeModal();
        Events.emitServer('viccs:sorting:closed', '{}');
    });

    Web.on(view, 'nativeSettings', () => {
        closeModal();
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) {}
    });

    return true;
}

function openWithState(data) {
    if (!ensureView() || !ready) {
        pendingState = data;
        return;
    }

    if (!focused) {
        lease = Hmp.input.controls.acquire(OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-sorting', open: true })); } catch (_) {}
        setSortingHudHidden(true);
        setSortingCamera(true);
        Web.showView(view);
        Web.focusView(view);
        focused = true;
    }

    Web.emit(view, 'viccs:sorting:state', data || {});
}

function showErrorState(data) {
    if (!ensureView() || !ready) return;
    if (!focused) {
        lease = Hmp.input.controls.acquire(OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-sorting', open: true })); } catch (_) {}
        setSortingHudHidden(true);
        Web.showView(view);
        Web.focusView(view);
        focused = true;
    }
    Web.emit(view, 'viccs:sorting:error', data || {});
}

function closeModal() {
    pendingState = null;
    if (view >= 0) {
        Web.emit(view, 'viccs:sorting:close', {});
        Web.hideView(view);
    }
    setSortingCamera(false);
    setSortingHudHidden(false);
    if (focused) {
        focused = false;
        lease?.release();
        lease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-sorting', open: false })); } catch (_) {}
    }
}

Events.on('viccs:sorting:state', (raw) => {
    openWithState(parseJsonSafe(raw, {}));
});

Events.on('viccs:sorting:error', (raw) => {
    showErrorState(parseJsonSafe(raw, {}));
});

Events.on('viccs:sorting:close', () => closeModal());
Events.on('viccs:sorting:summoned', (raw) => {
    const data = parseJsonSafe(raw, {});
    summonActive = true;
    try {
        const hmpUi = Imports.get('hmp-ui');
        if (hmpUi?.notify) {
            hmpUi.notify({
                title: 'Chapéu Seletor',
                description: data.message || 'Apresente-se ao banquinho no Salão Principal e pressione [E].',
                tone: 'inform',
            });
        }
    } catch (_) {}
});
Events.on('viccs:sorting:summonClear', () => {
    summonActive = false;
});
Events.on('viccs:sorting:announcement', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (!data?.message) return;
    try {
        const hmpUi = Imports.get('hmp-ui');
        if (hmpUi?.notify) {
            hmpUi.notify({
                title: data.kind === 'sorted' ? `Casa Selecionada · ${data.houseName || ''}` : 'Cerimônia do Chapéu Seletor',
                description: data.message,
                tone: data.kind === 'sorted' ? 'success' : 'inform',
            });
        }
    } catch (_) {}
});
let summonActive = false;
let summonKeyDisposer = null;
try {
    if (typeof Key !== 'undefined' && typeof Key.onDown === 'function') {
        summonKeyDisposer = Key.onDown('e', () => {
            if (summonActive && !focused) {
                Events.emitServer('viccs:sorting:sitOnStool', '{}');
            }
        });
    }
} catch (_) {}
Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    if (focused) {
        closeModal();
        Events.emitServer('viccs:sorting:pause', '{}');
    }
});

Events.on('resourceStop', (name) => {
    if (!name || name === 'viccs-sorting') {
        summonActive = false;
        try { if (typeof summonKeyDisposer === 'function') summonKeyDisposer(); } catch (_) {}
        summonKeyDisposer = null;
        closeModal();
        if (view >= 0) Web.destroyView(view);
        view = -1;
        ready = false;
    }
});
