import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const QUEUE_OVERRIDE_FILENAME = 'viccs-loading-queue.json';
export const QUEUE_HISTORY_FILENAME = 'queue-history.json';
export const QUEUE_HOT_RELOAD_SECONDS = 5;
export const QUEUE_HISTORY_MAX_ITEMS = 50;

export const QUEUE_LIMITS = Object.freeze({
  minLoadScreenMs: Object.freeze({ min: 0, max: 30_000 }),
  entryIntervalMs: Object.freeze({ min: 200, max: 15_000 }),
  maxWaitMs: Object.freeze({ min: 5_000, max: 180_000 }),
  rolePriority: Object.freeze({ min: 0, max: 1_000 }),
  roleNameMaxLen: 40,
  roleIdMaxLen: 32,
  playerKeyMaxLen: 80,
  labelMaxLen: 80,
});

export const DEFAULT_QUEUE_ROLES = Object.freeze([
  Object.freeze({ id: 'founder', name: 'Fundador', priority: 100, color: '#F5D276', enabled: true }),
  Object.freeze({ id: 'staff', name: 'Staff', priority: 80, color: '#D89B35', enabled: true }),
  Object.freeze({ id: 'vip', name: 'VIP', priority: 50, color: '#7C3AED', enabled: true }),
  Object.freeze({ id: 'default', name: 'Padrão', priority: 0, color: '#8C7F73', enabled: true }),
]);

export const DEFAULT_QUEUE_CONFIG = Object.freeze({
  enabled: true,
  minLoadScreenMs: 8000,
  entryIntervalMs: 1500,
  maxWaitMs: 45000,
  roles: DEFAULT_QUEUE_ROLES,
  assignments: Object.freeze([]),
});

const ROLE_SLUG_RE = /^[a-z0-9_-]{1,32}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const HTML_ANGLE_RE = /[<>]/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function makeTimestampSlug(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function cloneDefaultRoles() {
  return DEFAULT_QUEUE_ROLES.map((r) => ({ ...r }));
}

function cloneDefaultConfig() {
  return {
    enabled: DEFAULT_QUEUE_CONFIG.enabled,
    minLoadScreenMs: DEFAULT_QUEUE_CONFIG.minLoadScreenMs,
    entryIntervalMs: DEFAULT_QUEUE_CONFIG.entryIntervalMs,
    maxWaitMs: DEFAULT_QUEUE_CONFIG.maxWaitMs,
    roles: cloneDefaultRoles(),
    assignments: [],
  };
}

function assertSafeObject(obj, label = 'payload') {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', `Corpo de ${label} inválido.`);
  }
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (UNSAFE_KEYS.has(key)) {
      throw new EngineError(400, 'UNSAFE_KEY', `Chave proibida: "${key}".`);
    }
  }
}

function hasUnsafeText(str) {
  return HTML_ANGLE_RE.test(str) || CONTROL_CHAR_RE.test(str);
}

function sanitizeActor(actor) {
  const discordId =
    typeof actor?.discordId === 'string' && actor.discordId.trim()
      ? actor.discordId.trim()
      : 'unknown';
  const username =
    typeof actor?.username === 'string' && actor.username.trim()
      ? actor.username.trim()
      : discordId;
  const role =
    typeof actor?.role === 'string' && actor.role.trim()
      ? actor.role.trim()
      : 'unknown';
  return { discordId, username, role };
}

function actorLabel(actor) {
  const safe = sanitizeActor(actor);
  return safe.username || safe.discordId || 'staff';
}

function validateIntRange(value, fieldName, { min, max }) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new EngineError(
      400,
      'INVALID_INTEGER',
      `Campo "${fieldName}" deve ser um número inteiro entre ${min} e ${max}.`,
      { min, max },
    );
  }
  if (value < min || value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" fora do intervalo permitido (${min}..${max}).`,
      { min, max, value },
    );
  }
  return value;
}

function validateBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    throw new EngineError(
      400,
      'INVALID_TYPE',
      `Campo "${fieldName}" deve ser booleano (true/false).`,
    );
  }
  return value;
}

