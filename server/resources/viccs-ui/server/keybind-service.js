// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Remappable Keybinds Service (ArcaneMP 1.20.3)
// Arquivo: server/keybind-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const SUPPORTED_NAMED_KEYS_1_20_3 = Object.freeze(new Set([
    'minus', 'equals', 'leftbracket', 'rightbracket', 'backslash',
    'semicolon', 'quote', 'backquote', 'comma', 'period', 'slash', 'intlbackslash',
    'numpadadd', 'numpadsubtract', 'numpadmultiply', 'numpaddivide', 'numpaddecimal', 'numpadenter',
    'capslock', 'space', 'tab', 'escape', 'enter', 'backspace',
    'shift', 'lshift', 'rshift', 'ctrl', 'lctrl', 'rctrl', 'alt', 'lalt', 'ralt',
    'insert', 'delete', 'home', 'end', 'pageup', 'pagedown',
    'up', 'down', 'left', 'right',
]));

const FORBIDDEN_UNSUPPORTED_KEYS_1_20_3 = Object.freeze(new Set([
    'wheelup', 'wheeldown', 'mousewheelup', 'mousewheeldown', 'f9',
]));

const KEY_ALIASES_1_20_3 = Object.freeze({
    esc: 'escape',
    ' ': 'space',
    mouseleft: 'mouse1',
    leftmousebutton: 'mouse1',
    mouseright: 'mouse2',
    rightmousebutton: 'mouse2',
    mousemiddle: 'mouse3',
    middlemousebutton: 'mouse3',
    thumbmousebutton: 'mouse4',
    xbutton1: 'mouse4',
    mouseback: 'mouse4',
    thumbmousebutton2: 'mouse5',
    xbutton2: 'mouse5',
    mouseforward: 'mouse5',
    equal: 'equals',
    bracketleft: 'leftbracket',
    bracketright: 'rightbracket',
    grave: 'backquote',
    control: 'ctrl',
    lcontrol: 'lctrl',
    rcontrol: 'rctrl',
    leftctrl: 'lctrl',
    rightctrl: 'rctrl',
    leftshift: 'lshift',
    rightshift: 'rshift',
    leftalt: 'lalt',
    rightalt: 'ralt',
    add: 'numpadadd',
    subtract: 'numpadsubtract',
    multiply: 'numpadmultiply',
    divide: 'numpaddivide',
    decimal: 'numpaddecimal',
    return: 'enter',
    del: 'delete',
    ins: 'insert',
    pgup: 'pageup',
    pgdn: 'pagedown',
});

// Reservados críticos que o jogador não pode remapear para uma ação customizada.
const CRITICAL_RESERVED_KEYS = Object.freeze({
    escape: 'Fechar menus e abrir Livro do Jogador',
    f9: 'Tecla reservada do ArcaneMP (1.20.3)',
    mouse1: 'Ataque básico / interação primária',
    mouse2: 'Mirar / foco',
});

// Catálogo padrão — auditado contra os binds da Fase 0 para zero conflito entre si.
const DEFAULT_KEYBIND_CATALOG = Object.freeze([
    { id: 'voice-ptt', category: 'Voz', label: 'Falar (Push-to-Talk)', description: 'Ativa o microfone de proximidade e encantamentos por voz.', defaultKey: 'v' },
    { id: 'voice-tier-cycle', category: 'Voz', label: 'Alternar alcance de voz', description: 'Cicla entre Sussurro, Normal e Grito.', defaultKey: 'f3' },
    { id: 'voice-self-mute', category: 'Voz', label: 'Silenciar microfone (Mute)', description: 'Liga/desliga seu próprio microfone.', defaultKey: 'f8' },
    { id: 'voice-diagnostic', category: 'Voz', label: 'Diagnóstico de voz', description: 'Abre o painel de Sintonia Vocal e calibração.', defaultKey: 'f11' },
    { id: 'camera-toggle-fp', category: 'Câmera', label: 'Alternar 1ª / 3ª pessoa', description: 'Alterna a câmera entre primeira e terceira pessoa (feature-detect 1.20.3).', defaultKey: 'f7' },
    { id: 'spell-loadout-next', category: 'Feitiços', label: 'Próximo conjunto de feitiços', description: 'Avança para o próximo conjunto (I → II → III → IV).', defaultKey: 'x' },
    { id: 'spell-loadout-prev', category: 'Feitiços', label: 'Conjunto anterior de feitiços', description: 'Retorna ao conjunto anterior (IV → III → II → I).', defaultKey: 'u' },
    { id: 'grimoire-toggle', category: 'Feitiços', label: 'Abrir Grimório de Feitiços', description: 'Abre ou fecha o painel do Grimório.', defaultKey: 'k' },
    { id: 'wand-toggle', category: 'Feitiços', label: 'Empunhar / guardar varinha', description: 'Saca ou guarda a varinha manualmente.', defaultKey: 'f5' },
    { id: 'talents-toggle', category: 'Interface', label: 'Abrir Talentos', description: 'Abre o painel de talentos do personagem.', defaultKey: 't' },
    { id: 'worldmap-toggle', category: 'Interface', label: 'Abrir Atlas / Mapa', description: 'Abre ou fecha o mapa do mundo.', defaultKey: 'm' },
    { id: 'inventory-toggle', category: 'Interface', label: 'Abrir Inventário / Baú', description: 'Abre ou fecha a mochila do personagem.', defaultKey: 'i' },
    { id: 'magic-eye', category: 'Interface', label: 'Olho Mágico', description: 'Inspeciona NPCs e objetos interativos próximos.', defaultKey: 'alt' },
]);

