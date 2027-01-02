// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Profiles & Wands (Pure Logic)
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const BLOOD_LABELS = Object.freeze({
    'pure-blood': 'Sangue Puro',
    'half-blood': 'Mestiço',
    'muggle-born': 'Nascido Trouxa',
});

const HOUSE_LABELS = Object.freeze({
    gryffindor: 'Grifinória',
    slytherin: 'Sonserina',
    ravenclaw: 'Corvinal',
    hufflepuff: 'Lufa-Lufa',
});

const DORMITORY_LABELS = Object.freeze({
    wizard: 'Bruxo (Ala Masculina)',
    witch: 'Bruxa (Ala Feminina)',
});

/**
 * Resolve uma opção de cabo de varinha pelo ID, com fallback para o catálogo.
 * @param {string} handleId
 * @param {Array<object>} handles
 */
function resolveWandHandle(handleId, handles = []) {
    const cleanId = String(handleId || '').trim().toLowerCase();
    const found = handles.find((h) => String(h.id || '').toLowerCase() === cleanId);
    return found || handles[0] || {
        id: 'imperial-brown-gold',
        name: 'Imperial — Brown & Gold',
        family: 'Imperial',
        colorName: 'Mogno Real & Ouro 24k',
        cutoutUrl: 'fw://resources/viccs-ui/ui/assets/wands/cutouts/imperial-brown-gold.png',
        sketchUrl: 'fw://resources/viccs-ui/ui/assets/wands/sketches/Imperial_-_Brown_and_Gold_Field_Guide_sketch.webp',
    };
}

/**
 * Converte uma candidatura aprovada do Supabase (`character_applications`) para perfil VICCS.
 * @param {object} app
 * @param {object} configDefaults
 * @param {Array<object>} handles
 */
function normalizeApplicationToProfile(app, configDefaults = {}, handles = []) {
    if (!app || typeof app !== 'object') return null;

    const blood = BLOOD_LABELS[app.blood_status] ? app.blood_status : (configDefaults.defaultBloodStatus || 'half-blood');
    const dormitory = app.dormitory === 'witch' ? 'witch' : 'wizard';
    const handle = resolveWandHandle(app.wand_handle || configDefaults.defaultWand?.handleId, handles);
    const fullName = [app.first_name, app.last_name].filter(Boolean).join(' ').trim();
    const backstory = app.character_backstory ? String(app.character_backstory).slice(0, 100000) : '';
    const computedWords = backstory ? backstory.trim().split(/\s+/).filter(Boolean).length : 0;
    const wordCount = Math.max(0, Math.trunc(Number(app.word_count)) || computedWords);

    return {
        supabaseApplicationId: app.id ? String(app.id) : null,
        discordId: app.discord_id ? String(app.discord_id) : null,
        fullName: fullName || null,
        birthDate: app.birth_date ? String(app.birth_date).slice(0, 32) : '',
        birthPlace: app.birth_place ? String(app.birth_place).slice(0, 80) : (configDefaults.defaultBirthPlace || ''),
        bloodStatus: blood,
        dormitory,
        preferredHouse: HOUSE_LABELS[app.preferred_house] ? app.preferred_house : null,
        patronus: app.patronus ? String(app.patronus).slice(0, 80) : '',
        characterBackstory: backstory,
        wordCount,
        wand: {
            wood: String(app.wand_wood || configDefaults.defaultWand?.wood || 'Carvalho Inglês').slice(0, 64),
            core: String(app.wand_core || configDefaults.defaultWand?.core || 'Pena de Fênix').slice(0, 80),
            length: String(app.wand_length || configDefaults.defaultWand?.length || '11 polegadas').slice(0, 32),
            flexibility: String(app.wand_flexibility || configDefaults.defaultWand?.flexibility || 'Firme').slice(0, 48),
            handleId: handle.id,
        },
    };
}

/**
 * Normaliza os dados do modelo in-game escolhido no Olivaras (sem alterar a varinha canônica da ficha).
 */
function normalizeIngameWandModel(raw = {}, canonicalWand = {}) {
    const cleanStr = (val, fallback, maxLen) => {
        const s = String(val || '').trim();
        if (s) return s.slice(0, maxLen);
        const fb = String(fallback || '').trim();
        return fb ? fb.slice(0, maxLen) : '';
    };
    const styleId = cleanStr(raw.styleId || raw.style || raw.ingame_style_id, '', 96) || null;
    const wood = cleanStr(raw.wood || raw.ingame_wood, canonicalWand?.wood || 'Carvalho Inglês', 64);
    const core = cleanStr(raw.core || raw.ingame_core, canonicalWand?.core || 'Pena de Fênix', 80);
    const length = cleanStr(raw.length || raw.ingame_length, canonicalWand?.length || '11 polegadas', 32);
    const flexibility = cleanStr(raw.flexibility || raw.ingame_flexibility, canonicalWand?.flexibility || 'Firme', 48);
    return {
        styleId,
        wood,
        core,
        length,
        flexibility,
        markCompleted: Boolean(raw.markCompleted),
    };
}

