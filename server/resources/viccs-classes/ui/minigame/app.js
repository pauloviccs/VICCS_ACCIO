'use strict';

(() => {
  const canvas = document.getElementById('mgCanvas');
  const ctx = canvas.getContext('2d');
  const spellNameEl = document.getElementById('mgSpellName');
  const categoryEl = document.getElementById('mgCategory');
  const attemptsEl = document.getElementById('mgAttempts');
  const timerEl = document.getElementById('mgTimer');
  const practiceBadge = document.getElementById('mgPracticeBadge');
  const statusEl = document.getElementById('mgStatus');
  const retryBtn = document.getElementById('mgRetry');
  const closeBtn = document.getElementById('mgClose');

  for (const frame of document.querySelectorAll('[data-frame]')) {
    window.ViccsOrnaments?.injectFrameCorners?.(frame);
  }

  let session = null;
  let attempt = 1;
  let maxAttempts = 3;
  let durationSec = 22;
  let tolerance = 0.085;
  let pathPts = [];
  let hitSet = new Set();
  let samples = [];
  let trail = [];
  let active = false;
  let tracing = false;
  let startedAt = 0;
  let timerId = null;
  let cursor = { x: 0.5, y: 0.5 };
  let chaserT = 0;

  function toPx(pt) {
    return { x: pt[0] * canvas.width, y: pt[1] * canvas.height };
  }

  function distToSegment(p, a, b) {
    const vx = b.x - a.x, vy = b.y - a.y;
    const wx = p.x - a.x, wy = p.y - a.y;
    const lenSq = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
    return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
  }

  function distanceToPath(normPt) {
    let best = Infinity;
    for (let i = 0; i < pathPts.length - 1; i++) {
      const d = distToSegment(normPt, { x: pathPts[i][0], y: pathPts[i][1] }, { x: pathPts[i + 1][0], y: pathPts[i + 1][1] });
      if (d < best) best = d;
    }
    return best;
  }

  function getPointAtProgress(t) {
    if (!pathPts.length) return [0.5, 0.5];
    const segs = pathPts.length - 1;
    const scaled = Math.max(0, Math.min(segs, t * segs));
    const idx = Math.min(segs - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const a = pathPts[idx], b = pathPts[idx + 1];
    return [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle concentric arcane guide rings
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 155, 53, 0.08)';
    ctx.lineWidth = 1;
    for (const r of [90, 155, 220]) {
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (pathPts.length < 2) return;

    // Tolerance halo
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 155, 53, 0.16)';
    ctx.lineWidth = Math.max(18, tolerance * canvas.width * 0.9);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pathPts.forEach((pt, i) => {
      const p = toPx(pt);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Base gold track
    ctx.strokeStyle = 'rgba(216, 155, 53, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // Checkpoints
    pathPts.forEach((pt, i) => {
      const p = toPx(pt);
      const hit = hitSet.has(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === 0 ? 11 : 8, 0, Math.PI * 2);
      ctx.fillStyle = hit ? '#F5D276' : (i === 0 ? 'rgba(216, 155, 53, 0.8)' : 'rgba(24, 16, 16, 0.95)');
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hit ? '#fff6dc' : '#D89B35';
      ctx.stroke();
    });

    // Player trail
    if (trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#F5D276';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(245, 210, 118, 0.75)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      trail.forEach((pt, i) => {
        const p = toPx([pt.x, pt.y]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Glowing chaser orb
    const chPt = toPx(getPointAtProgress(chaserT));
    ctx.save();
    const grad = ctx.createRadialGradient(chPt.x, chPt.y, 2, chPt.x, chPt.y, 20);
    grad.addColorStop(0, '#fffdf0');
    grad.addColorStop(0.45, '#F5D276');
    grad.addColorStop(1, 'rgba(216, 155, 53, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(chPt.x, chPt.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function submitAttempt(status) {
    if (!active) return;
    active = false;
    tracing = false;
    if (timerId) { clearInterval(timerId); timerId = null; }
    const durationMs = Math.max(0, Date.now() - startedAt);
    const totalCheckpoints = Math.max(1, pathPts.length);
    const checkpointsHit = hitSet.size;
    const avgDeviation = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : 1;
    const insideCount = samples.filter((d) => d <= tolerance).length;
    const coveragePct = samples.length ? (insideCount / samples.length) * 100 : 0;

    statusEl.textContent = 'Validando movimento da varinha no servidor...';
    statusEl.className = 'mg-status';

    try {
      if (typeof callEvent === 'function') {
        callEvent('submit', JSON.stringify({
          sessionId: session?.sessionId,
          status,
          checkpointsHit,
          totalCheckpoints,
          coveragePct,
          avgDeviation,
          durationMs,
        }));
      }
    } catch (_) {}
  }

  function startAttempt() {
    hitSet = new Set();
    samples = [];
    trail = [];
    chaserT = 0;
    active = true;
    tracing = false;
    startedAt = Date.now();
    retryBtn.classList.add('hidden');
    attemptsEl.textContent = `Tentativa ${attempt} de ${maxAttempts}`;
    timerEl.textContent = `${durationSec}s`;
    statusEl.textContent = 'Passe pelo ponto inicial e siga o traçado dourado com o mouse até o último ponto.';
    statusEl.className = 'mg-status';
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      if (!active) return;
      const elapsed = (Date.now() - startedAt) / 1000;
      const left = Math.max(0, Math.ceil(durationSec - elapsed));
      timerEl.textContent = `${left}s`;
      chaserT = Math.min(1, elapsed / Math.max(4, durationSec * 0.65));
      draw();
      if (left <= 0) submitAttempt('timeout');
    }, 60);
    draw();
  }

  function handlePointer(ev) {
    if (!active) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
    cursor = { x: nx, y: ny };

    const startDist = Math.hypot(nx - pathPts[0][0], ny - pathPts[0][1]);
    if (!tracing && startDist <= tolerance * 1.15) {
      tracing = true;
      hitSet.add(0);
    }
    if (!tracing) return;

    const d = distanceToPath(cursor);
    samples.push(d);
    trail.push(cursor);
    if (trail.length > 220) trail.shift();

    pathPts.forEach((pt, idx) => {
      if (Math.hypot(nx - pt[0], ny - pt[1]) <= tolerance * 1.15) {
        hitSet.add(idx);
      }
    });

    if (d > tolerance * 1.95) {
      draw();
      submitAttempt('deviation');
      return;
    }

    draw();
    if (hitSet.size >= pathPts.length) {
      submitAttempt('completed');
    }
  }

  canvas.addEventListener('pointermove', handlePointer);
  canvas.addEventListener('pointerdown', handlePointer);

  retryBtn.addEventListener('click', () => startAttempt());
  closeBtn.addEventListener('click', () => {
    active = false;
    if (timerId) { clearInterval(timerId); timerId = null; }
    try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
  });

  function parsePayload(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (_) { return null; }
    }
    return null;
  }

  let lastStartKey = '';
  let lastStartAt = 0;
  let lastResultKey = '';
  let lastResultAt = 0;

  const onStart = (raw) => {
    const data = parsePayload(raw);
    if (!data || typeof data !== 'object') return;
    const nextSessionId = data.sessionId || null;
    const nextAttempt = Number(data.attempt) || 1;
    const startKey = `${nextSessionId || ''}:${nextAttempt}`;
    const now = Date.now();
    if (nextSessionId && startKey === lastStartKey && (active || now - lastStartAt < 500)) {
      return;
    }
    if (active && nextSessionId && session?.sessionId === nextSessionId && nextAttempt === attempt) {
      return;
    }
    lastStartKey = startKey;
    lastStartAt = now;
    lastResultKey = '';
    session = data;
    spellNameEl.textContent = data.spellName || data.spellId || 'Feitiço';
    categoryEl.textContent = data.category || 'Aprendizado Guiado';
    attempt = nextAttempt;
    maxAttempts = Number(data.maxAttempts) || 3;
    durationSec = Number(data.durationSeconds) || 22;
    tolerance = Number(data.toleranceRadius) || 0.085;
    pathPts = Array.isArray(data.path) && data.path.length >= 2 ? data.path : [[0.2, 0.7], [0.5, 0.25], [0.8, 0.7]];
    practiceBadge.classList.toggle('hidden', !data.isPractice);
    startAttempt();
  };

  const onResult = (raw) => {
    const res = parsePayload(raw);
    if (!res || typeof res !== 'object') return;
    const resKey = `${res.sessionId || ''}:${Number(res.attemptsUsed || 0)}:${res.status || ''}:${res.reason || ''}:${Boolean(res.passed)}`;
    const now = Date.now();
    if (res.sessionId && resKey === lastResultKey && now - lastResultAt < 500) {
      return;
    }
    lastResultKey = resKey;
    lastResultAt = now;
    if (res.passed) {
      statusEl.textContent = res.isPractice
        ? `Prática concluída com sucesso (${res.spellId}).`
        : `Feitiço ${res.spellId} aprendido! +${res.xpAwarded || 0} XP concedido.`;
      statusEl.className = 'mg-status is-ok';
      retryBtn.classList.add('hidden');
    } else if (res.status === 'cancelled' || res.reason === 'session_cancelled') {
      statusEl.textContent = 'Sessão cancelada pelo professor.';
      statusEl.className = 'mg-status is-fail';
      retryBtn.classList.add('hidden');
    } else if (res.status === 'expired' || res.reason === 'session_expired') {
      statusEl.textContent = 'Tempo da sessão expirado. Solicite um novo envio ao professor.';
      statusEl.className = 'mg-status is-fail';
      retryBtn.classList.add('hidden');
    } else if (res.attemptsLeft > 0) {
      attempt = Number(res.attemptsUsed || 0) + 1;
      statusEl.textContent = `Traçado incompleto (${res.reason}). Restam ${res.attemptsLeft} tentativa(s).`;
      statusEl.className = 'mg-status is-fail';
      retryBtn.classList.remove('hidden');
    } else {
      statusEl.textContent = 'Tentativas esgotadas para esta sessão. Aguarde nova tentativa do professor.';
      statusEl.className = 'mg-status is-fail';
      retryBtn.classList.add('hidden');
    }
  };

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      active = false;
      if (timerId) { clearInterval(timerId); timerId = null; }
      try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
    }
  });

  if (!window.__viccsClassesMinigameListenersBound) {
    window.__viccsClassesMinigameListenersBound = true;
    window.addEventListener('viccs:classes:minigame:start', (ev) => onStart(ev.detail));
    window.addEventListener('viccs:classes:minigame:result', (ev) => onResult(ev.detail));
    if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
      Web.on('viccs:classes:minigame:start', onStart);
      Web.on('viccs:classes:minigame:result', onResult);
    }
  }
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
  draw();
})();

