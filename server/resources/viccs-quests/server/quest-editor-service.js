// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Gestão de Quests da Equipe (Domínio & Validação)
// Arquivo: server/quest-editor-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const VALID_STATUSES = Object.freeze(['draft', 'active', 'disabled', 'archived']);
const VALID_CATEGORIES = Object.freeze(['onboarding', 'main', 'side', 'event', 'house', 'class']);
const VALID_REWARD_TYPES = Object.freeze(['xp', 'galleons', 'item', 'spell', 'housePoints']);
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;

function cleanStr(val, maxLen = 200) {
    return String(val ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, maxLen);
}

function resolveXpPolicy(xpConfig = null) {
    const defaultQuestXp = Math.max(1, Math.trunc(Number(xpConfig?.sources?.quest_completed?.defaultAmount) || 80));
    const maxQuestXp = Math.max(10, Math.trunc(Number(xpConfig?.limits?.maxQuestXp) || 500));
    const maxStepXp = Math.max(5, Math.trunc(Number(xpConfig?.limits?.maxStepXp) || 200));
    return { defaultQuestXp, maxQuestXp, maxStepXp };
}

function normalizeRewardEntry(raw, xpPolicy, scope = 'step') {
    if (!raw || typeof raw !== 'object') return null;
    const type = String(raw.type || '').trim();
    if (!VALID_REWARD_TYPES.includes(type)) return null;

    if (type === 'xp') {
        const cap = scope === 'quest' ? xpPolicy.maxQuestXp : xpPolicy.maxStepXp;
        const rawAmt = raw.amount;
        const amt = rawAmt === undefined || rawAmt === null || rawAmt === ''
            ? Math.min(cap, xpPolicy.defaultQuestXp)
            : Math.trunc(Number(rawAmt) || 0);
        if (amt <= 0) return { ok: false, error: 'XP deve ser maior que zero.' };
        if (amt > cap) return { ok: false, error: `XP de ${scope === 'quest' ? 'quest' : 'etapa'} excede o limite (${cap}).` };
        return { ok: true, value: { type: 'xp', amount: amt } };
    }
    if (type === 'galleons') {
        const amt = Math.trunc(Number(raw.amount) || 0);
        if (amt <= 0 || amt > 10000) return { ok: false, error: 'Galeões devem estar entre 1 e 10000.' };
        return { ok: true, value: { type: 'galleons', amount: amt } };
    }
    if (type === 'item') {
        const itemId = cleanStr(raw.itemId || raw.value || '', 80);
        const count = Math.max(1, Math.min(99, Math.trunc(Number(raw.count ?? raw.amount) || 1)));
        if (!itemId) return { ok: false, error: 'Item da recompensa não informado.' };
        return { ok: true, value: { type: 'item', itemId, count } };
    }
    if (type === 'spell') {
        const spellId = cleanStr(raw.spellId || raw.value || '', 64).toLowerCase();
        if (!spellId) return { ok: false, error: 'Feitiço da recompensa não informado.' };
        return { ok: true, value: { type: 'spell', spellId } };
    }
    if (type === 'housePoints') {
        const amt = Math.trunc(Number(raw.amount) || 0);
        if (amt <= 0 || amt > 100) return { ok: false, error: 'Pontos de casa devem estar entre 1 e 100.' };
        return { ok: true, value: { type: 'housePoints', amount: amt } };
    }
    return null;
}

function normalizeMarker(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (!Number.isFinite(x) && !Number.isFinite(y) && !Number.isFinite(z)) return null;
    return {
        label: cleanStr(raw.label || '', 96),
        areaId: cleanStr(raw.areaId || 'Overland', 64) || 'Overland',
        x: Number.isFinite(x) ? Math.round(x * 100) / 100 : 0,
        y: Number.isFinite(y) ? Math.round(y * 100) / 100 : 0,
        z: Number.isFinite(z) ? Math.round(z * 100) / 100 : 0,
    };
}

