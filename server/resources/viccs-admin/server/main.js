// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Admin & Moderation Panel (Server-Authoritative)
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    ROLE_OPTIONS,
    normalizeRoleKey,
    evaluateRoleChangePermission,
    buildAdminSpellCatalog,
    resolveStaffAccess,
    resolveServerMaxPlayers,
    validateGiveItemRequest,
    filterRadialActionsForAccess,
    buildCoordinatesPayload,
    buildWallLineTargets,
    formatAdminPlayerRow,
    buildInventoryInspectionView,
    planAdminTeleport,
    parseCoordinatesInput,
    planWaypointTeleport,
    listTeleportDestinations,
    resolveTeleportPreset,
    planWorldTeleportAction,
    describeMapTravelFailure,
    describeFastTravelFailure,
    mergeTeleportPresetsWithLocations,
    normalizeBuilderPin,
    verifyBuilderPasscode,
    buildBuilderAccessRequestRecord,
    validateGringottsOperation,
    formatGringottsCharacterRow,
} = require('./service');
const { createBuilderGateStore } = require('./builder-gate');
const { createBlipsStore, BLIP_ICONS } = require('./blips-store');
const { registerCommands } = require('./commands');

const RESOURCE_NAME = 'viccs-admin';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const Core = Imports.get('hmp-core');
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
try {
    const centralLocs = ViccsCore.locations?.load?.({}) || {};
    config = {
        ...config,
        teleportCatalog: mergeTeleportPresetsWithLocations(config.teleportCatalog || [], centralLocs),
    };
} catch (error) {
    logger.warn(`Erro ao aplicar coordenadas centrais em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}

const panelLimiter = Hmp.rateLimit.create({ limit: 12, windowMs: 1000 });
const actionLimiter = Hmp.rateLimit.create({ limit: 15, windowMs: 1000 });
const coordsLimiter = Hmp.rateLimit.create({ limit: 10, windowMs: 1000 });
const builderPinLimiter = Hmp.rateLimit.create({ limit: Number(config.builderAccess?.maxAttemptsPerMinute) || 8, windowMs: 60000 });
if (Array.isArray(config.builderAccess?.passcodes) && config.builderAccess.passcodes.length > 0) {
    logger.warn(`[${RESOURCE_NAME}] builderAccess.passcodes em texto plano detectado; prefira builderAccess.passcodeHashes (scrypt) ou VICCS_BUILDER_PASSCODES.`);
}
const builderGate = createBuilderGateStore({ mysql: getOptApi('hmp-mysql'), logger });

const activeGod = new Set();
const activeNoClip = new Set();
const activeWallLines = new Set();
const activeDirectorCam = new Set();
const directorCamSettings = new Map();
const openPanels = new Map();
const pendingTeleports = new Map();
const pendingMapTravels = new Map();
const pendingFastTravels = new Map();
const clientTelemetry = new Map();

const DEFAULT_DIRECTOR_SETTINGS = Object.freeze({
    fov: 65,
    speed: 2200,
    smoothing: 45,
    hideHud: false,
    invisible: true,
    lockTarget: false,
    targetId: null,
    presetId: null,
});

let ready = false;
let wallTimer = null;
let directorTargetTimer = null;
let pvpUnregister = null;
let bookUnregister = null;

function getOptApi(name) {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi(name) : ViccsCore.safeImport(name);
}

const blipsStore = createBlipsStore({
    getMysql: () => getOptApi('hmp-mysql'),
    getBlipsApi: () => getOptApi('hmp-blips'),
    eventsRef: Events,
    listOnlinePlayers,
    isStaffPlayer: async (player) => Boolean((await getAccess(player))?.allowed),
    logger,
});

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

function resolveOnlinePlayer(playerOrId) {
    if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) {
        return playerOrId;
    }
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

function listOnlinePlayers() {
    if (typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') return [];
    const list = PlayerManager.getAll();
    return Array.isArray(list) ? list.filter((p) => p && p.connected !== false) : [];
}

function safeLocation(player) {
    try {
        return typeof player?.location === 'function' ? player.location() : null;
    } catch (_) {
        return null;
    }
}

function safePosition(player) {
    try {
        if (!player?.position) return null;
        const x = Number(player.position.x);
        const y = Number(player.position.y);
        const z = Number(player.position.z);
        return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
    } catch (_) {
        return null;
    }
}

function withDirectorCapability(access) {
    if (!access || !access.allowed) return access;
    const caps = Array.isArray(access.capabilities) ? [...access.capabilities] : [];
    const hasStaffChain = Boolean(
        access.isBootstrapped
        || access.roleKey === 'super_admin'
        || access.roleKey === 'admin'
        || caps.includes('admin.director_cam')
        || caps.includes('admin.noclip'),
    );
    if (hasStaffChain && !caps.includes('admin.director_cam')) {
        caps.push('admin.director_cam');
    }
    return {
        ...access,
        capabilities: caps,
    };
}

function normalizeDirectorSettings(raw = {}, prev = DEFAULT_DIRECTOR_SETTINGS) {
    const numInRange = (val, min, max, fallback) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.round(Math.max(min, Math.min(max, n)));
    };
    const base = { ...DEFAULT_DIRECTOR_SETTINGS, ...(prev || {}) };
    const targetRaw = raw.targetId !== undefined ? Number(raw.targetId) : Number(base.targetId);
    return {
        fov: numInRange(raw.fov ?? base.fov, 30, 120, DEFAULT_DIRECTOR_SETTINGS.fov),
        speed: numInRange(raw.speed ?? base.speed, 250, 10000, DEFAULT_DIRECTOR_SETTINGS.speed),
        smoothing: numInRange(raw.smoothing ?? base.smoothing, 0, 100, DEFAULT_DIRECTOR_SETTINGS.smoothing),
        hideHud: raw.hideHud !== undefined ? Boolean(raw.hideHud) : Boolean(base.hideHud),
        invisible: raw.invisible !== undefined ? Boolean(raw.invisible) : Boolean(base.invisible),
        lockTarget: raw.lockTarget !== undefined ? Boolean(raw.lockTarget) : Boolean(base.lockTarget),
        targetId: Number.isSafeInteger(targetRaw) && targetRaw > 0 ? targetRaw : null,
        presetId: raw.presetId !== undefined ? (raw.presetId ? String(raw.presetId).slice(0, 32) : null) : base.presetId,
    };
}

function buildAdminStates(playerId) {
    return {
        godMode: activeGod.has(playerId),
        noclip: activeNoClip.has(playerId),
        wallLines: activeWallLines.has(playerId),
        directorCam: activeDirectorCam.has(playerId),
    };
}

async function getAccess(player, { syncRemote = false } = {}) {
    if (!player || config.featureToggles?.enabled === false) {
        return { allowed: false, roleKey: 'user', isBootstrapped: false, roleLabel: null, capabilities: [] };
    }
    const session = Core.sessions?.get ? Core.sessions.get(player) : null;
    if (!session) {
        return { allowed: false, roleKey: 'user', isBootstrapped: false, roleLabel: null, capabilities: [] };
    }

    if (syncRemote && ViccsCore?.roles?.syncPlayerRole) {
        await ViccsCore.roles.syncPlayerRole(player, { force: true }).catch(() => null);
    }

    let isHmpBootstrapped = false;
    if (config.access?.allowHmpAdminBootstrap !== false) {
        const hmpAdmin = getOptApi('hmp-admin');
        try {
            if (hmpAdmin?.permissions?.isBootstrapped) {
                isHmpBootstrapped = Boolean(hmpAdmin.permissions.isBootstrapped(player));
            }
        } catch (_) {}
    }

    let groups = [];
    try {
        groups = Core.groups?.effective ? await Core.groups.effective(player) : [];
    } catch (_) {
        groups = [];
    }

    let resolved = resolveStaffAccess({
        groups,
        principal: session.principal || null,
        roleRules: config.access?.roleRules || [],
        requireVerifiedIdentity: config.access?.requireVerifiedIdentity === true,
        isHmpBootstrapped,
    });

    if (!resolved.allowed && !syncRemote && ViccsCore?.roles?.syncPlayerRole) {
        const syncRes = await ViccsCore.roles.syncPlayerRole(player, { force: false }).catch(() => null);
        if (syncRes?.changed) {
            try {
                groups = Core.groups?.effective ? await Core.groups.effective(player) : [];
            } catch (_) {
                groups = [];
            }
            resolved = resolveStaffAccess({
                groups,
                principal: session.principal || null,
                roleRules: config.access?.roleRules || [],
                requireVerifiedIdentity: config.access?.requireVerifiedIdentity === true,
                isHmpBootstrapped,
            });
        }
    }

    return withDirectorCapability(resolved);
}

async function hasCapability(player, capability) {
    const access = await getAccess(player);
    return {
        access,
        ok: access.allowed && (!capability || access.capabilities.includes(capability)),
    };
}

async function recordAudit(actor, action, target = null, reason = '', after = null, extra = null) {
    try {
        if (!ViccsCore.audit?.record) return;
        const actorChar = Core.characters?.active ? Core.characters.active(actor) : null;
        const targetChar = target && Core.characters?.active ? Core.characters.active(target) : null;
        await ViccsCore.audit.record({
            resource: RESOURCE_NAME,
            action,
            actorCharacterId: actorChar?.id || null,
            actorName: actorChar?.name || actor?.nickname || `Staff #${actor?.id || '?'}`,
            targetCharacterId: extra?.targetCharacterId ?? targetChar?.id ?? null,
            reason: String(reason || action).slice(0, 220),
            before: extra?.before ?? null,
            after,
        });
    } catch (_) {}
}

function parseSubjectsInput(raw) {
    if (Array.isArray(raw)) {
        return raw.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8);
    }
    return String(raw || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
}

async function listSchoolDirectory(actor, query = '') {
    const perm = await hasCapability(actor, 'admin.school.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para gerenciar cargos escolares e profissões.' };
    }
    const classesApi = getOptApi('viccs-classes');
    if (!classesApi?.teachers || !classesApi?.professions) {
        return { ok: false, reason: 'Resource viccs-classes indisponível no momento.' };
    }

    const q = String(query || '').trim().toLowerCase();
    const byCharId = new Map();
    const onlineByCharId = new Map();
    for (const p of listOnlinePlayers()) {
        const ch = Core.characters?.active ? Core.characters.active(p) : null;
        if (!ch?.id) continue;
        const cid = Number(ch.id);
        const house = await resolveHouseSlug(p).catch(() => null);
        onlineByCharId.set(cid, { player: p, char: ch, house });
        byCharId.set(cid, {
            characterId: cid,
            name: String(ch.name || p.nickname || `Char #${cid}`),
            house: house || String(ch.house || 'unaffiliated').toLowerCase(),
            academicYear: Math.max(1, Math.min(7, Number(ch.academicYear || 1))),
            online: true,
            playerId: p.id,
        });
    }

    const mysql = getOptApi('hmp-mysql');
    if (mysql && typeof mysql.query === 'function') {
        try {
            const sql = q
                ? `SELECT c.id AS character_id, c.name AS character_name, hm.house_id AS house_id
                   FROM hmp_characters c
                   LEFT JOIN hmp_house_memberships hm ON hm.character_id = c.id
                   WHERE c.deleted_at IS NULL AND c.status = 'active' AND LOWER(c.name) LIKE ?
                   ORDER BY c.name ASC, c.id ASC
                   LIMIT 80`
                : `SELECT c.id AS character_id, c.name AS character_name, hm.house_id AS house_id
                   FROM hmp_characters c
                   LEFT JOIN hmp_house_memberships hm ON hm.character_id = c.id
                   WHERE c.deleted_at IS NULL AND c.status = 'active'
                   ORDER BY c.name ASC, c.id ASC
                   LIMIT 120`;
            const params = q ? [`%${q}%`] : [];
            const rows = await mysql.query(sql, params);
            for (const row of Array.isArray(rows) ? rows : []) {
                const cid = Number(row.character_id);
                if (!Number.isSafeInteger(cid) || cid <= 0) continue;
                if (byCharId.has(cid)) continue;
                const onlineInfo = onlineByCharId.get(cid);
                byCharId.set(cid, {
                    characterId: cid,
                    name: String(row.character_name || `Char #${cid}`),
                    house: onlineInfo?.house || String(row.house_id || 'unaffiliated').toLowerCase(),
                    academicYear: Math.max(1, Math.min(7, Number(onlineInfo?.char?.academicYear || 1))),
                    online: Boolean(onlineInfo),
                    playerId: onlineInfo?.player?.id ?? null,
                });
            }
        } catch (_) {}
    }

    const teachersRaw = typeof classesApi.teachers.listTeachers === 'function'
        ? await classesApi.teachers.listTeachers({ includeInactive: false }).catch(() => [])
        : [];
    const teacherByCharId = new Map();
    for (const t of Array.isArray(teachersRaw) ? teachersRaw : []) {
        const cid = Number(t.character_id || t.characterId || 0);
        if (!cid) continue;
        let subjects = [];
        if (Array.isArray(t.subjects)) subjects = t.subjects;
        else if (typeof t.subjects_json === 'string') {
            try { subjects = JSON.parse(t.subjects_json || '[]'); } catch (_) { subjects = []; }
        }
        teacherByCharId.set(cid, { active: true, subjects });
    }

    const catalog = typeof classesApi.professions.listCatalog === 'function'
        ? classesApi.professions.listCatalog()
        : [];

    const entries = [];
    for (const base of byCharId.values()) {
        if (q && !base.name.toLowerCase().includes(q) && !String(base.characterId).includes(q)) continue;
        const prof = await classesApi.professions.get(base.characterId).catch(() => null);
        const teacherInfo = teacherByCharId.get(base.characterId) || null;
        entries.push({
            ...base,
            houseLabel: ({
                gryffindor: 'Grifinória',
                hufflepuff: 'Lufa-Lufa',
                ravenclaw: 'Corvinal',
                slytherin: 'Sonserina',
            })[base.house] || 'Sem Casa',
            isTeacher: Boolean(teacherInfo?.active),
            teacherSubjects: teacherInfo?.subjects || [],
            profession: prof ? { id: prof.id, label: prof.label, category: prof.category || '' } : null,
        });
    }
    entries.sort((a, b) => (a.online === b.online ? a.name.localeCompare(b.name, 'pt-BR') : (a.online ? -1 : 1)));

    return { ok: true, catalog, entries };
}

async function setCharacterTeacherRole(actor, { characterId, active, subjects, displayName } = {}) {
    const perm = await hasCapability(actor, 'admin.school.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para alterar cargo de professor.' };
    }
    const classesApi = getOptApi('viccs-classes');
    if (!classesApi?.teachers?.assignTeacher) {
        return { ok: false, reason: 'Resource viccs-classes indisponível no momento.' };
    }
    const cid = Math.trunc(Number(characterId || 0));
    if (!cid) return { ok: false, reason: 'Personagem inválido.' };

    const isEnabling = Boolean(active);
    const cleanSubjects = parseSubjectsInput(subjects);
    const onlineTarget = listOnlinePlayers().find((p) => Number(Core.characters?.active?.(p)?.id || 0) === cid) || null;
    const resolvedName = String(
        displayName
        || (onlineTarget ? Core.characters?.active?.(onlineTarget)?.name : '')
        || `Personagem #${cid}`,
    ).slice(0, 96);

    const res = await classesApi.teachers.assignTeacher(actor, {
        characterId: cid,
        displayName: resolvedName,
        subjects: cleanSubjects,
        active: isEnabling,
    });
    if (!res?.ok) {
        return { ok: false, reason: res?.message || 'Falha ao atualizar cargo de professor.' };
    }

    await recordAudit(
        actor,
        isEnabling ? 'admin.school.teacher.set' : 'admin.school.teacher.remove',
        onlineTarget,
        `Painel F4 — Professor ${isEnabling ? 'atribuído' : 'removido'} (${resolvedName} #${cid})`,
        res.after || { active: false },
        { targetCharacterId: cid, before: res.before || { active: false } },
    );

    if (onlineTarget && ViccsUi?.notify) {
        ViccsUi.notify(onlineTarget, {
            title: 'Corpo Docente',
            message: isEnabling
                ? 'Você recebeu o cargo de Professor(a). O Painel do Professor já está disponível no Hub (Esc).'
                : 'Seu cargo de Professor(a) foi removido.',
            tone: isEnabling ? 'success' : 'info',
        });
    }

    return {
        ok: true,
        message: isEnabling
            ? `${resolvedName} agora é Professor(a)${cleanSubjects.length ? ` (${cleanSubjects.join(', ')})` : ''}. Hub atualizado ao vivo.`
            : `Cargo de Professor(a) removido de ${resolvedName}. Hub atualizado ao vivo.`,
    };
}

