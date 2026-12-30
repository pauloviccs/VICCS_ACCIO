// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Player Dialogue UI App
// Arquivo: ui/dialogue/app.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const frameEl = document.getElementById('dialogue-frame');
    const dividerEl = document.getElementById('dlg-divider');
    const speakerEl = document.getElementById('dlg-speaker');
    const subtitleEl = document.getElementById('dlg-subtitle');
    const textEl = document.getElementById('dlg-text');
    const optionsEl = document.getElementById('dlg-options');
    const testBadgeEl = document.getElementById('dlg-test-badge');
    const btnClose = document.getElementById('btn-dlg-close');

    let currentOptions = [];

    function emitToClient(eventName, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, JSON.stringify(payload || {}));
            }
        } catch (_) { }
    }

    if (global.ViccsOrnaments) {
        global.ViccsOrnaments.injectFrameCorners?.(frameEl);
        if (dividerEl) dividerEl.appendChild(global.ViccsOrnaments.createDivider());
    }

    function renderNode(data) {
        if (!data) return;
        speakerEl.textContent = String(data.speaker || data.npcName || 'Habitante');
        subtitleEl.textContent = data.npcTitle ? `${data.npcName} · ${data.npcTitle}` : String(data.npcName || 'Diálogo');
        textEl.textContent = String(data.text || '');
        testBadgeEl.classList.toggle('hidden', !data.testMode);

        currentOptions = Array.isArray(data.options) ? data.options : [];
        optionsEl.textContent = '';

        currentOptions.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dlg-opt-btn';
            btn.disabled = !opt.enabled;

            const left = document.createElement('span');
            left.className = 'dlg-opt-left';

            const num = document.createElement('span');
            num.className = 'dlg-opt-num';
            num.textContent = String(idx + 1);

            const lbl = document.createElement('span');
            lbl.textContent = String(opt.label || 'Continuar');

            left.appendChild(num);
            left.appendChild(lbl);
            btn.appendChild(left);

            if (!opt.enabled && opt.lockReason) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag locked';
                tag.textContent = opt.lockReason;
                btn.appendChild(tag);
            } else if (Number(opt.rewardXp) > 0) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag';
                tag.textContent = `+${Math.trunc(Number(opt.rewardXp))} XP`;
                btn.appendChild(tag);
            } else if (opt.locationBehaviorId) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag';
                tag.textContent = 'Interação';
                btn.appendChild(tag);
            } else if (opt.openShop) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag';
                tag.textContent = 'Abrir Loja';
                btn.appendChild(tag);
            } else if (opt.hasRewards) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag';
                tag.textContent = 'Recompensa';
                btn.appendChild(tag);
            } else if (opt.end) {
                const tag = document.createElement('span');
                tag.className = 'dlg-opt-tag';
                tag.textContent = 'Encerrar';
                btn.appendChild(tag);
            }

            btn.addEventListener('click', () => {
                if (opt.enabled) {
                    emitToClient('viccs:builder:dialogue:pick', { optionId: opt.id });
                }
            });

            optionsEl.appendChild(btn);
        });
    }

    btnClose.addEventListener('click', () => emitToClient('viccs:builder:dialogue:cancel', {}));

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            emitToClient('viccs:builder:dialogue:cancel', {});
            return;
        }
        const num = Number(ev.key);
        if (Number.isInteger(num) && num >= 1 && num <= currentOptions.length) {
            const opt = currentOptions[num - 1];
            if (opt?.enabled) {
                emitToClient('viccs:builder:dialogue:pick', { optionId: opt.id });
            }
        }
    });

    window.addEventListener('viccs:builder:dialogue:state', (ev) => renderNode(ev?.detail));
    window.addEventListener('viccs:builder:theme', (ev) => {
        if (ev?.detail?.theme) document.documentElement.setAttribute('data-house-theme', ev.detail.theme);
    });

    emitToClient('viccs:builder:dialogue:ready', {});
})(typeof globalThis !== 'undefined' ? globalThis : this);

