// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Admin & Moderation Service (Pure Logic)
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');

const ALL_CAPABILITIES = Object.freeze([
    'admin.panel',
    'admin.god',
    'admin.noclip',
    'admin.walllines',
    'admin.coords',
    'admin.teleport.to',
    'admin.teleport.me',
    'admin.teleport.coords',
    'admin.teleport.waypoint',
    'admin.teleport.maps',
    'admin.inspect.inventory',
    'admin.gringotts.manage',
    'admin.school.manage',
    'admin.quests.manage',
    'admin.revive',
    'admin.revive.all',
    'admin.heal',
    'admin.heal.all',
    'admin.items.give',
    'admin.characters.resetCreation',
    'admin.quests.testWand',
    'admin.roles.manage',
    'admin.spells.manage',
    'admin.zones.manage',
    'admin.builder.manage',
]);

const ROLE_OPTIONS = Object.freeze([
    { key: 'user', label: 'Usuário', isStaff: false, rank: 0 },
    { key: 'student', label: 'Estudante', isStaff: false, rank: 1 },
    { key: 'mod', label: 'Moderador', isStaff: true, rank: 2 },
    { key: 'admin', label: 'Administrador', isStaff: true, rank: 3 },
    { key: 'super_admin', label: 'Super Admin', isStaff: true, rank: 4 },
]);

const ROLE_RANK_BY_KEY = new Map(ROLE_OPTIONS.map((r) => [r.key, r.rank]));
const ROLE_LABEL_BY_KEY = new Map(ROLE_OPTIONS.map((r) => [r.key, r.label]));

function normalizeRoleKey(value) {
    const raw = String(value ?? '').trim().toLowerCase();
    if (!raw) return 'user';
    if (raw === 'moderator') return 'mod';
    if (raw === 'superadmin' || raw === 'super-admin') return 'super_admin';
    return ROLE_RANK_BY_KEY.has(raw) ? raw : 'user';
}

function evaluateRoleChangePermission({
    actorRoleKey = 'user',
    isBootstrapped = false,
    targetRoleKey = 'user',
    nextRoleKey = 'user',
    isSelf = false,
} = {}) {
    if (isSelf) {
        return { ok: false, reason: 'Selecione outro jogador conectado para alterar o cargo.' };
    }
    const normalizedNext = normalizeRoleKey(nextRoleKey);
    const normalizedTarget = normalizeRoleKey(targetRoleKey);
    const normalizedActor = normalizeRoleKey(actorRoleKey);
    if (!ROLE_RANK_BY_KEY.has(normalizedNext)) {
        return { ok: false, reason: 'Cargo selecionado inválido.' };
    }
    if (isBootstrapped || normalizedActor === 'super_admin') {
        return { ok: true, nextRoleKey: normalizedNext };
    }
    if (normalizedActor === 'admin') {
        if (normalizedTarget === 'admin' || normalizedTarget === 'super_admin') {
            return { ok: false, reason: 'Apenas Super Admins podem alterar o cargo de outro Administrador ou Super Admin.' };
        }
        if (normalizedNext === 'admin' || normalizedNext === 'super_admin') {
            return { ok: false, reason: 'Apenas Super Admins podem promover alguém para Administrador ou Super Admin.' };
        }
        return { ok: true, nextRoleKey: normalizedNext };
    }
    return { ok: false, reason: 'Seu cargo atual não permite alterar cargos de outros jogadores.' };
}

const HOUSE_LABELS_PT = Object.freeze({
    gryffindor: 'Grifinória',
    slytherin: 'Sonserina',
    ravenclaw: 'Corvinal',
    hufflepuff: 'Lufa-Lufa',
});

