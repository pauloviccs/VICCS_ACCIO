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
  let state = { teacher: {}, subjects: [], lessons: [], iconCatalog: [], rooms: [], spellCatalog: [], offerings: [], sessions: [], defaultMaxAttempts: 3 };
  let ceremonyState = { ceremony: null, queue: [], eligibleStudents: [] };
  const ceremonyDraftSelected = new Set();
  let selectedOfferingId = null;
  let selectedLessonId = null;
  let creatingLesson = false;
  let confirmDeleteLessonId = null;
  let selectedSubjectFilter = 'all';
  let editingOfferingId = null;
  const selectedStudents = new Set();
  let selectedSpellId = '';
  let maxAttempts = 3;
  let lastDeliverySummary = null;

  const HOUSE_OPTIONS = [
    ['all', 'Todas'],
    ['gryffindor', 'Grifinória'],
    ['hufflepuff', 'Lufa-Lufa'],
    ['ravenclaw', 'Corvinal'],
    ['slytherin', 'Sonserina'],
  ];

  function createHousePicker(initialHouses) {
    const selected = new Set(Array.isArray(initialHouses) && initialHouses.length ? initialHouses : ['all']);
    const wrap = el('div', 'tch-house-checks');
    const boxes = new Map();
    const syncUi = () => {
      for (const [key, chk] of boxes.entries()) chk.checked = selected.has(key);
    };
    for (const [key, label] of HOUSE_OPTIONS) {
      const lbl = el('label', 'tch-house-check');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = selected.has(key);
      chk.addEventListener('change', () => {
        if (key === 'all') {
          selected.clear();
          selected.add('all');
        } else {
          selected.delete('all');
          if (chk.checked) selected.add(key);
          else selected.delete(key);
          if (!selected.size) selected.add('all');
        }
        syncUi();
      });
      boxes.set(key, chk);
      lbl.append(chk, el('span', '', label));
      wrap.appendChild(lbl);
    }
    return {
      el: wrap,
      getValue: () => [...selected],
    };
  }

  function createIconPicker(initialIcon) {
    let picked = initialIcon ? String(initialIcon) : '';
    const catalog = Array.isArray(state.iconCatalog) ? state.iconCatalog : [];
    const wrap = el('div', 'tch-icon-picker');

    const buttons = [];
    const makeBtn = (url, label) => {
      const btn = el('button', `tch-icon-opt${picked === url ? ' is-active' : ''}`);
      btn.type = 'button';
      btn.title = label;
      if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = label;
        btn.appendChild(img);
      } else {
        btn.appendChild(el('span', 'tch-icon-default-lbl', 'Padrão'));
      }
      btn.addEventListener('click', () => {
        picked = url;
        for (const item of buttons) item.btn.classList.toggle('is-active', item.url === picked);
      });
      buttons.push({ url, btn });
      return btn;
    };

    wrap.appendChild(makeBtn('', 'Usar ícone padrão da matéria'));
    for (const ic of catalog) {
      wrap.appendChild(makeBtn(ic.url, ic.label || ic.url));
    }
    return {
      el: wrap,
      getValue: () => picked || null,
    };
  }

  function toDatetimeLocalValue(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function parsePayload(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (_) { return null; }
    }
    return null;
  }

  function dedupeRoster(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const stu of list) {
      if (!stu) continue;
      const cid = Math.trunc(Number(stu.characterId ?? stu.character_id ?? 0));
      if (!cid || seen.has(cid)) continue;
      seen.add(cid);
      out.push({ ...stu, characterId: cid });
    }
    return out;
  }

  function isActiveSession(s) {
    const st = String(s?.status || '').toLowerCase();
    return st === 'waiting' || st === 'in_progress';
  }

  function dedupeSessions(list) {
    if (!Array.isArray(list)) return [];
    const sorted = list
      .map((row, idx) => ({ row, idx }))
      .filter((item) => item.row)
      .sort((a, b) => {
        const rA = isActiveSession(a.row) ? 0 : 1;
        const rB = isActiveSession(b.row) ? 0 : 1;
        if (rA !== rB) return rA - rB;
        return a.idx - b.idx;
      });
    const seenIds = new Set();
    const seenPairs = new Set();
    const out = [];
    for (const { row: s } of sorted) {
      const sid = String(s.sessionId ?? s.session_id ?? '').trim();
      if (sid) {
        if (seenIds.has(sid)) continue;
        seenIds.add(sid);
      }
      const stuId = Math.trunc(Number(s.studentCharacterId ?? s.student_character_id ?? 0));
      const spKey = String(s.spellId ?? s.spell_id ?? '').trim().toLowerCase();
      if (stuId && spKey) {
        const pair = `${stuId}:${spKey}`;
        if (seenPairs.has(pair)) continue;
        seenPairs.add(pair);
      }
      out.push(s);
    }
    return out;
  }

  function dedupeOfferings(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const o of list) {
      if (!o) continue;
      const oid = Number(o.id);
      if (Number.isFinite(oid) && oid > 0) {
        if (seen.has(oid)) continue;
        seen.add(oid);
      }
      out.push({ ...o, roster: dedupeRoster(o.roster) });
    }
    return out;
  }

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
    if (st === 'cancelled') return 'Cancelada';
    if (st === 'expired') return 'Expirada';
    if (st === 'in_progress') return 'Em andamento';
    return 'Aguardando';
  }

  function selectOffering(nextId) {
    if (selectedOfferingId !== nextId) {
      selectedStudents.clear();
      lastDeliverySummary = null;
      const nextOff = (state.offerings || []).find((o) => o.id === nextId);
      if (nextOff?.spellId) selectedSpellId = nextOff.spellId;
    }
    selectedOfferingId = nextId;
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
        b.addEventListener('click', () => { selectOffering(o.id); selectedLessonId = null; creatingLesson = false; confirmDeleteLessonId = null; render(); });
        listCard.appendChild(b);
      }
    }

    const detail = el('div', 'tch-card');
    const activeLesson = !creatingLesson && selectedLessonId ? getSelectedLesson() : null;
    const off = !creatingLesson && !activeLesson ? getSelectedOffering() : null;
    const wrapField = (lbl, ctrl, full) => {
      const d = el('div', `tch-field${full ? ' full' : ''}`);
      d.append(el('label', '', lbl), ctrl);
      return d;
    };

    if (creatingLesson) {
      detail.append(
        el('div', 'tch-kicker', 'Nova Aula do Programa Oficial'),
        el('div', 'tch-stu-meta', 'Preencha os dados e escolha um ícone HL original. A aula ficará disponível imediatamente no Livro do Aluno.'),
      );
      const createForm = el('form', 'tch-form');
      const subjSel = document.createElement('select');
      for (const s of state.subjects || []) {
        const o = document.createElement('option');
        o.value = s.id;
        o.textContent = s.name;
        if (selectedSubjectFilter !== 'all' && s.id === selectedSubjectFilter) o.selected = true;
        subjSel.appendChild(o);
      }
      const titleInp = document.createElement('input');
      titleInp.type = 'text'; titleInp.maxLength = 140; titleInp.required = true; titleInp.placeholder = 'Ex: Fundamentos de Transfiguração';
      const descInp = document.createElement('textarea');
      descInp.className = 'tch-textarea'; descInp.maxLength = 400; descInp.placeholder = 'Ementa e objetivo da aula...';
      const yearInp = document.createElement('input');
      yearInp.type = 'number'; yearInp.min = '1'; yearInp.max = '7'; yearInp.value = '1';
      const numInp = document.createElement('input');
      numInp.type = 'number'; numInp.min = '1'; numInp.max = '30'; numInp.value = '4';
      const spellSel = document.createElement('select');
      const optNone = document.createElement('option'); optNone.value = ''; optNone.textContent = 'Nenhum feitiço';
      spellSel.appendChild(optNone);
      for (const sp of state.spellCatalog || []) {
        const o = document.createElement('option');
        o.value = sp.id;
        o.textContent = `${sp.name} (${sp.category})`;
        spellSel.appendChild(o);
      }
      const iconPicker = createIconPicker('');

      createForm.append(
        wrapField('Matéria', subjSel, true),
        wrapField('Título da Aula', titleInp, true),
        wrapField('Descrição / Conteúdo', descInp, true),
        wrapField('Ano Letivo', yearInp),
        wrapField('Nº da Lição', numInp),
        wrapField('Feitiço Ensinado', spellSel, true),
        wrapField('Ícone HL da Aula', iconPicker.el, true),
      );
      const actBar = el('div', 'tch-form-actions tch-field full');
      const saveBtn = el('button', 'btn-primary tch-btn', 'Criar Aula no Programa');
      saveBtn.type = 'submit';
      const cancelBtn = el('button', 'btn-secondary tch-btn', 'Cancelar');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', () => { creatingLesson = false; render(); });
      actBar.append(saveBtn, cancelBtn);
      createForm.appendChild(actBar);
      createForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        emitAction('viccs:classes:createLesson', {
          subjectId: subjSel.value,
          academicYear: Number(yearInp.value) || 1,
          lessonNumber: Number(numInp.value) || 1,
          title: titleInp.value.trim(),
          description: descInp.value.trim(),
          spellId: spellSel.value || null,
          icon: iconPicker.getValue(),
        });
        creatingLesson = false;
      });
      detail.appendChild(createForm);
    } else if (activeLesson) {
      const headRow = el('div', 'tch-offer-row');
      const currentIcon = activeLesson.displayIcon || activeLesson.icon || activeLesson.subjectIcon;
      if (currentIcon) {
        const img = document.createElement('img');
        img.className = 'tch-lesson-icon';
        img.src = currentIcon;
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
      const subjSel = document.createElement('select');
      for (const s of state.subjects || []) {
        const o = document.createElement('option');
        o.value = s.id;
        o.textContent = s.name;
        if (s.id === activeLesson.subjectId) o.selected = true;
        subjSel.appendChild(o);
      }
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
      const iconPicker = createIconPicker(activeLesson.icon || '');

      editForm.append(
        wrapField('Matéria', subjSel, true),
        wrapField('Título da Aula', titleInp, true),
        wrapField('Descrição / Conteúdo', descInp, true),
        wrapField('Ano Letivo', yearInp),
        wrapField('Nº da Lição', numInp),
        wrapField('Feitiço Ensinado', spellSel, true),
        wrapField('Ícone HL da Aula', iconPicker.el, true),
      );
      const actBar = el('div', 'tch-form-actions tch-field full');
      const saveBtn = el('button', 'btn-primary tch-btn', 'Salvar Aula do Programa');
      saveBtn.type = 'submit';
      actBar.appendChild(saveBtn);
      if (confirmDeleteLessonId === activeLesson.id) {
        const confirmBtn = el('button', 'btn-secondary tch-btn tch-danger-btn', 'Confirmar Remoção');
        confirmBtn.type = 'button';
        confirmBtn.addEventListener('click', () => {
          emitAction('viccs:classes:deleteLesson', { lessonId: activeLesson.id });
          confirmDeleteLessonId = null;
          selectedLessonId = null;
        });
        const abortBtn = el('button', 'btn-secondary tch-btn', 'Cancelar');
        abortBtn.type = 'button';
        abortBtn.addEventListener('click', () => { confirmDeleteLessonId = null; render(); });
        actBar.append(confirmBtn, abortBtn);
      } else {
        const delBtn = el('button', 'btn-secondary tch-btn tch-danger-btn', 'Remover Aula');
        delBtn.type = 'button';
        delBtn.addEventListener('click', () => { confirmDeleteLessonId = activeLesson.id; render(); });
        actBar.appendChild(delBtn);
      }
      editForm.appendChild(actBar);
      editForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        emitAction('viccs:classes:updateLesson', {
          lessonId: activeLesson.id,
          subjectId: subjSel.value,
          academicYear: Number(yearInp.value) || 1,
          lessonNumber: Number(numInp.value) || 1,
          title: titleInp.value.trim(),
          description: descInp.value.trim(),
          spellId: spellSel.value || null,
          icon: iconPicker.getValue(),
        });
      });
      detail.appendChild(editForm);
    } else if (!off) {
      detail.appendChild(el('p', 'tch-stu-meta', 'Selecione uma aula marcada acima ou uma aula do programa escolar abaixo para abrir e editar.'));
    } else {
      detail.appendChild(el('div', 'tch-kicker', `Lista da Turma · ${dedupeRoster(off.roster).length} inscrito(s) · ${off.isMine ? 'Minha Aula' : off.teacherName}`));
      const uniqueRoster = dedupeRoster(off.roster);
      if (!uniqueRoster.length) {
        detail.appendChild(el('p', 'tch-stu-meta', 'Nenhum aluno inscrito nesta turma.'));
      } else {
        for (const stu of uniqueRoster) {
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

    // 2) Catálogo completo do Programa Escolar (com criação, edição e remoção soft-delete)
    const catCard = el('div', 'tch-card');
    const allLessons = state.lessons || [];
    const catHead = el('div', 'tch-catalog-header');
    catHead.appendChild(el('div', 'tch-kicker', `Programa Escolar Cadastrado (${allLessons.length} aula(s) · ${(state.subjects || []).length} matéria(s))`));
    const newLessonBtn = el('button', 'btn-primary tch-btn', '+ Nova Aula');
    newLessonBtn.type = 'button';
    newLessonBtn.addEventListener('click', () => {
      creatingLesson = true;
      selectedLessonId = null;
      confirmDeleteLessonId = null;
      render();
    });
    catHead.appendChild(newLessonBtn);
    catCard.appendChild(catHead);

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
      const card = el('button', `tch-lesson-card${!creatingLesson && selectedLessonId === l.id ? ' is-active' : ''}`);
      card.type = 'button';
      const icUrl = l.displayIcon || l.icon || l.subjectIcon;
      if (icUrl) {
        const im = document.createElement('img');
        im.className = 'tch-lesson-icon';
        im.src = icUrl;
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
      card.addEventListener('click', () => { creatingLesson = false; confirmDeleteLessonId = null; selectedLessonId = l.id; render(); });
      grid.appendChild(card);
    }
    catCard.appendChild(grid);
    root.appendChild(catCard);

    return root;
  }

  function renderCalendario() {
    const wrap = el('div', 'tch-grid-2');
    const mine = (state.offerings || []).filter((o) => o.isMine && o.status !== 'cancelled');
    const editing = editingOfferingId ? mine.find((o) => o.id === editingOfferingId) || null : null;

    const listCard = el('div', 'tch-card');
    const listHead = el('div', 'tch-catalog-header');
    listHead.appendChild(el('div', 'tch-kicker', `Minhas Sessões (${mine.length})`));
    const newBtn = el('button', 'btn-secondary tch-btn-sm', '+ Nova Sessão');
    newBtn.type = 'button';
    newBtn.addEventListener('click', () => { editingOfferingId = null; render(); });
    listHead.appendChild(newBtn);
    listCard.appendChild(listHead);

    if (!mine.length) {
      listCard.appendChild(el('p', 'tch-stu-meta', 'Nenhuma sessão criada por você ainda.'));
    } else {
      for (const o of mine) {
        const b = el('button', `tch-offer-btn${editing?.id === o.id ? ' is-active' : ''}`);
        b.type = 'button';
        const housesTxt = (o.allowedHouses || ['all']).includes('all') ? 'Todas as casas' : o.allowedHouses.map((h) => HOUSE_PT[h] || h).join(', ');
        b.append(
          el('strong', '', `${o.subjectName} · ${o.lessonTitle}`),
          el('span', '', `${o.dateLabel} · ${o.timeLabel} · ${o.academicYear}º Ano · ${housesTxt}`),
        );
        b.addEventListener('click', () => { editingOfferingId = o.id; render(); });
        listCard.appendChild(b);
      }
    }

    const card = el('div', 'tch-card');
    card.appendChild(el('div', 'tch-kicker', editing ? `Editar Aula #${editing.id}` : 'Criar Nova Aula'));
    const form = el('form', 'tch-form');

    const subjSel = document.createElement('select');
    for (const s of state.subjects || []) {
      const o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.name;
      if (editing && editing.subjectId === s.id) o.selected = true;
      subjSel.appendChild(o);
    }

    const lesSel = document.createElement('select');
    const populateLessons = (subjectId, selectedId) => {
      const all = state.lessons || [];
      const filtered = all.filter((l) => l.subjectId === subjectId);
      const source = filtered.length ? filtered : all;
      lesSel.replaceChildren();
      for (const l of source) {
        const o = document.createElement('option');
        o.value = l.id;
        o.textContent = `${l.academicYear}ºA · ${l.lessonNumber}. ${l.title}${l.spellId ? ' (' + l.spellId + ')' : ''}`;
        if (selectedId && l.id === selectedId) o.selected = true;
        lesSel.appendChild(o);
      }
    };
    populateLessons(subjSel.value, editing?.lessonId || null);

    const yearSel = document.createElement('select');
    for (let y = 1; y <= 7; y += 1) {
      const o = document.createElement('option');
      o.value = String(y);
      o.textContent = `${y}º Ano`;
      if (editing ? Number(editing.academicYear) === y : y === 1) o.selected = true;
      yearSel.appendChild(o);
    }

    subjSel.addEventListener('change', () => {
      populateLessons(subjSel.value, null);
    });
    lesSel.addEventListener('change', () => {
      const pickedLesson = (state.lessons || []).find((l) => l.id === lesSel.value);
      if (pickedLesson && !editing) yearSel.value = String(pickedLesson.academicYear || 1);
    });

    const housePicker = createHousePicker(editing?.allowedHouses || ['all']);

    const roomSel = document.createElement('select');
    for (const r of state.rooms || []) {
      const o = document.createElement('option');
      o.value = r;
      o.textContent = r;
      if (editing && editing.room === r) o.selected = true;
      roomSel.appendChild(o);
    }
    const dtInput = document.createElement('input');
    dtInput.type = 'datetime-local';
    if (editing?.startsAt) dtInput.value = toDatetimeLocalValue(editing.startsAt);
    const durInput = document.createElement('input');
    durInput.type = 'number'; durInput.min = '15'; durInput.max = '240'; durInput.value = String(editing?.durationMinutes || 60);
    const seatsInput = document.createElement('input');
    seatsInput.type = 'number'; seatsInput.min = '1'; seatsInput.max = '60'; seatsInput.value = String(editing?.maxSeats || 25);
    const matInput = document.createElement('input');
    matInput.type = 'text'; matInput.placeholder = 'Materiais e leituras da aula...'; matInput.value = editing?.materialsText || '';

    const wrapField = (lbl, ctrl, full) => { const d = el('div', `tch-field${full ? ' full' : ''}`); d.append(el('label', '', lbl), ctrl); return d; };
    form.append(
      wrapField('Matéria', subjSel),
      wrapField('Lição', lesSel),
      wrapField('Ano Letivo', yearSel),
      wrapField('Sala', roomSel),
      wrapField('Data e Horário', dtInput),
      wrapField('Duração (min)', durInput),
      wrapField('Vagas', seatsInput),
      wrapField('Casas Permitidas', housePicker.el, true),
      wrapField('Materiais Publicados', matInput, true),
    );
    const submitBtn = el('button', 'btn-primary tch-btn tch-field full', editing ? 'Salvar Alterações da Aula' : 'Publicar Aula');
    submitBtn.type = 'submit';
    form.appendChild(submitBtn);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const payload = {
        subjectId: subjSel.value,
        lessonId: lesSel.value,
        academicYear: Number(yearSel.value) || 1,
        allowedHouses: housePicker.getValue(),
        room: roomSel.value,
        startsAt: dtInput.value || (editing?.startsAt || new Date(Date.now() + 86400000).toISOString()),
        durationMinutes: Number(durInput.value) || 60,
        maxSeats: Number(seatsInput.value) || 25,
        materialsText: matInput.value,
      };
      if (editing) {
        emitAction('viccs:classes:updateOffering', { offeringId: editing.id, ...payload });
      } else {
        emitAction('viccs:classes:createOffering', payload);
      }
    });
    card.appendChild(form);
    wrap.append(listCard, card);
    if (!(state.lessons || []).length) {
      const emptyBox = el('div', 'tch-card');
      emptyBox.append(
        el('div', 'tch-kicker', 'Nenhuma aula ativa no programa'),
        el('p', 'tch-stu-meta', 'Todas as aulas do programa escolar estão arquivadas ou removidas. Você pode restaurar as aulas padrão.'),
      );
      const restoreBtn = el('button', 'btn-primary tch-btn', 'Reativar Aulas Padrão');
      restoreBtn.type = 'button';
      restoreBtn.addEventListener('click', () => emitAction('viccs:classes:lessons:reactivateAll', {}));
      emptyBox.appendChild(restoreBtn);
      const emptyWrap = el('div', 'tch-section-stack');
      emptyWrap.append(emptyBox, wrap);
      return emptyWrap;
    }
    return wrap;
  }

  function renderSessionRow(s, isActive) {
    const row = el('div', 'tch-roster-row');
    const info = el('div', '');
    const reasonSuffix = s.lastReason && s.lastReason !== 'ok' ? ` · ${s.lastReason}` : '';
    info.append(
      el('strong', '', s.studentName),
      el('div', 'tch-stu-meta', `${s.spellId} · Tentativa ${s.attemptsUsed}/${s.maxAttempts}${s.isPractice ? ' · Prática' : ''}${reasonSuffix}`),
    );
    const pill = el('span', `tch-status-pill is-${s.status}`, statusLabelPt(s.status));
    const acts = el('div', 'tch-queue-acts');
    const resendBtn = el('button', 'btn-secondary tch-btn-sm', 'Reenviar');
    resendBtn.type = 'button';
    resendBtn.addEventListener('click', () => emitAction('viccs:classes:minigame:resendSession', { sessionId: s.sessionId }));
    acts.appendChild(resendBtn);
    if (isActive) {
      const cancelBtn = el('button', 'btn-secondary tch-btn-sm', 'Cancelar');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', () => emitAction('viccs:classes:minigame:cancelSession', { sessionId: s.sessionId }));
      acts.appendChild(cancelBtn);
    }
    const delBtn = el('button', 'btn-secondary tch-btn-sm tch-danger-btn', 'Remover');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => emitAction('viccs:classes:minigame:deleteSession', { sessionId: s.sessionId }));
    acts.appendChild(delBtn);
    row.append(info, pill, acts);
    return row;
  }

  function renderEnsinar() {
    const wrap = el('div', 'tch-grid-2');
    const off = getSelectedOffering();
    const left = el('div', 'tch-card');
    left.appendChild(el('div', 'tch-kicker', 'Ensinar Feitiço (Minigame Obrigatório)'));

    if ((state.offerings || []).length > 1) {
      const offSel = document.createElement('select');
      for (const o of state.offerings) {
        const opt = document.createElement('option');
        opt.value = String(o.id);
        opt.textContent = `${o.subjectName} · ${o.lessonTitle} (${o.dateLabel || '—'})`;
        if (off && o.id === off.id) opt.selected = true;
        offSel.appendChild(opt);
      }
      offSel.addEventListener('change', () => {
        selectOffering(Number(offSel.value));
        render();
      });
      const fOff = el('div', 'tch-field'); fOff.append(el('label', '', 'Turma'), offSel);
      left.appendChild(fOff);
    }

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
    const uniqueRoster = dedupeRoster(off?.roster);
    for (const stu of uniqueRoster) {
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
    if (!uniqueRoster.length) left.appendChild(el('p', 'tch-stu-meta', 'Nenhum aluno inscrito na turma selecionada.'));

    const startBtn = el('button', 'btn-primary tch-btn', 'Iniciar Minigame para Selecionados');
    startBtn.type = 'button';
    startBtn.addEventListener('click', () => {
      const allowedIds = new Set(uniqueRoster.map((s) => s.characterId));
      const ids = uniqueRoster.length
        ? [...new Set([...selectedStudents].filter((id) => allowedIds.has(Number(id))))]
        : [...new Set([...selectedStudents].map((id) => Number(id)).filter((id) => id > 0))];
      emitAction('viccs:classes:startLessonMinigame', {
        offeringId: off?.id || null,
        lessonId: off?.lessonId || null,
        spellId: selectedSpellId,
        studentCharacterIds: ids,
        maxAttempts,
      });
    });
    left.appendChild(startBtn);

    if (lastDeliverySummary) {
      const offlineCnt = Array.isArray(lastDeliverySummary.offlineStudentIds) ? lastDeliverySummary.offlineStudentIds.length : 0;
      const failCnt = Array.isArray(lastDeliverySummary.emitFailedStudentIds) ? lastDeliverySummary.emitFailedStudentIds.length : 0;
      const summaryText = `Último envio: ${lastDeliverySummary.deliveredCount}/${lastDeliverySummary.totalRequested} entregue(s)` +
        (offlineCnt > 0 ? ` · ${offlineCnt} offline` : '') +
        (failCnt > 0 ? ` · ${failCnt} falha(s) de envio` : '');
      left.appendChild(el('div', 'tch-stu-meta', summaryText));
    }

    const right = el('div', 'tch-card');
    const rightHead = el('div', 'tch-catalog-header');
    rightHead.appendChild(el('div', 'tch-kicker', 'Progresso em Tempo Real'));
    const clearExpBtn = el('button', 'btn-secondary tch-btn-sm', 'Limpar Expiradas');
    clearExpBtn.type = 'button';
    clearExpBtn.addEventListener('click', () => emitAction('viccs:classes:minigame:clearExpired', {}));
    rightHead.appendChild(clearExpBtn);
    right.appendChild(rightHead);

    const sessions = dedupeSessions(state.sessions || []);
    const activeList = sessions.filter((s) => isActiveSession(s));
    const historyList = sessions.filter((s) => !isActiveSession(s));
    if (!sessions.length) {
      right.appendChild(el('p', 'tch-stu-meta', 'Nenhuma sessão de minigame iniciada ainda.'));
    } else {
      if (activeList.length) {
        const activeHead = el('div', 'tch-badge-row');
        activeHead.appendChild(el('span', 'tch-badge is-curriculum', `Ativas (${activeList.length})`));
        right.appendChild(activeHead);
        for (const s of activeList) right.appendChild(renderSessionRow(s, true));
      }
      if (historyList.length) {
        const histHead = el('div', 'tch-badge-row');
        histHead.appendChild(el('span', 'tch-badge is-other', `Histórico / Expiradas (${historyList.length})`));
        right.appendChild(histHead);
        for (const s of historyList) right.appendChild(renderSessionRow(s, false));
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
      const createBtn = el('button', 'btn-primary tch-btn', 'Montar Fila da Cerimônia');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        emitAction('viccs:classes:ceremony:createDraft', {
          studentCharacterIds: [...ceremonyDraftSelected],
          sendToCommonRoomsOnEnd: false,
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
      const endBtn = el('button', 'btn-secondary tch-btn', 'Encerrar');
      endBtn.type = 'button';
      endBtn.addEventListener('click', () => emitAction('viccs:classes:ceremony:end', { ceremonyId: cur.id, sendToCommonRooms: false }));
      ctrl.append(endBtn);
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

  const onState = (raw) => {
    const data = parsePayload(raw);
    if (!data || typeof data !== 'object') return;
    const prevOfferingId = selectedOfferingId;
    const next = { ...state, ...data };
    if (Array.isArray(data.offerings)) next.offerings = dedupeOfferings(data.offerings);
    if (Array.isArray(data.sessions)) next.sessions = dedupeSessions(data.sessions);
    state = next;
    if (!selectedOfferingId && state.offerings?.[0]) {
      selectedOfferingId = state.offerings[0].id;
    } else if (selectedOfferingId && !(state.offerings || []).some((o) => o.id === selectedOfferingId)) {
      selectedOfferingId = state.offerings?.[0]?.id || null;
    }
    if (prevOfferingId && selectedOfferingId !== prevOfferingId) {
      selectedStudents.clear();
    }
    if (selectedLessonId && !(state.lessons || []).some((l) => l.id === selectedLessonId)) {
      selectedLessonId = null;
      confirmDeleteLessonId = null;
    }
    if (editingOfferingId && !(state.offerings || []).some((o) => o.id === editingOfferingId)) {
      editingOfferingId = null;
    }
    render();
  };
  const onDeliverySummary = (raw) => {
    const data = parsePayload(raw);
    if (!data || typeof data !== 'object') return;
    lastDeliverySummary = data;
    if (activeTab === 'ensinar') render();
  };
  const onSessionUpdated = (raw) => {
    const upd = parsePayload(raw);
    if (!upd || !upd.sessionId) return;
    const list = [...(state.sessions || [])];
    const updStuId = Math.trunc(Number(upd.studentCharacterId ?? upd.student_character_id ?? 0));
    const updSpellKey = String(upd.spellId ?? upd.spell_id ?? '').trim().toLowerCase();
    const idx = list.findIndex((s) => s.sessionId === upd.sessionId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...upd };
    } else {
      const pairIdx = (updStuId && updSpellKey)
        ? list.findIndex((s) =>
            Math.trunc(Number(s.studentCharacterId ?? s.student_character_id ?? 0)) === updStuId &&
            String(s.spellId ?? s.spell_id ?? '').trim().toLowerCase() === updSpellKey
          )
        : -1;
      if (pairIdx >= 0) list[pairIdx] = { ...list[pairIdx], ...upd };
      else list.unshift(upd);
    }
    state.sessions = dedupeSessions(list);
    if (activeTab === 'ensinar') render();
  };

  const onCeremonyState = (raw) => {
    const data = parsePayload(raw);
    if (!data || typeof data !== 'object') return;
    ceremonyState = {
      ceremony: data.ceremony || null,
      queue: dedupeRoster(Array.isArray(data.queue) ? data.queue : []),
      eligibleStudents: dedupeRoster(Array.isArray(data.eligibleStudents) ? data.eligibleStudents : []),
    };
    if (activeTab === 'cerimonia') render();
  };

  if (!window.__viccsClassesTeacherListenersBound) {
    window.__viccsClassesTeacherListenersBound = true;
    window.addEventListener('viccs:classes:teacher:state', (ev) => onState(ev.detail));
    window.addEventListener('viccs:classes:ceremony:state', (ev) => onCeremonyState(ev.detail));
    window.addEventListener('viccs:classes:minigame:sessionUpdated', (ev) => onSessionUpdated(ev.detail));
    window.addEventListener('viccs:classes:minigame:deliverySummary', (ev) => onDeliverySummary(ev.detail));
    if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
      Web.on('viccs:classes:teacher:state', onState);
      Web.on('viccs:classes:ceremony:state', onCeremonyState);
      Web.on('viccs:classes:minigame:sessionUpdated', onSessionUpdated);
      Web.on('viccs:classes:minigame:deliverySummary', onDeliverySummary);
    }
  }
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
  render();
})();

