// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells Panel & Slot Casting Client Entry Point
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-spells';
const Hmp = Imports.get('hmp-lib');
const logger = Hmp.logger.create(RESOURCE_NAME);

let panelView = -1;
let panelReady = false;
let panelOpen = false;
let currentState = {
    learnedCount: 1,
    learned: [],
    slots: [],
    activeSpell: null,
    allowDuplicateSlots: false,
    shortcutKey: 'k',
};

let shortcutHandle = null;
let keyLease = null;

function parseJsonSafe(raw, fallback = {}) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw && typeof raw === 'object' ? raw : fallback;
}

function pushPanelState() {
    if (panelView < 0 || !panelReady) return;
    try {
        Web.emit(panelView, 'viccs:spells:ui:state', {
            open: panelOpen,
            ...currentState,
        });
    } catch (_) { }
}

function ensureWebView() {
    if (panelView >= 0) return true;
    panelView = Web.createView('fw://resources/viccs-spells/ui/index.html', {
        visible: false,
        focus: false,
        zIndex: 215,
    });
    if (panelView < 0) return false;

    Web.on(panelView, 'viccs:spells:ui:ready', () => {
        panelReady = true;
        pushPanelState();
    });

    Web.on(panelView, 'viccs:spells:ui:close', () => {
        closePanel();
    });

    Web.on(panelView, 'viccs:spells:ui:assign', (raw) => {
        const payload = parseJsonSafe(raw, {});
        if (!Number.isInteger(Number(payload.slotIndex))) return;
        Events.emitServer('viccs:spells:slot:assign', Number(payload.slotIndex), payload.spellId || null);
    });

    Web.on(panelView, 'viccs:spells:ui:cast', (raw) => {
        const payload = parseJsonSafe(raw, {});
        const idx = Number(payload?.slotIndex);
        if (Number.isInteger(idx)) {
            Events.emitServer('viccs:spells:slot:cast', idx);
        }
    });
    return true;
}

function openPanel() {
    if (panelOpen) return;
    if (!ensureWebView()) return;
    panelOpen = true;
    try {
        if (!keyLease && Hmp.input?.controls?.acquire) {
            keyLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'spellbook' });
        }
        Web.showView(panelView);
        Web.focusView(panelView);
        Input.showCursor(true);
    } catch (error) {
        logger.warn(`Erro ao abrir painel de magias: ${error instanceof Error ? error.message : String(error)}`);
    }
    Events.emitServer('viccs:spells:panel:request');
    pushPanelState();
}

function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    try {
        if (panelView >= 0) Web.hideView(panelView);
        Input.showCursor(false);
    } catch (_) { }
    if (keyLease) {
        try { keyLease.release(); } catch (_) { }
        keyLease = null;
    }
    pushPanelState();
}

function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
}

function registerShortcut(shortcutKey) {
    if (shortcutHandle && typeof shortcutHandle.dispose === 'function') {
        try { shortcutHandle.dispose(); } catch (_) { }
        shortcutHandle = null;
    } else if (typeof shortcutHandle === 'function') {
        try { shortcutHandle(); } catch (_) { }
        shortcutHandle = null;
    }
    const key = String(shortcutKey || 'k').toLowerCase();
    try {
        if (Hmp.input?.shortcuts?.register) {
            shortcutHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'open-grimoire',
                key,
                state: 'down',
                priority: 38,
                when: () => !Hmp.input.controls.held(),
                handler: () => {
                    togglePanel();
                },
            });
        }
    } catch (error) {
        logger.warn(`Erro ao registrar atalho de magias (${key}): ${error instanceof Error ? error.message : String(error)}`);
    }
}

Events.on('viccs:spells:state', (rawJson) => {
    const parsed = parseJsonSafe(rawJson, null);
    if (parsed && typeof parsed === 'object') {
        const prevKey = currentState.shortcutKey;
        currentState = parsed;
        if (parsed.shortcutKey && parsed.shortcutKey !== prevKey) {
            registerShortcut(parsed.shortcutKey);
        }
        pushPanelState();
        Events.emit('viccs:spells:hudSync', parsed);
    }
});

Events.on('viccs:spells:panel:open', () => {
    openPanel();
});

Events.on('viccs:spells:castApproved', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    if (!data?.spellId) return;
    try {
        if (typeof Spells !== 'undefined' && typeof Spells.cast === 'function') {
            Spells.cast(data.spellId);
        }
    } catch (_) { }
});

Events.on('viccs:spells:castSlotRequest', (raw) => {
    const data = parseJsonSafe(raw, raw);
    const slotIndex = typeof data === 'object' ? Number(data?.slotIndex) : Number(data);
    if (Number.isInteger(slotIndex)) {
        Events.emitServer('viccs:spells:slot:cast', slotIndex);
    }
});

Events.on('viccs:spells:panel:openRequest', () => {
    openPanel();
});

Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    closePanel();
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    closePanel();
    if (shortcutHandle && typeof shortcutHandle.dispose === 'function') {
        try { shortcutHandle.dispose(); } catch (_) { }
    } else if (typeof shortcutHandle === 'function') {
        try { shortcutHandle(); } catch (_) { }
    }
    shortcutHandle = null;
    if (panelView >= 0) {
        try { Web.destroyView(panelView); } catch (_) { }
        panelView = -1;
    }
    panelReady = false;
});

ensureWebView();
registerShortcut(currentState.shortcutKey);
Events.emitServer('viccs:spells:panel:request');
