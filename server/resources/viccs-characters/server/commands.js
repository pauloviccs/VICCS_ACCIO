// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character & Ministerial Status Commands
// Arquivo: server/commands.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function registerCommands({ hmp, core, viccsCore, handlers, config, events, logger }) {
    const router = hmp.command.createRouter({ prefix: '[viccs-characters]', logger });
    const coreCfg = viccsCore?.config?.getCoreConfig ? viccsCore.config.getCoreConfig() : {};
    const adminGroups = Array.isArray(coreCfg.commands?.adminGroups)
        ? coreCfg.commands.adminGroups
        : [{ key: 'admin', minimumGrade: 1 }, { key: 'super_admin', minimumGrade: 1 }];

    async function isAdminGuard({ player }) {
        if (!core?.groups?.has) {
            return 'Sistema de permissões indisponível no momento.';
        }
        try {
            const checks = await Promise.all(
                adminGroups.map((g) => core.groups.has(player, g.key, g.minimumGrade ?? 1)),
            );
            return checks.some(Boolean) || 'Acesso restrito a administradores do Ministério da Magia.';
        } catch (error) {
            logger.warn(`Falha ao verificar permissão ministerial: ${error instanceof Error ? error.message : String(error)}`);
            return 'Não foi possível validar suas permissões agora.';
        }
    }

    router.register('fichastatus', {
        aliases: ['appstatus', 'fstatus'],
        description: 'Altera o status de uma ficha no Supabase, sincroniza com o servidor e dispara o webhook temático',
        usage: '/fichastatus <idFicha|#ACCIO-0001|charId> <pending|approved|rejected> [observação]',
        guard: isAdminGuard,
    }, async ({ player, character, args, reply }) => {
        const identifier = args[0];
        const status = args[1];
        const reviewerNotes = args.slice(2).join(' ').trim();

        if (!identifier || !status) {
            reply('Uso: /fichastatus <idFicha|#ACCIO-0001|charId> <pending|approved|rejected> [observação]');
            return;
        }

        const actorName = character?.name || player?.nickname || 'Gabinete Ministerial';
        const result = await handlers.setApplicationStatusByAdmin({
            identifier,
            status,
            reviewerNotes,
            reviewedBy: actorName,
        });

        if (!result.ok) {
            reply(`Erro: ${result.reason}`);
            return;
        }

        const app = result.application;
        const fullName = [app.first_name, app.last_name].filter(Boolean).join(' ').trim() || app.discord_username;
        const regLabel = app.registration_number ? `#ACCIO-${String(app.registration_number).padStart(4, '0')}` : app.id;
        const webhookLabel = result.webhookSent ? `webhook via ${result.webhookMethod}` : 'webhook não disparado (já notificado ou canal off)';
        reply(`Ficha ${regLabel} (${fullName}) atualizada: ${result.previousStatus || '?'} -> ${app.status} (${webhookLabel}).`);
    });

    if (config.featureToggles?.enablePlayerCommands) {
        router.register('ficha', {
            aliases: ['perfil', 'sheet'],
            description: 'Abre a ficha diegética do seu personagem',
            usage: '/ficha',
        }, async ({ player }) => {
            await handlers.openSheetForPlayer(player, 'sheet');
        });

        router.register('varinha', {
            aliases: ['wand', 'ollivanders'],
            description: 'Inspeciona os detalhes da sua varinha de Ollivanders',
            usage: '/varinha',
        }, async ({ player }) => {
            await handlers.openSheetForPlayer(player, 'wand');
        });
    }

    events.on('chatCommand', router.handle);
    return router;
}

module.exports = {
    registerCommands,
};