async function setCharacterProfession(actor, { characterId, professionId, reason = '' } = {}) {
    const perm = await hasCapability(actor, 'admin.school.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para alterar profissão.' };
    }
    const classesApi = getOptApi('viccs-classes');
    if (!classesApi?.professions) {
        return { ok: false, reason: 'Resource viccs-classes indisponível no momento.' };
    }
    const cid = Math.trunc(Number(characterId || 0));
    if (!cid) return { ok: false, reason: 'Personagem inválido.' };

    const cleanProfId = String(professionId || '').trim().toLowerCase();
    const onlineTarget = listOnlinePlayers().find((p) => Number(Core.characters?.active?.(p)?.id || 0) === cid) || null;
    const res = cleanProfId
        ? await classesApi.professions.set(actor, { characterId: cid, professionId: cleanProfId, reason })
        : await classesApi.professions.clear(actor, { characterId: cid });
    if (!res?.ok) {
        return { ok: false, reason: res?.message || 'Falha ao atualizar profissão.' };
    }

    await recordAudit(
        actor,
        cleanProfId ? 'admin.school.profession.set' : 'admin.school.profession.clear',
        onlineTarget,
        `Painel F4 — Profissão ${res.after ? `-> ${res.after.label}` : 'removida'} (Char #${cid})`,
        res.after || null,
        { targetCharacterId: cid, before: res.before || null },
    );

    if (onlineTarget && ViccsUi?.notify) {
        ViccsUi.notify(onlineTarget, {
            title: 'Registro Profissional',
            message: res.after
                ? `Sua profissão foi atualizada para: ${res.after.label}.`
                : 'Sua profissão foi removida do registro.',
            tone: 'info',
        });
    }

    return {
        ok: true,
        message: res.after
            ? `Profissão atualizada para ${res.after.label}. Refletida no Livro do Aluno e Hub.`
            : 'Profissão removida do personagem.',
    };
}

async function resolveHouseSlug(player) {
    const houses = getOptApi('hmp-houses');
    if (!houses?.membership?.get) return null;
    try {
        const membership = await houses.membership.get(player);
        return membership?.house ? String(membership.house).toLowerCase() : null;
    } catch (_) {
        return null;
    }
}

function isPlayerDead(player) {
    try {
        return typeof player?.isDead === 'function' && player.isDead() === true;
    } catch (_) {
        return false;
    }
}

async function buildPlayersList(actor) {
    const online = listOnlinePlayers();
    const rows = await Promise.all(online.map(async (p) => {
        const session = Core.sessions?.get ? Core.sessions.get(p) : null;
        const char = Core.characters?.active ? Core.characters.active(p) : null;
        const loc = safeLocation(p);
        const house = char ? await resolveHouseSlug(p) : null;
        let roleInfo = { roleKey: char ? 'student' : 'user', roleLabel: char ? 'Estudante' : 'Usuário', discordId: null };
        if (ViccsCore?.roles?.getPlayerRoleInfo) {
            roleInfo = await ViccsCore.roles.getPlayerRoleInfo(p).catch(() => roleInfo);
        }
        if (roleInfo.roleKey === 'user' && char) {
            roleInfo.roleKey = 'student';
            roleInfo.roleLabel = 'Estudante';
        }

        return formatAdminPlayerRow({
            playerId: p.id,
            nickname: p.nickname,
            ping: p.ping,
            accountId: session?.account?.id || null,
            discordId: roleInfo.discordId || null,
            roleKey: roleInfo.roleKey,
            roleLabel: roleInfo.roleLabel,
            character: char ? { id: char.id, name: char.name } : null,
            house,
            virtualWorld: p.virtualWorld || 0,
            areaId: loc?.areaId || null,
            position: safePosition(p),
            dead: isPlayerDead(p),
            godActive: activeGod.has(p.id),
            noclipActive: activeNoClip.has(p.id),
            wallLinesActive: activeWallLines.has(p.id),
            isSelf: Number(p.id) === Number(actor?.id),
        });
    }));

    rows.sort((a, b) => (a.isSelf === b.isSelf ? a.playerId - b.playerId : (a.isSelf ? -1 : 1)));
    return rows;
}

function buildCoordsSnapshot(player) {
    const loc = safeLocation(player);
    const pos = safePosition(player);
    const tele = clientTelemetry.get(player.id) || {};
    return buildCoordinatesPayload({
        position: tele.playerPos || pos,
        rotation: tele.playerRot || null,
        location: loc,
        virtualWorld: player?.virtualWorld || 0,
        camera: tele.camera || null,
        traceHit: tele.traceHit || null,
    });
}

function readRealItemCatalogSafe() {
    const inventoryApi = getOptApi('hmp-inventory');
    if (!inventoryApi?.items?.list || typeof inventoryApi.items.list !== 'function') {
        return { available: false, items: [] };
    }
    try {
        const rawList = inventoryApi.items.list();
        if (!Array.isArray(rawList)) {
            return { available: false, items: [] };
        }
        const seen = new Set();
        const items = [];
        for (const def of rawList) {
            const id = String(def?.name || '').trim();
            if (!id) continue;
            const lower = id.toLowerCase();
            if (seen.has(lower)) continue;
            seen.add(lower);
            items.push({
                id,
                name: id,
                label: String(def?.label || id),
                description: String(def?.description || ''),
                category: String(def?.category || 'Geral'),
                kind: String(def?.kind || 'item'),
                maxStack: Math.max(1, Math.min(999, Math.trunc(Number(def?.maxStack ?? def?.stack) || 1))),
                native: Boolean(def?.native || def?.nativeId),
                nativeId: def?.nativeId ? String(def.nativeId) : null,
                holder: def?.holder ? String(def.holder) : null,
                icon: def?.icon ? String(def.icon) : '',
            });
        }
        items.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
        return { available: true, items };
    } catch (_) {
        return { available: false, items: [] };
    }
}

function buildPermissionPayload(access, itemCatalogOverride = null) {
    const allowed = Boolean(access?.allowed);
    const caps = allowed && Array.isArray(access?.capabilities) ? [...access.capabilities] : [];
    const payload = {
        allowed,
        roleKey: access?.roleKey || 'user',
        roleLabel: access?.roleLabel || null,
        capabilities: caps,
        shortcut: {
            enabled: config.featureToggles?.enableShortcut !== false,
            key: config.shortcut?.key || 'f4',
            priority: Number(config.shortcut?.priority) || 45,
        },
        radialShortcut: {
            enabled: config.featureToggles?.enableShortcut !== false,
            key: config.shortcut?.radialKey || 'f6',
            mode: config.shortcut?.radialMode || 'toggle',
        },
        radialActions: filterRadialActionsForAccess(access),
        coordsRefreshMs: Number(config.coords?.refreshIntervalMs) || 250,
        raycastRangeCm: Number(config.coords?.raycastRangeCm) || 15000,
    };
    if (allowed && caps.includes('admin.items.give')) {
        if (Array.isArray(itemCatalogOverride)) {
            payload.itemCatalog = itemCatalogOverride;
        } else {
            payload.itemCatalog = readRealItemCatalogSafe().items;
        }
    }
    return payload;
}

function emitStaffState(player, access) {
    if (!player || player.connected === false) return;
    player.emit('viccs:admin:permissions', JSON.stringify(buildPermissionPayload(access)));
}

function applyGodToPlayer(player, enabled) {
    if (!player) return;
    try {
        if (config.godMode?.restoreHealthRecovery !== false && typeof player.setHealthRecovery === 'function') {
            player.setHealthRecovery(true);
        }
        if (enabled && typeof player.isDead === 'function' && player.isDead() && typeof player.revive === 'function') {
            player.revive();
        }
        if (typeof player.setInvulnerable === 'function') {
            player.setInvulnerable(enabled);
        }
    } catch (_) {}
    player.emit('viccs:admin:god', JSON.stringify({
        enabled,
        maintainMs: Number(config.godMode?.clientMaintainMs) || 250,
    }));
}

async function setGodMode(player, enabled, reason = 'Painel Admin') {
    if (config.featureToggles?.allowGodMode === false) {
        return { ok: false, reason: 'God Powers está desabilitado na configuração.' };
    }
    const perm = await hasCapability(player, 'admin.god');
    if (!perm.ok) return { ok: false, reason: 'Sem permissão para God Powers.' };

    const next = Boolean(enabled);
    if (next) activeGod.add(player.id);
    else activeGod.delete(player.id);

    applyGodToPlayer(player, next);
    await recordAudit(player, `admin.god.${next ? 'enable' : 'disable'}`, player, reason, { enabled: next });
    Events.emit('viccs:admin:godChanged', { playerId: player.id, enabled: next });
    ViccsUi.audioCue?.(player, next ? 'uiConfirm' : 'uiClick', 1.5);
    return { ok: true, enabled: next };
}

function applyNoClipToPlayer(player, enabled, overrides = {}) {
    if (!player) return;
    const noclipCfg = config.noclip || {};
    const speed = Math.max(100, Math.min(50000, Number(overrides.speed ?? noclipCfg.speed) || 4500));
    const hideFromPlayers = overrides.hideFromPlayers !== undefined
        ? Boolean(overrides.hideFromPlayers)
        : noclipCfg.hideFromPlayers !== false;
    const hideLocal = overrides.hideLocal !== undefined
        ? Boolean(overrides.hideLocal)
        : noclipCfg.hideLocal !== false;

    if (ViccsCore?.noclip?.enter && ViccsCore?.noclip?.exit) {
        try {
            if (enabled) {
                ViccsCore.noclip.enter(player, RESOURCE_NAME, { hideFromPlayers, hideLocal });
            } else {
                ViccsCore.noclip.exit(player, RESOURCE_NAME, {
                    immediate: Boolean(overrides.immediate),
                    keepInvulnerable: activeGod.has(player.id),
                });
            }
        } catch (_) {}
    } else {
        try {
            if (enabled && hideFromPlayers && typeof player.setVisible === 'function') {
                player.setVisible(false);
            } else if (!enabled && typeof player.setVisible === 'function') {
                try { player.setVisible(null); } catch (_) { player.setVisible(true); }
            }
        } catch (_) {}
    }

    player.emit('viccs:admin:noclip', JSON.stringify({
        enabled,
        speed,
        boost: Number(noclipCfg.boost) || 3,
        slow: Number(noclipCfg.slow) || 0.25,
        tickMs: Number(noclipCfg.tickMs) || 11,
        hideLocal,
        movement: noclipCfg.movement || {},
    }));
}

async function setNoClip(player, enabled, options = {}) {
    if (config.featureToggles?.allowNoClip === false) {
        return { ok: false, reason: 'NoClip está desabilitado na configuração.' };
    }
    const perm = await hasCapability(player, 'admin.noclip');
    if (!perm.ok) return { ok: false, reason: 'Sem permissão para NoClip.' };

    const next = Boolean(enabled);
    if (next && activeDirectorCam.has(player.id)) {
        await setDirectorCam(player, false, { reason: 'Alternado para NoClip' });
    }
    if (next) activeNoClip.add(player.id);
    else activeNoClip.delete(player.id);

    applyNoClipToPlayer(player, next, options);
    await recordAudit(player, `admin.noclip.${next ? 'enable' : 'disable'}`, player, options.reason || 'Painel Admin', { enabled: next });
    Events.emit('viccs:admin:noclipChanged', { playerId: player.id, enabled: next });
    ViccsUi.audioCue?.(player, next ? 'uiConfirm' : 'uiClick', 1.5);
    return { ok: true, enabled: next };
}

function ensureDirectorTargetTicker() {
    let needsTicker = false;
    for (const id of activeDirectorCam) {
        const s = directorCamSettings.get(id);
        if (s && s.lockTarget && s.targetId) {
            needsTicker = true;
            break;
        }
    }
    if (!needsTicker) {
        if (directorTargetTimer) {
            clearInterval(directorTargetTimer);
            directorTargetTimer = null;
        }
        return;
    }
    if (directorTargetTimer) return;
    directorTargetTimer = setInterval(() => {
        let stillNeeded = false;
        for (const staffId of [...activeDirectorCam]) {
            const staff = resolveOnlinePlayer(staffId);
            if (!staff || staff.connected === false) {
                activeDirectorCam.delete(staffId);
                directorCamSettings.delete(staffId);
                continue;
            }
            const s = directorCamSettings.get(staffId);
            if (!s || !s.lockTarget || !s.targetId) continue;
            stillNeeded = true;
            const target = resolveOnlinePlayer(s.targetId);
            const pos = target ? safePosition(target) : null;
            staff.emit('viccs:admin:director:target', JSON.stringify(pos || null));
        }
        if (!stillNeeded) {
            clearInterval(directorTargetTimer);
            directorTargetTimer = null;
        }
    }, 60);
}

function applyDirectorCamToPlayer(player, enabled, settings) {
    if (!player) return;
    const hideFromPlayers = Boolean(enabled && settings?.invisible);
    if (!activeNoClip.has(player.id)) {
        if (ViccsCore?.noclip?.enter && ViccsCore?.noclip?.exit) {
            try {
                if (hideFromPlayers) {
                    ViccsCore.noclip.enter(player, `${RESOURCE_NAME}:director`, {
                        hideFromPlayers: true,
                        hideLocal: true,
                    });
                } else {
                    ViccsCore.noclip.exit(player, `${RESOURCE_NAME}:director`, {
                        immediate: true,
                        keepInvulnerable: activeGod.has(player.id),
                    });
                }
            } catch (_) {}
        } else {
            try {
                if (hideFromPlayers && typeof player.setVisible === 'function') {
                    player.setVisible(false);
                } else if (!hideFromPlayers && typeof player.setVisible === 'function') {
                    try { player.setVisible(null); } catch (_) { player.setVisible(true); }
                }
            } catch (_) {}
        }
    }

    player.emit('viccs:admin:director', JSON.stringify({
        enabled: Boolean(enabled),
        ...settings,
    }));
}

async function setDirectorCam(player, enabled, rawSettings = {}, options = {}) {
    const perm = await hasCapability(player, 'admin.director_cam');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para utilizar a Director Cam.' };
    }

    const next = Boolean(enabled);
    const merged = normalizeDirectorSettings(rawSettings, directorCamSettings.get(player.id));
    directorCamSettings.set(player.id, merged);

    if (next && activeNoClip.has(player.id)) {
        await setNoClip(player, false, { immediate: true, reason: 'Alternado para Director Cam' });
    }

    if (next) activeDirectorCam.add(player.id);
    else activeDirectorCam.delete(player.id);

    applyDirectorCamToPlayer(player, next, merged);
    ensureDirectorTargetTicker();

    await recordAudit(
        player,
        `admin.director_cam.${next ? 'enable' : 'disable'}`,
        player,
        options.reason || 'Painel Admin (Director Cam)',
        {
            enabled: next,
            fov: merged.fov,
            speed: merged.speed,
            smoothing: merged.smoothing,
            hideHud: merged.hideHud,
            invisible: merged.invisible,
            lockTarget: merged.lockTarget,
            targetId: merged.targetId,
            presetId: merged.presetId,
        },
    );
    Events.emit('viccs:admin:directorChanged', { playerId: player.id, enabled: next });
    ViccsUi.audioCue?.(player, next ? 'uiConfirm' : 'uiClick', 1.5);
    return { ok: true, enabled: next, settings: merged };
}

