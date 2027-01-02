// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Domain Service
// Arquivo: server/service.js
// Server-authoritative: ACL, tier limits, bounds, estoque, buffs
// capped, instâncias sob demanda e score de prestígio (sem Taça).
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');
const defaultPermissions = require('./permissions');
const defaultScore = require('./score');

const DEFAULT_TIERS = Object.freeze({
    cottage_entry: Object.freeze({
        id: 'cottage_entry',
        name: 'Casa de Entrada',
        label: 'Casa de Entrada',
        maxProps: 60,
        rentPrice: 1500,
        buyPrice: 18000,
        rentGalleons: 1500,
        buyGalleons: 18000,
        description: 'Residência inicial fora do castelo.',
    }),
    hogsmeade_home: Object.freeze({
        id: 'hogsmeade_home',
        name: 'Casa em Hogsmeade',
        label: 'Casa em Hogsmeade',
        maxProps: 120,
        rentPrice: 4500,
        buyPrice: 55000,
        rentGalleons: 4500,
        buyGalleons: 55000,
        description: 'Moradia acolhedora na vila bruxa.',
    }),
    manor_prestige: Object.freeze({
        id: 'manor_prestige',
        name: 'Mansão de Prestígio',
        label: 'Mansão de Prestígio',
        maxProps: 220,
        rentPrice: 12000,
        buyPrice: 150000,
        rentGalleons: 12000,
        buyGalleons: 150000,
        description: 'Propriedade ampla para colecionadores.',
    }),
});

const DEFAULT_BOUNDS = Object.freeze({
    minX: -1800,
    maxX: 1800,
    minY: -1800,
    maxY: 1800,
    minZ: -100,
    maxZ: 600,
    minScale: 0.4,
    maxScale: 2.5,
});

