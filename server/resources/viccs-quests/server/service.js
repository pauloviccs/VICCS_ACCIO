// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Onboarding & Quests Pure Domain Service
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const WAND_WOODS_CATALOG = Object.freeze([
    'Azevinho', 'Carvalho Inglês', 'Sabugueiro', 'Pereira', 'Teixo',
    'Jacarandá', 'Ébano', 'Cerejeira', 'Cedro', 'Freixo',
    'Videira', 'Salgueiro', 'Castanheira', 'Nogueira Negra', 'Espinheiro-Negro',
]);

const WAND_CORES_CATALOG = Object.freeze([
    {
        id: 'Fibra de Coração de Dragão',
        label: 'Fibra de Coração de Dragão',
        tag: 'Núcleo Clássico · Olivaras',
        accent: 'dragon',
        description: 'Produz as varinhas de maior poder e aprendizado rápido, respondendo com ímpeto à magia intensa.',
    },
    {
        id: 'Pelo de Unicórnio',
        label: 'Pelo de Unicórnio',
        tag: 'Núcleo Clássico · Olivaras',
        accent: 'unicorn',
        description: 'Gera a magia mais consistente e fiel, raramente sujeita a oscilações e profundamente leal ao bruxo.',
    },
    {
        id: 'Pena de Fênix',
        label: 'Pena de Fênix',
        tag: 'Núcleo Clássico · Olivaras',
        accent: 'phoenix',
        description: 'Capaz da maior variedade de encantamentos; exigente na escolha do portador e dotada de iniciativa própria.',
    },
    {
        id: 'Pelo de Testrálio',
        label: 'Pelo de Testrálio',
        tag: 'Núcleo Raro · Ficha',
        accent: 'thestral',
        description: 'Núcleo raríssimo associado à compreensão profunda do ciclo da vida e à magia sutil.',
    },
    {
        id: 'Escama de Serpente Chifruda',
        label: 'Escama de Serpente Chifruda',
        tag: 'Núcleo Raro · Ficha',
        accent: 'serpent',
        description: 'Altamente sensível a perturbações mágicas e extraordinariamente ressonante em feitiços defensivos.',
    },
    {
        id: 'Pena de Pássaro-Trovão',
        label: 'Pena de Pássaro-Trovão',
        tag: 'Núcleo Raro · Ficha',
        accent: 'thunderbird',
        description: 'Poderosa e veloz na transfiguração e conjurações atmosféricas de grande alcance.',
    },
]);

const WAND_LENGTHS_CATALOG = Object.freeze([
    '9½ polegadas', '10 polegadas', '10¾ polegadas', '11 polegadas',
    '11½ polegadas', '12 polegadas', '12¼ polegadas', '13 polegadas',
    '13½ polegadas', '14 polegadas',
]);

const WAND_FLEXIBILITIES_CATALOG = Object.freeze([
    'Inflexível', 'Rígida', 'Firme', 'Sólida',
    'Levemente Elástica', 'Maleável', 'Surpreendentemente Flexível', 'Dócil',
]);

const QUEST_IDS = Object.freeze({
    Q1: 'q1_instructions_letter',
    Q2: 'q2_gather_materials',
    Q3: 'q3_gringotts_bag',
});

function createDefaultQuestRow(characterId) {
    return {
        character_id: Number(characterId),
        stage: 'terms_pending',
        q1_completed_at: null,
        q2_completed_at: null,
        q3_completed_at: null,
        portkey_used_at: null,
    };
}

function isTermsAcceptedForVersion(termsRow, requiredVersion) {
    if (!termsRow) return false;
    const version = String(requiredVersion || '').trim();
    if (!version) return Boolean(termsRow.accepted_at);
    return String(termsRow.terms_version || '') === version && Boolean(termsRow.accepted_at);
}

function buildInventoryCountMap(inventoryPayload) {
    const counts = new Map();
    if (!inventoryPayload || typeof inventoryPayload !== 'object') return counts;

    const addList = (list) => {
        if (!Array.isArray(list)) return;
        for (const entry of list) {
            const name = String(entry?.name || entry?.item || '').trim().toLowerCase();
            if (!name) continue;
            const qty = Math.max(0, Number(entry?.quantity ?? entry?.amount ?? 1) || 0);
            counts.set(name, (counts.get(name) || 0) + qty);
        }
    };

    if (Array.isArray(inventoryPayload.items)) addList(inventoryPayload.items);
    if (Array.isArray(inventoryPayload.custom)) addList(inventoryPayload.custom);
    if (Array.isArray(inventoryPayload.native)) addList(inventoryPayload.native);
    return counts;
}