function round2(value) {
    const num = Number(value);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function round4(value) {
    const num = Number(value);
    return Number.isFinite(num) ? Math.round(num * 10000) / 10000 : 0;
}

/**
 * Resolve capacidades e rótulo de cargo do membro da equipe com base em roleRules.
 */
function resolveStaffAccess({
    groups = [],
    principal = null,
    roleRules = [],
    requireVerifiedIdentity = false,
    isHmpBootstrapped = false,
} = {}) {
    if (isHmpBootstrapped) {
        return {
            allowed: true,
            roleKey: 'super_admin',
            isBootstrapped: true,
            roleLabel: 'Super Admin (Sessão)',
            capabilities: [...ALL_CAPABILITIES],
        };
    }

    if (requireVerifiedIdentity && principal?.trust !== 'verified') {
        return {
            allowed: false,
            roleKey: 'user',
            isBootstrapped: false,
            roleLabel: null,
            capabilities: [],
        };
    }

    const activeGroups = Array.isArray(groups) ? groups : [];
    const rules = Array.isArray(roleRules) ? roleRules : [];
    const granted = new Set();
    let bestRoleLabel = null;
    let bestRoleKey = 'user';
    let bestRank = -1;

    for (const rule of rules) {
        if (!rule || !rule.group) continue;
        const key = String(rule.group).trim().toLowerCase();
        const minGrade = Math.max(0, Number(rule.minimumGrade) || 0);
        const match = activeGroups.find(
            (g) => String(g?.key || '').trim().toLowerCase() === key && Number(g?.grade || 0) >= minGrade,
        );
        if (!match) continue;

        const normalizedRuleRole = normalizeRoleKey(key);
        const rank = ROLE_RANK_BY_KEY.get(normalizedRuleRole) ?? 1;
        if (rank > bestRank) {
            bestRank = rank;
            bestRoleKey = normalizedRuleRole;
            bestRoleLabel = String(rule.label || ROLE_LABEL_BY_KEY.get(normalizedRuleRole) || rule.group);
        }

        for (const cap of Array.isArray(rule.capabilities) ? rule.capabilities : []) {
            if (cap === '*') {
                for (const known of ALL_CAPABILITIES) granted.add(known);
            } else if (ALL_CAPABILITIES.includes(cap)) {
                granted.add(cap);
            }
        }
    }

    if (bestRoleKey !== 'super_admin') {
        granted.delete('admin.zones.manage');
    }

    return {
        allowed: granted.size > 0,
        roleKey: bestRoleKey,
        isBootstrapped: false,
        roleLabel: bestRoleLabel,
        capabilities: [...granted],
    };
}

/**
 * Monta todos os formatos úteis de coordenadas para cópia rápida no painel.
 */
function buildCoordinatesPayload({
    position = null,
    rotation = null,
    location = null,
    virtualWorld = 0,
    camera = null,
    traceHit = null,
} = {}) {
    const x = round2(position?.x);
    const y = round2(position?.y);
    const z = round2(position?.z);
    const yaw = round2(location?.yaw ?? rotation?.yaw ?? camera?.rotation?.yaw);
    const pitch = round2(rotation?.pitch ?? camera?.rotation?.pitch);
    const roll = round2(rotation?.roll ?? camera?.rotation?.roll);

    const xm = round2(x / 100);
    const ym = round2(y / 100);
    const zm = round2(z / 100);

    const areaId = location?.areaId ? String(location.areaId) : 'Desconhecida';
    const regionId = location?.regionId ? String(location.regionId) : '';
    const vw = Number.isFinite(Number(virtualWorld)) ? Math.trunc(Number(virtualWorld)) : 0;

    const camPos = camera?.position
        ? {
            x: round2(camera.position.x),
            y: round2(camera.position.y),
            z: round2(camera.position.z),
        }
        : null;
    const camRot = camera?.rotation
        ? {
            pitch: round2(camera.rotation.pitch),
            yaw: round2(camera.rotation.yaw),
            roll: round2(camera.rotation.roll),
        }
        : null;

    const aimPos = traceHit?.position
        ? {
            x: round2(traceHit.position.x),
            y: round2(traceHit.position.y),
            z: round2(traceHit.position.z),
        }
        : null;

    const entries = [
        {
            id: 'vec3-json',
            label: 'Posição JSON (cm)',
            value: JSON.stringify({ x, y, z }),
            copyText: JSON.stringify({ x, y, z }),
        },
        {
            id: 'vec3-inline',
            label: 'X, Y, Z (cm)',
            value: `${x}, ${y}, ${z}`,
            copyText: `${x}, ${y}, ${z}`,
        },
        {
            id: 'meters',
            label: 'Posição em Metros',
            value: `${xm} m, ${ym} m, ${zm} m`,
            copyText: `${xm}, ${ym}, ${zm}`,
        },
        {
            id: 'spawn-full',
            label: 'Spawn / Posição + Yaw',
            value: JSON.stringify({ x, y, z, yaw, areaId }),
            copyText: JSON.stringify({ x, y, z, yaw, areaId }),
        },
        {
            id: 'rotation',
            label: 'Rotação (Yaw / Pitch / Roll)',
            value: `yaw: ${yaw}° · pitch: ${pitch}° · roll: ${roll}°`,
            copyText: JSON.stringify({ yaw, pitch, roll }),
        },
        {
            id: 'world-area',
            label: 'Área / Região / Virtual World',
            value: `${areaId}${regionId ? ` / ${regionId}` : ''} · VW ${vw}`,
            copyText: JSON.stringify({ areaId, regionId: regionId || null, virtualWorld: vw }),
        },
        {
            id: 'camera',
            label: 'Câmera (Pos + Rot)',
            value: camPos && camRot
                ? `${camPos.x}, ${camPos.y}, ${camPos.z} · yaw ${camRot.yaw}°`
                : 'Aguardando leitura da câmera...',
            copyText: camPos && camRot ? JSON.stringify({ position: camPos, rotation: camRot }) : '',
        },
        {
            id: 'raycast',
            label: 'Mira / Raycast (3D)',
            value: aimPos
                ? `${aimPos.x}, ${aimPos.y}, ${aimPos.z}${traceHit?.actor?.name ? ` (${traceHit.actor.name})` : ''}`
                : 'Sem impacto na mira atual',
            copyText: aimPos
                ? JSON.stringify({
                    position: aimPos,
                    actor: traceHit?.actor?.name || null,
                    levelObjectKey: traceHit?.levelObjectKey || null,
                })
                : '',
        },
        {
            id: 'interact-snippet',
            label: 'Snippet Interact / Zona',
            value: `{ position: { x: ${x}, y: ${y}, z: ${z} }, yaw: ${yaw}, areaId: "${areaId}" }`,
            copyText: JSON.stringify({
                position: { x, y, z },
                yaw,
                areaId,
                regionId: regionId || undefined,
                virtualWorld: vw,
            }, null, 2),
        },
    ];

    return {
        raw: {
            x,
            y,
            z,
            xm,
            ym,
            zm,
            yaw,
            pitch,
            roll,
            areaId,
            regionId,
            virtualWorld: vw,
            camera: camPos && camRot ? { position: camPos, rotation: camRot } : null,
            raycast: aimPos ? { position: aimPos, actor: traceHit?.actor?.name || null, levelObjectKey: traceHit?.levelObjectKey || null } : null,
        },
        entries,
    };
}

/**
 * Calcula distância 3D em cm entre dois pontos.
 */
function distanceCm(a, b) {
    if (!a || !b) return Infinity;
    const dx = Number(a.x || 0) - Number(b.x || 0);
    const dy = Number(a.y || 0) - Number(b.y || 0);
    const dz = Number(a.z || 0) - Number(b.z || 0);
    return Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
}

/**
 * Filtra e ordena alvos próximos para o overlay Wall Lines.
 */
function buildWallLineTargets({
    actorId,
    actorPos,
    actorAreaId = null,
    actorVirtualWorld = 0,
    players = [],
    maxRangeCm = 25000,
    maxTargets = 48,
} = {}) {
    if (!actorPos || !Array.isArray(players)) return [];
    const areaLower = actorAreaId ? String(actorAreaId).toLowerCase() : null;
    const range = Math.max(500, Number(maxRangeCm) || 25000);
    const limit = Math.max(1, Math.min(100, Math.trunc(Number(maxTargets) || 48)));
    const targets = [];

    for (const p of players) {
        if (!p || Number(p.playerId) === Number(actorId)) continue;
        if (Number(p.virtualWorld || 0) !== Number(actorVirtualWorld || 0)) continue;
        if (areaLower && p.areaId && String(p.areaId).toLowerCase() !== areaLower) continue;
        if (!p.position) continue;

        const dist = distanceCm(actorPos, p.position);
        if (!Number.isFinite(dist) || dist > range) continue;

        targets.push({
            playerId: Number(p.playerId),
            characterId: p.characterId ? Number(p.characterId) : null,
            nickname: String(p.nickname || `Jogador ${p.playerId}`),
            characterName: String(p.characterName || p.nickname || `Bruxo #${p.playerId}`),
            house: p.house ? String(p.house).toLowerCase() : null,
            houseLabel: p.house ? (HOUSE_LABELS_PT[String(p.house).toLowerCase()] || p.house) : 'Sem Casa',
            position: {
                x: round2(p.position.x),
                y: round2(p.position.y),
                z: round2(p.position.z),
            },
            distanceCm: Math.round(dist),
            distanceMeters: round2(dist / 100),
        });
    }

    targets.sort((a, b) => a.distanceCm - b.distanceCm || a.playerId - b.playerId);
    return targets.slice(0, limit);
}

/**
 * Formata resumo seguro de jogador para a lista do painel administrativo.
 */
function formatAdminPlayerRow({
    playerId,
    nickname,
    ping = 0,
    accountId = null,
    discordId = null,
    roleKey = 'user',
    roleLabel = null,
    character = null,
    house = null,
    virtualWorld = 0,
    areaId = null,
    position = null,
    dead = false,
    godActive = false,
    noclipActive = false,
    wallLinesActive = false,
    isSelf = false,
} = {}) {
    const houseSlug = house ? String(house).toLowerCase() : null;
    const normalizedRole = normalizeRoleKey(roleKey);
    return {
        playerId: Number(playerId),
        nickname: String(nickname || `Jogador ${playerId}`),
        ping: Math.max(0, Math.trunc(Number(ping) || 0)),
        accountId: accountId ? Number(accountId) : null,
        discordId: discordId ? String(discordId) : null,
        roleKey: normalizedRole,
        roleLabel: roleLabel ? String(roleLabel) : (ROLE_LABEL_BY_KEY.get(normalizedRole) || 'Usuário'),
        characterId: character?.id ? Number(character.id) : null,
        characterName: character?.name ? String(character.name) : null,
        house: houseSlug,
        houseLabel: houseSlug ? (HOUSE_LABELS_PT[houseSlug] || houseSlug) : 'Sem Casa',
        virtualWorld: Math.trunc(Number(virtualWorld) || 0),
        areaId: areaId ? String(areaId) : null,
        position: position
            ? { x: round2(position.x), y: round2(position.y), z: round2(position.z) }
            : null,
        dead: Boolean(dead),
        godActive: Boolean(godActive),
        noclipActive: Boolean(noclipActive),
        wallLinesActive: Boolean(wallLinesActive),
        isSelf: Boolean(isSelf),
    };
}

/**
 * Normaliza visão de inventário do jogador alvo para o modo Inspec (somente leitura).
 */
function buildInventoryInspectionView({
    targetPlayer,
    inventoryView = null,
    nativeRows = [],
    galleons = null,
    wand = null,
} = {}) {
    const customList = Array.isArray(inventoryView?.custom)
        ? inventoryView.custom.map((item) => ({
            source: 'custom',
            slot: Number(item.slot) || 0,
            name: String(item.name || ''),
            label: String(item.label || item.name || 'Item'),
            category: String(item.category || 'Geral'),
            amount: Number(item.amount) || 1,
            weight: round4(item.weight),
            metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {},
        }))
        : [];

    const fallbackNative = Array.isArray(inventoryView?.native) ? inventoryView.native : [];
    const rawNative = Array.isArray(nativeRows) && nativeRows.length ? nativeRows : fallbackNative;
    const nativeList = rawNative.map((item) => ({
        source: 'native',
        itemId: String(item.itemId || item.name || ''),
        label: String(item.label || item.itemId || item.name || 'Item Nativo'),
        holder: String(item.holder || 'Gear'),
        amount: Number(item.amount ?? item.count) || 1,
        variation: item.variation ? String(item.variation) : '',
        equipped: Boolean(item.equipped),
        identified: item.identified !== false,
        category: String(item.category || item.kind || 'Nativo'),
    }));

    return {
        target: targetPlayer || null,
        summary: {
            containerLabel: inventoryView?.container?.label || 'Inventário',
            usedSlots: Number(inventoryView?.usedSlots) || customList.length,
            totalSlots: Number(inventoryView?.container?.slots) || 0,
            weight: round2(inventoryView?.weight),
            maxWeight: round2(inventoryView?.container?.maxWeight),
            customCount: customList.length,
            nativeCount: nativeList.length,
            galleons: galleons !== null && galleons !== undefined ? Number(galleons) : null,
            wandSummary: wand?.wood
                ? `${wand.wood} · ${wand.core || '-'} · ${wand.length || '-'}`
                : null,
        },
        custom: customList,
        native: nativeList,
    };
}

/**
 * Valida pré-condições de teleporte administrativo entre dois jogadores.
 */
function planAdminTeleport({
    mode = 'to',
    actor,
    target,
    offset = { x: 100, y: 0, z: 45 },
} = {}) {
    if (!actor || !target) {
        return { ok: false, reason: 'Jogador de origem ou destino indisponível.' };
    }
    if (Number(actor.playerId) === Number(target.playerId)) {
        return {
            ok: false,
            reason: mode === 'me'
                ? 'Você não pode teleportar a si mesmo.'
                : 'Você já está na sua própria posição.',
        };
    }
    if (Number(actor.virtualWorld || 0) !== Number(target.virtualWorld || 0)) {
        return {
            ok: false,
            reason: `Virtual World incompatível (Staff VW ${actor.virtualWorld || 0} vs Alvo VW ${target.virtualWorld || 0}).`,
        };
    }
    if (actor.areaId && target.areaId && String(actor.areaId).toLowerCase() !== String(target.areaId).toLowerCase()) {
        return {
            ok: false,
            reason: `Áreas incompatíveis (${actor.areaId} vs ${target.areaId}).`,
        };
    }

    const anchor = mode === 'me' ? actor.position : target.position;
    if (!anchor || !Number.isFinite(Number(anchor.x)) || !Number.isFinite(Number(anchor.y)) || !Number.isFinite(Number(anchor.z))) {
        return { ok: false, reason: 'Coordenadas de destino indisponíveis no servidor.' };
    }

    return {
        ok: true,
        mover: mode === 'me' ? 'target' : 'actor',
        destination: {
            x: round2(Number(anchor.x) + Number(offset?.x || 0)),
            y: round2(Number(anchor.y) + Number(offset?.y || 0)),
            z: round2(Number(anchor.z) + Number(offset?.z || 0)),
        },
    };
}

/**
 * Faz parsing seguro de coordenadas vindas de objeto {x,y,z} ou texto ("x, y, z" / JSON).
 */
function parseCoordinatesInput(raw, { inMeters = false } = {}) {
    let x;
    let y;
    let z;

    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const pos = raw.position && typeof raw.position === 'object' ? raw.position : raw;
        x = Number(pos.x);
        y = Number(pos.y);
        z = Number(pos.z);
    } else if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return { ok: false, reason: 'Informe as coordenadas X, Y e Z.' };
        if (trimmed.startsWith('{')) {
            try {
                return parseCoordinatesInput(JSON.parse(trimmed), { inMeters });
            } catch (_) {
                return { ok: false, reason: 'JSON de coordenadas inválido.' };
            }
        }
        const parts = trimmed.split(/[\s,;]+/).filter(Boolean);
        if (parts.length < 3) {
            return { ok: false, reason: 'Informe os 3 eixos (X, Y e Z).' };
        }
        x = Number(parts[0]);
        y = Number(parts[1]);
        z = Number(parts[2]);
    } else {
        return { ok: false, reason: 'Formato de coordenadas inválido.' };
    }

    if (![x, y, z].every(Number.isFinite)) {
        return { ok: false, reason: 'X, Y e Z precisam ser números finitos válidos.' };
    }

    const scale = inMeters ? 100 : 1;
    const maxAbs = 50000000;
    const fx = round2(x * scale);
    const fy = round2(y * scale);
    const fz = round2(z * scale);

    if (Math.abs(fx) > maxAbs || Math.abs(fy) > maxAbs || Math.abs(fz) > maxAbs) {
        return { ok: false, reason: 'Coordenadas fora dos limites seguros do mundo.' };
    }

    return {
        ok: true,
        destination: { x: fx, y: fy, z: fz },
    };
}

