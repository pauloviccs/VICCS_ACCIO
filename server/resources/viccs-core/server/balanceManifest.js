// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Manifesto de Balanceamento e Carregador (v1.0.0)
// Arquivo: server/balanceManifest.js
//
// Contrato `viccs-balance-manifest` v1.0.0:
// - Allowlist estrita: só aceita `overrideFile` declarado em manifesto.
// - Denylist defensiva: bloqueia arquivos sensíveis/estruturais sempre.
// - Overrides fora do server.zip via ACCIO_OVERRIDES_DIR ou <server>/data/overrides.
// - Resolução 3 vias: default novo / override válido (clamp min..max) /
//   conflito (defaultSnapshot != default atual, sem apagar override) /
//   chaves órfãs preservadas em disco e ignoradas em runtime.
// - Hot-reload leve por polling de mtime.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const BALANCE_MANIFEST_SCHEMA = 'viccs-balance-manifest';
const BALANCE_MANIFEST_VERSION = '1.0.0';

const DENYLIST_OVERRIDE_FILES = Object.freeze([
    'hmp-mysql.json',
    'hmp-webhooks.json',
    'viccs-core.json',
    'viccs-characters.json',
    'viccs-admin-blips.json',
    'server.json',
]);

const DENYLIST_SET = new Set(DENYLIST_OVERRIDE_FILES.map((f) => f.toLowerCase()));
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_FIELD_TYPES = new Set(['number', 'integer', 'boolean', 'string', 'enum']);

function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function deepClone(value) {
    if (Array.isArray(value)) return value.map(deepClone);
    if (!isPlainObject(value)) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (UNSAFE_KEYS.has(k)) continue;
        out[k] = deepClone(v);
    }
    return out;
}

function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (!deepEqual(a[i], b[i])) return false;
        }
        return true;
    }
    if (isPlainObject(a) && isPlainObject(b)) {
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        for (const k of ka) {
            if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
            if (!deepEqual(a[k], b[k])) return false;
        }
        return true;
    }
    return false;
}

function getDefaultServerRoot() {
    // server/resources/viccs-core/server -> server
    return path.resolve(__dirname, '..', '..', '..');
}

/**
 * Resolve o diretório externo de overrides (fora do server.zip).
 * Usa `process.env.ACCIO_OVERRIDES_DIR` ou fallback `<serverRoot>/data/overrides`.
 * @param {string} [serverRoot]
 * @returns {string}
 */
function resolveOverridesDir(serverRoot) {
    const envDir = process.env.ACCIO_OVERRIDES_DIR;
    if (typeof envDir === 'string' && envDir.trim()) {
        return path.resolve(envDir.trim());
    }
    const root = serverRoot && String(serverRoot).trim()
        ? path.resolve(String(serverRoot).trim())
        : getDefaultServerRoot();
    return path.join(root, 'data', 'overrides');
}

function isValidOverrideBasename(overrideFile) {
    if (typeof overrideFile !== 'string') return false;
    const raw = overrideFile.trim();
    if (!raw || raw.includes('\0')) return false;
    if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) return false;
    if (path.isAbsolute(raw)) return false;
    if (path.basename(raw) !== raw) return false;
    if (!raw.toLowerCase().endsWith('.json')) return false;
    return true;
}

function isDenylistedOverrideFile(overrideFile) {
    if (typeof overrideFile !== 'string') return true;
    const base = path.basename(overrideFile.trim()).toLowerCase();
    return DENYLIST_SET.has(base);
}

/**
 * Verifica estritamente se um `overrideFile` é permitido:
 * 1) deve ser basename `.json` sem path traversal;
 * 2) nunca pode estar na denylist defensiva;
 * 3) deve constar explicitamente no manifesto ou allowlist fornecida.
 * @param {string} overrideFile
 * @param {object|string[]|Set<string>} manifestOrAllowlist
 * @returns {boolean}
 */
