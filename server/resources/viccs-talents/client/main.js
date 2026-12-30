// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Talent Tree CEF Client Bridge
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-talents';
const VIEW_URL = 'fw://resources/viccs-talents/ui/index.html';
const Hmp = Imports.get('hmp-lib');
const logger = Hmp.logger.create(RESOURCE_NAME);

let viewHandle = -1;
let viewReady = false;
let panelOpen = false;
let controlLease = null;
let lastState = null;
let pendingOpen = false;
let escapeDisposer = null;
let toggleDisposer = null;
let currentToggleKey = 't';
const activeOtherMenus = new Set();

function isOtherMenuOpen() {
    return activeOtherMenus.size > 0;
}

function pushStateToView() {
    if (!viewReady || viewHandle < 0 || !lastState) return;
    try {
        Web.emit(viewHandle, 'viccs:talents:ui:state', lastState);
    } catch (_) {}
}

function applyClientBroomModifiers(payload) {
    if (!payload || !payload.broom) return;
    const speedMult = Number(payload.broom.speedMult);
    const tierBonus = Math.trunc(Number(payload.broom.upgradeTierBonus) || 0);
    if (typeof Broom === 'undefined') return;
    try {
        if (Number.isFinite(speedMult) && typeof Broom.setSpeedMultiplier === 'function') {
            Broom.setSpeedMultiplier(speedMult);
        }
    } catch (_) {}
    try {
        if (typeof Broom.setUpgradeTierBonus === 'function') {
            Broom.setUpgradeTierBonus(tierBonus);
        }
    } catch (_) {}
}

function closePanel() {
    if (!panelOpen) {
        pendingOpen = false;
        return;
    }
    panelOpen = false;
    pendingOpen = false;
    if (viewHandle >= 0) {
        try {
            Web.focusView(viewHandle, false);
            Web.hideView(viewHandle);
        } catch (_) {}
    }
    if (controlLease) {
        try { controlLease.release(); } catch (_) {}
        controlLease = null;
    }
    if (escapeDisposer) {
        try { escapeDisposer(); } catch (_) {}
        escapeDisposer = null;
    }
    try {
        Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-talents:panel', open: false }));
    } catch (_) {}
    try {
        Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-talents:panel' }));
    } catch (_) {}
}

function bindEscapeKey() {
    if (escapeDisposer) return;
    try {
        if (Hmp.input?.shortcuts?.register) {
            const handle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'talents-close-esc',
                key: 'escape',
                state: 'down',
                priority: 66,
                when: () => panelOpen,
                handler: () => {
                    if (panelOpen) closePanel();
                },
            });
            escapeDisposer = typeof handle === 'function'
                ? handle
                : (typeof handle?.dispose === 'function' ? () => handle.dispose() : null);
        }
    } catch (_) {}
}

function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
}

function registerToggleShortcut(rawKey = 't') {
    const key = String(rawKey || 't').trim().toLowerCase();
    if (toggleDisposer) {
        try { toggleDisposer(); } catch (_) {}
        toggleDisposer = null;
    }
    try {
        if (typeof Hmp.input?.shortcuts?.unregister === 'function') {
            Hmp.input.shortcuts.unregister(RESOURCE_NAME, 'talents-toggle');
        }
    } catch (_) {}
    if (!key || key === 'none' || key === 'off') {
        currentToggleKey = '';
        return false;
    }
    currentToggleKey = key;
    try {
        if (Hmp.input?.shortcuts?.register) {
            const handle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'talents-toggle',
                key,
                state: 'down',
                priority: 40,
                when: () => panelOpen || (!isOtherMenuOpen() && !(Hmp.input?.controls?.held?.())),
                handler: () => togglePanel(),
            });
            toggleDisposer = typeof handle === 'function'
                ? handle
                : (typeof handle?.dispose === 'function' ? () => handle.dispose() : null);
            return Boolean(toggleDisposer);
        }
    } catch (_) {}
    return false;
}

