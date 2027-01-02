// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & 4-Slot Equipping Server Entry Point
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const balanceDefaultConfig = require('../config/balance.default.json');
let vfxPacksConfig = null;
try {
    vfxPacksConfig = require('../config/vfx-packs.default.json');
} catch (err) {
    if (!err || !/Unexpected require/i.test(String(err.message || ''))) throw err;
}
const {
    MAX_SPELL_SLOTS,
    round2,
    mergeSpellBalanceConfig,
    normalizeSpellId,
    resolveNativeLoadoutSpellName,
    getSpellMeta,
    normalizeLearnedList,
    migrateLegacySlot5,
    assignSpellSlot,
    buildSpellsPayload,
} = require('./service');
const { createDatabase } = require('./database');
const { createLoadoutService } = require('./loadout-service');
const { canApplySpellDamage } = require('./pvp-gate');
const { isReviveSpell, tryReviveDownedTarget } = require('./heal-revive');
const { createAccioProtegoRepro } = require('./accio-protego-repro');
let spellEffectsModule = null;
try {
    spellEffectsModule = require('./spell-effects');
} catch (err) {
    if (!err || !/Unexpected require/i.test(String(err.message || ''))) throw err;
}
const createSpellEffects = spellEffectsModule?.createSpellEffects || null;
const isNativeServerEffectSpell = spellEffectsModule?.isNativeServerEffectSpell
    || ((id) => ['avadakedavra', 'crucio', 'imperius', 'descendo', 'depulso', 'arrestomomentum', 'transformation']
        .includes(String(id || '').trim().toLowerCase()));

function resolveModVfxForSpell(spellId) {
    const cleanId = String(spellId || '').trim().toLowerCase();
    if (!cleanId || !vfxPacksConfig || !Array.isArray(vfxPacksConfig.packs)) {
        return { modMuzzleVfx: null, modImpactVfx: null, packId: null };
    }
    const orderedPacks = [...vfxPacksConfig.packs]
        .filter((pack) => pack && pack.enabled === true && pack.overrides && typeof pack.overrides === 'object')
        .sort((a, b) => (Number(a.priority) || 100) - (Number(b.priority) || 100));

    let modMuzzleVfx = null;
    let modImpactVfx = null;
    let packId = null;

    for (const pack of orderedPacks) {
        const matchKey = Object.keys(pack.overrides).find((k) => String(k || '').trim().toLowerCase() === cleanId);
        if (!matchKey) continue;
        const override = pack.overrides[matchKey];
        if (!override) continue;
        if (typeof override === 'string') {
            const path = override.trim();
            if (path) {
                if (!modMuzzleVfx) modMuzzleVfx = path;
                if (!modImpactVfx) modImpactVfx = path;
                if (!packId) packId = pack.id || null;
            }
        } else if (typeof override === 'object') {
            const muzzle = typeof override.modMuzzleVfx === 'string' && override.modMuzzleVfx.trim()
                ? override.modMuzzleVfx.trim()
                : (typeof override.muzzleVfx === 'string' ? override.muzzleVfx.trim() : '');
            const impact = typeof override.modImpactVfx === 'string' && override.modImpactVfx.trim()
                ? override.modImpactVfx.trim()
                : (typeof override.impactVfx === 'string' ? override.impactVfx.trim() : '');
            if (!modMuzzleVfx && muzzle) {
                modMuzzleVfx = muzzle;
                if (!packId) packId = pack.id || null;
            }
            if (!modImpactVfx && impact) {
                modImpactVfx = impact;
                if (!packId) packId = pack.id || null;
            }
        }
        if (modMuzzleVfx && modImpactVfx) break;
    }

    return { modMuzzleVfx, modImpactVfx, packId };
}

const RESOURCE_NAME = 'viccs-spells';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const HmpSpells = Imports.get('hmp-spells');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

const BALANCE_MANIFEST_PATH = (typeof __dirname === 'string' && __dirname)
    ? `${__dirname}/../config/balance.manifest.json`
    : 'config/balance.manifest.json';
const baseCatalog = Object.freeze((config.catalog || []).map((entry) => Object.freeze({ ...entry })));
let balanceManifest = null;
let balanceWatcher = null;

function loadBalanceEffective() {
    try {
        if (balanceManifest && ViccsCore.balance?.loadWithManifest) {
            return ViccsCore.balance.loadWithManifest({
                manifest: balanceManifest,
                defaultConfig: balanceDefaultConfig,
            }).effective;
        }
        return ViccsCore.config.load('viccs-spells-balance', balanceDefaultConfig);
    } catch (error) {
        logger.warn(`Fallback de config em viccs-spells-balance: ${error instanceof Error ? error.message : String(error)}`);
        return balanceDefaultConfig;
    }
}

try {
    balanceManifest = ViccsCore.balance?.loadManifest?.(BALANCE_MANIFEST_PATH) || null;
} catch (_) {
    balanceManifest = null;
}

let balanceConfig = loadBalanceEffective();

config = {
    ...config,
    catalog: mergeSpellBalanceConfig(baseCatalog, balanceConfig),
};

const database = createDatabase({ mysql: MySQL, logger });
const accioProtegoRepro = createAccioProtegoRepro({ logger });
Exports.register('accioProtegoRepro', accioProtegoRepro);
const loadoutService = createLoadoutService({
    database,
    hmpSpells: HmpSpells,
    logger,
    isNativeSpell: (id) => isNativeDiamondBarSpell(id, config.catalog),
    normalizeSpell: (id) => normalizeSpellId(id, config.catalog),
    resolveNativeName: resolveNativeLoadoutSpellName,
});
const stateByChar = new Map();
const playerByChar = new Map();
const manaDepletedByChar = new Map();
const actionLimiter = Hmp.rateLimit.create({ limit: 10, windowMs: 4000 });
const CAST_DIAG_THROTTLE_MS = 600;
const LOADOUT_SYNC_SUPPRESS_MS = 700;
const NATIVE_DUPLICATE_ECHO_MS = 450;
const GATHERING_SAFETY_TTL_MS = 15000;
const NATIVE_DAMAGE_ATTRIBUTION_TTL_MS = 2500;
const NATIVE_DAMAGE_ATTRIBUTION_SPELLS = Object.freeze(new Set([
    'accio',
    'levioso',
    'incendio',
    'expelliarmus',
    'confringo',
    'diffindo',
    'flipendo',
    'glacius',
    'bombarda',
    'firestorm',
]));
const pendingNativeDamageCasts = [];
const castDiagLastAt = new Map();
let ready = false;
let manaDrainTimer = null;
let manaDrainInFlight = false;

function logCastDiag(fields = {}) {
    const spellId = String(fields.spellId || fields.spell || '-').trim() || '-';
    const reason = String(fields.reason || '-').trim() || '-';
    const throttleKey = `${spellId.toLowerCase()}:${reason.toLowerCase()}`;
    const now = Date.now();
    const prevAt = Number(castDiagLastAt.get(throttleKey) || 0);
    if (prevAt > 0 && (now - prevAt) < CAST_DIAG_THROTTLE_MS) return false;
    castDiagLastAt.set(throttleKey, now);
    const parts = [
        `source=${fields.source ?? '-'}`,
        `spellId=${spellId}`,
        `slot=${fields.slot ?? '-'}`,
        `loadout=${fields.loadout ?? '-'}`,
        `gathering=${Boolean(fields.gathering)}`,
        `suppressed=${Boolean(fields.suppressed)}`,
        `reason=${reason}`,
        `nativeCooldownMs=${Number(fields.nativeCooldownMs) || 0}`,
    ];
    if (fields.playerId !== undefined) parts.push(`playerId=${fields.playerId}`);
    if (fields.characterId !== undefined) parts.push(`charId=${fields.characterId}`);
    try {
        logger?.info?.(`[cast-diag] ${parts.join(' ')}`);
    } catch (_) { }
    return true;
}

function markLoadoutSyncWindow(entry, now = Date.now()) {
    if (!entry) return;
    entry.lastLoadoutSyncAt = now;
    entry.suppressNativeUntil = Math.max(Number(entry.suppressNativeUntil) || 0, now + LOADOUT_SYNC_SUPPRESS_MS);
}

function isEntryGatheringActive(entry, now = Date.now()) {
    if (!entry || !entry.gatheringActive) return false;
    const until = Number(entry.gatheringUntil) || 0;
    if (until > 0 && now >= until) {
        entry.gatheringActive = false;
        entry.gatheringUntil = 0;
        return false;
    }
    return true;
}

function setEntryGatheringState(entry, active, durationMs = 0, now = Date.now()) {
    if (!entry) return;
    if (!active) {
        entry.gatheringActive = false;
        entry.gatheringUntil = 0;
        return;
    }
    const rawDur = Number(durationMs) || 0;
    const ttl = rawDur > 0
        ? Math.max(1000, Math.min(GATHERING_SAFETY_TTL_MS, rawDur + 500))
        : GATHERING_SAFETY_TTL_MS;
    entry.gatheringActive = true;
    entry.gatheringUntil = now + ttl;
}

function getDiagContext(entry, spellId, slotIndex = null, now = Date.now()) {
    let slot = slotIndex !== null && slotIndex !== undefined && Number.isInteger(Number(slotIndex))
        ? Number(slotIndex) + 1
        : null;
    if (slot === null && Array.isArray(entry?.slots) && spellId) {
        const lower = String(spellId).toLowerCase();
        const found = entry.slots.findIndex((s) => s && String(s).toLowerCase() === lower);
        if (found >= 0) slot = found + 1;
    }
    let loadout = null;
    try {
        const meta = entry?.characterId ? loadoutService.buildHudLoadoutMeta(entry.characterId) : null;
        if (meta && Number.isInteger(meta.activeLoadoutIndex)) loadout = meta.activeLoadoutIndex;
    } catch (_) { }
    return {
        slot,
        loadout,
        gathering: isEntryGatheringActive(entry, now),
    };
}