function isOverrideFileAllowed(overrideFile, manifestOrAllowlist) {
    if (!isValidOverrideBasename(overrideFile)) return false;
    const clean = overrideFile.trim();
    if (isDenylistedOverrideFile(clean)) return false;

    if (!manifestOrAllowlist) return false;
    if (manifestOrAllowlist instanceof Set) {
        return manifestOrAllowlist.has(clean);
    }
    if (Array.isArray(manifestOrAllowlist)) {
        return manifestOrAllowlist.some((item) => {
            if (typeof item === 'string') return item.trim() === clean;
            if (isPlainObject(item) && typeof item.overrideFile === 'string') {
                return item.overrideFile.trim() === clean;
            }
            return false;
        });
    }
    if (isPlainObject(manifestOrAllowlist) && typeof manifestOrAllowlist.overrideFile === 'string') {
        return manifestOrAllowlist.overrideFile.trim() === clean;
    }
    return false;
}

/**
 * Valida estruturalmente um manifesto `viccs-balance-manifest` v1.0.0.
 * Lança erro descritivo se inválido ou se referenciar arquivo proibido.
 * @param {object} manifest
 * @returns {object}
 */
function validateManifest(manifest) {
    if (!isPlainObject(manifest)) {
        throw new TypeError('Manifesto de balanceamento deve ser um objeto JSON.');
    }
    if (manifest.$schema !== BALANCE_MANIFEST_SCHEMA) {
        throw new TypeError(`Manifesto inválido: $schema esperado "${BALANCE_MANIFEST_SCHEMA}", recebido "${String(manifest.$schema)}".`);
    }
    if (manifest.$version !== BALANCE_MANIFEST_VERSION) {
        throw new TypeError(`Manifesto inválido: $version esperado "${BALANCE_MANIFEST_VERSION}", recebido "${String(manifest.$version)}".`);
    }
    if (typeof manifest.resource !== 'string' || !manifest.resource.trim()) {
        throw new TypeError('Manifesto inválido: campo "resource" é obrigatório.');
    }
    if (typeof manifest.label !== 'string' || !manifest.label.trim()) {
        throw new TypeError(`Manifesto "${manifest.resource}" inválido: campo "label" é obrigatório.`);
    }
    if (!isValidOverrideBasename(manifest.overrideFile)) {
        throw new TypeError(`Manifesto "${manifest.resource}" inválido: overrideFile "${String(manifest.overrideFile)}" deve ser um nome simples .json sem caminho.`);
    }
    if (isDenylistedOverrideFile(manifest.overrideFile)) {
        throw new Error(`Manifesto "${manifest.resource}" bloqueado: overrideFile "${manifest.overrideFile}" está na denylist de segurança.`);
    }
    if (typeof manifest.defaultFile !== 'string' || !manifest.defaultFile.trim() || manifest.defaultFile.includes('\0')) {
        throw new TypeError(`Manifesto "${manifest.resource}" inválido: campo "defaultFile" é obrigatório.`);
    }
    if (!Array.isArray(manifest.fields)) {
        throw new TypeError(`Manifesto "${manifest.resource}" inválido: campo "fields" deve ser um array.`);
    }

    const seenPaths = new Set();
    for (const field of manifest.fields) {
        validateFieldDef(field, manifest.resource, 'path');
        if (seenPaths.has(field.path)) {
            throw new TypeError(`Manifesto "${manifest.resource}" inválido: path duplicado "${field.path}".`);
        }
        seenPaths.add(field.path);
    }

    if (manifest.collections !== undefined) {
        if (!Array.isArray(manifest.collections)) {
            throw new TypeError(`Manifesto "${manifest.resource}" inválido: "collections" deve ser um array.`);
        }
        const seenMaps = new Set();
        for (const col of manifest.collections) {
            if (!isPlainObject(col) || typeof col.mapPath !== 'string' || !col.mapPath.trim()) {
                throw new TypeError(`Manifesto "${manifest.resource}" inválido: cada collection exige "mapPath".`);
            }
            if (seenMaps.has(col.mapPath)) {
                throw new TypeError(`Manifesto "${manifest.resource}" inválido: collection duplicada "${col.mapPath}".`);
            }
            seenMaps.add(col.mapPath);
            if (!Array.isArray(col.itemFields) || col.itemFields.length === 0) {
                throw new TypeError(`Manifesto "${manifest.resource}" inválido: collection "${col.mapPath}" exige "itemFields".`);
            }
            const seenKeys = new Set();
            for (const itemField of col.itemFields) {
                validateFieldDef(itemField, manifest.resource, 'key', col.mapPath);
                if (seenKeys.has(itemField.key)) {
                    throw new TypeError(`Manifesto "${manifest.resource}" inválido: itemField duplicado "${itemField.key}" em "${col.mapPath}".`);
                }
                seenKeys.add(itemField.key);
            }
        }
    }

    return manifest;
}