function normalizeQuestInput(raw, { xpConfig = null, allowEmptySteps = false } = {}) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Dados da quest inválidos.' };
    }
    const xpPolicy = resolveXpPolicy(xpConfig);
    const questId = cleanStr(raw.questId || raw.id || '', 64).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
    if (!SLUG_RE.test(questId)) {
        return { ok: false, error: 'ID da quest inválido (use letras minúsculas, números, _ ou -).' };
    }
    const title = cleanStr(raw.title || '', 120);
    if (!title) {
        return { ok: false, error: 'Título da quest é obrigatório.' };
    }
    const description = cleanStr(raw.description || '', 600);
    const category = VALID_CATEGORIES.includes(String(raw.category || '').toLowerCase())
        ? String(raw.category).toLowerCase()
        : 'side';
    const status = VALID_STATUSES.includes(String(raw.status || '').toLowerCase())
        ? String(raw.status).toLowerCase()
        : 'draft';

    const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
    if (!allowEmptySteps && rawSteps.length === 0) {
        return { ok: false, error: 'Adicione ao menos uma etapa à quest.' };
    }

    const usedStepIds = new Set();
    const steps = [];
    for (let i = 0; i < rawSteps.length; i++) {
        const s = rawSteps[i];
        if (!s || typeof s !== 'object') continue;
        let stepId = cleanStr(s.id || `etapa_${i + 1}`, 48).toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || `etapa_${i + 1}`;
        while (usedStepIds.has(stepId)) stepId = `${stepId}_${i + 1}`.slice(0, 48);
        usedStepIds.add(stepId);

        const stepTitle = cleanStr(s.title || `Etapa ${i + 1}`, 120);
        const objective = cleanStr(s.objective || stepTitle, 240);
        const dialogueMode = String(s.dialogueMode || 'inline').toLowerCase() === 'builder' ? 'builder' : 'inline';
        const dialogueId = dialogueMode === 'builder' ? cleanStr(s.dialogueId || '', 64) : '';
        const inlineText = cleanStr(s.inlineText || '', 600);
        const marker = normalizeMarker(s.marker);

        const rewards = [];
        for (const r of (Array.isArray(s.rewards) ? s.rewards : [])) {
            const norm = normalizeRewardEntry(r, xpPolicy, 'step');
            if (!norm) continue;
            if (!norm.ok) return { ok: false, error: `Etapa "${stepTitle}": ${norm.error}` };
            rewards.push(norm.value);
        }

        steps.push({
            id: stepId,
            order: i + 1,
            title: stepTitle,
            objective,
            dialogueMode,
            dialogueId,
            inlineText,
            marker,
            rewards,
        });
    }

    const totalRewards = [];
    for (const r of (Array.isArray(raw.totalRewards) ? raw.totalRewards : [])) {
        const norm = normalizeRewardEntry(r, xpPolicy, 'quest');
        if (!norm) continue;
        if (!norm.ok) return { ok: false, error: `Recompensa final: ${norm.error}` };
        totalRewards.push(norm.value);
    }

    const marker = normalizeMarker(raw.marker);

    return {
        ok: true,
        value: {
            questId,
            title,
            description,
            category,
            status,
            isOnboarding: Boolean(raw.isOnboarding),
            marker,
            steps,
            totalRewards,
        },
    };
}

