// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Atomic Dialogue Rewards Engine
// Arquivo: server/rewards.js
// Descrição: Entrega atômica de recompensas (itens, galeões,
//            feitiços, pontos de casa, flags e notificações) com
//            limites por config e compensação em caso de falha.
// ═══════════════════════════════════════════════════════════════

'use strict';

function patchInventoryGive(player, itemId, count) {
    return new Promise((resolve) => {
        if (!player?.inventory || typeof player.inventory.patch !== 'function') {
            resolve({ ok: false, reason: 'Inventário nativo indisponível.' });
            return;
        }
        try {
            player.inventory.patch([{ op: 'give', itemId, count }], {}, (err) => {
                if (err) {
                    resolve({ ok: false, reason: err.message || 'Falha ao entregar item.' });
                } else {
                    resolve({ ok: true });
                }
            });
        } catch (err) {
            resolve({ ok: false, reason: err instanceof Error ? err.message : String(err) });
        }
    });
}

function patchInventoryRemove(player, itemId, count) {
    return new Promise((resolve) => {
        if (!player?.inventory || typeof player.inventory.patch !== 'function') {
            resolve(false);
            return;
        }
        try {
            player.inventory.patch([{ op: 'remove', itemId, count }], {}, (err) => resolve(!err));
        } catch (_) {
            resolve(false);
        }
    });
}

async function giveItemViaApis(inventoryApi, player, itemId, count) {
    if (inventoryApi?.inventory?.add) {
        try {
            const added = await inventoryApi.inventory.add(player, itemId, count);
            if (added && (added.ok === true || Number(added.added) > 0 || added.item)) {
                return { ok: true, via: 'hmp-inventory' };
            }
            if (added && added.reason) {
                return { ok: false, reason: added.reason };
            }
        } catch (err) {
            // Fall through to native inventory if item isn't in hmp-inventory registry
            const msg = err instanceof Error ? err.message : String(err);
            if (!/unknown item|not registered/i.test(msg)) {
                return { ok: false, reason: msg || 'Falha ao entregar item.' };
            }
        }
    }
    return patchInventoryGive(player, itemId, count);
}

async function removeItemViaApis(inventoryApi, player, itemId, count) {
    if (inventoryApi?.inventory?.remove) {
        try {
            const removed = await inventoryApi.inventory.remove(player, itemId, count);
            if (removed && (removed.ok === true || Number(removed.removed) > 0)) return true;
        } catch (_) { }
    }
    return patchInventoryRemove(player, itemId, count);
}