function validateFieldDef(def, resourceName, idKey, collectionLabel = '') {
    const scope = collectionLabel ? `${resourceName}.${collectionLabel}` : resourceName;
    if (!isPlainObject(def)) {
        throw new TypeError(`Manifesto "${scope}" inválido: definição de campo deve ser objeto.`);
    }
    const id = def[idKey];
    if (typeof id !== 'string' || !id.trim()) {
        throw new TypeError(`Manifesto "${scope}" inválido: campo exige "${idKey}" não vazio.`);
    }
    for (const seg of id.split('.')) {
        if (!seg || UNSAFE_KEYS.has(seg)) {
            throw new TypeError(`Manifesto "${scope}" inválido: identificador inseguro "${id}".`);
        }
    }
    if (!VALID_FIELD_TYPES.has(def.type)) {
        throw new TypeError(`Manifesto "${scope}" (${id}) inválido: tipo "${String(def.type)}" não suportado.`);
    }
    if (typeof def.label !== 'string' || !def.label.trim()) {
        throw new TypeError(`Manifesto "${scope}" (${id}) inválido: "label" é obrigatório.`);
    }
    if (idKey === 'path' && (typeof def.category !== 'string' || !def.category.trim())) {
        throw new TypeError(`Manifesto "${scope}" (${id}) inválido: "category" é obrigatório.`);
    }
    if (def.type === 'number' || def.type === 'integer') {
        if (typeof def.min !== 'number' || !Number.isFinite(def.min) || typeof def.max !== 'number' || !Number.isFinite(def.max)) {
            throw new TypeError(`Manifesto "${scope}" (${id}) inválido: campos ${def.type} exigem min e max finitos.`);
        }
        if (def.min > def.max) {
            throw new TypeError(`Manifesto "${scope}" (${id}) inválido: min (${def.min}) maior que max (${def.max}).`);
        }
        if (def.type === 'integer') {
            if (!Number.isInteger(def.min) || !Number.isInteger(def.max)) {
                throw new TypeError(`Manifesto "${scope}" (${id}) inválido: campos integer exigem min e max inteiros.`);
            }
            if (def.step !== undefined && (typeof def.step !== 'number' || !Number.isInteger(def.step) || def.step <= 0)) {
                throw new TypeError(`Manifesto "${scope}" (${id}) inválido: campo integer exige step inteiro > 0.`);
            }
            if (def.default !== undefined && (typeof def.default !== 'number' || !Number.isInteger(def.default))) {
                throw new TypeError(`Manifesto "${scope}" (${id}) inválido: default de campo integer deve ser inteiro.`);
            }
        } else if (typeof def.step !== 'number' || !Number.isFinite(def.step) || def.step <= 0) {
            throw new TypeError(`Manifesto "${scope}" (${id}) inválido: campo number exige step > 0.`);
        }
    }
    if (def.type === 'enum') {
        if (!Array.isArray(def.options) || def.options.length === 0) {
            throw new TypeError(`Manifesto "${scope}" (${id}) inválido: campo enum exige "options" não vazio.`);
        }
    }
}

function getAtPath(obj, dotPath) {
    if (!isPlainObject(obj) || typeof dotPath !== 'string') return { exists: false, value: undefined };
    const segments = dotPath.split('.');
    let cursor = obj;
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (!seg || UNSAFE_KEYS.has(seg)) return { exists: false, value: undefined };
        if (!isPlainObject(cursor) || !Object.prototype.hasOwnProperty.call(cursor, seg)) {
            return { exists: false, value: undefined };
        }
        cursor = cursor[seg];
    }
    return { exists: true, value: cursor };
}

