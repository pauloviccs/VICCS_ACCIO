(function () {
  const sheetEl = document.getElementById('termsSheet');
  const dividerSlot = document.getElementById('termsDivider');
  const eyebrowEl = document.getElementById('termsEyebrow');
  const titleEl = document.getElementById('termsTitle');
  const greetingEl = document.getElementById('termsGreeting');
  const introEl = document.getElementById('termsIntro');
  const clausesEl = document.getElementById('clausesList');
  const acceptBtn = document.getElementById('acceptBtn');
  const declineBtn = document.getElementById('declineBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(sheetEl);
    if (dividerSlot && !dividerSlot.querySelector('.divider')) {
      dividerSlot.appendChild(window.ViccsOrnaments.createDivider(''));
    }
  }

  function send(eventName, payload) {
    try {
      if (typeof callEvent === 'function') {
        callEvent(eventName, JSON.stringify(payload || {}));
      }
    } catch (_) { }
  }

  function render(data) {
    const terms = data?.terms || {};
    if (data?.house && window.ViccsOrnaments?.applyHouseTheme) {
      window.ViccsOrnaments.applyHouseTheme(data.house);
    }
    eyebrowEl.textContent = terms.eyebrow || 'Ministério da Magia & VICCS Accio';
    titleEl.textContent = terms.title || 'Termos de Uso';
    greetingEl.textContent = `Saudações, ${data?.characterName || 'Bruxo(a)'}.`;
    introEl.textContent = terms.intro || '';
    acceptBtn.textContent = terms.acceptLabel || 'Li e Aceito os Termos';
    declineBtn.textContent = terms.declineLabel || 'Recusar por Enquanto';

    clausesEl.innerHTML = '';
    for (const clause of Array.isArray(terms.clauses) ? terms.clauses : []) {
      const li = document.createElement('li');
      li.textContent = String(clause);
      clausesEl.appendChild(li);
    }
  }

  acceptBtn.addEventListener('click', () => {
    send('viccs:quests:terms:submit', { accepted: true });
  });

  declineBtn.addEventListener('click', () => {
    send('viccs:quests:terms:submit', { accepted: false });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      send('viccs:quests:terms:close', {});
    }
  });

  window.addEventListener('viccs:quests:terms:render', (ev) => {
    render(ev?.detail || {});
  });
  send('ready', {});
})();
