// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Regras Puras & Serviços de Aulas / Minigame
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PROFESSIONS = Object.freeze([
    { id: 'student', label: 'Estudante', category: 'Escola', description: 'Aluno regularmente matriculado em Hogwarts.' },
    { id: 'auror', label: 'Auror', category: 'Ministério da Magia', description: 'Especialista em Defesa Contra as Artes das Trevas.' },
    { id: 'healer', label: 'Curandeiro(a)', category: 'St. Mungus', description: 'Médico bruxo especializado em feitiços e poções curativas.' },
    { id: 'potioneer', label: 'Mestre de Poções', category: 'Ofício Mágico', description: 'Artífice e fornecedor de poções raras.' },
    { id: 'wandmaker', label: 'Fabricante de Varinhas', category: 'Ofício Mágico', description: 'Artesão dedicado ao estudo e feitio de varinhas.' },
    { id: 'herbologist', label: 'Herbologista', category: 'Ofício Mágico', description: 'Estudioso de plantas mágicas e cultivo.' },
    { id: 'magizoologist', label: 'Magizoologista', category: 'Natureza Mágica', description: 'Pesquisador e cuidador de criaturas fantásticas.' },
    { id: 'alchemist', label: 'Alquimista', category: 'Erudição', description: 'Estudioso da transmutação e substâncias arcanas.' },
    { id: 'journalist', label: 'Jornalista do Profeta Diário', category: 'Imprensa', description: 'Correspondente e redator de crônicas bruxas.' },
    { id: 'merchant', label: 'Comerciante', category: 'Comércio', description: 'Lojista ou mercador do Beco Diagonal e Hogsmeade.' },
    { id: 'ministry_official', label: 'Funcionário do Ministério', category: 'Ministério da Magia', description: 'Servidor administrativo dos departamentos ministeriais.' },
    { id: 'unspeakable', label: 'Inominável', category: 'Departamento de Mistérios', description: 'Pesquisador sob sigilo do Departamento de Mistérios.' },
]);

function loadProfessionsCatalog(dataFilePath = null) {
    const candidates = [
        dataFilePath,
        path.resolve(__dirname, '..', '..', '..', 'data', 'viccs-professions.json'),
        path.resolve(process.cwd(), 'data', 'viccs-professions.json'),
        path.resolve(process.cwd(), 'server', 'data', 'viccs-professions.json'),
        path.resolve(__dirname, '..', '..', '..', 'data', 'viccs-professions.example.json'),
    ].filter(Boolean);
    for (const file of candidates) {
        try {
            if (!fs.existsSync(file)) continue;
            const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
            const list = Array.isArray(parsed?.professions) ? parsed.professions : [];
            const normalized = list
                .filter((p) => p && typeof p === 'object' && p.id && p.label)
                .map((p) => ({
                    id: String(p.id).trim().toLowerCase(),
                    label: String(p.label).trim(),
                    category: String(p.category || '').trim(),
                    description: String(p.description || '').trim(),
                }));
            if (normalized.length > 0) return normalized;
        } catch (_) {}
    }
    return DEFAULT_PROFESSIONS.map((p) => ({ ...p }));
}

const HOUSE_LABELS_PT = Object.freeze({
    gryffindor: 'Grifinória',
    hufflepuff: 'Lufa-Lufa',
    ravenclaw: 'Corvinal',
    slytherin: 'Sonserina',
    unaffiliated: 'Sem Casa',
});

const LESSON_ICON_CATALOG = Object.freeze([
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_Collections_Wands.png', label: 'Varinhas & Feitiços', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_Category_WandFinalized.png', label: 'Varinha Finalizada', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_Collections_Potions.png', label: 'Poções', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_ChallengeCardFront_LostPagesQuill.png', label: 'Pena & História', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_FGC_Broom_Activities.png', label: 'Voo & Vassoura', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_FGC_Find_Astronomy.png', label: 'Astronomia', group: 'classes' },
    { url: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_Challenge_Locked.png', label: 'Selo Arcano', group: 'classes' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FGC_Duel_Techniques.png', label: 'Duelo & DCAT', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_AesopsSilverBook.png', label: 'Livro & Herbologia', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Category_Notes.png', label: 'Pergaminho & Notas', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Category_WandStyle.png', label: 'Estilo de Varinha', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png', label: 'Coleções', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_MoonstonePowder.png', label: 'Pó de Pedra-da-Lua', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png', label: 'Magia Antiga', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/shop-cauldrons.png', label: 'Caldeirões', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/shop-pippins.png', label: 'Frascos & Elixires', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/shop-robes.png', label: 'Vestes', group: 'ui' },
    { url: 'fw://resources/viccs-ui/ui/assets/hl/icons/shop-spintwitches.png', label: 'Quadribol & Voo', group: 'ui' },
]);

const ALLOWED_LESSON_ICON_URLS = new Set(LESSON_ICON_CATALOG.map((item) => item.url));

function validateLessonIcon(raw) {
    if (raw === undefined) return { ok: true, specified: false, value: null };
    if (raw === null) return { ok: true, specified: true, value: null };
    const clean = String(raw).trim();
    if (!clean) return { ok: true, specified: true, value: null };
    if (!ALLOWED_LESSON_ICON_URLS.has(clean)) {
        return {
            ok: false,
            reason: 'invalid_icon',
            message: 'Ícone inválido. Selecione um ícone oficial HL do catálogo permitido.',
        };
    }
    return { ok: true, specified: true, value: clean };
}