/**
 * Valida marcação do mapa do jogo (waypoint) para teleporte administrativo.
 */
function planWaypointTeleport({ actorAreaId = null, waypoint = null } = {}) {
    if (!waypoint || typeof waypoint !== 'object') {
        return {
            ok: false,
            reason: 'Nenhuma marcação ativa encontrada no mapa do jogo. Marque um ponto no mapa primeiro.',
        };
    }

    const x = Number(waypoint.x);
    const y = Number(waypoint.y);
    const z = Number(waypoint.z);
    if (![x, y, z].every(Number.isFinite)) {
        return { ok: false, reason: 'A marcação no mapa não possui coordenadas válidas.' };
    }

    if (actorAreaId && waypoint.areaId && String(actorAreaId).toLowerCase() !== String(waypoint.areaId).toLowerCase()) {
        return {
            ok: false,
            reason: `A marcação pertence a outra área (${waypoint.areaId}; você está em ${actorAreaId}).`,
        };
    }

    return {
        ok: true,
        destination: {
            x: round2(x),
            y: round2(y),
            z: round2(z),
        },
        targetLabel: waypoint.target ? String(waypoint.target) : null,
    };
}

function normalizePositionObject(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (![x, y, z].every(Number.isFinite)) return null;
    return {
        x: round2(x),
        y: round2(y),
        z: round2(z),
    };
}

