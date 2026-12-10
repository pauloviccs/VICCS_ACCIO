// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Staff Access Control (RBAC)
// Arquivo: server/access.js
// Descrição: Validação autoritativa de acesso ao Build Mode e
//            revalidação contra grupos e bootstrap hmp-admin.
// ═══════════════════════════════════════════════════════════════

'use strict';

function normalizeGroupList(raw) {
    return (Array.isArray(raw) ? raw : [])
        .map((g) => String(typeof g === 'string' ? g : g?.key || '').trim().toLowerCase())
        .filter(Boolean);
}

/**
 * Resolve se o jogador tem permissão para operar o viccs-builder.
 */
async function checkBuilderAccess(player, { config, core, viccsCore, adminApi }) {
    if (!player || player.connected === false) {
        return { allowed: false, roleKey: 'guest', isBootstrapped: false };
    }

    const allowedRoles = (config?.access?.allowedRoles || ['admin', 'super_admin'])
        .map((r) => String(r).trim().toLowerCase())
        .filter(Boolean);

    try {
        if (viccsCore?.roles?.getPlayerRoleInfo) {
            const info = await viccsCore.roles.getPlayerRoleInfo(player);
            const roleKey = String(info?.roleKey || '').toLowerCase();
            if (allowedRoles.includes(roleKey) || info?.isBootstrapped) {
                return {
                    allowed: true,
                    roleKey: roleKey || 'admin',
                    isBootstrapped: Boolean(info?.isBootstrapped),
                };
            }
        }
    } catch (_) { }

    try {
        const effFn = core?.groups?.effective;
        if (typeof effFn === 'function') {
            const groups = normalizeGroupList(await effFn(player));
            const match = allowedRoles.find((r) => groups.includes(r));
            if (match) {
                return { allowed: true, roleKey: match, isBootstrapped: false };
            }
        }
    } catch (_) { }

    try {
        if (config?.access?.allowHmpAdminBootstrap !== false && adminApi) {
            const isAdm = adminApi?.players?.isAdmin?.(player) || adminApi?.isAdmin?.(player);
            if (isAdm) {
                return { allowed: true, roleKey: 'super_admin', isBootstrapped: true };
            }
        }
    } catch (_) { }

    return { allowed: false, roleKey: 'player', isBootstrapped: false };
}

module.exports = {
    normalizeGroupList,
    checkBuilderAccess,
};

