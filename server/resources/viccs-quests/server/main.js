// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Quests, Terms, Diagon Shops & Portkey Server
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    QUEST_IDS,
    isTermsAcceptedForVersion,
    evaluateMaterialSteps,
    buildInventoryCountMap,
    validateProximity,
    resolveQuestView,
    parseTermsDecisionPayload,
    applyCentralLocationsToQuestConfig,
    buildQuestMapData,
    buildLocationInteractionsCatalog,
    buildQuestRewardPayload,
    planOllivandersStageMove,
    sanitizeWandSelectionPayload,
    buildPersonalizedWandSummary,
    buildOllivandersMinigamePayload,
} = require('./service');
const { createDatabase } = require('./database');
const { createQuestManager } = require('./quest-editor-service');

const RESOURCE_NAME = 'viccs-quests';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const Inventory = Imports.get('hmp-inventory');
const Banking = Imports.get('hmp-banking');
const Shops = Imports.get('hmp-shops');
const Interact = Imports.get('hmp-interact');
const Blips = Imports.get('hmp-blips');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const ViccsEconomy = ViccsCore.safeImport ? ViccsCore.safeImport('viccs-economy') : Imports.get('viccs-economy');
const ViccsChars = ViccsCore.safeImport ? ViccsCore.safeImport('viccs-characters') : Imports.get('viccs-characters');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}
try {
    const centralLocs = ViccsCore.locations?.load?.({}) || {};
    config = applyCentralLocationsToQuestConfig(config, centralLocs);
} catch (error) {
    logger.warn(`Erro ao mesclar viccs-locations em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}
try {
    if (ViccsEconomy?.catalog?.applyToQuestConfig) {
        config = ViccsEconomy.catalog.applyToQuestConfig(config);
    }
} catch (error) {
    logger.warn(`Erro ao aplicar viccs-economy em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}

const database = createDatabase({ mysql: MySQL, logger });
const questManager = createQuestManager({
    database,
    config,
    viccsCore: ViccsCore,
    logger,
});

async function hasQuestsManageAccess(player) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador indisponível.' };
    try {
        const adminApi = ViccsCore.ecosystem?.getApi?.('viccs-admin') || Imports.get('viccs-admin');
        if (adminApi?.permissions?.getAccess) {
            const access = await adminApi.permissions.getAccess(player);
            const caps = Array.isArray(access?.capabilities) ? access.capabilities : [];
            const ok = Boolean(access?.allowed && (access.isBootstrapped || caps.includes('admin.quests.manage')));
            return ok
                ? { ok: true, access }
                : { ok: false, reason: 'Acesso restrito a Admin e Super Admin.' };
        }
    } catch (_) {}
    try {
        if (ViccsCore?.roles?.getPlayerRoleInfo) {
            const info = await ViccsCore.roles.getPlayerRoleInfo(player);
            const ok = info?.roleKey === 'admin' || info?.roleKey === 'super_admin';
            return ok
                ? { ok: true, access: info }
                : { ok: false, reason: 'Acesso restrito a Admin e Super Admin.' };
        }
    } catch (_) {}
    return { ok: false, reason: 'Acesso restrito a Admin e Super Admin.' };
}

function getQuestEditorActor(player) {
    const ch = Core.characters?.active ? Core.characters.active(player) : null;
    return {
        characterId: Number(ch?.id || 0) || null,
        name: String(ch?.name || player?.nickname || `Staff #${player?.id || '?'}`),
        nickname: String(player?.nickname || ''),
    };
}

function listBuilderDialoguesSafe() {
    try {
        const bApi = ViccsCore.ecosystem?.getApi?.('viccs-builder') || Imports.get('viccs-builder');
        if (bApi?.dialogues?.list) {
            const rows = bApi.dialogues.list() || [];
            return rows.map((d) => ({ id: String(d.dialogueId || d.id || ''), label: String(d.label || d.dialogueId || d.id || '') })).filter((d) => d.id);
        }
    } catch (_) {}
    return [];
}

async function emitQuestEditorState(player) {
    const [quests, dialogues] = await Promise.all([
        questManager.listQuests(),
        Promise.resolve(listBuilderDialoguesSafe()),
    ]);
    try {
        player.emit('viccs:quests:editor:state', JSON.stringify({
            quests,
            builderDialogues: dialogues,
            xpPolicy: questManager.resolveXpPolicy(),
        }));
    } catch (_) {}
}

async function openQuestEditorForPlayer(player) {
    const perm = await hasQuestsManageAccess(player);
    if (!perm.ok) {
        ViccsUi?.notify?.(player, { title: 'Gestão de Quests', message: perm.reason, tone: 'warning' });
        return { ok: false, reason: perm.reason };
    }
    const [quests, dialogues] = await Promise.all([
        questManager.listQuests(),
        Promise.resolve(listBuilderDialoguesSafe()),
    ]);
    try {
        player.emit('viccs:quests:editor:open', JSON.stringify({
            quests,
            builderDialogues: dialogues,
            xpPolicy: questManager.resolveXpPolicy(),
        }));
    } catch (_) {}
    return { ok: true };
}
const stateCacheByChar = new Map();
const prevCompletedMaterialsByChar = new Map();
const openedLetterChars = new Set();
const playedWandCutsceneChars = new Set();
const activeOllivandersSessions = new Map();
const portkeyTravelPending = new Set();
const pendingLondonTermsPlayers = new Set();
const actionLimiter = Hmp.rateLimit.create({ limit: 10, windowMs: 4000 });
const disposers = [];
let ready = false;

const DEFAULT_QUEST_MEDIA_CONFIG = Object.freeze({
    questsAudio: {
        enabled: true,
        questAccepted: 'UI_OwlMail_Envelope_Open',
        questStep: 'fgb_magic_item_pickup_Play',
        questCompleted: 'fgb_magic_item_pickup_Play',
        wandAcquired: 'fgb_magic_item_pickup_Play',
        wandPickup: 'fgb_magic_item_pickup_Play',
        portkeyActivated: 'accio_cast',
    },
    questsVfx: {
        enabled: true,
        wandAcquireVfx: '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle',
        wandSparkleVfx: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
        questCompleteVfx: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
        questBannerVfx: '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local',
    },
});

function loadQuestMediaConfig() {
    try {
        const loaded = Hmp.config?.load?.('data/viccs-notifications.json', {
            cwd: process.cwd(),
            defaults: DEFAULT_QUEST_MEDIA_CONFIG,
        });
        return {
            questsAudio: {
                ...DEFAULT_QUEST_MEDIA_CONFIG.questsAudio,
                ...(loaded?.questsAudio || {}),
            },
            questsVfx: {
                ...DEFAULT_QUEST_MEDIA_CONFIG.questsVfx,
                ...(loaded?.questsVfx || {}),
            },
        };
    } catch (_) {
        return {
            questsAudio: { ...DEFAULT_QUEST_MEDIA_CONFIG.questsAudio },
            questsVfx: { ...DEFAULT_QUEST_MEDIA_CONFIG.questsVfx },
        };
    }
}

const questMediaConfig = loadQuestMediaConfig();

function getQuestXpPolicy() {
    const xpCfg = typeof ViccsCore?.xp?.getConfig === 'function' ? ViccsCore.xp.getConfig() : null;
    const defaultAmount = Math.max(1, Math.trunc(Number(xpCfg?.sources?.quest_completed?.defaultAmount) || 80));
    const maxQuestXp = Math.max(10, Math.trunc(Number(xpCfg?.limits?.maxQuestXp) || 500));
    const maxStepXp = Math.max(5, Math.trunc(Number(xpCfg?.limits?.maxStepXp) || 200));
    return { defaultAmount, maxQuestXp, maxStepXp };
}

function resolveQuestXpAmount(rawValue, scope = 'quest') {
    const policy = getQuestXpPolicy();
    const cap = scope === 'step' ? policy.maxStepXp : policy.maxQuestXp;
    const n = rawValue === undefined || rawValue === null || rawValue === ''
        ? policy.defaultAmount
        : Math.trunc(Number(rawValue) || 0);
    if (!Number.isFinite(n) || n <= 0) return Math.min(cap, policy.defaultAmount);
    return Math.min(cap, n);
}

async function grantQuestXpIdempotent(player, characterId, questId, rawAmount, reason, scope = 'quest') {
    if (!ViccsCore?.xp?.grant || !characterId) return { ok: false, amount: 0, duplicate: false };
    const amount = resolveQuestXpAmount(rawAmount, scope);
    try {
        const res = await ViccsCore.xp.grant({
            characterId,
            player,
            source: 'quest_completed',
            amount,
            reference: `quest:${characterId}:${questId}`,
            reason: String(reason || `Conclusão da missão ${questId}`).slice(0, 220),
            metadata: { questId, scope },
        });
        return {
            ok: Boolean(res?.ok),
            duplicate: Boolean(res?.duplicate),
            amount: res?.granted ? amount : 0,
            configuredAmount: amount,
        };
    } catch (_) {
        return { ok: false, amount: 0, duplicate: false, configuredAmount: amount };
    }
}

function emitQuestAudio(player, audioKey) {
    if (!player || player.connected === false) return false;
    const cfg = questMediaConfig.questsAudio || {};
    if (cfg.enabled === false) return false;
    const rawEvent = String(cfg[audioKey] || audioKey || '').trim();
    const wwiseEvent = rawEvent.toLowerCase() === 'com_38_chest_appearing_stinger'
        ? 'fgb_magic_item_pickup_Play'
        : rawEvent;
    if (!wwiseEvent) return false;
    try {
        ViccsUi?.audioCue?.(player, wwiseEvent, 3);
    } catch (_) { }
    try {
        player.emit?.('viccs:quests:sfx', JSON.stringify({ event: wwiseEvent, key: audioKey }));
        return true;
    } catch (_) {
        return false;
    }
}

function emitQuestVfx(player, vfxKey, durationMs = 2800) {
    if (!player || player.connected === false) return false;
    const cfg = questMediaConfig.questsVfx || {};
    if (cfg.enabled === false) return false;
    const assetPath = String(cfg[vfxKey] || vfxKey || '').trim();
    if (!assetPath) return false;
    try {
        player.emit?.('viccs:quests:vfx', JSON.stringify({ assetPath, durationMs, key: vfxKey }));
        return true;
    } catch (_) {
        return false;
    }
}

async function emitQuestBanner(player, { variant = 'complete', eyebrow, title, subtitle, icon, durationMs } = {}) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return false;
    const house = await resolvePlayerHouseTheme(player);
    try {
        player.emit('viccs:quests:banner', JSON.stringify({
            variant,
            house,
            eyebrow,
            title,
            subtitle,
            icon,
            durationMs,
        }));
        return true;
    } catch (_) {
        return false;
    }
}

function getPlayerAreaId(player) {
    try {
        const loc = typeof player?.location === 'function' ? player.location() : null;
        return loc?.areaId || player?.areaId || null;
    } catch (_) {
        return null;
    }
}

