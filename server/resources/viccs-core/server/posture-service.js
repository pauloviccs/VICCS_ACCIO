// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Servico de Postura e Pacotes de Animacao
// Arquivo: server/posture-service.js
//
// Gerencia postura por characterId ('ereta' | 'padrao'),
// leitura opcional de mods-registry.default.json e catalogo seguro
// de pacotes de animacao/emotes registrados.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const POSTURE_MODES = Object.freeze(['padrao', 'ereta']);
const POSTURE_MODE_SET = new Set(POSTURE_MODES);
const DEFAULT_POSTURE_MODE = 'padrao';

const DEFAULT_REGISTRY_PATH = path.resolve(__dirname, '..', 'config', 'mods-registry.default.json');

const DEFAULT_SLOT_BUDGET = Object.freeze({
    hair: 120,
    face: 40,
    body: 20,
    anim: 200,
    vfx: 60,
});

const DEFAULT_ANIMATION_PACKS = Object.freeze([
    Object.freeze({
        id: 'pack-stand-up-straight',
        label: 'Stand Up Straight',
        group: 'posture',
        priority: 50,
        modId: '1197646',
        slug: 'ifonly-standupstraight',
        pluginName: 'IFONLY-StandUpStraight',
        supportsPosture: true,
        modes: Object.freeze(['ereta']),
        status: 'pending_asset',
    }),
    Object.freeze({
        id: 'pack-animazioni',
        label: 'Animazioni',
        group: 'anim',
        priority: 60,
        modId: '1840142',
        slug: 'animazioni',
        pluginName: 'Animazioni',
        supportsPosture: false,
        modes: Object.freeze([]),
        status: 'pending_asset',
    }),
    Object.freeze({
        id: 'pack-leyarcana-animations',
        label: 'LeyArcana Animations',
        group: 'anim',
        priority: 70,
        modId: '1859739',
        slug: 'leyarcana-animations',
        pluginName: 'LeyArcanaAnims',
        supportsPosture: false,
        modes: Object.freeze([]),
        status: 'pending_asset',
    }),
]);

function normalizeCharacterId(raw) {
    if (typeof raw === 'number') {
        if (!Number.isSafeInteger(raw) || raw <= 0) return null;
        return String(raw);
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        if (/^-?\d+$/.test(trimmed)) {
            const num = Number(trimmed);
            if (!Number.isSafeInteger(num) || num <= 0) return null;
            return String(num);
        }
        return trimmed.slice(0, 96);
    }
    return null;
}

function normalizePostureMode(raw) {
    if (typeof raw !== 'string') return null;
    const clean = raw.trim().toLowerCase();
    return POSTURE_MODE_SET.has(clean) ? clean : null;
}

function readRegistryOptional(registryPath) {
    const resolved = registryPath ? path.resolve(String(registryPath)) : DEFAULT_REGISTRY_PATH;
    try {
        if (!fs.existsSync(resolved)) {
            return {
                registryLoaded: false,
                registryPath: resolved,
                registryError: 'registry_not_found',
                schemaVersion: 1,
                slotBudget: { ...DEFAULT_SLOT_BUDGET },
                groups: {},
                loadOrder: [],
            };
        }
        const raw = fs.readFileSync(resolved, 'utf8');
        const clean = raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw;
        const parsed = JSON.parse(clean);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('registry_invalid_root');
        }
        const slotBudget = {
            ...DEFAULT_SLOT_BUDGET,
            ...(parsed.slotBudget && typeof parsed.slotBudget === 'object' ? parsed.slotBudget : {}),
        };
        const groups = parsed.groups && typeof parsed.groups === 'object' && !Array.isArray(parsed.groups)
            ? { ...parsed.groups }
            : {};
        const loadOrder = Array.isArray(parsed.loadOrder)
            ? parsed.loadOrder
                .filter((item) => item && typeof item === 'object')
                .map((item) => ({ ...item }))
                .sort((a, b) => (Number(a.priority) || 100) - (Number(b.priority) || 100))
            : [];

        return {
            registryLoaded: true,
            registryPath: resolved,
            registryError: null,
            schemaVersion: Number(parsed.schemaVersion) || 1,
            slotBudget,
            groups,
            loadOrder,
        };
    } catch (err) {
        return {
            registryLoaded: false,
            registryPath: resolved,
            registryError: err && err.message ? String(err.message) : 'registry_read_failed',
            schemaVersion: 1,
            slotBudget: { ...DEFAULT_SLOT_BUDGET },
            groups: {},
            loadOrder: [],
        };
    }
}

