// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spell Loadouts Service (4×4 Native Loadouts)
// Arquivo: server/loadout-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const LOADOUT_COUNT = 4;
const SLOTS_PER_LOADOUT = 4;
const LOADOUT_ROMAN = Object.freeze(['I', 'II', 'III', 'IV']);
const NON_EQUIPPABLE_SLOT_SPELLS = new Set(['Expulso', 'Protego', 'Stupefy', 'Revelio']);
const NON_EQUIPPABLE_SLOT_SPELLS_LOWER = new Set([...NON_EQUIPPABLE_SLOT_SPELLS].map((s) => s.toLowerCase()));

function isNonEquippableSlotSpell(spellId) {
    const clean = String(spellId || '').trim().toLowerCase();
    return Boolean(clean && NON_EQUIPPABLE_SLOT_SPELLS_LOWER.has(clean));
}

function createEmptyGrid() {
    return Array.from({ length: LOADOUT_COUNT }, () => [null, null, null, null]);
}

function normalizeSlotArray(raw = []) {
    const arr = Array.isArray(raw) ? raw : [];
    const out = [null, null, null, null];
    for (let i = 0; i < SLOTS_PER_LOADOUT; i++) {
        const v = arr[i];
        const clean = (v && typeof v === 'string' && v.trim()) ? v.trim() : null;
        out[i] = clean && !isNonEquippableSlotSpell(clean) ? clean : null;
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
    normalizeSpell = (id) => id,
    resolveNativeName = (id) => id,
} = {}) {
    const gridByChar = new Map(); // characterId -> string|null [4][4]
    const activeByChar = new Map(); // characterId -> 0..3
    const inflightLoads = new Map(); // characterId -> Promise<grid>

    function getActiveIndex(characterId) {
        const raw = activeByChar.get(Number(characterId));
        return (Number.isInteger(raw) && raw >= 0 && raw < LOADOUT_COUNT) ? raw : 0;
    }

    async function loadForCharacter(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return createEmptyGrid();
        if (gridByChar.has(cid)) return cloneGrid(gridByChar.get(cid));
        if (inflightLoads.has(cid)) {
            const pendingGrid = await inflightLoads.get(cid);
            return cloneGrid(pendingGrid);
        }

        const loadPromise = (async () => {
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

            let persistedActive = 0;
            if (database?.getActiveLoadoutIndex) {
                const rawActive = await database.getActiveLoadoutIndex(cid);
                const parsed = Math.trunc(Number(rawActive));
                if (Number.isInteger(parsed) && parsed >= 0 && parsed < LOADOUT_COUNT) {
                    persistedActive = parsed;
                }
            }

            gridByChar.set(cid, grid);
            if (!activeByChar.has(cid)) activeByChar.set(cid, persistedActive);
            return grid;
        })();

        inflightLoads.set(cid, loadPromise);
        try {
            const grid = await loadPromise;
            return cloneGrid(grid);
        } finally {
            inflightLoads.delete(cid);
        }
    }

    async function syncNativeLoadouts(player, characterId, { reason = 'sync-loadouts' } = {}) {
        if (!player || player.connected === false || !hmpSpells?.loadouts?.setAssignments) {
            return { ok: false, synced: false };
        }
        const cid = Number(characterId);
        const grid = await loadForCharacter(cid);
        const activeIdx = getActiveIndex(cid);

        // Projeção nativa confiável no diamante 0:
        // hmp-spells não troca o diamante selecionado via servidor e bonusLoadouts=0,
        // portanto sempre projetamos grid[activeIdx] no diamante 0 preservando os 4 conjuntos reais em DB/RAM.
        const activeRow = normalizeSlotArray(grid[activeIdx]);
        const activeNativeRow = activeRow.map((spellId) => {
            if (!spellId) return null;
            const canonical = normalizeSpell(spellId) || spellId;
            return isNativeSpell(canonical) ? resolveNativeName(canonical) : null;
        });
        const nativeGrid = [
            activeNativeRow,
            [null, null, null, null],
            [null, null, null, null],
            [null, null, null, null],
        ];

        const changed = await hmpSpells.loadouts.setAssignments(
            player,
            nativeGrid,
            { resource: 'viccs-spells', reason, activeLoadoutIndex: activeIdx },
        );
        logger?.info?.(
            `[viccs-spells][loadouts] sync char=#${cid} active=${activeIdx} (${LOADOUT_ROMAN[activeIdx] || 'I'}) reason=${reason} changed=${Boolean(changed !== false)} row=${JSON.stringify(activeNativeRow)}`,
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

    async function setLoadout(characterId, loadoutIndex, slots = [], {
        learned = null,
        player = null,
        syncLegacySlots = true,
    } = {}) {
        const cid = Number(characterId);
        const idx = Math.trunc(Number(loadoutIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        if (!Number.isInteger(idx) || idx < 0 || idx >= LOADOUT_COUNT) {
            return { ok: false, code: 'invalid_loadout', message: 'Conjunto inválido (use 0..3).' };
        }
        const rawArr = Array.isArray(slots) ? slots : [];
        for (let i = 0; i < SLOTS_PER_LOADOUT; i++) {
            const rawCell = (rawArr[i] && typeof rawArr[i] === 'string' && rawArr[i].trim()) ? rawArr[i].trim() : null;
            if (rawCell && isNonEquippableSlotSpell(normalizeSpell(rawCell) || rawCell)) {
                return {
                    ok: false,
                    code: 'spell_not_equippable_in_slot',
                    message: `${rawCell} é um feitiço nativo de atalho fixo e não pode ser equipado nos espaços 1–4.`,
                };
            }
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
        // Mantém viccs_character_spell_slots espelhando apenas o loadout 0 (I) para nunca corromper a origem legada.
        if (syncLegacySlots && idx === 0 && database?.saveSlots) {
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
        if (cleanSpell && isNonEquippableSlotSpell(normalizeSpell(cleanSpell) || cleanSpell)) {
            return {
                ok: false,
                code: 'spell_not_equippable_in_slot',
                message: `${cleanSpell} é um feitiço nativo de atalho fixo e não pode ser equipado nos espaços 1–4.`,
            };
        }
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
        if (database?.saveActiveLoadoutIndex) {
            await database.saveActiveLoadoutIndex(cid, target);
        }
        if (syncNative && player) {
            await syncNativeLoadouts(player, cid, { reason: `activate-loadout-${target}` });
        }
        return { ok: true, ...(await getLoadouts(cid)) };
    }

    async function removeSpellFromAllLoadouts(characterId, spellId, { player = null } = {}) {
        const cid = Number(characterId);
        const clean = String(spellId || '').trim().toLowerCase();
        if (!Number.isSafeInteger(cid) || cid <= 0 || !clean) {
            return { ok: false, changed: false, removedCount: 0 };
        }
        const grid = await loadForCharacter(cid);
        let removedCount = 0;
        const changedIndices = [];
        for (let lIdx = 0; lIdx < LOADOUT_COUNT; lIdx++) {
            let rowChanged = false;
            for (let sIdx = 0; sIdx < SLOTS_PER_LOADOUT; sIdx++) {
                const cell = grid[lIdx][sIdx];
                if (cell && String(cell).trim().toLowerCase() === clean) {
                    grid[lIdx][sIdx] = null;
                    rowChanged = true;
                    removedCount += 1;
                }
            }
            if (rowChanged) changedIndices.push(lIdx);
        }
        if (changedIndices.length === 0) {
            return { ok: true, changed: false, removedCount: 0, ...(await getLoadouts(cid)) };
        }
        gridByChar.set(cid, grid);
        for (const lIdx of changedIndices) {
            if (database?.saveLoadout) {
                await database.saveLoadout(cid, lIdx, grid[lIdx]);
            }
            if (lIdx === 0 && database?.saveSlots) {
                await database.saveSlots(cid, grid[0]);
            }
        }
        if (player) {
            await syncNativeLoadouts(player, cid, { reason: `unlearn-${clean}` });
        }
        return { ok: true, changed: true, removedCount, changedIndices, ...(await getLoadouts(cid)) };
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
        const cid = Number(characterId);
        const idx = getActiveIndex(cid);
        const cached = gridByChar.get(cid);
        return {
            activeLoadoutIndex: idx,
            activeLoadoutRoman: LOADOUT_ROMAN[idx] || 'I',
            loadoutCount: LOADOUT_COUNT,
            loadouts: cached ? cloneGrid(cached) : createEmptyGrid(),
        };
    }

    function forgetCharacter(characterId) {
        const cid = Number(characterId);
        gridByChar.delete(cid);
        activeByChar.delete(cid);
        inflightLoads.delete(cid);
    }

    return Object.freeze({
        loadForCharacter,
        getLoadouts,
        setLoadout,
        setLoadoutSlot,
        removeSpellFromAllLoadouts,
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
    NON_EQUIPPABLE_SLOT_SPELLS,
    isNonEquippableSlotSpell,
    createLoadoutService,
};
