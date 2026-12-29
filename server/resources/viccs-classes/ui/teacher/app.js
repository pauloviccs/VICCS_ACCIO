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
  let ceremonyState = { ceremony: null, queue: [], eligibleStudents: [] };
  const ceremonyDraftSelected = new Set();
  let ceremonyAutoSendRooms = false;
  let selectedOfferingId = null;
  let selectedLessonId = null;
  let selectedSubjectFilter = 'all';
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

  function getSelectedLesson() {
    const list = state.lessons || [];
    return list.find((l) => l.id === selectedLessonId) || list[0] || null;
  }

  function renderTurmas() {
    const root = el('div', 'tch-section-stack');

    // 1) Aulas Marcadas (todas do corpo docente, com selo Minha Aula vs Corpo Docente)
    const wrap = el('div', 'tch-grid-2');
    const listCard = el('div', 'tch-card');
    listCard.appendChild(el('div', 'tch-kicker', `Aulas Marcadas (${(state.offerings || []).length})`));
    if (!state.offerings?.length) {
      listCard.appendChild(el('p', 'tch-stu-meta', 'Nenhuma turma com horário marcado ainda. Abaixo estão todas as aulas do programa escolar cadastradas.'));
    } else {
      for (const o of state.offerings) {
        const b = el('button', `tch-offer-btn${!selectedLessonId && getSelectedOffering()?.id === o.id ? ' is-active' : ''}`);
        b.type = 'button';
        const row = el('div', 'tch-offer-row');
        if (o.subjectIcon) {
          const img = document.createElement('img');
          img.className = 'tch-offer-icon';
          img.src = o.subjectIcon;
          img.alt = '';
          row.appendChild(img);
        }
        const info = el('div', 'tch-lesson-body');
        info.append(
          el('strong', '', `${o.subjectName} · ${o.lessonTitle}`),
          el('span', '', `${o.dateLabel} · ${o.timeLabel} · ${o.room} · ${o.roster?.length || 0}/${o.maxSeats} alunos`),
        );
        const badges = el('div', 'tch-badge-row');
        badges.appendChild(el('span', `tch-badge${o.isMine ? '' : ' is-other'}`, o.isMine ? 'Minha Aula' : `Corpo Docente · ${o.teacherName}`));
        info.appendChild(badges);
        row.appendChild(info);
        b.appendChild(row);
        b.addEventListener('click', () => { selectedOfferingId = o.id; selectedLessonId = null; render(); });
        listCard.appendChild(b);
      }
    }

    const detail = el('div', 'tch-card');
    const activeLesson = selectedLessonId ? getSelectedLesson() : null;
    const off = !activeLesson ? getSelectedOffering() : null;
    if (activeLesson) {
      const headRow = el('div', 'tch-offer-row');
      if (activeLesson.subjectIcon) {
        const img = document.createElement('img');
        img.className = 'tch-lesson-icon';
        img.src = activeLesson.subjectIcon;
        img.alt = '';
        headRow.appendChild(img);
      }
      const headInfo = el('div', 'tch-lesson-body');
      headInfo.append(
        el('div', 'tch-kicker', `Editar Aula do Programa · ${activeLesson.subjectName}`),
        el('div', 'tch-stu-meta', `ID: ${activeLesson.id} · Alterações auditadas e refletidas no Livro do Aluno`),
      );
      headRow.appendChild(headInfo);
      detail.appendChild(headRow);

      const editForm = el('form', 'tch-form');
      const titleInp = document.createElement('input');
      titleInp.type = 'text'; titleInp.maxLength = 140; titleInp.value = activeLesson.title || '';
      const descInp = document.createElement('textarea');
      descInp.className = 'tch-textarea'; descInp.maxLength = 400; descInp.value = activeLesson.description || '';
      const yearInp = document.createElement('input');
      yearInp.type = 'number'; yearInp.min = '1'; yearInp.max = '7'; yearInp.value = String(activeLesson.academicYear || 1);
      const numInp = document.createElement('input');
      numInp.type = 'number'; numInp.min = '1'; numInp.max = '30'; numInp.value = String(activeLesson.lessonNumber || 1);
      const spellSel = document.createElement('select');
      const optNone = document.createElement('option'); optNone.value = ''; optNone.textContent = 'Nenhum feitiço';
      spellSel.appendChild(optNone);
      for (const sp of state.spellCatalog || []) {
        const o = document.createElement('option');
        o.value = sp.id;
        o.textContent = `${sp.name} (${sp.category})`;
        if (String(sp.id).toLowerCase() === String(activeLesson.spellId || '').toLowerCase()) o.selected = true;
        spellSel.appendChild(o);
      }
      const wrapField = (lbl, ctrl, full) => {
        const d = el('div', `tch-field${full ? ' full' : ''}`);
        d.append(el('label', '', lbl), ctrl);
        return d;
      };
      editForm.append(
        wrapField('Título da Aula', titleInp, true),
        wrapField('Descrição / Conteúdo', descInp, true),
        wrapField('Ano Letivo', yearInp),
        wrapField('Nº da Lição', numInp),
        wrapField('Feitiço Ensinado', spellSel, true),
      );
      const saveBtn = el('button', 'btn-primary tch-btn', 'Salvar Aula do Programa');
      saveBtn.type = 'submit';
      editForm.appendChild(saveBtn);
      editForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        emitAction('viccs:classes:updateLesson', {
          lessonId: activeLesson.id,
          subjectId: activeLesson.subjectId,
          academicYear: Number(yearInp.value) || 1,
          lessonNumber: Number(numInp.value) || 1,
          title: titleInp.value.trim(),
          description: descInp.value.trim(),
          spellId: spellSel.value || null,
        });
      });
      detail.appendChild(editForm);
    } else if (!off) {
      detail.appendChild(el('p', 'tch-stu-meta', 'Selecione uma aula marcada acima ou uma aula do programa escolar abaixo para abrir e editar.'));
    } else {
      detail.appendChild(el('div', 'tch-kicker', `Lista da Turma · ${off.roster?.length || 0} inscrito(s) · ${off.isMine ? 'Minha Aula' : off.teacherName}`));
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
    root.appendChild(wrap);

    // 2) Catálogo completo do Programa Escolar (6 matérias / 18 aulas com ícones HL originais)
    const catCard = el('div', 'tch-card');
    const allLessons = state.lessons || [];
    catCard.appendChild(el('div', 'tch-kicker', `Programa Escolar Cadastrado (${allLessons.length} aula(s) · ${(state.subjects || []).length} matéria(s))`));

    const filterRow = el('div', 'tch-filter-row');
    const mkChip = (id, label, icon) => {
      const ch = el('button', `tch-chip${selectedSubjectFilter === id ? ' is-active' : ''}`);
      ch.type = 'button';
      if (icon) {
        const im = document.createElement('img');
        im.src = icon;
        im.alt = '';
        ch.appendChild(im);
      }
      ch.appendChild(document.createTextNode(label));
      ch.addEventListener('click', () => { selectedSubjectFilter = id; render(); });
      return ch;
    };
    filterRow.appendChild(mkChip('all', `Todas (${allLessons.length})`, ''));
    for (const s of state.subjects || []) {
      const cnt = allLessons.filter((l) => l.subjectId === s.id).length;
      filterRow.appendChild(mkChip(s.id, `${s.shortName || s.name} (${cnt})`, s.icon));
    }
    catCard.appendChild(filterRow);

    const grid = el('div', 'tch-catalog-grid');
    const visibleLessons = selectedSubjectFilter === 'all'
      ? allLessons
      : allLessons.filter((l) => l.subjectId === selectedSubjectFilter);
    for (const l of visibleLessons) {
      const card = el('button', `tch-lesson-card${selectedLessonId === l.id ? ' is-active' : ''}`);
      card.type = 'button';
      if (l.subjectIcon) {
        const im = document.createElement('img');
        im.className = 'tch-lesson-icon';
        im.src = l.subjectIcon;
        im.alt = '';
        card.appendChild(im);
      }
      const body = el('div', 'tch-lesson-body');
      body.append(
        el('div', 'tch-lesson-title', `${l.lessonNumber}. ${l.title}`),
        el('div', 'tch-stu-meta', `${l.subjectName || l.subjectId} · ${l.academicYear}º Ano${l.spellId ? ` · ensina ${l.spellId}` : ''}`),
      );
      const bRow = el('div', 'tch-badge-row');
      bRow.appendChild(el('span', 'tch-badge is-curriculum', 'Programa Oficial'));
      bRow.appendChild(el('span', 'tch-badge', 'Editar'));
      body.appendChild(bRow);
      card.appendChild(body);
      card.addEventListener('click', () => { selectedLessonId = l.id; render(); });
      grid.appendChild(card);
    }
    catCard.appendChild(grid);
    root.appendChild(catCard);

    return root;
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

  const HOUSE_PT = { gryffindor: 'Grifinória', hufflepuff: 'Lufa-Lufa', ravenclaw: 'Corvinal', slytherin: 'Sonserina' };

  function ceremonyStatusLabel(st, house) {
    if (st === 'sorted') return house ? `Selecionado · ${HOUSE_PT[house] || house}` : 'Selecionado';
    if (st === 'called') return 'Chamado ao Banquinho';
    if (st === 'seated' || st === 'in_ceremony') return 'Em Cerimônia';
    if (st === 'skipped') return 'Pulado';
    if (st === 'disconnected') return 'Desconectado';
    return 'Aguardando';
  }

  function renderCerimonia() {
    const wrap = el('div', 'tch-grid-2');
    const left = el('div', 'tch-card');
    const hatHead = el('div', 'tch-ceremony-head');
    const hatIcon = document.createElement('img');
    hatIcon.className = 'tch-hat-icon';
    hatIcon.src = 'fw://resources/viccs-sorting/ui/assets/hl/UI_T_LORE_Grandstaircase_SortingHat.png';
    hatIcon.alt = 'Chapéu Seletor';
    const hatMeta = el('div', '');
    hatMeta.append(
      el('div', 'tch-kicker', 'Cerimônia do Chapéu Seletor'),
      el('div', 'tch-stu-meta', 'Apenas alunos novos sem casa podem entrar na fila.'),
    );
    hatHead.append(hatIcon, hatMeta);
    left.appendChild(hatHead);

    const eligible = Array.isArray(ceremonyState.eligibleStudents) ? ceremonyState.eligibleStudents : [];
    const cur = ceremonyState.ceremony;
    if (!cur) {
      if (!eligible.length) {
        left.appendChild(el('p', 'tch-stu-meta', 'Nenhum aluno online sem casa no momento.'));
      } else {
        for (const stu of eligible) {
          const lbl = el('label', 'tch-stu-check tch-roster-row-check');
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = ceremonyDraftSelected.has(stu.characterId);
          chk.addEventListener('change', () => {
            if (chk.checked) ceremonyDraftSelected.add(stu.characterId);
            else ceremonyDraftSelected.delete(stu.characterId);
          });
          lbl.append(chk, el('span', '', `${stu.name} (${stu.academicYear}º Ano)`));
          left.appendChild(lbl);
        }
      }
      const autoLbl = el('label', 'tch-stu-check');
      const autoChk = document.createElement('input');
      autoChk.type = 'checkbox';
      autoChk.checked = ceremonyAutoSendRooms;
      autoChk.addEventListener('change', () => { ceremonyAutoSendRooms = autoChk.checked; });
      autoLbl.append(autoChk, el('span', 'tch-stu-meta', 'Enviar alunos às salas comunais ao encerrar'));
      left.appendChild(autoLbl);

      const createBtn = el('button', 'btn-primary tch-btn', 'Montar Fila da Cerimônia');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        emitAction('viccs:classes:ceremony:createDraft', {
          studentCharacterIds: [...ceremonyDraftSelected],
          sendToCommonRoomsOnEnd: ceremonyAutoSendRooms,
        });
      });
      left.appendChild(createBtn);
    } else {
      const stateLabel = cur.status === 'active' ? 'Em andamento' : (cur.status === 'paused' ? 'Pausada' : 'Pronta para iniciar');
      left.append(
        el('div', 'tch-status-pill is-in_progress', `Cerimônia #${cur.id} · ${stateLabel}`),
        el('div', 'tch-stu-meta', `Conduzida por: ${cur.teacherName || 'Professor'}`),
      );
      const ctrl = el('div', 'tch-ceremony-controls');
      if (cur.status === 'draft' || cur.status === 'paused') {
        const startBtn = el('button', 'btn-primary tch-btn', cur.status === 'draft' ? 'Iniciar Cerimônia' : 'Retomar');
        startBtn.type = 'button';
        startBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:start', { ceremonyId: cur.id }));
        ctrl.appendChild(startBtn);
      } else if (cur.status === 'active') {
        const pauseBtn = el('button', 'btn-secondary tch-btn', 'Pausar');
        pauseBtn.type = 'button';
        pauseBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:pause', { ceremonyId: cur.id }));
        ctrl.appendChild(pauseBtn);
      }
      const sendRoomsBtn = el('button', 'btn-secondary tch-btn', 'Enviar às Casas');
      sendRoomsBtn.type = 'button';
      sendRoomsBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:sendRooms', { ceremonyId: cur.id }));
      const endBtn = el('button', 'btn-secondary tch-btn', 'Encerrar');
      endBtn.type = 'button';
      endBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:end', { ceremonyId: cur.id, sendToCommonRooms: ceremonyAutoSendRooms }));
      ctrl.append(sendRoomsBtn, endBtn);
      left.appendChild(ctrl);
    }

    const refreshBtn = el('button', 'btn-secondary tch-btn', 'Atualizar Fila');
    refreshBtn.type = 'button';
    refreshBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:refresh', {}));
    left.appendChild(refreshBtn);

    const right = el('div', 'tch-card');
    const queue = Array.isArray(ceremonyState.queue) ? ceremonyState.queue : [];
    right.appendChild(el('div', 'tch-kicker', `Fila da Cerimônia · ${queue.length} aluno(s)`));
    if (!queue.length) {
      right.appendChild(el('p', 'tch-stu-meta', 'Nenhuma fila ativa. Selecione alunos sem casa à esquerda para iniciar.'));
    } else {
      queue.forEach((item, idx) => {
        const row = el('div', 'tch-queue-row');
        const info = el('div', '');
        info.append(
          el('strong', '', `${item.position}. ${item.characterName}`),
          el('div', 'tch-stu-meta', `${item.online ? 'Online' : 'Offline'}${item.playerChoice ? ` · Origem: ${item.playerChoice === 'WEBSITE' ? 'Website' : (item.playerChoice === 'MATCHED' ? 'Unânime' : 'Minigame')}` : ''}`),
        );
        const pillCls = item.status === 'sorted' ? 'is-completed' : (item.status === 'called' || item.status === 'in_ceremony' ? 'is-in_progress' : (item.status === 'skipped' || item.status === 'disconnected' ? 'is-failed' : 'is-waiting'));
        const pill = el('span', `tch-status-pill ${pillCls}`, ceremonyStatusLabel(item.status, item.chosenHouse));
        const acts = el('div', 'tch-queue-acts');
        if (cur?.status === 'draft') {
          if (idx > 0) {
            const up = el('button', 'btn-secondary tch-btn-sm', 'Subir');
            up.type = 'button';
            up.addEventListener('click', () => {
              const ids = queue.map((q) => q.characterId);
              [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
              emitAction('viccs:classes:ceremony:reorder', { ceremonyId: cur.id, orderCharacterIds: ids });
            });
            acts.appendChild(up);
          }
          if (idx < queue.length - 1) {
            const dn = el('button', 'btn-secondary tch-btn-sm', 'Descer');
            dn.type = 'button';
            dn.addEventListener('click', () => {
              const ids = queue.map((q) => q.characterId);
              [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
              emitAction('viccs:classes:ceremony:reorder', { ceremonyId: cur.id, orderCharacterIds: ids });
            });
            acts.appendChild(dn);
          }
        } else if (cur?.status === 'active') {
          if (item.status === 'called') {
            const sitBtn = el('button', 'btn-primary tch-btn-sm', 'Iniciar Quiz');
            sitBtn.type = 'button';
            sitBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:forceSit', { characterId: item.characterId }));
            acts.appendChild(sitBtn);
          }
          if (item.status !== 'sorted' && item.status !== 'skipped') {
            const skipBtn = el('button', 'btn-secondary tch-btn-sm', 'Pular');
            skipBtn.type = 'button';
            skipBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:skip', { ceremonyId: cur.id, characterId: item.characterId }));
            acts.appendChild(skipBtn);
          }
        }
        row.append(info, pill, acts);
        right.appendChild(row);
      });
    }

    wrap.append(left, right);
    return wrap;
  }

  function render() {
    metaEl.textContent = `${state.teacher?.displayName || 'Professor'} · ${(state.teacher?.subjects || []).join(', ') || 'Corpo Docente'}`;
    for (const b of tabBtns) b.classList.toggle('is-active', b.dataset.tab === activeTab);
    if (activeTab === 'turmas') contentEl.replaceChildren(renderTurmas());
    else if (activeTab === 'calendario') contentEl.replaceChildren(renderCalendario());
    else if (activeTab === 'cerimonia') contentEl.replaceChildren(renderCerimonia());
    else contentEl.replaceChildren(renderEnsinar());
  }

  for (const b of tabBtns) {
    b.addEventListener('click', () => {
      activeTab = b.dataset.tab;
      if (activeTab === 'cerimonia') emitAction('viccs:classes:ceremony:refresh', {});
      render();
    });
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

  const onCeremonyState = (data) => {
    if (!data || typeof data !== 'object') return;
    ceremonyState = {
      ceremony: data.ceremony || null,
      queue: Array.isArray(data.queue) ? data.queue : [],
      eligibleStudents: Array.isArray(data.eligibleStudents) ? data.eligibleStudents : [],
    };
    if (activeTab === 'cerimonia') render();
  };

  window.addEventListener('viccs:classes:teacher:state', (ev) => onState(ev.detail));
  window.addEventListener('viccs:classes:ceremony:state', (ev) => onCeremonyState(ev.detail));
  window.addEventListener('viccs:classes:minigame:sessionUpdated', (ev) => onSessionUpdated(ev.detail));
  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:classes:teacher:state', onState);
    Web.on('viccs:classes:ceremony:state', onCeremonyState);
    Web.on('viccs:classes:minigame:sessionUpdated', onSessionUpdated);
  }
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
  render();
})();