function travelPlayerToConfiguredLocation(player, dest) {
    if (!player || !dest?.position) return false;
    try {
        if (typeof dest.virtualWorld === 'number' && typeof player.setVirtualWorld === 'function') {
            player.setVirtualWorld(dest.virtualWorld);
        }
        const currentArea = getPlayerAreaId(player);
        const sameArea = currentArea && dest.areaId && String(currentArea).toLowerCase() === String(dest.areaId).toLowerCase();
        if (sameArea && typeof player.teleport === 'function') {
            player.teleport({ ...dest.position }, dest.yaw);
            return true;
        }
        const mapTarget = String(dest.map || dest.areaId || '').trim();
        if (mapTarget && typeof player.travelToMap === 'function') {
            player.travelToMap(mapTarget, {
                position: { ...dest.position },
                yaw: dest.yaw,
            });
            return true;
        }
        if (typeof player.teleport === 'function') {
            player.teleport({ ...dest.position }, dest.yaw);
            return true;
        }
    } catch (err) {
        logger.warn(`Falha ao viajar para ${dest?.label || dest?.areaId}: ${err instanceof Error ? err.message : String(err)}`);
    }
    return false;
}

async function getRealInventory(player) {
    if (!player || !Inventory?.inventory?.get) return null;
    try {
        return await Inventory.inventory.get(player);
    } catch (_) {
        return null;
    }
}

function getCharsApi() {
    return ViccsCore.ecosystem?.getApi?.('viccs-characters') || ViccsChars || null;
}

function listConnectedPlayers() {
    try {
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
            return PlayerManager.getAll().filter((p) => p && p.connected !== false);
        }
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.all === 'function') {
            return PlayerManager.all().filter((p) => p && p.connected !== false);
        }
    } catch (_) { }
    return [];
}

async function getCanonicalWandSafe(characterId) {
    const cid = Number(characterId);
    if (!cid) return null;
    try {
        const chars = getCharsApi();
        if (chars?.wands?.get) {
            return await chars.wands.get(cid);
        }
    } catch (_) { }
    return null;
}

async function buildFullState(player, characterId, options = {}) {
    const cid = Number(characterId);
    if (!cid) return null;

    const [termsRow, questRow, invPayload, canonicalWand] = await Promise.all([
        database.getTerms(cid),
        database.ensureQuestRow(cid),
        player ? getRealInventory(player) : Promise.resolve(null),
        getCanonicalWandSafe(cid),
    ]);

    const termsRequiredVersion = String(config.terms?.version || '2026.12');
    const termsAccepted = config.featureToggles?.requireTermsAcceptance === false
        ? true
        : isTermsAcceptedForVersion(termsRow, termsRequiredVersion);

    let activeQuestRow = questRow;
    const materialsConfig = (config.items?.materials || []).map((mat) => {
        if (mat?.item === 'diagon_apprentice_wand' && canonicalWand?.ollivanders_completed_at) {
            const wWood = canonicalWand.ingame_wood || canonicalWand.wood;
            return {
                ...mat,
                label: wWood ? `Varinha Pessoal (${wWood})` : mat.label,
            };
        }
        return mat;
    });
    const suppressFeedback = Boolean(options?.suppressCompletionFeedback || (player && activeOllivandersSessions.has(player.id)));

    if (player && invPayload && activeQuestRow?.q1_completed_at && !activeQuestRow?.q3_completed_at) {
        const invCounts = buildInventoryCountMap(invPayload);
        const evalRes = evaluateMaterialSteps(materialsConfig, invCounts);
        const prevCompleted = prevCompletedMaterialsByChar.has(cid)
            ? prevCompletedMaterialsByChar.get(cid)
            : evalRes.completedCount;
        prevCompletedMaterialsByChar.set(cid, evalRes.completedCount);

        if (!suppressFeedback && evalRes.completedCount > prevCompleted && !evalRes.allCompleted) {
            emitQuestAudio(player, 'questStep');
            emitQuestVfx(player, 'questBannerVfx', 2200);
        }

        if (evalRes.allCompleted && !activeQuestRow.q2_completed_at && !suppressFeedback) {
            activeQuestRow = await database.setQ2CompletedState(cid, true);
            const q2Xp = await grantQuestXpIdempotent(player, cid, 'q2', config.rewards?.quest2Xp, 'Recompensa Quest 2: Materiais do 1º Ano', 'quest');
            emitQuestAudio(player, 'questCompleted');
            emitQuestVfx(player, 'questCompleteVfx', 2800);
            void emitQuestBanner(player, {
                variant: 'complete',
                eyebrow: 'Missão 2 Concluída',
                title: 'Materiais do 1º Ano',
                subtitle: q2Xp.amount > 0
                    ? `Todos os materiais escolares foram reunidos no Beco Diagonal (+${q2Xp.amount} XP).`
                    : 'Todos os materiais escolares foram reunidos no Beco Diagonal.',
            });
            ViccsUi?.notify?.(player, {
                title: 'Materiais Reunidos!',
                message: q2Xp.amount > 0
                    ? `Todos os materiais foram confirmados (+${q2Xp.amount} XP). Siga para o balcão de Gringotts no Beco Diagonal.`
                    : 'Todos os materiais foram confirmados. Siga para o balcão de Gringotts no Beco Diagonal.',
                tone: 'success',
            });
        } else if (!evalRes.allCompleted && activeQuestRow.q2_completed_at) {
            activeQuestRow = await database.setQ2CompletedState(cid, false);
            if (!suppressFeedback) {
                ViccsUi?.notify?.(player, {
                    title: 'Objetivo Atualizado',
                    message: 'Um ou mais materiais escolares saíram do inventário. Adquira-os novamente.',
                    tone: 'warning',
                });
            }
        }
    }

    const resolved = resolveQuestView({
        questRow: activeQuestRow,
        termsAccepted,
        materialsConfig,
        inventoryPayload: invPayload,
    });

    const { activeTarget, questMarkers } = buildQuestMapData(resolved, config);

    const full = {
        characterId: cid,
        termsVersion: termsRequiredVersion,
        termsAcceptedAt: termsRow?.accepted_at || null,
        activeTarget,
        questMarkers,
        rewardPreviewXp: {
            q1: resolveQuestXpAmount(config.rewards?.quest1Xp, 'quest'),
            q2: resolveQuestXpAmount(config.rewards?.quest2Xp, 'quest'),
            q3: resolveQuestXpAmount(config.rewards?.quest3Xp, 'quest'),
        },
        ...resolved,
    };
    stateCacheByChar.set(cid, full);
    return full;
}

function syncPlayerQuestBlip(player, fullState) {
    if (!player || player.connected === false) return;
    if (config.featureToggles?.registerWorldMarkers === false || !Blips?.markers?.upsert) return;
    const blipId = `active_quest_player_${player.id}`;
    const target = fullState?.activeTarget;
    if (!target?.position || !Number.isFinite(Number(target.position.x)) || !Number.isFinite(Number(target.position.y))) {
        try { void Blips.markers.remove?.(blipId)?.catch?.(() => {}); } catch (_) {}
        return;
    }
    try {
        void Blips.markers.upsert({
            resource: RESOURCE_NAME,
            id: blipId,
            kind: 'marker',
            position: target.position,
            areaId: target.areaId || 'Sil_LondonDungeon_DungeonMap',
            virtualWorld: 0,
            label: `[Missão] ${target.label || fullState?.activeQuest?.title || 'Objetivo'}`,
            icon: 'UI_T_MiniMap_Waypoint',
            showOnHud: true,
            showDistance: true,
            ttl: 0,
            audience: [player],
        }).catch(() => {});
    } catch (_) {}
}

function syncGringottsBlipForPlayer(player, fullState) {
    if (!player || player.connected === false || !Blips?.markers?.upsert) return;
    const blipId = `gringotts_counter_blip_${player.id}`;
    const counter = config.locations?.gringottsCounter;
    const shouldShow = Boolean(
        config.featureToggles?.registerWorldMarkers !== false
        && counter?.position
        && fullState?.termsAccepted
        && fullState?.q1Done
        && fullState?.q2Done
        && fullState?.materialsReady
        && !fullState?.q3Done,
    );
    if (!shouldShow) {
        try { void Blips.markers.remove?.(blipId)?.catch?.(() => {}); } catch (_) {}
        return;
    }
    try {
        void Blips.markers.upsert({
            resource: RESOURCE_NAME,
            id: blipId,
            kind: 'marker',
            position: counter.position,
            areaId: counter.areaId,
            virtualWorld: Number(counter.virtualWorld ?? 0),
            label: counter.label || 'Gringotts — Bolsa de Estudante',
            icon: 'UI_T_MiniMap_Waypoint',
            showOnHud: true,
            showDistance: true,
            ttl: 0,
            audience: [player],
        }).catch((err) => {
            logger.warn(`Erro ao registrar blip de Gringotts: ${err instanceof Error ? err.message : String(err)}`);
        });
    } catch (_) {}
}

function clearPlayerQuestBlip(playerId) {
    const pid = Number(playerId);
    if (!pid || !Blips?.markers?.remove) return;
    try { void Blips.markers.remove(`active_quest_player_${pid}`)?.catch?.(() => {}); } catch (_) {}
    try { void Blips.markers.remove(`gringotts_counter_blip_${pid}`)?.catch?.(() => {}); } catch (_) {}
}

function emitQuestStateToClient(player, fullState) {
    if (!player || player.connected === false || !fullState) return;
    syncPlayerQuestBlip(player, fullState);
    syncGringottsBlipForPlayer(player, fullState);
    try {
        player.emit('viccs:quests:state', JSON.stringify(fullState));
    } catch (_) {}
    try {
        Events.emit('viccs:quests:updated', {
            playerId: player.id,
            characterId: fullState.characterId,
            state: fullState,
        });
    } catch (_) {}
}

async function openTermsModalForPlayer(player) {
    if (!player || player.connected === false) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    const state = await buildFullState(player, char.id);
    player.emit('viccs:quests:terms:open', JSON.stringify({
        terms: config.terms || {},
        accepted: Boolean(state?.termsAccepted),
        characterName: char.name || player.nickname || 'Bruxo(a)',
    }));
}

async function openInstructionsLetterForPlayer(player) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador indisponível.' };
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Personagem ativo não encontrado.' };

    const state = await buildFullState(player, char.id);
    if (!state?.termsAccepted) {
        ViccsUi?.notify?.(player, {
            title: 'Termos Pendentes',
            message: 'Aceite os Termos de Uso antes de prosseguir com a Carta de Instruções.',
            tone: 'warning',
        });
        await openTermsModalForPlayer(player);
        return { ok: false, reason: 'Termos de Uso pendentes.' };
    }

    const hasLetter = await Inventory.inventory.has(player, 'instructions_letter', 1);
    if (!hasLetter) {
        return { ok: false, reason: 'Você precisa da Carta de Instruções no inventário.' };
    }

    openedLetterChars.add(char.id);
    try { Inventory?.ui?.close?.(player); } catch (_) {}
    try { player.emit('hmp-inventory:close', '{}'); } catch (_) {}
    const materials = (config.items?.materials || []).map((m) => ({
        label: m.label,
        buyPrice: m.buyPrice,
    }));

    player.emit('viccs:quests:letter:open', JSON.stringify({
        characterName: char.name || player.nickname || 'Bruxo(a)',
        rewardGalleons: Number(config.rewards?.quest1Galleons) || 40,
        rewardXp: resolveQuestXpAmount(config.rewards?.quest1Xp, 'quest'),
        q1Done: Boolean(state.q1Done),
        materials,
    }));
    return { ok: true };
}