const DEFAULT_SHARED_VIRTUAL_WORLD = 0;
const DEFAULT_CREATOR_VW_BASE = 10000;
const DEFAULT_EPHEMERAL_VW_MAX = 20000;

const DEFAULT_HEIGHT_PRESETS_CONFIG = Object.freeze({
    enabled: true,
    defaultPreset: 'adulto',
    minScale: 0.7,
    maxScale: 1.25,
    presets: Object.freeze({
        aluno: Object.freeze({ label: 'Aluno', scale: 0.85 }),
        adulto: Object.freeze({ label: 'Adulto', scale: 1.0 }),
    }),
});

/**
 * Normaliza e resolve o preset de altura/porte (aluno/adulto) a partir de config.
 */
function resolveHeightPreset(rawInput, heightConfig = {}) {
    const cfg = heightConfig && typeof heightConfig === 'object' ? heightConfig : {};
    const minScale = Number.isFinite(Number(cfg.minScale)) ? Math.max(0.4, Number(cfg.minScale)) : DEFAULT_HEIGHT_PRESETS_CONFIG.minScale;
    const maxScale = Number.isFinite(Number(cfg.maxScale)) ? Math.min(2.0, Math.max(minScale, Number(cfg.maxScale))) : DEFAULT_HEIGHT_PRESETS_CONFIG.maxScale;
    const clampScale = (value) => Math.round(Math.min(maxScale, Math.max(minScale, Number(value))) * 100) / 100;

    const rawPresets = cfg.presets && typeof cfg.presets === 'object' ? cfg.presets : DEFAULT_HEIGHT_PRESETS_CONFIG.presets;
    const entries = {};
    for (const [key, def] of Object.entries(rawPresets)) {
        const cleanKey = String(key || '').trim().toLowerCase();
        if (!cleanKey) continue;
        const scaleVal = Number(def?.scale);
        if (!Number.isFinite(scaleVal)) continue;
        entries[cleanKey] = {
            id: cleanKey,
            label: String(def?.label || cleanKey).trim().slice(0, 32) || cleanKey,
            scale: clampScale(scaleVal),
        };
    }
    if (!Object.keys(entries).length) {
        entries.aluno = { id: 'aluno', label: 'Aluno', scale: clampScale(0.85) };
        entries.adulto = { id: 'adulto', label: 'Adulto', scale: clampScale(1.0) };
    }

    const defaultKey = String(cfg.defaultPreset || DEFAULT_HEIGHT_PRESETS_CONFIG.defaultPreset).trim().toLowerCase();
    const fallback = entries[defaultKey] || entries.adulto || Object.values(entries)[0];

    if (typeof rawInput === 'number' && Number.isFinite(rawInput)) {
        const clamped = clampScale(rawInput);
        const match = Object.values(entries).find((p) => Math.abs(p.scale - clamped) < 0.01);
        return match || { id: fallback.id, label: fallback.label, scale: clamped };
    }

    const cleanRaw = String(rawInput?.preset || rawInput?.id || rawInput || '').trim().toLowerCase();
    const aliasMap = {
        student: 'aluno',
        estudante: 'aluno',
        jovem: 'aluno',
        child: 'aluno',
        adult: 'adulto',
        professor: 'adulto',
        default: defaultKey,
    };
    const resolvedKey = entries[cleanRaw] ? cleanRaw : (aliasMap[cleanRaw] && entries[aliasMap[cleanRaw]] ? aliasMap[cleanRaw] : '');
    if (resolvedKey && entries[resolvedKey]) {
        return { ...entries[resolvedKey] };
    }
    if (rawInput && typeof rawInput === 'object' && Number.isFinite(Number(rawInput.scale))) {
        const clamped = clampScale(rawInput.scale);
        const match = Object.values(entries).find((p) => Math.abs(p.scale - clamped) < 0.01);
        return match || { id: fallback.id, label: fallback.label, scale: clamped };
    }
    return { ...fallback };
}

/**
 * Retorna a lista pública de presets de altura configurados.
 */
function listHeightPresets(heightConfig = {}) {
    const cfg = heightConfig && typeof heightConfig === 'object' ? heightConfig : {};
    const rawPresets = cfg.presets && typeof cfg.presets === 'object' ? cfg.presets : DEFAULT_HEIGHT_PRESETS_CONFIG.presets;
    const keys = Object.keys(rawPresets);
    if (!keys.length) {
        return [
            resolveHeightPreset('aluno', cfg),
            resolveHeightPreset('adulto', cfg),
        ];
    }
    return keys.map((key) => resolveHeightPreset(key, cfg));
}

