import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const ITEMS_OVERRIDE_FILENAME = 'viccs-items-catalog.json';
export const ITEMS_OVERRIDE_SCHEMA = 'viccs-items-catalog-override';
export const ITEMS_HISTORY_NAMESPACE = 'viccs-items';

export const ITEM_STAGES = Object.freeze(['raw', 'refined', 'final', 'none']);
export const ITEM_QUALITIES = Object.freeze(['common', 'fine', 'superior', 'masterwork']);
export const ITEM_RARITIES = Object.freeze(['common', 'uncommon', 'rare', 'arcane', 'legendary']);
export const ITEM_KINDS = Object.freeze(['item', 'gear', 'tool', 'mount', 'consumable']);

const STAGE_SET = new Set(ITEM_STAGES);
const QUALITY_SET = new Set(ITEM_QUALITIES);
const RARITY_SET = new Set(ITEM_RARITIES);
const KIND_SET = new Set(ITEM_KINDS);

const ITEM_ID_RE = /^[a-z0-9][a-z0-9:_-]{0,63}$/;
const HTML_TAG_OR_ANGLE_RE = /[<>]/;
const UNSAFE_PROTO_RE = /^(?:javascript|data|vbscript|file|blob|https?|ftp):/i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CRYSTAL_CURRENCY_RE = /^crystals?$|^crista(?:l|is)$/i;

const DEFAULT_CATEGORIES = Object.freeze([
  'Ingredientes & Outros',
  'Poções & Elixires',
  'Alimentos & Bebidas',
  'Ferramentas',
  'Equipamentos',
  'Materiais Escolares',
  'Feitiços & Livros',
  'Correspondência',
  'Montarias',
]);

const MAX_PRICE = 100_000_000;
const MAX_WEIGHT_KG = 1000;
const MAX_STACK = 10_000;
const MAX_GRID_DIM = 6;
const MAX_DURABILITY = 100_000;
const MAX_ALIASES = 32;
const MAX_HISTORY_DEFAULT = 100;

function makeTimestampSlug(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function readJsonSafe(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function hasUnsafeText(value) {
  return HTML_TAG_OR_ANGLE_RE.test(value) || CONTROL_CHAR_RE.test(value);
}

function assertNoCrystalPayment(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;

  if (Object.prototype.hasOwnProperty.call(rawPayload, 'crystalAllowed')) {
    const val = rawPayload.crystalAllowed;
    if (val !== false && val !== undefined && val !== null) {
      throw new EngineError(
        400,
        'CRYSTALS_FORBIDDEN',
        'Cristais são proibidos para itens de progressão, equipamentos ou materiais (crystalAllowed deve ser false).',
      );
    }
  }

  for (const key of ['currency', 'priceCurrency', 'buyCurrency', 'sellCurrency', 'paymentCurrency']) {
    if (!Object.prototype.hasOwnProperty.call(rawPayload, key)) continue;
    const val = rawPayload[key];
    if (typeof val === 'string' && CRYSTAL_CURRENCY_RE.test(val.trim())) {
      throw new EngineError(
        400,
        'CRYSTALS_FORBIDDEN',
        `Moeda "${val}" proibida: itens aceitam apenas Galeões (crystalAllowed: false).`,
      );
    }
  }

  if (rawPayload.buyPrice !== undefined && rawPayload.buyPrice !== null && typeof rawPayload.buyPrice === 'object') {
    if (Object.prototype.hasOwnProperty.call(rawPayload.buyPrice, 'crystals')) {
      throw new EngineError(400, 'CRYSTALS_FORBIDDEN', 'Preços em Cristais são proibidos.');
    }
  }
  if (rawPayload.sellPrice !== undefined && rawPayload.sellPrice !== null && typeof rawPayload.sellPrice === 'object') {
    if (Object.prototype.hasOwnProperty.call(rawPayload.sellPrice, 'crystals')) {
      throw new EngineError(400, 'CRYSTALS_FORBIDDEN', 'Preços em Cristais são proibidos.');
    }
  }
}

export function isValidAssetPath(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return true;
  if (typeof rawValue !== 'string') return false;
  const trimmed = rawValue.trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  if (CONTROL_CHAR_RE.test(trimmed) || HTML_TAG_OR_ANGLE_RE.test(trimmed)) return false;
  if (trimmed.includes('\\')) return false;
  if (trimmed.includes('..')) return false;
  if (trimmed.startsWith('//')) return false;

  if (trimmed.startsWith('fw://')) {
    const rest = trimmed.slice('fw://'.length);
    if (!rest || rest.startsWith('/') || rest.includes('?') || rest.includes('#')) return false;
    const segments = rest.split('/');
    return segments.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  }

  if (UNSAFE_PROTO_RE.test(trimmed)) return false;
  if (WINDOWS_DRIVE_RE.test(trimmed)) return false;

  if (trimmed.startsWith('/assets/')) {
    const rest = trimmed.slice('/assets/'.length);
    if (!rest || rest.includes('?') || rest.includes('#')) return false;
    const segments = rest.split('/');
    return segments.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  }

  // Absolute paths other than /assets/ are rejected
  if (trimmed.startsWith('/')) return false;

  // Reject any other URI scheme containing ':'
  if (trimmed.includes(':')) return false;

  // Relative safe path
  if (trimmed.includes('?') || trimmed.includes('#')) return false;
  const segments = trimmed.split('/');
  return segments.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
}

function validateSafeString(value, fieldName, { required = false, maxLength = 120 } = {}) {
  if (value === undefined || value === null) {
    if (required) {
      throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" é obrigatório.`);
    }
    return '';
  }
  if (typeof value !== 'string') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser texto.`);
  }
  const trimmed = value.trim();
  if (required && !trimmed) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" não pode ficar vazio.`);
  }
  if (trimmed.length > maxLength) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" excede o limite de ${maxLength} caracteres.`,
    );
  }
  if (hasUnsafeText(trimmed)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" contém caracteres inválidos ou HTML não permitido.`,
    );
  }
  return trimmed;
}