function evaluateMaterialSteps(materialsConfig = [], inventoryCounts = new Map()) {
    const steps = [];
    for (const mat of Array.isArray(materialsConfig) ? materialsConfig : []) {
        const item = String(mat?.item || '').trim();
        if (!item) continue;
        const requiredQty = Math.max(1, Number(mat?.requiredQty) || 1);
        const ownedQty = Math.max(0, Number(inventoryCounts.get(item.toLowerCase()) || 0));
        const completed = ownedQty >= requiredQty;
        steps.push({
            item,
            label: String(mat.label || item),
            shopId: mat.shopId || null,
            requiredQty,
            ownedQty,
            completed,
        });
    }
    const completedCount = steps.filter((s) => s.completed).length;
    const allCompleted = steps.length > 0 && completedCount === steps.length;
    return {
        steps,
        completedCount,
        totalCount: steps.length,
        allCompleted,
    };
}

function computeDistance3D(a, b) {
    if (!a || !b) return Infinity;
    const dx = (Number(a.x) || 0) - (Number(b.x) || 0);
    const dy = (Number(a.y) || 0) - (Number(b.y) || 0);
    const dz = (Number(a.z) || 0) - (Number(b.z) || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function validateProximity({ playerPos, targetPos, maxDistance = 450, playerAreaId = null, targetAreaId = null } = {}) {
    if (targetAreaId && playerAreaId && String(playerAreaId) !== String(targetAreaId)) {
        return { ok: false, reason: 'Você não está na mesma área deste local.' };
    }
    const dist = computeDistance3D(playerPos, targetPos);
    if (!Number.isFinite(dist) || dist > Number(maxDistance || 450)) {
        return { ok: false, reason: 'Aproxime-se mais do balcão para interagir.' };
    }
    return { ok: true, distance: Math.round(dist) };
}

function resolveQuestView({
    questRow,
    termsAccepted,
    materialsConfig = [],
    inventoryPayload = null,
} = {}) {
    const row = questRow || createDefaultQuestRow(0);
    const invCounts = buildInventoryCountMap(inventoryPayload);
    const materialsEval = evaluateMaterialSteps(materialsConfig, invCounts);
    const hasLetter = (invCounts.get('instructions_letter') || 0) >= 1;
    const hasPortkey = (invCounts.get('portkey_hogsmeade') || 0) >= 1;

    const q1Done = Boolean(row.q1_completed_at);
    const q2Done = Boolean(row.q2_completed_at);
    const q3Done = Boolean(row.q3_completed_at);
    const journeyCompleted = Boolean(termsAccepted && q1Done && q2Done && q3Done);

    let activeQuest = null;
    if (!termsAccepted) {
        activeQuest = {
            id: 'terms_pending',
            stepNumber: 0,
            title: 'Termos de Uso & Boas-vindas',
            objective: 'Leia e aceite os Termos de Uso para liberar a Carta de Instruções no Beco Diagonal.',
            steps: [{ label: 'Aceitar Termos de Uso (F6 ou Livro [ESC])', completed: false }],
        };
    } else if (!q1Done) {
        activeQuest = {
            id: QUEST_IDS.Q1,
            stepNumber: 1,
            title: 'A Carta de Instruções',
            objective: 'Abra o inventário (I) e clique em "Usar" na Carta de Instruções.',
            steps: [
                { label: 'Carta de Instruções no inventário', completed: hasLetter },
                { label: 'Ler e confirmar a Carta de Instruções', completed: false },
            ],
        };
    } else if (!q2Done || !materialsEval.allCompleted) {
        activeQuest = {
            id: QUEST_IDS.Q2,
            stepNumber: 2,
            title: 'Reunir os Materiais',
            objective: `Adquira seus materiais no Beco Diagonal (${materialsEval.completedCount}/${materialsEval.totalCount}).`,
            steps: materialsEval.steps.map((s) => ({
                item: s.item,
                label: `${s.label} (${Math.min(s.ownedQty, s.requiredQty)}/${s.requiredQty})`,
                completed: s.completed,
            })),
        };
    } else if (!q3Done) {
        activeQuest = {
            id: QUEST_IDS.Q3,
            stepNumber: 3,
            title: 'A Bolsa de Estudante em Gringotts',
            objective: 'Vá até o balcão de Gringotts para retirar sua Bolsa de Estudante e a Chave de Portal.',
            steps: [
                { label: 'Falar com o atendente em Gringotts', completed: false },
            ],
        };
    } else if (!row.portkey_used_at) {
        activeQuest = {
            id: 'portkey_travel',
            stepNumber: 4,
            title: 'Partida para Hogsmeade',
            objective: 'Use a Chave de Portal no inventário para viajar à Estação de Hogsmeade.',
            steps: [
                { label: 'Possuir Chave de Portal: Hogsmeade', completed: hasPortkey },
                { label: 'Ativar Chave de Portal rumo a Hogsmeade', completed: false },
            ],
        };
    } else {
        activeQuest = {
            id: 'journey_complete',
            stepNumber: 4,
            title: 'Bem-vindo(a) a Hogsmeade',
            objective: 'Jornada inicial concluída. Siga para o Grande Salão quando estiver pronto.',
            steps: [],
        };
    }

    return {
        termsAccepted: Boolean(termsAccepted),
        journeyCompleted,
        q1Done,
        q2Done,
        q3Done,
        portkeyUsed: Boolean(row.portkey_used_at),
        hasLetter,
        hasPortkey,
        materialsReady: materialsEval.allCompleted,
        materialsEvaluation: materialsEval,
        activeQuest,
    };
}

function parseTermsDecisionPayload(raw) {
    if (raw === true || raw === 1) return true;
    if (raw === false || raw === 0 || raw === null || raw === undefined) return false;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed === 'true' || trimmed === '1') return true;
        if (!trimmed || trimmed === 'false' || trimmed === '0') return false;
        try {
            const parsed = JSON.parse(trimmed);
            if (typeof parsed === 'boolean') return parsed;
            if (parsed && typeof parsed === 'object') return Boolean(parsed.accepted);
        } catch (_) {
            return false;
        }
        return false;
    }
    if (typeof raw === 'object') {
        return Boolean(raw.accepted);
    }
    return false;
}

