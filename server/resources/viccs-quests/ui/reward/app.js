'use strict';

(() => {
    const stageEl = document.getElementById('reward-stage');
    const cardEl = document.getElementById('reward-card');
    const eyebrowEl = document.getElementById('reward-eyebrow');
    const titleEl = document.getElementById('reward-title');
    const subtitleEl = document.getElementById('reward-subtitle');
    const dividerHost = document.getElementById('reward-divider');
    const gridEl = document.getElementById('reward-items-grid');
    const timerFillEl = document.getElementById('reward-timer-fill');
    const dismissBtn = document.getElementById('reward-dismiss-btn');
    const canvas = document.getElementById('reward-particles');

    const DEFAULT_ITEM_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';

    if (window.ViccsOrnaments) {
        if (cardEl) window.ViccsOrnaments.injectFrameCorners(cardEl);
        if (dividerHost) dividerHost.replaceWith(window.ViccsOrnaments.createDivider('reward-divider'));
    }

    let autoCloseTimer = null;
    let closeFadeTimer = null;
    let sparkRaf = null;
    let sparks = [];

    function send(name, payload = {}) {
        try {
            if (typeof callEvent === 'function') callEvent(name, JSON.stringify(payload));
        } catch (_) { }
    }

    function playCelebrationChime() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const notes = [523.25, 659.25, 783.99, 1046.5];
            const base = ctx.currentTime + 0.02;
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, base + idx * 0.075);
                gain.gain.setValueAtTime(0.0001, base + idx * 0.075);
                gain.gain.exponentialRampToValueAtTime(0.075, base + idx * 0.075 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, base + idx * 0.075 + 0.42);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(base + idx * 0.075);
                osc.stop(base + idx * 0.075 + 0.44);
            });
            setTimeout(() => { try { ctx.close(); } catch (_) { } }, 1200);
        } catch (_) { }
    }

    function stopParticles() {
        if (sparkRaf) {
            cancelAnimationFrame(sparkRaf);
            sparkRaf = null;
        }
        sparks = [];
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    function startParticles() {
        stopParticles();
        if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const cx = canvas.width / 2;
        const cy = 120;
        sparks = Array.from({ length: 42 }, () => {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1.2 + Math.random() * 3.4;
            return {
                x: cx + (Math.random() - 0.5) * 180,
                y: cy + (Math.random() - 0.5) * 60,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 0.8,
                size: 1.5 + Math.random() * 2.5,
                life: 1,
                decay: 0.011 + Math.random() * 0.014,
            };
        });

        const tick = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            let alive = 0;
            for (const s of sparks) {
                if (s.life <= 0) continue;
                alive += 1;
                s.x += s.vx;
                s.y += s.vy;
                s.vy += 0.03;
                s.life -= s.decay;
                ctx.fillStyle = `rgba(234, 214, 166, ${Math.max(0, s.life * 0.85)})`;
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
                ctx.fill();
            }
            if (alive > 0 && !stageEl.classList.contains('hidden')) {
                sparkRaf = requestAnimationFrame(tick);
            } else {
                stopParticles();
            }
        };
        sparkRaf = requestAnimationFrame(tick);
    }

    function hideReward(notifyClient = true) {
        if (autoCloseTimer) { clearTimeout(autoCloseTimer); autoCloseTimer = null; }
        if (closeFadeTimer) { clearTimeout(closeFadeTimer); closeFadeTimer = null; }
        if (notifyClient) send('viccs:quests:reward:release');
        cardEl?.classList.add('closing');
        closeFadeTimer = setTimeout(() => {
            stopParticles();
            stageEl?.classList.add('hidden');
            cardEl?.classList.remove('closing');
            if (notifyClient) send('viccs:quests:reward:closed');
        }, 280);
    }

    function showReward(data = {}) {
        if (autoCloseTimer) { clearTimeout(autoCloseTimer); autoCloseTimer = null; }
        if (closeFadeTimer) { clearTimeout(closeFadeTimer); closeFadeTimer = null; }
        cardEl?.classList.remove('closing');

        if (data.house) {
            document.documentElement.setAttribute('data-house-theme', String(data.house).toLowerCase());
        }
        eyebrowEl.textContent = String(data.eyebrow || 'Recompensa de Jornada');
        titleEl.textContent = String(data.title || 'Recompensa Conquistada!');
        subtitleEl.textContent = String(data.subtitle || '');

        const items = Array.isArray(data.rewards) ? data.rewards : [];
        const nodes = items.map((entry, idx) => {
            const box = document.createElement('div');
            box.className = `reward-item${entry.highlight ? ' is-highlight' : ''}`;
            box.style.animationDelay = `${0.08 + idx * 0.1}s`;

            const iconWrap = document.createElement('div');
            iconWrap.className = 'reward-item-icon-wrap';
            const img = document.createElement('img');
            img.className = 'reward-item-icon';
            img.src = entry.icon || DEFAULT_ITEM_ICON;
            img.alt = String(entry.label || 'Recompensa');
            iconWrap.appendChild(img);

            const meta = document.createElement('div');
            meta.className = 'reward-item-meta';
            const nameEl = document.createElement('div');
            nameEl.className = 'reward-item-name';
            nameEl.textContent = String(entry.label || 'Item');
            const subEl = document.createElement('div');
            subEl.className = 'reward-item-sub';
            subEl.textContent = String(entry.subtitle || 'Adicionado ao seu inventário');
            meta.append(nameEl, subEl);

            const qtyEl = document.createElement('span');
            qtyEl.className = 'reward-item-qty';
            qtyEl.textContent = entry.qtyText || `×${Math.max(1, Number(entry.qty) || 1)}`;

            box.append(iconWrap, meta, qtyEl);
            return box;
        });
        gridEl?.replaceChildren(...nodes);

        const durationMs = Math.max(3500, Math.min(12000, Number(data.durationMs) || 6800));
        if (timerFillEl) {
            timerFillEl.style.transition = 'none';
            timerFillEl.style.transform = 'scaleX(1)';
            void timerFillEl.offsetWidth;
            timerFillEl.style.transition = `transform ${durationMs}ms linear`;
            timerFillEl.style.transform = 'scaleX(0)';
        }

        stageEl?.classList.remove('hidden');
        startParticles();
        playCelebrationChime();

        autoCloseTimer = setTimeout(() => hideReward(true), durationMs);
    }

    dismissBtn?.addEventListener('click', () => hideReward(true));
    window.addEventListener('keydown', (ev) => {
        if (stageEl?.classList.contains('hidden')) return;
        if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            hideReward(true);
        }
    });
    window.addEventListener('viccs:quests:reward:render', (ev) => showReward(ev.detail || {}));
    window.addEventListener('viccs:quests:reward:close', () => hideReward(false));

    send('ready');
})();

