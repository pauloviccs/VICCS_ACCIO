// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Crosshair Personalizável (Validação, Presets & Código)
// Arquivo: server/crosshair-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const CROSSHAIR_CODE_PREFIX = 'ACCIO-XH1:';
const CROSSHAIR_DEFAULT_PRESET_ID = 'default';
const CROSSHAIR_DEFAULT_NAME = 'Padrão Accio';
const CROSSHAIR_MAX_PRESETS = 12;
const CROSSHAIR_MAX_NAME_LEN = 40;
const CROSSHAIR_MAX_CODE_LEN = 1024;

const DEFAULT_CROSSHAIR_CONFIG = Object.freeze({
    color: '#F5D276',
    opacity: 0.92,
    outlineEnabled: true,
    outlineColor: '#0A0808',
    outlineOpacity: 0.85,
    outlineThickness: 1,
    centerDotEnabled: true,
    centerDotOpacity: 0.95,
    centerDotThickness: 2,
    innerEnabled: true,
    innerOpacity: 0.92,
    innerLength: 7,
    innerThickness: 2,
    innerOffset: 4,
    outerEnabled: false,
    outerOpacity: 0.65,
    outerLength: 5,
    outerThickness: 2,
    outerOffset: 10,
    movementErrorEnabled: true,
    movementErrorScale: 6,
    firingErrorEnabled: true,
    firingErrorScale: 8,
});

const COMPACT_FIELDS = Object.freeze([
    ['c', 'color', 'hex'],
    ['o', 'opacity', 'op'],
    ['oe', 'outlineEnabled', 'bool'],
    ['oc', 'outlineColor', 'hex'],
    ['oo', 'outlineOpacity', 'op'],
    ['ot', 'outlineThickness', 'num', 1, 4, 1],
    ['de', 'centerDotEnabled', 'bool'],
    ['do', 'centerDotOpacity', 'op'],
    ['dt', 'centerDotThickness', 'num', 1, 6, 1],
    ['ie', 'innerEnabled', 'bool'],
    ['io', 'innerOpacity', 'op'],
    ['il', 'innerLength', 'num', 0, 24, 1],
    ['it', 'innerThickness', 'num', 1, 10, 1],
    ['if', 'innerOffset', 'num', 0, 24, 1],
    ['xe', 'outerEnabled', 'bool'],
    ['xo', 'outerOpacity', 'op'],
    ['xl', 'outerLength', 'num', 0, 24, 1],
    ['xt', 'outerThickness', 'num', 1, 10, 1],
    ['xf', 'outerOffset', 'num', 0, 32, 1],
    ['me', 'movementErrorEnabled', 'bool'],
    ['ms', 'movementErrorScale', 'num', 0, 24, 1],
    ['fe', 'firingErrorEnabled', 'bool'],
    ['fs', 'firingErrorScale', 'num', 0, 24, 1],
]);

function clampNum(value, min, max, fallback, precision = 0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.max(min, Math.min(max, n));
    if (precision > 0) {
        const f = 10 ** precision;
        return Math.round(clamped * f) / f;
    }
    return Math.round(clamped);
}

