// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spell Loadouts Service (4×4 Native Loadouts)
// Arquivo: server/loadout-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const LOADOUT_COUNT = 4;
const SLOTS_PER_LOADOUT = 4;
const LOADOUT_ROMAN = Object.freeze(['I', 'II', 'III', 'IV']);

function createEmptyGrid() {
    return Array.from({ length: LOADOUT_COUNT }, () => [null, null, null, null]);
}

function normalizeSlotArray(raw = []) {
    const arr = Array.isArray(raw) ? raw : [];
    const out = [null, null, null, null];
    for (let i = 0; i < SLOTS_PER_LOADOUT; i++) {
        const v = arr[i];
        out[i] = (v && typeof v === 'string' && v.trim()) ? v.trim() : null;
    }
    return out;
}

function cloneGrid(grid) {
    return grid.map((row) => [...row]);
}

function createLoadoutService({
    database,
    hmpSpells = null,
    logger = { info() {}, warn() {}, debug() {} },
    isNativeSpell = () => true,
    resolveNativeName = (id) => id,
} = {}) {
    const gridByChar = new Map(); // characterId -> string|null [4][4]
    const activeByChar = new Map(); // characterId -> 0..3

    function getActiveIndex(characterId) {
        const raw = activeByChar.get(Number(characterId));
        return (Number.isInteger(raw) && raw >= 0 && raw < LOADOUT_COUNT) ? raw : 0;
    }

    async function loadForCharacter(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return createEmptyGrid();
        if (gridByChar.has(cid)) return cloneGrid(gridByChar.get(cid));

        const grid = createEmptyGrid();
        const rows = database?.getLoadouts ? await database.getLoadouts(cid) : [];
        if (Array.isArray(rows) && rows.length > 0) {
            for (const row of rows) {
                const idx = Math.trunc(Number(row.loadout_index));
                if (!Number.isInteger(idx) || idx < 0 || idx >= LOADOUT_COUNT) continue;
                grid[idx] = normalizeSlotArray([row.slot_1, row.slot_2, row.slot_3, row.slot_4]);
            }
        } else {
            // Migração suave: copia viccs_character_spell_slots legado para o conjunto 0 (I).
            const legacy = database?.getSlots ? await database.getSlots(cid) : null;
            if (legacy) {
                grid[0] = normalizeSlotArray([legacy.slot_1, legacy.slot_2, legacy.slot_3, legacy.slot_4]);
                if (database?.saveAllLoadouts) {
                    await database.saveAllLoadouts(cid, grid);
                } else if (database?.saveLoadout) {
                    await database.saveLoadout(cid, 0, grid[0]);
                }
                logger?.info?.(`[viccs-spells][loadouts] Migração suave de slot legado para loadout I (char #${cid})`);
            }
        }

        gridByChar.set(cid, grid);
        if (!activeByChar.has(cid)) activeByChar.set(cid, 0);
        return cloneGrid(grid);
    }

    async function syncNativeLoadouts(player, characterId, { reason = 'sync-loadouts', fallbackSlots = null } = {}) {
        if (!player || player.connected === false || !hmpSpells?.loadouts?.setAssignments) {
            return { ok: false, synced: false };
        }
        const cid = Number(characterId);
        const grid = await loadForCharacter(cid);
        const activeIdx = getActiveIndex(cid);

        if (Array.isArray(fallbackSlots)) {
            const normalizedFallback = normalizeSlotArray(fallbackSlots);
            const currentActive = grid[activeIdx] || [null, null, null, null];
            const differs = normalizedFallback.some((v, i) => v !== currentActive[i]);
            if (differs) {
                grid[activeIdx] = normalizedFallback;
                gridByChar.set(cid, cloneGrid(grid));
            }
        }

        // Sempre envia os 4 conjuntos reais [L0, L1, L2, L3] — NUNCA zera os loadouts 1–3!
        const nativeGrid = grid.map((row) => row.map((spellId) => (
            spellId && isNativeSpell(spellId) ? resolveNativeName(spellId) : null
        )));

        const changed = await hmpSpells.loadouts.setAssignments(
            player,
            nativeGrid,
            { resource: 'viccs-spells', reason, activeLoadoutIndex: activeIdx },
        );
        return { ok: true, synced: Boolean(changed !== false), assignments: nativeGrid, activeLoadoutIndex: activeIdx };
    }

    async function getLoadouts(characterId) {
        const cid = Number(characterId);
        const grid = await loadForCharacter(cid);
        const activeLoadoutIndex = getActiveIndex(cid);
        return {
            characterId: cid,
            loadoutCount: LOADOUT_COUNT,
            slotsPerLoadout: SLOTS_PER_LOADOUT,
            activeLoadoutIndex,
            activeLoadoutRoman: LOADOUT_ROMAN[activeLoadoutIndex] || 'I',
            loadouts: grid,
            activeSlots: [...grid[activeLoadoutIndex]],
        };
    }

    async function setLoadout(characterId, loadoutIndex, slots = [], { learned = null, player = null } = {}) {
        const cid = Number(characterId);
        const idx = Math.trunc(Number(loadoutIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        if (!Number.isInteger(idx) || idx < 0 || idx >= LOADOUT_COUNT) {
            return { ok: false, code: 'invalid_loadout', message: 'Conjunto inválido (use 0..3).' };
        }
        const normalized = normalizeSlotArray(slots);
        if (Array.isArray(learned)) {
            const learnedLower = new Set(learned.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
            for (const s of normalized) {
                if (s && !learnedLower.has(s.toLowerCase())) {
                    return { ok: false, code: 'spell_not_learned', message: `Você ainda não aprendeu o feitiço "${s}".` };
                }
            }
        }

        const grid = await loadForCharacter(cid);
        grid[idx] = normalized;
        gridByChar.set(cid, grid);

        if (database?.saveLoadout) {
            await database.saveLoadout(cid, idx, normalized);
        }
        if (idx === getActiveIndex(cid) && database?.saveSlots) {
            await database.saveSlots(cid, normalized);
        }
        if (player) {
            await syncNativeLoadouts(player, cid, { reason: `set-loadout-${idx}` });
        }

        return { ok: true, ...(await getLoadouts(cid)) };
    }

    async function setLoadoutSlot(characterId, loadoutIndex, slotIndex, spellId, {
        learned = null,
        allowDuplicateSlots = false,
        player = null,
    } = {}) {
        const cid = Number(characterId);
        const lIdx = Math.trunc(Number(loadoutIndex));
        const sIdx = Math.trunc(Number(slotIndex));
        if (!Number.isInteger(lIdx) || lIdx < 0 || lIdx >= LOADOUT_COUNT) {
            return { ok: false, code: 'invalid_loadout', message: 'Conjunto inválido (use 0..3).' };
        }
        if (!Number.isInteger(sIdx) || sIdx < 0 || sIdx >= SLOTS_PER_LOADOUT) {
            return { ok: false, code: 'invalid_slot', message: 'Slot inválido (use 0..3).' };
        }
        const cleanSpell = (spellId && typeof spellId === 'string' && spellId.trim()) ? spellId.trim() : null;
        if (cleanSpell && Array.isArray(learned)) {
            const known = learned.find((s) => String(s || '').toLowerCase() === cleanSpell.toLowerCase());
            if (!known) {
                return { ok: false, code: 'spell_not_learned', message: `Feitiço "${cleanSpell}" não aprendido.` };
            }
        }

        const grid = await loadForCharacter(cid);
        const row = [...grid[lIdx]];
        if (cleanSpell && !allowDuplicateSlots) {
            for (let i = 0; i < SLOTS_PER_LOADOUT; i++) {
                if (i !== sIdx && row[i] && row[i].toLowerCase() === cleanSpell.toLowerCase()) {
                    row[i] = null;
                }
            }
        }
        row[sIdx] = cleanSpell;
        return await setLoadout(cid, lIdx, row, { learned: null, player });
    }

    async function setActiveLoadout(characterId, idx, { player = null, syncNative = true } = {}) {
        const cid = Number(characterId);
        const target = Math.trunc(Number(idx));
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        if (!Number.isInteger(target) || target < 0 || target >= LOADOUT_COUNT) {
            return { ok: false, code: 'invalid_loadout', message: 'Conjunto inválido (use 0..3).' };
        }
        await loadForCharacter(cid);
        activeByChar.set(cid, target);
        const grid = gridByChar.get(cid);
        if (database?.saveSlots) {
            await database.saveSlots(cid, grid[target]);
        }
        if (syncNative && player) {
            await syncNativeLoadouts(player, cid, { reason: `activate-loadout-${target}` });
        }
        return { ok: true, ...(await getLoadouts(cid)) };
    }

    async function cycleLoadout(characterId, delta = 1, { player = null, syncNative = true } = {}) {
        const cid = Number(characterId);
        await loadForCharacter(cid);
        const current = getActiveIndex(cid);
        const step = Number.isFinite(Number(delta)) ? Math.trunc(Number(delta)) : 1;
        const next = ((current + step) % LOADOUT_COUNT + LOADOUT_COUNT) % LOADOUT_COUNT;
        return await setActiveLoadout(cid, next, { player, syncNative });
    }

    function canUseLearnedSpell(learned, spellId) {
        // Regra fechada do Accio: os 4×4 slots são atalhos; nenhum feitiço aprendido fica bloqueado fora deles.
        const clean = String(spellId || '').trim().toLowerCase();
        if (!clean || !Array.isArray(learned)) return false;
        return learned.some((s) => String(s || '').trim().toLowerCase() === clean);
    }

    function buildHudLoadoutMeta(characterId) {
        const idx = getActiveIndex(characterId);
        return {
            activeLoadoutIndex: idx,
            activeLoadoutRoman: LOADOUT_ROMAN[idx] || 'I',
            loadoutCount: LOADOUT_COUNT,
        };
    }

    function forgetCharacter(characterId) {
        const cid = Number(characterId);
        gridByChar.delete(cid);
        activeByChar.delete(cid);
    }

    return Object.freeze({
        loadForCharacter,
        getLoadouts,
        setLoadout,
        setLoadoutSlot,
        setActiveLoadout,
        cycleLoadout,
        syncNativeLoadouts,
        canUseLearnedSpell,
        buildHudLoadoutMeta,
        forgetCharacter,
    });
}

module.exports = {
    LOADOUT_COUNT,
    SLOTS_PER_LOADOUT,
    LOADOUT_ROMAN,
    createLoadoutService,
};
