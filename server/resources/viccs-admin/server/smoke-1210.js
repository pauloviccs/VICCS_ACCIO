// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Staff Smoke Test Suite for ArcaneMP v1.21.0
// Arquivo: server/resources/viccs-admin/server/smoke-1210.js
// Comando: /test1210 <status|squid|broom|frames|region|nightwear|blink|eyes>
// Estritamente staff-only; seguro (no-op limpo se API ausente).
// ═══════════════════════════════════════════════════════════════

'use strict';

const SMOKE_ACTIONS = Object.freeze([
    'status',
    'squid',
    'broom',
    'frames',
    'region',
    'nightwear',
    'blink',
    'eyes',
]);

function createSmoke1210Runner({
    worldApi = (typeof World !== 'undefined' ? World : null),
    broomApi = (typeof Broom !== 'undefined' ? Broom : null),
    framesApi = (typeof Frames !== 'undefined' ? Frames : null),
    logger = console,
} = {}) {
    function inspectCapabilities() {
        return {
            worldStartEvent: Boolean(worldApi && typeof worldApi.startEvent === 'function'),
            broomSetDismountEnabled: Boolean(broomApi && typeof broomApi.setDismountEnabled === 'function'),
            framesGetStats: Boolean(framesApi && typeof framesApi.getStats === 'function'),
            version: '1.21.0',
        };
    }

    async function run(player, subcommand = 'status', arg = '') {
        const action = String(subcommand || 'status').trim().toLowerCase();
        const rawArg = String(arg || '').trim();
        const extra = rawArg.toLowerCase();
        if (!SMOKE_ACTIONS.includes(action)) {
            return {
                ok: false,
                code: 'invalid_action',
                message: `Ações válidas: ${SMOKE_ACTIONS.join(', ')}`,
            };
        }

        const caps = inspectCapabilities();

        if (action === 'status') {
            return {
                ok: true,
                action,
                capabilities: caps,
                message: `v1.21.0 caps: World.startEvent=${caps.worldStartEvent}, Broom.setDismountEnabled=${caps.broomSetDismountEnabled}, Frames.getStats=${caps.framesGetStats}`,
            };
        }

        if (action === 'squid') {
            if (!caps.worldStartEvent) {
                return { ok: false, code: 'api_unavailable', message: 'World.startEvent indisponível neste runtime.' };
            }
            const eventName = rawArg || 'BlackLakeSquid';
            try {
                const res = await worldApi.startEvent(eventName, player?.position || undefined);
                logger?.info?.(`[smoke-1210] World.startEvent(${eventName}) acionado por #${player?.id || '?'}`);
                return { ok: true, action, eventName, result: res ?? true, message: `Evento '${eventName}' disparado para jogadores no alcance.` };
            } catch (err) {
                return { ok: false, code: 'start_event_failed', message: err?.message || String(err) };
            }
        }

        if (action === 'broom') {
            const enable = extra === 'on' || extra === 'true' || extra === '1';
            if (!caps.broomSetDismountEnabled && typeof player?.setBroomDismountEnabled !== 'function') {
                return { ok: false, code: 'api_unavailable', message: 'Broom.setDismountEnabled indisponível no servidor (testar via client).' };
            }
            try {
                if (typeof player?.setBroomDismountEnabled === 'function') {
                    player.setBroomDismountEnabled(enable);
                } else {
                    broomApi.setDismountEnabled(enable);
                }
                return { ok: true, action, enabled: enable, message: `Desmonte de vassoura definido para ${enable ? 'LIBERADO' : 'BLOQUEADO'}.` };
            } catch (err) {
                return { ok: false, code: 'broom_failed', message: err?.message || String(err) };
            }
        }

        if (action === 'frames') {
            if (!caps.framesGetStats) {
                return { ok: false, code: 'api_unavailable', message: 'Frames.getStats roda no client V8 (emitir ao cliente para leitura).' };
            }
            const stats = await framesApi.getStats(player);
            return { ok: true, action, stats, message: `Frames.getStats: ${JSON.stringify(stats)}` };
        }

        // Emite diagnóstico ao client para APIs client-side (nightwear, blink, eyes, region)
        try {
            player?.emit?.('viccs:admin:smoke1210', JSON.stringify({ action, extra }));
        } catch (_) { }
        return {
            ok: true,
            action,
            forwardedToClient: true,
            message: `Teste v1.21.0 '${action}' enviado ao cliente (verifique log/tela; lembrete: não há corpo sob nightwear).`,
        };
    }

    return Object.freeze({
        SMOKE_ACTIONS,
        inspectCapabilities,
        run,
    });
}

module.exports = {
    SMOKE_ACTIONS,
    createSmoke1210Runner,
};