function validateOptionalSafeString(value, fieldName, { maxLength = 120 } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const clean = validateSafeString(value, fieldName, { required: false, maxLength });
  return clean || null;
}

function validateEnum(value, allowedSet, fieldName, fallback) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" é obrigatório.`);
  }
  if (typeof value !== 'string') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" inválido.`);
  }
  const clean = value.trim().toLowerCase();
  if (!allowedSet.has(clean)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Valor inválido para "${fieldName}": "${clean}". Permitidos: ${Array.from(allowedSet).join(', ')}.`,
    );
  }
  return clean;
}

function validateInteger(value, fieldName, { min, max, fallback }) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" é obrigatório.`);
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser um número inteiro.`);
  }
  if (min !== undefined && value < min) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" deve ser >= ${min} (recebido: ${value}).`,
    );
  }
  if (max !== undefined && value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" deve ser <= ${max} (recebido: ${value}).`,
    );
  }
  return value === 0 ? 0 : value;
}

function validateNumber(value, fieldName, { min, max, fallback }) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" é obrigatório.`);
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser um número válido.`);
  }
  if (min !== undefined && value < min) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" deve ser >= ${min} (recebido: ${value}).`,
    );
  }
  if (max !== undefined && value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" deve ser <= ${max} (recebido: ${value}).`,
    );
  }
  return Math.abs(value) < 1e-12 ? 0 : Number(value.toFixed(4));
}

