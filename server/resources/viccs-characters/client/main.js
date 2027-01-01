// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Characters & Wand Client Bridge
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const Hmp = Imports.get('hmp-lib');

const VIEW_URL = 'fw://resources/viccs-characters/ui/index.html';
const LINK_URL = 'fw://resources/viccs-characters/ui/link/index.html';
const HEIGHT_URL = 'fw://resources/viccs-characters/ui/height/index.html';
const SHEET_OWNER = { resource: 'viccs-characters', id: 'sheet' };
const LINK_OWNER = { resource: 'viccs-characters', id: 'link' };
const HEIGHT_OWNER = { resource: 'viccs-characters', id: 'height' };

let view = -1;
let ready = false;
let focused = false;
let lease = null;
let pendingOpen = null;
let sheetPendingTimer = null;
let sheetWandLocked = false;

let linkView = -1;
let linkReady = false;
let linkFocused = false;
let linkLease = null;
let pendingLink = null;

let heightView = -1;
let heightReady = false;
let heightFocused = false;
let heightLease = null;
let pendingHeight = null;
let heightPendingTimer = null;
const sheetHiddenHudGroups = new Set();

function setSheetHudHidden(hidden) {
    if (typeof Hud === 'undefined') return;
    if (hidden) {
        let groups = [];
        try {
            if (typeof Hud.groups === 'function') {
                const detected = Hud.groups();
                if (Array.isArray(detected) && detected.length) groups = detected;
            }
        } catch (_) {}
        if (!groups.length) groups = ['minimap', 'status', 'spellbar', 'reticle', 'quests', 'chat'];
        for (const grp of groups) {
            const key = String(grp || '').trim();
            if (!key || sheetHiddenHudGroups.has(key)) continue;
            try {
                if (typeof Hud.hideGroup === 'function') {
                    Hud.hideGroup(key);
                    sheetHiddenHudGroups.add(key);
                }
            } catch (_) {}
        }
        return;
    }
    for (const key of Array.from(sheetHiddenHudGroups)) {
        sheetHiddenHudGroups.delete(key);
        try {
            if (typeof Hud.showGroup === 'function') Hud.showGroup(key);
        } catch (_) {}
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

function clearSheetPendingTimer() {
    if (sheetPendingTimer) {
        clearTimeout(sheetPendingTimer);
        sheetPendingTimer = null;
    }
}

function ensureSheetView() {
    if (view >= 0) return true;
    view = Web.createView(VIEW_URL, { visible: false, focus: false, zIndex: 225 });
    if (view < 0) return false;

    Web.on(view, 'ready', () => {
        ready = true;
        clearSheetPendingTimer();
        if (pendingOpen) {
            const p = pendingOpen;
            pendingOpen = null;
            openSheet(p);
        }
    });

    Web.on(view, 'avatar:claim', (raw) => {
        const d = parseJsonSafe(raw, {});
        try { Events.emit('viccs:ui:avatar:claim', { ...d, owner: 'characters-sheet', viewId: view }); } catch (_) {}
    });
    Web.on(view, 'avatar:bounds', (raw) => {
        const d = parseJsonSafe(raw, {});
        try { Events.emit('viccs:ui:avatar:bounds', { ...d, owner: 'characters-sheet', viewId: view }); } catch (_) {}
    });
    Web.on(view, 'avatar:rotate', (raw) => {
        const d = parseJsonSafe(raw, {});
        try { Events.emit('viccs:ui:avatar:rotate', { ...d, owner: 'characters-sheet' }); } catch (_) {}
    });
    Web.on(view, 'avatar:framing', (raw) => {
        const d = parseJsonSafe(raw, {});
        try { Events.emit('viccs:ui:avatar:framing', { ...d, owner: 'characters-sheet' }); } catch (_) {}
    });
    Web.on(view, 'avatar:release', () => {
        try { Events.emit('viccs:ui:avatar:release', { owner: 'characters-sheet' }); } catch (_) {}
    });
    Web.on(view, 'wand:query', () => {
        let style = '';
        let styles = [];
        try {
            if (typeof LocalPlayer !== 'undefined' && LocalPlayer.wand) {
                style = typeof LocalPlayer.wand.style === 'function' ? String(LocalPlayer.wand.style() || '') : '';
                if (!sheetWandLocked) {
                    const list = typeof LocalPlayer.wand.styles === 'function' ? LocalPlayer.wand.styles() : [];
                    styles = Array.isArray(list) ? list : [];
                }
            }
        } catch (_) {}
        if (view >= 0 && ready) Web.emit(view, 'viccs:characters:wandStyles', { style, styles, locked: sheetWandLocked });
    });
    Web.on(view, 'wand:setStyle', (raw) => {
        if (sheetWandLocked) return;
        const d = parseJsonSafe(raw, {});
        if (!d.style) return;
        Events.emitServer('viccs:ui:equipment:apply', JSON.stringify({ kind: 'wand', style: String(d.style) }));
    });
    Web.on(view, 'height:set', (raw) => {
        const d = parseJsonSafe(raw, {});
        if (!d.preset && d.scale === undefined) return;
        Events.emitServer('viccs:characters:height:set', JSON.stringify({
            preset: d.preset ? String(d.preset) : undefined,
            scale: d.scale !== undefined ? Number(d.scale) : undefined,
        }));
    });

    Web.on(view, 'close', () => {
        closeSheet();
        Events.emitServer('viccs:characters:sheet:closed', '{}');
    });
    Web.on(view, 'nativeSettings', () => {
        closeSheet();
        Events.emitServer('viccs:characters:sheet:closed', '{}');
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) {}
    });

    return true;
}

function openSheet(data) {
    sheetWandLocked = Boolean(data?.ingameWand?.ollivandersCompletedAt);
    if (!ensureSheetView()) {
        try {
            const hmpUi = Imports.get('hmp-ui');
            hmpUi?.notify?.({
                title: 'Ficha Indisponível',
                description: 'Não foi possível criar a interface da Ficha & Varinha.',
                tone: 'error',
            });
        } catch (_) {}
        return;
    }
    if (!focused) {
        lease = Hmp.input.controls.acquire(SHEET_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:sheet', open: true })); } catch (_) {}
        setSheetHudHidden(true);
        Web.showView(view);
        Web.focusView(view);
        focused = true;
    }
    if (!ready) {
        pendingOpen = data || {};
        clearSheetPendingTimer();
        sheetPendingTimer = setTimeout(() => {
            sheetPendingTimer = null;
            if (!ready && pendingOpen) {
                console.warn('[viccs-characters] sheet view ready timeout; liberando controles');
                closeSheet();
            }
        }, 3500);
        return;
    }
    clearSheetPendingTimer();
    Web.emit(view, 'viccs:characters:sheet:open', data || {});
}

function closeSheet() {
    clearSheetPendingTimer();
    pendingOpen = null;
    try { Events.emit('viccs:ui:avatar:release', { owner: 'characters-sheet' }); } catch (_) {}
    if (view >= 0) {
        Web.emit(view, 'viccs:characters:sheet:close', {});
        Web.hideView(view);
    }
    if (focused) {
        focused = false;
        setSheetHudHidden(false);
        lease?.release();
        lease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:sheet', open: false })); } catch (_) {}
    }
}

Events.on('viccs:ui:avatar:state:characters-sheet', (raw) => {
    if (view >= 0 && ready && focused) {
        Web.emit(view, 'viccs:avatar:state', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:ui:equipment:result', (raw) => {
    const res = parseJsonSafe(raw, {});
    if (view >= 0 && ready && focused) {
        Web.emit(view, 'viccs:characters:wandApplied', res);
    }
});

Events.on('viccs:characters:height:result', (raw) => {
    const res = parseJsonSafe(raw, {});
    if (view >= 0 && ready && focused) {
        Web.emit(view, 'viccs:characters:heightResult', res);
    }
    if (heightView >= 0 && heightReady && heightFocused) {
        Web.emit(heightView, 'viccs:characters:heightResult', res);
    }
});

function clearHeightPendingTimer() {
    if (heightPendingTimer) {
        clearTimeout(heightPendingTimer);
        heightPendingTimer = null;
    }
}

function ensureHeightView() {
    if (heightView >= 0) return true;
    heightView = Web.createView(HEIGHT_URL, { visible: false, focus: false, zIndex: 228 });
    if (heightView < 0) return false;

    Web.on(heightView, 'ready', () => {
        heightReady = true;
        clearHeightPendingTimer();
        if (pendingHeight) {
            const payload = pendingHeight;
            pendingHeight = null;
            openHeightPicker(payload);
        }
    });

    Web.on(heightView, 'height:set', (raw) => {
        const d = parseJsonSafe(raw, {});
        if (!d.preset && d.scale === undefined) return;
        Events.emitServer('viccs:characters:height:set', JSON.stringify({
            preset: d.preset ? String(d.preset) : undefined,
            scale: d.scale !== undefined ? Number(d.scale) : undefined,
        }));
    });

    Web.on(heightView, 'close', (raw) => {
        closeHeightPicker();
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:characters:height:closed', payload);
    });

    Web.on(heightView, 'nativeSettings', () => {
        closeHeightPicker();
        Events.emitServer('viccs:characters:height:closed', JSON.stringify({ reason: 'nativeSettings' }));
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) {}
    });

    return true;
}

function openHeightPicker(data) {
    if (!ensureHeightView()) return;
    if (!heightFocused) {
        heightLease = Hmp.input.controls.acquire(HEIGHT_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:height', open: true })); } catch (_) {}
        Web.showView(heightView);
        Web.focusView(heightView);
        heightFocused = true;
    }
    if (!heightReady) {
        pendingHeight = data || {};
        clearHeightPendingTimer();
        heightPendingTimer = setTimeout(() => {
            heightPendingTimer = null;
            if (!heightReady && pendingHeight) {
                console.warn('[viccs-characters] height view ready timeout; liberando controles');
                closeHeightPicker();
                Events.emitServer('viccs:characters:height:closed', JSON.stringify({ reason: 'ready_timeout' }));
            }
        }, 3500);
        return;
    }
    clearHeightPendingTimer();
    Web.emit(heightView, 'viccs:characters:height:open', data || {});
}

function closeHeightPicker() {
    clearHeightPendingTimer();
    pendingHeight = null;
    if (heightView >= 0) {
        Web.emit(heightView, 'viccs:characters:height:close', {});
        Web.hideView(heightView);
    }
    if (heightFocused) {
        heightFocused = false;
        heightLease?.release();
        heightLease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:height', open: false })); } catch (_) {}
    }
}

function ensureLinkView() {
    if (linkView >= 0) return true;
    linkView = Web.createView(LINK_URL, { visible: false, focus: false, zIndex: 230 });
    if (linkView < 0) return false;

    Web.on(linkView, 'ready', () => {
        linkReady = true;
        if (pendingLink) {
            const l = pendingLink;
            pendingLink = null;
            openLinkModal(l);
        }
    });

    Web.on(linkView, 'submit', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:characters:link:submit', payload);
    });

    Web.on(linkView, 'close', (raw) => {
        closeLinkModal();
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:characters:link:dismissed', payload);
    });
    Web.on(linkView, 'nativeSettings', () => {
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) {}
    });

    return true;
}

function openLinkModal(data) {
    if (!ensureLinkView() || !linkReady) {
        pendingLink = data;
        return;
    }
    if (!linkFocused) {
        linkLease = Hmp.input.controls.acquire(LINK_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:link', open: true })); } catch (_) {}
        Web.showView(linkView);
        Web.focusView(linkView);
        linkFocused = true;
    }
    Web.emit(linkView, 'viccs:characters:link:open', data || {});
}

function closeLinkModal() {
    pendingLink = null;
    if (linkView >= 0) {
        Web.emit(linkView, 'viccs:characters:link:close', {});
        Web.hideView(linkView);
    }
    if (linkFocused) {
        linkFocused = false;
        linkLease?.release();
        linkLease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-characters:link', open: false })); } catch (_) {}
    }
}

Events.on('viccs:characters:sheet:open', (raw) => openSheet(parseJsonSafe(raw, {})));
Events.on('viccs:characters:sheet:close', () => closeSheet());
Events.on('viccs:characters:height:open', (raw) => openHeightPicker(parseJsonSafe(raw, {})));
Events.on('viccs:characters:height:close', () => closeHeightPicker());
Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    if (focused) {
        closeSheet();
        Events.emitServer('viccs:characters:sheet:closed', '{}');
    }
    if (linkFocused) {
        closeLinkModal();
        Events.emitServer('viccs:characters:link:dismissed', '{}');
    }
    if (heightFocused) {
        closeHeightPicker();
        Events.emitServer('viccs:characters:height:closed', JSON.stringify({ reason: 'nativeMenuClose' }));
    }
});

Events.on('viccs:characters:link:open', (raw) => openLinkModal(parseJsonSafe(raw, {})));
Events.on('viccs:characters:link:error', (raw) => {
    const err = parseJsonSafe(raw, {});
    if (linkView >= 0 && linkReady) Web.emit(linkView, 'viccs:characters:link:error', err);
});
Events.on('viccs:characters:link:close', () => closeLinkModal());

Events.on('viccs:characters:creatorPrefill', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data?.first || data?.last) {
        Events.emit('viccs:creator:prefill', data);
    }
});

