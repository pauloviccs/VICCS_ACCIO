// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared UI Service (Pure Logic)
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const VALID_HOUSES = new Set(['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']);
const SUSTAIN_LOOP_BLACKLIST = new Set([
    'accio',
    'accio_cast',
    'cauldron',
    'brewdone',
    'nurturing_brewing_cauldronspawn_play',
    'nurturing_brewing_completebrewing_play',
]);

function resolveHouseTheme(house, fallback = 'gryffindor') {
    const normalized = String(house || '').trim().toLowerCase();
    if (VALID_HOUSES.has(normalized)) return normalized;
    const fb = String(fallback || 'gryffindor').trim().toLowerCase();
    return VALID_HOUSES.has(fb) ? fb : 'gryffindor';
}

function normalizeParchmentPayload(raw = {}, defaults = {}) {
    const title = String(raw.title || 'Pergaminho Oficial').trim().slice(0, 96);
    const eyebrow = String(raw.eyebrow || 'Correspondência Oficial de Hogwarts').trim().slice(0, 80);
    const signature = String(raw.signature || defaults.defaultSignature || 'Diretoria de Hogwarts').trim().slice(0, 120);
    const closeLabel = String(raw.closeLabel || 'Guardar Pergaminho').trim().slice(0, 48);

    const paragraphs = Array.isArray(raw.paragraphs)
        ? raw.paragraphs.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 20)
        : String(raw.body || '')
            .split(/\r?\n/)
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 20);

    const house = raw.house ? resolveHouseTheme(raw.house, defaults.defaultHouse) : null;

    return {
        eyebrow,
        title,
        paragraphs,
        signature,
        closeLabel,
        house,
    };
}

/**
 * Resolve alias Wwise evitando eventos contínuos sem terminador em cues curtos de UI.
 */
function resolveAudioCue(cueOrEvent, cueMap = {}) {
    const key = String(cueOrEvent || '').trim();
    if (!key) return null;
    const resolved = Object.prototype.hasOwnProperty.call(cueMap, key)
        ? String(cueMap[key] || '').trim()
        : key;

    if (!resolved) return null;
    if (SUSTAIN_LOOP_BLACKLIST.has(resolved.toLowerCase())) {
        return '';
    }
    return resolved;
}

/**
 * Calcula distância 3D euclidiana em centímetros entre duas coordenadas.
 */
