// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Admin & Moderation Chat Commands
// Arquivo: server/commands.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const { createSmoke1210Runner } = require('./smoke-1210');
const { createSmokeWand1211Runner } = require('./smoke-wand-1211');

function registerCommands({ hmp, handlers, resolveOnlinePlayer, config, events, logger }) {
    if (config.featureToggles?.enableCommands === false) return null;

    const router = hmp.command.createRouter({ prefix: '[viccs-admin]', logger });
    const smoke1210 = createSmoke1210Runner({ logger });
    const smokeWand1211 = createSmokeWand1211Runner({ logger });

    async function staffGuard({ player }) {
        const access = await handlers.getAccess(player);
        return access.allowed || 'Acesso restrito à equipe administrativa e moderadores.';
    }

    router.register('painel', {
        aliases: ['staff', 'viccsadmin', 'mod', 'adminpanel'],
        description: 'Abre o Painel Administrativo VICCS Accio',
        usage: '/painel',
        guard: staffGuard,
    }, async ({ player }) => {
        await handlers.openPanel(player);
    });

    router.register('god', {
        aliases: ['godmode'],
        description: 'Alterna God Powers (invencibilidade total)',
        usage: '/god',
        guard: staffGuard,
    }, async ({ player, reply }) => {
        const res = await handlers.toggleGod(player);
        if (!res.ok) {
            reply(res.reason);
            return;
        }
        reply(`God Powers ${res.enabled ? 'ativado' : 'desativado'}.`);
    });

    router.register('nc', {
        aliases: ['noclip', 'voar'],
        description: 'Alterna voo livre NoClip (atravessa colisões)',
        usage: '/nc',
        guard: staffGuard,
    }, async ({ player, reply }) => {
        const res = await handlers.toggleNoClip(player);
        if (!res.ok) {
            reply(res.reason);
            return;
        }
        reply(`NoClip ${res.enabled ? 'ativado' : 'desativado'}.`);
    });

    router.register('wall', {
        aliases: ['walllines', 'esp'],
        description: 'Alterna Wall Lines para jogadores próximos',
        usage: '/wall',
        guard: staffGuard,
    }, async ({ player, reply }) => {
        const res = await handlers.toggleWallLines(player);
        if (!res.ok) {
            reply(res.reason);
            return;
        }
        reply(`Wall Lines ${res.enabled ? 'ativado' : 'desativado'}.`);
    });

    router.register('coords', {
        aliases: ['pos', 'coordenadas'],
        description: 'Abre o painel na aba de Coordenadas',
        usage: '/coords',
        guard: staffGuard,
    }, async ({ player }) => {
        await handlers.openPanel(player, 'coords');
    });

    router.register('tpto', {
        aliases: ['ir', 'goto'],
        description: 'Teleporta você até o jogador pelo ID',
        usage: '/tpto <playerId>',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const targetId = Number(args[0]);
        const target = resolveOnlinePlayer(targetId);
        if (!target) {
            reply('Informe um ID de jogador conectado válido. Ex.: /tpto 102');
            return;
        }
        const res = await handlers.teleportTo(player, target.id);
        if (!res.ok) reply(res.reason);
        else reply(res.message);
    });

    router.register('tpme', {
        aliases: ['puxar', 'trazer', 'bring'],
        description: 'Teleporta um jogador até você pelo ID',
        usage: '/tpme <playerId>',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const targetId = Number(args[0]);
        const target = resolveOnlinePlayer(targetId);
        if (!target) {
            reply('Informe um ID de jogador conectado válido. Ex.: /tpme 102');
            return;
        }
        const res = await handlers.teleportToMe(player, target.id);
        if (!res.ok) reply(res.reason);
        else reply(res.message);
    });

    router.register('inspec', {
        aliases: ['inspecionar', 'invsee'],
        description: 'Abre o painel inspecionando o inventário de um jogador',
        usage: '/inspec <playerId>',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const targetId = Number(args[0]);
        const target = resolveOnlinePlayer(targetId);
        if (!target) {
            reply('Informe um ID de jogador conectado válido. Ex.: /inspec 102');
            return;
        }
        await handlers.openPanel(player, 'inspect', { inspectTargetId: target.id });
    });

    router.register('reviver', {
        aliases: ['revive', 'curar'],
        description: 'Revive e restaura 100% das necessidades de um jogador ou de todos (/reviver all)',
        usage: '/reviver <playerId|all>',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const raw = String(args[0] || '').trim().toLowerCase();
        if (!raw) {
            reply('Uso: /reviver <playerId|all>');
            return;
        }
        if (raw === 'all' || raw === 'todos') {
            const res = await handlers.reviveAllPlayers(player);
            reply(res.ok ? res.message : res.reason);
            return;
        }
        const targetId = Number(raw);
        const target = resolveOnlinePlayer(targetId);
        if (!target) {
            reply('Informe um ID de jogador conectado válido ou "all". Ex.: /reviver 102');
            return;
        }
        const res = await handlers.revivePlayer(player, target.id);
        reply(res.ok ? res.message : res.reason);
    });

    router.register('tpcoords', {
        aliases: ['tppos', 'tpxyz'],
        description: 'Teleporta você para coordenadas X Y Z (em cm)',
        usage: '/tpcoords <x> <y> <z>',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        if (args.length < 3) {
            reply('Uso: /tpcoords <x> <y> <z>');
            return;
        }
        const res = await handlers.teleportToCoords(player, {
            x: args[0],
            y: args[1],
            z: args[2],
        });
        reply(res.ok ? res.message : res.reason);
    });

    router.register('tpmap', {
        aliases: ['tpwaypoint', 'tpw', 'tpm'],
        description: 'Teleporta você até a sua marcação atual no mapa do jogo',
        usage: '/tpmap',
        guard: staffGuard,
    }, async ({ player, reply }) => {
        const res = await handlers.teleportToWaypoint(player);
        reply(res.ok ? res.message : res.reason);
    });

    router.register('tpworld', {
        aliases: ['tplocal', 'irmapa', 'tpmundo'],
        description: 'Abre a aba Teleports (F4) ou viaja direto para Azkaban, Beco Diagonal, Gringotes ou Hogwarts',
        usage: '/tpworld [destino]',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const query = args.join(' ').trim();
        if (!query) {
            await handlers.openPanel(player, 'teleports');
            return;
        }
        const res = await handlers.teleportToPreset(player, query);
        reply(res.ok ? res.message : res.reason);
    });

    router.register('test1210', {
        aliases: ['smoke1210'],
        description: 'Smoke test staff das APIs ArcaneMP v1.21.0 (status, squid, broom, frames, region, nightwear, blink, eyes)',
        usage: '/test1210 [status|squid|broom|frames|region|nightwear|blink|eyes] [arg]',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const res = await smoke1210.run(player, args[0] || 'status', args[1] || '');
        reply(res.message);
    });

    router.register('testwand1211', {
        aliases: ['smokewand'],
        description: 'Smoke test staff do Wand Look ArcaneMP v1.21.1 (status, color, scale, length, texture, reset, elder, transmog)',
        usage: '/testwand1211 [status|color|scale|length|texture|reset|elder|transmog] [arg1] [arg2]',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const res = await smokeWand1211.run(player, args[0] || 'status', args[1] || '', args[2] || '');
        reply(res.message);
    });

    events.on('chatCommand', router.handle);
    return router;
}

module.exports = {
    registerCommands,
};

