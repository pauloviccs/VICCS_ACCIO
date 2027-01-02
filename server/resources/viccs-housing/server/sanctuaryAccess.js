// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Door, Visit & ACL Access Controller
// Arquivo: server/sanctuaryAccess.js
// Wave 14o — Frente B: Porta, Visita e ACL.
// Reaproveita ACL real (owner/decorator/visitor), locked,
// rentExpiresAt, assertOutsideHogwarts e isValidHousingAnchor.
// Zero coordenada inventada.
// ═══════════════════════════════════════════════════════════════

'use strict';

const { isValidHousingAnchor: defaultIsValidHousingAnchor } = require('./instances');
const { assertOutsideHogwarts, canDecorate: checkCanDecorate } = require('./permissions');

const EPHEMERAL_VW_MIN = 10000;
const GROUND_SNAP_DISTANCE = 2000;
const DEFAULT_EXTERIOR_DOOR = Object.freeze({
    x: 385297,
    y: -521734,
    z: -81896.8,
    yaw: 0,
    virtualWorld: 0,
    areaId: 'Overland',
    regionId: 'FT_CentralHogsmeade',
});

function toPositiveId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function getPlayerId(player) {
    if (player === undefined || player === null) return '';
    if (typeof player === 'string' || typeof player === 'number') {
        const clean = String(player).trim();
        return clean;
    }
    const raw = player.id ?? player.playerId ?? player.characterId ?? player.character_id;
    return raw !== undefined && raw !== null ? String(raw).trim() : '';
}

function getCharacterId(player) {
    if (!player || typeof player !== 'object') return 0;
    return toPositiveId(player.characterId ?? player.character_id ?? player.id);
}

function readBoolFlag(value, fallback = false) {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    return value === '1' || value === 'true';
}

function parseTimestampMs(value) {
    if (value === null || value === undefined || value === '') return Number.NaN;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN;
    const raw = String(value).trim();
    if (!raw) return Number.NaN;
    // MySQL DATETIME gravado em UTC pelo database.js ("YYYY-MM-DD HH:MM:SS")
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
        ? `${raw.replace(' ', 'T')}Z`
        : raw;
    return Date.parse(normalized);
}

function isRentExpired(house, nowMs = Date.now()) {
    if (!house || typeof house !== 'object') return false;
    const mode = String(house.mode || '').trim().toLowerCase();
    if (mode === 'buy') return false;
    const rawExpiry = house.rentExpiresAt ?? house.rent_expires_at;
    if (rawExpiry === null || rawExpiry === undefined || rawExpiry === '') return false;
    const expiryMs = parseTimestampMs(rawExpiry);
    if (!Number.isFinite(expiryMs)) return false;
    return expiryMs <= nowMs;
}

function readPlayerVirtualWorld(player) {
    if (!player || typeof player !== 'object') return 0;
    const raw = typeof player.getVirtualWorld === 'function'
        ? player.getVirtualWorld()
        : (player.virtualWorld ?? player.dimension ?? 0);
    const vw = Math.trunc(Number(raw));
    if (!Number.isSafeInteger(vw) || vw < 0 || vw >= EPHEMERAL_VW_MIN) return 0;
    return vw;
}

function readPlayerYaw(player) {
    if (!player || typeof player !== 'object') return 0;
    const rot = typeof player.getRotation === 'function' ? player.getRotation() : player.rotation;
    const yaw = Number(rot?.yaw);
    return Number.isFinite(yaw) ? yaw : 0;
}

function readPlayerPosition(player) {
    if (!player || typeof player !== 'object') return null;
    const pos = typeof player.getPosition === 'function' ? player.getPosition() : player.position;
    if (pos && typeof pos === 'object' && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && Number.isFinite(Number(pos.z))) {
        return {
            x: Number(pos.x),
            y: Number(pos.y),
            z: Number(pos.z),
            yaw: Number.isFinite(Number(pos.yaw)) ? Number(pos.yaw) : readPlayerYaw(player),
        };
    }
    if (Number.isFinite(Number(player.x)) && Number.isFinite(Number(player.y)) && Number.isFinite(Number(player.z))) {
        return {
            x: Number(player.x),
            y: Number(player.y),
            z: Number(player.z),
            yaw: readPlayerYaw(player),
        };
    }
    return null;
}