function setAtPath(obj, dotPath, value) {
    if (!isPlainObject(obj) || typeof dotPath !== 'string') return;
    const segments = dotPath.split('.');
    let cursor = obj;
    for (let i = 0; i < segments.length - 1; i++) {
        const seg = segments[i];
        if (!seg || UNSAFE_KEYS.has(seg)) return;
        if (!isPlainObject(cursor[seg])) {
            cursor[seg] = {};
        }
        cursor = cursor[seg];
    }
    const last = segments[segments.length - 1];
    if (!last || UNSAFE_KEYS.has(last)) return;
    cursor[last] = deepClone(value);
}

function getAllowedEnumValues(options) {
    return options.map((opt) => (isPlainObject(opt) ? opt.value : opt));
}

function clampFieldValue(rawValue, fieldDef, fallbackValue, logger, contextLabel) {
    if (fieldDef.type === 'number' || fieldDef.type === 'integer') {
        const num = (rawValue === null || rawValue === '' || typeof rawValue === 'boolean')
            ? NaN
            : Number(rawValue);
        if (!Number.isFinite(num)) {
            logger?.warn?.(`[balance] ${contextLabel}: valor inválido (${String(rawValue)}), usando default (${String(fallbackValue)}).`);
            return { value: fallbackValue, clamped: true, invalid: true };
        }
        let normalized = num;
        let rounded = false;
        if (fieldDef.type === 'integer' && !Number.isInteger(normalized)) {
            normalized = Math.round(normalized);
            rounded = true;
            logger?.warn?.(`[balance] ${contextLabel}: valor ${num} arredondado para inteiro ${normalized}.`);
        }
        if (Object.is(normalized, -0)) normalized = 0;
        if (normalized < fieldDef.min) {
            logger?.warn?.(`[balance] ${contextLabel}: valor ${normalized} abaixo do mínimo ${fieldDef.min}, aplicado clamp para ${fieldDef.min}.`);
            return { value: fieldDef.min, clamped: true, invalid: false };
        }
        if (normalized > fieldDef.max) {
            logger?.warn?.(`[balance] ${contextLabel}: valor ${normalized} acima do máximo ${fieldDef.max}, aplicado clamp para ${fieldDef.max}.`);
            return { value: fieldDef.max, clamped: true, invalid: false };
        }
        return { value: normalized, clamped: rounded, invalid: false };
    }

    if (fieldDef.type === 'boolean') {
        if (typeof rawValue === 'boolean') {
            return { value: rawValue, clamped: false, invalid: false };
        }
        logger?.warn?.(`[balance] ${contextLabel}: booleano inválido (${String(rawValue)}), usando default (${String(fallbackValue)}).`);
        return { value: Boolean(fallbackValue), clamped: true, invalid: true };
    }

    if (fieldDef.type === 'enum') {
        const allowed = getAllowedEnumValues(fieldDef.options || []);
        if (allowed.includes(rawValue)) {
            return { value: rawValue, clamped: false, invalid: false };
        }
        logger?.warn?.(`[balance] ${contextLabel}: opção "${String(rawValue)}" fora de [${allowed.join(', ')}], usando default (${String(fallbackValue)}).`);
        return { value: fallbackValue, clamped: true, invalid: true };
    }

    if (typeof rawValue === 'string') {
        return { value: rawValue, clamped: false, invalid: false };
    }
    logger?.warn?.(`[balance] ${contextLabel}: string inválida (${String(rawValue)}), usando default.`);
    return { value: fallbackValue, clamped: true, invalid: true };
}

function collectLeafPaths(obj, prefix = '', out = []) {
    if (!isPlainObject(obj)) return out;
    for (const [key, val] of Object.entries(obj)) {
        if (UNSAFE_KEYS.has(key)) continue;
        if (!prefix && key.startsWith('$')) continue;
        if (key.startsWith('//')) continue;
        const full = prefix ? `${prefix}.${key}` : key;
        if (isPlainObject(val) && Object.keys(val).length > 0) {
            collectLeafPaths(val, full, out);
        } else {
            out.push(full);
        }
    }
    return out;
}

