// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Authoritative Downed (90s) & Medical Service
// Arquivo: server/downedService.js
// Descrição: Estado único autoritativo de desmaio (90s), PvP global
//            não-letal (kneel), desistência, reanimação em campo,
//            penalidade de desconexão (mantém 4 slots seguros) e
//            roteamento de destino (Enfermaria vs Hogsmeade).
// ═══════════════════════════════════════════════════════════════

'use strict';

const DOWNED_DURATION_MS = 90_000;
const DEFAULT_REVIVE_HEALTH = 35;
const DEFAULT_DISCONNECT_SAFE_SLOTS = 4;
const DEFAULT_TICK_INTERVAL_MS = 1000;

const HOSPITAL_ELIGIBLE_ROLES = Object.freeze(new Set([
    'student',
    'aluno',
    'faculty',
    'docente',
    'teacher',
    'professor',
    'staff',
    'monitor',
    'prefect',
    'headmaster',
    'diretor',
]));

const DEFAULT_PVP_CONFIG = Object.freeze({
    who: 'everyone',
    defeat: 'kneel',
    kneelHp: 1,
    kneelSeconds: 0,
    aim: 'skillshot',
    curses: 'crosshair',
});

const FALLBACK_DESTINATIONS = Object.freeze({
    'hogwarts-hospital': Object.freeze({
        id: 'hogwarts-hospital',
        name: 'Hogwarts · Ala Hospitalar',
        map: '/Game/Levels/Overland/Overland',
        areaId: 'Overland',
        position: Object.freeze({ x: 357217.12, y: -449001.59, z: -77697 }),
        yaw: -2.65,
    }),
    'hogsmeade-central': Object.freeze({
        id: 'hogsmeade-central',
        name: 'Hogsmeade · Praça Central',
        map: '/Game/Levels/Overland/Overland',
        areaId: 'Overland',
        position: Object.freeze({ x: 385297, y: -521734, z: -81896.8 }),
        yaw: 0,
    }),
    'hogsmeade-three-broomsticks': Object.freeze({
        id: 'hogsmeade-three-broomsticks',
        name: 'Hogsmeade · Três Vassouras',
        map: '/Game/Levels/Overland/Overland',
        areaId: 'Overland',
        position: Object.freeze({ x: 388944.63, y: -514514.63, z: -83260.55 }),
        yaw: 0,
    }),
});

