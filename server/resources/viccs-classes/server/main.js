// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Resource viccs-classes (Servidor)
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createClassesDatabase } = require('./database');
const { createClassesService } = require('./service');

const RESOURCE_NAME = 'viccs-classes';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const Mysql = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const Houses = Imports.get('hmp-houses');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const ViccsSpells = Imports.get('viccs-spells');

const logger = Hmp.logger.create(RESOURCE_NAME);
const defaultConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'default.json'), 'utf8'));
let config;
try {
    config = ViccsCore?.config?.load ? ViccsCore.config.load(RESOURCE_NAME, defaultConfig) : defaultConfig;
} catch (err) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${err instanceof Error ? err.message : String(err)}`);
    config = defaultConfig;
}
const pathsConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'spell-paths.json'), 'utf8'));

function getOnlinePlayersList() {
    try {
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
            const list = PlayerManager.getAll();
            return Array.isArray(list) ? list : [];
        }
        return [];
    } catch (_) {
        return [];
    }
}

function getOnlinePlayerById(playerId) {
    const pid = Math.trunc(Number(playerId));
    if (!Number.isFinite(pid) || pid <= 0) return null;
    try {
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function') {
            const direct = PlayerManager.getById(pid);
            if (direct && direct.connected !== false) return direct;
        }
    } catch (_) {}
    const list = getOnlinePlayersList();
    return list.find((p) => Number(p?.id || 0) === pid && p?.connected !== false) || null;
}

function getOnlinePlayerByCharId(charId) {
    const targetId = Math.trunc(Number(charId));
    if (!Number.isFinite(targetId) || targetId <= 0) return null;
    const players = getOnlinePlayersList();
    for (const p of players) {
        if (!p || p.connected === false) continue;
        try {
            const active = Core?.characters?.active?.(p);
            const activeId = Math.trunc(Number(active?.id ?? active?.character_id ?? active?.characterId ?? 0));
            if (activeId === targetId) return p;
        } catch (_) {}
    }
    for (const p of players) {
        if (!p || p.connected === false) continue;
        const fallbackId = Math.trunc(Number(p.characterId ?? p.character_id ?? p.character?.id ?? p._char?.id ?? 0));
        if (fallbackId === targetId) return p;
    }
    return null;
}

const database = createClassesDatabase({ mysql: Mysql, logger });
const service = createClassesService({
    database,
    config,
    pathsConfig,
    getCoreApi: () => Core,
    getSpellsApi: () => ViccsSpells,
    getHousesApi: () => Houses,
    getXpApi: () => ViccsCore?.xp || null,
    getAuditApi: () => ViccsCore?.audit || null,
    getRolesApi: () => ViccsCore?.roles || null,
    getOnlinePlayerByCharId,
    getOnlinePlayers: getOnlinePlayersList,
    events: Events,
    logger,
});

function parsePayload(raw) {
    if (raw && typeof raw === 'object') return raw;
    try { return JSON.parse(raw || '{}'); } catch (_) { return {}; }
}

async function emitStudentState(player) {
    if (!player || player.connected === false) return;
    const state = await service.buildStudentState(player);
    try { player.emit('viccs:classes:studentState', JSON.stringify(state)); } catch (_) {}
}

function getSortingApi() {
    try { return Imports.get('viccs-sorting') || null; } catch (_) { return null; }
}

async function emitCeremonyStateToTeacher(player) {
    if (!player || player.connected === false) return;
    const isTch = await service.isTeacher(player);
    if (!isTch) return;
    const sortingApi = getSortingApi();
    if (!sortingApi?.ceremony?.queue?.getCeremonyView) return;
    const view = await sortingApi.ceremony.queue.getCeremonyView().catch(() => null);
    if (view) {
        try { player.emit('viccs:classes:ceremonyState', JSON.stringify(view)); } catch (_) {}
    }
}

async function emitTeacherState(player) {
    if (!player || player.connected === false) return;
    const state = await service.buildTeacherState(player);
    try { player.emit('viccs:classes:teacherState', JSON.stringify(state)); } catch (_) {}
    void emitCeremonyStateToTeacher(player).catch(() => {});
}

async function handleBookProviderAction(player, rawPayload = {}) {
    const body = parsePayload(rawPayload);
    const actionId = String(body.actionId || body.event || '').trim();
    const inner = body.payload && typeof body.payload === 'object' ? body.payload : body;
    let res = null;
    if (actionId === 'viccs:classes:enroll' || actionId === 'enroll') {
        res = await service.enrollStudent(player, inner.offeringId);
        ViccsUi?.notify?.(player, { title: 'Aulas Marcadas', message: res.message, tone: res.ok ? 'success' : 'warning' });
    } else if (actionId === 'viccs:classes:unenroll' || actionId === 'unenroll') {
        res = await service.unenrollStudent(player, inner.offeringId);
        ViccsUi?.notify?.(player, { title: 'Aulas Marcadas', message: res.message, tone: res.ok ? 'info' : 'warning' });
    } else if (actionId === 'viccs:classes:requestMakeup' || actionId === 'requestMakeup') {
        res = await service.requestMakeup(player, inner.lessonId);
        ViccsUi?.notify?.(player, { title: 'Caderno de Reposições', message: res.message, tone: res.ok ? 'success' : 'warning' });
    } else {
        logger.warn(`[book:provider-action] ação desconhecida: ${actionId || '(vazia)'}`);
        return { ok: false, reason: 'unknown_action', message: 'Ação acadêmica desconhecida.' };
    }
    await emitStudentState(player);
    return { ok: Boolean(res?.ok), reason: res?.reason || null, message: res?.message || '' };
}

function registerHubAndBook() {
    // Evolui o destino "classes" do Livro do Aluno
    if (ViccsUi?.book?.registerPageProvider) {
        ViccsUi.book.registerPageProvider({
            id: 'classes',
            resource: RESOURCE_NAME,
            title: 'Livro do Aluno',
            eyebrow: 'Vida Acadêmica em Hogwarts',
            order: 30,
            async resolve(player) {
                const char = Core?.characters?.active?.(player);
                if (!char?.id) return null;
                const studentState = await service.buildStudentState(player);
                return {
                    title: 'Livro do Aluno',
                    eyebrow: studentState.season.label,
                    badge: `${studentState.myClasses.summary.completed}/${studentState.myClasses.summary.totalGiven || studentState.myClasses.summary.totalProgram}`,
                    statusText: `Acompanhamento de aulas, horário semanal, inscrições e reposições · ${studentState.season.timezoneLabel}.`,
                    classesView: studentState,
                    stats: [
                        { label: 'Nível Bruxo', value: `Nv ${studentState.register.level}` },
                        { label: 'XP Total', value: `${studentState.register.xpTotal} XP` },
                        { label: 'Aulas Concluídas', value: `${studentState.myClasses.summary.completed}` },
                        { label: 'Reposições Restantes', value: `${studentState.makeup.pagesRemaining}/${studentState.makeup.pagesTotal}` },
                    ],
                    actions: [],
                };
            },
            onAction: (player, payload) => handleBookProviderAction(player, payload),
        });
    }

    // Destino "teacher" no Hub — visível EXCLUSIVAMENTE para professores validados no servidor
    if (ViccsUi?.hub?.registerDestination) {
        ViccsUi.hub.registerDestination({
            id: 'teacher',
            label: 'Painel do Professor',
            icon: 'fw://resources/viccs-classes/ui/assets/hl/UI_T_Category_WandFinalized.png',
            group: 'academic',
            order: 55,
            description: 'Turmas, aulas marcadas, chamada e ensino de feitiços',
            hiddenWhenUnavailable: true,
            visible: async (_ctx, player) => await service.isTeacher(player),
            available: async (_ctx, player) => {
                const ok = await service.isTeacher(player);
                return ok ? { ok: true } : { ok: false, reason: 'Acesso restrito a professores' };
            },
            action: { type: 'event', target: 'viccs:classes:openTeacher' },
            resource: RESOURCE_NAME,
        });
    }
}

// Eventos cliente -> servidor (100% validados no servidor)
Events.onClient('viccs:classes:requestStudent', (player) => { void emitStudentState(player).catch(() => {}); });
Events.onClient('viccs:classes:enroll', (player, raw) => {
    const p = parsePayload(raw);
    void service.enrollStudent(player, p.offeringId).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Aulas Marcadas', message: res.message, tone: res.ok ? 'success' : 'warning' });
        return emitStudentState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:unenroll', (player, raw) => {
    const p = parsePayload(raw);
    void service.unenrollStudent(player, p.offeringId).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Aulas Marcadas', message: res.message, tone: res.ok ? 'info' : 'warning' });
        return emitStudentState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:requestMakeup', (player, raw) => {
    const p = parsePayload(raw);
    void service.requestMakeup(player, p.lessonId).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Caderno de Reposições', message: res.message, tone: res.ok ? 'success' : 'warning' });
        return emitStudentState(player);
    }).catch(() => {});
});

function resolvePlayerFromEvent(payload) {
    if (!payload) return null;
    if (payload.player && typeof payload.player === 'object') return payload.player;
    const pid = Number(payload.playerId ?? payload.id ?? 0);
    if (pid > 0) return getOnlinePlayerById(pid);
    return null;
}

async function handleOpenTeacherRequest(player, source = 'client') {
    if (!player || player.connected === false) {
        logger.warn(`[teacher:open] recusado source=${source} reason=player_offline`);
        return { ok: false, reason: 'player_offline', message: 'Jogador indisponível.' };
    }
    const char = Core?.characters?.active?.(player) || null;
    const charId = Number(char?.id || 0) || null;
    logger.info(`[teacher:open] solicitado source=${source} player=#${player.id} char=#${charId ?? 'none'}`);
    try {
        const res = await service.buildTeacherState(player);
        if (!res?.ok) {
            const reason = String(res?.reason || 'forbidden');
            const message = String(res?.message || 'Acesso restrito a professores cadastrados.');
            logger.warn(`[teacher:open] recusado source=${source} player=#${player.id} char=#${charId ?? 'none'} reason=${reason} msg="${message}"`);
            try {
                ViccsUi?.notify?.(player, { title: 'Painel do Professor', message, tone: 'warning' });
            } catch (_) {}
            if (source === 'hub') {
                try { player.emit('viccs:ui:book:feedback', JSON.stringify({ message })); } catch (_) {}
            }
            return { ok: false, reason, message };
        }
        const offeringsCount = Array.isArray(res.offerings) ? res.offerings.length : 0;
        const lessonsCount = Array.isArray(res.lessons) ? res.lessons.length : 0;
        logger.info(`[teacher:open] autorizado source=${source} player=#${player.id} char=#${charId ?? 'none'} offerings=${offeringsCount} lessons=${lessonsCount}`);
        try {
            player.emit('viccs:classes:teacherOpen', JSON.stringify(res));
        } catch (err) {
            logger.error(`[teacher:open] falha ao emitir teacherOpen player=#${player.id}: ${err instanceof Error ? err.message : String(err)}`);
            return { ok: false, reason: 'emit_failed', message: 'Falha ao abrir a tela do Painel do Professor.' };
        }
        void emitCeremonyStateToTeacher(player).catch(() => {});
        return { ok: true, offeringsCount };
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error(`[teacher:open] erro inesperado source=${source} player=#${player.id} char=#${charId ?? 'none'}: ${msg}`);
        try {
            ViccsUi?.notify?.(player, { title: 'Painel do Professor', message: 'Erro interno ao abrir o Painel do Professor.', tone: 'warning' });
        } catch (_) {}
        return { ok: false, reason: 'internal_error', message: msg };
    }
}