function validateBoolean(value, fieldName, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser booleano (true/false).`);
  }
  return value;
}

function sanitizeJsonObject(raw, depth = 0) {
  if (depth > 5) {
    throw new EngineError(400, 'VALIDATION_ERROR', 'Objeto "effect" excede profundidade máxima permitida.');
  }
  if (raw === null) return null;
  if (typeof raw === 'boolean' || typeof raw === 'number') {
    if (typeof raw === 'number' && !Number.isFinite(raw)) {
      throw new EngineError(400, 'VALIDATION_ERROR', 'Campo "effect" contém número inválido.');
    }
    return raw;
  }
  if (typeof raw === 'string') {
    if (raw.length > 200 || hasUnsafeText(raw)) {
      throw new EngineError(400, 'VALIDATION_ERROR', 'Texto inválido dentro de "effect".');
    }
    return raw;
  }
  if (Array.isArray(raw)) {
    if (raw.length > 32) {
      throw new EngineError(400, 'VALIDATION_ERROR', 'Array muito grande dentro de "effect".');
    }
    return raw.map((item) => sanitizeJsonObject(item, depth + 1));
  }
  if (typeof raw === 'object') {
    const out = {};
    const keys = Object.keys(raw);
    if (keys.length > 40) {
      throw new EngineError(400, 'VALIDATION_ERROR', 'Objeto "effect" possui chaves demais.');
    }
    for (const k of keys) {
      if (UNSAFE_OBJECT_KEYS.has(k) || hasUnsafeText(k) || k.length > 64) {
        throw new EngineError(400, 'VALIDATION_ERROR', `Chave inválida em "effect": "${k}".`);
      }
      out[k] = sanitizeJsonObject(raw[k], depth + 1);
    }
    return out;
  }
  throw new EngineError(400, 'VALIDATION_ERROR', 'Tipo não suportado em "effect".');
}

function validateEffect(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new EngineError(400, 'VALIDATION_ERROR', 'Campo "effect" deve ser um objeto JSON ou null.');
  }
  return sanitizeJsonObject(value, 0);
}

function validateStringList(value, fieldName, { maxItems = MAX_ALIASES, maxLen = 64 } = {}) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser uma lista (array).`);
  }
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new EngineError(400, 'VALIDATION_ERROR', `Todos os valores de "${fieldName}" devem ser textos.`);
    }
    const clean = entry.trim();
    if (!clean) continue;
    if (clean.length > maxLen || hasUnsafeText(clean)) {
      throw new EngineError(400, 'VALIDATION_ERROR', `Entrada inválida em "${fieldName}": "${clean}".`);
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  if (out.length > maxItems) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" excede o limite de ${maxItems} entradas.`);
  }
  return out;
}

export function validateItemId(rawId) {
  if (typeof rawId !== 'string') {
    throw new EngineError(400, 'INVALID_ITEM_ID', 'ID do item deve ser texto.');
  }
  const id = rawId.trim();
  if (!ITEM_ID_RE.test(id)) {
    throw new EngineError(
      400,
      'INVALID_ITEM_ID',
      'ID inválido. Use apenas letras minúsculas, números, ":", "_" ou "-" (1 a 64 caracteres, começando com letra/número).',
    );
  }
  return id;
}