Events.on('viccs:characters:creator:policy', (raw) => {
    Events.emit('viccs:creator:policy', parseJsonSafe(raw, {}));
});

Events.on('viccs:characters:creator:codeResult', (raw) => {
    Events.emit('viccs:creator:codeResult', parseJsonSafe(raw, {}));
});

Events.on('viccs:characters:creator:wardrobeConfig', (raw) => {
    Events.emit('viccs:creator:wardrobeConfig', parseJsonSafe(raw, {}));
});

Events.on('viccs:characters:creator:heightConfig', (raw) => {
    Events.emit('viccs:creator:heightConfig', parseJsonSafe(raw, {}));
});

// ── Anti-limbo no Criador de Personagem (mantém colisão ativa para evitar pose de queda) ──
const CREATOR_LIMBO_DROP_CM = 250;
let creatorAnchor = null;
let creatorAnchorTimer = null;
let creatorSettleTimers = [];

function clearCreatorSettleTimers() {
    while (creatorSettleTimers.length > 0) {
        try { clearTimeout(creatorSettleTimers.pop()); } catch (_) {}
    }
}

function stopCreatorBackdropAnchor({ restoreCollision = true } = {}) {
    clearCreatorSettleTimers();
    if (creatorAnchorTimer) {
        clearInterval(creatorAnchorTimer);
        creatorAnchorTimer = null;
    }
    creatorAnchor = null;
    if (restoreCollision) {
        try { LocalPlayer?.setCollision?.(true); } catch (_) {}
        try { LocalPlayer?.clearVelocity?.(); } catch (_) {}
        try { LocalPlayer?.resetFall?.(); } catch (_) {}
    }
}