function resolveEntryFromEventPayload(payload) {
    let cid = Number(payload?.characterId || payload?.character?.id || 0);
    if (!cid && payload?.player) {
        cid = Number(Core.characters?.active?.(payload.player)?.id || 0);
    }
    if (!cid && payload?.player?.id !== undefined) {
        const pid = Number(payload.player.id);
        for (const [charId, mappedPid] of playerByChar.entries()) {
            if (Number(mappedPid) === pid) {
                cid = charId;
                break;
            }
        }
    }
    return cid ? stateByChar.get(cid) || null : null;
}

function getPvpApi() {
    try {
        return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-pvp') : ViccsCore.safeImport?.('hmp-pvp');
    } catch (_) {
        return null;
    }
}

function readServerHealthSnapshot(player) {
    if (!player) return null;
    let vitals = null;
    try {
        const pvp = getPvpApi();
        if (typeof pvp?.vitals === 'function') vitals = pvp.vitals(player.id);
    } catch (_) { }
    if (!vitals) {
        try {
            if (typeof Pvp !== 'undefined' && typeof Pvp?.getVitals === 'function') {
                vitals = Pvp.getVitals(player.id);
            }
        } catch (_) { }
    }
    const vHp = Number(vitals?.hp ?? vitals?.health);
    const vMax = Number(vitals?.max ?? vitals?.maxHealth);
    if (Number.isFinite(vHp)) {
        const pMax = Number(player?.maxHealth);
        const maxHp = Number.isFinite(vMax) && vMax > 0
            ? Math.max(100, vMax)
            : (Number.isFinite(pMax) && pMax > 0 ? Math.max(100, pMax) : 200);
        return { hp: vHp, maxHp, source: 'pvp_vitals' };
    }
    let fallbackHp = NaN;
    try {
        fallbackHp = Number(player?.health ?? player?.getHealth?.());
    } catch (_) { }
    if (Number.isFinite(fallbackHp)) {
        const pMax = Number(player?.maxHealth);
        const maxHp = Number.isFinite(pMax) && pMax > 0 ? Math.max(100, pMax) : 200;
        return { hp: fallbackHp, maxHp, source: 'legacy_player' };
    }
    return null;
}

function getNeedsApi() {
    try {
        return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('viccs-needs') : ViccsCore.safeImport?.('viccs-needs');
    } catch (_) {
        return null;
    }
}

function getSlotCount() {
    return MAX_SPELL_SLOTS;
}

if (Number(config.panel?.slotCount) > MAX_SPELL_SLOTS) {
    logger.warn(`Config panel.slotCount=${config.panel.slotCount} ignorado; teto rígido MAX_SPELL_SLOTS=${MAX_SPELL_SLOTS}.`);
}

function resolveOnlinePlayer(playerOrId) {
    if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) return playerOrId;
    const id = Number(playerOrId);
    if (!Number.isSafeInteger(id) || id <= 0 || typeof PlayerManager === 'undefined') return null;
    if (typeof PlayerManager.getById === 'function') {
        const direct = PlayerManager.getById(id);
        if (direct) return direct;
    }
    if (typeof PlayerManager.getAll === 'function') {
        const all = PlayerManager.getAll();
        if (Array.isArray(all)) return all.find((p) => Number(p?.id) === id) || null;
    }
    return null;
}

function isNativeDiamondBarSpell(spellId, catalog = []) {
    const clean = String(spellId || '').trim().toLowerCase();
    if (!clean) return false;
    const found = (Array.isArray(catalog) ? catalog : []).find((s) => String(s?.id || '').toLowerCase() === clean);
    if (found) return found.nativeCastable !== false;
    return [
        'accio', 'arrestomomentum', 'avadakedavra', 'bombarda', 'confringo',
        'crucio', 'depulso', 'descendo', 'diffindo', 'disillusionment',
        'expelliarmus', 'firestorm', 'flipendo', 'glacius', 'imperius',
        'incendio', 'levioso', 'reparo', 'transformation', 'wingardium',
    ].includes(clean);
}

async function syncHmpSpellsState(player, entry) {
    if (!player || player.connected === false || !entry || !HmpSpells) return;
    try {
        let syncedByMutation = false;
        if (HmpSpells.grants?.list && HmpSpells.grants?.grant) {
            const currentGrants = await HmpSpells.grants.list(player);
            const rawGranted = Array.isArray(currentGrants) ? currentGrants : (currentGrants?.spells || []);
            const grantedSet = new Set(rawGranted.map((s) => String(s).toLowerCase()));
            const learnedResolvedSet = new Set();

            for (const spellId of entry.learned) {
                const resolved = HmpSpells.catalog?.resolve ? HmpSpells.catalog.resolve(spellId) : spellId;
                const finalId = String(resolved || spellId || '').trim();
                if (!finalId) continue;
                learnedResolvedSet.add(finalId.toLowerCase());
                if (!grantedSet.has(finalId.toLowerCase())) {
                    const granted = await HmpSpells.grants.grant(player, finalId, {
                        resource: RESOURCE_NAME,
                        reason: 'sync-learned-spells',
                    });
                    if (granted !== false) syncedByMutation = true;
                }
            }

            if (typeof HmpSpells.grants?.revoke === 'function' && config.featureToggles?.enforceStrictLearnedPolicy !== false) {
                for (const granted of rawGranted) {
                    const cleanGranted = String(granted || '').trim();
                    if (!cleanGranted || learnedResolvedSet.has(cleanGranted.toLowerCase())) continue;
                    const revoked = await HmpSpells.grants.revoke(player, cleanGranted, {
                        resource: RESOURCE_NAME,
                        reason: 'sync-revoked-spells',
                    });
                    if (revoked !== false) syncedByMutation = true;
                }
            }
        }
        if (config.featureToggles?.syncNativeLoadout !== false && HmpSpells.loadouts?.setAssignments) {
            const synced = await loadoutService.syncNativeLoadouts(player, entry.characterId, {
                reason: 'sync-slots',
            });
            if (synced?.synced) syncedByMutation = true;
        }
        if (syncedByMutation) {
            markLoadoutSyncWindow(entry);
        } else if (HmpSpells.policy?.sync) {
            await HmpSpells.policy.sync(player);
            markLoadoutSyncWindow(entry);
        }
    } catch (error) {
        logger.warn(`Falha ao sincronizar hmp-spells para player #${player.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function buildClientPayload(entry) {
    const base = buildSpellsPayload({
        learned: entry.learned,
        slots: entry.slots,
        activeSpell: entry.activeSpell,
        activeSpells: entry.activeSpells,
        catalog: config.catalog || [],
        balanceConfig,
        allowDuplicateSlots: Boolean(config.featureToggles?.allowDuplicateSlots),
        shortcutKey: config.panel?.shortcutKey || 'k',
    });
    const now = Date.now();
    base.slots = base.slots.map((slot) => {
        if (!slot.spellId) return slot;
        const cdEntry = entry.cooldownsUntil.get(slot.spellId.toLowerCase());
        const until = Number(cdEntry?.until || 0);
        const totalMs = Number(cdEntry?.totalMs || 0) || (Math.max(0, Number(slot.cooldownSeconds) || 0) * 1000);
        const remainingMs = Math.max(0, until - now);
        return {
            ...slot,
            cooldownTotalMs: remainingMs > 0 ? totalMs : 0,
            cooldownRemainingMs: remainingMs,
            cooldownEndsAt: remainingMs > 0 ? until : 0,
        };
    });
    if (Array.isArray(base.learned)) {
        base.learned = base.learned.map((spell) => {
            if (!spell?.id) return spell;
            const cdEntry = entry.cooldownsUntil.get(String(spell.id).toLowerCase());
            const until = Number(cdEntry?.until || 0);
            const totalMs = Number(cdEntry?.totalMs || 0) || (Math.max(0, Number(spell.cooldownSeconds) || 0) * 1000);
            const remainingMs = Math.max(0, until - now);
            return {
                ...spell,
                cooldownTotalMs: remainingMs > 0 ? totalMs : 0,
                cooldownRemainingMs: remainingMs,
                cooldownEndsAt: remainingMs > 0 ? until : 0,
            };
        });
    }
    base.silencedUntil = Number(entry.silencedUntil) > now ? Number(entry.silencedUntil) : 0;
    base.manaDepleted = manaDepletedByChar.get(entry.characterId) === true;
    base.balance = {
        manaDrainTickMs: Math.max(200, Number(balanceConfig?.global?.manaDrainTickMs) || 500),
        globalCooldownSeconds: Math.max(0, Number(balanceConfig?.global?.globalCooldownSeconds) || 0),
    };
    try {
        Object.assign(base, loadoutService.buildHudLoadoutMeta(entry.characterId));
    } catch (_) { }
    return base;
}

function emitSpellsState(player, entry) {
    if (!player || player.connected === false || !entry) return;
    const payload = buildClientPayload(entry);
    try {
        player.emit('viccs:spells:state', JSON.stringify(payload));
    } catch (_) { }
    try {
        Events.emit('viccs:spells:updated', {
            playerId: player.id,
            characterId: entry.characterId,
            spells: payload,
        });
    } catch (_) { }
}

async function ensureCharacterSpells(player, characterId) {
    const cid = Number(characterId);
    if (!cid) return null;
    if (player?.id) playerByChar.set(cid, player.id);

    let entry = stateByChar.get(cid);
    if (entry) return entry;

    const [rows, slotRow] = await Promise.all([
        database.listLearned(cid),
        database.getSlots(cid),
    ]);

    const isBrandNewCharacter = !slotRow && (!Array.isArray(rows) || rows.length === 0);
    const learned = isBrandNewCharacter
        ? normalizeLearnedList(rows, config.starter || {}, config.catalog || [])
        : normalizeLearnedList(rows, { initialSpells: [] }, config.catalog || []);
    const existingSet = new Set(rows.map((r) => String(r.spell_id || '').toLowerCase()));
    if (isBrandNewCharacter) {
        for (const s of learned) {
            if (!existingSet.has(s.toLowerCase())) {
                await database.learnSpell(cid, s, 'starter');
            }
        }
    }

    const migration = migrateLegacySlot5(slotRow, learned, config.starter || {}, config.catalog || []);
    const slots = migration.slots;
    let migrationPersisted = false;
    if (!slotRow) {
        await database.saveSlots(cid, slots);
    } else if (migration.migrated) {
        try {
            await database.saveSlots(cid, slots);
            migrationPersisted = true;
            logger.info(`[migracao-slot5] char #${cid}: ${migration.logMessage}`);
        } catch (err) {
            logger.warn(`[migracao-slot5] Falha ao persistir migracao de char #${cid}: ${err instanceof Error ? err.message : String(err)}. Mantendo teto de ${MAX_SPELL_SLOTS} slots em memoria.`);
        }
    }

    const loadoutState = await loadoutService.getLoadouts(cid);
    const activeSlots = Array.isArray(loadoutState?.activeSlots) ? loadoutState.activeSlots : slots;
    const learnedLower = new Set(learned.map((s) => String(s || '').toLowerCase()));
    let effectiveSlots = (Array.isArray(database?.getLoadouts) || typeof database?.getLoadouts === 'function')
        ? activeSlots.map((s) => (s && learnedLower.has(String(s).toLowerCase()) ? s : null))
        : slots;
    if (migration.migrated && migrationPersisted) {
        const existingRows = typeof database?.getLoadouts === 'function' ? await database.getLoadouts(cid) : [];
        if (!Array.isArray(existingRows) || existingRows.length === 0) {
            const migratedRes = await loadoutService.setLoadout(cid, 0, slots, {
                player: null,
                syncLegacySlots: false,
            });
            if (migratedRes?.ok && Array.isArray(migratedRes.activeSlots)) {
                effectiveSlots = migratedRes.activeSlots;
            } else {
                effectiveSlots = slots;
            }
        }
    }

    entry = {
        characterId: cid,
        learned,
        slots: effectiveSlots,
        activeSpell: null,
        activeSpells: new Map(),
        cooldownsUntil: new Map(),
        recentServerCasts: new Map(),
        suppressedStops: new Map(),
        lastCooldownNotifyAt: new Map(),
        globalCooldownUntil: 0,
        suppressNativeUntil: 0,
        lastLoadoutSyncAt: 0,
        gatheringActive: false,
        gatheringUntil: 0,
        silencedUntil: 0,
        lastNativeCastAt: new Map(),
    };
    stateByChar.set(cid, entry);

    if (player) {
        await syncHmpSpellsState(player, entry);
        if (migration.shouldNotify && migrationPersisted) {
            const movedMeta = getSpellMeta(migration.spellId, config.catalog || [], balanceConfig);
            const spellLabel = movedMeta?.name || migration.spellId;
            ViccsUi?.notify?.(player, {
                title: 'Grimório de Magias',
                message: `O espaço 5 foi removido. ${spellLabel} foi guardado no seu Grimório porque os espaços 1–4 estavam cheios.`,
                tone: 'inform',
            });
        }
    }
    return entry;
}

