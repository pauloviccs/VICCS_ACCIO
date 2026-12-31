// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Procedural World Engine)
// Arquivo: server/procedural-engine.js
// Descrição: Motor sob demanda (Proximity Hibernation) para spawn
//            de mobs hostis (hmp-npcs / NPC.create) e nós de
//            minérios/herbologia (hmp-interact + playerSpellCast).
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    sampleRandomPointInZone,
    distance2D,
    distance3D,
    clampNumber,
} = require('../shared/geometry');

const LOOT_LABELS_PT = Object.freeze({
    galleons: 'Galeões',
    knuts: 'Galeões',
    spider_fang: 'Presa de Aranha',
    acromantula_venom: 'Veneno de Acromântula',
    moonstone: 'Pedra da Lua',
    leapingtoadstool_byproduct: 'Cogumelo Saltador',
    wolf_byproduct: 'Subproduto de Lobo',
    woundcleaning: 'Poção Wiggenweld',
    wiggenweld_potion: 'Poção Wiggenweld',
});

function normalizeLootKey(raw) {
    return String(raw || '').trim().toLowerCase().replace(/^native:/, '');
}

function formatLootLabelPt(itemId) {
    const key = normalizeLootKey(itemId);
    if (!key) return 'Item';
    if (LOOT_LABELS_PT[key]) return LOOT_LABELS_PT[key];
    return String(itemId || '')
        .trim()
        .replace(/^native:/i, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''))
        .join(' ');
}

function formatDropEntryPt(drop, withPlus = true) {
    const key = normalizeLootKey(drop?.itemId);
    const amount = Math.max(0, Math.trunc(Number(drop?.amount) || 0));
    const label = formatLootLabelPt(drop?.itemId);
    const prefix = withPlus ? '+' : '';
    if (key === 'galleons' || key === 'knuts') {
        return `${prefix}${amount} ${label}`;
    }
    return `${prefix}${amount}x ${label}`;
}

const LEGACY_PROP_MODEL_ALIASES = Object.freeze({
    '/Game/Environment/Props/Moonstone_Cluster_Small': '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
    '/Game/Environment/Props/Moonstone_Cluster_Large': '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_L.BP_Moonstone_L_C',
    '/Game/Environment/Props/SM_Mining_OreVein_A': '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_M.BP_Moonstone_M_C',
    '/Game/Environment/Props/SM_Crystal_Cluster_A': '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_M.BP_Moonstone_M_C',
    '/Game/Environment/Props/SM_Horklump_A': '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_Horklump.BP_Horklump_C',
    '/Game/Environment/Props/SM_LacewingBush_A': '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LacewingFly.BP_LacewingFly_C',
});

function resolvePropModelPath(rawModel) {
    const clean = String(rawModel || '').trim();
    if (!clean) return '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C';
    if (LEGACY_PROP_MODEL_ALIASES[clean]) return LEGACY_PROP_MODEL_ALIASES[clean];
    // Caminho Unreal sem sufixo .Name ganha o sufixo automaticamente se for /Root/Dir/Name
    if (clean.startsWith('/Game/') && !clean.includes('.')) {
        const last = clean.split('/').filter(Boolean).pop();
        if (last) return `${clean}.${last}`;
    }
    return clean;
}

function pickWeightedVariant(variants = [], rng = Math.random) {
    if (!Array.isArray(variants) || variants.length === 0) return null;
    let totalWeight = 0;
    for (const v of variants) {
        totalWeight += Math.max(1, Number(v?.weight) || 1);
    }
    let roll = rng() * totalWeight;
    for (const v of variants) {
        roll -= Math.max(1, Number(v?.weight) || 1);
        if (roll <= 0) return v;
    }
    return variants[variants.length - 1];
}

function rollLootTable(lootTable = [], rng = Math.random) {
    const drops = [];
    for (const entry of (Array.isArray(lootTable) ? lootTable : [])) {
        if (!entry?.itemId) continue;
        const chance = clampNumber(entry.chance, 0, 1, 1);
        if (rng() > chance) continue;
        const min = Math.max(1, Math.trunc(Number(entry.min) || 1));
        const max = Math.max(min, Math.trunc(Number(entry.max) || min));
        const amount = min === max ? min : min + Math.floor(rng() * ((max - min) + 1));
        drops.push({ itemId: String(entry.itemId), amount });
    }
    return drops;
}

function isTimeWindowActive(activeTime = 'any', hour = 12) {
    const mode = String(activeTime || 'any').toLowerCase();
    if (mode === 'any') return true;
    const h = Number(hour);
    if (!Number.isFinite(h)) return true;
    const isDay = h >= 6 && h < 19;
    return mode === 'day' ? isDay : !isDay;
}