function buildOnboardingSeed(config = {}, xpConfig = null) {
    const xpPolicy = resolveXpPolicy(xpConfig);
    const q1G = Number(config.rewards?.quest1Galleons) || 40;
    const q3G = Number(config.rewards?.quest3Galleons) || 35;
    const q1Xp = Math.min(xpPolicy.maxQuestXp, Number(config.rewards?.quest1Xp) || xpPolicy.defaultQuestXp);
    const q2Xp = Math.min(xpPolicy.maxQuestXp, Number(config.rewards?.quest2Xp) || xpPolicy.defaultQuestXp);
    const q3Xp = Math.min(xpPolicy.maxQuestXp, Number(config.rewards?.quest3Xp) || xpPolicy.defaultQuestXp);
    const diagon = config.locations?.londonSpawn?.position || { x: 305.65, y: -1162.27, z: 308.65 };
    const gringotts = config.locations?.gringottsCounter?.position || { x: 7465.54, y: 11738.5, z: 186.48 };

    return {
        questId: 'onboarding_diagon',
        title: 'Jornada Inicial · Beco Diagonal',
        description: 'Missão inicial dos novos estudantes: leia a Carta de Instruções, reúna os 4 materiais escolares e retire sua Bolsa de Estudante em Gringotts.',
        category: 'onboarding',
        status: 'active',
        isOnboarding: true,
        marker: {
            label: 'Beco Diagonal (Londres)',
            areaId: 'Sil_LondonDungeon_DungeonMap',
            x: diagon.x,
            y: diagon.y,
            z: diagon.z,
        },
        steps: [
            {
                id: 'q1',
                order: 1,
                title: 'A Carta de Instruções',
                objective: 'Abra e confirme a leitura da Carta de Instruções no seu inventário.',
                dialogueMode: 'inline',
                dialogueId: '',
                inlineText: 'Confira sua lista de materiais escolares do 1º ano antes de percorrer o Beco Diagonal.',
                marker: {
                    label: 'Entrada do Beco Diagonal',
                    areaId: 'Sil_LondonDungeon_DungeonMap',
                    x: diagon.x,
                    y: diagon.y,
                    z: diagon.z,
                },
                rewards: [
                    { type: 'galleons', amount: q1G },
                    { type: 'xp', amount: Math.min(xpPolicy.maxStepXp, q1Xp) },
                ],
            },
            {
                id: 'q2',
                order: 2,
                title: 'Materiais do 1º Ano',
                objective: 'Adquira os 4 materiais escolares regulamentares nas lojas do Beco Diagonal.',
                dialogueMode: 'inline',
                dialogueId: '',
                inlineText: 'Visite Olivaras, Caldeirões, Floreios e Borrões e Empório de Poções.',
                marker: {
                    label: 'Lojas do Beco Diagonal',
                    areaId: 'Sil_LondonDungeon_DungeonMap',
                    x: 4171.29,
                    y: 7013.47,
                    z: 189.12,
                },
                rewards: [
                    { type: 'xp', amount: Math.min(xpPolicy.maxStepXp, q2Xp) },
                ],
            },
            {
                id: 'q3',
                order: 3,
                title: 'Bolsa de Estudante em Gringotts',
                objective: 'Retire sua Bolsa de Estudante e a Chave de Portal para Hogsmeade no balcão de Gringotts.',
                dialogueMode: 'inline',
                dialogueId: '',
                inlineText: 'O duende conferirá seus 4 materiais e entregará sua Chave de Portal oficial.',
                marker: {
                    label: 'Balcão de Gringotts',
                    areaId: 'Sil_LondonDungeon_DungeonMap',
                    x: gringotts.x,
                    y: gringotts.y,
                    z: gringotts.z,
                },
                rewards: [
                    { type: 'galleons', amount: q3G },
                    { type: 'item', itemId: 'portkey_hogsmeade', count: 1 },
                    { type: 'xp', amount: Math.min(xpPolicy.maxStepXp, q3Xp) },
                ],
            },
        ],
        totalRewards: [
            { type: 'xp', amount: Math.min(xpPolicy.maxQuestXp, xpPolicy.defaultQuestXp) },
        ],
    };
}

function formatRewardLabel(r) {
    if (!r) return '';
    if (r.type === 'xp') return `+${r.amount} XP`;
    if (r.type === 'galleons') return `+${r.amount} Galeões`;
    if (r.type === 'item') return `${r.count || 1}x ${r.itemId}`;
    if (r.type === 'spell') return `Feitiço: ${r.spellId}`;
    if (r.type === 'housePoints') return `+${r.amount} pts da Casa`;
    return '';
}

