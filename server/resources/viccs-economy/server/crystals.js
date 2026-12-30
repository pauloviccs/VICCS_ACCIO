// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Cristais Account-Wide Authoritative Ledger Service
// Arquivo: server/crystals.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');

const GALLEON_CONVERSION_PATTERN = /(galleon|galeao|galeoes|galeões|convert.*currency|troca.*moeda)/i;
const PROGRESSION_PURCHASE_PATTERN = /(?:^|[^a-z0-9])(xp|exp(?:eriencia|eriência)?|talent(?:_point|s|o|os)?|ponto[_\s-]*de[_\s-]*talento|skill[_\s-]*point|level(?:[_\s-]*(?:up|boost|skip))?|n[ií]vel|respec|redefinir[_\s-]*talento|progression[_\s-]*boost|progress[aã]o)(?:$|[^a-z0-9])/i;

function toPositiveCrystalInt(value) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Invariante inegociável: Cristais (moeda premium de conta) NUNCA podem ser convertidos em Galeões.
 */
function assertNoGalleonConversion(itemSku, reason = '') {
    const combined = `${String(itemSku || '')} ${String(reason || '')}`.trim();
    if (GALLEON_CONVERSION_PATTERN.test(combined)) {
        const error = new Error('Cristais não podem ser convertidos em Galeões do roleplay.');
        error.code = 'ERR_CRISTAL_NO_GALLEON_CONVERSION';
        throw error;
    }
}

/**
 * Invariante anti-Pay-to-Win inegociável:
 * Cristais NUNCA podem comprar XP, pontos de talento, talentos, níveis, respec ou boosts de progressão.
 */
function assertNoProgressionPurchase(context) {
    const parts = [];
    if (typeof context === 'string') {
        parts.push(context);
    } else if (context && typeof context === 'object') {
        const fields = [
            context.itemSku,
            context.sku,
            context.category,
            context.type,
            context.kind,
            context.action,
            context.reason,
            context.target,
        ];
        for (const f of fields) {
            if (f !== null && f !== undefined && String(f).trim()) parts.push(String(f));
        }
        if (context.metadata && typeof context.metadata === 'object') {
            for (const [k, v] of Object.entries(context.metadata)) {
                if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
                    parts.push(`${k}:${String(v)}`);
                }
            }
        }
    }
    const combined = parts.join(' ').trim();
    if (combined && PROGRESSION_PURCHASE_PATTERN.test(combined)) {
        const error = new Error('Cristais nunca podem comprar XP, pontos de talento, talentos, níveis, respec ou boosts de progressão.');
        error.code = 'ERR_CRISTAL_NO_PROGRESSION_PURCHASE';
        throw error;
    }
}

/**
 * Resolve o Discord ID exclusivamente a partir da sessão verificada pelo servidor.
 */
function resolveServerDiscordId(player, viccsCore) {
    if (!player) return null;
    try {
        const verified = viccsCore?.tickets?.getVerifiedIdentity?.(player);
        if (verified?.discordId) return String(verified.discordId).trim();
    } catch (_) {}
    if (player.discordId) return String(player.discordId).trim();
    if (player.account?.discordId) return String(player.account.discordId).trim();
    return null;
}

function buildSpendIdempotencyKey(discordId, itemSku, nonce) {
    const base = `${String(discordId || '').trim()}:${String(itemSku || 'spend').trim()}:${String(nonce || crypto.randomUUID())}`;
    return `srv_spend_${crypto.createHash('sha256').update(base, 'utf8').digest('hex').slice(0, 32)}`;
}

/**
 * Cria o serviço autoritativo de Cristais integrado às RPCs seguras do Supabase.
 */