function settleCreatorStandingPose() {
    if (!creatorAnchor) return;
    try { LocalPlayer?.setCollision?.(true); } catch (_) {}
    try { LocalPlayer?.clearVelocity?.(); } catch (_) {}
    try { LocalPlayer?.resetFall?.(); } catch (_) {}
    try {
        if (typeof CreatorPreview !== 'undefined' && typeof CreatorPreview?.freeze === 'function') {
            CreatorPreview.freeze(false);
        }
    } catch (_) {}
}

function applyCreatorAnchorTick() {
    if (!creatorAnchor) return;
    // Mantém colisão SEMPRE ligada: desligar colisão coloca a capsule do UE em MOVE_Falling eterno!
    try { LocalPlayer?.setCollision?.(true); } catch (_) {}
    try {
        const pos = LocalPlayer?.getPosition?.();
        if (!pos) return;
        const dz = Number(pos.z) - creatorAnchor.z;
        const dx = Number(pos.x) - creatorAnchor.x;
        const dy = Number(pos.y) - creatorAnchor.y;
        const distSq = (dx * dx) + (dy * dy);
        // Só resgata se realmente cair abaixo do piso ou sair muito da área do criador.
        if (dz < -CREATOR_LIMBO_DROP_CM || distSq > 250000) {
            try { LocalPlayer?.clearVelocity?.(); } catch (_) {}
            try { LocalPlayer?.resetFall?.(); } catch (_) {}
            try { LocalPlayer?.setPosition?.(creatorAnchor.x, creatorAnchor.y, creatorAnchor.z + 25); } catch (_) {}
            try { LocalPlayer?.setCollision?.(true); } catch (_) {}
        }
    } catch (_) {}
}