function buildAnimationPacks(registry, installedPackIds) {
    const installedSet = new Set(
        Array.isArray(installedPackIds)
            ? installedPackIds.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean)
            : [],
    );

    const byId = new Map();
    const byModId = new Map();
    const bySlug = new Map();
    const byPluginName = new Map();
    for (const def of DEFAULT_ANIMATION_PACKS) {
        const pack = {
            id: def.id,
            label: def.label,
            group: def.group,
            priority: def.priority,
            supportsPosture: def.supportsPosture,
            modes: [...def.modes],
            pluginName: null,
            modId: null,
            slug: null,
            fileId: null,
            sha256: null,
            installed: [def.id, def.label, def.modId, def.slug, def.pluginName]
                .filter(Boolean)
                .some((key) => installedSet.has(String(key).trim().toLowerCase())),
            status: 'pending_asset',
        };
        byId.set(def.id, pack);
        if (def.modId) byModId.set(String(def.modId).trim().toLowerCase(), pack);
        if (def.slug) bySlug.set(String(def.slug).trim().toLowerCase(), pack);
        if (def.pluginName) byPluginName.set(String(def.pluginName).trim().toLowerCase(), pack);
    }

    for (const entry of registry.loadOrder || []) {
        const entryId = typeof entry.id === 'string' ? entry.id.trim() : '';
        const entryModId = typeof entry.modId === 'string' || typeof entry.modId === 'number'
            ? String(entry.modId).trim().toLowerCase()
            : '';
        const entrySlug = typeof entry.slug === 'string' ? entry.slug.trim().toLowerCase() : '';
        const entryPlugin = typeof entry.pluginName === 'string' ? entry.pluginName.trim().toLowerCase() : '';
        const target = (entryId && byId.get(entryId))
            || (entryModId && byModId.get(entryModId))
            || (entrySlug && bySlug.get(entrySlug))
            || (entryPlugin && byPluginName.get(entryPlugin))
            || null;
        if (!target) continue;
        if (typeof entry.priority === 'number' && Number.isFinite(entry.priority)) {
            target.priority = entry.priority;
        }
        if (typeof entry.pluginName === 'string' && entry.pluginName.trim()) {
            target.pluginName = entry.pluginName.trim();
        }
        if (entryModId) {
            target.modId = String(entry.modId).trim();
        }
        if (typeof entry.slug === 'string' && entry.slug.trim()) {
            target.slug = entry.slug.trim();
        }
        if (typeof entry.fileId === 'string' && entry.fileId.trim()) {
            target.fileId = entry.fileId.trim();
        } else if (typeof entry.fileId === 'number' && Number.isFinite(entry.fileId)) {
            target.fileId = String(entry.fileId);
        }
        if (typeof entry.sha256 === 'string' && entry.sha256.trim()) {
            target.sha256 = entry.sha256.trim();
        }
    }

    const packs = [...byId.values()].map((pack) => ({
        ...pack,
        status: pack.installed ? 'ready' : (pack.pluginName ? 'registered' : 'pending_asset'),
    }));
    packs.sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
    return packs;
}

