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

    const PROVIDER_ID = 'viccs-classes:classes';

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function stateBadgeLabel(state) {
        if (state === 'completed') return 'Concluída';
        if (state === 'makeup') return 'Reposta';
        if (state === 'missed') return 'Perdida';
        return 'Pendente';
    }

    function safeScrollIntoView(node) {
        try {
            if (node && typeof node.scrollIntoView === 'function') {
                const reduced = typeof window !== 'undefined'
                    && typeof window.matchMedia === 'function'
                    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
            }
        } catch (_) {}
    }

    function createClassesBookRenderer({ container, send }) {
        let activeChapter = 'classes';
        let activeSubtab = 'myClasses';
        let selectedLesson = null;
        let selectedOfferingId = null;
        let highlightOfferingId = null;
        let lastData = null;

        function emitProviderAction(actionId, payload) {
            if (typeof send !== 'function') return;
            send('action', {
                action: 'provider-action',
                providerId: PROVIDER_ID,
                actionId: String(actionId || ''),
                payload: payload || {},
            });
        }

        function resolveCrestUrl(house) {
            if (root.ViccsOrnaments && typeof root.ViccsOrnaments.getHouseEmblemUrl === 'function') {
                return root.ViccsOrnaments.getHouseEmblemUrl(house);
            }
            const normalized = String(house || '').trim().toLowerCase();
            if (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(normalized)) {
                return `fw://resources/viccs-ui/ui/assets/emblemas/${normalized}.png`;
            }
            return 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png';
        }

        function resolveJourney(data) {
            const j = data?.journey || data?.studentJourney || null;
            if (!j || typeof j !== 'object' || j.available === false) return null;
            return j;
        }

        function renderJourneyPanel(journey, { compact = false } = {}) {
            if (!journey) return null;
            const box = el('div', `cls-journey-panel${compact ? ' is-compact' : ''}`);

            const head = el('div', 'cls-journey-head');
            const char = journey.character || {};
            const st = journey.houseStanding || {};
            head.append(
                el('div', 'cls-eyebrow', compact ? 'Resumo da Jornada' : 'Jornada Completa do Aluno'),
                el(
                    'div',
                    'cls-journey-sub',
                    [
                        char.houseLabel || 'Sem Casa',
                        st.rank ? `${st.rank}º lugar (${st.points ?? 0} pts)` : null,
                        char.wandSummary ? `Varinha: ${char.wandSummary}` : null,
                    ].filter(Boolean).join(' · '),
                ),
            );
            box.appendChild(head);

            const prog = journey.progression || {};
            const cls = journey.classes || {};
            const sp = journey.spells || {};
            const col = journey.collectibles || {};
            const tal = journey.talents || {};
            const q = journey.quest || {};

            const grid = el('div', 'cls-journey-grid');
            const metrics = [
                {
                    label: 'Nível & XP',
                    value: `Nv ${prog.level || 1}`,
                    meta: `${prog.xpIntoLevel || 0}/${prog.xpForNextLevel || 100} XP`,
                    pct: prog.xpPct,
                },
                {
                    label: 'Aulas',
                    value: `${cls.completed || 0}/${cls.totalGiven || cls.totalProgram || 0}`,
                    meta: `${cls.pct || 0}% · ${cls.enrolledCount || 0} inscrita(s)`,
                    pct: cls.pct,
                },
                {
                    label: 'Feitiços',
                    value: `${sp.learnedCount || 0}/${sp.totalCatalog || 0}`,
                    meta: `${sp.pct || 0}% aprendidos`,
                    pct: sp.pct,
                },
                {
                    label: 'Colecionáveis',
                    value: `${col.pct || 0}%`,
                    meta: `${col.done || 0}/${col.total || 0} registros`,
                    pct: col.pct,
                },
                {
                    label: 'Talentos',
                    value: `${tal.pointsRemaining || 0} disp.`,
                    meta: `${tal.pointsSpent || 0} gasto(s) de ${tal.pointsEarned || 0}`,
                    pct: tal.pointsEarned > 0 ? Math.round(((tal.pointsSpent || 0) / tal.pointsEarned) * 100) : 0,
                },
            ];

            for (const m of metrics) {
                const card = el('div', 'cls-journey-stat');
                card.append(
                    el('span', 'cls-journey-stat-label', m.label),
                    el('strong', 'cls-journey-stat-val', m.value),
                    el('span', 'cls-journey-stat-meta', m.meta),
                );
                const tr = el('div', 'cls-progress-track cls-journey-track');
                const fl = el('div', 'cls-progress-fill');
                fl.style.width = `${Math.max(0, Math.min(100, Number(m.pct) || 0))}%`;
                tr.appendChild(fl);
                card.appendChild(tr);
                grid.appendChild(card);
            }
            box.appendChild(grid);

            if (!compact) {
                const questLine = el('div', 'cls-journey-quest');
                questLine.append(
                    el('span', 'cls-eyebrow', q.journeyCompleted ? 'Jornada Inicial Concluída' : 'Missão Ativa'),
                    el(
                        'div',
                        'cls-kv-line',
                        q.activeTitle || (q.journeyCompleted ? 'Todas as etapas iniciais concluídas.' : 'Nenhuma missão ativa no momento.'),
                    ),
                );
                if (q.activeObjective) questLine.append(el('div', 'cls-kv-sub', q.activeObjective));
                box.appendChild(questLine);

                const steps = Array.isArray(journey.nextSteps) ? journey.nextSteps : [];
                if (steps.length > 0) {
                    const stepsBox = el('div', 'cls-journey-steps');
                    stepsBox.appendChild(el('div', 'cls-section-head', 'Próximos passos sugeridos'));
                    for (const step of steps) {
                        const row = el('div', 'cls-step-row');
                        const copy = el('div', 'cls-step-copy');
                        copy.append(
                            el('strong', 'cls-step-title', step.title),
                            el('span', 'cls-step-detail', step.detail),
                        );
                        row.appendChild(copy);
                        if (step.target === 'offerings' || step.target === 'makeup' || step.target === 'myClasses') {
                            const btn = el('button', 'btn-secondary cls-sm-btn', step.ctaLabel || 'Abrir');
                            btn.type = 'button';
                            btn.addEventListener('click', () => {
                                activeChapter = 'classes';
                                activeSubtab = step.target;
                                render(lastData);
                            });
                            row.appendChild(btn);
                        }
                        stepsBox.appendChild(row);
                    }
                    box.appendChild(stepsBox);
                }
            }

            return box;
        }

        function renderRegister(data) {
            const reg = data.register || {};
            const stack = el('div', 'cls-register-stack');

            const journey = resolveJourney(data);
            const jPanel = renderJourneyPanel(journey, { compact: false });
            if (jPanel) stack.appendChild(jPanel);

            const wrap = el('div', 'cls-register-grid');

            const left = el('div', 'cls-card cls-register-id');
            const crest = document.createElement('img');
            crest.className = 'cls-crest';
            crest.src = resolveCrestUrl(reg.house);
            crest.alt = reg.houseLabel || 'Sem Casa';
            crest.addEventListener('error', () => {
                crest.src = 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png';
            }, { once: true });
            left.append(
                crest,
                el('div', 'cls-eyebrow', `${reg.houseLabel || 'Sem Casa'} · ${reg.academicYearLabel || '1º Ano'}`),
                el('h3', 'cls-title-lg', reg.name || 'Aluno'),
                el('div', 'cls-xp-box'),
            );
            const xpBox = left.lastChild;
            if (reg.profession?.label) {
                xpBox.append(el('div', 'cls-kv-sub cls-prof-tag', `Profissão: ${reg.profession.label}`));
            }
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
            right.appendChild(kpis);

            right.appendChild(el('div', 'cls-section-head', 'Pontos nominais recebidos'));
            const hist = Array.isArray(reg.pointHistory) ? reg.pointHistory : [];
            if (!hist.length) {
                right.appendChild(el('p', 'cls-empty-diegetic', 'Nenhum lançamento nominal registrado neste ano letivo.'));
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
                right.appendChild(list);
            }

            right.appendChild(el('div', 'cls-section-head', 'Cargos escolares'));
            const roles = Array.isArray(reg.roles) ? reg.roles : [];
            if (!roles.length) {
                right.appendChild(el('p', 'cls-empty-diegetic', 'Nenhum cargo escolar ocupado atualmente.'));
            } else {
                const rolesList = el('div', 'cls-hist-list');
                for (const r of roles) {
                    const row = el('div', 'cls-hist-row');
                    const label = typeof r === 'string' ? r : (r.label || r.name || 'Cargo');
                    const detail = typeof r === 'object' && r.detail ? String(r.detail) : '';
                    const kind = typeof r === 'object' && r.kind === 'profession' ? 'Profissão' : 'Escolar';
                    row.append(
                        el('strong', 'cls-pt-pos', kind),
                        el('span', 'cls-hist-reason', detail ? `${label} · ${detail}` : label),
                    );
                    rolesList.appendChild(row);
                }
                right.appendChild(rolesList);
            }

            wrap.append(left, right);
            stack.appendChild(wrap);
            return stack;
        }

        function buildLessonDetailCard(lesson) {
            const det = el('div', 'cls-lesson-detail is-expanded');
            const headRow = el('div', 'cls-det-head');
            if (lesson.icon) {
                const img = document.createElement('img');
                img.className = 'cls-det-icon';
                img.src = lesson.icon;
                img.alt = '';
                headRow.appendChild(img);
            }
            const headCopy = el('div', 'cls-det-head-copy');
            headCopy.append(
                el('div', 'cls-eyebrow', `${lesson.subjectName || ''} · Lição ${lesson.lessonNumber}`),
                el('strong', 'cls-det-title', lesson.title),
            );
            headRow.append(headCopy, el('span', `cls-state-pill is-${lesson.state}`, stateBadgeLabel(lesson.state)));
            det.appendChild(headRow);

            det.append(el('p', 'cls-det-desc', lesson.description || 'Conteúdo programático do ano.'));

            const metaRows = [];
            if (lesson.teacherName) metaRows.push(`Professor(a): ${lesson.teacherName}`);
            if (lesson.state === 'completed' && lesson.completedDateLabel) metaRows.push(`Concluída em ${lesson.completedDateLabel}`);
            if (lesson.state === 'makeup' && lesson.completedDateLabel) metaRows.push(`Reposta em ${lesson.completedDateLabel}`);
            if (lesson.state === 'missed' && lesson.missedDateLabel) metaRows.push(`Perdida em ${lesson.missedDateLabel}`);
            if (metaRows.length > 0) {
                det.append(el('div', 'cls-kv-sub', metaRows.join(' · ')));
            }

            if (lesson.spellId) {
                det.append(el('div', 'cls-spell-pill', `Ensina ${lesson.spellId}`));
            }

            const ctaRow = el('div', 'cls-det-actions');
            if (lesson.state !== 'completed' && lesson.state !== 'makeup' && lesson.nextOfferingId) {
                const btn = el('button', 'btn-primary cls-sm-btn', 'Ir para Aulas Marcadas');
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    highlightOfferingId = lesson.nextOfferingId;
                    activeSubtab = 'offerings';
                    render(lastData);
                    setTimeout(() => {
                        const target = container.querySelector?.(`[data-offering-id="${highlightOfferingId}"]`);
                        safeScrollIntoView(target);
                    }, 30);
                });
                ctaRow.appendChild(btn);
            } else if (lesson.state === 'missed') {
                const btn = el('button', 'btn-secondary cls-sm-btn', 'Ir ao Caderno de Reposições');
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    activeSubtab = 'makeup';
                    render(lastData);
                });
                ctaRow.appendChild(btn);
            } else if (lesson.state === 'upcoming') {
                const btn = el('button', 'btn-secondary cls-sm-btn', 'Ver Aulas Marcadas');
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    highlightOfferingId = null;
                    activeSubtab = 'offerings';
                    render(lastData);
                });
                ctaRow.appendChild(btn);
            }

            if (ctaRow.childNodes.length > 0) det.appendChild(ctaRow);
            return det;
        }

        function renderMyClasses(data) {
            const mc = data.myClasses || { summary: {}, subjects: [] };
            const s = mc.summary || {};
            const stack = el('div', 'cls-myclasses-stack');

            const journeyStrip = renderJourneyPanel(resolveJourney(data), { compact: true });
            if (journeyStrip) stack.appendChild(journeyStrip);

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
            summaryCol.appendChild(el('p', 'cls-note', 'Clique em qualquer aula ao lado para ver detalhes, professor e atalho de inscrição.'));

            if (selectedLesson) {
                summaryCol.appendChild(buildLessonDetailCard(selectedLesson));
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
                    const isSelected = selectedLesson?.id === l.id;
                    const btn = el('button', `cls-lesson-row is-${l.state}`, '');
                    btn.type = 'button';
                    btn.setAttribute?.('data-lesson-id', String(l.id));
                    btn.setAttribute?.('aria-expanded', isSelected ? 'true' : 'false');
                    if (isSelected) btn.classList.add('is-selected');
                    const check = el('span', `cls-check is-${l.state}`, l.state === 'completed' || l.state === 'makeup' ? '✓' : '');
                    const copy = el('div', 'cls-lesson-copy');
                    copy.append(el('div', 'cls-lesson-title', `${l.lessonNumber}. ${l.title}`));
                    if (l.spellId) copy.append(el('div', 'cls-lesson-spell', `ensina ${l.spellId}`));
                    let metaText = l.nextOfferingId ? 'Com turma aberta · Clique para ver' : 'Pendente no programa';
                    if (l.state === 'completed') metaText = `Concluída em ${l.completedDateLabel || '—'}${l.teacherName ? ' · ' + l.teacherName : ''}`;
                    else if (l.state === 'makeup') metaText = `Reposta em ${l.completedDateLabel || '—'}`;
                    else if (l.state === 'missed') metaText = `Perdida em ${l.missedDateLabel || '—'} · Repor no Caderno`;
                    copy.append(el('div', `cls-lesson-meta is-${l.state}`, metaText));
                    btn.append(check, copy);
                    btn.addEventListener('click', () => {
                        selectedLesson = { ...l, subjectName: subj.name, icon: l.icon || subj.icon || '' };
                        render(lastData);
                        setTimeout(() => {
                            const detailEl = container.querySelector?.('.cls-lesson-detail');
                            safeScrollIntoView(detailEl);
                        }, 20);
                    });
                    list.appendChild(btn);
                }
                card.appendChild(list);
                gridCol.appendChild(card);
            }

            wrap.append(summaryCol, gridCol);
            stack.appendChild(wrap);
            return stack;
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
                    const card = el('div', `cls-offer-card${highlightOfferingId === o.id ? ' is-highlighted' : ''}`);
                    card.setAttribute?.('data-offering-id', String(o.id));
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
                    act.addEventListener('click', () => emitProviderAction('viccs:classes:unenroll', { offeringId: o.id }));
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
                    const card = el('div', `cls-offer-card${highlightOfferingId === o.id ? ' is-highlighted' : ''}`);
                    card.setAttribute?.('data-offering-id', String(o.id));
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
                        act.addEventListener('click', () => emitProviderAction('viccs:classes:enroll', { offeringId: o.id }));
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
                        btn.addEventListener('click', () => emitProviderAction('viccs:classes:requestMakeup', { lessonId: m.lessonId }));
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

    root.ViccsClassesBook = Object.freeze({ createClassesBookRenderer, CHAPTERS, CLASS_SUBTABS, PROVIDER_ID });
})(typeof window !== 'undefined' ? window : globalThis);
