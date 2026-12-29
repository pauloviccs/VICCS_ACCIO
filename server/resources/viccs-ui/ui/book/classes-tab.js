// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Livro do Aluno (6 Capítulos + 4 Sub-abas de Aulas)
// Arquivo: ui/book/classes-tab.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const CHAPTERS = Object.freeze([
        { id: 'register', label: 'Meu Registro' },
        { id: 'classes', label: 'Aulas' },
        { id: 'studies', label: 'Estudos' },
        { id: 'house', label: 'Minha Casa' },
        { id: 'school', label: 'Escola' },
        { id: 'quidditch', label: 'Quadribol' },
    ]);

    const CLASS_SUBTABS = Object.freeze([
        { id: 'schedule', label: 'Horário' },
        { id: 'offerings', label: 'Aulas Marcadas' },
        { id: 'myClasses', label: 'Minhas Aulas' },
        { id: 'makeup', label: 'Caderno de Reposições' },
    ]);

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function createClassesBookRenderer({ container, send }) {
        let activeChapter = 'classes';
        let activeSubtab = 'myClasses';
        let selectedLesson = null;
        let selectedOfferingId = null;
        let lastData = null;

        function emitServer(eventName, payload) {
            if (typeof send === 'function') {
                send('action', { action: 'classes-forward', event: eventName, payload: payload || {} });
            }
            try {
                if (typeof callEvent === 'function') {
                    callEvent(eventName, JSON.stringify(payload || {}));
                }
            } catch (_) {}
        }

        function renderRegister(data) {
            const reg = data.register || {};
            const wrap = el('div', 'cls-register-grid');

            const left = el('div', 'cls-card cls-register-id');
            const crest = document.createElement('img');
            crest.className = 'cls-crest';
            crest.src = `fw://resources/viccs-ui/ui/assets/emblemas/${String(reg.house || 'gryffindor').toLowerCase()}.png`;
            crest.alt = reg.houseLabel || 'Casa';
            left.append(
                crest,
                el('div', 'cls-eyebrow', `${reg.houseLabel || 'Sem Casa'} · ${reg.academicYearLabel || '1º Ano'}`),
                el('h3', 'cls-title-lg', reg.name || 'Aluno'),
                el('div', 'cls-xp-box'),
            );
            const xpBox = left.lastChild;
            xpBox.append(
                el('div', 'cls-kv-line', `Nível ${reg.level || 1}`),
                el('div', 'cls-kv-sub', `${reg.xpIntoLevel || 0} / ${reg.xpForNextLevel || 100} XP (Total: ${reg.xpTotal || 0})`),
            );
            const bar = el('div', 'cls-progress-track');
            const fill = el('div', 'cls-progress-fill');
            fill.style.width = `${Math.max(0, Math.min(100, Number(reg.xpPct) || 0))}%`;
            bar.appendChild(fill);
            xpBox.appendChild(bar);

            const right = el('div', 'cls-card cls-parchment');
            right.append(el('div', 'cls-eyebrow', 'Registro do Ano em Curso'));
            const kpis = el('div', 'cls-kpi-row');
            const k1 = el('div', 'cls-kpi');
            k1.append(el('strong', 'cls-kpi-num', String(reg.pointsContributed ?? 0)), el('span', 'cls-kpi-label', 'Pontos rendidos à Casa'));
            const k2 = el('div', 'cls-kpi');
            k2.append(el('strong', 'cls-kpi-num', String(reg.lessonsCompleted ?? 0)), el('span', 'cls-kpi-label', 'Aulas concluídas'));
            kpis.append(k1, k2);
            right.append(kpis);

            right.append(el('div', 'cls-section-head', 'Pontos nominais recebidos'));
            const hist = Array.isArray(reg.pointHistory) ? reg.pointHistory : [];
            if (!hist.length) {
                right.append(el('p', 'cls-empty-diegetic', 'Nenhum lançamento nominal registrado neste ano letivo.'));
            } else {
                const list = el('div', 'cls-hist-list');
                for (const h of hist.slice(0, 6)) {
                    const row = el('div', 'cls-hist-row');
                    const sign = Number(h.amount) >= 0 ? `+${h.amount}` : String(h.amount);
                    row.append(
                        el('strong', Number(h.amount) >= 0 ? 'cls-pt-pos' : 'cls-pt-neg', sign),
                        el('span', 'cls-hist-reason', `${h.reason} · ${h.actorName}`),
                        el('span', 'cls-hist-date', h.createdAtLabel || ''),
                    );
                    list.appendChild(row);
                }
                right.append(list);
            }

            right.append(el('div', 'cls-section-head', 'Cargos escolares'));
            if (!Array.isArray(reg.roles) || !reg.roles.length) {
                right.append(el('p', 'cls-empty-diegetic', 'Nenhum cargo escolar ocupado atualmente.'));
            }

            wrap.append(left, right);
            return wrap;
        }

        function renderMyClasses(data) {
            const mc = data.myClasses || { summary: {}, subjects: [] };
            const s = mc.summary || {};
            const wrap = el('div', 'cls-myclasses-layout');

            const summaryCol = el('div', 'cls-card cls-summary-col');
            summaryCol.append(
                el('div', 'cls-eyebrow', 'Livro de Estudos'),
                el('div', 'cls-big-fraction', `${s.completed || 0} de ${s.totalGiven || 0} aulas concluídas`),
                el('div', 'cls-kv-sub', `${s.pct || 0}% do total dado no ano · ${s.totalProgram || 0} no programa`),
            );
            const track = el('div', 'cls-progress-track');
            const fill = el('div', 'cls-progress-fill');
            fill.style.width = `${Math.max(0, Math.min(100, Number(s.pct) || 0))}%`;
            track.appendChild(fill);
            summaryCol.appendChild(track);

            const breakdown = el('div', 'cls-breakdown');
            for (const [val, label, cls] of [
                [s.attended || 0, 'assistidas · presença na chamada', 'is-ok'],
                [s.makeup || 0, 'repostas · no Caderno de Reposições', 'is-gold'],
                [s.missed || 0, 'perdidas · dada e você não foi', 'is-warn'],
                [s.upcoming || 0, 'ainda não dadas · neste ano letivo', 'is-muted'],
            ]) {
                const row = el('div', `cls-break-row ${cls}`);
                row.append(el('strong', '', String(val)), el('span', '', label));
                breakdown.appendChild(row);
            }
            summaryCol.appendChild(breakdown);
            summaryCol.append(el('p', 'cls-note', 'Aulas concluídas não aparecem para inscrição em Aulas Marcadas.'));

            if (selectedLesson) {
                const det = el('div', 'cls-lesson-detail');
                det.append(
                    el('div', 'cls-eyebrow', `${selectedLesson.subjectName || ''} · Lição ${selectedLesson.lessonNumber}`),
                    el('strong', 'cls-det-title', selectedLesson.title),
                    el('p', 'cls-det-desc', selectedLesson.description || 'Conteúdo programático do ano.'),
                );
                if (selectedLesson.spellId) {
                    det.append(el('div', 'cls-spell-pill', `Ensina ${selectedLesson.spellId}`));
                }
                if (selectedLesson.state === 'missed') {
                    const btn = el('button', 'btn-secondary cls-sm-btn', 'Ir ao Caderno de Reposições');
                    btn.type = 'button';
                    btn.addEventListener('click', () => {
                        activeSubtab = 'makeup';
                        render(lastData);
                    });
                    det.appendChild(btn);
                }
                summaryCol.appendChild(det);
            }

            const gridCol = el('div', 'cls-subjects-grid');
            for (const subj of mc.subjects || []) {
                const card = el('div', 'cls-subject-card');
                const head = el('div', 'cls-subject-head');
                const headLeft = el('div', 'cls-subject-title-wrap');
                if (subj.icon) {
                    const ic = document.createElement('img');
                    ic.className = 'cls-subj-icon';
                    ic.src = subj.icon;
                    ic.alt = '';
                    headLeft.appendChild(ic);
                }
                headLeft.appendChild(el('span', 'cls-subject-name', subj.shortName || subj.name));
                head.append(headLeft, el('span', 'cls-subject-count', `${subj.completedCount}/${subj.totalCount}`));
                card.appendChild(head);

                const list = el('div', 'cls-lesson-list');
                for (const l of subj.lessons || []) {
                    const btn = el('button', `cls-lesson-row is-${l.state}`, '');
                    btn.type = 'button';
                    if (selectedLesson?.id === l.id) btn.classList.add('is-selected');
                    const check = el('span', `cls-check is-${l.state}`, l.state === 'completed' || l.state === 'makeup' ? '✓' : '');
                    const copy = el('div', 'cls-lesson-copy');
                    copy.append(el('div', 'cls-lesson-title', `${l.lessonNumber}. ${l.title}`));
                    if (l.spellId) copy.append(el('div', 'cls-lesson-spell', `ensina ${l.spellId}`));
                    let metaText = 'Pendente no programa';
                    if (l.state === 'completed') metaText = `Concluída em ${l.completedDateLabel || '—'}${l.teacherName ? ' · ' + l.teacherName : ''}`;
                    else if (l.state === 'makeup') metaText = `Reposta em ${l.completedDateLabel || '—'}`;
                    else if (l.state === 'missed') metaText = `Perdida em ${l.missedDateLabel || '—'} · Repor no Caderno`;
                    copy.append(el('div', `cls-lesson-meta is-${l.state}`, metaText));
                    btn.append(check, copy);
                    btn.addEventListener('click', () => {
                        selectedLesson = { ...l, subjectName: subj.name };
                        render(lastData);
                    });
                    list.appendChild(btn);
                }
                card.appendChild(list);
                gridCol.appendChild(card);
            }

            wrap.append(summaryCol, gridCol);
            return wrap;
        }

        function renderOfferings(data) {
            const off = data.offerings || { myEnrollments: [], openOfferings: [] };
            const wrap = el('div', 'cls-two-col');

            const left = el('div', 'cls-card');
            left.append(el('div', 'cls-eyebrow', 'Minhas Inscrições'));
            if (!off.myEnrollments?.length) {
                left.append(el('p', 'cls-empty-diegetic', 'Você ainda não está inscrito em nenhuma aula próxima.'));
            } else {
                for (const o of off.myEnrollments) {
                    const card = el('div', 'cls-offer-card');
                    const dbox = el('div', 'cls-date-box');
                    dbox.append(el('strong', '', o.dayLabel), el('span', '', o.monthLabel));
                    const body = el('div', 'cls-offer-body');
                    body.append(
                        el('div', 'cls-offer-title', `${o.subjectName} · Lição ${o.lessonNumber}`),
                        el('div', 'cls-offer-meta', `${o.dateLabel} · ${o.timeLabel} (${o.durationMinutes} min) · ${o.room}`),
                        el('div', 'cls-offer-meta', `Prof. ${o.teacherName} · ${o.seatsUsed}/${o.maxSeats} vagas`),
                    );
                    const act = el('button', 'btn-secondary cls-sm-btn', 'Cancelar');
                    act.type = 'button';
                    act.addEventListener('click', () => emitServer('viccs:classes:unenroll', { offeringId: o.id }));
                    card.append(dbox, body, act);
                    left.appendChild(card);
                }
            }

            const right = el('div', 'cls-card');
            right.append(el('div', 'cls-eyebrow', `Aulas Abertas · Próximas 2 semanas (${off.openOfferings?.length || 0})`));
            if (!off.openOfferings?.length) {
                right.append(el('p', 'cls-empty-diegetic', 'Nenhuma aula aberta para o seu ano nesta janela.'));
            } else {
                for (const o of off.openOfferings) {
                    const card = el('div', 'cls-offer-card');
                    const dbox = el('div', 'cls-date-box');
                    dbox.append(el('strong', '', o.dayLabel), el('span', '', o.monthLabel));
                    const body = el('div', 'cls-offer-body');
                    body.append(
                        el('div', 'cls-offer-title', `${o.subjectName} · ${o.lessonTitle}`),
                        el('div', 'cls-offer-meta', `${o.dateLabel} · ${o.timeLabel} (${o.durationMinutes} min) · ${o.room}`),
                        el('div', 'cls-offer-meta', `Prof. ${o.teacherName} · Casas: ${o.allowedHouses.includes('all') ? 'Todas' : o.allowedHouses.join(', ')} · ${o.seatsUsed}/${o.maxSeats} vagas`),
                    );
                    if (o.spellId) body.append(el('div', 'cls-lesson-spell', `ensina ${o.spellId}`));
                    const act = el('button', o.canEnroll ? 'btn-primary cls-sm-btn' : 'btn-secondary cls-sm-btn', o.canEnroll ? 'Inscrever-se' : o.badge);
                    act.type = 'button';
                    act.disabled = !o.canEnroll;
                    if (o.canEnroll) {
                        act.addEventListener('click', () => emitServer('viccs:classes:enroll', { offeringId: o.id }));
                    }
                    card.append(dbox, body, act);
                    right.appendChild(card);
                }
            }

            wrap.append(left, right);
            return wrap;
        }

        function renderSchedule(data) {
            const list = Array.isArray(data.schedule) ? data.schedule : [];
            const wrap = el('div', 'cls-two-col');
            const left = el('div', 'cls-card');
            left.append(el('div', 'cls-eyebrow', `Horário Semanal · ${data.season?.timezoneLabel || 'Brasília (UTC-3)'}`));
            if (!list.length) {
                left.append(el('p', 'cls-empty-diegetic', 'Nenhuma aula registrada no horário desta semana.'));
            } else {
                for (const o of list) {
                    const row = el('button', `cls-sched-row${o.inProgress ? ' is-live' : ''}${selectedOfferingId === o.id ? ' is-selected' : ''}`);
                    row.type = 'button';
                    row.append(
                        el('span', 'cls-sched-time', `${o.dateLabel} · ${o.timeLabel}`),
                        el('strong', 'cls-sched-name', `${o.subjectName} — ${o.lessonTitle}`),
                        el('span', 'cls-badge', o.badge),
                    );
                    row.addEventListener('click', () => { selectedOfferingId = o.id; render(lastData); });
                    left.appendChild(row);
                }
            }

            const right = el('div', 'cls-card cls-parchment');
            right.append(el('div', 'cls-eyebrow', 'Detalhe da Aula'));
            const sel = list.find((o) => o.id === selectedOfferingId) || list.find((o) => o.inProgress) || list[0] || null;
            if (!sel) {
                right.append(el('p', 'cls-empty-diegetic', 'Selecione uma aula para ver sala, professor e materiais publicados.'));
            } else {
                right.append(
                    el('h3', 'cls-title-md', `${sel.subjectName} · Lição ${sel.lessonNumber}`),
                    el('p', 'cls-det-desc', sel.lessonTitle),
                    el('div', 'cls-kv-line', `${sel.dateLabel} · ${sel.timeLabel} (${sel.durationMinutes} min)`),
                    el('div', 'cls-kv-sub', `Sala: ${sel.room} · Professor(a): ${sel.teacherName}`),
                    el('div', 'cls-section-head', 'Materiais publicados'),
                    el('p', 'cls-empty-diegetic', sel.materialsText || 'Nenhum material adicional publicado pelo professor.'),
                );
            }
            wrap.append(left, right);
            return wrap;
        }

        function renderMakeup(data) {
            const mk = data.makeup || {};
            const wrap = el('div', 'cls-two-col');
            const left = el('div', 'cls-card cls-summary-col');
            left.append(
                el('div', 'cls-eyebrow', 'Caderno de Reposições'),
                el('div', 'cls-big-fraction', `${mk.pagesRemaining ?? 6} páginas restantes`),
                el('div', 'cls-kv-sub', `${mk.pagesUsed || 0} usadas de ${mk.pagesTotal ?? 6} na Temporada 1`),
                el('div', 'cls-kv-sub', `Limite semanal por matéria: ${mk.weeklyLimitPerSubject || 1}`),
                el('div', 'cls-kv-sub', mk.tutorAvailable ? `Tutor disponível: ${mk.tutorLabel}` : 'Sem tutor de reposições presente.'),
                el('p', 'cls-note', 'Cada página repõe uma aula perdida. Reposições não concedem pontos de casa.'),
            );
            const right = el('div', 'cls-card');
            right.append(el('div', 'cls-eyebrow', 'Aulas Perdidas'));
            if (!mk.missedLessons?.length) {
                right.append(el('p', 'cls-empty-diegetic', 'Você não possui aulas perdidas pendentes de reposição.'));
            } else {
                for (const m of mk.missedLessons) {
                    const card = el('div', 'cls-offer-card');
                    const body = el('div', 'cls-offer-body');
                    body.append(
                        el('div', 'cls-offer-title', `${m.subjectName} · Lição ${m.lessonNumber}: ${m.title}`),
                        el('div', 'cls-offer-meta', `Perdida em ${m.missedDateLabel} · Restantes na semana: ${m.weeklyRemaining}`),
                    );
                    const btn = el('button', m.canMakeup ? 'btn-primary cls-sm-btn' : 'btn-secondary cls-sm-btn', 'Repor (1 pág.)');
                    btn.type = 'button';
                    btn.disabled = !m.canMakeup;
                    if (m.canMakeup) {
                        btn.addEventListener('click', () => emitServer('viccs:classes:requestMakeup', { lessonId: m.lessonId }));
                    }
                    card.append(body, btn);
                    right.appendChild(card);
                }
            }
            if (mk.history?.length) {
                right.append(el('div', 'cls-section-head', 'Reposições realizadas'));
                for (const h of mk.history) {
                    right.append(el('div', 'cls-kv-sub', `${h.dateLabel} · ${h.subjectName} — ${h.lessonTitle}`));
                }
            }
            wrap.append(left, right);
            return wrap;
        }

        function renderHouse(data) {
            const box = el('div', 'cls-card cls-parchment');
            box.append(el('div', 'cls-eyebrow', 'Taça das Casas · Pontuação Atual'));
            const standings = data.house?.standings || [];
            if (!standings.length) {
                box.append(el('p', 'cls-empty-diegetic', 'Classificação das casas indisponível no momento.'));
            } else {
                for (const st of standings) {
                    const row = el('div', 'cls-hist-row');
                    row.append(el('strong', '', st.houseLabel), el('span', 'cls-hist-date', `${st.points} pts`));
                    box.appendChild(row);
                }
            }
            box.append(el('p', 'cls-note', 'Mural da sala comunal e eleições serão liberados em próxima etapa.'));
            return box;
        }

        function renderSchool(data) {
            const box = el('div', 'cls-card');
            box.append(el('div', 'cls-eyebrow', 'Corpo Docente Cadastrado'));
            const teachers = data.school?.teachers || [];
            if (!teachers.length) {
                box.append(el('p', 'cls-empty-diegetic', 'Nenhum professor cadastrado no momento.'));
            } else {
                for (const t of teachers) {
                    const row = el('div', 'cls-offer-card');
                    const body = el('div', 'cls-offer-body');
                    body.append(
                        el('div', 'cls-offer-title', t.name),
                        el('div', 'cls-offer-meta', `${(t.subjects || []).join(', ') || 'Matérias a definir'}${t.officeRoom ? ' · ' + t.officeRoom : ''}`),
                        el('div', 'cls-offer-meta', t.bio || 'Sem descrição registrada.'),
                    );
                    row.appendChild(body);
                    box.appendChild(row);
                }
            }
            box.append(el('p', 'cls-note', 'Avisos oficiais e diretório de alunos entram em próxima etapa.'));
            return box;
        }

        function renderSimpleEmpty(title, text) {
            const box = el('div', 'cls-card');
            box.append(el('div', 'cls-eyebrow', title), el('p', 'cls-empty-diegetic', text));
            return box;
        }

        function render(data) {
            if (!container || !data) return;
            lastData = data;
            const rootWrap = el('div', 'cls-book-root');

            const chapBar = el('div', 'cls-chapter-bar');
            for (const ch of CHAPTERS) {
                const btn = el('button', `cls-chap-btn${activeChapter === ch.id ? ' is-active' : ''}`, ch.label);
                btn.type = 'button';
                btn.addEventListener('click', () => { activeChapter = ch.id; render(lastData); });
                chapBar.appendChild(btn);
            }
            rootWrap.appendChild(chapBar);

            if (activeChapter === 'classes') {
                const subBar = el('div', 'cls-subtab-bar');
                for (const st of CLASS_SUBTABS) {
                    const btn = el('button', `cls-subtab-btn${activeSubtab === st.id ? ' is-active' : ''}`, st.label);
                    btn.type = 'button';
                    btn.addEventListener('click', () => { activeSubtab = st.id; render(lastData); });
                    subBar.appendChild(btn);
                }
                rootWrap.appendChild(subBar);
                if (activeSubtab === 'myClasses') rootWrap.appendChild(renderMyClasses(data));
                else if (activeSubtab === 'offerings') rootWrap.appendChild(renderOfferings(data));
                else if (activeSubtab === 'schedule') rootWrap.appendChild(renderSchedule(data));
                else rootWrap.appendChild(renderMakeup(data));
            } else if (activeChapter === 'register') {
                rootWrap.appendChild(renderRegister(data));
            } else if (activeChapter === 'house') {
                rootWrap.appendChild(renderHouse(data));
            } else if (activeChapter === 'school') {
                rootWrap.appendChild(renderSchool(data));
            } else if (activeChapter === 'studies') {
                rootWrap.appendChild(renderSimpleEmpty('Estudos', data.studies?.reason || 'Quizzes e provas escritas entram na próxima etapa.'));
            } else {
                rootWrap.appendChild(renderSimpleEmpty('Quadribol', data.quidditch?.reason || 'Temporada de Quadribol ainda não iniciada.'));
            }

            container.replaceChildren(rootWrap);
        }

        return { render, setChapter: (c, s) => { activeChapter = c || activeChapter; if (s) activeSubtab = s; if (lastData) render(lastData); } };
    }

    root.ViccsClassesBook = Object.freeze({ createClassesBookRenderer, CHAPTERS, CLASS_SUBTABS });
})(typeof window !== 'undefined' ? window : globalThis);