function applyCentralLocationsToQuestConfig(questConfig, centralLocations) {
    const cfg = questConfig && typeof questConfig === 'object' ? { ...questConfig } : {};
    const locs = cfg.locations && typeof cfg.locations === 'object' ? { ...cfg.locations } : {};
    const central = centralLocations && typeof centralLocations === 'object' ? centralLocations : {};

    if (central.spawns?.londonDiagonAlley) {
        locs.londonSpawn = { ...(locs.londonSpawn || {}), ...central.spawns.londonDiagonAlley };
    }
    if (central.spawns?.hogsmeadeStation) {
        locs.hogsmeadeStation = { ...(locs.hogsmeadeStation || {}), ...central.spawns.hogsmeadeStation };
    }
    if (central.spawns && typeof central.spawns === 'object') {
        cfg.centralSpawns = { ...(cfg.centralSpawns || {}), ...central.spawns };
    }
    if (central.interactions?.gringottsCounter) {
        locs.gringottsCounter = { ...(locs.gringottsCounter || {}), ...central.interactions.gringottsCounter };
    }
    if (central.interactions?.ollivandersStage) {
        locs.ollivandersStage = { ...(locs.ollivandersStage || {}), ...central.interactions.ollivandersStage };
    }
    if (central.interactions && typeof central.interactions === 'object') {
        cfg.centralInteractions = { ...(cfg.centralInteractions || {}), ...central.interactions };
    }
    cfg.locations = locs;

    if (central.diagonShops && typeof central.diagonShops === 'object') {
        const mergedById = new Map();
        for (const shop of Array.isArray(cfg.diagonShops) ? cfg.diagonShops : []) {
            if (!shop?.id) continue;
            mergedById.set(String(shop.id), { ...shop, id: String(shop.id) });
        }
        for (const [rawId, extra] of Object.entries(central.diagonShops)) {
            const shopId = String(rawId || '').trim();
            if (!shopId || !extra || typeof extra !== 'object') continue;
            if (extra.enabled === false) {
                mergedById.delete(shopId);
                continue;
            }
            const base = mergedById.get(shopId) || {};
            if (!extra.position && !base.position) continue;
            mergedById.set(shopId, {
                offers: [],
                radius: 240,
                areaId: 'Sil_LondonDungeon_DungeonMap',
                ...base,
                ...extra,
                id: shopId,
            });
        }
        cfg.diagonShops = Array.from(mergedById.values());
    }
    return cfg;
}

