// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Hub do Menu de Pausa (Snapshot & Destinos Server-Side)
// Arquivo: server/hub-snapshot.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const HUB_ICON_BASE = 'fw://resources/viccs-ui/ui/assets';
const DEFAULT_CACHE_TTL_MS = 2000;
const REPORT_MAX_BODY_LEN = 1000;
const REPORT_MIN_BODY_LEN = 10;
const REPORT_RATE_LIMIT = 2;
const REPORT_RATE_WINDOW_MS = 60000;

const REPORT_CATEGORIES = Object.freeze([
    { id: 'bug', label: 'Falha técnica / bug' },
    { id: 'ui', label: 'Interface ou tela' },
    { id: 'voice', label: 'Voz ou conjuração vocal' },
    { id: 'map', label: 'Mapa, local ou travamento' },
    { id: 'economy', label: 'Inventário, loja ou Galeões' },
    { id: 'abuse', label: 'Conduta / denúncia' },
    { id: 'other', label: 'Outro assunto' },
]);

const VALID_REPORT_CATEGORY_IDS = new Set(REPORT_CATEGORIES.map((c) => c.id));

const AREA_LABELS_PT = Object.freeze({
    overland: 'Terras Altas da Escócia',
    hogwarts: 'Castelo de Hogwarts',
    hogsmeade: 'Vila de Hogsmeade',
    diagon_alley: 'Beco Diagonal',
    diagon: 'Beco Diagonal',
    sil_londondungeon_dungeonmap: 'Beco Diagonal',
    london: 'Londres Bruxa',
    forbidden_forest: 'Floresta Proibida',
    azkaban: 'Azkaban',
    gringotts: 'Gringotes',
    ollivanders: 'Olivaras',
    great_hall: 'Salão Principal',
    dungeon: 'Masmorras',
});

