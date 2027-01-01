// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Staff Wand Look Smoke Test (ArcaneMP v1.21.1)
// Arquivo: server/resources/viccs-admin/server/smoke-wand-1211.js
// Comando: /testwand1211 <status|color|scale|length|texture|reset|elder|transmog> [arg]
// Estritamente staff-only; seguro em runtime anterior ou mocks.
// ═══════════════════════════════════════════════════════════════

'use strict';

let wandLookHelper = null;
try {
    wandLookHelper = require('../../viccs-characters/server/wand-look.js');
} catch (_) {
    wandLookHelper = null;
}

const WAND_SMOKE_ACTIONS = Object.freeze([
    'status',
    'color',
    'scale',
    'length',
    'texture',
    'reset',
    'elder',
    'transmog',
]);

function createSmokeWand1211Runner({ logger = console } = {}) {
    function inspectWandApi(player) {
        const w = player?.wand || null;
        return {
            present: Boolean(w),
            style: typeof w?.style === 'function' ? String(w.style() || '') : '',
            equipped: typeof w?.equipped === 'function' ? Boolean(w.equipped()) : null,
            setColor: typeof w?.setColor === 'function',
            setTexture: typeof w?.setTexture === 'function',
            setScale: typeof w?.setScale === 'function',
            setLength: typeof w?.setLength === 'function',
            resetLook: typeof w?.resetLook === 'function',
            setTransmog: typeof player?.setTransmog === 'function',
        };
    }

    async function run(player, subcommand = 'status', arg = '', arg2 = '') {
        const action = String(subcommand || 'status').trim().toLowerCase();
        if (!WAND_SMOKE_ACTIONS.includes(action)) {
            return { ok: false, code: 'invalid_action', message: `Ações válidas: ${WAND_SMOKE_ACTIONS.join(', ')}` };
        }
        const caps = inspectWandApi(player);
        if (action === 'status') {
            return {
                ok: true,
                action,
                capabilities: caps,
                message: `Wand v1.21.1: style=${caps.style || '-'} eq=${caps.equipped} color=${caps.setColor} tex=${caps.setTexture} scale=${caps.setScale} len=${caps.setLength} reset=${caps.resetLook} transmog=${caps.setTransmog}`,
            };
        }
        if (action === 'color') {
            const hex = String(arg || '#D89B35').trim();
            const part = String(arg2 || 'shaft').trim().toLowerCase();
            if (!caps.setColor) return { ok: false, code: 'api_unavailable', message: 'player.wand.setColor indisponível.' };
            if (wandLookHelper?.isElderWandStyle?.(caps.style)) {
                return { ok: false, code: 'elder_no_tint', message: 'Elder Wand não suporta tint/cor em v1.21.1.' };
            }
            player.wand.setColor(hex, part);
            logger?.info?.(`[smoke-wand-1211] color=${hex} part=${part} actor=#${player?.id || '?'}`);
            return { ok: true, action, hex, part, message: `Cor da varinha (${part}) ajustada para ${hex}.` };
        }
        if (action === 'scale') {
            const val = Math.max(0.5, Math.min(2.0, Number(arg || 1.35) || 1.0));
            if (!caps.setScale) return { ok: false, code: 'api_unavailable', message: 'player.wand.setScale indisponível.' };
            player.wand.setScale(val);
            return { ok: true, action, value: val, message: `Escala da varinha ajustada para ${val}x.` };
        }
        if (action === 'length') {
            const val = Math.max(0.5, Math.min(2.0, Number(arg || 1.5) || 1.0));
            if (!caps.setLength) return { ok: false, code: 'api_unavailable', message: 'player.wand.setLength indisponível.' };
            player.wand.setLength(val);
            return { ok: true, action, value: val, message: `Comprimento da varinha ajustado para ${val}x.` };
        }
        if (action === 'texture') {
            const url = String(arg || '').trim();
            const part = String(arg2 || 'shaft').trim().toLowerCase();
            if (!url) return { ok: false, code: 'missing_texture', message: 'Uso: /testwand1211 texture <url|path> [shaft|handle]' };
            if (!caps.setTexture) return { ok: false, code: 'api_unavailable', message: 'player.wand.setTexture indisponível.' };
            player.wand.setTexture(url, part);
            return { ok: true, action, url, part, message: `Textura (${part}) aplicada.` };
        }
        if (action === 'reset') {
            if (caps.resetLook) player.wand.resetLook();
            if (caps.setScale) player.wand.setScale(1.0);
            if (caps.setLength) player.wand.setLength(1.0);
            return { ok: true, action, message: 'Aparência da varinha resetada para o padrão.' };
        }
        if (action === 'elder') {
            return {
                ok: true,
                action,
                isElder: Boolean(wandLookHelper?.isElderWandStyle?.(caps.style)),
                message: `Checagem Elder Wand: style='${caps.style || '-'}' isElder=${Boolean(wandLookHelper?.isElderWandStyle?.(caps.style))} (1 peça, sem tint).`,
            };
        }
        if (action === 'transmog') {
            return {
                ok: true,
                action,
                available: caps.setTransmog,
                message: `Transmog disponível=${caps.setTransmog}. Lembrete v1.21.1: wand look fica oculto durante setTransmog e volta ao desativar.`,
            };
        }
        return { ok: false, code: 'unhandled' };
    }

    return Object.freeze({ WAND_SMOKE_ACTIONS, inspectWandApi, run });
}

module.exports = {
    WAND_SMOKE_ACTIONS,
    createSmokeWand1211Runner,
};