function resolveLowestPricedStarterBroom(questConfig = {}, fallbackShopOffers = null) {
    const shops = Array.isArray(questConfig?.diagonShops) ? questConfig.diagonShops : [];
    const quidditchShop = shops.find((s) => s?.id === 'quality_quidditch_diagon') || null;
    const pool = [
        ...(Array.isArray(quidditchShop?.offers) ? quidditchShop.offers : []),
        ...(Array.isArray(fallbackShopOffers) ? fallbackShopOffers : []),
    ];
    const brooms = pool.filter((offer) => {
        const item = String(offer?.item || '').trim().toLowerCase();
        const price = Number(offer?.buyPrice);
        return item.startsWith('native:broom') && Number.isFinite(price) && price > 0;
    });
    if (!brooms.length) {
        return {
            item: 'native:broommoontrimmer',
            label: 'Aparadora da Lua',
            buyPrice: 140,
            icon: 'fw://resources/viccs-ui/ui/assets/hl/brooms/moontrimmer.jpg',
        };
    }
    brooms.sort((a, b) => Number(a.buyPrice) - Number(b.buyPrice));
    const chosen = brooms[0];
    return {
        item: String(chosen.item),
        label: String(chosen.label || chosen.item),
        buyPrice: Number(chosen.buyPrice),
        icon: String(chosen.icon || 'fw://resources/viccs-ui/ui/assets/hl/brooms/moontrimmer.jpg'),
    };
}