/**
 * Executa resolução em 3 vias entre `defaultConfig`, `overrideData` e `defaultSnapshot`.
 * @param {object} params
 * @param {object} params.manifest
 * @param {object} params.defaultConfig
 * @param {object|null} [params.overrideData=null]
 * @param {object|null} [params.defaultSnapshot=null]
 * @param {object|null} [params.logger=null]
 */
function resolveManifestConfig({
    manifest,
    defaultConfig,
    overrideData = null,
    defaultSnapshot = null,
    logger = null,
}) {
    validateManifest(manifest);
    const base = isPlainObject(defaultConfig) ? deepClone(defaultConfig) : {};
    const override = isPlainObject(overrideData) ? overrideData : {};
    const snapshot = isPlainObject(defaultSnapshot)
        ? defaultSnapshot
        : (isPlainObject(override.$defaultSnapshot) ? override.$defaultSnapshot : null);

    const effective = deepClone(base);
    const fieldsReport = [];
    const conflicts = [];
    const clamped = [];
    const orphans = [];
    const declaredLeafPaths = new Set();
    const collectionMapPaths = new Set();

    // 1) Campos escalares declarados em manifest.fields
    for (const fieldDef of manifest.fields) {
        declaredLeafPaths.add(fieldDef.path);
        const defEntry = getAtPath(base, fieldDef.path);
        const currentDefault = defEntry.exists ? defEntry.value : fieldDef.default;
        const ovEntry = getAtPath(override, fieldDef.path);

        if (!ovEntry.exists) {
            if (currentDefault !== undefined) {
                setAtPath(effective, fieldDef.path, currentDefault);
            }
            fieldsReport.push({
                path: fieldDef.path,
                value: currentDefault,
                defaultValue: currentDefault,
                overrideValue: undefined,
                source: 'default',
                conflict: false,
                clamped: false,
            });
            continue;
        }

        const contextLabel = `${manifest.resource}:${fieldDef.path}`;
        const checked = clampFieldValue(ovEntry.value, fieldDef, currentDefault, logger, contextLabel);

        let isConflict = false;
        let snapshotValue;
        if (snapshot) {
            const snapEntry = getAtPath(snapshot, fieldDef.path);
            if (snapEntry.exists) {
                snapshotValue = snapEntry.value;
                if (!deepEqual(snapEntry.value, currentDefault)) {
                    isConflict = true;
                    logger?.warn?.(
                        `[balance] Conflito 3 vias em ${contextLabel}: default mudou (${JSON.stringify(snapEntry.value)} -> ${JSON.stringify(currentDefault)}), override da equipe (${JSON.stringify(checked.value)}) preservado.`,
                    );
                }
            }
        }

        setAtPath(effective, fieldDef.path, checked.value);

        const entryReport = {
            path: fieldDef.path,
            value: checked.value,
            defaultValue: currentDefault,
            overrideValue: ovEntry.value,
            source: isConflict ? 'conflict' : (checked.clamped ? 'clamped' : 'override'),
            conflict: isConflict,
            clamped: checked.clamped,
            ...(snapshotValue !== undefined ? { defaultSnapshotValue: snapshotValue } : {}),
        };
        fieldsReport.push(entryReport);
        if (isConflict) conflicts.push(entryReport);
        if (checked.clamped) clamped.push(entryReport);
    }

    // 2) Coleções (ex.: spells, items)
    for (const col of manifest.collections || []) {
        collectionMapPaths.add(col.mapPath);
        const defMapEntry = getAtPath(base, col.mapPath);
        const defMap = isPlainObject(defMapEntry.value) ? defMapEntry.value : {};
        const ovMapEntry = getAtPath(override, col.mapPath);
        const ovMap = isPlainObject(ovMapEntry.value) ? ovMapEntry.value : {};
        const snapMapEntry = snapshot ? getAtPath(snapshot, col.mapPath) : { exists: false, value: null };
        const snapMap = isPlainObject(snapMapEntry.value) ? snapMapEntry.value : {};

        const allowedKeys = new Map(col.itemFields.map((f) => [f.key, f]));

        // Preserva itens do override que existem em defaultMap; desconhecidos vão para orphans
        for (const [itemKey, ovItem] of Object.entries(ovMap)) {
            if (UNSAFE_KEYS.has(itemKey)) continue;
            if (!isPlainObject(ovItem)) {
                orphans.push(`${col.mapPath}.${itemKey}`);
                continue;
            }
            const knownInDefault = Object.prototype.hasOwnProperty.call(defMap, itemKey);
            if (!knownInDefault) {
                orphans.push(`${col.mapPath}.${itemKey}`);
                continue;
            }

            const defItem = isPlainObject(defMap[itemKey]) ? defMap[itemKey] : {};
            const snapItem = isPlainObject(snapMap[itemKey]) ? snapMap[itemKey] : null;
            const targetPathPrefix = `${col.mapPath}.${itemKey}`;

            for (const [propKey, ovPropVal] of Object.entries(ovItem)) {
                if (UNSAFE_KEYS.has(propKey)) continue;
                const fullPath = `${targetPathPrefix}.${propKey}`;
                const itemFieldDef = allowedKeys.get(propKey);
                if (!itemFieldDef) {
                    orphans.push(fullPath);
                    continue;
                }

                const curDefVal = Object.prototype.hasOwnProperty.call(defItem, propKey)
                    ? defItem[propKey]
                    : itemFieldDef.default;
                const checked = clampFieldValue(ovPropVal, itemFieldDef, curDefVal, logger, `${manifest.resource}:${fullPath}`);

                let isConflict = false;
                let snapshotValue;
                if (snapItem && Object.prototype.hasOwnProperty.call(snapItem, propKey)) {
                    snapshotValue = snapItem[propKey];
                    if (!deepEqual(snapshotValue, curDefVal)) {
                        isConflict = true;
                        logger?.warn?.(
                            `[balance] Conflito 3 vias em ${manifest.resource}:${fullPath}: default mudou (${JSON.stringify(snapshotValue)} -> ${JSON.stringify(curDefVal)}), override preservado.`,
                        );
                    }
                }

                setAtPath(effective, fullPath, checked.value);

                const itemReport = {
                    path: fullPath,
                    value: checked.value,
                    defaultValue: curDefVal,
                    overrideValue: ovPropVal,
                    source: isConflict ? 'conflict' : (checked.clamped ? 'clamped' : 'override'),
                    conflict: isConflict,
                    clamped: checked.clamped,
                    ...(snapshotValue !== undefined ? { defaultSnapshotValue: snapshotValue } : {}),
                };
                fieldsReport.push(itemReport);
                if (isConflict) conflicts.push(itemReport);
                if (checked.clamped) clamped.push(itemReport);
            }
        }
    }

    // 3) Detectar chaves órfãs em overrideData fora de fields/collections
    for (const leafPath of collectLeafPaths(override)) {
        if (declaredLeafPaths.has(leafPath)) continue;
        let insideCollection = false;
        for (const mapPath of collectionMapPaths) {
            if (leafPath === mapPath || leafPath.startsWith(`${mapPath}.`)) {
                insideCollection = true;
                break;
            }
        }
        if (insideCollection) continue;
        if (!orphans.includes(leafPath)) {
            orphans.push(leafPath);
        }
    }

    return {
        resource: manifest.resource,
        overrideFile: manifest.overrideFile,
        effective,
        fields: fieldsReport,
        conflicts,
        clamped,
        orphans,
        hasConflicts: conflicts.length > 0,
    };
}

