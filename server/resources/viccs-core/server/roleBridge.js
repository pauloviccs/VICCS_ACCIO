// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Staff Role Bridge (Supabase user_roles <-> hmp-core)
// Arquivo: server/roleBridge.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const ROLE_CATALOG = Object.freeze([
    {
        key: 'user',
        label: 'Usuário',
        isStaff: false,
        groupKey: null,
        minimumGrade: 0,
        priority: 0,
    },
    {
        key: 'student',
        label: 'Estudante',
        isStaff: false,
        groupKey: null,
        minimumGrade: 0,
        priority: 1,
    },
    {
        key: 'mod',
        label: 'Moderador',
        isStaff: true,
        groupKey: 'mod',
        minimumGrade: 1,
        priority: 2,
    },
    {
        key: 'admin',
        label: 'Administrador',
        isStaff: true,
        groupKey: 'admin',
        minimumGrade: 1,
        priority: 3,
    },
    {
        key: 'super_admin',
        label: 'Super Admin',
        isStaff: true,
        groupKey: 'super_admin',
        minimumGrade: 1,
        priority: 4,
    },
]);

const ROLE_BY_KEY = new Map(ROLE_CATALOG.map((item) => [item.key, item]));
const STAFF_GROUP_KEYS = Object.freeze(['mod', 'moderator', 'admin', 'super_admin']);

function normalizeDiscordId(value) {
    const clean = String(value ?? '').trim();
    return /^\d{15,22}$/.test(clean) ? clean : null;
}

function normalizeRoleKey(value) {
    const raw = String(value ?? '').trim().toLowerCase();
    if (!raw) return 'user';
    if (raw === 'moderator') return 'mod';
    if (raw === 'superadmin' || raw === 'super-admin') return 'super_admin';
    return ROLE_BY_KEY.has(raw) ? raw : 'user';
}

function getRoleMeta(roleKey) {
    return ROLE_BY_KEY.get(normalizeRoleKey(roleKey)) || ROLE_CATALOG[0];
}

function listRoleOptions() {
    return ROLE_CATALOG.map((item) => ({ ...item }));
}

function resolveEffectiveRoleFromGroups(groups = [], fallbackKey = 'user') {
    const active = Array.isArray(groups) ? groups : [];
    let best = null;
    for (const g of active) {
        const key = normalizeRoleKey(typeof g === 'string' ? g : (g?.key || g?.name || ''));
        const grade = typeof g === 'string' ? 1 : Number(g?.grade ?? 1);
        const meta = ROLE_BY_KEY.get(key);
        if (!meta || !meta.isStaff || grade < (meta.minimumGrade || 1)) continue;
        if (!best || meta.priority > best.priority) {
            best = meta;
        }
    }
    return best || getRoleMeta(fallbackKey);
}

/**
 * Sincroniza cargos entre `public.user_roles` (Supabase) e `hmp-core` (`hmp_account_groups`).
 */