async function resolvePlayerHouseTheme(player) {
    try {
        const houses = Imports.get('hmp-houses');
        const mem = houses?.membership?.get ? await houses.membership.get(player) : null;
        if (mem?.house) return String(mem.house).toLowerCase();
    } catch (_) { }
    return 'gryffindor';
}

async function emitQuestRewardNotification(player, payload = {}) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return false;
    const house = payload.house || await resolvePlayerHouseTheme(player);
    const body = buildQuestRewardPayload({ ...payload, house });
    const rawSound = String(payload.sound || 'fgb_magic_item_pickup_Play').trim();
    const safeSound = rawSound.toLowerCase() === 'com_38_chest_appearing_stinger'
        ? 'fgb_magic_item_pickup_Play'
        : rawSound;
    try {
        ViccsUi?.audioCue?.(player, safeSound, 3);
    } catch (_) { }
    try {
        player.emit('viccs:quests:reward:show', JSON.stringify(body));
        return true;
    } catch (_) {
        return false;
    }
}

const pendingHogsmeadeArrivalByPlayer = new Map();

function clearPendingHogsmeadeArrival(playerId) {
    const entry = pendingHogsmeadeArrivalByPlayer.get(playerId);
    if (entry?.fallbackTimer) clearTimeout(entry.fallbackTimer);
    pendingHogsmeadeArrivalByPlayer.delete(playerId);
}

function finalizeHogsmeadeArrival(player) {
    if (!player || player.connected === false) return false;
    const entry = pendingHogsmeadeArrivalByPlayer.get(player.id);
    if (!entry || entry.finalized) return false;
    entry.finalized = true;
    clearPendingHogsmeadeArrival(player.id);

    const { isFirstArrival } = entry;
    setTimeout(() => {
        if (!player || player.connected === false) return;
        try {
            ViccsUi?.fade?.(player, {
                direction: 'out',
                durationMs: 650,
                eyebrow: 'Estação de Hogsmeade',
                caption: 'Jornada Inicial Concluída',
            });
        } catch (_) {}
        ViccsUi?.notify?.(player, {
            title: 'Estação de Hogsmeade',
            message: 'Você chegou a Hogsmeade! Quando quiser seguir ao Salão Principal, use o Livro [ESC].',
            tone: 'success',
            duration: 7500,
        });
        if (isFirstArrival) {
            emitQuestAudio(player, 'questCompleted');
            emitQuestVfx(player, 'questCompleteVfx', 3200);
            emitQuestVfx(player, 'wandSparkleVfx', 3500);
            void emitQuestBanner(player, {
                variant: 'complete',
                eyebrow: 'Parte I · Beco Diagonal → Hogsmeade',
                title: 'Jornada Inicial Concluída',
                subtitle: 'Você chegou a Hogsmeade e está pronto para sua vida em Hogwarts!',
                durationMs: 4400,
            });
        }
    }, 450);
    return true;
}

async function handlePortkeyUse(player) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador offline.' };
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.' };
    if (portkeyTravelPending.has(char.id)) return { ok: false, reason: 'Chave de Portal já em ativação.' };

    const state = await buildFullState(player, char.id);
    if (!state?.q3Done) {
        ViccsUi?.notify?.(player, {
            title: 'Chave de Portal Inativa',
            message: 'Conclua o atendimento em Gringotts antes de ativar a Chave de Portal.',
            tone: 'warning',
        });
        return { ok: false, reason: 'Quest 3 ainda não concluída.' };
    }

    const hasPortkey = await Inventory.inventory.has(player, 'portkey_hogsmeade', 1);
    if (!hasPortkey) {
        return { ok: false, reason: 'Você não possui a Chave de Portal no inventário.' };
    }

    const dest = config.locations?.hogsmeadeStation;
    if (!dest?.position) {
        return { ok: false, reason: 'Destino da Estação de Hogsmeade não configurado.' };
    }

    const isFirstArrival = !state.portkeyUsed;

    portkeyTravelPending.add(char.id);
    try { Inventory?.ui?.close?.(player); } catch (_) {}
    try { player.emit('hmp-inventory:close', '{}'); } catch (_) {}
    emitQuestAudio(player, 'portkeyActivated');
    emitQuestVfx(player, 'questCompleteVfx', 2400);
    try {
        ViccsUi?.fade?.(player, {
            direction: 'in',
            durationMs: 550,
            eyebrow: 'Chave de Portal Ativada',
            caption: 'Aparatando rumo à Estação de Trem de Hogsmeade...',
        });
    } catch (_) {}

    setTimeout(() => {
        portkeyTravelPending.delete(char.id);
        if (!player || player.connected === false) return;

        void (async () => {
            await database.markPortkeyUsed(char.id);
            const refreshed = await buildFullState(player, char.id);
            emitQuestStateToClient(player, refreshed);

            clearPendingHogsmeadeArrival(player.id);
            const arrivalState = {
                charId: char.id,
                isFirstArrival,
                finalized: false,
                fallbackTimer: setTimeout(() => {
                    if (player && player.connected !== false) {
                        finalizeHogsmeadeArrival(player);
                    } else {
                        clearPendingHogsmeadeArrival(player.id);
                    }
                }, 14000),
            };
            pendingHogsmeadeArrivalByPlayer.set(player.id, arrivalState);

            const currentLoc = typeof player.location === 'function' ? player.location() : null;
            const alreadyOverland = String(currentLoc?.areaId || '').toLowerCase() === 'overland';
            travelPlayerToConfiguredLocation(player, dest);
            if (alreadyOverland) {
                finalizeHogsmeadeArrival(player);
            }
        })().catch((err) => {
            clearPendingHogsmeadeArrival(player.id);
            try { ViccsUi?.fade?.(player, { direction: 'out', durationMs: 350 }); } catch (_) {}
            logger.warn(`Erro na chegada a Hogsmeade (char #${char.id}): ${err instanceof Error ? err.message : String(err)}`);
        });
    }, 600);

    return { ok: true };
}