/**
 * Indica se um virtualWorld pertence à faixa efêmera isolada do creatorBackdrop (padrão 10000..19999).
 */
function isEphemeralCreatorWorld(virtualWorld, backdropConfig = {}) {
    const vw = Number(virtualWorld);
    if (!Number.isSafeInteger(vw) || vw <= 0) return false;
    const vwBase = Math.max(1000, Math.trunc(Number(backdropConfig?.virtualWorldBase) || DEFAULT_CREATOR_VW_BASE));
    const vwMax = Math.max(vwBase + 1000, Math.trunc(Number(backdropConfig?.ephemeralWorldMax) || DEFAULT_EPHEMERAL_VW_MAX));
    return vw >= vwBase && vw < vwMax;
}

/**
 * Resolve o virtualWorld seguro de retorno ao sair do creatorBackdrop,
 * impedindo herdar mundos isolados efêmeros (>= virtualWorldBase).
 */
function resolveRestoreVirtualWorld(rawVirtualWorld, backdropConfig = {}) {
    const sharedWorld = Number.isSafeInteger(Number(backdropConfig?.sharedVirtualWorld))
        ? Math.max(0, Math.trunc(Number(backdropConfig.sharedVirtualWorld)))
        : DEFAULT_SHARED_VIRTUAL_WORLD;
    const vwBase = Math.max(1000, Math.trunc(Number(backdropConfig?.virtualWorldBase) || DEFAULT_CREATOR_VW_BASE));
    const parsed = Number(rawVirtualWorld);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed >= vwBase) {
        return sharedWorld;
    }
    return parsed;
}

/**
 * Decide se um jogador em Londres deve convergir imediatamente para o mundo compartilhado.
 * Nunca interfere em estágios privados explícitos (creator ativo ou faixa >= ephemeralWorldMax, ex.: Olivaras 20000+).
 */
function shouldConvergeToSharedLondonWorld({
    areaId = '',
    currentVirtualWorld = 0,
    inCreator = false,
    inPrivateStage = false,
    backdropConfig = {},
} = {}) {
    const sharedWorld = Number.isSafeInteger(Number(backdropConfig?.sharedVirtualWorld))
        ? Math.max(0, Math.trunc(Number(backdropConfig.sharedVirtualWorld)))
        : DEFAULT_SHARED_VIRTUAL_WORLD;
    if (inCreator || inPrivateStage) {
        return { shouldConverge: false, targetVirtualWorld: sharedWorld, reason: 'isolated_stage_active' };
    }
    const cleanArea = String(areaId || '').trim();
    const expectedArea = String(backdropConfig?.areaId || '').trim();
    const isLondon = /sil_londondungeon/i.test(cleanArea)
        || (expectedArea && /sil_londondungeon/i.test(expectedArea) && cleanArea.toLowerCase() === expectedArea.toLowerCase());
    if (!isLondon) {
        return { shouldConverge: false, targetVirtualWorld: sharedWorld, reason: 'not_london' };
    }
    const currentVw = Number.isSafeInteger(Number(currentVirtualWorld)) ? Number(currentVirtualWorld) : 0;
    if (isEphemeralCreatorWorld(currentVw, backdropConfig)) {
        return { shouldConverge: true, targetVirtualWorld: sharedWorld, reason: 'stale_creator_virtual_world' };
    }
    return { shouldConverge: false, targetVirtualWorld: sharedWorld, reason: 'already_converged_or_external_stage' };
}

/**
 * Monta view-model seguro para o painel CEF `/ficha` e `/varinha`.
 */