async function assignSlotForPlayer(player, slotIndex, rawSpellId) {
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.' };
    const entry = await ensureCharacterSpells(player, char.id);
    if (!entry) return { ok: false, reason: 'Estado de magias indisponível.' };

    const result = assignSpellSlot({
        slots: entry.slots,
        learned: entry.learned,
        slotIndex,
        spellId: rawSpellId,
        allowDuplicateSlots: Boolean(config.featureToggles?.allowDuplicateSlots),
        catalog: config.catalog || [],
        slotCount: getSlotCount(),
    });
    if (!result.ok) {
        ViccsUi?.notify?.(player, {
            title: 'Grimório de Magias',
            message: result.reason,
            tone: 'warning',
        });
        return result;
    }

    const meta = loadoutService.buildHudLoadoutMeta(char.id);
    const activeIdx = meta.activeLoadoutIndex || 0;
    const loadoutRes = await loadoutService.setLoadoutSlot(char.id, activeIdx, result.slotIndex, result.assigned, {
        allowDuplicateSlots: Boolean(config.featureToggles?.allowDuplicateSlots),
        player: null,
    });
    if (!loadoutRes?.ok) {
        logger.warn(`[viccs-spells][loadouts] Falha ao gravar slot ${result.slotIndex + 1} do conjunto ${activeIdx} (char #${char.id}): ${loadoutRes?.message || loadoutRes?.code || 'erro desconhecido'}`);
        return { ok: false, reason: loadoutRes?.message || 'Falha ao salvar espaço no conjunto ativo.' };
    }
    entry.slots = Array.isArray(loadoutRes.activeSlots) ? loadoutRes.activeSlots : result.slots;
    markLoadoutSyncWindow(entry);
    await syncHmpSpellsState(player, entry);
    emitSpellsState(player, entry);
    logger.info(`[viccs-spells][loadouts] Slot ${result.slotIndex + 1} atualizado no conjunto ${meta.activeLoadoutRoman || 'I'} (char #${char.id}) -> ${result.assigned || 'vazio'}`);

    Events.emit('viccs:spells:slotChanged', {
        playerId: player.id,
        characterId: char.id,
        slot: result.slotIndex + 1,
        spellId: result.assigned,
    });
    return result;
}

const cooldownSyncTimers = new Map();

function scheduleCooldownExpirySync(player, entry, spellId, cdMs) {
    if (!player || !entry || !spellId || cdMs <= 0) return;
    const key = `${player.id}:${String(spellId).toLowerCase()}`;
    const prev = cooldownSyncTimers.get(key);
    if (prev) {
        clearTimeout(prev);
        cooldownSyncTimers.delete(key);
    }
    const timer = setTimeout(() => {
        cooldownSyncTimers.delete(key);
        if (!player || player.connected === false) return;
        const activeEntry = stateByChar.get(entry.characterId);
        if (!activeEntry) return;
        const spellKey = String(spellId).toLowerCase();
        const tracked = activeEntry.cooldownsUntil?.get?.(spellKey);
        if (tracked && Number(tracked.until) <= Date.now()) {
            activeEntry.cooldownsUntil.delete(spellKey);
        }
        emitSpellsState(player, activeEntry);
    }, cdMs + 60);
    timer.unref?.();
    cooldownSyncTimers.set(key, timer);
}

function getSpellCooldownMs(meta) {
    return Math.max(0, Math.round((Number(meta?.cooldownSeconds) || 0) * 1000));
}

function setSpellCooldown(entry, meta, now = Date.now(), player = null) {
    const cdMs = getSpellCooldownMs(meta);
    if (cdMs > 0 && meta?.id) {
        entry.cooldownsUntil.set(meta.id.toLowerCase(), {
            until: now + cdMs,
            totalMs: cdMs,
        });
        if (player) {
            scheduleCooldownExpirySync(player, entry, meta.id, cdMs);
        }
    }
    return cdMs;
}

function syncManaRegenPause(player, entry) {
    if (!player || !entry) return;
    if (balanceConfig?.global?.pauseManaRegenWhileChanneling === false) return;
    const needsApi = getNeedsApi();
    if (needsApi?.needs?.setManaRegenPaused) {
        needsApi.needs.setManaRegenPaused(player, entry.activeSpells.size > 0);
    }
}

function emitForceStopSpell(player, entry, spellId, reason = 'blocked') {
    if (!player || player.connected === false || !spellId) return;
    const key = String(spellId).toLowerCase();
    entry?.suppressedStops?.set(key, Date.now() + 2500);
    try {
        player.emit('viccs:spells:forceStop', JSON.stringify({ spellId, reason }));
    } catch (_) { }
}

function emitNativeBlock(player, entry, meta, reason, remainingMs = 0, manaCost = 0) {
    if (!player || player.connected === false || !meta?.id) return;
    try {
        player.emit('viccs:spells:nativeBlock', JSON.stringify({
            spellId: meta.id,
            spellName: meta.name || meta.id,
            reason: String(reason || 'blocked'),
            remainingMs: Math.max(0, Math.round(Number(remainingMs) || 0)),
            manaCost: Math.max(0, Number(manaCost) || 0),
        }));
    } catch (_) { }
    emitForceStopSpell(player, entry, meta.id, reason);
}

function emitManaLock(player, locked) {
    if (!player || player.connected === false) return;
    try {
        player.emit('viccs:spells:manaLock', JSON.stringify({
            locked: Boolean(locked),
            timestamp: Date.now(),
        }));
    } catch (_) { }
}

function resolvePlayerAndCharFromNeedsEvent(payload) {
    let player = null;
    let charId = 0;
    if (payload && typeof payload === 'object') {
        if (payload.player && typeof payload.player === 'object') player = payload.player;
        else if (typeof payload.emit === 'function' && 'id' in payload) player = payload;
        charId = Number(payload.characterId || payload.character?.id || payload.charId || 0);
        if (!player && payload.playerId !== undefined && payload.playerId !== null) {
            player = resolveOnlinePlayer(payload.playerId);
        }
    } else if (typeof payload === 'number') {
        player = resolveOnlinePlayer(payload);
    }
    if (!charId && player) {
        charId = Number(Core.characters?.active?.(player)?.id || 0);
        if (!charId && player.id !== undefined) {
            for (const [cid, pid] of playerByChar.entries()) {
                if (Number(pid) === Number(player.id)) {
                    charId = cid;
                    break;
                }
            }
        }
    }
    if (!player && charId) {
        const pid = playerByChar.get(charId);
        if (pid) player = resolveOnlinePlayer(pid);
    }
    return { player, charId };
}