// Eventos exclusivos de Professor (server-to-server vindo do Hub + client-to-server direto)
Events.on('viccs:classes:openTeacher', (payload) => {
    const targetPlayer = resolvePlayerFromEvent(payload);
    const source = String(payload?.source || 'hub');
    void handleOpenTeacherRequest(targetPlayer, source);
});
Events.onClient('viccs:classes:openTeacher', (player) => {
    void handleOpenTeacherRequest(player, 'client');
});
Events.onClient('viccs:classes:requestTeacher', (player) => { void emitTeacherState(player).catch(() => {}); });
Events.onClient('viccs:classes:createOffering', (player, raw) => {
    void service.createOffering(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Calendário Docente', message: res.ok ? 'Aula publicada.' : res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:updateOffering', (player, raw) => {
    void service.updateOffering(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Calendário Docente', message: res.ok ? 'Aula atualizada.' : res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:cancelOffering', (player, raw) => {
    void service.cancelOffering(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Calendário Docente', message: res.ok ? 'Aula cancelada.' : res.message, tone: res.ok ? 'info' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:createLesson', (player, raw) => {
    void service.createLesson(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Programa Escolar', message: res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:updateLesson', (player, raw) => {
    void service.updateLesson(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Programa Escolar', message: res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:deleteLesson', (player, raw) => {
    void service.deleteLesson(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Programa Escolar', message: res.message, tone: res.ok ? 'info' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:markAttendance', (player, raw) => {
    void service.markAttendance(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Chamada', message: res.ok ? 'Presença atualizada.' : res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:awardPoints', (player, raw) => {
    void service.awardHousePoints(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Pontos de Casa', message: res.ok ? `Lançamento registrado (${res.amount > 0 ? '+' : ''}${res.amount}).` : res.message, tone: res.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:startLessonMinigame', (player, raw) => {
    const req = parsePayload(raw);
    void service.startLessonMinigame(player, req).then((res) => {
        const total = typeof res?.totalRequested === 'number'
            ? res.totalRequested
            : (Array.isArray(res?.sessions) ? res.sessions.length : 0);
        const delivered = typeof res?.deliveredCount === 'number' ? res.deliveredCount : 0;
        const offlineIds = Array.isArray(res?.offlineStudentIds) ? res.offlineStudentIds : [];
        const failedIds = Array.isArray(res?.emitFailedStudentIds) ? res.emitFailedStudentIds : [];
        if (!res?.ok) {
            ViccsUi?.notify?.(player, { title: 'Ensinar Feitiço', message: res?.message || 'Não foi possível iniciar o minigame.', tone: 'warning' });
        } else {
            const missing = Math.max(0, total - delivered);
            if (delivered === total) {
                ViccsUi?.notify?.(player, { title: 'Ensinar Feitiço', message: `Minigame iniciado para ${delivered} aluno(s).`, tone: 'success' });
            } else if (delivered > 0) {
                ViccsUi?.notify?.(player, { title: 'Ensinar Feitiço', message: `Minigame enviado para ${delivered}/${total} aluno(s) (${missing} offline ou falha de envio).`, tone: 'warning' });
            } else {
                ViccsUi?.notify?.(player, { title: 'Ensinar Feitiço', message: `Nenhum aluno recebeu o minigame (${missing} offline ou falha de envio).`, tone: 'warning' });
            }
        }
        try {
            player.emit('viccs:classes:minigame:deliverySummary', JSON.stringify({
                ok: Boolean(res?.ok),
                spellId: String(req.spellId || ''),
                totalRequested: total,
                deliveredCount: delivered,
                offlineStudentIds: offlineIds,
                emitFailedStudentIds: failedIds,
                message: res?.message || '',
            }));
        } catch (_) {}
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[minigame:start] erro inesperado: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:classes:minigame:cancelSession', (player, raw) => {
    void service.cancelLearningSession(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Minigame', message: res?.message || 'Operação concluída.', tone: res?.ok ? 'info' : 'warning' });
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[minigame:cancelSession] erro: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:classes:minigame:deleteSession', (player, raw) => {
    void service.deleteLearningSession(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Minigame', message: res?.message || 'Operação concluída.', tone: res?.ok ? 'info' : 'warning' });
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[minigame:deleteSession] erro: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:classes:minigame:clearExpired', (player, raw) => {
    void service.purgeExpiredSessions(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Minigame', message: res?.message || 'Operação concluída.', tone: res?.ok ? 'info' : 'warning' });
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[minigame:clearExpired] erro: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:classes:minigame:resendSession', (player, raw) => {
    void service.resendLearningSession(player, parsePayload(raw)).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Minigame', message: res?.message || 'Operação concluída.', tone: res?.ok && res.deliveredCount > 0 ? 'success' : 'warning' });
        if (res) {
            try {
                player.emit('viccs:classes:minigame:deliverySummary', JSON.stringify({
                    ok: Boolean(res.ok),
                    spellId: String(res.sessions?.[0]?.spell_id || ''),
                    totalRequested: typeof res.totalRequested === 'number' ? res.totalRequested : 1,
                    deliveredCount: typeof res.deliveredCount === 'number' ? res.deliveredCount : 0,
                    offlineStudentIds: Array.isArray(res.offlineStudentIds) ? res.offlineStudentIds : [],
                    emitFailedStudentIds: Array.isArray(res.emitFailedStudentIds) ? res.emitFailedStudentIds : [],
                    message: res.message || '',
                }));
            } catch (_) {}
        }
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[minigame:resendSession] erro: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:classes:lessons:reactivateAll', (player) => {
    void service.reactivateArchivedLessons(player).then((res) => {
        ViccsUi?.notify?.(player, { title: 'Programa Escolar', message: res?.message || 'Operação concluída.', tone: res?.ok ? 'success' : 'warning' });
        return emitTeacherState(player);
    }).catch((err) => {
        logger.error(`[lessons:reactivateAll] erro: ${err instanceof Error ? err.message : String(err)}`);
    });
});

// Cerimônia do Chapéu Seletor (encaminha ao dono viccs-sorting sem dependência circular)
async function requireTeacherForCeremony(player) {
    const ok = await service.isTeacher(player);
    if (!ok) {
        ViccsUi?.notify?.(player, { title: 'Cerimônia do Chapéu Seletor', message: 'Acesso restrito ao corpo docente.', tone: 'warning' });
        return null;
    }
    const sortingApi = getSortingApi();
    if (!sortingApi?.ceremony?.queue) {
        ViccsUi?.notify?.(player, { title: 'Cerimônia do Chapéu Seletor', message: 'Resource viccs-sorting indisponível no momento.', tone: 'warning' });
        return null;
    }
    const char = Core?.characters?.active?.(player);
    return { queue: sortingApi.ceremony.queue, teacherCharId: Number(char?.id || 0), teacherName: char?.name || player.nickname || 'Professor' };
}

Events.onClient('viccs:classes:ceremony:refresh', (player) => { void emitCeremonyStateToTeacher(player).catch(() => {}); });
Events.onClient('viccs:classes:ceremony:createDraft', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.createDraft({
            teacherCharacterId: ctx.teacherCharId,
            teacherName: ctx.teacherName,
            studentCharacterIds: Array.isArray(p.studentCharacterIds) ? p.studentCharacterIds : [],
            sendToCommonRoomsOnEnd: false,
        });
        ViccsUi?.notify?.(player, {
            title: 'Cerimônia do Chapéu Seletor',
            message: res.ok ? `Fila criada com ${res.queue.length} aluno(s).` : res.message,
            tone: res.ok ? 'success' : 'warning',
        });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:reorder', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.reorderQueue({ ceremonyId: p.ceremonyId, orderCharacterIds: p.orderCharacterIds || [] });
        if (!res.ok) ViccsUi?.notify?.(player, { title: 'Cerimônia', message: res.message, tone: 'warning' });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:start', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.start({ ceremonyId: p.ceremonyId });
        ViccsUi?.notify?.(player, {
            title: 'Cerimônia',
            message: res.ok ? 'Cerimônia iniciada no Salão Principal.' : res.message,
            tone: res.ok ? 'success' : 'warning',
        });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:pause', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.pause({ ceremonyId: p.ceremonyId });
        if (!res.ok) ViccsUi?.notify?.(player, { title: 'Cerimônia', message: res.message, tone: 'warning' });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:skip', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.skip({ ceremonyId: p.ceremonyId, characterId: p.characterId, reason: p.reason || 'Pulado pelo professor' });
        if (!res.ok) ViccsUi?.notify?.(player, { title: 'Cerimônia', message: res.message, tone: 'warning' });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:forceSit', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.sitOnStool({ characterId: p.characterId, skipDistanceCheck: true });
        if (!res.ok) ViccsUi?.notify?.(player, { title: 'Cerimônia', message: res.message, tone: 'warning' });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:sendRooms', (player) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        logger.warn(`[ceremony:sendRooms] bloqueado por política char=#${ctx.teacherCharId}`);
        ViccsUi?.notify?.(player, {
            title: 'Salões Comunais',
            message: 'Envio manual às salas comunais desativado nesta temporada.',
            tone: 'warning',
        });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});
Events.onClient('viccs:classes:ceremony:end', (player, raw) => {
    void requireTeacherForCeremony(player).then(async (ctx) => {
        if (!ctx) return;
        const p = parsePayload(raw);
        const res = await ctx.queue.end({
            ceremonyId: p.ceremonyId,
            teacherCharacterId: ctx.teacherCharId,
            sendToCommonRooms: false,
        });
        ViccsUi?.notify?.(player, {
            title: 'Cerimônia',
            message: res.ok ? `Cerimônia encerrada (${res.sortedCount} selecionado(s)).` : res.message,
            tone: res.ok ? 'info' : 'warning',
        });
        await emitCeremonyStateToTeacher(player);
    }).catch(() => {});
});

Events.on('viccs:sorting:queueUpdated', (view) => {
    try {
        const players = getOnlinePlayersList();
        for (const p of players) {
            if (!p || p.connected === false) continue;
            void service.isTeacher(p).then((ok) => {
                if (ok) {
                    try { p.emit('viccs:classes:ceremonyState', JSON.stringify(view)); } catch (_) {}
                }
            }).catch(() => {});
        }
    } catch (_) {}
});

// Minigame aluno -> servidor
Events.onClient('viccs:classes:minigame:submit', (player, raw) => {
    void service.submitMinigameAttempt(player, parsePayload(raw)).catch((err) => {
        logger.warn(`Erro submit minigame: ${err instanceof Error ? err.message : String(err)}`);
    });
});

// Atualizar Livro do Aluno ao vivo quando XP muda ou profissão/docência muda
Events.on('viccs:xp:changed', (payload) => {
    const player = payload?.player || (payload?.characterId ? getOnlinePlayerByCharId(payload.characterId) : null);
    if (player) void emitStudentState(player).catch(() => {});
});
Events.on('viccs:classes:professionChanged', (payload) => {
    const player = payload?.characterId ? getOnlinePlayerByCharId(payload.characterId) : null;
    if (player) void emitStudentState(player).catch(() => {});
});
Events.on('viccs:classes:teacherChanged', (payload) => {
    const player = payload?.characterId ? getOnlinePlayerByCharId(payload.characterId) : null;
    if (player) void emitStudentState(player).catch(() => {});
});
Events.on('viccs:classes:curriculumUpdated', () => {
    try {
        const players = getOnlinePlayersList();
        for (const p of players) {
            if (p && p.connected !== false) void emitStudentState(p).catch(() => {});
        }
    } catch (_) {}
});

Exports.register('classes', Object.freeze({
    buildStudentState: (player) => service.buildStudentState(player),
    enrollStudent: (player, offeringId) => service.enrollStudent(player, offeringId),
    unenrollStudent: (player, offeringId) => service.unenrollStudent(player, offeringId),
    requestMakeup: (player, lessonId) => service.requestMakeup(player, lessonId),
    createOffering: (player, payload) => service.createOffering(player, payload),
    updateOffering: (player, payload) => service.updateOffering(player, payload),
    cancelOffering: (player, payload) => service.cancelOffering(player, payload),
    createLesson: (player, payload) => service.createLesson(player, payload),
    updateLesson: (player, payload) => service.updateLesson(player, payload),
    deleteLesson: (player, payload) => service.deleteLesson(player, payload),
    reactivateArchivedLessons: (player) => service.reactivateArchivedLessons(player),
    markAttendance: (player, payload) => service.markAttendance(player, payload),
    awardHousePoints: (player, payload) => service.awardHousePoints(player, payload),
}));
Exports.register('teachers', Object.freeze({
    isTeacher: (target) => service.isTeacher(target),
    getTeacher: (target) => service.getTeacherRecord(target),
    assignTeacher: (actor, spec) => service.assignTeacher(actor, spec),
    listTeachers: (opts) => database.listTeachers(opts),
    buildTeacherState: (player) => service.buildTeacherState(player),
}));
Exports.register('professions', Object.freeze({
    listCatalog: () => service.listProfessionsCatalog(),
    get: (target) => service.getProfession(target),
    set: (actor, spec) => service.setProfession(actor, spec),
    clear: (actor, spec) => service.clearProfession(actor, spec),
}));
Exports.register('minigame', Object.freeze({
    start: (player, payload) => service.startLessonMinigame(player, payload),
    cancelSession: (player, payload) => service.cancelLearningSession(player, payload),
    deleteSession: (player, payload) => service.deleteLearningSession(player, payload),
    purgeExpired: (player, payload) => service.purgeExpiredSessions(player, payload),
    resendSession: (player, payload) => service.resendLearningSession(player, payload),
    submit: (player, payload) => service.submitMinigameAttempt(player, payload),
    resolveSpellPath: (spellId, category) => service.resolveSpellPath(spellId, category),
}));
Exports.register('status', () => ({
    resource: RESOURCE_NAME,
    version: RESOURCE_VERSION,
    ready: database.isReady(),
    uptimeMs: Date.now() - startedAt,
}));

(async () => {
    try {
        await database.init();
        await database.seedCatalog(config.subjects || [], config.lessons || []);
        registerHubAndBook();
        logger.info(`Inicializado (${(config.subjects || []).length} matérias, ${(config.lessons || []).length} lições)`);
    } catch (err) {
        logger.error(`Falha ao iniciar viccs-classes: ${err instanceof Error ? err.message : String(err)}`);
    }
})();