function formatCoordSummary(preset) {
    if (preset.method === 'place' && preset.place) {
        return `Place · ${preset.place}`;
    }
    if (preset.method === 'fastTravel' && preset.fastTravelId) {
        return `FastTravel · ${preset.fastTravelId}`;
    }
    if (preset.position) {
        const yawPart = Number.isFinite(preset.yaw) ? ` · Yaw ${preset.yaw}°` : '';
        return `X ${preset.position.x} · Y ${preset.position.y} · Z ${preset.position.z}${yawPart}`;
    }
    if (preset.referencePosition) {
        return `PlayerStart · Ref (${preset.referencePosition.x}, ${preset.referencePosition.y}, ${preset.referencePosition.z})`;
    }
    return preset.playerStart ? `PlayerStart · ${preset.playerStart}` : 'PlayerStart padrão do nível';
}

function normalizeTeleportPreset(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim();
    const name = String(raw.name || '').trim();
    if (!id || !name) return null;

    const method = raw.method === 'place' || raw.method === 'fastTravel' ? raw.method : 'map';
    const map = raw.map ? String(raw.map).trim() : null;
    const place = raw.place ? String(raw.place).trim() : null;
    const fastTravelId = raw.fastTravelId ? String(raw.fastTravelId).trim() : null;
    if (method === 'map' && !map) return null;
    if (method === 'place' && !place) return null;
    if (method === 'fastTravel' && !fastTravelId) return null;

    const position = normalizePositionObject(raw.position);
    const referencePosition = normalizePositionObject(raw.referencePosition);
    const hasRawYaw = raw.yaw !== null && raw.yaw !== undefined && raw.yaw !== '';
    const yaw = hasRawYaw && Number.isFinite(Number(raw.yaw)) ? round2(Number(raw.yaw)) : null;
    const levels = Array.isArray(raw.levels)
        ? raw.levels.map((l) => String(l || '').trim()).filter(Boolean)
        : [];
    const tags = Array.isArray(raw.tags)
        ? raw.tags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean)
        : [];

    let requiresMod = null;
    if (raw.requiresMod && typeof raw.requiresMod === 'object' && raw.requiresMod.id) {
        requiresMod = {
            provider: String(raw.requiresMod.provider || 'curseforge').trim(),
            id: String(raw.requiresMod.id).trim(),
            label: String(raw.requiresMod.label || `Mod #${raw.requiresMod.id}`).trim(),
        };
    }

    const normalized = {
        id,
        name,
        category: String(raw.category || 'special').trim().toLowerCase(),
        categoryLabel: String(raw.categoryLabel || 'Especiais').trim(),
        subtitle: String(raw.subtitle || '').trim(),
        method,
        areaId: raw.areaId ? String(raw.areaId).trim() : null,
        map,
        place,
        fastTravelId,
        position,
        referencePosition,
        yaw,
        playerStart: raw.playerStart ? String(raw.playerStart).trim() : null,
        usePlayerStart: Boolean(raw.usePlayerStart) || !position,
        levels,
        isReturnHome: raw.isReturnHome === true,
        requiresMod,
        tags,
    };
    normalized.coordSummary = formatCoordSummary(normalized);
    return normalized;
}

