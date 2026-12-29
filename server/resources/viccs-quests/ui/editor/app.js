'use strict';

(() => {
  const listEl = document.getElementById('qeList');
  const formScrollEl = document.getElementById('qeFormScroll');
  const previewEl = document.getElementById('qePreview');
  const searchEl = document.getElementById('qeSearch');
  const xpPolicyEl = document.getElementById('qeXpPolicy');
  const feedbackEl = document.getElementById('qeFeedback');

  for (const frame of document.querySelectorAll('[data-frame]')) {
    window.ViccsOrnaments?.injectFrameCorners?.(frame);
  }

  let quests = [];
  let builderDialogues = [];
  let xpPolicy = { defaultQuestXp: 80, maxStepXp: 200, maxQuestXp: 500 };
  let draft = null;
  let isEdit = false;
  let confirmDeleteId = null;

  function emitAction(event, payload = {}) {
    try {
      if (typeof callEvent === 'function') {
        callEvent('action', JSON.stringify({ event, payload }));
      }
    } catch (_) {}
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function setFeedback(msg, isErr = false) {
    feedbackEl.textContent = String(msg || '');
    feedbackEl.classList.toggle('is-error', Boolean(isErr));
    feedbackEl.classList.toggle('is-ok', !isErr && Boolean(msg));
  }

  function cloneQuest(q) {
    return JSON.parse(JSON.stringify(q));
  }

  function newEmptyQuest() {
    return {
      questId: '',
      title: 'Nova Missão',
      description: '',
      category: 'side',
      status: 'draft',
      isOnboarding: false,
      marker: { label: '', areaId: 'Overland', x: 0, y: 0, z: 0 },
      steps: [
        {
          id: 'etapa_1',
          order: 1,
          title: 'Primeira Etapa',
          objective: 'Descreva o objetivo visível na tela do jogador.',
          dialogueMode: 'inline',
          dialogueId: '',
          inlineText: '',
          marker: null,
          rewards: [{ type: 'xp', amount: xpPolicy.defaultQuestXp || 80 }],
        },
      ],
      totalRewards: [{ type: 'xp', amount: xpPolicy.defaultQuestXp || 80 }],
    };
  }

  function statusLabel(st) {
    if (st === 'active') return 'Ativa';
    if (st === 'disabled') return 'Desativada';
    if (st === 'archived') return 'Arquivada';
    return 'Rascunho';
  }

  function formatRew(r) {
    if (r.type === 'xp') return `+${r.amount || 0} XP`;
    if (r.type === 'galleons') return `+${r.amount || 0} G`;
    if (r.type === 'item') return `${r.count || 1}x ${r.itemId || 'item'}`;
    if (r.type === 'spell') return `Feitiço: ${r.spellId || ''}`;
    if (r.type === 'housePoints') return `+${r.amount || 0} pts`;
    return '';
  }

  function renderPreview() {
    if (!draft) {
      previewEl.replaceChildren(el('p', 'qe-prev-desc', 'Selecione ou crie uma quest para visualizar a experiência do jogador.'));
      return;
    }
    const items = [];
    items.push(el('div', 'qe-kicker', `${draft.category || 'side'} · ${statusLabel(draft.status)}`));
    items.push(el('h3', 'qe-prev-title', draft.title || 'Sem título'));
    items.push(el('p', 'qe-prev-desc', draft.description || 'Sem descrição ainda.'));

    const objBox = el('div', 'qe-prev-box');
    objBox.append(
      el('div', 'qe-kicker', 'Objetivo Inicial na Tela'),
      el('span', '', draft.steps?.[0]?.objective || 'Nenhuma etapa definida.'),
    );
    if (draft.marker?.label || (draft.marker && (draft.marker.x || draft.marker.y))) {
      objBox.append(el('span', 'qe-item-meta', `Marcador: ${draft.marker.label || draft.marker.areaId} (${draft.marker.x || 0}, ${draft.marker.y || 0})`));
    }
    items.push(objBox);

    const rewBox = el('div', 'qe-prev-box');
    rewBox.append(el('div', 'qe-kicker', 'Recompensas Visíveis Antes da Conclusão'));
    let totalXp = 0;
    const allRews = [];
    for (const s of draft.steps || []) {
      for (const r of s.rewards || []) {
        if (r.type === 'xp') totalXp += Number(r.amount) || 0;
        allRews.push({ who: s.title || 'Etapa', label: formatRew(r) });
      }
    }
    for (const r of draft.totalRewards || []) {
      if (r.type === 'xp') totalXp += Number(r.amount) || 0;
      allRews.push({ who: 'Conclusão', label: formatRew(r) });
    }
    if (!allRews.length) {
      rewBox.append(el('span', 'qe-item-meta', 'Nenhuma recompensa configurada.'));
    } else {
      for (const rw of allRews) {
        const row = el('div', 'qe-prev-rew');
        row.append(el('span', '', rw.who), el('strong', '', rw.label));
        rewBox.appendChild(row);
      }
      const tot = el('div', 'qe-prev-rew');
      tot.append(el('span', '', 'XP Total Estimado'), el('strong', '', `+${totalXp} XP`));
      rewBox.appendChild(tot);
    }
    items.push(rewBox);

    if ((draft.steps || []).length) {
      const stepsBox = el('div', 'qe-prev-box');
      stepsBox.append(el('div', 'qe-kicker', `Roteiro (${draft.steps.length} etapa(s))`));
      draft.steps.forEach((s, i) => {
        stepsBox.append(el('span', '', `${i + 1}. ${s.title}`));
      });
      items.push(stepsBox);
    }
    previewEl.replaceChildren(...items);
  }

  function renderList() {
    const q = String(searchEl.value || '').trim().toLowerCase();
    const filtered = quests.filter((it) => !q || it.title.toLowerCase().includes(q) || it.questId.toLowerCase().includes(q));
    listEl.replaceChildren();
    if (!filtered.length) {
      listEl.appendChild(el('div', 'qe-item-meta', 'Nenhuma quest encontrada.'));
      return;
    }
    for (const it of filtered) {
      const btn = el('button', `qe-item${draft?.questId === it.questId && isEdit ? ' is-active' : ''}`);
      btn.type = 'button';
      btn.appendChild(el('div', 'qe-item-title', it.title));
      const meta = el('div', 'qe-item-meta');
      meta.appendChild(el('span', `qe-tag is-${it.status}`, statusLabel(it.status)));
      if (it.isOnboarding) meta.appendChild(el('span', 'qe-tag', 'Beco Diagonal'));
      meta.appendChild(el('span', '', `${it.steps?.length || 0} etapa(s)`));
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        draft = cloneQuest(it);
        isEdit = true;
        confirmDeleteId = null;
        renderList();
        renderForm();
        renderPreview();
      });
      listEl.appendChild(btn);
    }
  }

  function buildRewardRows(rewards, scope, onChange) {
    const box = el('div', '');
    box.style.display = 'grid';
    box.style.gap = '6px';
    const cap = scope === 'quest' ? xpPolicy.maxQuestXp : xpPolicy.maxStepXp;
    rewards.forEach((rew, idx) => {
      const row = el('div', 'qe-reward-row');
      const sel = document.createElement('select');
      sel.className = 'qe-select';
      for (const [k, l] of [['xp', `XP (máx ${cap})`], ['galleons', 'Galeões'], ['item', 'Item'], ['spell', 'Feitiço'], ['housePoints', 'Pts Casa']]) {
        const o = document.createElement('option'); o.value = k; o.textContent = l;
        if (rew.type === k) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        rew.type = sel.value;
        if (rew.type === 'xp') rew.amount = Math.min(cap, xpPolicy.defaultQuestXp || 80);
        if (rew.type === 'item') { rew.itemId = rew.itemId || 'portkey_hogsmeade'; rew.count = rew.count || 1; }
        onChange();
      });

      const valInp = document.createElement('input');
      valInp.className = 'qe-input';
      if (rew.type === 'item') {
        valInp.type = 'text';
        valInp.placeholder = 'ID do item';
        valInp.value = rew.itemId || '';
        valInp.addEventListener('input', () => { rew.itemId = valInp.value; renderPreview(); });
      } else if (rew.type === 'spell') {
        valInp.type = 'text';
        valInp.placeholder = 'ID do feitiço';
        valInp.value = rew.spellId || '';
        valInp.addEventListener('input', () => { rew.spellId = valInp.value; renderPreview(); });
      } else {
        valInp.type = 'number';
        valInp.min = '1';
        if (rew.type === 'xp') valInp.max = String(cap);
        valInp.value = String(rew.amount || 1);
        valInp.addEventListener('input', () => { rew.amount = Number(valInp.value) || 0; renderPreview(); });
      }

      const qtyInp = document.createElement('input');
      qtyInp.className = 'qe-input';
      qtyInp.type = 'number';
      qtyInp.min = '1';
      qtyInp.value = String(rew.type === 'item' ? (rew.count || 1) : 1);
      qtyInp.disabled = rew.type !== 'item';
      qtyInp.addEventListener('input', () => { rew.count = Math.max(1, Number(qtyInp.value) || 1); renderPreview(); });

      const delBtn = el('button', 'btn-secondary qe-btn-sm', 'Remover');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => { rewards.splice(idx, 1); onChange(); });

      row.append(sel, valInp, qtyInp, delBtn);
      box.appendChild(row);
    });
    const addBtn = el('button', 'btn-secondary qe-btn-sm', '+ Recompensa');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      rewards.push({ type: 'xp', amount: Math.min(cap, xpPolicy.defaultQuestXp || 80) });
      onChange();
    });
    box.appendChild(addBtn);
    return box;
  }

  function renderForm() {
    formScrollEl.replaceChildren();
    if (!draft) {
      formScrollEl.appendChild(el('p', 'qe-item-meta', 'Clique em "+ Nova Quest" ou selecione uma quest à esquerda.'));
      return;
    }

    const baseCard = el('div', 'qe-card');
    baseCard.appendChild(el('div', 'qe-kicker', isEdit ? `Editando: ${draft.questId}` : 'Nova Quest'));

    const g1 = el('div', 'qe-grid-2');
    const fId = el('div', 'qe-field');
    const inpId = document.createElement('input');
    inpId.className = 'qe-input';
    inpId.placeholder = 'ex: misterios_lago_negro';
    inpId.value = draft.questId || '';
    inpId.disabled = isEdit;
    inpId.addEventListener('input', () => { draft.questId = inpId.value; });
    fId.append(el('label', '', 'ID (slug)'), inpId);

    const fTitle = el('div', 'qe-field');
    const inpTitle = document.createElement('input');
    inpTitle.className = 'qe-input';
    inpTitle.value = draft.title || '';
    inpTitle.addEventListener('input', () => { draft.title = inpTitle.value; renderPreview(); });
    fTitle.append(el('label', '', 'Título'), inpTitle);
    g1.append(fId, fTitle);

    const fDesc = el('div', 'qe-field');
    const taDesc = document.createElement('textarea');
    taDesc.className = 'qe-textarea';
    taDesc.value = draft.description || '';
    taDesc.addEventListener('input', () => { draft.description = taDesc.value; renderPreview(); });
    fDesc.append(el('label', '', 'Descrição'), taDesc);

    const g2 = el('div', 'qe-grid-2');
    const fCat = el('div', 'qe-field');
    const selCat = document.createElement('select'); selCat.className = 'qe-select';
    for (const [k, l] of [['onboarding', 'Onboarding'], ['main', 'Principal'], ['side', 'Secundária'], ['event', 'Evento'], ['house', 'Casa'], ['class', 'Aula']]) {
      const o = document.createElement('option'); o.value = k; o.textContent = l;
      if (draft.category === k) o.selected = true;
      selCat.appendChild(o);
    }
    selCat.addEventListener('change', () => { draft.category = selCat.value; renderPreview(); });
    fCat.append(el('label', '', 'Categoria'), selCat);

    const fSt = el('div', 'qe-field');
    const selSt = document.createElement('select'); selSt.className = 'qe-select';
    for (const [k, l] of [['draft', 'Rascunho'], ['active', 'Ativa'], ['disabled', 'Desativada'], ['archived', 'Arquivada']]) {
      const o = document.createElement('option'); o.value = k; o.textContent = l;
      if (draft.status === k) o.selected = true;
      selSt.appendChild(o);
    }
    selSt.addEventListener('change', () => { draft.status = selSt.value; renderPreview(); });
    fSt.append(el('label', '', 'Status'), selSt);
    g2.append(fCat, fSt);

    const fTot = el('div', 'qe-field');
    fTot.append(el('label', '', `Recompensas Finais (XP máx ${xpPolicy.maxQuestXp})`), buildRewardRows(draft.totalRewards || (draft.totalRewards = []), 'quest', () => { renderForm(); renderPreview(); }));

    const acts = el('div', 'qe-row-actions');
    const saveBtn = el('button', 'btn-primary qe-btn', 'Salvar Quest');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      emitAction('viccs:quests:editor:save', { ...draft, isEdit });
    });
    acts.appendChild(saveBtn);

    if (isEdit) {
      const dupBtn = el('button', 'btn-secondary qe-btn', 'Duplicar');
      dupBtn.type = 'button';
      dupBtn.addEventListener('click', () => emitAction('viccs:quests:editor:duplicate', { questId: draft.questId }));
      const togBtn = el('button', 'btn-secondary qe-btn', draft.status === 'active' ? 'Desativar' : 'Ativar');
      togBtn.type = 'button';
      togBtn.addEventListener('click', () => emitAction('viccs:quests:editor:toggle', { questId: draft.questId }));
      const hasProg = Boolean(draft.isOnboarding || Number(draft.progressCount) > 0);
      const delBtn = el('button', 'btn-secondary qe-btn', confirmDeleteId === draft.questId ? 'Confirmar?' : (hasProg ? 'Arquivar' : 'Excluir'));
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        if (confirmDeleteId !== draft.questId) {
          confirmDeleteId = draft.questId;
          setFeedback(hasProg ? 'Clique novamente para arquivar preservando histórico e ledger de XP.' : 'Clique novamente para excluir permanentemente.');
          renderForm();
          return;
        }
        confirmDeleteId = null;
        emitAction('viccs:quests:editor:delete', { questId: draft.questId });
      });
      acts.append(dupBtn, togBtn, delBtn);
    }

    baseCard.append(g1, fDesc, g2, fTot, acts);
    formScrollEl.appendChild(baseCard);

    // Etapas
    const stepsHeader = el('div', 'qe-row-actions');
    stepsHeader.style.alignItems = 'center';
    stepsHeader.style.justifyContent = 'space-between';
    stepsHeader.appendChild(el('div', 'qe-kicker', `Etapas (${(draft.steps || []).length})`));
    const addStepBtn = el('button', 'btn-secondary qe-btn-sm', '+ Adicionar Etapa');
    addStepBtn.type = 'button';
    addStepBtn.addEventListener('click', () => {
      const next = (draft.steps || []).length + 1;
      draft.steps.push({
        id: `etapa_${next}`, order: next, title: `Etapa ${next}`,
        objective: '', dialogueMode: 'inline', dialogueId: '', inlineText: '',
        marker: null, rewards: [{ type: 'xp', amount: Math.min(xpPolicy.maxStepXp, xpPolicy.defaultQuestXp || 80) }],
      });
      renderForm(); renderPreview();
    });
    stepsHeader.appendChild(addStepBtn);
    formScrollEl.appendChild(stepsHeader);

    (draft.steps || []).forEach((st, idx) => {
      const card = el('div', 'qe-card');
      const head = el('div', 'qe-row-actions');
      head.style.justifyContent = 'space-between';
      head.appendChild(el('strong', '', `${idx + 1}. ${st.title}`));
      const mv = el('div', 'qe-row-actions');
      if (idx > 0) {
        const up = el('button', 'btn-secondary qe-btn-sm', 'Subir'); up.type = 'button';
        up.addEventListener('click', () => { [draft.steps[idx - 1], draft.steps[idx]] = [draft.steps[idx], draft.steps[idx - 1]]; renderForm(); renderPreview(); });
        mv.appendChild(up);
      }
      if (idx < draft.steps.length - 1) {
        const dn = el('button', 'btn-secondary qe-btn-sm', 'Descer'); dn.type = 'button';
        dn.addEventListener('click', () => { [draft.steps[idx + 1], draft.steps[idx]] = [draft.steps[idx], draft.steps[idx + 1]]; renderForm(); renderPreview(); });
        mv.appendChild(dn);
      }
      if (draft.steps.length > 1) {
        const rm = el('button', 'btn-secondary qe-btn-sm', 'Remover'); rm.type = 'button';
        rm.addEventListener('click', () => { draft.steps.splice(idx, 1); renderForm(); renderPreview(); });
        mv.appendChild(rm);
      }
      head.appendChild(mv);

      const sg = el('div', 'qe-grid-2');
      const fST = el('div', 'qe-field');
      const iST = document.createElement('input'); iST.className = 'qe-input'; iST.value = st.title || '';
      iST.addEventListener('input', () => { st.title = iST.value; renderPreview(); });
      fST.append(el('label', '', 'Título da Etapa'), iST);

      const fSO = el('div', 'qe-field');
      const iSO = document.createElement('input'); iSO.className = 'qe-input'; iSO.value = st.objective || '';
      iSO.addEventListener('input', () => { st.objective = iSO.value; renderPreview(); });
      fSO.append(el('label', '', 'Objetivo na Tela'), iSO);
      sg.append(fST, fSO);

      const fDlg = el('div', 'qe-field');
      const selMode = document.createElement('select'); selMode.className = 'qe-select';
      for (const [k, l] of [['inline', 'Texto Inline'], ['builder', 'Vincular Diálogo (viccs-builder)']]) {
        const o = document.createElement('option'); o.value = k; o.textContent = l;
        if (st.dialogueMode === k) o.selected = true;
        selMode.appendChild(o);
      }
      selMode.addEventListener('change', () => { st.dialogueMode = selMode.value; renderForm(); });
      fDlg.append(el('label', '', 'Diálogo'), selMode);
      if (st.dialogueMode === 'builder') {
        const selB = document.createElement('select'); selB.className = 'qe-select';
        const none = document.createElement('option'); none.value = ''; none.textContent = 'Selecione um diálogo...';
        selB.appendChild(none);
        for (const bd of builderDialogues) {
          const o = document.createElement('option'); o.value = bd.id; o.textContent = `${bd.label} (${bd.id})`;
          if (st.dialogueId === bd.id) o.selected = true;
          selB.appendChild(o);
        }
        selB.addEventListener('change', () => { st.dialogueId = selB.value; });
        fDlg.appendChild(selB);
      } else {
        const taIn = document.createElement('textarea'); taIn.className = 'qe-textarea'; taIn.value = st.inlineText || '';
        taIn.addEventListener('input', () => { st.inlineText = taIn.value; });
        fDlg.appendChild(taIn);
      }

      const fRew = el('div', 'qe-field');
      fRew.append(el('label', '', `Recompensas da Etapa (XP máx ${xpPolicy.maxStepXp})`), buildRewardRows(st.rewards || (st.rewards = []), 'step', () => { renderForm(); renderPreview(); }));

      card.append(head, sg, fDlg, fRew);
      formScrollEl.appendChild(card);
    });
  }

  document.getElementById('qeBtnNew').addEventListener('click', () => {
    draft = newEmptyQuest();
    isEdit = false;
    confirmDeleteId = null;
    renderList(); renderForm(); renderPreview();
  });
  document.getElementById('qeBtnClose').addEventListener('click', () => {
    try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
  });
  searchEl.addEventListener('input', renderList);
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
    }
  });

  const onState = (data) => {
    if (!data || typeof data !== 'object') return;
    quests = Array.isArray(data.quests) ? data.quests : [];
    builderDialogues = Array.isArray(data.builderDialogues) ? data.builderDialogues : [];
    if (data.xpPolicy) {
      xpPolicy = data.xpPolicy;
      xpPolicyEl.textContent = `Padrão ${xpPolicy.defaultQuestXp} XP · Máx ${xpPolicy.maxStepXp} etapa / ${xpPolicy.maxQuestXp} quest`;
    }
    if (!draft && quests.length) {
      draft = cloneQuest(quests[0]);
      isEdit = true;
    }
    renderList(); renderForm(); renderPreview();
  };
  const onFeedback = (data) => {
    if (!data) return;
    setFeedback(data.message || '', data.ok === false);
    if (data.selectedQuestId) {
      const found = quests.find((q) => q.questId === data.selectedQuestId);
      if (found) { draft = cloneQuest(found); isEdit = true; renderList(); renderForm(); renderPreview(); }
    }
  };

  window.addEventListener('viccs:quests:editor:state', (ev) => onState(ev.detail));
  window.addEventListener('viccs:quests:editor:feedback', (ev) => onFeedback(ev.detail));
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
  renderForm(); renderPreview();
})();