function deactivateToggleSpell(player, entry, meta, { reason = 'manual', forceClientStop = false, now = Date.now() } = {}) {
    if (!entry || !meta?.id) return { stopped: false, cooldownMs: 0 };
    const key = meta.id.toLowerCase();
    const wasActive = entry.activeSpells.has(key) || (entry.activeSpell && entry.activeSpell.toLowerCase() === key);
    if (!wasActive) return { stopped: false, cooldownMs: 0 };

    entry.activeSpells.delete(key);
    if (entry.activeSpell && entry.activeSpell.toLowerCase() === key) {
        const nextActive = entry.activeSpells.values().next().value;
        entry.activeSpell = nextActive ? nextActive.spellId : null;
    }

    syncManaRegenPause(player, entry);

    let cdMs = 0;
    if (meta.cooldownOnDeactivate !== false) {
        cdMs = setSpellCooldown(entry, meta, now, player);
    }

    if (forceClientStop) {
        emitForceStopSpell(player, entry, meta.id, reason);
    }

    emitSpellsState(player, entry);
    return { stopped: true, cooldownMs: cdMs };
}

async function executeSpellActivation(player, entry, meta, { source = 'slot', slotIndex = null } = {}) {
    if (!player || !entry || !meta?.id) return { ok: false, reason: 'Feitiço inválido.' };
    if (meta.enabled === false) {
        return { ok: false, reason: `${meta.name} está temporariamente desativado.` };
    }

    const key = meta.id.toLowerCase();
    const now = Date.now();
    const diagCtx = getDiagContext(entry, meta.id, slotIndex, now);
    const isToggleActive = Boolean(meta.isToggle && (entry.activeSpells.has(key) || (entry.activeSpell && entry.activeSpell.toLowerCase() === key)));

    // Silencio! Bloqueia TODOS os casts (slot, voice e native) enquanto silencedUntil > now.
    const silencedUntil = Number(entry.silencedUntil) || 0;
    if (silencedUntil > now) {
        const remainingMs = Math.max(0, silencedUntil - now);
        const secs = Math.max(1, Math.ceil(remainingMs / 1000));
        logCastDiag({
            source,
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: true,
            reason: 'silenced',
            nativeCooldownMs: remainingMs,
            playerId: player.id,
            characterId: entry.characterId,
        });
        const reasonText = `Você está silenciado! Aguarde ${secs}s para conjurar.`;
        ViccsUi?.notify?.(player, {
            title: 'Silenciado',
            message: reasonText,
            tone: 'warning',
        });
        try {
            player.emit('viccs:spells:castFailed', JSON.stringify({
                spellId: meta.id,
                spellName: meta.name,
                code: 'silenced',
                remainingSeconds: secs,
                remainingMs,
                reason: reasonText,
            }));
        } catch (_) { }
        if (source === 'native') {
            emitNativeBlock(player, entry, meta, 'silenced', remainingMs, Number(meta.manaCost) || 0);
        }
        emitSpellsState(player, entry);
        return { ok: false, code: 'silenced', remainingMs, reason: reasonText };
    }

    if (isToggleActive) {
        const res = deactivateToggleSpell(player, entry, meta, {
            reason: 'manual',
            forceClientStop: false,
            now,
        });
        logCastDiag({
            source,
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: false,
            reason: 'toggle_off',
            nativeCooldownMs: res.cooldownMs || 0,
            playerId: player.id,
            characterId: entry.characterId,
        });
        return { ok: true, spellId: meta.id, active: false, cooldownMs: res.cooldownMs };
    }

    const cdEntry = entry.cooldownsUntil.get(key);
    const cdUntil = Number(cdEntry?.until || 0);
    if (cdUntil > now) {
        const secs = Math.max(1, Math.ceil((cdUntil - now) / 1000));
        const remainingMs = Math.max(0, cdUntil - now);
        logCastDiag({
            source,
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: true,
            reason: 'cooldown',
            nativeCooldownMs: remainingMs,
            playerId: player.id,
            characterId: entry.characterId,
        });
        const reasonText = `Aguarde ${secs}s para conjurar ${meta.name} novamente.`;
        const lastCdNotify = Number(entry.lastCooldownNotifyAt?.get(key) || 0);
        if (balanceConfig?.global?.notifyOnCooldown !== false && (now - lastCdNotify) >= 1200) {
            entry.lastCooldownNotifyAt?.set(key, now);
            ViccsUi?.notify?.(player, {
                title: meta.name,
                message: reasonText,
                tone: 'warning',
            });
        }
        try {
            player.emit('viccs:spells:castFailed', JSON.stringify({
                spellId: meta.id,
                spellName: meta.name,
                code: 'cooldown',
                remainingSeconds: secs,
                reason: reasonText,
            }));
        } catch (_) { }
        if (source === 'native') {
            emitNativeBlock(player, entry, meta, 'cooldown', remainingMs, Number(meta.manaCost) || 0);
        }
        emitSpellsState(player, entry);
        return { ok: false, code: 'cooldown', remainingMs, reason: 'Feitiço em recarga.' };
    }

    const manaCost = Math.max(0, Number(meta.manaCost) || 0);
    if (manaCost > 0) {
        if (manaDepletedByChar.get(entry.characterId) === true) {
            logCastDiag({
                source,
                spellId: meta.id,
                slot: diagCtx.slot,
                loadout: diagCtx.loadout,
                gathering: diagCtx.gathering,
                suppressed: true,
                reason: 'mana_depleted_lock',
                nativeCooldownMs: 0,
                playerId: player.id,
                characterId: entry.characterId,
            });
            const reasonText = `Sua mana está esgotada! Aguarde recuperar para conjurar ${meta.name}.`;
            if (balanceConfig?.global?.notifyOnInsufficientMana !== false) {
                ViccsUi?.notify?.(player, {
                    title: 'Mana Esgotada',
                    message: reasonText,
                    tone: 'warning',
                });
            }
            try {
                player.emit('viccs:spells:castFailed', JSON.stringify({
                    spellId: meta.id,
                    spellName: meta.name,
                    code: 'insufficient_mana',
                    manaCost,
                    reason: reasonText,
                }));
            } catch (_) { }
            if (source === 'native') {
                emitNativeBlock(player, entry, meta, 'insufficient_mana', 0, manaCost);
            }
            emitSpellsState(player, entry);
            return { ok: false, code: 'insufficient_mana', reason: reasonText };
        }
        const needsApi = getNeedsApi();
        if (needsApi?.needs?.consumeMana) {
            const manaRes = await needsApi.needs.consumeMana(player, manaCost);
            if (!manaRes?.ok) {
                logCastDiag({
                    source,
                    spellId: meta.id,
                    slot: diagCtx.slot,
                    loadout: diagCtx.loadout,
                    gathering: diagCtx.gathering,
                    suppressed: true,
                    reason: 'insufficient_mana',
                    nativeCooldownMs: 0,
                    playerId: player.id,
                    characterId: entry.characterId,
                });
                const reasonText = manaRes?.reason || `Mana insuficiente para conjurar ${meta.name} (${manaCost} de mana).`;
                if (balanceConfig?.global?.notifyOnInsufficientMana !== false) {
                    ViccsUi?.notify?.(player, {
                        title: 'Mana Insuficiente',
                        message: reasonText,
                        tone: 'warning',
                    });
                }
                try {
                    player.emit('viccs:spells:castFailed', JSON.stringify({
                        spellId: meta.id,
                        spellName: meta.name,
                        code: 'insufficient_mana',
                        manaCost,
                        reason: reasonText,
                    }));
                } catch (_) { }
                if (source === 'native') {
                    emitNativeBlock(player, entry, meta, 'insufficient_mana', 0, manaCost);
                }
                emitSpellsState(player, entry);
                return { ok: false, code: 'insufficient_mana', reason: manaRes?.reason || 'Mana insuficiente.' };
            }
        }
    }

    let cdMs = 0;
    if (meta.isToggle) {
        entry.activeSpells.set(key, {
            spellId: meta.id,
            startedAt: now,
            lastDrainAt: now,
            spentTotal: manaCost,
        });
        entry.activeSpell = meta.id;
        syncManaRegenPause(player, entry);
        if (meta.cooldownOnDeactivate === false) {
            cdMs = setSpellCooldown(entry, meta, now, player);
        }
    } else {
        cdMs = setSpellCooldown(entry, meta, now, player);
    }

    const gcdMs = Math.max(0, Math.round((Number(balanceConfig?.global?.globalCooldownSeconds) || 0) * 1000));
    if (gcdMs > 0) entry.globalCooldownUntil = now + gcdMs;

    logCastDiag({
        source,
        spellId: meta.id,
        slot: diagCtx.slot,
        loadout: diagCtx.loadout,
        gathering: diagCtx.gathering,
        suppressed: false,
        reason: 'activated',
        nativeCooldownMs: cdMs,
        playerId: player.id,
        characterId: entry.characterId,
    });

    emitSpellsState(player, entry);
    return {
        ok: true,
        spellId: meta.id,
        active: true,
        cooldownMs: cdMs,
        slot: slotIndex !== null ? slotIndex + 1 : null,
    };
}

let customFxSeq = 1;

function parseClientPayload(raw, fallback = null) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw !== undefined ? raw : fallback;
}

function readPlayerPositionAndLocation(player) {
    let pos = player?.position || null;
    let loc = null;
    try { loc = typeof player?.location === 'function' ? player.location() : null; } catch (_) { }
    if (!pos && loc) pos = { x: loc.x, y: loc.y, z: loc.z };
    return {
        pos: pos && Number.isFinite(Number(pos.x)) ? { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) } : null,
        yaw: Number.isFinite(Number(loc?.yaw)) ? Number(loc.yaw) : (Number(player?.rotation?.yaw) || 0),
        virtualWorld: Number(player?.virtualWorld ?? 0),
        areaId: loc?.areaId || player?.areaId || null,
    };
}