function buildCharacterSheetViewModel({ character, profile, wand, house, handles = [], initialTab = 'sheet', heightConfig = {} }) {
    const activeHouse = HOUSE_LABELS[house] ? house : (profile?.house || null);
    const handle = resolveWandHandle(wand?.handleId || wand?.handle_id, handles);
    const rawStory = String(profile?.characterBackstory || profile?.character_backstory || '').trim();
    const backstoryExcerpt = rawStory
        ? (rawStory.length > 650 ? `${rawStory.slice(0, 650).trim()}...` : rawStory)
        : 'Crônica registrada aguardando sincronização ministerial.';
    const dormitory = profile?.dormitory === 'witch' ? 'witch' : 'wizard';
    const resolvedHeight = resolveHeightPreset(
        profile?.height_preset || profile?.heightPreset || (profile?.height_scale ?? profile?.heightScale),
        heightConfig,
    );

    return {
        initialTab: initialTab === 'wand' ? 'wand' : 'sheet',
        characterId: character?.id || profile?.characterId || 0,
        characterName: profile?.fullName || profile?.full_name || character?.name || 'Bruxo Sem Nome',
        house: activeHouse,
        houseLabel: activeHouse ? HOUSE_LABELS[activeHouse] : 'Ainda Não Selecionado',
        academicYear: Number(profile?.academicYear || profile?.academic_year || 1),
        bloodStatus: profile?.bloodStatus || profile?.blood_status || 'half-blood',
        bloodStatusLabel: BLOOD_LABELS[profile?.bloodStatus || profile?.blood_status] || 'Mestiço',
        dormitory,
        dormitoryLabel: DORMITORY_LABELS[dormitory] || 'Bruxo (Ala Masculina)',
        heightPreset: resolvedHeight.id,
        heightLabel: resolvedHeight.label,
        heightScale: resolvedHeight.scale,
        heightPresets: listHeightPresets(heightConfig),
        birthDate: profile?.birthDate || profile?.birth_date || 'Não informado',
        birthPlace: profile?.birthPlace || profile?.birth_place || 'Grã-Bretanha',
        patronus: profile?.patronus || 'Não manifestado',
        hatstall: Boolean(profile?.hatstall),
        wordCount: Number(profile?.wordCount || profile?.word_count || 0),
        fullBackstory: rawStory || 'Crônica registrada aguardando sincronização ministerial.',
        backstoryExcerpt,
        wand: {
            wood: wand?.wood || 'Carvalho Inglês',
            core: wand?.core || 'Pena de Fênix',
            length: wand?.length || '11 polegadas',
            flexibility: wand?.flexibility || 'Firme',
            handleId: handle.id,
            handleName: handle.name,
            handleFamily: handle.family,
            colorName: handle.colorName,
            cutoutUrl: handle.cutoutUrl,
            sketchUrl: handle.sketchUrl,
        },
        ingameWand: {
            styleId: wand?.ingame_style_id || wand?.ingameStyleId || null,
            wood: wand?.ingame_wood || wand?.ingameWood || wand?.wood || 'Carvalho Inglês',
            core: wand?.ingame_core || wand?.ingameCore || wand?.core || 'Pena de Fênix',
            length: wand?.ingame_length || wand?.ingameLength || wand?.length || '11 polegadas',
            flexibility: wand?.ingame_flexibility || wand?.ingameFlexibility || wand?.flexibility || 'Firme',
            ollivandersCompletedAt: wand?.ollivanders_completed_at || wand?.ollivandersCompletedAt || null,
        },
    };
}

/**
 * Extrai nome/sobrenome/dormitório e resumo completo da ficha aprovada no Supabase para o criador 3D.
 */
function buildCreatorPrefillFromApplication(approved, handles = []) {
    if (!approved || typeof approved !== 'object') return null;
    if (String(approved.status || '').trim().toLowerCase() === 'deleted' || approved.deleted_at) return null;

    let first = String(approved.first_name || '').trim();
    let last = String(approved.last_name || '').trim();

    if (!first && approved.character_name) {
        const parts = String(approved.character_name).trim().split(/\s+/).filter(Boolean);
        first = parts[0] || '';
        last = parts.slice(1).join(' ');
    }

    first = first.slice(0, 32);
    last = last.slice(0, 32);
    if (!first && !last) return null;

    const dormitory = approved.dormitory === 'witch' ? 'witch' : 'wizard';
    const handle = resolveWandHandle(approved.wand_handle, handles);
    const blood = BLOOD_LABELS[approved.blood_status] || 'Mestiço';
    const preferredHouseLabel = HOUSE_LABELS[approved.preferred_house] || null;
    const rawStory = String(approved.character_backstory || '').trim();
    const wordCount = Math.max(0, Math.trunc(Number(approved.word_count)) || (rawStory ? rawStory.split(/\s+/).filter(Boolean).length : 0));
    const backstoryExcerpt = rawStory
        ? (rawStory.length > 260 ? `${rawStory.slice(0, 257).trim()}...` : rawStory)
        : '';

    return {
        applicationId: approved.id ? String(approved.id) : null,
        first,
        last,
        dormitory,
        preferredHouse: approved.preferred_house || null,
        preferredHouseLabel,
        bloodStatus: approved.blood_status || 'half-blood',
        bloodStatusLabel: blood,
        birthDate: approved.birth_date || '',
        birthPlace: approved.birth_place || 'Grã-Bretanha',
        patronus: approved.patronus || 'Em despertar interior',
        wordCount,
        backstoryExcerpt,
        wand: {
            wood: approved.wand_wood || 'Carvalho Inglês',
            core: approved.wand_core || 'Pena de Fênix',
            length: approved.wand_length || '11 polegadas',
            flexibility: approved.wand_flexibility || 'Firme',
            handleName: handle.name,
            handleFamily: handle.family,
        },
    };
}

