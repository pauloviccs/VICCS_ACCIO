// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Handlers, Security Link & Seamless Flow
// Arquivo: server/handlers.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    resolveWandHandle,
    normalizeApplicationToProfile,
    buildCharacterSheetViewModel,
    buildCreatorPrefillFromApplication,
    planCreatorBackdropMove,
    planHouseRobePatch,
} = require('./service');
const {
    normalizeApplicationStatus,
    createApplicationWebhookDispatcher,
} = require('./statusWebhookService');

function createHandlers({ hmp, core, houses, viccsCore, viccsUi, database, supabaseBridge, config, events, logger }) {
    const linkRateLimiter = hmp.rateLimit.create({ limit: 5, windowMs: 10000 });
    const pendingIntroTriggers = new Set();
    const pendingCreatorClaims = new Map();
    const creatorBackdropStates = new Map();
    const lastSyncedHouseByChar = new Map();
    const houseSyncTimers = new Map();
    const remoteDeletionInProgress = new Set();
    const webhookDispatcher = createApplicationWebhookDispatcher({ viccsCore, config, logger });
    let statusPollInFlight = false;
    let lastStatusPollAt = 0;

    function isCreationCodeRequired() {
        return Boolean(
            config.featureToggles?.requireCreationCode !== false
            && supabaseBridge.isConfigured()
            && viccsCore.auth.isTicketBridgeConfigured?.(),
        );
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

        const isRemoteOrigin = remoteDeletionInProgress.delete(characterId);
        const session = payload?.session || null;
        const actorName =
            String(
                payload?.deletedBy
                || session?.account?.displayName
                || session?.player?.nickname
                || character?.name
                || (isRemoteOrigin ? 'Portal Web / Ministério' : 'Jogador In-Game')
            ).trim();
        const reason = String(
            payload?.reason
            || (isRemoteOrigin ? 'Personagem deletado via Portal Web/Admin' : 'Personagem deletado no jogo')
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
                source: isRemoteOrigin ? 'remote' : 'ingame',
                timestamp: Date.now(),
            });
        } catch (_) {}

        let syncedRemote = false;
        if (!isRemoteOrigin && supabaseBridge.isConfigured() && typeof supabaseBridge.markApplicationDeleted === 'function') {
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
                viccsUi.notify(onlinePlayer, {
                    title: 'Personagem Deletado',
                    description: deletedReason.slice(0, 140),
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
            const vm = buildCharacterSheetViewModel({
                character,
                profile: ensured?.profile,
                wand: ensured?.wand,
                house: membership?.house || ensured?.profile?.house,
                handles: config.wandHandles,
                initialTab,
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
        const plan = planHouseRobePatch({
            nativeRows,
            house: targetHouse,
            outfitItemId: config.houseRobes?.outfitItemId || 'Outfit_001_Basic',
            backItemId: config.houseRobes?.backItemId || 'Back_001_Basic',
            force: Boolean(options.force),
            allowUnaffiliated: Boolean(options.allowUnaffiliated !== false && targetHouse === 'unaffiliated'),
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
                    ? 'Uniforme escolar de Hogwarts equipado!'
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

    async function beginOnboardingAfterSpawn(session, character) {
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
        const membership = houses?.membership?.get ? await houses.membership.get(player) : null;
        const activeHouse = membership?.house || ensured?.profile?.house || null;
        const desiredRobesState = activeHouse || (config.houseRobes?.applyUnaffiliatedOnJoin !== false ? 'unaffiliated' : null);

        if (
            desiredRobesState
            && config.houseRobes?.restoreOnCharacterLoaded !== false
            && (!ensured?.profile?.robes_applied || ensured?.profile?.robes_house !== desiredRobesState)
        ) {
            await applyHouseRobesForPlayer(player, desiredRobesState, {
                force: false,
                silent: true,
                allowUnaffiliated: true,
            });
        }

        events.emit('viccs:characters:onboardingReady', {
            playerId: player.id,
            characterId: character.id,
            house: activeHouse,
            introCompleted: Boolean(ensured?.profile?.intro_completed),
            timestamp: Date.now(),
        });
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
        const claim = pendingCreatorClaims.get(player.id) || null;
        if (!claim) {
            if (isCreationCodeRequired()) {
                return {
                    ok: false,
                    reason: 'Gere seu Código do Personagem no site e valide-o aqui antes de confirmar.',
                };
            }
            return { ok: true, claim: null };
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

    function enterCreatorBackdrop(player) {
        if (!player || creatorBackdropStates.has(player.id)) return;
        const backdropConfig = config.creatorBackdrop || {};
        if (backdropConfig.enabled === false) return;

        let loc = null;
        let vw = 0;
        try { loc = typeof player.location === 'function' ? player.location() : null; } catch (_) {}
        try { vw = Number(player.virtualWorld ?? 0) || 0; } catch (_) {}

        const plan = planCreatorBackdropMove({
            currentPosition: player.position || loc || null,
            currentLocation: loc,
            currentVirtualWorld: vw,
            playerId: player.id,
            backdropConfig,
        });
        if (!plan) return;

        let teleported = false;
        let vwChanged = false;
        if (typeof player.setVirtualWorld === 'function') {
            try {
                player.setVirtualWorld(plan.creatorVirtualWorld);
                vwChanged = true;
            } catch (_) {}
        }
        if (plan.shouldTeleport && typeof player.teleport === 'function') {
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

        creatorBackdropStates.set(player.id, {
            saved: plan.saved,
            previousVirtualWorld: vw,
            vwChanged,
            teleported,
        });
    }

    function exitCreatorBackdrop(player, { restorePosition = false } = {}) {
        if (!player) return;
        const state = creatorBackdropStates.get(player.id);
        if (!state) return;
        creatorBackdropStates.delete(player.id);

        if (state.vwChanged && typeof player.setVirtualWorld === 'function') {
            try {
                player.setVirtualWorld(Number.isSafeInteger(state.previousVirtualWorld) ? state.previousVirtualWorld : 0);
            } catch (_) {}
        }
        if (restorePosition && state.teleported && state.saved && typeof player.teleport === 'function') {
            try {
                player.teleport(state.saved.x, state.saved.y, state.saved.z, {
                    ...(state.saved.yaw !== undefined ? { yaw: state.saved.yaw } : {}),
                    snapToGround: true,
                    groundSnapDistance: 2000,
                });
            } catch (_) {}
        }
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
        events.on('hmp:session:ready', (session) => {
            if (session?.player) {
                return pushCreatorPrefill(session);
            }
            return undefined;
        });

        events.on('hmp:character:created', async (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;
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
            exitCreatorBackdrop(player, { restorePosition: hasActiveChar });
            sendCreatorPolicy(player);
        });

        events.on('hmp:character:loaded', async (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;
            exitCreatorBackdrop(session.player, { restorePosition: false });

            try {
                const ensured = await ensureCharacterData(session, character);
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
        });

        events.on('hmp:spawn:complete', (payload) => {
            const session = payload?.session;
            const character = payload?.character;
            if (!session?.player || !character) return;

            beginOnboardingAfterSpawn(session, character).catch((error) => {
                logger.error(`Falha no onboarding pós-spawn #${character.id}: ${error instanceof Error ? error.message : String(error)}`);
            });
        });

        events.on('viccs:sorting:completed', async (payload) => {
            if (!payload?.characterId || !payload?.primaryHouse) return;
            try {
                if (houseSyncTimers.has(payload.characterId)) {
                    clearTimeout(houseSyncTimers.get(payload.characterId));
                    houseSyncTimers.delete(payload.characterId);
                }
                const updated = await database.updateSortingResult(payload.characterId, {
                    primaryHouse: payload.primaryHouse,
                    secondaryHouse: payload.secondaryHouse || null,
                    hatstall: Boolean(payload.hatstall),
                });
                const player = payload?.playerId ? resolveOnlinePlayer(payload.playerId) : null;
                if (config.houseRobes?.autoApplyOnSorting !== false && isPlayerConnected(player)) {
                    await applyHouseRobesForPlayer(player, payload.primaryHouse, { force: false, silent: true });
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

        events.on('playerDisconnect', (player) => {
            if (player) {
                pendingIntroTriggers.delete(player.id);
                pendingCreatorClaims.delete(player.id);
                creatorBackdropStates.delete(player.id);
            }
        });
    }

    return {
        ensureCharacterData,
        applyHouseRobesForPlayer,
        openSheetForPlayer,
        openLinkModal,
        isCreationCodeRequired,
        verifyCreatorCodeForPlayer,
        prepareCreationForPlayer,
        commitCreatorClaimForCharacter,
        handleCharacterDeleted,
        syncRemoteDeletionToLocal,
        syncApplicationStatusesAndWebhooks,
        setApplicationStatusByAdmin,
        registerEvents,
    };
}

module.exports = {
    createHandlers,
};
