// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Client Runtime (CEF WebViews + TS3 Camera)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function initViccsHousingClient() {
    const VIEW_URLS = {
        hub: 'fw://resources/viccs-housing/ui/hub/index.html',
        shop: 'fw://resources/viccs-housing/ui/shop/index.html',
        decorate: 'fw://resources/viccs-housing/ui/decorate/index.html',
        catalog: 'fw://resources/viccs-housing/ui/catalog/index.html',
    };

    const VIEW_Z_INDEX = {
        hub: 218,
        shop: 218,
        catalog: 218,
        decorate: 210,
    };

    const views = {
        hub: null,
        shop: null,
        decorate: null,
        catalog: null,
    };

    let activePanel = null;
    let controlsLease = null;
    let cameraCtrl = null;
    let decorateCtrl = null;

    function getHmpLib() {
        try {
            if (typeof Imports !== 'undefined' && typeof Imports.get === 'function') {
                return Imports.get('hmp-lib') || null;
            }
        } catch (_) {}
        return typeof Hmp !== 'undefined' ? Hmp : null;
    }

    function acquireControlsLease() {
        if (controlsLease) return;
        try {
            const hmp = getHmpLib();
            if (hmp?.input?.controls && typeof hmp.input.controls.acquire === 'function') {
                controlsLease = hmp.input.controls.acquire('viccs-housing');
            }
        } catch (_) {
            controlsLease = null;
        }
    }

    function releaseControlsLease() {
        const lease = controlsLease;
        controlsLease = null;
        if (!lease) return;
        try {
            if (typeof lease === 'function') lease();
            else if (typeof lease.release === 'function') lease.release();
        } catch (_) {}
    }

    function emitMenuState(open, panel = null) {
        try {
            if (typeof Events !== 'undefined' && typeof Events.emit === 'function') {
                Events.emit('viccs:ui:menuState', JSON.stringify({
                    source: 'viccs-housing',
                    open: Boolean(open),
                    panel: open ? (panel || null) : null,
                }));
            }
        } catch (_) {}
    }

    function emitServer(eventName, payload) {
        try {
            if (typeof Events !== 'undefined' && typeof Events.emitServer === 'function') {
                Events.emitServer(eventName, JSON.stringify(payload || {}));
            }
        } catch (_) {
            // Ignora fora do runtime ArcaneMP
        }
    }

    function sendToView(name, eventName, payload) {
        const view = views[name];
        if (!view || typeof Web === 'undefined') return;
        try {
            if (typeof Web.emit === 'function') {
                Web.emit(view, eventName, payload || {});
            }
        } catch (_) {
            // Silencioso
        }
    }

    function ensureView(name) {
        if (views[name]) return views[name];
        if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return null;
        try {
            const view = Web.createView(VIEW_URLS[name], {
                visible: false,
                zIndex: VIEW_Z_INDEX[name] || 218,
            });
            views[name] = view;
            if (typeof Web.on === 'function') {
                Web.on(view, 'close', () => closePanel(name));
                Web.on(view, 'ready', () => {
                    if (name === 'hub') emitServer('viccs:housing:hub:request', {});
                    if (name === 'shop') emitServer('viccs:housing:shop:request', {});
                    if (name === 'decorate') emitServer('viccs:housing:decorate:request', {});
                    if (name === 'catalog') emitServer('viccs:housing:catalog:request', {});
                });
                Web.on(view, 'action', (raw) => {
                    let msg = raw;
                    if (typeof raw === 'string') {
                        try { msg = JSON.parse(raw); } catch (_) { msg = {}; }
                    }
                    if (!msg || !msg.eventName) return;
                    const mapped = mapUiEventToServer(String(msg.eventName));
                    if (mapped === '__close__') return closePanel(name);
                    if (mapped === '__open_decorate__') return emitServer('viccs:housing:decorate:request', msg.payload || {});
                    if (mapped === '__open_catalog__') return showPanel('catalog', msg.payload || {});
                    emitServer(mapped, msg.payload || {});
                });
                const directBindings = [
                    ['housing:enterInstance', 'viccs:housing:house:enter'],
                    ['housing:leaveInstance', 'viccs:housing:house:leave'],
                    ['housing:addGuest', 'viccs:housing:guest:set'],
                    ['housing:setGuestPermission', 'viccs:housing:guest:set'],
                    ['housing:removeGuest', 'viccs:housing:guest:remove'],
                    ['housing:selectTier', 'viccs:housing:tier:transact'],
                    ['housing:openDecorate', 'viccs:housing:decorate:request'],
                    ['housing:openCatalog', '__open_catalog__'],
                    ['housing:closeHub', '__close__'],
                    ['housing:shop:buy', 'viccs:housing:shop:buy'],
                    ['housing:shop:sell', 'viccs:housing:shop:sell'],
                    ['housing:shop:importCraft', 'viccs:housing:shop:importCraft'],
                    ['housing:shop:close', '__close__'],
                    ['housing:decorate:commit', 'viccs:housing:layout:op'],
                    ['housing:decorate:exit', '__close__'],
                    ['housing:decorate:close', '__close__'],
                    ['housing:catalog:close', '__close__'],
                ];
                for (const [uiEv, srvEv] of directBindings) {
                    Web.on(view, uiEv, (raw) => {
                        let p = raw;
                        if (typeof raw === 'string') {
                            try { p = JSON.parse(raw); } catch (_) { p = {}; }
                        }
                        if (srvEv === '__close__') return closePanel(name);
                        if (srvEv === '__open_catalog__') return showPanel('catalog', p || {});
                        emitServer(srvEv, p || {});
                    });
                }
            }
            return view;
        } catch (_) {
            return null;
        }
    }

    function mapUiEventToServer(ev) {
        if (ev === 'housing:enterInstance') return 'viccs:housing:house:enter';
        if (ev === 'housing:leaveInstance') return 'viccs:housing:house:leave';
        if (ev === 'housing:addGuest' || ev === 'housing:setGuestPermission') return 'viccs:housing:guest:set';
        if (ev === 'housing:removeGuest') return 'viccs:housing:guest:remove';
        if (ev === 'housing:selectTier') return 'viccs:housing:tier:transact';
        if (ev === 'housing:openDecorate') return '__open_decorate__';
        if (ev === 'housing:openCatalog') return '__open_catalog__';
        if (ev === 'housing:shop:importCraft') return 'viccs:housing:shop:importCraft';
        if (ev === 'housing:closeHub' || ev === 'housing:decorate:close' || ev === 'housing:decorate:exit' || ev === 'housing:catalog:close' || ev === 'housing:shop:close') return '__close__';
        return ev.startsWith('viccs:') ? ev : `viccs:${ev}`;
    }

    function showPanel(name, payload = null) {
        if (activePanel && activePanel !== name) closePanel(activePanel, { switching: true });
        const view = ensureView(name);
        if (!view || typeof Web === 'undefined') return;
        try {
            if (typeof Web.showView === 'function') Web.showView(view);
            if (typeof Web.focusView === 'function') Web.focusView(view, true);
        } catch (_) {
            // Best-effort
        }
        activePanel = name;
        acquireControlsLease();
        emitMenuState(true, name);
        if (name === 'decorate' && payload) {
            if (!cameraCtrl && typeof globalThis.ViccsHousingCamera?.createIsometricCameraController === 'function') {
                cameraCtrl = globalThis.ViccsHousingCamera.createIsometricCameraController({});
            }
            if (!decorateCtrl && typeof globalThis.ViccsHousingDecorateMode?.createDecorateModeController === 'function') {
                decorateCtrl = globalThis.ViccsHousingDecorateMode.createDecorateModeController({
                    cameraController: cameraCtrl,
                    emitServer,
                });
            }
            decorateCtrl?.enter?.(payload);
        }
        if (payload) {
            sendToView(name, `housing:${name}:open`, payload);
        }
    }

    function closePanel(name = activePanel, opts = {}) {
        const target = name || activePanel;
        if (target) {
            if (target === 'decorate') {
                try { decorateCtrl?.exit?.(); } catch (_) {}
                try { cameraCtrl?.stop?.(); } catch (_) {}
            }
            const view = views[target];
            if (view && typeof Web !== 'undefined') {
                try {
                    if (typeof Web.focusView === 'function') Web.focusView(view, false);
                    if (typeof Web.hideView === 'function') Web.hideView(view);
                } catch (_) {}
            }
            if (activePanel === target) activePanel = null;
        }
        if (!opts.switching) {
            releaseControlsLease();
            emitMenuState(false, null);
        }
    }

    function forceShutdownCleanup() {
        if (activePanel) {
            closePanel(activePanel, { switching: false });
        } else {
            releaseControlsLease();
            emitMenuState(false, null);
        }
    }

    if (typeof Events !== 'undefined' && typeof Events.on === 'function') {
        const parse = (raw) => {
            if (!raw) return {};
            if (typeof raw === 'object') return raw;
            try { return JSON.parse(String(raw)); } catch (_) { return {}; }
        };

        Events.on('viccs:housing:hub:open', (raw) => showPanel('hub', parse(raw)));
        Events.on('viccs:housing:hub:data', (raw) => sendToView('hub', 'housing:hub:data', parse(raw)));
        Events.on('viccs:housing:tier:result', (raw) => sendToView('hub', 'housing:tier:result', parse(raw)));
        Events.on('viccs:housing:guest:result', (raw) => sendToView('hub', 'housing:guest:result', parse(raw)));
        Events.on('viccs:housing:house:entered', (raw) => {
            const d = parse(raw);
            sendToView('hub', 'housing:house:entered', d);
            if (d?.ok !== false) {
                closePanel('hub');
            }
        });
        Events.on('viccs:housing:house:error', (raw) => {
            const d = parse(raw);
            sendToView('hub', 'housing:error', d);
        });
        Events.on('viccs:housing:house:left', (raw) => sendToView('hub', 'housing:house:left', parse(raw)));
        Events.on('viccs:housing:shop:open', (raw) => showPanel('shop', parse(raw)));
        Events.on('viccs:housing:shop:data', (raw) => sendToView('shop', 'housing:shop:data', parse(raw)));
        Events.on('viccs:housing:shop:result', (raw) => sendToView('shop', 'housing:shop:result', parse(raw)));
        Events.on('viccs:housing:decorate:open', (raw) => showPanel('decorate', parse(raw)));
        Events.on('viccs:housing:decorate:state', (raw) => sendToView('decorate', 'housing:decorate:state', parse(raw)));
        Events.on('viccs:housing:layout:result', (raw) => sendToView('decorate', 'housing:layout:result', parse(raw)));
        Events.on('viccs:housing:catalog:open', (raw) => showPanel('catalog', parse(raw)));
        Events.on('viccs:housing:catalog:data', (raw) => sendToView('catalog', 'housing:catalog:data', parse(raw)));
        Events.on('viccs:housing:error', (raw) => {
            const payload = parse(raw);
            if (activePanel) sendToView(activePanel, 'housing:error', payload);
        });
        Events.on('disconnect', forceShutdownCleanup);
        Events.on('resourceStop', forceShutdownCleanup);
    }
})();
