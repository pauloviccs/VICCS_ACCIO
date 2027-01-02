// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Handlers, Security Link & Seamless Flow
// Arquivo: server/handlers.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    resolveWandHandle,
    normalizeIngameWandModel,
    normalizeApplicationToProfile,
    resolveHeightPreset,
    listHeightPresets,
    isEphemeralCreatorWorld,
    resolveRestoreVirtualWorld,
    shouldConvergeToSharedLondonWorld,
    buildCharacterSheetViewModel,
    buildCreatorPrefillFromApplication,
    planCreatorBackdropMove,
    GEAR_SLOTS,
    planHouseRobePatch,
    buildGearSnapshotFromState,
    extractGhostGearSlotsFromLook,
    sanitizeLookGearWithSnapshot,
    planGearRestorePatch,
} = require('./service');
const {
    normalizeApplicationStatus,
    createApplicationWebhookDispatcher,
} = require('./statusWebhookService');

const {
    FALLBACK_WARDROBE_CONFIG,
    filterWardrobeCatalog,
    sanitizeCreatorWardrobeSelection,
} = require('./wardrobeService');
const { checkWandOwnership } = require('../../viccs-ui/server/wand-guard');

const CREATOR_COSMETIC_SLOTS = Object.freeze({
    outfit: 'creator_outfit',
    back: 'creator_back',
    neck: 'creator_neck',
    head: 'creator_head',
    hand: 'creator_hand',
    face: 'creator_face',
});

const ERROR_SECRET_KEY_RE = /token|secret|password|passwd|auth|api[-_]?key|cookie|bearer|ticket/i;