function findAimedTargetPlayer(caster, origin, aimYawDeg, rangeMeters = 18) {
    if (!origin || typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') return null;
    const rangeCm = Math.max(250, (Number(rangeMeters) || 18) * 100);
    const rad = (Number(aimYawDeg) || 0) * (Math.PI / 180);
    const fx = Math.cos(rad);
    const fy = Math.sin(rad);
    const casterInfo = readPlayerPositionAndLocation(caster);
    let best = null;
    let bestScore = Infinity;

    for (const candidate of PlayerManager.getAll() || []) {
        if (!candidate || candidate.id === caster.id || candidate.connected === false) continue;
        const cInfo = readPlayerPositionAndLocation(candidate);
        if (!cInfo.pos) continue;
        if (cInfo.virtualWorld !== casterInfo.virtualWorld) continue;
        if (casterInfo.areaId && cInfo.areaId && String(casterInfo.areaId) !== String(cInfo.areaId)) continue;

        const dx = cInfo.pos.x - origin.x;
        const dy = cInfo.pos.y - origin.y;
        const dz = cInfo.pos.z - origin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > rangeCm || dist < 10) continue;
        const horiz = Math.hypot(dx, dy) || 1;
        const dot = (dx * fx + dy * fy) / horiz;
        if (dot < 0.82 && dist > 180) continue; // ~35 deg cone na frente do bruxo
        const score = dist * (1.25 - dot);
        if (score < bestScore) {
            bestScore = score;
            best = { player: candidate, pos: cInfo.pos, distanceCm: dist };
        }
    }
    return best;
}

function spawnServerSpellFx(assetPath, pos, playerInfo, ttl = 2.4, scale = 1.0) {
    if (!assetPath || !pos || typeof Fx === 'undefined' || typeof Fx.create !== 'function') return;
    try {
        const fx = Fx.create(`viccs:spell:${customFxSeq++}`, assetPath, {
            x: Number(pos.x),
            y: Number(pos.y),
            z: Number(pos.z),
            scale,
            ttl,
            streamRange: 4500,
        });
        if (fx && typeof fx.setVirtualWorld === 'function') {
            fx.setVirtualWorld(playerInfo.virtualWorld || 0, playerInfo.areaId || undefined);
        }
    } catch (_) { }
}

function playServerSpellSound(player, pos, sfxName) {
    if (!sfxName) return;
    try {
        const hmpAudio = ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-audio') : ViccsCore.safeImport?.('hmp-audio');
        if (hmpAudio?.sounds?.playAt && pos) {
            hmpAudio.sounds.playAt({ resource: RESOURCE_NAME, id: `cast-${player.id}` }, sfxName, pos, { range: 2800, duration: 3 });
            return;
        }
    } catch (_) { }
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSoundAt === 'function' && pos) {
            Audio.playSoundAt(sfxName, pos.x, pos.y, pos.z, { duration: 3 });
        }
    } catch (_) { }
}

const spellEffects = createSpellEffects
    ? createSpellEffects({
        getCharId: (p) => Number(Core.characters?.active?.(p)?.id || p?.characterId || 0),
        getEntryForPlayer: (p) => {
            const cid = Number(Core.characters?.active?.(p)?.id || 0);
            if (cid) return stateByChar.get(cid) || null;
            if (p?.id !== undefined) {
                for (const [entryCid, pid] of playerByChar.entries()) {
                    if (Number(pid) === Number(p.id)) return stateByChar.get(entryCid) || null;
                }
            }
            return null;
        },
        readHealth: readServerHealthSnapshot,
        readPos: readPlayerPositionAndLocation,
        getAllPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
            ? PlayerManager.getAll()
            : []),
        getPvpApi,
        getPvpGlobal: () => (typeof Pvp !== 'undefined' ? Pvp : null),
        getZonesApi: () => ViccsCore.ecosystem?.getApi?.('viccs-zones') || null,
        getNeedsApi,
        getDownedService: () => ViccsCore?.downed || null,
        getBalanceConfig: () => balanceConfig,
        canApplyDamage: canApplySpellDamage,
        tryRevive: tryReviveDownedTarget,
        spawnFx: spawnServerSpellFx,
        playSound: playServerSpellSound,
        notify: (p, n) => ViccsUi?.notify?.(p, n),
        onDispelToggles: (cleanTarget) => {
            const cleanChar = Core.characters?.active?.(cleanTarget);
            const cleanEntry = cleanChar?.id ? stateByChar.get(cleanChar.id) : null;
            if (cleanEntry?.activeSpells?.size) {
                for (const [, activeInfo] of [...cleanEntry.activeSpells.entries()]) {
                    const actMeta = getSpellMeta(activeInfo.spellId, config.catalog || [], balanceConfig);
                    deactivateToggleSpell(cleanTarget, cleanEntry, actMeta, { reason: 'finite_dispel', forceClientStop: true });
                }
            }
        },
    })
    : null;

async function applyCustomSpellWorldEffects(caster, meta, castContext = {}) {
    if (spellEffects) {
        return await spellEffects.applyEffect(caster, meta, castContext);
    }
    return { applied: false, targetPoint: null };
}

async function castFromSlotForPlayer(player, slotIndex, castContext = {}) {
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.' };
    const entry = await ensureCharacterSpells(player, char.id);
    if (!entry) return { ok: false, reason: 'Estado de magias indisponível.' };

    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_SPELL_SLOTS || idx >= entry.slots.length) {
        return { ok: false, reason: 'Espaço de magia inválido.' };
    }
    const spellId = entry.slots[idx];
    if (!spellId) {
        return { ok: false, reason: `O espaço ${idx + 1} está vazio.` };
    }

    const meta = getSpellMeta(spellId, config.catalog || [], balanceConfig);
    const nativeCast = isNativeDiamondBarSpell(meta.id, config.catalog);

    const key = spellId.toLowerCase();
    const now = Date.now();
    const diagCtx = getDiagContext(entry, meta.id, idx, now);
    logCastDiag({
        source: 'slot',
        spellId: meta.id,
        slot: diagCtx.slot,
        loadout: diagCtx.loadout,
        gathering: diagCtx.gathering,
        suppressed: false,
        reason: 'slot_cast_request',
        nativeCooldownMs: 0,
        playerId: player.id,
        characterId: entry.characterId,
    });
    entry.recentServerCasts.set(key, now);
    if (meta.isToggle && entry.activeSpells.has(key)) {
        entry.suppressedStops.set(key, Date.now() + 2500);
    }

    const outcome = await executeSpellActivation(player, entry, meta, { source: 'slot', slotIndex: idx });
    if (!outcome.ok) return outcome;

    let targetPoint = null;
    if (!nativeCast && outcome.active !== false) {
        const fxOutcome = await applyCustomSpellWorldEffects(player, meta, castContext);
        targetPoint = fxOutcome?.targetPoint || null;
    }

    const modVfx = resolveModVfxForSpell(meta.id);
    player.emit('viccs:spells:castApproved', JSON.stringify({
        slot: idx + 1,
        spellId: meta.id,
        spellName: meta.name,
        active: outcome.active,
        cooldownMs: outcome.cooldownMs,
        nativeCast,
        castAbility: meta.castAbility || null,
        muzzleVfx: meta.muzzleVfx || null,
        impactVfx: meta.impactVfx || meta.muzzleVfx || null,
        modMuzzleVfx: modVfx.modMuzzleVfx || null,
        modImpactVfx: modVfx.modImpactVfx || null,
        castSfx: meta.castSfx || null,
        impactSfx: meta.impactSfx || null,
        effectType: meta.effectType || null,
        rangeMeters: Number(meta.rangeMeters) || 18,
        durationSeconds: Number(meta.durationSeconds) || 0,
        targetPoint,
    }));

    return { ok: true, spellId: meta.id, active: outcome.active, nativeCast };
}

async function learnSpellForCharacter(playerOrCharId, rawSpellId, source = 'quest') {
    const isPlayer = playerOrCharId && typeof playerOrCharId === 'object' && 'id' in playerOrCharId;
    const player = isPlayer ? playerOrCharId : null;
    const charId = isPlayer ? Number(Core.characters?.active?.(player)?.id || 0) : Number(playerOrCharId);
    if (!charId) return { ok: false, reason: 'Personagem inválido.' };

    const spellId = normalizeSpellId(rawSpellId, config.catalog || []);
    if (!spellId) return { ok: false, reason: 'Feitiço inválido.' };

    const onlinePlayer = player || resolveOnlinePlayer(playerByChar.get(charId));
    const entry = await ensureCharacterSpells(onlinePlayer, charId);
    if (!entry) return { ok: false, reason: 'Estado indisponível.' };

    if (!entry.learned.some((s) => s.toLowerCase() === spellId.toLowerCase())) {
        entry.learned.push(spellId);
        await database.learnSpell(charId, spellId, source);
    }

    if (onlinePlayer) {
        await syncHmpSpellsState(onlinePlayer, entry);
        emitSpellsState(onlinePlayer, entry);
        const meta = getSpellMeta(spellId, config.catalog || [], balanceConfig);
        ViccsUi?.notify?.(onlinePlayer, {
            title: 'Novo Feitiço Aprendido',
            message: `${meta.name} foi adicionado ao seu grimório. Pressione ${String(config.panel?.shortcutKey || 'K').toUpperCase()} para equipar.`,
            tone: 'success',
        });
    }

    Events.emit('viccs:spells:learned', {
        characterId: charId,
        playerId: onlinePlayer?.id ?? null,
        spellId,
        source,
    });
    return { ok: true, spellId };
}

