// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Network Events & Rate Limiting
// Arquivo: server/events.js
// Descrição: Handlers Events.onClient validados com rateLimit,
//            RBAC server-side e contratos de Studio/Diálogo.
// ═══════════════════════════════════════════════════════════════

'use strict';

function safeParse(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return {};
    try {
        return JSON.parse(raw);
    } catch (_) {
        return {};
    }
}

function createEventHandlers({
    events,
    hmp,
    config,
    checkAccess,
    propService,
    npcService,
    dialogueService,
    shopService = null,
    catalogService = null,
    spatialIndex,
    worldStreamer,
    database,
    colliderSync = null,
    listPlayers = null,
    viccsCore,
    viccsUiApi = null,
    emitWorldFx = null,
    logger,
}) {
    const rl = config?.rateLimits || {};
    const limitTransform = hmp.rateLimit.create({ limit: Math.max(4, Number(rl.transformPerSec) || 12), windowMs: 1000 });
    const limitPlace = hmp.rateLimit.create({ limit: Math.max(2, Number(rl.placePerSec) || 5), windowMs: 1000 });
    const limitChoose = hmp.rateLimit.create({ limit: Math.max(2, Number(rl.choosePerSec) || 4), windowMs: 1000 });
    const limitSave = hmp.rateLimit.create({ limit: Math.max(2, Number(rl.savePerSec) || 3), windowMs: 1000 });
    const limitQuery = hmp.rateLimit.create({ limit: Math.max(4, Number(rl.queryPerSec) || 10), windowMs: 1000 });

    const openStudios = new Set();
    const builderPlayers = new Map();
    const pinAuthorizedPlayers = new Map();
    const flyProtectedPlayers = new Set();

    function broadcastToBuilders(eventName, payloadObj, excludePlayerId = null) {
        const serialized = JSON.stringify(payloadObj || {});
        for (const [pid, bPlayer] of builderPlayers.entries()) {
            if (excludePlayerId !== null && pid === excludePlayerId) continue;
            if (!bPlayer || bPlayer.connected === false) {
                builderPlayers.delete(pid);
                openStudios.delete(pid);
                continue;
            }
            try {
                bPlayer.emit(eventName, serialized);
            } catch (_) { }
        }
    }

    function broadcastPublicNpcNametags(targetPlayer = null) {
        const list = npcService?.listPublicNametags ? npcService.listPublicNametags() : [];
        const payload = JSON.stringify({ npcs: list });
        if (targetPlayer && targetPlayer.connected !== false) {
            try { targetPlayer.emit('viccs:npcs:nametags:sync', payload); } catch (_) { }
            return;
        }
        const players = Array.isArray(listPlayers?.()) ? listPlayers() : [];
        for (const p of players) {
            if (!p || p.connected === false) continue;
            try { p.emit('viccs:npcs:nametags:sync', payload); } catch (_) { }
        }
        try { events?.emit?.('viccs:map:npcsUpdated', { total: list.length }); } catch (_) { }
    }

    function setServerFlyProtection(player, enabled, options = {}) {
        if (!player || player.id === undefined) return;
        const next = Boolean(enabled);
        if (next) flyProtectedPlayers.add(player.id);
        else flyProtectedPlayers.delete(player.id);
        try { colliderSync?.setPlayerNoclipPass?.(player, next); } catch (_) { }

        if (viccsCore?.noclip?.enter && viccsCore?.noclip?.exit) {
            try {
                if (next) {
                    viccsCore.noclip.enter(player, 'viccs-builder', { hideFromPlayers: true, hideLocal: true });
                } else {
                    viccsCore.noclip.exit(player, 'viccs-builder', { immediate: Boolean(options.immediate) });
                }
                return;
            } catch (_) { }
        }
        try {
            if (typeof player.setInvulnerable === 'function') player.setInvulnerable(next);
            if (typeof player.setVisible === 'function') {
                if (next) player.setVisible(false);
                else {
                    try { player.setVisible(null); } catch (_) { player.setVisible(true); }
                }
            }
        } catch (_) { }
    }

    function grantAuthorizedSession(player, meta = {}) {
        if (!player || player.connected === false) return false;
        pinAuthorizedPlayers.set(player.id, {
            grantedAt: Date.now(),
            grantedBy: String(meta.grantedBy || 'pin'),
            roleKey: String(meta.roleKey || 'staff'),
        });
        return true;
    }

    function revokeAuthorizedSession(playerId) {
        pinAuthorizedPlayers.delete(playerId);
    }

    async function checkEffectiveAccess(player) {
        if (!player || player.connected === false) {
            return { allowed: false, roleKey: 'guest', isBootstrapped: false };
        }
        if (pinAuthorizedPlayers.has(player.id)) {
            const grant = pinAuthorizedPlayers.get(player.id);
            return { allowed: true, roleKey: grant.roleKey || 'staff', pinAuthorized: true };
        }
        return checkAccess(player);
    }

    function getActorName(player) {
        return String(player?.nickname || `Staff#${player?.id || '?'}`);
    }

    function getPlayerScope(player) {
        let map = 'Overland';
        let areaId = null;
        try {
            const loc = typeof player.location === 'function' ? player.location() : null;
            if (loc?.areaId) {
                map = String(loc.areaId);
                areaId = String(loc.areaId);
            }
        } catch (_) { }
        return {
            position: player?.position ? {
                x: Number(player.position.x || 0),
                y: Number(player.position.y || 0),
                z: Number(player.position.z || 0),
            } : { x: 0, y: 0, z: 0 },
            map,
            areaId,
            virtualWorld: Math.max(0, Math.trunc(Number(player?.virtualWorld) || 0)),
        };
    }

    function sendFeedback(player, ok, message, extra = {}) {
        if (!player || player.connected === false) return;
        player.emit('viccs:builder:feedback', JSON.stringify({
            ok: Boolean(ok),
            message: String(message || ''),
            ...extra,
        }));
    }

    function buildStudioSnapshot(player) {
        const scope = getPlayerScope(player);
        const nearbyProps = propService.listNearbyProps(scope.position, scope.map, scope.virtualWorld, 25000, 120);
        const initialCatalog = propService.queryCatalog({ limit: 60 });
        const initialAnims = npcService.queryAnimations({ limit: 50 });
        const dialogues = dialogueService.listDialogues();
        const shops = shopService ? shopService.listShops() : [];
        const catalogs = catalogService ? catalogService.buildStudioCatalogs({ dialogues, shops }) : null;

        return {
            scope,
            config: {
                limits: config.limits,
                gizmo: config.gizmo,
                npc: config.npc,
                dialogue: config.dialogue,
                shop: config.shop,
                rewards: config.rewards,
                flyMode: config.flyMode,
            },
            presets: {
                ...npcService.getPresets(),
                categories: initialCatalog.categories,
            },
            catalog: initialCatalog,
            catalogs,
            animations: initialAnims,
            props: nearbyProps,
            levelOverrides: propService.listLevelOverrides?.() || [],
            npcs: npcService.listAllNpcs(),
            dialogues,
            shops,
            stats: {
                ...propService.stats(),
                ...npcService.stats(),
                ...dialogueService.stats(),
                ...(shopService ? shopService.stats() : {}),
                ...spatialIndex.stats(),
                ...worldStreamer.stats(),
            },
        };
    }

    async function openStudio(player) {
        const access = await checkEffectiveAccess(player);
        if (!access.allowed) {
            sendFeedback(player, false, 'Sem permissão para abrir o Build Mode.');
            return false;
        }
        openStudios.add(player.id);
        builderPlayers.set(player.id, player);
        player.emit('viccs:builder:studio:open', JSON.stringify(buildStudioSnapshot(player)));
        return true;
    }

    async function guarded(player, limiter, fn) {
        try {
            if (!player || player.connected === false) return;
            if (limiter && !limiter.allow(player.id)) {
                sendFeedback(player, false, 'Muitas requisições; aguarde um instante.');
                return;
            }
            const access = await checkEffectiveAccess(player);
            if (!access.allowed) {
                if (openStudios.delete(player.id)) {
                    player.emit('viccs:builder:studio:forceClose', JSON.stringify({ reason: 'access_revoked' }));
                }
                sendFeedback(player, false, 'Acesso administrativo revogado.');
                return;
            }
            await fn(getActorName(player), access);
        } catch (err) {
            logger?.error?.(`[viccs-builder] Erro em handler: ${err instanceof Error ? err.message : String(err)}`);
            sendFeedback(player, false, 'Erro interno ao processar operação.');
        }
    }

    function register() {
        events.onClient('viccs:builder:studio:openRequest', (player) => guarded(player, limitSave, async () => {
            await openStudio(player);
        }));

        events.onClient('viccs:npcs:nametags:request', (player) => {
            if (!player || player.connected === false) return;
            broadcastPublicNpcNametags(player);
        });

        events.onClient('viccs:builder:studio:close', (player) => {
            openStudios.delete(player.id);
            builderPlayers.delete(player.id);
            revokeAuthorizedSession(player.id);
            propService.unlockPlayerLocks(player.id);
            setServerFlyProtection(player, false, { immediate: false });
        });

        events.onClient('viccs:builder:flyMode', (player, raw) => guarded(player, limitTransform, async () => {
            const p = safeParse(raw);
            setServerFlyProtection(player, Boolean(p.enabled), { immediate: Boolean(p.immediate) });
        }));

        events.onClient('viccs:builder:studio:refresh', (player) => guarded(player, limitQuery, async () => {
            player.emit('viccs:builder:studio:snapshot', JSON.stringify(buildStudioSnapshot(player)));
        }));

        events.onClient('viccs:builder:catalog:query', (player, raw) => guarded(player, limitQuery, async () => {
            const p = safeParse(raw);
            const res = propService.queryCatalog({
                query: p.query,
                category: p.category,
                offset: p.offset,
                limit: p.limit,
            });
            player.emit('viccs:builder:catalog:result', JSON.stringify(res));
        }));

        events.onClient('viccs:builder:anim:query', (player, raw) => guarded(player, limitQuery, async () => {
            const p = safeParse(raw);
            const res = npcService.queryAnimations({
                query: p.query,
                category: p.category,
                offset: p.offset,
                limit: p.limit,
            });
            player.emit('viccs:builder:anim:result', JSON.stringify(res));
        }));

        events.onClient('viccs:builder:items:query', (player, raw) => guarded(player, limitQuery, async () => {
            const p = safeParse(raw);
            const res = catalogService
                ? catalogService.queryItems({
                    query: p.query,
                    category: p.category,
                    offset: p.offset,
                    limit: p.limit || 120,
                })
                : { total: 0, filtered: 0, categories: [], items: [] };
            player.emit('viccs:builder:items:result', JSON.stringify(res));
        }));

        events.onClient('viccs:builder:fx:preview', (player, raw) => guarded(player, limitSave, async () => {
            const p = safeParse(raw);
            const npc = p.npcId ? npcService.getNpc(p.npcId) : null;
            let animApplied = false;
            if (p.anim && p.npcId) {
                animApplied = Boolean(npcService.triggerDialogueNodeAnimation(p.npcId, p.anim));
            }
            if (p.vfx || p.cue) {
                if (typeof emitWorldFx === 'function') {
                    emitWorldFx(player, p.npcId || null, {
                        cue: p.cue || null,
                        vfx: p.vfx || null,
                        position: npc?.position || player.position || null,
                        positional: Boolean(npc?.position),
                    });
                } else {
                    player.emit('viccs:builder:shop:fx', JSON.stringify({
                        cue: p.cue || null,
                        vfx: p.vfx || null,
                        position: npc?.position || player.position || null,
                        positional: Boolean(npc?.position),
                    }));
                }
            }
            const msg = p.anim && !animApplied && p.npcId
                ? 'SFX/VFX reproduzidos! (NPC precisa estar ativo e humano para animação).'
                : 'Prévia de áudio/VFX/animação executada!';
            sendFeedback(player, true, msg);
        }));

        events.onClient('viccs:builder:prop:place', (player, raw) => guarded(player, limitPlace, async (actorName) => {
            const p = safeParse(raw);
            const scope = getPlayerScope(player);
            const res = await propService.placeProp(player, {
                ...p,
                map: p.map || scope.map,
                areaId: p.areaId ?? scope.areaId,
                virtualWorld: p.virtualWorld ?? scope.virtualWorld,
            }, actorName);

            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao colocar prop.');
                return;
            }
            propService.lockProp(res.prop.propId, player, actorName);
            player.emit('viccs:builder:prop:placed', JSON.stringify({ prop: res.prop, spawned: res.spawned }));
            broadcastToBuilders('viccs:builder:world:syncProp', { prop: res.prop }, player.id);
            sendFeedback(player, true, `Prop '${res.prop.label}' colocado (${res.prop.propId}).`);
        }));

        events.onClient('viccs:builder:levelObject:claim', (player, raw) => guarded(player, limitPlace, async (actorName) => {
            const p = safeParse(raw);
            const scope = getPlayerScope(player);
            const res = await propService.claimLevelObject(player, {
                ...p,
                map: p.map || p.level || scope.map,
                areaId: p.areaId ?? scope.areaId,
                virtualWorld: p.virtualWorld ?? scope.virtualWorld,
            }, actorName);

            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Não foi possível selecionar este objeto do mundo.');
                return;
            }
            propService.lockProp(res.prop.propId, player, actorName);
            player.emit('viccs:builder:prop:placed', JSON.stringify({
                prop: res.prop,
                spawned: res.spawned,
                autoGizmo: true,
                override: res.override || null,
            }));
            broadcastToBuilders('viccs:builder:world:syncProp', { prop: res.prop, override: res.override || null }, player.id);
            sendFeedback(player, true, `Objeto do mundo '${res.prop.label}' convertido para edição em tempo real!`);
        }));

        events.onClient('viccs:builder:levelObject:hide', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await propService.hideLevelObject(player, p, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao ocultar objeto do mundo.');
                return;
            }
            broadcastToBuilders('viccs:builder:levelObject:hidden', { override: res.override });
            sendFeedback(player, true, `Objeto '${res.override.actorName}' ocultado para todos os jogadores.`);
        }));

        events.onClient('viccs:builder:levelObject:restore', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await propService.restoreLevelObject(player, p.overrideKey || p.levelObjectKey, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao restaurar objeto original.');
                return;
            }
            broadcastToBuilders('viccs:builder:levelObject:restored', { overrideKey: res.overrideKey, propId: res.propId });
            sendFeedback(player, true, `Objeto original '${res.overrideKey}' restaurado no mundo!`);
        }));

        events.onClient('viccs:builder:prop:transform', (player, raw) => guarded(player, limitTransform, async (actorName) => {
            const p = safeParse(raw);
            const res = propService.applyLiveTransform(player, p, actorName);
            if (!res.ok) return;
            player.emit('viccs:builder:prop:transformed', JSON.stringify({ prop: res.prop }));
            broadcastToBuilders('viccs:builder:world:syncProp', { prop: res.prop }, player.id);
        }));

        events.onClient('viccs:builder:prop:commit', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await propService.commitProp(player, p, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao salvar prop.');
                return;
            }
            player.emit('viccs:builder:prop:committed', JSON.stringify({ prop: res.prop }));
            broadcastToBuilders('viccs:builder:world:syncProp', { prop: res.prop }, player.id);
            sendFeedback(player, true, `Transformação salva (${res.prop.propId} · rev ${res.prop.rev}).`);
        }));

        events.onClient('viccs:builder:prop:remove', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await propService.removeProp(player, p.propId, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao remover prop.');
                return;
            }
            player.emit('viccs:builder:prop:removed', JSON.stringify({ propId: res.propId }));
            broadcastToBuilders('viccs:builder:prop:removed', { propId: res.propId }, player.id);
            sendFeedback(player, true, `Prop '${res.propId}' removido (Desfazer disponível).`);
        }));

        events.onClient('viccs:builder:prop:duplicate', (player, raw) => guarded(player, limitPlace, async (actorName) => {
            const p = safeParse(raw);
            const src = propService.getProp(p.propId);
            if (!src) {
                sendFeedback(player, false, 'Prop de origem não encontrado.');
                return;
            }
            const res = await propService.placeProp(player, {
                catalogId: src.catalogId,
                model: src.model,
                label: src.label,
                position: {
                    x: src.position.x + Number(p.offsetX ?? 80),
                    y: src.position.y + Number(p.offsetY ?? 0),
                    z: src.position.z + Number(p.offsetZ ?? 0),
                },
                rotation: { ...src.rotation },
                scale: { ...src.scale },
                map: src.map,
                areaId: src.areaId,
                virtualWorld: src.virtualWorld,
                collision: src.collision,
                bounds: src.bounds || null,
                groupId: src.groupId,
            }, actorName);

            if (!res.ok) {
                sendFeedback(player, false, res.error);
                return;
            }
            player.emit('viccs:builder:prop:placed', JSON.stringify({ prop: res.prop, spawned: res.spawned }));
            sendFeedback(player, true, `Duplicado para ${res.prop.propId}.`);
        }));

        events.onClient('viccs:builder:prop:undo', (player) => guarded(player, limitSave, async (actorName) => {
            const res = await propService.undo(player, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error);
                return;
            }
            player.emit('viccs:builder:studio:snapshot', JSON.stringify(buildStudioSnapshot(player)));
            sendFeedback(player, true, `Undo (${res.action}).`);
        }));

        events.onClient('viccs:builder:prop:redo', (player) => guarded(player, limitSave, async (actorName) => {
            const res = await propService.redo(player, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error);
                return;
            }
            player.emit('viccs:builder:studio:snapshot', JSON.stringify(buildStudioSnapshot(player)));
            sendFeedback(player, true, `Redo (${res.action}).`);
        }));

        events.onClient('viccs:builder:prop:probe', (player, raw) => guarded(player, limitSave, async () => {
            const p = safeParse(raw);
            const res = propService.probeModel(p.target, player.position);
            if (!res.ok) {
                sendFeedback(player, false, `Rejeitado: ${res.reason || res.model}`);
                return;
            }
            const msg = res.warning
                ? `Modelo validado (${res.model}) — aviso: ${res.warning}`
                : `Modelo validado: ${res.model}`;
            sendFeedback(player, true, msg);
        }));

        events.onClient('viccs:builder:npc:save', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const scope = getPlayerScope(player);
            const res = await npcService.saveNpc({
                ...p,
                map: p.map || scope.map,
                areaId: p.areaId ?? scope.areaId,
                virtualWorld: p.virtualWorld ?? scope.virtualWorld,
            }, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao salvar NPC.');
                return;
            }
            const serialized = npcService.getNpc(res.npc.npcId) || res.npc;
            player.emit('viccs:builder:npc:saved', JSON.stringify({
                npc: serialized,
                npcs: npcService.listAllNpcs(),
            }));
            broadcastToBuilders('viccs:builder:world:syncNpc', { npc: serialized }, player.id);
            sendFeedback(player, true, `NPC '${serialized.name}' salvo e ativo no mundo!`);
        }));

        events.onClient('viccs:builder:npc:transform', (player, raw) => guarded(player, limitTransform, async (actorName) => {
            const p = safeParse(raw);
            const res = npcService.transformNpc?.(p, actorName);
            if (!res?.ok) return;
            player.emit('viccs:builder:npc:transformed', JSON.stringify({ npc: res.npc }));
            broadcastToBuilders('viccs:builder:world:syncNpc', { npc: res.npc }, player.id);
        }));

        events.onClient('viccs:builder:npc:commit', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await npcService.commitNpc?.(p, actorName);
            if (!res?.ok) {
                sendFeedback(player, false, res?.error || 'Falha ao salvar posição do NPC.');
                return;
            }
            player.emit('viccs:builder:npc:committed', JSON.stringify({ npc: res.npc }));
            broadcastToBuilders('viccs:builder:world:syncNpc', { npc: res.npc }, player.id);
            sendFeedback(player, true, `NPC '${res.npc.name}' posicionado (rev ${res.npc.rev}).`);
        }));

        events.onClient('viccs:builder:npc:remove', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await npcService.removeNpc(p.npcId, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao remover NPC.');
                return;
            }
            const payload = { npcId: res.npcId, npcs: npcService.listAllNpcs() };
            player.emit('viccs:builder:npc:removed', JSON.stringify(payload));
            broadcastToBuilders('viccs:builder:npc:removed', payload, player.id);
            sendFeedback(player, true, `NPC '${res.npcId}' removido.`);
        }));

        events.onClient('viccs:builder:npc:previewAnim', (player, raw) => guarded(player, limitSave, async () => {
            const p = safeParse(raw);
            const res = npcService.previewAnimation(p.npcId, p.clip, Boolean(p.loop));
            sendFeedback(player, res.ok, res.ok ? 'Animação aplicada no NPC!' : (res.error || 'Falha na prévia.'));
        }));

        events.onClient('viccs:builder:npc:captureLook', (player) => guarded(player, limitQuery, async () => {
            let look = null;
            try {
                if (typeof player.getLook === 'function') look = player.getLook();
            } catch (_) { }
            if (!look) {
                sendFeedback(player, false, 'Não foi possível capturar a aparência atual do personagem.');
                return;
            }
            player.emit('viccs:builder:npc:lookCaptured', JSON.stringify({ look }));
            sendFeedback(player, true, 'Aparência (Look JSON) copiada do seu personagem!');
        }));

        events.onClient('viccs:builder:dialogue:save', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await dialogueService.saveDialogue(p, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao validar diálogo.');
                return;
            }
            player.emit('viccs:builder:dialogue:saved', JSON.stringify({
                dialogue: res.dialogue,
                dialogues: dialogueService.listDialogues(),
                warnings: res.warnings || [],
            }));
            const warnText = res.warnings?.length ? ` (${res.warnings[0]})` : '';
            sendFeedback(player, true, `Diálogo '${res.dialogue.label}' salvo!${warnText}`);
        }));

        events.onClient('viccs:builder:dialogue:remove', (player, raw) => guarded(player, limitSave, async (actorName) => {
            const p = safeParse(raw);
            const res = await dialogueService.removeDialogue(p.dialogueId, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error);
                return;
            }
            player.emit('viccs:builder:dialogue:removed', JSON.stringify({
                dialogueId: res.dialogueId,
                dialogues: dialogueService.listDialogues(),
            }));
            sendFeedback(player, true, `Diálogo '${res.dialogueId}' removido.`);
        }));

        events.onClient('viccs:builder:dialogue:test', (player, raw) => guarded(player, limitSave, async () => {
            const p = safeParse(raw);
            const npc = p.npcId ? npcService.getNpc(p.npcId) : null;
            const res = await dialogueService.openDialogue(player, npc || {
                npcId: 'preview',
                name: p.speakerName || 'NPC de Teste',
                title: 'Pré-visualização',
                position: player.position,
            }, {
                dialogueId: p.dialogueId,
                testMode: true,
            });
            if (!res.ok) sendFeedback(player, false, res.error || 'Falha ao iniciar teste.');
        }));

        events.onClient('viccs:builder:export', (player) => guarded(player, limitSave, async () => {
            const path = require('path');
            const outPath = path.resolve(process.cwd(), 'data', 'viccs-builder-export.json');
            const props = propService.listAllProps();
            const npcs = npcService.listAllNpcs();
            const dialogues = dialogueService.listDialogues();
            const shops = shopService ? shopService.listShops() : [];
            database.exportSnapshotAtomic(outPath, {
                exportedAt: new Date().toISOString(),
                props,
                npcs,
                dialogues,
                shops,
            });
            sendFeedback(player, true, `Backup salvo em server/data/viccs-builder-export.json (${props.length} props, ${npcs.length} NPCs, ${dialogues.length} diálogos, ${shops.length} lojas).`);
        }));

        events.onClient('viccs:builder:shop:save', (player, raw) => guarded(player, limitSave, async (actorName) => {
            if (!shopService) {
                sendFeedback(player, false, 'Serviço de lojas indisponível.');
                return;
            }
            const p = safeParse(raw);
            const res = await shopService.saveShop(p, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao salvar loja.');
                return;
            }
            const list = shopService.listShops();
            if (p.linkNpcId) {
                const targetNpc = npcService.getNpc(p.linkNpcId);
                if (targetNpc) {
                    const updatedNpcRes = await npcService.saveNpc({
                        ...targetNpc,
                        role: targetNpc.role === 'generic' ? 'shopkeeper' : targetNpc.role,
                        links: { ...(targetNpc.links || {}), shopId: res.shop.shopId },
                    }, actorName);
                    if (updatedNpcRes?.ok) {
                        const serializedNpc = npcService.getNpc(updatedNpcRes.npc.npcId) || updatedNpcRes.npc;
                        player.emit('viccs:builder:npc:saved', JSON.stringify({
                            npc: serializedNpc,
                            npcs: npcService.listAllNpcs(),
                        }));
                        broadcastToBuilders('viccs:builder:world:syncNpc', { npc: serializedNpc }, player.id);
                    }
                }
            }
            const payload = { shop: res.shop, shops: list };
            player.emit('viccs:builder:shop:saved', JSON.stringify(payload));
            broadcastToBuilders('viccs:builder:shop:saved', payload, player.id);
            sendFeedback(player, true, `Loja '${res.shop.label}' salva (${res.shop.offers.length} ofertas)!`);
        }));

        events.onClient('viccs:builder:shop:remove', (player, raw) => guarded(player, limitSave, async (actorName) => {
            if (!shopService) return;
            const p = safeParse(raw);
            const res = await shopService.removeShop(p.shopId, actorName);
            if (!res.ok) {
                sendFeedback(player, false, res.error || 'Falha ao remover loja.');
                return;
            }
            const payload = { shopId: res.shopId, shops: shopService.listShops() };
            player.emit('viccs:builder:shop:removed', JSON.stringify(payload));
            broadcastToBuilders('viccs:builder:shop:removed', payload, player.id);
            sendFeedback(player, true, `Loja '${res.shopId}' removida.`);
        }));

        events.onClient('viccs:builder:shop:test', (player, raw) => guarded(player, limitSave, async () => {
            if (!shopService) return;
            const p = safeParse(raw);
            const npc = p.npcId ? npcService.getNpc(p.npcId) : null;
            const res = await shopService.openShopForPlayer(player, p.shopId, npc || {
                npcId: 'preview',
                name: p.speakerName || 'Comerciante (Teste)',
                title: 'Pré-visualização de Loja',
                position: player.position,
            }, { testMode: true });
            if (!res.ok) sendFeedback(player, false, res.error || 'Falha ao testar loja.');
        }));

        // Eventos do JOGADOR durante loja interativa
        events.onClient('viccs:builder:shop:buy', async (player, raw) => {
            try {
                if (!player || player.connected === false || !shopService) return;
                if (!limitChoose.allow(player.id)) {
                    player.emit('viccs:builder:shop:error', JSON.stringify({ message: 'Aguarde um instante antes de negociar novamente.', code: 'RATE_LIMIT' }));
                    return;
                }
                const p = safeParse(raw);
                await shopService.executeBuy(player, p.shopId, p.offerId, p.quantity);
            } catch (err) {
                logger?.error?.(`[viccs-builder] Erro em shop:buy: ${err instanceof Error ? err.message : String(err)}`);
                try { player.emit('viccs:builder:shop:error', JSON.stringify({ message: 'Erro interno ao processar a compra.' })); } catch (_) { }
            }
        });

        events.onClient('viccs:builder:shop:sell', async (player, raw) => {
            try {
                if (!player || player.connected === false || !shopService) return;
                if (!limitChoose.allow(player.id)) {
                    player.emit('viccs:builder:shop:error', JSON.stringify({ message: 'Aguarde um instante antes de negociar novamente.', code: 'RATE_LIMIT' }));
                    return;
                }
                const p = safeParse(raw);
                await shopService.executeSell(player, p.shopId, p.offerId, p.quantity);
            } catch (err) {
                logger?.error?.(`[viccs-builder] Erro em shop:sell: ${err instanceof Error ? err.message : String(err)}`);
                try { player.emit('viccs:builder:shop:error', JSON.stringify({ message: 'Erro interno ao processar a venda.' })); } catch (_) { }
            }
        });

        events.onClient('viccs:builder:shop:close', (player) => {
            shopService?.closeSession?.(player, 'player_closed');
        });

        // Eventos do JOGADOR durante diálogo interativo
        events.onClient('viccs:builder:dialogue:choose', async (player, raw) => {
            try {
                if (!player || player.connected === false) return;
                if (!limitChoose.allow(player.id)) return;
                const p = safeParse(raw);
                await dialogueService.chooseOption(player, p.optionId);
            } catch (err) {
                logger?.error?.(`[viccs-builder] Erro em dialogue:choose: ${err instanceof Error ? err.message : String(err)}`);
            }
        });

        events.onClient('viccs:builder:dialogue:close', (player) => {
            dialogueService.closeSession(player, 'player_closed');
        });
    }

    async function revalidateStudios(listPlayers) {
        const players = Array.isArray(listPlayers?.()) ? listPlayers() : [];
        for (const p of players) {
            if (!openStudios.has(p.id)) continue;
            const access = await checkEffectiveAccess(p);
            if (!access.allowed) {
                if (openStudios.delete(p.id)) {
                    p.emit('viccs:builder:studio:forceClose', JSON.stringify({ reason: 'access_revoked' }));
                }
                revokeAuthorizedSession(p.id);
                propService.unlockPlayerLocks(p.id);
                setServerFlyProtection(p, false);
            }
        }
    }

    return {
        register,
        openStudio,
        grantAuthorizedSession,
        revokeAuthorizedSession,
        revalidateStudios,
        broadcastPublicNpcNametags,
        handleDisconnect: (player) => {
            if (!player) return;
            openStudios.delete(player.id);
            builderPlayers.delete(player.id);
            revokeAuthorizedSession(player.id);
            propService.unlockPlayerLocks(player.id);
            colliderSync?.handleDisconnect?.(player.id);
            if (flyProtectedPlayers.delete(player.id)) {
                try { viccsCore?.noclip?.exit?.(player, 'viccs-builder', { immediate: true }); } catch (_) { }
            }
            colliderSync?.setPlayerNoclipPass?.(player, false);
            dialogueService.closeSession(player, 'disconnect');
            shopService?.closeSession?.(player, 'disconnect');
        },
        handleDeath: (player) => {
            if (!player) return;
            const hadStudio = openStudios.delete(player.id);
            builderPlayers.delete(player.id);
            revokeAuthorizedSession(player.id);
            propService.unlockPlayerLocks(player.id);
            setServerFlyProtection(player, false, { immediate: true });
            if (hadStudio) {
                try {
                    player.emit('viccs:builder:studio:forceClose', JSON.stringify({ reason: 'death' }));
                } catch (_) { }
            }
            dialogueService.closeSession(player, 'death');
            shopService?.closeSession?.(player, 'death');
        },
        openCount: () => openStudios.size,
    };
}

module.exports = {
    createEventHandlers,
};