/**
 * Normaliza configuração opcional de câmera fixa do backdrop do criador.
 */
function normalizeCreatorCamera(rawCamera) {
    if (!rawCamera || typeof rawCamera !== 'object') return null;
    const pos = rawCamera.position && typeof rawCamera.position === 'object' ? rawCamera.position : null;
    const rot = rawCamera.rotation && typeof rawCamera.rotation === 'object' ? rawCamera.rotation : null;
    if (!pos && !rot) return null;
    const hasPos = pos
        && Number.isFinite(Number(pos.x))
        && Number.isFinite(Number(pos.y))
        && Number.isFinite(Number(pos.z));
    const hasRot = rot
        && Number.isFinite(Number(rot.pitch))
        && Number.isFinite(Number(rot.yaw))
        && Number.isFinite(Number(rot.roll));
    if (!hasPos && !hasRot) return null;
    return {
        position: hasPos ? { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) } : null,
        rotation: hasRot ? { pitch: Number(rot.pitch), yaw: Number(rot.yaw), roll: Number(rot.roll) } : null,
    };
}

/**
 * Planeja o deslocamento de backdrop iluminado ao abrir o Criador de Personagem.
 */
function planCreatorBackdropMove({ currentPosition = null, currentLocation = null, currentVirtualWorld = 0, playerId = 0, backdropConfig = {} } = {}) {
    if (!backdropConfig || backdropConfig.enabled === false) return null;

    const targetX = Number(backdropConfig.x);
    const targetY = Number(backdropConfig.y);
    const targetZ = Number(backdropConfig.z);
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY) || !Number.isFinite(targetZ)) return null;

    const areaId = String(currentLocation?.areaId || '').trim();
    const expectedArea = String(backdropConfig.areaId || 'Overland').trim();
    const isOverland = expectedArea.toLowerCase() === 'overland';
    const rawMap = backdropConfig.map !== undefined && backdropConfig.map !== null
        ? String(backdropConfig.map).trim()
        : '';
    // Nunca força viagem para Sil_LondonDungeon quando o destino for Overland.
    const expectedMap = rawMap
        || (expectedArea === 'Sil_LondonDungeon_DungeonMap' ? '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap' : '');
    const regionId = backdropConfig.regionId ? String(backdropConfig.regionId).trim() : null;
    const camera = normalizeCreatorCamera(backdropConfig.camera);
    const targetVirtualWorld = Number.isSafeInteger(Number(backdropConfig.virtualWorld)) && Number(backdropConfig.virtualWorld) >= 0
        ? Math.trunc(Number(backdropConfig.virtualWorld))
        : DEFAULT_SHARED_VIRTUAL_WORLD;
    const sameArea = !areaId
        ? isOverland
        : areaId.toLowerCase() === expectedArea.toLowerCase();

    const safeRestoreWorld = resolveRestoreVirtualWorld(currentVirtualWorld, backdropConfig);
    const saved = currentPosition && Number.isFinite(Number(currentPosition.x))
        ? {
            x: Number(currentPosition.x),
            y: Number(currentPosition.y),
            z: Number(currentPosition.z),
            yaw: Number.isFinite(Number(currentLocation?.yaw)) ? Number(currentLocation.yaw) : undefined,
            areaId: areaId || 'Overland',
            virtualWorld: safeRestoreWorld,
        }
        : null;

    const distSq = saved
        ? ((saved.x - targetX) ** 2 + (saved.y - targetY) ** 2 + (saved.z - targetZ) ** 2)
        : Infinity;

    const vwBase = Math.max(1000, Math.trunc(Number(backdropConfig.virtualWorldBase) || 10000));
    const pid = Math.max(1, Math.trunc(Number(playerId) || 1));
    const shouldTravelToMap = !sameArea && Boolean(expectedMap) && !(isOverland && !rawMap);

    return {
        saved,
        shouldTravelToMap,
        shouldTeleport: sameArea && distSq > (250 * 250),
        destination: {
            map: expectedMap || null,
            areaId: expectedArea,
            ...(regionId ? { regionId } : {}),
            x: targetX,
            y: targetY,
            z: targetZ,
            yaw: Number.isFinite(Number(backdropConfig.yaw)) ? Number(backdropConfig.yaw) : 105.66,
            virtualWorld: targetVirtualWorld,
            snapToGround: backdropConfig.snapToGround !== false,
            groundSnapDistance: Math.max(500, Number(backdropConfig.groundSnapDistance) || 2500),
            ...(camera ? { camera } : {}),
        },
        virtualWorld: targetVirtualWorld,
        creatorVirtualWorld: vwBase + pid,
    };
}

/**
 * Planeja patches nao-destrutivos para uniforme escolar / vestes da Casa sem duplicar ou apagar trajes equipados.
 */