export function validateItemPayload(rawPayload, { idOverride = null, existing = null, isCreate = true } = {}) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Corpo da requisição deve ser um objeto JSON.');
  }

  assertNoCrystalPayment(rawPayload);

  const rawId = idOverride ?? rawPayload.id ?? existing?.id;
  const id = validateItemId(rawId);

  if (idOverride && rawPayload.id !== undefined && String(rawPayload.id).trim() !== id) {
    throw new EngineError(400, 'ID_MISMATCH', 'O campo "id" do corpo não corresponde ao identificador da URL.');
  }

  const pick = (key) => (Object.prototype.hasOwnProperty.call(rawPayload, key) ? rawPayload[key] : existing?.[key]);

  const label = validateSafeString(pick('label'), 'label', { required: true, maxLength: 120 });
  const description = validateSafeString(pick('description'), 'description', { required: false, maxLength: 1000 });
  const categoryInput = pick('category');
  const category = validateSafeString(
    categoryInput === undefined ? (isCreate ? 'Ingredientes & Outros' : existing?.category) : categoryInput,
    'category',
    { required: true, maxLength: 80 },
  );

  const stage = validateEnum(pick('stage'), STAGE_SET, 'stage', 'none');
  const tier = validateInteger(pick('tier'), 'tier', { min: 1, max: 5, fallback: 1 });
  const quality = validateEnum(pick('quality'), QUALITY_SET, 'quality', 'common');
  const rarity = validateEnum(pick('rarity'), RARITY_SET, 'rarity', 'common');
  const kind = validateEnum(pick('kind'), KIND_SET, 'kind', 'item');

  const rawIcon = pick('icon');
  const icon = rawIcon === undefined || rawIcon === null ? '' : String(rawIcon).trim();
  if (!isValidAssetPath(icon)) {
    throw new EngineError(
      400,
      'INVALID_ASSET_PATH',
      'Caminho de "icon" inválido. Use apenas fw://..., /assets/... ou caminho relativo seguro (sem .., javascript: ou data:).',
    );
  }

  const rawImage = pick('image');
  const image = rawImage === undefined || rawImage === null ? '' : String(rawImage).trim();
  if (!isValidAssetPath(image)) {
    throw new EngineError(
      400,
      'INVALID_ASSET_PATH',
      'Caminho de "image" inválido. Use apenas fw://..., /assets/... ou caminho relativo seguro (sem .., javascript: ou data:).',
    );
  }

  const w = validateInteger(pick('w'), 'w', { min: 1, max: MAX_GRID_DIM, fallback: 1 });
  const h = validateInteger(pick('h'), 'h', { min: 1, max: MAX_GRID_DIM, fallback: 1 });
  const rotatable = validateBoolean(pick('rotatable'), 'rotatable', true);
  const weightKg = validateNumber(pick('weightKg'), 'weightKg', { min: 0, max: MAX_WEIGHT_KG, fallback: 0.1 });
  const maxStack = validateInteger(pick('maxStack'), 'maxStack', { min: 1, max: MAX_STACK, fallback: 99 });
  const buyPrice = validateInteger(pick('buyPrice'), 'buyPrice', { min: 0, max: MAX_PRICE, fallback: 0 });
  const sellPrice = validateInteger(pick('sellPrice'), 'sellPrice', { min: 0, max: MAX_PRICE, fallback: 0 });

  const equipable = validateBoolean(pick('equipable'), 'equipable', false);
  const equipSlot = equipable
    ? validateOptionalSafeString(pick('equipSlot'), 'equipSlot', { maxLength: 48 })
    : null;
  const nativeGearId = validateOptionalSafeString(pick('nativeGearId'), 'nativeGearId', { maxLength: 120 });

  const consumable = validateBoolean(pick('consumable'), 'consumable', false);
  const effect = validateEffect(pick('effect'));
  const recipeMaterial = validateBoolean(pick('recipeMaterial'), 'recipeMaterial', false);

  const rawDurability = pick('durabilityMax');
  const durabilityMax = rawDurability === undefined || rawDurability === null || rawDurability === ''
    ? null
    : validateInteger(rawDurability, 'durabilityMax', { min: 1, max: MAX_DURABILITY });

  const rawRepairMat = pick('repairMaterial');
  const repairMaterial = rawRepairMat === undefined || rawRepairMat === null || rawRepairMat === ''
    ? null
    : validateItemId(String(rawRepairMat));

  const aliases = validateStringList(pick('aliases'), 'aliases', { maxItems: MAX_ALIASES, maxLen: 64 });
  const nativePatterns = validateStringList(pick('nativePatterns'), 'nativePatterns', { maxItems: 64, maxLen: 120 });

  const owner = isCreate
    ? 'viccs-items'
    : (existing?.owner || 'viccs-items');

  return {
    id,
    label,
    description,
    category,
    stage,
    tier,
    quality,
    rarity,
    kind,
    icon,
    image,
    w,
    h,
    rotatable,
    weightKg,
    maxStack,
    buyPrice,
    sellPrice,
    equipable,
    equipSlot,
    nativeGearId,
    consumable,
    effect,
    recipeMaterial,
    durabilityMax,
    repairMaterial,
    aliases,
    nativePatterns,
    owner,
    crystalAllowed: false,
  };
}