async function updateDirectorCam(player, rawSettings = {}) {
    const perm = await hasCapability(player, 'admin.director_cam');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para configurar a Director Cam.' };
    }
    const merged = normalizeDirectorSettings(rawSettings, directorCamSettings.get(player.id));
    directorCamSettings.set(player.id, merged);

    if (activeDirectorCam.has(player.id)) {
        if (!activeNoClip.has(player.id)) {
            if (ViccsCore?.noclip?.enter && ViccsCore?.noclip?.exit) {
                try {
                    if (merged.invisible) {
                        ViccsCore.noclip.enter(player, `${RESOURCE_NAME}:director`, {
                            hideFromPlayers: true,
                            hideLocal: true,
                        });
                    } else {
                        ViccsCore.noclip.exit(player, `${RESOURCE_NAME}:director`, {
                            immediate: true,
                            keepInvulnerable: activeGod.has(player.id),
                        });
                    }
                } catch (_) {}
            } else if (typeof player.setVisible === 'function') {
                try {
                    if (merged.invisible) player.setVisible(false);
                    else {
                        try { player.setVisible(null); } catch (_) { player.setVisible(true); }
                    }
                } catch (_) {}
            }
        }
        player.emit('viccs:admin:director:update', JSON.stringify(merged));
    }
    ensureDirectorTargetTicker();
    return { ok: true, settings: merged };
}

function ensureWallLinesTicker() {
    if (activeWallLines.size === 0) {
        if (wallTimer) {
            clearInterval(wallTimer);
            wallTimer = null;
        }
        return;
    }
    if (wallTimer) return;

    const intervalMs = Math.max(60, Math.min(500, Number(config.wallLines?.syncIntervalMs) || 100));
    wallTimer = setInterval(() => {
        if (activeWallLines.size === 0) {
            ensureWallLinesTicker();
            return;
        }

        const online = listOnlinePlayers();
        const snapshots = online.map((p) => {
            const char = Core.characters?.active ? Core.characters.active(p) : null;
            const loc = safeLocation(p);
            const pos = safePosition(p);
            return {
                player: p,
                playerId: p.id,
                characterId: char?.id || null,
                nickname: p.nickname || `Jogador ${p.id}`,
                characterName: char?.name || p.nickname || `Bruxo #${p.id}`,
                house: p._viccsHouseCache || null,
                areaId: loc?.areaId || null,
                virtualWorld: p.virtualWorld || 0,
                position: pos,
            };
        });

        for (const staffId of [...activeWallLines]) {
            const staff = resolveOnlinePlayer(staffId);
            if (!staff || staff.connected === false) {
                activeWallLines.delete(staffId);
                continue;
            }
            const staffLoc = safeLocation(staff);
            const staffPos = safePosition(staff);
            const targets = buildWallLineTargets({
                actorId: staff.id,
                actorPos: staffPos,
                actorAreaId: staffLoc?.areaId || null,
                actorVirtualWorld: staff.virtualWorld || 0,
                players: snapshots,
                maxRangeCm: Number(config.wallLines?.maxRangeCm) || 25000,
                maxTargets: Number(config.wallLines?.maxTargets) || 48,
            });
            staff.emit('viccs:admin:wall:data', JSON.stringify({ targets }));
        }

        if (activeWallLines.size === 0) ensureWallLinesTicker();
    }, intervalMs);
}

async function setWallLines(player, enabled, options = {}) {
    if (config.featureToggles?.allowWallLines === false) {
        return { ok: false, reason: 'Wall Lines está desabilitado na configuração.' };
    }
    const perm = await hasCapability(player, 'admin.walllines');
    if (!perm.ok) return { ok: false, reason: 'Sem permissão para Wall Lines.' };

    const next = Boolean(enabled);
    if (next) activeWallLines.add(player.id);
    else activeWallLines.delete(player.id);

    player.emit('viccs:admin:wall:state', JSON.stringify({
        enabled: next,
        fovDeg: Math.max(55, Math.min(130, Number(options.fovDeg ?? config.wallLines?.defaultFovDeg) || 90)),
        maxRangeCm: Number(options.maxRangeCm ?? config.wallLines?.maxRangeCm) || 25000,
        showLabels: options.showLabels !== undefined ? Boolean(options.showLabels) : config.wallLines?.showLabels !== false,
        showOffscreenIndicators: config.wallLines?.showOffscreenIndicators !== false,
    }));

    ensureWallLinesTicker();
    await recordAudit(player, `admin.walllines.${next ? 'enable' : 'disable'}`, player, 'Painel Admin', { enabled: next });
    ViccsUi.audioCue?.(player, next ? 'uiConfirm' : 'uiClick', 1.5);
    return { ok: true, enabled: next };
}

function executeStreamedTeleport(moverPlayer, destination, snapDistance = null, yaw = null) {
    return new Promise((resolve, reject) => {
        if (!moverPlayer || typeof moverPlayer.teleport !== 'function') {
            reject(new Error('O host atual não suporta player.teleport.'));
            return;
        }
        let requestId;
        try {
            const opts = {
                snapToGround: true,
                groundSnapDistance: Number(snapDistance ?? config.teleport?.groundSnapDistance) || 2000,
            };
            if (Number.isFinite(Number(yaw))) {
                opts.yaw = Number(yaw);
            }
            requestId = Number(moverPlayer.teleport(destination.x, destination.y, destination.z, opts));
        } catch (err) {
            reject(err);
            return;
        }

        if (!Number.isSafeInteger(requestId) || requestId < 1) {
            reject(new Error('O servidor recusou a solicitação de teleporte.'));
            return;
        }

        const key = `${moverPlayer.id}:${requestId}`;
        const timer = setTimeout(() => {
            pendingTeleports.delete(key);
            reject(new Error('Tempo limite excedido ao aguardar carregamento do destino.'));
        }, Math.max(3000, Number(config.teleport?.timeoutMs) || 15000));

        pendingTeleports.set(key, {
            playerId: moverPlayer.id,
            destination,
            resolve,
            reject,
            timer,
        });
    });
}

function executeMapTravel(moverPlayer, plan) {
    return new Promise((resolve, reject) => {
        if (!moverPlayer) {
            reject(new Error('Jogador destino inválido.'));
            return;
        }
        if (plan.mode === 'place' && typeof moverPlayer.travelToPlace !== 'function') {
            reject(new Error('O host atual não suporta player.travelToPlace.'));
            return;
        }
        if (plan.mode === 'map' && typeof moverPlayer.travelToMap !== 'function') {
            reject(new Error('O host atual não suporta player.travelToMap.'));
            return;
        }

        let requestId;
        try {
            if (plan.mode === 'place') {
                requestId = Number(moverPlayer.travelToPlace(plan.place));
            } else {
                const opts = plan.options && Object.keys(plan.options).length > 0 ? plan.options : undefined;
                requestId = Number(moverPlayer.travelToMap(plan.map, opts));
            }
        } catch (err) {
            reject(err);
            return;
        }

        if (!Number.isSafeInteger(requestId) || requestId < 1) {
            reject(new Error(`O servidor recusou a viagem de mapa para ${plan.preset?.name || 'destino'}.`));
            return;
        }

        const key = `${moverPlayer.id}:${requestId}`;
        const timer = setTimeout(() => {
            pendingMapTravels.delete(key);
            reject(new Error(describeMapTravelFailure(4, plan.preset)));
        }, Math.max(15000, Number(config.teleport?.mapTravelTimeoutMs) || 190000));

        pendingMapTravels.set(key, {
            playerId: moverPlayer.id,
            preset: plan.preset,
            resolve,
            reject,
            timer,
        });
    });
}

function executeFastTravel(moverPlayer, plan) {
    return new Promise((resolve, reject) => {
        if (!moverPlayer || typeof moverPlayer.fastTravel !== 'function') {
            reject(new Error('O host atual não suporta player.fastTravel.'));
            return;
        }
        let requestId;
        try {
            moverPlayer.setFastTravelUnlocked?.(plan.fastTravelId, true);
            requestId = Number(moverPlayer.fastTravel(plan.fastTravelId));
        } catch (err) {
            reject(err);
            return;
        }

        if (!Number.isSafeInteger(requestId) || requestId < 1) {
            reject(new Error('O servidor recusou a solicitação de viagem rápida.'));
            return;
        }

        const key = `${moverPlayer.id}:${requestId}`;
        const timer = setTimeout(() => {
            pendingFastTravels.delete(key);
            reject(new Error(describeFastTravelFailure(4)));
        }, Math.max(15000, Number(config.teleport?.mapTravelTimeoutMs) || 190000));

        pendingFastTravels.set(key, {
            playerId: moverPlayer.id,
            preset: plan.preset,
            resolve,
            reject,
            timer,
        });
    });
}

async function performTeleport(actor, targetId, mode) {
    if (config.featureToggles?.allowTeleport === false) {
        return { ok: false, reason: 'Teleporte administrativo está desabilitado.' };
    }
    const cap = mode === 'me' ? 'admin.teleport.me' : 'admin.teleport.to';
    const perm = await hasCapability(actor, cap);
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para realizar este teleporte.' };
    }

    const target = resolveOnlinePlayer(targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }

    const actorLoc = safeLocation(actor);
    const targetLoc = safeLocation(target);
    const plan = planAdminTeleport({
        mode,
        actor: {
            playerId: actor.id,
            virtualWorld: actor.virtualWorld || 0,
            areaId: actorLoc?.areaId || null,
            position: safePosition(actor),
        },
        target: {
            playerId: target.id,
            virtualWorld: target.virtualWorld || 0,
            areaId: targetLoc?.areaId || null,
            position: safePosition(target),
        },
        offset: {
            x: Number(config.teleport?.offsetX) ?? 100,
            y: Number(config.teleport?.offsetY) ?? 0,
            z: Number(config.teleport?.offsetZ) ?? 45,
        },
    });

    if (!plan.ok) return plan;

    const mover = mode === 'me' ? target : actor;
    try {
        await executeStreamedTeleport(mover, plan.destination);
        if (activeNoClip.has(mover.id)) {
            mover.emit('viccs:admin:noclip:syncPosition', JSON.stringify(plan.destination));
        }

        await recordAudit(
            actor,
            mode === 'me' ? 'admin.teleport.to_me' : 'admin.teleport.to',
            target,
            'Painel Admin',
            { destination: plan.destination },
        );

        const targetName = Core.characters?.active?.(target)?.name || target.nickname || `#${target.id}`;
        if (mode === 'me') {
            ViccsUi.notify?.(target, {
                title: 'Ministério / Equipe',
                description: 'Você foi teleportado até um membro da equipe administrativa.',
                tone: 'inform',
            });
            return { ok: true, message: `${targetName} (#${target.id}) foi trazido até você.` };
        }
        return { ok: true, message: `Teleportado até ${targetName} (#${target.id}).` };
    } catch (error) {
        return {
            ok: false,
            reason: error instanceof Error ? error.message : 'Falha ao executar o teleporte.',
        };
    }
}

function getPlayerWaypoint(player) {
    if (!player) return null;
    const blips = getOptApi('hmp-blips');
    try {
        const wp = blips?.waypoints?.get ? blips.waypoints.get(player) : null;
        if (wp) return wp;
    } catch (_) {}
    const teleWp = clientTelemetry.get(player.id)?.waypoint || null;
    if (!teleWp) return null;
    const loc = safeLocation(player);
    return { ...teleWp, areaId: teleWp.areaId || loc?.areaId || undefined };
}

async function teleportToCoords(actor, rawCoords, options = {}) {
    if (config.featureToggles?.allowTeleport === false) {
        return { ok: false, reason: 'Teleporte administrativo está desabilitado.' };
    }
    const perm = await hasCapability(actor, 'admin.teleport.coords');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para teleportar por coordenadas.' };
    }

    const parsed = parseCoordinatesInput(rawCoords, { inMeters: options.inMeters === true });
    if (!parsed.ok) return parsed;

    const targetId = options.targetId ? Number(options.targetId) : actor.id;
    const mover = resolveOnlinePlayer(targetId) || actor;

    try {
        await executeStreamedTeleport(mover, parsed.destination);
        if (activeNoClip.has(mover.id)) {
            mover.emit('viccs:admin:noclip:syncPosition', JSON.stringify(parsed.destination));
        }

        await recordAudit(actor, 'admin.teleport.coords', mover, 'Painel Admin (Coordenadas)', {
            destination: parsed.destination,
        });

        const posLabel = `${parsed.destination.x}, ${parsed.destination.y}, ${parsed.destination.z}`;
        if (Number(mover.id) !== Number(actor.id)) {
            const moverName = Core.characters?.active?.(mover)?.name || mover.nickname || `#${mover.id}`;
            ViccsUi.notify?.(mover, {
                title: 'Ministério / Equipe',
                description: 'Você foi teleportado para novas coordenadas pela equipe.',
                tone: 'inform',
            });
            return { ok: true, message: `${moverName} (#${mover.id}) teleportado para (${posLabel}).` };
        }
        return { ok: true, message: `Teleportado para (${posLabel}).` };
    } catch (error) {
        return {
            ok: false,
            reason: error instanceof Error ? error.message : 'Falha ao teleportar para as coordenadas.',
        };
    }
}

async function teleportToWaypoint(actor) {
    if (config.featureToggles?.allowTeleport === false) {
        return { ok: false, reason: 'Teleporte administrativo está desabilitado.' };
    }
    const perm = await hasCapability(actor, 'admin.teleport.waypoint');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para teleportar pela marcação do mapa.' };
    }

    const waypoint = getPlayerWaypoint(actor);
    const actorLoc = safeLocation(actor);
    const plan = planWaypointTeleport({
        actorAreaId: actorLoc?.areaId || null,
        waypoint,
    });
    if (!plan.ok) return plan;

    try {
        const snap = Number(config.teleport?.waypointSnapDistance) || 8000;
        await executeStreamedTeleport(actor, plan.destination, snap);
        if (activeNoClip.has(actor.id)) {
            actor.emit('viccs:admin:noclip:syncPosition', JSON.stringify(plan.destination));
        }

        await recordAudit(actor, 'admin.teleport.waypoint', actor, 'Painel Admin (Marcação no Mapa)', {
            destination: plan.destination,
            targetLabel: plan.targetLabel,
        });

        const destText = plan.targetLabel
            ? `${plan.targetLabel} (${plan.destination.x}, ${plan.destination.y}, ${plan.destination.z})`
            : `${plan.destination.x}, ${plan.destination.y}, ${plan.destination.z}`;
        return { ok: true, message: `Teleportado para marcação no mapa: ${destText}.` };
    } catch (error) {
        return {
            ok: false,
            reason: error instanceof Error ? error.message : 'Falha ao teleportar para a marcação do mapa.',
        };
    }
}