function createProceduralEngine({
    resourceName,
    config,
    zoneManager,
    events,
    getOptApi,
    resolveOnlinePlayer,
    logger,
    nativeNpc = typeof NPC !== 'undefined' ? NPC : null,
    rng = Math.random,
}) {
    const zoneStates = new Map();
    const npcToMobEntry = new Map(); // Map<npcId, { zoneId, spawnerId, archetypeId, level, lootTable, ownedViaHmp, nativeRef }>
    const nodeRegistry = new Map(); // Map<nodeId, nodeEntry>
    const pendingGroundTraces = new Map(); // Map<requestId, { resolve, timer }>
    let nodeSeq = 1;
    let traceSeq = 1;
    let lootRefSeq = 1;
    let tickInFlight = false;

    function getActiveCharacterId(player) {
        if (!player || typeof player !== 'object') return 0;
        try {
            const hmpCore = getOptApi?.('hmp-core');
            if (typeof hmpCore?.characters?.active === 'function') {
                const active = hmpCore.characters.active(player);
                const id = Number(active?.id);
                return Number.isSafeInteger(id) && id > 0 ? id : 0;
            }
        } catch (_) {}
        if ('characterId' in player) {
            const directCharId = Number(player.characterId);
            return Number.isSafeInteger(directCharId) && directCharId > 0 ? directCharId : 0;
        }
        return null;
    }

    function isValidRecipientPlayer(candidate) {
        if (!candidate || typeof candidate !== 'object') return false;
        const validPlayerId = Number(candidate.id);
        if (!Number.isSafeInteger(validPlayerId) || validPlayerId <= 0) return false;
        if (candidate.connected === false) return false;
        const charId = getActiveCharacterId(candidate);
        if (charId !== null && charId <= 0) return false;
        return true;
    }

    function lookupPlayerByIdOrNetId(rawId) {
        const targetId = Number(rawId);
        if (!Number.isSafeInteger(targetId) || targetId <= 0) return null;

        try {
            const direct = resolveOnlinePlayer?.(targetId);
            if (isValidRecipientPlayer(direct)) return direct;
        } catch (_) {}

        if (typeof PlayerManager !== 'undefined') {
            try {
                if (typeof PlayerManager.getById === 'function') {
                    const byId = PlayerManager.getById(targetId);
                    if (isValidRecipientPlayer(byId)) return byId;
                }
            } catch (_) {}
            try {
                if (typeof PlayerManager.getAll === 'function') {
                    const all = PlayerManager.getAll();
                    if (Array.isArray(all)) {
                        const match = all.find((p) => isValidRecipientPlayer(p) && (
                            Number(p.id) === targetId
                            || Number(p.netId) === targetId
                            || Number(p.entityId) === targetId
                        ));
                        if (match) return match;
                    }
                }
            } catch (_) {}
        }

        return null;
    }

    function resolveValidRecipient(raw) {
        if (raw === null || raw === undefined) return null;

        if (typeof raw === 'object') {
            if (isValidRecipientPlayer(raw)) {
                if (typeof raw.emit === 'function' || raw.inventory || typeof raw.nickname === 'string' || raw.position) {
                    return raw;
                }
                const resolved = lookupPlayerByIdOrNetId(raw.id);
                if (resolved) return resolved;
            }
            const altId = raw.playerId ?? raw.netId ?? raw.entityId;
            if (altId !== undefined && altId !== null) {
                return lookupPlayerByIdOrNetId(altId);
            }
            return null;
        }

        return lookupPlayerByIdOrNetId(raw);
    }

    function buildLootBankReference(charId, playerId) {
        const owner = (Number.isSafeInteger(charId) && charId > 0) ? charId : playerId;
        return `${resourceName}:loot:${owner}:${Date.now().toString(36)}:${lootRefSeq++}`;
    }

    function isGalleonsItemId(cleanItem) {
        const lower = String(cleanItem || '').toLowerCase();
        return lower === 'galleons' || lower === 'native:galleons';
    }

    function getZoneState(zoneId) {
        let st = zoneStates.get(zoneId);
        if (!st) {
            st = {
                active: false,
                lastNearAt: 0,
                mobsBySpawner: new Map(),
                mobRespawnAt: new Map(),
                nodesByPool: new Map(),
                nodeRespawnAt: new Map(),
                pendingSpawns: new Set(),
            };
            zoneStates.set(zoneId, st);
        }
        return st;
    }

    function getCurrentSeasonContext() {
        try {
            const coreApi = getOptApi?.('viccs-core');
            const calState = coreApi?.calendar?.getState?.();
            if (calState && typeof calState === 'object') {
                return {
                    source: 'viccs-core.calendar',
                    season: typeof calState.season === 'string' && calState.season.trim()
                        ? calState.season.trim().toLowerCase()
                        : null,
                    activeEvent: calState.activeEvent || null,
                    hour: calState.hour !== null && calState.hour !== undefined && Number.isFinite(Number(calState.hour))
                        ? Number(calState.hour)
                        : null,
                    multipliers: calState.multipliers && typeof calState.multipliers === 'object'
                        ? { ...calState.multipliers }
                        : null,
                };
            }
        } catch (_) {}
        try {
            const worldApi = getOptApi?.('hmp-world');
            const st = worldApi?.environment?.state?.();
            if (st && typeof st === 'object') {
                return {
                    source: 'hmp-world.environment',
                    season: typeof st.season === 'string' && st.season.trim()
                        ? st.season.trim().toLowerCase()
                        : null,
                    activeEvent: null,
                    hour: st.hour !== null && st.hour !== undefined && Number.isFinite(Number(st.hour))
                        ? Number(st.hour)
                        : null,
                    multipliers: null,
                };
            }
        } catch (_) {}
        return {
            source: 'fallback',
            season: null,
            activeEvent: null,
            hour: 12,
            multipliers: null,
        };
    }

    function getCurrentWorldHour() {
        try {
            const coreApi = getOptApi?.('viccs-core');
            const calState = coreApi?.calendar?.getState?.();
            if (calState && calState.hour !== null && calState.hour !== undefined && Number.isFinite(Number(calState.hour))) {
                return Number(calState.hour);
            }
        } catch (_) {}
        try {
            const worldApi = getOptApi?.('hmp-world');
            const st = worldApi?.environment?.state?.();
            if (st && st.hour !== null && st.hour !== undefined && Number.isFinite(Number(st.hour))) {
                return Number(st.hour);
            }
        } catch (_) {}
        return 12;
    }

    function requestGroundZFromClient(player, points = []) {
        if (!player || player.connected === false || !points.length) {
            return Promise.resolve(points.map((p) => p.z));
        }

        const reqId = `gz_${traceSeq++}`;
        const timeoutMs = Math.max(250, Math.min(4000, Number(config?.engine?.groundTraceTimeoutMs) || 1200));

        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                pendingGroundTraces.delete(reqId);
                resolve(points.map(() => null));
            }, timeoutMs);

            pendingGroundTraces.set(reqId, {
                resolve: (zList) => {
                    clearTimeout(timer);
                    pendingGroundTraces.delete(reqId);
                    resolve(zList);
                },
                timer,
                fallback: points.map(() => null),
            });

            try {
                player.emit('viccs:zones:groundTraceRequest', JSON.stringify({
                    requestId: reqId,
                    points: points.map((p) => ({
                        x: p.x,
                        y: p.y,
                        z: p.z,
                        ...(Number.isFinite(Number(p.endZ)) ? { endZ: Number(p.endZ) } : {}),
                    })),
                }));
            } catch (_) {
                clearTimeout(timer);
                pendingGroundTraces.delete(reqId);
                resolve(points.map(() => null));
            }
        });
    }

    function handleGroundTraceResult(player, payload) {
        const reqId = String(payload?.requestId || '');
        const pending = pendingGroundTraces.get(reqId);
        if (!pending) return false;
        const results = Array.isArray(payload?.zValues) ? payload.zValues : pending.fallback;
        pending.resolve(results);
        return true;
    }

    async function resolveGroundedPoint(zone, nearPlayer, existingPoints = [], minSpacing = 0, options = {}) {
        const sampled = sampleRandomPointInZone(zone, existingPoints, minSpacing, rng);
        if (!sampled) return null;

        const minZ = Number.isFinite(Number(zone.minZ)) ? Number(zone.minZ) : -100000;
        const maxZ = Number.isFinite(Number(zone.maxZ)) ? Number(zone.maxZ) : 100000;
        const playerZ = Number(nearPlayer?.position?.z);
        const fallbackZ = Number.isFinite(playerZ)
            ? clampNumber(playerZ, minZ, maxZ, sampled.z)
            : sampled.z;

        const topZ = Math.min(maxZ + 600, Math.max(fallbackZ + 1800, minZ + 2500));
        const bottomZ = Math.min(minZ - 3500, topZ - 15000);
        const [tracedZ] = await requestGroundZFromClient(nearPlayer, [
            { x: sampled.x, y: sampled.y, z: topZ, endZ: bottomZ },
        ]);

        const offsetCm = Number.isFinite(Number(options.groundOffset)) ? Number(options.groundOffset) : 0;
        const hasValidTrace = tracedZ !== null && tracedZ !== undefined && Number.isFinite(Number(tracedZ)) && Number(tracedZ) !== topZ;
        const finalZ = hasValidTrace
            ? clampNumber(Number(tracedZ) + offsetCm, minZ - 2000, maxZ + 400, fallbackZ)
            : fallbackZ;

        return { x: sampled.x, y: sampled.y, z: Math.round(finalZ * 100) / 100 };
    }

    function patchNativeInventoryGive(player, nativeItemId, count) {
        const timeoutMs = Math.max(250, Math.min(15000, Number(config?.engine?.inventoryPatchTimeoutMs) || 4000));
        return new Promise((resolve) => {
            let settled = false;
            let timer = null;

            const finish = (outcome) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                resolve(outcome);
            };

            timer = setTimeout(() => {
                finish({
                    ok: false,
                    timedOut: true,
                    error: `timeout após ${timeoutMs}ms aguardando callback de player.inventory.patch`,
                });
            }, timeoutMs);

            try {
                const ret = player.inventory.patch([{ op: 'give', itemId: nativeItemId, count }], {}, (err, result) => {
                    if (err) {
                        finish({
                            ok: false,
                            timedOut: false,
                            error: err?.message || String(err),
                        });
                    } else {
                        finish({ ok: true, timedOut: false, result });
                    }
                });
                if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                    ret.then(
                        (result) => finish({ ok: true, timedOut: false, result }),
                        (err) => finish({ ok: false, timedOut: false, error: err?.message || String(err) }),
                    );
                }
            } catch (error) {
                finish({
                    ok: false,
                    timedOut: false,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        });
    }

    function resolveInventoryItem(cleanItem) {
        const inv = getOptApi?.('hmp-inventory') || null;
        if (!inv) {
            return { inv: null, hasRegistry: false, definition: null, isNative: false, nativeItemId: cleanItem, registryName: cleanItem };
        }
        if (typeof inv.items?.get !== 'function') {
            return { inv, hasRegistry: false, definition: null, isNative: false, nativeItemId: cleanItem, registryName: cleanItem };
        }
        const lower = cleanItem.toLowerCase();
        let definition = null;
        try {
            definition = inv.items.get(cleanItem)
                || (!lower.startsWith('native:') ? inv.items.get(`native:${lower}`) : null)
                || null;
        } catch (error) {
            logger?.warn?.(`[procedural] Erro ao consultar hmp-inventory.items.get('${cleanItem}'): ${error instanceof Error ? error.message : String(error)}`);
            return { inv, hasRegistry: false, definition: null, isNative: false, nativeItemId: cleanItem, registryName: cleanItem };
        }
        if (!definition) {
            return { inv, hasRegistry: true, definition: null, isNative: false, nativeItemId: null, registryName: null };
        }
        const isNative = definition.native === true || Boolean(definition.nativeId);
        return {
            inv,
            hasRegistry: true,
            definition,
            isNative,
            nativeItemId: definition.nativeId || null,
            registryName: definition.name || cleanItem,
        };
    }

    async function grantViaHmpInventoryFallback(inv, player, resolved, count) {
        if (!inv) return { ok: false, reason: 'hmp_inventory_unavailable', error: 'API hmp-inventory indisponível.' };
        const targetName = resolved.registryName;
        if (typeof inv.inventory?.add === 'function') {
            try {
                const added = await inv.inventory.add(player, targetName, count);
                if (typeof added === 'number' ? added > 0 : Boolean(added && added.ok !== false)) {
                    return { ok: true, via: 'hmp-inventory:add', itemId: targetName, count };
                }
                return { ok: false, reason: 'fallback_returned_zero', error: `hmp-inventory.inventory.add retornou ${JSON.stringify(added)}` };
            } catch (error) {
                return { ok: false, reason: 'fallback_add_failed', error: error instanceof Error ? error.message : String(error) };
            }
        }
        if (resolved.isNative && typeof inv.native?.give === 'function') {
            try {
                const given = await inv.native.give(player, targetName, count);
                if (typeof given === 'number' ? given > 0 : Boolean(given && given.ok !== false)) {
                    return { ok: true, via: 'hmp-inventory:native.give', itemId: targetName, count };
                }
                return { ok: false, reason: 'fallback_native_zero', error: `hmp-inventory.native.give retornou ${JSON.stringify(given)}` };
            } catch (error) {
                return { ok: false, reason: 'fallback_native_failed', error: error instanceof Error ? error.message : String(error) };
            }
        }
        return { ok: false, reason: 'fallback_method_unavailable', error: 'hmp-inventory não expõe inventory.add nem native.give compatível.' };
    }

    async function grantGalleonsViaEconomyOrBanking(player, validPlayerId, charId, count, label = '') {
        const ref = buildLootBankReference(charId, validPlayerId);
        const memo = label ? `Espólio procedural: ${label}` : 'Espólio procedural';

        const economyApi = getOptApi?.('viccs-economy');
        if (typeof economyApi?.policy?.creditWithGuardrail === 'function') {
            try {
                const ecoRes = await economyApi.policy.creditWithGuardrail(player, count, {
                    resource: resourceName,
                    reference: ref,
                    memo,
                    ...(Number.isSafeInteger(charId) && charId > 0 ? { characterId: charId } : {}),
                });
                if (ecoRes?.ok) {
                    return { handled: true, ok: true, via: 'viccs-economy:creditWithGuardrail', reason: null, itemId: 'galleons', count };
                }
                const reason = ecoRes?.reason || 'Crédito recusado por viccs-economy.';
                logger?.warn?.(`[procedural] Crédito de '${count}' galeões recusado para #${validPlayerId}${label ? ` [${label}]` : ''}: ${reason}`);
                return { handled: true, ok: false, via: null, reason: 'economy_rejected', itemId: 'galleons', count, error: reason };
            } catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                logger?.error?.(`[procedural] Erro em viccs-economy.creditWithGuardrail ('galleons' x${count}) para #${validPlayerId}${label ? ` [${label}]` : ''}: ${msg}`);
                return { handled: true, ok: false, via: null, reason: 'economy_failed', itemId: 'galleons', count, error: msg };
            }
        }

        const bankingApi = getOptApi?.('hmp-banking');
        if (typeof bankingApi?.accounts?.personal === 'function' && typeof bankingApi?.transactions?.credit === 'function') {
            try {
                const account = await bankingApi.accounts.personal(player, 'galleons');
                if (!account) {
                    const msg = 'Conta pessoal de galeões não encontrada.';
                    logger?.error?.(`[procedural] Falha ao creditar 'galleons' x${count} para #${validPlayerId}${label ? ` [${label}]` : ''}: ${msg}`);
                    return { handled: true, ok: false, via: null, reason: 'banking_no_account', itemId: 'galleons', count, error: msg };
                }
                await bankingApi.transactions.credit(account, count, {
                    resource: resourceName,
                    reference: ref,
                    memo,
                    actor: player,
                });
                return { handled: true, ok: true, via: 'hmp-banking:credit', reason: null, itemId: 'galleons', count };
            } catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                logger?.error?.(`[procedural] Falha ao creditar 'galleons' x${count} via hmp-banking para #${validPlayerId}${label ? ` [${label}]` : ''}: ${msg}`);
                return { handled: true, ok: false, via: null, reason: 'banking_failed', itemId: 'galleons', count, error: msg };
            }
        }

        return { handled: false };
    }

    async function grantInventoryItems(player, itemId, amount, label = '') {
        const cleanItem = String(itemId || '').trim();
        const validPlayerId = Number(player?.id);
        const charId = getActiveCharacterId(player);
        const hasValidPlayer = Boolean(
            player
            && typeof player === 'object'
            && Number.isSafeInteger(validPlayerId)
            && validPlayerId > 0
            && player.connected !== false
            && (charId === null || charId > 0),
        );

        if (!hasValidPlayer) {
            logger?.debug?.(JSON.stringify({
                scope: 'procedural',
                skipped: 'no_valid_recipient',
                itemId: cleanItem,
                amount: Number(amount) || 0,
                label: label || null,
                rawPlayerId: player && typeof player === 'object' ? (player.id ?? null) : (player ?? null),
                connected: player && typeof player === 'object' ? (player.connected ?? null) : null,
                characterId: charId,
            }));
            return { ok: false, skipped: true, via: null, reason: 'no_valid_recipient', itemId: cleanItem, count: 0 };
        }

        const count = Math.trunc(Number(amount));
        if (!cleanItem || !Number.isSafeInteger(count) || count <= 0) {
            logger?.warn?.(`[procedural] Drop inválido ignorado (${cleanItem || '<vazio>'} x${amount}) para #${validPlayerId}${label ? ` [${label}]` : ''}`);
            return { ok: false, via: null, reason: 'invalid_drop', itemId: cleanItem, count: 0 };
        }

        if (isGalleonsItemId(cleanItem)) {
            const bankOutcome = await grantGalleonsViaEconomyOrBanking(player, validPlayerId, charId, count, label);
            if (bankOutcome.handled) {
                const { handled: _ignored, ...rest } = bankOutcome;
                return rest;
            }
        }

        const resolved = resolveInventoryItem(cleanItem);
        // Falha alto para itemId desconhecido quando o catálogo hmp-inventory está disponível
        if (resolved.hasRegistry && !resolved.definition) {
            const msg = `itemId desconhecido/não registrado em hmp-inventory: '${cleanItem}' (x${count})`;
            logger?.error?.(`[procedural] ${msg} — drop recusado para #${validPlayerId}${label ? ` [${label}]` : ''}`);
            return { ok: false, via: null, reason: 'unknown_item', itemId: cleanItem, count, error: msg };
        }

        // Itens customizados pertencem ao container MySQL (hmp-inventory), nunca ao inventário nativo HL
        if (resolved.definition && !resolved.isNative) {
            const fb = await grantViaHmpInventoryFallback(resolved.inv, player, resolved, count);
            if (!fb.ok) {
                logger?.error?.(`[procedural] Falha ao entregar item custom '${resolved.registryName}' x${count} para #${validPlayerId}: ${fb.error}`);
                return { ok: false, via: null, reason: fb.reason, itemId: resolved.registryName, count, error: fb.error };
            }
            return { ok: true, via: fb.via, reason: null, itemId: resolved.registryName, count };
        }

        const nativeItemId = resolved.nativeItemId || cleanItem;
        let patchErr = null;
        if (typeof player.inventory?.patch === 'function') {
            const patchRes = await patchNativeInventoryGive(player, nativeItemId, count);
            if (patchRes.ok) {
                return { ok: true, via: 'native:patch', reason: null, itemId: nativeItemId, count };
            }
            patchErr = patchRes.error;
            if (patchRes.timedOut) {
                // Não cai para fallback em timeout para evitar duplicação (faucet sem confirmação)
                logger?.error?.(`[procedural] Timeout em player.inventory.patch ('${nativeItemId}' x${count}) para #${validPlayerId}: ${patchErr}`);
                return { ok: false, via: null, reason: 'patch_timeout', itemId: nativeItemId, count, error: patchErr };
            }
            logger?.warn?.(`[procedural] Callback de player.inventory.patch retornou erro para '${nativeItemId}' x${count} (#${validPlayerId}): ${patchErr}. Tentando fallback em hmp-inventory.`);
        }

        const fb = await grantViaHmpInventoryFallback(resolved.inv, player, resolved, count);
        if (fb.ok) {
            return { ok: true, via: fb.via, reason: null, itemId: fb.itemId, count };
        }

        const finalError = fb.error || patchErr || 'Nenhum método de entrega disponível.';
        logger?.error?.(`[procedural] Falha definitiva ao entregar '${cleanItem}' x${count} para #${validPlayerId}${label ? ` [${label}]` : ''}: ${finalError}`);
        return { ok: false, via: null, reason: fb.reason || 'delivery_failed', itemId: cleanItem, count, error: finalError };
    }

    async function giveInventoryItems(player, itemId, amount, label = '') {
        const res = await grantInventoryItems(player, itemId, amount, label);
        return res.ok;
    }

    function spawnProceduralMob(zone, spawner, pos, nearPlayer) {
        const hmpNpcs = getOptApi?.('hmp-npcs');
        const stats = spawner.stats || {};
        const yaw = Math.round(rng() * 360);
        let npcId = null;
        let ownedViaHmp = false;
        let nativeRef = null;

        try {
            if (hmpNpcs?.catalog?.has?.(spawner.archetypeId) && typeof hmpNpcs.spawn === 'function') {
                const snap = hmpNpcs.spawn({
                    resource: resourceName,
                    enemyId: spawner.archetypeId,
                    position: pos,
                    yaw,
                    disposition: 'hostile',
                    ownerId: nearPlayer?.id,
                    maxHealth: stats.maxHealth,
                    scale: stats.scale,
                });
                if (snap?.id !== undefined) {
                    npcId = Number(snap.id);
                    ownedViaHmp = true;
                    if (Number(zone.virtualWorld) > 0 && typeof hmpNpcs.setVirtualWorld === 'function') {
                        hmpNpcs.setVirtualWorld(npcId, resourceName, Number(zone.virtualWorld), zone.areaId || undefined);
                    }
                }
            } else if (nativeNpc && typeof nativeNpc.create === 'function') {
                try {
                    nativeRef = nativeNpc.create(spawner.archetypeId, {
                        x: pos.x,
                        y: pos.y,
                        z: pos.z,
                        yaw,
                        disposition: 'hostile',
                        preferredOwnerId: nearPlayer?.id,
                    });
                } catch (_) {
                    nativeRef = nativeNpc.create(spawner.archetypeId, pos.x, pos.y, pos.z, 'hostile', nearPlayer?.id);
                }
                if (nativeRef && nativeRef.id !== undefined) {
                    npcId = Number(nativeRef.id);
                    if (stats.maxHealth) {
                        nativeRef.setMaxHealth?.(stats.maxHealth);
                        nativeRef.setHealth?.(stats.maxHealth);
                    }
                    if (stats.scale) nativeRef.setScale?.(stats.scale);
                    if (Number(zone.virtualWorld) > 0) {
                        nativeRef.setVirtualWorld?.(Number(zone.virtualWorld), zone.areaId || undefined);
                    }
                }
            }
        } catch (error) {
            logger?.warn?.(`Falha ao spawnar mob '${spawner.archetypeId}' na zona '${zone.zoneId}': ${error instanceof Error ? error.message : String(error)}`);
            return null;
        }

        if (npcId === null || !Number.isFinite(npcId)) return null;

        // Patrulha dentro da zona quando hmp-npcs.movement disponível
        if (ownedViaHmp && spawner.patrolRadius > 0 && hmpNpcs?.movement) {
            try {
                const wp2 = sampleRandomPointInZone(zone, [pos], 150, rng);
                if (wp2) {
                    const patrolPts = [
                        { x: pos.x, y: pos.y, z: pos.z, wait: 3, gait: 'walk' },
                        { x: wp2.x, y: wp2.y, z: pos.z, wait: 4, gait: 'walk' },
                    ];
                    hmpNpcs.movement.along(npcId, resourceName, patrolPts, {
                        loop: 'pingpong',
                        gait: 'walk',
                        speedScale: clampNumber(stats.moveSpeedMultiplier, 0.25, 3, 1),
                    });
                } else {
                    hmpNpcs.movement.setIdle(npcId, resourceName, 'wander', pos);
                }
            } catch (_) {}
        }

        const entry = {
            npcId,
            zoneId: zone.zoneId,
            spawnerId: spawner.spawnerId,
            displayName: spawner.displayName,
            archetypeId: spawner.archetypeId,
            level: stats.level || 1,
            damageMultiplier: stats.damageMultiplier || 1,
            lootTable: spawner.lootTable || [],
            respawnSec: spawner.respawnSec || 45,
            position: pos,
            ownedViaHmp,
            nativeRef,
        };

        const zState = getZoneState(zone.zoneId);
        let spMap = zState.mobsBySpawner.get(spawner.spawnerId);
        if (!spMap) {
            spMap = new Map();
            zState.mobsBySpawner.set(spawner.spawnerId, spMap);
        }
        spMap.set(npcId, entry);
        npcToMobEntry.set(npcId, entry);
        return entry;
    }

    function destroyMobEntry(mobEntry) {
        if (!mobEntry) return;
        npcToMobEntry.delete(mobEntry.npcId);
        const zState = zoneStates.get(mobEntry.zoneId);
        const spMap = zState?.mobsBySpawner?.get(mobEntry.spawnerId);
        if (spMap) spMap.delete(mobEntry.npcId);

        try {
            if (mobEntry.ownedViaHmp) {
                const hmpNpcs = getOptApi?.('hmp-npcs');
                hmpNpcs?.destroy?.(mobEntry.npcId, resourceName);
            } else if (mobEntry.nativeRef && typeof mobEntry.nativeRef.destroy === 'function') {
                mobEntry.nativeRef.destroy();
            }
        } catch (_) {}
    }

    function onNpcDamaged(npcId, attacker = null) {
        const rawNpcId = (npcId && typeof npcId === 'object' && 'id' in npcId) ? npcId.id : npcId;
        const entry = npcToMobEntry.get(Number(rawNpcId));
        if (!entry) return false;
        const resolved = resolveValidRecipient(attacker);
        if (resolved) {
            entry.lastDamager = resolved;
            entry.lastDamagedAt = Date.now();
            return true;
        }
        return false;
    }

    function onNpcDied(npcId, killerPlayer = null) {
        const rawNpcId = (npcId && typeof npcId === 'object' && 'id' in npcId) ? npcId.id : npcId;
        const entry = npcToMobEntry.get(Number(rawNpcId));
        if (!entry) return false;

        npcToMobEntry.delete(entry.npcId);
        const zState = zoneStates.get(entry.zoneId);
        const spMap = zState?.mobsBySpawner?.get(entry.spawnerId);
        if (spMap) spMap.delete(entry.npcId);

        if (zState) {
            const queue = zState.mobRespawnAt.get(entry.spawnerId) || [];
            queue.push(Date.now() + (Math.max(5, Number(entry.respawnSec) || 45) * 1000));
            zState.mobRespawnAt.set(entry.spawnerId, queue);
        }

        // Resolve killer para objeto player válido; fallback para lastDamager e, se ausente, mais próximo na zona
        let killer = resolveValidRecipient(killerPlayer);
        if (!killer && entry.lastDamager) {
            killer = resolveValidRecipient(entry.lastDamager);
        }
        if (!killer && (killerPlayer === null || killerPlayer === undefined)) {
            const pids = zoneManager.getPlayersInZone(entry.zoneId);
            let bestDist = Infinity;
            for (const pid of pids) {
                const p = resolveOnlinePlayer?.(pid);
                if (!isValidRecipientPlayer(p) || !p?.position) continue;
                const d = distance3D(p.position, entry.position);
                if (d < bestDist) {
                    bestDist = d;
                    killer = p;
                }
            }
        }

        if (!killer) {
            logger?.debug?.(JSON.stringify({
                scope: 'procedural',
                skipped: 'no_valid_recipient',
                event: 'onNpcDied',
                npcId: entry.npcId,
                zoneId: entry.zoneId,
                displayName: entry.displayName || null,
                rawKillerType: typeof killerPlayer,
                rawKillerId: killerPlayer && typeof killerPlayer === 'object' ? (killerPlayer.id ?? null) : (killerPlayer ?? null),
            }));
            return true;
        }

        const drops = rollLootTable(entry.lootTable, rng);
        const viccsUi = getOptApi?.('viccs-ui');
        void (async () => {
            const grantedDrops = [];
            const failedDrops = [];
            for (const drop of drops) {
                const res = await grantInventoryItems(killer, drop.itemId, drop.amount, entry.displayName);
                if (res.ok) {
                    grantedDrops.push({ itemId: res.itemId || drop.itemId, amount: drop.amount, via: res.via });
                } else if (!res.skipped) {
                    failedDrops.push({ itemId: drop.itemId, amount: drop.amount, reason: res.reason, error: res.error });
                }
            }
            if (grantedDrops.length > 0) {
                events?.emit?.('viccs:loot:autoGranted', {
                    playerId: Number(killer.id),
                    drops: grantedDrops.map((d) => ({ itemId: d.itemId, count: d.amount })),
                    displayName: entry.displayName || null,
                    ts: Date.now(),
                });
                const summary = grantedDrops.map((d) => formatDropEntryPt(d, true)).join(', ');
                viccsUi?.notify?.(killer, {
                    title: entry.displayName || 'Criatura Derrotada',
                    description: `Espólios obtidos: ${summary}`,
                    tone: 'reward',
                    duration: 3600,
                });
            }
            if (failedDrops.length > 0) {
                const failSummary = failedDrops.map((d) => formatDropEntryPt(d, false)).join(', ');
                viccsUi?.notify?.(killer, {
                    title: entry.displayName || 'Falha nos Espólios',
                    description: `Não foi possível entregar: ${failSummary}. Contate a equipe.`,
                    tone: 'error',
                    duration: 4200,
                });
            }
            events?.emit?.('viccs:zones:proceduralMobKilled', {
                playerId: Number(killer.id),
                zoneId: entry.zoneId,
                spawnerId: entry.spawnerId,
                archetypeId: entry.archetypeId,
                level: entry.level,
                drops: grantedDrops,
                ...(failedDrops.length > 0 ? { failedDrops } : {}),
            });
        })();

        return true;
    }

    async function completeNodeHarvest(node, player) {
        if (!node || !player || player.connected === false) return false;
        if (node.harvestInFlight || !nodeRegistry.has(node.nodeId)) return false;

        node.harvestInFlight = true;
        const variant = node.variant;
        const minY = Math.max(1, Math.trunc(Number(variant.minYield) || 1));
        const maxY = Math.max(minY, Math.trunc(Number(variant.maxYield) || minY));
        const amount = minY === maxY ? minY : minY + Math.floor(rng() * ((maxY - minY) + 1));

        const res = await grantInventoryItems(player, variant.itemId, amount, node.label);
        const viccsUi = getOptApi?.('viccs-ui');

        if (!res.ok) {
            // Invariante: se não pagou, o recurso permanece intacto no mundo (sem perda silenciosa)
            if (nodeRegistry.has(node.nodeId)) {
                node.harvestInFlight = false;
                node.hitsRemaining = 1;
            }
            if (player.connected !== false) {
                const detail = res.reason === 'unknown_item'
                    ? `Item '${variant.itemId}' não está registrado no inventário.`
                    : `Falha ao entregar ${amount}x ${variant.itemId}.`;
                viccsUi?.notify?.(player, {
                    title: node.label || 'Falha na Coleta',
                    description: `${detail} O recurso permaneceu no mundo.`,
                    tone: 'error',
                    duration: 3800,
                });
            }
            return false;
        }

        const harvestedItemId = res.itemId || variant.itemId;
        events?.emit?.('viccs:loot:autoGranted', {
            playerId: Number(player.id),
            drops: [{ itemId: harvestedItemId, count: amount }],
            displayName: node.label || null,
            ts: Date.now(),
        });

        if (player.connected !== false) {
            const harvestSummary = formatDropEntryPt({ itemId: harvestedItemId, amount }, true);
            viccsUi?.notify?.(player, {
                title: node.label || 'Recurso Extraído',
                description: `Você coletou ${harvestSummary}.`,
                tone: 'reward',
                duration: 3200,
            });
        }

        events?.emit?.('viccs:zones:resourceHarvested', {
            playerId: player.id,
            zoneId: node.zoneId,
            nodePoolId: node.nodePoolId,
            itemId: res.itemId || variant.itemId,
            amount,
            via: res.via,
        });

        if (nodeRegistry.has(node.nodeId)) {
            destroyNodeEntry(node, true);
        }
        return true;
    }

    function destroyNodeEntry(node, scheduleRespawn = false) {
        if (!node) return;
        nodeRegistry.delete(node.nodeId);
        const zState = zoneStates.get(node.zoneId);
        const poolMap = zState?.nodesByPool?.get(node.nodePoolId);
        if (poolMap) poolMap.delete(node.nodeId);

        if (scheduleRespawn && zState) {
            const queue = zState.nodeRespawnAt.get(node.nodePoolId) || [];
            queue.push(Date.now() + (Math.max(5, Number(node.respawnSec) || 120) * 1000));
            zState.nodeRespawnAt.set(node.nodePoolId, queue);
        }

        if (typeof node.unregisterInteract === 'function') {
            try { node.unregisterInteract(); } catch (_) {}
        } else {
            try {
                const interact = getOptApi?.('hmp-interact');
                interact?.unregister?.(node.nodeId, resourceName);
            } catch (_) {}
        }
        try {
            events?.emit?.('viccs:worldDrops:remove', { id: `node:${node.nodeId}` });
        } catch (_) {}
    }

    function spawnProceduralResourceNode(zone, pool, pos) {
        const variant = pickWeightedVariant(pool.variants, rng);
        if (!variant) return null;

        const cleanZone = String(zone.zoneId || 'z').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 18) || 'z';
        const cleanPool = String(pool.nodePoolId || 'p').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 18) || 'p';
        const nodeId = `vz_${cleanZone}_${cleanPool}_${nodeSeq++}`.slice(0, 64);
        const isMoonstone = normalizeLootKey(variant.itemId) === 'moonstone';
        const node = {
            nodeId,
            zoneId: zone.zoneId,
            nodePoolId: pool.nodePoolId,
            label: pool.label || 'Recurso Arcano',
            harvestMethod: isMoonstone ? 'interact' : (pool.harvestMethod || 'spell_or_interact'),
            requiredSpells: isMoonstone ? [] : (pool.requiredSpells || []),
            hitsRequired: isMoonstone ? 1 : Math.max(1, Number(pool.hitsRequired) || 1),
            hitsRemaining: isMoonstone ? 1 : Math.max(1, Number(pool.hitsRequired) || 1),
            harvestInFlight: false,
            respawnSec: pool.respawnSec || 120,
            variant,
            position: pos,
            virtualWorld: Number(zone.virtualWorld) || 0,
            areaId: zone.areaId || undefined,
            unregisterInteract: null,
        };

        const interact = getOptApi?.('hmp-interact');
        if (interact && typeof interact.register === 'function') {
            try {
                const allowsManual = node.harvestMethod === 'interact' || node.harvestMethod === 'spell_or_interact';
                const spellHint = node.requiredSpells.length
                    ? node.requiredSpells.map((s) => s.toUpperCase()).join(' / ')
                    : 'feitiço de impacto';

                node.unregisterInteract = interact.register({
                    id: nodeId,
                    resource: resourceName,
                    label: node.label,
                    description: allowsManual
                        ? 'Pressione Alt+F (Olho Mágico) para coletar'
                        : `Extração por feitiço (${spellHint})`,
                    position: pos,
                    radius: 240,
                    promptDistance: 210,
                    promptOffsetZ: 60,
                    virtualWorld: node.virtualWorld,
                    ...(node.areaId ? { areaId: node.areaId } : {}),
                    cooldownMs: 800,
                    object: {
                        model: resolvePropModelPath(variant.propAsset),
                        yaw: Math.round(rng() * 360),
                        collision: true,
                        streamRange: 45000,
                    },
                    requirements: allowsManual
                        ? { character: true }
                        : {
                            character: true,
                            allow: () => `Use ${spellHint} para quebrar este veio.`,
                        },
                    handler: ({ player }) => {
                        if (!allowsManual || node.harvestInFlight) return;
                        node.hitsRemaining -= 1;
                        if (node.hitsRemaining <= 0) {
                            void completeNodeHarvest(node, player);
                        } else {
                            const viccsUi = getOptApi?.('viccs-ui');
                            viccsUi?.notify?.(player, {
                                title: node.label,
                                description: `Extração em progresso (${node.hitsRequired - node.hitsRemaining}/${node.hitsRequired}).`,
                                tone: 'inform',
                                duration: 1800,
                            });
                        }
                    },
                });
            } catch (error) {
                logger?.warn?.(`Falha ao registrar nó '${nodeId}' em hmp-interact: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        const zState = getZoneState(zone.zoneId);
        let poolMap = zState.nodesByPool.get(pool.nodePoolId);
        if (!poolMap) {
            poolMap = new Map();
            zState.nodesByPool.set(pool.nodePoolId, poolMap);
        }
        poolMap.set(nodeId, node);
        nodeRegistry.set(nodeId, node);
        if (!node.unregisterInteract) {
            try {
                events?.emit?.('viccs:worldDrops:register', {
                    id: `node:${nodeId}`,
                    label: node.label,
                    kind: 'node',
                    itemId: variant.itemId || null,
                    pos: { x: pos.x, y: pos.y, z: pos.z },
                });
            } catch (_) {}
        }
        return node;
    }

    function handleSpellCastOnNodes(payload) {
        if (config?.featureToggles?.enableProceduralResources === false) return false;
        const player = payload?.player || resolveOnlinePlayer?.(payload?.playerId);
        if (!player || player.connected === false || !player.position) return false;

        const spellName = String(payload?.spell || payload?.name || '').trim().toLowerCase();
        if (!spellName) return false;

        const vw = Number(player.virtualWorld) || 0;
        const origin = payload?.cast?.wand || player.position;
        const aimYaw = Number(payload?.cast?.aimYaw);
        const hasAimYaw = Number.isFinite(aimYaw);
        const rad = (hasAimYaw ? aimYaw : 0) * (Math.PI / 180);
        const fx = Math.cos(rad);
        const fy = Math.sin(rad);

        let bestNode = null;
        let bestDist = Infinity;

        for (const node of nodeRegistry.values()) {
            if (node.harvestInFlight) continue;
            if (node.virtualWorld !== vw) continue;
            if (node.harvestMethod !== 'spell' && node.harvestMethod !== 'spell_or_interact') continue;
            if (normalizeLootKey(node.variant?.itemId) === 'moonstone') continue;
            if (node.requiredSpells.length > 0 && !node.requiredSpells.includes(spellName)) continue;

            const dist = distance3D(origin, node.position);
            if (dist > 1400) continue;

            if (hasAimYaw && dist > 220) {
                const dx = node.position.x - origin.x;
                const dy = node.position.y - origin.y;
                const h = Math.hypot(dx, dy) || 1;
                const dot = ((dx * fx) + (dy * fy)) / h;
                if (dot < 0.55) continue;
            }

            if (dist < bestDist) {
                bestDist = dist;
                bestNode = node;
            }
        }

        if (!bestNode) return false;

        bestNode.hitsRemaining -= 1;
        if (bestNode.hitsRemaining <= 0) {
            void completeNodeHarvest(bestNode, player);
        } else {
            const viccsUi = getOptApi?.('viccs-ui');
            viccsUi?.audioCue?.(player, 'uiClick', 1.0);
            viccsUi?.notify?.(player, {
                title: bestNode.label,
                description: `Golpe mágico aplicado (${bestNode.hitsRequired - bestNode.hitsRemaining}/${bestNode.hitsRequired}).`,
                tone: 'inform',
                duration: 1800,
            });
        }
        return true;
    }

    function hibernateZone(zoneId) {
        const zState = zoneStates.get(zoneId);
        if (!zState) return;

        for (const spMap of zState.mobsBySpawner.values()) {
            for (const mob of Array.from(spMap.values())) {
                destroyMobEntry(mob);
            }
        }
        zState.mobsBySpawner.clear();
        zState.mobRespawnAt.clear();

        for (const poolMap of zState.nodesByPool.values()) {
            for (const node of Array.from(poolMap.values())) {
                destroyNodeEntry(node, false);
            }
        }
        zState.nodesByPool.clear();
        zState.nodeRespawnAt.clear();
        zState.active = false;
    }

    async function populateZone(zone, nearPlayer, now) {
        const zState = getZoneState(zone.zoneId);
        zState.active = true;
        zState.lastNearAt = now;

        const worldHour = getCurrentWorldHour();

        // 1. Mobs procedurais
        if (config?.featureToggles?.enableProceduralMobs !== false && Array.isArray(zone.proceduralMobs)) {
            for (const spawner of zone.proceduralMobs) {
                const spMap = zState.mobsBySpawner.get(spawner.spawnerId) || new Map();
                const currentCount = spMap.size;

                if (!isTimeWindowActive(spawner.activeTime, worldHour)) {
                    for (const mob of Array.from(spMap.values())) destroyMobEntry(mob);
                    continue;
                }

                // Consome fila de respawns prontos
                const queue = (zState.mobRespawnAt.get(spawner.spawnerId) || []).filter((ts) => ts > now);
                zState.mobRespawnAt.set(spawner.spawnerId, queue);

                const targetTotal = Math.max(0, Number(spawner.maxAlive) || 0);
                const pendingRespawns = queue.length;
                const needed = Math.max(0, targetTotal - currentCount - pendingRespawns);
                if (needed <= 0) continue;

                const spawnKey = `mob:${spawner.spawnerId}`;
                if (zState.pendingSpawns.has(spawnKey)) continue;
                zState.pendingSpawns.add(spawnKey);
                try {
                    const existingPositions = Array.from(spMap.values()).map((m) => m.position);
                    const pos = await resolveGroundedPoint(zone, nearPlayer, existingPositions, 200, { groundOffset: 2 });
                    if (pos && zoneManager.getZone(zone.zoneId)?.enabled !== false) {
                        spawnProceduralMob(zone, spawner, pos, nearPlayer);
                    }
                } finally {
                    zState.pendingSpawns.delete(spawnKey);
                }
            }
        }

        // 2. Recursos & minérios procedurais
        if (config?.featureToggles?.enableProceduralResources !== false && Array.isArray(zone.proceduralResources)) {
            for (const pool of zone.proceduralResources) {
                const poolMap = zState.nodesByPool.get(pool.nodePoolId) || new Map();
                const currentCount = poolMap.size;

                const queue = (zState.nodeRespawnAt.get(pool.nodePoolId) || []).filter((ts) => ts > now);
                zState.nodeRespawnAt.set(pool.nodePoolId, queue);

                const targetTotal = Math.max(0, Number(pool.maxNodes) || 0);
                const needed = Math.max(0, targetTotal - currentCount - queue.length);
                if (needed <= 0) continue;

                const spawnKey = `node:${pool.nodePoolId}`;
                if (zState.pendingSpawns.has(spawnKey)) continue;
                zState.pendingSpawns.add(spawnKey);
                try {
                    const existingPositions = Array.from(poolMap.values()).map((n) => n.position);
                    const pos = await resolveGroundedPoint(zone, nearPlayer, existingPositions, pool.minSpacingUnits || 350, { groundOffset: -4 });
                    if (pos && zoneManager.getZone(zone.zoneId)?.enabled !== false) {
                        spawnProceduralResourceNode(zone, pool, pos);
                    }
                } finally {
                    zState.pendingSpawns.delete(spawnKey);
                }
            }
        }
    }

    async function tickProcedural(onlinePlayers = []) {
        if (tickInFlight || config?.featureToggles?.enabled === false) return;
        tickInFlight = true;
        const now = Date.now();
        const despawnDelay = Math.max(5000, Number(config?.engine?.despawnEmptyZoneDelayMs) || 30000);

        try {
            const nearbyZonePlayers = new Map();

            for (const player of onlinePlayers) {
                if (!player || player.connected === false || !player.position) continue;
                const vw = Number(player.virtualWorld) || 0;
                const nearZones = zoneManager.grid.queryNearby(player.position.x, player.position.y, vw, 1);
                for (const zone of nearZones) {
                    if (!zone || zone.enabled === false) continue;
                    const hasProcedural = (zone.proceduralMobs?.length || 0) > 0 || (zone.proceduralResources?.length || 0) > 0;
                    if (!hasProcedural) continue;
                    if (!nearbyZonePlayers.has(zone.zoneId)) {
                        nearbyZonePlayers.set(zone.zoneId, player);
                    }
                }
            }

            // Ativa ou atualiza zonas próximas
            for (const [zoneId, nearPlayer] of nearbyZonePlayers.entries()) {
                const zone = zoneManager.getZone(zoneId);
                if (zone && zone.enabled !== false) {
                    await populateZone(zone, nearPlayer, now);
                }
            }

            // Hiberna zonas vazias após despawnEmptyZoneDelayMs
            for (const [zoneId, zState] of Array.from(zoneStates.entries())) {
                if (!zState.active) continue;
                if (nearbyZonePlayers.has(zoneId)) continue;
                const zone = zoneManager.getZone(zoneId);
                if (!zone || zone.enabled === false || (now - zState.lastNearAt) >= despawnDelay) {
                    hibernateZone(zoneId);
                }
            }
        } finally {
            tickInFlight = false;
        }
    }

    function getZoneRuntimeStats(zoneId) {
        const zone = zoneManager.getZone(zoneId);
        const zState = zoneStates.get(zoneId);
        let mobsAlive = 0;
        let mobsMax = 0;
        let nodesAlive = 0;
        let nodesMax = 0;

        if (zone) {
            for (const s of (zone.proceduralMobs || [])) mobsMax += Number(s.maxAlive) || 0;
            for (const r of (zone.proceduralResources || [])) nodesMax += Number(r.maxNodes) || 0;
        }
        if (zState) {
            for (const spMap of zState.mobsBySpawner.values()) mobsAlive += spMap.size;
            for (const poolMap of zState.nodesByPool.values()) nodesAlive += poolMap.size;
        }

        return {
            active: Boolean(zState?.active),
            mobsAlive,
            mobsMax,
            nodesAlive,
            nodesMax,
            playersInside: zoneManager.getZonePlayerCount(zoneId),
        };
    }

    function getActiveNodesSnapshot(zoneIdFilter = null) {
        const filter = zoneIdFilter ? String(zoneIdFilter) : null;
        const hmpNpcs = getOptApi?.('hmp-npcs');
        const nodes = [];

        for (const node of nodeRegistry.values()) {
            if (filter && node.zoneId !== filter) continue;
            const zone = zoneManager.getZone(node.zoneId);
            nodes.push({
                kind: 'resource',
                id: node.nodeId,
                zoneId: node.zoneId,
                zoneLabel: zone?.label || node.zoneId,
                poolId: node.nodePoolId,
                label: node.label || 'Recurso Arcano',
                itemId: node.variant?.itemId || '',
                hitsRemaining: node.hitsRemaining,
                hitsRequired: node.hitsRequired,
                harvestMethod: node.harvestMethod,
                position: node.position,
                virtualWorld: node.virtualWorld || 0,
            });
        }

        for (const mob of npcToMobEntry.values()) {
            if (filter && mob.zoneId !== filter) continue;
            const zone = zoneManager.getZone(mob.zoneId);
            let livePos = mob.position;
            try {
                if (mob.ownedViaHmp && typeof hmpNpcs?.get === 'function') {
                    const snap = hmpNpcs.get(mob.npcId);
                    if (snap?.position) livePos = snap.position;
                }
            } catch (_) {}
            nodes.push({
                kind: 'mob',
                id: `mob_${mob.npcId}`,
                npcId: mob.npcId,
                zoneId: mob.zoneId,
                zoneLabel: zone?.label || mob.zoneId,
                spawnerId: mob.spawnerId,
                label: mob.displayName || mob.archetypeId,
                archetypeId: mob.archetypeId,
                level: mob.level || 1,
                position: livePos,
                virtualWorld: Number(zone?.virtualWorld) || 0,
            });
        }

        return {
            ts: Date.now(),
            nodes,
        };
    }

    function cleanup() {
        for (const pending of pendingGroundTraces.values()) {
            clearTimeout(pending.timer);
            try { pending.resolve(pending.fallback || []); } catch (_) {}
        }
        pendingGroundTraces.clear();

        for (const zoneId of Array.from(zoneStates.keys())) {
            hibernateZone(zoneId);
        }
        zoneStates.clear();
        npcToMobEntry.clear();
        nodeRegistry.clear();
    }

    return {
        tickProcedural,
        hibernateZone,
        onNpcDamaged,
        onNpcDied,
        handleSpellCastOnNodes,
        handleGroundTraceResult,
        getZoneRuntimeStats,
        getActiveNodesSnapshot,
        getCurrentWorldHour,
        getCurrentSeasonContext,
        cleanup,
        pickWeightedVariant,
        rollLootTable,
        grantInventoryItems,
        giveInventoryItems,
    };
}

module.exports = {
    createProceduralEngine,
    pickWeightedVariant,
    rollLootTable,
    isTimeWindowActive,
};