/**
 * Resolve o caminho absoluto de um override dentro de `overridesDir`, garantindo allowlist/denylist e confinamento.
 */
function resolveOverridePath({ overridesDir, overrideFile, manifest = null, allowlist = null }) {
    const checker = manifest || allowlist;
    if (isDenylistedOverrideFile(overrideFile)) {
        throw new Error(`Override bloqueado pela denylist de segurança: "${String(overrideFile)}".`);
    }
    if (!isValidOverrideBasename(overrideFile)) {
        throw new TypeError(`Nome de override inválido (traversal/caminho não permitido): "${String(overrideFile)}".`);
    }
    if (checker && !isOverrideFileAllowed(overrideFile, checker)) {
        throw new Error(`Override não autorizado pela allowlist do manifesto: "${overrideFile}".`);
    }

    const baseDir = path.resolve(overridesDir);
    const fullPath = path.resolve(baseDir, overrideFile.trim());
    const rel = path.relative(baseDir, fullPath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`Override escapa do diretório permitido: "${overrideFile}".`);
    }
    return fullPath;
}

function readJsonFileSafe(filePath, logger) {
    if (!filePath || !fs.existsSync(filePath)) return { exists: false, data: null, error: null };
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!isPlainObject(parsed)) {
            return { exists: true, data: null, error: new TypeError(`Override JSON deve ser objeto: ${filePath}`) };
        }
        return { exists: true, data: parsed, error: null };
    } catch (err) {
        logger?.warn?.(`[balance] Falha ao ler JSON "${filePath}": ${err instanceof Error ? err.message : String(err)}`);
        return { exists: true, data: null, error: err };
    }
}