function createPostureService({
    registryPath = DEFAULT_REGISTRY_PATH,
    installedPackIds = [],
    now = () => Date.now(),
    logger = null,
} = {}) {
    const postureByCharacter = new Map();
    let registry = readRegistryOptional(registryPath);
    let animationPacks = buildAnimationPacks(registry, installedPackIds);

    function reloadRegistry() {
        registry = readRegistryOptional(registryPath);
        animationPacks = buildAnimationPacks(registry, installedPackIds);
        if (!registry.registryLoaded && logger && typeof logger.warn === 'function') {
            logger.warn(`[posture-service] Registry fallback ativo (${registry.registryError}): ${registry.registryPath}`);
        }
        return getRegistry();
    }

    function getRegistry() {
        return {
            registryLoaded: registry.registryLoaded,
            registryPath: registry.registryPath,
            registryError: registry.registryError,
            schemaVersion: registry.schemaVersion,
            slotBudget: { ...registry.slotBudget },
            groups: Object.fromEntries(
                Object.entries(registry.groups).map(([k, v]) => [k, v && typeof v === 'object' ? { ...v } : v]),
            ),
            loadOrder: registry.loadOrder.map((item) => ({ ...item })),
        };
    }

    function listAnimationPacks() {
        return animationPacks.map((pack) => ({
            ...pack,
            modes: [...pack.modes],
        }));
    }

    function getPosture(characterId) {
        const charKey = normalizeCharacterId(characterId);
        if (!charKey) {
            return { ok: false, reason: 'invalid_character_id', mode: DEFAULT_POSTURE_MODE };
        }
        const entry = postureByCharacter.get(charKey);
        return {
            ok: true,
            characterId: charKey,
            mode: entry ? entry.mode : DEFAULT_POSTURE_MODE,
            updatedAt: entry ? entry.updatedAt : null,
        };
    }

    function setPosture(characterId, mode) {
        const charKey = normalizeCharacterId(characterId);
        if (!charKey) {
            return { ok: false, reason: 'invalid_character_id', message: 'characterId invalido.' };
        }
        const cleanMode = normalizePostureMode(mode);
        if (!cleanMode) {
            return {
                ok: false,
                reason: 'invalid_mode',
                message: `Modo de postura invalido. Valores permitidos: ${POSTURE_MODES.join(', ')}.`,
            };
        }

        const prev = postureByCharacter.get(charKey);
        const previousMode = prev ? prev.mode : DEFAULT_POSTURE_MODE;
        const updatedAt = now();
        postureByCharacter.set(charKey, { mode: cleanMode, updatedAt });

        return {
            ok: true,
            characterId: charKey,
            mode: cleanMode,
            previousMode,
            changed: previousMode !== cleanMode,
            updatedAt,
        };
    }

    function togglePosture(characterId) {
        const current = getPosture(characterId);
        if (!current.ok) return current;
        const nextMode = current.mode === 'ereta' ? 'padrao' : 'ereta';
        return setPosture(current.characterId, nextMode);
    }

    function clearCharacter(characterId) {
        const charKey = normalizeCharacterId(characterId);
        if (!charKey) return { ok: false, reason: 'invalid_character_id' };
        const deleted = postureByCharacter.delete(charKey);
        return { ok: true, characterId: charKey, deleted };
    }

    function validateSlotBudget(counts = {}) {
        const src = counts && typeof counts === 'object' ? counts : {};
        const exceeded = [];
        const usage = {};
        for (const [key, limitRaw] of Object.entries(registry.slotBudget)) {
            const limit = Math.max(0, Math.trunc(Number(limitRaw) || 0));
            const usedRaw = Number(src[key] ?? 0);
            const used = Number.isFinite(usedRaw) && usedRaw > 0 ? Math.trunc(usedRaw) : 0;
            usage[key] = { used, limit, remaining: Math.max(0, limit - used) };
            if (used > limit) {
                exceeded.push({ key, used, limit, overflow: used - limit });
            }
        }
        return {
            ok: exceeded.length === 0,
            usage,
            exceeded,
        };
    }

    return Object.freeze({
        POSTURE_MODES,
        DEFAULT_POSTURE_MODE,
        getPosture,
        setPosture,
        togglePosture,
        clearCharacter,
        listAnimationPacks,
        getRegistry,
        reloadRegistry,
        validateSlotBudget,
    });
}

module.exports = {
    POSTURE_MODES,
    DEFAULT_POSTURE_MODE,
    DEFAULT_REGISTRY_PATH,
    DEFAULT_SLOT_BUDGET,
    DEFAULT_ANIMATION_PACKS,
    normalizeCharacterId,
    normalizePostureMode,
    createPostureService,
};