const CATALOG_BY_ID = new Map(DEFAULT_KEYBIND_CATALOG.map((item) => [item.id, item]));

function normalizeKeyName(raw) {
    const k = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!k) return '';
    if (FORBIDDEN_UNSUPPORTED_KEYS_1_20_3.has(k)) return '';
    const mapped = KEY_ALIASES_1_20_3[k] || k;
    if (FORBIDDEN_UNSUPPORTED_KEYS_1_20_3.has(mapped)) return '';
    if (/^[a-z0-9]$/.test(mapped)) return mapped;
    if (/^f([1-8]|1[0-2])$/.test(mapped)) return mapped;
    if (/^mouse[1-5]$/.test(mapped)) return mapped;
    if (/^numpad[0-9]$/.test(mapped)) return mapped;
    if (/^num[0-9]$/.test(mapped)) return mapped;
    if (SUPPORTED_NAMED_KEYS_1_20_3.has(mapped)) return mapped;
    return '';
}

function isKeySupported1203(raw) {
    return Boolean(normalizeKeyName(raw));
}

function validateKeyName(raw) {
    const rawClean = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!rawClean) {
        return { ok: false, key: '', code: 'empty_key', message: 'Nenhuma tecla informada.' };
    }
    if (rawClean === 'wheelup' || rawClean === 'wheeldown' || rawClean === 'mousewheelup' || rawClean === 'mousewheeldown') {
        return { ok: false, key: '', code: 'unsupported_wheel', message: 'Rolagem do mouse (wheelup/wheeldown) não é aceita na ArcaneMP 1.20.3.' };
    }
    if (rawClean === 'f9') {
        return { ok: false, key: 'f9', code: 'reserved_critical', message: 'F9 é uma tecla reservada crítica do ArcaneMP (1.20.3).' };
    }
    const key = normalizeKeyName(rawClean);
    if (!key) {
        return { ok: false, key: '', code: 'invalid_key', message: `Tecla "${raw}" não é suportada pela ArcaneMP 1.20.3.` };
    }
    const reservedReason = CRITICAL_RESERVED_KEYS[key];
    if (reservedReason) {
        return {
            ok: false,
            key,
            code: 'reserved_critical',
            message: `${key.toUpperCase()} é reservada (${reservedReason}) e não pode ser remapeada.`,
        };
    }
    return { ok: true, key, code: null, message: null };
}

function buildEffectiveMap(items) {
    const map = {};
    for (const item of Array.isArray(items) ? items : []) {
        if (!item || !item.id) continue;
        const raw = item.key || item.defaultKey;
        const key = normalizeKeyName(raw) || String(raw ?? '').trim().toLowerCase();
        if (key) map[item.id] = key;
    }
    return map;
}