async function teleportToPreset(actor, presetIdOrQuery, options = {}) {
    if (config.featureToggles?.allowTeleport === false || config.featureToggles?.allowWorldTeleports === false) {
        return { ok: false, reason: 'Teleportes de locais e mapas estão desabilitados na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.teleport.maps');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para teleportar entre mapas e locais especiais.' };
    }

    const preset = resolveTeleportPreset(config.teleportCatalog || [], presetIdOrQuery);
    if (!preset) {
        return { ok: false, reason: `Local não encontrado no catálogo de teleportes ("${String(presetIdOrQuery || '')}").` };
    }

    const explicitTarget = options.targetId !== undefined && options.targetId !== null && String(options.targetId) !== '';
    const mover = explicitTarget ? resolveOnlinePlayer(Number(options.targetId)) : actor;
    if (!mover) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }

    const moverLoc = safeLocation(mover);
    const plan = planWorldTeleportAction({
        preset,
        targetAreaId: moverLoc?.areaId || null,
    });
    if (!plan.ok) return plan;

    if (plan.mode !== 'teleport') {
        const actorWasPanelOpen = openPanels.has(actor.id);
        const moverWasPanelOpen = openPanels.has(mover.id);
        if (actorWasPanelOpen) {
            closePanel(actor);
        }
        if (moverWasPanelOpen && Number(mover.id) !== Number(actor.id)) {
            closePanel(mover);
        }
        ViccsUi.notify?.(mover, {
            title: 'Viagem de Mapa',
            description: `Iniciando transição para ${preset.name}... aguarde o carregamento.`,
            tone: 'inform',
        });
    }

    try {
        let travelResult = null;
        if (plan.mode === 'teleport') {
            travelResult = await executeStreamedTeleport(mover, plan.destination, null, plan.yaw);
        } else if (plan.mode === 'fastTravel') {
            travelResult = await executeFastTravel(mover, plan);
        } else {
            travelResult = await executeMapTravel(mover, plan);
        }

        const arrivedPos = travelResult?.destination || plan.destination || preset.position || safePosition(mover);
        if (activeNoClip.has(mover.id) && arrivedPos) {
            mover.emit('viccs:admin:noclip:syncPosition', JSON.stringify(arrivedPos));
        }

        await recordAudit(actor, 'admin.teleport.map', mover, `Painel Admin (${preset.name})`, {
            presetId: preset.id,
            mode: plan.mode,
            map: plan.map || null,
            place: plan.place || null,
            fastTravelId: plan.fastTravelId || null,
            destination: arrivedPos || null,
        });

        ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
        const partialNote = travelResult?.partialSublevels ? ' (aviso: subnível complementar não carregou)' : '';
        if (Number(mover.id) !== Number(actor.id)) {
            const moverName = Core.characters?.active?.(mover)?.name || mover.nickname || `#${mover.id}`;
            ViccsUi.notify?.(mover, {
                title: 'Ministério / Equipe',
                description: `Você foi teleportado para ${preset.name}.`,
                tone: 'inform',
            });
            return { ok: true, message: `${moverName} (#${mover.id}) teleportado para ${preset.name}${partialNote}.`, preset };
        }
        return { ok: true, message: `Teleportado para ${preset.name}${partialNote}.`, preset };
    } catch (error) {
        const reason = error instanceof Error ? error.message : `Falha ao teleportar para ${preset.name}.`;
        const alreadyNotified = plan.mode !== 'teleport' && !openPanels.has(actor.id);
        if (alreadyNotified) {
            ViccsUi.notify?.(actor, {
                title: 'Teleporte de Mapa Falhou',
                description: reason,
                tone: 'error',
            });
        }
        return {
            ok: false,
            reason,
            alreadyNotified,
        };
    }
}

async function inspectPlayerInventory(actor, targetId) {
    if (config.featureToggles?.allowInventoryInspect === false) {
        return { ok: false, reason: 'Inspeção de inventário está desabilitada.' };
    }
    const perm = await hasCapability(actor, 'admin.inspect.inventory');
    if (!perm.ok) return { ok: false, reason: 'Sem permissão para inspecionar inventários.' };

    const target = resolveOnlinePlayer(targetId);
    if (!target) return { ok: false, reason: 'Jogador não está mais conectado.' };

    const char = Core.characters?.active ? Core.characters.active(target) : null;
    if (!char) {
        return { ok: false, reason: 'Este jogador ainda não selecionou um personagem ativo.' };
    }

    const inventoryApi = getOptApi('hmp-inventory');
    if (!inventoryApi) {
        return { ok: false, reason: 'O módulo hmp-inventory não está disponível no momento.' };
    }

    const bankingApi = getOptApi('hmp-banking');
    const viccsChars = getOptApi('viccs-characters');
    const house = await resolveHouseSlug(target);

    const [inventoryView, nativeRows, bankingAcc, wand] = await Promise.all([
        inventoryApi.inventory?.get ? inventoryApi.inventory.get(target).catch(() => null) : null,
        Promise.resolve(inventoryApi.native?.list ? inventoryApi.native.list(target) : []).catch(() => []),
        bankingApi?.accounts?.personal ? bankingApi.accounts.personal(target, 'galleons').catch(() => null) : null,
        viccsChars?.wands?.get ? viccsChars.wands.get(char.id).catch(() => null) : null,
    ]);

    const targetRow = formatAdminPlayerRow({
        playerId: target.id,
        nickname: target.nickname,
        ping: target.ping,
        accountId: Core.sessions?.get?.(target)?.account?.id || null,
        character: { id: char.id, name: char.name },
        house,
        virtualWorld: target.virtualWorld || 0,
        areaId: safeLocation(target)?.areaId || null,
        position: safePosition(target),
        godActive: activeGod.has(target.id),
        noclipActive: activeNoClip.has(target.id),
        wallLinesActive: activeWallLines.has(target.id),
        isSelf: Number(target.id) === Number(actor.id),
    });

    await recordAudit(actor, 'admin.inspect.inventory', target, 'Painel Admin', { characterId: char.id });

    return {
        ok: true,
        inspection: buildInventoryInspectionView({
            targetPlayer: targetRow,
            inventoryView,
            nativeRows,
            galleons: bankingAcc ? bankingAcc.balance : null,
            wand,
        }),
    };
}

async function listGringottsCharacters(actor) {
    const perm = await hasCapability(actor, 'admin.gringotts.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para gerenciar cofres de Gringottes.' };
    }

    const byCharId = new Map();
    const onlineByCharId = new Map();
    for (const p of listOnlinePlayers()) {
        const ch = Core.characters?.active ? Core.characters.active(p) : null;
        if (!ch?.id) continue;
        const house = await resolveHouseSlug(p).catch(() => null);
        onlineByCharId.set(Number(ch.id), { player: p, house, char: ch });
    }

    const mysql = getOptApi('hmp-mysql');
    const bankingApi = getOptApi('hmp-banking');

    if (mysql && typeof mysql.query === 'function') {
        try {
            const rows = await mysql.query(
                `SELECT
                    c.id AS character_id,
                    c.account_id AS account_id,
                    c.slot AS slot,
                    c.name AS character_name,
                    hm.house_id AS house_id,
                    ba.id AS bank_account_id,
                    ba.balance AS bank_balance,
                    ba.status AS bank_status
                 FROM hmp_characters c
                 LEFT JOIN hmp_house_memberships hm ON hm.character_id = c.id
                 LEFT JOIN hmp_bank_accounts ba
                    ON ba.character_id = c.id
                   AND ba.account_type = 'personal'
                   AND ba.currency_id = 'galleons'
                 WHERE c.deleted_at IS NULL
                   AND c.status = 'active'
                 ORDER BY c.name ASC, c.id ASC
                 LIMIT 300`,
                [],
            );
            for (const row of Array.isArray(rows) ? rows : []) {
                const cid = Number(row.character_id);
                if (!Number.isSafeInteger(cid) || cid <= 0) continue;
                const onlineInfo = onlineByCharId.get(cid);
                let liveBalance = row.bank_balance !== null && row.bank_balance !== undefined ? Number(row.bank_balance) : 0;
                let bankAccountId = row.bank_account_id !== null && row.bank_account_id !== undefined ? Number(row.bank_account_id) : null;
                let bankAccountNumber = null;
                let bankStatus = row.bank_status || 'active';

                if (onlineInfo && bankingApi?.accounts?.personal) {
                    try {
                        const acc = await bankingApi.accounts.personal(cid, 'galleons');
                        if (acc) {
                            liveBalance = Number(acc.balance ?? liveBalance);
                            bankAccountId = Number(acc.id ?? bankAccountId) || bankAccountId;
                            bankAccountNumber = acc.number || null;
                            bankStatus = acc.status || bankStatus;
                        }
                    } catch (_) { }
                }

                byCharId.set(cid, formatGringottsCharacterRow({
                    characterId: cid,
                    accountId: row.account_id,
                    slot: row.slot,
                    name: row.character_name,
                    house: onlineInfo?.house || row.house_id,
                    balance: liveBalance,
                    bankAccountId,
                    bankAccountNumber,
                    bankStatus,
                    online: Boolean(onlineInfo),
                    playerId: onlineInfo?.player?.id ?? null,
                }));
            }
        } catch (err) {
            logger?.warn?.(`[viccs-admin] Erro ao listar personagens de Gringottes no MySQL: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    for (const [cid, info] of onlineByCharId.entries()) {
        if (byCharId.has(cid)) continue;
        let bal = 0;
        let bankId = null;
        let bankNum = null;
        let bankStatus = 'active';
        if (bankingApi?.accounts?.personal) {
            try {
                const acc = await bankingApi.accounts.personal(cid, 'galleons');
                if (acc) {
                    bal = Number(acc.balance ?? 0);
                    bankId = Number(acc.id ?? 0) || null;
                    bankNum = acc.number || null;
                    bankStatus = acc.status || 'active';
                }
            } catch (_) { }
        }
        byCharId.set(cid, formatGringottsCharacterRow({
            characterId: cid,
            accountId: Core.sessions?.get?.(info.player)?.account?.id ?? null,
            slot: info.char?.slot ?? null,
            name: info.char?.name || info.player.nickname,
            house: info.house,
            balance: bal,
            bankAccountId: bankId,
            bankAccountNumber: bankNum,
            bankStatus,
            online: true,
            playerId: info.player.id,
        }));
    }

    const characters = [...byCharId.values()].sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
    });

    return { ok: true, characters };
}

async function resolveActiveGringottsTarget(characterId, actor = null) {
    const cid = Math.trunc(Number(characterId));
    if (!Number.isSafeInteger(cid) || cid <= 0) {
        return { ok: false, reason: 'Personagem inválido selecionado.' };
    }
    const mysql = getOptApi('hmp-mysql');
    const onlineMatch = listOnlinePlayers().find((p) => Number(Core.characters?.active?.(p)?.id) === cid) || null;
    let charName = onlineMatch ? (Core.characters?.active?.(onlineMatch)?.name || onlineMatch.nickname) : null;
    let house = onlineMatch ? await resolveHouseSlug(onlineMatch).catch(() => null) : null;
    let accountId = null;
    let slot = null;

    if (mysql && typeof mysql.query === 'function') {
        const rows = await mysql.query(
            `SELECT c.id, c.account_id, c.slot, c.name, c.status, c.deleted_at, hm.house_id
             FROM hmp_characters c
             LEFT JOIN hmp_house_memberships hm ON hm.character_id = c.id
             WHERE c.id = ?
             LIMIT 1`,
            [cid],
        );
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row) {
            return { ok: false, reason: 'Personagem não encontrado na base de dados.' };
        }
        if (row.deleted_at !== null || String(row.status || '').toLowerCase() !== 'active') {
            return { ok: false, reason: 'Este personagem foi deletado e não pode ter o cofre alterado.' };
        }
        charName = String(row.name || charName || `#${cid}`);
        accountId = row.account_id ?? null;
        slot = row.slot ?? null;
        house = house || row.house_id || null;
    } else if (!onlineMatch) {
        return { ok: false, reason: 'Banco de dados indisponível e personagem offline.' };
    }

    const bankingApi = getOptApi('hmp-banking');
    if (!bankingApi?.accounts?.personal) {
        return { ok: false, reason: 'Módulo hmp-banking indisponível no servidor.' };
    }
    const account = await bankingApi.accounts.personal(cid, 'galleons');
    if (!account) {
        return { ok: false, reason: 'Não foi possível localizar ou criar o cofre pessoal em Gringottes.' };
    }

    return {
        ok: true,
        bankingApi,
        account,
        onlinePlayer: onlineMatch,
        detail: formatGringottsCharacterRow({
            characterId: cid,
            accountId,
            slot,
            name: charName,
            house,
            balance: account.balance,
            bankAccountId: account.id,
            bankAccountNumber: account.number,
            bankStatus: account.status,
            online: Boolean(onlineMatch),
            playerId: onlineMatch?.id ?? null,
        }),
    };
}

async function performGringottsMutation(actor, { characterId, operation, amount, reason = '' } = {}) {
    if (config.featureToggles?.allowGringotts === false) {
        return { ok: false, reason: 'Gerenciamento de Gringottes desabilitado.' };
    }
    const perm = await hasCapability(actor, 'admin.gringotts.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para movimentar cofres em Gringottes.' };
    }

    const targetRes = await resolveActiveGringottsTarget(characterId, actor);
    if (!targetRes.ok) return targetRes;

    const { bankingApi, account, onlinePlayer, detail } = targetRes;
    const check = validateGringottsOperation({
        operation,
        amount,
        currentBalance: account.balance,
    });
    if (!check.ok) return check;

    const txFn = check.operation === 'debit' ? bankingApi.transactions?.debit : bankingApi.transactions?.credit;
    if (typeof txFn !== 'function') {
        return { ok: false, reason: 'API de transações de hmp-banking indisponível.' };
    }

    const memo = String(reason || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 140)
        || (check.operation === 'debit' ? 'Ajuste administrativo (retirada)' : 'Ajuste administrativo (depósito)');
    const reference = `viccs-admin:gringotts:${check.operation}:${detail.characterId}:${Date.now()}:${Math.floor(Math.random() * 1000)}`;

    await txFn(account, check.amount, {
        resource: RESOURCE_NAME,
        actor,
        reference,
        memo,
    });

    const refreshedAccount = await bankingApi.accounts.personal(detail.characterId, 'galleons');
    const updatedDetail = {
        ...detail,
        balance: Math.max(0, Math.floor(Number(refreshedAccount?.balance ?? (check.operation === 'debit' ? detail.balance - check.amount : detail.balance + check.amount)))),
        bankAccountId: Number(refreshedAccount?.id ?? detail.bankAccountId) || detail.bankAccountId,
        bankAccountNumber: refreshedAccount?.number || detail.bankAccountNumber,
    };

    await recordAudit(
        actor,
        check.operation === 'debit' ? 'admin.gringotts.debit' : 'admin.gringotts.credit',
        onlinePlayer || actor,
        `${memo} (${updatedDetail.name} #${updatedDetail.characterId})`,
        {
            characterId: updatedDetail.characterId,
            characterName: updatedDetail.name,
            amount: check.amount,
            beforeBalance: detail.balance,
            afterBalance: updatedDetail.balance,
        },
    );

    if (onlinePlayer && onlinePlayer.connected !== false) {
        ViccsUi.notify?.(onlinePlayer, {
            title: 'Gringottes · Ministério da Magia',
            description: check.operation === 'debit'
                ? `${check.amount} Galeões foram retirados do seu cofre (${memo}). Saldo atual: ${updatedDetail.balance} G.`
                : `Você recebeu ${check.amount} Galeões no seu cofre (${memo}). Saldo atual: ${updatedDetail.balance} G.`,
            tone: check.operation === 'debit' ? 'warning' : 'success',
        });
    }
    ViccsUi.audioCue?.(actor, check.operation === 'debit' ? 'uiClick' : 'uiConfirm', 1.5);

    const listRes = await listGringottsCharacters(actor);
    return {
        ok: true,
        detail: updatedDetail,
        characters: listRes.ok ? listRes.characters : [],
        message: check.operation === 'debit'
            ? `Retirados ${check.amount} Galeões do cofre de ${updatedDetail.name}. Saldo: ${updatedDetail.balance} G.`
            : `Creditados ${check.amount} Galeões para ${updatedDetail.name}. Saldo: ${updatedDetail.balance} G.`,
    };
}