function registerQuestItems() {
    if (!Inventory?.items?.register) {
        logger.warn('hmp-inventory indisponível; itens de missão não registrados.');
        return;
    }

    const letterCfg = config.items?.instructionsLetter;
    if (letterCfg?.name) {
        try {
            const dispose = Inventory.items.register({
                ...letterCfg,
                resource: RESOURCE_NAME,
                use: async (ctx) => {
                    await openInstructionsLetterForPlayer(ctx.player);
                },
            });
            if (typeof dispose === 'function') disposers.push(dispose);
        } catch (err) {
            logger.warn(`Item ${letterCfg.name} já registrado ou erro: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    const portkeyCfg = config.items?.portkeyHogsmeade;
    if (portkeyCfg?.name) {
        try {
            const dispose = Inventory.items.register({
                ...portkeyCfg,
                resource: RESOURCE_NAME,
                use: async (ctx) => {
                    await handlePortkeyUse(ctx.player);
                },
            });
            if (typeof dispose === 'function') disposers.push(dispose);
        } catch (err) {
            logger.warn(`Item ${portkeyCfg.name} já registrado ou erro: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    for (const mat of config.items?.materials || []) {
        if (!mat?.item) continue;
        try {
            const matMetadata = {
                ...(mat.metadata && typeof mat.metadata === 'object' ? mat.metadata : {}),
                ...(mat.equipSlot ? { equipSlot: mat.equipSlot } : {}),
                ...(mat.nativeGearId ? { nativeGearId: mat.nativeGearId } : {}),
                ...(mat.gearLabel ? { gearLabel: mat.gearLabel } : {}),
            };
            const isGear = String(mat.kind || '').trim().toLowerCase() === 'gear' || Boolean(matMetadata.equipSlot);
            const dispose = Inventory.items.register({
                name: mat.item,
                label: mat.label || mat.item,
                description: mat.description || 'Material escolar do Beco Diagonal.',
                icon: mat.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png',
                category: mat.category || (isGear ? 'Equipamentos' : 'Materiais Escolares'),
                ...(isGear ? { kind: 'gear' } : (mat.kind ? { kind: mat.kind } : {})),
                ...(matMetadata.equipSlot ? { equipSlot: matMetadata.equipSlot } : {}),
                ...(Object.keys(matMetadata).length > 0 ? { metadata: matMetadata } : {}),
                weight: Number(mat.weight) || 0.4,
                maxStack: Number(mat.maxStack) || 1,
                unique: true,
                usable: false,
                consumable: false,
                resource: RESOURCE_NAME,
            });
            if (typeof dispose === 'function') disposers.push(dispose);
        } catch (err) {
            logger.warn(`Material ${mat.item} erro no registro: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}

const activeGringottsAnchorByPlayer = new Map();

async function openGringottsCounterForPlayer(player, opts = {}) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador offline.' };
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Personagem ativo não encontrado.' };

    const state = await buildFullState(player, char.id);
    if (!state?.termsAccepted) {
        ViccsUi?.notify?.(player, {
            title: 'Gringotts',
            message: 'Você precisa aceitar os Termos de Uso primeiro.',
            tone: 'warning',
        });
        return { ok: false, reason: 'Termos de Uso pendentes.' };
    }
    if (!state.q1Done) {
        ViccsUi?.notify?.(player, {
            title: 'Gringotts',
            message: 'Leia primeiro a Carta de Instruções no seu inventário.',
            tone: 'warning',
        });
        return { ok: false, reason: 'Leia a Carta de Instruções primeiro.' };
    }
    if (!state.q2Done || !state.materialsReady) {
        ViccsUi?.notify?.(player, {
            title: 'Gringotts',
            message: 'Complete a lista de materiais escolares antes de retirar sua Bolsa de Estudante.',
            tone: 'warning',
        });
        return { ok: false, reason: 'Materiais escolares incompletos.' };
    }

    const fallbackCounter = config.locations?.gringottsCounter;
    activeGringottsAnchorByPlayer.set(player.id, {
        position: opts?.position || fallbackCounter?.position || player.position,
        areaId: opts?.areaId ?? fallbackCounter?.areaId ?? null,
        maxValidateDistance: Math.max(260, Number(opts?.maxDistance) || Number(fallbackCounter?.maxValidateDistance) || 520),
    });

    player.emit('viccs:quests:gringotts:open', JSON.stringify({
        rewardGalleons: Number(config.rewards?.quest3Galleons) || 35,
        rewardXp: resolveQuestXpAmount(config.rewards?.quest3Xp, 'quest'),
        alreadyClaimed: Boolean(state.q3Done),
        hasPortkey: Boolean(state.hasPortkey),
        portkeyUsed: Boolean(state.activeQuest?.id === 'journey_complete'),
    }));
    return { ok: true };
}

function listLocationInteractions() {
    return buildLocationInteractionsCatalog(config);
}

function getGringottesApi() {
    const eco = ViccsCore?.ecosystem?.getApi?.('viccs-economy') || ViccsEconomy || Imports.get('viccs-economy');
    return eco?.gringottes || null;
}

function getMarketApi() {
    const eco = ViccsCore?.ecosystem?.getApi?.('viccs-economy') || ViccsEconomy || Imports.get('viccs-economy');
    return eco?.market || null;
}

async function triggerLocationInteraction(player, interactionId, opts = {}) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador offline.' };
    const cleanId = String(interactionId || '').trim();
    if (!cleanId) return { ok: false, reason: 'Interação inválida.' };

    if (cleanId === 'ollivanders_stage' || cleanId === 'ollivanders_experience') {
        const res = await startOllivandersExperience(player, {
            testMode: Boolean(opts?.testMode),
            skipMinigame: Boolean(opts?.skipMinigame),
        });
        if (!res?.ok && res?.reason) {
            ViccsUi?.notify?.(player, { title: 'Olivaras', message: res.reason, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'gringotts_counter' || cleanId === 'gringotts') {
        return openGringottsCounterForPlayer(player, opts);
    }
    if (cleanId === 'gringottes_vault') {
        const gringottesApi = getGringottesApi();
        if (typeof gringottesApi?.openVaultForNpc !== 'function') {
            const reason = 'Serviço de cofres de Gringottes indisponível no momento.';
            ViccsUi?.notify?.(player, { title: 'Gringottes', message: reason, tone: 'warning' });
            return { ok: false, reason };
        }
        const res = await gringottesApi.openVaultForNpc(player, { npcId: opts?.npcId, fromNpc: true });
        if (!res?.ok && res?.message && res?.notified !== true) {
            ViccsUi?.notify?.(player, { title: 'Gringottes', message: res.message, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'gringottes_issue_key' || cleanId === 'gringottes_key') {
        const gringottesApi = getGringottesApi();
        if (typeof gringottesApi?.issueKeyForNpc !== 'function') {
            const reason = 'Serviço de emissão de chaves de Gringottes indisponível no momento.';
            ViccsUi?.notify?.(player, { title: 'Gringottes', message: reason, tone: 'warning' });
            return { ok: false, reason };
        }
        const res = await gringottesApi.issueKeyForNpc(player, { npcId: opts?.npcId, fromNpc: true });
        if (!res?.ok && res?.message && res?.notified !== true) {
            ViccsUi?.notify?.(player, { title: 'Gringottes', message: res.message, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'market_open' || cleanId === 'market') {
        const marketApi = getMarketApi();
        if (typeof marketApi?.openMarketForNpc !== 'function') {
            const reason = 'Serviço do Mercado Global indisponível no momento.';
            ViccsUi?.notify?.(player, { title: 'Mercado Global', message: reason, tone: 'warning' });
            return { ok: false, reason };
        }
        const res = await marketApi.openMarketForNpc(player, { npcId: opts?.npcId, fromNpc: true });
        if (!res?.ok && res?.message && res?.notified !== true) {
            ViccsUi?.notify?.(player, { title: 'Mercado Global', message: res.message, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'housing_shop') {
        let housingApi = null;
        try { housingApi = Imports.get('viccs-housing'); } catch (_) { housingApi = null; }
        if (typeof housingApi?.openShop !== 'function') {
            const reason = 'Mercado de Mobílias de Hogsmeade indisponível no momento.';
            ViccsUi?.notify?.(player, { title: 'Housing', message: reason, tone: 'warning' });
            return { ok: false, reason };
        }
        return housingApi.openShop(player, { npcId: opts?.npcId, fromNpc: true });
    }
    if (cleanId === 'housing_broker') {
        let housingApi = null;
        try { housingApi = Imports.get('viccs-housing'); } catch (_) { housingApi = null; }
        if (typeof housingApi?.openHub !== 'function') {
            const reason = 'Corretor de Moradias indisponível no momento.';
            ViccsUi?.notify?.(player, { title: 'Housing', message: reason, tone: 'warning' });
            return { ok: false, reason };
        }
        return housingApi.openHub(player, { npcId: opts?.npcId, fromNpc: true, brokerOnly: true });
    }
    if (cleanId === 'portkey_hogsmeade') {
        const res = await handlePortkeyUse(player);
        if (!res?.ok && res?.reason) {
            ViccsUi?.notify?.(player, { title: 'Chave de Portal', message: res.reason, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'letter_intro') {
        const res = await openInstructionsLetterForPlayer(player);
        if (!res?.ok && res?.reason) {
            ViccsUi?.notify?.(player, { title: 'Carta de Instruções', message: res.reason, tone: 'warning' });
        }
        return res;
    }
    if (cleanId === 'terms_modal') {
        await openTermsModalForPlayer(player);
        return { ok: true };
    }
    if (cleanId.startsWith('shop:')) {
        const shopId = cleanId.slice(5).trim();
        const shop = (config.diagonShops || []).find((s) => s.id === shopId);
        if (!shop) {
            return { ok: false, reason: `Loja '${shopId}' não está ativa em viccs-locations.json.` };
        }
        if (typeof Shops?.shops?.open === 'function') {
            await Shops.shops.open(player, shopId);
            return { ok: true, shopId };
        }
        return { ok: false, reason: 'hmp-shops indisponível para abrir loja.' };
    }
    if (cleanId.startsWith('interaction:')) {
        const key = cleanId.slice(12).trim();
        const def = config.centralInteractions?.[key];
        if (!def) {
            return { ok: false, reason: `Interação '${key}' não encontrada em viccs-locations.json.` };
        }
        if (def.behaviorId && def.behaviorId !== cleanId) {
            return triggerLocationInteraction(player, def.behaviorId, opts);
        }
        if (def.shopId && typeof Shops?.shops?.open === 'function') {
            await Shops.shops.open(player, String(def.shopId));
            return { ok: true, interactionKey: key, shopId: String(def.shopId) };
        }
        if (def.teleportOnInteract === true && def.position) {
            travelPlayerToConfiguredLocation(player, def);
        }
        ViccsUi?.notify?.(player, {
            title: def.label || key,
            message: def.description || `Interação '${def.label || key}' executada.`,
            tone: 'info',
        });
        return { ok: true, interactionKey: key };
    }
    if (cleanId.startsWith('spawn:')) {
        const key = cleanId.slice(6).trim();
        const def = config.centralSpawns?.[key];
        if (!def || !def.position) {
            return { ok: false, reason: `Spawn '${key}' não encontrado em viccs-locations.json.` };
        }
        travelPlayerToConfiguredLocation(player, def);
        ViccsUi?.notify?.(player, {
            title: def.label || key,
            message: `Viajando para ${def.label || key}.`,
            tone: 'info',
        });
        return { ok: true, spawnKey: key };
    }
    return { ok: false, reason: `Comportamento '${cleanId}' não encontrado em viccs-locations.` };
}

function registerDiagonShopsAndMarkers() {
    if (config.featureToggles?.registerDiagonShops !== false && Shops?.shops?.register) {
        for (const shop of config.diagonShops || []) {
            try {
                const dispose = Shops.shops.register({
                    id: shop.id,
                    resource: RESOURCE_NAME,
                    label: shop.label,
                    description: shop.description,
                    currency: 'galleons',
                    requirements: { character: true },
                    interaction: {
                        position: shop.position,
                        areaId: shop.areaId,
                        radius: Number(shop.radius) || 240,
                    },
                    offers: shop.offers || [],
                });
                if (typeof dispose === 'function') disposers.push(dispose);

                if (config.featureToggles?.registerWorldMarkers !== false && Blips?.markers?.upsert) {
                    void Blips.markers.upsert({
                        resource: RESOURCE_NAME,
                        id: `shop_${shop.id}`,
                        kind: 'marker',
                        position: shop.position,
                        areaId: shop.areaId,
                        virtualWorld: 0,
                        label: shop.label,
                        icon: 'UI_T_MiniMap_Waypoint',
                        showOnHud: true,
                        showDistance: true,
                        ttl: 0,
                        audience: 'all',
                    }).catch((err) => {
                        logger.warn(`Erro ao registrar blip da loja ${shop.id}: ${err instanceof Error ? err.message : String(err)}`);
                    });
                }
            } catch (err) {
                logger.warn(`Erro ao registrar loja ${shop.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }

    const counter = config.locations?.gringottsCounter;
    if (counter?.position && Interact?.register) {
        try {
            const disposeInteract = Interact.register({
                id: counter.id || 'viccs_gringotts_counter',
                resource: RESOURCE_NAME,
                label: counter.label || 'Balcão de Gringotts',
                description: 'Retire sua Bolsa de Estudante e a Chave de Portal após reunir os materiais.',
                position: counter.position,
                areaId: counter.areaId,
                virtualWorld: Number(counter.virtualWorld ?? 0),
                radius: Number(counter.radius) || 260,
                priority: 80,
                requirements: { character: true },
                handler: async (ctx) => {
                    await openGringottsCounterForPlayer(ctx.player);
                },
            });
            if (typeof disposeInteract === 'function') disposers.push(disposeInteract);

            // Fase 1: gringotts_counter_blip agora é gerenciado por jogador em syncGringottsBlipForPlayer
            // somente após termos aceitos + Q1 + Q2 concluídos (nunca audience: 'all' antes da hora).
            try { void Blips?.markers?.remove?.('gringotts_counter_blip')?.catch?.(() => {}); } catch (_) {}
        } catch (err) {
            logger.warn(`Erro ao registrar interação Gringotts: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}

Events.onClient('viccs:quests:state:request', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    void buildFullState(player, char.id).then((st) => {
        if (st) emitQuestStateToClient(player, st);
    });
});

Events.onClient('viccs:quests:terms:openRequest', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    void openTermsModalForPlayer(player);
});

function isPlayerInArea(player, targetAreaId) {
    if (!targetAreaId) return true;
    const currentArea = getPlayerAreaId(player);
    return Boolean(currentArea && String(currentArea).toLowerCase() === String(targetAreaId).toLowerCase());
}

async function processTermsDecision(player, accepted) {
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'no_character' };

    if (!accepted) {
        ViccsUi?.notify?.(player, {
            title: 'Termos de Uso Recusados',
            message: 'Sem aceitar os Termos de Uso, sua jornada inicial não será iniciada. Pressione [F6] ou abra o Livro [ESC] quando quiser aceitar.',
            tone: 'warning',
            duration: 6000,
        });
        if (config.featureToggles?.disconnectOnTermsDecline === true && typeof player.kick === 'function') {
            player.kick('Termos de Uso não aceitos.');
        }
        return { ok: true, accepted: false };
    }

    const version = String(config.terms?.version || '2026.12b');
    const accountId = char.accountId || player.accountId || null;
    await database.acceptTerms(char.id, accountId, version);
    const row = await database.ensureQuestRow(char.id);
    if (!row.q1_completed_at) {
        await database.setStage(char.id, QUEST_IDS.Q1);
    }

    const hasLetter = await Inventory.inventory.has(player, 'instructions_letter', 1);
    if (!hasLetter) {
        await Inventory.inventory.add(player, 'instructions_letter', 1, { identified: true });
    }

    pendingLondonTermsPlayers.delete(player.id);

    const london = config.locations?.londonSpawn;
    const needsLondonTravel = london?.position && !isPlayerInArea(player, london.areaId);
    if (needsLondonTravel) {
        try {
            ViccsUi?.fade?.(player, {
                direction: 'out',
                durationMs: 650,
                eyebrow: 'Ministério da Magia',
                caption: 'Seguindo para Londres — Beco Diagonal...',
            });
        } catch (_) {}

        setTimeout(() => {
            if (player.connected === false) return;
            travelPlayerToConfiguredLocation(player, london);
            setTimeout(() => {
                if (player.connected === false) return;
                try {
                    ViccsUi?.fade?.(player, {
                        direction: 'in',
                        durationMs: 750,
                        eyebrow: 'Londres · Beco Diagonal',
                        caption: 'Leia a Carta de Instruções no seu inventário [I]',
                    });
                } catch (_) {}
            }, 900);
        }, 550);
    }

    const st = await buildFullState(player, char.id);
    emitQuestStateToClient(player, st);
    Events.emit('viccs:quests:termsAccepted', {
        playerId: player.id,
        characterId: char.id,
        termsVersion: version,
    });

    emitQuestAudio(player, 'questAccepted');
    emitQuestVfx(player, 'questBannerVfx', 2400);
    void emitQuestBanner(player, {
        variant: 'accepted',
        eyebrow: 'Nova Missão',
        title: 'A Carta de Instruções',
        subtitle: 'Abra seu inventário [I] e leia a Carta de Instruções de Hogwarts.',
        durationMs: 3600,
    });

    ViccsUi?.notify?.(player, {
        title: 'Termos Aceitos',
        message: 'Bem-vindo(a) ao Beco Diagonal! Abra o inventário [I] e clique em "Usar" na Carta de Instruções.',
        tone: 'success',
        duration: 6500,
    });
    return { ok: true, accepted: true, state: st };
}

Events.onClient('viccs:quests:terms:decision', (player, acceptedRaw) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;

    const accepted = parseTermsDecisionPayload(acceptedRaw);
    void processTermsDecision(player, accepted).catch((err) => {
        logger.warn(`Erro ao processar termos para char #${char.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.onClient('viccs:quests:letter:confirmRead', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;

    void (async () => {
        const st = await buildFullState(player, char.id);
        if (!st?.termsAccepted) {
            ViccsUi?.notify?.(player, {
                title: 'Ação Bloqueada',
                message: 'Aceite os Termos de Uso primeiro.',
                tone: 'warning',
            });
            return;
        }
        if (st.q1Done) {
            return;
        }
        if (!openedLetterChars.has(char.id)) {
            ViccsUi?.notify?.(player, {
                title: 'Leitura Inválida',
                message: 'Abra a Carta de Instruções diretamente pelo seu inventário antes de confirmar.',
                tone: 'warning',
            });
            return;
        }
        const hasLetter = await Inventory.inventory.has(player, 'instructions_letter', 1);
        if (!hasLetter) {
            ViccsUi?.notify?.(player, {
                title: 'Carta Ausente',
                message: 'Você não possui a Carta de Instruções no inventário.',
                tone: 'warning',
            });
            return;
        }

        const amount = Math.max(0, Number(config.rewards?.quest1Galleons) || 40);
        if (amount > 0) {
            const ref = `viccs-quests:q1:${char.id}`;
            if (ViccsEconomy?.policy?.creditWithGuardrail) {
                await ViccsEconomy.policy.creditWithGuardrail(player, amount, {
                    resource: RESOURCE_NAME,
                    reference: ref,
                    memo: 'Recompensa Quest 1: Leitura da Carta de Instruções',
                    characterId: char.id,
                });
            } else if (Banking?.accounts?.personal && Banking?.transactions?.credit) {
                const existingTx = Banking.transactions.get ? await Banking.transactions.get(ref) : null;
                if (!existingTx) {
                    const account = await Banking.accounts.personal(player, 'galleons');
                    await Banking.transactions.credit(account, amount, {
                        resource: RESOURCE_NAME,
                        reference: ref,
                        memo: 'Recompensa Quest 1: Leitura da Carta de Instruções',
                        actor: player,
                    });
                }
            }
        }

        await database.markQ1Complete(char.id);
        const q1Xp = await grantQuestXpIdempotent(player, char.id, 'q1', config.rewards?.quest1Xp, 'Recompensa Quest 1: Leitura da Carta de Instruções', 'quest');
        const updated = await buildFullState(player, char.id);
        emitQuestStateToClient(player, updated);

        emitQuestAudio(player, 'questCompleted');
        emitQuestVfx(player, 'questCompleteVfx', 2600);
        void emitQuestBanner(player, {
            variant: 'complete',
            eyebrow: 'Missão 1 Concluída',
            title: 'A Carta de Instruções',
            subtitle: 'Nova etapa liberada: reúna os 4 materiais escolares no Beco Diagonal.',
            durationMs: 4000,
        });

        ViccsUi?.notify?.(player, {
            title: 'Quest 1 Concluída!',
            message: `+${amount} Galeões${q1Xp.amount > 0 ? ` e +${q1Xp.amount} XP` : ''} recebidos. Próximo passo: reúna seus 4 materiais escolares no Beco Diagonal.`,
            tone: 'success',
            durationMs: 7000,
        });
        if (amount > 0 || q1Xp.amount > 0) {
            const rewardsList = [];
            if (amount > 0) {
                rewardsList.push({
                    item: 'galleons',
                    label: `${amount} Galeões`,
                    subtitle: 'Crédito direto em Gringotts',
                    icon: 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png',
                    qty: amount,
                    qtyText: `+${amount} G`,
                    highlight: true,
                });
            }
            if (q1Xp.amount > 0) {
                rewardsList.push({
                    item: 'xp',
                    label: `${q1Xp.amount} XP`,
                    subtitle: 'Experiência Bruxa',
                    icon: 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png',
                    qty: q1Xp.amount,
                    qtyText: `+${q1Xp.amount} XP`,
                });
            }
            void emitQuestRewardNotification(player, {
                eyebrow: 'Missão 1 · Carta de Instruções',
                title: 'Carta Confirmada!',
                subtitle: 'Seu auxílio inicial foi depositado para comprar seus materiais escolares.',
                rewards: rewardsList,
            });
        }
    })().catch((err) => {
        logger.warn(`Erro ao confirmar leitura da carta (char #${char.id}): ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.onClient('viccs:quests:gringotts:claim', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;

    void (async () => {
        const st = await buildFullState(player, char.id);
        if (!st?.termsAccepted || !st?.q1Done || !st?.q2Done || !st?.materialsReady) {
            ViccsUi?.notify?.(player, {
                title: 'Gringotts',
                message: 'Conclua todos os objetivos anteriores e mantenha os materiais no inventário.',
                tone: 'warning',
            });
            return;
        }

        const counterAnchor = activeGringottsAnchorByPlayer.get(player.id) || config.locations?.gringottsCounter;
        const prox = validateProximity({
            playerPos: player.position,
            targetPos: counterAnchor?.position,
            maxDistance: Number(counterAnchor?.maxValidateDistance) || 520,
            playerAreaId: getPlayerAreaId(player),
            targetAreaId: counterAnchor?.areaId,
        });
        if (!prox.ok) {
            ViccsUi?.notify?.(player, {
                title: 'Gringotts',
                message: prox.reason,
                tone: 'warning',
            });
            return;
        }

        let q3XpAwarded = 0;
        if (!st.q3Done) {
            const amount = Math.max(0, Number(config.rewards?.quest3Galleons) || 35);
            if (amount > 0) {
                const ref = `viccs-quests:q3:${char.id}`;
                if (ViccsEconomy?.policy?.creditWithGuardrail) {
                    await ViccsEconomy.policy.creditWithGuardrail(player, amount, {
                        resource: RESOURCE_NAME,
                        reference: ref,
                        memo: 'Recompensa Quest 3: Bolsa de Estudante em Gringotts',
                        characterId: char.id,
                    });
                } else if (Banking?.accounts?.personal && Banking?.transactions?.credit) {
                    const existingTx = Banking.transactions.get ? await Banking.transactions.get(ref) : null;
                    if (!existingTx) {
                        const account = await Banking.accounts.personal(player, 'galleons');
                        await Banking.transactions.credit(account, amount, {
                            resource: RESOURCE_NAME,
                            reference: ref,
                            memo: 'Recompensa Quest 3: Bolsa de Estudante em Gringotts',
                            actor: player,
                        });
                    }
                }
            }
            await database.markQ3Complete(char.id);
            const q3Xp = await grantQuestXpIdempotent(player, char.id, 'q3', config.rewards?.quest3Xp, 'Recompensa Quest 3: Bolsa de Estudante em Gringotts', 'quest');
            q3XpAwarded = q3Xp.amount;
        }

        const hasPortkey = await Inventory.inventory.has(player, 'portkey_hogsmeade', 1);
        if (!hasPortkey) {
            await Inventory.inventory.add(player, 'portkey_hogsmeade', 1, { identified: true });
        }

        const updated = await buildFullState(player, char.id);
        emitQuestStateToClient(player, updated);
        Events.emit('viccs:quests:journeyCompleted', {
            playerId: player.id,
            characterId: char.id,
        });

        emitQuestAudio(player, 'questCompleted');
        emitQuestVfx(player, 'questCompleteVfx', 2800);
        void emitQuestBanner(player, {
            variant: 'complete',
            eyebrow: 'Missão 3 Concluída',
            title: 'Bolsa de Estudante',
            subtitle: 'Use a Chave de Portal no inventário [I] para partir rumo a Hogsmeade.',
            durationMs: 4200,
        });

        ViccsUi?.notify?.(player, {
            title: 'Bolsa de Estudante Recebida!',
            message: `+${Number(config.rewards?.quest3Galleons) || 35} Galeões${q3XpAwarded > 0 ? `, +${q3XpAwarded} XP` : ''} e a Chave de Portal foram entregues. Use a Chave de Portal para ir a Hogsmeade.`,
            tone: 'success',
            durationMs: 7500,
        });
        const q3RewardsList = [
            {
                item: 'portkey_hogsmeade',
                label: config.items?.portkeyHogsmeade?.label || 'Chave de Portal: Hogsmeade',
                subtitle: 'Artefato de viagem · Inventário [I]',
                icon: config.items?.portkeyHogsmeade?.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/portkey-hogsmeade.png',
                qty: 1,
                highlight: true,
            },
            {
                item: 'galleons',
                label: `${Number(config.rewards?.quest3Galleons) || 35} Galeões`,
                subtitle: 'Crédito direto no seu cofre',
                icon: 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png',
                qty: Number(config.rewards?.quest3Galleons) || 35,
                qtyText: `+${Number(config.rewards?.quest3Galleons) || 35} G`,
            },
        ];
        if (q3XpAwarded > 0) {
            q3RewardsList.push({
                item: 'xp',
                label: `${q3XpAwarded} XP`,
                subtitle: 'Experiência Bruxa',
                icon: 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png',
                qty: q3XpAwarded,
                qtyText: `+${q3XpAwarded} XP`,
            });
        }
        void emitQuestRewardNotification(player, {
            eyebrow: 'Missão 3 · Gringotts',
            title: 'Bolsa de Estudante Entregue!',
            subtitle: 'Use a Chave de Portal no inventário [I] para embarcar rumo a Hogsmeade.',
            rewards: q3RewardsList,
        });
    })().catch((err) => {
        logger.warn(`Erro no resgate de Gringotts (char #${char.id}): ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.onClient('viccs:quests:portkey:activate', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    void handlePortkeyUse(player);
});

function hideOtherPlayersForOllivanders(actor, state) {
    if (!actor || !state) return;
    if (typeof actor.setVisible === 'function') {
        try {
            actor.setVisible(false);
            state.hidSelf = true;
        } catch (_) { }
    }
    for (const other of listConnectedPlayers()) {
        if (!other || Number(other.id) === Number(actor.id)) continue;
        if (typeof other.setVisibleFor === 'function') {
            try {
                other.setVisibleFor(actor, false);
                state.hiddenOthers.add(other);
            } catch (_) { }
        }
    }
}

function hideNewPlayerFromActiveOllivanders(joiningPlayer) {
    if (!joiningPlayer) return;
    for (const [ownerId, state] of activeOllivandersSessions.entries()) {
        if (Number(ownerId) === Number(joiningPlayer.id) || !state?.player) continue;
        if (typeof joiningPlayer.setVisibleFor === 'function') {
            try {
                joiningPlayer.setVisibleFor(state.player, false);
                state.hiddenOthers.add(joiningPlayer);
            } catch (_) { }
        }
    }
}

function clearOllivandersTimers(state) {
    if (!state) return;
    for (const k of ['enterTimer', 'stageSettleTimer', 'restoreTimer', 'failsafeTimer']) {
        if (state[k]) {
            clearTimeout(state[k]);
            state[k] = null;
        }
    }
}

function releaseOllivandersIsolation(player, state) {
    if (!state) return;
    for (const other of state.hiddenOthers || []) {
        if (!other || other.connected === false) continue;
        if (typeof other.setVisibleFor === 'function') {
            try { other.setVisibleFor(player, null); } catch (_) { }
        }
    }
    state.hiddenOthers?.clear?.();
    if (state.hidSelf && player && player.connected !== false && typeof player.setVisible === 'function') {
        try { player.setVisible(null); } catch (_) { }
        state.hidSelf = false;
    }
    if (state.vwChanged && player && player.connected !== false && typeof player.setVirtualWorld === 'function') {
        try {
            player.setVirtualWorld(Number.isSafeInteger(state.movePlan?.origin?.virtualWorld) ? state.movePlan.origin.virtualWorld : 0);
        } catch (_) { }
        state.vwChanged = false;
    }
}

function movePlayerToOriginSafely(player, state) {
    const origin = state?.movePlan?.origin;
    if (!player || player.connected === false || !origin) return;
    if (state.traveledMap && typeof player.travelToMap === 'function') {
        try {
            player.travelToMap(origin.map, {
                position: { x: origin.x, y: origin.y, z: origin.z },
                yaw: origin.yaw,
            });
            return;
        } catch (_) { }
    }
    if (typeof player.teleport === 'function') {
        try {
            player.teleport(origin.x, origin.y, origin.z, {
                yaw: origin.yaw,
                snapToGround: true,
                groundSnapDistance: 2000,
            });
        } catch (_) { }
    }
}

async function restoreOllivandersSession(player, { completed = false, cancelled = false, immediate = false } = {}) {
    if (!player) return false;
    const state = activeOllivandersSessions.get(player.id);
    if (!state || state.restoring) return false;
    state.restoring = true;
    state.closed = true;
    clearOllivandersTimers(state);

    const finalize = () => {
        activeOllivandersSessions.delete(player.id);
        releaseOllivandersIsolation(player, state);
        if (player.connected === false) return;

        movePlayerToOriginSafely(player, state);

        const waitMs = state.traveledMap ? 1200 : 420;
        setTimeout(() => {
            if (player.connected === false) return;
            try {
                player.emit('viccs:quests:wandExperience:done', JSON.stringify({
                    completed: Boolean(completed),
                    cancelled: Boolean(cancelled),
                    fadeDurationMs: 380,
                }));
            } catch (_) { }

            const char = Core.characters?.active?.(player);
            if (completed && state.confirmedWand && char?.id) {
                void buildFullState(player, char.id).then((st) => {
                    if (st) emitQuestStateToClient(player, st);
                }).catch(() => {});

                if (!state.testMode) {
                    ViccsUi?.notify?.(player, {
                        title: `${state.confirmedWand.title} Consagrada!`,
                        message: `${state.confirmedWand.subtitle} — Sua varinha escolheu você no Olivaras.`,
                        tone: 'success',
                        durationMs: 7500,
                    });
                } else {
                    ViccsUi?.notify?.(player, {
                        title: 'Teste Staff · Olivaras Concluído',
                        message: `Modelo aplicado: ${state.confirmedWand.title} (${state.confirmedWand.styleId || 'padrão'}).`,
                        tone: 'inform',
                        durationMs: 5500,
                    });
                }
            }
        }, waitMs);
    };

    if (immediate || player.connected === false) {
        activeOllivandersSessions.delete(player.id);
        releaseOllivandersIsolation(player, state);
        if (player.connected !== false) {
            movePlayerToOriginSafely(player, state);
            try {
                player.emit('viccs:quests:wandExperience:done', JSON.stringify({ immediate: true }));
            } catch (_) { }
        }
        return true;
    }

    try {
        player.emit('viccs:quests:wandExperience:restore', JSON.stringify({
            phase: 'returning',
            fadeDurationMs: 280,
        }));
    } catch (_) { }

    state.restoreTimer = setTimeout(finalize, 300);
    return true;
}

function proceedToOllivandersStageUi(player, state) {
    if (!player || player.connected === false || !state || state.closed || state.stageOpened) return;
    state.stageOpened = true;
    if (state.stageSettleTimer) {
        clearTimeout(state.stageSettleTimer);
        state.stageSettleTimer = null;
    }

    const payload = buildOllivandersMinigamePayload({
        character: state.character,
        canonicalWand: state.canonicalWand,
        house: state.house,
        questMediaConfig,
        testMode: state.testMode,
    });

    if (state.skipMinigame) {
        const wandSummary = buildPersonalizedWandSummary(payload.initial, state.canonicalWand);
        state.confirmedWand = wandSummary;
        try {
            if (wandSummary.styleId && typeof player.wand?.setStyle === 'function') {
                void player.wand.setStyle(wandSummary.styleId, () => {});
            }
            if (typeof player.wand?.equip === 'function') {
                player.wand.equip();
                try {
                    Events.emit('viccs:quests:wandEquipped', {
                        playerId: player.id,
                        player,
                        characterId: state.characterId,
                        source: 'ollivanders_skip',
                    });
                } catch (_) { }
            }
        } catch (_) { }
        try {
            player.emit('viccs:quests:wandCutscene', JSON.stringify({
                characterId: state.characterId,
                wandSummary,
                vfx: questMediaConfig.questsVfx,
                audio: questMediaConfig.questsAudio,
                house: state.house,
                testMode: state.testMode,
            }));
        } catch (_) { }
        return;
    }

    try {
        player.emit('viccs:quests:wandMinigame:open', JSON.stringify(payload));
    } catch (_) {
        void restoreOllivandersSession(player, { cancelled: true, immediate: true });
    }
}

async function startOllivandersExperience(player, { testMode = false, skipMinigame = false } = {}) {
    if (!player || player.connected === false) return { ok: false, reason: 'Jogador offline.' };
    if (activeOllivandersSessions.has(player.id)) {
        return { ok: false, reason: 'Este jogador já está na cerimônia do Olivaras.' };
    }
    const char = Core.characters?.active?.(player);
    if (!char?.id) {
        return { ok: false, reason: 'Jogador não possui personagem ativo carregado.' };
    }

    const [canonicalWand, house] = await Promise.all([
        getCanonicalWandSafe(char.id),
        resolvePlayerHouseTheme(player),
    ]);

    let loc = null;
    try { loc = typeof player.location === 'function' ? player.location() : null; } catch (_) { }
    const movePlan = planOllivandersStageMove({
        currentPosition: player.position || loc || null,
        currentLocation: loc,
        currentVirtualWorld: player.virtualWorld || 0,
        playerId: player.id,
        stageConfig: config.locations?.ollivandersStage || {},
    });

    const state = {
        player,
        character: char,
        characterId: char.id,
        canonicalWand,
        house,
        testMode: Boolean(testMode),
        skipMinigame: Boolean(skipMinigame),
        movePlan,
        vwChanged: false,
        hidSelf: false,
        traveledMap: false,
        stageOpened: false,
        restoring: false,
        closed: false,
        hiddenOthers: new Set(),
        confirmedWand: null,
        enterTimer: null,
        stageSettleTimer: null,
        restoreTimer: null,
        failsafeTimer: null,
    };

    activeOllivandersSessions.set(player.id, state);

    try {
        Hmp.ui?.close?.(player);
    } catch (_) { }

    try {
        player.emit('viccs:quests:wandExperience:prepare', JSON.stringify({
            phase: 'entering',
            fadeDurationMs: 280,
            testMode: Boolean(testMode),
        }));
    } catch (_) { }

    state.failsafeTimer = setTimeout(() => {
        if (activeOllivandersSessions.has(player.id)) {
            logger.warn(`Failsafe do Olivaras acionado para player #${player.id}`);
            void restoreOllivandersSession(player, { cancelled: true, immediate: true });
        }
    }, 180000);

    state.enterTimer = setTimeout(() => {
        state.enterTimer = null;
        if (player.connected === false || state.closed) {
            activeOllivandersSessions.delete(player.id);
            return;
        }

        if (typeof player.setVirtualWorld === 'function') {
            try {
                player.setVirtualWorld(movePlan.stageVirtualWorld);
                state.vwChanged = true;
            } catch (_) { }
        }
        hideOtherPlayersForOllivanders(player, state);

        const dest = movePlan.destination;
        if (movePlan.shouldTravelToMap && dest.map && typeof player.travelToMap === 'function') {
            try {
                player.travelToMap(dest.map, {
                    position: { x: dest.x, y: dest.y, z: dest.z },
                    yaw: dest.yaw,
                });
                state.traveledMap = true;
            } catch (err) {
                logger.warn(`Falha ao viajar para palco Olivaras: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else if (typeof player.teleport === 'function') {
            try {
                player.teleport(dest.x, dest.y, dest.z, {
                    yaw: dest.yaw,
                    snapToGround: dest.snapToGround,
                    groundSnapDistance: dest.groundSnapDistance,
                });
            } catch (_) { }
        }

        const settleDelayMs = state.traveledMap ? 5500 : 520;
        state.stageSettleTimer = setTimeout(() => {
            proceedToOllivandersStageUi(player, state);
        }, settleDelayMs);
    }, 300);

    return { ok: true };
}

Events.onClient('viccs:quests:wandMinigame:previewStyle', (player, raw) => {
    if (!player || player.connected === false || !activeOllivandersSessions.has(player.id)) return;
    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
    const styleId = String(body?.styleId || body?.style || '').trim().slice(0, 96);
    if (!styleId) return;
    try {
        if (typeof player.wand?.setStyle === 'function') {
            void player.wand.setStyle(styleId, () => {});
        }
        if (typeof player.wand?.equip === 'function') {
            player.wand.equip();
            try {
                Events.emit('viccs:quests:wandEquipped', {
                    playerId: player.id,
                    player,
                    characterId: activeOllivandersSessions.get(player.id)?.characterId ?? null,
                    source: 'ollivanders_preview',
                });
            } catch (_) { }
        }
    } catch (_) { }
});

Events.onClient('viccs:quests:wandMinigame:confirm', (player, raw) => {
    if (!player || player.connected === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const state = activeOllivandersSessions.get(player.id);
    if (!state || state.closed) return;

    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }

    void (async () => {
        const clean = sanitizeWandSelectionPayload(body, state.canonicalWand || {});
        const chars = getCharsApi();
        if (chars?.wands?.saveIngameModel) {
            try {
                const updated = await chars.wands.saveIngameModel(state.characterId, {
                    ...clean,
                    markCompleted: true,
                });
                if (updated) state.canonicalWand = updated;
            } catch (err) {
                logger.warn(`Falha ao salvar modelo in-game da varinha (#${state.characterId}): ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        try {
            if (clean.styleId && typeof player.wand?.setStyle === 'function') {
                const ret = player.wand.setStyle(clean.styleId, () => {});
                if (ret && typeof ret.then === 'function') await ret;
            }
            if (typeof player.wand?.equip === 'function') {
                player.wand.equip();
                try {
                    Events.emit('viccs:quests:wandEquipped', {
                        playerId: player.id,
                        player,
                        characterId: state.characterId,
                        source: 'ollivanders_confirm',
                    });
                } catch (_) { }
            }
        } catch (_) { }

        const wandSummary = buildPersonalizedWandSummary(clean, state.canonicalWand || {});
        state.confirmedWand = wandSummary;

        try {
            player.emit('viccs:quests:wandCutscene', JSON.stringify({
                characterId: state.characterId,
                wandSummary,
                vfx: questMediaConfig.questsVfx,
                audio: questMediaConfig.questsAudio,
                house: state.house,
                testMode: state.testMode,
            }));
        } catch (_) {
            void restoreOllivandersSession(player, { completed: true });
        }
    })();
});

Events.onClient('viccs:quests:wandMinigame:cancel', (player) => {
    if (!player) return;
    const state = activeOllivandersSessions.get(player.id);
    if (!state) return;
    void restoreOllivandersSession(player, { cancelled: true });
});

Events.onClient('viccs:quests:wandCutscene:finished', (player) => {
    if (!player) return;
    const state = activeOllivandersSessions.get(player.id);
    if (!state) return;
    void restoreOllivandersSession(player, { completed: true });
});

Events.on('hmp:inventory:changed', (payload) => {
    const player = payload?.player;
    const char = player ? Core.characters?.active?.(player) : null;
    if (!player || !char?.id) return;
    if (activeOllivandersSessions.has(player.id)) return;
    setTimeout(() => {
        if (player.connected === false || activeOllivandersSessions.has(player.id)) return;
        const activeNow = Core.characters?.active?.(player);
        if (!activeNow || Number(activeNow.id) !== Number(char.id)) return;
        void buildFullState(player, char.id).then((st) => {
            if (st) emitQuestStateToClient(player, st);
        });
    }, 320);
});

function onQuestShopEvent(payload) {
    const player = payload?.player;
    const char = player ? Core.characters?.active?.(player) : null;
    if (!player || !char?.id) return;

    const shopId = String(payload?.shop?.id || payload?.transaction?.shopId || '').trim();
    const itemId = String(payload?.offer?.item || payload?.transaction?.item || '').trim();
    const isBuy = String(payload?.transaction?.direction || 'buy').toLowerCase() === 'buy';

    const willTriggerOllivanders = isBuy
        && shopId === 'ollivanders_diagon'
        && itemId === 'diagon_apprentice_wand'
        && !playedWandCutsceneChars.has(char.id)
        && !activeOllivandersSessions.has(player.id)
        && config.featureToggles?.wandPurchaseCutscene !== false;

    if (isBuy) {
        try {
            Events.emit('viccs:ui:equipment:refresh', {
                playerId: player?.id,
                characterId: char.id,
                shopId,
                item: itemId || payload?.offer?.item || null,
            });
        } catch (_) {}
    }

    void buildFullState(player, char.id, {
        suppressCompletionFeedback: willTriggerOllivanders,
    }).then((st) => {
        if (st) emitQuestStateToClient(player, st);

        if (willTriggerOllivanders && !st?.q3Done) {
            playedWandCutsceneChars.add(char.id);
            setTimeout(() => {
                if (player.connected === false) return;
                const activeNow = Core.characters?.active?.(player);
                if (!activeNow || Number(activeNow.id) !== Number(char.id)) return;
                void startOllivandersExperience(player, { testMode: false, skipMinigame: false });
            }, 250);
        }
    });
}

Events.on('hmp:shops:transaction', onQuestShopEvent);
Events.on('hmp:shop:purchased', onQuestShopEvent);
Events.on('hmp:shop:sold', (payload) => onQuestShopEvent({
    ...payload,
    transaction: { ...(payload?.transaction || {}), direction: 'sell' },
}));

const pendingAutoTermsTimers = new Map();

function scheduleAutoTermsIfNeeded(player, characterId, delayMs = 650) {
    if (!player || !characterId) return;
    const prev = pendingAutoTermsTimers.get(player.id);
    if (prev) clearTimeout(prev);

    const timer = setTimeout(() => {
        pendingAutoTermsTimers.delete(player.id);
        if (player.connected === false) return;
        const activeChar = Core.characters?.active?.(player);
        if (!activeChar || Number(activeChar.id) !== Number(characterId)) return;
        void buildFullState(player, characterId).then((st) => {
            if (!st) return;
            emitQuestStateToClient(player, st);
            if (!st.termsAccepted) {
                const london = config.locations?.londonSpawn;
                const mustWaitForLondon = config.featureToggles?.teleportNewCharactersToLondon !== false
                    && london?.areaId
                    && !isPlayerInArea(player, london.areaId);
                if (mustWaitForLondon) {
                    pendingLondonTermsPlayers.add(player.id);
                    return;
                }
                pendingLondonTermsPlayers.delete(player.id);
                void openTermsModalForPlayer(player);
            }
        }).catch(() => {});
    }, delayMs);

    pendingAutoTermsTimers.set(player.id, timer);
}

Events.on('playerMapTravelComplete', (player) => {
    if (!player || player.connected === false) return;
    if (pendingHogsmeadeArrivalByPlayer.has(player.id)) {
        const destArea = config.locations?.hogsmeadeStation?.areaId || 'Overland';
        if (isPlayerInArea(player, destArea)) {
            finalizeHogsmeadeArrival(player);
        }
    }
    const stageSession = activeOllivandersSessions.get(player.id);
    if (stageSession && !stageSession.stageOpened && isPlayerInArea(player, stageSession.movePlan?.destination?.areaId)) {
        setTimeout(() => {
            proceedToOllivandersStageUi(player, stageSession);
        }, 380);
        return;
    }
    const london = config.locations?.londonSpawn;
    if (!london?.areaId || !isPlayerInArea(player, london.areaId)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    if (pendingLondonTermsPlayers.has(player.id)) {
        pendingLondonTermsPlayers.delete(player.id);
        scheduleAutoTermsIfNeeded(player, char.id, 350);
        return;
    }
    void buildFullState(player, char.id).then((st) => {
        if (!st) return;
        emitQuestStateToClient(player, st);
        if (!st.termsAccepted) {
            scheduleAutoTermsIfNeeded(player, char.id, 350);
        }
    }).catch(() => {});
});

Events.on('playerConnect', (player) => {
    hideNewPlayerFromActiveOllivanders(player);
});

Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    const char = payload?.character;
    if (player) hideNewPlayerFromActiveOllivanders(player);
    if (!player || !char?.id) return;
    void buildFullState(player, char.id).then((st) => {
        if (st) emitQuestStateToClient(player, st);
    }).catch((err) => {
        logger.warn(`Erro ao carregar quests do char #${char.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    if (activeOllivandersSessions.has(player.id)) {
        void restoreOllivandersSession(player, { cancelled: true, immediate: true });
    }
    clearPlayerQuestBlip(player.id);
    clearPendingHogsmeadeArrival(player.id);
    activeGringottsAnchorByPlayer.delete(player.id);
    pendingLondonTermsPlayers.delete(player.id);
});

Events.on('viccs:characters:onboardingReady', (payload) => {
    const player = typeof PlayerManager !== 'undefined' && PlayerManager.getById
        ? PlayerManager.getById(Number(payload?.playerId))
        : null;
    const charId = Number(payload?.characterId || 0);
    if (!player || !charId) return;
    if (payload?.travellingToLondon) {
        pendingLondonTermsPlayers.add(player.id);
        return;
    }
    scheduleAutoTermsIfNeeded(player, charId, 450);
});

Events.on('hmp:character:unloading', (payload) => {
    const pid = Number(payload?.session?.player?.id || 0);
    if (pid && activeOllivandersSessions.has(pid)) {
        const s = activeOllivandersSessions.get(pid);
        if (s?.player) void restoreOllivandersSession(s.player, { cancelled: true, immediate: true });
    }
    if (pid && pendingAutoTermsTimers.has(pid)) {
        clearTimeout(pendingAutoTermsTimers.get(pid));
        pendingAutoTermsTimers.delete(pid);
    }
    if (pid) {
        clearPlayerQuestBlip(pid);
        pendingLondonTermsPlayers.delete(pid);
        clearPendingHogsmeadeArrival(pid);
        activeGringottsAnchorByPlayer.delete(pid);
    }
    const cid = Number(payload?.character?.id || 0);
    if (!cid) return;
    stateCacheByChar.delete(cid);
    prevCompletedMaterialsByChar.delete(cid);
    openedLetterChars.delete(cid);
    playedWandCutsceneChars.delete(cid);
    portkeyTravelPending.delete(cid);
});

function registerBookProvider() {
    if (!ViccsUi?.book?.registerPageProvider) return;
    ViccsUi.book.registerPageProvider({
        resource: RESOURCE_NAME,
        id: 'quests',
        title: 'Termos de Uso & Boas-vindas',
        eyebrow: 'Beco Diagonal → Hogsmeade',
        order: 15,
        async resolve(player) {
            const char = Core.characters?.active?.(player);
            if (!char?.id) return null;
            const st = await buildFullState(player, char.id);
            if (!st) return null;

            const highlights = [
                {
                    label: 'Termos de Uso',
                    value: st.termsAccepted ? `Aceitos (v${st.termsVersion})` : 'Aceite Pendente',
                },
                ...(st.activeQuest?.steps || []).map((step) => ({
                    label: step.label,
                    value: step.completed ? 'Concluído' : 'Pendente',
                })),
            ];

            const actions = [];
            if (!st.termsAccepted) {
                actions.push({ id: 'accept-terms', label: 'Li e Aceito os Termos Agora', tone: 'primary' });
                actions.push({ id: 'open-terms', label: 'Abrir Pergaminho em Tela Cheia', tone: 'secondary' });
            } else if (st.hasLetter && !st.q1Done) {
                actions.push({ id: 'open-letter', label: 'Ler Carta de Instruções', tone: 'primary' });
            } else if (st.q3Done && st.hasPortkey && st.activeQuest?.id === 'portkey_travel') {
                actions.push({ id: 'use-portkey', label: 'Ativar Chave de Portal (Hogsmeade)', tone: 'primary' });
            }

            return {
                title: st.termsAccepted
                    ? (st.activeQuest?.title || 'Jornada Inicial')
                    : (config.terms?.title || 'Termos de Uso & Código de Conduta'),
                eyebrow: 'Beco Diagonal → Hogsmeade',
                statusText: st.termsAccepted
                    ? (st.activeQuest?.objective || 'Acompanhe seus objetivos de ingresso no mundo bruxo.')
                    : (config.terms?.intro || 'Leia e aceite os Termos de Uso abaixo para liberar sua Carta de Instruções.'),
                clausesTitle: 'Cláusulas & Regras Obrigatórias do Servidor',
                clauses: Array.isArray(config.terms?.clauses) ? config.terms.clauses.slice() : [],
                stats: highlights,
                actions,
            };
        },
        async onAction(player, actionPayload) {
            if (actionPayload?.actionId === 'accept-terms') {
                await processTermsDecision(player, true);
                return { closeBook: false };
            }
            if (actionPayload?.actionId === 'open-terms') {
                return {
                    closeBook: true,
                    afterClose: () => {
                        void openTermsModalForPlayer(player);
                    },
                };
            }
            if (actionPayload?.actionId === 'open-letter') {
                return {
                    closeBook: true,
                    afterClose: () => {
                        void openInstructionsLetterForPlayer(player);
                    },
                };
            }
            if (actionPayload?.actionId === 'use-portkey') {
                return {
                    closeBook: true,
                    afterClose: () => {
                        void handlePortkeyUse(player);
                    },
                };
            }
            return null;
        },
    });
}

const questsApi = Object.freeze({
    async getState(playerOrCharId) {
        const isObj = playerOrCharId && typeof playerOrCharId === 'object';
        const player = isObj ? playerOrCharId : null;
        const cid = isObj ? Number(Core.characters?.active?.(player)?.id || 0) : Number(playerOrCharId);
        if (!cid) return null;
        return await buildFullState(player, cid);
    },
    async isJourneyCompleted(characterId) {
        const cid = Number(characterId);
        if (!cid) return false;
        const cached = stateCacheByChar.get(cid);
        if (cached) return Boolean(cached.journeyCompleted);
        const st = await buildFullState(null, cid);
        return Boolean(st?.journeyCompleted);
    },
    async isTermsAccepted(characterId) {
        const cid = Number(characterId);
        if (!cid) return false;
        const cached = stateCacheByChar.get(cid);
        if (cached) return Boolean(cached.termsAccepted);
        const row = await database.getTerms(cid);
        return isTermsAcceptedForVersion(row, config.terms?.version);
    },
    async shouldDeferSorting(characterId) {
        if (config.featureToggles?.enabled === false) return false;
        if (config.featureToggles?.deferSortingUntilJourneyCompleted === false) return false;
        const completed = await questsApi.isJourneyCompleted(characterId);
        return !completed;
    },
    getLondonSpawn() {
        return config.locations?.londonSpawn ? { ...config.locations.londonSpawn } : null;
    },
    async resetCharacterProgress(characterId) {
        const cid = Number(characterId);
        if (!cid) return false;
        stateCacheByChar.delete(cid);
        openedLetterChars.delete(cid);
        portkeyTravelPending.delete(cid);
        try {
            return await database.deleteCharacterProgress(cid);
        } catch (_) {
            return false;
        }
    },
    openTerms: openTermsModalForPlayer,
    openLetter: openInstructionsLetterForPlayer,
    openGringotts: openGringottsCounterForPlayer,
    listLocationInteractions,
    triggerLocationInteraction,
    triggerTestWandFlow: (player, opts = {}) => startOllivandersExperience(player, {
        testMode: true,
        skipMinigame: Boolean(opts?.skipMinigame),
    }),
});

Events.on('viccs:characters:resetCreationCleanup', (payload) => {
    const cid = Number(payload?.characterId || 0);
    if (cid > 0) {
        void questsApi.resetCharacterProgress(cid).catch(() => {});
    }
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        trackedCharacters: stateCacheByChar.size,
        diagonShops: Array.isArray(config.diagonShops) ? config.diagonShops.length : 0,
        uptimeMs: Date.now() - startedAt,
    };
}

// Painel de Gestão de Quests da Equipe (exclusivo admin/super_admin/bootstrap)
Events.onClient('viccs:quests:editor:list', (player) => {
    void hasQuestsManageAccess(player).then((p) => {
        if (!p.ok) {
            try { player.emit('viccs:quests:editor:feedback', JSON.stringify({ ok: false, message: p.reason })); } catch (_) {}
            return;
        }
        return emitQuestEditorState(player);
    }).catch(() => {});
});
Events.onClient('viccs:quests:editor:save', (player, raw) => {
    void hasQuestsManageAccess(player).then(async (p) => {
        if (!p.ok) {
            try { player.emit('viccs:quests:editor:feedback', JSON.stringify({ ok: false, message: p.reason })); } catch (_) {}
            return;
        }
        let body = {};
        try { body = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) {}
        const actor = getQuestEditorActor(player);
        const isUpdate = Boolean(body.isEdit && body.questId);
        const res = isUpdate
            ? await questManager.updateQuest(actor, body.questId, body)
            : await questManager.createQuest(actor, body);
        try {
            player.emit('viccs:quests:editor:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? `Quest "${res.quest.title}" salva com sucesso.` : res.message,
                selectedQuestId: res.ok ? res.quest.questId : null,
            }));
        } catch (_) {}
        if (res.ok) await emitQuestEditorState(player);
    }).catch(() => {});
});
Events.onClient('viccs:quests:editor:duplicate', (player, raw) => {
    void hasQuestsManageAccess(player).then(async (p) => {
        if (!p.ok) return;
        let body = {};
        try { body = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) {}
        const res = await questManager.duplicateQuest(getQuestEditorActor(player), body.questId);
        try {
            player.emit('viccs:quests:editor:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? `Quest duplicada: ${res.quest.title}.` : res.message,
                selectedQuestId: res.ok ? res.quest.questId : null,
            }));
        } catch (_) {}
        if (res.ok) await emitQuestEditorState(player);
    }).catch(() => {});
});
Events.onClient('viccs:quests:editor:toggle', (player, raw) => {
    void hasQuestsManageAccess(player).then(async (p) => {
        if (!p.ok) return;
        let body = {};
        try { body = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) {}
        const res = await questManager.toggleQuestStatus(getQuestEditorActor(player), body.questId, body.status);
        try {
            player.emit('viccs:quests:editor:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? `Status alterado para "${res.quest.status}".` : res.message,
            }));
        } catch (_) {}
        if (res.ok) await emitQuestEditorState(player);
    }).catch(() => {});
});
Events.onClient('viccs:quests:editor:delete', (player, raw) => {
    void hasQuestsManageAccess(player).then(async (p) => {
        if (!p.ok) return;
        let body = {};
        try { body = typeof raw === 'string' ? JSON.parse(raw) : (raw || {}); } catch (_) {}
        const res = await questManager.deleteOrArchiveQuest(getQuestEditorActor(player), body.questId);
        try {
            player.emit('viccs:quests:editor:feedback', JSON.stringify({
                ok: res.ok,
                message: res.message,
            }));
        } catch (_) {}
        if (res.ok) await emitQuestEditorState(player);
    }).catch(() => {});
});

try {
    if (Hmp?.commands?.register) {
        Hmp.commands.register('questsadmin', {
            description: 'Abre o Painel de Gestão de Quests da Equipe (Admin/Super Admin).',
            execute(player) {
                void openQuestEditorForPlayer(player).catch(() => {});
            },
        });
    }
} catch (_) {}

Exports.register('quests', questsApi);
Exports.register('editor', Object.freeze({
    openForPlayer: (player) => openQuestEditorForPlayer(player),
    listQuests: () => questManager.listQuests(),
    getQuest: (id) => questManager.getQuest(id),
    getQuestPreview: (id) => questManager.getQuestPreview(id),
    createQuest: (actor, raw) => questManager.createQuest(actor, raw),
    updateQuest: (actor, id, raw) => questManager.updateQuest(actor, id, raw),
    duplicateQuest: (actor, id) => questManager.duplicateQuest(actor, id),
    toggleQuestStatus: (actor, id, st) => questManager.toggleQuestStatus(actor, id, st),
    deleteOrArchiveQuest: (actor, id) => questManager.deleteOrArchiveQuest(actor, id),
    completeStep: (opts) => questManager.completeStepForCharacter(opts),
}));
Exports.register('listLocationInteractions', listLocationInteractions);
Exports.register('triggerLocationInteraction', triggerLocationInteraction);
Exports.register('status', status);

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    for (const pid of Array.from(pendingHogsmeadeArrivalByPlayer.keys())) {
        clearPendingHogsmeadeArrival(pid);
    }
    activeGringottsAnchorByPlayer.clear();
    for (const [pid, state] of Array.from(activeOllivandersSessions.entries())) {
        clearOllivandersTimers(state);
        if (state?.player) {
            void restoreOllivandersSession(state.player, { cancelled: true, immediate: true });
        } else {
            activeOllivandersSessions.delete(pid);
        }
    }
    try { Blips?.markers?.clear?.(RESOURCE_NAME); } catch (_) {}
    while (disposers.length) {
        const fn = disposers.pop();
        try { fn(); } catch (_) {}
    }
});

(async function bootstrap() {
    try {
        registerQuestItems();
        await database.init();
        await questManager.seedOnboardingIfMissing();
        registerDiagonShopsAndMarkers();
        registerBookProvider();
        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 60, status });
        logger.info(`Inicializado com sucesso (${Array.isArray(config.diagonShops) ? config.diagonShops.length : 0} lojas no Beco Diagonal)`);
    } catch (error) {
        logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
    }
})();

