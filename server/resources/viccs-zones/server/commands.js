// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Chat Commands)
// Arquivo: server/commands.js
// Descrição: Registra o comando /poly com validação RBAC via viccs-core.
// ═══════════════════════════════════════════════════════════════

'use strict';

function registerCommands({ hmp, events, config, zoneManager, eventsApi, hasDashboardAccess, logger }) {
    if (!hmp?.command?.createRouter) return null;

    const router = hmp.command.createRouter({ prefix: '[viccs-zones]', logger });
    const mainCommand = String(config?.access?.command || 'poly').toLowerCase();
    const aliases = Array.isArray(config?.access?.commandAliases)
        ? config.access.commandAliases
        : ['polyzone', 'zonas', 'zones'];

    async function staffGuard({ player }) {
        const access = await hasDashboardAccess(player);
        return access.allowed || 'Acesso restrito à equipe administrativa.';
    }

    router.register(mainCommand, {
        aliases,
        description: 'Abre o Dashboard Espacial & Procedural (/poly) ou executa subcomandos (list, tp)',
        usage: '/poly [list | tp <zoneId>]',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const sub = String(args[0] || '').trim().toLowerCase();

        if (sub === 'list') {
            const list = zoneManager.listZones();
            if (!list.length) {
                reply('Nenhuma zona cadastrada no momento.');
                return;
            }
            const summary = list
                .slice(0, 12)
                .map((z) => `${z.zoneId} (${z.label}${z.enabled ? '' : ' [OFF]'})`)
                .join(', ');
            reply(`${list.length} zona(s): ${summary}${list.length > 12 ? ' ...' : ''}`);
            return;
        }

        if (sub === 'tp' || sub === 'teleport') {
            const targetZoneId = String(args[1] || '').trim();
            if (!targetZoneId) {
                reply('Uso: /poly tp <zoneId>');
                return;
            }
            const res = await eventsApi.teleportAdminToZone(player, targetZoneId);
            reply(res.ok ? res.message : res.reason);
            return;
        }

        if (sub === 'nodes' || sub === 'node') {
            const targetZoneId = String(args[1] || '').trim() || null;
            const res = await eventsApi.toggleNodesInspectorForPlayer?.(player, targetZoneId);
            reply(res?.enabled
                ? 'Visualizador 3D de nodes procedurais ATIVADO.'
                : 'Visualizador 3D de nodes procedurais DESATIVADO.');
            return;
        }

        await eventsApi.openDashboardForPlayer(player, sub || null);
    });

    router.register('polynodes', {
        aliases: ['nodespoly'],
        description: 'Alterna a visualização in-game dos nodes procedurais criados pelas zonas',
        usage: '/polynodes [zoneId]',
        guard: staffGuard,
    }, async ({ player, args, reply }) => {
        const targetZoneId = String(args[0] || '').trim() || null;
        const res = await eventsApi.toggleNodesInspectorForPlayer?.(player, targetZoneId);
        reply(res?.enabled
            ? 'Visualizador 3D de nodes procedurais ATIVADO.'
            : 'Visualizador 3D de nodes procedurais DESATIVADO.');
    });

    if (events && typeof events.on === 'function') {
        events.on('chatCommand', router.handle);
    }

    return router;
}

module.exports = { registerCommands };

