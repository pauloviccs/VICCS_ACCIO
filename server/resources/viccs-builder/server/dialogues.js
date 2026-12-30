// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Server-Authoritative Dialogue Engine
// Arquivo: server/dialogues.js
// Descrição: Árvores de diálogo persistidas, sessão server-side,
//            validação de condições, claim único/cooldown e
//            orquestração de recompensas.
// ═══════════════════════════════════════════════════════════════

'use strict';

const { normalizeDialogueInput, resolveTemplateText, validateDialogueGraph, sanitizeAudioCue, sanitizeVfxPath, sanitizeAnimPath } = require('../shared/validation');

function createDialogueService({
    config,
    database,
    rewardService,
    coreApi,
    economyApi,
    spellsApi,
    inventoryApi = null,
    getInventoryApi = null,
    viccsUiApi,
    viccsCore,
    onNodeAnimation,
    onNodeVfx = null,
    onNodeFx = null,
    onOpenShop = null,
    onTriggerLocationBehavior = null,
    logger,
}) {
    const resolveInv = () => (typeof getInventoryApi === 'function' ? getInventoryApi() : inventoryApi);
    const dialogues = new Map(); // dialogueId -> normalized dialogue
    const sessions = new Map(); // playerId -> active session
    let janitorTimer = null;

    async function hydrateFromDb() {
        const rows = await database.listDialogues();
        dialogues.clear();
        for (const row of rows) {
            const norm = normalizeDialogueInput(row, { config });
            const cleanDlg = norm.ok ? { ...row, ...norm.value, dialogueId: row.dialogueId } : row;
            dialogues.set(cleanDlg.dialogueId, cleanDlg);
        }
        return rows.length;
    }

    async function saveDialogue(rawInput, actorName = 'Admin') {
        if (config?.featureToggles?.enableDialogues === false) {
            return { ok: false, error: 'Módulo de diálogos desativado.' };
        }
        const norm = normalizeDialogueInput(rawInput, { config, actorName });
        if (!norm.ok) return norm;
        const rec = norm.value;

        for (const [nodeId, node] of Object.entries(rec.nodes)) {
            for (const opt of node.options) {
                const check = rewardService.validateAgainstLimits(opt.rewards || []);
                if (!check.ok) {
                    return { ok: false, error: `Nó '${nodeId}' / opção '${opt.label}': ${check.reason}` };
                }
            }
        }

        const existing = dialogues.get(rec.dialogueId);
        if (existing) rec.rev = existing.rev + 1;

        dialogues.set(rec.dialogueId, rec);
        await database.upsertDialogue(rec);

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'dialogue.save',
                actorName,
                reason: rec.dialogueId,
                after: { dialogueId: rec.dialogueId, nodeCount: Object.keys(rec.nodes).length },
            });
        } catch (_) { }

        return { ok: true, dialogue: rec, warnings: norm.warnings || [] };
    }

    async function removeDialogue(dialogueId, actorName = 'Admin') {
        const id = String(dialogueId || '').trim();
        if (!dialogues.has(id)) return { ok: false, error: 'Diálogo não encontrado.' };
        dialogues.delete(id);
        await database.softDeleteDialogue(id, actorName);
        return { ok: true, dialogueId: id };
    }

    async function evaluateCondition(cond, { player, characterId, dialogueId, optionId, once, cooldownMs, testMode }) {
        const type = cond.type;
        let passed = true;
        let reason = 'Requisito não atendido.';

        if (type === 'notClaimed') {
            if (!testMode && characterId > 0) {
                const claim = await database.getClaim(characterId, dialogueId, optionId);
                if (claim) {
                    if (once && claim.claimCount > 0) {
                        passed = false;
                        reason = 'Já resgatado anteriormente.';
                    } else if (cooldownMs > 0 && Date.now() - claim.lastClaimedMs < cooldownMs) {
                        const remMin = Math.ceil((cooldownMs - (Date.now() - claim.lastClaimedMs)) / 60000);
                        passed = false;
                        reason = `Disponível novamente em ${remMin} min.`;
                    }
                }
            }
        } else if (type === 'house') {
            const h = String(player?.house || '').toLowerCase();
            passed = h === String(cond.value || '').toLowerCase();
            reason = `Exclusivo da casa ${cond.value}.`;
        } else if (type === 'group') {
            passed = Boolean(await coreApi?.groups?.has?.(player, cond.value, 1));
            reason = `Requer grupo ${cond.value}.`;
        } else if (type === 'hasItem') {
            const need = Math.max(1, Number(cond.amount) || 1);
            const invApi = resolveInv();
            if (typeof invApi?.inventory?.has === 'function') {
                try {
                    passed = Boolean(await invApi.inventory.has(player, cond.value, need));
                } catch (_) {
                    passed = Boolean(player?.inventory?.has?.(cond.value, need));
                }
            } else {
                passed = Boolean(player?.inventory?.has?.(cond.value, need));
            }
            const def = typeof invApi?.items?.get === 'function' ? invApi.items.get(cond.value) : null;
            reason = `Necessário ${need}x ${def?.label || cond.value}.`;
        } else if (type === 'hasSpell') {
            passed = Boolean(await spellsApi?.spells?.hasSpell?.(player, cond.value));
            reason = `Requer o feitiço ${cond.value}.`;
        } else if (type === 'minGalleons') {
            const summary = await economyApi?.policy?.getSummary?.(player);
            const bal = Number(summary?.balance ?? 0);
            const need = Math.max(0, Number(cond.amount) || 0);
            passed = bal >= need;
            reason = `Requer ao menos ${need} Galeões.`;
        } else if (type === 'flag') {
            const stored = await coreApi?.metadata?.getCharacter?.(characterId, `viccs:dlg_flag:${cond.value}`);
            passed = Boolean(stored !== null && stored !== undefined && stored !== '');
            reason = 'Requisito narrativo pendente.';
        } else if (type === 'era') {
            const curEra = String(viccsCore?.era?.getCurrentEra?.() || '');
            passed = curEra.toLowerCase() === String(cond.value || '').toLowerCase();
            reason = `Disponível apenas na era ${cond.value}.`;
        }

        if (cond.negate) passed = !passed;
        return { passed, reason };
    }

    async function evaluateOption(option, ctx) {
        const conds = Array.isArray(option.conditions) ? [...option.conditions] : [];
        if ((option.once || option.cooldownMs > 0) && !conds.some((c) => c.type === 'notClaimed')) {
            conds.unshift({ type: 'notClaimed', value: '', amount: 0, negate: false });
        }
        for (const c of conds) {
            const res = await evaluateCondition(c, { ...ctx, optionId: option.id, once: option.once, cooldownMs: option.cooldownMs });
            if (!res.passed) {
                return { enabled: false, lockReason: res.reason };
            }
        }
        return { enabled: true, lockReason: '' };
    }

    async function buildClientNodePayload(session) {
        const dlg = dialogues.get(session.dialogueId);
        const node = dlg?.nodes?.[session.nodeId];
        if (!dlg || !node) return null;

        const vars = {
            playerName: session.playerName,
            playerHouse: session.playerHouse,
            npcName: session.npcName,
        };

        const hideLocked = Boolean(config?.dialogue?.hideWhenLocked);
        const options = [];
        for (const opt of node.options || []) {
            const verdict = await evaluateOption(opt, {
                player: session.player,
                characterId: session.characterId,
                dialogueId: session.dialogueId,
                testMode: session.testMode,
            });
            if (hideLocked && !verdict.enabled) continue;
            options.push({
                id: opt.id,
                label: resolveTemplateText(opt.label, vars),
                enabled: verdict.enabled,
                lockReason: verdict.lockReason,
                hasRewards: Array.isArray(opt.rewards) && opt.rewards.length > 0,
                rewardXp: (Array.isArray(opt.rewards) ? opt.rewards : [])
                    .filter((r) => r && r.type === 'xp')
                    .reduce((acc, r) => acc + Math.max(0, Math.trunc(Number(r.amount) || 80)), 0),
                openShop: Boolean(opt.openShop),
                locationBehaviorId: opt.locationBehaviorId ? String(opt.locationBehaviorId) : null,
                end: Boolean(opt.end),
            });
        }

        if (node.anim && String(node.anim).trim().toLowerCase() !== 'none' && typeof onNodeAnimation === 'function') {
            onNodeAnimation(session.npcId, sanitizeAnimPath(node.anim, 160) || node.anim);
        } else if (session.isOpening && session.npcId && typeof onNodeAnimation === 'function') {
            const openAnim = String(session.interactAnim || 'none').trim();
            if (openAnim && openAnim.toLowerCase() !== 'none') {
                onNodeAnimation(session.npcId, openAnim);
            }
        }
        const fxSender = typeof onNodeFx === 'function' ? onNodeFx : onNodeVfx;
        const effectiveCue = sanitizeAudioCue(node.audioCue || (session.isOpening ? session.openCue : null) || null);
        const effectiveVfx = node.vfx
            ? sanitizeVfxPath(node.vfx)
            : (session.isOpening && session.openVfx ? sanitizeVfxPath(session.openVfx) : null);
        if ((effectiveCue || effectiveVfx) && typeof fxSender === 'function') {
            fxSender(session.player, session.npcId, {
                cue: effectiveCue ? String(effectiveCue) : null,
                vfx: effectiveVfx ? String(effectiveVfx) : null,
                position: session.npcPosition || session.player?.position || null,
                positional: Boolean(session.npcPosition),
            });
        } else if (effectiveCue && viccsUiApi?.audioCue) {
            viccsUiApi.audioCue(session.player, String(effectiveCue));
        }

        return {
            dialogueId: dlg.dialogueId,
            npcId: session.npcId,
            npcName: session.npcName,
            npcTitle: session.npcTitle,
            npcPosition: session.npcPosition,
            speaker: resolveTemplateText(node.speaker, vars),
            text: resolveTemplateText(node.text, vars),
            testMode: session.testMode,
            options,
        };
    }

    async function openDialogue(player, npc, options = {}) {
        if (!player || player.connected === false) return { ok: false, error: 'Jogador desconectado.' };
        if (sessions.has(player.id) && !options.testMode) {
            return { ok: false, error: 'Já existe um diálogo ativo.' };
        }

        const dialogueId = String(options.dialogueId || npc?.links?.dialogueId || '').trim();
        const dlg = dialogues.get(dialogueId);
        if (!dlg) {
            return { ok: false, error: 'Este NPC não possui um diálogo configurado.' };
        }

        const char = coreApi?.characters?.active?.(player);
        const characterId = Number(char?.id || 0);
        if (!characterId && !options.testMode) {
            return { ok: false, error: 'Selecione um personagem primeiro.' };
        }

        const session = {
            playerId: player.id,
            player,
            characterId,
            playerName: String(char?.name || player.nickname || 'Bruxo(a)'),
            playerHouse: String(player.house || 'Sem Casa'),
            npcId: npc?.npcId || 'preview',
            npcName: npc?.name || dlg.label,
            npcTitle: npc?.title || '',
            npcPosition: npc?.position || null,
            openCue: sanitizeAudioCue(npc?.audio?.onOpenCue || config?.dialogue?.defaultAudioOnOpen || null),
            closeCue: sanitizeAudioCue(npc?.audio?.onCloseCue || null),
            openVfx: npc?.vfx?.onOpenVfx ? sanitizeVfxPath(npc.vfx.onOpenVfx) : null,
            interactAnim: String(npc?.interaction?.interactAnim || 'none').trim() || 'none',
            isOpening: true,
            dialogueId: dlg.dialogueId,
            nodeId: dlg.start,
            testMode: Boolean(options.testMode),
            startedAt: Date.now(),
            lastActivityAt: Date.now(),
        };

        sessions.set(player.id, session);
        const payload = await buildClientNodePayload(session);
        session.isOpening = false;
        if (!payload) {
            sessions.delete(player.id);
            return { ok: false, error: 'Nó inicial do diálogo inválido.' };
        }

        // If node already carried both SFX & VFX cleanly via buildClientNodePayload, play npc openCue slightly staggered only if distinct
        const openingNodeCue = dlg.nodes?.[dlg.start]?.audioCue;
        if (openingNodeCue && npc?.audio?.onOpenCue && String(openingNodeCue) !== String(npc.audio.onOpenCue)) {
            const fxSender = typeof onNodeFx === 'function' ? onNodeFx : onNodeVfx;
            if (typeof fxSender === 'function') {
                setTimeout(() => {
                    if (player.connected !== false && sessions.has(player.id)) {
                        fxSender(player, session.npcId, {
                            cue: String(npc.audio.onOpenCue),
                            position: session.npcPosition || player.position || null,
                            positional: Boolean(session.npcPosition),
                        });
                    }
                }, 260);
            }
        }

        player.emit('viccs:builder:dialogue:node', JSON.stringify(payload));
        return { ok: true, payload };
    }

    async function chooseOption(player, optionId) {
        const session = player ? sessions.get(player.id) : null;
        if (!session) return { ok: false, error: 'Nenhum diálogo ativo.' };

        const dlg = dialogues.get(session.dialogueId);
        const currentNode = dlg?.nodes?.[session.nodeId];
        if (!dlg || !currentNode) {
            closeSession(player, 'invalid_state');
            return { ok: false, error: 'Estado de diálogo inválido.' };
        }

        if (!session.testMode && session.npcPosition && player.position) {
            const maxDist = Math.max(250, Number(config?.dialogue?.maxPlayerDistanceCm) || 600);
            const dist = Math.hypot(
                Number(player.position.x) - Number(session.npcPosition.x),
                Number(player.position.y) - Number(session.npcPosition.y),
                Number(player.position.z) - Number(session.npcPosition.z),
            );
            if (dist > maxDist) {
                closeSession(player, 'too_far');
                return { ok: false, error: 'Você se afastou demais do NPC.' };
            }
        }

        const opt = (currentNode.options || []).find((o) => o.id === String(optionId || ''));
        if (!opt) {
            return { ok: false, error: 'Opção não pertence ao nó atual.' };
        }

        const verdict = await evaluateOption(opt, {
            player,
            characterId: session.characterId,
            dialogueId: session.dialogueId,
            testMode: session.testMode,
        });
        if (!verdict.enabled) {
            return { ok: false, error: verdict.lockReason || 'Opção indisponível.' };
        }

        if (!session.testMode && Array.isArray(opt.rewards) && opt.rewards.length > 0) {
            const grantRes = await rewardService.grantAll(player, session.characterId, opt.rewards, {
                dialogueId: session.dialogueId,
                optionId: opt.id,
                npcName: session.npcName,
            });
            if (!grantRes.ok) {
                if (viccsUiApi?.notify) {
                    viccsUiApi.notify(player, {
                        title: session.npcName,
                        message: grantRes.reason || 'Não foi possível entregar a recompensa.',
                        tone: 'warning',
                    });
                }
                return { ok: false, error: grantRes.reason };
            }
        } else if (session.testMode && Array.isArray(opt.rewards) && opt.rewards.length > 0 && viccsUiApi?.notify) {
            viccsUiApi.notify(player, {
                title: 'Modo Teste',
                message: `Simulação: ${opt.rewards.length} recompensa(s) validada(s) sem alterações reais.`,
                tone: 'info',
            });
        }

        if (!session.testMode && (opt.once || opt.cooldownMs > 0 || opt.rewards?.length > 0) && session.characterId > 0) {
            await database.recordClaim(session.characterId, session.dialogueId, opt.id);
        }

        if (opt.openShop && typeof onOpenShop === 'function') {
            closeSession(player, 'open_shop');
            await onOpenShop(player, session.npcId, opt.shopId || null, { testMode: session.testMode });
            return { ok: true, ended: true, openedShop: true };
        }

        if (opt.locationBehaviorId && typeof onTriggerLocationBehavior === 'function') {
            closeSession(player, 'location_interaction');
            await onTriggerLocationBehavior(player, session.npcId, opt.locationBehaviorId, {
                testMode: session.testMode,
                npcPosition: session.npcPosition || null,
            });
            return { ok: true, ended: true, triggeredLocationBehavior: opt.locationBehaviorId };
        }

        if (opt.end || !opt.next || !dlg.nodes[opt.next]) {
            closeSession(player, 'completed');
            return { ok: true, ended: true };
        }

        session.nodeId = opt.next;
        session.lastActivityAt = Date.now();
        const nextPayload = await buildClientNodePayload(session);
        player.emit('viccs:builder:dialogue:node', JSON.stringify(nextPayload));
        return { ok: true, payload: nextPayload };
    }

    function closeSession(player, reason = 'closed') {
        if (!player) return false;
        const sess = sessions.get(player.id);
        const had = sessions.delete(player.id);
        if (had && player.connected !== false) {
            player.emit('viccs:builder:dialogue:close', JSON.stringify({ reason }));
            if (sess?.closeCue && (reason === 'completed' || reason === 'player_closed' || reason === 'closed')) {
                const fxSender = typeof onNodeFx === 'function' ? onNodeFx : onNodeVfx;
                if (typeof fxSender === 'function') {
                    try {
                        fxSender(player, sess.npcId, {
                            cue: sess.closeCue,
                            position: sess.npcPosition || player.position || null,
                            positional: Boolean(sess.npcPosition),
                        });
                    } catch (_) { }
                }
            }
        }
        return had;
    }

    function runSessionJanitor() {
        const timeoutMs = Math.max(15000, Number(config?.dialogue?.sessionTimeoutMs) || 120000);
        const now = Date.now();
        for (const sess of [...sessions.values()]) {
            if (!sess.player || sess.player.connected === false || now - sess.lastActivityAt > timeoutMs) {
                closeSession(sess.player, 'timeout');
            }
        }
    }

    function startJanitor() {
        if (janitorTimer) return;
        janitorTimer = setInterval(runSessionJanitor, 5000);
    }

    function stopJanitor() {
        if (janitorTimer) {
            clearInterval(janitorTimer);
            janitorTimer = null;
        }
        for (const sess of [...sessions.values()]) {
            closeSession(sess.player, 'resource_stop');
        }
    }

    return {
        hydrateFromDb,
        saveDialogue,
        removeDialogue,
        getDialogue: (id) => dialogues.get(String(id || '')) || null,
        listDialogues: () => [...dialogues.values()],
        validateGraph: validateDialogueGraph,
        openDialogue,
        chooseOption,
        closeSession,
        hasActiveSession: (playerId) => sessions.has(playerId),
        startJanitor,
        stopJanitor,
        stats: () => ({
            totalDialogues: dialogues.size,
            activeSessions: sessions.size,
        }),
    };
}

module.exports = {
    createDialogueService,
};