function sanitizeLessonIdSlug(raw) {
    return String(raw || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64);
}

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
    if (status === 'cancelled') {
        return { ok: false, code: 'session_cancelled', message: 'Esta sessão foi cancelada pelo professor.' };
    }
    if (status === 'expired') {
        return { ok: false, code: 'session_expired', message: 'Esta sessão expirou.' };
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

const ATTENDANCE_RANK = Object.freeze({
    completed: 4,
    present: 3,
    absent: 2,
    enrolled: 1,
    withdrawn: 0,
});

function normalizeCharId(val) {
    const num = Math.trunc(Number(val));
    return Number.isFinite(num) && num > 0 ? num : 0;
}

function dedupeRosterEntries(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const byCharId = new Map();
    for (const r of rows) {
        if (!r) continue;
        const cid = normalizeCharId(r.character_id ?? r.characterId);
        if (!cid) continue;
        const prev = byCharId.get(cid);
        if (!prev) {
            byCharId.set(cid, r);
            continue;
        }
        const prevStatus = String(prev.attendance_status ?? prev.attendanceStatus ?? 'enrolled');
        const nextStatus = String(r.attendance_status ?? r.attendanceStatus ?? 'enrolled');
        const prevRank = ATTENDANCE_RANK[prevStatus] ?? 0;
        const nextRank = ATTENDANCE_RANK[nextStatus] ?? 0;
        if (nextRank > prevRank) {
            byCharId.set(cid, r);
        }
    }
    return [...byCharId.values()];
}

function isActiveSessionStatus(status) {
    const s = String(status || '').trim().toLowerCase();
    return s === 'waiting' || s === 'in_progress';
}

function dedupeLearningSessions(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const sorted = rows
        .map((row, idx) => ({ row, idx }))
        .filter((item) => item.row)
        .sort((a, b) => {
            const rankA = isActiveSessionStatus(a.row.status) ? 0 : 1;
            const rankB = isActiveSessionStatus(b.row.status) ? 0 : 1;
            if (rankA !== rankB) return rankA - rankB;
            return a.idx - b.idx;
        });
    const seenSessionIds = new Set();
    const seenStudentSpell = new Set();
    const out = [];
    for (const { row: s } of sorted) {
        const sid = String(s.session_id ?? s.sessionId ?? '').trim();
        if (sid) {
            if (seenSessionIds.has(sid)) continue;
            seenSessionIds.add(sid);
        }
        const stuId = normalizeCharId(s.student_character_id ?? s.studentCharacterId);
        const spellKey = String(s.spell_id ?? s.spellId ?? '').trim().toLowerCase();
        if (stuId && spellKey) {
            const pairKey = `${stuId}:${spellKey}`;
            if (seenStudentSpell.has(pairKey)) continue;
            seenStudentSpell.add(pairKey);
        }
        out.push(s);
    }
    return out;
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
    getRolesApi = () => null,
    isStaffFn = null,
    getOnlinePlayerByCharId = () => null,
    getOnlinePlayers = null,
    nowFn = () => new Date(),
    logger = { info() {}, warn() {}, debug() {} },
    events = null,
    professionsCatalog = null,
    professionsConfigPath = null,
} = {}) {
    function checkIsStaff(player) {
        try {
            if (typeof isStaffFn === 'function') return Boolean(isStaffFn(player));
            const roles = getRolesApi?.();
            if (typeof roles?.isStaff === 'function') return Boolean(roles.isStaff(player));
        } catch (_) {}
        return false;
    }

    async function expireStaleSafe() {
        if (typeof database?.expireStaleLearningSessions !== 'function') return 0;
        try {
            return Number(await database.expireStaleLearningSessions()) || 0;
        } catch (_) {
            return 0;
        }
    }

    function formatSessionRow(s) {
        const status = String(s.status || 'waiting');
        return {
            sessionId: s.session_id,
            offeringId: s.offering_id ? Number(s.offering_id) : null,
            lessonId: s.lesson_id || null,
            spellId: s.spell_id,
            studentCharacterId: normalizeCharId(s.student_character_id),
            studentName: s.student_name,
            isPractice: Boolean(s.is_practice),
            attemptsUsed: Number(s.attempts_used || 0),
            maxAttempts: Number(s.max_attempts || 3),
            status,
            isActive: isActiveSessionStatus(status),
            lastReason: s.last_reason || '',
            expiresAt: s.expires_at || null,
            createdAt: s.created_at || null,
        };
    }
    const seasonCfg = config.season || {};
    const termId = String(seasonCfg.termId || '2000-2001-s1');
    const makeupCfg = config.makeup || { pagesPerSeason: 6, weeklyLimitPerSubject: 1, tutorAvailable: true, tutorLabel: 'Monitoria de Reposições' };
    const minigameCfg = config.minigame || {};
    const pointsCfg = config.points || { teacherMaxPerAward: 25, teacherMaxPerDeduct: 25, teacherDailyLimit: 150, studentWeeklyCap: 60 };
    const loadedProfessions = Array.isArray(professionsCatalog) && professionsCatalog.length > 0
        ? professionsCatalog
        : loadProfessionsCatalog(professionsConfigPath);
    const professionsById = new Map(loadedProfessions.map((p) => [String(p.id).toLowerCase(), p]));

    function listProfessionsCatalog() {
        return loadedProfessions.map((p) => ({ ...p }));
    }

    async function getProfession(playerOrCharId) {
        const charId = typeof playerOrCharId === 'number'
            ? Number(playerOrCharId)
            : Number(getActiveChar(playerOrCharId)?.id || playerOrCharId?.characterId || 0);
        if (!charId || typeof database.getProfession !== 'function') return null;
        const row = await database.getProfession(charId);
        if (!row) return null;
        const id = String(row.profession_id || '').toLowerCase();
        const def = professionsById.get(id);
        return {
            characterId: Number(row.character_id || charId),
            id,
            label: String(row.profession_label || def?.label || id),
            category: String(row.profession_category || def?.category || ''),
            description: String(def?.description || ''),
            reason: String(row.reason || ''),
            updatedAt: row.updated_at || null,
        };
    }

    async function setProfession(actor, { characterId, professionId, reason = '' } = {}) {
        const charId = Math.trunc(Number(characterId || 0));
        if (!charId) return { ok: false, reason: 'invalid_character', message: 'ID de personagem inválido.' };
        const key = String(professionId || '').trim().toLowerCase();
        const def = professionsById.get(key);
        if (!def) {
            return { ok: false, reason: 'invalid_profession', message: `Profissão desconhecida: ${key || '(vazia)'}.` };
        }
        const before = await getProfession(charId);
        const actorCharId = Number(getActiveChar(actor)?.id || 0) || null;
        await database.upsertProfession({
            characterId: charId,
            professionId: def.id,
            professionLabel: def.label,
            professionCategory: def.category || '',
            assignedBy: actorCharId,
            reason: String(reason || '').slice(0, 240),
        });
        const after = await getProfession(charId);
        events?.emit?.('viccs:classes:professionChanged', {
            characterId: charId,
            before,
            after,
        });
        return { ok: true, before, after };
    }

    async function clearProfession(actor, { characterId } = {}) {
        const charId = Math.trunc(Number(characterId || 0));
        if (!charId) return { ok: false, reason: 'invalid_character', message: 'ID de personagem inválido.' };
        const before = await getProfession(charId);
        if (typeof database.deleteProfession === 'function') {
            await database.deleteProfession(charId);
        }
        events?.emit?.('viccs:classes:professionChanged', {
            characterId: charId,
            before,
            after: null,
        });
        return { ok: true, before, after: null };
    }

    function getActiveChar(player) {
        const core = getCoreApi?.();
        return core?.characters?.active?.(player) || null;
    }

    function resolveOnlinePlayer(charId) {
        const targetId = normalizeCharId(charId);
        if (!targetId) return null;
        try {
            const direct = getOnlinePlayerByCharId(targetId) || getOnlinePlayerByCharId(String(targetId));
            if (direct && direct.connected !== false) return direct;
        } catch (_) {}
        if (typeof getOnlinePlayers === 'function') {
            try {
                const players = getOnlinePlayers() || [];
                for (const p of players) {
                    if (!p || p.connected === false) continue;
                    const active = getActiveChar(p);
                    const activeId = normalizeCharId(active?.id ?? active?.character_id ?? active?.characterId);
                    if (activeId === targetId) return p;
                    const fallbackId = normalizeCharId(p.characterId ?? p.character_id ?? p.character?.id ?? p._char?.id);
                    if (fallbackId === targetId) return p;
                }
            } catch (_) {}
        }
        return null;
    }

    async function isTeacher(playerOrCharId) {
        const charId = typeof playerOrCharId === 'number'
            ? Number(playerOrCharId)
            : Number(getActiveChar(playerOrCharId)?.id || playerOrCharId?.characterId || 0);
        if (!charId) return false;
        const row = await database.getTeacher(charId);
        return Boolean(row && Number(row.active) === 1);
    }

    async function getTeacherRecord(playerOrCharId) {
        const charId = typeof playerOrCharId === 'number'
            ? Number(playerOrCharId)
            : Number(getActiveChar(playerOrCharId)?.id || playerOrCharId?.characterId || 0);
        if (!charId) return null;
        const row = await database.getTeacher(charId);
        if (!row || Number(row.active) !== 1) return null;
        return {
            characterId: Number(row.character_id),
            displayName: String(row.display_name || ''),
            subjects: parseJsonSafe(row.subjects_json, []),
            officeRoom: String(row.office_room || ''),
            active: true,
        };
    }

    async function assignTeacher(actor, spec = {}) {
        const charId = Number(spec.characterId || 0);
        if (!charId) return { ok: false, reason: 'invalid_character', message: 'ID de personagem inválido.' };
        const before = await getTeacherRecord(charId);
        const active = spec.active !== false;
        const rawSubjects = Array.isArray(spec.subjects) ? spec.subjects : [];
        const cleanSubjects = rawSubjects.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8);
        const teacher = await database.upsertTeacher({
            characterId: charId,
            accountId: spec.accountId || null,
            displayName: String(spec.displayName || before?.displayName || 'Professor'),
            subjects: cleanSubjects,
            officeRoom: String(spec.officeRoom || before?.officeRoom || ''),
            bio: String(spec.bio || ''),
            eraId: String(spec.eraId || 'post-war-2000s'),
            active,
            assignedBy: Number(getActiveChar(actor)?.id || 0) || null,
        });
        const after = active ? {
            characterId: Number(teacher?.character_id || charId),
            displayName: String(teacher?.display_name || spec.displayName || ''),
            subjects: parseJsonSafe(teacher?.subjects_json, cleanSubjects),
            active: true,
        } : null;
        events?.emit?.('viccs:classes:teacherChanged', {
            characterId: charId,
            active: Boolean(teacher?.active),
            before,
            after,
        });
        return { ok: true, teacher, before, after };
    }

    async function buildStudentState(player) {
        const now = nowFn();
        const char = getActiveChar(player) || {};
        const charId = Number(char.id || player?.characterId || 0);
        const academicYear = Math.max(1, Math.min(7, Number(char.academicYear || player?.academicYear || 1)));
        const house = String(char.house || player?.house || 'unaffiliated').toLowerCase();

        const [subjects, lessons, offerings, enrollments, completions, makeups, pointEntries, teachers, xpProfile, standings, profession, teacherRow] = await Promise.all([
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
            charId ? getProfession(charId).catch(() => null) : null,
            charId ? getTeacherRecord(charId).catch(() => null) : null,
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
                    icon: l.icon || subj.icon || '',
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
                isTeacher: Boolean(teacherRow),
                profession: profession ? { id: profession.id, label: profession.label, category: profession.category } : null,
                roles: [
                    ...(teacherRow ? [{
                        kind: 'teacher',
                        label: 'Professor(a)',
                        detail: teacherRow.subjects?.length ? teacherRow.subjects.join(', ') : 'Corpo docente',
                    }] : []),
                    ...(profession ? [{
                        kind: 'profession',
                        label: profession.label,
                        detail: profession.category || '',
                    }] : []),
                ],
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
        await expireStaleSafe();
        const [subjects, lessons, offerings, sessions] = await Promise.all([
            database.listSubjects(),
            database.listLessons(),
            database.listOfferings({ includeCancelled: true }),
            database.listLearningSessionsForTeacher(teacherCharId),
        ]);
        const subjectById = new Map(subjects.map((s) => [s.id, s]));
        const lessonById = new Map(lessons.map((l) => [l.id, l]));

        const enrichedOfferings = [];
        const seenOfferingIds = new Set();
        for (const o of offerings) {
            const offeringNumericId = Number(o.id);
            if (seenOfferingIds.has(offeringNumericId)) continue;
            seenOfferingIds.add(offeringNumericId);
            const rosterRaw = await database.listEnrollmentsForOffering(o.id);
            const roster = dedupeRosterEntries(rosterRaw);
            const subj = subjectById.get(o.subject_id);
            const lesson = lessonById.get(o.lesson_id);
            enrichedOfferings.push({
                id: offeringNumericId,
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
                    characterId: normalizeCharId(r.character_id),
                    characterName: r.character_name,
                    house: r.house,
                    houseLabel: HOUSE_LABELS_PT[r.house] || r.house,
                    academicYear: Number(r.academic_year),
                    attendanceStatus: r.attendance_status,
                })),
            });
        }

        const dedupedSessions = dedupeLearningSessions(sessions);
        const formattedSessions = dedupedSessions.map(formatSessionRow);
        const activeSessions = formattedSessions.filter((s) => s.isActive);
        const historySessions = formattedSessions.filter((s) => !s.isActive);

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
                    icon: l.icon || null,
                    displayIcon: l.icon || subj?.icon || '',
                    archived: Boolean(Number(l.archived || 0)),
                    academicYear: Number(l.academic_year),
                    lessonNumber: Number(l.lesson_number),
                    title: l.title,
                    description: l.description || '',
                    spellId: l.spell_id || null,
                };
            }),
            iconCatalog: LESSON_ICON_CATALOG.map((item) => ({ ...item })),
            rooms: Array.isArray(config.rooms) ? config.rooms : [],
            spellCatalog,
            offerings: enrichedOfferings,
            pointsLimits: {
                maxPerAward: Number(pointsCfg.teacherMaxPerAward) || 25,
                maxPerDeduct: Number(pointsCfg.teacherMaxPerDeduct) || 25,
            },
            defaultMaxAttempts: Math.max(1, Math.min(5, Number(minigameCfg.defaultMaxAttempts) || 3)),
            sessions: formattedSessions,
            activeSessions,
            historySessions,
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
        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'offering_created',
                offeringId: Number(offering?.id || 0),
                subjectId,
                lessonId,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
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
        const nextAcademicYear = payload.academicYear !== undefined
            ? Math.max(1, Math.min(7, Number(payload.academicYear) || Number(existing.academic_year) || 1))
            : Number(existing.academic_year) || 1;
        const nextAllowedHouses = payload.allowedHouses !== undefined
            ? normalizeAllowedHouses(payload.allowedHouses)
            : normalizeAllowedHouses(existing.allowed_houses_json);
        const updated = await database.updateOffering(id, {
            subjectId: payload.subjectId || existing.subject_id,
            lessonId: payload.lessonId || existing.lesson_id,
            academicYear: nextAcademicYear,
            startsAt: startsAt || existing.starts_at,
            durationMinutes: payload.durationMinutes || existing.duration_minutes,
            room: payload.room || existing.room,
            allowedHouses: nextAllowedHouses,
            maxSeats: payload.maxSeats || existing.max_seats,
            materialsText: payload.materialsText !== undefined ? payload.materialsText : existing.materials_text,
            status: existing.status,
            cancelReason: existing.cancel_reason,
        });
        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'offering_updated',
                offeringId: Number(id),
                subjectId: updated?.subject_id || existing.subject_id,
                lessonId: updated?.lesson_id || existing.lesson_id,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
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
        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'offering_cancelled',
                offeringId: Number(id),
                subjectId: existing.subject_id,
                lessonId: existing.lesson_id,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
        return { ok: true, offering: updated };
    }

    async function createLesson(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;

        const title = String(payload.title || '').trim().slice(0, 140);
        if (!title) return { ok: false, reason: 'missing_title', message: 'O título da aula não pode ficar vazio.' };

        const subjectId = String(payload.subjectId || '').trim();
        if (!subjectId) return { ok: false, reason: 'missing_subject', message: 'Selecione uma matéria válida.' };
        const subjects = await database.listSubjects();
        if (subjects.length > 0 && !subjects.some((s) => s.id === subjectId)) {
            return { ok: false, reason: 'invalid_subject', message: `Matéria desconhecida: ${subjectId}.` };
        }

        const iconCheck = validateLessonIcon(payload.icon);
        if (!iconCheck.ok) return iconCheck;

        const academicYear = Math.max(1, Math.min(7, Number(payload.academicYear) || 1));
        const lessonNumber = Math.max(1, Math.min(30, Number(payload.lessonNumber) || 1));
        const description = String(payload.description || '').trim().slice(0, 400);
        const rawSpell = payload.spellId;
        const spellId = rawSpell && String(rawSpell).trim() ? String(rawSpell).trim().slice(0, 64) : null;

        let lessonId = sanitizeLessonIdSlug(payload.lessonId || payload.id || '');
        if (!lessonId) {
            lessonId = sanitizeLessonIdSlug(`${subjectId}-${academicYear}-${lessonNumber}-${crypto.randomBytes(2).toString('hex')}`);
        }
        if (typeof database.getLesson === 'function') {
            const clash = await database.getLesson(lessonId);
            if (clash) {
                return { ok: false, reason: 'lesson_exists', message: `Já existe uma aula com o ID "${lessonId}".` };
            }
        }

        const created = await database.createLesson({
            id: lessonId,
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
            icon: iconCheck.value,
            sortOrder: lessonNumber * 10,
        });
        const after = {
            id: created?.id || lessonId,
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
            icon: iconCheck.value,
            archived: false,
        };

        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.lesson.create',
                actorCharacterId: Number(gate.teacher.character_id),
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: null,
                reason: `Nova aula criada no programa: ${after.id}`,
                before: null,
                after,
            });
        } catch (_) {}

        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'create',
                lessonId: after.id,
                subjectId,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
        logger?.info?.(`[classes:lesson:create] aula=${after.id} por char=#${gate.teacher.character_id} titulo="${title}"`);
        return { ok: true, message: `Aula "${title}" adicionada ao programa escolar.`, lesson: after };
    }

    async function updateLesson(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const lessonId = String(payload.lessonId || payload.id || '').trim();
        if (!lessonId) return { ok: false, reason: 'missing_lesson_id', message: 'Aula do programa não informada.' };
        const existing = await database.getLesson(lessonId);
        if (!existing) return { ok: false, reason: 'lesson_not_found', message: 'Aula do programa não encontrada.' };
        if (Number(existing.archived || 0) === 1) {
            return { ok: false, reason: 'lesson_archived', message: 'Esta aula foi arquivada e não pode ser editada.' };
        }

        const title = String(payload.title ?? existing.title).trim().slice(0, 140);
        if (!title) return { ok: false, reason: 'missing_title', message: 'O título da aula não pode ficar vazio.' };
        const description = String(payload.description ?? existing.description ?? '').trim().slice(0, 400);
        const subjectId = String(payload.subjectId || existing.subject_id).trim();
        const subjects = await database.listSubjects();
        if (subjects.length > 0 && !subjects.some((s) => s.id === subjectId)) {
            return { ok: false, reason: 'invalid_subject', message: `Matéria desconhecida: ${subjectId}.` };
        }

        const iconCheck = validateLessonIcon(payload.icon);
        if (!iconCheck.ok) return iconCheck;
        const icon = iconCheck.specified ? iconCheck.value : (existing.icon || null);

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
            icon: existing.icon || null,
        };
        const updated = await database.updateLesson(lessonId, {
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
            icon,
        });
        const after = {
            id: updated?.id || lessonId,
            subjectId,
            academicYear,
            lessonNumber,
            title,
            description,
            spellId,
            icon,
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
                action: 'update',
                lessonId,
                subjectId,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
        logger?.info?.(`[classes:lesson:update] aula=${lessonId} por char=#${gate.teacher.character_id} titulo="${title}"`);
        return { ok: true, message: `Aula "${title}" atualizada no programa escolar.`, lesson: after };
    }

    async function deleteLesson(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const lessonId = String(payload.lessonId || payload.id || '').trim();
        if (!lessonId) return { ok: false, reason: 'missing_lesson_id', message: 'Aula do programa não informada.' };
        const existing = await database.getLesson(lessonId);
        if (!existing) return { ok: false, reason: 'lesson_not_found', message: 'Aula do programa não encontrada.' };
        if (Number(existing.archived || 0) === 1) {
            return { ok: false, reason: 'already_archived', message: 'Esta aula já está arquivada.' };
        }

        await database.archiveLesson(lessonId);
        const before = {
            id: existing.id,
            subjectId: existing.subject_id,
            title: existing.title,
            archived: false,
        };
        const after = {
            id: existing.id,
            subjectId: existing.subject_id,
            title: existing.title,
            archived: true,
        };

        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.lesson.archive',
                actorCharacterId: Number(gate.teacher.character_id),
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: null,
                reason: `Aula arquivada do programa (soft-delete): ${lessonId}`,
                before,
                after,
            });
        } catch (_) {}

        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'archive',
                lessonId,
                subjectId: existing.subject_id,
                actorCharacterId: Number(gate.teacher.character_id),
            });
        } catch (_) {}
        logger?.info?.(`[classes:lesson:archive] aula=${lessonId} por char=#${gate.teacher.character_id} titulo="${existing.title}"`);
        return { ok: true, message: `Aula "${existing.title}" removida (arquivada) do programa escolar.`, lesson: after };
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
                    player: resolveOnlinePlayer(studentCharId),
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
        const teacherCharId = Number(gate.teacher.character_id);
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

        await expireStaleSafe();

        const spellsApi = getSpellsApi?.();
        const catalog = spellsApi?.spells?.getCatalog ? spellsApi.spells.getCatalog() : [];
        const spellMeta = catalog.find((s) => String(s.id).toLowerCase() === spellId.toLowerCase()) || { id: spellId, name: spellId, category: 'Utilitária' };
        const spellKey = String(spellMeta.id || '').trim().toLowerCase();
        const pathPoints = resolveSpellPath(spellMeta.id, spellMeta.category, pathsConfig);
        const expiresAt = toSqlDateTime(nowFn().getTime() + (Number(minigameCfg.sessionTtlSeconds) || 180) * 1000);

        const roster = offeringId ? dedupeRosterEntries(await database.listEnrollmentsForOffering(offeringId)) : [];
        const existingTeacherSessions = typeof database.listLearningSessionsForTeacher === 'function'
            ? await database.listLearningSessionsForTeacher(teacherCharId)
            : [];
        const created = [];
        const offlineStudentIds = [];
        const emitFailedStudentIds = [];
        const replacedSessionIds = [];
        let deliveredCount = 0;

        for (const sid of studentIds) {
            const studentPlayer = resolveOnlinePlayer(sid);
            if (!studentPlayer || studentPlayer.connected === false || typeof studentPlayer.emit !== 'function') {
                offlineStudentIds.push(sid);
                logger?.warn?.(`[viccs-classes][minigame:start] aluno offline ou nao localizado char=#${sid} spell=${spellMeta.id} (nenhuma sessao criada)`);
                continue;
            }

            // Substitui/cancela sessão travada ativa do mesmo (student_character_id, spell_id)
            const activeToReplace = (Array.isArray(existingTeacherSessions) ? existingTeacherSessions : []).filter((s) =>
                s &&
                normalizeCharId(s.student_character_id ?? s.studentCharacterId) === sid &&
                String(s.spell_id ?? s.spellId ?? '').trim().toLowerCase() === spellKey &&
                isActiveSessionStatus(s.status),
            );
            for (const old of activeToReplace) {
                const oldSid = String(old.session_id ?? old.sessionId ?? '').trim();
                if (!oldSid) continue;
                if (typeof database.updateLearningSession === 'function') {
                    await database.updateLearningSession(oldSid, {
                        attemptsUsed: Number(old.attempts_used ?? old.attemptsUsed ?? 0),
                        status: 'cancelled',
                        lastReason: 'replaced_by_new_session',
                    });
                } else if (typeof database.cancelLearningSession === 'function') {
                    await database.cancelLearningSession(oldSid, teacherCharId, { isStaff: checkIsStaff(player) });
                }
                replacedSessionIds.push(oldSid);
            }

            const rosterEntry = roster.find((r) => normalizeCharId(r.character_id) === sid);
            const activeStudentChar = getActiveChar(studentPlayer);
            const studentName = rosterEntry?.character_name || activeStudentChar?.name || studentPlayer?.nickname || `Aluno #${sid}`;
            const alreadyLearned = (spellsApi?.spells?.hasSpell)
                ? await spellsApi.spells.hasSpell(studentPlayer, spellMeta.id).catch(() => false)
                : false;
            const sessionId = `mg_${crypto.randomBytes(6).toString('hex')}`;
            const row = await database.createLearningSession({
                sessionId,
                offeringId,
                lessonId,
                spellId: spellMeta.id,
                teacherCharacterId: teacherCharId,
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
            let delivered = false;
            let deliveryReason = 'emit_failed';
            try {
                studentPlayer.emit('viccs:classes:minigame:start', JSON.stringify(startPacket));
                delivered = true;
                deliveryReason = 'ok';
                deliveredCount += 1;
                logger?.info?.(`[viccs-classes][minigame:start] emitido char=#${sid} player=#${studentPlayer.id ?? '?'} session=${sessionId} spell=${spellMeta.id} practice=${Boolean(alreadyLearned)}`);
            } catch (err) {
                emitFailedStudentIds.push(sid);
                logger?.warn?.(`[viccs-classes][minigame:start] falha ao emitir char=#${sid} session=${sessionId}: ${err instanceof Error ? err.message : String(err)}`);
                if (typeof database.updateLearningSession === 'function') {
                    await database.updateLearningSession(sessionId, {
                        attemptsUsed: 0,
                        status: 'cancelled',
                        lastReason: 'emit_failed',
                    }).catch(() => {});
                }
            }
            const effectiveStatus = delivered ? 'waiting' : 'cancelled';
            created.push({ ...row, status: effectiveStatus, startPacket, delivered, deliveryReason });
            events?.emit?.('viccs:classes:minigame:sessionUpdated', {
                teacherCharacterId: teacherCharId,
                sessionId,
                offeringId,
                spellId: spellMeta.id,
                studentCharacterId: sid,
                studentName,
                isPractice: Boolean(alreadyLearned),
                status: effectiveStatus,
                attemptsUsed: 0,
                maxAttempts,
                lastReason: delivered ? '' : 'emit_failed',
            });
        }

        if (created.length === 0 && offlineStudentIds.length > 0) {
            return {
                ok: false,
                reason: 'no_online_students',
                message: `Nenhum aluno selecionado está online (${offlineStudentIds.length} offline). Nenhuma sessão criada.`,
                sessions: [],
                totalRequested: studentIds.length,
                deliveredCount: 0,
                offlineStudentIds,
                emitFailedStudentIds,
                replacedSessionIds,
            };
        }

        return {
            ok: true,
            sessions: created,
            totalRequested: studentIds.length,
            deliveredCount,
            offlineStudentIds,
            emitFailedStudentIds,
            replacedSessionIds,
        };
    }

    async function cancelLearningSession(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const teacherCharId = Number(gate.teacher.character_id);
        const sessionId = String(payload.sessionId || '').trim();
        if (!sessionId) return { ok: false, reason: 'missing_session_id', message: 'Sessão não informada.' };
        const existing = await database.getLearningSession(sessionId);
        if (!existing) return { ok: false, reason: 'session_not_found', message: 'Sessão não encontrada.' };
        const isStaff = checkIsStaff(player);
        const isOwner = Number(existing.teacher_character_id) === teacherCharId;
        if (!isOwner && !isStaff) {
            return { ok: false, reason: 'forbidden', message: 'Você não pode cancelar a sessão de outro professor.' };
        }
        if (!isActiveSessionStatus(existing.status)) {
            return { ok: false, reason: 'session_not_active', message: 'Apenas sessões ativas podem ser canceladas.' };
        }
        const updated = await database.cancelLearningSession(sessionId, teacherCharId, { isStaff });
        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.minigame.cancel',
                actorCharacterId: teacherCharId,
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: Number(existing.student_character_id) || null,
                reason: `Sessão de minigame cancelada: ${sessionId}`,
                before: { sessionId, status: existing.status },
                after: { sessionId, status: updated?.status || 'cancelled', lastReason: 'cancelled_by_teacher' },
            });
        } catch (_) {}
        const evt = {
            teacherCharacterId: Number(existing.teacher_character_id),
            sessionId,
            offeringId: existing.offering_id ? Number(existing.offering_id) : null,
            studentCharacterId: normalizeCharId(existing.student_character_id),
            studentName: existing.student_name,
            spellId: existing.spell_id,
            status: updated?.status || 'cancelled',
            isActive: false,
            attemptsUsed: Number(updated?.attempts_used ?? existing.attempts_used ?? 0),
            maxAttempts: Number(updated?.max_attempts ?? existing.max_attempts ?? 3),
            lastReason: 'cancelled_by_teacher',
        };
        events?.emit?.('viccs:classes:minigame:sessionUpdated', evt);
        const studentPlayer = resolveOnlinePlayer(existing.student_character_id);
        if (studentPlayer && typeof studentPlayer.emit === 'function') {
            try {
                studentPlayer.emit('viccs:classes:minigame:result', JSON.stringify({
                    sessionId,
                    spellId: existing.spell_id,
                    status: 'cancelled',
                    passed: false,
                    reason: 'cancelled_by_teacher',
                    message: 'Esta sessão de aprendizado foi encerrada pelo professor.',
                }));
            } catch (_) {}
        }
        return { ok: true, message: 'Sessão cancelada com sucesso.', session: updated ? formatSessionRow(updated) : evt };
    }

    async function deleteLearningSession(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const teacherCharId = Number(gate.teacher.character_id);
        const sessionId = String(payload.sessionId || '').trim();
        if (!sessionId) return { ok: false, reason: 'missing_session_id', message: 'Sessão não informada.' };
        const existing = await database.getLearningSession(sessionId);
        if (!existing) return { ok: false, reason: 'session_not_found', message: 'Sessão não encontrada.' };
        const isStaff = checkIsStaff(player);
        const isOwner = Number(existing.teacher_character_id) === teacherCharId;
        if (!isOwner && !isStaff) {
            return { ok: false, reason: 'forbidden', message: 'Você não pode remover a sessão de outro professor.' };
        }
        const deleted = await database.deleteLearningSession(sessionId, teacherCharId, { isStaff });
        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.minigame.delete',
                actorCharacterId: teacherCharId,
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: Number(existing.student_character_id) || null,
                reason: `Sessão de minigame removida: ${sessionId}`,
                before: { sessionId, status: existing.status, spellId: existing.spell_id },
                after: null,
            });
        } catch (_) {}
        return { ok: true, deleted, sessionId, message: 'Sessão removida do painel.' };
    }

    async function purgeExpiredSessions(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const teacherCharId = Number(gate.teacher.character_id);
        const isStaff = checkIsStaff(player);
        await expireStaleSafe();
        const deleted = await database.purgeExpiredSessions(teacherCharId, { isStaff: Boolean(payload.all && isStaff) });
        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.minigame.purge_expired',
                actorCharacterId: teacherCharId,
                actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                targetCharacterId: null,
                reason: `Limpeza de sessões expiradas/canceladas (${deleted})`,
                before: null,
                after: { deleted },
            });
        } catch (_) {}
        return {
            ok: true,
            deleted,
            message: deleted > 0
                ? `${deleted} sessão(ões) expirada(s)/cancelada(s) removida(s).`
                : 'Nenhuma sessão expirada ou cancelada para limpar.',
        };
    }

    async function resendLearningSession(player, payload = {}) {
        const gate = await assertTeacher(player);
        if (!gate.ok) return gate;
        const teacherCharId = Number(gate.teacher.character_id);
        const sessionId = String(payload.sessionId || '').trim();
        if (!sessionId) return { ok: false, reason: 'missing_session_id', message: 'Sessão não informada.' };
        const existing = await database.getLearningSession(sessionId);
        if (!existing) return { ok: false, reason: 'session_not_found', message: 'Sessão não encontrada.' };
        const isStaff = checkIsStaff(player);
        const isOwner = Number(existing.teacher_character_id) === teacherCharId;
        if (!isOwner && !isStaff) {
            return { ok: false, reason: 'forbidden', message: 'Você não pode reenviar a sessão de outro professor.' };
        }
        const res = await startLessonMinigame(player, {
            offeringId: existing.offering_id || null,
            lessonId: existing.lesson_id || null,
            spellId: existing.spell_id,
            studentCharacterIds: [normalizeCharId(existing.student_character_id)],
            maxAttempts: Number(payload.maxAttempts || existing.max_attempts || minigameCfg.defaultMaxAttempts || 3),
        });
        if (res.ok) {
            try {
                await getAuditApi?.()?.record?.({
                    resource: 'viccs-classes',
                    action: 'classes.minigame.resend',
                    actorCharacterId: teacherCharId,
                    actorName: String(gate.teacher.display_name || gate.char?.name || 'Professor'),
                    targetCharacterId: normalizeCharId(existing.student_character_id) || null,
                    reason: `Minigame reenviado a partir da sessão ${sessionId}`,
                    before: { sessionId, status: existing.status },
                    after: { newSessionId: res.sessions[0]?.session_id || null, deliveredCount: res.deliveredCount },
                });
            } catch (_) {}
            return {
                ...res,
                message: res.deliveredCount > 0
                    ? `Minigame de ${existing.spell_id} reenviado para ${existing.student_name}.`
                    : `Falha ao entregar minigame para ${existing.student_name}.`,
            };
        }
        return res;
    }

    async function reactivateArchivedLessons(player) {
        const gate = await assertTeacher(player);
        const isStaff = checkIsStaff(player);
        if (!gate.ok && !isStaff) return gate;
        const actorChar = gate.char || getActiveChar(player);
        const actorCharId = Number(gate.teacher?.character_id || actorChar?.id || 0) || null;
        const actorName = String(gate.teacher?.display_name || actorChar?.name || player?.nickname || 'Staff');
        const restored = await database.reactivateArchivedLessons();
        const affected = Number(restored?.affected || 0);
        try {
            await getAuditApi?.()?.record?.({
                resource: 'viccs-classes',
                action: 'classes.lesson.reactivate_all',
                actorCharacterId: actorCharId,
                actorName,
                targetCharacterId: null,
                reason: `Reativação das aulas padrão arquivadas (${affected})`,
                before: null,
                after: { affected },
            });
        } catch (_) {}
        try {
            events?.emit?.('viccs:classes:curriculumUpdated', {
                action: 'reactivate_all',
                affected,
                actorCharacterId: actorCharId,
            });
        } catch (_) {}
        logger?.info?.(`[classes:lesson:reactivateAll] afetadas=${affected} por char=#${actorCharId ?? 'none'}`);
        return {
            ok: true,
            affected,
            message: affected > 0
                ? `${affected} aula(s) padrão reativada(s) no programa escolar.`
                : 'Nenhuma aula arquivada para reativar.',
        };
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

        const teacherPlayer = resolveOnlinePlayer(Number(session.teacher_character_id));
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
        getTeacherRecord,
        assignTeacher,
        listProfessionsCatalog,
        getProfession,
        setProfession,
        clearProfession,
        buildStudentState,
        buildTeacherState,
        enrollStudent,
        unenrollStudent,
        requestMakeup,
        createOffering,
        updateOffering,
        cancelOffering,
        createLesson,
        updateLesson,
        deleteLesson,
        reactivateArchivedLessons,
        markAttendance,
        awardHousePoints,
        startLessonMinigame,
        cancelLearningSession,
        deleteLearningSession,
        purgeExpiredSessions,
        resendLearningSession,
        submitMinigameAttempt,
        resolveSpellPath: (spellId, category) => resolveSpellPath(spellId, category, pathsConfig),
    });
}

module.exports = {
    createClassesService,
    evaluateMinigameAttempt,
    resolveSpellPath,
    loadProfessionsCatalog,
    validateLessonIcon,
    dedupeRosterEntries,
    dedupeLearningSessions,
    isActiveSessionStatus,
    LESSON_ICON_CATALOG,
    ALLOWED_LESSON_ICON_URLS,
    DEFAULT_PROFESSIONS,
    HOUSE_LABELS_PT,
};