function ensureView() {
    if (viewHandle >= 0) return true;
    if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return false;
    try {
        viewHandle = Web.createView(VIEW_URL, {
            visible: false,
            zIndex: 222,
        });
    } catch (err) {
        logger.warn(`Falha ao criar WebView de talentos: ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }

    Web.on(viewHandle, 'viccs:talents:ui:ready', () => {
        viewReady = true;
        pushStateToView();
        Events.emitServer('viccs:talents:request', '{}');
        if (pendingOpen) {
            pendingOpen = false;
            openPanel();
        }
    });

    Web.on(viewHandle, 'viccs:talents:ui:close', () => {
        closePanel();
    });

    Web.on(viewHandle, 'viccs:talents:ui:unlock', (raw) => {
        try {
            const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
            Events.emitServer('viccs:talents:unlock', JSON.stringify({ nodeId: String(payload.nodeId || '') }));
        } catch (_) {}
    });

    Web.on(viewHandle, 'viccs:talents:ui:respec', (raw) => {
        try {
            const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
            Events.emitServer('viccs:talents:respec', JSON.stringify({ currency: String(payload.currency || 'galleons') }));
        } catch (_) {}
    });

    return viewHandle >= 0;
}

function openPanel() {
    if (!ensureView()) return;
    if (!viewReady) {
        pendingOpen = true;
        return;
    }
    panelOpen = true;
    try {
        if (!controlLease && Hmp.input?.controls?.acquire) {
            controlLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'talents' });
        }
    } catch (_) {}
    try {
        Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-talents:panel', open: true }));
    } catch (_) {}
    try {
        Web.showView(viewHandle);
        Web.focusView(viewHandle, true);
        Web.emit(viewHandle, 'viccs:talents:ui:opened', {});
    } catch (_) {}
    if (lastState) {
        pushStateToView();
    } else {
        try { Events.emitServer('viccs:talents:request', '{}'); } catch (_) {}
    }
    bindEscapeKey();
}

Events.on('viccs:talents:state', (raw) => {
    try {
        lastState = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw;
        pushStateToView();
        if (lastState?.modifiers) applyClientBroomModifiers(lastState.modifiers);
    } catch (_) {}
});

Events.on('viccs:talents:open', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        if (payload?.state) {
            lastState = payload.state;
        }
    } catch (_) {}
    openPanel();
});

Events.on('viccs:talents:feedback', (raw) => {
    if (!viewReady || viewHandle < 0) return;
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        Web.emit(viewHandle, 'viccs:talents:ui:feedback', payload);
    } catch (_) {}
});

Events.on('viccs:talents:modifiers', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        applyClientBroomModifiers(payload);
    } catch (_) {}
});

Events.on('viccs:ui:menuState', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        if (payload?.source === 'viccs-talents:panel') return;
        const src = payload?.source ? String(payload.source) : '';
        if (src) {
            if (payload.open) activeOtherMenus.add(src);
            else activeOtherMenus.delete(src);
        } else if (!payload.open) {
            activeOtherMenus.clear();
        }
    } catch (_) {}
});

Events.on('viccs:ui:overlayClosed', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        const src = payload?.source ? String(payload.source) : (payload?.owner ? String(payload.owner) : '');
        if (src && src !== 'viccs-talents:panel') {
            activeOtherMenus.delete(src);
        }
    } catch (_) {}
});

// Hook seguro para rebind pela Frente E (sistema central de keybinds).
Events.on('viccs:keybinds:changed', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        const nextKey = payload?.['talents-toggle']
            ?? (payload?.id === 'talents-toggle' ? payload.key : undefined)
            ?? payload?.bindings?.['talents-toggle'];
        if (nextKey !== undefined) {
            registerToggleShortcut(nextKey);
        }
    } catch (_) {}
});

Events.on('viccs:talents:setKeybind', (raw) => {
    try {
        const payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        const nextKey = typeof raw === 'string' && !raw.trim().startsWith('{') ? raw : payload?.key;
        if (nextKey !== undefined) {
            registerToggleShortcut(nextKey);
        }
    } catch (_) {}
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    closePanel();
    activeOtherMenus.clear();
    if (toggleDisposer) {
        try { toggleDisposer(); } catch (_) {}
        toggleDisposer = null;
    }
    if (viewHandle >= 0) {
        try { Web.destroyView(viewHandle); } catch (_) {}
        viewHandle = -1;
        viewReady = false;
    }
});

if (typeof Exports !== 'undefined' && typeof Exports.register === 'function') {
    Exports.register('toggle', togglePanel);
    Exports.register('rebindToggleKey', registerToggleShortcut);
    Exports.register('getToggleKey', () => currentToggleKey);
}

registerToggleShortcut(currentToggleKey);
ensureView();
