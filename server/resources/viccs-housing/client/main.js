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

    const views = {
        hub: null,
        shop: null,
        decorate: null,
        catalog: null,
    };

    let activePanel = null;
    let cameraCtrl = null;
    let decorateCtrl = null;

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
                Web.emit(view, eventName, JSON.stringify(payload || {}));
            }
        } catch (_) {
            // Silencioso
        }
    }

    function ensureView(name) {
        if (views[name]) return views[name];
        if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return null;
        try {
            const view = Web.createView(VIEW_URLS[name], { visible: false });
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
                    ['housing:closeHub', '__close__'],
                    ['housing:shop:buy', 'viccs:housing:shop:buy'],
                    ['housing:shop:sell', 'viccs:housing:shop:sell'],
                    ['housing:shop:close', '__close__'],
                    ['housing:decorate:commit', 'viccs:housing:layout:op'],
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
        if (ev === 'housing:closeHub' || ev === 'housing:decorate:close' || ev === 'housing:catalog:close' || ev === 'housing:shop:close') return '__close__';
        return ev.startsWith('viccs:') ? ev : `viccs:${ev}`;
    }

    function showPanel(name, payload = null) {
        if (activePanel && activePanel !== name) closePanel(activePanel);
        const view = ensureView(name);
        if (!view || typeof Web === 'undefined') return;
        try {
            if (typeof Web.showView === 'function') Web.showView(view);
            if (typeof Web.focusView === 'function') Web.focusView(view, true);
        } catch (_) {
            // Best-effort
        }
        activePanel = name;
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

    function closePanel(name = activePanel) {
        if (!name) return;
        if (name === 'decorate') {
            try { decorateCtrl?.exit?.(); } catch (_) {}
            try { cameraCtrl?.stop?.(); } catch (_) {}
        }
        const view = views[name];
        if (view && typeof Web !== 'undefined') {
            try {
                if (typeof Web.focusView === 'function') Web.focusView(view, false);
                if (typeof Web.hideView === 'function') Web.hideView(view);
            } catch (_) {}
        }
        if (activePanel === name) activePanel = null;
    }

    if (typeof Events !== 'undefined' && typeof Events.on === 'function') {
        const parse = (raw) => {
            if (!raw) return {};
            if (typeof raw === 'object') return raw;
            try { return JSON.parse(String(raw)); } catch (_) { return {}; }
        };

        Events.on('viccs:housing:hub:open', (raw) => showPanel('hub', parse(raw)));
        Events.on('viccs:housing:hub:data', (raw) => sendToView('hub', 'housing:hub:data', parse(raw)));
        Events.on('viccs:housing:shop:open', (raw) => showPanel('shop', parse(raw)));
        Events.on('viccs:housing:shop:data', (raw) => sendToView('shop', 'housing:shop:data', parse(raw)));
        Events.on('viccs:housing:shop:result', (raw) => sendToView('shop', 'housing:shop:result', parse(raw)));
        Events.on('viccs:housing:decorate:open', (raw) => showPanel('decorate', parse(raw)));
        Events.on('viccs:housing:decorate:state', (raw) => sendToView('decorate', 'housing:decorate:state', parse(raw)));
        Events.on('viccs:housing:catalog:open', (raw) => showPanel('catalog', parse(raw)));
        Events.on('viccs:housing:catalog:data', (raw) => sendToView('catalog', 'housing:catalog:data', parse(raw)));
    }
})();