function createRoleBridge({
    core,
    mysql = null,
    ticketBridge = null,
    config = {},
    events = null,
    logger = console,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
} = {}) {
    const supabaseUrl = String(process.env.VICCS_SUPABASE_URL || config.identity?.supabaseUrl || '').replace(/\/+$/, '');
    const serviceKey = String(process.env.VICCS_SUPABASE_SERVICE_KEY || config.identity?.supabaseServiceKey || '');
    const timeoutMs = Math.max(1500, Math.min(15000, Number(config.identity?.timeoutMs) || 6000));
    const syncCacheByAccount = new Map();
    const discordCacheByPlayer = new Map();

    function isSupabaseConfigured() {
        return Boolean(supabaseUrl && serviceKey && typeof fetchImpl === 'function');
    }

    async function supabaseRequest(pathWithQuery, options = {}) {
        if (!isSupabaseConfigured()) return { ok: false, status: 0, data: null };
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetchImpl(`${supabaseUrl}/rest/v1/${pathWithQuery}`, {
                method: options.method || 'GET',
                headers: {
                    apikey: serviceKey,
                    Authorization: `Bearer ${serviceKey}`,
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Prefer: options.prefer || 'return=representation',
                },
                body: options.body ? JSON.stringify(options.body) : undefined,
                signal: controller.signal,
            });
            if (!response.ok) {
                return { ok: false, status: response.status, data: null };
            }
            const data = await response.json().catch(() => null);
            return { ok: true, status: response.status, data };
        } catch (error) {
            logger.warn?.(`Falha ao consultar cargos no Supabase: ${error instanceof Error ? error.message : String(error)}`);
            return { ok: false, status: 0, data: null };
        } finally {
            clearTimeout(timer);
        }
    }

    async function resolvePlayerDiscordId(player) {
        if (!player) return null;
        const pid = Number(player.id);
        const session = core?.sessions?.get ? core.sessions.get(player) : null;
        const activeChar = core?.characters?.active ? core.characters.active(player) : null;
        const accountId = Number(session?.account?.id || 0);
        const charId = Number(activeChar?.id || 0);

        const cached = discordCacheByPlayer.get(pid);
        if (cached && cached.accountId === accountId && cached.discordId) {
            return cached.discordId;
        }

        const verified = ticketBridge?.getVerifiedSession ? ticketBridge.getVerifiedSession(player) : null;
        let found = normalizeDiscordId(verified?.discordId);

        if (!found && session?.principal && (session.principal.provider === 'accio-supabase' || session.principal.provider === 'client-discord')) {
            found = normalizeDiscordId(session.principal.subject);
        }

        if (!found && accountId > 0 && mysql && typeof mysql.query === 'function') {
            try {
                const identityRows = await mysql.query(
                    `SELECT subject
                       FROM hmp_account_identities
                      WHERE account_id = ?
                        AND provider IN ('accio-supabase', 'client-discord')
                      ORDER BY (provider = 'accio-supabase') DESC, last_seen_at DESC
                      LIMIT 1`,
                    [accountId],
                );
                if (Array.isArray(identityRows) && identityRows[0]?.subject) {
                    found = normalizeDiscordId(identityRows[0].subject);
                }
            } catch (_) {}
        }

        if (!found) {
            found = normalizeDiscordId(player.discordId);
        }

        if (!found && (accountId > 0 || charId > 0) && mysql && typeof mysql.single === 'function') {
            try {
                if (accountId > 0) {
                    const row = await mysql.single(
                        `SELECT p.discord_id
                           FROM viccs_character_profiles p
                           JOIN hmp_characters c ON c.id = p.character_id
                          WHERE c.account_id = ?
                            AND p.discord_id IS NOT NULL
                            AND p.discord_id <> ''
                          ORDER BY (c.id = ?) DESC, p.updated_at DESC
                          LIMIT 1`,
                        [accountId, charId],
                    );
                    if (row?.discord_id) found = normalizeDiscordId(row.discord_id);
                } else if (charId > 0) {
                    const row = await mysql.single(
                        `SELECT discord_id
                           FROM viccs_character_profiles
                          WHERE character_id = ?
                            AND discord_id IS NOT NULL
                            AND discord_id <> ''
                          LIMIT 1`,
                        [charId],
                    );
                    if (row?.discord_id) found = normalizeDiscordId(row.discord_id);
                }
            } catch (_) {}
        }

        if (!found && charId > 0 && isSupabaseConfigured()) {
            const appRes = await supabaseRequest(
                `character_applications?game_character_id=eq.${encodeURIComponent(String(charId))}&select=discord_id&order=updated_at.desc&limit=1`,
            );
            const appRow = Array.isArray(appRes.data) ? appRes.data[0] : null;
            if (appRow?.discord_id) {
                found = normalizeDiscordId(appRow.discord_id);
            }
        }

        if (found) {
            discordCacheByPlayer.set(pid, { accountId, discordId: found });
            if (accountId > 0 && typeof core?.accounts?.linkIdentity === 'function') {
                try {
                    await core.accounts.linkIdentity(accountId, {
                        provider: 'client-discord',
                        subject: found,
                        trust: session?.principal?.trust === 'verified' ? 'verified' : 'asserted',
                    });
                } catch (_) {}
            }
        }
        return found;
    }

    async function fetchSupabaseUserRole(discordId) {
        const cleanId = normalizeDiscordId(discordId);
        if (!cleanId || !isSupabaseConfigured()) return null;
        const res = await supabaseRequest(
            `user_roles?discord_id=eq.${encodeURIComponent(cleanId)}&limit=1`,
        );
        if (!res.ok || !Array.isArray(res.data) || !res.data.length) return null;
        const row = res.data[0];
        return {
            discordId: cleanId,
            discordUsername: row.discord_username || null,
            roleKey: normalizeRoleKey(row.role),
            rawRole: String(row.role || 'user'),
            assignedBy: row.assigned_by || null,
        };
    }

    async function upsertSupabaseUserRole({ discordId, roleKey, discordUsername = null, assignedBy = 'Painel Admin In-Game' }) {
        const cleanId = normalizeDiscordId(discordId);
        if (!cleanId || !isSupabaseConfigured()) return false;
        const normalized = normalizeRoleKey(roleKey);
        const nowIso = new Date().toISOString();

        const patchRes = await supabaseRequest(
            `user_roles?discord_id=eq.${encodeURIComponent(cleanId)}`,
            {
                method: 'PATCH',
                body: {
                    role: normalized,
                    assigned_by: String(assignedBy || 'Painel Admin In-Game').slice(0, 120),
                    updated_at: nowIso,
                },
            },
        );
        if (patchRes.ok && Array.isArray(patchRes.data) && patchRes.data.length > 0) {
            return true;
        }

        const insertRes = await supabaseRequest('user_roles', {
            method: 'POST',
            body: {
                discord_id: cleanId,
                discord_username: String(discordUsername || cleanId).slice(0, 120),
                role: normalized,
                assigned_by: String(assignedBy || 'Painel Admin In-Game').slice(0, 120),
                updated_at: nowIso,
            },
        });
        return Boolean(insertRes.ok && Array.isArray(insertRes.data) && insertRes.data.length > 0);
    }

    async function removeStaffGroups({ accountId, characterId = null, onlySources = null }) {
        let changed = false;
        const allowedSources = Array.isArray(onlySources) ? new Set(onlySources) : null;

        if (accountId > 0 && core?.groups?.listAccount && core?.groups?.removeAccount) {
            const list = await core.groups.listAccount(accountId).catch(() => []);
            for (const g of Array.isArray(list) ? list : []) {
                const key = String(g?.key || '').trim().toLowerCase();
                if (!STAFF_GROUP_KEYS.includes(key)) continue;
                const src = g?.metadata?.source ? String(g.metadata.source) : '';
                if (allowedSources && !allowedSources.has(src)) continue;
                const removed = await core.groups.removeAccount(accountId, key).catch(() => false);
                if (removed) changed = true;
            }
        }

        if (characterId > 0 && core?.groups?.listCharacter && core?.groups?.removeCharacter) {
            const charList = await core.groups.listCharacter(characterId).catch(() => []);
            for (const g of Array.isArray(charList) ? charList : []) {
                const key = String(g?.key || '').trim().toLowerCase();
                if (!STAFF_GROUP_KEYS.includes(key)) continue;
                const src = g?.metadata?.source ? String(g.metadata.source) : '';
                if (allowedSources && !allowedSources.has(src)) continue;
                const removed = await core.groups.removeCharacter(characterId, key).catch(() => false);
                if (removed) changed = true;
            }
        }
        return changed;
    }

    async function syncPlayerRole(player, { force = false } = {}) {
        if (!player || !core?.sessions?.get || !core?.groups) {
            return { ok: false, changed: false, roleKey: 'user', roleLabel: 'Usuário' };
        }
        const session = core.sessions.get(player);
        const accountId = Number(session?.account?.id || 0);
        if (!accountId) {
            return { ok: false, changed: false, roleKey: 'user', roleLabel: 'Usuário' };
        }

        const cached = syncCacheByAccount.get(accountId);
        if (!force && cached && (Date.now() - cached.syncedAt) < 3500) {
            return {
                ok: true,
                cached: true,
                changed: false,
                discordId: cached.discordId,
                roleKey: cached.roleKey,
                roleLabel: getRoleMeta(cached.roleKey).label,
            };
        }

        const discordId = await resolvePlayerDiscordId(player);
        const activeChar = core.characters?.active ? core.characters.active(player) : null;
        const characterId = Number(activeChar?.id || 0);

        if (!discordId || !isSupabaseConfigured()) {
            const groups = core.groups.effective ? await core.groups.effective(player).catch(() => []) : [];
            const currentMeta = resolveEffectiveRoleFromGroups(groups, 'user');
            return {
                ok: true,
                changed: false,
                discordId: discordId || null,
                roleKey: currentMeta.key,
                roleLabel: currentMeta.label,
            };
        }

        const remote = await fetchSupabaseUserRole(discordId);
        if (!remote) {
            const groups = core.groups.effective ? await core.groups.effective(player).catch(() => []) : [];
            const currentMeta = resolveEffectiveRoleFromGroups(groups, 'user');
            syncCacheByAccount.set(accountId, { syncedAt: Date.now(), discordId, roleKey: currentMeta.key });
            return {
                ok: true,
                changed: false,
                discordId,
                roleKey: currentMeta.key,
                roleLabel: currentMeta.label,
            };
        }

        const targetMeta = getRoleMeta(remote.roleKey);
        let changed = false;

        if (targetMeta.isStaff && targetMeta.groupKey) {
            const accGroups = core.groups.listAccount ? await core.groups.listAccount(accountId).catch(() => []) : [];
            for (const g of Array.isArray(accGroups) ? accGroups : []) {
                const key = String(g?.key || '').trim().toLowerCase();
                if (STAFF_GROUP_KEYS.includes(key) && key !== targetMeta.groupKey) {
                    const removed = await core.groups.removeAccount(accountId, key).catch(() => false);
                    if (removed) changed = true;
                }
            }
            const existing = (Array.isArray(accGroups) ? accGroups : []).find(
                (g) => String(g?.key || '').trim().toLowerCase() === targetMeta.groupKey && Number(g?.grade || 0) >= targetMeta.minimumGrade,
            );
            if (!existing) {
                await core.groups.setAccount(accountId, targetMeta.groupKey, targetMeta.minimumGrade, {
                    source: 'supabase-user_roles',
                    discordId,
                    syncedAt: new Date().toISOString(),
                });
                changed = true;
            }
        } else {
            const removed = await removeStaffGroups({
                accountId,
                characterId,
                onlySources: ['supabase-user_roles', 'viccs-admin-f4'],
            });
            if (removed) changed = true;
        }

        syncCacheByAccount.set(accountId, {
            syncedAt: Date.now(),
            discordId,
            roleKey: targetMeta.key,
        });

        if (changed) {
            logger.info?.(`Cargo sincronizado do Supabase para conta #${accountId} (${player.nickname || player.id}): ${targetMeta.key} [discord=${discordId}]`);
            try {
                if (events && typeof events.emit === 'function') {
                    await events.emit('hmp:groups:changed', {
                        accountId,
                        playerId: player.id,
                        roleKey: targetMeta.key,
                        discordId,
                        source: 'viccs-core:roleBridge',
                    });
                }
            } catch (_) {}
        }

        return {
            ok: true,
            changed,
            discordId,
            roleKey: targetMeta.key,
            roleLabel: targetMeta.label,
        };
    }

    async function setPlayerRole({
        targetPlayer = null,
        targetAccountId = 0,
        targetCharacterId = 0,
        targetDiscordId = null,
        targetDisplayName = '',
        roleKey,
        assignedBy = 'Painel Admin In-Game',
    } = {}) {
        const meta = getRoleMeta(roleKey);
        const session = targetPlayer && core?.sessions?.get ? core.sessions.get(targetPlayer) : null;
        const activeChar = targetPlayer && core?.characters?.active ? core.characters.active(targetPlayer) : null;
        const accountId = Number(targetAccountId || session?.account?.id || 0);
        const characterId = Number(targetCharacterId || activeChar?.id || 0);
        const discordId = normalizeDiscordId(targetDiscordId) || (targetPlayer ? await resolvePlayerDiscordId(targetPlayer) : null);

        if (!accountId && !discordId) {
            return { ok: false, reason: 'Não foi possível identificar a conta ou Discord do jogador alvo.' };
        }

        if (accountId > 0 && core?.groups) {
            await removeStaffGroups({ accountId, characterId, onlySources: null });
            if (meta.isStaff && meta.groupKey) {
                await core.groups.setAccount(accountId, meta.groupKey, meta.minimumGrade, {
                    source: 'viccs-admin-f4',
                    discordId: discordId || null,
                    assignedBy,
                    updatedAt: new Date().toISOString(),
                });
            }
            syncCacheByAccount.set(accountId, {
                syncedAt: Date.now(),
                discordId: discordId || null,
                roleKey: meta.key,
            });
        }

        let supabaseSynced = false;
        if (discordId && isSupabaseConfigured()) {
            supabaseSynced = await upsertSupabaseUserRole({
                discordId,
                roleKey: meta.key,
                discordUsername: targetDisplayName || activeChar?.name || targetPlayer?.nickname || discordId,
                assignedBy,
            });
        }

        if (events && typeof events.emit === 'function') {
            try {
                await events.emit('hmp:groups:changed', {
                    accountId: accountId || null,
                    playerId: targetPlayer?.id || null,
                    roleKey: meta.key,
                    discordId: discordId || null,
                    source: 'viccs-admin:roleChange',
                });
            } catch (_) {}
            try {
                await events.emit('viccs:roles:changed', {
                    accountId: accountId || null,
                    playerId: targetPlayer?.id || null,
                    roleKey: meta.key,
                    roleLabel: meta.label,
                    isStaff: meta.isStaff,
                    discordId: discordId || null,
                    supabaseSynced,
                });
            } catch (_) {}
        }

        return {
            ok: true,
            roleKey: meta.key,
            roleLabel: meta.label,
            isStaff: meta.isStaff,
            accountId: accountId || null,
            discordId: discordId || null,
            supabaseSynced,
        };
    }

    async function getPlayerRoleInfo(player) {
        if (!player) return { roleKey: 'user', roleLabel: 'Usuário', isStaff: false, discordId: null };
        const discordId = await resolvePlayerDiscordId(player);
        const groups = core?.groups?.effective ? await core.groups.effective(player).catch(() => []) : [];
        const cached = core?.sessions?.get?.(player)?.account?.id
            ? syncCacheByAccount.get(Number(core.sessions.get(player).account.id))
            : null;
        const fallback = cached?.roleKey || 'user';
        const effective = resolveEffectiveRoleFromGroups(groups, fallback);
        return {
            roleKey: effective.key,
            roleLabel: effective.label,
            isStaff: effective.isStaff,
            discordId,
        };
    }

    function clearPlayer(player) {
        if (!player) return;
        discordCacheByPlayer.delete(Number(player.id));
    }

    return {
        isSupabaseConfigured,
        resolvePlayerDiscordId,
        fetchSupabaseUserRole,
        upsertSupabaseUserRole,
        syncPlayerRole,
        setPlayerRole,
        getPlayerRoleInfo,
        listRoleOptions,
        clearPlayer,
    };
}

module.exports = {
    ROLE_CATALOG,
    STAFF_GROUP_KEYS,
    normalizeDiscordId,
    normalizeRoleKey,
    getRoleMeta,
    listRoleOptions,
    resolveEffectiveRoleFromGroups,
    createRoleBridge,
};

