// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Commands (Fallback de Acesso)
// Arquivo: server/commands.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function registerHousingCommands({ config, openHub, openShop, openDecorate, logger }) {
    let commandsApi = null;
    try {
        const hmpLib = Imports.get('hmp-lib');
        commandsApi = hmpLib?.commands || hmpLib?.Commands || null;
    } catch (_) {
        commandsApi = null;
    }

    const hubCmd = String(config?.commands?.hub || 'moradia');
    const decCmd = String(config?.commands?.decorate || 'decorar');
    const shopCmd = String(config?.commands?.shop || 'lojamoveis');

    function reg(name, description, handler) {
        try {
            if (commandsApi && typeof commandsApi.register === 'function') {
                commandsApi.register(name, { description }, handler);
                return true;
            }
            if (typeof Events !== 'undefined' && typeof Events.on === 'function') {
                Events.on(`command:${name}`, handler);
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
}

module.exports = {
    registerHousingCommands,
};