export function validateRoleId(rawId) {
  if (typeof rawId !== 'string') {
    throw new EngineError(400, 'INVALID_ROLE_ID', 'ID do cargo deve ser texto.');
  }
  const clean = rawId.trim().toLowerCase();
  if (!clean || !ROLE_SLUG_RE.test(clean) || UNSAFE_KEYS.has(clean)) {
    throw new EngineError(
      400,
      'INVALID_ROLE_ID',
      'ID do cargo inválido. Use apenas letras minúsculas, números, "-" ou "_" (1 a 32 caracteres).',
    );
  }
  return clean;
}

export function validateRoleName(rawName) {
  if (typeof rawName !== 'string') {
    throw new EngineError(400, 'INVALID_ROLE_NAME', 'Nome do cargo deve ser texto.');
  }
  const clean = rawName.trim();
  if (!clean || clean.length > QUEUE_LIMITS.roleNameMaxLen) {
    throw new EngineError(
      400,
      'INVALID_ROLE_NAME',
      `Nome do cargo deve ter entre 1 e ${QUEUE_LIMITS.roleNameMaxLen} caracteres.`,
    );
  }
  if (hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'INVALID_ROLE_NAME',
      'Nome do cargo contém caracteres HTML ou de controle não permitidos.',
    );
  }
  return clean;
}

export function validateRoleColor(rawColor) {
  if (typeof rawColor !== 'string') {
    throw new EngineError(400, 'INVALID_ROLE_COLOR', 'Cor do cargo deve estar no formato #RRGGBB.');
  }
  const clean = rawColor.trim();
  if (!HEX_COLOR_RE.test(clean)) {
    throw new EngineError(
      400,
      'INVALID_ROLE_COLOR',
      'Cor do cargo inválida. Use o formato hexadecimal #RRGGBB.',
    );
  }
  return clean.toUpperCase();
}

export function validatePlayerKey(rawKey) {
  if (typeof rawKey !== 'string') {
    throw new EngineError(400, 'INVALID_PLAYER_KEY', 'Chave do jogador deve ser texto.');
  }
  const clean = rawKey.trim();
  if (!clean || clean.length > QUEUE_LIMITS.playerKeyMaxLen) {
    throw new EngineError(
      400,
      'INVALID_PLAYER_KEY',
      `Chave do jogador deve ter entre 1 e ${QUEUE_LIMITS.playerKeyMaxLen} caracteres.`,
    );
  }
  if (hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'INVALID_PLAYER_KEY',
      'Chave do jogador contém caracteres HTML ou de controle não permitidos.',
    );
  }
  return clean;
}

export function validateAssignmentLabel(rawLabel) {
  if (rawLabel === undefined || rawLabel === null) return '';
  if (typeof rawLabel !== 'string') {
    throw new EngineError(400, 'INVALID_LABEL', 'Rótulo do jogador deve ser texto.');
  }
  const clean = rawLabel.trim();
  if (clean.length > QUEUE_LIMITS.labelMaxLen) {
    throw new EngineError(
      400,
      'INVALID_LABEL',
      `Rótulo do jogador excede ${QUEUE_LIMITS.labelMaxLen} caracteres.`,
    );
  }
  if (hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'INVALID_LABEL',
      'Rótulo do jogador contém caracteres HTML ou de controle não permitidos.',
    );
  }
  return clean;
}

function sortRolesDesc(roles) {
  return [...roles].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return String(a.id).localeCompare(String(b.id));
  });
}

function sortAssignments(assignments, rolePriorityMap) {
  return [...assignments].sort((a, b) => {
    const pa = rolePriorityMap.get(a.roleId) ?? -1;
    const pb = rolePriorityMap.get(b.roleId) ?? -1;
    if (pb !== pa) return pb - pa;
    return String(a.playerKey).localeCompare(String(b.playerKey), 'pt-BR', { sensitivity: 'base' });
  });
}

function normalizeRoleRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
  if (!id || !ROLE_SLUG_RE.test(id) || UNSAFE_KEYS.has(id)) return null;
  const name =
    typeof raw.name === 'string' && raw.name.trim() && !hasUnsafeText(raw.name.trim())
      ? raw.name.trim().slice(0, QUEUE_LIMITS.roleNameMaxLen)
      : id;
  const priorityNum = Number(raw.priority);
  const priority =
    Number.isInteger(priorityNum) &&
    priorityNum >= QUEUE_LIMITS.rolePriority.min &&
    priorityNum <= QUEUE_LIMITS.rolePriority.max
      ? priorityNum
      : 0;
  const color =
    typeof raw.color === 'string' && HEX_COLOR_RE.test(raw.color.trim())
      ? raw.color.trim().toUpperCase()
      : '#8C7F73';
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;
  return { id, name, priority, color, enabled };
}

function normalizeAssignmentRecord(raw, validRoleIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const playerKey = typeof raw.playerKey === 'string' ? raw.playerKey.trim() : '';
  if (!playerKey || playerKey.length > QUEUE_LIMITS.playerKeyMaxLen || hasUnsafeText(playerKey)) {
    return null;
  }
  const roleIdRaw = typeof raw.roleId === 'string' ? raw.roleId.trim().toLowerCase() : 'default';
  const roleId = validRoleIds.has(roleIdRaw) ? roleIdRaw : 'default';
  const label =
    typeof raw.label === 'string' && !hasUnsafeText(raw.label.trim())
      ? raw.label.trim().slice(0, QUEUE_LIMITS.labelMaxLen)
      : '';
  const assignedAt =
    typeof raw.assignedAt === 'string' && raw.assignedAt.trim()
      ? raw.assignedAt.trim()
      : new Date(0).toISOString();
  const assignedBy =
    typeof raw.assignedBy === 'string' && raw.assignedBy.trim()
      ? raw.assignedBy.trim().slice(0, 80)
      : 'sistema';
  return { playerKey, label, roleId, assignedAt, assignedBy };
}

function normalizeDoc(rawDoc) {
  const defaults = cloneDefaultConfig();
  if (!rawDoc || typeof rawDoc !== 'object' || Array.isArray(rawDoc)) {
    return defaults;
  }

  const enabled = typeof rawDoc.enabled === 'boolean' ? rawDoc.enabled : defaults.enabled;
  const minLoadScreenMs =
    Number.isInteger(rawDoc.minLoadScreenMs) &&
    rawDoc.minLoadScreenMs >= QUEUE_LIMITS.minLoadScreenMs.min &&
    rawDoc.minLoadScreenMs <= QUEUE_LIMITS.minLoadScreenMs.max
      ? rawDoc.minLoadScreenMs
      : defaults.minLoadScreenMs;
  const entryIntervalMs =
    Number.isInteger(rawDoc.entryIntervalMs) &&
    rawDoc.entryIntervalMs >= QUEUE_LIMITS.entryIntervalMs.min &&
    rawDoc.entryIntervalMs <= QUEUE_LIMITS.entryIntervalMs.max
      ? rawDoc.entryIntervalMs
      : defaults.entryIntervalMs;
  const maxWaitMs =
    Number.isInteger(rawDoc.maxWaitMs) &&
    rawDoc.maxWaitMs >= QUEUE_LIMITS.maxWaitMs.min &&
    rawDoc.maxWaitMs <= QUEUE_LIMITS.maxWaitMs.max
      ? rawDoc.maxWaitMs
      : defaults.maxWaitMs;

  const seenRoleIds = new Set();
  const roles = [];
  if (Array.isArray(rawDoc.roles) && rawDoc.roles.length > 0) {
    for (const r of rawDoc.roles) {
      const normalized = normalizeRoleRecord(r);
      if (normalized && !seenRoleIds.has(normalized.id)) {
        seenRoleIds.add(normalized.id);
        roles.push(normalized);
      }
    }
  }
  if (roles.length === 0) {
    for (const r of cloneDefaultRoles()) {
      seenRoleIds.add(r.id);
      roles.push(r);
    }
  } else if (!seenRoleIds.has('default')) {
    seenRoleIds.add('default');
    roles.push({ id: 'default', name: 'Padrão', priority: 0, color: '#8C7F73', enabled: true });
  }

  const sortedRoles = sortRolesDesc(roles);
  const rolePriorityMap = new Map(sortedRoles.map((r) => [r.id, r.priority]));

  const seenPlayerKeys = new Set();
  const assignments = [];
  if (Array.isArray(rawDoc.assignments)) {
    for (const a of rawDoc.assignments) {
      const normalized = normalizeAssignmentRecord(a, seenRoleIds);
      if (!normalized) continue;
      const keyLower = normalized.playerKey.toLowerCase();
      if (seenPlayerKeys.has(keyLower)) continue;
      seenPlayerKeys.add(keyLower);
      assignments.push(normalized);
    }
  }

  return {
    enabled,
    minLoadScreenMs,
    entryIntervalMs,
    maxWaitMs,
    roles: sortedRoles,
    assignments: sortAssignments(assignments, rolePriorityMap),
  };
}