Events.on('viccs:characters:creator:backdrop', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data?.enabled === false) {
        stopCreatorBackdropAnchor({ restoreCollision: true });
        return;
    }
    const x = Number(data?.x);
    const y = Number(data?.y);
    const z = Number(data?.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        return;
    }
    creatorAnchor = { x, y, z };
    clearCreatorSettleTimers();
    settleCreatorStandingPose();
    // Após streaming/ground-snap do teleporte, libera eventuais poses MOVE_Falling residuais.
    creatorSettleTimers.push(setTimeout(settleCreatorStandingPose, 900));
    creatorSettleTimers.push(setTimeout(settleCreatorStandingPose, 2400));
    if (creatorAnchorTimer) clearInterval(creatorAnchorTimer);
    creatorAnchorTimer = setInterval(applyCreatorAnchorTick, 200);
});

Events.on('worldReady', () => {
    stopCreatorBackdropAnchor({ restoreCollision: true });
    ensureSheetView();
});

Events.on('resourceStop', (name) => {
    if (!name || name === 'viccs-characters') {
        stopCreatorBackdropAnchor({ restoreCollision: true });
        closeSheet();
        closeLinkModal();
        closeHeightPicker();
        if (view >= 0) Web.destroyView(view);
        if (linkView >= 0) Web.destroyView(linkView);
        if (heightView >= 0) Web.destroyView(heightView);
        view = -1;
        linkView = -1;
        heightView = -1;
        ready = false;
        linkReady = false;
        heightReady = false;
    }
});
