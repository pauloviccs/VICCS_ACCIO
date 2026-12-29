'use strict';

(() => {
  const contentEl = document.getElementById('tchContent');
  const metaEl = document.getElementById('tchTeacherMeta');
  const closeBtn = document.getElementById('tchClose');
  const tabBtns = [...document.querySelectorAll('.tch-tab')];

  for (const frame of document.querySelectorAll('[data-frame]')) {
    window.ViccsOrnaments?.injectFrameCorners?.(frame);
  }

  let activeTab = 'turmas';
  let state = { teacher: {}, subjects: [], lessons: [], rooms: [], spellCatalog: [], offerings: [], sessions: [], defaultMaxAttempts: 3 };
  let selectedOfferingId = null;
  const selectedStudents = new Set();
  let selectedSpellId = '';
  let maxAttempts = 3;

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

  function statusLabelPt(st) {
    if (st === 'completed') return 'Concluiu';
    if (st === 'failed') return 'Falhou';
    if (st === 'in_progress') return 'Em andamento';
    return 'Aguardando';
  }

  function getSelectedOffering() {
    const list = state.offerings || [];
    return list.find((o) => o.id === selectedOfferingId) || list[0] || null;
  }

  function renderTurmas() {
    const wrap = el('div', 'tch-grid-2');
    const listCard = el('div', 'tch-card');
    listCard.appendChild(el('div', 'tch-kicker', 'Minhas Aulas Marcadas'));
    if (!state.offerings?.length) {
      listCard.appendChild(el('p', 'tch-stu-meta', 'Nenhuma aula criada ainda. Use a aba Calendário.'));
    } else {
      for (const o of state.offerings) {
        const b = el('button', `tch-offer-btn${getSelectedOffering()?.id === o.id ? ' is-active' : ''}`);
        b.type = 'button';
        b.append(
          el('strong', '', `${o.subjectName} · ${o.lessonTitle}`),
          el('span', '', `${o.dateLabel} · ${o.timeLabel} · ${o.room} · ${o.roster?.length || 0}/${o.maxSeats} alunos`),
        );
        b.addEventListener('click', () => { selectedOfferingId = o.id; render(); });
        listCard.appendChild(b);
      }
    }

    const detail = el('div', 'tch-card');
    const off = getSelectedOffering();
    if (!off) {
      detail.appendChild(el('p', 'tch-stu-meta', 'Selecione uma turma para ver a chamada e lançar pontos.'));
    } else {
      detail.appendChild(el('div', 'tch-kicker', `Lista da Turma · ${off.roster?.length || 0} inscrito(s)`));
      if (!off.roster?.length) {
        detail.appendChild(el('p', 'tch-stu-meta', 'Nenhum aluno inscrito nesta turma.'));
      } else {
        for (const stu of off.roster) {
          const row = el('div', 'tch-roster-row');
          const info = el('div', '');
          info.append(el('strong', '', stu.characterName), el('div', 'tch-stu-meta', `${stu.houseLabel} · ${stu.academicYear}º Ano · Status: ${stu.attendanceStatus}`));
          const pBtn = el('button', 'btn-secondary tch-btn', 'Presente');
          pBtn.type = 'button';
          pBtn.addEventListener('click', () => emitAction('viccs:classes:markAttendance', { offeringId: off.id, studentCharacterId: stu.characterId, status: 'present' }));
          const aBtn = el('button', 'btn-secondary tch-btn', 'Ausente');
          aBtn.type = 'button';
          aBtn.addEventListener('click', () => emitAction('viccs:classes:markAttendance', { offeringId: off.id, studentCharacterId: stu.characterId, status: 'absent' }));
          const cBtn = el('button', 'btn-primary tch-btn', 'Concluir');
          cBtn.type = 'button';
          cBtn.addEventListener('click', () => emitAction('viccs:classes:markAttendance', { offeringId: off.id, studentCharacterId: stu.characterId, status: 'completed' }));
          row.append(info, pBtn, aBtn, cBtn);
          detail.appendChild(row);
        }
      }

      // Pontos de casa com motivo
      detail.appendChild(el('div', 'tch-kicker', 'Conceder / Deduzir Pontos de Casa'));
      const pForm = el('div', 'tch-points-bar');
      const houseSel = document.createElement('select');
      for (const [k, l] of [['gryffindor', 'Grifinória'], ['hufflepuff', 'Lufa-Lufa'], ['ravenclaw', 'Corvinal'], ['slytherin', 'Sonserina']]) {
        const opt = document.createElement('option'); opt.value = k; opt.textContent = l; houseSel.appendChild(opt);
      }
      const amtInput = document.createElement('input'); amtInput.type = 'number'; amtInput.value = '10'; amtInput.min = '-25'; amtInput.max = '25';
      const reasonInput = document.createElement('input'); reasonInput.type = 'text'; reasonInput.placeholder = 'Motivo obrigatório...';
      const sendBtn = el('button', 'btn-primary tch-btn', 'Lançar'); sendBtn.type = 'button';
      sendBtn.addEventListener('click', () => {
        emitAction('viccs:classes:awardPoints', { house: houseSel.value, amount: Number(amtInput.value), reason: reasonInput.value, offeringId: off.id });
        reasonInput.value = '';
      });
      const f1 = el('div', 'tch-field'); f1.append(el('label', '', 'Casa'), houseSel);
      const f2 = el('div', 'tch-field'); f2.append(el('label', '', 'Pontos'), amtInput);
      const f3 = el('div', 'tch-field'); f3.append(el('label', '', 'Motivo'), reasonInput);
      pForm.append(f1, f2, f3, sendBtn);
      detail.appendChild(pForm);
    }

    wrap.append(listCard, detail);
    return wrap;
  }

  function renderCalendario() {
    const card = el('div', 'tch-card');
    card.appendChild(el('div', 'tch-kicker', 'Criar Nova Aula'));
    const form = el('form', 'tch-form');

    const subjSel = document.createElement('select');
    for (const s of state.subjects || []) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; subjSel.appendChild(o); }
    const lesSel = document.createElement('select');
    for (const l of state.lessons || []) { const o = document.createElement('option'); o.value = l.id; o.textContent = `${l.lessonNumber}. ${l.title}${l.spellId ? ' (' + l.spellId + ')' : ''}`; lesSel.appendChild(o); }
    const roomSel = document.createElement('select');
    for (const r of state.rooms || []) { const o = document.createElement('option'); o.value = r; o.textContent = r; roomSel.appendChild(o); }
    const dtInput = document.createElement('input'); dtInput.type = 'datetime-local';
    const durInput = document.createElement('input'); durInput.type = 'number'; durInput.value = '60';
    const seatsInput = document.createElement('input'); seatsInput.type = 'number'; seatsInput.value = '25';
    const matInput = document.createElement('input'); matInput.type = 'text'; matInput.placeholder = 'Materiais e leituras da aula...';

    const wrapField = (lbl, ctrl, full) => { const d = el('div', `tch-field${full ? ' full' : ''}`); d.append(el('label', '', lbl), ctrl); return d; };
    form.append(
      wrapField('Matéria', subjSel),
      wrapField('Lição', lesSel),
      wrapField('Sala', roomSel),
      wrapField('Data e Horário', dtInput),
      wrapField('Duração (min)', durInput),
      wrapField('Vagas', seatsInput),
      wrapField('Materiais Publicados', matInput, true),
    );
    const submitBtn = el('button', 'btn-primary tch-btn', 'Publicar Aula'); submitBtn.type = 'submit';
    form.appendChild(submitBtn);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      emitAction('viccs:classes:createOffering', {
        subjectId: subjSel.value,
        lessonId: lesSel.value,
        room: roomSel.value,
        startsAt: dtInput.value || new Date(Date.now() + 86400000).toISOString(),
        durationMinutes: Number(durInput.value) || 60,
        maxSeats: Number(seatsInput.value) || 25,
        materialsText: matInput.value,
      });
    });
    card.appendChild(form);
    return card;
  }

  function renderEnsinar() {
    const wrap = el('div', 'tch-grid-2');
    const off = getSelectedOffering();
    const left = el('div', 'tch-card');
    left.appendChild(el('div', 'tch-kicker', 'Ensinar Feitiço (Minigame Obrigatório)'));

    const spellSel = document.createElement('select');
    const catalog = state.spellCatalog || [];
    if (!selectedSpellId && off?.spellId) selectedSpellId = off.spellId;
    if (!selectedSpellId && catalog[0]) selectedSpellId = catalog[0].id;
    for (const sp of catalog) {
      const o = document.createElement('option');
      o.value = sp.id;
      o.textContent = `${sp.name} (${sp.category})`;
      if (sp.id === selectedSpellId) o.selected = true;
      spellSel.appendChild(o);
    }
    spellSel.addEventListener('change', () => { selectedSpellId = spellSel.value; });

    const attInput = document.createElement('input');
    attInput.type = 'number'; attInput.min = '1'; attInput.max = '5';
    attInput.value = String(maxAttempts || state.defaultMaxAttempts || 3);
    attInput.addEventListener('change', () => { maxAttempts = Math.max(1, Math.min(5, Number(attInput.value) || 3)); });

    const fSp = el('div', 'tch-field'); fSp.append(el('label', '', 'Feitiço da Lição'), spellSel);
    const fAt = el('div', 'tch-field'); fAt.append(el('label', '', 'Tentativas por Sessão'), attInput);
    left.append(fSp, fAt);

    left.appendChild(el('div', 'tch-kicker', 'Selecionar Alunos da Turma'));
    for (const stu of off?.roster || []) {
      const lbl = el('label', 'tch-stu-check');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = selectedStudents.has(stu.characterId);
      chk.addEventListener('change', () => {
        if (chk.checked) selectedStudents.add(stu.characterId);
        else selectedStudents.delete(stu.characterId);
      });
      lbl.append(chk, el('span', '', `${stu.characterName} (${stu.houseLabel} · ${stu.academicYear}º Ano)`));
      left.appendChild(lbl);
    }
    if (!off?.roster?.length) left.appendChild(el('p', 'tch-stu-meta', 'Nenhum aluno inscrito na turma selecionada.'));

    const startBtn = el('button', 'btn-primary tch-btn', 'Iniciar Minigame para Selecionados');
    startBtn.type = 'button';
    startBtn.addEventListener('click', () => {
      emitAction('viccs:classes:startLessonMinigame', {
        offeringId: off?.id || null,
        lessonId: off?.lessonId || null,
        spellId: selectedSpellId,
        studentCharacterIds: [...selectedStudents],
        maxAttempts,
      });
    });
    left.appendChild(startBtn);

    const right = el('div', 'tch-card');
    right.appendChild(el('div', 'tch-kicker', 'Progresso em Tempo Real'));
    const sessions = state.sessions || [];
    if (!sessions.length) {
      right.appendChild(el('p', 'tch-stu-meta', 'Nenhuma sessão de minigame iniciada ainda.'));
    } else {
      for (const s of sessions) {
        const row = el('div', 'tch-roster-row');
        const info = el('div', '');
        info.append(
          el('strong', '', s.studentName),
          el('div', 'tch-stu-meta', `${s.spellId} · Tentativa ${s.attemptsUsed}/${s.maxAttempts}${s.isPractice ? ' · Prática' : ''}`),
        );
        const pill = el('span', `tch-status-pill is-${s.status}`, statusLabelPt(s.status));
        row.append(info, pill);
        right.appendChild(row);
      }
    }

    wrap.append(left, right);
    return wrap;
  }

  function render() {
    metaEl.textContent = `${state.teacher?.displayName || 'Professor'} · ${(state.teacher?.subjects || []).join(', ') || 'Corpo Docente'}`;
    for (const b of tabBtns) b.classList.toggle('is-active', b.dataset.tab === activeTab);
    if (activeTab === 'turmas') contentEl.replaceChildren(renderTurmas());
    else if (activeTab === 'calendario') contentEl.replaceChildren(renderCalendario());
    else contentEl.replaceChildren(renderEnsinar());
  }

  for (const b of tabBtns) {
    b.addEventListener('click', () => { activeTab = b.dataset.tab; render(); });
  }
  closeBtn.addEventListener('click', () => {
    try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
    }
  });

  const onState = (data) => {
    if (!data || typeof data !== 'object') return;
    state = { ...state, ...data };
    if (!selectedOfferingId && state.offerings?.[0]) selectedOfferingId = state.offerings[0].id;
    render();
  };
  const onSessionUpdated = (upd) => {
    if (!upd || !upd.sessionId) return;
    const list = [...(state.sessions || [])];
    const idx = list.findIndex((s) => s.sessionId === upd.sessionId);
    if (idx >= 0) list[idx] = { ...list[idx], ...upd };
    else list.unshift(upd);
    state.sessions = list;
    if (activeTab === 'ensinar') render();
  };

  window.addEventListener('viccs:classes:teacher:state', (ev) => onState(ev.detail));
  window.addEventListener('viccs:classes:minigame:sessionUpdated', (ev) => onSessionUpdated(ev.detail));
  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:classes:teacher:state', onState);
    Web.on('viccs:classes:minigame:sessionUpdated', onSessionUpdated);
  }
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
  render();
})();