function loadManifest(manifestPath) {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    return validateManifest(parsed);
}

/**
 * Carrega configuração efetiva guiada por manifesto com allowlist/denylist estrita.
 */
function loadWithManifest({
    manifest,
    defaultConfig,
    overridesDir = null,
    serverRoot = null,
    legacyOverridePath = null,
    logger = null,
}) {
    validateManifest(manifest);
    const dir = overridesDir ? path.resolve(overridesDir) : resolveOverridesDir(serverRoot);
    const overridePath = resolveOverridePath({
        overridesDir: dir,
        overrideFile: manifest.overrideFile,
        manifest,
    });

    let overrideData = null;
    let overridePathUsed = null;
    let sourceLayer = 'default';

    const primary = readJsonFileSafe(overridePath, logger);
    if (primary.exists && primary.data) {
        overrideData = primary.data;
        overridePathUsed = overridePath;
        sourceLayer = 'overrides';
    } else if (legacyOverridePath) {
        const legacyBase = path.basename(legacyOverridePath);
        if (isOverrideFileAllowed(legacyBase, manifest)) {
            const legacy = readJsonFileSafe(legacyOverridePath, logger);
            if (legacy.exists && legacy.data) {
                overrideData = legacy.data;
                overridePathUsed = path.resolve(legacyOverridePath);
                sourceLayer = 'legacy';
            }
        } else {
            logger?.warn?.(`[balance] legacyOverridePath ignorado por não bater com allowlist/denylist: "${legacyOverridePath}".`);
        }
    }

    const resolved = resolveManifestConfig({
        manifest,
        defaultConfig,
        overrideData,
        logger,
    });

    return {
        ...resolved,
        overridesDir: dir,
        overridePathUsed,
        sourceLayer,
    };
}

/**
 * Descobre e valida todos os `config/balance.manifest.json` em `<resourcesDir>`.
 */
function listManifests(resourcesDir) {
    const root = resourcesDir
        ? path.resolve(resourcesDir)
        : path.join(getDefaultServerRoot(), 'resources');
    if (!fs.existsSync(root)) return [];

    const results = [];
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const manifestPath = path.join(root, entry.name, 'config', 'balance.manifest.json');
        if (!fs.existsSync(manifestPath)) continue;
        const manifest = loadManifest(manifestPath);
        results.push({ resource: entry.name, manifestPath, manifest });
    }
    return results.sort((a, b) => a.resource.localeCompare(b.resource));
}

/**
 * Watcher leve de override por polling de `mtime` (sem depender de fs.watch).
 */