function applyReviveAndNeeds(targetPlayer, actorPlayer = null) {
    if (!targetPlayer) return { revived: false, restored: false };
    let revived = false;
    try {
        if (typeof targetPlayer.isDead === 'function' && targetPlayer.isDead()) {
            if (typeof targetPlayer.revive === 'function') {
                revived = Boolean(targetPlayer.revive());
            }
        }
    } catch (_) {}
    try {
        if (typeof targetPlayer.endKneel === 'function') {
            targetPlayer.endKneel();
        }
    } catch (_) {}
    try {
        if (typeof targetPlayer.setHealthRecovery === 'function') {
            targetPlayer.setHealthRecovery(true);
        }
    } catch (_) {}
    try {
        targetPlayer.restoreVitals?.();
    } catch (_) {}

    const char = Core.characters?.active ? Core.characters.active(targetPlayer) : null;
    try {
        if (typeof ViccsCore?.downed?.clearDowned === 'function') {
            void Promise.resolve(ViccsCore.downed.clearDowned({
                player: targetPlayer,
                playerId: targetPlayer.id,
                characterId: char?.id || null,
                source: 'viccs-admin-revive',
                forceUiHide: true,
            })).catch(() => {});
        } else if (typeof ViccsCore?.downed?.reviveByHelper === 'function') {
            void Promise.resolve(ViccsCore.downed.reviveByHelper(targetPlayer, actorPlayer, 'admin', {
                playerId: targetPlayer.id,
                characterId: char?.id || null,
            })).catch(() => {});
        }
    } catch (_) {}
    targetPlayer.emit('viccs:admin:revive', JSON.stringify({ restoreNeeds: true }));
    Events.emit('viccs:needs:restoreAll', {
        playerId: targetPlayer.id,
        characterId: char?.id || null,
        source: RESOURCE_NAME,
    });
    Events.emit('viccs:admin:playerRevived', {
        playerId: targetPlayer.id,
        characterId: char?.id || null,
        actorPlayerId: actorPlayer?.id || null,
        revivedFromDeath: revived,
        restoreNeeds: true,
    });
    return { revived, restored: true };
}

async function revivePlayer(actor, targetId) {
    if (config.featureToggles?.allowRevive === false) {
        return { ok: false, reason: 'Função de reviver está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.revive');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para reviver jogadores.' };
    }
    const target = resolveOnlinePlayer(targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }

    const result = applyReviveAndNeeds(target, actor);
    const targetName = Core.characters?.active?.(target)?.name || target.nickname || `#${target.id}`;
    await recordAudit(actor, 'admin.revive.player', target, 'Painel Admin (Reviver + Necessidades)', {
        revivedFromDeath: result.revived,
    });

    if (Number(target.id) !== Number(actor.id)) {
        ViccsUi.notify?.(target, {
            title: 'Restauração Ministerial',
            description: 'Você foi revivido e todas as suas necessidades foram restauradas.',
            tone: 'success',
        });
    }
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return {
        ok: true,
        message: `${targetName} (#${target.id}) revivido e com todas as necessidades preenchidas.`,
    };
}

async function reviveAllPlayers(actor) {
    if (config.featureToggles?.allowRevive === false) {
        return { ok: false, reason: 'Função de reviver está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.revive.all');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para reviver todos os jogadores.' };
    }

    const online = listOnlinePlayers();
    let count = 0;
    let revivedCount = 0;

    for (const p of online) {
        const res = applyReviveAndNeeds(p, actor);
        count += 1;
        if (res.revived) revivedCount += 1;
        if (Number(p.id) !== Number(actor.id)) {
            ViccsUi.notify?.(p, {
                title: 'Restauração Geral',
                description: 'A equipe administrativa reviveu todos os bruxos e restaurou suas necessidades.',
                tone: 'success',
            });
        }
    }

    await recordAudit(actor, 'admin.revive.all', null, 'Painel Admin (Reviver Todos + Necessidades)', {
        totalAffected: count,
        revivedFromDeath: revivedCount,
    });
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return {
        ok: true,
        count,
        revivedCount,
        message: `${count} jogador(es) restaurado(s) com sucesso (${revivedCount} reanimado(s) da queda).`,
    };
}

function applyHealAndNeeds(targetPlayer, actorPlayer = null) {
    if (!targetPlayer) return { dead: false, healed: false };
    if (isPlayerDead(targetPlayer)) {
        return { dead: true, healed: false };
    }
    try {
        if (typeof targetPlayer.endKneel === 'function') {
            targetPlayer.endKneel();
        }
    } catch (_) {}
    try {
        if (typeof targetPlayer.setHealthRecovery === 'function') {
            targetPlayer.setHealthRecovery(true);
        }
    } catch (_) {}
    try {
        targetPlayer.restoreVitals?.();
    } catch (_) {}

    const char = Core.characters?.active ? Core.characters.active(targetPlayer) : null;
    try {
        if (typeof ViccsCore?.downed?.clearDowned === 'function') {
            void Promise.resolve(ViccsCore.downed.clearDowned({
                player: targetPlayer,
                playerId: targetPlayer.id,
                characterId: char?.id || null,
                source: 'viccs-admin-heal',
                forceUiHide: true,
            })).catch(() => {});
        } else if (typeof ViccsCore?.downed?.reviveByHelper === 'function') {
            void Promise.resolve(ViccsCore.downed.reviveByHelper(targetPlayer, actorPlayer, 'admin-heal', {
                playerId: targetPlayer.id,
                characterId: char?.id || null,
            })).catch(() => {});
        }
    } catch (_) {}
    targetPlayer.emit('viccs:admin:revive', JSON.stringify({ restoreNeeds: true, healOnly: true }));
    Events.emit('viccs:needs:restoreAll', {
        playerId: targetPlayer.id,
        characterId: char?.id || null,
        source: RESOURCE_NAME,
    });
    Events.emit('viccs:admin:playerHealed', {
        playerId: targetPlayer.id,
        characterId: char?.id || null,
        actorPlayerId: actorPlayer?.id || null,
        restoreNeeds: true,
    });
    return { dead: false, healed: true };
}

async function healPlayer(actor, targetId, reason = '') {
    if (config.featureToggles?.allowHeal === false) {
        return { ok: false, reason: 'Função de cura está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.heal');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para curar jogadores.' };
    }
    const target = resolveOnlinePlayer(targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }
    const targetName = Core.characters?.active?.(target)?.name || target.nickname || `#${target.id}`;
    if (isPlayerDead(target)) {
        return {
            ok: false,
            reason: `${targetName} (#${target.id}) está morto/abatido. Use a ação Reviver.`,
        };
    }

    applyHealAndNeeds(target, actor);
    const cleanReason = String(reason || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 180)
        || 'Painel Admin (Curar + Necessidades)';
    await recordAudit(actor, 'admin.heal.player', target, cleanReason, {
        targetPlayerId: target.id,
        restoredNeeds: true,
    });

    if (Number(target.id) !== Number(actor.id)) {
        ViccsUi.notify?.(target, {
            title: 'Cura Ministerial',
            description: 'Sua vida e suas necessidades foram restauradas pela equipe administrativa.',
            tone: 'success',
        });
    }
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return {
        ok: true,
        message: `${targetName} (#${target.id}) curado com vida, estamina, mana e necessidades restauradas.`,
    };
}

async function healAllPlayers(actor, reason = '') {
    if (config.featureToggles?.allowHeal === false) {
        return { ok: false, reason: 'Função de cura está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.heal.all');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para curar todos os jogadores.' };
    }

    const online = listOnlinePlayers();
    let count = 0;
    let skippedDead = 0;
    for (const p of online) {
        const res = applyHealAndNeeds(p, actor);
        if (res.dead) {
            skippedDead += 1;
            continue;
        }
        if (res.healed) {
            count += 1;
            if (Number(p.id) !== Number(actor.id)) {
                ViccsUi.notify?.(p, {
                    title: 'Cura Geral',
                    description: 'A equipe administrativa curou todos os bruxos vivos e restaurou suas necessidades.',
                    tone: 'success',
                });
            }
        }
    }

    const cleanReason = String(reason || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 180)
        || 'Painel Admin (Curar Todos)';
    await recordAudit(actor, 'admin.heal.all', null, cleanReason, {
        totalHealed: count,
        skippedDead,
    });
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    const deadNote = skippedDead > 0 ? ` (${skippedDead} morto(s) ignorado(s) — use Reviver)` : '';
    return {
        ok: true,
        count,
        skippedDead,
        message: `${count} jogador(es) vivo(s) curado(s) com sucesso${deadNote}.`,
    };
}

async function listAdminItemCatalog(actor) {
    if (config.featureToggles?.allowGiveItems === false) {
        return { ok: false, reason: 'Entrega de itens está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.items.give');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para consultar o catálogo de itens administrativos.' };
    }
    const catalog = readRealItemCatalogSafe();
    if (!catalog.available) {
        return {
            ok: true,
            available: false,
            items: [],
            message: 'Catálogo de hmp-inventory indisponível no momento.',
        };
    }
    return {
        ok: true,
        available: true,
        items: catalog.items,
    };
}

function deliverNativeGiveCallback(target, nativeId, quantity) {
    return new Promise((resolve, reject) => {
        if (!target?.inventory || typeof target.inventory.give !== 'function') {
            reject(new Error('API nativa player.inventory.give indisponível.'));
            return;
        }
        try {
            let settled = false;
            const ret = target.inventory.give(nativeId, quantity, {}, (err) => {
                if (settled) return;
                settled = true;
                if (err) reject(new Error(err.message || String(err)));
                else resolve(quantity);
            });
            if (ret && typeof ret.then === 'function') {
                ret.then((v) => {
                    if (settled) return;
                    settled = true;
                    resolve(Number(v) || quantity);
                }).catch((e) => {
                    if (settled) return;
                    settled = true;
                    reject(e);
                });
            } else if (target.inventory.give.length < 4 && !settled) {
                settled = true;
                resolve(quantity);
            }
        } catch (err) {
            reject(err);
        }
    });
}

async function giveItemToPlayer(actor, { targetId, itemId, quantity, reason } = {}) {
    if (config.featureToggles?.allowGiveItems === false) {
        return { ok: false, reason: 'Entrega de itens está desabilitada na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.items.give');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para entregar itens.' };
    }

    const inventoryApi = getOptApi('hmp-inventory');
    const catalog = readRealItemCatalogSafe();
    if (!inventoryApi || !catalog.available) {
        return { ok: false, reason: 'O módulo hmp-inventory não está disponível no momento.' };
    }

    const check = validateGiveItemRequest({
        targetId,
        itemId,
        quantity,
        reason,
        catalogIds: catalog.items.map((item) => item.id),
    });
    if (!check.ok) {
        return check;
    }

    const target = resolveOnlinePlayer(check.targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }
    const char = Core.characters?.active ? Core.characters.active(target) : null;
    if (Core.characters?.active && !char) {
        return { ok: false, reason: 'Este jogador ainda não selecionou um personagem ativo.' };
    }

    const canonicalItem = catalog.items.find((item) => item.id.toLowerCase() === check.itemId.toLowerCase());
    if (!canonicalItem) {
        return { ok: false, reason: `Item "${check.itemId}" não encontrado no catálogo real de hmp-inventory.` };
    }

    let deliveryMethod = '';
    try {
        if (typeof inventoryApi.inventory?.add === 'function') {
            const added = await inventoryApi.inventory.add(target, canonicalItem.id, check.quantity);
            if (typeof added === 'number' && added <= 0) {
                return { ok: false, reason: `Não foi possível adicionar "${canonicalItem.label}" ao inventário do jogador (cheio ou rejeitado).` };
            }
            deliveryMethod = 'hmp-inventory.inventory.add';
        } else if (canonicalItem.nativeId && typeof inventoryApi.native?.give === 'function') {
            const given = await inventoryApi.native.give(target, canonicalItem.nativeId, check.quantity);
            if (typeof given === 'number' && given <= 0) {
                return { ok: false, reason: `Não foi possível entregar o item nativo "${canonicalItem.label}".` };
            }
            deliveryMethod = 'hmp-inventory.native.give';
        } else if (typeof target.inventory?.add === 'function') {
            await target.inventory.add(canonicalItem.id, check.quantity);
            deliveryMethod = 'target.inventory.add';
        } else if (canonicalItem.nativeId && typeof target.inventory?.give === 'function') {
            await deliverNativeGiveCallback(target, canonicalItem.nativeId, check.quantity);
            deliveryMethod = 'target.inventory.give';
        } else {
            return { ok: false, reason: 'Nenhuma API de entrega de itens disponível em hmp-inventory.' };
        }
    } catch (err) {
        return {
            ok: false,
            reason: err instanceof Error ? err.message : 'Falha ao entregar o item ao jogador.',
        };
    }

    const targetName = char?.name || target.nickname || `#${target.id}`;
    await recordAudit(actor, 'admin.items.give', target, check.reason, {
        targetPlayerId: target.id,
        itemId: canonicalItem.id,
        itemLabel: canonicalItem.label,
        quantity: check.quantity,
        reason: check.reason,
        deliveryMethod,
    });

    if (Number(target.id) !== Number(actor.id)) {
        ViccsUi.notify?.(target, {
            title: 'Entrega Ministerial',
            description: `Você recebeu ${check.quantity}x ${canonicalItem.label} (${check.reason}).`,
            tone: 'success',
        });
    }
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return {
        ok: true,
        itemId: canonicalItem.id,
        itemLabel: canonicalItem.label,
        quantity: check.quantity,
        message: `Entregue ${check.quantity}x ${canonicalItem.label} para ${targetName} (#${target.id}).`,
    };
}

async function buildRadialPayload(player, accessOverride = null) {
    const access = accessOverride || await getAccess(player);
    const activeChar = Core.characters?.active ? Core.characters.active(player) : null;
    const selfCharacterId = Number(activeChar?.id || 0) || null;
    if (!access.allowed) {
        return {
            ...buildPermissionPayload(access),
            isBootstrapped: false,
            selfPlayerId: Number(player?.id || 0) || null,
            selfCharacterId,
            states: buildAdminStates(player.id),
            players: [],
            teleportCatalog: [],
            maxPlayers: resolveServerMaxPlayers(),
        };
    }
    const permPayload = buildPermissionPayload(access);
    const players = await buildPlayersList(player);
    const teleportCatalog = access.capabilities.includes('admin.teleport.maps') || access.capabilities.includes('*')
        ? (Array.isArray(config.teleportCatalog) ? config.teleportCatalog : [])
        : [];
    return {
        ...permPayload,
        isBootstrapped: Boolean(access.isBootstrapped),
        selfPlayerId: Number(player?.id || 0) || null,
        selfCharacterId,
        states: buildAdminStates(player.id),
        players,
        teleportCatalog,
        maxPlayers: resolveServerMaxPlayers(),
    };
}