function readJsonOptional(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createQueueEngine({ overridesDir } = {}) {
  if (!overridesDir || typeof overridesDir !== 'string') {
    throw new Error('createQueueEngine requer overridesDir.');
  }
  const resolvedOverridesDir = path.resolve(overridesDir);
  const configPath = path.join(resolvedOverridesDir, QUEUE_OVERRIDE_FILENAME);
  const historyPath = path.join(resolvedOverridesDir, '.history', QUEUE_HISTORY_FILENAME);

  function loadRawDoc() {
    if (!fs.existsSync(configPath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      throw new EngineError(
        500,
        'QUEUE_CONFIG_CORRUPT',
        `Arquivo ${QUEUE_OVERRIDE_FILENAME} contém JSON inválido.`,
      );
    }
  }

  function loadHistoryItems() {
    const raw = readJsonOptional(historyPath);
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && Array.isArray(raw.items)) return raw.items;
    return [];
  }

  function saveHistoryItems(items) {
    const trimmed = items.slice(0, QUEUE_HISTORY_MAX_ITEMS);
    atomicWriteJson(historyPath, trimmed);
    return trimmed;
  }

  function persistDoc(nextConfig, actor, { action, summary, before, undoneHistoryId = null }) {
    const now = new Date();
    const updatedAt = now.toISOString();
    const safeActor = sanitizeActor(actor);

    const rolePriorityMap = new Map(nextConfig.roles.map((r) => [r.id, r.priority]));
    const normalizedAfter = {
      enabled: nextConfig.enabled,
      minLoadScreenMs: nextConfig.minLoadScreenMs,
      entryIntervalMs: nextConfig.entryIntervalMs,
      maxWaitMs: nextConfig.maxWaitMs,
      roles: sortRolesDesc(nextConfig.roles),
      assignments: sortAssignments(nextConfig.assignments, rolePriorityMap),
    };

    const payload = {
      $schema: 'viccs-config',
      $resource: 'viccs-loading-queue',
      ...normalizedAfter,
      updatedAt,
      updatedBy: safeActor.username,
    };

    atomicWriteJson(configPath, payload);

    const historyEntry = {
      id: `qh_${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: updatedAt,
      action,
      summary,
      actor: safeActor,
      before: cloneJson(before),
      after: cloneJson(normalizedAfter),
      ...(undoneHistoryId ? { undoneHistoryId } : {}),
    };

    const items = loadHistoryItems();
    items.unshift(historyEntry);
    saveHistoryItems(items);

    return {
      config: normalizedAfter,
      updatedAt,
      historyEntry,
    };
  }

  function buildResponse(configDoc, overrideExists, updatedAt) {
    const history = loadHistoryItems();
    return {
      config: cloneJson(configDoc),
      defaults: cloneDefaultConfig(),
      overrideExists,
      overrideFile: QUEUE_OVERRIDE_FILENAME,
      hotReloadSeconds: QUEUE_HOT_RELOAD_SECONDS,
      updatedAt: updatedAt || null,
      limits: QUEUE_LIMITS,
      history,
    };
  }

  function getConfig() {
    const raw = loadRawDoc();
    const normalized = normalizeDoc(raw);
    const updatedAt = typeof raw?.updatedAt === 'string' ? raw.updatedAt : null;
    return buildResponse(normalized, Boolean(raw), updatedAt);
  }

  function updateConfig(patch, actor) {
    assertSafeObject(patch, 'configuração da fila');
    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    const next = cloneJson(before);

    if (patch.enabled !== undefined) {
      next.enabled = validateBoolean(patch.enabled, 'enabled');
    }
    if (patch.minLoadScreenMs !== undefined) {
      next.minLoadScreenMs = validateIntRange(
        patch.minLoadScreenMs,
        'minLoadScreenMs',
        QUEUE_LIMITS.minLoadScreenMs,
      );
    }
    if (patch.entryIntervalMs !== undefined) {
      next.entryIntervalMs = validateIntRange(
        patch.entryIntervalMs,
        'entryIntervalMs',
        QUEUE_LIMITS.entryIntervalMs,
      );
    }
    if (patch.maxWaitMs !== undefined) {
      next.maxWaitMs = validateIntRange(
        patch.maxWaitMs,
        'maxWaitMs',
        QUEUE_LIMITS.maxWaitMs,
      );
    }

    const summary = `Configuração atualizada (ativa=${next.enabled ? 'sim' : 'não'}, min=${next.minLoadScreenMs}ms, ritmo=${next.entryIntervalMs}ms, max=${next.maxWaitMs}ms)`;
    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'config.update',
      summary,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      historyEntry,
    };
  }

  function createRole(payload, actor) {
    assertSafeObject(payload, 'cargo');
    const id = validateRoleId(payload.id);
    const name = validateRoleName(payload.name);
    const priority = validateIntRange(payload.priority, 'priority', QUEUE_LIMITS.rolePriority);
    const color = validateRoleColor(payload.color);
    const enabled = payload.enabled === undefined ? true : validateBoolean(payload.enabled, 'enabled');

    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    if (before.roles.some((r) => r.id === id)) {
      throw new EngineError(409, 'ROLE_ALREADY_EXISTS', `Já existe um cargo com ID "${id}".`);
    }

    const role = { id, name, priority, color, enabled };
    const next = cloneJson(before);
    next.roles.push(role);

    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'role.create',
      summary: `Cargo criado: ${name} (${id}, prioridade ${priority})`,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      role,
      historyEntry,
    };
  }

  function updateRole(rawId, payload, actor) {
    assertSafeObject(payload, 'cargo');
    const id = validateRoleId(rawId);
    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    const idx = before.roles.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new EngineError(404, 'ROLE_NOT_FOUND', `Cargo "${id}" não encontrado.`);
    }

    const current = before.roles[idx];
    const updatedRole = {
      id: current.id,
      name: payload.name !== undefined ? validateRoleName(payload.name) : current.name,
      priority:
        payload.priority !== undefined
          ? validateIntRange(payload.priority, 'priority', QUEUE_LIMITS.rolePriority)
          : current.priority,
      color: payload.color !== undefined ? validateRoleColor(payload.color) : current.color,
      enabled: payload.enabled !== undefined ? validateBoolean(payload.enabled, 'enabled') : current.enabled,
    };

    const next = cloneJson(before);
    next.roles[idx] = updatedRole;

    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'role.update',
      summary: `Cargo atualizado: ${updatedRole.name} (${id}, prioridade ${updatedRole.priority})`,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      role: updatedRole,
      historyEntry,
    };
  }

  function deleteRole(rawId, actor) {
    const id = validateRoleId(rawId);
    if (id === 'default') {
      throw new EngineError(
        400,
        'CANNOT_DELETE_DEFAULT_ROLE',
        'O cargo "default" não pode ser excluído.',
      );
    }

    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    const idx = before.roles.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new EngineError(404, 'ROLE_NOT_FOUND', `Cargo "${id}" não encontrado.`);
    }

    const removed = before.roles[idx];
    const next = cloneJson(before);
    next.roles.splice(idx, 1);

    // Reassign any player assignments referencing the deleted role back to "default"
    let reassignedCount = 0;
    next.assignments = next.assignments.map((a) => {
      if (a.roleId === id) {
        reassignedCount += 1;
        return { ...a, roleId: 'default' };
      }
      return a;
    });

    const summary =
      reassignedCount > 0
        ? `Cargo excluído: ${removed.name} (${id}) · ${reassignedCount} atribuição(ões) movida(s) para default`
        : `Cargo excluído: ${removed.name} (${id})`;

    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'role.delete',
      summary,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      deletedRole: removed,
      reassignedCount,
      historyEntry,
    };
  }

  function upsertAssignment(payload, actor) {
    assertSafeObject(payload, 'atribuição de jogador');
    const playerKey = validatePlayerKey(payload.playerKey);
    const roleId = validateRoleId(payload.roleId);
    const label = validateAssignmentLabel(payload.label);

    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    const role = before.roles.find((r) => r.id === roleId);
    if (!role) {
      throw new EngineError(400, 'ROLE_NOT_FOUND', `Cargo "${roleId}" não existe.`);
    }

    const nowIso = new Date().toISOString();
    const entry = {
      playerKey,
      label,
      roleId,
      assignedAt: nowIso,
      assignedBy: actorLabel(actor),
    };

    const next = cloneJson(before);
    const keyLower = playerKey.toLowerCase();
    const existingIdx = next.assignments.findIndex((a) => a.playerKey.toLowerCase() === keyLower);
    const updatedExisting = existingIdx !== -1;

    if (updatedExisting) {
      next.assignments[existingIdx] = entry;
    } else {
      next.assignments.push(entry);
    }

    const summary = updatedExisting
      ? `Atribuição atualizada: ${playerKey}${label ? ` (${label})` : ''} → ${role.name}`
      : `Atribuição criada: ${playerKey}${label ? ` (${label})` : ''} → ${role.name}`;

    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'assignment.upsert',
      summary,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      assignment: entry,
      updatedExisting,
      historyEntry,
    };
  }

  function deleteAssignment(rawPlayerKey, actor) {
    const playerKey = validatePlayerKey(rawPlayerKey);
    const raw = loadRawDoc();
    const before = normalizeDoc(raw);
    const keyLower = playerKey.toLowerCase();
    const idx = before.assignments.findIndex((a) => a.playerKey.toLowerCase() === keyLower);
    if (idx === -1) {
      throw new EngineError(
        404,
        'ASSIGNMENT_NOT_FOUND',
        `Atribuição para "${playerKey}" não encontrada.`,
      );
    }

    const removed = before.assignments[idx];
    const next = cloneJson(before);
    next.assignments.splice(idx, 1);

    const { config, updatedAt, historyEntry } = persistDoc(next, actor, {
      action: 'assignment.delete',
      summary: `Atribuição removida: ${removed.playerKey}${removed.label ? ` (${removed.label})` : ''}`,
      before,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      deletedAssignment: removed,
      historyEntry,
    };
  }

  function listHistory(limit = QUEUE_HISTORY_MAX_ITEMS) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || QUEUE_HISTORY_MAX_ITEMS, QUEUE_HISTORY_MAX_ITEMS));
    return loadHistoryItems().slice(0, safeLimit);
  }

  function undoHistory(historyId, actor) {
    if (typeof historyId !== 'string' || !HISTORY_ID_RE.test(historyId) || historyId.includes('..')) {
      throw new EngineError(400, 'INVALID_HISTORY_ID', 'ID de histórico inválido.');
    }

    const items = loadHistoryItems();
    const target = items.find((item) => item && item.id === historyId);
    if (!target) {
      throw new EngineError(404, 'HISTORY_NOT_FOUND', `Entrada de histórico "${historyId}" não encontrada.`);
    }

    const raw = loadRawDoc();
    const current = normalizeDoc(raw);
    const restored = normalizeDoc(target.before);

    const { config, updatedAt, historyEntry } = persistDoc(restored, actor, {
      action: 'undo',
      summary: `Desfeito: ${target.summary || historyId}`,
      before: current,
      undoneHistoryId: historyId,
    });
    return {
      ...buildResponse(config, true, updatedAt),
      undoneEntry: target,
      historyEntry,
    };
  }

  return {
    overridesDir: resolvedOverridesDir,
    configPath,
    historyPath,
    getConfig,
    updateConfig,
    createRole,
    updateRole,
    deleteRole,
    upsertAssignment,
    deleteAssignment,
    listHistory,
    undoHistory,
  };
}
