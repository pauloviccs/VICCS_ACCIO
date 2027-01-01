(function () {
  const vignetteEl = document.getElementById('debuffVignette');
  const stripEl = document.getElementById('debuffStrip');
  const noticeEl = document.getElementById('spellNotice');
  const noticeTextEl = document.getElementById('spellNoticeText');

  const FALLBACK_ICON = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
  const THEME_PRIORITY = ['crimson', 'ember', 'violet-gold', 'slate', 'silver-ice'];

  let activeDebuffs = [];
  let noticeTimer = null;
  let tickTimer = null;

  function resolveIcon(debuff) {
    if (debuff && typeof debuff.icon === 'string' && debuff.icon.trim()) {
      return debuff.icon.trim();
    }
    const raw = String(debuff?.spellId || debuff?.id || '').trim().toLowerCase();
    const slug = raw === 'arrestomomentum' ? 'arresto_momentum' : raw;
    if (!slug) return FALLBACK_ICON;
    return `fw://resources/viccs-ui/ui/assets/hl/spells/${slug}.png`;
  }

  function resolveTheme(debuff) {
    const t = String(debuff?.theme || '').trim().toLowerCase();
    if (THEME_PRIORITY.includes(t)) return t;
    const eff = String(debuff?.effectType || debuff?.id || '').toLowerCase();
    if (eff.includes('torture') || eff === 'crucio') return 'crimson';
    if (eff.includes('flame') || eff.includes('slam') || eff.includes('projectile')) return 'ember';
    if (eff.includes('control') || eff.includes('confuse') || eff.includes('transform') || eff.includes('enlarge')) return 'violet-gold';
    if (eff.includes('memory') || eff.includes('slow') || eff.includes('water') || eff.includes('shrink') || eff.includes('push')) return 'silver-ice';
    return 'slate';
  }

  function applyVignette(list) {
    vignetteEl.className = 'debuff-vignette';
    if (!list.length) return;
    let best = null;
    for (const d of list) {
      const th = resolveTheme(d);
      const rank = THEME_PRIORITY.indexOf(th);
      if (best === null || (rank >= 0 && rank < THEME_PRIORITY.indexOf(best))) {
        best = th;
      }
    }
    if (best) vignetteEl.classList.add(`theme-${best}`);
  }

  function render() {
    const now = Date.now();
    activeDebuffs = activeDebuffs.filter((d) => Number(d.expiresAt) > now);
    applyVignette(activeDebuffs);

    stripEl.innerHTML = '';
    for (const d of activeDebuffs) {
      const remainingMs = Math.max(0, Number(d.expiresAt) - now);
      const durationMs = Math.max(250, Number(d.durationMs) || 3000);
      const pct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
      const theme = resolveTheme(d);

      const chip = document.createElement('div');
      chip.className = `debuff-chip theme-${theme}`;

      const img = document.createElement('img');
      img.className = 'debuff-chip-icon';
      img.src = resolveIcon(d);
      img.alt = d.label || d.spellId || 'Efeito';
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ICON;
      };
      chip.appendChild(img);

      const body = document.createElement('div');
      body.className = 'debuff-chip-body';

      const labelEl = document.createElement('span');
      labelEl.className = 'debuff-chip-label';
      labelEl.textContent = d.label || d.spellId || 'Efeito';
      body.appendChild(labelEl);

      const timeEl = document.createElement('span');
      timeEl.className = 'debuff-chip-time';
      timeEl.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
      body.appendChild(timeEl);

      chip.appendChild(body);

      const bar = document.createElement('div');
      bar.className = 'debuff-chip-bar';
      const fill = document.createElement('div');
      fill.className = 'debuff-chip-bar-fill';
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      chip.appendChild(bar);

      stripEl.appendChild(chip);
    }

    if (activeDebuffs.length > 0 && !tickTimer) {
      tickTimer = setInterval(render, 100);
    } else if (activeDebuffs.length === 0 && tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function showNotice(payload) {
    if (!payload || !payload.text) {
      noticeEl.classList.add('hidden');
      return;
    }
    noticeTextEl.textContent = String(payload.text);
    noticeEl.classList.toggle('tone-danger', payload.tone === 'danger');
    noticeEl.classList.remove('hidden');
    if (noticeTimer) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }
    const dur = Math.max(400, Number(payload.durationMs) || 1800);
    noticeTimer = setTimeout(() => {
      noticeTimer = null;
      noticeEl.classList.add('hidden');
    }, dur);
  }

  function onDebuffPayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.clearAll) {
      activeDebuffs = [];
      render();
      return;
    }
    const now = Date.now();
    const list = Array.isArray(payload.debuffs) ? payload.debuffs : [];
    activeDebuffs = list.map((d) => {
      const durMs = Math.max(250, Number(d.durationMs) || Number(d.remainingMs) || 3000);
      const remMs = d.remainingMs !== undefined ? Math.max(0, Number(d.remainingMs)) : Math.max(0, Number(d.expiresAt) - now);
      return {
        ...d,
        durationMs: durMs,
        expiresAt: now + remMs,
      };
    });
    render();
  }

  window.addEventListener('viccs:spells:debuffs:update', (ev) => onDebuffPayload(ev?.detail));
  window.addEventListener('viccs:spells:debuffs:notice', (ev) => showNotice(ev?.detail));

  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:spells:debuffs:update', onDebuffPayload);
    Web.on('viccs:spells:debuffs:notice', showNotice);
  }

  try {
    if (typeof callEvent === 'function') callEvent('viccs:spells:debuffs:ready', '{}');
  } catch (_) {}
})();