function buildQuestRewardPayload({
    eyebrow = 'Recompensa de Jornada',
    title = 'Recompensa Recebida!',
    subtitle = '',
    house = 'gryffindor',
    durationMs = 6800,
    rewards = [],
} = {}) {
    return {
        eyebrow: String(eyebrow),
        title: String(title),
        subtitle: String(subtitle),
        house: String(house || 'gryffindor').toLowerCase(),
        durationMs: Math.max(3500, Math.min(12000, Number(durationMs) || 6800)),
        rewards: (Array.isArray(rewards) ? rewards : []).map((entry) => ({
            item: String(entry?.item || 'reward'),
            label: String(entry?.label || 'Item'),
            subtitle: String(entry?.subtitle || 'Adicionado ao inventário'),
            icon: String(entry?.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png'),
            qty: Math.max(1, Number(entry?.qty) || 1),
            qtyText: entry?.qtyText ? String(entry.qtyText) : `×${Math.max(1, Number(entry?.qty) || 1)}`,
            highlight: Boolean(entry?.highlight),
        })),
    };
}

function planOllivandersStageMove({
    currentPosition = null,
    currentLocation = null,
    currentVirtualWorld = 0,
    playerId = 0,
    stageConfig = {},
} = {}) {
    const destX = Number(stageConfig?.position?.x ?? stageConfig?.x ?? 4196.0);
    const destY = Number(stageConfig?.position?.y ?? stageConfig?.y ?? 6993.0);
    const destZ = Number(stageConfig?.position?.z ?? stageConfig?.z ?? 189.12);
    const destYaw = Number.isFinite(Number(stageConfig?.yaw)) ? Number(stageConfig.yaw) : -39.0;
    const expectedArea = String(stageConfig?.areaId || 'Sil_LondonDungeon_DungeonMap').trim();
    const expectedMap = String(stageConfig?.map || '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap').trim();

    const curArea = String(currentLocation?.areaId || '').trim();
    const originMap = curArea && curArea.toLowerCase() === 'sil_londondungeon_dungeonmap'
        ? '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap'
        : (curArea && curArea.toLowerCase() === 'overland' ? '/Game/Levels/Overland/Overland' : (expectedMap || '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap'));

    const origin = {
        x: Number.isFinite(Number(currentPosition?.x)) ? Number(currentPosition.x) : destX,
        y: Number.isFinite(Number(currentPosition?.y)) ? Number(currentPosition.y) : destY,
        z: Number.isFinite(Number(currentPosition?.z)) ? Number(currentPosition.z) : destZ,
        yaw: Number.isFinite(Number(currentLocation?.yaw)) ? Number(currentLocation.yaw) : destYaw,
        areaId: curArea || expectedArea,
        map: originMap,
        virtualWorld: Number.isSafeInteger(Number(currentVirtualWorld)) ? Number(currentVirtualWorld) : 0,
    };

    const sameArea = Boolean(curArea && curArea.toLowerCase() === expectedArea.toLowerCase());
    const vwBase = Math.max(1000, Math.trunc(Number(stageConfig?.virtualWorldBase) || 20000));
    const pid = Math.max(1, Math.trunc(Number(playerId) || 1));

    return {
        origin,
        sameArea,
        shouldTravelToMap: !sameArea && Boolean(expectedMap),
        shouldTeleport: sameArea,
        stageVirtualWorld: vwBase + pid,
        destination: {
            map: expectedMap,
            areaId: expectedArea,
            x: destX,
            y: destY,
            z: destZ,
            yaw: destYaw,
            snapToGround: stageConfig?.snapToGround !== false,
            groundSnapDistance: Math.max(500, Number(stageConfig?.groundSnapDistance) || 2000),
        },
    };
}

function sanitizeWandSelectionPayload(raw = {}, canonicalWand = {}) {
    const cleanText = (val, fallback, maxLen) => {
        const s = String(val || '').trim();
        if (s) return s.slice(0, maxLen);
        const fb = String(fallback || '').trim();
        return fb ? fb.slice(0, maxLen) : '';
    };
    return {
        styleId: cleanText(raw?.styleId || raw?.style, '', 96) || null,
        wood: cleanText(raw?.wood, canonicalWand?.wood || 'Carvalho Inglês', 64),
        core: cleanText(raw?.core, canonicalWand?.core || 'Pena de Fênix', 80),
        length: cleanText(raw?.length, canonicalWand?.length || '11 polegadas', 32),
        flexibility: cleanText(raw?.flexibility, canonicalWand?.flexibility || 'Firme', 48),
    };
}

function buildPersonalizedWandSummary(selection = {}, canonicalWand = {}) {
    const wood = String(selection?.wood || canonicalWand?.wood || 'Carvalho Inglês').trim();
    const core = String(selection?.core || canonicalWand?.core || 'Pena de Fênix').trim();
    const length = String(selection?.length || canonicalWand?.length || '11 polegadas').trim();
    const flexibility = String(selection?.flexibility || canonicalWand?.flexibility || 'Firme').trim();
    const styleId = String(selection?.styleId || canonicalWand?.ingame_style_id || '').trim() || null;

    return {
        title: `Varinha de ${wood}`,
        subtitle: `${core} · ${length} · ${flexibility}`,
        canonicalLabel: canonicalWand?.wood
            ? `Ficha Canônica: ${canonicalWand.wood}, ${canonicalWand.core || 'Pena de Fênix'}`
            : 'Ficha Ministerial',
        styleId,
        wood,
        core,
        length,
        flexibility,
    };
}

function buildOllivandersMinigamePayload({
    character = null,
    canonicalWand = null,
    house = 'gryffindor',
    questMediaConfig = {},
    testMode = false,
} = {}) {
    const canonical = {
        wood: String(canonicalWand?.wood || 'Carvalho Inglês'),
        core: String(canonicalWand?.core || 'Pena de Fênix'),
        length: String(canonicalWand?.length || '11 polegadas'),
        flexibility: String(canonicalWand?.flexibility || 'Firme'),
        handleId: String(canonicalWand?.handle_id || canonicalWand?.handleId || 'imperial-brown-gold'),
    };
    const initial = {
        styleId: canonicalWand?.ingame_style_id || canonicalWand?.ingameStyleId || null,
        wood: String(canonicalWand?.ingame_wood || canonical.wood),
        core: String(canonicalWand?.ingame_core || canonical.core),
        length: String(canonicalWand?.ingame_length || canonical.length),
        flexibility: String(canonicalWand?.ingame_flexibility || canonical.flexibility),
    };

    const woods = WAND_WOODS_CATALOG.includes(canonical.wood)
        ? [...WAND_WOODS_CATALOG]
        : [canonical.wood, ...WAND_WOODS_CATALOG];
    const lengths = WAND_LENGTHS_CATALOG.includes(canonical.length)
        ? [...WAND_LENGTHS_CATALOG]
        : [canonical.length, ...WAND_LENGTHS_CATALOG];
    const flexibilities = WAND_FLEXIBILITIES_CATALOG.includes(canonical.flexibility)
        ? [...WAND_FLEXIBILITIES_CATALOG]
        : [canonical.flexibility, ...WAND_FLEXIBILITIES_CATALOG];
    const cores = WAND_CORES_CATALOG.some((c) => c.id === canonical.core)
        ? WAND_CORES_CATALOG.map((c) => ({ ...c }))
        : [{ id: canonical.core, label: canonical.core, tag: 'Núcleo da Ficha', accent: 'phoenix', description: 'Núcleo registrado em sua ficha ministerial.' }, ...WAND_CORES_CATALOG.map((c) => ({ ...c }))];

    return {
        characterId: Number(character?.id || 0),
        characterName: String(character?.name || 'Bruxo(a)'),
        house: String(house || 'gryffindor').toLowerCase(),
        testMode: Boolean(testMode),
        canonical,
        initial,
        catalog: { woods, cores, lengths, flexibilities },
        vfx: questMediaConfig?.questsVfx || {},
        audio: questMediaConfig?.questsAudio || {},
    };
}

function buildQuestMapData(resolved = {}, questConfig = {}) {
    const locs = questConfig?.locations || {};
    const shops = Array.isArray(questConfig?.diagonShops) ? questConfig.diagonShops : [];
    const questId = String(resolved?.activeQuest?.id || '').trim();
    const objective = String(resolved?.activeQuest?.objective || '').trim();
    const questTitle = String(resolved?.activeQuest?.title || '').trim();

    let activeTarget = null;
    const questMarkers = [];
    const seenIds = new Set();

    const pushMarker = (entry, primary = false) => {
        if (!entry?.position) return;
        const pos = {
            x: Number(entry.position.x),
            y: Number(entry.position.y),
            z: Number(entry.position.z),
        };
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
        const id = String(entry.id || `quest_${questId || 'target'}`);
        if (seenIds.has(id)) return;
        seenIds.add(id);
        const marker = {
            id,
            kind: 'quest',
            questId,
            label: String(entry.label || questTitle || 'Missão Ativa'),
            subtitle: objective,
            position: pos,
            areaId: String(entry.areaId || ''),
            primary: Boolean(primary),
            color: '#f5c451',
        };
        questMarkers.push(marker);
        if (primary && !activeTarget) {
            activeTarget = {
                id,
                questId,
                label: marker.label,
                position: pos,
                areaId: marker.areaId || null,
            };
        }
    };

    if (questId === 'terms_pending' || questId === QUEST_IDS.Q1) {
        if (locs.londonSpawn?.position) {
            pushMarker({
                id: questId,
                label: questTitle || 'A Carta de Instruções',
                position: locs.londonSpawn.position,
                areaId: locs.londonSpawn.areaId || 'Sil_LondonDungeon_DungeonMap',
            }, true);
        }
    } else if (questId === QUEST_IDS.Q2) {
        const incomplete = (resolved?.materialsEvaluation?.steps || []).filter((s) => !s.completed);
        let firstPrimaryAssigned = false;
        for (const step of incomplete) {
            const shop = shops.find((s) => s?.id === step.shopId);
            if (!shop?.position) continue;
            pushMarker({
                id: shop.id,
                label: shop.label || step.label,
                position: shop.position,
                areaId: shop.areaId || 'Sil_LondonDungeon_DungeonMap',
            }, !firstPrimaryAssigned);
            firstPrimaryAssigned = true;
        }
        if (!activeTarget && locs.londonSpawn?.position) {
            pushMarker({
                id: 'q2_diagon_fallback',
                label: questTitle || 'Reunir os Materiais',
                position: locs.londonSpawn.position,
                areaId: locs.londonSpawn.areaId || 'Sil_LondonDungeon_DungeonMap',
            }, true);
        }
    } else if (questId === QUEST_IDS.Q3) {
        if (locs.gringottsCounter?.position) {
            pushMarker({
                id: 'gringotts',
                label: locs.gringottsCounter.label || 'Gringotts',
                position: locs.gringottsCounter.position,
                areaId: locs.gringottsCounter.areaId || 'Sil_LondonDungeon_DungeonMap',
            }, true);
        }
    } else if (questId === 'portkey_travel') {
        if (locs.hogsmeadeStation?.position) {
            pushMarker({
                id: 'hogsmeade_station',
                label: locs.hogsmeadeStation.label || 'Estação de Trem de Hogsmeade',
                position: locs.hogsmeadeStation.position,
                areaId: locs.hogsmeadeStation.areaId || 'Overland',
            }, true);
        }
    }

    return { activeTarget, questMarkers };
}

function buildLocationInteractionsCatalog(questConfig = {}) {
    const entries = [];
    const seen = new Set();
    const locs = questConfig?.locations || {};
    const addEntry = (entry) => {
        if (!entry?.id || seen.has(entry.id)) return;
        seen.add(entry.id);
        entries.push(entry);
    };

    if (locs.ollivandersStage) {
        addEntry({
            id: 'ollivanders_stage',
            source: 'viccs-locations.interactions.ollivandersStage',
            category: 'Experiências do Beco Diagonal',
            label: `${locs.ollivandersStage.label || 'Palco Olivaras'} · Experiência da Varinha`,
            description: 'Inicia a cerimônia interativa completa de escolha e consagração da varinha (Ollivanders HL).',
            areaId: locs.ollivandersStage.areaId || 'Sil_LondonDungeon_DungeonMap',
            suggestedPrompt: 'Iniciar Experiência da Varinha (Olivaras)',
        });
    }
    if (locs.gringottsCounter) {
        addEntry({
            id: 'gringotts_counter',
            source: 'viccs-locations.interactions.gringottsCounter',
            category: 'Experiências do Beco Diagonal',
            label: `${locs.gringottsCounter.label || 'Balcão de Gringotts'} · Bolsa & Chave de Portal`,
            description: 'Abre o atendimento de Gringotts para retirar Bolsa de Estudante, Galeões e Chave de Portal.',
            areaId: locs.gringottsCounter.areaId || 'Sil_LondonDungeon_DungeonMap',
            suggestedPrompt: 'Falar com Atendente de Gringotts',
        });
    }
    const gringottsAreaId = locs.gringottsCounter?.areaId || 'Sil_LondonDungeon_DungeonMap';
    addEntry({
        id: 'gringottes_vault',
        source: 'viccs-economy.gringottes.vault',
        category: 'Gringotts · Cofre Pessoal',
        label: 'Gringottes · Abrir Cofre Pessoal (Baú)',
        description: 'Abre o baú pessoal do personagem vinculado ao banco (exige Chave do Cofre soulbound no inventário).',
        areaId: gringottsAreaId,
        suggestedPrompt: 'Acessar meu Cofre em Gringottes',
    });
    addEntry({
        id: 'gringottes_issue_key',
        source: 'viccs-economy.gringottes.issueKey',
        category: 'Gringotts · Cofre Pessoal',
        label: 'Gringottes · Emitir Chave do Cofre (Soulbound)',
        description: 'Abre a conta em Gringotts (se ainda não aberta) e entrega a Chave do Cofre vinculada ao personagem.',
        areaId: gringottsAreaId,
        suggestedPrompt: 'Retirar Chave do Cofre de Gringottes',
    });
    addEntry({
        id: 'market_open',
        source: 'viccs-economy.market.open',
        category: 'Comércio & Mercado Global',
        label: 'Mercado Global · Abrir Balcão de Comércio',
        description: 'Abre o Mercado Global entre jogadores (escrow, order book, compra atômica e entregas em Galeões).',
        areaId: gringottsAreaId,
        suggestedPrompt: 'Acessar o Mercado Global',
    });
    addEntry({
        id: 'housing_shop',
        source: 'viccs-housing.shop.open',
        category: 'Housing & Moradias',
        label: 'Housing · Mercado de Mobílias (Hogsmeade)',
        description: 'Abre a loja NPC de mobília em Galeões, venda de volta e hook de Marcenaria (Cristais só cosméticos).',
        areaId: 'Overland',
        suggestedPrompt: 'Comprar mobília para minha casa',
    });
    addEntry({
        id: 'housing_broker',
        source: 'viccs-housing.hub.open',
        category: 'Housing & Moradias',
        label: 'Housing · Corretor de Moradias (Painel)',
        description: 'Abre o painel de moradia (tiers 60/120/220 fora de Hogwarts, ACL e ranking de prestígio).',
        areaId: 'Overland',
        suggestedPrompt: 'Gerenciar minha moradia',
    });

    const extraInteractions = questConfig?.centralInteractions && typeof questConfig.centralInteractions === 'object'
        ? questConfig.centralInteractions
        : {};
    for (const [key, def] of Object.entries(extraInteractions)) {
        if (!key || key === 'ollivandersStage' || key === 'gringottsCounter') continue;
        if (!def || typeof def !== 'object' || def.enabled === false) continue;
        addEntry({
            id: String(def.behaviorId || `interaction:${key}`),
            interactionKey: key,
            source: `viccs-locations.interactions.${key}`,
            category: 'Experiências & Interações (viccs-locations)',
            label: `${def.label || key} (${key})`,
            description: def.description || 'Interação configurada em viccs-locations.json (interactions).',
            areaId: def.areaId || 'Sil_LondonDungeon_DungeonMap',
            suggestedPrompt: def.suggestedPrompt || `Interagir: ${def.label || key}`,
        });
    }

    for (const shop of questConfig?.diagonShops || []) {
        if (!shop?.id) continue;
        addEntry({
            id: `shop:${shop.id}`,
            shopId: shop.id,
            source: `viccs-locations.diagonShops.${shop.id}`,
            category: 'Lojas do Beco Diagonal (viccs-locations)',
            label: `${shop.label || shop.id} (${shop.id})`,
            description: shop.description || 'Abre a loja oficial configurada em viccs-locations.json.',
            areaId: shop.areaId || 'Sil_LondonDungeon_DungeonMap',
            suggestedPrompt: `Visitar ${shop.label || shop.id}`,
        });
    }

    if (locs.hogsmeadeStation) {
        addEntry({
            id: 'portkey_hogsmeade',
            source: 'viccs-locations.spawns.hogsmeadeStation',
            category: 'Viagem & Onboarding HL',
            label: `${locs.hogsmeadeStation.label || 'Hogsmeade'} · Chave de Portal`,
            description: 'Ativa o teleporte de Chave de Portal para a Estação de Hogsmeade (requer Quest 3).',
            areaId: locs.hogsmeadeStation.areaId || 'Overland',
            suggestedPrompt: 'Ativar Chave de Portal para Hogsmeade',
        });
    }

    const centralSpawns = questConfig?.centralSpawns && typeof questConfig.centralSpawns === 'object'
        ? questConfig.centralSpawns
        : {};
    for (const [key, def] of Object.entries(centralSpawns)) {
        if (!key || key === 'londonDiagonAlley' || key === 'hogsmeadeStation') continue;
        if (!def || typeof def !== 'object' || def.enabled === false || !def.position) continue;
        addEntry({
            id: String(def.behaviorId || `spawn:${key}`),
            spawnKey: key,
            source: `viccs-locations.spawns.${key}`,
            category: 'Pontos de Viagem (viccs-locations)',
            label: `${def.label || key} (${key})`,
            description: def.description || 'Viaja para ponto configurado em viccs-locations.json.',
            areaId: def.areaId || 'Overland',
            suggestedPrompt: def.suggestedPrompt || `Ir para ${def.label || key}`,
        });
    }

    addEntry({
        id: 'letter_intro',
        source: 'viccs-quests.letter',
        category: 'Viagem & Onboarding HL',
        label: 'Carta de Instruções · Missão 1',
        description: 'Abre o pergaminho da Carta de Instruções de Hogwarts.',
        areaId: locs.londonSpawn?.areaId || 'Sil_LondonDungeon_DungeonMap',
        suggestedPrompt: 'Ler Carta de Instruções',
    });
    addEntry({
        id: 'terms_modal',
        source: 'viccs-quests.terms',
        category: 'Viagem & Onboarding HL',
        label: 'Pergaminho de Termos & Boas-Vindas',
        description: 'Abre os Termos de Uso & Conduta do servidor.',
        areaId: locs.londonSpawn?.areaId || 'Sil_LondonDungeon_DungeonMap',
        suggestedPrompt: 'Ler Termos e Regras',
    });

    return entries;
}

module.exports = {
    QUEST_IDS,
    WAND_WOODS_CATALOG,
    WAND_CORES_CATALOG,
    WAND_LENGTHS_CATALOG,
    WAND_FLEXIBILITIES_CATALOG,
    createDefaultQuestRow,
    isTermsAcceptedForVersion,
    buildInventoryCountMap,
    evaluateMaterialSteps,
    computeDistance3D,
    validateProximity,
    resolveQuestView,
    parseTermsDecisionPayload,
    applyCentralLocationsToQuestConfig,
    resolveLowestPricedStarterBroom,
    buildQuestMapData,
    buildLocationInteractionsCatalog,
    buildQuestRewardPayload,
    planOllivandersStageMove,
    sanitizeWandSelectionPayload,
    buildPersonalizedWandSummary,
    buildOllivandersMinigamePayload,
};