function toCharId(playerOrId) {
    if (typeof playerOrId === 'number' || typeof playerOrId === 'string') {
        const n = Math.trunc(Number(playerOrId));
        return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }
    const raw = playerOrId?.characterId ?? playerOrId?.character_id ?? playerOrId?.id;
    const n = Math.trunc(Number(raw));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function getCharacterName(player) {
    return String(player?.characterName || player?.name || `Bruxo #${toCharId(player)}`).trim().slice(0, 128);
}

function getCharacterHouse(player) {
    return String(player?.house || player?.hogwartsHouse || 'gryffindor').trim().toLowerCase();
}

function isStaffPlayer(player, explicit) {
    if (explicit !== undefined) return Boolean(explicit);
    return Boolean(player?.isStaff || player?.isAdmin);
}

function resolveCatalogEntry(catalog, propId) {
    if (!catalog || !propId) return null;
    if (typeof catalog.getById === 'function') return catalog.getById(propId) || null;
    if (typeof catalog.get === 'function') return catalog.get(propId) || null;
    if (catalog instanceof Map) return catalog.get(propId) || null;
    if (Array.isArray(catalog)) return catalog.find((e) => (e?.id || e?.propId) === propId) || null;
    if (catalog.byId && typeof catalog.byId === 'object') return catalog.byId[propId] || null;
    return catalog[propId] || null;
}

function makeUid() {
    if (typeof crypto.randomUUID === 'function') {
        return `hp_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    }
    return `hp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function validateBounds(op, bounds) {
    const b = bounds || DEFAULT_BOUNDS;
    const posX = Number(op.posX ?? op.pos?.x ?? 0);
    const posY = Number(op.posY ?? op.pos?.y ?? 0);
    const posZ = Number(op.posZ ?? op.pos?.z ?? 0);
    const rotPitch = Number(op.rotPitch ?? op.rot?.pitch ?? 0);
    const rotYaw = Number(op.rotYaw ?? op.rot?.yaw ?? 0);
    const rotRoll = Number(op.rotRoll ?? op.rot?.roll ?? 0);
    const scale = op.scale !== undefined ? Number(op.scale) : 1;

    if (![posX, posY, posZ, rotPitch, rotYaw, rotRoll, scale].every(Number.isFinite)) {
        return { ok: false, code: 'invalid_transform' };
    }
    if (posX < b.minX || posX > b.maxX || posY < b.minY || posY > b.maxY || posZ < b.minZ || posZ > b.maxZ) {
        return { ok: false, code: 'out_of_bounds' };
    }
    if (scale < b.minScale || scale > b.maxScale) {
        return { ok: false, code: 'invalid_scale' };
    }
    return { ok: true, posX, posY, posZ, rotPitch, rotYaw, rotRoll, scale };
}

function createHousingService({
    repository,
    catalog = null,
    instanceManager = null,
    sanctuaryAccess = null,
    sanctuaryService = null,
    getSanctuaryConfig = null,
    events = undefined,
    permissions = defaultPermissions,
    scoreEngine = defaultScore,
    config = {},
    tiers = DEFAULT_TIERS,
    mysql = null,
    resolveCharacterByName = null,
    logger = null,
} = {}) {
    if (!repository) {
        throw new Error('createHousingService exige repository.');
    }

    const eventBus = events !== undefined ? events : (typeof Events !== 'undefined' ? Events : null);

    function emitHousingEvent(eventName, payload) {
        try {
            if (eventBus && typeof eventBus.emit === 'function') {
                eventBus.emit(eventName, payload);
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing] Falha ao emitir ${eventName}: ${err?.message || String(err)}`);
        }
    }

    function resolvePlayerIdForEvent(player) {
        const raw = player?.id ?? player?.playerId ?? player?.characterId ?? player?.character_id;
        return raw !== undefined && raw !== null ? raw : null;
    }

    function shouldUseSanctuary() {
        const sancCfg = typeof getSanctuaryConfig === 'function' ? getSanctuaryConfig() : null;
        if (sancCfg?.interiorMode !== 'sanctuary') return false;
        if (!sanctuaryAccess || typeof sanctuaryAccess.enterHouse !== 'function') return false;
        const api = globalThis.Sanctuary;
        const hasFullApi = Boolean(
            api
            && typeof api.load === 'function'
            && typeof api.get === 'function'
            && typeof api.setDestination === 'function'
        );
        if (sanctuaryService && typeof sanctuaryService.isAvailable === 'function') {
            if (!sanctuaryService.isAvailable()) return false;
            return hasFullApi;
        }
        if (typeof sanctuaryAccess.isAvailable === 'function') {
            if (!sanctuaryAccess.isAvailable()) return false;
            return hasFullApi;
        }
        return hasFullApi;
    }

    function resolveHouseExteriorDoor(house) {
        if (!house || typeof house !== 'object') return undefined;
        const explicit = house.returnDoor || house.exteriorPos || house.doorPos || null;
        if (explicit && typeof explicit === 'object') {
            const x = Number(explicit.x);
            const y = Number(explicit.y);
            const z = Number(explicit.z);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
                return {
                    x,
                    y,
                    z,
                    yaw: Number.isFinite(Number(explicit.yaw)) ? Number(explicit.yaw) : 0,
                    virtualWorld: Number.isSafeInteger(Number(explicit.virtualWorld)) && Number(explicit.virtualWorld) >= 0
                        ? Number(explicit.virtualWorld)
                        : 0,
                    areaId: String(explicit.areaId ?? house.doorAreaId ?? house.areaId ?? ''),
                    regionId: String(explicit.regionId ?? house.doorRegionId ?? house.regionId ?? ''),
                };
            }
        }
        const rawX = house.doorX ?? house.door_x;
        const rawY = house.doorY ?? house.door_y;
        const rawZ = house.doorZ ?? house.door_z;
        if (rawX !== null && rawX !== undefined && rawY !== null && rawY !== undefined && rawZ !== null && rawZ !== undefined) {
            const x = Number(rawX);
            const y = Number(rawY);
            const z = Number(rawZ);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && Math.hypot(x, y, z) >= 10) {
                return {
                    x,
                    y,
                    z,
                    yaw: Number.isFinite(Number(house.doorYaw ?? house.door_yaw)) ? Number(house.doorYaw ?? house.door_yaw) : 0,
                    virtualWorld: 0,
                    areaId: String(house.doorAreaId ?? house.door_area_id ?? house.areaId ?? 'Overland'),
                    regionId: String(house.doorRegionId ?? house.door_region_id ?? house.regionId ?? ''),
                };
            }
        }
        return undefined;
    }

    function hasPlayerValidPosition(player) {
        if (!player || typeof player !== 'object') return false;
        const pos = typeof player.getPosition === 'function' ? player.getPosition() : player.position;
        const x = Number(pos?.x ?? player.x);
        const y = Number(pos?.y ?? player.y);
        const z = Number(pos?.z ?? player.z);
        return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && Math.hypot(x, y, z) >= 10;
    }

    const activeSeasonKey = String(config?.seasonKey || 'S1');
    const rentDurationMs = Math.max(60_000, Number(config?.rentDurationMs) || (30 * 24 * 60 * 60 * 1000));
    const bounds = { ...DEFAULT_BOUNDS, ...(config?.bounds || {}) };
    const functionalCooldowns = new Map(); // `${charId}:${funcType}` -> expiresAtMs

    async function lookupCharacterByName(rawName) {
        const cleanName = String(rawName || '').trim();
        if (!cleanName) return null;
        if (typeof resolveCharacterByName === 'function') {
            return Promise.resolve(resolveCharacterByName(cleanName)).catch(() => null);
        }
        if (!mysql || typeof mysql.query !== 'function') return null;
        const rowsOf = (res) => {
            if (!res) return [];
            if (Array.isArray(res)) {
                if (res.length === 2 && Array.isArray(res[0]) && !Array.isArray(res[1])) return res[0];
                return res;
            }
            if (Array.isArray(res.rows)) return res.rows;
            return [];
        };
        try {
            const rows = rowsOf(await mysql.query(
                `SELECT id, name FROM hmp_characters WHERE deleted_at IS NULL AND LOWER(TRIM(name)) = LOWER(?) LIMIT 1`,
                [cleanName],
            ));
            if (rows.length && Number(rows[0].id) > 0) {
                return { characterId: Number(rows[0].id), characterName: String(rows[0].name || cleanName) };
            }
        } catch (_) {}
        try {
            const rows = rowsOf(await mysql.query(
                `SELECT character_id AS id, full_name AS name FROM viccs_character_profiles WHERE full_name IS NOT NULL AND LOWER(TRIM(full_name)) = LOWER(?) LIMIT 1`,
                [cleanName],
            ));
            if (rows.length && Number(rows[0].id) > 0) {
                return { characterId: Number(rows[0].id), characterName: String(rows[0].name || cleanName) };
            }
        } catch (_) {}
        return null;
    }

    function normalizeTierId(raw) {
        const key = String(raw || '').trim().toLowerCase();
        if (tiers[key]) return key;
        if (key === 'entry' || key === 'starter' || key === 'cottage_entry') return tiers.cottage_entry ? 'cottage_entry' : (tiers.entry ? 'entry' : Object.keys(tiers)[0]);
        if (key === 'hogsmeade' || key === 'mid' || key === 'hogsmeade_home') return tiers.hogsmeade_home ? 'hogsmeade_home' : (tiers.hogsmeade ? 'hogsmeade' : Object.keys(tiers)[0]);
        if (key === 'mansion' || key === 'estate' || key === 'manor_prestige') return tiers.manor_prestige ? 'manor_prestige' : (tiers.mansion ? 'mansion' : Object.keys(tiers)[0]);
        return '';
    }

    function getTier(tierId) {
        const resolved = normalizeTierId(tierId);
        return (resolved && tiers[resolved]) || tiers.cottage_entry || tiers.entry || DEFAULT_TIERS.entry;
    }

    async function recomputeAndPersistScore(houseId) {
        const items = await repository.listLayoutItems(houseId);
        const computed = scoreEngine.computeHouseScore(items, catalog, config?.scoreRules);
        await repository.updateHouse(houseId, {
            scoreTotal: computed.total,
            scoreBreakdown: computed.breakdown,
        });
        return computed;
    }

    async function ensureEntryHouse(player, { areaId, regionId, title } = {}) {
        const cid = toCharId(player);
        if (!cid) return { ok: false, code: 'invalid_character' };

        if (areaId || regionId) {
            permissions.assertOutsideHogwarts(areaId, regionId);
        }

        const existing = await repository.getHouseByOwner(cid);
        if (existing) {
            return { ok: true, created: false, house: existing };
        }

        const expiresAt = new Date(Date.now() + rentDurationMs);
        const defaultEntryId = tiers.cottage_entry ? 'cottage_entry' : 'entry';
        const house = await repository.createHouse({
            ownerCharacterId: cid,
            ownerHouse: getCharacterHouse(player),
            tierId: defaultEntryId,
            mode: 'rent',
            rentExpiresAt: expiresAt,
            title: title || `Casa de ${getCharacterName(player)}`,
            locked: false,
            scoreTotal: 0,
            scoreBreakdown: {},
            seasonKey: activeSeasonKey,
        });
        return { ok: true, created: true, house };
    }

    async function createOrUpdateHouse(player, { tierId = 'entry', mode = 'rent', title, areaId, regionId } = {}) {
        const cid = toCharId(player);
        if (!cid) return { ok: false, code: 'invalid_character' };
        if (areaId || regionId) {
            permissions.assertOutsideHogwarts(areaId, regionId);
        }
        const resolvedTierId = normalizeTierId(tierId);
        const tier = resolvedTierId ? tiers[resolvedTierId] : null;
        if (!tier) return { ok: false, code: 'invalid_tier' };
        tierId = tier.id || resolvedTierId;
        const cleanMode = mode === 'buy' ? 'buy' : 'rent';
        const rentExpiresAt = cleanMode === 'rent' ? new Date(Date.now() + rentDurationMs) : null;

        const existing = await repository.getHouseByOwner(cid);
        if (!existing) {
            const created = await repository.createHouse({
                ownerCharacterId: cid,
                ownerHouse: getCharacterHouse(player),
                tierId: tier.id,
                mode: cleanMode,
                rentExpiresAt,
                title: title || `${tier.name} de ${getCharacterName(player)}`,
                locked: false,
                seasonKey: activeSeasonKey,
            });
            return { ok: true, created: true, house: created, tier };
        }

        const updated = await repository.updateHouse(existing.id, {
            tierId: tier.id,
            mode: cleanMode,
            rentExpiresAt,
            ...(title ? { title } : {}),
        });
        return { ok: true, created: false, house: updated, tier };
    }

    async function listMyHousesAndInvites(player) {
        const cid = toCharId(player);
        if (!cid) return { ok: false, code: 'invalid_character', ownHouse: null, invites: [] };
        const ownHouse = await repository.getHouseByOwner(cid);
        const invites = await repository.listHousesByMember(cid);
        return {
            ok: true,
            ownHouse,
            invites: invites.filter((h) => !ownHouse || h.id !== ownHouse.id),
            tiers: Object.values(tiers),
        };
    }

    async function enterHouse(player, houseId, { isStaff, areaId, regionId, returnDoor } = {}) {
        if (areaId || regionId) {
            permissions.assertOutsideHogwarts(areaId, regionId);
        }
        const cid = toCharId(player);
        let house = Number(houseId) > 0 ? await repository.getHouseById(houseId) : null;
        if (!house && !(Number(houseId) > 0) && cid > 0) {
            house = await repository.getHouseByOwner(cid);
        }
        if (!house) return { ok: false, code: 'house_not_found' };

        const members = await repository.listMembers(house.id);
        if (!permissions.canEnter(house, members, cid, { isStaff: isStaffPlayer(player, isStaff) })) {
            return { ok: false, code: 'enter_forbidden' };
        }

        if (shouldUseSanctuary()) {
            const resolvedDoor = returnDoor !== undefined
                ? returnDoor
                : (hasPlayerValidPosition(player) ? undefined : resolveHouseExteriorDoor(house));
            const sancRes = await sanctuaryAccess.enterHouse({
                player,
                house,
                returnDoor: resolvedDoor,
                allowExpiredOwner: isStaffPlayer(player, isStaff),
            });
            if (sancRes?.ok) {
                emitHousingEvent('viccs:housing:playerEnteredHouse', {
                    playerId: resolvePlayerIdForEvent(player),
                    houseId: house.id,
                    roomId: sancRes.roomId || null,
                    houseName: house.title || house.name || '',
                    tierId: house.tierId || '',
                });
            }
            return { ...sancRes, mode: 'sanctuary', house };
        }

        const layoutItems = await repository.listLayoutItems(house.id);
        if (!instanceManager) {
            const payload = { ok: true, mode: 'legacy', house, layoutCount: layoutItems.length, virtualWorld: 30000 + house.id };
            emitHousingEvent('viccs:housing:playerEnteredHouse', {
                playerId: resolvePlayerIdForEvent(player),
                houseId: house.id,
                roomId: null,
                houseName: house.title || house.name || '',
                tierId: house.tierId || '',
            });
            return payload;
        }
        const entered = await instanceManager.enter(player, house, layoutItems, catalog);
        if (entered?.ok) {
            emitHousingEvent('viccs:housing:playerEnteredHouse', {
                playerId: resolvePlayerIdForEvent(player),
                houseId: house.id,
                roomId: null,
                houseName: house.title || house.name || '',
                tierId: house.tierId || '',
            });
        }
        return { ...entered, mode: 'legacy', house };
    }

    async function leaveHouse(player, { returnDoor = null } = {}) {
        const sancSession = sanctuaryAccess?.getSession ? sanctuaryAccess.getSession(player) : null;
        if (sancSession && typeof sanctuaryAccess.exitHouse === 'function') {
            const exited = await sanctuaryAccess.exitHouse(player, { reason: 'leave', returnDoor });
            if (exited?.ok) {
                emitHousingEvent('viccs:housing:playerLeftHouse', {
                    playerId: resolvePlayerIdForEvent(player),
                    houseId: exited.houseId ?? sancSession.houseId ?? null,
                });
            }
            return exited;
        }
        const cid = toCharId(player);
        const pid = player?.id ?? player?.playerId ?? cid;
        const legacySession = instanceManager?.getPlayerInstance
            ? (instanceManager.getPlayerInstance(pid) || instanceManager.getPlayerInstance(cid))
            : null;
        if (instanceManager && legacySession) {
            const left = await instanceManager.leave(player);
            if (left?.ok) {
                emitHousingEvent('viccs:housing:playerLeftHouse', {
                    playerId: resolvePlayerIdForEvent(player),
                    houseId: left.houseId ?? null,
                });
            }
            return left;
        }
        if (sanctuaryAccess && typeof sanctuaryAccess.exitHouse === 'function') {
            const exited = await sanctuaryAccess.exitHouse(player, { reason: 'leave_fallback', returnDoor });
            if (exited?.ok) {
                emitHousingEvent('viccs:housing:playerLeftHouse', {
                    playerId: resolvePlayerIdForEvent(player),
                    houseId: exited.houseId ?? null,
                });
            }
            return exited;
        }
        if (!instanceManager) return { ok: true, restoredVirtualWorld: 0 };
        const left = await instanceManager.leave(player);
        if (left?.ok) {
            emitHousingEvent('viccs:housing:playerLeftHouse', {
                playerId: resolvePlayerIdForEvent(player),
                houseId: left.houseId ?? null,
            });
        }
        return left;
    }

    async function validateAndApplyLayoutOp(player, houseId, op = {}, { isStaff } = {}) {
        const cid = toCharId(player);
        if (!cid) return { ok: false, code: 'invalid_character' };

        const house = await repository.getHouseById(houseId);
        if (!house) return { ok: false, code: 'house_not_found' };

        const members = await repository.listMembers(house.id);
        if (!permissions.canDecorate(house, members, cid, { isStaff: isStaffPlayer(player, isStaff) })) {
            return { ok: false, code: 'decorate_forbidden' };
        }

        const opType = String(op.type || op.action || '').trim().toLowerCase();
        const tier = getTier(house.tierId);

        if (opType === 'place' || opType === 'add') {
            const propId = String(op.propId || op.itemId || '').trim();
            if (!propId) return { ok: false, code: 'missing_prop_id' };

            if (catalog && !resolveCatalogEntry(catalog, propId)) {
                return { ok: false, code: 'unknown_prop' };
            }

            const existingLayout = await repository.listLayoutItems(house.id);
            if (existingLayout.length >= tier.maxProps) {
                return { ok: false, code: 'tier_prop_limit_reached', maxProps: tier.maxProps };
            }

            const tr = validateBounds(op, bounds);
            if (!tr.ok) return tr;

            const debit = await repository.removeHouseInventoryItem(house.id, propId, 1);
            if (!debit.ok) {
                return { ok: false, code: 'insufficient_house_inventory', propId };
            }

            const uid = String(op.instanceUid || makeUid()).trim().slice(0, 64);
            const saved = await repository.upsertLayoutItem({
                houseId: house.id,
                instanceUid: uid,
                propId,
                posX: tr.posX,
                posY: tr.posY,
                posZ: tr.posZ,
                rotPitch: tr.rotPitch,
                rotYaw: tr.rotYaw,
                rotRoll: tr.rotRoll,
                scale: tr.scale,
                placedByCharId: cid,
            });

            if (instanceManager) {
                await instanceManager.syncPiece(house.id, 'place', saved, catalog);
            }
            const score = await recomputeAndPersistScore(house.id);

            return {
                ok: true,
                op: 'place',
                item: { ...saved, physics: false, hasScript: false },
                inventoryRemaining: debit.remaining,
                score,
                houseCupSent: false,
            };
        }

        if (opType === 'move' || opType === 'rotate' || opType === 'update') {
            const uid = String(op.instanceUid || '').trim();
            if (!uid) return { ok: false, code: 'missing_instance_uid' };
            const existing = await repository.getLayoutItemByUid(house.id, uid);
            if (!existing) return { ok: false, code: 'piece_not_found' };

            const merged = {
                posX: op.posX ?? op.pos?.x ?? existing.posX,
                posY: op.posY ?? op.pos?.y ?? existing.posY,
                posZ: op.posZ ?? op.pos?.z ?? existing.posZ,
                rotPitch: op.rotPitch ?? op.rot?.pitch ?? existing.rotPitch,
                rotYaw: op.rotYaw ?? op.rot?.yaw ?? existing.rotYaw,
                rotRoll: op.rotRoll ?? op.rot?.roll ?? existing.rotRoll,
                scale: op.scale ?? existing.scale,
            };
            const tr = validateBounds(merged, bounds);
            if (!tr.ok) return tr;

            const saved = await repository.upsertLayoutItem({
                houseId: house.id,
                instanceUid: existing.instanceUid,
                propId: existing.propId,
                posX: tr.posX,
                posY: tr.posY,
                posZ: tr.posZ,
                rotPitch: tr.rotPitch,
                rotYaw: tr.rotYaw,
                rotRoll: tr.rotRoll,
                scale: tr.scale,
                placedByCharId: cid,
            });

            if (instanceManager) {
                await instanceManager.syncPiece(house.id, 'move', saved, catalog);
            }
            const score = await recomputeAndPersistScore(house.id);

            return {
                ok: true,
                op: opType,
                item: { ...saved, physics: false, hasScript: false },
                score,
                houseCupSent: false,
            };
        }

        if (opType === 'remove' || opType === 'store' || opType === 'sell') {
            const uid = String(op.instanceUid || '').trim();
            if (!uid) return { ok: false, code: 'missing_instance_uid' };
            const existing = await repository.getLayoutItemByUid(house.id, uid);
            if (!existing) return { ok: false, code: 'piece_not_found' };

            await repository.removeLayoutItem(house.id, uid);
            const restored = await repository.addHouseInventoryItem(house.id, existing.propId, 1);

            if (instanceManager) {
                await instanceManager.syncPiece(house.id, 'remove', existing, catalog);
            }
            const score = await recomputeAndPersistScore(house.id);

            return {
                ok: true,
                op: opType,
                removedUid: uid,
                propId: existing.propId,
                inventoryQuantity: restored?.quantity || 1,
                score,
                houseCupSent: false,
            };
        }

        return { ok: false, code: 'invalid_layout_op' };
    }

    async function setGuestPermission(actor, houseId, target, perms = {}, { isStaff } = {}) {
        const actorId = toCharId(actor);
        const house = await repository.getHouseById(houseId);
        if (!house) return { ok: false, code: 'house_not_found' };
        if (house.ownerCharacterId !== actorId && !isStaffPlayer(actor, isStaff)) {
            return { ok: false, code: 'owner_only' };
        }

        const targetIdInitial = toCharId(target);
        const requestedName = String(perms.characterName || target?.characterName || target?.name || '').trim();
        let targetId = targetIdInitial;
        let resolvedName = requestedName;
        if (!targetId && requestedName) {
            const found = await lookupCharacterByName(requestedName);
            if (found?.characterId) {
                targetId = toCharId(found.characterId);
                resolvedName = String(found.characterName || requestedName).trim();
            }
        }
        if (!targetId) {
            return {
                ok: false,
                code: requestedName ? 'character_not_found' : 'invalid_target',
                message: requestedName ? `Personagem "${requestedName}" não encontrado.` : 'Alvo inválido.',
            };
        }
        if (targetId === house.ownerCharacterId) {
            return { ok: false, code: 'cannot_modify_owner' };
        }

        const existing = await repository.getMember(house.id, targetId);
        const role = String(perms.role ?? existing?.role ?? (perms.canDecorate ? 'decorator' : 'visitor')).toLowerCase() === 'decorator'
            ? 'decorator'
            : 'visitor';
        const canEnter = perms.canEnter !== undefined ? Boolean(perms.canEnter) : (existing ? existing.canEnter : true);
        const canDecorate = perms.canDecorate !== undefined ? Boolean(perms.canDecorate) : (role === 'decorator');
        const canUseChest = perms.canUseChest !== undefined ? Boolean(perms.canUseChest) : (existing ? existing.canUseChest : false);
        const characterName = String(resolvedName || existing?.characterName || `Bruxo #${targetId}`).trim().slice(0, 128);

        const member = await repository.upsertMember({
            houseId: house.id,
            characterId: targetId,
            characterName,
            role,
            canEnter,
            canDecorate,
            canUseChest,
        });
        return { ok: true, member };
    }

    async function removeGuest(actor, houseId, targetCharacterId, { isStaff } = {}) {
        const actorId = toCharId(actor);
        const house = await repository.getHouseById(houseId);
        if (!house) return { ok: false, code: 'house_not_found' };
        if (house.ownerCharacterId !== actorId && !isStaffPlayer(actor, isStaff)) {
            return { ok: false, code: 'owner_only' };
        }
        const targetId = toCharId(targetCharacterId);
        if (!targetId || targetId === house.ownerCharacterId) {
            return { ok: false, code: 'invalid_target' };
        }
        const removed = await repository.removeMember(house.id, targetId);
        return { ok: removed, code: removed ? 'removed' : 'member_not_found' };
    }

    async function useFunctionalFurniture(player, houseId, instanceUid, { isStaff, nowMs = Date.now() } = {}) {
        const cid = toCharId(player);
        const house = await repository.getHouseById(houseId);
        if (!house) return { ok: false, code: 'house_not_found' };

        const members = await repository.listMembers(house.id);
        const staff = isStaffPlayer(player, isStaff);
        if (!permissions.canEnter(house, members, cid, { isStaff: staff })) {
            return { ok: false, code: 'enter_forbidden' };
        }

        const piece = await repository.getLayoutItemByUid(house.id, instanceUid);
        if (!piece) return { ok: false, code: 'piece_not_found' };

        const entry = resolveCatalogEntry(catalog, piece.propId);
        const funcType = String(entry?.functionalTag ?? entry?.functionalType ?? entry?.functionType ?? entry?.funcType ?? '').trim().toLowerCase();
        const cap = scoreEngine.ADVANTAGE_CAPS?.[funcType];
        if (!funcType || !cap) {
            return { ok: false, code: 'not_functional' };
        }

        if (funcType === 'storage' && !permissions.canUseChest(house, members, cid, { isStaff: staff })) {
            return { ok: false, code: 'chest_forbidden' };
        }

        if (cap.cooldownMinutes > 0) {
            const cdKey = `${cid}:${funcType}`;
            const expiresAt = functionalCooldowns.get(cdKey) || 0;
            if (expiresAt > nowMs) {
                return {
                    ok: false,
                    code: 'cooldown_active',
                    functionType: funcType,
                    cooldownRemainingMs: expiresAt - nowMs,
                };
            }
            functionalCooldowns.set(cdKey, nowMs + cap.cooldownMinutes * 60_000);
        }

        return {
            ok: true,
            houseId: house.id,
            instanceUid: piece.instanceUid,
            propId: piece.propId,
            functionType: funcType,
            capped: true,
            effect: {
                label: cap.label,
                stat: cap.stat,
                value: cap.maxPct ?? cap.maxSlots ?? 0,
                maxCap: cap.maxPct ?? cap.maxSlots ?? 0,
                durationMinutes: cap.durationMinutes || 0,
            },
        };
    }

    async function setLocked(actor, houseId, locked, { isStaff } = {}) {
        const actorId = toCharId(actor);
        const house = await repository.getHouseById(houseId);
        if (!house) return { ok: false, code: 'house_not_found' };
        if (house.ownerCharacterId !== actorId && !isStaffPlayer(actor, isStaff)) {
            return { ok: false, code: 'owner_only' };
        }
        const updated = await repository.updateHouse(house.id, { locked: Boolean(locked) });
        return { ok: true, house: updated };
    }

    async function getRanking() {
        const all = await repository.listAllHouses();
        return scoreEngine.computeHouseRanking(all);
    }

    async function getHubPayload(player, opts = {}) {
        const cid = toCharId(player);
        const ownHouse = cid ? await repository.getHouseByOwner(cid) : null;
        const invites = cid ? (await repository.listHousesByMember(cid)).filter((h) => !ownHouse || h.id !== ownHouse.id) : [];
        let activeHouse = ownHouse || invites[0] || null;

        const requestedHouseId = Math.trunc(Number(opts?.houseId || 0));
        if (requestedHouseId > 0) {
            const requested = await repository.getHouseById(requestedHouseId);
            if (requested) {
                const reqMembers = await repository.listMembers(requested.id);
                if (
                    requested.ownerCharacterId === cid
                    || reqMembers.some((m) => Number(m.characterId) === cid)
                    || isStaffPlayer(player, opts?.isStaff)
                ) {
                    activeHouse = requested;
                }
            }
        }

        let members = [];
        let layout = [];
        let inventory = [];
        let score = scoreEngine.computeHouseScore([], catalog, config?.scoreRules);
        let ownerEntry = null;

        if (activeHouse) {
            members = await repository.listMembers(activeHouse.id);
            layout = await repository.listLayoutItems(activeHouse.id);
            inventory = await repository.listHouseInventory(activeHouse.id);
            score = scoreEngine.computeHouseScore(layout, catalog, config?.scoreRules);
            ownerEntry = {
                houseId: activeHouse.id,
                characterId: activeHouse.ownerCharacterId,
                characterName: ownHouse ? getCharacterName(player) : `Proprietário #${activeHouse.ownerCharacterId}`,
                role: 'owner',
                canEnter: true,
                canDecorate: true,
                canUseChest: true,
            };
        }

        const ranking = await getRanking();
        const instanceStats = instanceManager ? instanceManager.getActiveStats() : { activeHouses: 0, activeProps: 0, totalOccupants: 0 };
        const playerInstance = instanceManager ? instanceManager.getPlayerInstance(cid) : null;
        const sanctuarySession = sanctuaryAccess?.getSession ? sanctuaryAccess.getSession(player) : null;
        const insideSanctuary = Boolean(sanctuarySession && activeHouse && Number(sanctuarySession.houseId) === Number(activeHouse.id));
        const insideLegacy = Boolean(playerInstance && activeHouse && Number(playerInstance.houseId) === Number(activeHouse.id));

        return {
            ok: true,
            house: activeHouse,
            ownHouse,
            invites,
            tiers: Object.values(tiers),
            members: ownerEntry ? [ownerEntry, ...members] : members,
            layout,
            layoutCount: layout.length,
            inventory,
            score,
            ranking,
            inInstance: insideSanctuary || insideLegacy,
            roomId: insideSanctuary ? sanctuarySession.roomId : null,
            virtualWorld: insideLegacy ? (playerInstance?.virtualWorld || null) : null,
            instanceStats,
            permissions: {
                isOwner: Boolean(activeHouse && activeHouse.ownerCharacterId === cid),
                canEnter: activeHouse ? permissions.canEnter(activeHouse, members, cid, { isStaff: isStaffPlayer(player) }) : false,
                canDecorate: activeHouse ? permissions.canDecorate(activeHouse, members, cid, { isStaff: isStaffPlayer(player) }) : false,
                canUseChest: activeHouse ? permissions.canUseChest(activeHouse, members, cid, { isStaff: isStaffPlayer(player) }) : false,
            },
        };
    }

    async function getLayout(houseId) {
        if (!houseId || !repository || typeof repository.listLayoutItems !== 'function') return [];
        const rows = await repository.listLayoutItems(houseId);
        return Array.isArray(rows) ? rows : [];
    }

    return Object.freeze({
        DEFAULT_TIERS,
        DEFAULT_BOUNDS,
        ensureEntryHouse,
        createOrUpdateHouse,
        listMyHousesAndInvites,
        enterHouse,
        leaveHouse,
        getLayout,
        validateAndApplyLayoutOp,
        setGuestPermission,
        removeGuest,
        useFunctionalFurniture,
        setLocked,
        getRanking,
        getHubPayload,
    });
}

module.exports = {
    DEFAULT_TIERS,
    DEFAULT_BOUNDS,
    createHousingService,
};