async function unlearnSpellForCharacter(playerOrCharId, rawSpellId, source = 'admin') {
    const isPlayer = playerOrCharId && typeof playerOrCharId === 'object' && 'id' in playerOrCharId;
    const player = isPlayer ? playerOrCharId : null;
    const charId = isPlayer ? Number(Core.characters?.active?.(player)?.id || 0) : Number(playerOrCharId);
    if (!charId) return { ok: false, reason: 'Personagem inválido.' };

    const spellId = normalizeSpellId(rawSpellId, config.catalog || []);
    if (!spellId) return { ok: false, reason: 'Feitiço inválido.' };

    const onlinePlayer = player || resolveOnlinePlayer(playerByChar.get(charId));
    const entry = await ensureCharacterSpells(onlinePlayer, charId);
    if (!entry) return { ok: false, reason: 'Estado indisponível.' };

    const lower = spellId.toLowerCase();
    const meta = getSpellMeta(spellId, config.catalog || [], balanceConfig);
    if (onlinePlayer && entry.activeSpells.has(lower)) {
        deactivateToggleSpell(onlinePlayer, entry, meta, {
            reason: 'revoked',
            forceClientStop: true,
        });
    }

    entry.learned = entry.learned.filter((s) => String(s).toLowerCase() !== lower);
    await database.unlearnSpell(charId, spellId);
    const loadoutRes = await loadoutService.removeSpellFromAllLoadouts(charId, spellId, { player: null });
    if (loadoutRes?.ok && Array.isArray(loadoutRes.activeSlots)) {
        entry.slots = loadoutRes.activeSlots;
    } else {
        let slotsChanged = false;
        entry.slots = entry.slots.map((s) => {
            if (s && String(s).toLowerCase() === lower) {
                slotsChanged = true;
                return null;
            }
            return s;
        });
        if (slotsChanged) {
            await database.saveSlots(charId, entry.slots);
        }
    }

    if (onlinePlayer) {
        if (HmpSpells?.grants?.revoke) {
            const resolved = HmpSpells.catalog?.resolve ? HmpSpells.catalog.resolve(spellId) : spellId;
            await HmpSpells.grants.revoke(onlinePlayer, resolved || spellId, {
                resource: RESOURCE_NAME,
                reason: `unlearn:${source}`,
            }).catch(() => false);
        }
        await syncHmpSpellsState(onlinePlayer, entry);
        emitSpellsState(onlinePlayer, entry);
        ViccsUi?.notify?.(onlinePlayer, {
            title: 'Feitiço Revogado',
            message: `${meta?.name || spellId} foi removido do seu grimório.`,
            tone: 'warning',
        });
    }

    Events.emit('viccs:spells:revoked', {
        characterId: charId,
        playerId: onlinePlayer?.id ?? null,
        spellId,
        source,
    });
    return { ok: true, spellId };
}

Events.onClient('viccs:spells:panel:request', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    void ensureCharacterSpells(player, char.id).then((entry) => {
        if (entry) emitSpellsState(player, entry);
    });
});

Events.onClient('viccs:spells:slot:assign', (player, rawPayload, legacySpellId) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const parsed = parseClientPayload(rawPayload, rawPayload);
    let slotIndex = rawPayload;
    let spellId = legacySpellId;
    if (parsed && typeof parsed === 'object' && 'slotIndex' in parsed) {
        slotIndex = parsed.slotIndex;
        spellId = parsed.spellId;
    }
    void assignSlotForPlayer(player, slotIndex, spellId || null);
});

Events.onClient('viccs:spells:slot:cast', (player, rawPayload) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const parsed = parseClientPayload(rawPayload, rawPayload);
    const slotIndex = parsed && typeof parsed === 'object' ? parsed.slotIndex : parsed;
    const castContext = parsed && typeof parsed === 'object' ? parsed : {};
    void castFromSlotForPlayer(player, slotIndex, castContext);
});

function toFiniteVec3(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return { x, y, z };
}

function buildNativeCastContext(payload) {
    const rawOrigin = payload?.origin ?? payload?.cast?.origin ?? payload?.cast?.wand ?? null;
    const rawHitPosition = payload?.hitPosition ?? payload?.cast?.hitPosition ?? null;
    const rawAimYaw = payload?.aimYaw ?? payload?.cast?.aimYaw;
    const origin = toFiniteVec3(rawOrigin);
    const hitPosition = toFiniteVec3(rawHitPosition);
    const aimYawNum = Number(rawAimYaw);
    const ctx = { isNativeTrigger: true };
    if (origin) ctx.origin = origin;
    if (rawAimYaw !== null && rawAimYaw !== undefined && rawAimYaw !== '' && Number.isFinite(aimYawNum)) {
        ctx.aimYaw = aimYawNum;
    }
    if (hitPosition) ctx.hitPosition = hitPosition;
    return ctx;
}

function prunePendingNativeDamageCasts(now = Date.now()) {
    for (let i = pendingNativeDamageCasts.length - 1; i >= 0; i -= 1) {
        if (now > pendingNativeDamageCasts[i].expiresAt) {
            pendingNativeDamageCasts.splice(i, 1);
        }
    }
}

function recordNativeDamageCastAttribution(caster, meta, castContext = {}, now = Date.now()) {
    if (!caster || !meta?.id) return false;
    const lowerId = String(meta.id).trim().toLowerCase();
    if (!NATIVE_DAMAGE_ATTRIBUTION_SPELLS.has(lowerId)) return false;
    if (!((Number(meta.damage) || 0) > 0)) return false;
    prunePendingNativeDamageCasts(now);
    const cInfo = readPlayerPositionAndLocation(caster);
    const origin = toFiniteVec3(castContext.origin) || cInfo.pos;
    const aimYaw = Number.isFinite(Number(castContext.aimYaw)) ? Number(castContext.aimYaw) : cInfo.yaw;
    const hitPosition = toFiniteVec3(castContext.hitPosition);
    const rangeMeters = Math.max(4, Number(meta.rangeMeters) || 18);
    pendingNativeDamageCasts.push({
        attacker: caster,
        attackerId: caster.id ?? null,
        spellId: meta.id,
        lowerId,
        damage: Number(meta.damage) || 0,
        origin,
        aimYaw,
        hitPosition,
        rangeCm: rangeMeters * 100,
        virtualWorld: cInfo.virtualWorld,
        areaId: cInfo.areaId,
        castAt: now,
        expiresAt: now + NATIVE_DAMAGE_ATTRIBUTION_TTL_MS,
        attributedVictims: new Set(),
    });
    if (pendingNativeDamageCasts.length > 64) {
        pendingNativeDamageCasts.splice(0, pendingNativeDamageCasts.length - 64);
    }
    return true;
}

function emitNativeAttributedPvpDamage(victim, amount, sourceNpcId, enemyIdOrMeta) {
    try {
        if (!victim || typeof victim !== 'object') return false;
        const dmg = Number(amount);
        if (!Number.isFinite(dmg) || dmg <= 0) return false;
        const npcNum = Number(sourceNpcId);
        if (sourceNpcId !== null && sourceNpcId !== undefined && sourceNpcId !== '' && Number.isFinite(npcNum) && npcNum > 0) {
            return false;
        }
        const metaObj = enemyIdOrMeta && typeof enemyIdOrMeta === 'object' ? enemyIdOrMeta : null;
        if (metaObj && ((metaObj.attackerPlayerId !== undefined && metaObj.attackerPlayerId !== null) || metaObj.sourcePlayer || metaObj.attacker)) {
            return false;
        }
        const now = Date.now();
        prunePendingNativeDamageCasts(now);
        if (!pendingNativeDamageCasts.length) return false;

        const victimId = victim.id ?? null;
        const victimKey = victimId !== null && victimId !== undefined ? String(victimId) : '';
        const vInfo = readPlayerPositionAndLocation(victim);
        const enemyHint = String(
            typeof enemyIdOrMeta === 'string'
                ? enemyIdOrMeta
                : (metaObj?.spellId || metaObj?.enemyId || ''),
        ).trim().toLowerCase();

        let best = null;
        let bestScore = Infinity;
        for (let i = pendingNativeDamageCasts.length - 1; i >= 0; i -= 1) {
            const item = pendingNativeDamageCasts[i];
            if (!item.attacker || item.attacker.connected === false) continue;
            if (victimKey && item.attackerId !== null && String(item.attackerId) === victimKey) continue;
            if (victimKey && item.attributedVictims.has(victimKey)) continue;
            if (item.virtualWorld !== vInfo.virtualWorld) continue;
            if (item.areaId && vInfo.areaId && String(item.areaId) !== String(vInfo.areaId)) continue;

            let spellExact = false;
            if (enemyHint) {
                if (enemyHint === item.lowerId || enemyHint.includes(item.lowerId)) {
                    spellExact = true;
                } else {
                    continue;
                }
            }

            let distScore = 500;
            if (item.hitPosition && vInfo.pos) {
                const hitDist = Math.hypot(
                    vInfo.pos.x - item.hitPosition.x,
                    vInfo.pos.y - item.hitPosition.y,
                    vInfo.pos.z - item.hitPosition.z,
                );
                if (hitDist > 350) continue;
                distScore = hitDist;
            } else if (item.origin && vInfo.pos) {
                const dx = vInfo.pos.x - item.origin.x;
                const dy = vInfo.pos.y - item.origin.y;
                const dz = vInfo.pos.z - item.origin.z;
                const dist = Math.hypot(dx, dy, dz);
                if (dist > item.rangeCm + 250) continue;
                if (Number.isFinite(item.aimYaw) && dist > 250) {
                    const rad = item.aimYaw * (Math.PI / 180);
                    const horiz = Math.hypot(dx, dy) || 1;
                    const dot = (dx * Math.cos(rad) + dy * Math.sin(rad)) / horiz;
                    if (dot < 0.70) continue;
                    distScore = dist * (1.25 - dot);
                } else {
                    distScore = dist;
                }
            }

            const ageMs = Math.max(0, now - item.castAt);
            const score = (spellExact ? 0 : 1000) + distScore + ageMs * 0.25;
            if (score < bestScore) {
                bestScore = score;
                best = item;
            }
        }
        if (!best) return false;
        if (victimKey) best.attributedVictims.add(victimKey);
        const pos = vInfo.pos || best.hitPosition || null;
        Events.emit('viccs:combat:pvpDamage', {
            attacker: best.attacker,
            victim,
            attackerPlayer: best.attacker,
            victimPlayer: victim,
            attackerId: best.attackerId,
            victimId,
            amount: dmg,
            damage: dmg,
            spellId: best.spellId,
            pos,
            hitPosition: best.hitPosition || pos,
            source: 'viccs-spells:native-attribution',
        });
        return true;
    } catch (_) {
        return false;
    }
}