function createRewardService({
    config,
    economyApi,
    bankingApi,
    spellsApi,
    housesApi,
    coreApi,
    inventoryApi = null,
    getInventoryApi = null,
    viccsUiApi,
    viccsCore,
    logger,
}) {
    const resolveInv = () => (typeof getInventoryApi === 'function' ? getInventoryApi() : inventoryApi);
    function resolveXpPolicy() {
        const xpCfg = typeof viccsCore?.xp?.getConfig === 'function' ? viccsCore.xp.getConfig() : null;
        const defaultAmount = Math.max(1, Math.trunc(Number(xpCfg?.sources?.quest_completed?.defaultAmount) || config?.rewards?.defaultQuestXp || 80));
        const maxQuestXp = Math.max(10, Math.trunc(Number(xpCfg?.limits?.maxQuestXp) || config?.rewards?.maxQuestXp || 500));
        const maxStepXp = Math.max(5, Math.trunc(Number(xpCfg?.limits?.maxStepXp) || config?.rewards?.maxStepXp || 200));
        return { defaultAmount, maxQuestXp, maxStepXp };
    }

    function validateAgainstLimits(rewards = []) {
        const cfg = config?.rewards || {};
        const maxGalleons = Math.max(1, Number(cfg.maxGalleonsPerOption) || 50);
        const maxItems = Math.max(1, Number(cfg.maxItemsPerOption) || 5);
        const maxPoints = Math.max(1, Number(cfg.maxHousePointsPerOption) || 10);
        const xpPolicy = resolveXpPolicy();
        const allowedItems = Array.isArray(cfg.allowedItemIds) && cfg.allowedItemIds.length > 0
            ? new Set(cfg.allowedItemIds.map((x) => String(x)))
            : null;

        for (const r of rewards) {
            if (!r || typeof r !== 'object') return { ok: false, reason: 'Recompensa inválida.' };
            if (r.type === 'xp') {
                const scope = String(r.scope || 'step').toLowerCase() === 'quest' ? 'quest' : 'step';
                const cap = scope === 'quest' ? xpPolicy.maxQuestXp : xpPolicy.maxStepXp;
                const amt = (r.amount === undefined || r.amount === null || r.amount === '')
                    ? xpPolicy.defaultAmount
                    : Math.trunc(Number(r.amount) || 0);
                if (amt <= 0 || amt > cap) {
                    return { ok: false, reason: `XP fora do limite permitido (1-${cap}).` };
                }
            }
            if (r.type === 'galleons') {
                const amt = Math.trunc(Number(r.amount) || 0);
                if (amt <= 0 || amt > maxGalleons) {
                    return { ok: false, reason: `Galeões fora do limite permitido (1-${maxGalleons}).` };
                }
            }
            if (r.type === 'item') {
                const cnt = Math.trunc(Number(r.count) || 0);
                if (!r.itemId || cnt <= 0 || cnt > maxItems) {
                    return { ok: false, reason: `Quantidade de item fora do limite (1-${maxItems}).` };
                }
                if (allowedItems && !allowedItems.has(String(r.itemId))) {
                    return { ok: false, reason: `Item '${r.itemId}' não permitido nas recompensas de diálogo.` };
                }
            }
            if (r.type === 'housePoints') {
                const amt = Math.trunc(Number(r.amount) || 0);
                if (amt <= 0 || amt > maxPoints) {
                    return { ok: false, reason: `Pontos de casa fora do limite (1-${maxPoints}).` };
                }
            }
        }
        return { ok: true };
    }

    async function grantAll(player, characterId, rewards = [], meta = {}) {
        if (!Array.isArray(rewards) || rewards.length === 0) {
            return { ok: true, granted: [] };
        }
        const check = validateAgainstLimits(rewards);
        if (!check.ok) return check;

        const applied = [];
        const rollback = async () => {
            for (const step of [...applied].reverse()) {
                try {
                    if (step.type === 'item') {
                        await removeItemViaApis(resolveInv(), player, step.itemId, step.count);
                    } else if (step.type === 'flag' && coreApi?.metadata?.deleteCharacter) {
                        await coreApi.metadata.deleteCharacter(characterId, `viccs:dlg_flag:${step.flagKey}`);
                    } else if (step.type === 'housePoints' && housesApi?.points?.deduct) {
                        await housesApi.points.deduct(step.house, step.amount, {
                            reference: `${step.ref}:rollback`,
                            resource: 'viccs-builder',
                            actor: player,
                            reason: 'Reversão automática de recompensa',
                        });
                    }
                } catch (_) { }
            }
        };

        try {
            const refBase = `dlg:${characterId}:${meta.dialogueId || 'd'}:${meta.optionId || 'o'}:${Date.now()}`;

            for (let idx = 0; idx < rewards.length; idx++) {
                const r = rewards[idx];
                const ref = `${refBase}:${idx}`;

                if (r.type === 'item') {
                    const invApi = resolveInv();
                    const res = await giveItemViaApis(invApi, player, r.itemId, r.count);
                    if (!res.ok) {
                        await rollback();
                        return { ok: false, reason: res.reason };
                    }
                    const def = typeof invApi?.items?.get === 'function' ? invApi.items.get(r.itemId) : null;
                    applied.push({
                        type: 'item',
                        itemId: r.itemId,
                        count: r.count,
                        label: `${r.count}x ${def?.label || r.itemId}`,
                    });
                } else if (r.type === 'galleons') {
                    let ok = false;
                    let failReason = 'Serviço bancário/econômico indisponível.';
                    if (economyApi?.policy?.creditWithGuardrail) {
                        const res = await economyApi.policy.creditWithGuardrail(player, r.amount, {
                            resource: 'viccs-builder',
                            reference: ref,
                            memo: `Diálogo ${meta.dialogueId || ''} (${meta.npcName || 'NPC'})`,
                        });
                        ok = Boolean(res?.ok);
                        if (!ok && res?.reason) failReason = res.reason;
                    } else if (bankingApi?.accounts?.personal && bankingApi?.transactions?.credit) {
                        const acc = await bankingApi.accounts.personal(player, 'galleons');
                        await bankingApi.transactions.credit(acc, r.amount, {
                            resource: 'viccs-builder',
                            reference: ref,
                            memo: `Diálogo ${meta.dialogueId || ''}`,
                            actor: player,
                        });
                        ok = true;
                    }
                    if (!ok) {
                        await rollback();
                        return { ok: false, reason: failReason };
                    }
                    applied.push({ type: 'galleons', amount: r.amount, label: `+${r.amount} Galeões` });
                } else if (r.type === 'xp') {
                    if (!viccsCore?.xp?.grant) {
                        await rollback();
                        return { ok: false, reason: 'Sistema de XP indisponível.' };
                    }
                    const xpPolicy = resolveXpPolicy();
                    const scope = String(r.scope || 'step').toLowerCase() === 'quest' ? 'quest' : 'step';
                    const cap = scope === 'quest' ? xpPolicy.maxQuestXp : xpPolicy.maxStepXp;
                    const amt = (r.amount === undefined || r.amount === null || r.amount === '')
                        ? Math.min(cap, xpPolicy.defaultAmount)
                        : Math.trunc(Number(r.amount) || 0);
                    if (amt <= 0 || amt > cap) {
                        await rollback();
                        return { ok: false, reason: `XP fora do limite permitido (1-${cap}).` };
                    }
                    const stableRef = scope === 'quest'
                        ? `quest:${characterId}:${meta.questId || meta.dialogueId || 'd'}`
                        : `quest-step:${characterId}:${meta.dialogueId || 'd'}:${meta.optionId || 'o'}:${idx}`;
                    const xpRes = await viccsCore.xp.grant({
                        characterId,
                        player,
                        source: 'quest_completed',
                        amount: amt,
                        reference: stableRef,
                        reason: r.reason || (scope === 'quest'
                            ? `Conclusão da missão ${meta.dialogueId || meta.questId || ''}`.trim()
                            : `Etapa da missão ${meta.dialogueId || ''}/${meta.optionId || ''}`.trim()),
                        metadata: { dialogueId: meta.dialogueId || null, optionId: meta.optionId || null, scope },
                    });
                    if (!xpRes?.ok) {
                        await rollback();
                        return { ok: false, reason: xpRes?.message || 'Falha ao conceder XP.' };
                    }
                    if (!xpRes.duplicate) {
                        applied.push({ type: 'xp', amount: amt, scope, label: `+${amt} XP` });
                    }
                } else if (r.type === 'spell') {
                    if (!spellsApi?.spells?.learnSpell) {
                        await rollback();
                        return { ok: false, reason: 'Sistema de feitiços indisponível.' };
                    }
                    const res = await spellsApi.spells.learnSpell(player, r.spellId, 'dialogue');
                    if (!res?.ok) {
                        await rollback();
                        return { ok: false, reason: res?.reason || `Feitiço '${r.spellId}' não pôde ser ensinado.` };
                    }
                    applied.push({ type: 'spell', spellId: r.spellId, label: `Feitiço: ${r.spellId}` });
                } else if (r.type === 'housePoints') {
                    const house = r.house && r.house !== 'player'
                        ? r.house
                        : String(player?.house || '').toLowerCase();
                    if (!house || house === 'unaffiliated' || !housesApi?.points?.award) {
                        await rollback();
                        return { ok: false, reason: 'Personagem sem Casa definida para receber pontos.' };
                    }
                    await housesApi.points.award(house, r.amount, {
                        reference: ref,
                        resource: 'viccs-builder',
                        actor: player,
                        reason: `Diálogo com ${meta.npcName || 'NPC'}`,
                    });
                    applied.push({ type: 'housePoints', house, amount: r.amount, ref, label: `+${r.amount} pts (${house})` });
                } else if (r.type === 'flag') {
                    if (coreApi?.metadata?.setCharacter) {
                        await coreApi.metadata.setCharacter(characterId, `viccs:dlg_flag:${r.flagKey}`, String(r.flagValue || '1'));
                    }
                    applied.push({ type: 'flag', flagKey: r.flagKey, flagValue: r.flagValue });
                } else if (r.type === 'notify') {
                    if (viccsUiApi?.notify) {
                        viccsUiApi.notify(player, {
                            title: meta.npcName || 'Recompensa',
                            message: r.message,
                            tone: r.tone || 'success',
                        });
                    }
                    applied.push({ type: 'notify', message: r.message });
                }
            }

            const visibleLabels = applied.filter((a) => a.label).map((a) => a.label);
            if (visibleLabels.length > 0 && viccsUiApi?.notify) {
                viccsUiApi.notify(player, {
                    title: 'Recompensa Recebida',
                    message: visibleLabels.join(' · '),
                    tone: 'success',
                });
            }
            if (visibleLabels.length > 0 && viccsUiApi?.audioCue && config?.dialogue?.defaultAudioOnReward) {
                viccsUiApi.audioCue(player, String(config.dialogue.defaultAudioOnReward));
            }

            try {
                viccsCore?.audit?.record?.({
                    resource: 'viccs-builder',
                    action: 'reward.granted',
                    actorCharacterId: characterId,
                    actorName: player?.nickname || 'Jogador',
                    reason: `${meta.dialogueId}:${meta.optionId}`,
                    after: applied,
                });
            } catch (_) { }

            return { ok: true, granted: applied };
        } catch (err) {
            logger?.error?.(`[viccs-builder] Erro crítico em reward.grantAll: ${err instanceof Error ? err.message : String(err)}`);
            await rollback();
            return { ok: false, reason: 'Falha interna ao entregar recompensas.' };
        }
    }

    return {
        validateAgainstLimits,
        grantAll,
    };
}

module.exports = {
    createRewardService,
};