function buildQuestPreview(quest) {
    if (!quest) return null;
    const stepRewards = [];
    for (const s of (Array.isArray(quest.steps) ? quest.steps : [])) {
        for (const r of (Array.isArray(s.rewards) ? s.rewards : [])) {
            stepRewards.push({ stepTitle: s.title, ...r, label: formatRewardLabel(r) });
        }
    }
    const finalRewards = (Array.isArray(quest.totalRewards) ? quest.totalRewards : []).map((r) => ({
        ...r,
        label: formatRewardLabel(r),
    }));
    const totalXp = [
        ...stepRewards.filter((r) => r.type === 'xp'),
        ...finalRewards.filter((r) => r.type === 'xp'),
    ].reduce((acc, r) => acc + Math.max(0, Number(r.amount) || 0), 0);

    return {
        questId: quest.questId,
        title: quest.title,
        description: quest.description,
        category: quest.category,
        status: quest.status,
        marker: quest.marker || null,
        firstObjective: quest.steps?.[0]?.objective || quest.description || '',
        stepCount: Array.isArray(quest.steps) ? quest.steps.length : 0,
        totalXpPreview: totalXp,
        stepRewards,
        finalRewards,
    };
}

function createQuestManager({
    database,
    config = {},
    viccsCore = null,
    logger = { info() {}, warn() {} },
    getXpConfig = () => (typeof viccsCore?.xp?.getConfig === 'function' ? viccsCore.xp.getConfig() : null),
} = {}) {
    async function audit(actor, action, questId, reason, before = null, after = null) {
        if (!viccsCore?.audit?.record) return;
        try {
            await viccsCore.audit.record({
                resource: 'viccs-quests',
                action,
                actorCharacterId: Number(actor?.characterId || 0) || null,
                actorName: String(actor?.name || actor?.nickname || 'Staff'),
                reason: String(reason || action).slice(0, 220),
                before,
                after: { questId, ...(after || {}) },
            });
        } catch (_) {}
    }

    async function seedOnboardingIfMissing() {
        const existing = await database.getQuest('onboarding_diagon');
        if (existing) return existing;
        const seed = buildOnboardingSeed(config, getXpConfig());
        const saved = await database.upsertQuest(seed, 'system-seed');
        logger?.info?.('Seed inicial de onboarding_diagon registrada em viccs_quests');
        return saved;
    }

    async function listQuests() {
        const rows = await database.listQuests();
        const enriched = [];
        for (const q of rows) {
            const progressCount = await database.countQuestProgress(q.questId);
            enriched.push({
                ...q,
                progressCount,
                preview: buildQuestPreview(q),
            });
        }
        return enriched;
    }

    async function getQuest(questId) {
        const q = await database.getQuest(String(questId || '').toLowerCase());
        if (!q) return null;
        return {
            ...q,
            progressCount: await database.countQuestProgress(q.questId),
            preview: buildQuestPreview(q),
        };
    }

    async function createQuest(actor, raw) {
        const norm = normalizeQuestInput(raw, { xpConfig: getXpConfig() });
        if (!norm.ok) return { ok: false, message: norm.error };
        const existing = await database.getQuest(norm.value.questId);
        if (existing) {
            return { ok: false, message: `Já existe uma quest com o ID "${norm.value.questId}".` };
        }
        const saved = await database.upsertQuest(norm.value, actor?.name || actor?.nickname || 'Staff');
        await audit(actor, 'quests.editor.create', saved.questId, `Quest "${saved.title}" criada`, null, saved);
        return { ok: true, quest: { ...saved, progressCount: 0, preview: buildQuestPreview(saved) } };
    }

    async function updateQuest(actor, questId, raw) {
        const id = String(questId || raw?.questId || '').toLowerCase();
        const before = await database.getQuest(id);
        if (!before) return { ok: false, message: 'Quest não encontrada.' };
        const norm = normalizeQuestInput({ ...raw, questId: id, isOnboarding: before.isOnboarding }, { xpConfig: getXpConfig() });
        if (!norm.ok) return { ok: false, message: norm.error };
        const saved = await database.upsertQuest(norm.value, actor?.name || actor?.nickname || 'Staff');
        await audit(actor, 'quests.editor.update', saved.questId, `Quest "${saved.title}" atualizada`, before, saved);
        return { ok: true, quest: { ...saved, progressCount: await database.countQuestProgress(id), preview: buildQuestPreview(saved) } };
    }

    async function duplicateQuest(actor, questId) {
        const src = await database.getQuest(String(questId || '').toLowerCase());
        if (!src) return { ok: false, message: 'Quest de origem não encontrada.' };
        let copyId = `${src.questId}_copia`.slice(0, 60);
        let n = 2;
        while (await database.getQuest(copyId)) {
            copyId = `${src.questId.slice(0, 52)}_copia_${n++}`;
        }
        const copy = {
            ...src,
            questId: copyId,
            title: `${src.title} (Cópia)`.slice(0, 120),
            status: 'draft',
            isOnboarding: false,
        };
        const saved = await database.upsertQuest(copy, actor?.name || actor?.nickname || 'Staff');
        await audit(actor, 'quests.editor.duplicate', saved.questId, `Quest "${src.questId}" duplicada para "${saved.questId}"`, { sourceQuestId: src.questId }, saved);
        return { ok: true, quest: { ...saved, progressCount: 0, preview: buildQuestPreview(saved) } };
    }

    async function toggleQuestStatus(actor, questId, nextStatus) {
        const id = String(questId || '').toLowerCase();
        const before = await database.getQuest(id);
        if (!before) return { ok: false, message: 'Quest não encontrada.' };
        const target = VALID_STATUSES.includes(String(nextStatus || '').toLowerCase())
            ? String(nextStatus).toLowerCase()
            : (before.status === 'active' ? 'disabled' : 'active');
        const saved = await database.upsertQuest({ ...before, status: target }, actor?.name || actor?.nickname || 'Staff');
        await audit(actor, 'quests.editor.toggle', saved.questId, `Status alterado: ${before.status} -> ${target}`, { status: before.status }, { status: target });
        return { ok: true, quest: { ...saved, progressCount: await database.countQuestProgress(id), preview: buildQuestPreview(saved) } };
    }

    async function deleteOrArchiveQuest(actor, questId) {
        const id = String(questId || '').toLowerCase();
        const before = await database.getQuest(id);
        if (!before) return { ok: false, message: 'Quest não encontrada.' };
        const progressCount = await database.countQuestProgress(id);
        if (before.isOnboarding || progressCount > 0) {
            const saved = await database.upsertQuest({ ...before, status: 'archived' }, actor?.name || actor?.nickname || 'Staff');
            await audit(actor, 'quests.editor.archive', id, `Quest arquivada (${progressCount} progresso(s) preservado(s))`, { status: before.status }, { status: 'archived', progressCount });
            return {
                ok: true,
                archived: true,
                deleted: false,
                message: `Quest arquivada com segurança (${progressCount} progresso(s) preservado(s)).`,
                quest: { ...saved, progressCount, preview: buildQuestPreview(saved) },
            };
        }
        await database.deleteQuestRow(id);
        await audit(actor, 'quests.editor.delete', id, `Quest "${before.title}" excluída permanentemente`, before, { deleted: true });
        return { ok: true, archived: false, deleted: true, message: 'Quest excluída permanentemente.' };
    }

    async function completeStepForCharacter({ player, characterId, questId, stepId }) {
        const cid = Number(characterId || 0);
        const q = await database.getQuest(String(questId || '').toLowerCase());
        if (!q || !cid) return { ok: false, message: 'Quest ou personagem inválido.' };
        const step = (q.steps || []).find((s) => s.id === stepId);
        if (!step) return { ok: false, message: 'Etapa não encontrada.' };

        const already = await database.getQuestStepProgress(cid, q.questId, step.id);
        if (already) return { ok: true, duplicate: true, xpAwarded: 0 };

        const stepsList = Array.isArray(q.steps) ? q.steps : [];
        const stepOrderOf = (s, idx) => (Number.isFinite(Number(s?.order)) ? Number(s.order) : idx + 1);
        const stepIndex = stepsList.findIndex((s) => s.id === step.id);
        const targetOrder = stepOrderOf(step, stepIndex >= 0 ? stepIndex : 0);
        const priorSteps = stepsList.filter((s, idx) => s.id !== step.id && stepOrderOf(s, idx) < targetOrder);
        if (priorSteps.length > 0) {
            const doneBefore = await database.listQuestStepsForCharacter(cid, q.questId);
            const doneBeforeIds = new Set((Array.isArray(doneBefore) ? doneBefore : []).map((d) => d.step_id || d.stepId));
            const missingSteps = priorSteps.filter((s) => !doneBeforeIds.has(s.id));
            if (missingSteps.length > 0) {
                const missingLabels = missingSteps.map((s) => s.title || s.id).join(', ');
                return {
                    ok: false,
                    code: 'STEP_OUT_OF_ORDER',
                    missingSteps: missingSteps.map((s) => s.id),
                    message: `Não é possível concluir "${step.title || step.id}" fora de ordem. Conclua antes: ${missingLabels}.`,
                };
            }
        }

        await database.markQuestStepCompleted(cid, q.questId, step.id);

        const xpPolicy = resolveXpPolicy(getXpConfig());
        let xpAwarded = 0;
        const stepXp = (step.rewards || [])
            .filter((r) => r.type === 'xp')
            .reduce((acc, r) => acc + Math.max(0, Number(r.amount) || 0), 0);
        if (stepXp > 0 && viccsCore?.xp?.grant) {
            const cappedStepXp = Math.min(xpPolicy.maxStepXp, stepXp);
            const res = await viccsCore.xp.grant({
                characterId: cid,
                player,
                source: 'quest_completed',
                amount: cappedStepXp,
                reference: `quest-step:${cid}:${q.questId}:${step.id}`,
                reason: `Etapa "${step.title}" da quest "${q.title}"`,
                metadata: { questId: q.questId, stepId: step.id, scope: 'step' },
            });
            if (res?.granted) xpAwarded += cappedStepXp;
        }

        const doneSteps = await database.listQuestStepsForCharacter(cid, q.questId);
        const doneIds = new Set(doneSteps.map((d) => d.step_id || d.stepId));
        const allDone = (q.steps || []).every((s) => doneIds.has(s.id));
        if (allDone && viccsCore?.xp?.grant) {
            const totalXp = (q.totalRewards || [])
                .filter((r) => r.type === 'xp')
                .reduce((acc, r) => acc + Math.max(0, Number(r.amount) || 0), 0);
            if (totalXp > 0) {
                const cappedTotalXp = Math.min(xpPolicy.maxQuestXp, totalXp);
                const res = await viccsCore.xp.grant({
                    characterId: cid,
                    player,
                    source: 'quest_completed',
                    amount: cappedTotalXp,
                    reference: `quest:${cid}:${q.questId}`,
                    reason: `Quest "${q.title}" concluída`,
                    metadata: { questId: q.questId, scope: 'quest' },
                });
                if (res?.granted) xpAwarded += cappedTotalXp;
            }
        }

        return { ok: true, duplicate: false, allDone, xpAwarded };
    }

    return Object.freeze({
        resolveXpPolicy: () => resolveXpPolicy(getXpConfig()),
        seedOnboardingIfMissing,
        listQuests,
        getQuest,
        getQuestPreview: async (id) => buildQuestPreview(await database.getQuest(String(id || '').toLowerCase())),
        createQuest,
        updateQuest,
        duplicateQuest,
        toggleQuestStatus,
        deleteOrArchiveQuest,
        completeStepForCharacter,
    });
}

module.exports = {
    VALID_STATUSES,
    VALID_CATEGORIES,
    VALID_REWARD_TYPES,
    resolveXpPolicy,
    normalizeQuestInput,
    buildOnboardingSeed,
    buildQuestPreview,
    createQuestManager,
};

