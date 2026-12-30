(function () {
  const cardEl = document.getElementById('vaultCard');
  const dividerSlot = document.getElementById('vaultDivider');
  const descEl = document.getElementById('statusDesc');
  const claimBtn = document.getElementById('claimBtn');
  const portkeyBtn = document.getElementById('portkeyBtn');
  const closeBtn = document.getElementById('closeBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(cardEl);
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
    const reward = Number(data?.rewardGalleons || 1000);
    const rewardXp = Number(data?.rewardXp || 0);
    const xpSuffix = rewardXp > 0 ? ` e +${rewardXp} XP` : '';
    if (data?.alreadyClaimed) {
      descEl.textContent = 'Sua Bolsa de Estudante já foi entregue por Gringotts. Caso esteja pronto(a), ative sua Chave de Portal para a Estação de Trem de Hogsmeade.';
      claimBtn.classList.add('hidden');
      portkeyBtn.classList.toggle('hidden', !data?.hasPortkey);
    } else {
      descEl.textContent = `O duende conferiu seus 4 materiais escolares. Retire agora sua Bolsa de Estudante (+${reward} Galeões${xpSuffix}) e a Chave de Portal oficial para a Estação de Trem de Hogsmeade.`;
      claimBtn.classList.remove('hidden');
      portkeyBtn.classList.add('hidden');
    }
  }

  claimBtn.addEventListener('click', () => send('viccs:quests:gringotts:claim', {}));
  portkeyBtn.addEventListener('click', () => send('viccs:quests:gringotts:portkey', {}));
  closeBtn.addEventListener('click', () => send('viccs:quests:gringotts:close', {}));

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      send('viccs:quests:gringotts:close', {});
    }
  });

  window.addEventListener('viccs:quests:gringotts:render', (ev) => render(ev?.detail || {}));
  send('ready', {});
})();