function planHouseRobePatch({
    nativeRows = [],
    house = null,
    outfitItemId = 'Outfit_001_Basic',
    unaffiliatedOutfitItemId = 'Outfit_003_Basic',
    backItemId = null,
    neckItemId = null,
    force = false,
    allowUnaffiliated = false,
} = {}) {
    const rawNormalized = String(house || '').trim().toLowerCase();
    const sortedHouses = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];
    let normalizedHouse = null;
    if (sortedHouses.includes(rawNormalized)) {
        normalizedHouse = rawNormalized;
    } else if (rawNormalized === 'unaffiliated' || (allowUnaffiliated && !rawNormalized)) {
        normalizedHouse = 'unaffiliated';
    }

    if (!normalizedHouse) {
        return {
            ok: false,
            house: null,
            operations: [],
            items: [outfitItemId, backItemId].filter(Boolean),
            preservedCustomGear: false,
            alreadySynced: false,
            reason: 'Casa ainda não definida.',
        };
    }

    const rows = Array.isArray(nativeRows) ? nativeRows : [];
    const safeUnaffiliatedOutfit = String(unaffiliatedOutfitItemId || 'Outfit_003_Basic').trim() || 'Outfit_003_Basic';
    const rawOutfitId = String(outfitItemId || 'Outfit_001_Basic').trim();
    const outfitId = normalizedHouse === 'unaffiliated' && (!rawOutfitId || rawOutfitId === 'Outfit_001_Basic')
        ? safeUnaffiliatedOutfit
        : rawOutfitId;
    const backId = backItemId === null || backItemId === undefined
        ? (normalizedHouse === 'unaffiliated' ? '' : 'Back_001_Basic')
        : String(backItemId).trim();
    const neckId = neckItemId === null || neckItemId === undefined
        ? (normalizedHouse === 'unaffiliated' ? '' : 'Neck_001_Basic')
        : String(neckItemId).trim();

    let hasOutfitOwned = false;
    let hasBackOwned = false;
    let hasNeckOwned = false;
    let equippedOutfit = null;
    let equippedBack = null;
    let equippedNeck = null;

    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const id = String(row.itemId || '').trim();
        const holder = String(row.holder || '').trim();
        if (!id) continue;

        if (outfitId && id === outfitId) hasOutfitOwned = true;
        if (backId && id === backId) hasBackOwned = true;
        if (neckId && id === neckId) hasNeckOwned = true;

        if (row.equipped === true) {
            if (!equippedOutfit && (/outfit/i.test(holder) || /^Outfit_/i.test(id))) {
                equippedOutfit = id;
            }
            if (!equippedBack && (/back|robe|cloak/i.test(holder) || /^Back_/i.test(id))) {
                equippedBack = id;
            }
            if (!equippedNeck && (/neck|scarf/i.test(holder) || /^Neck_/i.test(id))) {
                equippedNeck = id;
            }
        }
    }

    const operations = [];
    const slotPairs = [
        ...(outfitId ? [{ itemId: outfitId, owned: hasOutfitOwned, equippedInSlot: equippedOutfit }] : []),
        ...(backId ? [{ itemId: backId, owned: hasBackOwned, equippedInSlot: equippedBack }] : []),
        ...(neckId ? [{ itemId: neckId, owned: hasNeckOwned, equippedInSlot: equippedNeck }] : []),
    ];

    for (const slot of slotPairs) {
        const otherGearEquipped = Boolean(slot.equippedInSlot && slot.equippedInSlot !== slot.itemId);
        const alreadyEquipped = slot.equippedInSlot === slot.itemId;
        const shouldEquip = Boolean(force || !slot.equippedInSlot);

        if (!slot.owned) {
            operations.push({
                op: 'give',
                itemId: slot.itemId,
                identified: true,
                equipped: shouldEquip,
            });
        } else if (!alreadyEquipped && (force || !otherGearEquipped)) {
            operations.push({
                op: 'equip',
                itemId: slot.itemId,
            });
        }
    }

    const preservedCustomGear = Boolean(
        !force && (
            (equippedOutfit && outfitId && equippedOutfit !== outfitId)
            || (equippedBack && backId && equippedBack !== backId)
            || (equippedNeck && neckId && equippedNeck !== neckId)
        ),
    );

    return {
        ok: true,
        house: normalizedHouse,
        operations,
        items: [outfitId, backId, neckId].filter(Boolean),
        preservedCustomGear,
        alreadySynced: operations.length === 0,
    };
}

const GEAR_SLOTS = Object.freeze(['Outfit', 'Back', 'Head', 'Neck', 'Hand', 'Face']);