function listTeleportDestinations(catalog = []) {
    if (!Array.isArray(catalog)) return [];
    const seen = new Set();
    const out = [];
    for (const item of catalog) {
        const normalized = normalizeTeleportPreset(item);
        if (!normalized || seen.has(normalized.id)) continue;
        seen.add(normalized.id);
        out.push(normalized);
    }
    return out;
}

function foldSearchText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function resolveTeleportPreset(catalog, query) {
    const list = listTeleportDestinations(catalog);
    const needle = foldSearchText(query);
    if (!needle) return null;

    const exactId = list.find((p) => foldSearchText(p.id) === needle);
    if (exactId) return exactId;

    const exactArea = list.find((p) => (p.areaId && foldSearchText(p.areaId) === needle) || (p.place && foldSearchText(p.place) === needle));
    if (exactArea) return exactArea;

    return list.find((p) => {
        if (foldSearchText(p.name).includes(needle)) return true;
        if (foldSearchText(p.id).includes(needle)) return true;
        if (p.areaId && foldSearchText(p.areaId).includes(needle)) return true;
        return p.tags.some((t) => foldSearchText(t).includes(needle));
    }) || null;
}

function planWorldTeleportAction({ preset, targetAreaId = null }) {
    const normalized = normalizeTeleportPreset(preset);
    if (!normalized) {
        return { ok: false, reason: 'Destino de teleporte inválido ou não encontrado.' };
    }

    if (normalized.method === 'place') {
        return {
            ok: true,
            mode: 'place',
            preset: normalized,
            place: normalized.place,
            targetAreaId: normalized.areaId,
        };
    }

    if (normalized.method === 'fastTravel') {
        return {
            ok: true,
            mode: 'fastTravel',
            preset: normalized,
            fastTravelId: normalized.fastTravelId,
            targetAreaId: normalized.areaId,
        };
    }

    const currentArea = targetAreaId ? String(targetAreaId).trim().toLowerCase() : null;
    const destArea = normalized.areaId ? normalized.areaId.toLowerCase() : null;

    if (currentArea && destArea && currentArea === destArea && normalized.position && !normalized.usePlayerStart) {
        return {
            ok: true,
            mode: 'teleport',
            preset: normalized,
            destination: { ...normalized.position },
            yaw: normalized.yaw,
            targetAreaId: normalized.areaId,
        };
    }

    const travelOptions = {};
    if (normalized.position && !normalized.usePlayerStart) {
        travelOptions.position = { ...normalized.position };
        if (normalized.yaw !== null && normalized.yaw !== undefined && Number.isFinite(normalized.yaw)) {
            travelOptions.yaw = normalized.yaw;
        }
    }
    if (normalized.playerStart) {
        travelOptions.playerStart = normalized.playerStart;
    }
    if (normalized.levels.length > 0) {
        travelOptions.levels = [...normalized.levels];
    }

    return {
        ok: true,
        mode: 'map',
        preset: normalized,
        map: normalized.map,
        options: travelOptions,
        targetAreaId: normalized.areaId,
    };
}

function describeMapTravelFailure(status, preset = null) {
    const code = Number(status);
    const modHint = preset?.requiresMod
        ? ` (${preset.requiresMod.label} — verifique se o mod está instalado em server.json e no cliente)`
        : '';
    if (code === 1) return 'Uma nova viagem de mapa substituiu o teleporte anterior.';
    if (code === 2) return `O cliente não conseguiu iniciar o carregamento de ${preset?.name || 'destino'}.`;
    if (code === 3) return `Mapa não encontrado ou mod ausente no cliente${modHint}.`;
    if (code === 4) return `Tempo limite excedido aguardando o jogador entrar em ${preset?.name || 'destino'}.`;
    if (code === 5) return 'O carregamento terminou em um mapa diferente do solicitado.';
    if (code === 6) return 'O jogador chegou ao mapa base, mas um subnível complementar falhou ao carregar.';
    return `Falha ao viajar para o mapa (status ${Number.isFinite(code) ? code : 'desconhecido'}).`;
}

function describeFastTravelFailure(status) {
    const code = Number(status);
    if (code === 1) return 'Chama de Flu / destino rápido inválido ou indisponível.';
    if (code === 2) return 'Viagem rápida bloqueada no momento para o personagem.';
    if (code === 3) return 'Falha do cliente durante a transição de viagem rápida.';
    if (code === 4) return 'Tempo limite excedido na viagem rápida.';
    return `Falha na viagem rápida (status ${Number.isFinite(code) ? code : 'desconhecido'}).`;
}

function mergeTeleportPresetsWithLocations(catalog = [], centralLocations = {}) {
    const presets = centralLocations?.adminPresets;
    const base = Array.isArray(catalog) ? catalog.map((item) => ({ ...item })) : [];
    if (!presets || typeof presets !== 'object') return base;

    const byId = new Map();
    for (let i = 0; i < base.length; i += 1) {
        const id = String(base[i]?.id || '').trim().toLowerCase();
        if (id) byId.set(id, i);
    }

    for (const [presetId, override] of Object.entries(presets)) {
        if (!override || typeof override !== 'object') continue;
        const key = String(presetId).trim().toLowerCase();
        if (!key) continue;
        if (byId.has(key)) {
            const idx = byId.get(key);
            base[idx] = { ...base[idx], ...override, id: base[idx].id || presetId };
        } else {
            byId.set(key, base.length);
            base.push({ id: presetId, ...override });
        }
    }
    return base;
}

const HIDDEN_TECHNICAL_SPELLS = new Set([
    'aimmode',
    'ampushaoe',
    'animagusform',
    'apparition',
    'conjuration',
    'finisherambosskiller',
    'finisherblackparticleexplode',
    'finisherdeepfreeze',
    'finisherfierysend',
    'finisherfirestorm',
    'finisherlightningstorm',
    'finishers',
    'finisherscarabburst',
    'finishersuperslams',
    'mechanic_apparateblink',
    'parrycounter',
    'transformationoverland',
    'vanishment',
    'alohomora_l2',
    'alohomora_l3',
]);

