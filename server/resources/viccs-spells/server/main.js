// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & 5-Slot Equipping Server Entry Point
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    normalizeSpellId,
    getSpellMeta,
    normalizeLearnedList,
    normalizeSlotsRow,
    assignSpellSlot,
    buildSpellsPayload,
} = require('./service');
const { createDatabase } = require('./database');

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

const database = createDatabase({ mysql: MySQL, logger });
const stateByChar = new Map();
const playerByChar = new Map();
const actionLimiter = Hmp.rateLimit.create({ limit: 10, windowMs: 4000 });
let ready = false;

function getNeedsApi() {
    try {
        return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('viccs-needs') : ViccsCore.safeImport?.('viccs-needs');
    } catch (_) {
        return null;
    }
}

function getSlotCount() {
    return Math.max(1, Math.min(5, Number(config.panel?.slotCount) || 5));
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

async function syncHmpSpellsState(player, entry) {
    if (!player || player.connected === false || !entry || !HmpSpells) return;
    try {
        if (HmpSpells.grants?.list && HmpSpells.grants?.grant) {
            const currentGrants = await HmpSpells.grants.list(player);
            const grantedSet = new Set((currentGrants?.spells || []).map((s) => String(s).toLowerCase()));
            for (const spellId of entry.learned) {
                const resolved = HmpSpells.catalog?.resolve ? HmpSpells.catalog.resolve(spellId) : spellId;
                if (resolved && !grantedSet.has(String(resolved).toLowerCase())) {
                    await HmpSpells.grants.grant(player, spellId, {
                        resource: RESOURCE_NAME,
                        reason: 'sync-learned-spells',
                    });
                }
            }
        }
        if (config.featureToggles?.syncNativeLoadout !== false && HmpSpells.loadouts?.setAssignments) {
            const loadout0 = [
                entry.slots[0] || null,
                entry.slots[1] || null,
                entry.slots[2] || null,
                entry.slots[3] || null,
            ];
            await HmpSpells.loadouts.setAssignments(
                player,
                [
                    loadout0,
                    [null, null, null, null],
                    [null, null, null, null],
                    [null, null, null, null],
                ],
                { resource: RESOURCE_NAME, reason: 'sync-slots' },
            );
        }
        if (HmpSpells.policy?.sync) {
            await HmpSpells.policy.sync(player);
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
        catalog: config.catalog || [],
        allowDuplicateSlots: Boolean(config.featureToggles?.allowDuplicateSlots),
        shortcutKey: config.panel?.shortcutKey || 'k',
    });
    const now = Date.now();
    base.slots = base.slots.map((slot) => {
        if (!slot.spellId) return slot;
        const until = Number(entry.cooldownsUntil.get(slot.spellId.toLowerCase()) || 0);
        const remainingMs = Math.max(0, until - now);
        return {
            ...slot,
            cooldownRemainingMs: remainingMs,
        };
    });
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

    const learned = normalizeLearnedList(rows, config.starter || {}, config.catalog || []);
    const existingSet = new Set(rows.map((r) => String(r.spell_id || '').toLowerCase()));
    for (const s of learned) {
        if (!existingSet.has(s.toLowerCase())) {
            await database.learnSpell(cid, s, 'starter');
        }
    }

    const slots = normalizeSlotsRow(slotRow, learned, config.starter || {}, getSlotCount(), config.catalog || []);
    if (!slotRow) {
        await database.saveSlots(cid, slots);
    }

    entry = {
        characterId: cid,
        learned,
        slots,
        activeSpell: null,
        cooldownsUntil: new Map(),
    };
    stateByChar.set(cid, entry);

    if (player) {
        await syncHmpSpellsState(player, entry);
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

    entry.slots = result.slots;
    await database.saveSlots(char.id, entry.slots);
    await syncHmpSpellsState(player, entry);
    emitSpellsState(player, entry);

    Events.emit('viccs:spells:slotChanged', {
        playerId: player.id,
        characterId: char.id,
        slot: result.slotIndex + 1,
        spellId: result.assigned,
    });
    return result;
}

async function castFromSlotForPlayer(player, slotIndex) {
    const char = Core.characters?.active?.(player);
    if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.' };
    const entry = await ensureCharacterSpells(player, char.id);
    if (!entry) return { ok: false, reason: 'Estado de magias indisponível.' };

    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= entry.slots.length) {
        return { ok: false, reason: 'Espaço de magia inválido.' };
    }
    const spellId = entry.slots[idx];
    if (!spellId) {
        return { ok: false, reason: `O espaço ${idx + 1} está vazio.` };
    }

    const meta = getSpellMeta(spellId, config.catalog || []);
    const key = spellId.toLowerCase();
    const now = Date.now();
    const until = Number(entry.cooldownsUntil.get(key) || 0);
    if (until > now) {
        const secs = Math.ceil((until - now) / 1000);
        ViccsUi?.notify?.(player, {
            title: meta.name,
            message: `Aguarde ${secs}s para conjurar ${meta.name} novamente.`,
            tone: 'warning',
        });
        return { ok: false, reason: 'Feitiço em recarga.' };
    }

    const isToggleOff = Boolean(meta.isToggle && entry.activeSpell && entry.activeSpell.toLowerCase() === key);
    if (!isToggleOff && Number(meta.manaCost) > 0) {
        const needsApi = getNeedsApi();
        if (needsApi?.needs?.consumeMana) {
            const manaRes = await needsApi.needs.consumeMana(player, Number(meta.manaCost));
            if (!manaRes?.ok) {
                ViccsUi?.notify?.(player, {
                    title: 'Mana Insuficiente',
                    message: manaRes?.reason || 'Sua mana está baixa para conjurar este feitiço.',
                    tone: 'warning',
                });
                return { ok: false, reason: manaRes?.reason || 'Mana insuficiente.' };
            }
        }
    }

    const cdMs = Math.max(0, Number(meta.cooldownSeconds) || 0) * 1000;
    if (cdMs > 0) {
        entry.cooldownsUntil.set(key, now + cdMs);
    }

    if (meta.isToggle) {
        entry.activeSpell = isToggleOff ? null : meta.id;
    }

    emitSpellsState(player, entry);
    player.emit('viccs:spells:castApproved', JSON.stringify({
        slot: idx + 1,
        spellId: meta.id,
        active: meta.isToggle ? !isToggleOff : true,
        cooldownMs: cdMs,
    }));

    return { ok: true, spellId: meta.id, active: meta.isToggle ? !isToggleOff : true };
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
        const meta = getSpellMeta(spellId, config.catalog || []);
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

Events.onClient('viccs:spells:panel:request', (player) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    const char = Core.characters?.active?.(player);
    if (!char?.id) return;
    void ensureCharacterSpells(player, char.id).then((entry) => {
        if (entry) emitSpellsState(player, entry);
    });
});

Events.onClient('viccs:spells:slot:assign', (player, rawSlotIndex, rawSpellId) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    void assignSlotForPlayer(player, rawSlotIndex, rawSpellId || null);
});