async function resetPlayerCharacterCreation(actor, targetId) {
    if (config.featureToggles?.allowCharacterReset === false) {
        return { ok: false, reason: 'Reinício de criação está desabilitado na configuração.' };
    }
    const perm = await hasCapability(actor, 'admin.characters.resetCreation');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão administrativa para reiniciar criação de personagens.' };
    }

    const target = resolveOnlinePlayer(targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador alvo não encontrado online.' };
    }

    const viccsChars = getOptApi('viccs-characters');
    if (!viccsChars?.sync?.resetCreation) {
        return { ok: false, reason: 'Serviço viccs-characters.sync.resetCreation indisponível no momento.' };
    }

    if (Number(target.id) === Number(actor.id) && openPanels.has(target.id)) {
        closePanel(target);
    }

    const res = await viccsChars.sync.resetCreation(target, {
        actor,
        reason: 'Reinício de criação acionado pelo Painel Admin (F4)',
    });
    if (!res?.ok) {
        return { ok: false, reason: res?.reason || 'Não foi possível reiniciar a criação.' };
    }

    await recordAudit(actor, 'admin.characters.reset_creation', target, 'Painel Admin (F4) — Reiniciar Criação', {
        targetPlayerId: target.id,
        oldCharacterId: res.oldCharId || null,
        oldCharacterName: res.oldCharName || null,
        preservedLink: Boolean(res.preservedLink),
        applicationId: res.applicationId || null,
    });
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return res;
}

async function triggerOllivandersWandTest(actor, targetId, { skipMinigame = false } = {}) {
    const perm = await hasCapability(actor, 'admin.quests.testWand');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão administrativa para disparar o teste da varinha.' };
    }

    const resolvedTargetId = targetId == null || Number(targetId) <= 0 ? actor.id : Number(targetId);
    const target = resolveOnlinePlayer(resolvedTargetId);
    if (!target) {
        return { ok: false, reason: 'Jogador alvo não encontrado online.' };
    }

    const viccsQuests = getOptApi('viccs-quests');
    if (!viccsQuests?.quests?.triggerTestWandFlow) {
        return { ok: false, reason: 'Serviço viccs-quests.quests.triggerTestWandFlow indisponível no momento.' };
    }

    if (openPanels.has(actor.id) && Number(target.id) === Number(actor.id)) {
        closePanel(actor);
    }
    if (openPanels.has(target.id)) {
        closePanel(target);
    }

    const res = await viccsQuests.quests.triggerTestWandFlow(target, {
        skipMinigame: Boolean(skipMinigame),
    });
    if (!res?.ok) {
        return { ok: false, reason: res?.reason || 'Não foi possível iniciar a cerimônia do Olivaras.' };
    }

    await recordAudit(actor, 'admin.quests.test_wand', target, 'Painel Admin (F4) — Teste Cerimônia Olivaras', {
        targetPlayerId: target.id,
        skipMinigame: Boolean(skipMinigame),
    });
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);
    return {
        ok: true,
        alreadyNotified: Number(target.id) === Number(actor.id),
        message: `Cerimônia do Olivaras iniciada para ${target.name || `#${target.id}`}${skipMinigame ? ' (somente cutscene)' : ' (minigame + cutscene)'}.`,
    };
}

async function changeTargetPlayerRole(actor, targetId, nextRoleKey) {
    const perm = await hasCapability(actor, 'admin.roles.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para alterar cargos de jogadores.' };
    }
    if (!ViccsCore?.roles?.setPlayerRole) {
        return { ok: false, reason: 'Serviço viccs-core.roles indisponível no momento.' };
    }

    const target = resolveOnlinePlayer(targetId);
    if (!target) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }

    const isSelf = Number(target.id) === Number(actor.id);
    const currentTargetRole = await ViccsCore.roles.getPlayerRoleInfo(target).catch(() => ({ roleKey: 'user' }));
    const check = evaluateRoleChangePermission({
        actorRoleKey: perm.access?.roleKey || 'user',
        isBootstrapped: Boolean(perm.access?.isBootstrapped),
        targetRoleKey: currentTargetRole?.roleKey || 'user',
        nextRoleKey,
        isSelf,
    });
    if (!check.ok) {
        return check;
    }

    const actorName = Core.characters?.active?.(actor)?.name || actor.nickname || `Staff #${actor.id}`;
    const targetName = Core.characters?.active?.(target)?.name || target.nickname || `Jogador #${target.id}`;
    const res = await ViccsCore.roles.setPlayerRole({
        targetPlayer: target,
        targetDisplayName: targetName,
        roleKey: check.nextRoleKey,
        assignedBy: actorName,
    });
    if (!res?.ok) {
        return { ok: false, reason: res?.reason || 'Não foi possível atualizar o cargo do jogador.' };
    }

    const refreshedAccess = await getAccess(target);
    emitStaffState(target, refreshedAccess);
    if (!refreshedAccess.allowed && openPanels.has(target.id)) {
        closePanel(target);
    }

    await recordAudit(actor, 'admin.role.change', target, `Painel Admin (F4) — Cargo -> ${res.roleLabel}`, {
        previousRole: currentTargetRole?.roleKey || 'user',
        nextRole: res.roleKey,
        discordId: res.discordId || null,
        supabaseSynced: Boolean(res.supabaseSynced),
    });

    ViccsUi.notify?.(target, {
        title: res.isStaff ? 'Nomeação Ministerial' : 'Atualização de Cargo',
        description: res.isStaff
            ? `Você recebeu o cargo ${res.roleLabel} em tempo real (${config.shortcut?.key?.toUpperCase() || 'F4'} e F10 liberados).`
            : `Seu cargo foi alterado para ${res.roleLabel}.`,
        tone: res.isStaff ? 'success' : 'inform',
    });
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);

    const syncNote = res.supabaseSynced
        ? ' (sincronizado com o site)'
        : (res.discordId ? ' (aplicado in-game; site offline)' : ' (aplicado in-game; sem Discord vinculado)');
    return {
        ok: true,
        message: `Cargo de ${targetName} alterado para ${res.roleLabel}${syncNote}.`,
    };
}

function getAdminSpellsCatalog() {
    const viccsSpells = getOptApi('viccs-spells');
    const hmpSpells = getOptApi('hmp-spells');
    const viccsCatalog = viccsSpells?.spells?.getCatalog ? viccsSpells.spells.getCatalog() : [];
    const hmpCatalog = hmpSpells?.catalog?.list ? hmpSpells.catalog.list() : [];
    return buildAdminSpellCatalog({ viccsCatalog, hmpCatalog });
}

async function getPlayerSpellsStateForAdmin(actor, targetId) {
    const perm = await hasCapability(actor, 'admin.spells.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para gerenciar feitiços de jogadores.' };
    }
    const resolvedId = targetId ? Number(targetId) : Number(actor.id);
    const target = resolveOnlinePlayer(resolvedId) || actor;
    if (!target || target.connected === false) {
        return { ok: false, reason: 'Jogador alvo não encontrado online.' };
    }

    const char = Core.characters?.active ? Core.characters.active(target) : null;
    if (!char?.id) {
        return {
            ok: false,
            reason: `${target.nickname || `#${target.id}`} ainda não possui um personagem ativo carregado.`,
        };
    }

    const viccsSpells = getOptApi('viccs-spells');
    const hmpSpells = getOptApi('hmp-spells');
    let learnedIds = [];
    let slots = [];

    if (viccsSpells?.spells?.getState) {
        const state = await viccsSpells.spells.getState(target).catch(() => null);
        if (state) {
            learnedIds = (state.learned || []).map((s) => String(s.id || s));
            slots = (state.slots || []).map((s) => (s?.spellId ? String(s.spellId) : null));
        }
    } else if (hmpSpells?.grants?.list) {
        const res = await hmpSpells.grants.list(target).catch(() => null);
        learnedIds = Array.isArray(res) ? res : (res?.spells || []);
    }

    const targetHouse = (await resolveHouseSlug(target)) || 'gryffindor';
    return {
        ok: true,
        playerSpells: {
            targetPlayerId: target.id,
            targetName: char.name || target.nickname || `Bruxo #${target.id}`,
            characterId: char.id,
            targetHouse,
            isSelf: Number(target.id) === Number(actor.id),
            learnedIds,
            slots,
            catalog: getAdminSpellsCatalog(),
        },
    };
}

async function managePlayerSpellForAdmin(actor, { targetId, spellId, mode = 'grant' } = {}) {
    const perm = await hasCapability(actor, 'admin.spells.manage');
    if (!perm.ok) {
        return { ok: false, reason: 'Sem permissão para alterar feitiços de jogadores.' };
    }

    const resolvedId = targetId ? Number(targetId) : Number(actor.id);
    const target = resolveOnlinePlayer(resolvedId);
    if (!target || target.connected === false) {
        return { ok: false, reason: 'Jogador selecionado não está mais conectado.' };
    }

    const char = Core.characters?.active ? Core.characters.active(target) : null;
    if (!char?.id) {
        return { ok: false, reason: 'O jogador alvo não possui um personagem ativo carregado.' };
    }

    const cleanSpell = String(spellId || '').trim();
    if (!cleanSpell) {
        return { ok: false, reason: 'Selecione um feitiço válido.' };
    }

    const isRevoke = String(mode || 'grant').trim().toLowerCase() === 'revoke';
    const viccsSpells = getOptApi('viccs-spells');
    const hmpSpells = getOptApi('hmp-spells');
    const targetName = char.name || target.nickname || `#${target.id}`;

    let result;
    if (isRevoke) {
        if (viccsSpells?.spells?.unlearnSpell) {
            result = await viccsSpells.spells.unlearnSpell(target, cleanSpell, 'admin-f4');
        } else if (hmpSpells?.grants?.revoke) {
            const ok = await hmpSpells.grants.revoke(target, cleanSpell, { resource: RESOURCE_NAME, actor, reason: 'admin-f4' });
            await hmpSpells.policy?.sync?.(target);
            result = { ok: Boolean(ok), spellId: cleanSpell };
        } else {
            return { ok: false, reason: 'Serviço viccs-spells / hmp-spells indisponível.' };
        }
    } else if (viccsSpells?.spells?.learnSpell) {
        result = await viccsSpells.spells.learnSpell(target, cleanSpell, 'admin-f4');
    } else if (hmpSpells?.grants?.grant) {
        const ok = await hmpSpells.grants.grant(target, cleanSpell, { resource: RESOURCE_NAME, actor, reason: 'admin-f4' });
        await hmpSpells.policy?.sync?.(target);
        result = { ok: Boolean(ok), spellId: cleanSpell };
    } else {
        return { ok: false, reason: 'Serviço viccs-spells / hmp-spells indisponível.' };
    }

    if (!result?.ok) {
        return { ok: false, reason: result?.reason || 'Não foi possível atualizar o feitiço do jogador.' };
    }

    await recordAudit(
        actor,
        isRevoke ? 'admin.spell.revoke' : 'admin.spell.grant',
        target,
        `Painel Admin (F4) — ${isRevoke ? 'Remover' : 'Ensinar'} ${cleanSpell}`,
        { targetCharacterId: char.id, spellId: cleanSpell, mode: isRevoke ? 'revoke' : 'grant' },
    );
    ViccsUi.audioCue?.(actor, 'uiConfirm', 1.5);

    const refreshed = await getPlayerSpellsStateForAdmin(actor, target.id);
    return {
        ok: true,
        playerSpells: refreshed.ok ? refreshed.playerSpells : null,
        message: isRevoke
            ? `Acesso ao feitiço ${cleanSpell} removido de ${targetName}.`
            : `${targetName} aprendeu ${cleanSpell} com sucesso!`,
    };
}

async function getActorGateIdentity(player, access) {
    const session = Core.sessions?.get ? Core.sessions.get(player) : null;
    const char = Core.characters?.active ? Core.characters.active(player) : null;
    const houseSlug = char ? await resolveHouseSlug(player) : null;
    const houseLabel = houseSlug ? (houseSlug.charAt(0).toUpperCase() + houseSlug.slice(1)) : 'Sem Casa';
    return {
        playerId: Number(player.id),
        accountId: session?.account?.id ? Number(session.account.id) : null,
        accountName: String(player.nickname || session?.account?.username || `Staff#${player.id}`),
        characterId: char?.id ? Number(char.id) : null,
        characterName: char?.name ? String(char.name) : null,
        houseLabel,
        roleKey: access?.roleKey || 'mod',
        roleLabel: access?.roleLabel || 'Equipe',
    };
}

async function emitBuilderRequestsToSuperAdmins() {
    const rows = await builderGate.listRequests();
    for (const p of listOnlinePlayers()) {
        if (!openPanels.has(p.id)) continue;
        const acc = await getAccess(p);
        if (acc?.allowed && (acc.isBootstrapped || acc.roleKey === 'super_admin')) {
            p.emit('viccs:admin:builderRequests', JSON.stringify({ requests: rows }));
        }
    }
}

async function buildPanelPayload(player, access, options = {}) {
    const house = (await resolveHouseSlug(player)) || 'gryffindor';
    const players = await buildPlayersList(player);
    const coords = buildCoordsSnapshot(player);
    const isSuper = Boolean(access.isBootstrapped || access.roleKey === 'super_admin');
    const identity = await getActorGateIdentity(player, access);
    const myBuilderRequest = await builderGate.getLatestForActor(identity);
    const builderRequests = isSuper ? await builderGate.listRequests() : [];
    let inspection = null;

    if (options.inspectTargetId) {
        const res = await inspectPlayerInventory(player, options.inspectTargetId);
        if (res.ok) inspection = res.inspection;
    }

    return {
        house,
        roleKey: access.roleKey || 'user',
        isBootstrapped: Boolean(access.isBootstrapped),
        roleLabel: access.roleLabel || 'Equipe',
        roleOptions: ROLE_OPTIONS,
        capabilities: access.capabilities || [],
        initialTab: options.initialTab || (inspection ? 'inspect' : 'powers'),
        states: buildAdminStates(player.id),
        director: directorCamSettings.get(player.id) || { ...DEFAULT_DIRECTOR_SETTINGS },
        settings: {
            noclipSpeed: Number(config.noclip?.speed) || 4500,
            noclipHide: config.noclip?.hideFromPlayers !== false,
            wallMaxRangeCm: Number(config.wallLines?.maxRangeCm) || 25000,
            wallFovDeg: Number(config.wallLines?.defaultFovDeg) || 90,
            wallShowLabels: config.wallLines?.showLabels !== false,
            shortcutKey: String(config.shortcut?.key || 'f4').toUpperCase(),
        },
        players,
        maxPlayers: resolveServerMaxPlayers(),
        coords,
        waypoint: getPlayerWaypoint(player),
        teleportCatalog: listTeleportDestinations(config.teleportCatalog || []),
        spellsCatalog: getAdminSpellsCatalog(),
        gringottsCharacters: access.capabilities.includes('admin.gringotts.manage')
            ? ((await listGringottsCharacters(player)).characters || [])
            : [],
        mapBlips: blipsStore.list(),
        mapBlipIcons: BLIP_ICONS,
        inspection,
        myBuilderRequest,
        builderRequests,
    };
}

async function openPanel(player, initialTab = 'powers', options = {}) {
    if (!player || config.featureToggles?.enabled === false) return false;
    let access = await getAccess(player);
    if (!access.allowed || !access.capabilities.includes('admin.panel')) {
        access = await getAccess(player, { syncRemote: true });
    }
    if (!access.allowed || !access.capabilities.includes('admin.panel')) {
        emitStaffState(player, access);
        ViccsUi.notify?.(player, {
            title: 'Acesso Restrito',
            description: 'Este painel é exclusivo para administradores e moderadores.',
            tone: 'error',
        });
        return false;
    }
    emitStaffState(player, access);

    const payload = await buildPanelPayload(player, access, { initialTab, ...options });
    openPanels.set(player.id, { openedAt: Date.now() });
    ViccsUi.audioCue?.(player, 'uiClick', 1.5);
    player.emit('viccs:admin:open', JSON.stringify(payload));
    return true;
}

function closePanel(player) {
    if (!player) return false;
    const had = openPanels.delete(player.id);
    player.emit('viccs:admin:close', '{}');
    return had;
}

async function togglePanel(player) {
    if (!player) return false;
    if (openPanels.has(player.id)) {
        closePanel(player);
        return false;
    }
    return await openPanel(player);
}