function createCrystalsService(options = {}) {
    const supabaseUrl = String(options.supabaseUrl || '').replace(/\/+$/, '');
    const serviceKey = String(options.serviceKey || '');
    const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    const timeoutMs = Math.max(1500, Math.min(15000, Number(options.timeoutMs) || 6000));
    const logger = options.logger || null;
    const audit = options.audit || null;

    function isConfigured() {
        return Boolean(supabaseUrl && serviceKey && typeof fetchImpl === 'function');
    }

    async function callRpc(rpcName, payload) {
        if (!isConfigured()) {
            return {
                ok: false,
                code: 'crystals_service_unconfigured',
                reason: 'Bridge Supabase de Cristais não configurada neste servidor.',
            };
        }

        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            const response = await fetchImpl(`${supabaseUrl}/rest/v1/rpc/${rpcName}`, {
                method: 'POST',
                headers: {
                    apikey: serviceKey,
                    Authorization: `Bearer ${serviceKey}`,
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload || {}),
                ...(controller ? { signal: controller.signal } : {}),
            });

            if (!response.ok) {
                const detail = await response.text().catch(() => '');
                return {
                    ok: false,
                    code: `supabase_http_${response.status}`,
                    reason: detail || `Erro HTTP ${response.status} ao consultar Cristais.`,
                };
            }

            const data = await response.json();
            return { ok: true, data };
        } catch (error) {
            logger?.warn?.(`Falha RPC ${rpcName} em Cristais: ${error instanceof Error ? error.message : String(error)}`);
            return {
                ok: false,
                code: 'crystals_rpc_network_error',
                reason: error instanceof Error ? error.message : String(error),
            };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    return Object.freeze({
        isConfigured,
        async getWalletSummary(discordId, opts = {}) {
            const cleanId = String(discordId || '').trim();
            if (!cleanId) {
                return { ok: false, code: 'missing_discord_id', reason: 'discord_id obrigatório.' };
            }
            const limit = Math.max(1, Math.min(50, Math.floor(Number(opts.limit) || 15)));
            const res = await callRpc('get_crystal_wallet_summary', {
                p_discord_id: cleanId,
                p_ledger_limit: limit,
            });
            if (!res.ok) return res;
            return { ok: true, wallet: res.data };
        },

        async creditIdempotent(params = {}) {
            const discordId = String(params.discordId || '').trim();
            const amount = toPositiveCrystalInt(params.amount);
            const idempotencyKey = String(params.idempotencyKey || '').trim();
            if (!discordId || amount <= 0 || idempotencyKey.length < 6) {
                return { ok: false, code: 'invalid_crystal_credit_args', reason: 'Parâmetros de crédito inválidos.' };
            }

            const res = await callRpc('credit_crystals_idempotent', {
                p_discord_id: discordId,
                p_amount: amount,
                p_idempotency_key: idempotencyKey,
                p_entry_type: String(params.entryType || 'purchase'),
                p_payment_provider: params.paymentProvider ? String(params.paymentProvider) : null,
                p_package_id: params.packageId ? String(params.packageId) : null,
                p_reference_id: params.referenceId ? String(params.referenceId) : null,
                p_reason: String(params.reason || 'Crédito de Cristais'),
                p_metadata: params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
            });
            if (!res.ok) return res;
            return res.data && typeof res.data === 'object' ? res.data : { ok: false, code: 'invalid_rpc_payload' };
        },

        async spendAuthoritative(params = {}) {
            const discordId = String(params.discordId || '').trim();
            const amount = toPositiveCrystalInt(params.amount);
            if (!discordId || amount <= 0) {
                return { ok: false, code: 'invalid_crystal_spend_args', reason: 'Conta Discord ou valor inválido.' };
            }

            try {
                assertNoGalleonConversion(params.itemSku, params.reason);
                assertNoProgressionPurchase({
                    itemSku: params.itemSku,
                    reason: params.reason,
                    category: params.category,
                    type: params.type,
                    metadata: params.metadata,
                });
            } catch (err) {
                return {
                    ok: false,
                    code: err.code || 'ERR_CRISTAL_NO_GALLEON_CONVERSION',
                    reason: err.message,
                };
            }

            const idempotencyKey = String(
                params.idempotencyKey || buildSpendIdempotencyKey(discordId, params.itemSku, params.nonce)
            ).trim();

            const res = await callRpc('spend_crystals_authoritative', {
                p_discord_id: discordId,
                p_amount: amount,
                p_idempotency_key: idempotencyKey,
                p_character_id: params.characterId ? Number(params.characterId) : null,
                p_item_sku: params.itemSku ? String(params.itemSku) : null,
                p_reason: String(params.reason || 'Consumo autoritativo no servidor'),
                p_metadata: params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
            });
            if (!res.ok) return res;

            const result = res.data && typeof res.data === 'object' ? res.data : { ok: false, code: 'invalid_rpc_payload' };
            if (result.ok && audit?.record) {
                void audit.record({
                    resource: 'viccs-economy',
                    action: 'crystals.spend_authoritative',
                    actorCharacterId: params.characterId ? Number(params.characterId) : null,
                    actorName: discordId,
                    reason: String(params.reason || params.itemSku || 'Spend de Cristais'),
                    after: {
                        spent: amount,
                        balance: result.balance,
                        itemSku: params.itemSku || null,
                        idempotent: Boolean(result.idempotent),
                    },
                }).catch(() => {});
            }
            return result;
        },
    });
}

module.exports = {
    toPositiveCrystalInt,
    assertNoGalleonConversion,
    assertNoProgressionPurchase,
    resolveServerDiscordId,
    buildSpendIdempotencyKey,
    createCrystalsService,
};
