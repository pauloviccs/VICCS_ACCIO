'use strict';

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root && typeof root === 'object') root.ViccsSystemSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const DEFAULTS = Object.freeze({
        damageNumbers: {
            enabled: true,
            size: 1.0,
            color: '#F5D276',
            critColor: '#FF5A5F',
            incomingColor: '#E06C75',
            showIncoming: true,
        },
        notifications: {
            enabled: true,
            sfxEnabled: true,
            volume: 0.7,
            opacity: 1.0,
            scale: 1.0,
            leftPct: null,
            topPct: null,
        },
        worldDrops: {
            enabled: true,
            distanceM: 12,
            intensity: 0.7,
            color: '#F5C451',
            opacity: 0.85,
            size: 1.0,
        },
        seasonClock: {
            enabled: true,
            scale: 1.0,
            opacity: 0.95,
        },
    });

    function clampNum(v, min, max, fallback) {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    function validHex(v, fallback) {
        const s = String(v || '').trim();
        return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
    }

    function normalizePrefs(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const d = src.damageNumbers || {};
        const n = src.notifications || {};
        const w = src.worldDrops || {};
        const sc = src.seasonClock || {};
        return {
            damageNumbers: {
                enabled: d.enabled !== false,
                size: Math.round(clampNum(d.size, 0.6, 1.8, DEFAULTS.damageNumbers.size) * 100) / 100,
                color: validHex(d.color, DEFAULTS.damageNumbers.color),
                critColor: validHex(d.critColor, DEFAULTS.damageNumbers.critColor),
                incomingColor: validHex(d.incomingColor, DEFAULTS.damageNumbers.incomingColor),
                showIncoming: d.showIncoming !== false,
            },
            notifications: {
                enabled: n.enabled !== false,
                sfxEnabled: n.sfxEnabled !== false,
                volume: Math.round(clampNum(n.volume, 0, 1, DEFAULTS.notifications.volume) * 100) / 100,
                opacity: Math.round(clampNum(n.opacity, 0.2, 1.0, DEFAULTS.notifications.opacity) * 100) / 100,
                scale: Math.round(clampNum(n.scale, 0.7, 1.4, DEFAULTS.notifications.scale) * 100) / 100,
                leftPct: n.leftPct !== null && n.leftPct !== undefined && n.leftPct !== '' && Number.isFinite(Number(n.leftPct))
                    ? Math.round(clampNum(n.leftPct, 0, 92, 0) * 100) / 100
                    : null,
                topPct: n.topPct !== null && n.topPct !== undefined && n.topPct !== '' && Number.isFinite(Number(n.topPct))
                    ? Math.round(clampNum(n.topPct, 0, 92, 0) * 100) / 100
                    : null,
            },
            worldDrops: {
                enabled: w.enabled !== false,
                distanceM: Math.round(clampNum(w.distanceM, 3, 30, DEFAULTS.worldDrops.distanceM)),
                intensity: Math.round(clampNum(w.intensity, 0.1, 1.0, DEFAULTS.worldDrops.intensity) * 100) / 100,
                color: validHex(w.color, DEFAULTS.worldDrops.color),
                opacity: Math.round(clampNum(w.opacity, 0.15, 1.0, DEFAULTS.worldDrops.opacity) * 100) / 100,
                size: Math.round(clampNum(w.size, 0.5, 2.0, DEFAULTS.worldDrops.size) * 100) / 100,
            },
            seasonClock: {
                enabled: sc.enabled !== false,
                scale: Math.round(clampNum(sc.scale, 0.7, 1.4, DEFAULTS.seasonClock.scale) * 100) / 100,
                opacity: Math.round(clampNum(sc.opacity, 0.35, 1.0, DEFAULTS.seasonClock.opacity) * 100) / 100,
            },
        };
    }

    function el(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = String(text);
        return node;
    }

    function makeCheckbox(labelText, checked, onChange) {
        const lbl = el('label', 'sys-pref-check');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(checked);
        input.addEventListener('change', () => onChange(Boolean(input.checked)));
        lbl.append(input, el('span', '', labelText));
        return lbl;
    }

    function makeRange(labelText, value, min, max, step, fmt, onChange) {
        const wrap = el('div', 'sys-pref-field');
        const head = el('div', 'sys-pref-label');
        const valEl = el('span', 'sys-pref-val', fmt(value));
        head.append(el('span', '', labelText), valEl);
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'sys-pref-range';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);
        input.addEventListener('input', () => {
            const num = Number(input.value);
            valEl.textContent = fmt(num);
            onChange(num);
        });
        wrap.append(head, input);
        return wrap;
    }

    function makeColor(labelText, value, onChange) {
        const wrap = el('div', 'sys-pref-field');
        const head = el('div', 'sys-pref-label');
        const valEl = el('span', 'sys-pref-val', String(value).toUpperCase());
        head.append(el('span', '', labelText), valEl);
        const input = document.createElement('input');
        input.type = 'color';
        input.className = 'sys-pref-color';
        input.value = validHex(value, '#F5D276');
        input.addEventListener('input', () => {
            const hex = validHex(input.value, '#F5D276');
            valEl.textContent = hex;
            onChange(hex);
        });
        wrap.append(head, input);
        return wrap;
    }

    function render(container, initialPrefs, { onSave, statusText = '' } = {}) {
        if (!container) return;
        const draft = normalizePrefs(initialPrefs);
        const wrap = el('div', 'sys-prefs-wrap');

        // Card 1: Números de Dano Flutuantes
        const dmgCard = el('section', 'sys-prefs-card');
        const dmgHead = el('div', 'sys-prefs-head');
        dmgHead.append(
            el('h3', 'sys-prefs-title', 'Números de Dano'),
            el('span', 'sys-prefs-sub', 'Flutuantes em combate (pool GPU fixo)'),
        );
        const dmgGrid = el('div', 'sys-prefs-grid');
        dmgGrid.append(
            makeCheckbox('Exibir números de dano', draft.damageNumbers.enabled, (v) => { draft.damageNumbers.enabled = v; }),
            makeCheckbox('Mostrar dano recebido', draft.damageNumbers.showIncoming, (v) => { draft.damageNumbers.showIncoming = v; }),
            makeRange('Tamanho', draft.damageNumbers.size, 0.6, 1.8, 0.05, (v) => `${v.toFixed(2)}x`, (v) => { draft.damageNumbers.size = v; }),
            makeColor('Cor dano causado', draft.damageNumbers.color, (v) => { draft.damageNumbers.color = v; }),
            makeColor('Cor crítico', draft.damageNumbers.critColor, (v) => { draft.damageNumbers.critColor = v; }),
            makeColor('Cor dano recebido', draft.damageNumbers.incomingColor, (v) => { draft.damageNumbers.incomingColor = v; }),
        );
        dmgCard.append(dmgHead, dmgGrid);

        // Card 2: Notificações & SFX
        const notifCard = el('section', 'sys-prefs-card');
        const notifHead = el('div', 'sys-prefs-head');
        notifHead.append(
            el('h3', 'sys-prefs-title', 'Notificações'),
            el('span', 'sys-prefs-sub', 'Avisos bordô/ouro em fila e áudio'),
        );
        const notifGrid = el('div', 'sys-prefs-grid');
        notifGrid.append(
            makeCheckbox('Exibir notificações', draft.notifications.enabled, (v) => { draft.notifications.enabled = v; }),
            makeCheckbox('Ativar som (SFX)', draft.notifications.sfxEnabled, (v) => { draft.notifications.sfxEnabled = v; }),
            makeRange('Volume SFX', draft.notifications.volume, 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => { draft.notifications.volume = v; }),
        );
        notifCard.append(notifHead, notifGrid);

        // Card 3: Itens Dropados no Mundo
        const dropCard = el('section', 'sys-prefs-card');
        const dropHead = el('div', 'sys-prefs-head');
        dropHead.append(
            el('h3', 'sys-prefs-title', 'Itens Dropados'),
            el('span', 'sys-prefs-sub', 'Brilho diegético e nome ao mirar (F)'),
        );
        const dropGrid = el('div', 'sys-prefs-grid');
        dropGrid.append(
            makeCheckbox('Sinalizar itens no chão', draft.worldDrops.enabled, (v) => { draft.worldDrops.enabled = v; }),
            makeRange('Distância', draft.worldDrops.distanceM, 3, 30, 1, (v) => `${Math.round(v)} m`, (v) => { draft.worldDrops.distanceM = Math.round(v); }),
            makeRange('Intensidade', draft.worldDrops.intensity, 0.1, 1.0, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => { draft.worldDrops.intensity = v; }),
            makeColor('Cor do brilho', draft.worldDrops.color, (v) => { draft.worldDrops.color = v; }),
            makeRange('Opacidade do brilho', draft.worldDrops.opacity, 0.15, 1.0, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => { draft.worldDrops.opacity = v; }),
            makeRange('Tamanho do brilho', draft.worldDrops.size, 0.5, 2.0, 0.05, (v) => `${v.toFixed(2)}x`, (v) => { draft.worldDrops.size = v; }),
        );
        dropCard.append(dropHead, dropGrid);

        // Card 4: Relógio de Estações
        const clockCard = el('section', 'sys-prefs-card');
        const clockHead = el('div', 'sys-prefs-head');
        clockHead.append(
            el('h3', 'sys-prefs-title', 'Relógio de Estações'),
            el('span', 'sys-prefs-sub', 'Calendário circular, estações e eventos sazonais'),
        );
        const clockGrid = el('div', 'sys-prefs-grid');
        clockGrid.append(
            makeCheckbox('Exibir relógio de estações', draft.seasonClock.enabled, (v) => { draft.seasonClock.enabled = v; }),
            makeRange('Escala', draft.seasonClock.scale, 0.7, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => { draft.seasonClock.scale = v; }),
            makeRange('Opacidade', draft.seasonClock.opacity, 0.35, 1.0, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => { draft.seasonClock.opacity = v; }),
        );
        clockCard.append(clockHead, clockGrid);

        // Footer Actions
        const actions = el('div', 'sys-prefs-actions');
        const statusEl = el('span', 'sys-prefs-status', statusText);
        const resetBtn = el('button', 'btn-secondary', 'Restaurar Padrão');
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', () => {
            const def = normalizePrefs(DEFAULTS);
            render(container, def, { onSave, statusText: 'Padrões restaurados. Salvando...' });
            if (typeof onSave === 'function') onSave(def);
        });
        const saveBtn = el('button', 'btn-primary', 'Salvar Preferências');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', () => {
            const clean = normalizePrefs(draft);
            statusEl.textContent = 'Preferências salvas.';
            if (typeof onSave === 'function') onSave(clean);
        });
        actions.append(statusEl, resetBtn, saveBtn);

        wrap.append(dmgCard, notifCard, dropCard, clockCard, actions);
        container.replaceChildren(wrap);
        container.classList.remove('hidden');
    }

    return Object.freeze({ DEFAULTS, normalizePrefs, render });
});