function normalizeRoleToken(val) {
    return String(val || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function collectRoleTokens(input) {
    const out = new Set();
    const visit = (v) => {
        if (!v) return;
        if (typeof v === 'string') {
            const tok = normalizeRoleToken(v);
            if (tok) out.add(tok);
            return;
        }
        if (Array.isArray(v)) {
            for (const entry of v) visit(entry);
            return;
        }
        if (typeof v === 'object') {
            if (v.isStudent === true) out.add('student');
            if (v.isFaculty === true) out.add('faculty');
            if (v.isTeacher === true) out.add('teacher');
            if (v.isStaff === true) out.add('staff');
            for (const field of ['role', 'roleKey', 'schoolRole', 'occupation', 'type', 'category', 'faction', 'key', 'name']) {
                if (v[field]) visit(v[field]);
            }
            if (Array.isArray(v.roles)) visit(v.roles);
            if (Array.isArray(v.groups)) visit(v.groups);
        }
    };
    visit(input);
    return out;
}

function isHospitalEligibleRole(roleInput) {
    const tokens = collectRoleTokens(roleInput);
    for (const token of tokens) {
        if (HOSPITAL_ELIGIBLE_ROLES.has(token)) return true;
    }
    return false;
}

function readPlayerPos(player) {
    if (!player || typeof player !== 'object') return null;
    try {
        const raw = typeof player.getPosition === 'function'
            ? player.getPosition()
            : (player.position || player.pos || null);
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    } catch (_) {
        return null;
    }
}

function resolveDestinationRecord(destinationId, locationsData) {
    const key = destinationId === 'hogwarts-hospital'
        ? 'hogwarts-hospital'
        : (destinationId === 'hogsmeade-three-broomsticks' ? 'hogsmeade-three-broomsticks' : 'hogsmeade-central');

    const preset = locationsData?.adminPresets?.[key];
    if (preset && preset.position) {
        const rawYaw = Number(preset.yaw);
        const fallbackYaw = Number(FALLBACK_DESTINATIONS[key].yaw);
        return {
            id: key,
            name: String(preset.name || FALLBACK_DESTINATIONS[key].name),
            map: String(preset.map || FALLBACK_DESTINATIONS[key].map),
            areaId: String(preset.areaId || FALLBACK_DESTINATIONS[key].areaId),
            position: {
                x: Number(preset.position.x),
                y: Number(preset.position.y),
                z: Number(preset.position.z),
            },
            yaw: Number.isFinite(rawYaw) ? rawYaw : (Number.isFinite(fallbackYaw) ? fallbackYaw : 0),
        };
    }

    const fallback = FALLBACK_DESTINATIONS[key];
    return {
        id: fallback.id,
        name: fallback.name,
        map: fallback.map,
        areaId: fallback.areaId,
        position: { ...fallback.position },
        yaw: fallback.yaw,
    };
}

function cloneState(record) {
    if (!record) return null;
    return {
        characterId: Number(record.characterId),
        downedAt: Number(record.downedAt),
        expiresAt: Number(record.expiresAt),
        pos: record.pos ? { x: Number(record.pos.x), y: Number(record.pos.y), z: Number(record.pos.z) } : null,
        reason: String(record.reason || 'combat'),
        pendingLoss: record.pendingLoss === true,
        disconnectedWhileDowned: record.disconnectedWhileDowned === true,
        attackerId: record.attackerId !== undefined && record.attackerId !== null ? Number(record.attackerId) : null,
        selectedDestination: record.selectedDestination ? String(record.selectedDestination) : null,
    };
}

function createMemoryDownedRepository() {
    const rows = new Map();
    return Object.freeze({
        async init() {},
        async get(characterId) {
            const cid = Number(characterId);
            return rows.has(cid) ? cloneState(rows.get(cid)) : null;
        },
        async save(state) {
            const cloned = cloneState(state);
            if (!cloned || !Number.isSafeInteger(cloned.characterId) || cloned.characterId <= 0) return null;
            rows.set(cloned.characterId, cloned);
            return cloneState(cloned);
        },
        async remove(characterId) {
            return rows.delete(Number(characterId));
        },
        async list() {
            return [...rows.values()].map(cloneState);
        },
    });
}

function createMysqlDownedRepository({ mysql, logger } = {}) {
    let initialized = false;

    async function ensureTable() {
        if (initialized) return;
        if (!mysql || typeof mysql.query !== 'function') return;
        await mysql.query(
            `CREATE TABLE IF NOT EXISTS viccs_player_downed (
                character_id INT NOT NULL PRIMARY KEY,
                downed_at BIGINT NOT NULL,
                expires_at BIGINT NOT NULL,
                pos_x DOUBLE NULL,
                pos_y DOUBLE NULL,
                pos_z DOUBLE NULL,
                reason VARCHAR(64) NOT NULL DEFAULT 'combat',
                pending_loss TINYINT(1) NOT NULL DEFAULT 0,
                disconnected_while_downed TINYINT(1) NOT NULL DEFAULT 0,
                attacker_id INT NULL,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_viccs_downed_expires (expires_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
        initialized = true;
    }

    return Object.freeze({
        async init() {
            await ensureTable();
            logger?.info?.('[downedService] Tabela viccs_player_downed verificada.');
        },
        async get(characterId) {
            const cid = Number(characterId);
            if (!Number.isSafeInteger(cid) || cid <= 0) return null;
            await ensureTable();
            const row = typeof mysql?.single === 'function'
                ? await mysql.single(
                    'SELECT character_id, downed_at, expires_at, pos_x, pos_y, pos_z, reason, pending_loss, disconnected_while_downed, attacker_id FROM viccs_player_downed WHERE character_id = ? LIMIT 1',
                    [cid],
                )
                : (await mysql.query(
                    'SELECT character_id, downed_at, expires_at, pos_x, pos_y, pos_z, reason, pending_loss, disconnected_while_downed, attacker_id FROM viccs_player_downed WHERE character_id = ? LIMIT 1',
                    [cid],
                ))?.[0];
            if (!row) return null;
            const hasPos = row.pos_x !== null && row.pos_x !== undefined
                && row.pos_y !== null && row.pos_y !== undefined
                && row.pos_z !== null && row.pos_z !== undefined;
            return {
                characterId: Number(row.character_id),
                downedAt: Number(row.downed_at),
                expiresAt: Number(row.expires_at),
                pos: hasPos ? { x: Number(row.pos_x), y: Number(row.pos_y), z: Number(row.pos_z) } : null,
                reason: String(row.reason || 'combat'),
                pendingLoss: Boolean(Number(row.pending_loss)),
                disconnectedWhileDowned: Boolean(Number(row.disconnected_while_downed)),
                attackerId: row.attacker_id === null || row.attacker_id === undefined ? null : Number(row.attacker_id),
            };
        },
        async save(state) {
            const cloned = cloneState(state);
            if (!cloned || !Number.isSafeInteger(cloned.characterId) || cloned.characterId <= 0) return null;
            await ensureTable();
            await mysql.query(
                `INSERT INTO viccs_player_downed (character_id, downed_at, expires_at, pos_x, pos_y, pos_z, reason, pending_loss, disconnected_while_downed, attacker_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    downed_at = VALUES(downed_at),
                    expires_at = VALUES(expires_at),
                    pos_x = VALUES(pos_x),
                    pos_y = VALUES(pos_y),
                    pos_z = VALUES(pos_z),
                    reason = VALUES(reason),
                    pending_loss = VALUES(pending_loss),
                    disconnected_while_downed = VALUES(disconnected_while_downed),
                    attacker_id = VALUES(attacker_id)`,
                [
                    cloned.characterId,
                    cloned.downedAt,
                    cloned.expiresAt,
                    cloned.pos ? cloned.pos.x : null,
                    cloned.pos ? cloned.pos.y : null,
                    cloned.pos ? cloned.pos.z : null,
                    cloned.reason,
                    cloned.pendingLoss ? 1 : 0,
                    cloned.disconnectedWhileDowned ? 1 : 0,
                    cloned.attackerId,
                ],
            );
            return cloned;
        },
        async remove(characterId) {
            await ensureTable();
            await mysql.query('DELETE FROM viccs_player_downed WHERE character_id = ?', [Number(characterId)]);
            return true;
        },
        async list() {
            await ensureTable();
            const rows = await mysql.query(
                'SELECT character_id, downed_at, expires_at, pos_x, pos_y, pos_z, reason, pending_loss, disconnected_while_downed, attacker_id FROM viccs_player_downed',
            );
            if (!Array.isArray(rows)) return [];
            return rows.map((row) => {
                const hasPos = row.pos_x !== null && row.pos_x !== undefined
                    && row.pos_y !== null && row.pos_y !== undefined
                    && row.pos_z !== null && row.pos_z !== undefined;
                return {
                    characterId: Number(row.character_id),
                    downedAt: Number(row.downed_at),
                    expiresAt: Number(row.expires_at),
                    pos: hasPos ? { x: Number(row.pos_x), y: Number(row.pos_y), z: Number(row.pos_z) } : null,
                    reason: String(row.reason || 'combat'),
                    pendingLoss: Boolean(Number(row.pending_loss)),
                    disconnectedWhileDowned: Boolean(Number(row.disconnected_while_downed)),
                    attackerId: row.attacker_id === null || row.attacker_id === undefined ? null : Number(row.attacker_id),
                };
            });
        },
    });
}

function createDownedService({
    pvpGlobal = undefined,
    pvpConfig = {},
    locations = null,
    repository = null,
    inventoryService = null,
    getRoleInfo = null,
    getCharacterId = null,
    getPlayerByCharId = null,
    resolvePlayer = null,
    events = null,
    notify = null,
    teleportToLocation = null,
    logger = null,
    now = () => Date.now(),
    downedDurationMs = DOWNED_DURATION_MS,
    reviveHealth = DEFAULT_REVIVE_HEALTH,
    giveUpLoseAll = true,
    timeoutLoseAll = true,
    disconnectKeepSafeSlots = DEFAULT_DISCONNECT_SAFE_SLOTS,
    tickIntervalMs = DEFAULT_TICK_INTERVAL_MS,
} = {}) {
    const repo = repository || createMemoryDownedRepository();
    const activeByChar = new Map();
    const durationMs = Math.max(1000, Math.trunc(Number(downedDurationMs) || DOWNED_DURATION_MS));
    const safeSlotLimit = Math.max(0, Math.trunc(Number(disconnectKeepSafeSlots) || 0));
    const defaultReviveHp = Math.max(1, Number(reviveHealth) || DEFAULT_REVIVE_HEALTH);
    const disposers = [];
    let tickTimer = null;

    function resolveCharId(playerOrCharId) {
        if (typeof playerOrCharId === 'number' && Number.isSafeInteger(playerOrCharId) && playerOrCharId > 0) {
            return playerOrCharId;
        }
        if (!playerOrCharId || typeof playerOrCharId !== 'object') return 0;
        if (typeof getCharacterId === 'function') {
            const cid = Number(getCharacterId(playerOrCharId) || 0);
            if (Number.isSafeInteger(cid) && cid > 0) return cid;
        }
        const direct = Number(playerOrCharId.characterId || playerOrCharId.charId || 0);
        return Number.isSafeInteger(direct) && direct > 0 ? direct : 0;
    }

    function resolveOnlinePlayer(playerOrId) {
        if (playerOrId && typeof playerOrId === 'object') return playerOrId;
        if (typeof resolvePlayer === 'function') {
            try {
                const found = resolvePlayer(playerOrId);
                if (found) return found;
            } catch (_) {}
        }
        if (typeof PlayerManager !== 'undefined') {
            const id = Number(playerOrId);
            if (Number.isSafeInteger(id) && typeof PlayerManager.getById === 'function') {
                try {
                    const direct = PlayerManager.getById(id);
                    if (direct) return direct;
                } catch (_) {}
            }
            if (typeof PlayerManager.getAll === 'function') {
                try {
                    const all = PlayerManager.getAll();
                    if (Array.isArray(all)) {
                        const match = all.find((p) => Number(p?.id) === id);
                        if (match) return match;
                    }
                } catch (_) {}
            }
        }
        return null;
    }

    function findPlayerByCharId(charId) {
        const cid = Number(charId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        if (typeof getPlayerByCharId === 'function') {
            try {
                const found = getPlayerByCharId(cid);
                if (found) return found;
            } catch (_) {}
        }
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
            try {
                const all = PlayerManager.getAll();
                if (Array.isArray(all)) {
                    for (const p of all) {
                        if (!p || p.connected === false) continue;
                        if (resolveCharId(p) === cid) return p;
                    }
                }
            } catch (_) {}
        }
        return null;
    }

    function checkPlayerIsDead(player) {
        if (!player || typeof player !== 'object') return false;
        try {
            if (typeof player.isDead === 'function') return Boolean(player.isDead());
            if (typeof player.isDead === 'boolean') return player.isDead;
        } catch (_) {}
        return false;
    }

    function configurePvp() {
        const hostPvp = pvpGlobal !== undefined ? pvpGlobal : (typeof Pvp !== 'undefined' ? Pvp : null);
        if (!hostPvp || typeof hostPvp.configure !== 'function') {
            return { configured: false, reason: 'pvp_configure_unavailable' };
        }
        const cfg = {
            ...DEFAULT_PVP_CONFIG,
            ...(pvpConfig && typeof pvpConfig === 'object' ? pvpConfig : {}),
        };
        try {
            hostPvp.configure(cfg);
            logger?.info?.(`[downedService] Pvp.configure aplicado: ${JSON.stringify(cfg)}`);
            return { configured: true, config: cfg };
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[downedService] Falha em Pvp.configure: ${message}`);
            return { configured: false, reason: message };
        }
    }

    function applyPlayerDefaults(player) {
        if (!player || typeof player.setAutoRespawn !== 'function') return false;
        try {
            player.setAutoRespawn(false);
            return true;
        } catch (err) {
            logger?.warn?.(`[downedService] setAutoRespawn(false) falhou: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    async function canUseHospital(player, roleInput = undefined) {
        if (roleInput !== undefined) {
            return isHospitalEligibleRole(roleInput);
        }
        if (typeof getRoleInfo === 'function') {
            try {
                const info = await Promise.resolve(getRoleInfo(player));
                if (isHospitalEligibleRole(info)) return true;
            } catch (_) {}
        }
        if (player && typeof player === 'object') {
            return isHospitalEligibleRole([
                player.role,
                player.roleKey,
                player.schoolRole,
                player.occupation,
                player.groups,
            ]);
        }
        return false;
    }

    async function resolveDestination(player, preferred = null, roleInput = undefined) {
        const cleanPref = String(preferred || '').trim().toLowerCase();
        const eligible = await canUseHospital(player, roleInput);
        if (cleanPref === 'hogsmeade-central' || cleanPref === 'hogsmeade') {
            return { destinationId: 'hogsmeade-central', canUseHospital: eligible };
        }
        if (cleanPref === 'hogsmeade-three-broomsticks') {
            return { destinationId: 'hogsmeade-three-broomsticks', canUseHospital: eligible };
        }
        if (eligible) {
            return { destinationId: 'hogwarts-hospital', canUseHospital: true };
        }
        return { destinationId: 'hogsmeade-central', canUseHospital: false };
    }

    function emitUiState(player, payload) {
        if (!player || typeof player.emit !== 'function') return;
        try {
            player.emit('viccs:ui:downed:state', JSON.stringify(payload));
        } catch (_) {}
    }

    function buildUiPayload(state, eligibleHospital, extra = {}) {
        if (!state) return { visible: false, ...extra };
        const ts = now();
        const remainingMs = Math.max(0, state.expiresAt - ts);
        return {
            visible: true,
            status: extra.status || 'downed',
            characterId: state.characterId,
            downedAt: state.downedAt,
            expiresAt: state.expiresAt,
            totalSeconds: Math.max(1, Math.round((state.expiresAt - state.downedAt) / 1000) || Math.round(durationMs / 1000)),
            remainingSeconds: Math.ceil(remainingMs / 1000),
            remainingMs,
            reason: state.reason,
            canUseHospital: eligibleHospital === true,
            giveUpLoseAll: giveUpLoseAll === true,
            house: extra.house || null,
            selectedDestination: extra.selectedDestination || state.selectedDestination || (eligibleHospital ? 'hogwarts-hospital' : 'hogsmeade-central'),
        };
    }

    function setPlayerRagdoll(player, enabled) {
        if (!player || typeof player !== 'object') return false;
        try {
            if (typeof player.setRagdoll === 'function') {
                player.setRagdoll(Boolean(enabled));
                return true;
            }
        } catch (err) {
            logger?.warn?.(`[downedService] player.setRagdoll(${Boolean(enabled)}) falhou: ${err instanceof Error ? err.message : String(err)}`);
        }
        return false;
    }

    function setPlayerCrouching(player, crouching) {
        if (!player || typeof player !== 'object') return false;
        try {
            if (typeof player.setCrouching === 'function') {
                player.setCrouching(Boolean(crouching));
                return true;
            }
        } catch (err) {
            logger?.warn?.(`[downedService] player.setCrouching(${Boolean(crouching)}) falhou: ${err instanceof Error ? err.message : String(err)}`);
        }
        return false;
    }

    function applyDownedPosture(player, { fallbackCrouch = false } = {}) {
        const ragdolled = setPlayerRagdoll(player, true);
        if (!ragdolled && fallbackCrouch) {
            setPlayerCrouching(player, true);
        }
        return ragdolled;
    }

    function clearDownedPosture(player) {
        setPlayerRagdoll(player, false);
        setPlayerCrouching(player, false);
    }

    function endPlayerKneelAndRevive(player, health) {
        if (!player || typeof player !== 'object') return false;
        let touched = false;
        // Padrão real ArcaneMP v1.20.3 (viccs-admin): revive() aceita 0 argumentos e vem primeiro se morto.
        if (checkPlayerIsDead(player) && typeof player.revive === 'function') {
            try {
                player.revive();
                touched = true;
            } catch (err) {
                logger?.warn?.(`[downedService] player.revive() falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (typeof player.endKneel === 'function') {
            try {
                player.endKneel();
                touched = true;
            } catch (err) {
                logger?.warn?.(`[downedService] player.endKneel() falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        clearDownedPosture(player);
        if (typeof player.setHealthRecovery === 'function') {
            try {
                player.setHealthRecovery(true);
                touched = true;
            } catch (err) {
                logger?.warn?.(`[downedService] player.setHealthRecovery(true) falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (typeof player.setHealth === 'function') {
            try {
                player.setHealth(health);
                touched = true;
            } catch (err) {
                logger?.warn?.(`[downedService] player.setHealth(${health}) falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (typeof player.restoreVitals === 'function') {
            try {
                player.restoreVitals();
                touched = true;
            } catch (err) {
                logger?.warn?.(`[downedService] player.restoreVitals() falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return touched;
    }

    async function movePlayerToDestination(player, destinationId) {
        const dest = resolveDestinationRecord(destinationId, locations);
        if (typeof teleportToLocation === 'function') {
            await Promise.resolve(teleportToLocation(player, dest));
            return dest;
        }
        if (!player || typeof player !== 'object') return dest;
        const { x, y, z } = dest.position;
        const yaw = Number.isFinite(Number(dest.yaw)) ? Number(dest.yaw) : 0;
        const teleportOpts = {
            yaw,
            snapToGround: true,
            groundSnapDistance: 2000,
        };
        if (typeof player.teleport === 'function') {
            try {
                await Promise.resolve(player.teleport(x, y, z, teleportOpts));
                return dest;
            } catch (err) {
                logger?.warn?.(`[downedService] player.teleport(x,y,z,opts) falhou para ${dest.id}: ${err instanceof Error ? err.message : String(err)}`);
                try {
                    await Promise.resolve(player.teleport(dest.position, { ...teleportOpts, map: dest.map }));
                    return dest;
                } catch (err2) {
                    logger?.warn?.(`[downedService] player.teleport(pos,opts) fallback falhou para ${dest.id}: ${err2 instanceof Error ? err2.message : String(err2)}`);
                }
            }
        }
        if (typeof player.setPosition === 'function') {
            try {
                player.setPosition(x, y, z);
            } catch (err) {
                logger?.warn?.(`[downedService] player.setPosition falhou para ${dest.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (typeof player.setHeading === 'function') {
            try {
                player.setHeading(yaw);
            } catch (err) {
                logger?.warn?.(`[downedService] player.setHeading falhou para ${dest.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return dest;
    }

    async function runPurge(charId, player, { keepSafeSlots, reason, statePos = null }) {
        const dropFn = inventoryService?.dropUnsafeItemsToGround;
        if (typeof dropFn === 'function') {
            try {
                const pos = readPlayerPos(player) || statePos || null;
                const rawVw = player?.virtualWorld ?? player?.dimension ?? 0;
                const virtualWorld = Number.isFinite(Number(rawVw)) ? Math.trunc(Number(rawVw)) : 0;
                return await Promise.resolve(dropFn(player, {
                    characterId: charId,
                    keepSafeSlots: Boolean(keepSafeSlots),
                    maxSafeSlots: safeSlotLimit,
                    reason,
                    pos: pos || undefined,
                    virtualWorld,
                }));
            } catch (err) {
                logger?.error?.(`[downedService] Falha em dropUnsafeItemsToGround char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        const purgeFn = inventoryService?.purgeUnsafeItems;
        if (typeof purgeFn !== 'function') {
            return {
                ok: false,
                skipped: true,
                reason: 'purge_unavailable',
                keptCount: 0,
                removedCount: 0,
            };
        }
        try {
            return await Promise.resolve(purgeFn(charId, player, {
                keepSafeSlots: Boolean(keepSafeSlots),
                maxSafeSlots: safeSlotLimit,
                reason,
            }));
        } catch (err) {
            logger?.error?.(`[downedService] Falha em purgeUnsafeItems char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
            return {
                ok: false,
                reason: err instanceof Error ? err.message : String(err),
                keptCount: 0,
                removedCount: 0,
            };
        }
    }

    async function enterDowned(player, options = {}) {
        const charId = resolveCharId(player || options.characterId);
        if (!charId) return { ok: false, reason: 'missing_character' };

        applyPlayerDefaults(player);

        const existing = activeByChar.get(charId) || await repo.get(charId);
        if (existing && !existing.disconnectedWhileDowned && now() < existing.expiresAt) {
            const eligible = await canUseHospital(player, options.role);
            emitUiState(player, buildUiPayload(existing, eligible, { house: player?.house }));
            return { ok: true, alreadyDowned: true, state: cloneState(existing) };
        }

        const ts = now();
        const state = {
            characterId: charId,
            downedAt: ts,
            expiresAt: ts + durationMs,
            pos: options.pos || readPlayerPos(player),
            reason: String(options.reason || 'combat'),
            pendingLoss: false,
            disconnectedWhileDowned: false,
            attackerId: options.attackerId !== undefined && options.attackerId !== null ? Number(options.attackerId) : null,
        };
        activeByChar.set(charId, state);
        await repo.save(state);

        applyDownedPosture(player, { fallbackCrouch: Boolean(options.fallbackCrouch) });

        const eligible = await canUseHospital(player, options.role);
        emitUiState(player, buildUiPayload(state, eligible, { house: player?.house }));
        events?.emit?.('viccs:downed:entered', {
            characterId: charId,
            playerId: player?.id ?? null,
            state: cloneState(state),
            canUseHospital: eligible,
        });
        notify?.(player, {
            title: 'Você Desmaiou',
            description: 'Aguarde ajuda médica por até 90 segundos ou escolha Desistir.',
            tone: 'error',
            duration: 5000,
        });
        return { ok: true, alreadyDowned: false, state: cloneState(state), canUseHospital: eligible };
    }

    function isPlayerLike(obj) {
        return Boolean(
            obj
            && typeof obj === 'object'
            && (typeof obj.emit === 'function'
                || typeof obj.revive === 'function'
                || typeof obj.getPosition === 'function'
                || typeof obj.setHealthRecovery === 'function'),
        );
    }

    async function clearDownedState(payload, { source = 'external', forceUiHide = false } = {}) {
        let player = null;
        let explicitCharId = 0;

        if (payload && typeof payload === 'object') {
            if (isPlayerLike(payload.player)) {
                player = payload.player;
            } else if (isPlayerLike(payload)) {
                player = payload;
            }
            const rawCid = Number(payload.characterId || payload.charId || 0);
            if (Number.isSafeInteger(rawCid) && rawCid > 0) explicitCharId = rawCid;
            if (!player && payload.playerId !== undefined && payload.playerId !== null) {
                player = resolveOnlinePlayer(payload.playerId);
            }
        } else if (typeof payload === 'number' && Number.isSafeInteger(payload) && payload > 0) {
            player = resolveOnlinePlayer(payload) || findPlayerByCharId(payload);
        }

        const charId = explicitCharId || resolveCharId(player || (typeof payload === 'number' ? payload : 0));
        if (!player && charId) {
            player = findPlayerByCharId(charId);
        }

        let wasDowned = false;
        if (charId) {
            const existing = activeByChar.get(charId) || await repo.get(charId);
            wasDowned = Boolean(existing);
            activeByChar.delete(charId);
            await repo.remove(charId);
        }

        if (player && (wasDowned || forceUiHide)) {
            clearDownedPosture(player);
        }

        if (player && typeof player.setHealthRecovery === 'function') {
            try {
                player.setHealthRecovery(true);
            } catch (err) {
                logger?.warn?.(`[downedService] setHealthRecovery(true) falhou em clearDowned (${source}): ${err instanceof Error ? err.message : String(err)}`);
            }
        }

        if (player && (wasDowned || forceUiHide)) {
            emitUiState(player, { visible: false, status: 'cleared', reason: String(source || 'external') });
        }

        if (wasDowned) {
            const clearedPayload = {
                characterId: charId || null,
                targetPlayerId: player?.id ?? (payload?.playerId ?? null),
                method: String(source || 'external'),
                timestamp: now(),
            };
            events?.emit?.('viccs:downed:revived', clearedPayload);
            logger?.info?.(`[downedService] Estado de desmaio limpo char=#${charId} origem=${source}`);
        }

        return { ok: true, cleared: wasDowned, characterId: charId || null, playerId: player?.id ?? null, source };
    }

    async function reviveByHelper(targetPlayer, helperPlayer = null, method = 'episkey', options = {}) {
        let resolvedTarget = null;
        if (isPlayerLike(targetPlayer)) {
            resolvedTarget = targetPlayer;
        } else if (targetPlayer && typeof targetPlayer === 'object' && isPlayerLike(targetPlayer.player)) {
            resolvedTarget = targetPlayer.player;
        } else if (isPlayerLike(options.player)) {
            resolvedTarget = options.player;
        } else if (options.playerId !== undefined && options.playerId !== null) {
            resolvedTarget = resolveOnlinePlayer(options.playerId);
        } else if (typeof targetPlayer === 'number') {
            resolvedTarget = resolveOnlinePlayer(targetPlayer) || findPlayerByCharId(targetPlayer);
        }

        const charId = resolveCharId(
            options.characterId
            || (targetPlayer && typeof targetPlayer === 'object' ? (targetPlayer.characterId || targetPlayer.charId) : 0)
            || resolvedTarget
            || (typeof targetPlayer === 'number' ? targetPlayer : 0),
        );
        if (!resolvedTarget && charId) {
            resolvedTarget = findPlayerByCharId(charId);
        }
        if (!charId) return { ok: false, reason: 'missing_character' };
        const state = activeByChar.get(charId) || await repo.get(charId);
        if (!state) return { ok: false, reason: 'not_downed' };

        const hp = Math.max(1, Number(options.health) || defaultReviveHp);
        activeByChar.delete(charId);
        await repo.remove(charId);

        endPlayerKneelAndRevive(resolvedTarget, hp);
        emitUiState(resolvedTarget, { visible: false, status: 'revived', method });

        const payload = {
            characterId: charId,
            targetPlayerId: resolvedTarget?.id ?? (options.playerId ?? null),
            helperPlayerId: helperPlayer?.id ?? null,
            method: String(method || 'episkey'),
            health: hp,
            timestamp: now(),
        };
        events?.emit?.('viccs:downed:revived', payload);
        if (resolvedTarget) {
            notify?.(resolvedTarget, {
                title: 'Reanimado!',
                description: `Você foi reanimado em campo (${payload.method}).`,
                tone: 'success',
                duration: 3800,
            });
        }
        if (helperPlayer && helperPlayer !== resolvedTarget) {
            notify?.(helperPlayer, {
                title: 'Atendimento Concluído',
                description: `Você reanimou ${resolvedTarget?.nickname || 'um bruxo aliado'} (${payload.method}).`,
                tone: 'success',
                duration: 3200,
            });
        }
        return { ok: true, ...payload };
    }

    async function finalizeToLocation(player, charId, { reason, loseAll, keepSafeSlots, preferredDestination, role, notifyTitle, notifyDescription }) {
        const state = activeByChar.get(charId) || await repo.get(charId);
        if (!state && reason !== 'disconnect_while_downed') {
            return { ok: false, reason: 'not_downed' };
        }

        if (!player || player.connected === false) {
            if (state) {
                const updated = {
                    ...state,
                    pendingLoss: true,
                    disconnectedWhileDowned: true,
                };
                activeByChar.set(charId, updated);
                await repo.save(updated);
                logger?.warn?.(`[downedService] Resolução (${reason}) sem player online char=#${charId}; marcado disconnectedWhileDowned=true e mantido no DB.`);
                return {
                    ok: false,
                    deferred: true,
                    reason: 'player_offline',
                    characterId: charId,
                    disconnectedWhileDowned: true,
                    state: cloneState(updated),
                };
            }
            return { ok: false, reason: 'player_offline', characterId: charId };
        }

        const effectivePreferred = preferredDestination || state?.selectedDestination || null;
        const { destinationId, canUseHospital: eligible } = await resolveDestination(player, effectivePreferred, role);
        const effectiveKeepSafeSlots = keepSafeSlots === false ? false : true;
        let purgeResult = null;
        if (loseAll === true || reason === 'disconnect_while_downed') {
            purgeResult = await runPurge(charId, player, {
                keepSafeSlots: effectiveKeepSafeSlots,
                reason,
                statePos: state?.pos || null,
            });
        }

        activeByChar.delete(charId);
        await repo.remove(charId);

        let destination = resolveDestinationRecord(destinationId, locations);
        if (checkPlayerIsDead(player) && typeof player.revive === 'function') {
            try {
                player.revive();
            } catch (err) {
                logger?.warn?.(`[downedService] player.revive() pré-teleporte falhou char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        try {
            destination = await movePlayerToDestination(player, destinationId);
        } catch (err) {
            logger?.warn?.(`[downedService] movePlayerToDestination falhou char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
        }
        endPlayerKneelAndRevive(player, defaultReviveHp);
        emitUiState(player, { visible: false, status: 'resolved', reason, destinationId: destination.id });

        const result = {
            ok: true,
            characterId: charId,
            reason,
            destinationId: destination.id,
            destination,
            canUseHospital: eligible,
            loseAll: loseAll === true,
            purgeResult,
            timestamp: now(),
        };

        events?.emit?.('viccs:downed:resolved', result);
        notify?.(player, {
            title: notifyTitle || 'Despertar Médico',
            description: notifyDescription || `Você recuperou a consciência em ${destination.name}.`,
            tone: reason === 'disconnect_while_downed' ? 'warning' : 'inform',
            duration: 5000,
        });
        return result;
    }

    async function giveUp(playerOrCharId, options = {}) {
        const isObj = playerOrCharId && typeof playerOrCharId === 'object';
        const charId = resolveCharId(playerOrCharId || options.characterId);
        if (!charId) return { ok: false, reason: 'missing_character' };
        const player = isObj ? playerOrCharId : findPlayerByCharId(charId);
        const loseAll = options.loseAll !== undefined ? Boolean(options.loseAll) : giveUpLoseAll;
        const keepSafeSlots = options.keepSafeSlots === false ? false : true;
        return finalizeToLocation(player, charId, {
            reason: 'give_up',
            loseAll,
            keepSafeSlots,
            preferredDestination: options.destination || options.preferredDestination || null,
            role: options.role,
            notifyTitle: 'Você Desistiu',
            notifyDescription: loseAll
                ? `Seus itens fora dos ${safeSlotLimit} espaços seguros foram perdidos e você foi levado para tratamento.`
                : 'Você foi encaminhado para tratamento médico.',
        });
    }

    async function resolveTimeout(playerOrCharId, options = {}) {
        const isObj = playerOrCharId && typeof playerOrCharId === 'object';
        const charId = resolveCharId(playerOrCharId);
        if (!charId) return { ok: false, reason: 'missing_character' };
        const player = isObj ? playerOrCharId : findPlayerByCharId(charId);

        if (!player || player.connected === false) {
            const existing = activeByChar.get(charId) || await repo.get(charId);
            if (!existing) return { ok: false, reason: 'not_downed' };
            const updated = {
                ...existing,
                pendingLoss: true,
                disconnectedWhileDowned: true,
            };
            activeByChar.set(charId, updated);
            await repo.save(updated);
            logger?.warn?.(`[downedService] Timeout sem player online char=#${charId}; marcado disconnectedWhileDowned=true e mantido no DB.`);
            return {
                ok: false,
                deferred: true,
                reason: 'player_offline',
                characterId: charId,
                disconnectedWhileDowned: true,
                state: cloneState(updated),
            };
        }

        const loseAll = options.loseAll !== undefined ? Boolean(options.loseAll) : timeoutLoseAll;
        const keepSafeSlots = options.keepSafeSlots === false ? false : true;
        return finalizeToLocation(player, charId, {
            reason: 'timeout',
            loseAll,
            keepSafeSlots,
            preferredDestination: options.destination || options.preferredDestination || null,
            role: options.role,
            notifyTitle: 'Tempo Esgotado',
            notifyDescription: loseAll
                ? `Seus itens fora dos ${safeSlotLimit} espaços seguros foram perdidos e você foi levado para tratamento.`
                : 'Ninguém chegou a tempo. Você foi transportado para recuperação.',
        });
    }

    async function handleDisconnect(player) {
        const charId = resolveCharId(player);
        if (!charId) return { ok: false, handled: false, reason: 'missing_character' };
        const existing = activeByChar.get(charId) || await repo.get(charId);
        if (!existing) return { ok: true, handled: false };

        const updated = {
            ...existing,
            pendingLoss: true,
            disconnectedWhileDowned: true,
        };
        activeByChar.set(charId, updated);
        await repo.save(updated);
        events?.emit?.('viccs:downed:disconnected', {
            characterId: charId,
            playerId: player?.id ?? null,
            state: cloneState(updated),
        });
        return { ok: true, handled: true, state: cloneState(updated) };
    }

    async function handleLogin(player, options = {}) {
        applyPlayerDefaults(player);
        const charId = resolveCharId(player || options.characterId);
        if (!charId) return { ok: false, appliedPenalty: false, reason: 'missing_character' };

        const persisted = activeByChar.get(charId) || await repo.get(charId);
        if (!persisted) return { ok: true, appliedPenalty: false, downed: false };

        if (persisted.disconnectedWhileDowned || persisted.pendingLoss) {
            const purgeResult = await runPurge(charId, player, {
                keepSafeSlots: true,
                reason: 'disconnect_while_downed',
                statePos: persisted?.pos || null,
            });
            activeByChar.delete(charId);
            await repo.remove(charId);
            if (checkPlayerIsDead(player) && typeof player.revive === 'function') {
                try {
                    player.revive();
                } catch (err) {
                    logger?.warn?.(`[downedService] player.revive() pré-teleporte no login falhou char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
            let destination = resolveDestinationRecord('hogsmeade-central', locations);
            try {
                destination = await movePlayerToDestination(player, 'hogsmeade-central');
            } catch (err) {
                logger?.warn?.(`[downedService] movePlayerToDestination no login falhou char=#${charId}: ${err instanceof Error ? err.message : String(err)}`);
            }
            endPlayerKneelAndRevive(player, defaultReviveHp);
            emitUiState(player, { visible: false, status: 'disconnect_penalty', destinationId: destination.id });

            const payload = {
                ok: true,
                appliedPenalty: true,
                characterId: charId,
                destinationId: destination.id,
                destination,
                keptSafeSlots: safeSlotLimit,
                purgeResult,
                timestamp: now(),
            };
            events?.emit?.('viccs:downed:disconnectPenaltyApplied', payload);
            notify?.(player, {
                title: 'Desmaio Interrompido',
                description: `Você desconectou desmaiado. Seus itens fora dos ${safeSlotLimit} espaços seguros foram perdidos e você despertou em Hogsmeade.`,
                tone: 'warning',
                duration: 6500,
            });
            return payload;
        }

        if (now() >= persisted.expiresAt) {
            const timeoutRes = await resolveTimeout(player, { role: options.role });
            return { ...timeoutRes, appliedPenalty: false, timedOutOnLogin: true };
        }

        activeByChar.set(charId, persisted);
        const eligible = await canUseHospital(player, options.role);
        emitUiState(player, buildUiPayload(persisted, eligible, { house: player?.house }));
        return {
            ok: true,
            appliedPenalty: false,
            downed: true,
            state: cloneState(persisted),
            canUseHospital: eligible,
        };
    }

    async function tick() {
        const ts = now();
        const expired = [];
        for (const [charId, state] of activeByChar.entries()) {
            if (state.disconnectedWhileDowned) continue;
            if (ts >= state.expiresAt) {
                expired.push(charId);
            }
        }
        const results = [];
        for (const charId of expired) {
            results.push(await resolveTimeout(charId));
        }
        return results;
    }

    function startTimer() {
        if (tickTimer) return;
        const interval = Math.max(250, Math.trunc(Number(tickIntervalMs) || DEFAULT_TICK_INTERVAL_MS));
        tickTimer = setInterval(() => {
            void tick().catch((err) => {
                logger?.warn?.(`[downedService] tick erro: ${err instanceof Error ? err.message : String(err)}`);
            });
        }, interval);
        if (typeof tickTimer.unref === 'function') tickTimer.unref();
    }

    function stopTimer() {
        if (tickTimer) {
            clearInterval(tickTimer);
            tickTimer = null;
        }
    }

    async function init() {
        await repo.init?.();
        const stored = await repo.list?.();
        if (Array.isArray(stored)) {
            for (const row of stored) {
                if (row?.characterId) activeByChar.set(row.characterId, cloneState(row));
            }
        }
        configurePvp();
        return { loaded: activeByChar.size };
    }

    function registerEvents() {
        if (!events || typeof events.on !== 'function') return () => {};

        const onPvpDefeat = (victim, attacker) => {
            const p = resolveOnlinePlayer(victim);
            if (!p) return;
            const attackerId = typeof attacker === 'object' ? (attacker?.id ?? null) : (attacker ?? null);
            void enterDowned(p, { reason: 'pvp_defeat', attackerId });
        };
        const onPlayerDowned = (player, info) => {
            const p = resolveOnlinePlayer(player);
            if (!p) return;
            void enterDowned(p, {
                reason: info?.reason || 'player_downed',
                attackerId: info?.attackerId ?? null,
            });
        };
        const onPlayerDied = (player, info) => {
            const p = resolveOnlinePlayer(player);
            if (!p) return;
            applyPlayerDefaults(p);
            applyDownedPosture(p, { fallbackCrouch: true });
            void enterDowned(p, {
                reason: info?.reason || 'death_fallback',
                attackerId: info?.attackerId ?? null,
                fallbackCrouch: true,
            });
        };
        const onJoin = (player) => {
            const p = resolveOnlinePlayer(player);
            if (!p) return;
            applyPlayerDefaults(p);
        };
        const onDisconnect = (player) => {
            const p = resolveOnlinePlayer(player);
            if (!p) return;
            void handleDisconnect(p);
        };
        const onAdminPlayerRevived = (payload) => {
            void clearDownedState(payload, { source: payload?.source || 'viccs:admin:playerRevived', forceUiHide: true });
        };
        const onAdminPlayerHealed = (payload) => {
            void clearDownedState(payload, { source: payload?.source || 'viccs:admin:playerHealed', forceUiHide: true });
        };
        const onPlayerDownedEnded = (playerOrPayload) => {
            void clearDownedState(playerOrPayload, { source: 'playerDownedEnded', forceUiHide: true });
        };
        const onPlayerDownedEnd = (playerOrPayload) => {
            void clearDownedState(playerOrPayload, { source: 'playerDownedEnd', forceUiHide: true });
        };

        events.on('pvpDefeat', onPvpDefeat);
        events.on('playerDowned', onPlayerDowned);
        events.on('playerDied', onPlayerDied);
        events.on('playerJoin', onJoin);
        events.on('playerSpawn', onJoin);
        events.on('playerDisconnect', onDisconnect);
        events.on('viccs:admin:playerRevived', onAdminPlayerRevived);
        events.on('viccs:admin:playerHealed', onAdminPlayerHealed);
        events.on('playerDownedEnded', onPlayerDownedEnded);
        events.on('playerDownedEnd', onPlayerDownedEnd);

        const dispose = () => {
            events.off?.('pvpDefeat', onPvpDefeat);
            events.off?.('playerDowned', onPlayerDowned);
            events.off?.('playerDied', onPlayerDied);
            events.off?.('playerJoin', onJoin);
            events.off?.('playerSpawn', onJoin);
            events.off?.('playerDisconnect', onDisconnect);
            events.off?.('viccs:admin:playerRevived', onAdminPlayerRevived);
            events.off?.('viccs:admin:playerHealed', onAdminPlayerHealed);
            events.off?.('playerDownedEnded', onPlayerDownedEnded);
            events.off?.('playerDownedEnd', onPlayerDownedEnd);
        };
        disposers.push(dispose);
        return dispose;
    }

    async function selectDestination(playerOrCharId, rawDest) {
        const cid = resolveCharId(playerOrCharId);
        const state = activeByChar.get(cid) || await repo.get(cid);
        if (!state || state.disconnectedWhileDowned) {
            return { ok: false, reason: 'not_downed' };
        }
        const player = (playerOrCharId && typeof playerOrCharId === 'object' && 'id' in playerOrCharId)
            ? playerOrCharId
            : findPlayerByCharId(cid);
        const requested = typeof rawDest === 'string'
            ? rawDest
            : (rawDest?.destination || rawDest?.destinationId || rawDest?.id || null);
        const resolved = await resolveDestination(player, requested);
        const destRecord = resolveDestinationRecord(resolved.destinationId, locations);
        const next = { ...state, selectedDestination: resolved.destinationId };
        activeByChar.set(cid, next);
        return {
            ok: true,
            destination: resolved.destinationId,
            destinationId: resolved.destinationId,
            label: destRecord.name,
            canUseHospital: resolved.canUseHospital,
        };
    }

    function stop() {
        stopTimer();
        while (disposers.length) {
            const fn = disposers.pop();
            try { fn(); } catch (_) {}
        }
    }

    return Object.freeze({
        DOWNED_DURATION_MS: durationMs,
        HOSPITAL_ELIGIBLE_ROLES,
        init,
        configurePvp,
        applyPlayerDefaults,
        canUseHospital,
        resolveDestination,
        resolvePlayer: resolveOnlinePlayer,
        getPlayerByCharId: findPlayerByCharId,
        enterDowned,
        selectDestination,
        clearDowned: clearDownedState,
        reviveByHelper,
        giveUp,
        resolveTimeout,
        handleDisconnect,
        handleLogin,
        tick,
        startTimer,
        stopTimer,
        registerEvents,
        stop,
        isDowned: (playerOrCharId) => {
            const cid = resolveCharId(playerOrCharId);
            const state = activeByChar.get(cid);
            return Boolean(state && !state.disconnectedWhileDowned);
        },
        getState: (playerOrCharId) => cloneState(activeByChar.get(resolveCharId(playerOrCharId)) || null),
        listActive: () => [...activeByChar.values()].map(cloneState),
    });
}

module.exports = {
    createDownedService,
    createMemoryDownedRepository,
    createMysqlDownedRepository,
    isHospitalEligibleRole,
    resolveDestinationRecord,
    DOWNED_DURATION_MS,
    DEFAULT_PVP_CONFIG,
    DEFAULT_REVIVE_HEALTH,
    DEFAULT_DISCONNECT_SAFE_SLOTS,
    HOSPITAL_ELIGIBLE_ROLES,
    FALLBACK_DESTINATIONS,
};