function normalizeHexColor(raw, fallback) {
    const s = String(raw || '').trim().toUpperCase();
    if (/^#[0-9A-F]{6}$/.test(s)) return s;
    if (/^[0-9A-F]{6}$/.test(s)) return `#${s}`;
    return fallback;
}

function normalizeCrosshairName(raw, fallback = 'Mira Personalizada') {
    const clean = String(raw || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/[^\p{L}\p{N}\s\-_.()·]/gu, '')
        .trim()
        .slice(0, CROSSHAIR_MAX_NAME_LEN);
    return clean || fallback;
}

function normalizeCrosshairPresetId(raw) {
    const clean = String(raw || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 40);
    return clean;
}

function normalizeCrosshairConfig(raw = {}, base = DEFAULT_CROSSHAIR_CONFIG) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const b = { ...DEFAULT_CROSSHAIR_CONFIG, ...(base && typeof base === 'object' ? base : {}) };
    return {
        color: normalizeHexColor(src.color, b.color),
        opacity: clampNum(src.opacity, 0.05, 1, b.opacity, 2),
        outlineEnabled: src.outlineEnabled !== undefined ? Boolean(src.outlineEnabled) : Boolean(b.outlineEnabled),
        outlineColor: normalizeHexColor(src.outlineColor, b.outlineColor),
        outlineOpacity: clampNum(src.outlineOpacity, 0, 1, b.outlineOpacity, 2),
        outlineThickness: clampNum(src.outlineThickness, 1, 4, b.outlineThickness, 0),
        centerDotEnabled: src.centerDotEnabled !== undefined ? Boolean(src.centerDotEnabled) : Boolean(b.centerDotEnabled),
        centerDotOpacity: clampNum(src.centerDotOpacity, 0, 1, b.centerDotOpacity, 2),
        centerDotThickness: clampNum(src.centerDotThickness, 1, 6, b.centerDotThickness, 0),
        innerEnabled: src.innerEnabled !== undefined ? Boolean(src.innerEnabled) : Boolean(b.innerEnabled),
        innerOpacity: clampNum(src.innerOpacity, 0, 1, b.innerOpacity, 2),
        innerLength: clampNum(src.innerLength, 0, 24, b.innerLength, 0),
        innerThickness: clampNum(src.innerThickness, 1, 10, b.innerThickness, 0),
        innerOffset: clampNum(src.innerOffset, 0, 24, b.innerOffset, 0),
        outerEnabled: src.outerEnabled !== undefined ? Boolean(src.outerEnabled) : Boolean(b.outerEnabled),
        outerOpacity: clampNum(src.outerOpacity, 0, 1, b.outerOpacity, 2),
        outerLength: clampNum(src.outerLength, 0, 24, b.outerLength, 0),
        outerThickness: clampNum(src.outerThickness, 1, 10, b.outerThickness, 0),
        outerOffset: clampNum(src.outerOffset, 0, 32, b.outerOffset, 0),
        movementErrorEnabled: src.movementErrorEnabled !== undefined ? Boolean(src.movementErrorEnabled) : Boolean(b.movementErrorEnabled),
        movementErrorScale: clampNum(src.movementErrorScale, 0, 24, b.movementErrorScale, 0),
        firingErrorEnabled: src.firingErrorEnabled !== undefined ? Boolean(src.firingErrorEnabled) : Boolean(b.firingErrorEnabled),
        firingErrorScale: clampNum(src.firingErrorScale, 0, 24, b.firingErrorScale, 0),
    };
}

function toBase64Url(str) {
    const b64 = Buffer.from(str, 'utf8').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u) {
    const norm = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    return Buffer.from(norm + pad, 'base64').toString('utf8');
}

function encodeCrosshairCode(rawConfig) {
    const cfg = normalizeCrosshairConfig(rawConfig);
    const compact = {};
    for (const [shortKey, prop, kind] of COMPACT_FIELDS) {
        if (kind === 'bool') compact[shortKey] = cfg[prop] ? 1 : 0;
        else if (kind === 'op') compact[shortKey] = Math.round(cfg[prop] * 100);
        else compact[shortKey] = cfg[prop];
    }
    return `${CROSSHAIR_CODE_PREFIX}${toBase64Url(JSON.stringify(compact))}`;
}

