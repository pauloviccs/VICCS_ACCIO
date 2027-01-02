// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Commands (Fallback de Acesso)
// Arquivo: server/commands.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const { isValidHousingAnchor } = require('./instances');

const STAFF_GROUPS = new Set(['mod', 'moderator', 'admin', 'super_admin', 'owner', 'staff']);
const VALID_ANCHOR_KEYS = new Set(['default', 'exterior', 'cottage_entry', 'hogsmeade_home', 'manor_prestige']);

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

const DEFAULT_SAFE_EXTERIOR = Object.freeze({
    x: 385297,
    y: -521734,
    z: -81896.8,
    yaw: 0,
});

function registerHousingCommands({ config, openHub, openShop, openDecorate, housingService = null, sanctuaryAccess = null, villagesCatalog, mapBlips, instanceManager, dashboardOverridePath, tiers, viccsCore, hmpLib, events, getOptApi = safeImportOpt, logger }) {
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
    reg(decCmd, 'Ativa o modo decorar isométrico na sua moradia.', async (player) => {
        if (player) await openDecorate(player);
    });
    reg(shopCmd, 'Abre o Mercado de Mobilias de Hogsmeade.', async (player) => {
        if (player) await openShop(player);
    });
    reg(
        'saircasa',
        'Sai da moradia atual e retorna com segurança para o mundo aberto.',
        async (player, _args = [], reply = null) => {
            if (!player) return { ok: false, code: 'invalid_player' };
            let res = null;
            try {
                if (typeof housingService?.leaveHouse === 'function') {
                    res = await housingService.leaveHouse(player);
                } else if (typeof sanctuaryAccess?.exitHouse === 'function') {
                    res = await sanctuaryAccess.exitHouse(player, { reason: 'command_saircasa' });
                } else if (typeof instanceManager?.leave === 'function') {
                    res = await instanceManager.leave(player);
                }
            } catch (err) {
                logger?.warn?.(`[viccs-housing] Erro ao executar /saircasa: ${err?.message || String(err)}`);
                res = null;
            }
            if (!res?.ok) {
                const ext = isValidHousingAnchor(config?.instancing?.exteriorDefault)
                    ? config.instancing.exteriorDefault
                    : DEFAULT_SAFE_EXTERIOR;
                if (typeof player.setVirtualWorld === 'function') player.setVirtualWorld(0);
                else player.virtualWorld = 0;
                const yaw = Number.isFinite(Number(ext.yaw)) ? Number(ext.yaw) : 0;
                if (typeof player.teleport === 'function') {
                    try {
                        player.teleport(Number(ext.x), Number(ext.y), Number(ext.z), { yaw, snapToGround: true, groundSnapDistance: 2000 });
                    } catch (_) {
                        try { player.teleport({ x: Number(ext.x), y: Number(ext.y), z: Number(ext.z) }); } catch (_) {}
                    }
                } else if (typeof player.setPosition === 'function') {
                    player.setPosition(Number(ext.x), Number(ext.y), Number(ext.z));
                } else {
                    player.position = { x: Number(ext.x), y: Number(ext.y), z: Number(ext.z) };
                }
                res = { ok: true, fallback: true, restoredVirtualWorld: 0 };
            }
            replySafe(reply, player, 'Você retornou ao mundo aberto.');
            return res;
        },
        '/saircasa'
    );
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

    reg(
        'housinganchor',
        '[Staff] Captura coordenadas ao vivo para interior/saída de Housing (default|exterior|cottage_entry|hogsmeade_home|manor_prestige).',
        async (player, args = [], reply = null) => {
            if (!player || !(await isStaff(player))) {
                replySafe(reply, player, 'Acesso restrito a equipe administrativa.');
                return { ok: false, code: 'forbidden' };
            }
            const key = String(args[0] || '').trim().toLowerCase();
            if (!VALID_ANCHOR_KEYS.has(key)) {
                replySafe(reply, player, 'Uso: /housinganchor <default|exterior|cottage_entry|hogsmeade_home|manor_prestige>');
                return { ok: false, code: 'usage' };
            }
            const pos = typeof player.getPosition === 'function' ? player.getPosition() : player.position;
            const rot = typeof player.getRotation === 'function' ? player.getRotation() : player.rotation;
            const loc = typeof player.location === 'function' ? player.location() : {};
            const anchor = {
                map: String(loc?.map || '/Game/Levels/Overland/Overland'),
                areaId: String(loc?.areaId || player.areaId || 'Overland'),
                regionId: String(loc?.regionId || player.regionId || ''),
                x: Math.round(Number(pos?.x) * 100) / 100,
                y: Math.round(Number(pos?.y) * 100) / 100,
                z: Math.round(Number(pos?.z) * 100) / 100,
                yaw: Math.round(Number(rot?.yaw || 0) * 100) / 100,
            };
            if (!isValidHousingAnchor(anchor)) {
                replySafe(reply, player, `[Housing] Coordenada recusada (origem 0,0,0, piso inválido ou área de Hogwarts/dormitório): ${anchor.x}, ${anchor.y}, ${anchor.z}`);
                return { ok: false, code: 'invalid_anchor', anchor };
            }
            try {
                if (dashboardOverridePath) {
                    const dir = path.dirname(dashboardOverridePath);
                    fs.mkdirSync(dir, { recursive: true });
                    let current = {};
                    if (fs.existsSync(dashboardOverridePath)) {
                        try { current = JSON.parse(fs.readFileSync(dashboardOverridePath, 'utf8')) || {}; } catch (_) { current = {}; }
                    }
                    if (key === 'default') {
                        current.instancing = { ...(current.instancing || {}), interiorAnchor: anchor };
                    } else if (key === 'exterior') {
                        current.instancing = { ...(current.instancing || {}), exteriorDefault: anchor };
                    } else {
                        current.tiers = { ...(current.tiers || {}), [key]: { ...(current.tiers?.[key] || {}), interiorAnchor: anchor } };
                    }
                    const tmp = `${dashboardOverridePath}.tmp.${Date.now()}`;
                    fs.writeFileSync(tmp, JSON.stringify(current, null, 2) + '\n', 'utf8');
                    fs.renameSync(tmp, dashboardOverridePath);
                }
                if (key === 'default') {
                    config.instancing = { ...(config.instancing || {}), interiorAnchor: anchor };
                    instanceManager?.updateAnchors?.({ interiorAnchor: anchor });
                } else if (key === 'exterior') {
                    config.instancing = { ...(config.instancing || {}), exteriorDefault: anchor };
                    instanceManager?.updateAnchors?.({ exteriorDefault: anchor });
                } else {
                    if (tiers?.[key]) tiers[key].interiorAnchor = anchor;
                    instanceManager?.updateAnchors?.({ tiers: { [key]: { interiorAnchor: anchor } } });
                }
                replySafe(reply, player, `[Housing] Âncora '${key}' salva: ${anchor.x}, ${anchor.y}, ${anchor.z} (yaw ${anchor.yaw}) — ativa em todas as instâncias.`);
                return { ok: true, key, anchor };
            } catch (err) {
                replySafe(reply, player, `[Housing] Erro ao salvar âncora '${key}': ${err?.message || String(err)}`);
                return { ok: false, code: 'save_failed', message: err?.message };
            }
        },
        '/housinganchor <default|exterior|cottage_entry|hogsmeade_home|manor_prestige>'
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

