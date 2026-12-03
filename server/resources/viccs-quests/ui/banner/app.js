'use strict';

(() => {
    const stageEl = document.getElementById('banner-stage');
    const boxEl = document.getElementById('banner-box');
    const iconEl = document.getElementById('banner-icon');
    const eyebrowEl = document.getElementById('banner-eyebrow');
    const titleEl = document.getElementById('banner-title');
    const subtitleEl = document.getElementById('banner-subtitle');

    const queue = [];
    let active = false;
    let stayTimer = null;
    let leaveTimer = null;

    function send(name, payload = {}) {
        try {
            if (typeof callEvent === 'function') callEvent(name, JSON.stringify(payload));
        } catch (_) { }
    }

    function clearTimers() {
        if (stayTimer) { clearTimeout(stayTimer); stayTimer = null; }
        if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
    }

    function playNext() {
        if (active || !queue.length) return;
        const item = queue.shift();
        if (!item) return;

        active = true;
        clearTimers();
        boxEl?.classList.remove('leaving');

        const variant = item.variant === 'accepted' ? 'accepted' : 'complete';
        boxEl?.classList.toggle('is-complete', variant === 'complete');
        boxEl?.classList.toggle('is-accepted', variant === 'accepted');

        if (item.house) {
            document.documentElement.setAttribute('data-house-theme', String(item.house).toLowerCase());
        }
        if (iconEl) {
            iconEl.src = item.icon || (variant === 'accepted'
                ? 'fw://resources/viccs-ui/ui/assets/hl/icons/side-quest.png'
                : 'fw://resources/viccs-ui/ui/assets/hl/icons/main-quest.png');
        }
        eyebrowEl.textContent = String(item.eyebrow || (variant === 'accepted' ? 'NOVA MISSÃO' : 'MISSÃO CONCLUÍDA'));
        titleEl.textContent = String(item.title || 'Jornada Atualizada');
        subtitleEl.textContent = String(item.subtitle || '');

        stageEl?.classList.remove('hidden');

        const durationMs = Math.max(2200, Math.min(7000, Number(item.durationMs) || (variant === 'complete' ? 4200 : 3200)));
        stayTimer = setTimeout(() => {
            boxEl?.classList.add('leaving');
            leaveTimer = setTimeout(() => {
                stageEl?.classList.add('hidden');
                boxEl?.classList.remove('leaving');
                active = false;
                if (queue.length > 0) {
                    playNext();
                } else {
                    send('viccs:quests:banner:idle');
                }
            }, 460);
        }, durationMs);
    }

    window.addEventListener('viccs:quests:banner:render', (ev) => {
        queue.push(ev.detail || {});
        if (!active) playNext();
    });

    window.addEventListener('viccs:quests:banner:clear', () => {
        queue.length = 0;
        clearTimers();
        active = false;
        stageEl?.classList.add('hidden');
        boxEl?.classList.remove('leaving');
    });

    send('ready');
})();