async function handlePanelAction(player, raw) {
    if (!player || !actionLimiter.allow(player.id)) return;
    const payload = parseJsonSafe(raw, {});
    const action = String(payload.action || '').trim();
    const access = await getAccess(player);
    if (!access.allowed) {
        closePanel(player);
        await recordAudit(
            player,
            'admin.radial.denied',
            player,
            `Tentativa não autorizada de ação admin (${action || 'desconhecida'})`,
            { action: action || 'unknown', playerId: player.id },
        );
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: false,
            denied: true,
            message: 'Acesso negado: esta ação é exclusiva para moderadores e administradores.',
        }));
        return;
    }

    if (action === 'refresh-players') {
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        return;
    }

    if (action === 'toggle-god') {
        const res = await setGodMode(player, payload.enabled !== undefined ? Boolean(payload.enabled) : !activeGod.has(player.id));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? `God Powers ${res.enabled ? 'ativado' : 'desativado'}.` : res.reason,
            states: buildAdminStates(player.id),
        }));
        return;
    }

    if (action === 'toggle-noclip') {
        const res = await setNoClip(
            player,
            payload.enabled !== undefined ? Boolean(payload.enabled) : !activeNoClip.has(player.id),
            {
                speed: payload.speed,
                hideFromPlayers: payload.hideFromPlayers,
            },
        );
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? `NoClip ${res.enabled ? 'ativado' : 'desativado'}.` : res.reason,
            states: buildAdminStates(player.id),
        }));
        return;
    }

    if (action === 'toggle-wall') {
        const res = await setWallLines(
            player,
            payload.enabled !== undefined ? Boolean(payload.enabled) : !activeWallLines.has(player.id),
            {
                fovDeg: payload.fovDeg,
                maxRangeCm: payload.maxRangeCm,
                showLabels: payload.showLabels,
            },
        );
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? `Wall Lines ${res.enabled ? 'ativado' : 'desativado'}.` : res.reason,
            states: buildAdminStates(player.id),
        }));
        return;
    }

    if (action === 'toggle-director') {
        const nextEnabled = payload.enabled !== undefined
            ? Boolean(payload.enabled)
            : !activeDirectorCam.has(player.id);
        const res = await setDirectorCam(player, nextEnabled, payload.settings || payload);
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? `Director Cam ${res.enabled ? 'ativada' : 'desativada'}.` : res.reason,
            states: buildAdminStates(player.id),
            director: res.settings || directorCamSettings.get(player.id) || DEFAULT_DIRECTOR_SETTINGS,
        }));
        return;
    }

    if (action === 'update-director') {
        const res = await updateDirectorCam(player, payload.settings || payload);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
        }
        return;
    }

    if (action === 'update-wall-settings') {
        if (activeWallLines.has(player.id)) {
            player.emit('viccs:admin:wall:state', JSON.stringify({
                enabled: true,
                fovDeg: Math.max(55, Math.min(130, Number(payload.fovDeg) || 90)),
                maxRangeCm: Number(payload.maxRangeCm) || 25000,
                showLabels: payload.showLabels !== false,
                showOffscreenIndicators: config.wallLines?.showOffscreenIndicators !== false,
            }));
        }
        player.emit('viccs:admin:feedback', JSON.stringify({ ok: true, message: 'Configuração visual de Wall Lines atualizada.' }));
        return;
    }

    if (action === 'teleport-to' || action === 'teleport-me') {
        const mode = action === 'teleport-me' ? 'me' : 'to';
        const res = await performTeleport(player, Number(payload.targetId), mode);
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'teleport-coords') {
        const res = await teleportToCoords(player, payload.coords ?? payload, {
            inMeters: payload.inMeters === true,
            targetId: payload.targetId ? Number(payload.targetId) : null,
        });
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'teleport-waypoint') {
        const res = await teleportToWaypoint(player);
        player.emit('viccs:admin:waypoint', JSON.stringify({ waypoint: getPlayerWaypoint(player) }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'teleport-preset') {
        const res = await teleportToPreset(player, payload.presetId || payload.id, {
            targetId: payload.targetId ? Number(payload.targetId) : null,
        });
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        player.emit('viccs:admin:coords', JSON.stringify({
            coords: buildCoordsSnapshot(player),
            waypoint: getPlayerWaypoint(player),
        }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'inspect-inventory') {
        const res = await inspectPlayerInventory(player, Number(payload.targetId));
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:inspect', JSON.stringify({ inspection: res.inspection }));
        return;
    }

    if (action === 'revive-player') {
        const res = await revivePlayer(player, Number(payload.targetId));
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'revive-all') {
        const res = await reviveAllPlayers(player);
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'heal-player') {
        const res = await healPlayer(player, Number(payload.targetId), payload.reason || '');
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'heal-all') {
        const res = await healAllPlayers(player, payload.reason || '');
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'list-items') {
        const res = await listAdminItemCatalog(player);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:itemCatalog', JSON.stringify({
            available: res.available,
            items: res.items,
            message: res.message || null,
        }));
        return;
    }

    if (action === 'give-item') {
        const res = await giveItemToPlayer(player, {
            targetId: payload.targetId,
            itemId: payload.itemId,
            quantity: payload.quantity ?? payload.amount,
            reason: payload.reason,
        });
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'open-radial' || action === 'radial-sync') {
        const radialPayload = await buildRadialPayload(player, access);
        player.emit('viccs:admin:radial:sync', JSON.stringify(radialPayload));
        return;
    }

    if (action === 'reset-character-creation') {
        const res = await resetPlayerCharacterCreation(player, Number(payload.targetId));
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'test-ollivanders-wand') {
        const res = await triggerOllivandersWandTest(player, payload.targetId, {
            skipMinigame: Boolean(payload.skipMinigame),
        });
        if (!res.alreadyNotified) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: res.ok,
                message: res.ok ? res.message : res.reason,
            }));
        }
        return;
    }

    if (action === 'set-player-role') {
        const res = await changeTargetPlayerRole(player, Number(payload.targetId), payload.roleKey);
        const players = await buildPlayersList(player);
        player.emit('viccs:admin:players', JSON.stringify({ players, maxPlayers: resolveServerMaxPlayers() }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'get-player-spells') {
        const res = await getPlayerSpellsStateForAdmin(player, payload.targetId ? Number(payload.targetId) : player.id);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:playerSpells', JSON.stringify({ playerSpells: res.playerSpells }));
        return;
    }

    if (action === 'manage-player-spell') {
        const res = await managePlayerSpellForAdmin(player, {
            targetId: payload.targetId ? Number(payload.targetId) : player.id,
            spellId: payload.spellId,
            mode: payload.mode,
        });
        if (res.playerSpells) {
            player.emit('viccs:admin:playerSpells', JSON.stringify({ playerSpells: res.playerSpells }));
        }
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'refresh-coords') {
        player.emit('viccs:admin:coords', JSON.stringify({
            coords: buildCoordsSnapshot(player),
            waypoint: getPlayerWaypoint(player),
        }));
        return;
    }

    if (action === 'open-polyzone') {
        const isSuper = Boolean(access.isBootstrapped || access.roleKey === 'super_admin');
        if (!isSuper || !access.capabilities.includes('admin.zones.manage')) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Apenas Super Admins podem abrir o PolyZone Studio.',
            }));
            return;
        }
        const viccsZones = getOptApi('viccs-zones');
        const openFn = viccsZones?.openDashboard || viccsZones?.zones?.openDashboard;
        if (typeof openFn !== 'function') {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Resource viccs-zones não está ativo no servidor.',
            }));
            return;
        }
        closePanel(player);
        await recordAudit(player, 'admin.zones.open', player, 'Painel F4 -> Botão Polyzone');
        setTimeout(() => {
            if (player.connected !== false) {
                void openFn(player);
            }
        }, 95);
        return;
    }

    if (action === 'unlock-builder' || action === 'open-builder') {
        if (!access.allowed || !access.capabilities.includes('admin.panel')) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Acesso negado ao Build Mode.',
            }));
            return;
        }
        if (!builderPinLimiter.allow(player.id)) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Muitas tentativas de senha. Aguarde 1 minuto.',
            }));
            return;
        }
        const identity = await getActorGateIdentity(player, access);
        const personalPins = await builderGate.listApprovedPinsForActor(identity);
        const envPasscodesRaw = (typeof process !== 'undefined' && process?.env?.VICCS_BUILDER_PASSCODES)
            ? String(process.env.VICCS_BUILDER_PASSCODES)
            : '';
        const envPasscodes = envPasscodesRaw
            ? envPasscodesRaw.split(',').map((s) => s.trim()).filter(Boolean)
            : [];
        const cfgPasscodes = Array.isArray(config.builderAccess?.passcodes) ? config.builderAccess.passcodes : [];
        const cfgPasscodeHashes = Array.isArray(config.builderAccess?.passcodeHashes) ? config.builderAccess.passcodeHashes : [];
        const pinCheck = verifyBuilderPasscode({
            pin: payload.pin,
            configuredPasscodes: [...cfgPasscodes, ...envPasscodes],
            configuredPasscodeHashes: cfgPasscodeHashes,
            approvedPersonalPins: personalPins,
            pinLength: Number(config.builderAccess?.pinLength) || 4,
        });
        if (!pinCheck.ok) {
            await recordAudit(player, 'admin.builder.pin_failed', player, pinCheck.reason);
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                builderGateError: true,
                message: pinCheck.reason,
            }));
            return;
        }
        const viccsBuilder = getOptApi('viccs-builder');
        const grantFn = viccsBuilder?.grantAuthorizedSession || viccsBuilder?.builder?.grantAuthorizedSession;
        const openFn = viccsBuilder?.openStudio || viccsBuilder?.builder?.openStudio;
        if (typeof openFn !== 'function') {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Resource viccs-builder não está ativo no servidor.',
            }));
            return;
        }
        if (typeof grantFn === 'function') {
            grantFn(player, { grantedBy: pinCheck.source, roleKey: access.roleKey });
        }
        closePanel(player);
        await recordAudit(player, 'admin.builder.unlock', player, `Painel F4 -> Build Mode (${pinCheck.source})`);
        setTimeout(() => {
            if (player.connected !== false) {
                void openFn(player);
            }
        }, 95);
        return;
    }

    if (action === 'request-builder-access') {
        if (!access.allowed || !access.capabilities.includes('admin.panel')) return;
        const identity = await getActorGateIdentity(player, access);
        const built = buildBuilderAccessRequestRecord({
            ...identity,
            requestedPin: payload.requestedPin,
            reason: payload.reason,
            pinLength: Number(config.builderAccess?.pinLength) || 4,
        });
        if (!built.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: built.reason,
            }));
            return;
        }
        const created = await builderGate.submitRequest(built.record);
        await recordAudit(player, 'admin.builder.request_access', player, 'Solicitou acesso ao Build Mode', {
            requestId: created.id,
            characterId: created.characterId,
            characterName: created.characterName,
        });
        player.emit('viccs:admin:myBuilderRequest', JSON.stringify({ request: created }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: true,
            message: 'Pedido enviado ao Super Admin! Aguarde a aprovação da sua senha.',
        }));
        await emitBuilderRequestsToSuperAdmins();
        return;
    }

    if (action === 'review-builder-request') {
        const isSuper = Boolean(access.isBootstrapped || access.roleKey === 'super_admin');
        if (!isSuper) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Apenas Super Admins podem aprovar ou recusar senhas do Build Mode.',
            }));
            return;
        }
        const decision = payload.decision === 'approved' ? 'approved' : 'rejected';
        const reviewed = await builderGate.reviewRequest(payload.requestId, decision, player.nickname || 'Super Admin');
        if (!reviewed) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Pedido não encontrado.',
            }));
            return;
        }
        await recordAudit(
            player,
            decision === 'approved' ? 'admin.builder.request_approved' : 'admin.builder.request_rejected',
            player,
            `Pedido #${reviewed.id} (${reviewed.accountName})`,
        );
        const requester = reviewed.playerId ? resolveOnlinePlayer(reviewed.playerId) : null;
        if (requester && requester.connected !== false) {
            requester.emit('viccs:admin:myBuilderRequest', JSON.stringify({ request: reviewed }));
            ViccsUi.notify?.(requester, {
                title: 'Build Mode · Acesso',
                description: decision === 'approved'
                    ? 'Seu pedido de acesso ao Build Mode foi aprovado! Use sua senha de 4 dígitos no F4.'
                    : 'Seu pedido de acesso ao Build Mode foi recusado pela Super Admin.',
                tone: decision === 'approved' ? 'success' : 'warning',
            });
        }
        await emitBuilderRequestsToSuperAdmins();
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: true,
            message: decision === 'approved'
                ? `Senha de ${reviewed.accountName} aprovada com sucesso!`
                : `Pedido de ${reviewed.accountName} recusado.`,
        }));
        return;
    }

    if (action === 'refresh-builder-requests') {
        const isSuper = Boolean(access.isBootstrapped || access.roleKey === 'super_admin');
        if (!isSuper) return;
        const rows = await builderGate.listRequests();
        player.emit('viccs:admin:builderRequests', JSON.stringify({ requests: rows }));
        return;
    }

    if (action === 'gringotts-list') {
        const res = await listGringottsCharacters(player);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:gringottsList', JSON.stringify({ characters: res.characters }));
        return;
    }

    if (action === 'gringotts-inspect') {
        const perm = await hasCapability(player, 'admin.gringotts.manage');
        if (!perm.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: 'Sem permissão para consultar Gringottes.' }));
            return;
        }
        const res = await resolveActiveGringottsTarget(payload.characterId, player);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        await recordAudit(player, 'admin.gringotts.inspect', res.onlinePlayer || player, `Consulta cofre ${res.detail.name} (#${res.detail.characterId})`);
        player.emit('viccs:admin:gringottsDetail', JSON.stringify({ detail: res.detail }));
        return;
    }

    if (action === 'gringotts-give' || action === 'gringotts-take') {
        const res = await performGringottsMutation(player, {
            characterId: payload.characterId,
            operation: action === 'gringotts-take' ? 'debit' : 'credit',
            amount: payload.amount,
            reason: payload.reason,
        });
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:gringottsDetail', JSON.stringify({ detail: res.detail }));
        if (Array.isArray(res.characters) && res.characters.length > 0) {
            player.emit('viccs:admin:gringottsList', JSON.stringify({ characters: res.characters }));
        }
        player.emit('viccs:admin:feedback', JSON.stringify({ ok: true, message: res.message }));
        return;
    }

    if (action === 'school-list') {
        const res = await listSchoolDirectory(player, payload.query || '');
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        player.emit('viccs:admin:schoolData', JSON.stringify({
            catalog: res.catalog,
            entries: res.entries,
        }));
        return;
    }

    if (action === 'school-set-teacher') {
        const res = await setCharacterTeacherRole(player, {
            characterId: payload.characterId,
            active: payload.active,
            subjects: payload.subjects,
            displayName: payload.displayName,
        });
        const list = await listSchoolDirectory(player, payload.query || '');
        if (list.ok) {
            player.emit('viccs:admin:schoolData', JSON.stringify({
                catalog: list.catalog,
                entries: list.entries,
            }));
        }
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'school-set-profession') {
        const res = await setCharacterProfession(player, {
            characterId: payload.characterId,
            professionId: payload.professionId,
            reason: payload.reason || '',
        });
        const list = await listSchoolDirectory(player, payload.query || '');
        if (list.ok) {
            player.emit('viccs:admin:schoolData', JSON.stringify({
                catalog: list.catalog,
                entries: list.entries,
            }));
        }
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: res.ok,
            message: res.ok ? res.message : res.reason,
        }));
        return;
    }

    if (action === 'open-quests-editor') {
        const perm = await hasCapability(player, 'admin.quests.manage');
        if (!perm.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Apenas Admin e Super Admin podem abrir a Gestão de Quests.',
            }));
            return;
        }
        const questsApi = getOptApi('viccs-quests');
        const openFn = questsApi?.editor?.openForPlayer;
        if (typeof openFn !== 'function') {
            player.emit('viccs:admin:feedback', JSON.stringify({
                ok: false,
                message: 'Resource viccs-quests não está ativo com editor.',
            }));
            return;
        }
        closePanel(player);
        await recordAudit(player, 'admin.quests.openEditor', player, 'Painel F4 -> Gestão de Quests');
        setTimeout(() => {
            if (player.connected !== false) void openFn(player);
        }, 95);
        return;
    }

    if (action === 'blips-list') {
        player.emit('viccs:admin:blips', JSON.stringify({
            blips: blipsStore.list(),
            icons: BLIP_ICONS,
        }));
        return;
    }

    if (action === 'blips-save') {
        const actorName = player.nickname || Core?.characters?.active?.(player)?.name || `Staff #${player.id}`;
        const res = await blipsStore.upsert(payload.blip || payload, actorName);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        await recordAudit(player, 'admin.blip.save', player, `Blip '${res.blip.label}' (${res.blip.id}) salvo no mapa ${res.blip.areaId}`);
        player.emit('viccs:admin:blips', JSON.stringify({ blips: res.blips, icons: BLIP_ICONS }));
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: true,
            message: `Blip '${res.blip.label}' salvo e sincronizado no Mapa 2D e Radar.`,
        }));
        return;
    }

    if (action === 'blips-delete') {
        const targetId = String(payload.id || '').trim();
        const res = await blipsStore.remove(targetId);
        if (!res.ok) {
            player.emit('viccs:admin:feedback', JSON.stringify({ ok: false, message: res.reason }));
            return;
        }
        await recordAudit(player, 'admin.blip.delete', player, `Blip '${targetId}' removido do mapa`);
        player.emit('viccs:admin:blips', JSON.stringify({ blips: res.blips, icons: BLIP_ICONS }));
        player.emit('viccs:admin:feedback', JSON.stringify({ ok: true, message: 'Blip removido do mapa.' }));
        return;
    }

    if (action === 'blips-teleport') {
        const res = await teleportToCoords(player, player.id, payload);
        player.emit('viccs:admin:feedback', JSON.stringify({
            ok: Boolean(res?.ok),
            message: res?.ok ? 'Teleportado para o blip selecionado.' : (res?.reason || 'Falha ao teleportar.'),
        }));
        return;
    }
}