function truncateErrorText(text, maxLen = 300) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, maxLen - 3)}...`;
}

function safeJsonPreview(value, maxLen = 280) {
    const seen = new WeakSet();
    try {
        const json = JSON.stringify(value, (key, val) => {
            if (key && ERROR_SECRET_KEY_RE.test(key)) return '[REDACTED]';
            if (val && typeof val === 'object') {
                if (seen.has(val)) return '[Circular]';
                seen.add(val);
            }
            return val;
        });
        return json ? truncateErrorText(json, maxLen) : '';
    } catch (_) {
        return '';
    }
}

function formatErrorDetail(err) {
    if (err === null || err === undefined) return 'erro desconhecido';
    if (typeof err === 'string') return truncateErrorText(err) || 'erro vazio';
    if (typeof err !== 'object') return truncateErrorText(err);

    const parts = [];
    if (err.code !== undefined && err.code !== null && typeof err.code !== 'object' && String(err.code).trim()) {
        parts.push(`code=${truncateErrorText(err.code, 64)}`);
    } else if (err.code && typeof err.code === 'object') {
        const cStr = safeJsonPreview(err.code, 64);
        if (cStr && cStr !== '[object Object]') parts.push(`code=${cStr}`);
    }
    if (err.reason !== undefined && err.reason !== null && typeof err.reason !== 'object' && String(err.reason).trim()) {
        parts.push(`reason=${truncateErrorText(err.reason, 120)}`);
    } else if (err.reason && typeof err.reason === 'object') {
        const rStr = safeJsonPreview(err.reason, 120);
        if (rStr && rStr !== '[object Object]') parts.push(`reason=${rStr}`);
    }
    const msg = err.message ?? err.error ?? err.detail;
    if (msg !== undefined && msg !== null && String(msg).trim()) {
        const msgStr = typeof msg === 'object' ? safeJsonPreview(msg, 180) : truncateErrorText(msg, 180);
        if (msgStr && msgStr !== '[object Object]') parts.push(msgStr);
    }
    if (Array.isArray(err.errors) && err.errors.length > 0) {
        const errList = err.errors
            .slice(0, 3)
            .map((item) => (typeof item === 'object' ? (item?.message || item?.code || safeJsonPreview(item, 80)) : String(item)))
            .filter((s) => s && s !== '[object Object]');
        if (errList.length > 0) parts.push(`errors=[${truncateErrorText(errList.join('; '), 160)}]`);
    }
    if (parts.length > 0) return truncateErrorText(parts.join(' '), 300);

    const serialized = safeJsonPreview(err, 280);
    if (serialized && serialized !== '{}') return serialized;
    const keys = Object.keys(err);
    if (keys.length > 0) return `object(keys=${keys.slice(0, 8).join(',')})`;
    return err.name ? truncateErrorText(err.name, 80) : 'erro sem detalhes';
}

function createHandlers({ hmp, core, houses, viccsCore, viccsUi, database, supabaseBridge, config, wardrobeCatalog, events, logger }) {
    const resolvedWardrobe = wardrobeCatalog?.categories ? wardrobeCatalog : filterWardrobeCatalog(FALLBACK_WARDROBE_CONFIG);
    const linkRateLimiter = hmp.rateLimit.create({ limit: 5, windowMs: 10000 });
    const wardrobeRateLimiter = hmp.rateLimit.create({ limit: 50, windowMs: 4000 });
    const wardrobePreviewState = new Map();
    const pendingIntroTriggers = new Set();
    const pendingCreatorClaims = new Map();
    const creatorBackdropStates = new Map();
    let creatorEpochSeq = 0;
    const HEIGHT_METADATA_KEY = 'viccs:heightPreset';
    const pendingHeightChoiceChars = new Set();
    const deferredHeightPromptPlayers = new Map();
    const lastSyncedHouseByChar = new Map();
    const houseSyncTimers = new Map();
    const remoteDeletionInProgress = new Set();
    const adminResetInProgress = new Set();
    const webhookDispatcher = createApplicationWebhookDispatcher({ viccsCore, config, logger });
    let statusPollInFlight = false;
    let lastStatusPollAt = 0;

    function isCreationCodeRequired() {
        return Boolean(
            config.featureToggles?.requireCreationCode !== false
            || config.featureToggles?.requireWhitelistVerification === true,
        );
    }

    function isVerificationBackendReady() {
        return Boolean(
            supabaseBridge.isConfigured()
            && viccsCore.auth?.isTicketBridgeConfigured?.(),
        );
    }

    function checkCanCreate(player) {
        if (!player) return { ok: false, reason: 'Sessão inválida.' };
        const codeRequired = isCreationCodeRequired();
        const whitelistRequired = config.featureToggles?.requireWhitelistVerification === true;
        if ((codeRequired || whitelistRequired) && !isVerificationBackendReady()) {
            return {
                ok: false,
                reason: 'Sistema de verificação de cadastro indisponível no momento. Criação temporariamente bloqueada.',
            };
        }
        return {
            ok: true,
            requireCode: codeRequired,
            requireApproved: config.featureToggles?.requireApprovedApplication !== false,
            hasClaim: pendingCreatorClaims.has(player.id),
        };
    }

    function sendCreatorPolicy(player) {
        if (!player || typeof player.emit !== 'function') return;
        const claim = pendingCreatorClaims.get(player.id) || null;
        player.emit('viccs:characters:creator:policy', JSON.stringify({
            requireCode: isCreationCodeRequired(),
            requireApproved: config.featureToggles?.requireApprovedApplication !== false,
            synced: Boolean(claim),
            code: claim?.code || null,
            prefill: claim?.prefill || null,
        }));
    }

    function resolveOnlinePlayer(playerOrId) {
        if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) {
            return playerOrId;
        }
        const numericId = Number(playerOrId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0 || typeof PlayerManager === 'undefined') {
            return null;
        }
        if (typeof PlayerManager.getById === 'function') {
            const direct = PlayerManager.getById(numericId);
            if (direct) return direct;
        }
        if (typeof PlayerManager.getAll === 'function') {
            const all = PlayerManager.getAll();
            if (Array.isArray(all)) {
                return all.find((p) => Number(p?.id) === numericId) || null;
            }
        }
        return null;
    }

    function isPlayerConnected(player) {
        return Boolean(player && player.id !== undefined && player.connected !== false);
    }

    function resolveOnlinePlayerByCharacterId(characterId) {
        const numericCharId = Number(characterId);
        if (!Number.isSafeInteger(numericCharId) || numericCharId <= 0 || typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') {
            return null;
        }
        const online = PlayerManager.getAll();
        if (!Array.isArray(online)) return null;
        for (const player of online) {
            if (!isPlayerConnected(player)) continue;
            const activeChar = core.characters?.active ? core.characters.active(player) : null;
            if (Number(activeChar?.id) === numericCharId) {
                return player;
            }
        }
        return null;
    }

    async function handleCharacterDeleted(payload) {
        const character = payload?.character || null;
        const characterId = Number(character?.id || payload?.characterId || 0);
        if (!Number.isSafeInteger(characterId) || characterId <= 0) return false;

        if (houseSyncTimers.has(characterId)) {
            clearTimeout(houseSyncTimers.get(characterId));
            houseSyncTimers.delete(characterId);
        }
        lastSyncedHouseByChar.delete(characterId);
        pendingHeightChoiceChars.delete(characterId);

        const isRemoteOrigin = remoteDeletionInProgress.delete(characterId);
        const isAdminReset = adminResetInProgress.delete(characterId);
        const session = payload?.session || null;
        const actorName =
            String(
                payload?.deletedBy
                || session?.account?.displayName
                || session?.player?.nickname
                || character?.name
                || (isAdminReset ? 'Equipe Administrativa' : (isRemoteOrigin ? 'Portal Web / Ministério' : 'Jogador In-Game'))
            ).trim();
        const reason = String(
            payload?.reason
            || (isAdminReset ? 'Reinício de criação pelo Painel Admin (F4)' : (isRemoteOrigin ? 'Personagem deletado via Portal Web/Admin' : 'Personagem deletado no jogo'))
        ).trim();

        let previousProfile = null;
        let deletedApplicationId = null;

        try {
            if (typeof database.markProfileDeleted === 'function') {
                const cleanup = await database.markProfileDeleted(characterId, {
                    deletedBy: actorName,
                    deletedReason: reason,
                });
                previousProfile = cleanup?.previousProfile || null;
                deletedApplicationId = cleanup?.deletedApplicationId || null;
            } else {
                previousProfile = await database.getProfile(characterId);
                deletedApplicationId = previousProfile?.supabase_application_id || previousProfile?.deleted_application_id || null;
            }
        } catch (error) {
            logger.warn(`Falha ao limpar perfil/varinha de char deletado #${characterId}: ${error instanceof Error ? error.message : String(error)}`);
        }

        try {
            events.emit('viccs:characters:deleted', {
                characterId,
                applicationId: deletedApplicationId,
                discordId: previousProfile?.discord_id || null,
                source: isAdminReset ? 'admin_reset' : (isRemoteOrigin ? 'remote' : 'ingame'),
                timestamp: Date.now(),
            });
        } catch (_) {}

        let syncedRemote = false;
        if (!isRemoteOrigin && !isAdminReset && supabaseBridge.isConfigured() && typeof supabaseBridge.markApplicationDeleted === 'function') {
            try {
                syncedRemote = await supabaseBridge.markApplicationDeleted({
                    applicationId: deletedApplicationId,
                    gameCharacterId: characterId,
                    deletedBy: actorName,
                    reason,
                });
            } catch (error) {
                logger.warn(`Erro ao sincronizar exclusão de #${characterId} para o Supabase: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        if (viccsCore.audit?.record) {
            try {
                await viccsCore.audit.record({
                    resource: 'viccs-characters',
                    action: isRemoteOrigin ? 'character.deleted_from_remote' : 'character.deleted_synced',
                    actorCharacterId: null,
                    actorName,
                    targetCharacterId: characterId,
                    reason,
                    before: previousProfile ? {
                        fullName: previousProfile.full_name || character?.name || null,
                        supabaseApplicationId: deletedApplicationId,
                        house: previousProfile.house || null,
                    } : null,
                    after: {
                        characterId,
                        applicationId: deletedApplicationId,
                        syncedRemote: isRemoteOrigin ? true : Boolean(syncedRemote),
                    },
                });
            } catch (_) {}
        }

        logger.info(`Exclusão sincronizada para personagem #${characterId} (app=${deletedApplicationId || 'sem-app'}, origem=${isRemoteOrigin ? 'portal' : 'jogo'}, supabase=${syncedRemote || isRemoteOrigin})`);
        return true;
    }

    async function syncRemoteDeletionToLocal(remoteApp, { notifyPlayer = false } = {}) {
        const remoteStatus = String(remoteApp?.status || '').trim().toLowerCase();
        if (!remoteApp?.id || (remoteStatus !== 'deleted' && !remoteApp.deleted_at)) {
            return false;
        }

        let profile = null;
        const candidateIds = [
            Number(remoteApp.game_character_id) || 0,
            Number(remoteApp.last_game_character_id) || 0,
        ].filter((id) => Number.isSafeInteger(id) && id > 0);

        for (const candidateId of candidateIds) {
            profile = await database.getProfile(candidateId);
            if (profile) break;
        }
        if (!profile && typeof database.findProfileByAnyApplicationId === 'function') {
            profile = await database.findProfileByAnyApplicationId(remoteApp.id);
        } else if (!profile && typeof database.findProfileByApplicationId === 'function') {
            profile = await database.findProfileByApplicationId(remoteApp.id);
        }

        const characterId = Number(profile?.character_id || candidateIds[0] || 0);
        if (!Number.isSafeInteger(characterId) || characterId <= 0) {
            return false;
        }

        const deletedBy = remoteApp.deleted_by ? String(remoteApp.deleted_by) : 'Portal Web / Ministério';
        const deletedReason = remoteApp.deleted_reason ? String(remoteApp.deleted_reason) : 'Personagem deletado via Portal Web/Admin';
        const onlinePlayer = resolveOnlinePlayerByCharacterId(characterId);

        if (isPlayerConnected(onlinePlayer) && typeof core.characters?.delete === 'function') {
            if (notifyPlayer && viccsUi?.notify) {
                const reasonPreview = deletedReason.slice(0, 90);
                viccsUi.notify(onlinePlayer, {
                    title: 'Personagem Deletado',
                    description: `${reasonPreview} — A conta e o conteúdo de Gringottes deste personagem também serão removidos permanentemente.`.slice(0, 220),
                    tone: 'warning',
                    duration: 9000,
                });
            }
            remoteDeletionInProgress.add(characterId);
            try {
                const deletedOnline = await core.characters.delete(onlinePlayer, characterId);
                if (deletedOnline) return true;
            } catch (error) {
                logger.warn(`Exclusão online de #${characterId} falhou, aplicando limpeza em banco: ${error instanceof Error ? error.message : String(error)}`);
            } finally {
                remoteDeletionInProgress.delete(characterId);
            }
        }

        const markedHmp = typeof database.markHmpCharacterDeleted === 'function'
            ? await database.markHmpCharacterDeleted(characterId)
            : false;
        const alreadyCleaned = Boolean(profile?.deleted_at && !profile?.supabase_application_id && profile?.application_status === 'deleted');
        if (!markedHmp && alreadyCleaned) {
            return false;
        }

        if (typeof database.markProfileDeleted === 'function') {
            await database.markProfileDeleted(characterId, {
                deletedBy,
                deletedReason,
            });
        }

        try {
            events.emit('viccs:characters:deleted', {
                characterId,
                applicationId: String(remoteApp.id),
                discordId: remoteApp.discord_id || profile?.discord_id || null,
                source: 'remote',
                timestamp: Date.now(),
            });
        } catch (_) {}

        if (viccsCore.audit?.record) {
            try {
                await viccsCore.audit.record({
                    resource: 'viccs-characters',
                    action: 'character.deleted_from_remote',
                    actorCharacterId: null,
                    actorName: deletedBy,
                    targetCharacterId: characterId,
                    reason: deletedReason,
                    after: {
                        characterId,
                        applicationId: String(remoteApp.id),
                        markedHmp,
                    },
                });
            } catch (_) {}
        }

        logger.info(`Exclusão remota sincronizada para personagem local #${characterId} (app=${remoteApp.id}, hmpUpdated=${markedHmp})`);
        return true;
    }

    async function reconcileUnreconciledLocalDeletions(limit = 15) {
        if (typeof database.listUnreconciledDeletedCharacters !== 'function') return 0;
        let rows = [];
        try {
            rows = await database.listUnreconciledDeletedCharacters(limit);
        } catch (_) {
            return 0;
        }
        if (!Array.isArray(rows) || !rows.length) return 0;

        let count = 0;
        for (const row of rows) {
            const characterId = Number(row?.character_id || 0);
            if (!Number.isSafeInteger(characterId) || characterId <= 0) continue;
            await handleCharacterDeleted({
                characterId,
                character: { id: characterId },
                deletedBy: 'Reconciliação Automática',
                reason: 'Personagem deletado no jogo',
            });
            count += 1;
        }
        return count;
    }

    async function syncRemoteApplicationStatusToLocal(remoteApp, { notifyPlayer = false } = {}) {
        const rawStatus = String(remoteApp?.status || '').trim().toLowerCase();
        if (remoteApp?.id && (rawStatus === 'deleted' || remoteApp?.deleted_at)) {
            return await syncRemoteDeletionToLocal(remoteApp, { notifyPlayer });
        }

        const remoteStatus = normalizeApplicationStatus(remoteApp?.status);
        if (!remoteApp?.id || !remoteStatus) return false;

        let profile = Number(remoteApp.game_character_id) > 0
            ? await database.getProfile(Number(remoteApp.game_character_id))
            : null;
        if (!profile && typeof database.findProfileByApplicationId === 'function') {
            profile = await database.findProfileByApplicationId(remoteApp.id);
        }
        if (!profile) return false;

        const prevStatus = normalizeApplicationStatus(profile.application_status) || null;
        const reviewedBy = remoteApp.reviewed_by ? String(remoteApp.reviewed_by) : null;
        const reviewerNotes = remoteApp.reviewer_notes ? String(remoteApp.reviewer_notes) : null;

        const changed =
            prevStatus !== remoteStatus
            || (reviewedBy || null) !== (profile.application_reviewed_by || null)
            || (reviewerNotes || null) !== (profile.application_reviewer_notes || null);

        if (!changed) return false;

        await database.updateApplicationStatus(profile.character_id, {
            status: remoteStatus,
            reviewedBy,
            reviewerNotes,
        });

        events.emit('viccs:characters:applicationStatusChanged', {
            characterId: profile.character_id,
            applicationId: String(remoteApp.id),
            previousStatus: prevStatus,
            status: remoteStatus,
            reviewedBy,
            reviewerNotes,
            timestamp: Date.now(),
        });

        if (notifyPlayer && prevStatus !== remoteStatus && config.statusSync?.notifyOnlinePlayers !== false) {
            const targetPlayer = resolveOnlinePlayerByCharacterId(profile.character_id);
            if (isPlayerConnected(targetPlayer)) {
                const notice =
                    remoteStatus === 'approved'
                        ? {
                            title: 'Expresso de Hogwarts — Aprovado!',
                            description: 'Sua ficha foi aprovada com louvor pelo Ministério da Magia.',
                            tone: 'success',
                            duration: 7500,
                        }
                        : remoteStatus === 'rejected'
                            ? {
                                title: 'Ministério da Magia — Parecer Emitido',
                                description: reviewerNotes
                                    ? `Sua ficha foi indeferida: ${reviewerNotes.slice(0, 120)}`
                                    : 'Sua ficha foi indeferida. Consulte os detalhes no portal ACCIO RP.',
                                tone: 'warning',
                                duration: 8500,
                            }
                            : {
                                title: 'Ministério da Magia — Em Análise',
                                description: 'Sua ficha retornou para análise ministerial.',
                                tone: 'info',
                                duration: 6500,
                            };
                viccsUi.notify(targetPlayer, notice);
            }
        }

        return true;
    }

    async function dispatchAndSyncApplicationStatus(app, { expectedStatus = null, previousStatus = null, source = 'poll', notifyPlayer = true } = {}) {
        const targetStatus = normalizeApplicationStatus(expectedStatus || app?.status);
        if (!app?.id || !targetStatus || !supabaseBridge.isConfigured()) {
            return { ok: false, reason: 'invalid_state' };
        }

        const claim = await supabaseBridge.claimWebhookDispatch(app.id, targetStatus);
        if (!claim?.claimed) {
            await syncRemoteApplicationStatusToLocal(app, { notifyPlayer });
            return { ok: true, claimed: false, reason: claim?.reason || 'already_notified' };
        }

        const mergedApp = {
            ...app,
            ...(claim.application && typeof claim.application === 'object' ? claim.application : {}),
            status: targetStatus,
        };
        const resolvedPrevStatus = previousStatus ?? claim.previous_status ?? null;

        const dispatchResult = await webhookDispatcher.dispatch(mergedApp, {
            status: targetStatus,
            previousStatus: resolvedPrevStatus,
        });

        if (!dispatchResult.ok && dispatchResult.reason !== 'disabled_or_unsupported') {
            await supabaseBridge.releaseWebhookDispatch(mergedApp.id, targetStatus, resolvedPrevStatus);
            return { ok: false, claimed: true, reason: dispatchResult.reason || 'dispatch_failed' };
        }

        if (dispatchResult.ok && viccsCore.audit?.record) {
            await viccsCore.audit.record({
                resource: 'viccs-characters',
                action: `application.webhook.${targetStatus}`,
                actorCharacterId: null,
                actorName: mergedApp.reviewed_by || config.statusSync?.defaultReviewer || 'Gabinete Ministerial',
                targetCharacterId: Number(mergedApp.game_character_id) || null,
                reason: `Webhook '${targetStatus}' enviado via ${dispatchResult.method} (${source})`,
                before: resolvedPrevStatus ? { status: resolvedPrevStatus } : null,
                after: {
                    applicationId: mergedApp.id,
                    status: targetStatus,
                    destination: dispatchResult.destination,
                },
            });
        }

        await syncRemoteApplicationStatusToLocal(mergedApp, { notifyPlayer });
        return { ok: true, claimed: true, dispatchResult, application: mergedApp };
    }

    async function syncApplicationStatusesAndWebhooks({ source = 'tick' } = {}) {
        if (statusPollInFlight || !supabaseBridge.isConfigured() || config.statusSync?.enabled === false) {
            return { processed: 0, skipped: true };
        }
        statusPollInFlight = true;
        lastStatusPollAt = Date.now();
        let processed = 0;

        try {
            const batchSize = Math.max(1, Math.min(100, Number(config.statusSync?.batchSize) || 25));
            const pendingWebhooks = await supabaseBridge.listPendingWebhookApplications(batchSize);
            for (const row of pendingWebhooks) {
                const outcome = await dispatchAndSyncApplicationStatus(row, {
                    expectedStatus: row.status,
                    previousStatus: row.webhook_notified_status || null,
                    source,
                    notifyPlayer: true,
                });
                if (outcome.claimed && outcome.ok) {
                    processed += 1;
                }
            }

            processed += await reconcileUnreconciledLocalDeletions(15);

            const appIdsSet = new Set();
            if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
                const onlinePlayers = PlayerManager.getAll();
                if (Array.isArray(onlinePlayers)) {
                    for (const player of onlinePlayers) {
                        if (!isPlayerConnected(player)) continue;
                        const activeChar = core.characters?.active ? core.characters.active(player) : null;
                        if (!activeChar?.id) continue;
                        const profile = await database.getProfile(activeChar.id);
                        if (profile?.supabase_application_id) {
                            appIdsSet.add(String(profile.supabase_application_id));
                        }
                    }
                }
            }

            if (typeof database.listActiveLinkedProfiles === 'function') {
                const linkedProfiles = await database.listActiveLinkedProfiles(50);
                if (Array.isArray(linkedProfiles)) {
                    for (const row of linkedProfiles) {
                        if (row?.supabase_application_id) {
                            appIdsSet.add(String(row.supabase_application_id));
                        }
                    }
                }
            }

            const appIdsToCheck = [...appIdsSet];
            if (appIdsToCheck.length > 0) {
                const remoteRows = await supabaseBridge.fetchApplicationsByIds(appIdsToCheck);
                for (const remoteApp of remoteRows) {
                    const updatedLocal = await syncRemoteApplicationStatusToLocal(remoteApp, { notifyPlayer: true });
                    if (updatedLocal) processed += 1;
                }
            }

            return { processed, skipped: false };
        } catch (error) {
            logger.warn(`Erro no ciclo de sincronia de status/webhooks (${source}): ${error instanceof Error ? error.message : String(error)}`);
            return { processed, skipped: false, error: error instanceof Error ? error.message : String(error) };
        } finally {
            statusPollInFlight = false;
        }
    }

    async function setApplicationStatusByAdmin({ identifier, status, reviewerNotes = '', reviewedBy = '' }) {
        const targetStatus = normalizeApplicationStatus(status);
        if (!targetStatus) {
            return { ok: false, reason: 'Status inválido. Use pending, approved ou rejected.' };
        }
        if (!supabaseBridge.isConfigured()) {
            return { ok: false, reason: 'Ponte Supabase desativada em viccs-characters.' };
        }

        const existing = await supabaseBridge.findApplicationForAdmin(identifier);
        if (!existing) {
            return { ok: false, reason: `Nenhuma ficha encontrada para '${identifier}'.` };
        }

        const previousStatus = normalizeApplicationStatus(existing.status);
        const finalReviewer = String(reviewedBy || '').trim() || config.statusSync?.defaultReviewer || 'Gabinete Ministerial';
        const updated = await supabaseBridge.updateApplicationStatus({
            applicationId: existing.id,
            status: targetStatus,
            reviewerNotes,
            reviewedBy: finalReviewer,
        });
        if (!updated) {
            return { ok: false, reason: 'Falha ao gravar novo status no Supabase.' };
        }

        const outcome = await dispatchAndSyncApplicationStatus(updated, {
            expectedStatus: targetStatus,
            previousStatus,
            source: 'admin-command',
            notifyPlayer: true,
        });

        if (viccsCore.audit?.record) {
            await viccsCore.audit.record({
                resource: 'viccs-characters',
                action: 'application.status.updated',
                actorCharacterId: null,
                actorName: finalReviewer,
                targetCharacterId: Number(updated.game_character_id) || null,
                reason: reviewerNotes || `Alteração administrativa para '${targetStatus}'`,
                before: { status: previousStatus },
                after: { applicationId: updated.id, status: targetStatus },
            });
        }

        return {
            ok: true,
            application: updated,
            previousStatus,
            webhookSent: Boolean(outcome.dispatchResult?.ok),
            webhookMethod: outcome.dispatchResult?.method || null,
        };
    }

    function resolveTrustedDiscord(session) {
        const verified = viccsCore.auth.getVerifiedSession(session?.player);
        if (verified?.discordId) {
            return { discordId: verified.discordId, applicationId: verified.applicationId || null, verified: true };
        }

        if (config.featureToggles?.allowAssertedDiscordInDev && !config.featureToggles?.requireWhitelistVerification) {
            const devDiscord =
                session?.player?.discordId ||
                (session?.principal?.provider === 'client-discord' ? session.principal.subject : null);
            if (devDiscord) {
                return { discordId: String(devDiscord), applicationId: null, verified: false };
            }
        }

        return null;
    }

    async function ensureCharacterData(session, character) {
        if (!character?.id) return null;

        let profile = await database.getProfile(character.id);
        let wand = await database.getWand(character.id);

        const identity = resolveTrustedDiscord(session);
        let syncedFromSupabase = false;
        let whitelistData = null;

        if ((!profile || !profile.supabase_application_id) && identity && supabaseBridge.isConfigured()) {
            try {
                const approved = identity.applicationId
                    ? await supabaseBridge.fetchApplicationById(identity.applicationId)
                    : await supabaseBridge.fetchApprovedApplication(identity.discordId);

                if (approved) {
                    const alreadyOwned = await database.isApplicationClaimedElsewhere(approved.id, character.id);
                    if (alreadyOwned) {
                        logger.warn(`Tentativa bloqueada de reutilizar ficha Supabase ${approved.id} no personagem #${character.id}`);
                    } else {
                        whitelistData = normalizeApplicationToProfile(approved, config.defaults, config.wandHandles);
                        syncedFromSupabase = Boolean(whitelistData);
                    }
                }
            } catch (syncErr) {
                logger.warn(`Busca inicial Supabase para char #${character.id} adiada: ${syncErr instanceof Error ? syncErr.message : String(syncErr)}`);
            }
        } else if (
            profile?.supabase_application_id
            && supabaseBridge.isConfigured()
            && typeof supabaseBridge.fetchApplicationById === 'function'
        ) {
            try {
                const remoteApp = await supabaseBridge.fetchApplicationById(profile.supabase_application_id, {
                    requireApproved: false,
                    includeDeleted: true,
                });
                if (remoteApp && (String(remoteApp.status || '').trim().toLowerCase() === 'deleted' || remoteApp.deleted_at)) {
                    await syncRemoteDeletionToLocal(remoteApp, { notifyPlayer: true });
                    return { deleted: true, profile: null, wand: null };
                }
                if (remoteApp) {
                    const membership = houses?.membership?.get && session?.player ? await houses.membership.get(session.player) : null;
                    const activeGameHouse = membership?.house || profile.house || null;
                    const normalizedPref = normalizeApplicationToProfile(remoteApp, config.defaults, config.wandHandles);
                    await syncRemoteApplicationStatusToLocal(remoteApp, { notifyPlayer: false });

                    if (!profile.preferred_house && normalizedPref?.preferredHouse) {
                        profile = await database.upsertProfile(character.id, {
                            ...profile,
                            supabaseApplicationId: profile.supabase_application_id,
                            discordId: profile.discord_id,
                            fullName: profile.full_name || normalizedPref.fullName,
                            birthDate: profile.birth_date,
                            birthPlace: profile.birth_place,
                            bloodStatus: profile.blood_status,
                            dormitory: profile.dormitory,
                            academicYear: profile.academic_year,
                            patronus: profile.patronus,
                            preferredHouse: normalizedPref.preferredHouse,
                            characterBackstory: profile.character_backstory || normalizedPref.characterBackstory,
                            wordCount: profile.word_count || normalizedPref.wordCount,
                            house: profile.house,
                            secondaryHouse: profile.secondary_house,
                            hatstall: Boolean(profile.hatstall),
                            introCompleted: Boolean(profile.intro_completed),
                        });
                    }

                    if (activeGameHouse && profile.house !== activeGameHouse) {
                        profile = await database.updateSortingResult(character.id, {
                            primaryHouse: activeGameHouse,
                            secondaryHouse: profile.secondary_house || null,
                            hatstall: Boolean(profile.hatstall),
                        });
                    }

                    const remoteSorted = remoteApp.sorted_house ? String(remoteApp.sorted_house).trim().toLowerCase() : null;
                    const remoteCharId = Number(remoteApp.game_character_id) || 0;
                    if (
                        (activeGameHouse && remoteSorted !== activeGameHouse)
                        || (activeGameHouse && remoteCharId !== Number(character.id))
                    ) {
                        await supabaseBridge.syncSortingOutcome({
                            applicationId: profile.supabase_application_id,
                            sortedHouse: activeGameHouse,
                            secondaryHouse: profile.secondary_house || null,
                            isHatstall: Boolean(profile.hatstall),
                            gameCharacterId: character.id,
                        });
                        lastSyncedHouseByChar.set(character.id, activeGameHouse || '');
                    } else if (!activeGameHouse && remoteCharId !== Number(character.id) && supabaseBridge.linkGameCharacter) {
                        await supabaseBridge.linkGameCharacter({
                            applicationId: profile.supabase_application_id,
                            gameCharacterId: character.id,
                        });
                    }
                }
            } catch (syncErr) {
                logger.warn(`Reconciliação Supabase em char #${character.id} adiada: ${syncErr instanceof Error ? syncErr.message : String(syncErr)}`);
            }
        }

        if (!profile || syncedFromSupabase) {
            profile = await database.upsertProfile(character.id, {
                supabaseApplicationId: whitelistData?.supabaseApplicationId || profile?.supabase_application_id || null,
                discordId: identity?.discordId || profile?.discord_id || null,
                fullName: whitelistData?.fullName || profile?.full_name || character.name || null,
                birthDate: whitelistData?.birthDate || profile?.birth_date || '',
                birthPlace: whitelistData?.birthPlace || profile?.birth_place || config.defaults?.defaultBirthPlace || 'Grã-Bretanha',
                bloodStatus: whitelistData?.bloodStatus || profile?.blood_status || config.defaults?.defaultBloodStatus || 'half-blood',
                dormitory: whitelistData?.dormitory || profile?.dormitory || 'wizard',
                academicYear: Number(profile?.academic_year || config.defaults?.startingAcademicYear || 1),
                patronus: whitelistData?.patronus || profile?.patronus || '',
                preferredHouse: whitelistData?.preferredHouse || profile?.preferred_house || null,
                characterBackstory: whitelistData?.characterBackstory || profile?.character_backstory || null,
                wordCount: whitelistData?.wordCount || profile?.word_count || 0,
                house: profile?.house || null,
                secondaryHouse: profile?.secondary_house || null,
                hatstall: Boolean(profile?.hatstall),
                introCompleted: Boolean(profile?.intro_completed),
            });
        }

        if (!wand || syncedFromSupabase) {
            const defWand = whitelistData?.wand || config.defaults?.defaultWand || {};
            const handle = resolveWandHandle(defWand.handleId || wand?.handle_id, config.wandHandles);
            wand = await database.upsertWand(character.id, {
                wood: defWand.wood || wand?.wood || 'Carvalho Inglês',
                core: defWand.core || wand?.core || 'Pena de Fênix',
                length: defWand.length || wand?.length || '11 polegadas',
                flexibility: defWand.flexibility || wand?.flexibility || 'Firme',
                handleId: handle.id,
            });
        }

        if (
            syncedFromSupabase &&
            config.featureToggles?.autoApplyHouseFromWhitelist &&
            whitelistData?.preferredHouse &&
            houses?.membership?.set &&
            session?.player
        ) {
            const currentHouse = await houses.membership.get(session.player);
            if (!currentHouse) {
                await houses.membership.set(session.player, whitelistData.preferredHouse, {
                    resource: 'viccs-characters',
                    actor: session.player,
                    reason: 'Sincronização inicial de whitelist',
                });
                await database.updateSortingResult(character.id, {
                    primaryHouse: whitelistData.preferredHouse,
                    secondaryHouse: null,
                    hatstall: false,
                });
                profile = await database.getProfile(character.id);
            }
        }

        return { profile, wand, syncedFromSupabase };
    }

    async function openSheetForPlayer(player, initialTab = 'sheet', isIntroOnboarding = false) {
        const session = core.sessions.get(player);
        const character = core.characters.active(player);
        if (!session || !character) {
            viccsUi.notify(player, {
                title: 'Ficha Indisponível',
                description: 'Selecione um personagem antes de abrir sua ficha.',
                tone: 'warning',
            });
            return false;
        }

        try {
            const ensured = await ensureCharacterData(session, character);
            let membership = null;
            try {
                membership = houses?.membership?.get ? await houses.membership.get(player) : null;
            } catch (houseErr) {
                logger.warn(`Falha ao consultar casa em openSheetForPlayer(#${character.id}): ${houseErr instanceof Error ? houseErr.message : String(houseErr)}`);
            }
            const resolvedHeight = await readCharacterHeightPreset(character.id, ensured?.profile);
            const vm = buildCharacterSheetViewModel({
                character,
                profile: {
                    ...(ensured?.profile || {}),
                    height_preset: resolvedHeight.id,
                    height_scale: resolvedHeight.scale,
                },
                wand: ensured?.wand,
                house: membership?.house || ensured?.profile?.house,
                handles: config.wandHandles,
                initialTab,
                heightConfig: config.heightPresets,
            });

            if (isIntroOnboarding) {
                pendingIntroTriggers.add(player.id);
            }

            viccsUi.audioCue(player, 'uiOpen', 2);
            player.emit('viccs:characters:sheet:open', JSON.stringify({ ...vm, isIntroOnboarding }));
            return true;
        } catch (error) {
            logger.error(`Erro ao abrir Ficha & Varinha para player #${player.id}: ${error instanceof Error ? error.message : String(error)}`);
            viccsUi.notify(player, {
                title: 'Erro na Ficha Ministerial',
                description: 'Não foi possível carregar os dados da sua ficha agora.',
                tone: 'error',
            });
            return false;
        }
    }

    function getOptApi(name) {
        return viccsCore.ecosystem?.getApi ? viccsCore.ecosystem.getApi(name) : viccsCore.safeImport?.(name);
    }

    function runInventoryPatch(player, operations) {
        return new Promise((resolve, reject) => {
            if (!player?.inventory || typeof player.inventory.patch !== 'function') {
                reject(new Error('Inventário nativo indisponível nesta sessão.'));
                return;
            }
            let settled = false;
            const done = (err, result) => {
                if (settled) return;
                settled = true;
                if (err) reject(err instanceof Error ? err : new Error(String(err.message || err)));
                else resolve(result);
            };
            try {
                const ret = player.inventory.patch(operations, {}, done);
                if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                    ret.then((res) => { if (!settled) { settled = true; resolve(res); } }, (e) => { if (!settled) { settled = true; reject(e); } });
                }
            } catch (error) {
                if (!settled) {
                    settled = true;
                    reject(error);
                }
            }
        });
    }

    function runGearEquip(player, itemId, variation = null) {
        return new Promise((resolve, reject) => {
            if (!player?.gear || typeof player.gear.equip !== 'function') {
                resolve(null);
                return;
            }
            let settled = false;
            const done = (err, result) => {
                if (settled) return;
                settled = true;
                if (err) reject(err instanceof Error ? err : new Error(String(err.message || err)));
                else resolve(result);
            };
            const options = variation ? { variation: String(variation) } : {};
            try {
                const ret = player.gear.equip(itemId, options, done);
                if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                    ret.then((res) => { if (!settled) { settled = true; resolve(res); } }, (e) => { if (!settled) { settled = true; reject(e); } });
                }
            } catch (error) {
                if (!settled) {
                    settled = true;
                    reject(error);
                }
            }
        });
    }

    async function applyHouseRobesForPlayer(player, rawHouse = null, options = {}) {
        const character = core.characters?.active ? core.characters.active(player) : null;
        if (!player || !character) {
            return { ok: false, message: 'Selecione um personagem antes de sincronizar as vestes.' };
        }

        const profile = await database.getProfile(character.id);
        let targetHouse = rawHouse;
        if (!targetHouse && houses?.membership?.get) {
            try {
                const membership = await houses.membership.get(player);
                targetHouse = membership?.house || null;
            } catch (_) {}
        }
        if (!targetHouse) targetHouse = profile?.house || null;
        if (!targetHouse && options.allowUnaffiliated !== false && config.houseRobes?.applyUnaffiliatedOnJoin !== false) {
            targetHouse = 'unaffiliated';
        }

        try {
            if (houses?.membership?.sync) {
                await houses.membership.sync(player);
            }
        } catch (_) {}

        const nativeRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
        const isUnaffiliated = targetHouse === 'unaffiliated';
        let starterWardrobe = null;
        if (isUnaffiliated && core.metadata?.getCharacter) {
            try {
                starterWardrobe = await core.metadata.getCharacter(character.id, 'viccs:starterWardrobe');
            } catch (_) {
                starterWardrobe = null;
            }
        }
        const unaffiOutfit = starterWardrobe?.outfit || config.houseRobes?.unaffiliatedOutfitItemId || 'Outfit_003_Basic';
        const unaffiBack = starterWardrobe ? (starterWardrobe.back || '') : String(config.houseRobes?.unaffiliatedBackItemId ?? '').trim();
        const unaffiNeck = starterWardrobe ? (starterWardrobe.neck || '') : String(config.houseRobes?.unaffiliatedNeckItemId ?? '').trim();
        const plan = planHouseRobePatch({
            nativeRows,
            house: targetHouse,
            outfitItemId: isUnaffiliated ? unaffiOutfit : (config.houseRobes?.outfitItemId || 'Outfit_001_Basic'),
            unaffiliatedOutfitItemId: unaffiOutfit,
            backItemId: isUnaffiliated ? unaffiBack : (config.houseRobes?.backItemId || 'Back_001_Basic'),
            unaffiliatedBackItemId: unaffiBack,
            neckItemId: isUnaffiliated ? unaffiNeck : (config.houseRobes?.neckItemId || 'Neck_001_Basic'),
            force: Boolean(options.force),
            allowUnaffiliated: Boolean(options.allowUnaffiliated !== false && isUnaffiliated),
        });

        if (!plan.ok) {
            return { ok: false, message: plan.reason || 'Casa ainda não definida.' };
        }

        const inventoryApi = getOptApi('hmp-inventory');
        const giveOps = plan.operations.filter((op) => op.op === 'give');
        const equipOps = plan.operations.filter((op) => op.op === 'equip');

        try {
            if (giveOps.length > 0) {
                const patchResult = await runInventoryPatch(player, giveOps);
                const rev = Number(patchResult?.revision);
                if (Number.isSafeInteger(rev) && rev > 0 && typeof player.inventory?.waitForRevision === 'function') {
                    await player.inventory.waitForRevision(rev);
                }
            }

            let refreshedRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : nativeRows;
            const pendingEquipIds = new Set(equipOps.map((op) => op.itemId));
            for (const given of giveOps) {
                if (given.equipped === true) {
                    const row = refreshedRows.find((r) => String(r?.itemId || '').trim() === given.itemId);
                    if (row && row.equipped !== true) {
                        pendingEquipIds.add(given.itemId);
                    }
                }
            }

            for (const itemId of pendingEquipIds) {
                const matchedRow = refreshedRows.find((r) => String(r?.itemId || '').trim() === itemId);
                await runGearEquip(player, itemId, matchedRow?.variation || null);
            }

            if ((giveOps.length > 0 || pendingEquipIds.size > 0) && inventoryApi?.native?.save) {
                await inventoryApi.native.save(player, character);
            }

            await database.updateRobesState(character.id, {
                robesHouse: plan.house,
                robesApplied: true,
            });
            await syncPlayerGearAndLookSnapshot(player, character);

            if (viccsCore.audit?.record && (plan.operations.length > 0 || options.force)) {
                await viccsCore.audit.record({
                    resource: 'viccs-characters',
                    action: 'robes.applied',
                    actorCharacterId: character.id,
                    actorName: character.name || player.nickname || 'Jogador',
                    targetCharacterId: character.id,
                    reason: options.force
                        ? 'Reaplicação manual via Livro do Jogador'
                        : (plan.house === 'unaffiliated'
                            ? 'Uniforme inicial de ingressante em Hogwarts'
                            : 'Sincronização automática de uniforme escolar'),
                    after: { house: plan.house, operations: plan.operations.length, preservedCustomGear: plan.preservedCustomGear },
                });
            }

            if (isUnaffiliated && !unaffiBack && player?.gear?.unequip) {
                await runGearUnequipSlot(player, 'Back');
            }

            events.emit('viccs:characters:robesUpdated', {
                playerId: player.id,
                characterId: character.id,
                house: plan.house,
                applied: true,
                preservedCustomGear: plan.preservedCustomGear,
            });

            const successMsg = plan.preservedCustomGear
                ? 'Uniforme salvo no inventário sem sobrescrever seu traje atual.'
                : (plan.house === 'unaffiliated'
                    ? 'Vestes iniciais equipadas!'
                    : 'Vestes escolares da Casa aplicadas com sucesso!');

            return {
                ok: true,
                house: plan.house,
                preservedCustomGear: plan.preservedCustomGear,
                message: successMsg,
            };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.warn(`Falha ao aplicar vestes da Casa (${plan.house}) para char #${character.id}: ${msg}`);

            if (!profile?.robes_applied) {
                try {
                    await database.updateRobesState(character.id, {
                        robesHouse: plan.house,
                        robesApplied: false,
                    });
                } catch (_) {}
            }

            if (isUnaffiliated && !unaffiBack && player?.gear?.unequip) {
                await runGearUnequipSlot(player, 'Back');
            }

            events.emit('viccs:characters:robesUpdated', {
                playerId: player.id,
                characterId: character.id,
                house: plan.house,
                applied: false,
            });

            if (!options.silent) {
                viccsUi.notify(player, {
                    title: 'Vestes Escolares',
                    description: 'Sua Casa está salva, mas as vestes não responderam agora. Use "Reaplicar Vestes da Casa" no Livro [Esc].',
                    tone: 'warning',
                    duration: 6000,
                });
            }

            return {
                ok: false,
                recoverable: true,
                house: plan.house,
                message: 'Não foi possível aplicar o uniforme agora; sua Casa está preservada. Tente Reaplicar no Livro [Esc].',
            };
        }
    }

    const GEAR_SNAPSHOT_KEY = 'viccs:lastEquippedGear';
    const HMP_LOOK_KEY = 'look';
    const hydratedPlayers = new Set();
    const restoringGearPlayers = new Set();
    const restoringGeneration = new Map();
    let restoreGenerationSeq = 0;
    const EQUIPMENT_APPLY_GRACE_MS = 30000;
    const appliedEquipmentSlotsByPlayer = new Map();
    const stealthPlayers = new Set();
    const stealthSnapshots = new Map();
    const stealthRestoreTimers = new Map();
    const gearSettleTimers = new Map();
    const gearSaveTimers = new Map();

    function bumpRestoreGeneration(playerId) {
        const pid = Number(playerId);
        const nextGen = ++restoreGenerationSeq;
        restoringGeneration.set(pid, nextGen);
        return nextGen;
    }

    function cancelPendingGearRestore(playerId) {
        bumpRestoreGeneration(playerId);
        const timer = gearSettleTimers.get(playerId);
        if (timer) {
            if (Array.isArray(timer)) {
                for (const t of timer) clearTimeout(t);
            } else {
                clearTimeout(timer);
            }
            gearSettleTimers.delete(playerId);
        }
        restoringGearPlayers.delete(playerId);
    }

    function recordAppliedEquipmentSnapshot(playerId, charId, equippedObj, snapshotSlots) {
        if (!playerId || !charId || !snapshotSlots || typeof snapshotSlots !== 'object') return;
        const now = Date.now();
        let entry = appliedEquipmentSlotsByPlayer.get(playerId);
        if (!entry || Number(entry.characterId) !== Number(charId)) {
            entry = { characterId: Number(charId), slots: new Map() };
            appliedEquipmentSlotsByPlayer.set(playerId, entry);
        }
        for (const slot of GEAR_SLOTS) {
            const val = snapshotSlots[slot] ? String(snapshotSlots[slot]).trim() : null;
            if (val) {
                entry.slots.set(slot, { itemId: val, at: now });
            } else if (equippedObj && typeof equippedObj === 'object' && slot in equippedObj) {
                entry.slots.delete(slot);
            }
        }
        if (entry.slots.size === 0) appliedEquipmentSlotsByPlayer.delete(playerId);
    }

    function getProtectedAppliedEquipmentItem(playerId, charId, slot) {
        const entry = appliedEquipmentSlotsByPlayer.get(playerId);
        if (!entry || Number(entry.characterId) !== Number(charId)) return null;
        const rec = entry.slots.get(slot);
        if (!rec) return null;
        if (Date.now() - rec.at > EQUIPMENT_APPLY_GRACE_MS) {
            entry.slots.delete(slot);
            if (entry.slots.size === 0) appliedEquipmentSlotsByPlayer.delete(playerId);
            return null;
        }
        return rec.itemId;
    }

    function clearStealthRestoreTimers(playerId) {
        const list = stealthRestoreTimers.get(playerId);
        if (list) {
            for (const t of list) clearTimeout(t);
            stealthRestoreTimers.delete(playerId);
        }
    }

    function cloneJsonSafe(value) {
        if (value === null || value === undefined) return value;
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (_) {
            return null;
        }
    }

    function captureStealthAppearance(player, options = {}) {
        if (!player || !Number.isSafeInteger(Number(player.id))) return null;
        const pid = Number(player.id);
        stealthPlayers.add(pid);
        if (stealthSnapshots.has(pid) && !options.overwrite) {
            return stealthSnapshots.get(pid);
        }

        const character = core.characters?.active ? core.characters.active(player) : null;
        const charId = Number(character?.id || 0) || null;
        const equipped = readPlayerEquippedGear(player);
        const nativeRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
        const snapshot = buildGearSnapshotFromState({ equipped, nativeRows });
        const liveLook = readPlayerLiveLook(player);
        if (snapshot?.slots?.Back) {
            snapshot.hoodUp = Boolean(snapshot.hoodUp || player.gear?.hoodUp || liveLook?.hoodUp);
        }
        let wandStyle = null;
        let wandEquipped = null;
        try {
            if (typeof player.wand?.style === 'function') wandStyle = player.wand.style() || null;
            if (typeof player.wand?.equipped === 'function') wandEquipped = Boolean(player.wand.equipped());
        } catch (_) {}

        const entry = {
            playerId: pid,
            characterId: charId,
            snapshot,
            look: liveLook ? cloneJsonSafe(liveLook) : null,
            wandStyle: wandStyle ? String(wandStyle).trim() : null,
            wandEquipped,
            capturedAt: Date.now(),
            reason: String(options.reason || 'stealth'),
        };
        stealthSnapshots.set(pid, entry);
        return entry;
    }

    async function applyCapturedStealthPass(player, entry) {
        if (!isPlayerConnected(player) || !entry) return false;
        const activeChar = core.characters?.active ? core.characters.active(player) : null;
        if (entry.characterId && Number(activeChar?.id || 0) !== Number(entry.characterId)) {
            return false;
        }

        const pid = Number(player.id);
        restoringGearPlayers.add(pid);
        let applied = false;
        try {
            const liveEq = readPlayerEquippedGear(player);
            const liveRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
            const liveLook = readPlayerLiveLook(player);
            const plan = planGearRestorePatch({
                savedSnapshot: entry.snapshot,
                currentEquipped: liveEq,
                nativeRows: liveRows,
                currentLook: liveLook,
            });

            if (plan.shouldApply && player.gear) {
                const ok = await applyGearDiffSafely(player, plan.diff);
                if (ok) applied = true;
            }
            if (!entry.snapshot?.slots?.Back && player?.gear?.unequip) {
                const hadBack = Boolean(readEquippedSlotItemId(liveEq, 'Back') || extractGhostGearSlotsFromLook(liveLook).has('Back'));
                if (hadBack) {
                    const okBack = await runGearUnequipSlot(player, 'Back');
                    if (okBack) applied = true;
                }
            }
            if (entry.snapshot?.slots?.Back && typeof player.gear?.setHood === 'function') {
                const targetHood = Boolean(entry.snapshot.hoodUp);
                const curHood = Boolean(liveLook?.hoodUp !== undefined ? liveLook.hoodUp : player.gear?.hoodUp);
                if (curHood !== targetHood || plan.diff?.Back) {
                    try {
                        player.gear.setHood(targetHood);
                        applied = true;
                    } catch (_) {}
                }
            }
            if (entry.look && typeof player.setLook === 'function') {
                const sanitized = entry.snapshot?.hasExplicitState
                    ? sanitizeLookGearWithSnapshot(entry.look, entry.snapshot.slots)
                    : { look: entry.look };
                const targetLook = sanitized.look || entry.look;
                let needsLook = !liveLook || JSON.stringify(liveLook.presets || {}) !== JSON.stringify(targetLook.presets || {});
                if (!needsLook && JSON.stringify(liveLook.gear || []) !== JSON.stringify(targetLook.gear || [])) {
                    needsLook = true;
                }
                if (needsLook) {
                    await new Promise((resolve) => {
                        let done = false;
                        const finish = () => {
                            if (done) return;
                            done = true;
                            resolve();
                        };
                        try {
                            const ret = player.setLook(targetLook, finish);
                            if (ret && typeof ret.then === 'function') {
                                ret.then(finish, finish);
                            } else if (player.setLook.length < 2) {
                                finish();
                            }
                        } catch (_) {
                            finish();
                        }
                        setTimeout(finish, 600);
                    });
                    applied = true;
                }
            }
            if (entry.wandStyle && typeof player.wand?.setStyle === 'function') {
                try {
                    const curWand = player.wand?.style?.();
                    if (curWand !== entry.wandStyle) {
                        const ret = player.wand.setStyle(entry.wandStyle, () => {});
                        if (ret && typeof ret.then === 'function') await ret.catch(() => {});
                        applied = true;
                    }
                } catch (_) {}
            }
            if (entry.wandEquipped === true && typeof player.wand?.equip === 'function' && player.wand?.equipped?.() === false) {
                const charId = entry.characterId || activeChar?.id || null;
                const ownership = await checkWandOwnership({
                    characterId: charId,
                    character: activeChar,
                    player,
                    wandsApi: database?.getWand ? { get: (id) => database.getWand(id) } : null,
                    logger,
                });
                if (ownership.ok) {
                    try { player.wand.equip(); } catch (_) {}
                } else {
                    logger?.warn?.(`[wand-guard] bloqueado re-equip de varinha em stealth restore para char #${charId || '?'} (${ownership.reason})`);
                }
            } else if (entry.wandEquipped === false && typeof player.wand?.unequip === 'function' && player.wand?.equipped?.() === true) {
                try { player.wand.unequip(); } catch (_) {}
            }
            return applied;
        } finally {
            restoringGearPlayers.delete(pid);
        }
    }

    async function restoreStealthAppearance(player, options = {}) {
        if (!player || !Number.isSafeInteger(Number(player.id))) return false;
        const pid = Number(player.id);
        stealthPlayers.delete(pid);
        clearStealthRestoreTimers(pid);
        const entry = stealthSnapshots.get(pid) || null;
        stealthSnapshots.delete(pid);
        if (!entry || !isPlayerConnected(player)) return false;

        let touched = await applyCapturedStealthPass(player, entry);
        if (options.immediate) {
            if (touched) {
                const ch = core.characters?.active ? core.characters.active(player) : null;
                await syncPlayerGearAndLookSnapshot(player, ch, { force: true, allowAllEmpty: true, allowUnverified: false });
            }
            return touched;
        }

        const delays = [250, 900];
        const timers = [];
        delays.forEach((ms, idx) => {
            const t = setTimeout(() => {
                void (async () => {
                    try {
                        if (!isPlayerConnected(player) || stealthPlayers.has(pid)) return;
                        const changed = await applyCapturedStealthPass(player, entry);
                        if (changed) touched = true;
                        if (idx === delays.length - 1) {
                            stealthRestoreTimers.delete(pid);
                            const ch = core.characters?.active ? core.characters.active(player) : null;
                            if (touched && ch) {
                                const invApi = getOptApi('hmp-inventory');
                                await invApi?.native?.save?.(player, ch).catch?.(() => {});
                            }
                            await syncPlayerGearAndLookSnapshot(player, ch, { force: true, allowAllEmpty: true, allowUnverified: false });
                        }
                    } catch (_) {
                        if (idx === delays.length - 1) stealthRestoreTimers.delete(pid);
                    }
                })();
            }, ms);
            if (typeof t?.unref === 'function') t.unref();
            timers.push(t);
        });
        stealthRestoreTimers.set(pid, timers);
        return touched;
    }

    function clearGearSettleTimer(playerId) {
        bumpRestoreGeneration(playerId);
        const timer = gearSettleTimers.get(playerId);
        if (timer) {
            if (Array.isArray(timer)) {
                for (const t of timer) clearTimeout(t);
            } else {
                clearTimeout(timer);
            }
            gearSettleTimers.delete(playerId);
        }
        const saveTimer = gearSaveTimers.get(playerId);
        if (saveTimer) {
            clearTimeout(saveTimer);
            gearSaveTimers.delete(playerId);
        }
    }

    function readPlayerEquippedGear(player) {
        const g = player?.gear;
        if (!g || !('equipped' in g)) return null;
        try {
            const raw = typeof g.equipped === 'function' ? g.equipped() : g.equipped;
            return raw && typeof raw === 'object' ? raw : null;
        } catch (_) {
            return null;
        }
    }

    function readPlayerLiveLook(player) {
        if (!player || typeof player.getLook !== 'function') return null;
        try {
            const look = player.getLook();
            return look && typeof look === 'object' ? look : null;
        } catch (_) {
            return null;
        }
    }

    async function syncPlayerGearAndLookSnapshot(player, explicitCharacter = null, options = {}) {
        const isTwoArgOpts = Boolean(
            explicitCharacter
            && typeof explicitCharacter === 'object'
            && !('id' in explicitCharacter)
            && (
                'force' in explicitCharacter
                || 'allowAllEmpty' in explicitCharacter
                || 'allowUnverified' in explicitCharacter
                || 'cancelRestore' in explicitCharacter
                || 'fromEquipmentApply' in explicitCharacter
            ),
        );
        const resolvedCharacter = isTwoArgOpts ? null : explicitCharacter;
        const resolvedOpts = isTwoArgOpts ? explicitCharacter : (options && typeof options === 'object' ? options : {});
        const {
            force = false,
            allowAllEmpty = false,
            cancelRestore = undefined,
            fromEquipmentApply = false,
        } = resolvedOpts;

        if (!player || creatorBackdropStates.has(player.id) || pendingCreatorClaims.has(player.id)) return false;
        if (!force && (restoringGearPlayers.has(player.id) || stealthPlayers.has(player.id))) return false;
        if (force && cancelRestore !== false) {
            cancelPendingGearRestore(player.id);
        }
        const character = resolvedCharacter || (core.characters?.active ? core.characters.active(player) : null);
        const charId = Number(character?.id || 0);
        if (!charId || !core.metadata?.setCharacter) return false;

        const shouldAllowUnverified = resolvedOpts.allowUnverified === true
            || fromEquipmentApply === true
            || (force === true && resolvedOpts.allowUnverified === undefined && cancelRestore !== false);

        try {
            const equipped = readPlayerEquippedGear(player);
            const nativeRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
            const snapshot = buildGearSnapshotFromState({ equipped, nativeRows, allowUnverified: shouldAllowUnverified });

            // Preserva roupas aplicadas via equipment:apply caso inventory.list() ainda nao reflita o item
            if (!shouldAllowUnverified && equipped && typeof equipped === 'object') {
                for (const slot of GEAR_SLOTS) {
                    if (snapshot.slots[slot]) continue;
                    const protectedId = getProtectedAppliedEquipmentItem(player.id, charId, slot);
                    if (!protectedId) continue;
                    const rawSlot = equipped[slot];
                    const liveId = rawSlot && typeof rawSlot === 'object'
                        ? String(rawSlot.itemId || rawSlot.id || '').trim()
                        : (typeof rawSlot === 'string' ? rawSlot.trim() : '');
                    if (liveId === protectedId) {
                        snapshot.slots[slot] = protectedId;
                        const liveVar = rawSlot && typeof rawSlot === 'object' && rawSlot.variation
                            ? String(rawSlot.variation).trim()
                            : null;
                        if (liveVar) snapshot.variations[slot] = liveVar;
                    }
                }
            }

            if (shouldAllowUnverified) {
                recordAppliedEquipmentSnapshot(player.id, charId, equipped, snapshot.slots);
            }

            const hasAnySlot = Object.values(snapshot.slots).some(Boolean);
            if (hasAnySlot || (allowAllEmpty && snapshot.hasExplicitState)) {
                await core.metadata.setCharacter(charId, GEAR_SNAPSHOT_KEY, snapshot);
            }

            const liveLook = readPlayerLiveLook(player);
            if (liveLook && liveLook.presets && Array.isArray(liveLook.gear)) {
                    const prevLook = core.metadata?.getCharacter ? await core.metadata.getCharacter(charId, HMP_LOOK_KEY) : null;
                    const mergedPresets = { ...(liveLook.presets || {}) };
                    const isHexOrHair = (v, allowHair = false) => {
                        const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
                        if (allowHair && s === 'hair') return s;
                        return /^#[0-9a-f]{6}$/.test(s) ? s : '';
                    };
                    if (prevLook?.presets && typeof prevLook.presets === 'object') {
                        const prevHair = isHexOrHair(prevLook.presets.hairColour, false);
                        const prevBrow = isHexOrHair(prevLook.presets.browColour, true);
                        const prevEye = isHexOrHair(prevLook.presets.eyeColour, false);
                        if (prevHair && !isHexOrHair(mergedPresets.hairColour, false)) mergedPresets.hairColour = prevHair;
                        if (prevBrow && !isHexOrHair(mergedPresets.browColour, true)) mergedPresets.browColour = prevBrow;
                        if (prevEye && !isHexOrHair(mergedPresets.eyeColour, false)) mergedPresets.eyeColour = prevEye;
                    }
                    const prevBeard = isHexOrHair(prevLook?.facialHairColor, true);
                    const rawMergedLook = {
                        ...liveLook,
                        presets: mergedPresets,
                        ...(prevBeard && !isHexOrHair(liveLook.facialHairColor, true) ? { facialHairColor: prevBeard } : {}),
                        ...(prevLook?.pronoun ? { pronoun: prevLook.pronoun } : {}),
                    };
                    const lookSanitized = snapshot.hasExplicitState
                        ? sanitizeLookGearWithSnapshot(rawMergedLook, snapshot.slots)
                        : { look: rawMergedLook };
                    await core.metadata.setCharacter(charId, HMP_LOOK_KEY, lookSanitized.look);
            }
            return true;
        } catch (err) {
            logger.warn?.(`Falha ao salvar snapshot de vestimentas (char #${charId}): ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    async function applyGearDiffSafely(player, diff) {
        const entries = Object.entries(diff || {});
        if (!entries.length || !player?.gear) return false;
        const okApply = await runGearApplySlots(player, diff);
        if (okApply) return true;
        let touched = false;
        for (const [slotName, target] of entries) {
            try {
                if (target) {
                    const targetId = typeof target === 'string' ? target : target.itemId;
                    const targetVar = typeof target === 'object' ? (target.variation || null) : null;
                    await runGearEquip(player, targetId, targetVar);
                    touched = true;
                } else {
                    await runGearUnequipSlot(player, slotName);
                    touched = true;
                }
            } catch (_) {}
        }
        return touched;
    }

    async function restoreSavedCharacterGearOnSpawn(player, character) {
        const charId = Number(character?.id || 0);
        if (!player || !charId) return { hasSavedGear: false, restored: false };
        const startGen = restoringGeneration.get(player.id) || 0;

        let savedSnapshot = null;
        try {
            if (core.metadata?.getCharacter) {
                const rawSnap = await core.metadata.getCharacter(charId, GEAR_SNAPSHOT_KEY);
                if (rawSnap && typeof rawSnap === 'object') savedSnapshot = rawSnap;
            }
        } catch (_) {
            savedSnapshot = null;
        }
        if ((restoringGeneration.get(player.id) || 0) !== startGen) {
            return { hasSavedGear: false, restored: false, cancelled: true };
        }

        const nativeRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
        if (!savedSnapshot?.slots) {
            let starter = null;
            try {
                if (core.metadata?.getCharacter) {
                    const rawStarter = await core.metadata.getCharacter(charId, 'viccs:starterWardrobe');
                    if (rawStarter && typeof rawStarter === 'object') starter = rawStarter;
                }
            } catch (_) {
                starter = null;
            }
            if ((restoringGeneration.get(player.id) || 0) !== startGen) {
                return { hasSavedGear: false, restored: false, cancelled: true };
            }
            if (starter?.outfit) {
                savedSnapshot = {
                    version: 1,
                    slots: {
                        Outfit: starter.outfit || null,
                        Back: starter.back || null,
                        Head: starter.head || null,
                        Neck: starter.neck || null,
                        Hand: starter.hand || null,
                        Face: starter.face || null,
                    },
                    variations: {},
                    hoodUp: Boolean(starter.back && starter.hoodUp),
                };
            } else {
                const derived = buildGearSnapshotFromState({ equipped: null, nativeRows });
                if (Object.values(derived.slots).some(Boolean)) {
                    savedSnapshot = derived;
                }
            }
        }

        const currentEquipped = readPlayerEquippedGear(player);
        const currentLook = readPlayerLiveLook(player);
        if (savedSnapshot?.slots && Array.isArray(nativeRows) && nativeRows.length > 0) {
            const ownedSet = new Set(nativeRows.map((r) => String(r?.itemId || '').trim()).filter(Boolean));
            const sanitizedSlots = { ...savedSnapshot.slots };
            let sanitized = false;
            for (const slotName of GEAR_SLOTS) {
                const val = sanitizedSlots[slotName] ? String(sanitizedSlots[slotName]).trim() : null;
                if (val && !ownedSet.has(val)) {
                    // Nao remove slot recem-equipado via equipment:apply se inventory.list() ainda nao refletiu
                    const protectedId = getProtectedAppliedEquipmentItem(player.id, charId, slotName);
                    if (protectedId && protectedId === val) continue;
                    sanitizedSlots[slotName] = null;
                    sanitized = true;
                }
            }
            if (sanitized) {
                savedSnapshot = { ...savedSnapshot, slots: sanitizedSlots };
            }
        }
        const plan = planGearRestorePatch({ savedSnapshot, currentEquipped, nativeRows, currentLook });
        if (!plan.hasSavedGear) return { hasSavedGear: false, restored: false };

        for (const slotName of Object.keys(plan.diff)) {
            if (plan.diff[slotName] === null && getProtectedAppliedEquipmentItem(player.id, charId, slotName)) {
                delete plan.diff[slotName];
            }
        }
        plan.shouldApply = Object.keys(plan.diff).length > 0;

        clearGearSettleTimer(player.id);
        const myGen = restoringGeneration.get(player.id) || bumpRestoreGeneration(player.id);
        restoringGearPlayers.add(player.id);
        let appliedNow = false;
        if (plan.shouldApply && player.gear) {
            appliedNow = await applyGearDiffSafely(player, plan.diff);
        }
        if (restoringGeneration.get(player.id) !== myGen) {
            return { hasSavedGear: true, restored: Boolean(appliedNow), cancelled: true };
        }

        if (!savedSnapshot?.slots?.Back && !getProtectedAppliedEquipmentItem(player.id, charId, 'Back') && player?.gear?.unequip) {
            const unequippedBack = await runGearUnequipSlot(player, 'Back');
            if (unequippedBack) appliedNow = true;
        }
        if (restoringGeneration.get(player.id) !== myGen) {
            return { hasSavedGear: true, restored: Boolean(appliedNow), cancelled: true };
        }

        // Garante que HMP_LOOK_KEY (hmp-characters:look) nao mantenha entradas fantasma Back_*/Outfit_* em relogs futuros
        if (core.metadata?.getCharacter && core.metadata?.setCharacter) {
            try {
                const storedLook = await core.metadata.getCharacter(charId, HMP_LOOK_KEY);
                if (restoringGeneration.get(player.id) !== myGen) {
                    return { hasSavedGear: true, restored: Boolean(appliedNow), cancelled: true };
                }
                const cleanedStored = sanitizeLookGearWithSnapshot(storedLook, savedSnapshot.slots);
                if (cleanedStored.changed) {
                    await core.metadata.setCharacter(charId, HMP_LOOK_KEY, cleanedStored.look);
                }
            } catch (_) {}
        }
        if (restoringGeneration.get(player.id) !== myGen) {
            return { hasSavedGear: true, restored: Boolean(appliedNow), cancelled: true };
        }

        // Revalidacao em ondas apos WorldReady / CcdWire / Inventory revision 3-4 para evitar reequipamento tardio do Sobretudo
        const timers = [];
        const checkpoints = [1200, 3200, 6500];
        checkpoints.forEach((delayMs, idx) => {
            const t = setTimeout(() => {
                void (async () => {
                    try {
                        if (!isPlayerConnected(player)) return;
                        if (restoringGeneration.get(player.id) !== myGen) return;
                        const activeNow = core.characters?.active ? core.characters.active(player) : null;
                        if (Number(activeNow?.id || 0) !== charId) return;
                        const liveEq = readPlayerEquippedGear(player);
                        const liveRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
                        const liveLook = readPlayerLiveLook(player);
                        const latePlan = planGearRestorePatch({
                            savedSnapshot,
                            currentEquipped: liveEq,
                            nativeRows: liveRows,
                            currentLook: liveLook,
                        });
                        for (const slotName of Object.keys(latePlan.diff)) {
                            if (getProtectedAppliedEquipmentItem(player.id, charId, slotName)) {
                                delete latePlan.diff[slotName];
                            }
                        }
                        latePlan.shouldApply = Object.keys(latePlan.diff).length > 0;
                        if (restoringGeneration.get(player.id) !== myGen) return;
                        if (latePlan.shouldApply && player.gear) {
                            await applyGearDiffSafely(player, latePlan.diff);
                            if (restoringGeneration.get(player.id) !== myGen) return;
                            if (!savedSnapshot?.slots?.Back && !getProtectedAppliedEquipmentItem(player.id, charId, 'Back')) {
                                await runGearUnequipSlot(player, 'Back');
                            }
                            if (restoringGeneration.get(player.id) !== myGen) return;
                            if (latePlan.hoodUp && typeof player.gear?.setHood === 'function') {
                                try { player.gear.setHood(true); } catch (_) {}
                            }
                            const invApi = getOptApi('hmp-inventory');
                            await invApi?.native?.save?.(player, character).catch?.(() => {});
                        }
                        if (idx === checkpoints.length - 1 && restoringGeneration.get(player.id) === myGen) {
                            gearSettleTimers.delete(player.id);
                            restoringGearPlayers.delete(player.id);
                            await syncPlayerGearAndLookSnapshot(player, character, { force: true, cancelRestore: false, allowUnverified: false });
                        }
                    } catch (_) {
                        if (idx === checkpoints.length - 1 && restoringGeneration.get(player.id) === myGen) {
                            gearSettleTimers.delete(player.id);
                            restoringGearPlayers.delete(player.id);
                        }
                    }
                })();
            }, delayMs);
            if (typeof t?.unref === 'function') t.unref();
            timers.push(t);
        });
        gearSettleTimers.set(player.id, timers);

        if (appliedNow || plan.shouldApply) {
            if (plan.hoodUp && typeof player.gear?.setHood === 'function') {
                try { player.gear.setHood(true); } catch (_) {}
            }
            try {
                const invApi = getOptApi('hmp-inventory');
                await invApi?.native?.save?.(player, character);
            } catch (_) {}
        }

        if (restoringGeneration.get(player.id) === myGen) {
            void syncPlayerGearAndLookSnapshot(player, character, { force: true, cancelRestore: false, allowUnverified: false });
        }
        return { hasSavedGear: true, restored: Boolean(appliedNow || plan.shouldApply) };
    }

    async function beginOnboardingAfterSpawn(session, character, options = {}) {
        if (!session?.player || !character) return;
        const player = session.player;

        if (config.featureToggles?.requireWhitelistVerification && viccsCore.auth.isTicketBridgeConfigured()) {
            const verified = viccsCore.auth.getVerifiedSession(player);
            if (!verified) {
                player.emit('viccs:characters:link:open', JSON.stringify({
                    characterName: character.name,
                    canDismiss: false,
                    error: '',
                }));
                return;
            }
        }

        const ensured = await ensureCharacterData(session, character);
        if (ensured?.deleted) return;
        const gearRestore = await restoreSavedCharacterGearOnSpawn(player, character);
        hydratedPlayers.add(player.id);
        const membership = houses?.membership?.get ? await houses.membership.get(player) : null;
        const activeHouse = membership?.house || ensured?.profile?.house || null;
        const desiredRobesState = activeHouse || (config.houseRobes?.applyUnaffiliatedOnJoin !== false ? 'unaffiliated' : null);

        if (
            desiredRobesState
            && !gearRestore.hasSavedGear
            && config.houseRobes?.restoreOnCharacterLoaded !== false
            && (!ensured?.profile?.robes_applied || ensured?.profile?.robes_house !== desiredRobesState)
        ) {
            await applyHouseRobesForPlayer(player, desiredRobesState, {
                force: false,
                silent: true,
                allowUnaffiliated: true,
            });
        } else if (!gearRestore.hasSavedGear) {
            void syncPlayerGearAndLookSnapshot(player, character);
        }

        const savedIngameStyle = String(ensured?.wand?.ingame_style_id || '').trim();
        if (savedIngameStyle && typeof player?.wand?.setStyle === 'function') {
            try {
                const ret = player.wand.setStyle(savedIngameStyle, () => {});
                if (ret && typeof ret.then === 'function') await ret;
            } catch (_) {}
        }
        if (ensured?.wand?.wand_look_json) {
            try {
                const { applyWandLookToPlayer } = require('./wand-look');
                applyWandLookToPlayer(player, ensured.wand.wand_look_json, savedIngameStyle);
            } catch (_) {}
        }

        let deferSortingForQuests = false;
        let travellingToLondon = false;
        const spawnLoc = options?.spawnLocation || null;
        const isRestoredLastLocation = Boolean(spawnLoc && (spawnLoc.key === 'last' || spawnLoc.kind === 'last'));
        try {
            const questsApi = viccsCore.ecosystem?.getApi ? viccsCore.ecosystem.getApi('viccs-quests') : null;
            if (questsApi?.quests?.shouldDeferSorting) {
                deferSortingForQuests = await questsApi.quests.shouldDeferSorting(character.id);
            }
            if (!isRestoredLastLocation && deferSortingForQuests && !activeHouse && !ensured?.profile?.intro_completed) {
                const journeyCompleted = questsApi?.quests?.isJourneyCompleted
                    ? await questsApi.quests.isJourneyCompleted(character.id)
                    : false;
                const londonSpawn = questsApi?.quests?.getLondonSpawn?.()
                    || viccsCore?.locations?.load?.({})?.spawns?.londonDiagonAlley
                    || null;
                const currentArea = (() => {
                    try {
                        const loc = typeof player.location === 'function' ? player.location() : null;
                        return loc?.areaId || player.areaId || '';
                    } catch (_) {
                        return '';
                    }
                })();
                if (
                    !journeyCompleted
                    && londonSpawn?.position
                    && String(currentArea).toLowerCase() !== String(londonSpawn.areaId || '').toLowerCase()
                ) {
                    const targetLondonVw = Number.isSafeInteger(Number(londonSpawn.virtualWorld))
                        ? Math.max(0, Math.trunc(Number(londonSpawn.virtualWorld)))
                        : 0;
                    const currentVw = readPlayerVirtualWorld(player);
                    if (currentVw !== targetLondonVw && typeof player.setVirtualWorld === 'function') {
                        try {
                            player.setVirtualWorld(targetLondonVw);
                        } catch (_) {}
                    }
                    const mapTarget = String(londonSpawn.map || londonSpawn.areaId || '').trim();
                    if (mapTarget && typeof player.travelToMap === 'function') {
                        player.travelToMap(mapTarget, {
                            position: { ...londonSpawn.position },
                            yaw: londonSpawn.yaw,
                        });
                        travellingToLondon = true;
                    }
                }
            }
        } catch (err) {
            logger.warn?.(`Falha no encaminhamento pós-spawn para Londres: ${err instanceof Error ? err.message : String(err)}`);
        }

        if (!travellingToLondon) {
            ensureSharedLondonWorld(player, { reason: 'spawnOnboarding' });
        }

        try {
            const savedHeight = await readCharacterHeightPreset(character.id, ensured?.profile);
            applyHeightScaleToPlayer(player, savedHeight);
        } catch (_) {}

        events.emit('viccs:characters:onboardingReady', {
            playerId: player.id,
            characterId: character.id,
            house: activeHouse,
            introCompleted: Boolean(ensured?.profile?.intro_completed),
            deferSortingForQuests,
            travellingToLondon,
            timestamp: Date.now(),
        });

        if (pendingHeightChoiceChars.has(character.id)) {
            if (travellingToLondon) {
                deferredHeightPromptPlayers.set(player.id, {
                    characterId: character.id,
                    characterName: character.name || '',
                });
            } else {
                void openHeightPickerForPlayer(player, { isOnboarding: true });
            }
        }
    }

    async function pushCreatorPrefill(session) {
        const player = session?.player;
        if (!player || typeof player.emit !== 'function') return;

        const identity = resolveTrustedDiscord(session);
        if (!identity || !supabaseBridge.isConfigured()) {
            sendCreatorPolicy(player);
            return;
        }

        try {
            const approved = identity.applicationId
                ? await supabaseBridge.fetchApplicationById(identity.applicationId)
                : await supabaseBridge.fetchApprovedApplication(identity.discordId);
            const prefill = buildCreatorPrefillFromApplication(approved, config.wandHandles);
            if (!prefill) {
                sendCreatorPolicy(player);
                return;
            }

            if (
                identity.verified
                && approved?.id
                && !approved.game_character_id
                && !(await database.isApplicationClaimedElsewhere(approved.id, 0))
            ) {
                const normalizedProfile = normalizeApplicationToProfile(approved, config.defaults, config.wandHandles);
                if (normalizedProfile) {
                    pendingCreatorClaims.set(player.id, {
                        code: 'LAUNCHER-TICKET',
                        viaTicket: true,
                        discordId: identity.discordId,
                        application: approved,
                        normalizedProfile,
                        prefill,
                        verifiedAt: Date.now(),
                    });
                }
            }

            sendCreatorPolicy(player);
            player.emit('viccs:characters:creatorPrefill', JSON.stringify(prefill));
        } catch (_) {
            sendCreatorPolicy(player);
        }
    }

    async function verifyCreatorCodeForPlayer(player, rawCode) {
        if (!player || typeof player.emit !== 'function') return { ok: false, reason: 'Jogador inválido.' };
        const fail = (reason) => {
            player.emit('viccs:characters:creator:codeResult', JSON.stringify({ ok: false, reason }));
            return { ok: false, reason };
        };

        if (!viccsCore.auth.previewLinkCode) {
            return fail('Ponte de verificação não disponível nesta versão do viccs-core.');
        }

        const preview = await viccsCore.auth.previewLinkCode(player, rawCode);
        if (!preview?.ok) {
            return fail(preview?.reason || 'Código inválido ou expirado.');
        }

        if (!supabaseBridge.isConfigured()) {
            return fail('Sincronização com Supabase desativada no servidor.');
        }

        const requireApproved = config.featureToggles?.requireApprovedApplication !== false;
        const app = preview.applicationId
            ? await supabaseBridge.fetchApplicationById(preview.applicationId, { requireApproved: false })
            : await supabaseBridge.fetchApprovedApplication(preview.discordId);

        if (!app) {
            return fail('Nenhuma ficha correspondente a este código foi encontrada no Livro da Admissão.');
        }

        if (requireApproved && app.status !== 'approved') {
            const label = app.status === 'rejected'
                ? 'rejeitada pela moderação'
                : 'aguardando aprovação ministerial';
            return fail(`Esta ficha está ${label}. Aguarde a aprovação no site antes de criar o personagem.`);
        }

        if (app.game_character_id || await database.isApplicationClaimedElsewhere(app.id, 0)) {
            return fail('Esta ficha já foi vinculada a outro personagem criado no servidor.');
        }

        const normalizedProfile = normalizeApplicationToProfile(app, config.defaults, config.wandHandles);
        const prefill = buildCreatorPrefillFromApplication(app, config.wandHandles);
        if (!normalizedProfile || !prefill) {
            return fail('Dados incompletos na ficha do site para sincronização.');
        }

        pendingCreatorClaims.set(player.id, {
            code: preview.code,
            discordId: preview.discordId,
            application: app,
            normalizedProfile,
            prefill,
            verifiedAt: Date.now(),
        });

        sendCreatorPolicy(player);
        player.emit('viccs:characters:creator:codeResult', JSON.stringify({
            ok: true,
            code: preview.code,
            prefill,
        }));
        player.emit('viccs:characters:creatorPrefill', JSON.stringify(prefill));
        return { ok: true, prefill };
    }

    function prepareCreationForPlayer(player) {
        if (!player) return { ok: false, reason: 'Sessão inválida.' };
        const codeRequired = isCreationCodeRequired();
        const whitelistRequired = config.featureToggles?.requireWhitelistVerification === true;
        if ((codeRequired || whitelistRequired) && !isVerificationBackendReady()) {
            return {
                ok: false,
                reason: 'Sistema de verificação de cadastro indisponível no momento. Criação bloqueada.',
            };
        }
        const claim = pendingCreatorClaims.get(player.id) || null;
        if (!claim) {
            if (codeRequired || whitelistRequired) {
                return {
                    ok: false,
                    reason: 'Gere seu Código do Personagem no site e valide-o aqui antes de confirmar.',
                };
            }
            return { ok: true, claim: null };
        }
        const requireApproved = config.featureToggles?.requireApprovedApplication !== false;
        if (requireApproved && claim.application) {
            const appStatus = String(claim.application.status || '').trim().toLowerCase();
            if (appStatus !== 'approved') {
                return {
                    ok: false,
                    reason: 'A ficha vinculada não está aprovada. Aguarde a aprovação ministerial no site.',
                };
            }
        }
        return {
            ok: true,
            claim: {
                code: claim.code,
                applicationId: claim.application?.id || null,
                prefill: claim.prefill,
            },
        };
    }

    async function commitCreatorClaimForCharacter(session, character) {
        const player = session?.player;
        if (!player || !character?.id) return false;
        const claim = pendingCreatorClaims.get(player.id);
        if (!claim) return false;
        pendingCreatorClaims.delete(player.id);

        try {
            if (!claim.viaTicket) {
                const redeemed = await viccsCore.auth.consumeLinkCode(player, claim.code, {
                    expectedDiscordId: claim.discordId,
                });
                if (!redeemed?.ok) {
                    logger.warn(`Código ${claim.code} não pôde ser consumido na criação de #${character.id}: ${redeemed?.reason || 'erro'}`);
                    return false;
                }
            }

            const p = claim.normalizedProfile;
            await database.upsertProfile(character.id, {
                supabaseApplicationId: p.supabaseApplicationId,
                discordId: p.discordId || claim.discordId,
                fullName: p.fullName || character.name,
                birthDate: p.birthDate,
                birthPlace: p.birthPlace,
                bloodStatus: p.bloodStatus,
                dormitory: p.dormitory,
                academicYear: Number(config.defaults?.startingAcademicYear || 1),
                patronus: p.patronus,
                preferredHouse: p.preferredHouse,
                characterBackstory: p.characterBackstory,
                wordCount: p.wordCount,
                house: null,
                secondaryHouse: null,
                hatstall: false,
                introCompleted: false,
            });

            const handle = resolveWandHandle(p.wand?.handleId, config.wandHandles);
            await database.upsertWand(character.id, {
                wood: p.wand.wood,
                core: p.wand.core,
                length: p.wand.length,
                flexibility: p.wand.flexibility,
                handleId: handle.id,
            });

            if (p.supabaseApplicationId && supabaseBridge.linkGameCharacter) {
                await supabaseBridge.linkGameCharacter({
                    applicationId: p.supabaseApplicationId,
                    gameCharacterId: character.id,
                });
            }

            if (viccsCore.audit?.record) {
                await viccsCore.audit.record({
                    resource: 'viccs-characters',
                    action: 'character.synced_on_create',
                    actorCharacterId: character.id,
                    actorName: character.name || p.fullName || 'Jogador',
                    targetCharacterId: character.id,
                    reason: `Ficha ${p.supabaseApplicationId || claim.code} sincronizada no criador`,
                    after: {
                        applicationId: p.supabaseApplicationId,
                        dormitory: p.dormitory,
                        wandHandle: handle.id,
                        wordCount: p.wordCount,
                    },
                });
            }

            events.emit('viccs:auth:linked', { playerId: player.id, characterId: character.id });
            logger.info(`Personagem #${character.id} (${character.name}) sincronizado integralmente via código ${claim.code}`);
            return true;
        } catch (error) {
            logger.warn(`Erro ao consolidar sincronia de #${character.id}: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    function listConnectedPlayers() {
        try {
            if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
                return PlayerManager.getAll().filter((p) => p && p.connected !== false);
            }
        } catch (_) {}
        return [];
    }

    function runInventoryReplace(player, rows) {
        if (!player?.inventory || typeof player.inventory.replace !== 'function') return Promise.resolve(null);
        return new Promise((resolve) => {
            let settled = false;
            const finish = (err, res) => {
                if (settled) return;
                settled = true;
                if (err) {
                    logger.warn?.(`[viccs-characters] inventory.replace falhou para #${player.id}: ${err?.message || err}`);
                }
                resolve(err ? null : (res || { revision: player.inventory?.revision }));
            };
            try {
                const ret = player.inventory.replace(rows, finish);
                if (ret && typeof ret.then === 'function') {
                    ret.then((r) => finish(null, r), (e) => finish(e, null));
                }
            } catch (e) {
                finish(e, null);
            }
        });
    }

    function runGearApplySlots(player, slotMap) {
        if (!player?.gear || typeof player.gear.apply !== 'function') return Promise.resolve(false);
        return new Promise((resolve) => {
            let settled = false;
            const finish = (err) => {
                if (settled) return;
                settled = true;
                if (err && !/GEAR_SLOT_EMPTY|Nothing is equipped/i.test(String(err?.message || err))) {
                    logger.warn?.(`[viccs-characters] gear.apply falhou para #${player.id}: ${err?.message || err}`);
                }
                resolve(!err);
            };
            try {
                const ret = player.gear.apply(slotMap, finish);
                if (ret && typeof ret.then === 'function') {
                    ret.then(() => finish(null), (e) => finish(e));
                }
            } catch (e) {
                finish(e || new Error('gear_apply_failed'));
            }
        });
    }

    function runGearUnequipSlot(player, slotName) {
        if (!player?.gear || typeof player.gear.unequip !== 'function') return Promise.resolve(false);
        return new Promise((resolve) => {
            let settled = false;
            const finish = (err) => {
                if (settled) return;
                settled = true;
                resolve(!err);
            };
            try {
                const ret = player.gear.unequip(slotName, finish);
                if (ret && typeof ret.then === 'function') {
                    ret.then(() => finish(null), (e) => finish(e));
                }
            } catch (_) {
                finish(new Error('gear_unequip_failed'));
            }
        });
    }

    function formatBackdropError(err) {
        if (err instanceof Error) return err.message || err.name || 'Error';
        return String(err);
    }

    function clearCreatorWardrobeCosmetics(player, { resetMultiplier = true } = {}) {
        const errors = [];
        const okSteps = [];
        if (!player) return { ok: true, okSteps, errors };
        if (typeof player.setCosmetic === 'function') {
            for (const cosmeticSlot of Object.values(CREATOR_COSMETIC_SLOTS)) {
                try {
                    player.setCosmetic(cosmeticSlot, null);
                    okSteps.push(`setCosmetic:${cosmeticSlot}`);
                } catch (err) {
                    errors.push({ step: `clearCosmetics:${cosmeticSlot}`, message: formatBackdropError(err) });
                }
            }
        }
        if (resetMultiplier && typeof player.setGearStatMultiplier === 'function') {
            try {
                player.setGearStatMultiplier(null);
                okSteps.push('setGearStatMultiplier:null');
            } catch (err) {
                errors.push({ step: 'clearCosmetics:gearStatMultiplier', message: formatBackdropError(err) });
            }
        }
        return { ok: errors.length === 0, okSteps, errors };
    }

    function readEquippedSlotItemId(equippedMap, slotName) {
        if (!equippedMap || typeof equippedMap !== 'object') return null;
        const raw = equippedMap[slotName];
        if (!raw) return null;
        if (typeof raw === 'string') return raw.trim() || null;
        if (typeof raw === 'object' && raw.itemId) return String(raw.itemId).trim() || null;
        return null;
    }

    function resolveNativeCatalogHolder(itemId) {
        try {
            if (typeof InventoryCatalog !== 'undefined' && typeof InventoryCatalog?.get === 'function') {
                const def = InventoryCatalog.get(itemId);
                if (def && def.holder) return String(def.holder).trim() || 'ActorBackpack';
            }
        } catch (_) {}
        return 'ActorBackpack';
    }

    function buildCreatorReplaceRows(slotEntries) {
        return slotEntries
            .filter((e) => Boolean(e.itemId))
            .map((e) => ({
                itemId: e.itemId,
                holder: resolveNativeCatalogHolder(e.itemId),
                count: 1,
                variation: `creator_${e.slot.toLowerCase()}`,
                unique: true,
                identified: true,
                equipped: true,
                ...(e.slot === 'Back' ? { hoodUp: e.hoodUp } : {}),
                stats: { level: 0, offense: 0, defense: 0, cooldown: 0, upgrades: 0, traits: [] },
            }));
    }

    function buildCreatorGearApplyDiff(slotEntries, equippedNow, rowsNow) {
        const hasEquippedSnapshot = Boolean(equippedNow && typeof equippedNow === 'object');
        const rowById = new Map();
        for (const r of Array.isArray(rowsNow) ? rowsNow : []) {
            const id = String(r?.itemId || '').trim();
            if (id && !rowById.has(id)) rowById.set(id, r);
        }
        const applyMap = {};
        for (const entry of slotEntries) {
            const currentId = hasEquippedSnapshot ? readEquippedSlotItemId(equippedNow, entry.slot) : null;
            if (entry.itemId) {
                if (!hasEquippedSnapshot || currentId !== entry.itemId) {
                    const matched = rowById.get(entry.itemId);
                    applyMap[entry.slot] = matched?.variation
                        ? { itemId: entry.itemId, variation: String(matched.variation) }
                        : entry.itemId;
                }
            } else if (!hasEquippedSnapshot || currentId) {
                applyMap[entry.slot] = null;
            }
        }
        return applyMap;
    }

    async function applyCreatorWardrobeNativePreview(player, clean) {
        if (!player || player.connected === false) return;
        clearCreatorWardrobeCosmetics(player, { resetMultiplier: false });

        if (typeof player.setGearStatMultiplier === 'function') {
            try {
                player.setGearStatMultiplier(0);
            } catch (_) {}
        }

        const slotEntries = [
            { slot: 'Outfit', itemId: clean.outfit },
            { slot: 'Back', itemId: clean.back, hoodUp: Boolean(clean.back && clean.hoodUp) },
            { slot: 'Neck', itemId: clean.neck },
            { slot: 'Head', itemId: clean.head },
            { slot: 'Hand', itemId: clean.hand },
            { slot: 'Face', itemId: clean.face },
        ];

        const desiredById = new Map(slotEntries.filter((e) => Boolean(e.itemId)).map((e) => [e.itemId, e]));
        const currentRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
        let inventorySynced = false;

        if (typeof player.inventory?.patch === 'function') {
            const keepIds = new Set();
            const removeOps = [];
            const giveOps = [];
            for (const row of Array.isArray(currentRows) ? currentRows : []) {
                if (!row || typeof row !== 'object') continue;
                const itemId = String(row.itemId || '').trim();
                if (!itemId) continue;
                const wanted = desiredById.get(itemId);
                const keepRow = Boolean(wanted)
                    && !keepIds.has(itemId)
                    && (wanted.slot !== 'Back' || Boolean(row.hoodUp) === wanted.hoodUp);
                if (keepRow) {
                    keepIds.add(itemId);
                } else {
                    removeOps.push({
                        op: 'remove',
                        itemId,
                        count: Math.max(1, Math.trunc(Number(row.count) || 1)),
                        ...(row.variation ? { variation: String(row.variation) } : {}),
                        ...(row.unique === true ? { unique: true } : {}),
                    });
                }
            }
            for (const entry of slotEntries) {
                if (entry.itemId && !keepIds.has(entry.itemId)) {
                    giveOps.push({
                        op: 'give',
                        itemId: entry.itemId,
                        count: 1,
                        identified: true,
                        equipped: true,
                        ...(entry.slot === 'Back' ? { hoodUp: entry.hoodUp } : {}),
                    });
                }
            }
            const ops = [...removeOps, ...giveOps];
            if (ops.length === 0) {
                inventorySynced = true;
            } else {
                try {
                    const patchRes = await runInventoryPatch(player, ops);
                    const patchRev = Number(patchRes?.revision);
                    if (Number.isSafeInteger(patchRev) && patchRev > 0 && typeof player.inventory?.waitForRevision === 'function') {
                        await player.inventory.waitForRevision(patchRev);
                    }
                    inventorySynced = true;
                } catch (err) {
                    logger.warn?.(`[viccs-characters] Prévia patch falhou para #${player.id}: ${formatErrorDetail(err)}`);
                }
            }
        }

        if (!inventorySynced && typeof player.inventory?.replace === 'function') {
            const rows = buildCreatorReplaceRows(slotEntries);
            const repRes = await runInventoryReplace(player, rows);
            const rev = Number(repRes?.revision);
            if (Number.isSafeInteger(rev) && rev > 0 && typeof player.inventory?.waitForRevision === 'function') {
                try {
                    await player.inventory.waitForRevision(rev);
                } catch (_) {}
            }
        }

        const refreshedRows = typeof player.inventory?.list === 'function' ? player.inventory.list() : [];
        const equippedNow = readPlayerEquippedGear(player);
        const applyMap = buildCreatorGearApplyDiff(slotEntries, equippedNow, refreshedRows);
        if (Object.keys(applyMap).length === 0) return;

        await applyGearDiffSafely(player, applyMap);
    }

    function applyCreatorWardrobeCosmetics(player, rawSelection = null) {
        if (!player) return null;
        const clean = sanitizeCreatorWardrobeSelection(rawSelection || resolvedWardrobe.defaults, resolvedWardrobe);
        const state = creatorBackdropStates.get(player.id);
        if (state) {
            state.lastWardrobe = clean;
        }
        const expectedEpoch = state?.epoch ?? null;
        let queueState = wardrobePreviewState.get(player.id);
        if (!queueState) {
            queueState = { inFlight: false, next: null };
            wardrobePreviewState.set(player.id, queueState);
        }
        queueState.next = clean;
        if (!queueState.inFlight) {
            queueState.inFlight = true;
            void (async () => {
                try {
                    while (queueState.next && player.connected !== false) {
                        const liveState = creatorBackdropStates.get(player.id);
                        if (!liveState || (expectedEpoch !== null && liveState.epoch !== expectedEpoch)) {
                            break;
                        }
                        const target = queueState.next;
                        queueState.next = null;
                        await applyCreatorWardrobeNativePreview(player, target);
                    }
                } catch (err) {
                    logger.warn?.(`[viccs-characters] Falha na prévia nativa de vestes (#${player.id}): ${formatErrorDetail(err)}`);
                } finally {
                    queueState.inFlight = false;
                }
            })();
        }
        return clean;
    }

    function readPlayerVirtualWorld(player) {
        if (!player) return 0;
        try {
            const raw = Number(player.virtualWorld ?? 0);
            return Number.isSafeInteger(raw) ? raw : 0;
        } catch (_) {
            return 0;
        }
    }

    function readPlayerAreaId(player, explicitAreaId = '') {
        if (explicitAreaId && String(explicitAreaId).trim()) {
            return String(explicitAreaId).trim();
        }
        try {
            const loc = typeof player?.location === 'function' ? player.location() : player?.location;
            const fromLoc = String(loc?.areaId || loc?.area || '').trim();
            if (fromLoc) return fromLoc;
        } catch (_) {}
        try {
            return String(player?.areaId || '').trim();
        } catch (_) {
            return '';
        }
    }

    function ensureSharedLondonWorld(player, { reason = 'check', areaId = '', inPrivateStage = false } = {}) {
        if (!player || player.connected === false) return { converged: false, reason: 'offline' };
        const resolvedArea = readPlayerAreaId(player, areaId);
        const currentVw = readPlayerVirtualWorld(player);
        const decision = shouldConvergeToSharedLondonWorld({
            areaId: resolvedArea,
            currentVirtualWorld: currentVw,
            inCreator: creatorBackdropStates.has(player.id),
            inPrivateStage,
            backdropConfig: config.creatorBackdrop || {},
        });
        if (!decision.shouldConverge) {
            return { converged: false, fromVirtualWorld: currentVw, targetVirtualWorld: decision.targetVirtualWorld, reason: decision.reason };
        }
        if (typeof player.setVirtualWorld !== 'function') {
            return { converged: false, fromVirtualWorld: currentVw, targetVirtualWorld: decision.targetVirtualWorld, reason: 'setVirtualWorld_unavailable' };
        }
        try {
            player.setVirtualWorld(decision.targetVirtualWorld);
            logger.info?.(`[PlayerWorld] Convergência Londres (${reason}): player=${player.id} area='${resolvedArea}' vw ${currentVw} -> ${decision.targetVirtualWorld}`);
            return { converged: true, fromVirtualWorld: currentVw, targetVirtualWorld: decision.targetVirtualWorld, reason: decision.reason };
        } catch (err) {
            logger.warn?.(`[PlayerWorld] Falha ao convergir Londres (${reason}) player=${player.id}: ${err instanceof Error ? err.message : String(err)}`);
            return { converged: false, fromVirtualWorld: currentVw, targetVirtualWorld: decision.targetVirtualWorld, reason: 'setVirtualWorld_error' };
        }
    }

    function getHeightConfig() {
        const cfg = config.heightPresets && typeof config.heightPresets === 'object' ? config.heightPresets : {};
        return {
            enabled: cfg.enabled !== false,
            defaultPreset: resolveHeightPreset(cfg.defaultPreset, cfg).id,
            minScale: Number.isFinite(Number(cfg.minScale)) ? Number(cfg.minScale) : 0.7,
            maxScale: Number.isFinite(Number(cfg.maxScale)) ? Number(cfg.maxScale) : 1.25,
            presets: listHeightPresets(cfg),
        };
    }

    function applyHeightScaleToPlayer(player, rawPresetOrScale) {
        const preset = resolveHeightPreset(rawPresetOrScale, config.heightPresets);
        if (!player || player.connected === false) {
            return { applied: false, reason: 'offline', preset };
        }
        if (config.heightPresets?.enabled === false) {
            return { applied: false, reason: 'disabled', preset };
        }
        if (typeof player.setScale !== 'function') {
            return { applied: false, reason: 'native_setScale_unavailable', preset };
        }
        try {
            player.setScale(preset.scale);
            return { applied: true, reason: 'ok', preset };
        } catch (err) {
            logger.warn?.(`[height] Falha ao aplicar setScale(${preset.scale}) para player=${player.id}: ${err instanceof Error ? err.message : String(err)}`);
            return { applied: false, reason: 'setScale_error', preset };
        }
    }

    function parseOptionalPositiveScale(value) {
        if (value === null || value === undefined || typeof value === 'boolean') return null;
        if (typeof value === 'string' && value.trim() === '') return null;
        const num = Number(value);
        if (!Number.isFinite(num) || num <= 0) return null;
        return num;
    }

    function extractHeightInputFromRecord(record) {
        if (!record || typeof record !== 'object') return null;
        const rawPreset = record.height_preset ?? record.heightPreset ?? record.preset;
        const cleanPreset = typeof rawPreset === 'string' && rawPreset.trim() ? rawPreset.trim() : null;
        if (cleanPreset) return cleanPreset;
        const cleanScale = parseOptionalPositiveScale(record.height_scale ?? record.heightScale ?? record.scale);
        if (cleanScale !== null) return cleanScale;
        return null;
    }

    async function readCharacterHeightPreset(characterId, profileOverride = null) {
        const cid = Number(characterId || 0);
        const fromOverride = extractHeightInputFromRecord(profileOverride);
        if (fromOverride !== null) {
            return resolveHeightPreset(fromOverride, config.heightPresets);
        }
        if (cid > 0 && typeof database.getProfile === 'function') {
            try {
                const dbProfile = await database.getProfile(cid);
                const fromDb = extractHeightInputFromRecord(dbProfile);
                if (fromDb !== null) {
                    return resolveHeightPreset(fromDb, config.heightPresets);
                }
            } catch (_) {}
        }
        if (cid > 0 && core.metadata?.getCharacter) {
            try {
                const meta = await core.metadata.getCharacter(cid, HEIGHT_METADATA_KEY);
                const fromMeta = extractHeightInputFromRecord(meta);
                if (fromMeta !== null) {
                    return resolveHeightPreset(fromMeta, config.heightPresets);
                }
            } catch (_) {}
        }
        return resolveHeightPreset(null, config.heightPresets);
    }

    async function setCharacterHeightPreset(player, rawPresetOrScale) {
        const character = core.characters?.active ? core.characters.active(player) : null;
        if (!player || !character?.id) {
            return { ok: false, reason: 'character_missing', message: 'Selecione um personagem antes de ajustar a altura.' };
        }
        const preset = resolveHeightPreset(rawPresetOrScale, config.heightPresets);
        let persistedDb = false;
        if (typeof database.updateHeightPreset === 'function') {
            try {
                await database.updateHeightPreset(character.id, {
                    heightPreset: preset.id,
                    heightScale: preset.scale,
                });
                persistedDb = true;
            } catch (err) {
                logger.warn?.(`[height] Falha ao persistir height_preset em DB (char #${character.id}): ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (core.metadata?.setCharacter) {
            try {
                await core.metadata.setCharacter(character.id, HEIGHT_METADATA_KEY, {
                    preset: preset.id,
                    label: preset.label,
                    scale: preset.scale,
                    chosenAt: Date.now(),
                    updatedAt: Date.now(),
                });
            } catch (err) {
                logger.warn?.(`[height] Falha ao persistir metadata height_preset (char #${character.id}): ${formatBackdropError(err)}`);
            }
        }
        pendingHeightChoiceChars.delete(character.id);
        deferredHeightPromptPlayers.delete(player.id);
        const applyRes = creatorBackdropStates.has(player.id)
            ? { applied: false, reason: 'in_creator_deferred', preset }
            : applyHeightScaleToPlayer(player, preset);

        const result = {
            ok: true,
            characterId: character.id,
            preset: preset.id,
            label: preset.label,
            scale: preset.scale,
            persistedDb,
            applied: applyRes.applied,
            applyReason: applyRes.reason,
        };
        try {
            events.emit('viccs:characters:heightUpdated', { playerId: player.id, ...result });
        } catch (_) {}
        try {
            player.emit?.('viccs:characters:height:result', JSON.stringify(result));
        } catch (_) {}
        return result;
    }

    async function openHeightPickerForPlayer(player, { isOnboarding = false } = {}) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return false;
        const character = core.characters?.active ? core.characters.active(player) : null;
        if (!character?.id) return false;

        if (isOnboarding && core.metadata?.getCharacter) {
            try {
                const meta = await core.metadata.getCharacter(character.id, HEIGHT_METADATA_KEY);
                if (meta && meta.chosenAt) {
                    pendingHeightChoiceChars.delete(character.id);
                    deferredHeightPromptPlayers.delete(player.id);
                    return false;
                }
            } catch (err) {
                logger.warn?.(`[height] Falha ao ler metadata de onboarding de altura (char #${character.id}): ${formatBackdropError(err)}`);
            }
        }

        const cfg = getHeightConfig();
        const current = await readCharacterHeightPreset(character.id);
        pendingHeightChoiceChars.delete(character.id);
        deferredHeightPromptPlayers.delete(player.id);

        player.emit('viccs:characters:height:open', JSON.stringify({
            ...cfg,
            preset: current.id,
            label: current.label,
            scale: current.scale,
            characterId: character.id,
            characterName: character.name || '',
            hostSupportsSetScale: typeof player.setScale === 'function',
            isOnboarding: Boolean(isOnboarding),
        }));
        return true;
    }

    function hideOtherPlayersForCreator(creatorPlayer, state) {
        if (!creatorPlayer || !state) return;
        if (typeof creatorPlayer.setVisible === 'function') {
            try {
                creatorPlayer.setVisible(false);
                state.hidSelf = true;
            } catch (err) {
                logger.warn?.(`[PlayerWorld] creator enter step error player=${creatorPlayer.id} step=hideSelf message=${formatBackdropError(err)}`);
            }
        }
        for (const other of listConnectedPlayers()) {
            if (!other || other.id === creatorPlayer.id) continue;
            if (typeof other.setVisibleFor === 'function') {
                try {
                    other.setVisibleFor(creatorPlayer, false);
                    state.hiddenOthers.add(other);
                } catch (err) {
                    logger.warn?.(`[PlayerWorld] creator enter step error player=${creatorPlayer.id} step=hideOther:${other.id} message=${formatBackdropError(err)}`);
                }
            }
        }
    }

    function hidePlayerFromActiveCreators(joiningPlayer) {
        if (!joiningPlayer) return;
        for (const [creatorId, state] of creatorBackdropStates.entries()) {
            if (creatorId === joiningPlayer.id || !state?.player) continue;
            if (typeof joiningPlayer.setVisibleFor === 'function') {
                try {
                    joiningPlayer.setVisibleFor(state.player, false);
                    state.hiddenOthers.add(joiningPlayer);
                } catch (err) {
                    logger.warn?.(`[PlayerWorld] creator enter step error player=${creatorId} step=hideJoining:${joiningPlayer.id} message=${formatBackdropError(err)}`);
                }
            }
        }
    }

    function enterCreatorBackdrop(player) {
        if (!player || creatorBackdropStates.has(player.id)) return;
        const backdropConfig = config.creatorBackdrop || {};
        if (backdropConfig.enabled === false) return;

        let loc = null;
        const vw = readPlayerVirtualWorld(player);
        try { loc = typeof player.location === 'function' ? player.location() : null; } catch (_) {}

        const plan = planCreatorBackdropMove({
            currentPosition: player.position || loc || null,
            currentLocation: loc,
            currentVirtualWorld: vw,
            playerId: player.id,
            backdropConfig,
        });
        if (!plan) return;

        const safePreviousVw = resolveRestoreVirtualWorld(
            plan.saved ? plan.saved.virtualWorld : vw,
            backdropConfig,
        );

        let teleported = false;
        let traveledMap = false;
        let vwChanged = false;
        if (typeof player.setVirtualWorld === 'function') {
            try {
                player.setVirtualWorld(plan.creatorVirtualWorld);
                vwChanged = true;
            } catch (err) {
                logger.warn?.(`[PlayerWorld] Falha ao isolar creatorBackdrop player=${player.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (plan.shouldTravelToMap && plan.destination.map && typeof player.travelToMap === 'function') {
            try {
                player.travelToMap(plan.destination.map, {
                    position: { x: plan.destination.x, y: plan.destination.y, z: plan.destination.z },
                    yaw: plan.destination.yaw,
                });
                traveledMap = true;
            } catch (err) {
                logger.warn?.(`Falha ao viajar backdrop do criador para Londres: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else if (plan.shouldTeleport && typeof player.teleport === 'function') {
            try {
                const dest = plan.destination;
                player.teleport(dest.x, dest.y, dest.z, {
                    yaw: dest.yaw,
                    snapToGround: dest.snapToGround,
                    groundSnapDistance: dest.groundSnapDistance,
                });
                teleported = true;
            } catch (_) {}
        }

        if (typeof player.setScale === 'function') {
            try {
                player.setScale(1.0);
            } catch (err) {
                logger.warn?.(`[PlayerWorld] creator enter step error player=${player.id} step=resetScale message=${formatBackdropError(err)}`);
            }
        }

        let savedInventoryRows = null;
        if (core.characters?.active && core.characters.active(player) && typeof player.inventory?.list === 'function') {
            try {
                savedInventoryRows = player.inventory.list().map((row) => ({ ...row }));
            } catch (_) {
                savedInventoryRows = null;
            }
        }

        const epoch = ++creatorEpochSeq;
        const state = {
            epoch,
            player,
            saved: plan.saved,
            savedInventoryRows,
            previousVirtualWorld: safePreviousVw,
            vwChanged,
            teleported,
            traveledMap,
            hidSelf: false,
            hiddenOthers: new Set(),
            lastWardrobe: resolvedWardrobe.defaults,
        };
        creatorBackdropStates.set(player.id, state);
        hideOtherPlayersForCreator(player, state);
        if (typeof player.emit === 'function') {
            try {
                player.emit('viccs:characters:creator:backdrop', JSON.stringify({
                    enabled: true,
                    map: plan.destination.map,
                    areaId: plan.destination.areaId,
                    regionId: plan.destination.regionId || null,
                    x: plan.destination.x,
                    y: plan.destination.y,
                    z: plan.destination.z,
                    yaw: plan.destination.yaw,
                    virtualWorld: plan.destination.virtualWorld,
                    creatorVirtualWorld: plan.creatorVirtualWorld,
                    camera: plan.destination.camera || null,
                }));
            } catch (_) {}
        }
        logger.info?.(`[PlayerWorld] creator enter player=${player.id} epoch=${epoch} area=${plan.destination.areaId} region=${plan.destination.regionId || 'none'} yaw=${plan.destination.yaw} vw ${vw} -> ${plan.creatorVirtualWorld} restoreVw=${safePreviousVw}`);
        applyCreatorWardrobeCosmetics(player, resolvedWardrobe.defaults);
    }

    function exitCreatorBackdrop(player, { restorePosition = false, reason = 'exit' } = {}) {
        if (!player) return false;
        const backdropConfig = config.creatorBackdrop || {};
        const state = creatorBackdropStates.get(player.id);
        // SEMPRE avisa o cliente para desligar a ancora anti-limbo (creatorAnchorTimer)
        // ao sair/cancelar o criador ou entrar em um personagem — mesmo sem reload de mapa (worldReady).
        if (reason !== 'disconnect' && player.connected !== false && typeof player.emit === 'function') {
            try {
                player.emit('viccs:characters:creator:backdrop', JSON.stringify({
                    enabled: false,
                    reason,
                }));
            } catch (_) {}
        }
        if (!state) {
            if (reason !== 'disconnect') {
                ensureSharedLondonWorld(player, { reason: `exit_no_state:${reason}` });
            }
            return false;
        }
        creatorBackdropStates.delete(player.id);
        wardrobePreviewState.delete(player.id);

        const okSteps = [];
        const stepErrors = [];
        const recordStepOk = (step) => {
            okSteps.push(step);
        };
        const recordStepError = (step, err) => {
            const message = formatBackdropError(err);
            stepErrors.push({ step, message });
            logger.warn?.(`[PlayerWorld] creator exit step error player=${player.id} epoch=${state.epoch} reason=${reason} step=${step} message=${message}`);
        };

        try {
            const cosmeticRes = clearCreatorWardrobeCosmetics(player, { resetMultiplier: true });
            if (cosmeticRes?.ok) {
                recordStepOk('clearCosmetics');
            } else {
                for (const cErr of cosmeticRes?.errors || []) {
                    recordStepError(cErr.step || 'clearCosmetics', cErr.message || 'unknown_error');
                }
            }
        } catch (err) {
            recordStepError('clearCosmetics', err);
        }

        if (restorePosition && player.connected !== false) {
            try {
                if (Array.isArray(state.savedInventoryRows)) {
                    const invPromise = runInventoryReplace(player, state.savedInventoryRows);
                    recordStepOk('restoreInventory:queued');
                    void invPromise
                        .then((res) => {
                            if (res === null && typeof player.inventory?.replace === 'function') {
                                logger.warn?.(`[PlayerWorld] creator exit step error player=${player.id} epoch=${state.epoch} reason=${reason} step=restoreInventory:async message=inventory.replace_returned_null`);
                            } else {
                                logger.info?.(`[PlayerWorld] creator exit step ok player=${player.id} epoch=${state.epoch} reason=${reason} step=restoreInventory:async`);
                            }
                        })
                        .catch((err) => {
                            logger.warn?.(`[PlayerWorld] creator exit step error player=${player.id} epoch=${state.epoch} reason=${reason} step=restoreInventory:async message=${formatBackdropError(err)}`);
                        });
                } else {
                    recordStepOk('clearPreviewGear:queued');
                    void (async () => {
                        try {
                            const repRes = await runInventoryReplace(player, []);
                            if (repRes === null && typeof player.inventory?.replace === 'function') {
                                logger.warn?.(`[PlayerWorld] creator exit step error player=${player.id} epoch=${state.epoch} reason=${reason} step=clearPreviewGear:replace message=inventory.replace_returned_null`);
                            }
                            const equippedNow = readPlayerEquippedGear(player);
                            const clearMap = {};
                            for (const slotName of ['Outfit', 'Back', 'Neck', 'Head', 'Hand', 'Face']) {
                                if (!equippedNow || readEquippedSlotItemId(equippedNow, slotName)) {
                                    clearMap[slotName] = null;
                                }
                            }
                            if (Object.keys(clearMap).length > 0) {
                                await applyGearDiffSafely(player, clearMap);
                            }
                            logger.info?.(`[PlayerWorld] creator exit step ok player=${player.id} epoch=${state.epoch} reason=${reason} step=clearPreviewGear:async`);
                        } catch (err) {
                            logger.warn?.(`[PlayerWorld] creator exit step error player=${player.id} epoch=${state.epoch} reason=${reason} step=clearPreviewGear:async message=${formatBackdropError(err)}`);
                        }
                    })();
                }
            } catch (err) {
                recordStepError('restoreInventory', err);
            }
        } else {
            recordStepOk('restoreInventory:skipped');
        }

        for (const other of state.hiddenOthers) {
            if (!other || other.connected === false) continue;
            if (typeof other.setVisibleFor === 'function') {
                try {
                    other.setVisibleFor(player, null);
                    recordStepOk(`restoreVisibleFor:${other.id}`);
                } catch (err) {
                    recordStepError(`restoreVisibleFor:${other.id}`, err);
                }
            }
        }
        state.hiddenOthers.clear();

        if (state.hidSelf && typeof player.setVisible === 'function') {
            try {
                // ArcaneMPServer Player.setVisible espera boolean (setVisibleFor aceita boolean | null)
                player.setVisible(true);
                recordStepOk('restoreSelfVisible');
            } catch (err) {
                recordStepError('restoreSelfVisible', err);
            }
        } else {
            recordStepOk('restoreSelfVisible:skipped');
        }

        const currentVw = readPlayerVirtualWorld(player);
        const restoreVw = resolveRestoreVirtualWorld(state.previousVirtualWorld, backdropConfig);
        const shouldRestoreVw = state.vwChanged || isEphemeralCreatorWorld(currentVw, backdropConfig);
        if (shouldRestoreVw && typeof player.setVirtualWorld === 'function') {
            try {
                player.setVirtualWorld(restoreVw);
                recordStepOk(`restoreVirtualWorld:${currentVw}->${restoreVw}`);
            } catch (err) {
                recordStepError(`restoreVirtualWorld:${currentVw}->${restoreVw}`, err);
            }
        } else {
            recordStepOk('restoreVirtualWorld:skipped');
        }

        if (restorePosition && state.saved && player.connected !== false) {
            if (state.traveledMap && typeof player.travelToMap === 'function') {
                const targetMap = state.saved.areaId === 'Sil_LondonDungeon_DungeonMap'
                    ? '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap'
                    : '/Game/Levels/Overland/Overland';
                try {
                    player.travelToMap(targetMap, {
                        position: { x: state.saved.x, y: state.saved.y, z: state.saved.z },
                        ...(state.saved.yaw !== undefined ? { yaw: state.saved.yaw } : {}),
                    });
                    recordStepOk(`restorePosition:travelToMap:${targetMap}`);
                } catch (err) {
                    recordStepError(`restorePosition:travelToMap:${targetMap}`, err);
                }
            } else if (state.teleported && typeof player.teleport === 'function') {
                try {
                    player.teleport(state.saved.x, state.saved.y, state.saved.z, {
                        ...(state.saved.yaw !== undefined ? { yaw: state.saved.yaw } : {}),
                        snapToGround: true,
                        groundSnapDistance: 2000,
                    });
                    recordStepOk('restorePosition:teleport');
                } catch (err) {
                    recordStepError('restorePosition:teleport', err);
                }
            } else {
                recordStepOk('restorePosition:skipped');
            }
        } else {
            recordStepOk('restorePosition:skipped');
        }

        const failedSummary = stepErrors.length
            ? stepErrors.map((e) => `${e.step}:${e.message}`).join(' | ')
            : 'none';
        logger.info?.(`[PlayerWorld] creator exit player=${player.id} epoch=${state.epoch} reason=${reason} vw ${currentVw} -> ${shouldRestoreVw ? restoreVw : currentVw} errors=${stepErrors.length} ok=[${okSteps.join(',')}] failed=[${failedSummary}]`);
        return true;
    }

    function cleanupAllCreatorBackdrops(reason = 'resourceStop') {
        const snapshot = Array.from(creatorBackdropStates.values());
        let cleaned = 0;
        let failed = 0;
        for (const state of snapshot) {
            if (!state?.player) {
                failed += 1;
                logger.warn?.(`[PlayerWorld] creator cleanup step error reason=${reason} step=cleanupAll:missingPlayer message=state_without_player epoch=${state?.epoch ?? 'unknown'}`);
                continue;
            }
            try {
                if (exitCreatorBackdrop(state.player, { restorePosition: false, reason })) {
                    cleaned += 1;
                }
            } catch (err) {
                failed += 1;
                logger.warn?.(`[PlayerWorld] creator cleanup step error player=${state.player.id} epoch=${state.epoch} reason=${reason} step=cleanupAll:exit message=${formatBackdropError(err)}`);
            }
        }
        if (snapshot.length > 0) {
            logger.info?.(`[PlayerWorld] creator cleanup summary reason=${reason} total=${snapshot.length} cleaned=${cleaned} failed=${failed}`);
        }
        return cleaned;
    }

    function openLinkModal(player) {
        if (!player || typeof player.emit !== 'function') return false;
        const character = core.characters.active(player);
        const canDismiss = !config.featureToggles?.requireWhitelistVerification;
        player.emit('viccs:characters:link:open', JSON.stringify({
            characterName: character?.name || player.nickname || 'Bruxo',
            canDismiss,
            error: '',
        }));
        return true;
    }

    function registerEvents() {
        events.on('playerConnect', (player) => {
            if (player) hidePlayerFromActiveCreators(player);
        });

        events.on('hmp:session:ready', (session) => {
            if (session?.player) {
                hidePlayerFromActiveCreators(session.player);
                return pushCreatorPrefill(session);
            }
            return undefined;
        });

        events.on('hmp:character:created', async (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;
            const cosmeticRes = clearCreatorWardrobeCosmetics(session.player);
            if (!cosmeticRes?.ok) {
                for (const cErr of cosmeticRes?.errors || []) {
                    logger.warn?.(`[PlayerWorld] creator created step error player=${session.player.id} char=${character.id} step=${cErr.step} message=${cErr.message}`);
                }
            }
            if (character.id) {
                pendingHeightChoiceChars.add(character.id);
            }
            await commitCreatorClaimForCharacter(session, character);
        });

        events.on('hmp:character:deleted', (payload) => {
            handleCharacterDeleted(payload).catch((error) => {
                logger.warn(`Falha ao tratar hmp:character:deleted: ${error instanceof Error ? error.message : String(error)}`);
            });
        });

        events.onClient('viccs:characters:creator:opened', (player) => {
            if (!player) return;
            enterCreatorBackdrop(player);
            sendCreatorPolicy(player);
            try {
                player.emit('viccs:characters:creator:wardrobeConfig', JSON.stringify({
                    initialStats: resolvedWardrobe.initialStats,
                    defaults: resolvedWardrobe.defaults,
                    categories: resolvedWardrobe.categories,
                }));
            } catch (_) {}
            try {
                player.emit('viccs:characters:creator:heightConfig', JSON.stringify(getHeightConfig()));
            } catch (_) {}
            const activeClaim = pendingCreatorClaims.get(player.id);
            if (activeClaim?.prefill) {
                player.emit('viccs:characters:creatorPrefill', JSON.stringify(activeClaim.prefill));
            }
        });

        events.onClient('viccs:characters:height:set', async (player, raw) => {
            if (!player || !linkRateLimiter.allow(player.id)) return;
            let payload = {};
            try {
                payload = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
            } catch (_) {
                return;
            }
            const rawPreset = payload?.preset ?? payload?.heightPreset ?? payload?.scale;
            await setCharacterHeightPreset(player, rawPreset);
        });

        events.onClient('viccs:characters:height:closed', (player) => {
            if (!player) return;
            deferredHeightPromptPlayers.delete(player.id);
            const activeChar = core.characters?.active ? core.characters.active(player) : null;
            if (activeChar?.id) pendingHeightChoiceChars.delete(activeChar.id);
        });

        events.onClient('viccs:characters:creator:previewWardrobe', (player, raw) => {
            if (!player || !wardrobeRateLimiter.allow(player.id)) return;
            let payload = {};
            try {
                payload = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
            } catch (_) {
                return;
            }
            const selection = payload?.wardrobe && typeof payload.wardrobe === 'object' ? payload.wardrobe : payload;
            applyCreatorWardrobeCosmetics(player, selection);
        });

        // Evento nativo real do ArcaneMP/HMP é 'playerMapTravelComplete' (sem 'd')
        // Assinatura real: (player, requestId, status, completion)
        events.on('playerMapTravelComplete', (player, _requestId, _status, completion) => {
            if (!player || player.connected === false) return;
            const completionArea = typeof completion === 'object' && completion
                ? (completion.areaId || completion.area || '')
                : (typeof _requestId === 'string' ? _requestId : '');
            const resolvedArea = readPlayerAreaId(player, completionArea);
            const state = creatorBackdropStates.get(player.id);
            if (state) {
                if (/Sil_LondonDungeon/i.test(resolvedArea)) {
                    applyCreatorWardrobeCosmetics(player, state.lastWardrobe || resolvedWardrobe.defaults);
                }
                return;
            }
            if (/Sil_LondonDungeon/i.test(resolvedArea)) {
                ensureSharedLondonWorld(player, { reason: 'mapTravelComplete', areaId: resolvedArea });
            }
            const deferredHeight = deferredHeightPromptPlayers.get(player.id);
            if (deferredHeight && !creatorBackdropStates.has(player.id)) {
                const activeChar = core.characters?.active ? core.characters.active(player) : null;
                if (activeChar?.id && activeChar.id === deferredHeight.characterId) {
                    void openHeightPickerForPlayer(player, { isOnboarding: true });
                } else {
                    deferredHeightPromptPlayers.delete(player.id);
                }
            }
        });

        events.onClient('viccs:characters:creator:verifyCode', async (player, raw) => {
            if (!player || !linkRateLimiter.allow(player.id)) return;
            let payload = {};
            try {
                payload = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
            } catch (_) {
                return;
            }
            await verifyCreatorCodeForPlayer(player, payload.code);
        });

        events.onClient('viccs:characters:creator:clearCode', (player) => {
            if (!player) return;
            pendingCreatorClaims.delete(player.id);
            sendCreatorPolicy(player);
        });

        events.onClient('hmp-characters:cancelled', (player) => {
            if (!player) return;
            pendingCreatorClaims.delete(player.id);
            const hasActiveChar = Boolean(core.characters?.active && core.characters.active(player));
            exitCreatorBackdrop(player, { restorePosition: hasActiveChar, reason: 'cancelled' });
            if (hasActiveChar) {
                const activeCharId = core.characters.active(player).id;
                void readCharacterHeightPreset(activeCharId)
                    .then((preset) => applyHeightScaleToPlayer(player, preset))
                    .catch((err) => {
                        logger.warn?.(`[height] Falha ao reaplicar altura no cancelamento player=${player.id} char=${activeCharId}: ${formatBackdropError(err)}`);
                    });
            }
            sendCreatorPolicy(player);
        });

        events.on('hmp:character:loading', (payload) => {
            const p = payload?.session?.player;
            if (!p) return;
            exitCreatorBackdrop(p, { restorePosition: false, reason: 'characterLoading' });
        });

        events.on('hmp:character:loaded', async (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;
            exitCreatorBackdrop(session.player, { restorePosition: false, reason: 'characterLoaded' });
            ensureSharedLondonWorld(session.player, { reason: 'characterLoaded' });

            let ensured = null;
            try {
                ensured = await ensureCharacterData(session, character);
                events.emit('viccs:characters:profileLoaded', {
                    playerId: session.playerId,
                    characterId: character.id,
                    profile: ensured?.profile,
                    wand: ensured?.wand,
                    timestamp: Date.now(),
                });
            } catch (error) {
                logger.error(`Erro ao hidratar personagem #${character.id}: ${error instanceof Error ? error.message : String(error)}`);
            }

            try {
                const savedHeight = await readCharacterHeightPreset(character.id, ensured?.profile);
                applyHeightScaleToPlayer(session.player, savedHeight);
            } catch (_) {}
        });

        events.on('hmp:spawn:complete', (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;
            exitCreatorBackdrop(session.player, { restorePosition: false, reason: 'spawnComplete' });
            ensureSharedLondonWorld(session.player, {
                reason: 'spawnComplete',
                areaId: payload?.location?.areaId || '',
            });

            beginOnboardingAfterSpawn(session, character, {
                spawnLocation: payload?.location || null,
            }).catch((error) => {
                logger.error(`Falha no onboarding pós-spawn #${character.id}: ${error instanceof Error ? error.message : String(error)}`);
            });
        });

        events.on('hmp:spawn:failed', (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character || !isPlayerConnected(session.player)) return;
            exitCreatorBackdrop(session.player, { restorePosition: false, reason: 'spawnFailed' });
            ensureSharedLondonWorld(session.player, {
                reason: 'spawnFailed',
                areaId: payload?.location?.areaId || '',
            });
            if (hydratedPlayers.has(session.player.id)) return;

            beginOnboardingAfterSpawn(session, character, {
                spawnLocation: payload?.location || null,
                spawnFailed: true,
            }).catch((error) => {
                logger.error(`Falha no onboarding de recuperação #${character.id}: ${error instanceof Error ? error.message : String(error)}`);
            });
        });

        events.on('viccs:sorting:completed', async (payload) => {
            if (!payload?.characterId || !payload?.primaryHouse) return;
            try {
                if (houseSyncTimers.has(payload.characterId)) {
                    clearTimeout(houseSyncTimers.get(payload.characterId));
                    houseSyncTimers.delete(payload.characterId);
                }
                const player = payload?.playerId ? resolveOnlinePlayer(payload.playerId) : null;
                const willApplyRobes = config.houseRobes?.autoApplyOnSorting !== false && isPlayerConnected(player);
                const currentBeforeSort = willApplyRobes && typeof database.getProfile === 'function'
                    ? await database.getProfile(payload.characterId)
                    : null;
                const updated = await database.updateSortingResult(payload.characterId, {
                    primaryHouse: payload.primaryHouse,
                    secondaryHouse: payload.secondaryHouse || null,
                    hatstall: Boolean(payload.hatstall),
                });
                if (willApplyRobes) {
                    const shouldForceHouseUniform = !currentBeforeSort?.robes_house || currentBeforeSort.robes_house === 'unaffiliated';
                    await applyHouseRobesForPlayer(player, payload.primaryHouse, { force: shouldForceHouseUniform, silent: true });
                }
                if (updated?.supabase_application_id && supabaseBridge.isConfigured()) {
                    const synced = await supabaseBridge.syncSortingOutcome({
                        applicationId: updated.supabase_application_id,
                        sortedHouse: payload.primaryHouse,
                        secondaryHouse: payload.secondaryHouse || null,
                        isHatstall: Boolean(payload.hatstall),
                        gameCharacterId: payload.characterId,
                    });
                    if (synced) {
                        lastSyncedHouseByChar.set(payload.characterId, String(payload.primaryHouse).toLowerCase());
                    }
                }
                try {
                    const wand = typeof database.getWand === 'function'
                        ? await database.getWand(payload.characterId)
                        : null;
                    const sortingWebhookRes = await webhookDispatcher.dispatchSortingResult({
                        profile: updated,
                        wand,
                        sorting: payload,
                        player,
                    });
                    if (sortingWebhookRes?.ok && viccsCore.audit?.record) {
                        await viccsCore.audit.record({
                            resource: 'viccs-characters',
                            action: 'sorting.webhook.completed',
                            actorCharacterId: Number(payload.characterId) || null,
                            actorName: updated?.full_name || player?.nickname || `Char #${payload.characterId}`,
                            targetCharacterId: Number(payload.characterId) || null,
                            reason: `Veredito final do Chapéu Seletor ('${payload.primaryHouse}') enviado via ${sortingWebhookRes.method}`,
                            after: {
                                house: payload.primaryHouse,
                                secondaryHouse: payload.secondaryHouse || null,
                                hatstall: Boolean(payload.hatstall),
                                playerChoice: payload.playerChoice || null,
                                destination: sortingWebhookRes.destination,
                            },
                        });
                    }
                } catch (webhookErr) {
                    logger.warn(`Webhook do Chapéu Seletor ignorado (#${payload.characterId}): ${webhookErr instanceof Error ? webhookErr.message : String(webhookErr)}`);
                }
            } catch (error) {
                logger.warn(`Erro ao persistir casa no perfil #${payload.characterId}: ${error instanceof Error ? error.message : String(error)}`);
            }
        });

        events.on('hmp:houses:changed', async (payload) => {
            const characterId = Number(payload?.character?.id || payload?.membership?.characterId || 0);
            if (!characterId) return;

            const newHouse = payload?.membership?.house ? String(payload.membership.house).trim().toLowerCase() : null;
            try {
                const currentProfile = await database.getProfile(characterId);
                if (!currentProfile) return;

                if (currentProfile.house !== newHouse) {
                    await database.updateSortingResult(characterId, {
                        primaryHouse: newHouse,
                        secondaryHouse: newHouse ? (currentProfile.secondary_house || null) : null,
                        hatstall: newHouse ? Boolean(currentProfile.hatstall) : false,
                    });
                }

                const targetPlayer = payload?.player && isPlayerConnected(payload.player)
                    ? payload.player
                    : resolveOnlinePlayer(payload?.player?.id || payload?.playerId);
                if (isPlayerConnected(targetPlayer)) {
                    const robeTarget = newHouse || (config.houseRobes?.applyUnaffiliatedOnJoin !== false ? 'unaffiliated' : null);
                    if (robeTarget && currentProfile.robes_house !== robeTarget) {
                        await applyHouseRobesForPlayer(targetPlayer, robeTarget, {
                            force: false,
                            silent: true,
                            allowUnaffiliated: true,
                        });
                    }
                }

                if (houseSyncTimers.has(characterId)) {
                    clearTimeout(houseSyncTimers.get(characterId));
                }
                const syncKey = newHouse || '';
                const timer = setTimeout(() => {
                    houseSyncTimers.delete(characterId);
                    void (async () => {
                        if (lastSyncedHouseByChar.get(characterId) === syncKey) return;
                        const latest = await database.getProfile(characterId);
                        if (!latest?.supabase_application_id || !supabaseBridge.isConfigured()) return;
                        const latestHouse = latest.house ? String(latest.house).toLowerCase() : null;
                        const ok = await supabaseBridge.syncSortingOutcome({
                            applicationId: latest.supabase_application_id,
                            sortedHouse: latestHouse,
                            secondaryHouse: latestHouse ? (latest.secondary_house || null) : null,
                            isHatstall: latestHouse ? Boolean(latest.hatstall) : false,
                            gameCharacterId: characterId,
                        });
                        if (ok) {
                            lastSyncedHouseByChar.set(characterId, latestHouse || '');
                        }
                    })().catch((err) => {
                        logger.warn(`Falha ao sincronizar alteração de casa com Supabase (#${characterId}): ${err instanceof Error ? err.message : String(err)}`);
                    });
                }, 150);
                houseSyncTimers.set(characterId, timer);
            } catch (error) {
                logger.warn(`Erro ao tratar hmp:houses:changed (#${characterId}): ${error instanceof Error ? error.message : String(error)}`);
            }
        });

        events.on('viccs:sorting:closed', async (payload) => {
            const playerId = payload?.playerId;
            const player = resolveOnlinePlayer(playerId);
            const character = player ? core.characters.active(player) : null;
            if (!isPlayerConnected(player) || !character || !payload?.completed) return;

            const profile = await database.getProfile(character.id);
            if (profile && !profile.intro_completed && config.featureToggles?.autoShowSheetAfterSorting !== false) {
                try {
                    await viccsUi.fade(player, {
                        direction: 'in',
                        durationMs: 420,
                        eyebrow: 'Oficina Ollivanders & Registro',
                        caption: 'Sua varinha e suas vestes aguardam...',
                    });
                } catch (_) {}
                setTimeout(async () => {
                    if (!isPlayerConnected(player)) return;
                    try {
                        await viccsUi.fade(player, { direction: 'out', durationMs: 420 });
                    } catch (_) {}
                    try {
                        await openSheetForPlayer(player, 'wand', true);
                    } catch (_) {}
                }, 480);
            }
        });

        events.onClient('viccs:characters:sheet:closed', async (player) => {
            if (!player) return;
            const character = core.characters.active(player);
            if (pendingIntroTriggers.delete(player.id) && character) {
                await database.markIntroCompleted(character.id);
                events.emit('viccs:characters:profileUpdated', { playerId: player.id, characterId: character.id });
                if (config.featureToggles?.showControlsIntroAfterOnboarding !== false) {
                    viccsUi.notify(player, {
                        title: 'Bem-vindo a Hogwarts',
                        description: 'Pressione [ESC] para abrir o Livro do Jogador ou [ALT] para usar o Olho Mágico em alvos do mundo.',
                        tone: 'success',
                        duration: 7500,
                    });
                }
            }
        });

        events.onClient('viccs:characters:link:submit', async (player, raw) => {
            if (!linkRateLimiter.allow(player.id)) return;
            let payload = {};
            try {
                payload = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
            } catch (_) {
                return;
            }

            try {
                const res = await viccsCore.auth.redeemLinkCode(player, payload.code);
                if (!res.ok) {
                    player.emit('viccs:characters:link:error', JSON.stringify({ message: res.reason || 'Código inválido.' }));
                    return;
                }
            } catch (error) {
                player.emit('viccs:characters:link:error', JSON.stringify({
                    message: error instanceof Error ? error.message : 'Falha momentânea ao validar código.',
                }));
                return;
            }

            player.emit('viccs:characters:link:close', '{}');
            const session = core.sessions.get(player);
            const character = core.characters.active(player);
            events.emit('viccs:auth:linked', { playerId: player.id, characterId: character?.id || null });
            if (session && character) {
                await beginOnboardingAfterSpawn(session, character);
            }
        });

        events.onClient('viccs:characters:link:dismissed', async (player) => {
            if (!player || config.featureToggles?.requireWhitelistVerification) return;
            const session = core.sessions.get(player);
            const character = core.characters.active(player);
            if (session && character) {
                await beginOnboardingAfterSpawn(session, character);
            }
        });

        events.on('viccs:core:serverTick', () => {
            if (config.statusSync?.enabled === false || !supabaseBridge.isConfigured()) return;
            const intervalMs = Math.max(5000, Math.min(300000, Number(config.statusSync?.pollIntervalMs) || 15000));
            if (Date.now() - lastStatusPollAt < intervalMs) return;
            void syncApplicationStatusesAndWebhooks({ source: 'serverTick' });
        });

        events.on('hmp:character:unloading', (payload) => {
            const p = payload?.session?.player;
            const ch = payload?.character;
            if (p) {
                restoringGearPlayers.delete(p.id);
                stealthPlayers.delete(p.id);
                stealthSnapshots.delete(p.id);
                clearStealthRestoreTimers(p.id);
                clearGearSettleTimer(p.id);
            }
            if (p && ch && hydratedPlayers.has(p.id)) {
                void syncPlayerGearAndLookSnapshot(p, ch, { force: true, allowUnverified: false });
            }
            if (p) {
                appliedEquipmentSlotsByPlayer.delete(p.id);
                hydratedPlayers.delete(p.id);
            }
        });

        const scheduleLiveGearPersist = (player) => {
            if (!player || !hydratedPlayers.has(player.id) || restoringGearPlayers.has(player.id) || stealthPlayers.has(player.id)) return;
            const prev = gearSaveTimers.get(player.id);
            if (prev) clearTimeout(prev);
            const timer = setTimeout(() => {
                gearSaveTimers.delete(player.id);
                if (!isPlayerConnected(player) || restoringGearPlayers.has(player.id)) return;
                void (async () => {
                    await syncPlayerGearAndLookSnapshot(player, null, { allowAllEmpty: true });
                    const ch = core.characters?.active ? core.characters.active(player) : null;
                    if (ch) {
                        const invApi = getOptApi('hmp-inventory');
                        await invApi?.native?.save?.(player, ch).catch?.(() => {});
                    }
                })();
            }, 180);
            if (typeof timer?.unref === 'function') timer.unref();
            gearSaveTimers.set(player.id, timer);
        };

        events.on('playerGearChanged', (player) => {
            scheduleLiveGearPersist(player);
        });

        events.on('playerInventoryUpdated', (player) => {
            scheduleLiveGearPersist(player);
        });

        events.on('playerInventoryChanged', (player) => {
            scheduleLiveGearPersist(player);
        });

        events.on('playerAppearanceChanged', (player) => {
            if (player && hydratedPlayers.has(player.id) && !restoringGearPlayers.has(player.id) && !stealthPlayers.has(player.id)) {
                void syncPlayerGearAndLookSnapshot(player);
            }
        });

        events.on('playerDisconnect', (player) => {
            if (player) {
                restoringGearPlayers.delete(player.id);
                stealthPlayers.delete(player.id);
                stealthSnapshots.delete(player.id);
                clearStealthRestoreTimers(player.id);
                clearGearSettleTimer(player.id);
                if (hydratedPlayers.has(player.id)) {
                    void syncPlayerGearAndLookSnapshot(player, null, { force: true, allowUnverified: false });
                }
                appliedEquipmentSlotsByPlayer.delete(player.id);
                hydratedPlayers.delete(player.id);
                pendingIntroTriggers.delete(player.id);
                pendingCreatorClaims.delete(player.id);
                deferredHeightPromptPlayers.delete(player.id);
                exitCreatorBackdrop(player, { restorePosition: false, reason: 'disconnect' });
            }
        });
    }

    function buildPreservedApplicationFromProfile({ character = null, profile = null, wand = null, applicationId = null } = {}) {
        const rawFullName = String(profile?.full_name || character?.name || '').trim();
        if (!applicationId && !rawFullName) return null;
        const parts = rawFullName.split(/\s+/).filter(Boolean);
        const firstName = parts[0] || 'Estudante';
        const lastName = parts.slice(1).join(' ');
        return {
            id: applicationId || null,
            status: 'approved',
            discord_id: profile?.discord_id || null,
            character_name: rawFullName || null,
            first_name: firstName,
            last_name: lastName,
            birth_date: profile?.birth_date || '',
            birth_place: profile?.birth_place || config.defaults?.defaultBirthPlace || 'Grã-Bretanha',
            blood_status: profile?.blood_status || config.defaults?.defaultBloodStatus || 'half-blood',
            dormitory: profile?.dormitory === 'witch' ? 'witch' : 'wizard',
            patronus: profile?.patronus || '',
            preferred_house: profile?.preferred_house || null,
            character_backstory: profile?.character_backstory || '',
            word_count: Number(profile?.word_count || 0),
            wand_wood: wand?.wood || config.defaults?.defaultWand?.wood || 'Carvalho Inglês',
            wand_core: wand?.core || config.defaults?.defaultWand?.core || 'Pena de Fênix',
            wand_length: wand?.length || config.defaults?.defaultWand?.length || '11 polegadas',
            wand_flexibility: wand?.flexibility || config.defaults?.defaultWand?.flexibility || 'Firme',
            wand_handle: wand?.handle_id || config.defaults?.defaultWand?.handleId || null,
        };
    }

    async function resetCreationForPlayer(targetOrId, { actor = null, reason = '' } = {}) {
        const targetPlayer = resolveOnlinePlayer(targetOrId);
        if (!isPlayerConnected(targetPlayer)) {
            return { ok: false, reason: 'Jogador alvo offline ou inválido.' };
        }
        const session = core.sessions?.get ? core.sessions.get(targetPlayer) : null;
        if (!session?.account?.id) {
            return { ok: false, reason: 'Sessão do jogador ainda não autenticada no hmp-core.' };
        }

        const activeChar = core.characters?.active ? core.characters.active(targetPlayer) : null;
        const oldCharId = Number(activeChar?.id || 0);
        const oldCharName = activeChar?.name || null;
        const existingClaim = pendingCreatorClaims.get(targetPlayer.id) || null;

        let oldProfile = null;
        let oldWand = null;
        if (oldCharId > 0) {
            oldProfile = await database.getProfile(oldCharId).catch(() => null);
            oldWand = await database.getWand(oldCharId).catch(() => null);
        }

        const linkedAppId = oldProfile?.supabase_application_id || existingClaim?.application?.id || null;
        let preservedClaim = null;
        if (linkedAppId || existingClaim?.application || oldProfile) {
            let appObj = null;
            if (linkedAppId && supabaseBridge.isConfigured() && typeof supabaseBridge.fetchApplicationById === 'function') {
                appObj = await supabaseBridge.fetchApplicationById(linkedAppId, { requireApproved: false, includeDeleted: false }).catch(() => null);
            }
            if (!appObj) {
                appObj = existingClaim?.application || buildPreservedApplicationFromProfile({
                    character: activeChar,
                    profile: oldProfile,
                    wand: oldWand,
                    applicationId: linkedAppId,
                });
            }
            if (appObj) {
                const normalizedProfile = normalizeApplicationToProfile(appObj, config.defaults, config.wandHandles);
                const prefill = buildCreatorPrefillFromApplication(appObj, config.wandHandles);
                if (normalizedProfile) {
                    preservedClaim = {
                        code: existingClaim?.code || (linkedAppId ? 'VINCULADO-ADMIN' : 'RECRIACAO-ADMIN'),
                        viaTicket: true,
                        discordId: appObj.discord_id || oldProfile?.discord_id || existingClaim?.discordId || null,
                        application: appObj,
                        normalizedProfile,
                        prefill,
                        verifiedAt: Date.now(),
                    };
                }
            }
        }

        pendingIntroTriggers.delete(targetPlayer.id);

        if (oldCharId > 0) {
            adminResetInProgress.add(oldCharId);
            try {
                if (typeof core.characters?.delete === 'function') {
                    await core.characters.delete(targetPlayer, oldCharId);
                } else {
                    adminResetInProgress.delete(oldCharId);
                    return { ok: false, reason: 'API core.characters.delete indisponível.' };
                }
            } catch (error) {
                adminResetInProgress.delete(oldCharId);
                return {
                    ok: false,
                    reason: `Falha ao remover personagem #${oldCharId}: ${error instanceof Error ? error.message : String(error)}`,
                };
            }

            try {
                if (core.metadata?.deleteAccount) {
                    await core.metadata.deleteAccount(session.account.id, 'hmp-characters:last');
                }
            } catch (_) {}

            try {
                const questsApi = viccsCore.ecosystem?.getApi ? viccsCore.ecosystem.getApi('viccs-quests') : viccsCore.safeImport?.('viccs-quests');
                await questsApi?.quests?.resetCharacterProgress?.(oldCharId);
            } catch (_) {}
            try {
                const spellsApi = viccsCore.ecosystem?.getApi ? viccsCore.ecosystem.getApi('viccs-spells') : viccsCore.safeImport?.('viccs-spells');
                await spellsApi?.spells?.resetCharacterProgress?.(oldCharId);
            } catch (_) {}
            try {
                const needsApi = viccsCore.ecosystem?.getApi ? viccsCore.ecosystem.getApi('viccs-needs') : viccsCore.safeImport?.('viccs-needs');
                await needsApi?.needs?.resetCharacterProgress?.(oldCharId);
            } catch (_) {}

            try {
                events.emit('viccs:characters:resetCreationCleanup', {
                    characterId: oldCharId,
                    playerId: targetPlayer.id,
                    preservedApplicationId: linkedAppId,
                });
            } catch (_) {}

            if (linkedAppId && supabaseBridge.isConfigured() && typeof supabaseBridge.unlinkGameCharacter === 'function') {
                await supabaseBridge.unlinkGameCharacter({ applicationId: linkedAppId }).catch(() => false);
            }
        }

        if (preservedClaim) {
            pendingCreatorClaims.set(targetPlayer.id, preservedClaim);
        } else {
            pendingCreatorClaims.delete(targetPlayer.id);
        }

        try {
            targetPlayer.emit('viccs:ui:nativeMenu:closeCustom', '{}');
        } catch (_) {}

        sendCreatorPolicy(targetPlayer);
        if (preservedClaim?.prefill) {
            targetPlayer.emit('viccs:characters:creatorPrefill', JSON.stringify(preservedClaim.prefill));
            targetPlayer.emit('viccs:characters:creator:codeResult', JSON.stringify({
                ok: true,
                code: preservedClaim.code,
                prefill: preservedClaim.prefill,
            }));
        }

        let creatorOpened = false;
        try {
            const hmpChars = viccsCore.safeImport?.('hmp-characters') || Imports.get('hmp-characters');
            if (hmpChars?.ui?.open) {
                await hmpChars.ui.open(targetPlayer, { mode: 'create', autoCreate: true });
                creatorOpened = true;
            }
        } catch (error) {
            logger.warn(`Falha ao abrir criador após reset de #${oldCharId || '?'}: ${error instanceof Error ? error.message : String(error)}`);
        }

        if (!creatorOpened) {
            return {
                ok: false,
                reason: 'Personagem resetado no banco, mas hmp-characters.ui.open não respondeu.',
            };
        }

        viccsUi.notify(targetPlayer, {
            title: 'Recriação Liberada',
            description: preservedClaim
                ? 'A equipe reiniciou sua criação de personagem com sua chave do site já vinculada.'
                : 'A equipe liberou o criador para você refazer seu personagem do zero.',
            tone: 'info',
            duration: 6500,
        });

        if (viccsCore.audit?.record) {
            const actorChar = actor && core.characters?.active ? core.characters.active(actor) : null;
            await viccsCore.audit.record({
                resource: 'viccs-characters',
                action: 'character.reset_creation',
                actorCharacterId: actorChar?.id || null,
                actorName: actorChar?.name || actor?.nickname || 'Equipe Administrativa',
                targetCharacterId: oldCharId || null,
                reason: reason || 'Reinício de criação pelo Painel Admin (F4)',
                before: oldCharId ? { characterId: oldCharId, characterName: oldCharName, linkedApplicationId: linkedAppId } : null,
                after: { preservedWebsiteLink: Boolean(preservedClaim), code: preservedClaim?.code || null },
            }).catch(() => {});
        }

        return {
            ok: true,
            oldCharId: oldCharId || null,
            oldCharName: oldCharName || null,
            preservedLink: Boolean(preservedClaim),
            applicationId: linkedAppId,
            message: preservedClaim
                ? `Criação reiniciada para ${oldCharName || targetPlayer.nickname} (#${targetPlayer.id}) com vínculo do site preservado.`
                : `Criação reiniciada para ${oldCharName || targetPlayer.nickname} (#${targetPlayer.id}).`,
        };
    }

    return {
        ensureCharacterData,
        applyHouseRobesForPlayer,
        syncPlayerGearAndLookSnapshot,
        captureStealthAppearance,
        restoreStealthAppearance,
        openSheetForPlayer,
        openLinkModal,
        isCreationCodeRequired,
        checkCanCreate,
        verifyCreatorCodeForPlayer,
        prepareCreationForPlayer,
        commitCreatorClaimForCharacter,
        handleCharacterDeleted,
        syncRemoteDeletionToLocal,
        syncApplicationStatusesAndWebhooks,
        setApplicationStatusByAdmin,
        resetCreationForPlayer,
        ensureSharedLondonWorld,
        exitCreatorBackdrop,
        cleanupAllCreatorBackdrops,
        getHeightConfig,
        readCharacterHeightPreset,
        setCharacterHeightPreset,
        applyHeightScaleToPlayer,
        openHeightPickerForPlayer,
        registerEvents,
    };
}

module.exports = {
    createHandlers,
};