function distanceCm(a, b) {
    if (!a || !b) return Infinity;
    const dx = Number(a.x || 0) - Number(b.x || 0);
    const dy = Number(a.y || 0) - Number(b.y || 0);
    const dz = Number(a.z || 0) - Number(b.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Filtra interações de mundo próximas ao jogador para exibição no Olho Mágico (Alt).
 */
function collectNearbyInteractions({ interactions = [], playerPos, playerAreaId, radiusCm = 1800, limit = 6 }) {
    if (!playerPos || !Array.isArray(interactions)) return [];
    const areaLower = playerAreaId ? String(playerAreaId).toLowerCase() : null;
    const found = [];

    for (const def of interactions) {
        if (!def || !def.position) continue;
        if (def.areaId && areaLower && String(def.areaId).toLowerCase() !== areaLower) continue;

        const dist = distanceCm(playerPos, def.position);
        const maxDist = Math.max(Number(radiusCm) || 1800, Number(def.radius) || 250);
        if (dist <= maxDist) {
            const meters = Math.max(1, Math.round(dist / 100));
            found.push({
                id: String(def.id),
                label: String(def.label || def.id),
                description: def.description ? String(def.description) : 'Pressionar para interagir',
                distanceCm: Math.round(dist),
                distanceLabel: `${meters} m`,
            });
        }
    }

    found.sort((a, b) => a.distanceCm - b.distanceCm);
    return found.slice(0, limit);
}

/**
 * Monta as ações contextuais sem comando exibidas no Olho Mágico (Alt).
 */
function buildWizardEyeActions({
    hasHouse,
    hasInventory,
    hasEmotes,
    hasCharacters,
    hasSorting,
    hasBanking = false,
    hasJobs = false,
    hasBusiness = false,
    hasBeasts = false,
    needsLink = false,
    pendingDuel = false,
}) {
    const actions = [];

    if (pendingDuel) {
        actions.push({
            id: 'duel-accept',
            label: 'Aceitar Duelo Pendente',
            description: 'Responder ao desafio mágico aberto agora',
            badge: 'Duelo',
        });
    }

    if (needsLink) {
        actions.push({
            id: 'link',
            label: 'Vincular Ficha do Site',
            description: 'Inserir Código de Embarque oficial ACCIO',
            badge: 'Site',
        });
    }

    actions.push(
        { id: 'sheet', label: 'Ficha Ministerial', description: 'Identidade, casa e história do bruxo', badge: 'Perfil' },
        { id: 'wand', label: 'Oficina Ollivanders', description: 'Inspecionar madeira, núcleo e cabo da varinha', badge: 'Varinha' },
    );

    if (hasInventory) {
        actions.push({ id: 'inventory', label: 'Baú & Inventário', description: 'Itens, poções e equipamentos', badge: 'Baú' });
    }
    if (hasBanking) {
        actions.push({ id: 'banking', label: 'Cofre de Gringotes', description: 'Saldo bancário, depósitos e transferências', badge: 'Banco' });
    }
    if (hasJobs) {
        actions.push({ id: 'jobs', label: 'Carreira & Serviço', description: 'Entrar em serviço, cargo e escala', badge: 'Ofício' });
    }
    if (hasBusiness) {
        actions.push({ id: 'business', label: 'Livro de Negócios', description: 'Gerenciar balcões, preços e estoque', badge: 'Loja' });
    }
    if (hasBeasts) {
        actions.push({ id: 'beasts', label: 'Mala de Criaturas', description: 'Gerenciar ou libertar animais fantásticos', badge: 'Mala' });
    }
    if (hasEmotes) {
        actions.push({ id: 'emotes', label: 'Expressões & Emotes', description: 'Posturas e gestos de roleplay', badge: 'Social' });
    }
    if (hasCharacters) {
        actions.push({ id: 'characters', label: 'Seletor de Bruxos', description: 'Alternar personagem ou editar visual', badge: 'Conta' });
    }
    if (!hasHouse && hasSorting) {
        actions.push({ id: 'sorting', label: 'Chapéu Seletor', description: 'Iniciar ou retomar sua seleção de Casa', badge: 'Cerimônia' });
    }

    return actions;
}

const EYE_TARGET_STATES = Object.freeze({
    AVAILABLE: 'available',
    UNAVAILABLE: 'unavailable',
    BLOCKED: 'blocked',
});

const EYE_STATE_LABELS = Object.freeze({
    available: 'Disponível',
    unavailable: 'Indisponível',
    blocked: 'Bloqueado',
});

const PERSONAL_SERVICE_TARGETS = new Set([
    'book',
    'reapply-robes',
    'sheet',
    'wand',
    'link',
    'inventory',
    'emotes',
    'characters',
    'sorting',
    'banking',
    'jobs',
    'business',
    'beasts',
    'duel-accept',
]);

function toRadians(deg) {
    return (Number(deg) || 0) * (Math.PI / 180);
}

/**
 * Calcula vetor diretor e ponto final de visada a partir da câmera (Unreal degrees).
 */
function computeWorldAim({ cameraPos, cameraRot, rangeCm = 1800 } = {}) {
    if (!cameraPos || typeof cameraPos !== 'object' || !cameraRot || typeof cameraRot !== 'object') {
        return null;
    }
    const pitch = toRadians(cameraRot.pitch);
    const yaw = toRadians(cameraRot.yaw);
    const cosPitch = Math.cos(pitch);
    const forward = {
        x: cosPitch * Math.cos(yaw),
        y: cosPitch * Math.sin(yaw),
        z: Math.sin(pitch),
    };
    const range = Math.max(100, Number(rangeCm) || 1800);
    const start = {
        x: Number(cameraPos.x) || 0,
        y: Number(cameraPos.y) || 0,
        z: Number(cameraPos.z) || 0,
    };
    return {
        start,
        forward,
        end: {
            x: start.x + (forward.x * range),
            y: start.y + (forward.y * range),
            z: start.z + (forward.z * range),
        },
    };
}

/**
 * Avalia um candidato do Olho Mágico classificando estritamente em available/unavailable/blocked.
 */
function evaluateEyeTarget(candidate, context = {}) {
    if (!candidate || typeof candidate !== 'object') return null;

    const maxRadiusCm = Math.max(150, Number(context.maxRadiusCm) || 1800);
    const originPos = context.playerPos || context.camera?.position || null;
    const rawDist = candidate.position && originPos
        ? distanceCm(originPos, candidate.position)
        : (Number.isFinite(Number(candidate.distanceCm)) ? Number(candidate.distanceCm) : null);
    const dist = rawDist !== null && Number.isFinite(rawDist) ? Math.round(rawDist) : null;
    const promptDistance = Math.max(120, Number(candidate.promptDistance) || Number(candidate.radius) || maxRadiusCm);

    let state = EYE_TARGET_STATES.AVAILABLE;
    let reason = null;

    if (candidate.state === EYE_TARGET_STATES.BLOCKED || candidate.blocked === true) {
        state = EYE_TARGET_STATES.BLOCKED;
        reason = String(candidate.reason || 'Acesso bloqueado por requisito').slice(0, 140);
    } else if (candidate.requiresCharacter && !context.hasCharacter) {
        state = EYE_TARGET_STATES.BLOCKED;
        reason = 'Requer personagem ativo';
    } else if (candidate.state === EYE_TARGET_STATES.UNAVAILABLE || candidate.available === false) {
        state = EYE_TARGET_STATES.UNAVAILABLE;
        reason = String(candidate.reason || 'Indisponível no momento').slice(0, 140);
    } else if (dist !== null && dist > promptDistance) {
        state = EYE_TARGET_STATES.UNAVAILABLE;
        const distM = (dist / 100).toFixed(1).replace('.', ',');
        const maxM = (promptDistance / 100).toFixed(1).replace('.', ',');
        reason = `Fora do alcance (${distM} m / máx. ${maxM} m)`;
    }

    const controlHint = String(candidate.controlHint || 'F').trim().slice(0, 16) || 'F';
    const actionLabel = String(candidate.actionLabel || 'Interagir').trim().slice(0, 48) || 'Interagir';

    return {
        id: String(candidate.id || '').trim(),
        kind: String(candidate.kind || 'interact').trim(),
        providerId: candidate.providerId ? String(candidate.providerId) : null,
        label: String(candidate.label || 'Alvo Interativo').trim().slice(0, 80),
        actionLabel,
        controlHint,
        state,
        stateLabel: EYE_STATE_LABELS[state],
        reason,
        distanceCm: dist,
        distanceLabel: dist === null ? '' : (dist < 100 ? '< 1 m' : `${Math.round(dist / 100)} m`),
        position: candidate.position || null,
        priority: Number(candidate.priority) || 0,
        actorName: candidate.actorName || null,
        levelObjectKey: candidate.levelObjectKey || null,
        seatAction: candidate.seatAction || null,
    };
}

/**
 * Seleciona o alvo do mundo realmente sob a retícula central (sem menus pessoais).
 */
function selectMagicEyeTarget({
    candidates = [],
    camera = null,
    playerPos = null,
    traceHit = null,
    maxRadiusCm = 1800,
    minDot = 0.84,
    hasCharacter = true,
} = {}) {
    const aim = camera?.position && camera?.rotation
        ? computeWorldAim({ cameraPos: camera.position, cameraRot: camera.rotation, rangeCm: maxRadiusCm })
        : null;

    let best = null;
    let bestScore = -Infinity;
    let nearbyCount = 0;
    const projectedCandidates = [];

    let rightVec = null;
    let upVec = null;
    if (camera?.rotation) {
        const yawRad = (Number(camera.rotation.yaw) || 0) * (Math.PI / 180);
        const pitchRad = (Number(camera.rotation.pitch) || 0) * (Math.PI / 180);
        rightVec = { x: -Math.sin(yawRad), y: Math.cos(yawRad), z: 0 };
        upVec = {
            x: -Math.sin(pitchRad) * Math.cos(yawRad),
            y: -Math.sin(pitchRad) * Math.sin(yawRad),
            z: Math.cos(pitchRad),
        };
    }

    for (const rawCandidate of Array.isArray(candidates) ? candidates : []) {
        if (!rawCandidate || PERSONAL_SERVICE_TARGETS.has(rawCandidate.serviceTarget || rawCandidate.id)) {
            continue;
        }
        const evaluated = evaluateEyeTarget(rawCandidate, {
            playerPos,
            camera,
            traceHit,
            maxRadiusCm,
            hasCharacter,
        });
        if (!evaluated || !evaluated.id) continue;

        if (evaluated.distanceCm !== null && evaluated.distanceCm > maxRadiusCm) {
            continue;
        }
        nearbyCount += 1;

        if (aim && evaluated.position && rightVec && upVec) {
            const dx = (Number(evaluated.position.x) || 0) - aim.start.x;
            const dy = (Number(evaluated.position.y) || 0) - aim.start.y;
            const dz = (Number(evaluated.position.z) || 0) - aim.start.z;
            const depth = (dx * aim.forward.x) + (dy * aim.forward.y) + (dz * aim.forward.z);
            if (depth > 30) {
                const horiz = (dx * rightVec.x) + (dy * rightVec.y) + (dz * rightVec.z);
                const vert = (dx * upVec.x) + (dy * upVec.y) + (dz * upVec.z);
                const sx = 50 + Math.max(-36, Math.min(36, (horiz / depth) * 58));
                const sy = 50 - Math.max(-34, Math.min(34, (vert / depth) * 92));
                projectedCandidates.push({
                    id: evaluated.id,
                    label: evaluated.label,
                    state: evaluated.state,
                    distanceLabel: evaluated.distanceLabel || '',
                    distanceCm: evaluated.distanceCm,
                    xPct: Math.round(sx * 10) / 10,
                    yPct: Math.round(sy * 10) / 10,
                });
            }
        }

        let matchedByTrace = false;
        let score = 0;

        if (traceHit && typeof traceHit === 'object') {
            if (evaluated.levelObjectKey && traceHit.levelObjectKey && evaluated.levelObjectKey === traceHit.levelObjectKey) {
                matchedByTrace = true;
                score += 1200;
            }
            if (evaluated.actorName && traceHit.actor?.name && evaluated.actorName === traceHit.actor.name) {
                matchedByTrace = true;
                score += 1100;
            }
            if (evaluated.position && traceHit.position) {
                const hitDist = distanceCm(evaluated.position, traceHit.position);
                if (hitDist <= 220) {
                    matchedByTrace = true;
                    score += Math.max(0, 600 - hitDist);
                }
            }
        }

        if (aim && evaluated.position) {
            const dx = (Number(evaluated.position.x) || 0) - aim.start.x;
            const dy = (Number(evaluated.position.y) || 0) - aim.start.y;
            const dz = (Number(evaluated.position.z) || 0) - aim.start.z;
            const mag = Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
            const dot = mag > 1 ? ((dx * aim.forward.x) + (dy * aim.forward.y) + (dz * aim.forward.z)) / mag : 1;
            const effectivePromptDist = Math.max(120, Number(rawCandidate.promptDistance) || Number(rawCandidate.radius) || maxRadiusCm);
            let effectiveMinDot = minDot;
            if (evaluated.distanceCm !== null && evaluated.distanceCm <= effectivePromptDist) {
                if (evaluated.distanceCm <= 400) {
                    effectiveMinDot = Math.min(minDot, 0.55);
                } else if (evaluated.distanceCm <= 1050) {
                    effectiveMinDot = Math.min(minDot, 0.72);
                }
            }
            if (!matchedByTrace && dot < effectiveMinDot) {
                continue;
            }
            score += dot * 500;
        } else if (!matchedByTrace) {
            if (evaluated.distanceCm === null || evaluated.distanceCm > 350) continue;
        }

        if (evaluated.state === EYE_TARGET_STATES.AVAILABLE) score += 80;
        score += Math.max(-50, Math.min(50, evaluated.priority));
        if (evaluated.distanceCm !== null) {
            score -= evaluated.distanceCm * 0.05;
        }

        if (score > bestScore) {
            bestScore = score;
            best = evaluated;
        }
    }

    const nearbyPoints = projectedCandidates
        .filter((p) => !best || p.id !== best.id)
        .sort((a, b) => (Number(a.distanceCm) || 99999) - (Number(b.distanceCm) || 99999))
        .slice(0, 6);

    return {
        target: best,
        nearbyCount,
        nearbyPoints,
    };
}

/**
 * Monta páginas disponíveis do Livro do Jogador (`Esc`) ocultando sistemas indisponíveis na fase atual.
 */
function buildPlayerBookPayload({
    snapshot = null,
    customPages = [],
    initialPage = null,
    bookConfig = {},
    hudLayouts = [],
    activeHudSlotIndex = 0,
    logoutConfig = {},
} = {}) {
    const safeSnap = snapshot && typeof snapshot === 'object' ? snapshot : {};
    const char = safeSnap.character || {};
    const onb = safeSnap.onboarding || {};
    const robes = safeSnap.robes || {};
    const wand = safeSnap.wand || null;
    const prog = safeSnap.progression || {};
    const spells = safeSnap.spells || {};
    const res = safeSnap.resources || {};
    const houseTheme = resolveHouseTheme(char.house, 'gryffindor');
    const pages = [];

    const charActions = [];
    if (robes.canReapply) {
        charActions.push({
            id: 'reapply-robes',
            label: 'Reaplicar Vestes da Casa',
            kind: robes.needsReapply ? 'primary' : 'secondary',
            serviceTarget: 'reapply-robes',
            hint: 'Equipa e sincroniza o uniforme escolar da sua Casa sem apagar outros itens.',
        });
    }
    if (onb.hasCharacter) {
        charActions.push({
            id: 'open-sheet',
            label: 'Abrir Ficha Completa',
            kind: 'secondary',
            serviceTarget: 'sheet',
        });
    }
    if (!onb.hasCompletedSorting && onb.hasCharacter) {
        charActions.push({
            id: 'open-sorting',
            label: onb.hasResumeSorting ? 'Retomar Chapéu Seletor' : 'Iniciar Chapéu Seletor',
            kind: 'primary',
            serviceTarget: 'sorting',
        });
    }
    if (res.charactersAvailable) {
        charActions.push({
            id: 'open-characters',
            label: 'Trocar Personagem',
            kind: 'secondary',
            serviceTarget: 'characters',
        });
    }

    pages.push({
        id: 'character',
        order: 10,
        title: bookConfig?.pages?.character || 'Personagem & Casa',
        eyebrow: 'Identidade & Pertencimento',
        badge: char.houseLabel || 'Sem Casa',
        statusText: onb.nextStep || '',
        missingRequirement: !onb.hasCompletedSorting && onb.hasCharacter
            ? 'Cerimônia do Chapéu Seletor ainda não concluída.'
            : null,
        stats: [
            { label: 'Nome', value: char.name || 'Sem personagem' },
            { label: 'Casa', value: char.houseLabel || 'Aguardando seleção' },
            { label: 'Ano Letivo', value: char.academicYearLabel || '1º Ano' },
            { label: 'Linhagem', value: char.bloodStatusLabel || 'Não declarada' },
            { label: 'Origem', value: char.birthPlace || 'Grã-Bretanha' },
            { label: 'Patrono', value: char.patronus || 'Não manifestado' },
            {
                label: 'Vestes Escolares',
                value: robes.statusText || 'Indisponível',
                highlight: robes.needsReapply ? 'warn' : 'ok',
            },
            ...(char.housePoints !== null && char.housePoints !== undefined
                ? [{ label: 'Pontos da Casa', value: String(char.housePoints) }]
                : []),
        ],
        standings: Array.isArray(char.houseStandings) ? char.houseStandings : [],
        actions: charActions,
    });

    if (wand || onb.hasCharacter) {
        const wandActions = [];
        if (onb.hasCharacter) {
            wandActions.push({
                id: 'open-wand',
                label: wand ? 'Inspecionar Varinha' : 'Registrar / Ver Varinha',
                kind: 'primary',
                serviceTarget: 'wand',
            });
        }
        pages.push({
            id: 'wand',
            order: 20,
            title: bookConfig?.pages?.wand || 'Varinha',
            eyebrow: 'Oficina Ollivanders',
            badge: wand?.wood ? `${wand.wood}` : 'Pendente',
            statusText: wand?.wood
                ? 'Vínculo registrado em Ollivanders.'
                : 'Nenhuma varinha registrada na ficha atual.',
            missingRequirement: wand?.wood ? null : 'Vincule sua ficha aprovada ou consulte Ollivanders.',
            stats: wand
                ? [
                    { label: 'Madeira', value: wand.wood || '-' },
                    { label: 'Núcleo', value: wand.core || '-' },
                    { label: 'Comprimento', value: wand.length || '-' },
                    { label: 'Flexibilidade', value: wand.flexibility || '-' },
                    { label: 'Empunhadura', value: wand.handleId || 'Clássica' },
                ]
                : [],
            actions: wandActions,
        });
    }

    if (prog.available || Number(spells.lessonsCount) > 0) {
        pages.push({
            id: 'classes',
            order: 30,
            title: bookConfig?.pages?.classes || 'Aulas & Evolução',
            eyebrow: 'Formação Acadêmica',
            badge: `Nível ${prog.level || 1}`,
            statusText: Number(spells.lessonsCount) > 0
                ? `${spells.lessonsCount} aula(s) registrada(s) no currículo.`
                : 'Acompanhamento de nível, talentos e chamas de Flu.',
            missingRequirement: Number(prog.talentPoints) > 0
                ? null
                : 'Conclua atividades e aulas para acumular novos pontos de talento.',
            stats: [
                { label: 'Nível Bruxo', value: String(prog.level || 1) },
                { label: 'Experiência', value: `${prog.experiencePoints || 0} XP` },
                { label: 'Pontos de Talento', value: String(prog.talentPoints || 0) },
                { label: 'Talentos Ativos', value: String(prog.ownedTalentsCount || 0) },
                { label: 'Chamas de Flu', value: String(prog.flooFlamesCount || 0) },
            ],
            actions: [],
        });
    }

    if (spells.available || Number(spells.unlockedCount) > 0) {
        const list = Array.isArray(spells.unlocked) ? spells.unlocked : [];
        pages.push({
            id: 'spells',
            order: 40,
            title: bookConfig?.pages?.spells || 'Grimório de Feitiços',
            eyebrow: 'Repertório Arcano',
            badge: `${spells.unlockedCount || 0} feitiço(s)`,
            statusText: list.length
                ? 'Feitiços liberados para o seu personagem. Todo feitiço aprendido é usável fora dos 4 espaços rápidos.'
                : 'Nenhum feitiço especial liberado além dos básicos.',
            missingRequirement: list.length ? null : 'Aprenda feitiços em aulas ou missões oficiais.',
            stats: [
                { label: 'Feitiços Conhecidos', value: String(spells.unlockedCount || 0) },
                { label: 'Espaços Rápidos', value: '4' },
            ],
            tags: list,
            actions: [],
        });
    }

    const grimActions = [];
    const grimStats = [];
    if (res.inventoryAvailable) {
        grimStats.push({ label: 'Mochila (Slots)', value: `${res.inventoryUsedSlots || 0}/${res.inventoryTotalSlots || 0}` });
        grimStats.push({ label: 'Itens Nativos', value: String(res.inventoryNativeCount || 0) });
        grimActions.push({ id: 'inv', label: 'Abrir Mochila & Baú', kind: 'primary', serviceTarget: 'inventory' });
    }
    if (res.bankingAvailable) {
        grimStats.push({ label: 'Gringotes', value: res.galleons !== null && res.galleons !== undefined ? `${res.galleons} Galeões` : 'Ativo' });
        grimActions.push({ id: 'bank', label: 'Gringotes', kind: 'secondary', serviceTarget: 'banking' });
    }
    if (res.jobsAvailable) {
        grimStats.push({ label: 'Ofícios', value: res.onDuty ? 'Em Turno' : `${res.jobCount || 0} vínculo(s)` });
        grimActions.push({ id: 'jobs', label: 'Carreira', kind: 'secondary', serviceTarget: 'jobs' });
    }
    if (res.businessAvailable) {
        grimStats.push({ label: 'Negócios', value: `${res.managedBusinessCount || 0} sob gestão` });
        grimActions.push({ id: 'biz', label: 'Negócios', kind: 'secondary', serviceTarget: 'business' });
    }
    if (res.beastsAvailable) {
        grimStats.push({ label: 'Criaturas', value: String(res.beastCount || 0) });
        grimActions.push({ id: 'beasts', label: 'Maleta de Criaturas', kind: 'secondary', serviceTarget: 'beasts' });
    }
    if (res.emotesAvailable) {
        grimActions.push({ id: 'emotes', label: 'Expressões', kind: 'secondary', serviceTarget: 'emotes' });
    }
    if (res.pendingDuel) {
        grimActions.push({ id: 'duel', label: 'Aceitar Duelo Pendente', kind: 'primary', serviceTarget: 'duel-accept' });
    }

    if (grimStats.length > 0 || grimActions.length > 0) {
        pages.push({
            id: 'grimoire',
            order: 50,
            title: bookConfig?.pages?.grimoire || 'Grimório & Recursos',
            eyebrow: 'Bens & Ofícios',
            badge: `${grimStats.length} registro(s)`,
            statusText: 'Acesse sistemas pessoais disponíveis ao seu personagem.',
            stats: grimStats,
            actions: grimActions,
        });
    }

    for (const custom of Array.isArray(customPages) ? customPages : []) {
        if (!custom || custom.available === false || !custom.id) continue;
        const pageId = String(custom.id);
        const normalizedStats = Array.isArray(custom.stats)
            ? custom.stats
            : (Array.isArray(custom.highlights) ? custom.highlights : []);
        const normalizedPage = {
            id: pageId,
            order: Number.isFinite(Number(custom.order)) ? Number(custom.order) : 60,
            title: String(custom.title || pageId),
            eyebrow: String(custom.eyebrow || 'Sistema de Hogwarts'),
            badge: custom.badge ? String(custom.badge) : '',
            statusText: String(custom.statusText ?? custom.status ?? custom.body ?? ''),
            missingRequirement: custom.missingRequirement || null,
            stats: normalizedStats,
            tags: Array.isArray(custom.tags) ? custom.tags : [],
            actions: Array.isArray(custom.actions) ? custom.actions : [],
            ...(custom.providerId ? { providerId: String(custom.providerId) } : {}),
            ...(custom.grimoire && typeof custom.grimoire === 'object' ? { grimoire: custom.grimoire } : {}),
            ...(custom.classesView && typeof custom.classesView === 'object' ? { classesView: custom.classesView } : {}),
            ...(custom.lifeskillsView && typeof custom.lifeskillsView === 'object' ? { lifeskillsView: custom.lifeskillsView } : {}),
            ...(custom.collectiblesView && typeof custom.collectiblesView === 'object' ? { collectiblesView: custom.collectiblesView } : {}),
            ...(custom.gringottes && typeof custom.gringottes === 'object' ? { gringottes: custom.gringottes } : {}),
        };
        const existingIdx = pages.findIndex((p) => p.id === pageId);
        if (existingIdx >= 0) {
            pages[existingIdx] = normalizedPage;
        } else {
            pages.push(normalizedPage);
        }
    }

    const sysActions = [
        {
            id: 'open-hud-editor',
            label: 'Editar Posição & Visibilidade da HUD',
            kind: 'primary',
            action: 'open-hud-editor',
            hint: 'Arraste ou oculte elementos individuais da HUD e salve em slots personalizados com nome.',
        },
    ];
    if (onb.needsLink) {
        sysActions.push({
            id: 'link-account',
            label: 'Vincular Conta RP',
            kind: 'primary',
            serviceTarget: 'link',
        });
    }
    if (logoutConfig?.enabled !== false) {
        const secs = Math.max(3, Math.min(60, Math.trunc(Number(logoutConfig?.countdownSeconds) || 10)));
        sysActions.push({
            id: 'quit-game-ritual',
            label: 'Sair e Fechar o Jogo',
            kind: 'secondary',
            action: 'start-logout-ritual',
            hint: `Senta seu personagem no chão por ${secs}s com ritual arcano e fecha o jogo salvando seu estado.`,
        });
    }

    const normalizedSlots = Array.isArray(hudLayouts) ? hudLayouts : [];
    const activeHudSlot = normalizedSlots.find((s) => Number(s.slotIndex) === Number(activeHudSlotIndex) || s.isActive) || null;

    pages.push({
        id: 'system',
        order: 90,
        title: bookConfig?.pages?.system || 'Sistema & Controles',
        eyebrow: 'Orientação & Ajustes',
        badge: activeHudSlot ? activeHudSlot.slotName : (onb.needsLink ? 'Vínculo Pendente' : 'Sincronizado'),
        statusText: 'Personalize o posicionamento da sua HUD por slots ou encerre sua sessão pelo Ritual de Saída.',
        stats: [
            { label: 'Olho Mágico (Mundo)', value: '[ALT] Observar alvos sem travar a câmera' },
            { label: 'Confirmar Alvo', value: '[F] Executar alvo disponível na mira' },
            { label: 'Livro do Jogador', value: '[ESC] Abrir ou fechar este tomo pessoal' },
            {
                label: 'HUD Ativa',
                value: activeHudSlot ? `Slot ${activeHudSlot.slotIndex}: ${activeHudSlot.slotName}` : 'Padrão ACCIO',
            },
            {
                label: 'Vínculo Discord',
                value: onb.verifiedDiscordId
                    ? `Vinculado (${onb.verifiedDiscordId})`
                    : (onb.isTicketBridgeConfigured ? 'Aguardando código de vínculo' : 'Opcional / Local'),
            },
        ],
        hudLayouts: {
            maxSlots: HUD_LAYOUT_MAX_SLOTS,
            activeSlotIndex: activeHudSlot ? Number(activeHudSlot.slotIndex) : 0,
            slots: normalizedSlots,
        },
        actions: sysActions,
    });

    pages.sort((a, b) => a.order - b.order);

    const activePage = pages.some((p) => p.id === initialPage) ? initialPage : pages[0]?.id || 'character';

    return {
        house: houseTheme,
        character: {
            id: char.id || null,
            name: char.name || safeSnap.nickname || 'Bruxo',
            houseLabel: char.houseLabel || 'Sem Casa',
            houseMotto: char.houseMotto || '',
            academicYearLabel: char.academicYearLabel || '1º Ano',
            dormitory: char.dormitory || null,
        },
        summary: {
            dormitory: char.dormitory || (char.houseLabel ? `Comunal ${char.houseLabel}` : 'Aguardando'),
            galleons: res.galleons ?? null,
            inventoryLabel: res.inventoryAvailable
                ? `${res.inventoryUsedSlots || 0}/${res.inventoryTotalSlots || 0} slots`
                : null,
            wandWood: wand?.wood || null,
        },
        onboarding: onb,
        robes,
        recommendations: Array.isArray(safeSnap.recommendations) ? safeSnap.recommendations : [],
        activePage,
        pages,
        generatedAt: safeSnap.generatedAt || new Date().toISOString(),
    };
}

/**
 * Monta metadados seguros para o HUD diegético mínimo da Fase 2.
 */
function buildHudPayload({
    hasCharacter = false,
    house = 'gryffindor',
    houseLabel = 'Hogwarts',
    yearLabel = '1º Ano',
    name = 'Bruxo',
    galleons = null,
    level = null,
} = {}) {
    const cleanLevel = level !== null && level !== undefined && Number.isFinite(Number(level)) && Number(level) > 0
        ? Math.round(Number(level))
        : null;
    return {
        hasCharacter: Boolean(hasCharacter),
        house: resolveHouseTheme(house, 'gryffindor'),
        houseLabel: String(houseLabel || 'Hogwarts').trim().slice(0, 40),
        yearLabel: String(yearLabel || '1º Ano').trim().slice(0, 24),
        name: String(name || 'Bruxo').trim().slice(0, 64),
        galleons: galleons !== null && galleons !== undefined && Number.isFinite(Number(galleons))
            ? Number(galleons)
            : null,
        level: cleanLevel,
    };
}

const GEAR_SLOT_SET = new Set(['Head', 'Face', 'Neck', 'Hand', 'Back', 'Outfit']);

/**
 * Valida pedido de alteração de equipamento ou estilo de varinha vindo da UI.
 */
function normalizeEquipmentRequest(raw = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const kind = String(raw.kind || 'gear').trim().toLowerCase();
    if (kind === 'wand') {
        const style = String(raw.style || '').trim().slice(0, 96);
        if (!style) return null;
        return { kind: 'wand', style };
    }
    const slot = String(raw.slot || '').trim();
    if (!GEAR_SLOT_SET.has(slot)) return null;
    const itemId = raw.itemId ? String(raw.itemId).trim().slice(0, 96) : null;
    const variation = raw.variation ? String(raw.variation).trim().slice(0, 96) : null;
    const sourceKeyRaw = raw.sourceKey ? String(raw.sourceKey).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 96) : '';
    const normalized = {
        kind: 'gear',
        slot,
        itemId,
        variation,
    };
    if (sourceKeyRaw) normalized.sourceKey = sourceKeyRaw;
    return normalized;
}

/**
 * Normaliza configuração de HUD e política central de ocultação de HUD nativa.
 */
function buildHudConfigPayload(cfg = {}) {
    const toggles = cfg?.featureToggles || {};
    const hud = cfg?.hud || {};
    const rawGroups = Array.isArray(hud.nativeGroupsToHide) ? hud.nativeGroupsToHide : ['*'];
    const nativeGroupsToHide = [...new Set(rawGroups.map((g) => String(g || '').trim()).filter(Boolean))];
    const rawKeep = Array.isArray(hud.nativeGroupsKeepVisible) ? hud.nativeGroupsKeepVisible : [];
    const nativeGroupsKeepVisible = [...new Set(rawKeep.map((g) => String(g || '').trim()).filter(Boolean))];
    const normalizedHeight = Number(hud.minimapCaptureHeightCm);
    const minimapCaptureHeightCm = Math.max(
        400,
        Math.min(8000, Number.isFinite(normalizedHeight) && normalizedHeight > 0 ? normalizedHeight : 1600),
    );
    return {
        enabled: toggles.enabled !== false && toggles.hudEnabled !== false,
        hideNativeHudGroups: toggles.hideNativeHudGroups !== false,
        reduceMotion: Boolean(toggles.reduceMotion),
        pollIntervalMs: Math.max(120, Math.min(3000, Number(hud.pollIntervalMs) || 180)),
        minimapPollMs: Math.max(800, Math.min(10000, Number(hud.minimapPollMs) || 1800)),
        minimapSpellSuppressMs: Math.max(0, Math.min(8000, Number(hud.minimapSpellSuppressMs) || 2800)),
        useNativeMinimap: Boolean(hud.useNativeMinimap),
        useMapCapture: Boolean(hud.useMapCapture),
        radarSpanCm: Math.max(2500, Math.min(30000, Number(hud.radarSpanCm) || 9500)),
        compassNpcRangeCm: Math.max(1500, Math.min(100000, Number(hud.compassNpcRangeCm) || 30000)),
        compassMaxMarkers: Math.max(1, Math.min(32, Math.trunc(Number(hud.compassMaxMarkers) || 12))),
        wandToggleKey: String(hud.wandToggleKey || 'f5').trim().toLowerCase().slice(0, 16) || 'f5',
        minimapStyle: ['illustrated', 'raw'].includes(String(hud.minimapStyle || '').toLowerCase())
            ? String(hud.minimapStyle).toLowerCase()
            : 'illustrated',
        minimapCaptureSpanCm: Math.max(1200, Math.min(20000, Number(hud.minimapCaptureSpanCm) || 5500)),
        minimapCaptureHeightCm,
        nativeGroupsToHide,
        nativeGroupsKeepVisible,
    };
}

function buildLogoutConfigPayload(cfg = {}) {
    const logout = cfg?.logout || {};
    const secs = Number(logout.countdownSeconds);
    const moveCm = Number(logout.moveCancelDistanceCm);
    const fadeOutMs = Number(logout.fadeOutMs);
    const hudFadeInMs = Number(logout.hudFadeInMs);
    const standUpHoldMs = Number(logout.standUpHoldMs);
    return {
        enabled: cfg?.featureToggles?.enabled !== false && logout.enabled !== false,
        countdownSeconds: Math.max(3, Math.min(60, Number.isFinite(secs) && secs > 0 ? Math.trunc(secs) : 10)),
        closeGameOnComplete: logout.closeGameOnComplete !== false,
        moveCancelDistanceCm: Math.max(10, Math.min(300, Number.isFinite(moveCm) && moveCm > 0 ? moveCm : 35)),
        fadeOutMs: Math.max(200, Math.min(3000, Number.isFinite(fadeOutMs) && fadeOutMs > 0 ? fadeOutMs : 650)),
        hudFadeInMs: Math.max(200, Math.min(3000, Number.isFinite(hudFadeInMs) && hudFadeInMs > 0 ? hudFadeInMs : 700)),
        standUpHoldMs: Math.max(800, Math.min(6000, Number.isFinite(standUpHoldMs) && standUpHoldMs > 0 ? standUpHoldMs : 2200)),
        vfxSpawnAsset: String(logout.vfxSpawnAsset || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE'),
        vfxAuraAsset: String(logout.vfxAuraAsset || '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies'),
        vfxFinishAsset: String(logout.vfxFinishAsset || '/Game/VFX/Particles/Magic/Apparition/P_Disapparate.P_Disapparate'),
        sfxStart: String(logout.sfxStart || 'UI_Menu_Open'),
        sfxTick: String(logout.sfxTick || 'UI_Menu_Select'),
        sfxCancel: String(logout.sfxCancel || 'UI_Menu_Close'),
        sfxComplete: String(logout.sfxComplete || 'fgb_magic_item_pickup_Play'),
        sfxWake: String(logout.sfxWake || 'fgb_magic_item_pickup_Play'),
        sitMaleEnterClip: String(logout.sitMaleEnterClip || '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Enter_ANM.HUM_STN_SIT_RelaxOnFloor_Enter_ANM'),
        sitMaleLoopClip: String(logout.sitMaleLoopClip || '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Loop_ANM.HUM_STN_SIT_RelaxOnFloor_Loop_ANM'),
        sitMaleExitClip: String(logout.sitMaleExitClip || '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Exit_ANM.HUM_STN_SIT_RelaxOnFloor_Exit_ANM'),
        sitFemaleEnterClip: String(logout.sitFemaleEnterClip || '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Enter_ANM.HUF_STN_SIT_RelaxOnFloor_Enter_ANM'),
        sitFemaleLoopClip: String(logout.sitFemaleLoopClip || '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Loop_ANM.HUF_STN_SIT_RelaxOnFloor_Loop_ANM'),
        sitFemaleExitClip: String(logout.sitFemaleExitClip || '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Exit_ANM.HUF_STN_SIT_RelaxOnFloor_Exit_ANM'),
        sitFallbackClip: String(logout.sitFallbackClip || '/Game/Animation/Human/Hu_Sit_RelaxOnFloor_ForFloo_anm.Hu_Sit_RelaxOnFloor_ForFloo_anm'),
        standFallbackAbility: String(logout.standFallbackAbility || '/Game/Pawn/Student/Abilities/Reactions/ABL_Getup.ABL_Getup'),
    };
}

const HUD_LAYOUT_MAX_SLOTS = 5;
const HUD_LAYOUT_WIDGETS = Object.freeze(['compass', 'quests', 'vitals', 'spells', 'seasonClock', 'notifications', 'debuffs']);

function normalizeHudSlotName(rawName, slotIndex = 1) {
    const fallback = `Slot ${Math.max(1, Math.min(HUD_LAYOUT_MAX_SLOTS, Math.trunc(Number(slotIndex) || 1)))}`;
    const clean = String(rawName ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
    return clean || fallback;
}

function normalizeHudLayout(rawLayout = {}) {
    const source = rawLayout && typeof rawLayout === 'object' ? rawLayout : {};
    const out = {};
    for (const widget of HUD_LAYOUT_WIDGETS) {
        const entry = source[widget];
        if (!entry || typeof entry !== 'object') {
            out[widget] = null;
            continue;
        }
        const hidden = Boolean(entry.hidden);
        const rawLeft = entry.leftPct;
        const rawTop = entry.topPct;
        const hasCoords = rawLeft !== null && rawLeft !== undefined && rawLeft !== ''
            && rawTop !== null && rawTop !== undefined && rawTop !== ''
            && Number.isFinite(Number(rawLeft)) && Number.isFinite(Number(rawTop));
        const hasOpacity = entry.opacity !== null && entry.opacity !== undefined && entry.opacity !== ''
            && Number.isFinite(Number(entry.opacity));
        const hasScale = entry.scale !== null && entry.scale !== undefined && entry.scale !== ''
            && Number.isFinite(Number(entry.scale));

        if (!hasCoords && !hidden && !hasOpacity && !hasScale) {
            out[widget] = null;
            continue;
        }
        const item = {};
        if (hasCoords) {
            item.leftPct = Math.round(Math.max(0, Math.min(92, Number(rawLeft))) * 100) / 100;
            item.topPct = Math.round(Math.max(0, Math.min(92, Number(rawTop))) * 100) / 100;
        }
        if (hasOpacity) {
            item.opacity = Math.round(Math.max(0.2, Math.min(1, Number(entry.opacity))) * 100) / 100;
        }
        if (hasScale) {
            item.scale = Math.round(Math.max(0.7, Math.min(1.4, Number(entry.scale))) * 100) / 100;
        }
        if (hidden) {
            item.hidden = true;
        }
        out[widget] = item;
    }
    return out;
}

/**
 * Calcula azimute em graus (0..360) entre origem e destino no plano XY.
 */
function computeCompassBearingDeg(fromPos, toPos) {
    if (!fromPos || !toPos) return null;
    const dx = Number(toPos.x || 0) - Number(fromPos.x || 0);
    const dy = Number(toPos.y || 0) - Number(fromPos.y || 0);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const rad = Math.atan2(dy, dx);
    const deg = ((rad * 180) / Math.PI + 360) % 360;
    return Math.round(deg);
}

function buildWorldMapConfigPayload(cfg = {}, worldMapsCfg = null) {
    const toggles = cfg?.featureToggles || {};
    const wm = cfg?.worldMap || {};
    const showPlayers = ['none', 'nearby', 'staff', 'all'].includes(String(wm.showPlayers || '').toLowerCase())
        ? String(wm.showPlayers).toLowerCase()
        : 'nearby';
    return {
        enabled: toggles.enabled !== false && wm.enabled !== false,
        key: String(wm.key || 'm').trim().toLowerCase() || 'm',
        showNativeMapIcons: wm.showNativeMapIcons === true,
        showLocations: wm.showLocations !== false,
        showQuests: wm.showQuests !== false,
        showCustomBlips: wm.showCustomBlips !== false,
        showNpcs: wm.showNpcs !== false,
        showPlayers,
        nearbyPlayersRadiusCm: Math.max(1500, Math.min(50000, Number(wm.nearbyPlayersRadiusCm) || 9000)),
        showAllPlayersToStaff: wm.showAllPlayersToStaff !== false,
        hideTacticalGrid: worldMapsCfg?.hideTacticalGrid !== false,
        defaultMapId: String(worldMapsCfg?.defaultMapId || 'overland'),
    };
}

function resolveCatalogMapId(areaId, pos = null, worldMapsCfg = null) {
    try {
        const Proj = require('../ui/worldmap/projection');
        if (worldMapsCfg && Proj?.configure) {
            Proj.configure(worldMapsCfg);
        }
        if (Proj?.resolveMapId) {
            return Proj.resolveMapId(areaId, pos, { allowTactical: false });
        }
    } catch (_) { }
    const low = String(areaId || '').trim().toLowerCase();
    if (!low || low === 'overland' || low.includes('overland') || low.includes('hogwarts') || low.includes('hogsmeade') || low.includes('highlands')) {
        return 'overland';
    }
    if (low === 'diagon_alley' || low.includes('londondungeon') || low.includes('diagon') || low.includes('london') || low === 'dungeon') {
        return 'diagon_alley';
    }
    return String(worldMapsCfg?.defaultMapId || 'overland');
}

function buildWorldMapStaticCatalog(locationsRaw = {}, zonesRaw = {}, atlasRaw = {}, worldMapsCfg = null) {
    const out = [];
    const seen = new Set();
    const push = (entry) => {
        if (!entry?.id || seen.has(entry.id)) return;
        const px = Number(entry?.position?.x);
        const py = Number(entry?.position?.y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) return;
        seen.add(entry.id);
        const item = {
            id: String(entry.id),
            category: String(entry.category || 'location'),
            icon: String(entry.icon || 'landmark'),
            color: String(entry.color || '#d4af37'),
            label: String(entry.label || entry.id),
            description: String(entry.description || ''),
            areaId: String(entry.areaId || 'Overland'),
            mapId: entry.mapId || resolveCatalogMapId(entry.areaId || 'Overland', entry.position, worldMapsCfg),
            position: {
                x: Math.round(px * 100) / 100,
                y: Math.round(py * 100) / 100,
                z: Number.isFinite(Number(entry.position.z)) ? Math.round(Number(entry.position.z) * 100) / 100 : 0,
            },
            radiusCm: Math.max(0, Number(entry.radiusCm) || 0),
        };
        if (entry.floor) item.floor = String(entry.floor);
        if (entry.wing) item.wing = String(entry.wing);
        if (Number.isFinite(Number(entry.priority))) item.priority = Number(entry.priority);
        out.push(item);
    };

    const locs = locationsRaw && typeof locationsRaw === 'object' ? locationsRaw : {};
    for (const [k, def] of Object.entries(locs.spawns || {})) {
        if (!def || def.enabled === false || !def.position) continue;
        push({
            id: `loc:spawn:${k}`,
            category: k === 'hogsmeadeStation' ? 'travel' : 'landmark',
            icon: k === 'hogsmeadeStation' ? 'travel' : 'landmark',
            color: '#93c5fd',
            label: def.label || k,
            description: def.description || 'Ponto de referência oficial.',
            areaId: def.areaId || 'Overland',
            position: def.position,
        });
    }
    for (const [k, def] of Object.entries(locs.interactions || {})) {
        if (!def || def.enabled === false || !def.position) continue;
        const isWand = k.toLowerCase().includes('ollivander');
        const isBank = k.toLowerCase().includes('gringotts');
        push({
            id: `loc:interact:${k}`,
            category: isBank ? 'shop' : (isWand ? 'magic' : 'quest'),
            icon: isWand ? 'wand' : (isBank ? 'bank' : 'star'),
            color: '#f5c451',
            label: def.label || k,
            description: def.description || 'Ponto interativo oficial.',
            areaId: def.areaId || 'Sil_LondonDungeon_DungeonMap',
            position: def.position,
        });
    }
    for (const [k, def] of Object.entries(locs.diagonShops || {})) {
        if (!def || def.enabled === false || !def.position) continue;
        push({
            id: `loc:shop:${def.id || k}`,
            category: 'shop',
            icon: 'shop',
            color: '#5eead4',
            label: def.label || k,
            description: def.description || 'Estabelecimento comercial oficial.',
            areaId: def.areaId || 'Sil_LondonDungeon_DungeonMap',
            position: def.position,
        });
    }

    const rawZones = zonesRaw?.zones !== undefined ? zonesRaw.zones : zonesRaw;
    const zones = Array.isArray(rawZones) ? rawZones : (rawZones && typeof rawZones === 'object' ? Object.values(rawZones) : []);
    for (const z of zones) {
        if (!z || z.enabled === false) continue;
        let pos = z.center || z.position || null;
        if (!pos && z.bounds && typeof z.bounds === 'object') {
            const minX = Number(z.bounds.minX);
            const maxX = Number(z.bounds.maxX);
            const minY = Number(z.bounds.minY);
            const maxY = Number(z.bounds.maxY);
            if (Number.isFinite(minX) && Number.isFinite(maxX) && Number.isFinite(minY) && Number.isFinite(maxY)) {
                pos = {
                    x: (minX + maxX) / 2,
                    y: (minY + maxY) / 2,
                    z: Number(z.bounds.minZ) || 0,
                };
            }
        }
        if (!pos) continue;
        const isDanger = String(z.banner?.dangerLevel || '').toLowerCase().includes('danger') || String(z.id || '').toLowerCase().includes('spider');
        push({
            id: `loc:zone:${z.id || z.label || out.length}`,
            category: isDanger ? 'danger' : 'landmark',
            icon: isDanger ? 'danger' : 'house',
            color: isDanger ? '#f87171' : '#e6c675',
            label: z.label || z.name || z.id,
            description: z.description || 'Zona oficial do servidor VICCS Accio.',
            areaId: z.areaId || 'Overland',
            position: pos,
        });
    }

    return out;
}

module.exports = {
    VALID_HOUSES,
    GEAR_SLOT_SET,
    resolveHouseTheme,
    normalizeParchmentPayload,
    resolveAudioCue,
    distanceCm,
    collectNearbyInteractions,
    buildWizardEyeActions,
    EYE_TARGET_STATES,
    EYE_STATE_LABELS,
    PERSONAL_SERVICE_TARGETS,
    computeWorldAim,
    evaluateEyeTarget,
    selectMagicEyeTarget,
    buildPlayerBookPayload,
    buildHudPayload,
    buildHudConfigPayload,
    buildLogoutConfigPayload,
    buildWorldMapConfigPayload,
    buildWorldMapStaticCatalog,
    HUD_LAYOUT_MAX_SLOTS,
    HUD_LAYOUT_WIDGETS,
    normalizeHudSlotName,
    normalizeHudLayout,
    computeCompassBearingDeg,
    normalizeEquipmentRequest,
};