function decodeCrosshairCode(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return { ok: false, reason: 'Informe um código ACCIO-XH1:... válido.' };
    if (code.length > CROSSHAIR_MAX_CODE_LEN) {
        return { ok: false, reason: 'Código excede o limite máximo permitido.' };
    }
    if (!code.startsWith(CROSSHAIR_CODE_PREFIX)) {
        return { ok: false, reason: `Formato inválido. O código deve começar com "${CROSSHAIR_CODE_PREFIX}".` };
    }
    const body = code.slice(CROSSHAIR_CODE_PREFIX.length);
    if (!body || !/^[A-Za-z0-9\-_]+$/.test(body)) {
        return { ok: false, reason: 'Corpo do código contém caracteres inválidos.' };
    }
    let parsed = null;
    try {
        parsed = JSON.parse(fromBase64Url(body));
    } catch (_) {
        return { ok: false, reason: 'Código corrompido ou ilegível.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, reason: 'Conteúdo do código inválido.' };
    }
    const raw = {};
    for (const [shortKey, prop, kind] of COMPACT_FIELDS) {
        if (!(shortKey in parsed)) continue;
        const val = parsed[shortKey];
        if (kind === 'bool') raw[prop] = Boolean(Number(val) || val === true);
        else if (kind === 'op') raw[prop] = Number(val) / 100;
        else raw[prop] = val;
    }
    return {
        ok: true,
        config: normalizeCrosshairConfig(raw),
    };
}

function createCrosshairService({ getDatabase, config = {}, logger } = {}) {
    const maxPresets = clampNum(config.maxPresets, 2, 24, CROSSHAIR_MAX_PRESETS, 0);
    const defaultName = normalizeCrosshairName(config.defaultName || CROSSHAIR_DEFAULT_NAME, CROSSHAIR_DEFAULT_NAME);
    const defaultConfig = normalizeCrosshairConfig(config.defaultConfig || DEFAULT_CROSSHAIR_CONFIG);

    function makeDefaultEntry() {
        return {
            presetId: CROSSHAIR_DEFAULT_PRESET_ID,
            name: defaultName,
            isActive: true,
            config: { ...defaultConfig },
            code: encodeCrosshairCode(defaultConfig),
            isDefault: true,
        };
    }

    function enrichRow(row) {
        const cfg = normalizeCrosshairConfig(row.config, defaultConfig);
        return {
            presetId: String(row.presetId),
            name: normalizeCrosshairName(row.name, defaultName),
            isActive: Boolean(row.isActive),
            config: cfg,
            code: encodeCrosshairCode(cfg),
            isDefault: String(row.presetId) === CROSSHAIR_DEFAULT_PRESET_ID,
            updatedAt: row.updatedAt || null,
        };
    }

    async function getState(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            const def = makeDefaultEntry();
            return {
                ok: true,
                enabled: config.enabled !== false,
                debug: Boolean(config.debug),
                maxPresets,
                activePresetId: def.presetId,
                activePreset: def,
                presets: [def],
                defaultConfig: { ...defaultConfig },
                defaultName,
                codePrefix: CROSSHAIR_CODE_PREFIX,
            };
        }
        const db = getDatabase?.();
        let rows = db ? await db.listCrosshairPresets(cid) : [];
        if (!Array.isArray(rows) || !rows.length) {
            if (db) {
                await db.upsertCrosshairPreset(cid, {
                    presetId: CROSSHAIR_DEFAULT_PRESET_ID,
                    name: defaultName,
                    isActive: true,
                    config: defaultConfig,
                });
                rows = await db.listCrosshairPresets(cid);
            }
        }
        const presets = (rows && rows.length ? rows.map(enrichRow) : [makeDefaultEntry()]);
        let active = presets.find((p) => p.isActive) || presets[0];
        if (!active.isActive) active = { ...active, isActive: true };
        return {
            ok: true,
            enabled: config.enabled !== false,
            debug: Boolean(config.debug),
            maxPresets,
            activePresetId: active.presetId,
            activePreset: active,
            presets,
            defaultConfig: { ...defaultConfig },
            defaultName,
            codePrefix: CROSSHAIR_CODE_PREFIX,
        };
    }

    async function savePreset(characterId, payload = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, message: 'Nenhum personagem ativo.' };
        }
        const db = getDatabase?.();
        if (!db) return { ok: false, message: 'Banco indisponível.' };

        const current = await getState(cid);
        const requestedId = normalizeCrosshairPresetId(payload.presetId);
        const existing = requestedId ? current.presets.find((p) => p.presetId === requestedId) : null;
        if (!existing && current.presets.length >= maxPresets) {
            return { ok: false, message: `Limite máximo de ${maxPresets} presets atingido. Exclua um antes de criar outro.` };
        }
        const presetId = existing
            ? existing.presetId
            : (requestedId && requestedId !== CROSSHAIR_DEFAULT_PRESET_ID
                ? requestedId
                : `mira_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
        const name = normalizeCrosshairName(payload.name, existing?.name || 'Nova Mira');
        const nextConfig = normalizeCrosshairConfig(payload.config, existing?.config || defaultConfig);
        const activate = payload.activate !== false;

        await db.upsertCrosshairPreset(cid, {
            presetId,
            name,
            isActive: activate,
            config: nextConfig,
        });
        const state = await getState(cid);
        logger?.info?.(`[crosshair] preset salvo char=#${cid} preset=${presetId} nome="${name}"`);
        return { ok: true, message: `Preset "${name}" salvo.`, presetId, state };
    }

    async function duplicatePreset(characterId, presetIdRaw) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, message: 'Nenhum personagem ativo.' };
        }
        const current = await getState(cid);
        if (current.presets.length >= maxPresets) {
            return { ok: false, message: `Limite máximo de ${maxPresets} presets atingido.` };
        }
        const srcId = normalizeCrosshairPresetId(presetIdRaw) || current.activePresetId;
        const source = current.presets.find((p) => p.presetId === srcId) || current.activePreset;
        const copyName = normalizeCrosshairName(`${source.name} (Cópia)`, 'Cópia');
        const newId = `mira_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        return savePreset(cid, {
            presetId: newId,
            name: copyName,
            config: source.config,
            activate: true,
        });
    }

    async function activatePreset(characterId, presetIdRaw) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, message: 'Nenhum personagem ativo.' };
        }
        const db = getDatabase?.();
        if (!db) return { ok: false, message: 'Banco indisponível.' };
        const current = await getState(cid);
        const pid = normalizeCrosshairPresetId(presetIdRaw);
        const target = current.presets.find((p) => p.presetId === pid);
        if (!target) {
            return { ok: false, message: 'Preset não encontrado para este personagem.' };
        }
        await db.activateCrosshairPreset(cid, pid);
        const state = await getState(cid);
        return { ok: true, message: `Preset "${target.name}" ativado.`, presetId: pid, state };
    }

    async function deletePreset(characterId, presetIdRaw) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, message: 'Nenhum personagem ativo.' };
        }
        const db = getDatabase?.();
        if (!db) return { ok: false, message: 'Banco indisponível.' };
        const current = await getState(cid);
        const pid = normalizeCrosshairPresetId(presetIdRaw);
        const target = current.presets.find((p) => p.presetId === pid);
        if (!target) return { ok: false, message: 'Preset não encontrado.' };
        if (current.presets.length <= 1) {
            return { ok: false, message: 'Não é possível excluir o único preset do personagem.' };
        }
        await db.deleteCrosshairPreset(cid, pid);
        if (target.isActive) {
            const fallback = current.presets.find((p) => p.presetId !== pid);
            if (fallback) await db.activateCrosshairPreset(cid, fallback.presetId);
        }
        const state = await getState(cid);
        logger?.info?.(`[crosshair] preset excluído char=#${cid} preset=${pid}`);
        return { ok: true, message: `Preset "${target.name}" excluído.`, state };
    }

    async function resetDefault(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, message: 'Nenhum personagem ativo.' };
        }
        const db = getDatabase?.();
        if (!db) return { ok: false, message: 'Banco indisponível.' };
        await db.upsertCrosshairPreset(cid, {
            presetId: CROSSHAIR_DEFAULT_PRESET_ID,
            name: defaultName,
            isActive: true,
            config: defaultConfig,
        });
        const state = await getState(cid);
        return { ok: true, message: `"${defaultName}" restaurado e ativado.`, presetId: CROSSHAIR_DEFAULT_PRESET_ID, state };
    }

    async function importCode(characterId, rawCode, rawName) {
        const decoded = decodeCrosshairCode(rawCode);
        if (!decoded.ok) return decoded;
        const name = normalizeCrosshairName(rawName, 'Mira Importada');
        return savePreset(characterId, {
            name,
            config: decoded.config,
            activate: true,
        });
    }

    return Object.freeze({
        getState,
        savePreset,
        duplicatePreset,
        activatePreset,
        deletePreset,
        resetDefault,
        importCode,
        exportCode: encodeCrosshairCode,
        decodeCode: decodeCrosshairCode,
        normalizeConfig: normalizeCrosshairConfig,
        defaultConfig: () => ({ ...defaultConfig }),
        maxPresets,
    });
}

module.exports = {
    CROSSHAIR_CODE_PREFIX,
    CROSSHAIR_DEFAULT_PRESET_ID,
    CROSSHAIR_DEFAULT_NAME,
    CROSSHAIR_MAX_PRESETS,
    DEFAULT_CROSSHAIR_CONFIG,
    normalizeCrosshairConfig,
    normalizeCrosshairName,
    encodeCrosshairCode,
    decodeCrosshairCode,
    createCrosshairService,
};