async function revalidateStaffSessions() {
    for (const player of listOnlinePlayers()) {
        const access = await getAccess(player);
        emitStaffState(player, access);
        if (!access.allowed) {
            if (activeGod.delete(player.id)) applyGodToPlayer(player, false);
            if (activeNoClip.delete(player.id)) applyNoClipToPlayer(player, false);
            if (activeDirectorCam.delete(player.id)) {
                applyDirectorCamToPlayer(player, false, DEFAULT_DIRECTOR_SETTINGS);
                directorCamSettings.delete(player.id);
            }
            if (activeWallLines.delete(player.id)) {
                player.emit('viccs:admin:wall:state', JSON.stringify({ enabled: false }));
            }
            if (openPanels.has(player.id)) closePanel(player);
        }
    }
    ensureWallLinesTicker();
    ensureDirectorTargetTicker();
}

function registerBookIntegration() {
    if (config.featureToggles?.registerBookPage === false || !ViccsUi?.book?.registerPageProvider) return;
    bookUnregister = ViccsUi.book.registerPageProvider({
        resource: RESOURCE_NAME,
        id: 'staff-panel',
        title: 'Painel da Equipe',
        eyebrow: 'Administração & Moderação',
        order: 85,
        async resolve(player) {
            let access = await getAccess(player);
            if (!access.allowed) {
                access = await getAccess(player, { syncRemote: true });
                if (access.allowed) emitStaffState(player, access);
            }
            if (!access.allowed) return { available: false };
            return {
                available: true,
                id: 'staff-panel',
                title: 'Painel da Equipe',
                eyebrow: 'Administração & Moderação',
                badge: access.roleLabel || 'Staff',
                statusText: 'Acesso autorizado a ferramentas de moderação, voo, coordenadas e inspeção.',
                stats: [
                    { label: 'Cargo', value: access.roleLabel || 'Equipe' },
                    { label: 'God Powers', value: activeGod.has(player.id) ? 'Ativo' : 'Desligado', highlight: activeGod.has(player.id) ? 'ok' : undefined },
                    { label: 'NoClip', value: activeNoClip.has(player.id) ? 'Ativo' : 'Desligado', highlight: activeNoClip.has(player.id) ? 'ok' : undefined },
                    { label: 'Wall Lines', value: activeWallLines.has(player.id) ? 'Ativo' : 'Desligado', highlight: activeWallLines.has(player.id) ? 'ok' : undefined },
                    { label: 'Atalho Rápido', value: `[${String(config.shortcut?.key || 'f4').toUpperCase()}] ou /painel` },
                ],
                actions: [
                    {
                        id: 'open-viccs-admin',
                        label: 'Abrir Painel Administrativo',
                        kind: 'primary',
                    },
                ],
            };
        },
        async onAction(player) {
            ViccsUi.book.close(player);
            setTimeout(() => {
                if (player.connected !== false) {
                    void openPanel(player);
                }
            }, 55);
        },
    });
}

function registerGodPvpProtection() {
    if (config.godMode?.blockPvpHits === false) return;
    const pvpApi = getOptApi('hmp-pvp');
    if (!pvpApi?.policy?.register) return;
    try {
        pvpUnregister = pvpApi.policy.register({
            id: 'viccs-admin-godmode',
            resource: RESOURCE_NAME,
            priority: 1000,
            decide(hit) {
                if (hit && activeGod.has(Number(hit.victimId))) {
                    return false;
                }
                return undefined;
            },
        });
    } catch (error) {
        logger.warn(`Nao foi possivel registrar regra PvP de Godmode: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function clearPlayerState(player) {
    if (!player) return;
    const id = player.id;
    const hadNoClip = activeNoClip.delete(id);
    if (hadNoClip) {
        try {
            ViccsCore?.noclip?.exit?.(player, RESOURCE_NAME, { immediate: true, keepInvulnerable: false });
        } catch (_) {}
    }
    const hadDirector = activeDirectorCam.delete(id);
    directorCamSettings.delete(id);
    if (hadDirector) {
        try {
            ViccsCore?.noclip?.exit?.(player, `${RESOURCE_NAME}:director`, { immediate: true, keepInvulnerable: false });
        } catch (_) {}
    }
    activeGod.delete(id);
    activeWallLines.delete(id);
    openPanels.delete(id);
    clientTelemetry.delete(id);
    for (const [key, pending] of pendingTeleports) {
        if (pending.playerId === id) {
            clearTimeout(pending.timer);
            pendingTeleports.delete(key);
            pending.reject(new Error('Jogador desconectado durante o teleporte.'));
        }
    }
    for (const [key, pending] of pendingMapTravels) {
        if (pending.playerId === id) {
            clearTimeout(pending.timer);
            pendingMapTravels.delete(key);
            pending.reject(new Error('Jogador desconectado durante a viagem de mapa.'));
        }
    }
    for (const [key, pending] of pendingFastTravels) {
        if (pending.playerId === id) {
            clearTimeout(pending.timer);
            pendingFastTravels.delete(key);
            pending.reject(new Error('Jogador desconectado durante a viagem rápida.'));
        }
    }
    ensureWallLinesTicker();
    ensureDirectorTargetTicker();
}

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        activeGod: activeGod.size,
        activeNoClip: activeNoClip.size,
        activeDirectorCam: activeDirectorCam.size,
        activeWallLines: activeWallLines.size,
        openPanels: openPanels.size,
        uptimeMs: Date.now() - startedAt,
    };
}

const handlers = {
    getAccess,
    openPanel,
    closePanel,
    togglePanel,
    toggleGod: (player) => setGodMode(player, !activeGod.has(player.id)),
    toggleNoClip: (player) => setNoClip(player, !activeNoClip.has(player.id)),
    toggleWallLines: (player) => setWallLines(player, !activeWallLines.has(player.id)),
    teleportTo: (actor, targetId) => performTeleport(actor, targetId, 'to'),
    teleportToMe: (actor, targetId) => performTeleport(actor, targetId, 'me'),
    teleportToCoords,
    teleportToWaypoint,
    teleportToPreset,
    inspectInventory: inspectPlayerInventory,
    revivePlayer,
    reviveAllPlayers,
    healPlayer,
    healAllPlayers,
    listAdminItemCatalog,
    giveItemToPlayer,
    testOllivandersWand: triggerOllivandersWandTest,
};

Exports.register('permissions', {
    getAccess,
    hasCapability: async (player, cap) => (await hasCapability(player, cap)).ok,
});
Exports.register('god', {
    isActive: (playerOrId) => activeGod.has(typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId)),
    set: setGodMode,
});
Exports.register('noclip', {
    isActive: (playerOrId) => activeNoClip.has(typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId)),
    set: setNoClip,
});
Exports.register('directorCam', {
    isActive: (playerOrId) => activeDirectorCam.has(typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId)),
    set: setDirectorCam,
    update: updateDirectorCam,
});
Exports.register('wallLines', {
    isActive: (playerOrId) => activeWallLines.has(typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId)),
    set: setWallLines,
});
Exports.register('panel', {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
});
Exports.register('revive', {
    player: revivePlayer,
    all: reviveAllPlayers,
});
Exports.register('radial', {
    getActions: async (player) => filterRadialActionsForAccess(await getAccess(player)),
    buildPayload: (player) => buildRadialPayload(player),
    healPlayer,
    healAllPlayers,
    listItems: listAdminItemCatalog,
    giveItem: giveItemToPlayer,
});
Exports.register('blips', {
    list: () => blipsStore.list(),
    upsert: (raw, actor) => blipsStore.upsert(raw, actor),
    remove: (id) => blipsStore.remove(id),
});
Exports.register('status', status);

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 40,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

registerCommands({
    hmp: Hmp,
    handlers,
    resolveOnlinePlayer,
    config,
    events: Events,
    logger,
});

Events.onClient('viccs:admin:toggle', (player) => {
    if (!player || !panelLimiter.allow(player.id)) return;
    void togglePanel(player);
});

Events.onClient('viccs:admin:closed', (player) => {
    if (player) openPanels.delete(player.id);
});

Events.onClient('viccs:admin:action', (player, raw) => {
    void handlePanelAction(player, raw);
});

Events.onClient('viccs:admin:panelAction', (player, raw) => {
    void handlePanelAction(player, raw);
});

Events.onClient('viccs:admin:coords:telemetry', (player, raw) => {
    if (!player || !coordsLimiter.allow(player.id)) return;
    if (!openPanels.has(player.id)) return;
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    clientTelemetry.set(player.id, data);
    player.emit('viccs:admin:coords', JSON.stringify({
        coords: buildCoordsSnapshot(player),
        waypoint: getPlayerWaypoint(player),
    }));
});

Events.on('hmp:blips:waypoint', (payload) => {
    const player = payload?.player;
    if (!player || !openPanels.has(player.id)) return;
    player.emit('viccs:admin:waypoint', JSON.stringify({ waypoint: getPlayerWaypoint(player) }));
});

Events.on('playerTeleportComplete', (player, requestId, st, completion) => {
    const key = `${player?.id}:${Number(requestId)}`;
    const pending = pendingTeleports.get(key);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingTeleports.delete(key);
    if (Number(st) === 0 && completion?.destination) {
        pending.resolve(completion);
    } else {
        pending.reject(new Error('O cliente não conseguiu completar o teleporte até o destino.'));
    }
});

Events.on('playerMapTravelComplete', (player, requestId, st, completion) => {
    const key = `${player?.id}:${Number(requestId)}`;
    const pending = pendingMapTravels.get(key);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingMapTravels.delete(key);
    const code = Number(st);
    if (code === 0 || code === 6) {
        pending.resolve({
            ...(completion && typeof completion === 'object' ? completion : {}),
            partialSublevels: code === 6,
        });
    } else {
        pending.reject(new Error(describeMapTravelFailure(code, pending.preset)));
    }
});

Events.on('playerFastTravelComplete', (player, requestId, st) => {
    const key = `${player?.id}:${Number(requestId)}`;
    const pending = pendingFastTravels.get(key);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingFastTravels.delete(key);
    const code = Number(st);
    if (code === 0) {
        pending.resolve({ destination: pending.preset?.position || safePosition(player) });
    } else {
        pending.reject(new Error(describeFastTravelFailure(code)));
    }
});

Events.on('hmp:session:ready', (session) => {
    const player = session?.player;
    if (!player) return;
    void (async () => {
        const access = await getAccess(player, { syncRemote: true });
        emitStaffState(player, access);
    })();
});

Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    if (!player) return;
    void (async () => {
        player._viccsHouseCache = await resolveHouseSlug(player);
        const access = await getAccess(player, { syncRemote: true });
        emitStaffState(player, access);
    })();
});

Events.on('hmp:houses:changed', (payload) => {
    if (payload?.player && payload?.membership?.house) {
        payload.player._viccsHouseCache = String(payload.membership.house).toLowerCase();
    }
});

Events.on('hmp:groups:changed', () => {
    void revalidateStaffSessions();
});

Events.on('viccs:roles:changed', () => {
    void revalidateStaffSessions();
});

Events.on('playerDisconnect', clearPlayerState);

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (wallTimer) {
        clearInterval(wallTimer);
        wallTimer = null;
    }
    if (directorTargetTimer) {
        clearInterval(directorTargetTimer);
        directorTargetTimer = null;
    }
    for (const p of listOnlinePlayers()) {
        if (activeGod.has(p.id)) applyGodToPlayer(p, false);
        if (activeNoClip.has(p.id)) applyNoClipToPlayer(p, false, { immediate: true });
        if (activeDirectorCam.has(p.id)) applyDirectorCamToPlayer(p, false, DEFAULT_DIRECTOR_SETTINGS);
        if (activeWallLines.has(p.id)) p.emit('viccs:admin:wall:state', JSON.stringify({ enabled: false }));
        if (openPanels.has(p.id)) closePanel(p);
    }
    activeGod.clear();
    activeNoClip.clear();
    activeDirectorCam.clear();
    directorCamSettings.clear();
    activeWallLines.clear();
    openPanels.clear();
    clientTelemetry.clear();
    if (typeof pvpUnregister === 'function') {
        try { pvpUnregister(); } catch (_) {}
        pvpUnregister = null;
    }
    if (typeof bookUnregister === 'function') {
        try { bookUnregister(); } catch (_) {}
        bookUnregister = null;
    }
    ready = false;
    ViccsCore.registry.setReady(RESOURCE_NAME, false);
});

Events.on('resourceStart', (name) => {
    if (name === 'hmp-blips') {
        void blipsStore.syncNativeMarkers();
        return;
    }
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-admin desabilitado via featureToggles.enabled = false');
        return;
    }
    void builderGate.init().catch(() => {});
    void blipsStore.init().catch((err) => {
        logger.warn(`Erro ao inicializar blipsStore: ${err instanceof Error ? err.message : String(err)}`);
    });
    registerGodPvpProtection();
    registerBookIntegration();
    void revalidateStaffSessions();
    ready = true;
    ViccsCore.registry.setReady(RESOURCE_NAME, true);
    logger.info('Painel Administrativo VICCS Accio pronto (/painel, F4 e Livro do Jogador)');
});

