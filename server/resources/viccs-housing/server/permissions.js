// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Access Control & Area Guard
// Arquivo: server/permissions.js
// Regra absoluta: dormitórios e interior de Hogwarts são proibidos.
// ═══════════════════════════════════════════════════════════════

'use strict';

const DORMITORY_PATTERNS = Object.freeze([
    'commonroom',
    'common_room',
    'common-room',
    'dormitory',
    'dorm',
    'salacomunal',
    'dormitorio',
]);

const HOGWARTS_PATTERNS = Object.freeze([
    'hogwarts',
    'castle_interior',
    'hogwarts_castle',
    'ft_hw_',
    'sanctuary_hw',
]);

function toCharId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function getMemberRecord(members, characterId) {
    const cid = toCharId(characterId);
    if (!cid || !members) return null;
    if (members instanceof Map) {
        return members.get(cid) || null;
    }
    if (Array.isArray(members)) {
        return members.find((m) => toCharId(m?.characterId ?? m?.character_id) === cid) || null;
    }
    return null;
}

function readBoolFlag(value, fallback = false) {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    return value === '1' || value === 'true';
}

/**
 * Resolve o papel do personagem em relação a uma moradia.
 * @returns {'owner'|'decorator'|'visitor'|'none'}
 */
function resolveMemberRole(house, members, characterId) {
    const cid = toCharId(characterId);
    if (!house || !cid) return 'none';
    const ownerId = toCharId(house.ownerCharacterId ?? house.owner_character_id);
    if (ownerId && ownerId === cid) return 'owner';

    const member = getMemberRecord(members, cid);
    if (!member) return 'none';
    const role = String(member.role || 'visitor').trim().toLowerCase();
    if (role === 'decorator') return 'decorator';
    return 'visitor';
}

function canEnter(house, members, characterId, { isStaff = false } = {}) {
    if (!house) return false;
    if (isStaff) return true;
    const role = resolveMemberRole(house, members, characterId);
    if (role === 'owner') return true;
    if (role !== 'none') {
        const member = getMemberRecord(members, characterId);
        return readBoolFlag(member?.canEnter ?? member?.can_enter, true);
    }
    return !readBoolFlag(house.locked, false);
}

function canDecorate(house, members, characterId, { isStaff = false } = {}) {
    if (!house) return false;
    if (isStaff) return true;
    const role = resolveMemberRole(house, members, characterId);
    if (role === 'owner') return true;
    if (role === 'none') return false;
    const member = getMemberRecord(members, characterId);
    const explicit = member?.canDecorate ?? member?.can_decorate;
    if (explicit !== undefined && explicit !== null) {
        return readBoolFlag(explicit, false);
    }
    return role === 'decorator';
}

function canUseChest(house, members, characterId, { isStaff = false } = {}) {
    if (!house) return false;
    if (isStaff) return true;
    const role = resolveMemberRole(house, members, characterId);
    if (role === 'owner') return true;
    if (role === 'none') return false;
    const member = getMemberRecord(members, characterId);
    return readBoolFlag(member?.canUseChest ?? member?.can_use_chest, false);
}

/**
 * Bloqueia terminantemente dormitórios/salas comunais e interior de Hogwarts.
 * Lança Error com `.code` = 'dormitory_excluded' ou 'inside_hogwarts_forbidden'.
 */
function assertOutsideHogwarts(areaId = '', regionId = '') {
    const combined = `${String(areaId || '')} ${String(regionId || '')}`.toLowerCase();
    if (!combined.trim()) {
        return { ok: true };
    }

    for (const token of DORMITORY_PATTERNS) {
        if (combined.includes(token)) {
            const err = new Error('Dormitórios e salas comunais não fazem parte do sistema de moradia.');
            err.code = 'dormitory_excluded';
            throw err;
        }
    }

    for (const token of HOGWARTS_PATTERNS) {
        if (combined.includes(token)) {
            const err = new Error('Moradias privadas são proibidas dentro do castelo de Hogwarts.');
            err.code = 'inside_hogwarts_forbidden';
            throw err;
        }
    }

    return { ok: true };
}

module.exports = {
    DORMITORY_PATTERNS,
    HOGWARTS_PATTERNS,
    resolveMemberRole,
    canEnter,
    canDecorate,
    canUseChest,
    assertOutsideHogwarts,
};
