// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Supabase Whitelist Bridge (Server-Only)
// Arquivo: server/supabaseBridge.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function createSupabaseBridge({ config, logger }) {
    const url = String(process.env.VICCS_SUPABASE_URL || config.supabase?.url || '').replace(/\/+$/, '');
    const key = String(process.env.VICCS_SUPABASE_SERVICE_KEY || config.supabase?.serviceRoleKey || '');
    const timeoutMs = Math.max(1500, Math.min(15000, Number(config.supabase?.timeoutMs) || 6000));

    function isConfigured() {
        return Boolean(config.featureToggles?.supabaseSync && url && key && typeof fetch === 'function');
    }

    async function request(pathWithQuery, options = {}) {
        if (!isConfigured()) return null;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(`${url}/rest/v1/${pathWithQuery}`, {
                method: options.method || 'GET',
                headers: {
                    apikey: key,
                    Authorization: `Bearer ${key}`,
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Prefer: options.prefer || 'return=representation',
                },
                body: options.body ? JSON.stringify(options.body) : undefined,
                signal: controller.signal,
            });

            if (!response.ok) {
                let errDetail = '';
                try {
                    errDetail = (await response.text()).slice(0, 260);
                } catch (_) {}
                logger.warn(`Supabase retornou HTTP ${response.status}${errDetail ? `: ${errDetail}` : ''}`);
                return null;
            }
            return await response.json();
        } catch (error) {
            logger.warn(`Falha na ponte Supabase: ${error instanceof Error ? error.message : String(error)}`);
            return null;
        } finally {
            clearTimeout(timer);
        }
    }

    async function fetchApprovedApplication(discordId) {
        if (!isConfigured() || !discordId) return null;
        const rows = await request(
            `character_applications?discord_id=eq.${encodeURIComponent(String(discordId))}&status=eq.approved&deleted_at=is.null&order=created_at.desc&limit=1`,
        );
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    }

    async function fetchApplicationById(applicationId, { requireApproved = true, includeDeleted = false } = {}) {
        if (!isConfigured() || !applicationId) return null;
        const statusFilter = requireApproved ? '&status=eq.approved' : '';
        const deletedFilter = includeDeleted ? '' : '&deleted_at=is.null';
        const rows = await request(
            `character_applications?id=eq.${encodeURIComponent(String(applicationId))}${statusFilter}${deletedFilter}&limit=1`,
        );
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    }

    async function linkGameCharacter({ applicationId, gameCharacterId }) {
        if (!isConfigured() || !applicationId || !gameCharacterId) return false;
        const patched = await request(
            `character_applications?id=eq.${encodeURIComponent(String(applicationId))}`,
            {
                method: 'PATCH',
                body: {
                    game_character_id: Number(gameCharacterId),
                    updated_at: new Date().toISOString(),
                },
            },
        );
        return Array.isArray(patched) && patched.length > 0;
    }

    async function unlinkGameCharacter({ applicationId }) {
        if (!isConfigured() || !applicationId) return false;
        const patched = await request(
            `character_applications?id=eq.${encodeURIComponent(String(applicationId))}`,
            {
                method: 'PATCH',
                body: {
                    game_character_id: null,
                    updated_at: new Date().toISOString(),
                },
            },
        );
        return Array.isArray(patched) && patched.length > 0;
    }

    async function syncSortingOutcome({ applicationId, sortedHouse, secondaryHouse, isHatstall, gameCharacterId }) {
        if (!isConfigured() || !applicationId) return false;
        const normalizedHouse = sortedHouse ? String(sortedHouse).trim().toLowerCase() : null;
        const nowIso = new Date().toISOString();
        const body = {
            sorted_house: normalizedHouse,
            secondary_house: normalizedHouse ? (secondaryHouse ? String(secondaryHouse).trim().toLowerCase() : null) : null,
            is_hatstall: normalizedHouse ? Boolean(isHatstall) : false,
            sorted_at: normalizedHouse ? nowIso : null,
            updated_at: nowIso,
        };
        if (Number(gameCharacterId) > 0) {
            body.game_character_id = Number(gameCharacterId);
        }

        const patched = await request(
            `character_applications?id=eq.${encodeURIComponent(String(applicationId))}`,
            {
                method: 'PATCH',
                body,
            },
        );
        const ok = Array.isArray(patched) && patched.length > 0;
        if (ok) {
            logger.info(`Supabase sincronizado para ficha ${applicationId}: sorted_house=${normalizedHouse || 'NULL'} (char #${body.game_character_id || '?'})`);
        } else {
            logger.warn(`Não foi possível atualizar sorted_house no Supabase para ficha ${applicationId}`);
        }
        return ok;
    }

    async function callRpc(fnName, params = {}) {
        return await request(`rpc/${fnName}`, {
            method: 'POST',
            body: params,
        });
    }

    async function listPendingWebhookApplications(limit = 25) {
        if (!isConfigured()) return [];
        const rows = await callRpc('list_pending_status_webhooks', {
            p_limit: Math.max(1, Math.min(100, Number(limit) || 25)),
        });
        return Array.isArray(rows) ? rows : [];
    }

    async function claimWebhookDispatch(applicationId, expectedStatus = null) {
        if (!isConfigured() || !applicationId) return { claimed: false, reason: 'not_configured' };
        const result = await callRpc('claim_application_webhook_dispatch', {
            p_application_id: String(applicationId),
            p_expected_status: expectedStatus ? String(expectedStatus) : null,
        });
        return result && typeof result === 'object' ? result : { claimed: false };
    }

    async function releaseWebhookDispatch(applicationId, failedStatus, restoreStatus = null) {
        if (!isConfigured() || !applicationId || !failedStatus) return false;
        const ok = await callRpc('release_application_webhook_dispatch', {
            p_application_id: String(applicationId),
            p_failed_status: String(failedStatus),
            p_restore_status: restoreStatus ? String(restoreStatus) : null,
        });
        return ok === true;
    }

    async function fetchApplicationsByIds(applicationIds = []) {
        if (!isConfigured() || !Array.isArray(applicationIds) || !applicationIds.length) return [];
        const cleanIds = [...new Set(applicationIds.map((id) => String(id || '').replace(/[^a-zA-Z0-9-]/g, '').trim()).filter(Boolean))];
        if (!cleanIds.length) return [];
        const encodedList = cleanIds.join(',');
        const select = [
            'id',
            'registration_number',
            'discord_id',
            'discord_username',
            'discord_avatar',
            'first_name',
            'last_name',
            'blood_status',
            'dormitory',
            'preferred_house',
            'sorted_house',
            'wand_wood',
            'wand_core',
            'wand_length',
            'wand_flexibility',
            'word_count',
            'status',
            'webhook_notified_status',
            'reviewed_by',
            'reviewer_notes',
            'game_character_id',
            'last_game_character_id',
            'deleted_at',
            'deleted_by',
            'deleted_reason',
            'updated_at',
        ].join(',');
        const rows = await request(
            `character_applications?id=in.(${encodeURIComponent(encodedList)})&select=${select}`,
        );
        return Array.isArray(rows) ? rows : [];
    }

    async function findApplicationForAdmin(identifier) {
        if (!isConfigured() || !identifier) return null;
        const clean = String(identifier).trim();
        let query = '';
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) {
            query = `character_applications?id=eq.${encodeURIComponent(clean)}&limit=1`;
        } else if (/^#?ACCIO-(\d+)$/i.test(clean) || /^\d+$/.test(clean)) {
            const ticketMatch = clean.match(/^#?ACCIO-(\d+)$/i);
            const num = ticketMatch ? Number(ticketMatch[1]) : Number(clean);
            if (!Number.isSafeInteger(num) || num <= 0) return null;
            query = ticketMatch
                ? `character_applications?registration_number=eq.${num}&limit=1`
                : `character_applications?or=(registration_number.eq.${num},game_character_id.eq.${num})&order=created_at.desc&limit=1`;
        } else {
            return null;
        }
        const rows = await request(query);
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    }

    async function updateApplicationStatus({ applicationId, status, reviewerNotes = '', reviewedBy = 'Gabinete Ministerial' }) {
        if (!isConfigured() || !applicationId || !status) return null;
        const patched = await request(
            `character_applications?id=eq.${encodeURIComponent(String(applicationId))}`,
            {
                method: 'PATCH',
                body: {
                    status: String(status).trim().toLowerCase(),
                    reviewer_notes: reviewerNotes ? String(reviewerNotes) : null,
                    reviewed_by: reviewedBy ? String(reviewedBy) : 'Gabinete Ministerial',
                    updated_at: new Date().toISOString(),
                },
            },
        );
        return Array.isArray(patched) && patched.length > 0 ? patched[0] : null;
    }

    async function markApplicationDeleted({
        applicationId = null,
        gameCharacterId = null,
        deletedBy = 'Servidor In-Game',
        reason = 'Personagem deletado no jogo',
    } = {}) {
        if (!isConfigured()) return false;
        const cleanAppId = applicationId ? String(applicationId).trim() : null;
        const numericCharId = Number(gameCharacterId);
        const hasCharId = Number.isSafeInteger(numericCharId) && numericCharId > 0;
        if (!cleanAppId && !hasCharId) return false;

        const rpcResult = await callRpc('mark_character_application_deleted_by_server', {
            p_application_id: cleanAppId,
            p_game_character_id: hasCharId ? numericCharId : null,
            p_deleted_by: deletedBy ? String(deletedBy).slice(0, 120) : 'Servidor In-Game',
            p_reason: reason ? String(reason).slice(0, 500) : 'Personagem deletado no jogo',
        });
        if (rpcResult && typeof rpcResult === 'object') {
            return Boolean(rpcResult.deleted);
        }

        const nowIso = new Date().toISOString();
        const filter = cleanAppId
            ? `id=eq.${encodeURIComponent(cleanAppId)}&deleted_at=is.null`
            : `game_character_id=eq.${numericCharId}&deleted_at=is.null`;
        const body = {
            status: 'deleted',
            deleted_at: nowIso,
            deleted_by: deletedBy ? String(deletedBy).slice(0, 120) : 'Servidor In-Game',
            deleted_reason: reason ? String(reason).slice(0, 500) : 'Personagem deletado no jogo',
            game_character_id: null,
            webhook_notified_status: 'deleted',
            webhook_notified_at: nowIso,
            updated_at: nowIso,
        };
        if (hasCharId) {
            body.last_game_character_id = numericCharId;
        }
        const patched = await request(`character_applications?${filter}`, {
            method: 'PATCH',
            body,
        });
        return Array.isArray(patched) && patched.length > 0;
    }

    return {
        isConfigured,
        fetchApprovedApplication,
        fetchApplicationById,
        linkGameCharacter,
        unlinkGameCharacter,
        syncSortingOutcome,
        listPendingWebhookApplications,
        claimWebhookDispatch,
        releaseWebhookDispatch,
        fetchApplicationsByIds,
        findApplicationForAdmin,
        updateApplicationStatus,
        markApplicationDeleted,
    };
}

module.exports = {
    createSupabaseBridge,
};