function normalizeSeedItem(rawItem, fallbackId = null) {
  if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
  const id = typeof rawItem.id === 'string' ? rawItem.id.trim() : (typeof fallbackId === 'string' ? fallbackId.trim() : '');
  if (!id || !ITEM_ID_RE.test(id)) return null;

  const strOr = (v, fb = '') => (typeof v === 'string' ? v.trim() : fb);
  const numOr = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const intOr = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fb);

  const stageRaw = strOr(rawItem.stage, 'none').toLowerCase();
  const qualityRaw = strOr(rawItem.quality, 'common').toLowerCase();
  const rarityRaw = strOr(rawItem.rarity, 'common').toLowerCase();
  const kindRaw = strOr(rawItem.kind, 'item').toLowerCase();

  return {
    id,
    label: strOr(rawItem.label, id),
    description: strOr(rawItem.description, ''),
    category: strOr(rawItem.category, 'Ingredientes & Outros'),
    stage: STAGE_SET.has(stageRaw) ? stageRaw : 'none',
    tier: Math.max(1, Math.min(5, intOr(rawItem.tier, 1))),
    quality: QUALITY_SET.has(qualityRaw) ? qualityRaw : 'common',
    rarity: RARITY_SET.has(rarityRaw) ? rarityRaw : 'common',
    kind: KIND_SET.has(kindRaw) ? kindRaw : 'item',
    icon: strOr(rawItem.icon, ''),
    image: strOr(rawItem.image, strOr(rawItem.icon, '')),
    w: Math.max(1, Math.min(MAX_GRID_DIM, intOr(rawItem.w, 1))),
    h: Math.max(1, Math.min(MAX_GRID_DIM, intOr(rawItem.h, 1))),
    rotatable: typeof rawItem.rotatable === 'boolean' ? rawItem.rotatable : true,
    weightKg: Math.max(0, Math.min(MAX_WEIGHT_KG, Number(numOr(rawItem.weightKg, 0.1).toFixed(4)))),
    maxStack: Math.max(1, Math.min(MAX_STACK, intOr(rawItem.maxStack, 99))),
    buyPrice: Math.max(0, intOr(rawItem.buyPrice, intOr(rawItem.referenceValue, 0))),
    sellPrice: Math.max(0, intOr(rawItem.sellPrice, 0)),
    equipable: Boolean(rawItem.equipable),
    equipSlot: rawItem.equipSlot ? strOr(rawItem.equipSlot, '') || null : null,
    nativeGearId: rawItem.nativeGearId ? strOr(rawItem.nativeGearId, '') || null : null,
    consumable: Boolean(rawItem.consumable),
    effect: rawItem.effect && typeof rawItem.effect === 'object' && !Array.isArray(rawItem.effect) ? rawItem.effect : null,
    recipeMaterial: Boolean(rawItem.recipeMaterial),
    durabilityMax: typeof rawItem.durabilityMax === 'number' && Number.isFinite(rawItem.durabilityMax) && rawItem.durabilityMax > 0
      ? Math.trunc(rawItem.durabilityMax)
      : null,
    repairMaterial: rawItem.repairMaterial ? strOr(rawItem.repairMaterial, '') || null : null,
    aliases: Array.isArray(rawItem.aliases)
      ? Array.from(new Set(rawItem.aliases.filter((a) => typeof a === 'string').map((a) => a.trim()).filter(Boolean)))
      : [],
    nativePatterns: Array.isArray(rawItem.nativePatterns)
      ? Array.from(new Set(rawItem.nativePatterns.filter((a) => typeof a === 'string').map((a) => a.trim()).filter(Boolean)))
      : [],
    owner: strOr(rawItem.owner, 'viccs-items'),
    crystalAllowed: false,
  };
}

