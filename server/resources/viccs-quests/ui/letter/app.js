(function () {
  const sheetEl = document.getElementById('letterSheet');
  const dividerSlot = document.getElementById('letterDivider');
  const bodyEl = document.getElementById('letterBody');
  const listEl = document.getElementById('materialsList');
  const rewardEl = document.getElementById('rewardText');
  const confirmBtn = document.getElementById('confirmBtn');
  const closeBtn = document.getElementById('closeBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(sheetEl);
    if (dividerSlot && !dividerSlot.querySelector('.divider')) {
      dividerSlot.appendChild(window.ViccsOrnaments.createDivider(''));
    }
  }

  function send(eventName, payload) {
    try {
      if (typeof callEvent === 'function') callEvent(eventName, JSON.stringify(payload || {}));
    } catch (_) { }
  }

  function render(data) {
    if (data?.house && window.ViccsOrnaments?.applyHouseTheme) {
      window.ViccsOrnaments.applyHouseTheme(data.house);
    }
    const name = data?.characterName || 'Estudante';
    const reward = Number(data?.rewardGalleons || 500);
    bodyEl.textContent = `Prezado(a) ${name}, você se encontra no Beco Diagonal em Londres. Antes de partir rumo a Hogsmeade e ao Grande Salão, adquira os 4 materiais escolares regulamentares abaixo e depois compareça ao balcão de Gringotts.`;

    listEl.innerHTML = '';
    for (const mat of Array.isArray(data?.materials) ? data.materials : []) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.textContent = `◆ ${mat.label}`;
      const right = document.createElement('strong');
      right.textContent = `${mat.buyPrice || 0} Galeões`;
      li.appendChild(left);
      li.appendChild(right);
      listEl.appendChild(li);
    }

    if (data?.q1Done) {
      rewardEl.textContent = 'Leitura já confirmada anteriormente. Bolsa inicial de Galeões creditada.';
      confirmBtn.style.display = 'none';
    } else {
      const rewardXp = Number(data?.rewardXp || 0);
      const xpSuffix = rewardXp > 0 ? ` e +${rewardXp} XP` : '';
      rewardEl.textContent = `Ao confirmar a leitura desta carta, você receberá +${reward} Galeões${xpSuffix} para comprar seus materiais no Beco Diagonal.`;
      confirmBtn.style.display = '';
    }
  }

  confirmBtn.addEventListener('click', () => send('viccs:quests:letter:confirm', {}));
  closeBtn.addEventListener('click', () => send('viccs:quests:letter:close', {}));

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      send('viccs:quests:letter:close', {});
    }
  });

  window.addEventListener('viccs:quests:letter:render', (ev) => render(ev?.detail || {}));
  send('ready', {});
})();