const EXTRA_SPELL_META = Object.freeze({
    alohomora: { name: 'Alohomora', category: 'Utilitária', description: 'Destranca fechaduras e portas encantadas.' },
    wingardium: { name: 'Wingardium Leviosa', category: 'Força', description: 'Ergue e manipula objetos pesados no ar.' },
    transformation: { name: 'Transfiguração', category: 'Controle', description: 'Transforma objetos ou oponentes à frente do bruxo.' },
    expectopatronum: { name: 'Expecto Patronum', category: 'Defesa', description: 'Conjura um Patrono prateado para repelir Dementadores.' },
    episkey: { name: 'Episkey', category: 'Utilitária', description: 'Feitiço de cura leve para ferimentos imediatos.' },
    aguamenti: { name: 'Aguamenti', category: 'Utilitária', description: 'Produz um jato de água limpa da ponta da varinha.' },
    avadakedavra: { name: 'Avada Kedavra', category: 'Imperdoáveis', description: 'A Maldição da Morte.' },
    crucio: { name: 'Crucio', category: 'Imperdoáveis', description: 'A Maldição Cruciatus.' },
    imperius: { name: 'Imperio', category: 'Imperdoáveis', description: 'A Maldição Imperius.' },
    confundo: { name: 'Confundo', category: 'Controle', description: 'Causa desorientação e confusão mental ao alvo.' },
    engorgio: { name: 'Engorgio', category: 'Utilitária', description: 'Aumenta o tamanho físico do alvo atingido.' },
    reducio: { name: 'Reducio', category: 'Utilitária', description: 'Encolhe objetos ampliados de volta ao porte reduzido.' },
    petrificus: { name: 'Petrificus Totalus', category: 'Controle', description: 'Imobiliza completamente o corpo do oponente.' },
    silencio: { name: 'Silencio', category: 'Controle', description: 'Silencia instantaneamente o alvo conjurado.' },
    obliviate: { name: 'Obliviate', category: 'Avançada', description: 'Altera ou apaga memórias recentes.' },
    expulso: { name: 'Expulso', category: 'Dano', description: 'Explosão arcana de impacto direto.' },
    incarcerous: { name: 'Incarcerous', category: 'Controle', description: 'Amarra o oponente com cordas mágicas.' },
    finite: { name: 'Finite Incantatem', category: 'Defesa', description: 'Dissipa encantamentos e efeitos mágicos menores.' },
    oppugno: { name: 'Oppugno', category: 'Dano', description: 'Arremessa objetos conjurados contra o alvo.' },
    fiendfyre: { name: 'Fogomaldito', category: 'Avançada', description: 'Chamas amaldiçoadas extremamente instáveis.' },
});