function createOverrideWatcher({
    overridesDir,
    overrideFile,
    intervalMs = 5000,
    onReload,
    logger = null,
    manifest = null,
    allowlist = null,
}) {
    if (typeof onReload !== 'function') {
        throw new TypeError('createOverrideWatcher exige callback "onReload".');
    }
    const dir = overridesDir ? path.resolve(overridesDir) : resolveOverridesDir();
    const targetPath = resolveOverridePath({
        overridesDir: dir,
        overrideFile,
        manifest,
        allowlist,
    });
    const safeInterval = Math.max(200, Number(intervalMs) || 5000);

    let timer = null;
    let initialized = false;
    let lastExists = false;
    let lastMtimeMs = 0;

    function snapshotStat() {
        try {
            const st = fs.statSync(targetPath);
            return { exists: true, mtimeMs: st.mtimeMs };
        } catch (_) {
            return { exists: false, mtimeMs: 0 };
        }
    }

    function checkNow() {
        const cur = snapshotStat();
        if (!initialized) {
            initialized = true;
            lastExists = cur.exists;
            lastMtimeMs = cur.mtimeMs;
            return { changed: false, exists: cur.exists, mtimeMs: cur.mtimeMs };
        }

        const changed = cur.exists !== lastExists || (cur.exists && cur.mtimeMs !== lastMtimeMs);
        if (!changed) {
            return { changed: false, exists: cur.exists, mtimeMs: cur.mtimeMs };
        }

        if (!cur.exists) {
            lastExists = false;
            lastMtimeMs = 0;
            onReload({ filePath: targetPath, exists: false, mtimeMs: 0, data: null });
            return { changed: true, exists: false, mtimeMs: 0 };
        }

        const read = readJsonFileSafe(targetPath, logger);
        // Atualiza mtime mesmo se JSON estiver malformado para evitar spam de log a cada tick
        lastExists = true;
        lastMtimeMs = cur.mtimeMs;
        if (read.error) {
            logger?.error?.(`[balance] Hot-reload ignorado (JSON inválido) em "${targetPath}": ${read.error.message}`);
            return { changed: false, exists: true, mtimeMs: cur.mtimeMs, error: read.error };
        }

        onReload({ filePath: targetPath, exists: true, mtimeMs: cur.mtimeMs, data: read.data });
        return { changed: true, exists: true, mtimeMs: cur.mtimeMs };
    }

    function start() {
        if (timer) return;
        const initial = snapshotStat();
        initialized = true;
        lastExists = initial.exists;
        lastMtimeMs = initial.mtimeMs;
        timer = setInterval(() => {
            try {
                checkNow();
            } catch (err) {
                logger?.warn?.(`[balance] Erro no watcher de "${overrideFile}": ${err instanceof Error ? err.message : String(err)}`);
            }
        }, safeInterval);
        if (typeof timer.unref === 'function') timer.unref();
    }

    function stop() {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
    }

    return Object.freeze({
        filePath: targetPath,
        intervalMs: safeInterval,
        start,
        stop,
        checkNow,
        isRunning: () => Boolean(timer),
        getLastMtimeMs: () => lastMtimeMs,
    });
}

function createBalanceApi({ serverRoot = null, resourcesDir = null, logger = null } = {}) {
    const resolvedServerRoot = serverRoot ? path.resolve(serverRoot) : getDefaultServerRoot();
    const resolvedResourcesDir = resourcesDir ? path.resolve(resourcesDir) : path.join(resolvedServerRoot, 'resources');

    return Object.freeze({
        SCHEMA: BALANCE_MANIFEST_SCHEMA,
        VERSION: BALANCE_MANIFEST_VERSION,
        DENYLIST: DENYLIST_OVERRIDE_FILES,
        resolveOverridesDir: (root) => resolveOverridesDir(root || resolvedServerRoot),
        isOverrideFileAllowed,
        validateManifest,
        loadManifest,
        resolveManifestConfig: (opts) => resolveManifestConfig({ logger, ...opts }),
        loadWithManifest: (opts) => loadWithManifest({ serverRoot: resolvedServerRoot, logger, ...opts }),
        resolveOverridePath,
        createOverrideWatcher: (opts) => createOverrideWatcher({ logger, ...opts }),
        listManifests: (dir) => listManifests(dir || resolvedResourcesDir),
    });
}

module.exports = {
    BALANCE_MANIFEST_SCHEMA,
    BALANCE_MANIFEST_VERSION,
    DENYLIST_OVERRIDE_FILES,
    resolveOverridesDir,
    isOverrideFileAllowed,
    isDenylistedOverrideFile,
    validateManifest,
    loadManifest,
    resolveManifestConfig,
    loadWithManifest,
    resolveOverridePath,
    listManifests,
    createOverrideWatcher,
    createBalanceApi,
};