Events.onClient('viccs:spells:slot:cast', (player, rawSlotIndex) => {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (!actionLimiter.allow(player.id)) return;
    void castFromSlotForPlayer(player, rawSlotIndex);
});

Events.on('hmp:spells:cast', (payload) => {
    const player = payload?.player;
    const charId = Number(payload?.character?.id || Core.characters?.active?.(player)?.id || 0);
    if (!player || !charId) return;
    const entry = stateByChar.get(charId);
    if (!entry) return;
    const spellId = normalizeSpellId(payload?.spell, config.catalog || []);
    if (!spellId) return;
    const meta = getSpellMeta(spellId, config.catalog || []);
    if (meta?.isToggle) {
        const key = meta.id.toLowerCase();
        entry.activeSpell = entry.activeSpell && entry.activeSpell.toLowerCase() === key ? null : meta.id;
    }
    const cdMs = Math.max(0, Number(meta?.cooldownSeconds) || 0) * 1000;
    if (cdMs > 0) {
        entry.cooldownsUntil.set(meta.id.toLowerCase(), Date.now() + cdMs);
    }
    emitSpellsState(player, entry);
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
    stateByChar.delete(cid);
    playerByChar.delete(cid);
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    for (const [cid, pid] of playerByChar.entries()) {
        if (pid === player.id) {
            stateByChar.delete(cid);
            playerByChar.delete(cid);
        }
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
            return {
                title: 'Grimório de Feitiços',
                eyebrow: `Atalho ${String(config.panel?.shortcutKey || 'K').toUpperCase()} • 5 Espaços`,
                body: `Você conhece ${payload.learnedCount} feitiço(s). Equipe magias aprendidas nos 5 espaços ativos da sua barra ou abra o Grimório dedicado.`,
                highlights: [
                    ...payload.slots.map((s) => ({
                        label: `Espaço ${s.slot}`,
                        value: s.empty ? 'Vazio' : `${s.name} (${s.manaCost} Mana)`,
                    })),
                ],
                actions: [
                    {
                        id: 'open-spell-panel',
                        label: `Abrir Grimório (${String(config.panel?.shortcutKey || 'K').toUpperCase()})`,
                        tone: 'primary',
                    },
                ],
            };
        },
        async onAction(player, actionPayload) {
            if (actionPayload?.actionId === 'open-spell-panel') {
                player.emit('viccs:spells:panel:open', '{}');
                return { closeBook: true };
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
    learnSpell: learnSpellForCharacter,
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
        void spellsApi.resetCharacterProgress(charId).catch(() => {});
    }
});

(async function bootstrap() {
    try {
        await database.init();
        registerBookProvider();
        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 44, status });
        logger.info(`Inicializado com sucesso (${Array.isArray(config.catalog) ? config.catalog.length : 0} feitiços no catálogo)`);
    } catch (error) {
        logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
    }
})();

