// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Staff Chat Commands
// Arquivo: server/commands.js
// Descrição: Comandos /builder [probe|export|status] para staff.
// ═══════════════════════════════════════════════════════════════

'use strict';

const path = require('path');

function registerCommands({
    hmp,
    events,
    config,
    checkAccess,
    openStudio,
    propService,
    npcService,
    dialogueService,
    database,
    logger,
}) {
    if (config?.featureToggles?.enableCommands === false) return;
    if (!hmp?.command?.createRouter) return;

    const commands = hmp.command.createRouter({ prefix: '[Builder]', logger });
    const primary = String(config?.commands?.primary || 'builder');

    const handleCommand = async ({ player, args, reply }) => {
        const access = await checkAccess(player);
        if (!access.allowed) {
            reply('Sem permissão para usar o Build Mode.');
            return;
        }
        const sub = String(args?.[0] || '').trim().toLowerCase();

        if (!sub || sub === 'open' || sub === 'studio') {
            await openStudio(player);
            return;
        }
        if (sub === 'probe') {
            const target = String(args?.[1] || '').trim();
            if (!target) {
                reply('Uso: /builder probe <catalogId|/Game/Caminho.Asset>');
                return;
            }
            const res = propService.probeModel(target, player.position);
            reply(res.ok ? `Modelo aceito pelo host: ${res.model}` : `Rejeitado: ${res.reason || res.model}`);
            return;
        }
        if (sub === 'export') {
            const outPath = path.resolve(process.cwd(), 'data', 'viccs-builder-export.json');
            const props = propService.listAllProps();
            const npcs = npcService.listAllNpcs();
            const dialogues = dialogueService.listDialogues();
            database.exportSnapshotAtomic(outPath, {
                exportedAt: new Date().toISOString(),
                props,
                npcs,
                dialogues,
            });
            reply(`Exportado: ${props.length} props, ${npcs.length} NPCs, ${dialogues.length} diálogos.`);
            return;
        }
        if (sub === 'status') {
            const ps = propService.stats();
            const ns = npcService.stats();
            const ds = dialogueService.stats();
            reply(`Props=${ps.totalProps} (ativos ${ps.activeRuntimeProps}) | NPCs=${ns.totalNpcs} (ativos ${ns.activeRuntimeNpcs}) | Diálogos=${ds.totalDialogues}`);
            return;
        }
        reply(`Uso: /${primary} [open | probe <id> | export | status]`);
    };

    commands.register(primary, {
        usage: `/${primary} [open|probe|export|status]`,
        description: 'Abre o Build Mode 3D (props, NPCs e diálogos).',
    }, handleCommand);

    for (const alias of (Array.isArray(config?.commands?.aliases) ? config.commands.aliases : [])) {
        commands.register(String(alias), {
            usage: `/${alias}`,
            description: 'Atalho do Build Mode 3D.',
        }, handleCommand);
    }

    events.on('chatCommand', commands.handle);
}

module.exports = {
    registerCommands,
};

