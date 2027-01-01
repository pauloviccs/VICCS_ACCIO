// ═══════════════════════════════════════════════════════════════
// VICCS Accio — ArcaneMP v1.21.1 Wand Look Helper
// Arquivo: server/resources/viccs-characters/server/wand-look.js
// Server-authoritative appearance: cor/textura shaft & handle,
// escala e comprimento (0.5..2.0). Guarda para Elder Wand (1 peça,
// sem tint). Persistência via viccs_character_wands.wand_look_json.
// ═══════════════════════════════════════════════════════════════

'use strict';

const SCALE_MIN = 0.5;
const SCALE_MAX = 2.0;

function isElderWandStyle(styleId = '') {
    return /elder/i.test(String(styleId || ''));
}

function clampScale(value, fallback = 1.0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.max(SCALE_MIN, Math.min(SCALE_MAX, n)) * 100) / 100;
}

function sanitizeHexColor(value) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
    return null;
}

function sanitizeTextureRef(value) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    if (raw.length > 220) return null;
    if (/^(javascript:|data:)/i.test(raw)) return null;
    return raw;
}

function normalizeWandLook(raw) {
    if (!raw) return null;
    let src = raw;
    if (typeof raw === 'string') {
        try { src = JSON.parse(raw); } catch (_) { return null; }
    }
    if (!src || typeof src !== 'object') return null;

    const out = {};
    const shaftColor = sanitizeHexColor(src.shaftColor);
    const handleColor = sanitizeHexColor(src.handleColor);
    const shaftTexture = sanitizeTextureRef(src.shaftTexture);
    const handleTexture = sanitizeTextureRef(src.handleTexture);
    if (shaftColor) out.shaftColor = shaftColor;
    if (handleColor) out.handleColor = handleColor;
    if (shaftTexture) out.shaftTexture = shaftTexture;
    if (handleTexture) out.handleTexture = handleTexture;
    if (src.scale !== undefined && src.scale !== null) out.scale = clampScale(src.scale, 1.0);
    if (src.length !== undefined && src.length !== null) out.length = clampScale(src.length, 1.0);
    return Object.keys(out).length ? out : null;
}

function applyWandLookToPlayer(player, rawLook, styleId = '') {
    const wand = player?.wand;
    if (!wand) return { ok: false, applied: [], skipped: ['no_wand_api'] };

    const look = normalizeWandLook(rawLook);
    if (!look) return { ok: true, applied: [], skipped: ['empty_look'] };

    const elder = isElderWandStyle(styleId || (typeof wand.style === 'function' ? wand.style() : ''));
    const applied = [];
    const skipped = [];

    if (look.shaftColor) {
        if (elder) skipped.push('shaftColor:elder_no_tint');
        else if (typeof wand.setColor === 'function') {
            try { wand.setColor(look.shaftColor, 'shaft'); applied.push('shaftColor'); } catch (_) { skipped.push('shaftColor:err'); }
        } else skipped.push('shaftColor:unavailable');
    }
    if (look.handleColor) {
        if (elder) skipped.push('handleColor:elder_one_piece');
        else if (typeof wand.setColor === 'function') {
            try { wand.setColor(look.handleColor, 'handle'); applied.push('handleColor'); } catch (_) { skipped.push('handleColor:err'); }
        } else skipped.push('handleColor:unavailable');
    }
    if (look.shaftTexture) {
        if (typeof wand.setTexture === 'function') {
            try { wand.setTexture(look.shaftTexture, 'shaft'); applied.push('shaftTexture'); } catch (_) { skipped.push('shaftTexture:err'); }
        } else skipped.push('shaftTexture:unavailable');
    }
    if (look.handleTexture) {
        if (elder) skipped.push('handleTexture:elder_one_piece');
        else if (typeof wand.setTexture === 'function') {
            try { wand.setTexture(look.handleTexture, 'handle'); applied.push('handleTexture'); } catch (_) { skipped.push('handleTexture:err'); }
        } else skipped.push('handleTexture:unavailable');
    }
    if (look.scale !== undefined) {
        if (typeof wand.setScale === 'function') {
            try { wand.setScale(look.scale); applied.push('scale'); } catch (_) { skipped.push('scale:err'); }
        } else skipped.push('scale:unavailable');
    }
    if (look.length !== undefined) {
        if (typeof wand.setLength === 'function') {
            try { wand.setLength(look.length); applied.push('length'); } catch (_) { skipped.push('length:err'); }
        } else skipped.push('length:unavailable');
    }

    return { ok: true, elder, look, applied, skipped };
}

module.exports = {
    SCALE_MIN,
    SCALE_MAX,
    isElderWandStyle,
    clampScale,
    normalizeWandLook,
    applyWandLookToPlayer,
};