function clampPct(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizePercentFromPair(current, max) {
    const cur = Number(current);
    const mx = Number(max);
    if (!Number.isFinite(cur)) return null;
    if (Number.isFinite(mx) && mx > 0) {
        return clampPct((cur / mx) * 100);
    }
    return clampPct(cur);
}

function formatPttLabel(raw) {
    const k = String(raw || 'v').trim().toLowerCase();
    if (!k) return 'V';
    if (k === 'mouse4') return 'Mouse 4';
    if (k === 'mouse5') return 'Mouse 5';
    if (k === 'mouse3') return 'Mouse 3';
    if (k === 'capslock') return 'Caps Lock';
    if (k === 'space') return 'Espaço';
    return k.toUpperCase();
}

function resolvePlayerLocationLabel(player, worldMapsProjection = null) {
    try {
        const loc = typeof player?.location === 'function'
            ? player.location()
            : (player?.location && typeof player.location === 'object' ? player.location : null);
        const rawArea = String(loc?.areaId || player?.areaId || '').trim();
        const rawMap = String(loc?.mapPath || loc?.map || player?.map || '').trim();
        const pos = loc?.position || (typeof player?.position === 'object' ? player.position : null) || null;

        if (worldMapsProjection && typeof worldMapsProjection.resolveMapId === 'function' && (rawArea || rawMap || pos)) {
            const mapId = worldMapsProjection.resolveMapId(rawArea || rawMap, pos, { detail: true });
            const meta = typeof worldMapsProjection.getMapMeta === 'function' ? worldMapsProjection.getMapMeta(mapId) : null;
            if (meta?.label) return String(meta.label);
            if (mapId && AREA_LABELS_PT[String(mapId).toLowerCase()]) {
                return AREA_LABELS_PT[String(mapId).toLowerCase()];
            }
        }

        const areaKey = rawArea.toLowerCase();
        if (areaKey && AREA_LABELS_PT[areaKey]) return AREA_LABELS_PT[areaKey];

        const mapKey = rawMap.toLowerCase();
        if (mapKey) {
            if (mapKey.includes('london') || mapKey.includes('diagon')) return 'Beco Diagonal';
            if (mapKey.includes('azkaban')) return 'Azkaban';
            if (mapKey.includes('hogsmeade')) return 'Vila de Hogsmeade';
            if (mapKey.includes('hogwarts')) return 'Castelo de Hogwarts';
            if (AREA_LABELS_PT[mapKey]) return AREA_LABELS_PT[mapKey];
        }

        if (rawArea && !/^(none|null|undefined)$/i.test(rawArea)) {
            return rawArea.replace(/[_-]+/g, ' ').trim().slice(0, 64);
        }
    } catch (_) {}
    return 'Hogwarts';
}

function validateProblemReport(raw = {}) {
    const payload = raw && typeof raw === 'object' ? raw : {};
    const category = String(payload.category || '').trim().toLowerCase();
    const body = String(payload.body || '')
        .replace(/\r\n/g, '\n')
        .replace(/\u0000/g, '')
        .trim();

    if (!VALID_REPORT_CATEGORY_IDS.has(category)) {
        return { ok: false, code: 'invalid_category', message: 'Escolha uma categoria válida para o relato.' };
    }
    if (body.length < REPORT_MIN_BODY_LEN) {
        return { ok: false, code: 'body_too_short', message: `Descreva o problema com pelo menos ${REPORT_MIN_BODY_LEN} caracteres.` };
    }
    if (body.length > REPORT_MAX_BODY_LEN) {
        return { ok: false, code: 'body_too_long', message: `Limite máximo de ${REPORT_MAX_BODY_LEN} caracteres.` };
    }

    return { ok: true, category, body };
}

function buildDefaultDestinations() {
    return [
        // ─── Disponíveis na 1ª leva (9) ────────────────────────────
        {
            id: 'inventory',
            label: 'Inventário',
            icon: `${HUB_ICON_BASE}/hud/action-bag.svg`,
            group: 'personal',
            order: 10,
            shortcut: 'I',
            description: 'Baú, grade tática e equipamentos',
            available: (ctx) => ctx.resources?.inventoryAvailable !== false
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            action: { type: 'service', target: 'inventory' },
            resource: 'viccs-ui',
        },
        {
            id: 'spells',
            label: 'Feitiços',
            icon: `${HUB_ICON_BASE}/hud/action-spells.svg`,
            group: 'personal',
            order: 20,
            description: 'Repertório aprendido (usável fora dos 4 slots)',
            available: (ctx) => ctx.spells?.available
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            badge: (ctx) => {
                const count = Number(ctx.spells?.unlockedCount || 0);
                return count > 0 ? count : null;
            },
            action: { type: 'page', target: 'spells' },
            resource: 'viccs-ui',
        },
        {
            id: 'emotes',
            label: 'Animações',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_FG_Actions.png`,
            group: 'social',
            order: 30,
            description: 'Posturas, gestos e expressões RP',
            available: (ctx) => ctx.resources?.emotesAvailable !== false
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            action: { type: 'service', target: 'emotes' },
            resource: 'viccs-ui',
        },
        {
            id: 'characters',
            label: 'Trocar de Personagem',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Category_Relationships.png`,
            group: 'account',
            order: 40,
            description: 'Alternar bruxo ou editar aparência',
            available: (ctx) => ctx.resources?.charactersAvailable !== false
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            action: { type: 'service', target: 'characters' },
            resource: 'viccs-ui',
        },
        {
            id: 'classes',
            label: 'Livro do Aluno',
            icon: `${HUB_ICON_BASE}/hud/action-book.svg`,
            group: 'academic',
            order: 50,
            description: 'Aulas, evolução e chamas de Flu',
            available: (ctx) => (ctx.progression?.available || Number(ctx.spells?.lessonsCount || 0) > 0)
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            badge: (ctx) => {
                const tp = Number(ctx.progression?.talentPoints || 0);
                return tp > 0 ? tp : null;
            },
            action: { type: 'page', target: 'classes' },
            resource: 'viccs-ui',
        },
        {
            id: 'lifeskills',
            label: 'Ofícios & Artesanato',
            icon: `${HUB_ICON_BASE}/hl/lifeskills/UI_T_HerbologyStationClassroom.png`,
            group: 'progression',
            order: 52,
            description: 'Cadeias de coleta, produção e especialização',
            available: (ctx) => ctx.resources?.lifeskillsAvailable !== false
                ? { ok: true }
                : { ok: false, reason: 'Indisponível no momento' },
            action: { type: 'page', target: 'lifeskills' },
            resource: 'viccs-ui',
        },
        {
            id: 'gringottes',
            label: 'Gringottes',
            icon: `${HUB_ICON_BASE}/hl/items/galleons.png`,
            group: 'economy',
            order: 55,
            description: 'Cofre pessoal, saldo em Galeões e tabela econômica',
            available: () => ({ ok: true }),
            action: { type: 'page', target: 'economy' },
            resource: 'viccs-ui',
        },
        {
            id: 'map',
            label: 'Mapa',
            icon: `${HUB_ICON_BASE}/hud/action-map.svg`,
            group: 'world',
            order: 60,
            shortcut: 'M',
            description: 'Atlas cartográfico de Hogwarts e arredores',
            available: () => ({ ok: true }),
            action: { type: 'internal', target: 'worldmap' },
            resource: 'viccs-ui',
        },
        {
            id: 'voice',
            label: 'Voz',
            icon: `${HUB_ICON_BASE}/hud/action-voice.svg`,
            group: 'system',
            order: 70,
            description: 'Microfone, tecla PTT e calibração local',
            available: () => ({ ok: true }),
            action: { type: 'page', target: 'voice' },
            resource: 'viccs-ui',
        },
        {
            id: 'hud-editor',
            label: 'Menu de HUD',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Icon_InteractType_SancExpansions.png`,
            group: 'system',
            order: 72,
            description: 'Editar posição, presets, visibilidade e brilho dos nós da HUD',
            available: () => ({ ok: true }),
            action: { type: 'internal', target: 'hudEditor' },
            resource: 'viccs-ui',
        },
        {
            id: 'crosshair',
            label: 'Mira / Crosshair',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Map_Reticle.png`,
            group: 'system',
            order: 75,
            description: 'Editor de mira ao segurar botão direito, presets e código',
            available: () => ({ ok: true }),
            action: { type: 'internal', target: 'crosshair' },
            resource: 'viccs-ui',
        },
        {
            id: 'keybinds',
            label: 'Atalhos & Câmera',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_TUT_AimMode.png`,
            group: 'system',
            order: 78,
            description: 'Remapear teclas, 1ª/3ª pessoa e distância da câmera',
            available: () => ({ ok: true }),
            action: { type: 'internal', target: 'keybinds' },
            resource: 'viccs-ui',
        },
        {
            id: 'help',
            label: 'Ajuda',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Icon_InteractType_InfoHub.png`,
            group: 'system',
            order: 80,
            description: 'Controles, voz e regras resumidas',
            available: () => ({ ok: true }),
            action: { type: 'page', target: 'help' },
            resource: 'viccs-ui',
        },
        {
            id: 'report',
            label: 'Relatar Problema',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_GenericError.png`,
            group: 'system',
            order: 90,
            description: 'Enviar relato técnico ou denúncia à equipe',
            available: () => ({ ok: true }),
            action: { type: 'page', target: 'report' },
            resource: 'viccs-ui',
        },

        // ─── Visíveis e bloqueados com motivo (8) ──────────────────
        {
            id: 'mail',
            label: 'Cartas',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_MailUnopened.png`,
            group: 'social',
            order: 100,
            description: 'Correio de corujas e correspondências',
            available: () => ({ ok: false, reason: 'em breve' }),
            action: { type: 'event', target: 'viccs:mail:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'library',
            label: 'Biblioteca',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_AesopsSilverBook.png`,
            group: 'academic',
            order: 110,
            description: 'Acervo arcano e tomos catalogados',
            available: () => ({ ok: false, reason: 'em breve' }),
            action: { type: 'event', target: 'viccs:library:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'sanctuary',
            label: 'Sala Precisa',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Icon_InteractType_SancExpansions.png`,
            group: 'personal',
            order: 120,
            description: 'Santuário pessoal e convites',
            available: () => ({ ok: false, reason: 'em breve' }),
            action: { type: 'event', target: 'viccs:sanctuary:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'album',
            label: 'Álbum de Figurinhas',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_FG_Collections.png`,
            group: 'collections',
            order: 130,
            description: 'Coleção de figurinhas dos Sapos de Chocolate',
            available: () => ({ ok: false, reason: 'em breve' }),
            action: { type: 'event', target: 'viccs:album:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'season',
            label: 'Temporada',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_TalentPointIcon.png`,
            group: 'progression',
            order: 140,
            description: 'Trilha sazonal e recompensas',
            available: () => ({ ok: false, reason: 'em breve' }),
            action: { type: 'event', target: 'viccs:season:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'crystals',
            label: 'Resgate com Cristais',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_MoonstonePowder.png`,
            group: 'economy',
            order: 150,
            description: 'Loja cosmética em Cristais',
            available: () => ({ ok: false, reason: 'em breve — aguarda gateway' }),
            action: { type: 'event', target: 'viccs:crystals:open' },
            resource: 'viccs-ui',
        },
        {
            id: 'identity',
            label: 'Carteira de Identidade',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_Category_Notes.png`,
            group: 'personal',
            order: 160,
            description: 'Registro oficial do Ministério da Magia',
            available: () => ({ ok: false, reason: 'ainda não emitida pelo Ministério' }),
            action: { type: 'service', target: 'sheet' },
            resource: 'viccs-ui',
        },
        {
            id: 'duels',
            label: 'Duelos',
            icon: `${HUB_ICON_BASE}/hl/icons/UI_T_FGC_Duel_Techniques.png`,
            group: 'social',
            order: 170,
            description: 'Desafios mágicos formais',
            available: (ctx) => ctx.resources?.pendingDuel
                ? { ok: true }
                : { ok: false, reason: 'nenhum desafio pendente' },
            badge: (ctx) => (ctx.resources?.pendingDuel ? 1 : null),
            action: { type: 'service', target: 'duel-accept' },
            resource: 'viccs-ui',
        },
    ];
}

function getHelpPageDefinition() {
    return {
        id: 'help',
        order: 82,
        title: 'Ajuda & Controles',
        eyebrow: 'Guia Rápido de Hogwarts',
        badge: 'Referência',
        statusText: 'Atalhos principais, uso de voz local e orientações básicas para jogar com fluidez.',
        clausesTitle: 'Regras & Dicas Essenciais',
        clauses: [
            'ESC abre e fecha este Hub do Jogador. Quando outro painel estiver aberto, ESC fecha primeiro o painel ativo.',
            'ALT ativa o Olho Mágico para observar objetos, móveis e interações válidas ao redor.',
            'TAB abre o Menu Radial rápido (Varinha, Vassoura, Montaria e slots 4–8 equipados no inventário).',
            'Voz local: segure a tecla PTT configurada (aba Voz) para falar por proximidade ou conjurar qualquer feitiço aprendido.',
            'Feitiços aprendidos podem ser usados fora dos 4 slots rápidos via voz. Os slots 1–4 continuam sendo atalhos diretos.',
            'Para sair com segurança, use o botão Sair com segurança no rodapé do hub.',
        ],
        stats: [
            { label: 'Hub / Pausa', value: 'ESC' },
            { label: 'Inventário', value: 'I' },
            { label: 'Mapa 2D', value: 'M' },
            { label: 'Menu Radial', value: 'TAB' },
            { label: 'Olho Mágico', value: 'ALT' },
            { label: 'Sacar Varinha', value: 'F5' },
        ],
        actions: [
            { id: 'help-open-voice', label: 'Abrir Configurações de Voz', kind: 'primary', openTab: 'voice' },
            { id: 'help-open-report', label: 'Relatar um Problema', kind: 'secondary', openTab: 'report' },
        ],
    };
}

function getReportPageDefinition() {
    return {
        id: 'report',
        order: 84,
        title: 'Relatar Problema',
        eyebrow: 'Suporte & Auditoria',
        badge: 'Equipe',
        statusText: 'Envie um relato curto diretamente para a equipe. Seu personagem e local atual são anexados automaticamente.',
        stats: [],
        reportForm: {
            categories: REPORT_CATEGORIES,
            minLength: REPORT_MIN_BODY_LEN,
            maxLength: REPORT_MAX_BODY_LEN,
        },
        actions: [],
    };
}

function normalizeDestinationSpec(spec = {}, fallbackResource = 'custom') {
    if (!spec || typeof spec !== 'object') {
        throw new TypeError('hub.registerDestination exige um objeto de especificação');
    }
    const id = String(spec.id || '').trim().toLowerCase();
    const label = String(spec.label || '').trim();
    const actionType = String(spec.action?.type || '').trim().toLowerCase();
    const actionTarget = String(spec.action?.target || '').trim();

    if (!id || !/^[a-z0-9:_-]{1,64}$/.test(id)) {
        throw new TypeError('hub.registerDestination exige id válido ([a-z0-9:_-], até 64 chars)');
    }
    if (!label) {
        throw new TypeError(`hub.registerDestination('${id}') exige label`);
    }
    if (!['page', 'service', 'event', 'internal'].includes(actionType) || !actionTarget) {
        throw new TypeError(`hub.registerDestination('${id}') exige action { type: 'page'|'service'|'event'|'internal', target }`);
    }

    const resource = String(spec.resource || fallbackResource || 'custom').trim();
    return {
        id,
        resource,
        label: label.slice(0, 64),
        icon: String(spec.icon || `${HUB_ICON_BASE}/hud/action-book.svg`).trim(),
        group: String(spec.group || 'personal').trim().slice(0, 32),
        order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : 200,
        shortcut: spec.shortcut ? String(spec.shortcut).trim().toUpperCase().slice(0, 8) : null,
        description: spec.description ? String(spec.description).trim().slice(0, 120) : '',
        badge: typeof spec.badge === 'function' ? spec.badge : null,
        visible: typeof spec.visible === 'function' ? spec.visible : null,
        hiddenWhenUnavailable: Boolean(spec.hiddenWhenUnavailable),
        available: typeof spec.available === 'function' ? spec.available : null,
        action: { type: actionType, target: actionTarget },
    };
}

function createHubService({
    getBookSnapshot,
    getNeedsApi = () => null,
    getEconomyApi = () => null,
    getXpApi = () => null,
    getClassesApi = () => null,
    getVoiceState = () => null,
    getViccsVoiceApi = () => null,
    getDefaultPttKey = () => 'v',
    getDatabase = () => null,
    getCoreApi = () => null,
    getAuditApi = () => null,
    worldMapsProjection = null,
    logger = null,
    nowFn = () => Date.now(),
    cacheTtlMs = DEFAULT_CACHE_TTL_MS,
    reportRateLimit = REPORT_RATE_LIMIT,
    reportRateWindowMs = REPORT_RATE_WINDOW_MS,
} = {}) {
    const destinations = new Map();
    const snapshotCache = new Map();
    const reportTimestampsByPlayer = new Map();

    for (const def of buildDefaultDestinations()) {
        const normalized = normalizeDestinationSpec(def, def.resource || 'viccs-ui');
        destinations.set(normalized.id, normalized);
    }

    function registerDestination(spec, resourceName = 'custom') {
        const normalized = normalizeDestinationSpec(spec, spec?.resource || resourceName);
        destinations.set(normalized.id, normalized);
        snapshotCache.clear();
        return true;
    }

    function unregisterDestination(id, resourceName = null) {
        const key = String(id || '').trim().toLowerCase();
        const current = destinations.get(key);
        if (!current) return false;
        if (resourceName && current.resource !== String(resourceName)) return false;
        const deleted = destinations.delete(key);
        if (deleted) snapshotCache.clear();
        return deleted;
    }

    function clearDestinationsForResource(resourceName) {
        const resName = String(resourceName || '').trim();
        if (!resName) return 0;
        let removed = 0;
        for (const [id, spec] of [...destinations.entries()]) {
            if (spec.resource === resName) {
                destinations.delete(id);
                removed += 1;
            }
        }
        if (removed > 0) snapshotCache.clear();
        return removed;
    }

    function invalidateCharacter(characterId) {
        const cid = Number(characterId || 0);
        if (cid > 0) snapshotCache.delete(cid);
    }

    function invalidatePlayer(playerOrId) {
        if (playerOrId && typeof playerOrId === 'object') {
            const core = getCoreApi?.();
            const cid = Number(core?.characters?.active?.(playerOrId)?.id || 0);
            if (cid > 0) snapshotCache.delete(cid);
            snapshotCache.delete(`p:${playerOrId.id}`);
            return;
        }
        const pid = Number(playerOrId || 0);
        if (pid > 0) snapshotCache.delete(`p:${pid}`);
    }

    function forgetPlayer(playerId) {
        const pid = Number(playerId || 0);
        if (pid > 0) {
            snapshotCache.delete(`p:${pid}`);
            reportTimestampsByPlayer.delete(pid);
        }
    }

    function clearCache() {
        snapshotCache.clear();
        reportTimestampsByPlayer.clear();
    }

    function checkReportRateLimit(playerId) {
        const pid = Number(playerId || 0);
        const now = nowFn();
        const list = (reportTimestampsByPlayer.get(pid) || [])
            .filter((ts) => (now - ts) < reportRateWindowMs);
        if (list.length >= reportRateLimit) {
            const waitSec = Math.max(1, Math.ceil((reportRateWindowMs - (now - list[0])) / 1000));
            return { ok: false, waitSec };
        }
        list.push(now);
        reportTimestampsByPlayer.set(pid, list);
        return { ok: true, waitSec: 0 };
    }

    async function evaluateDestinationEntry(spec, ctx, player) {
        if (typeof spec.visible === 'function') {
            try {
                const isVisible = await spec.visible(ctx, player);
                if (!isVisible) return null;
            } catch (_) {
                return null;
            }
        }
        let ok = true;
        let reason = null;
        if (typeof spec.available === 'function') {
            try {
                const res = await spec.available(ctx, player);
                if (typeof res === 'boolean') {
                    ok = res;
                } else if (res && typeof res === 'object') {
                    ok = res.ok !== false;
                    reason = res.reason ? String(res.reason).trim().slice(0, 80) : null;
                }
            } catch (err) {
                ok = false;
                reason = 'Indisponível no momento';
                logger?.warn?.(`[hub] Erro ao avaliar destino '${spec.id}': ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (!ok && spec.hiddenWhenUnavailable) return null;

        let badge = null;
        if (ok && typeof spec.badge === 'function') {
            try {
                const rawBadge = await spec.badge(ctx, player);
                if (rawBadge !== null && rawBadge !== undefined && rawBadge !== '' && rawBadge !== 0 && rawBadge !== false) {
                    badge = typeof rawBadge === 'number'
                        ? Math.max(0, Math.trunc(rawBadge))
                        : String(rawBadge).trim().slice(0, 12);
                    if (badge === 0 || badge === '') badge = null;
                }
            } catch (_) {
                badge = null;
            }
        }

        return {
            id: spec.id,
            label: spec.label,
            icon: spec.icon,
            group: spec.group,
            order: spec.order,
            shortcut: spec.shortcut || null,
            description: spec.description || '',
            available: Boolean(ok),
            reason: ok ? null : (reason || 'Indisponível no momento'),
            badge,
            action: ok ? { type: spec.action.type, target: spec.action.target } : null,
        };
    }

    async function buildHubSnapshot(player, options = {}) {
        if (!player) return null;
        const core = getCoreApi?.();
        const activeChar = core?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const cacheKey = charId > 0 ? charId : `p:${player.id}`;
        const now = nowFn();

        if (!options.bypassCache && cacheTtlMs > 0) {
            const cached = snapshotCache.get(cacheKey);
            if (cached && (now - cached.at) < cacheTtlMs) {
                return cached.snapshot;
            }
        }

        const bookSnap = (options.bookSnapshot !== undefined)
            ? options.bookSnapshot
            : (typeof getBookSnapshot === 'function' ? await getBookSnapshot(player).catch(() => null) : null);

        const safeSnap = bookSnap && typeof bookSnap === 'object' ? bookSnap : {};
        const char = safeSnap.character || {};
        const prog = safeSnap.progression || {};
        const res = safeSnap.resources || {};
        const spells = safeSnap.spells || {};
        const resolvedCharId = Number(char.id || charId || 0);

        const needsApi = getNeedsApi?.();
        let rawNeeds = null;
        if (needsApi && typeof needsApi.get === 'function') {
            try {
                rawNeeds = await needsApi.get(player);
            } catch (_) {
                rawNeeds = null;
            }
        }

        const vitals = {
            healthPct: rawNeeds ? normalizePercentFromPair(rawNeeds.health, rawNeeds.healthMax) : null,
            hungerPct: rawNeeds ? normalizePercentFromPair(rawNeeds.hunger, rawNeeds.hungerMax ?? 100) : null,
            thirstPct: rawNeeds ? normalizePercentFromPair(rawNeeds.thirst, rawNeeds.thirstMax ?? 100) : null,
            manaPct: rawNeeds ? normalizePercentFromPair(rawNeeds.manaExact ?? rawNeeds.mana, rawNeeds.manaMax ?? 100) : null,
            shield: rawNeeds && Number.isFinite(Number(rawNeeds.shield)) ? Math.max(0, Math.round(Number(rawNeeds.shield))) : 0,
        };

        let crystalsBalance = null;
        const economyApi = getEconomyApi?.();
        if (economyApi?.crystals && typeof economyApi.crystals.getPlayerWallet === 'function') {
            try {
                const walletRes = await economyApi.crystals.getPlayerWallet(player);
                if (walletRes && walletRes.ok && Number.isFinite(Number(walletRes.balance))) {
                    crystalsBalance = Math.max(0, Math.trunc(Number(walletRes.balance)));
                }
            } catch (_) {
                crystalsBalance = null;
            }
        }

        const voiceState = (() => {
            try { return getVoiceState?.(player) || null; } catch (_) { return null; }
        })();
        const viccsVoiceApi = getViccsVoiceApi?.();
        let pttKey = String(getDefaultPttKey?.() || voiceState?.pushToTalkKey || 'v').trim().toLowerCase() || 'v';
        if (viccsVoiceApi?.voice && typeof viccsVoiceApi.voice.loadSavedPttKey === 'function') {
            try {
                const saved = await viccsVoiceApi.voice.loadSavedPttKey(player);
                if (saved && typeof saved === 'string') {
                    pttKey = saved.trim().toLowerCase() || pttKey;
                }
            } catch (_) {}
        }

        const locationLabel = resolvePlayerLocationLabel(player, worldMapsProjection);

        const evalCtx = {
            character: char,
            progression: prog,
            resources: res,
            spells,
            vitals,
            wallet: { galleons: res.galleons ?? null, crystals: crystalsBalance },
            player,
        };

        const sortedSpecs = [...destinations.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'));
        const evaluatedDestinations = [];
        for (const spec of sortedSpecs) {
            const entry = await evaluateDestinationEntry(spec, evalCtx, player);
            if (entry) evaluatedDestinations.push(entry);
        }

        const db = getDatabase?.();
        let preferences = { pinnedDestinations: [], lastDestination: null };
        if (resolvedCharId > 0 && db && typeof db.getHubPreferences === 'function') {
            try {
                const loaded = await db.getHubPreferences(resolvedCharId);
                if (loaded) preferences = loaded;
            } catch (_) {}
        }

        const xpApi = getXpApi?.();
        let accioXp = null;
        if (xpApi && typeof xpApi.get === 'function' && resolvedCharId > 0) {
            try {
                accioXp = await xpApi.get(resolvedCharId);
            } catch (_) {
                accioXp = null;
            }
        }

        const xp = accioXp
            ? Math.max(0, Number(accioXp.xpTotal) || 0)
            : Math.max(0, Number(prog.experiencePoints) || 0);
        const level = accioXp
            ? Math.max(1, Number(accioXp.level) || 1)
            : Math.max(1, Number(prog.level) || 1);
        const xpNext = accioXp
            ? Math.max(1, Number(accioXp.xpForNextLevel) || 100)
            : (Number.isFinite(Number(prog.experienceNext)) && Number(prog.experienceNext) > 0
                ? Number(prog.experienceNext)
                : Math.max(100, level * 100));
        const xpIntoLevel = accioXp
            ? Math.max(0, Number(accioXp.xpIntoLevel) || 0)
            : (xp % xpNext);
        const xpPct = accioXp
            ? Math.max(0, Math.min(100, Number(accioXp.xpPct) || 0))
            : (clampPct((xpIntoLevel / xpNext) * 100) ?? 0);

        const classesApi = getClassesApi?.();
        let professionLabel = null;
        let isTeacher = false;
        if (resolvedCharId > 0 && classesApi) {
            if (typeof classesApi.professions?.get === 'function') {
                try {
                    const prof = await classesApi.professions.get(resolvedCharId);
                    if (prof?.label) professionLabel = String(prof.label);
                } catch (_) {}
            }
            if (typeof classesApi.teachers?.isTeacher === 'function') {
                try {
                    isTeacher = Boolean(await classesApi.teachers.isTeacher(resolvedCharId));
                } catch (_) {}
            }
        }

        const snapshot = {
            generatedAt: now,
            character: {
                id: resolvedCharId || null,
                name: String(char.name || player.nickname || 'Bruxo sem registro'),
                house: String(char.house || 'gryffindor'),
                houseLabel: String(char.houseLabel || 'Sem Casa'),
                academicYearLabel: String(char.academicYearLabel || '1º Ano'),
                locationLabel,
                professionLabel,
                isTeacher,
            },
            progression: {
                available: Boolean(accioXp || prog.available),
                level,
                xp,
                xpIntoLevel,
                xpNext,
                xpPct,
                talentPoints: Math.max(0, Number(prog.talentPoints) || 0),
            },
            vitals,
            wallet: {
                galleons: res.galleons !== null && res.galleons !== undefined && Number.isFinite(Number(res.galleons))
                    ? Math.trunc(Number(res.galleons))
                    : null,
                crystals: crystalsBalance,
            },
            voice: {
                enabled: voiceState?.enabled !== false,
                muted: Boolean(voiceState?.muted),
                tier: Number.isFinite(Number(voiceState?.tier)) ? Number(voiceState.tier) : 1,
                tierLabel: String(voiceState?.tierLabel || 'Voz Normal'),
                rangeMeters: Number.isFinite(Number(voiceState?.rangeMeters)) ? Number(voiceState.rangeMeters) : 7,
                pttKey,
                pttLabel: formatPttLabel(pttKey),
            },
            identityCard: {
                issued: false,
                reason: 'ainda não emitida pelo Ministério',
            },
            destinations: evaluatedDestinations,
            preferences,
        };

        snapshotCache.set(cacheKey, { at: now, snapshot });
        return snapshot;
    }

    async function resolveDestination(player, destinationId) {
        const key = String(destinationId || '').trim().toLowerCase();
        if (!player || player.connected === false) {
            return { ok: false, code: 'player_unavailable', reason: 'Jogador indisponível.' };
        }
        const core = getCoreApi?.();
        const activeChar = core?.characters?.active?.(player) || null;
        if (!activeChar?.id && core?.characters?.active) {
            return { ok: false, code: 'no_character', reason: 'Nenhum personagem ativo.' };
        }
        const spec = destinations.get(key);
        if (!spec) {
            return { ok: false, code: 'unknown_destination', reason: 'Destino não registrado.' };
        }

        const snapshot = await buildHubSnapshot(player, { bypassCache: true });
        const evaluated = snapshot?.destinations?.find((d) => d.id === key);
        if (!evaluated || !evaluated.available) {
            return {
                ok: false,
                code: 'destination_blocked',
                id: key,
                reason: evaluated?.reason || 'Destino indisponível no momento.',
            };
        }

        if (activeChar?.id) {
            const db = getDatabase?.();
            if (db && typeof db.saveHubLastDestination === 'function') {
                void db.saveHubLastDestination(activeChar.id, key).catch(() => {});
            }
        }

        return {
            ok: true,
            id: key,
            label: spec.label,
            action: { type: spec.action.type, target: spec.action.target },
        };
    }

    async function handleProblemReport(player, rawPayload) {
        if (!player || player.connected === false) {
            return { ok: false, code: 'player_unavailable', message: 'Jogador indisponível.' };
        }
        const core = getCoreApi?.();
        const activeChar = core?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        if (charId <= 0) {
            return { ok: false, code: 'no_character', message: 'É preciso ter um personagem ativo para relatar um problema.' };
        }

        let payload = rawPayload;
        if (typeof rawPayload === 'string') {
            try { payload = JSON.parse(rawPayload || '{}'); } catch (_) { payload = {}; }
        }

        const validation = validateProblemReport(payload);
        if (!validation.ok) {
            return { ok: false, code: validation.code, message: validation.message };
        }

        const rl = checkReportRateLimit(player.id);
        if (!rl.ok) {
            return {
                ok: false,
                code: 'rate_limited',
                message: `Aguarde ${rl.waitSec}s antes de enviar outro relato.`,
            };
        }

        const session = core?.sessions?.get?.(player) || null;
        const accountId = session?.account?.id ? Number(session.account.id) : null;
        const locationLabel = resolvePlayerLocationLabel(player, worldMapsProjection);

        const db = getDatabase?.();
        if (!db || typeof db.createProblemReport !== 'function') {
            return { ok: false, code: 'db_unavailable', message: 'Serviço de relatos indisponível no momento.' };
        }

        let saved;
        try {
            saved = await db.createProblemReport({
                characterId: charId,
                accountId,
                category: validation.category,
                body: validation.body,
                locationLabel,
            });
        } catch (err) {
            logger?.error?.(`[hub] Falha ao gravar relato de player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
            return { ok: false, code: 'db_error', message: 'Não foi possível salvar seu relato agora. Tente novamente.' };
        }

        const auditApi = getAuditApi?.();
        if (auditApi && typeof auditApi.record === 'function') {
            try {
                await auditApi.record({
                    resource: 'viccs-ui',
                    action: 'hub:problem_report',
                    actorCharacterId: charId,
                    actorName: activeChar?.name || player.nickname || null,
                    reason: `${validation.category}: ${validation.body.slice(0, 140)}`,
                    after: {
                        reportId: saved?.id ?? null,
                        category: validation.category,
                        locationLabel,
                    },
                });
            } catch (_) {}
        }

        logger?.info?.(`[hub] Relato #${saved?.id ?? '?'} (${validation.category}) enviado por char #${charId} em ${locationLabel}`);
        return {
            ok: true,
            reportId: saved?.id ?? null,
            message: saved?.id
                ? `Relato #${saved.id} registrado. Obrigado por ajudar a melhorar Hogwarts!`
                : 'Relato registrado. Obrigado por ajudar a melhorar Hogwarts!',
        };
    }

    function listRegisteredDestinations() {
        return [...destinations.values()]
            .sort((a, b) => a.order - b.order)
            .map((d) => ({ id: d.id, label: d.label, resource: d.resource, order: d.order, group: d.group, shortcut: d.shortcut }));
    }

    function status() {
        return {
            destinationsCount: destinations.size,
            cacheEntries: snapshotCache.size,
            cacheTtlMs,
        };
    }

    return Object.freeze({
        registerDestination,
        unregisterDestination,
        clearDestinationsForResource,
        listRegisteredDestinations,
        invalidateCharacter,
        invalidatePlayer,
        forgetPlayer,
        clearCache,
        buildHubSnapshot,
        resolveDestination,
        handleProblemReport,
        getHelpPageDefinition,
        getReportPageDefinition,
        status,
    });
}

module.exports = {
    HUB_ICON_BASE,
    REPORT_CATEGORIES,
    REPORT_MAX_BODY_LEN,
    REPORT_MIN_BODY_LEN,
    AREA_LABELS_PT,
    clampPct,
    normalizePercentFromPair,
    resolvePlayerLocationLabel,
    validateProblemReport,
    buildDefaultDestinations,
    getHelpPageDefinition,
    getReportPageDefinition,
    createHubService,
};