function stableEquals(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function stripMeta(item) {
  if (!item || typeof item !== 'object') return item;
  const { source, isBase, hasOverride, ...clean } = item;
  return { ...clean, crystalAllowed: false };
}

function summarizeItemForDiff(item) {
  if (!item) return null;
  return {
    id: item.id,
    label: item.label,
    category: item.category,
    stage: item.stage,
    tier: item.tier,
    quality: item.quality,
    rarity: item.rarity,
    buyPrice: item.buyPrice,
    sellPrice: item.sellPrice,
    maxStack: item.maxStack,
    weightKg: item.weightKg,
    crystalAllowed: false,
  };
}

export function createItemsEngine({ serverRoot, overridesDir } = {}) {
  const resolvedServerRoot = path.resolve(serverRoot);
  const resolvedOverridesDir = path.resolve(overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'));
  const seedPath = path.join(resolvedServerRoot, 'resources', 'viccs-items', 'config', 'catalog.default.json');
  const overlayPath = path.join(resolvedOverridesDir, ITEMS_OVERRIDE_FILENAME);
  const historyDir = path.join(resolvedOverridesDir, 'history', ITEMS_HISTORY_NAMESPACE);

  function loadSeedCatalog() {
    const map = new Map();
    if (!fs.existsSync(seedPath)) {
      return { map, available: false };
    }
    try {
      const parsed = readJsonSafe(seedPath);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          const norm = normalizeSeedItem(entry);
          if (norm) map.set(norm.id, norm);
        }
      } else if (parsed && typeof parsed === 'object') {
        const container = parsed.items;
        if (Array.isArray(container)) {
          for (const entry of container) {
            const norm = normalizeSeedItem(entry);
            if (norm) map.set(norm.id, norm);
          }
        } else if (container && typeof container === 'object') {
          for (const [key, entry] of Object.entries(container)) {
            const norm = normalizeSeedItem(entry, key);
            if (norm) map.set(norm.id, norm);
          }
        } else {
          for (const [key, entry] of Object.entries(parsed)) {
            if (key.startsWith('$') || key === 'version' || key === 'updatedAt') continue;
            const norm = normalizeSeedItem(entry, key);
            if (norm) map.set(norm.id, norm);
          }
        }
      }
      return { map, available: true };
    } catch {
      return { map, available: false };
    }
  }

  function loadOverlayDoc() {
    if (!fs.existsSync(overlayPath)) {
      return {
        $schema: ITEMS_OVERRIDE_SCHEMA,
        updatedAt: null,
        items: {},
      };
    }
    try {
      const parsed = readJsonSafe(overlayPath);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { $schema: ITEMS_OVERRIDE_SCHEMA, updatedAt: null, items: {} };
      }
      const items = {};
      if (parsed.items && typeof parsed.items === 'object' && !Array.isArray(parsed.items)) {
        for (const [key, val] of Object.entries(parsed.items)) {
          const norm = normalizeSeedItem(val, key);
          if (norm) items[norm.id] = norm;
        }
      }
      return {
        $schema: ITEMS_OVERRIDE_SCHEMA,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
        items,
      };
    } catch {
      return { $schema: ITEMS_OVERRIDE_SCHEMA, updatedAt: null, items: {} };
    }
  }

  function saveOverlayDoc(itemsMap) {
    const now = new Date().toISOString();
    const sorted = {};
    for (const id of Object.keys(itemsMap).sort()) {
      sorted[id] = stripMeta(itemsMap[id]);
    }
    const doc = {
      $schema: ITEMS_OVERRIDE_SCHEMA,
      updatedAt: now,
      crystalPolicy: 'FORBIDDEN',
      items: sorted,
    };
    atomicWriteJson(overlayPath, doc);
    return doc;
  }

  function appendHistory({ itemId, label, action, actor, reason = '', before = null, after = null, undoneHistoryId = null }) {
    const now = new Date();
    const id = `${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`;
    const entry = {
      id,
      timestamp: now.toISOString(),
      resource: ITEMS_HISTORY_NAMESPACE,
      path: itemId,
      label: label || itemId,
      action,
      actor: {
        discordId: actor?.discordId || 'unknown',
        username: actor?.username || actor?.discordId || 'staff',
        role: actor?.role || 'unknown',
      },
      reason: String(reason || '').trim(),
      before: before ? stripMeta(before) : null,
      after: after ? stripMeta(after) : null,
      diff: {
        valueChanged: !stableEquals(before ? stripMeta(before) : null, after ? stripMeta(after) : null),
        defaultSnapshotChanged: false,
        from: summarizeItemForDiff(before),
        to: summarizeItemForDiff(after),
      },
      ...(undoneHistoryId ? { undoneHistoryId } : {}),
    };
    atomicWriteJson(path.join(historyDir, `${id}.json`), entry);
    return entry;
  }

  function buildMergedCatalog() {
    const seed = loadSeedCatalog();
    const overlay = loadOverlayDoc();
    const merged = new Map();

    for (const [id, baseItem] of seed.map.entries()) {
      merged.set(id, {
        ...baseItem,
        crystalAllowed: false,
        source: 'base',
        isBase: true,
        hasOverride: false,
      });
    }

    for (const [id, ovItem] of Object.entries(overlay.items)) {
      const isBase = seed.map.has(id);
      merged.set(id, {
        ...ovItem,
        owner: isBase ? seed.map.get(id).owner : (ovItem.owner || 'viccs-items'),
        crystalAllowed: false,
        source: isBase ? 'override' : 'custom',
        isBase,
        hasOverride: true,
      });
    }

    return {
      seed,
      overlay,
      merged,
    };
  }

  function listItems(filters = {}) {
    const { seed, overlay, merged } = buildMergedCatalog();
    const allItems = Array.from(merged.values());

    const q = typeof filters.q === 'string' ? filters.q.trim().toLowerCase() : '';
    const categoryFilter = typeof filters.category === 'string' ? filters.category.trim() : '';
    const stageFilter = typeof filters.stage === 'string' ? filters.stage.trim().toLowerCase() : '';
    const tierFilter = filters.tier !== undefined && filters.tier !== '' && filters.tier !== null
      ? Number(filters.tier)
      : null;
    const rarityFilter = typeof filters.rarity === 'string' ? filters.rarity.trim().toLowerCase() : '';
    const ownerFilter = typeof filters.owner === 'string' ? filters.owner.trim() : '';

    const filtered = allItems.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (stageFilter && item.stage !== stageFilter) return false;
      if (tierFilter !== null && Number.isFinite(tierFilter) && item.tier !== tierFilter) return false;
      if (rarityFilter && item.rarity !== rarityFilter) return false;
      if (ownerFilter && item.owner !== ownerFilter) return false;
      if (q) {
        const hay = [
          item.id,
          item.label,
          item.description,
          item.category,
          ...(item.aliases || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const catCmp = a.category.localeCompare(b.category, 'pt-BR');
      if (catCmp !== 0) return catCmp;
      return a.label.localeCompare(b.label, 'pt-BR');
    });

    const catSet = new Set(DEFAULT_CATEGORIES);
    const ownerSet = new Set(['viccs-items']);
    for (const item of allItems) {
      if (item.category) catSet.add(item.category);
      if (item.owner) ownerSet.add(item.owner);
    }

    return {
      items: filtered,
      total: allItems.length,
      filteredTotal: filtered.length,
      categories: Array.from(catSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      owners: Array.from(ownerSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      seedCount: seed.map.size,
      overrideCount: Object.keys(overlay.items).length,
      seedAvailable: seed.available,
      updatedAt: overlay.updatedAt,
      overrideFile: ITEMS_OVERRIDE_FILENAME,
    };
  }

  function getItem(rawId) {
    const id = validateItemId(rawId);
    const { merged } = buildMergedCatalog();
    const item = merged.get(id);
    if (!item) {
      throw new EngineError(404, 'ITEM_NOT_FOUND', `Item "${id}" não encontrado no catálogo.`);
    }
    return item;
  }

  function createItem({ payload, reason = '', actor }) {
    const { merged, overlay } = buildMergedCatalog();
    const validated = validateItemPayload(payload, { isCreate: true });
    if (merged.has(validated.id)) {
      throw new EngineError(409, 'ITEM_EXISTS', `Já existe um item com ID "${validated.id}". Use PUT para editar.`);
    }

    overlay.items[validated.id] = validated;
    const savedDoc = saveOverlayDoc(overlay.items);
    const historyEntry = appendHistory({
      itemId: validated.id,
      label: validated.label,
      action: 'create',
      actor,
      reason: reason || `Item criado: ${validated.label}`,
      before: null,
      after: validated,
    });

    return {
      item: {
        ...validated,
        source: 'custom',
        isBase: false,
        hasOverride: true,
      },
      updatedAt: savedDoc.updatedAt,
      historyEntry,
    };
  }

  function updateItem({ id: rawId, payload, reason = '', actor }) {
    const id = validateItemId(rawId);
    const { seed, overlay, merged } = buildMergedCatalog();
    const current = merged.get(id);
    if (!current) {
      throw new EngineError(404, 'ITEM_NOT_FOUND', `Item "${id}" não encontrado para edição.`);
    }

    const beforeOverride = Object.prototype.hasOwnProperty.call(overlay.items, id)
      ? { ...overlay.items[id] }
      : null;

    const validated = validateItemPayload(payload, {
      idOverride: id,
      existing: stripMeta(current),
      isCreate: false,
    });

    if (seed.map.has(id)) {
      validated.owner = seed.map.get(id).owner || validated.owner;
    }

    if (stableEquals(stripMeta(current), validated)) {
      return {
        item: current,
        updatedAt: overlay.updatedAt,
        historyEntry: null,
        unchanged: true,
      };
    }

    overlay.items[id] = validated;
    const savedDoc = saveOverlayDoc(overlay.items);
    const isBase = seed.map.has(id);

    const historyEntry = appendHistory({
      itemId: id,
      label: validated.label,
      action: 'update',
      actor,
      reason: reason || `Item atualizado: ${validated.label}`,
      before: beforeOverride,
      after: validated,
    });

    return {
      item: {
        ...validated,
        source: isBase ? 'override' : 'custom',
        isBase,
        hasOverride: true,
      },
      updatedAt: savedDoc.updatedAt,
      historyEntry,
      unchanged: false,
    };
  }

  function deleteItem({ id: rawId, reason = '', actor }) {
    if (!actor || actor.role !== 'super_admin') {
      throw new EngineError(
        403,
        'DELETE_REQUIRES_SUPER_ADMIN',
        'Apenas super_admin pode remover itens ou reverter overrides.',
      );
    }

    const id = validateItemId(rawId);
    const { seed, overlay, merged } = buildMergedCatalog();
    const current = merged.get(id);
    if (!current) {
      throw new EngineError(404, 'ITEM_NOT_FOUND', `Item "${id}" não encontrado no catálogo.`);
    }

    const isBase = seed.map.has(id);
    const hasOverride = Object.prototype.hasOwnProperty.call(overlay.items, id);

    if (isBase && !hasOverride) {
      throw new EngineError(
        409,
        'CANNOT_DELETE_BASE_ITEM',
        `O item base "${id}" pertence ao catalog.default.json e não pode ser removido fisicamente.`,
      );
    }

    const beforeOverride = { ...overlay.items[id] };
    delete overlay.items[id];
    const savedDoc = saveOverlayDoc(overlay.items);

    const action = isBase ? 'revert_override' : 'delete';
    const historyEntry = appendHistory({
      itemId: id,
      label: beforeOverride.label || id,
      action,
      actor,
      reason: reason || (isBase ? `Override revertido ao padrão: ${id}` : `Item custom removido: ${id}`),
      before: beforeOverride,
      after: null,
    });

    return {
      deleted: true,
      mode: isBase ? 'override_reverted' : 'custom_deleted',
      id,
      item: isBase
        ? {
            ...seed.map.get(id),
            source: 'base',
            isBase: true,
            hasOverride: false,
          }
        : null,
      updatedAt: savedDoc.updatedAt,
      historyEntry,
    };
  }

  function listHistory(limit = MAX_HISTORY_DEFAULT) {
    if (!fs.existsSync(historyDir)) return [];
    const safeLimit = Math.max(1, Math.min(Number(limit) || MAX_HISTORY_DEFAULT, 500));
    const files = fs
      .readdirSync(historyDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, safeLimit);

    return files
      .map((f) => {
        try {
          return readJsonSafe(path.join(historyDir, f));
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  function undoHistory({ historyId, reason = '', actor }) {
    if (!historyId || typeof historyId !== 'string' || /[/\\]|\.\./.test(historyId)) {
      throw new EngineError(400, 'INVALID_HISTORY_ID', 'Identificador de histórico inválido.');
    }

    const targetPath = path.join(historyDir, `${historyId}.json`);
    if (!fs.existsSync(targetPath)) {
      throw new EngineError(404, 'HISTORY_NOT_FOUND', `Entrada de histórico "${historyId}" não encontrada.`);
    }

    const targetEntry = readJsonSafe(targetPath);
    const itemId = validateItemId(targetEntry.path);
    const { seed, overlay } = buildMergedCatalog();
    const currentOverride = Object.prototype.hasOwnProperty.call(overlay.items, itemId)
      ? { ...overlay.items[itemId] }
      : null;

    let restoredOverride = null;
    if (targetEntry.before && typeof targetEntry.before === 'object') {
      restoredOverride = validateItemPayload(targetEntry.before, {
        idOverride: itemId,
        isCreate: !seed.map.has(itemId),
      });
      if (seed.map.has(itemId)) {
        restoredOverride.owner = seed.map.get(itemId).owner || restoredOverride.owner;
      }
      restoredOverride.crystalAllowed = false;
      overlay.items[itemId] = restoredOverride;
    } else {
      delete overlay.items[itemId];
    }

    const savedDoc = saveOverlayDoc(overlay.items);
    const undoEntry = appendHistory({
      itemId,
      label: targetEntry.label || itemId,
      action: 'undo',
      actor,
      reason: reason || `Desfeito snapshot ${historyId}`,
      before: currentOverride,
      after: restoredOverride,
      undoneHistoryId: historyId,
    });

    const isBase = seed.map.has(itemId);
    let currentItem = null;
    if (restoredOverride) {
      currentItem = {
        ...restoredOverride,
        source: isBase ? 'override' : 'custom',
        isBase,
        hasOverride: true,
      };
    } else if (isBase) {
      currentItem = {
        ...seed.map.get(itemId),
        source: 'base',
        isBase: true,
        hasOverride: false,
      };
    }

    return {
      item: currentItem,
      updatedAt: savedDoc.updatedAt,
      historyEntry: undoEntry,
      catalog: listItems(),
    };
  }

  return {
    serverRoot: resolvedServerRoot,
    overridesDir: resolvedOverridesDir,
    seedPath,
    overlayPath,
    historyDir,
    listItems,
    getItem,
    createItem,
    updateItem,
    deleteItem,
    listHistory,
    undoHistory,
  };
}