function mergeExternalVoicePtt(state, pttKey) {
    if (!state || typeof state !== 'object') return state;
    const normalized = normalizeKeyName(pttKey);
    if (!normalized || CRITICAL_RESERVED_KEYS[normalized]) {
        if (!state.effective && Array.isArray(state.items)) {
            return { ...state, effective: buildEffectiveMap(state.items) };
        }
        return state;
    }
    const items = Array.isArray(state.items)
        ? state.items.map((item) => {
            if (!item || item.id !== 'voice-ptt') return item ? { ...item } : item;
            const defaultKey = item.defaultKey || 'v';
            return {
                ...item,
                key: normalized,
                isCustom: normalized !== defaultKey,
            };
        })
        : [];
    const effective = buildEffectiveMap(items);
    effective['voice-ptt'] = normalized;
    return {
        ...state,
        items,
        effective,
    };
}

function createKeybindService({ mysql = null, logger = { info() {}, warn() {}, debug() {} }, nowFn = () => new Date() } = {}) {
    let migrated = false;
    const memoryStore = new Map(); // characterId -> Map(actionId -> { keyName, updatedAt })

    function getMemMap(characterId) {
        const cid = Number(characterId);
        if (!memoryStore.has(cid)) memoryStore.set(cid, new Map());
        return memoryStore.get(cid);
    }

    async function ensureSchema() {
        if (migrated) return true;
        if (!mysql || typeof mysql.migrate !== 'function') {
            migrated = true;
            return false;
        }
        await mysql.migrate('viccs-ui-keybinds', [
            {
                version: 1,
                name: 'create viccs_player_keybinds',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_player_keybinds (
                        character_id BIGINT UNSIGNED NOT NULL,
                        action_id VARCHAR(64) NOT NULL,
                        key_name VARCHAR(32) NOT NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, action_id),
                        KEY idx_viccs_keybinds_char (character_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);
        migrated = true;
        logger?.info?.('Tabela viccs_player_keybinds verificada (v1)');
        return true;
    }

    async function readOverrides(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return new Map();
        await ensureSchema();

        if (!mysql || typeof mysql.query !== 'function') {
            const out = new Map();
            for (const [actionId, entry] of getMemMap(cid).entries()) {
                out.set(actionId, { keyName: entry.keyName, updatedAt: entry.updatedAt });
            }
            return out;
        }

        const rows = await mysql.query(
            'SELECT action_id, key_name, updated_at FROM viccs_player_keybinds WHERE character_id = ?',
            [cid],
        );
        const out = new Map();
        for (const row of Array.isArray(rows) ? rows : []) {
            const aid = String(row.action_id || '').trim();
            const kn = normalizeKeyName(row.key_name);
            if (aid && kn && CATALOG_BY_ID.has(aid)) {
                out.set(aid, { keyName: kn, updatedAt: row.updated_at || null });
            }
        }
        return out;
    }

    async function getEffectiveMap(characterId, options = {}) {
        const overrides = await readOverrides(characterId);
        const map = {};
        for (const item of DEFAULT_KEYBIND_CATALOG) {
            const ov = overrides.get(item.id);
            map[item.id] = ov ? ov.keyName : item.defaultKey;
        }
        const voicePttKey = options && typeof options === 'object' ? normalizeKeyName(options.voicePttKey) : '';
        if (voicePttKey && !CRITICAL_RESERVED_KEYS[voicePttKey]) {
            map['voice-ptt'] = voicePttKey;
        }
        return map;
    }

    async function getKeybinds(characterId, options = {}) {
        const overrides = await readOverrides(characterId);
        const items = DEFAULT_KEYBIND_CATALOG.map((item) => {
            const ov = overrides.get(item.id);
            return {
                id: item.id,
                category: item.category,
                label: item.label,
                description: item.description,
                defaultKey: item.defaultKey,
                key: ov ? ov.keyName : item.defaultKey,
                isCustom: Boolean(ov && ov.keyName !== item.defaultKey),
                updatedAt: ov?.updatedAt || null,
            };
        });
        const state = {
            ok: true,
            characterId: Number(characterId) || null,
            items,
            effective: buildEffectiveMap(items),
            reservedCritical: { ...CRITICAL_RESERVED_KEYS },
        };
        const voicePttKey = options && typeof options === 'object' ? options.voicePttKey : undefined;
        return voicePttKey ? mergeExternalVoicePtt(state, voicePttKey) : state;
    }

    function findConflictFromMap(effectiveMap, actionId, normalizedKey) {
        for (const item of DEFAULT_KEYBIND_CATALOG) {
            if (item.id === actionId) continue;
            if (String(effectiveMap[item.id] || '').toLowerCase() === normalizedKey) {
                return { actionId: item.id, label: item.label, key: normalizedKey };
            }
        }
        return null;
    }

    async function checkKey(characterId, actionId, rawKey, options = {}) {
        if (!CATALOG_BY_ID.has(actionId)) {
            return { ok: false, code: 'unknown_action', message: `Ação desconhecida: ${actionId}` };
        }
        const check = validateKeyName(rawKey);
        if (!check.ok) return check;
        const effective = await getEffectiveMap(characterId, options);
        const conflict = findConflictFromMap(effective, actionId, check.key);
        if (conflict) {
            return {
                ok: false,
                key: check.key,
                code: 'key_conflict',
                conflictActionId: conflict.actionId,
                conflictLabel: conflict.label,
                message: `Conflito: ${check.key.toUpperCase()} já está vinculada a "${conflict.label}".`,
            };
        }
        return { ok: true, key: check.key, code: null, message: null };
    }

    async function setKeybind(characterId, actionId, rawKey, options = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        const check = await checkKey(cid, actionId, rawKey, options);
        if (!check.ok) return check;

        await ensureSchema();
        const def = CATALOG_BY_ID.get(actionId);
        const nowIso = nowFn().toISOString();

        if (!mysql || typeof mysql.query !== 'function') {
            const mem = getMemMap(cid);
            if (check.key === def.defaultKey) {
                mem.delete(actionId);
            } else {
                mem.set(actionId, { keyName: check.key, updatedAt: nowIso });
            }
        } else if (check.key === def.defaultKey) {
            await mysql.query(
                'DELETE FROM viccs_player_keybinds WHERE character_id = ? AND action_id = ?',
                [cid, actionId],
            );
        } else {
            await mysql.query(
                `INSERT INTO viccs_player_keybinds (character_id, action_id, key_name)
                 VALUES (?, ?, ?)
                 ON DUPLICATE KEY UPDATE key_name = VALUES(key_name), updated_at = CURRENT_TIMESTAMP`,
                [cid, actionId, check.key],
            );
        }

        const state = await getKeybinds(cid, actionId === 'voice-ptt' ? undefined : options);
        return { ok: true, actionId, key: check.key, state };
    }

    async function resetKeybind(characterId, actionId, options = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        if (!CATALOG_BY_ID.has(actionId)) {
            return { ok: false, code: 'unknown_action', message: `Ação desconhecida: ${actionId}` };
        }
        await ensureSchema();
        if (!mysql || typeof mysql.query !== 'function') {
            getMemMap(cid).delete(actionId);
        } else {
            await mysql.query(
                'DELETE FROM viccs_player_keybinds WHERE character_id = ? AND action_id = ?',
                [cid, actionId],
            );
        }
        const def = CATALOG_BY_ID.get(actionId);
        const state = await getKeybinds(cid, actionId === 'voice-ptt' ? undefined : options);
        return { ok: true, actionId, key: def.defaultKey, state };
    }

    async function resetAllKeybinds(characterId, options = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { ok: false, code: 'invalid_character', message: 'Personagem inválido.' };
        }
        await ensureSchema();
        if (!mysql || typeof mysql.query !== 'function') {
            getMemMap(cid).clear();
        } else {
            await mysql.query('DELETE FROM viccs_player_keybinds WHERE character_id = ?', [cid]);
        }
        const state = await getKeybinds(cid, options && options.voicePttKey ? undefined : options);
        return { ok: true, state };
    }

    return Object.freeze({
        ensureSchema,
        getCatalog: () => DEFAULT_KEYBIND_CATALOG.map((item) => ({ ...item })),
        getKeybinds,
        getEffectiveMap,
        buildEffectiveMap,
        mergeExternalVoicePtt,
        checkKey,
        setKeybind,
        resetKeybind,
        resetAllKeybinds,
    });
}

module.exports = {
    DEFAULT_KEYBIND_CATALOG,
    CRITICAL_RESERVED_KEYS,
    SUPPORTED_NAMED_KEYS_1_20_3,
    FORBIDDEN_UNSUPPORTED_KEYS_1_20_3,
    normalizeKeyName,
    isKeySupported1203,
    validateKeyName,
    buildEffectiveMap,
    mergeExternalVoicePtt,
    createKeybindService,
};
