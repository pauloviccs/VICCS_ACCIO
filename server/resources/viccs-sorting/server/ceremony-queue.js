// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Cerimônia Coletiva do Chapéu Seletor (Fila & Fluxo)
// Arquivo: server/ceremony-queue.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function isWithinRadius(posA, posB, radiusCm) {
    if (!posA || !posB) return false;
    const dx = Number(posA.x) - Number(posB.x);
    const dy = Number(posA.y) - Number(posB.y);
    const dz = Number(posA.z) - Number(posB.z);
    if (![dx, dy, dz].every(Number.isFinite)) return false;
    return Math.hypot(dx, dy, dz) <= Number(radiusCm || 420);
}

function createCeremonyQueueService({
    database,
    config = {},
    houses = null,
    core = null,
    viccsUi = null,
    viccsCore = null,
    events = null,
    logger = { info() {}, warn() {}, debug() {} },
    getOnlinePlayers = () => [],
    startQuizForPlayer = async () => false,
    transportPlayer = async () => ({ ok: true }),
    nowFn = () => new Date(),
} = {}) {
    function getCeremonyCfg() {
        return config.ceremony || {};
    }

    function getCommonRoom(houseSlug) {
        const slug = String(houseSlug || '').trim().toLowerCase();
        return config.commonRooms?.[slug] || null;
    }

    function findOnlineByCharId(characterId) {
        const target = Number(characterId || 0);
        if (!target) return null;
        for (const p of getOnlinePlayers()) {
            const active = core?.characters?.active?.(p);
            if (Number(active?.id || 0) === target) return p;
        }
        return null;
    }

    async function getPlayerHouseSlug(player) {
        if (!player || !houses?.membership?.get) return null;
        try {
            const mem = await houses.membership.get(player);
            return mem?.house ? String(mem.house).trim().toLowerCase() : null;
        } catch (_) {
            return null;
        }
    }

    async function getCeremonyView(ceremonyId = null) {
        const ceremony = ceremonyId
            ? await database.getCeremony(ceremonyId)
            : await database.getActiveCeremony();
        if (!ceremony) {
            return {
                ceremony: null,
                queue: [],
                eligibleStudents: await listEligibleStudents(),
            };
        }
        const queue = await database.listCeremonyQueue(ceremony.id);
        return {
            ceremony,
            queue: queue.map((item) => ({
                ...item,
                online: Boolean(findOnlineByCharId(item.characterId)),
            })),
            eligibleStudents: await listEligibleStudents(),
        };
    }

    async function listEligibleStudents() {
        const result = [];
        for (const p of getOnlinePlayers()) {
            if (!p || p.connected === false) continue;
            const ch = core?.characters?.active?.(p);
            if (!ch?.id) continue;
            const house = await getPlayerHouseSlug(p);
            if (house && ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(house)) continue;
            result.push({
                playerId: p.id,
                characterId: Number(ch.id),
                name: String(ch.name || p.nickname || `Aluno #${ch.id}`),
                academicYear: Math.max(1, Number(ch.academicYear || 1)),
            });
        }
        result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        return result;
    }

    async function broadcastQueueUpdate(ceremonyId = null) {
        const view = await getCeremonyView(ceremonyId);
        events?.emit?.('viccs:sorting:queueUpdated', view);
        return view;
    }

    async function notifyCeremonyParticipants(ceremony, eventName, payload) {
        const queue = ceremony ? await database.listCeremonyQueue(ceremony.id) : [];
        const targetCharIds = new Set(queue.map((q) => Number(q.characterId)));
        if (ceremony?.teacherCharacterId) targetCharIds.add(Number(ceremony.teacherCharacterId));

        for (const p of getOnlinePlayers()) {
            if (!p || p.connected === false) continue;
            const ch = core?.characters?.active?.(p);
            if (!ch?.id) continue;
            if (targetCharIds.has(Number(ch.id))) {
                try {
                    p.emit(eventName, JSON.stringify(payload));
                } catch (_) {}
            }
        }
        events?.emit?.(eventName, payload);
    }

    async function createDraft({ teacherCharacterId, teacherName, studentCharacterIds = [], sendToCommonRoomsOnEnd = false }) {
        const teacherId = Number(teacherCharacterId || 0);
        if (!teacherId) return { ok: false, code: 'invalid_teacher', message: 'Professor inválido.' };

        const existing = await database.getActiveCeremony();
        if (existing) {
            return {
                ok: false,
                code: 'ceremony_already_active',
                message: 'Já existe uma cerimônia do Chapéu Seletor aberta. Encerre-a antes de criar outra.',
            };
        }

        const uniqueIds = [...new Set((Array.isArray(studentCharacterIds) ? studentCharacterIds : []).map((x) => Number(x)).filter((x) => Number.isSafeInteger(x) && x > 0))];
        if (!uniqueIds.length) {
            return { ok: false, code: 'empty_queue', message: 'Selecione ao menos um aluno sem casa para a fila.' };
        }

        const accepted = [];
        const rejected = [];
        for (const cid of uniqueIds) {
            const p = findOnlineByCharId(cid);
            if (!p) {
                rejected.push({ characterId: cid, reason: 'offline' });
                continue;
            }
            const existingHouse = await getPlayerHouseSlug(p);
            if (existingHouse && ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(existingHouse)) {
                rejected.push({ characterId: cid, reason: 'already_sorted', house: existingHouse });
                continue;
            }
            const ch = core?.characters?.active?.(p);
            accepted.push({
                characterId: cid,
                characterName: String(ch?.name || p.nickname || `Aluno #${cid}`),
            });
        }

        if (!accepted.length) {
            return {
                ok: false,
                code: 'no_eligible_students',
                message: 'Nenhum aluno elegível (todos já possuem casa ou estão offline).',
                rejected,
            };
        }

        const ceremonyCfg = getCeremonyCfg();
        const allowCommonRoomTp = ceremonyCfg.allowManualCommonRoomTeleport !== false;
        const ceremony = await database.createCeremony({
            teacherCharacterId: teacherId,
            teacherName: String(teacherName || 'Professor'),
            status: 'draft',
            sendToCommonRoomsOnEnd: allowCommonRoomTp ? Boolean(sendToCommonRoomsOnEnd) : false,
        });

        for (let i = 0; i < accepted.length; i++) {
            await database.upsertCeremonyQueueItem({
                ceremonyId: ceremony.id,
                characterId: accepted[i].characterId,
                characterName: accepted[i].characterName,
                position: i + 1,
                status: 'waiting',
            });
        }

        const view = await broadcastQueueUpdate(ceremony.id);
        return { ok: true, ceremony: view.ceremony, queue: view.queue, rejected };
    }

    async function addStudent({ ceremonyId, characterId }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || ceremony.status === 'ended') {
            return { ok: false, code: 'no_ceremony', message: 'Nenhuma cerimônia ativa.' };
        }
        const cid = Number(characterId || 0);
        const p = findOnlineByCharId(cid);
        if (!p) return { ok: false, code: 'offline', message: 'Aluno precisa estar online.' };

        const existingHouse = await getPlayerHouseSlug(p);
        if (existingHouse && ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(existingHouse)) {
            return { ok: false, code: 'already_sorted', message: 'Este aluno já pertence a uma Casa e não pode entrar na fila.' };
        }

        const queue = await database.listCeremonyQueue(ceremony.id);
        if (queue.some((q) => Number(q.characterId) === cid)) {
            return { ok: false, code: 'already_queued', message: 'Aluno já está na fila.' };
        }

        const ch = core?.characters?.active?.(p);
        const nextPos = queue.reduce((max, q) => Math.max(max, Number(q.position) || 0), 0) + 1;
        await database.upsertCeremonyQueueItem({
            ceremonyId: ceremony.id,
            characterId: cid,
            characterName: String(ch?.name || p.nickname || `Aluno #${cid}`),
            position: nextPos,
            status: 'waiting',
        });

        const view = await broadcastQueueUpdate(ceremony.id);
        return { ok: true, ceremony: view.ceremony, queue: view.queue };
    }

    async function reorderQueue({ ceremonyId, orderCharacterIds = [] }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || ceremony.status !== 'draft') {
            return { ok: false, code: 'cannot_reorder', message: 'A fila só pode ser reordenada antes de iniciar a cerimônia.' };
        }
        const queue = await database.listCeremonyQueue(ceremony.id);
        const byId = new Map(queue.map((q) => [Number(q.characterId), q]));
        const ordered = [];
        for (const rawId of Array.isArray(orderCharacterIds) ? orderCharacterIds : []) {
            const id = Number(rawId);
            if (byId.has(id)) {
                ordered.push(byId.get(id));
                byId.delete(id);
            }
        }
        for (const leftover of byId.values()) ordered.push(leftover);

        for (let i = 0; i < ordered.length; i++) {
            await database.upsertCeremonyQueueItem({
                ...ordered[i],
                position: i + 1,
            });
        }
        const view = await broadcastQueueUpdate(ceremony.id);
        return { ok: true, ceremony: view.ceremony, queue: view.queue };
    }

    async function callNext({ ceremonyId }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || ceremony.status !== 'active') {
            return { ok: false, code: 'ceremony_not_active', message: 'A cerimônia não está ativa.' };
        }

        const queue = await database.listCeremonyQueue(ceremony.id);
        const busy = queue.find((q) => ['called', 'seated', 'in_ceremony'].includes(q.status));
        if (busy) {
            return { ok: true, called: busy, alreadyActive: true };
        }

        const sortedQueue = [...queue].sort((a, b) => Number(a.position) - Number(b.position));
        for (const item of sortedQueue) {
            if (item.status !== 'waiting' && item.status !== 'disconnected') continue;
            const online = findOnlineByCharId(item.characterId);
            if (!online) {
                if (item.status === 'waiting') {
                    await database.upsertCeremonyQueueItem({ ...item, status: 'disconnected' });
                }
                continue;
            }
            const existingHouse = await getPlayerHouseSlug(online);
            if (existingHouse && ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'].includes(existingHouse)) {
                await database.upsertCeremonyQueueItem({
                    ...item,
                    status: 'skipped',
                    chosenHouse: existingHouse,
                });
                continue;
            }

            const updated = await database.upsertCeremonyQueueItem({
                ...item,
                status: 'called',
                calledAt: nowFn(),
            });

            const summonsPayload = {
                ceremonyId: ceremony.id,
                characterId: item.characterId,
                characterName: item.characterName,
                position: item.position,
                stoolPosition: config.ceremonyLocation?.stoolPosition || config.ceremonyLocation?.coordinates || null,
                sitRadiusCm: Number(config.ceremonyLocation?.sitRadiusCm) || 420,
                message: 'Aproxime-se do banquinho no Salão Principal e pressione [E] para iniciar a Seleção.',
            };
            // Aviso sem roubar foco do jogador!
            try { online.emit('viccs:sorting:summoned', JSON.stringify(summonsPayload)); } catch (_) {}
            viccsUi?.notify?.(online, {
                title: 'Chapéu Seletor',
                message: `${item.characterName}, apresente-se ao banquinho no Salão Principal!`,
                tone: 'inform',
                durationMs: 8000,
            });
            await notifyCeremonyParticipants(ceremony, 'viccs:sorting:announcement', {
                ceremonyId: ceremony.id,
                kind: 'summon',
                characterId: item.characterId,
                characterName: item.characterName,
                message: `${item.characterName} foi chamado(a) ao banquinho pelo Chapéu Seletor.`,
            });

            const view = await broadcastQueueUpdate(ceremony.id);
            return { ok: true, called: updated, ceremony: view.ceremony, queue: view.queue };
        }

        // Fila esgotada — aguarda envio às salas comunais ou encerramento
        const view = await broadcastQueueUpdate(ceremony.id);
        await notifyCeremonyParticipants(ceremony, 'viccs:sorting:announcement', {
            ceremonyId: ceremony.id,
            kind: 'queue_complete',
            message: 'Todos os alunos elegíveis da fila foram selecionados.',
        });
        return { ok: true, called: null, completedQueue: true, ceremony: view.ceremony, queue: view.queue };
    }

    async function start({ ceremonyId }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || (ceremony.status !== 'draft' && ceremony.status !== 'paused')) {
            return { ok: false, code: 'cannot_start', message: 'Cerimônia não pode ser iniciada neste estado.' };
        }

        const wasDraft = ceremony.status === 'draft';
        await database.setCeremonyStatus(ceremony.id, 'active', { startedAt: wasDraft ? nowFn() : ceremony.startedAt });

        if (wasDraft && config.ceremonyLocation?.waitingArea) {
            const queue = await database.listCeremonyQueue(ceremony.id);
            const waitPos = config.ceremonyLocation.waitingArea;
            for (const item of queue) {
                const online = findOnlineByCharId(item.characterId);
                if (!online) continue;
                try {
                    await transportPlayer(online, waitPos, { label: 'Salão Principal' });
                } catch (err) {
                    logger.warn(`Transporte da fila falhou para char #${item.characterId}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }

        return await callNext({ ceremonyId: ceremony.id });
    }

    async function pause({ ceremonyId }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || ceremony.status !== 'active') {
            return { ok: false, code: 'not_active', message: 'Apenas cerimônias ativas podem ser pausadas.' };
        }
        await database.setCeremonyStatus(ceremony.id, 'paused');
        const view = await broadcastQueueUpdate(ceremony.id);
        return { ok: true, ceremony: view.ceremony, queue: view.queue };
    }

    async function resume({ ceremonyId }) {
        return await start({ ceremonyId });
    }

    async function sitOnStool({ player, characterId = null, skipDistanceCheck = false }) {
        const activeChar = player ? core?.characters?.active?.(player) : null;
        const cid = Number(characterId || activeChar?.id || 0);
        const onlinePlayer = player || findOnlineByCharId(cid);
        if (!cid || !onlinePlayer) {
            return { ok: false, code: 'no_player', message: 'Aluno indisponível.' };
        }
        const ceremony = await database.getActiveCeremony();
        if (!ceremony || ceremony.status !== 'active') {
            return { ok: false, code: 'ceremony_not_active', message: 'Nenhuma cerimônia ativa no momento.' };
        }
        const queue = await database.listCeremonyQueue(ceremony.id);
        const item = queue.find((q) => Number(q.characterId) === cid);
        if (!item || !['called', 'seated', 'in_ceremony'].includes(item.status)) {
            return { ok: false, code: 'not_your_turn', message: 'Ainda não é a sua vez no banquinho.' };
        }

        const stoolPos = config.ceremonyLocation?.stoolPosition || config.ceremonyLocation?.coordinates || null;
        const sitRadius = Number(config.ceremonyLocation?.sitRadiusCm) || 420;
        if (!skipDistanceCheck && stoolPos && onlinePlayer.position) {
            if (!isWithinRadius(onlinePlayer.position, stoolPos, sitRadius)) {
                return { ok: false, code: 'too_far', message: 'Aproxime-se mais do banquinho no estrado do Salão Principal.' };
            }
        }

        await database.upsertCeremonyQueueItem({ ...item, status: 'in_ceremony' });
        await broadcastQueueUpdate(ceremony.id);

        try { onlinePlayer.emit('viccs:sorting:summonClear', '{}'); } catch (_) {}
        const started = await startQuizForPlayer(onlinePlayer, { ceremonyId: ceremony.id, teacherCharacterId: ceremony.teacherCharacterId });
        return { ok: Boolean(started), ceremonyId: ceremony.id, characterId: cid };
    }

    async function skip({ ceremonyId, characterId, reason = 'Pulado pelo professor' }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony || ceremony.status === 'ended') {
            return { ok: false, code: 'no_ceremony', message: 'Nenhuma cerimônia ativa.' };
        }
        const queue = await database.listCeremonyQueue(ceremony.id);
        const item = queue.find((q) => Number(q.characterId) === Number(characterId));
        if (!item) return { ok: false, code: 'not_in_queue', message: 'Aluno não está na fila.' };
        if (item.status === 'sorted') {
            return { ok: false, code: 'already_sorted', message: 'Este aluno já concluiu a seleção.' };
        }
        const online = findOnlineByCharId(item.characterId);
        if (online) {
            try { online.emit('viccs:sorting:summonClear', '{}'); } catch (_) {}
            try { online.emit('viccs:sorting:close', '{}'); } catch (_) {}
        }
        await database.upsertCeremonyQueueItem({ ...item, status: 'skipped' });
        logger.info(`[viccs-sorting][ceremony #${ceremony.id}] Aluno #${item.characterId} pulado: ${reason}`);
        if (ceremony.status === 'active') {
            return await callNext({ ceremonyId: ceremony.id });
        }
        const view = await broadcastQueueUpdate(ceremony.id);
        return { ok: true, ceremony: view.ceremony, queue: view.queue };
    }

    async function onStudentSorted({ characterId, suggestedHouse, preferredHouse, chosenHouse, playerChoice, houseName }) {
        const ceremony = await database.getActiveCeremony();
        if (!ceremony) return null;
        const queue = await database.listCeremonyQueue(ceremony.id);
        const item = queue.find((q) => Number(q.characterId) === Number(characterId));
        if (!item) return null;

        await database.upsertCeremonyQueueItem({
            ...item,
            status: 'sorted',
            suggestedHouse: suggestedHouse || null,
            preferredHouse: preferredHouse || null,
            chosenHouse: chosenHouse || null,
            playerChoice: playerChoice || null,
            completedAt: nowFn(),
        });

        await notifyCeremonyParticipants(ceremony, 'viccs:sorting:announcement', {
            ceremonyId: ceremony.id,
            kind: 'sorted',
            characterId: item.characterId,
            characterName: item.characterName,
            house: chosenHouse,
            houseName: houseName || chosenHouse,
            message: `${item.characterName} foi selecionado(a) para ${houseName || chosenHouse}!`,
        });

        if (ceremony.status === 'active' && getCeremonyCfg().autoAdvanceNext !== false) {
            return await callNext({ ceremonyId: ceremony.id });
        }
        return await broadcastQueueUpdate(ceremony.id);
    }

    async function onStudentDisconnected({ characterId }) {
        const cid = Number(characterId || 0);
        if (!cid) return null;
        const ceremony = await database.getActiveCeremony();
        if (!ceremony) return null;
        const queue = await database.listCeremonyQueue(ceremony.id);
        const item = queue.find((q) => Number(q.characterId) === cid);
        if (!item || item.status === 'sorted' || item.status === 'skipped') return null;

        const wasCurrent = ['called', 'seated', 'in_ceremony'].includes(item.status);
        await database.upsertCeremonyQueueItem({ ...item, status: 'disconnected' });
        if (wasCurrent && ceremony.status === 'active') {
            return await callNext({ ceremonyId: ceremony.id });
        }
        return await broadcastQueueUpdate(ceremony.id);
    }

    async function sendSortedToCommonRooms({ ceremonyId }) {
        if (getCeremonyCfg().allowManualCommonRoomTeleport === false) {
            return {
                ok: false,
                code: 'common_room_teleport_disabled',
                message: 'Teleporte direto para Salões Comunais desativado: ao término da Cerimônia os alunos seguem em RP a partir do Salão Principal.',
                sent: [],
                failed: [],
            };
        }
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony) return { ok: false, code: 'no_ceremony', message: 'Cerimônia não encontrada.' };
        const queue = await database.listCeremonyQueue(ceremony.id);
        const sorted = queue.filter((q) => q.status === 'sorted' && q.chosenHouse);
        const sent = [];
        const failed = [];

        for (const item of sorted) {
            const online = findOnlineByCharId(item.characterId);
            const room = getCommonRoom(item.chosenHouse);
            if (!online || !room) {
                failed.push({ characterId: item.characterId, reason: !online ? 'offline' : 'room_missing' });
                continue;
            }
            try {
                const res = await transportPlayer(online, room, { label: room.label || item.chosenHouse });
                if (res?.ok !== false) {
                    sent.push({ characterId: item.characterId, house: item.chosenHouse });
                    viccsUi?.notify?.(online, {
                        title: room.label || 'Salão Comunal',
                        message: room.welcomeMessage || `Bem-vindo(a) à sua nova casa!`,
                        tone: 'success',
                        durationMs: 7000,
                    });
                } else {
                    failed.push({ characterId: item.characterId, reason: res.reason || 'transport_failed' });
                }
            } catch (err) {
                failed.push({ characterId: item.characterId, reason: err instanceof Error ? err.message : String(err) });
            }
        }
        return { ok: true, sent, failed };
    }

    async function end({ ceremonyId, teacherCharacterId, sendToCommonRooms = null }) {
        const ceremony = ceremonyId ? await database.getCeremony(ceremonyId) : await database.getActiveCeremony();
        if (!ceremony) return { ok: false, code: 'no_ceremony', message: 'Nenhuma cerimônia ativa.' };

        // Decisão Fase 1 (RP no Salão Principal): nunca disparar teleporte direto em `end`.
        const requestedTeleport = sendToCommonRooms !== null ? Boolean(sendToCommonRooms) : Boolean(ceremony.sendToCommonRoomsOnEnd);
        const dispatchSummary = requestedTeleport
            ? {
                ok: false,
                skipped: true,
                code: 'common_room_teleport_disabled',
                message: 'Teleporte automático ao encerrar está desativado. Os alunos permanecem no Salão Principal para seguir em RP.',
                sent: [],
                failed: [],
            }
            : null;

        const queue = await database.listCeremonyQueue(ceremony.id);
        for (const item of queue) {
            if (['called', 'seated', 'in_ceremony'].includes(item.status)) {
                const online = findOnlineByCharId(item.characterId);
                if (online) {
                    try { online.emit('viccs:sorting:summonClear', '{}'); } catch (_) {}
                }
                await database.upsertCeremonyQueueItem({ ...item, status: 'waiting' });
            }
        }

        await database.setCeremonyStatus(ceremony.id, 'ended', { endedAt: nowFn() });

        if (viccsCore?.audit?.record) {
            try {
                await viccsCore.audit.record({
                    resource: 'viccs-sorting',
                    action: 'sorting.ceremony.ended',
                    actorCharacterId: Number(teacherCharacterId || ceremony.teacherCharacterId) || null,
                    actorName: ceremony.teacherName || 'Professor',
                    reason: `Cerimônia #${ceremony.id} encerrada`,
                    after: {
                        ceremonyId: ceremony.id,
                        sortedCount: queue.filter((q) => q.status === 'sorted').length,
                        skippedCount: queue.filter((q) => q.status === 'skipped').length,
                        waitingCount: queue.filter((q) => q.status === 'waiting' || q.status === 'disconnected').length,
                    },
                });
            } catch (_) {}
        }

        events?.emit?.('viccs:sorting:queueUpdated', { ceremony: null, queue: [], eligibleStudents: await listEligibleStudents() });
        return {
            ok: true,
            endedCeremonyId: ceremony.id,
            sortedCount: queue.filter((q) => q.status === 'sorted').length,
            dispatchSummary,
        };
    }

    return Object.freeze({
        getCeremonyView,
        listEligibleStudents,
        createDraft,
        addStudent,
        reorderQueue,
        start,
        pause,
        resume,
        callNext,
        sitOnStool,
        skip,
        onStudentSorted,
        onStudentDisconnected,
        sendSortedToCommonRooms,
        end,
    });
}

module.exports = { createCeremonyQueueService, isWithinRadius };