function readPlayerLocationMeta(player) {
    if (!player || typeof player !== 'object') return { areaId: '', regionId: '' };
    let loc = null;
    if (typeof player.location === 'function') {
        try {
            loc = player.location();
        } catch (_) {
            loc = null;
        }
    } else if (player.location && typeof player.location === 'object') {
        loc = player.location;
    }
    return {
        areaId: String(loc?.areaId ?? loc?.map ?? player.areaId ?? '').trim(),
        regionId: String(loc?.regionId ?? player.regionId ?? '').trim(),
    };
}

function applyPlayerVirtualWorld(player, vw) {
    if (!player || typeof player !== 'object') return;
    if (typeof player.setVirtualWorld === 'function') {
        player.setVirtualWorld(vw);
    } else {
        player.virtualWorld = vw;
    }
}

function applyPlayerTeleport(player, door) {
    if (!player || typeof player !== 'object' || !door) return;
    const x = Number(door.x);
    const y = Number(door.y);
    const z = Number(door.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const yaw = Number.isFinite(Number(door.yaw)) ? Number(door.yaw) : 0;
    const teleportOpts = {
        yaw,
        snapToGround: true,
        groundSnapDistance: GROUND_SNAP_DISTANCE,
    };
    if (typeof player.teleport === 'function') {
        try {
            player.teleport(x, y, z, teleportOpts);
            return;
        } catch (_) {
            try {
                player.teleport({ x, y, z });
                if (typeof player.setHeading === 'function') player.setHeading(yaw);
                return;
            } catch (_) { }
        }
    }
    if (typeof player.setPosition === 'function') {
        player.setPosition(x, y, z);
    } else {
        player.position = { x, y, z };
    }
    if (typeof player.setHeading === 'function') {
        try { player.setHeading(yaw); } catch (_) { }
    }
}

function validateHouseNotForbidden(house) {
    if (!house || typeof house !== 'object') {
        return { ok: false, code: 'invalid_house', message: 'Moradia inválida.' };
    }
    const hid = toPositiveId(house.id);
    if (!hid) {
        return { ok: false, code: 'invalid_house', message: 'ID da moradia inválido.' };
    }
    if (readBoolFlag(house.isDormitory ?? house.is_dormitory, false)) {
        return { ok: false, code: 'dormitory_excluded', message: 'Dormitórios e salas comunais não fazem parte do sistema de moradia.' };
    }
    if (readBoolFlag(house.isHogwarts ?? house.is_hogwarts, false)) {
        return { ok: false, code: 'inside_hogwarts_forbidden', message: 'Moradias privadas são proibidas dentro do castelo de Hogwarts.' };
    }
    const pairs = [
        [house.areaId ?? house.area_id ?? house.area, house.regionId ?? house.region_id ?? house.region],
        [house.map, house.location],
        [house.roomType ?? house.room_type, ''],
    ];
    for (const [a, b] of pairs) {
        if (!a && !b) continue;
        try {
            assertOutsideHogwarts(String(a || ''), String(b || ''));
        } catch (err) {
            return {
                ok: false,
                code: err?.code || 'inside_hogwarts_forbidden',
                message: err?.message || 'Área proibida para moradia privada.',
            };
        }
    }
    return { ok: true, houseId: hid };
}

function createSanctuaryAccess({
    sanctuaryService = null,
    instanceManager = null,
    repository = null,
    config = {},
    exteriorDefault = null,
    sanctuaryApi = undefined,
    logger = null,
} = {}) {
    const isValidAnchor = typeof instanceManager?.isValidHousingAnchor === 'function'
        ? instanceManager.isValidHousingAnchor
        : defaultIsValidHousingAnchor;

    function resolveFallbackExteriorDoor(explicitDoor = null) {
        const candidates = [
            explicitDoor,
            exteriorDefault,
            config?.instancing?.exteriorDefault,
            config?.exteriorDefault,
            DEFAULT_EXTERIOR_DOOR,
        ];
        for (const c of candidates) {
            if (!c || typeof c !== 'object') continue;
            const x = Number(c.x);
            const y = Number(c.y);
            const z = Number(c.z);
            if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
            const normalized = {
                x,
                y,
                z,
                yaw: Number.isFinite(Number(c.yaw)) ? Number(c.yaw) : 0,
                virtualWorld: Number.isSafeInteger(Number(c.virtualWorld)) && Number(c.virtualWorld) >= 0
                    ? Number(c.virtualWorld)
                    : 0,
                areaId: String(c.areaId ?? c.area_id ?? 'Overland').trim(),
                regionId: String(c.regionId ?? c.region_id ?? '').trim(),
            };
            if (isValidAnchor(normalized)) return normalized;
        }
        return { ...DEFAULT_EXTERIOR_DOOR };
    }

    const occupantsByHouse = new Map(); // houseId (number) -> Set<playerId (string)>
    const sessionByPlayer = new Map(); // playerId (string) -> { houseId, roomId, role, canEdit, returnDoor, enteredAt }
    const playerById = new Map(); // playerId (string) -> player ref

    function getSanctuaryApi() {
        if (sanctuaryApi !== undefined) return sanctuaryApi;
        return globalThis.Sanctuary ?? null;
    }

    function cloneReturnDoor(door) {
        if (!door || typeof door !== 'object') return null;
        return {
            x: Number(door.x),
            y: Number(door.y),
            z: Number(door.z),
            yaw: Number.isFinite(Number(door.yaw)) ? Number(door.yaw) : 0,
            virtualWorld: Number.isSafeInteger(Number(door.virtualWorld)) && Number(door.virtualWorld) >= 0
                ? Number(door.virtualWorld)
                : 0,
            areaId: String(door.areaId || ''),
            regionId: String(door.regionId || ''),
        };
    }

    function resolveReturnDoor(returnDoor, player) {
        let candidate = null;
        if (returnDoor !== undefined && returnDoor !== null) {
            if (typeof returnDoor !== 'object') return null;
            candidate = {
                x: Number(returnDoor.x),
                y: Number(returnDoor.y),
                z: Number(returnDoor.z),
                yaw: Number.isFinite(Number(returnDoor.yaw)) ? Number(returnDoor.yaw) : readPlayerYaw(player),
                virtualWorld: returnDoor.virtualWorld !== undefined && returnDoor.virtualWorld !== null
                    && Number.isSafeInteger(Number(returnDoor.virtualWorld)) && Number(returnDoor.virtualWorld) >= 0
                    ? Number(returnDoor.virtualWorld)
                    : readPlayerVirtualWorld(player),
                areaId: String(returnDoor.areaId ?? returnDoor.area_id ?? '').trim(),
                regionId: String(returnDoor.regionId ?? returnDoor.region_id ?? '').trim(),
            };
        } else {
            const pos = readPlayerPosition(player);
            if (!pos) return null;
            const locMeta = readPlayerLocationMeta(player);
            candidate = {
                x: pos.x,
                y: pos.y,
                z: pos.z,
                yaw: pos.yaw,
                virtualWorld: readPlayerVirtualWorld(player),
                areaId: locMeta.areaId,
                regionId: locMeta.regionId,
            };
        }

        if (!isValidAnchor(candidate)) {
            return null;
        }
        return candidate;
    }

    function ensureHouseOccupants(houseId) {
        let set = occupantsByHouse.get(houseId);
        if (!set) {
            set = new Set();
            occupantsByHouse.set(houseId, set);
        }
        return set;
    }

    function removeOccupant(houseId, pid) {
        const set = occupantsByHouse.get(houseId);
        if (!set) return 0;
        set.delete(pid);
        if (set.size === 0) {
            occupantsByHouse.delete(houseId);
            return 0;
        }
        return set.size;
    }

    async function callSetEditor(roomId, player, enabled) {
        const api = getSanctuaryApi();
        if (!api || typeof api.setEditor !== 'function' || !roomId || !player) return false;
        await api.setEditor(roomId, player, Boolean(enabled));
        return true;
    }

    async function callSetDestination(player, roomId) {
        const api = getSanctuaryApi();
        if (!api || typeof api.setDestination !== 'function' || !roomId || !player) return false;
        await api.setDestination(player, roomId);
        return true;
    }

    async function resolveRoleForHouse(house, charId) {
        const ownerId = toPositiveId(house.ownerCharacterId ?? house.owner_character_id);
        if (ownerId > 0 && charId === ownerId) {
            return { allowed: true, role: 'owner', canEdit: true };
        }

        const member = repository && typeof repository.getMember === 'function'
            ? await repository.getMember(house.id, charId)
            : null;

        if (member) {
            const allowedEnter = readBoolFlag(member.canEnter ?? member.can_enter, true);
            if (!allowedEnter) {
                return { allowed: false, code: 'enter_forbidden', message: 'Acesso negado a esta moradia.' };
            }
            const canEdit = checkCanDecorate(house, [member], charId);
            const role = canEdit ? 'decorator' : 'visitor';
            return { allowed: true, role, canEdit };
        }

        // Sem registro explícito em ACL: trata como visitante sujeito ao cadeado (locked)
        return { allowed: true, role: 'visitor', canEdit: false };
    }

    async function enterHouse({ player, house, returnDoor, allowExpiredOwner = false } = {}) {
        const pid = getPlayerId(player);
        const charId = getCharacterId(player);
        if (!pid || !charId) {
            return { ok: false, code: 'invalid_player', message: 'Jogador inválido.' };
        }

        const houseCheck = validateHouseNotForbidden(house);
        if (!houseCheck.ok) return houseCheck;
        const houseId = houseCheck.houseId;

        const access = await resolveRoleForHouse(house, charId);
        if (!access.allowed) {
            return { ok: false, code: access.code, message: access.message };
        }

        const { role, canEdit } = access;
        if (readBoolFlag(house.locked, false) && role === 'visitor') {
            return { ok: false, code: 'house_locked', message: 'Esta moradia está trancada.' };
        }

        const expired = isRentExpired(house);
        if (expired && !(role === 'owner' && Boolean(allowExpiredOwner))) {
            return { ok: false, code: 'rent_expired', message: 'O aluguel desta moradia está vencido.' };
        }

        const existingSession = sessionByPlayer.get(pid);
        const resolvedReturnDoor = (returnDoor === undefined && existingSession && existingSession.houseId === houseId && existingSession.returnDoor)
            ? cloneReturnDoor(existingSession.returnDoor)
            : resolveReturnDoor(returnDoor, player);

        if (!resolvedReturnDoor) {
            return {
                ok: false,
                code: 'missing_return_door',
                message: 'Coordenada válida da porta de retorno é obrigatória para entrar na moradia.',
            };
        }

        if (!sanctuaryService || typeof sanctuaryService.ensureLoaded !== 'function') {
            return { ok: false, code: 'sanctuary_service_unavailable', message: 'Serviço de santuário indisponível.' };
        }

        if (existingSession && existingSession.houseId !== houseId) {
            await exitHouse(player, { reason: 'switch_house' });
        }

        const loadResult = await sanctuaryService.ensureLoaded(houseId);
        if (loadResult && typeof loadResult === 'object' && loadResult.ok === false) {
            return {
                ok: false,
                code: loadResult.code || 'sanctuary_load_failed',
                message: loadResult.message || 'Não foi possível carregar o interior da moradia.',
            };
        }

        const roomId = String(
            loadResult?.roomId
            ?? (typeof loadResult === 'string' || typeof loadResult === 'number' ? loadResult : '')
            ?? (typeof sanctuaryService.getRoomId === 'function' ? sanctuaryService.getRoomId(houseId) : '')
        ).trim();

        if (!roomId) {
            return { ok: false, code: 'missing_room_id', message: 'Santuário carregado sem roomId válido.' };
        }

        const teleported = await callSetDestination(player, roomId);
        if (!teleported) {
            logger?.warn?.(`[viccs-housing][sanctuary-access] Falha ao teleportar jogador ${pid} para santuário house=#${houseId} room=${roomId} (setDestination retornou false).`);
            return {
                ok: false,
                code: 'sanctuary_teleport_failed',
                message: 'Não foi possível abrir as portas da moradia no momento.',
            };
        }
        await callSetEditor(roomId, player, canEdit);

        const occupants = ensureHouseOccupants(houseId);
        occupants.add(pid);
        playerById.set(pid, player);
        sessionByPlayer.set(pid, {
            houseId,
            roomId,
            role,
            canEdit,
            returnDoor: resolvedReturnDoor,
            enteredAt: Date.now(),
        });

        logger?.info?.(`[viccs-housing][sanctuary-access] Jogador ${pid} (char=${charId}) entrou na casa #${houseId} room=${roomId} role=${role} canEdit=${canEdit} ocupantes=${occupants.size}.`);

        return {
            ok: true,
            roomId,
            houseId,
            role,
            canEdit,
            occupantCount: occupants.size,
        };
    }

    async function exitHouse(player, { reason = 'leave', returnDoor = null } = {}) {
        const pid = getPlayerId(player);
        if (!pid) {
            return { ok: false, code: 'invalid_player' };
        }

        const session = sessionByPlayer.get(pid);
        const targetPlayer = (player && typeof player === 'object') ? player : playerById.get(pid);

        if (!session) {
            const fallbackDoor = resolveFallbackExteriorDoor(returnDoor);
            if (targetPlayer) {
                applyPlayerVirtualWorld(targetPlayer, fallbackDoor.virtualWorld ?? 0);
                applyPlayerTeleport(targetPlayer, fallbackDoor);
            }
            logger?.info?.(`[viccs-housing][sanctuary-access] Saída fallback de ${pid} para VW=${fallbackDoor.virtualWorld ?? 0} (${fallbackDoor.x}, ${fallbackDoor.y}, ${fallbackDoor.z}) reason=${reason}.`);
            return {
                ok: true,
                houseId: null,
                roomId: null,
                reason,
                fallback: true,
                restoredVirtualWorld: fallbackDoor.virtualWorld ?? 0,
                returnDoor: cloneReturnDoor(fallbackDoor),
                remainingOccupants: 0,
                unloaded: false,
            };
        }

        try {
            await callSetEditor(session.roomId, targetPlayer, false);
        } catch (error) {
            logger?.warn?.(`[viccs-housing][sanctuary-access] Erro ao revogar editor na saída (${pid}): ${error instanceof Error ? error.message : String(error)}`);
        }

        sessionByPlayer.delete(pid);
        playerById.delete(pid);
        const remainingOccupants = removeOccupant(session.houseId, pid);

        const exitDoor = (returnDoor && typeof returnDoor === 'object' && isValidAnchor(returnDoor))
            ? cloneReturnDoor(returnDoor)
            : (session.returnDoor || resolveFallbackExteriorDoor());
        const restoredVw = exitDoor?.virtualWorld ?? 0;

        if (targetPlayer && exitDoor) {
            applyPlayerVirtualWorld(targetPlayer, restoredVw);
            applyPlayerTeleport(targetPlayer, exitDoor);
        }

        let unloaded = false;
        if (remainingOccupants === 0 && sanctuaryService && typeof sanctuaryService.unloadIfEmpty === 'function') {
            await sanctuaryService.unloadIfEmpty(session.houseId);
            unloaded = true;
        }

        logger?.info?.(`[viccs-housing][sanctuary-access] Jogador ${pid} saiu da casa #${session.houseId} (reason=${reason}, restantes=${remainingOccupants}, unloaded=${unloaded}).`);

        return {
            ok: true,
            houseId: session.houseId,
            roomId: session.roomId,
            reason,
            restoredVirtualWorld: restoredVw,
            returnDoor: cloneReturnDoor(exitDoor),
            remainingOccupants,
            unloaded,
        };
    }

    async function handleDisconnect(player) {
        const pid = getPlayerId(player);
        if (!pid) {
            return { ok: true, wasInHouse: false, unloaded: false };
        }

        const session = sessionByPlayer.get(pid);
        if (!session) {
            playerById.delete(pid);
            return { ok: true, wasInHouse: false, unloaded: false };
        }

        const targetPlayer = (player && typeof player === 'object') ? player : playerById.get(pid);

        // Direito de edição expira por conexão; nunca expulsa nem transfere posse para visitantes.
        try {
            await callSetEditor(session.roomId, targetPlayer, false);
        } catch (error) {
            logger?.warn?.(`[viccs-housing][sanctuary-access] Erro ao revogar editor na desconexão (${pid}): ${error instanceof Error ? error.message : String(error)}`);
        }

        sessionByPlayer.delete(pid);
        playerById.delete(pid);
        const remainingOccupants = removeOccupant(session.houseId, pid);

        let unloaded = false;
        if (remainingOccupants === 0 && sanctuaryService && typeof sanctuaryService.unloadIfEmpty === 'function') {
            await sanctuaryService.unloadIfEmpty(session.houseId);
            unloaded = true;
        }

        logger?.info?.(`[viccs-housing][sanctuary-access] Desconexão ${pid} da casa #${session.houseId} (role=${session.role}, restantes=${remainingOccupants}, unloaded=${unloaded}).`);

        return {
            ok: true,
            wasInHouse: true,
            houseId: session.houseId,
            roomId: session.roomId,
            role: session.role,
            remainingOccupants,
            unloaded,
        };
    }

    async function revokeEditor(houseId, player) {
        const hid = toPositiveId(houseId);
        const pid = getPlayerId(player);
        const targetPlayer = (player && typeof player === 'object') ? player : (pid ? playerById.get(pid) : null);
        const session = pid ? sessionByPlayer.get(pid) : null;

        let roomId = '';
        if (session && (!hid || session.houseId === hid)) {
            session.canEdit = false;
            roomId = session.roomId;
        } else if (hid && sanctuaryService && typeof sanctuaryService.getRoomId === 'function') {
            roomId = String(sanctuaryService.getRoomId(hid) || '').trim();
        }

        if (!roomId || !targetPlayer) {
            return {
                ok: false,
                houseId: hid || session?.houseId || 0,
                roomId: roomId || null,
                playerId: pid,
                revoked: false,
            };
        }

        await callSetEditor(roomId, targetPlayer, false);
        logger?.info?.(`[viccs-housing][sanctuary-access] Editor revogado para ${pid} na casa #${hid || session?.houseId} room=${roomId}.`);
        return {
            ok: true,
            houseId: hid || session?.houseId || 0,
            roomId,
            playerId: pid,
            revoked: true,
        };
    }

    function getOccupants(houseId) {
        const hid = toPositiveId(houseId);
        const set = occupantsByHouse.get(hid);
        return set ? [...set] : [];
    }

    function getSession(player) {
        const pid = getPlayerId(player);
        if (!pid) return null;
        const session = sessionByPlayer.get(pid);
        if (!session) return null;
        return {
            ...session,
            returnDoor: cloneReturnDoor(session.returnDoor),
        };
    }

    async function kickAll(houseId, reason = 'kicked') {
        const hid = toPositiveId(houseId);
        const occupantIds = getOccupants(hid);
        const results = [];
        for (const pid of occupantIds) {
            const target = playerById.get(pid) || pid;
            results.push(await exitHouse(target, { reason }));
        }
        return {
            ok: true,
            houseId: hid,
            kickedCount: results.filter((r) => r?.ok).length,
            reason,
            results,
        };
    }

    return Object.freeze({
        enterHouse,
        exitHouse,
        handleDisconnect,
        revokeEditor,
        getOccupants,
        getSession,
        kickAll,
    });
}

module.exports = {
    createSanctuaryAccess,
};