function extractSlotItemEntry(slotVal) {
    if (!slotVal) return { itemId: null, variation: null };
    if (typeof slotVal === 'string') {
        const clean = slotVal.trim();
        return { itemId: clean || null, variation: null };
    }
    if (typeof slotVal === 'object') {
        const clean = String(slotVal.itemId || slotVal.id || '').trim();
        const variation = slotVal.variation ? String(slotVal.variation).trim() : null;
        return { itemId: clean || null, variation: variation || null };
    }
    return { itemId: null, variation: null };
}

function inferGearSlotFromRow(row = {}) {
    const holder = String(row.holder || '').trim();
    const id = String(row.itemId || '').trim();
    for (const slot of GEAR_SLOTS) {
        if (holder && holder.toLowerCase().startsWith(slot.toLowerCase())) return slot;
        if (id && id.toLowerCase().startsWith(`${slot.toLowerCase()}_`)) return slot;
    }
    return null;
}

/**
 * Monta snapshot autoritativo de todos os slots de roupa equipados no personagem.
 */
function buildGearSnapshotFromState({ equipped = null, nativeRows = [], allowUnverified = false } = {}) {
    const rows = Array.isArray(nativeRows) ? nativeRows : [];
    const rowBySlotAndId = new Map();
    const fallbackBySlot = {};
    let hoodUp = false;

    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const itemId = String(row.itemId || '').trim();
        const slot = inferGearSlotFromRow(row);
        if (!itemId || !slot) continue;
        rowBySlotAndId.set(`${slot}:${itemId}`, row);
        if (row.equipped === true && !fallbackBySlot[slot]) {
            fallbackBySlot[slot] = {
                itemId,
                variation: row.variation ? String(row.variation).trim() : null,
            };
            if (slot === 'Back' && row.hoodUp === true) hoodUp = true;
        }
    }

    const slots = {};
    const variations = {};
    const appearanceOverrides = {};
    const hasEquippedObj = Boolean(equipped && typeof equipped === 'object');
    const hasOwnedGearRows = rowBySlotAndId.size > 0;

    for (const slot of GEAR_SLOTS) {
        if (hasEquippedObj) {
            const parsed = extractSlotItemEntry(equipped[slot]);
            const matched = parsed.itemId ? rowBySlotAndId.get(`${slot}:${parsed.itemId}`) : null;
            // Nunca persiste gear fantasma do pawn padrao (ex.: coat sem posse real no inventario),
            // salvo quando allowUnverified=true (troca explicita via UI antes do host atualizar list())
            const isOwnedOrUnverified = Boolean(parsed.itemId && (allowUnverified || !hasOwnedGearRows || matched));
            slots[slot] = isOwnedOrUnverified ? parsed.itemId : null;
            if (isOwnedOrUnverified) {
                const variation = parsed.variation || (matched?.variation ? String(matched.variation).trim() : null);
                if (variation) variations[slot] = variation;
                const appOverride = matched?.appearanceOverride ? String(matched.appearanceOverride).trim() : null;
                if (appOverride) appearanceOverrides[slot] = appOverride;
                if (slot === 'Back' && matched?.hoodUp === true) hoodUp = true;
            }
        } else {
            const fb = fallbackBySlot[slot];
            slots[slot] = fb?.itemId || null;
            if (fb?.variation) variations[slot] = fb.variation;
            if (fb?.itemId) {
                const matchedFb = rowBySlotAndId.get(`${slot}:${fb.itemId}`);
                if (matchedFb?.appearanceOverride) appearanceOverrides[slot] = String(matchedFb.appearanceOverride).trim();
            }
        }
    }

    return {
        version: 1,
        slots,
        variations,
        appearanceOverrides,
        hoodUp,
        hasExplicitState: hasEquippedObj || hasOwnedGearRows,
        updatedAt: Date.now(),
    };
}

function extractGhostGearSlotsFromLook(look) {
    const slots = new Set();
    const list = Array.isArray(look?.gear) ? look.gear : [];
    for (const rawEntry of list) {
        const clean = String(rawEntry || '').trim();
        const match = /^(?:GA_)?(Outfit|Back|Head|Neck|Hand|Face)_/i.exec(clean);
        if (match) {
            const normalized = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
            slots.add(normalized);
            continue;
        }
        if (/^(?:SK_|M_|F_)?(?:Overcoat|Coat|Cloak|Mantle|Robe)/i.test(clean)) {
            slots.add('Back');
        }
    }
    return slots;
}

/**
 * Remove entradas fantasma de `look.gear` cujos slots estao vazios no snapshot/guarda-roupa salvo.
 */