Events.on('hmp:spells:cast', (payload) => {
    const player = payload?.player;
    const charId = Number(payload?.character?.id || Core.characters?.active?.(player)?.id || 0);
    if (!player || !charId) return;
    const entry = stateByChar.get(charId);
    if (!entry) return;
    const spellId = normalizeSpellId(payload?.spell || payload?.name, config.catalog || []);
    if (!spellId) return;
    const meta = getSpellMeta(spellId, config.catalog || [], balanceConfig);
    const key = meta.id.toLowerCase();
    const now = Date.now();
    const diagCtx = getDiagContext(entry, meta.id, null, now);
    const recentServerCastAt = Number(entry.recentServerCasts?.get(key) || 0);
    if (recentServerCastAt && (now - recentServerCastAt) < 1200) {
        entry.recentServerCasts.delete(key);
        logCastDiag({
            source: 'native',
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: true,
            reason: 'recent_server_cast',
            nativeCooldownMs: 0,
            playerId: player.id,
            characterId: charId,
        });
        return;
    }
    if (now < (Number(entry.suppressNativeUntil) || 0)) {
        logCastDiag({
            source: 'native',
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: true,
            reason: 'loadout_sync_window',
            nativeCooldownMs: 0,
            playerId: player.id,
            characterId: charId,
        });
        return;
    }
    if (diagCtx.gathering && key === 'transformation') {
        logCastDiag({
            source: 'native',
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: true,
            suppressed: true,
            reason: 'gathering_active',
            nativeCooldownMs: 0,
            playerId: player.id,
            characterId: charId,
        });
        return;
    }
    const lastNativeAt = Number(entry.lastNativeCastAt?.get?.(key) || 0);
    if (lastNativeAt > 0 && (now - lastNativeAt) < NATIVE_DUPLICATE_ECHO_MS) {
        logCastDiag({
            source: 'native',
            spellId: meta.id,
            slot: diagCtx.slot,
            loadout: diagCtx.loadout,
            gathering: diagCtx.gathering,
            suppressed: true,
            reason: 'native_duplicate_echo',
            nativeCooldownMs: 0,
            playerId: player.id,
            characterId: charId,
        });
        return;
    }
    if (balanceConfig?.global?.enforceManaOnNativeCast === false && balanceConfig?.global?.enforceCooldownOnNativeCast === false) {
        return;
    }
    entry.lastNativeCastAt?.set?.(key, now);
    logCastDiag({
        source: 'native',
        spellId: meta.id,
        slot: diagCtx.slot,
        loadout: diagCtx.loadout,
        gathering: diagCtx.gathering,
        suppressed: false,
        reason: 'native_cast_forward',
        nativeCooldownMs: 0,
        playerId: player.id,
        characterId: charId,
    });
    const nativeCastContext = buildNativeCastContext(payload);
    void executeSpellActivation(player, entry, meta, { source: 'native' }).then((outcome) => {
        if (!outcome?.ok || outcome.active === false) return;
        if (isNativeServerEffectSpell(meta.id)) {
            void applyCustomSpellWorldEffects(player, meta, nativeCastContext);
        } else {
            recordNativeDamageCastAttribution(player, meta, nativeCastContext);
        }
    });
});

Events.on('playerDamaged', (victim, amount, sourceNpcId, enemyIdOrMeta) => {
    emitNativeAttributedPvpDamage(victim, amount, sourceNpcId, enemyIdOrMeta);
});

Events.on('viccs:needs:manaDepleted', (payload) => {
    const { player, charId } = resolvePlayerAndCharFromNeedsEvent(payload);
    if (charId) manaDepletedByChar.set(charId, true);
    if (player) emitManaLock(player, true);
});

Events.on('viccs:needs:manaRecovered', (payload) => {
    const { player, charId } = resolvePlayerAndCharFromNeedsEvent(payload);
    if (charId) manaDepletedByChar.delete(charId);
    if (player) emitManaLock(player, false);
});

Events.on('viccs:lifeskill:gatherStarted', (payload) => {
    const entry = resolveEntryFromEventPayload(payload);
    if (!entry) return;
    setEntryGatheringState(entry, true, Number(payload?.durationMs) || 0);
});

Events.on('viccs:lifeskill:gatherCancelled', (payload) => {
    const entry = resolveEntryFromEventPayload(payload);
    if (!entry) return;
    setEntryGatheringState(entry, false);
});

Events.on('viccs:lifeskill:gathered', (payload) => {
    const entry = resolveEntryFromEventPayload(payload);
    if (!entry) return;
    setEntryGatheringState(entry, false);
});

Events.on('hmp:spells:stopped', (payload) => {
    const player = payload?.player;
    const charId = Number(payload?.character?.id || Core.characters?.active?.(player)?.id || 0);
    if (!player || !charId) return;
    const entry = stateByChar.get(charId);
    if (!entry) return;
    const spellId = normalizeSpellId(payload?.spell || payload?.name, config.catalog || []);
    if (!spellId) return;
    const meta = getSpellMeta(spellId, config.catalog || [], balanceConfig);
    const key = meta.id.toLowerCase();
    const now = Date.now();
    entry.lastNativeCastAt?.delete?.(key);
    const suppressedUntil = Number(entry.suppressedStops?.get(key) || 0);
    if (suppressedUntil > now) {
        entry.suppressedStops.delete(key);
        return;
    }
    if (!meta?.isToggle) return;
    deactivateToggleSpell(player, entry, meta, {
        reason: 'native_stopped',
        forceClientStop: false,
        now,
    });
});

Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    const char = payload?.character;
    if (!player || !char?.id) return;
    void ensureCharacterSpells(player, char.id).then((entry) => {
        if (entry) emitSpellsState(player, entry);
    }).catch((err) => {
        logger.warn(`Erro ao carregar magias do char #${char.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:character:unloading', (payload) => {
    const cid = Number(payload?.character?.id || 0);
    if (!cid) return;
    const needsApi = getNeedsApi();
    needsApi?.needs?.setManaRegenPaused?.(cid, false);
    spellEffects?.clearCharacter?.(cid);
    manaDepletedByChar.delete(cid);
    loadoutService.forgetCharacter?.(cid);
    stateByChar.delete(cid);
    playerByChar.delete(cid);
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    for (let i = pendingNativeDamageCasts.length - 1; i >= 0; i -= 1) {
        if (pendingNativeDamageCasts[i].attackerId === player.id) {
            pendingNativeDamageCasts.splice(i, 1);
        }
    }
    const needsApi = getNeedsApi();
    for (const [cid, pid] of playerByChar.entries()) {
        if (pid === player.id) {
            needsApi?.needs?.setManaRegenPaused?.(cid, false);
            spellEffects?.clearCharacter?.(cid);
            manaDepletedByChar.delete(cid);
            loadoutService.forgetCharacter?.(cid);
            stateByChar.delete(cid);
            playerByChar.delete(cid);
        }
    }
});

Events.onClient('viccs:spells:loadout:cycle', async (player, raw) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    let delta = 1;
    const parsed = parseClientPayload(raw, {});
    if (parsed && typeof parsed === 'object' && Number.isFinite(Number(parsed?.delta))) {
        delta = Math.sign(Number(parsed.delta)) || 1;
    }
    try {
        const entry = await ensureCharacterSpells(player, char.id);
        markLoadoutSyncWindow(entry);
        const res = await loadoutService.cycleLoadout(char.id, delta, { player });
        if (!res?.ok) {
            logger.warn(`[viccs-spells][loadouts] Falha ao ciclar conjunto (char #${char.id}): ${res?.message || res?.code || 'erro'}`);
            return;
        }
        if (entry && Array.isArray(res?.activeSlots)) entry.slots = res.activeSlots;
        markLoadoutSyncWindow(entry);
        logger.info(`[viccs-spells][loadouts] cycle char=#${char.id} delta=${delta} -> conjunto ${res.activeLoadoutRoman} (#${res.activeLoadoutIndex}) slots=${JSON.stringify(res.activeSlots)}`);
        if (entry) emitSpellsState(player, entry);
    } catch (err) {
        logger.warn(`[viccs-spells][loadouts] Erro ao ciclar loadout (char #${char.id}): ${err instanceof Error ? err.message : String(err)}`);
    }
});

Events.onClient('viccs:spells:loadout:set', async (player, raw) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    const parsed = parseClientPayload(raw, {});
    const idx = Math.trunc(Number(parsed?.loadoutIndex ?? parsed?.index ?? 0));
    try {
        const entry = await ensureCharacterSpells(player, char.id);
        markLoadoutSyncWindow(entry);
        const res = await loadoutService.setActiveLoadout(char.id, idx, { player });
        if (!res?.ok) {
            logger.warn(`[viccs-spells][loadouts] Falha ao definir conjunto ${idx} (char #${char.id}): ${res?.message || res?.code || 'erro'}`);
            return;
        }
        if (entry && Array.isArray(res?.activeSlots)) entry.slots = res.activeSlots;
        markLoadoutSyncWindow(entry);
        logger.info(`[viccs-spells][loadouts] set char=#${char.id} -> conjunto ${res.activeLoadoutRoman} (#${res.activeLoadoutIndex}) slots=${JSON.stringify(res.activeSlots)}`);
        if (entry) emitSpellsState(player, entry);
    } catch (err) {
        logger.warn(`[viccs-spells][loadouts] Erro ao definir loadout (char #${char.id}): ${err instanceof Error ? err.message : String(err)}`);
    }
});

