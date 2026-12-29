// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Regras Puras & Serviços de Aulas / Minigame
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('node:crypto');

const HOUSE_LABELS_PT = Object.freeze({
    gryffindor: 'Grifinória',
    hufflepuff: 'Lufa-Lufa',
    ravenclaw: 'Corvinal',
    slytherin: 'Sonserina',
    unaffiliated: 'Sem Casa',
});

function parseJsonSafe(raw, fallback) {
    if (raw && typeof raw === 'object') return raw;
    try { return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
}

function toSqlDateTime(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function resolveSpellPath(spellId, category, pathsConfig = {}) {
    const spellsMap = pathsConfig?.spells || {};
    const key = String(spellId || '').trim();
    if (key && Array.isArray(spellsMap[key]) && spellsMap[key].length >= 2) {
        return spellsMap[key];
    }
    const lowerKey = key.toLowerCase();
    for (const [k, pts] of Object.entries(spellsMap)) {
        if (k.toLowerCase() === lowerKey && Array.isArray(pts) && pts.length >= 2) {
            return pts;
        }
    }
    const catDefaults = pathsConfig?.categoryDefaults || {};
    if (category && Array.isArray(catDefaults[category])) {
        return catDefaults[category];
    }
    return [[0.2, 0.72], [0.42, 0.24], [0.66, 0.28], [0.8, 0.68]];
}

function formatPtShortDate(input) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return '—';
    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;
}

function formatPtTime(input) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return '—';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function isSameCalendarWeek(dateA, dateB) {
    const a = new Date(dateA);
    const b = new Date(dateB);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
    const startOfWeek = (d) => {
        const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const diff = (copy.getDay() + 6) % 7; // segunda = 0
        copy.setDate(copy.getDate() - diff);
        return copy.getTime();
    };
    return startOfWeek(a) === startOfWeek(b);
}

function normalizeAllowedHouses(raw) {
    const arr = Array.isArray(raw) ? raw : parseJsonSafe(raw, ['all']);
    const cleaned = arr
        .map((h) => String(h || '').trim().toLowerCase())
        .filter((h) => ['all', 'gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(h));
    return cleaned.length ? cleaned : ['all'];
}

function evaluateMinigameAttempt({ session, telemetry = {}, minigameConfig = {}, now = new Date() }) {
    if (!session) {
        return { ok: false, code: 'session_missing', message: 'Sessão de aprendizado inválida ou inexistente.' };
    }
    const status = String(session.status || 'waiting');
    if (status === 'completed') {
        return { ok: false, code: 'session_already_completed', message: 'Esta sessão já foi concluída.' };
    }
    if (status === 'failed') {
        return { ok: false, code: 'no_attempts_left', message: 'Tentativas esgotadas para esta sessão.' };
    }
    const expiresAt = new Date(session.expires_at || session.expiresAt || 0);
    if (session.expires_at && !Number.isNaN(expiresAt.getTime()) && now.getTime() > expiresAt.getTime()) {
        return { ok: false, code: 'session_expired', nextStatus: 'failed', message: 'Tempo da sessão expirado.' };
    }

    const attemptsUsed = Math.trunc(Number(session.attempts_used ?? session.attemptsUsed ?? 0));
    const maxAttempts = Math.max(1, Math.trunc(Number(session.max_attempts ?? session.maxAttempts ?? minigameConfig.defaultMaxAttempts ?? 3)));
    if (attemptsUsed >= maxAttempts) {
        return { ok: false, code: 'no_attempts_left', nextStatus: 'failed', message: 'Tentativas esgotadas.' };
    }

    const nextAttemptsUsed = attemptsUsed + 1;
    const minCheckpointsPct = Number(minigameConfig.minCheckpointsPct ?? 75);
    const minCoveragePct = Number(minigameConfig.minCoveragePct ?? 72);
    const maxAvgDeviation = Number(minigameConfig.maxAvgDeviation ?? 0.095);
    const maxDurationMs = Math.max(5000, (Number(minigameConfig.attemptDurationSeconds ?? 22) + 5) * 1000);

    const clientStatus = String(telemetry.status || '').trim().toLowerCase();
    const totalCheckpoints = Math.max(1, Math.trunc(Number(telemetry.totalCheckpoints) || 0));
    const checkpointsHit = Math.max(0, Math.min(totalCheckpoints, Math.trunc(Number(telemetry.checkpointsHit) || 0)));
    const checkpointPct = (checkpointsHit / totalCheckpoints) * 100;
    const coveragePct = Math.max(0, Math.min(100, Number(telemetry.coveragePct) || 0));
    const avgDeviation = Math.max(0, Number(telemetry.avgDeviation ?? 1));
    const durationMs = Math.max(0, Math.trunc(Number(telemetry.durationMs) || 0));

    let passed = false;
    let failReason = '';

    if (clientStatus === 'timeout') {
        failReason = 'timeout';
    } else if (clientStatus === 'cancelled') {
        failReason = 'cancelled';
    } else if (clientStatus === 'deviation') {
        failReason = 'out_of_tolerance';
    } else if (durationMs < 450 || durationMs > maxDurationMs) {
        failReason = durationMs < 450 ? 'too_fast' : 'timeout';
    } else if (checkpointPct < minCheckpointsPct) {
        failReason = 'checkpoints_incomplete';
    } else if (coveragePct < minCoveragePct) {
        failReason = 'low_coverage';
    } else if (avgDeviation > maxAvgDeviation) {
        failReason = 'out_of_tolerance';
    } else {
        passed = true;
    }

    const attemptsLeft = Math.max(0, maxAttempts - nextAttemptsUsed);
    const nextStatus = passed ? 'completed' : (attemptsLeft > 0 ? 'in_progress' : 'failed');

    return {
        ok: true,
        passed,
        nextStatus,
        attemptsUsed: nextAttemptsUsed,
        maxAttempts,
        attemptsLeft,
        reason: passed ? 'ok' : failReason,
        telemetry: {
            checkpointsHit,
            totalCheckpoints,
            checkpointPct: Math.round(checkpointPct),
            coveragePct: Math.round(coveragePct),
            avgDeviation: Number(avgDeviation.toFixed(4)),
            durationMs,
        },
    };
}

function createClassesService({
    database,
    config = {},
    pathsConfig = {},
    getCoreApi = () => null,
    getSpellsApi = () => null,
    getHousesApi = () => null,
    getXpApi = () => null,
    getAuditApi = () => null,
    getOnlinePlayerByCharId = () => null,
    nowFn = () => new Date(),
    logger = { info() {}, warn() {}, debug() {} },
    events = null,
} = {}) {
    const seasonCfg = config.season || {};
    const termId = String(seasonCfg.termId || '2000-2001-s1');
    const makeupCfg = config.makeup || { pagesPerSeason: 6, weeklyLimitPerSubject: 1, tutorAvailable: true, tutorLabel: 'Monitoria de Reposições' };
    const minigameCfg = config.minigame || {};
    const pointsCfg = config.points || { teacherMaxPerAward: 25, teacherMaxPerDeduct: 25, teacherDailyLimit: 150, studentWeeklyCap: 60 };

    function getActiveChar(player) {
        const core = getCoreApi?.();
        return core?.characters?.active?.(player) || null;
    }

    async function isTeacher(playerOrCharId) {
        const charId = typeof playerOrCharId === 'number'
            ? Number(playerOrCharId)
            : Number(getActiveChar(playerOrCharId)?.id || playerOrCharId?.characterId || 0);
        if (!charId) return false;
        const row = await database.getTeacher(charId);
        return Boolean(row && Number(row.active) === 1);
    }

    async function assignTeacher(actor, spec = {}) {
        const charId = Number(spec.characterId || 0);
        if (!charId) return { ok: false, reason: 'invalid_character', message: 'ID de personagem inválido.' };
        const teacher = await database.upsertTeacher({
            characterId: charId,
            accountId: spec.accountId || null,
            displayName: String(spec.displayName || 'Professor'),
            subjects: Array.isArray(spec.subjects) ? spec.subjects : [],
            officeRoom: String(spec.officeRoom || ''),
            bio: String(spec.bio || ''),
            eraId: String(spec.eraId || 'post-war-2000s'),
            active: spec.active !== false,
            assignedBy: Number(getActiveChar(actor)?.id || 0) || null,
        });
        events?.emit?.('viccs:classes:teacherChanged', { characterId: charId, active: Boolean(teacher?.active) });
        return { ok: true, teacher };
    }

    async function buildStudentState(player) {
        const now = nowFn();
        const char = getActiveChar(player) || {};
        const charId = Number(char.id || player?.characterId || 0);
        const academicYear = Math.max(1, Math.min(7, Number(char.academicYear || player?.academicYear || 1)));
        const house = String(char.house || player?.house || 'unaffiliated').toLowerCase();

        const [subjects, lessons, offerings, enrollments, completions, makeups, pointEntries, teachers, xpProfile, standings] = await Promise.all([
            database.listSubjects(),
            database.listLessons(academicYear),
            database.listOfferings({ academicYear, includeCancelled: false }),
            charId ? database.listEnrollmentsForCharacter(charId) : [],
            charId ? database.listCompletionsForCharacter(charId) : [],
            charId ? database.listMakeupsForCharacter(charId, termId) : [],
            charId ? database.listHousePointEntriesForStudent(charId, 20) : [],
            database.listTeachers(),
            (getXpApi?.()?.get && charId) ? getXpApi().get(charId).catch(() => null) : null,
            (getHousesApi?.()?.points?.standings) ? getHousesApi().points.standings().catch(() => []) : [],
        ]);

        const subjectById = new Map(subjects.map((s) => [s.id, s]));
        const lessonById = new Map(lessons.map((l) => [l.id, l]));
        const completionByLesson = new Map(completions.map((c) => [c.lesson_id, c]));
        const enrollmentByOffering = new Map(enrollments.map((e) => [Number(e.offering_id), e]));

        const countsByOffering = new Map();
        for (const o of offerings) {
            countsByOffering.set(Number(o.id), await database.countEnrollmentsForOffering(o.id));
        }

        // Lições já dadas (oferta passada ou concluída)
        const givenLessonIds = new Set();
        const pastOfferingByLesson = new Map();
        for (const o of offerings) {
            const starts = new Date(o.starts_at);
            const endMs = starts.getTime() + (Number(o.duration_minutes) || 60) * 60000;
            if (!Number.isNaN(starts.getTime()) && endMs < now.getTime()) {
                givenLessonIds.add(o.lesson_id);
                pastOfferingByLesson.set(o.lesson_id, o);
            }
        }
        for (const c of completions) givenLessonIds.add(c.lesson_id);

        let attendedCount = 0;
        let makeupCount = 0;
        let missedCount = 0;
        let upcomingCount = 0;

        const subjectCards = subjects.map((subj) => {
            const subjLessons = lessons
                .filter((l) => l.subject_id === subj.id)
                .sort((a, b) => Number(a.lesson_number) - Number(b.lesson_number));
            let doneInSubj = 0;
            const mappedLessons = subjLessons.map((l) => {
                const comp = completionByLesson.get(l.id);
                const past = pastOfferingByLesson.get(l.id);
                const nextOffer = offerings.find((o) => o.lesson_id === l.id && new Date(o.starts_at).getTime() >= now.getTime() - 3600000);
                let state = 'upcoming';
                if (comp) {
                    state = comp.completion_type === 'makeup' ? 'makeup' : 'completed';
                    doneInSubj += 1;
                    if (state === 'makeup') makeupCount += 1;
                    else attendedCount += 1;
                } else if (givenLessonIds.has(l.id)) {
                    state = 'missed';
                    missedCount += 1;
                } else {
                    upcomingCount += 1;
                }
                return {
                    id: l.id,
                    subjectId: l.subject_id,
                    lessonNumber: Number(l.lesson_number),
                    title: l.title,
                    description: l.description,
                    spellId: l.spell_id || null,
                    state,
                    completedAt: comp?.completed_at || null,
                    completedDateLabel: comp?.completed_at ? formatPtShortDate(comp.completed_at) : null,
                    teacherName: comp?.teacher_name || past?.teacher_name || nextOffer?.teacher_name || null,
                    missedDateLabel: state === 'missed' && past?.starts_at ? formatPtShortDate(past.starts_at) : null,
                    nextOfferingId: nextOffer ? Number(nextOffer.id) : null,
                };
            });
            return {
                id: subj.id,
                name: subj.name,
                shortName: subj.short_name,
                icon: subj.icon,
                description: subj.description,
                completedCount: doneInSubj,
                totalCount: subjLessons.length,
                lessons: mappedLessons,
            };
        });

        const totalCompleted = attendedCount + makeupCount;
        const totalGiven = totalCompleted + missedCount;
        const completionPct = totalGiven > 0 ? Math.round((totalCompleted / totalGiven) * 100) : 0;

        // Aulas Marcadas (próximas 2 semanas) e Minhas Inscrições
        const windowMs = Math.max(1, Number(seasonCfg.openWindowDays) || 14) * 86400000;
        const mappedOfferings = offerings.map((o) => {
            const starts = new Date(o.starts_at);
            const ends = new Date(starts.getTime() + (Number(o.duration_minutes) || 60) * 60000);
            const lesson = lessonById.get(o.lesson_id);
            const subj = subjectById.get(o.subject_id);
            const enrolled = enrollmentByOffering.has(Number(o.id));
            const completed = completionByLesson.has(o.lesson_id);
            const seatsUsed = countsByOffering.get(Number(o.id)) || 0;
            const maxSeats = Number(o.max_seats) || 25;
            const allowedHouses = normalizeAllowedHouses(o.allowed_houses_json);
            const inProgress = now.getTime() >= starts.getTime() && now.getTime() <= ends.getTime();
            const isPast = now.getTime() > ends.getTime();
            let badge = 'Aberta';
            if (o.status === 'cancelled') badge = 'Cancelada';
            else if (completed) badge = 'Concluída';
            else if (inProgress) badge = 'Em Andamento';
            else if (isPast) badge = 'Encerrada';
            else if (seatsUsed >= maxSeats) badge = 'Lotada';
            else if (enrolled) badge = 'Inscrito';

            return {
                id: Number(o.id),
                subjectId: o.subject_id,
                subjectName: subj?.name || o.subject_id,
                lessonId: o.lesson_id,
                lessonNumber: Number(lesson?.lesson_number || 1),
                lessonTitle: lesson?.title || o.lesson_id,
                spellId: lesson?.spell_id || null,
                academicYear: Number(o.academic_year),
                teacherName: o.teacher_name,
                startsAt: o.starts_at,
                dayLabel: String(starts.getDate()).padStart(2, '0'),
                monthLabel: formatPtShortDate(starts).split(' ')[1]?.toUpperCase() || '',
                dateLabel: formatPtShortDate(starts),
                timeLabel: `${formatPtTime(starts)}–${formatPtTime(ends)}`,
                durationMinutes: Number(o.duration_minutes) || 60,
                room: o.room,
                allowedHouses,
                seatsUsed,
                maxSeats,
                materialsText: o.materials_text || '',
                enrolled,
                completed,
                inProgress,
                isPast,
                badge,
                canEnroll: !completed && !enrolled && !isPast && seatsUsed < maxSeats && o.status === 'open',
            };
        });

        const myEnrollments = mappedOfferings.filter((o) => o.enrolled && !o.isPast);
        const openOfferings = mappedOfferings.filter((o) => {
            if (o.completed || o.isPast) return false;
            const startsMs = new Date(o.startsAt).getTime();
            return startsMs >= now.getTime() - 3600000 && startsMs <= now.getTime() + windowMs;
        });

        // Caderno de Reposições
        const pagesTotal = Math.max(0, Math.trunc(Number(makeupCfg.pagesPerSeason) || 6));
        const pagesUsed = makeups.length;
        const pagesRemaining = Math.max(0, pagesTotal - pagesUsed);
        const weeklyLimit = Math.max(1, Math.trunc(Number(makeupCfg.weeklyLimitPerSubject) || 1));
        const missedLessons = [];
        for (const card of subjectCards) {
            const usedThisWeekInSubj = makeups.filter(
                (m) => m.subject_id === card.id && isSameCalendarWeek(m.created_at, now),
            ).length;
            for (const l of card.lessons) {
                if (l.state === 'missed') {
                    missedLessons.push({
                        lessonId: l.id,
                        subjectId: card.id,
                        subjectName: card.name,
                        lessonNumber: l.lessonNumber,
                        title: l.title,
                        spellId: l.spellId,
                        missedDateLabel: l.missedDateLabel || '—',
                        weeklyRemaining: Math.max(0, weeklyLimit - usedThisWeekInSubj),
                        canMakeup: Boolean(makeupCfg.tutorAvailable !== false && pagesRemaining > 0 && usedThisWeekInSubj < weeklyLimit),
                    });
                }
            }
        }

        const totalPointsContributed = pointEntries.reduce((acc, row) => acc + Number(row.amount || 0), 0);

        return {
            season: {
                termId,
                label: seasonCfg.label || 'Ano Letivo 2000/2001 · Temporada 1',
                startedLabel: seasonCfg.startedLabel || 'Dezembro de 2000',
                timezoneLabel: seasonCfg.timezoneLabel || 'Horário de Brasília (UTC-3)',
                minSubjectsForAdvance: Number(seasonCfg.minSubjectsForAdvance || 4),
            },
            register: {
                characterId: charId,
                name: String(char.name || player?.nickname || 'Aluno'),
                house,
                houseLabel: HOUSE_LABELS_PT[house] || 'Sem Casa',
                academicYear,
                academicYearLabel: `${academicYear}º Ano`,
                level: xpProfile?.level ?? 1,
                xpTotal: xpProfile?.xpTotal ?? 0,
                xpIntoLevel: xpProfile?.xpIntoLevel ?? 0,
                xpForNextLevel: xpProfile?.xpForNextLevel ?? 100,
                xpPct: xpProfile?.xpPct ?? 0,
                pointsContributed: totalPointsContributed,
                lessonsCompleted: totalCompleted,
                roles: [],
                pointHistory: pointEntries.map((p) => ({
                    id: Number(p.id),
                    amount: Number(p.amount),
                    reason: p.reason,
                    actorName: p.actor_name,
                    createdAtLabel: formatPtShortDate(p.created_at),
                })),
            },
            myClasses: {
                summary: {
                    completed: totalCompleted,
                    totalGiven,
                    totalProgram: lessons.length,
                    pct: completionPct,
                    attended: attendedCount,
                    makeup: makeupCount,
                    missed: missedCount,
                    upcoming: upcomingCount,
                },
                subjects: subjectCards,
            },
            offerings: {
                myEnrollments,
                openOfferings,
            },
            schedule: mappedOfferings.slice(0, 28),
            makeup: {
                pagesTotal,
                pagesUsed,
                pagesRemaining,
                weeklyLimitPerSubject: weeklyLimit,
                tutorAvailable: makeupCfg.tutorAvailable !== false,
                tutorLabel: makeupCfg.tutorLabel || 'Monitoria de Reposições',
                missedLessons,
                history: makeups.map((m) => ({
                    id: Number(m.id),
                    subjectId: m.subject_id,
                    subjectName: subjectById.get(m.subject_id)?.name || m.subject_id,
                    lessonId: m.lesson_id,
                    lessonTitle: lessonById.get(m.lesson_id)?.title || m.lesson_id,
                    dateLabel: formatPtShortDate(m.created_at),
                })),
            },
            house: {
                standings: (Array.isArray(standings) ? standings : []).map((st) => ({
                    house: st.house,
                    houseLabel: HOUSE_LABELS_PT[st.house] || st.house,
                    points: Number(st.points || 0),
                })),
                noticesAvailable: false,
            },
            school: {
                teachers: teachers.map((t) => ({
                    characterId: Number(t.character_id),
                    name: t.display_name,
                    subjects: parseJsonSafe(t.subjects_json, []),
                    officeRoom: t.office_room || '',
                    bio: t.bio || '',
                })),
                noticesAvailable: false,
            },
            studies: { available: false, reason: 'Quizzes e provas escritas entram na próxima etapa.' },
            quidditch: { available: false, reason: 'Temporada de Quadribol ainda não iniciada.' },
        };
    }

    async function enrollStudent(player, offeringId) {
        const char = getActiveChar(player);
        const charId = Number(char?.id || 0);
        if (!charId) return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        const offering = await database.getOffering(offeringId);
        if (!offering || offering.status !== 'open') {
            return { ok: false, reason: 'offering_unavailable', message: 'Esta aula não está disponível para inscrição.' };
        }
        const comps = await database.listCompletionsForCharacter(charId);
        if (comps.some((c) => c.lesson_id === offering.lesson_id)) {
            return { ok: false, reason: 'already_completed', message: 'Você já concluiu esta lição.' };
        }
        const house = String(char.house || player?.house || 'unaffiliated').toLowerCase();
        const allowed = normalizeAllowedHouses(offering.allowed_houses_json);
        if (!allowed.includes('all') && !allowed.includes(house)) {
            return { ok: false, reason: 'house_restricted', message: 'Esta aula não está aberta para a sua casa.' };
        }
        const seatsUsed = await database.countEnrollmentsForOffering(offering.id);
        if (seatsUsed >= Number(offering.max_seats || 25)) {
            return { ok: false, reason: 'offering_full', message: 'Todas as vagas desta aula foram preenchidas.' };
        }
        await database.upsertEnrollment({
            offeringId: offering.id,
            characterId: charId,
            characterName: char.name || player.nickname || 'Aluno',
            house,
            academicYear: Number(char.academicYear || 1),
            attendanceStatus: 'enrolled',
        });
        events?.emit?.('viccs:classes:enrolled', { offeringId: Number(offering.id), characterId: charId });
        return { ok: true, message: 'Inscrição confirmada na aula.' };
    }

    async function unenrollStudent(player, offeringId) {
        const charId = Number(getActiveChar(player)?.id || 0);
        if (!charId) return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        await database.deleteEnrollment(offeringId, charId);
        return { ok: true, message: 'Inscrição cancelada.' };
    }

    async function requestMakeup(player, lessonId) {
        const now = nowFn();
        const char = getActiveChar(player);
        const charId = Number(char?.id || 0);
        if (!charId) return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        if (makeupCfg.tutorAvailable === false) {
            return { ok: false, reason: 'no_tutor', message: 'Sem tutor de reposições disponível no momento.' };
        }
        const lessons = await database.listLessons(Number(char.academicYear || 1));
        const lesson = lessons.find((l) => l.id === String(lessonId || ''));
        if (!lesson) return { ok: false, reason: 'lesson_not_found', message: 'Lição não encontrada.' };
        const comps = await database.listCompletionsForCharacter(charId);
        if (comps.some((c) => c.lesson_id === lesson.id)) {
            return { ok: false, reason: 'already_completed', message: 'Esta lição já foi concluída.' };
        }
        const makeups = await database.listMakeupsForCharacter(charId, termId);
        const pagesTotal = Math.max(0, Math.trunc(Number(makeupCfg.pagesPerSeason) || 6));
        if (makeups.length >= pagesTotal) {
            return { ok: false, reason: 'no_pages_left', message: 'Sem páginas restantes no Caderno de Reposições.' };
        }
        const weeklyLimit = Math.max(1, Math.trunc(Number(makeupCfg.weeklyLimitPerSubject) || 1));
        const usedWeek = makeups.filter((m) => m.subject_id === lesson.subject_id && isSameCalendarWeek(m.created_at, now)).length;
        if (usedWeek >= weeklyLimit) {
            return { ok: false, reason: 'weekly_limit', message: 'Limite semanal de reposições atingido para esta matéria.' };
        }
        await database.insertMakeup({
            characterId: charId,
            termId,
            subjectId: lesson.subject_id,
            lessonId: lesson.id,
            tutorLabel: makeupCfg.tutorLabel || 'Monitoria',
        });
        await database.upsertCompletion({
            characterId: charId,
            lessonId: lesson.id,
            subjectId: lesson.subject_id,
            completionType: 'makeup',
            teacherName: makeupCfg.tutorLabel || 'Monitoria',
        });
        const xpApi = getXpApi?.();
        if (xpApi?.grant) {
            await xpApi.grant({
                characterId: charId,
                player,
                source: 'lesson_completed',
                reason: `Reposição concluída: ${lesson.title}`,
                reference: `lesson:${charId}:${lesson.id}`,
                metadata: { lessonId: lesson.id, completionType: 'makeup' },
            }).catch(() => {});
        }
        return { ok: true, message: `Reposição registrada para "${lesson.title}".` };
    }

    async function assertTeacher(player) {
        const char = getActiveChar(player);
        const charId = Number(char?.id || 0);
        if (!charId) return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        const teacher = await database.getTeacher(charId);
        if (!teacher || Number(teacher.active) !== 1) {
            return { ok: false, reason: 'forbidden_not_teacher', message: 'Acesso restrito a professores cadastrados.' };
        }
        return { ok: true, teacher, char };
    }

    async function buildTeacherState(player) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const { teacher } = gate;
        const teacherCharId = Number(teacher.character_id);
        const [subjects, lessons, offerings, sessions] = await Promise.all([
            database.listSubjects(),
            database.listLessons(),
            database.listOfferings({ includeCancelled: true }),
            database.listLearningSessionsForTeacher(teacherCharId),
        ]);
        const subjectById = new Map(subjects.map((s) => [s.id, s]));
        const lessonById = new Map(lessons.map((l) => [l.id, l]));

        const enrichedOfferings = [];
        for (const o of offerings) {
            const roster = await database.listEnrollmentsForOffering(o.id);
            const subj = subjectById.get(o.subject_id);
            const lesson = lessonById.get(o.lesson_id);
            enrichedOfferings.push({
                id: Number(o.id),
                source: 'offering',
                teacherCharacterId: Number(o.teacher_character_id),
                teacherName: o.teacher_name || 'Professor',
                isMine: Number(o.teacher_character_id) === teacherCharId,
                subjectId: o.subject_id,
                subjectName: subj?.name || o.subject_id,
                subjectIcon: subj?.icon || '',
                lessonId: o.lesson_id,
                lessonNumber: Number(lesson?.lesson_number || 1),
                lessonTitle: lesson?.title || o.lesson_id,
                spellId: lesson?.spell_id || null,
                academicYear: Number(o.academic_year),
                startsAt: o.starts_at,
                dateLabel: formatPtShortDate(o.starts_at),
                timeLabel: formatPtTime(o.starts_at),
                durationMinutes: Number(o.duration_minutes) || 60,
                room: o.room,
                allowedHouses: normalizeAllowedHouses(o.allowed_houses_json),
                maxSeats: Number(o.max_seats) || 25,
                materialsText: o.materials_text || '',
                status: o.status,
                cancelReason: o.cancel_reason || '',
                roster: roster.map((r) => ({
                    characterId: Number(r.character_id),
                    characterName: r.character_name,
                    house: r.house,
                    houseLabel: HOUSE_LABELS_PT[r.house] || r.house,
                    academicYear: Number(r.academic_year),
                    attendanceStatus: r.attendance_status,
                })),
            });
        }

        const spellsApi = getSpellsApi?.();
        const spellCatalog = spellsApi?.spells?.getCatalog
            ? spellsApi.spells.getCatalog().map((s) => ({ id: s.id, name: s.name, category: s.category, icon: s.icon }))
            : [];

        return {
            ok: true,
            teacher: {
                characterId: teacherCharId,
                displayName: teacher.display_name,
                subjects: parseJsonSafe(teacher.subjects_json, []),
                officeRoom: teacher.office_room || '',
            },
            subjects: subjects.map((s) => ({
                id: s.id,
                name: s.name,
                shortName: s.short_name || s.name,
                icon: s.icon || '',
                description: s.description || '',
                sortOrder: Number(s.sort_order) || 100,
            })),
            lessons: lessons.map((l) => {
                const subj = subjectById.get(l.subject_id);
                return {
                    id: l.id,
                    source: 'curriculum',
                    subjectId: l.subject_id,
                    subjectName: subj?.name || l.subject_id,
                    subjectShortName: subj?.short_name || subj?.name || l.subject_id,
                    subjectIcon: subj?.icon || '',
                    academicYear: Number(l.academic_year),
                    lessonNumber: Number(l.lesson_number),
                    title: l.title,
                    description: l.description || '',
                    spellId: l.spell_id || null,
                };
            }),
            rooms: Array.isArray(config.rooms) ? config.rooms : [],
            spellCatalog,
            offerings: enrichedOfferings,
            pointsLimits: {
                maxPerAward: Number(pointsCfg.teacherMaxPerAward) || 25,
                maxPerDeduct: Number(pointsCfg.teacherMaxPerDeduct) || 25,
            },
            defaultMaxAttempts: Math.max(1, Math.min(5, Number(minigameCfg.defaultMaxAttempts) || 3)),
            sessions: sessions.map((s) => ({
                sessionId: s.session_id,
                offeringId: s.offering_id ? Number(s.offering_id) : null,
                lessonId: s.lesson_id || null,
                spellId: s.spell_id,
                studentCharacterId: Number(s.student_character_id),
                studentName: s.student_name,
                isPractice: Boolean(s.is_practice),
                attemptsUsed: Number(s.attempts_used),
                maxAttempts: Number(s.max_attempts),
                status: s.status,
                lastReason: s.last_reason || '',
            })),
        };
    }

    async function createOffering(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const startsAt = toSqlDateTime(payload.startsAt || Date.now() + 86400000);
        if (!startsAt) return { ok: false, reason: 'invalid_date', message: 'Data ou horário inválido.' };
        const room = String(payload.room || '').trim();
        const subjectId = String(payload.subjectId || '').trim();
        const lessonId = String(payload.lessonId || '').trim();
        if (!subjectId || !lessonId || !room) {
            return { ok: false, reason: 'missing_fields', message: 'Informe matéria, lição e sala.' };
        }
        const offering = await database.createOffering({
            termId,
            subjectId,
            lessonId,
            academicYear: Math.max(1, Math.min(7, Number(payload.academicYear) || 1)),
            teacherCharacterId: Number(gate.teacher.character_id),
            teacherName: gate.teacher.display_name,
            startsAt,
            durationMinutes: Math.max(15, Math.min(240, Number(payload.durationMinutes) || 60)),
            room,
            allowedHouses: normalizeAllowedHouses(payload.allowedHouses),
            maxSeats: Math.max(1, Math.min(60, Number(payload.maxSeats) || 25)),
            materialsText: String(payload.materialsText || ''),
            status: 'open',
        });
        return { ok: true, offering };
    }

    async function updateOffering(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const id = Number(payload.offeringId || payload.id || 0);
        const existing = await database.getOffering(id);
        if (!existing || Number(existing.teacher_character_id) !== Number(gate.teacher.character_id)) {
            return { ok: false, reason: 'not_found_or_forbidden', message: 'Aula não encontrada para este professor.' };
        }
        const startsAt = payload.startsAt ? toSqlDateTime(payload.startsAt) : existing.starts_at;
        const updated = await database.updateOffering(id, {
            subjectId: payload.subjectId || existing.subject_id,
            lessonId: payload.lessonId || existing.lesson_id,
            academicYear: payload.academicYear || existing.academic_year,
            startsAt: startsAt || existing.starts_at,
            durationMinutes: payload.durationMinutes || existing.duration_minutes,
            room: payload.room || existing.room,
            allowedHouses: payload.allowedHouses || existing.allowed_houses_json,
            maxSeats: payload.maxSeats || existing.max_seats,
            materialsText: payload.materialsText !== undefined ? payload.materialsText : existing.materials_text,
            status: existing.status,
            cancelReason: existing.cancel_reason,
        });
        return { ok: true, offering: updated };
    }

    async function cancelOffering(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const id = Number(payload.offeringId || payload.id || 0);
        const reason = String(payload.reason || '').trim();
        if (!reason) return { ok: false, reason: 'missing_reason', message: 'Informe o motivo do cancelamento.' };
        const existing = await database.getOffering(id);
        if (!existing || Number(existing.teacher_character_id) !== Number(gate.teacher.character_id)) {
            return { ok: false, reason: 'not_found_or_forbidden', message: 'Aula não encontrada para este professor.' };
        }
        const updated = await database.updateOffering(id, {
            subjectId: existing.subject_id,
            lessonId: existing.lesson_id,
            academicYear: existing.academic_year,
            startsAt: existing.starts_at,
            durationMinutes: existing.duration_minutes,
            room: existing.room,
            allowedHouses: existing.allowed_houses_json,
            maxSeats: existing.max_seats,
            materialsText: existing.materials_text,
            status: 'cancelled',
            cancelReason: reason,
        });
        return { ok: true, offering: updated };
    }

    async function updateLesson(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const lessonId = String(payload.lessonId || payload.id || '').trim();
        if (!lessonId) return { ok: false, reason: 'missing_lesson_id', message: 'Aula do programa não informada.' };
        const existing = await database.getLesson(lessonId);
        if (!existing) return { ok: false, reason: 'lesson_not_found', message: 'Aula do programa não encontrada.' };

        const title = String(payload.title ?? existing.title).trim().slice(0, 140);
        if (!title) return { ok: false, reason: 'missing_title', message: 'O título da aula não pode ficar vazio.' };
        const description = String(payload.description ?? existing.description ?? '').trim().slice(0, 400);
        const subjectId = String(payload.subjectId || existing.subject_id).trim();
        const academicYear = Math.max(1, Math.min(7, Number(payload.academicYear ?? existing.academic_year) || 1));
        const lessonNumber = Math.max(1, Math.min(30, Number(payload.lessonNumber ?? existing.lesson_number) || 1));
        const rawSpell = payload.spellId === undefined ? existing.spell_id : payload.spellId;
        const spellId = rawSpell && String(rawSpell).trim() ? String(rawSpell).trim().slice(0, 64) : null;

        const before = {
            id: existing.id,
            subjectId: existing.subject_id,
            academicYear: Number(existing.academic_year),
            lessonNumber: Number(existing.lesson_number),
            title: existing.title,
            description: existing.description || '',
            spellId: existing.spell_id || null,
        };
        const updated = await database.updateLesson(lessonId, {
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
        });
        const after = {
            id: updated?.id || lessonId,
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
        };

        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.lesson.update',
                actorCharacterId: Number(gate.teacher.character_id),
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: null,
                reason: `Aula do programa editada: ${lessonId}`,
                before,
                after,
            });
        } catch (_) {}

        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                lessonId,
                subjectId,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
        logger?.info?.(`[classes:lesson:update] aula=${lessonId} por char=#${gate.teacher.character_id} titulo="${title}"`);
        return { ok: true, message: `Aula "${title}" atualizada no programa escolar.`, lesson: after };
    }

    async function markAttendance(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const offeringId = Number(payload.offeringId || 0);
        const studentCharId = Number(payload.studentCharacterId || 0);
        const status = ['present', 'absent', 'completed', 'enrolled'].includes(String(payload.status || ''))
            ? String(payload.status)
            : 'present';
        const offering = await database.getOffering(offeringId);
        if (!offering || Number(offering.teacher_character_id) !== Number(gate.teacher.character_id)) {
            return { ok: false, reason: 'forbidden', message: 'Aula não pertence a este professor.' };
        }
        const roster = await database.listEnrollmentsForOffering(offeringId);
        const target = roster.find((r) => Number(r.character_id) === studentCharId);
        if (!target) return { ok: false, reason: 'student_not_enrolled', message: 'Aluno não inscrito nesta turma.' };
        await database.upsertEnrollment({
            offeringId,
            characterId: studentCharId,
            characterName: target.character_name,
            house: target.house,
            academicYear: target.academic_year,
            attendanceStatus: status,
        });
        if (status === 'completed') {
            await database.upsertCompletion({
                characterId: studentCharId,
                lessonId: offering.lesson_id,
                subjectId: offering.subject_id,
                offeringId,
                completionType: 'attended',
                teacherName: gate.teacher.display_name,
            });
            const xpApi = getXpApi?.();
            if (xpApi?.grant) {
                await xpApi.grant({
                    characterId: studentCharId,
                    player: getOnlinePlayerByCharId(studentCharId),
                    source: 'lesson_completed',
                    reason: `Lição concluída em aula (${offering.lesson_id})`,
                    reference: `lesson:${studentCharId}:${offering.lesson_id}`,
                    metadata: { offeringId, lessonId: offering.lesson_id },
                }).catch(() => {});
            }
        }
        return { ok: true };
    }

    async function awardHousePoints(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const house = String(payload.house || '').trim().toLowerCase();
        const reason = String(payload.reason || '').trim().slice(0, Number(pointsCfg.maxReasonLength || 160));
        const rawAmount = Math.trunc(Number(payload.amount || 0));
        if (!['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(house)) {
            return { ok: false, reason: 'invalid_house', message: 'Escolha uma casa válida.' };
        }
        if (!reason) return { ok: false, reason: 'missing_reason', message: 'Motivo obrigatório para lançar pontos.' };
        if (!rawAmount) return { ok: false, reason: 'invalid_amount', message: 'Quantidade deve ser diferente de zero.' };
        const maxAward = Number(pointsCfg.teacherMaxPerAward) || 25;
        const maxDeduct = Number(pointsCfg.teacherMaxPerDeduct) || 25;
        if (rawAmount > maxAward || rawAmount < -maxDeduct) {
            return { ok: false, reason: 'limit_exceeded', message: `Limite docente: -${maxDeduct} a +${maxAward} pontos por ato.` };
        }
        const reference = `cls-pt:${gate.teacher.character_id}:${payload.studentCharacterId || 'house'}:${Date.now()}`;
        const housesApi = getHousesApi?.();
        if (housesApi?.points) {
            if (rawAmount > 0 && typeof housesApi.points.award === 'function') {
                await housesApi.points.award(house, rawAmount, { reference, resource: 'viccs-classes', actor: player, reason });
            } else if (rawAmount < 0 && typeof housesApi.points.deduct === 'function') {
                await housesApi.points.deduct(house, Math.abs(rawAmount), { reference, resource: 'viccs-classes', actor: player, reason });
            }
        }
        await database.insertHousePointEntry({
            termId,
            house,
            studentCharacterId: payload.studentCharacterId ? Number(payload.studentCharacterId) : null,
            studentName: payload.studentName || null,
            actorCharacterId: Number(gate.teacher.character_id),
            actorName: gate.teacher.display_name,
            actorRole: 'teacher',
            amount: rawAmount,
            reason,
            offeringId: payload.offeringId ? Number(payload.offeringId) : null,
            reference,
        });
        return { ok: true, reference, amount: rawAmount, house };
    }

    async function startLessonMinigame(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const offeringId = payload.offeringId ? Number(payload.offeringId) : null;
        const spellId = String(payload.spellId || '').trim();
        const lessonId = payload.lessonId ? String(payload.lessonId).trim() : null;
        const studentIds = Array.isArray(payload.studentCharacterIds)
            ? [...new Set(payload.studentCharacterIds.map((id) => Math.trunc(Number(id))).filter((id) => id > 0))]
            : [];
        const maxAttempts = Math.max(
            1,
            Math.min(
                Number(minigameCfg.maxAttemptsAllowed) || 5,
                Math.trunc(Number(payload.maxAttempts || minigameCfg.defaultMaxAttempts || 3)),
            ),
        );
        if (!spellId) return { ok: false, reason: 'missing_spell', message: 'Selecione um feitiço.' };
        if (!studentIds.length) return { ok: false, reason: 'no_students', message: 'Selecione ao menos um aluno.' };

        const spellsApi = getSpellsApi?.();
        const catalog = spellsApi?.spells?.getCatalog ? spellsApi.spells.getCatalog() : [];
        const spellMeta = catalog.find((s) => String(s.id).toLowerCase() === spellId.toLowerCase()) || { id: spellId, name: spellId, category: 'Utilitária' };
        const pathPoints = resolveSpellPath(spellMeta.id, spellMeta.category, pathsConfig);
        const expiresAt = toSqlDateTime(nowFn().getTime() + (Number(minigameCfg.sessionTtlSeconds) || 180) * 1000);

        const roster = offeringId ? await database.listEnrollmentsForOffering(offeringId) : [];
        const created = [];
        for (const sid of studentIds) {
            const rosterEntry = roster.find((r) => Number(r.character_id) === sid);
            const studentPlayer = getOnlinePlayerByCharId(sid);
            const studentName = rosterEntry?.character_name || studentPlayer?.nickname || `Aluno #${sid}`;
            const alreadyLearned = (studentPlayer && spellsApi?.spells?.hasSpell)
                ? await spellsApi.spells.hasSpell(studentPlayer, spellMeta.id).catch(() => false)
                : false;
            const sessionId = `mg_${crypto.randomBytes(6).toString('hex')}`;
            const row = await database.createLearningSession({
                sessionId,
                offeringId,
                lessonId,
                spellId: spellMeta.id,
                teacherCharacterId: Number(gate.teacher.character_id),
                studentCharacterId: sid,
                studentName,
                isPractice: Boolean(alreadyLearned),
                attemptsUsed: 0,
                maxAttempts,
                status: 'waiting',
                lastReason: '',
                expiresAt,
            });
            const startPacket = {
                sessionId,
                spellId: spellMeta.id,
                spellName: spellMeta.name,
                category: spellMeta.category || 'Utilitária',
                icon: spellMeta.icon || null,
                isPractice: Boolean(alreadyLearned),
                attempt: 1,
                maxAttempts,
                durationSeconds: Number(minigameCfg.attemptDurationSeconds) || 22,
                toleranceRadius: Number(minigameCfg.toleranceRadius) || 0.085,
                path: pathPoints,
            };
            if (studentPlayer && typeof studentPlayer.emit === 'function') {
                try { studentPlayer.emit('viccs:classes:minigame:start', JSON.stringify(startPacket)); } catch (_) {}
            }
            created.push({ ...row, startPacket });
            events?.emit?.('viccs:classes:minigame:sessionUpdated', {
                teacherCharacterId: Number(gate.teacher.character_id),
                sessionId,
                offeringId,
                studentCharacterId: sid,
                studentName,
                status: 'waiting',
                attemptsUsed: 0,
                maxAttempts,
            });
        }
        return { ok: true, sessions: created };
    }

    async function submitMinigameAttempt(player, rawPayload = {}) {
        const char = getActiveChar(player);
        const charId = Number(char?.id || player?.characterId || 0);
        if (!charId) return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        const sessionId = String(rawPayload.sessionId || '').trim();
        const session = await database.getLearningSession(sessionId);
        if (!session || Number(session.student_character_id) !== charId) {
            logger?.warn?.(`[viccs-classes][minigame] char=#${charId} session=${sessionId || '-'} accepted=false reason=invalid_session`);
            return { ok: false, reason: 'invalid_session', message: 'Sessão de aprendizado inválida para este personagem.' };
        }

        const evalRes = evaluateMinigameAttempt({
            session,
            telemetry: rawPayload,
            minigameConfig: minigameCfg,
            now: nowFn(),
        });
        if (!evalRes.ok) {
            if (evalRes.nextStatus) {
                await database.updateLearningSession(sessionId, {
                    attemptsUsed: Number(session.attempts_used || 0),
                    status: evalRes.nextStatus,
                    lastReason: evalRes.code,
                });
            }
            return { ok: false, reason: evalRes.code, message: evalRes.message };
        }

        const updated = await database.updateLearningSession(sessionId, {
            attemptsUsed: evalRes.attemptsUsed,
            status: evalRes.nextStatus,
            lastReason: evalRes.reason,
        });

        let xpAwarded = 0;
        let spellGranted = false;
        let lessonCompleted = false;
        const isPractice = Boolean(Number(session.is_practice));

        if (evalRes.passed && !isPractice) {
            const spellsApi = getSpellsApi?.();
            if (spellsApi?.spells?.learnSpell) {
                const learnRes = await spellsApi.spells.learnSpell(player, session.spell_id, 'lesson').catch(() => null);
                spellGranted = Boolean(learnRes?.ok);
            }
            const xpApi = getXpApi?.();
            if (xpApi?.grant) {
                const spXp = await xpApi.grant({
                    characterId: charId,
                    player,
                    source: 'spell_learned',
                    reason: `Feitiço aprendido no minigame: ${session.spell_id}`,
                    reference: `spell:${charId}:${session.spell_id}`,
                    metadata: { spellId: session.spell_id, sessionId },
                }).catch(() => null);
                if (spXp?.granted) xpAwarded += Number(spXp.amount || 0);
            }
            if (session.lesson_id) {
                const offering = session.offering_id ? await database.getOffering(session.offering_id) : null;
                await database.upsertCompletion({
                    characterId: charId,
                    lessonId: session.lesson_id,
                    subjectId: offering?.subject_id || String(session.lesson_id).split('-')[0] || 'charms',
                    offeringId: session.offering_id || null,
                    completionType: 'attended',
                    teacherName: offering?.teacher_name || 'Professor',
                });
                lessonCompleted = true;
                if (xpApi?.grant) {
                    const lsXp = await xpApi.grant({
                        characterId: charId,
                        player,
                        source: 'lesson_completed',
                        reason: `Lição concluída no minigame: ${session.lesson_id}`,
                        reference: `lesson:${charId}:${session.lesson_id}`,
                        metadata: { lessonId: session.lesson_id, sessionId },
                    }).catch(() => null);
                    if (lsXp?.granted) xpAwarded += Number(lsXp.amount || 0);
                }
            }
        }

        logger?.info?.(
            `[viccs-classes][minigame] char=#${charId} session=${sessionId} spell=${session.spell_id} attempt=${evalRes.attemptsUsed}/${evalRes.maxAttempts} passed=${evalRes.passed} practice=${isPractice} reason=${evalRes.reason} xp=${xpAwarded}`,
        );

        const teacherPlayer = getOnlinePlayerByCharId(Number(session.teacher_character_id));
        const teacherEvent = {
            teacherCharacterId: Number(session.teacher_character_id),
            sessionId,
            offeringId: session.offering_id ? Number(session.offering_id) : null,
            studentCharacterId: charId,
            studentName: session.student_name,
            spellId: session.spell_id,
            status: updated.status,
            attemptsUsed: evalRes.attemptsUsed,
            maxAttempts: evalRes.maxAttempts,
            lastReason: evalRes.reason,
        };
        if (teacherPlayer && typeof teacherPlayer.emit === 'function') {
            try { teacherPlayer.emit('viccs:classes:minigame:sessionUpdated', JSON.stringify(teacherEvent)); } catch (_) {}
        }
        events?.emit?.('viccs:classes:minigame:sessionUpdated', teacherEvent);

        const resultPacket = {
            ok: true,
            sessionId,
            spellId: session.spell_id,
            passed: evalRes.passed,
            isPractice,
            status: updated.status,
            attemptsUsed: evalRes.attemptsUsed,
            maxAttempts: evalRes.maxAttempts,
            attemptsLeft: evalRes.attemptsLeft,
            reason: evalRes.reason,
            spellGranted,
            lessonCompleted,
            xpAwarded,
        };
        if (player && typeof player.emit === 'function') {
            try { player.emit('viccs:classes:minigame:result', JSON.stringify(resultPacket)); } catch (_) {}
        }
        return resultPacket;
    }

    return Object.freeze({
        isTeacher,
        assignTeacher,
        buildStudentState,
        buildTeacherState,
        enrollStudent,
        unenrollStudent,
        requestMakeup,
        createOffering,
        updateOffering,
        cancelOffering,
        updateLesson,
        markAttendance,
        awardHousePoints,
        startLessonMinigame,
        submitMinigameAttempt,
        resolveSpellPath: (spellId, category) => resolveSpellPath(spellId, category, pathsConfig),
    });
}

module.exports = {
    createClassesService,
    evaluateMinigameAttempt,
    resolveSpellPath,
    HOUSE_LABELS_PT,
};

