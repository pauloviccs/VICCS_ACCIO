// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Commands (Fallback de Acesso)
// Arquivo: server/commands.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const STAFF_GROUPS = new Set(['mod', 'moderator', 'admin', 'super_admin', 'owner', 'staff']);

function safeImportOpt(name) {
    try {
        return typeof Imports !== 'undefined' && typeof Imports.get === 'function' ? (Imports.get(name) || null) : null;
    } catch (_) {
        return null;
    }
}

function createStaffChecker({ viccsCore, getOptApi = safeImportOpt } = {}) {
    return async function isStaff(player) {
        if (!player || player.connected === false) return false;
        if (player.isStaff || player.isAdmin || player.isSuperAdmin) return true;
        try {
            const viccsAdmin = getOptApi('viccs-admin');
            if (viccsAdmin?.permissions?.getAccess) {
                const access = await viccsAdmin.permissions.getAccess(player);
                if (access?.allowed) return true;
            }
        } catch (_) {}
        try {
            const roleInfo = viccsCore?.roles?.getPlayerRoleInfo
                ? await viccsCore.roles.getPlayerRoleInfo(player)
                : null;
            if (roleInfo?.isStaff || roleInfo?.isAdmin || roleInfo?.isSuperAdmin) return true;
            const roleKey = String(roleInfo?.role || roleInfo?.key || '').trim().toLowerCase();
            if (roleKey && STAFF_GROUPS.has(roleKey)) return true;
        } catch (_) {}
        try {
            const hmpAdmin = getOptApi('hmp-admin');
            if (hmpAdmin?.permissions?.isBootstrapped?.(player)) return true;
        } catch (_) {}
        try {
            const hmpCore = getOptApi('hmp-core');
            const groups = hmpCore?.groups?.effective ? await hmpCore.groups.effective(player) : [];
            if (Array.isArray(groups)) {
                for (const g of groups) {
                    const key = String(typeof g === 'string' ? g : (g?.key || g?.name || g?.id || '')).trim().toLowerCase();
                    if (STAFF_GROUPS.has(key)) return true;
                }
            }
        } catch (_) {}
        return false;
    };
}

function registerHousingCommands({ config, openHub, openShop, openDecorate, villagesCatalog, mapBlips, viccsCore, hmpLib, events, getOptApi = safeImportOpt, logger }) {
    const resolvedHmp = hmpLib || getOptApi('hmp-lib');
    const resolvedEvents = events || (typeof Events !== 'undefined' ? Events : null);
    const router = resolvedHmp?.command?.createRouter
        ? resolvedHmp.command.createRouter({ prefix: '[Housing]', logger })
        : null;

    const hubCmd = String(config?.commands?.hub || 'moradia');
    const decCmd = String(config?.commands?.decorate || 'decorar');
    const shopCmd = String(config?.commands?.shop || 'lojamoveis');
    const isStaff = createStaffChecker({ viccsCore, getOptApi });

    const replySafe = (reply, player, msg) => {
        if (typeof reply === 'function') {
            reply(msg);
            return;
        }
        player?.sendChat?.(msg);
    };

    function reg(name, description, handler, usage) {
        try {
            if (router && typeof router.register === 'function') {
                router.register(name, { description, usage: usage || `/${name}` }, async (ctx) => {
                    return handler(ctx.player, ctx.args || [], ctx.reply);
                });
                return true;
            }
            if (resolvedEvents && typeof resolvedEvents.on === 'function') {
                resolvedEvents.on(`command:${name}`, (player, args = []) => handler(player, args, null));
                return true;
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing] Falha ao registrar comando /${name}: ${err?.message || String(err)}`);
        }
        return false;
    }

    reg(hubCmd, 'Abre o painel de moradia, permissoes e ranking de prestigio.', async (player) => {
        if (player) await openHub(player);
    });
    reg(decCmd, 'Ativa o modo decorar isometrico na sua instancia de moradia.', async (player) => {
        if (player) await openDecorate(player);
    });
    reg(shopCmd, 'Abre o Mercado de Mobilias de Hogsmeade.', async (player) => {
        if (player) await openShop(player);
    });
    reg(
        'housingpin',
        '[Staff] Captura coordenadas atuais para vila/lote de Housing e atualiza o mapa/minimapa.',
        async (player, args = [], reply = null) => {
            if (!player || !(await isStaff(player))) {
                replySafe(reply, player, 'Acesso restrito a equipe administrativa.');
                return { ok: false, code: 'forbidden' };
            }
            const villageId = String(args[0] || '').trim();
            const lotId = args[1] ? String(args[1]).trim() : null;
            if (!villageId || !villagesCatalog) {
                replySafe(reply, player, 'Uso: /housingpin <villageId> [lotId]');
                return { ok: false, code: 'usage' };
            }
            const pos = typeof player.getPosition === 'function' ? player.getPosition() : player.position;
            const rot = typeof player.getRotation === 'function' ? player.getRotation() : player.rotation;
            const loc = typeof player.location === 'function' ? player.location() : {};
            try {
                const pinned = villagesCatalog.pinPosition({
                    villageId,
                    lotId,
                    position: {
                        x: Number(pos?.x),
                        y: Number(pos?.y),
                        z: Number(pos?.z),
                        yaw: Number(rot?.yaw || 0),
                    },
                    areaId: String(loc?.areaId || player.areaId || 'Overland'),
                    regionId: String(loc?.regionId || player.regionId || ''),
                    actor: String(player.characterName || player.name || player.id || 'staff'),
                });
                let syncWarning = '';
                if (mapBlips) {
                    try {
                        await mapBlips.syncAll();
                    } catch (syncErr) {
                        syncWarning = ` (aviso sync blips: ${syncErr?.message || String(syncErr)})`;
                    }
                }
                replySafe(reply, player, `[Housing] Coordenada salva para ${villageId}${lotId ? '/' + lotId : ''} e blips atualizados.${syncWarning}`);
                return { ok: true, pinned };
            } catch (err) {
                replySafe(reply, player, `[Housing] Recusado: ${err?.message || String(err)}`);
                return { ok: false, code: err?.code || 'pin_failed', message: err?.message };
            }
        },
        '/housingpin <villageId> [lotId]'
    );

    if (router && resolvedEvents && typeof resolvedEvents.on === 'function') {
        resolvedEvents.on('chatCommand', router.handle);
    }

    return router;
}

module.exports = {
    registerHousingCommands,
    createStaffChecker,
};