function buildAdminSpellCatalog({
    viccsCatalog = [],
    hmpCatalog = [],
} = {}) {
    const byLower = new Map();

    const addEntry = (raw, fromHmp = false) => {
        const id = String(raw?.id || raw?.name || '').trim();
        if (!id) return;
        const lower = id.toLowerCase();
        if (fromHmp && HIDDEN_TECHNICAL_SPELLS.has(lower) && !byLower.has(lower)) {
            return;
        }
        const extra = EXTRA_SPELL_META[lower] || {};
        const prev = byLower.get(lower);
        if (prev) {
            if (!prev.icon && raw?.icon) prev.icon = String(raw.icon);
            if (!prev.manaCost && Number(raw?.manaCost) > 0) prev.manaCost = Number(raw.manaCost);
            if (!prev.cooldownSeconds && Number(raw?.cooldownSeconds) > 0) prev.cooldownSeconds = Number(raw.cooldownSeconds);
            return;
        }
        const slugIcon = lower === 'arrestomomentum' ? 'arresto_momentum' : lower;
        byLower.set(lower, {
            id,
            name: String(raw?.label || raw?.name || extra.name || id),
            category: String(raw?.category || extra.category || 'Avançada'),
            description: String(raw?.description || extra.description || 'Feitiço disponível no catálogo do mundo mágico.'),
            manaCost: Number(raw?.manaCost) || 0,
            cooldownSeconds: Number(raw?.cooldownSeconds) || 0,
            isToggle: Boolean(raw?.isToggle),
            icon: raw?.icon ? String(raw.icon) : `fw://resources/viccs-ui/ui/assets/hl/spells/${slugIcon}.png`,
        });
    };

    for (const s of Array.isArray(viccsCatalog) ? viccsCatalog : []) addEntry(s, false);
    for (const h of Array.isArray(hmpCatalog) ? hmpCatalog : []) addEntry(h, true);

    return [...byLower.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function normalizeBuilderPin(rawPin, pinLength = 4) {
    const clean = String(rawPin ?? '').trim();
    const len = Math.max(4, Math.min(8, Math.trunc(Number(pinLength) || 4)));
    const re = new RegExp(`^\\d{${len}}$`);
    if (!re.test(clean)) return '';
    return clean;
}

function safeEqualText(a, b) {
    const bufA = Buffer.from(String(a ?? ''), 'utf8');
    const bufB = Buffer.from(String(b ?? ''), 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function hashBuilderPasscode(rawPin, saltHex = null, pinLength = 4) {
    const normalized = normalizeBuilderPin(rawPin, pinLength);
    if (!normalized) {
        throw new Error(`PIN inválido: esperado ${pinLength} dígitos numéricos.`);
    }
    const salt = saltHex ? String(saltHex).trim().toLowerCase() : crypto.randomBytes(16).toString('hex');
    if (!/^[a-f0-9]{16,64}$/.test(salt)) {
        throw new Error('Salt inválido para hash de PIN.');
    }
    const derived = crypto.scryptSync(normalized, Buffer.from(salt, 'hex'), 32).toString('hex');
    return `scrypt:${salt}:${derived}`;
}

function verifyHashedBuilderPasscode(normalizedPin, encodedHash) {
    const raw = String(encodedHash ?? '').trim();
    const match = /^scrypt:([a-f0-9]{16,64}):([a-f0-9]{64})$/i.exec(raw);
    if (!match) return false;
    try {
        const saltBuf = Buffer.from(match[1], 'hex');
        const expectedBuf = Buffer.from(match[2], 'hex');
        const actualBuf = crypto.scryptSync(normalizedPin, saltBuf, expectedBuf.length);
        return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch (_) {
        return false;
    }
}

function verifyBuilderPasscode({
    pin,
    configuredPasscodes = [],
    configuredPasscodeHashes = [],
    approvedPersonalPins = [],
    pinLength = 4,
} = {}) {
    const normalizedPin = normalizeBuilderPin(pin, pinLength);
    if (!normalizedPin) {
        return { ok: false, reason: `A senha deve conter exatamente ${pinLength} dígitos numéricos.` };
    }

    const hashList = Array.isArray(configuredPasscodeHashes) ? configuredPasscodeHashes : [];
    for (const encoded of hashList) {
        if (verifyHashedBuilderPasscode(normalizedPin, encoded)) {
            return { ok: true, source: 'config_hash' };
        }
    }

    const globalList = (Array.isArray(configuredPasscodes) ? configuredPasscodes : [])
        .map((c) => normalizeBuilderPin(c, pinLength))
        .filter(Boolean);
    for (const candidate of globalList) {
        if (safeEqualText(normalizedPin, candidate)) {
            return { ok: true, source: 'config_passcode' };
        }
    }

    const personalList = (Array.isArray(approvedPersonalPins) ? approvedPersonalPins : [])
        .map((c) => normalizeBuilderPin(c, pinLength))
        .filter(Boolean);
    for (const candidate of personalList) {
        if (safeEqualText(normalizedPin, candidate)) {
            return { ok: true, source: 'approved_request' };
        }
    }

    return { ok: false, reason: 'Senha incorreta. Solicite acesso ou peça confirmação ao Super Admin.' };
}

function buildBuilderAccessRequestRecord({
    playerId = null,
    accountId = null,
    accountName = 'Equipe',
    characterId = null,
    characterName = null,
    houseLabel = 'Sem Casa',
    roleKey = 'mod',
    roleLabel = 'Moderador',
    requestedPin = '',
    reason = '',
    pinLength = 4,
} = {}) {
    const pin = normalizeBuilderPin(requestedPin, pinLength);
    if (!pin) {
        return { ok: false, reason: `Escolha uma senha numérica de ${pinLength} dígitos para cadastrar.` };
    }
    const cleanReason = String(reason ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 220);
    return {
        ok: true,
        record: {
            playerId: Number.isSafeInteger(Number(playerId)) ? Number(playerId) : null,
            accountId: Number.isSafeInteger(Number(accountId)) ? Number(accountId) : null,
            accountName: String(accountName || 'Equipe').trim().slice(0, 120) || 'Equipe',
            characterId: Number.isSafeInteger(Number(characterId)) ? Number(characterId) : null,
            characterName: characterName ? String(characterName).trim().slice(0, 120) : null,
            houseLabel: String(houseLabel || 'Sem Casa').trim().slice(0, 64),
            roleKey: String(roleKey || 'mod').trim().slice(0, 48),
            roleLabel: String(roleLabel || 'Equipe').trim().slice(0, 64),
            requestedPin: pin,
            reason: cleanReason || 'Solicitou acesso ao Build Mode pelo painel F4.',
            status: 'pending',
        },
    };
}

function normalizeGringottsAmount(rawAmount) {
    const num = Math.trunc(Number(rawAmount));
    if (!Number.isFinite(num) || num <= 0) {
        return { ok: false, reason: 'Informe uma quantidade inteira positiva de Galeões.' };
    }
    if (num > 1000000) {
        return { ok: false, reason: 'O limite por operação de Gringotts é de 1.000.000 Galeões.' };
    }
    return { ok: true, amount: num };
}

function validateGringottsOperation({ operation, amount, currentBalance = 0 } = {}) {
    const op = String(operation || '').trim().toLowerCase();
    if (op !== 'credit' && op !== 'debit' && op !== 'give' && op !== 'take') {
        return { ok: false, reason: 'Operação bancária inválida.' };
    }
    const amtRes = normalizeGringottsAmount(amount);
    if (!amtRes.ok) return amtRes;
    const isDebit = op === 'debit' || op === 'take';
    const bal = Math.max(0, Math.floor(Number(currentBalance) || 0));
    if (isDebit && bal < amtRes.amount) {
        return { ok: false, reason: `Saldo insuficiente no cofre (${bal} Galeões disponíveis).` };
    }
    return { ok: true, operation: isDebit ? 'debit' : 'credit', amount: amtRes.amount };
}

function formatGringottsCharacterRow({
    characterId,
    accountId = null,
    slot = null,
    name = '',
    house = null,
    balance = 0,
    bankAccountId = null,
    bankAccountNumber = null,
    bankStatus = 'active',
    online = false,
    playerId = null,
} = {}) {
    const rawSlug = String(house || '').trim().toLowerCase();
    const slug = Object.prototype.hasOwnProperty.call(HOUSE_LABELS_PT, rawSlug) ? rawSlug : null;
    return {
        characterId: Number(characterId),
        accountId: accountId !== null && accountId !== undefined ? Number(accountId) : null,
        slot: slot !== null && slot !== undefined ? Number(slot) : null,
        name: String(name || `Personagem #${characterId}`),
        house: slug,
        houseLabel: HOUSE_LABELS_PT[slug] || 'Sem Casa',
        balance: Math.max(0, Math.floor(Number(balance) || 0)),
        bankAccountId: bankAccountId !== null && bankAccountId !== undefined ? Number(bankAccountId) : null,
        bankAccountNumber: bankAccountNumber || (bankAccountId ? `GRG-${String(bankAccountId).padStart(6, '0')}` : null),
        bankStatus: String(bankStatus || 'active'),
        online: Boolean(online),
        playerId: playerId !== null && playerId !== undefined ? Number(playerId) : null,
    };
}

function resolveServerMaxPlayers(env = typeof ExecutionEnvironment !== 'undefined' ? ExecutionEnvironment : null) {
    const raw = Number(env?.maxPlayers);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return Math.floor(raw);
}

const RADIAL_ACTION_DEFS = Object.freeze([
    Object.freeze({ id: 'noclip', action: 'toggle-noclip', label: 'NoClip', capability: 'admin.noclip', group: 'powers', requiresTarget: false }),
    Object.freeze({ id: 'teleport-me', action: 'teleport-me', label: 'Teleportar alguém', capability: 'admin.teleport.me', group: 'teleport', requiresTarget: true }),
    Object.freeze({ id: 'teleport-to', action: 'teleport-to', label: 'Teleportar para alguém', capability: 'admin.teleport.to', group: 'teleport', requiresTarget: true }),
    Object.freeze({ id: 'teleport-preset', action: 'teleport-preset', label: 'Teleports rápidos', capability: 'admin.teleport.maps', group: 'teleport', requiresTarget: false }),
    Object.freeze({ id: 'gringotts-give', action: 'gringotts-give', label: 'Dar Galeões', capability: 'admin.gringotts.manage', group: 'economy', requiresTarget: true }),
    Object.freeze({ id: 'give-item', action: 'give-item', label: 'Dar itens', capability: 'admin.items.give', group: 'moderation', requiresTarget: true }),
    Object.freeze({ id: 'revive-player', action: 'revive-player', label: 'Reviver alguém', capability: 'admin.revive', group: 'vitals', requiresTarget: true }),
    Object.freeze({ id: 'heal-self', action: 'heal-player', label: 'Curar a si', capability: 'admin.heal', group: 'vitals', requiresTarget: false }),
    Object.freeze({ id: 'heal-player', action: 'heal-player', label: 'Curar alguém', capability: 'admin.heal', group: 'vitals', requiresTarget: true }),
    Object.freeze({ id: 'heal-all', action: 'heal-all', label: 'Curar todos', capability: 'admin.heal.all', group: 'vitals', requiresTarget: false }),
    Object.freeze({ id: 'open-builder', action: 'open-builder', label: 'Build Mode', capability: 'admin.panel', group: 'tools', requiresTarget: false }),
    Object.freeze({ id: 'open-quests-editor', action: 'open-quests-editor', label: 'Quest Editor', capability: 'admin.quests.manage', group: 'tools', requiresTarget: false }),
    Object.freeze({ id: 'open-polyzone', action: 'open-polyzone', label: 'PolyZone Studio', capability: 'admin.zones.manage', group: 'tools', requiresTarget: false, requireSuperAdmin: true }),
]);

function validateGiveItemRequest({
    targetId,
    itemId,
    quantity,
    reason,
    catalogIds,
} = {}) {
    const parsedTarget = typeof targetId === 'number'
        ? targetId
        : (typeof targetId === 'string' && /^\d+$/.test(targetId.trim()) ? Number(targetId.trim()) : NaN);
    if (!Number.isSafeInteger(parsedTarget) || parsedTarget <= 0) {
        return { ok: false, reason: 'Selecione um jogador alvo válido.' };
    }

    const cleanItemId = String(itemId ?? '').replace(/[\x00-\x1f\x7f]/g, '').trim();
    if (!cleanItemId) {
        return { ok: false, reason: 'Selecione um item válido do catálogo.' };
    }

    const parsedQty = typeof quantity === 'number'
        ? quantity
        : (typeof quantity === 'string' && /^\d+$/.test(quantity.trim()) ? Number(quantity.trim()) : NaN);
    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 99) {
        return { ok: false, reason: 'A quantidade deve ser um número inteiro entre 1 e 99.' };
    }

    const cleanReason = String(reason ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 180);
    if (cleanReason.length < 3) {
        return { ok: false, reason: 'Informe um motivo válido com pelo menos 3 caracteres.' };
    }

    let resolvedItemId = cleanItemId;
    if (catalogIds !== undefined && catalogIds !== null) {
        const rawList = catalogIds instanceof Set
            ? [...catalogIds]
            : (Array.isArray(catalogIds) ? catalogIds : []);
        if (rawList.length === 0) {
            return { ok: false, reason: 'Catálogo real de itens indisponível ou vazio no momento.' };
        }
        const byLower = new Map();
        for (const entry of rawList) {
            const idStr = String(entry ?? '').trim();
            if (idStr) byLower.set(idStr.toLowerCase(), idStr);
        }
        const canonical = byLower.get(cleanItemId.toLowerCase());
        if (!canonical) {
            return { ok: false, reason: `Item "${cleanItemId}" não existe no catálogo real de hmp-inventory.` };
        }
        resolvedItemId = canonical;
    }

    return {
        ok: true,
        targetId: parsedTarget,
        itemId: resolvedItemId,
        quantity: parsedQty,
        reason: cleanReason,
    };
}

function filterRadialActionsForAccess(access) {
    if (!access || !access.allowed) return [];
    const caps = Array.isArray(access.capabilities) ? access.capabilities : [];
    const capSet = new Set(caps);
    const hasWildcard = capSet.has('*');
    const isSuper = Boolean(access.isBootstrapped || access.roleKey === 'super_admin');
    return RADIAL_ACTION_DEFS
        .filter((def) => (hasWildcard || capSet.has(def.capability)) && (!def.requireSuperAdmin || isSuper))
        .map((def) => ({ ...def }));
}

module.exports = {
    ALL_CAPABILITIES,
    RADIAL_ACTION_DEFS,
    ROLE_OPTIONS,
    HOUSE_LABELS_PT,
    normalizeRoleKey,
    evaluateRoleChangePermission,
    buildAdminSpellCatalog,
    resolveStaffAccess,
    resolveServerMaxPlayers,
    validateGiveItemRequest,
    filterRadialActionsForAccess,
    buildCoordinatesPayload,
    distanceCm,
    buildWallLineTargets,
    formatAdminPlayerRow,
    buildInventoryInspectionView,
    planAdminTeleport,
    parseCoordinatesInput,
    planWaypointTeleport,
    normalizeTeleportPreset,
    listTeleportDestinations,
    resolveTeleportPreset,
    planWorldTeleportAction,
    describeMapTravelFailure,
    describeFastTravelFailure,
    mergeTeleportPresetsWithLocations,
    normalizeBuilderPin,
    hashBuilderPasscode,
    verifyHashedBuilderPasscode,
    verifyBuilderPasscode,
    buildBuilderAccessRequestRecord,
    normalizeGringottsAmount,
    validateGringottsOperation,
    formatGringottsCharacterRow,
};