function registerBookProvider() {
    if (!ViccsUi?.book?.registerPageProvider) return;
    ViccsUi.book.registerPageProvider({
        id: 'spells',
        title: 'Grimório de Feitiços',
        eyebrow: 'Repertório & Varinha',
        order: 25,
        async resolve(player) {
            const char = Core.characters?.active?.(player);
            if (!char?.id) return null;
            const entry = await ensureCharacterSpells(player, char.id);
            if (!entry) return null;
            const payload = buildClientPayload(entry);
            const shortcut = String(config.panel?.shortcutKey || 'K').toUpperCase();
            const activeRoman = payload.activeLoadoutRoman || 'I';
            return {
                title: 'Grimório de Feitiços',
                eyebrow: `Atalho ${shortcut} • Conjunto ${activeRoman} • ${MAX_SPELL_SLOTS} Espaços Rápidos`,
                badge: `${payload.learnedCount} aprendido(s)`,
                statusText: `Conjunto ${activeRoman} ativo. Você conhece ${payload.learnedCount} feitiço(s) — todo feitiço aprendido continua usável fora dos ${MAX_SPELL_SLOTS} espaços rápidos.`,
                stats: payload.slots.map((s) => ({
                    label: `Conjunto ${activeRoman} · Espaço ${s.slot}`,
                    value: s.empty ? 'Vazio' : `${s.name} (${s.manaCost} Mana)`,
                })),
                grimoire: payload,
                actions: [
                    {
                        id: 'open-spell-panel',
                        label: `Abrir Modal (${shortcut})`,
                        kind: 'secondary',
                    },
                ],
            };
        },
        async onAction(player, actionPayload) {
            const actionId = String(actionPayload?.actionId || '').trim();
            if (actionId === 'open-spell-panel') {
                player.emit('viccs:spells:panel:open', '{}');
                return { closeBook: true };
            }
            if (actionId === 'set-loadout') {
                const char = Core.characters?.active?.(player);
                if (!char?.id) return { ok: false, message: 'Nenhum personagem ativo.' };
                const idx = Math.trunc(Number(actionPayload?.loadoutIndex ?? actionPayload?.index ?? 0));
                const entry = await ensureCharacterSpells(player, char.id);
                markLoadoutSyncWindow(entry);
                const res = await loadoutService.setActiveLoadout(char.id, idx, { player });
                if (!res?.ok) {
                    return { ok: false, message: res?.message || 'Não foi possível trocar de conjunto.' };
                }
                if (entry && Array.isArray(res.activeSlots)) entry.slots = res.activeSlots;
                markLoadoutSyncWindow(entry);
                if (entry) emitSpellsState(player, entry);
                logger.info(`[viccs-spells][loadouts] book set char=#${char.id} -> conjunto ${res.activeLoadoutRoman} (#${res.activeLoadoutIndex})`);
                return {
                    ok: true,
                    message: `Conjunto ${res.activeLoadoutRoman} ativado.`,
                };
            }
            if (actionId === 'assign-slot' || actionId === 'clear-slot') {
                const slotIndex = Math.trunc(Number(actionPayload?.slotIndex));
                const rawSpellId = actionId === 'clear-slot' ? null : (actionPayload?.spellId ?? null);
                const result = await assignSlotForPlayer(player, slotIndex, rawSpellId);
                if (!result?.ok) {
                    return { ok: false, message: result?.reason || 'Não foi possível atualizar o espaço.' };
                }
                const char = Core.characters?.active?.(player);
                const meta = char?.id ? loadoutService.buildHudLoadoutMeta(char.id) : { activeLoadoutRoman: 'I' };
                const activeRoman = meta.activeLoadoutRoman || 'I';
                return {
                    ok: true,
                    message: rawSpellId
                        ? `Feitiço equipado no Conjunto ${activeRoman} · Espaço ${slotIndex + 1}.`
                        : `Conjunto ${activeRoman} · Espaço ${slotIndex + 1} liberado.`,
                };
            }
            return null;
        },
    });
}

const spellsApi = Object.freeze({
    async getState(player) {
        const char = Core.characters?.active?.(player);
        if (!char?.id) return null;
        const entry = await ensureCharacterSpells(player, char.id);
        return entry ? buildClientPayload(entry) : null;
    },
    getCatalog() {
        return Array.isArray(config.catalog) ? config.catalog.map((s) => ({ ...s })) : [];
    },
    learnSpell: learnSpellForCharacter,
    unlearnSpell: unlearnSpellForCharacter,
    assignSlot: assignSlotForPlayer,
    async hasSpell(player, spellId) {
        const char = Core.characters?.active?.(player);
        if (!char?.id) return false;
        const entry = await ensureCharacterSpells(player, char.id);
        return Boolean(entry?.learned.some((s) => s.toLowerCase() === String(spellId || '').toLowerCase()));
    },
    async resetCharacterProgress(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        loadoutService.forgetCharacter?.(numericId);
        stateByChar.delete(numericId);
        playerByChar.delete(numericId);
        await database.deleteCharacterSpells(numericId);
        return true;
    },
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        trackedCharacters: stateByChar.size,
        catalogCount: Array.isArray(config.catalog) ? config.catalog.length : 0,
        uptimeMs: Date.now() - startedAt,
    };
}

Exports.register('spells', spellsApi);
Exports.register('status', status);

Events.on('viccs:characters:resetCreationCleanup', (payload) => {
    const charId = Number(payload?.characterId || 0);
    if (charId > 0) {
        void spellsApi.resetCharacterProgress(charId).catch(() => { });
    }
});

function applySpellDialoguePolicy() {
    const dp = config.dialoguePolicy || {};
    if (dp.enabled === false) return false;
    const policy = {
        player: dp.player === false || dp.player === true ? dp.player : 'nonverbal',
        players: dp.players === false || dp.players === true ? dp.players : 'nonverbal',
    };
    try {
        const hmpAudio = ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-audio') : ViccsCore.safeImport?.('hmp-audio');
        if (hmpAudio?.dialogue?.set) {
            return Boolean(hmpAudio.dialogue.set({ resource: RESOURCE_NAME }, policy));
        }
    } catch (_) { }
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.setDialoguePolicy === 'function') {
            return Boolean(Audio.setDialoguePolicy(policy));
        }
    } catch (_) { }
    return false;
}

async function runActiveSpellManaDrainTick() {
    if (!ready || manaDrainInFlight || config.featureToggles?.enabled === false) return;
    manaDrainInFlight = true;
    try {
        const needsApi = getNeedsApi();
        if (!needsApi?.needs?.drainMana) return;
        const now = Date.now();
        for (const [charId, entry] of stateByChar.entries()) {
            if (!entry.activeSpells || entry.activeSpells.size === 0) continue;
            const playerId = playerByChar.get(charId);
            const player = playerId ? resolveOnlinePlayer(playerId) : null;
            if (!player || player.connected === false) continue;

            for (const [key, activeInfo] of [...entry.activeSpells.entries()]) {
                const meta = getSpellMeta(activeInfo.spellId, config.catalog || [], balanceConfig);
                const drainPerSec = Math.max(0, Number(meta?.manaDrainPerSecond) || 0);
                const elapsedSec = Math.max(0.1, Math.min(5, (now - Number(activeInfo.lastDrainAt || now)) / 1000));
                activeInfo.lastDrainAt = now;
                if (drainPerSec <= 0) continue;

                const cost = round2(drainPerSec * elapsedSec);
                if (cost <= 0) continue;
                const res = await needsApi.needs.drainMana(player, cost);
                activeInfo.spentTotal = round2((activeInfo.spentTotal || 0) + (Number(res?.spent) || 0));

                if (balanceConfig?.global?.autoDeactivateOnEmptyMana !== false && (res?.depleted || Number(res?.remaining) <= 0.01)) {
                    deactivateToggleSpell(player, entry, meta, {
                        reason: 'mana_depleted',
                        forceClientStop: true,
                        now,
                    });
                    ViccsUi?.notify?.(player, {
                        title: 'Mana Esgotada',
                        message: `${meta.name} se apagou porque sua mana acabou.`,
                        tone: 'warning',
                    });
                }
            }
        }
    } catch (error) {
        logger.warn(`Erro no tick de dreno de mana: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
        manaDrainInFlight = false;
    }
}

function restartManaDrainTimer() {
    if (manaDrainTimer) {
        clearInterval(manaDrainTimer);
        manaDrainTimer = null;
    }
    const drainTickMs = Math.max(200, Math.min(5000, Number(balanceConfig?.global?.manaDrainTickMs) || 500));
    manaDrainTimer = setInterval(() => void runActiveSpellManaDrainTick(), drainTickMs);
    return drainTickMs;
}

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (balanceWatcher) {
        balanceWatcher.stop();
        balanceWatcher = null;
    }
    if (manaDrainTimer) {
        clearInterval(manaDrainTimer);
        manaDrainTimer = null;
    }
    spellEffects?.dispose?.();
    try {
        const hmpAudio = ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-audio') : ViccsCore.safeImport?.('hmp-audio');
        hmpAudio?.dialogue?.release?.({ resource: RESOURCE_NAME });
    } catch (_) { }
});

(async function bootstrap() {
    try {
        await database.init();
        registerBookProvider();
        applySpellDialoguePolicy();
        const drainTickMs = restartManaDrainTimer();
        if (balanceManifest && ViccsCore.balance?.createOverrideWatcher) {
            balanceWatcher = ViccsCore.balance.createOverrideWatcher({
                overridesDir: ViccsCore.balance.resolveOverridesDir(),
                overrideFile: balanceManifest.overrideFile,
                intervalMs: 5000,
                manifest: balanceManifest,
                onReload: () => {
                    try {
                        balanceConfig = loadBalanceEffective();
                        config = { ...config, catalog: mergeSpellBalanceConfig(baseCatalog, balanceConfig) };
                        spellEffects?.setBalanceConfig?.(balanceConfig);
                        const nextTick = restartManaDrainTimer();
                        logger.info(`Hot-reload viccs-spells-balance.json aplicado (tick mana ${nextTick}ms, debuffs=${Object.keys(balanceConfig?.debuffs || {}).length})`);
                    } catch (err) {
                        logger.warn(`Erro no hot-reload viccs-spells: ${err instanceof Error ? err.message : String(err)}`);
                    }
                },
            });
            balanceWatcher.start();
        }
        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 44, status });
        logger.info(`Inicializado com sucesso (${Array.isArray(config.catalog) ? config.catalog.length : 0} feitiços no catálogo, tick mana ${drainTickMs}ms)`);
    } catch (error) {
        logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
    }
})();