function sanitizeLookGearWithSnapshot(look, snapshotSlots = null) {
    if (!look || typeof look !== 'object' || !snapshotSlots || typeof snapshotSlots !== 'object') {
        return { look, changed: false };
    }
    const rawGear = Array.isArray(look.gear) ? look.gear : null;
    let changed = false;
    let nextGear = rawGear;

    if (rawGear) {
        const filtered = [];
        for (const entry of rawGear) {
            const clean = String(entry || '').trim();
            const match = /^(?:GA_)?(Outfit|Back|Head|Neck|Hand|Face)_/i.exec(clean);
            if (match) {
                const slotName = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
                if (!snapshotSlots[slotName]) {
                    changed = true;
                    continue;
                }
            } else if (/^(?:SK_|M_|F_)?(?:Overcoat|Coat|Cloak|Mantle|Robe)/i.test(clean) && !snapshotSlots.Back) {
                changed = true;
                continue;
            }
            filtered.push(entry);
        }
        nextGear = filtered;
    }

    const nextHoodUp = !snapshotSlots.Back && look.hoodUp ? false : look.hoodUp;
    if (nextHoodUp !== look.hoodUp) changed = true;

    if (!changed) return { look, changed: false };
    return {
        look: {
            ...look,
            ...(nextGear ? { gear: nextGear } : {}),
            ...(nextHoodUp !== undefined ? { hoodUp: nextHoodUp } : {}),
        },
        changed: true,
    };
}

/**
 * Calcula patch exato para restaurar as roupas do logoff em cima de qualquer roupa padrao aplicada no spawn.
 */
function planGearRestorePatch({ savedSnapshot = null, currentEquipped = null, nativeRows = [], currentLook = null } = {}) {
    const snap = savedSnapshot && typeof savedSnapshot === 'object' ? savedSnapshot : null;
    if (!snap?.slots || typeof snap.slots !== 'object') {
        return { hasSavedGear: false, diff: {}, shouldApply: false, hoodUp: false };
    }

    const rows = Array.isArray(nativeRows) ? nativeRows : [];
    const ownedById = new Map();
    for (const row of rows) {
        const id = String(row?.itemId || '').trim();
        if (id && !ownedById.has(id)) ownedById.set(id, row);
    }

    const hasAnyEquippedInSnap = GEAR_SLOTS.some((s) => Boolean(snap.slots[s]));
    if (!hasAnyEquippedInSnap && !snap.hasExplicitState) {
        return { hasSavedGear: false, diff: {}, shouldApply: false, hoodUp: false };
    }

    const curObj = currentEquipped && typeof currentEquipped === 'object' ? currentEquipped : null;
    const lookGhostSlots = extractGhostGearSlotsFromLook(currentLook);
    const diff = {};

    for (const slot of GEAR_SLOTS) {
        const targetId = snap.slots[slot] ? String(snap.slots[slot]).trim() : null;
        const curParsed = curObj ? extractSlotItemEntry(curObj[slot]) : { itemId: null, variation: null };
        if (targetId) {
            // So aplica item que exista no inventario ou ja esteja disponivel
            const ownedRow = ownedById.get(targetId);
            if (!ownedRow && curParsed.itemId !== targetId) continue;
            const targetVar = (snap.variations && snap.variations[slot]) || (ownedRow?.variation ? String(ownedRow.variation).trim() : null);
            const targetApp = (snap.appearanceOverrides && snap.appearanceOverrides[slot]) || null;
            if (!curObj || curParsed.itemId !== targetId || (targetVar && curParsed.variation !== targetVar)) {
                diff[slot] = (targetVar || targetApp)
                    ? { itemId: targetId, ...(targetVar ? { variation: targetVar } : {}), ...(targetApp ? { appearanceOverride: targetApp } : {}) }
                    : targetId;
            }
        } else if ((curObj && curParsed.itemId) || lookGhostSlots.has(slot)) {
            diff[slot] = null;
        }
    }

    return {
        hasSavedGear: true,
        diff,
        shouldApply: Object.keys(diff).length > 0,
        hoodUp: Boolean(snap.slots.Back && snap.hoodUp),
    };
}

module.exports = {
    BLOOD_LABELS,
    HOUSE_LABELS,
    DORMITORY_LABELS,
    GEAR_SLOTS,
    DEFAULT_SHARED_VIRTUAL_WORLD,
    DEFAULT_HEIGHT_PRESETS_CONFIG,
    resolveWandHandle,
    normalizeIngameWandModel,
    normalizeApplicationToProfile,
    resolveHeightPreset,
    listHeightPresets,
    isEphemeralCreatorWorld,
    resolveRestoreVirtualWorld,
    shouldConvergeToSharedLondonWorld,
    buildCharacterSheetViewModel,
    buildCreatorPrefillFromApplication,
    normalizeCreatorCamera,
    planCreatorBackdropMove,
    planHouseRobePatch,
    buildGearSnapshotFromState,
    extractGhostGearSlotsFromLook,
    sanitizeLookGearWithSnapshot,
    planGearRestorePatch,
};

