export const STAFF_ROLES = Object.freeze(['mod', 'admin', 'super_admin']);
export const WRITE_ROLES = Object.freeze(['admin', 'super_admin']);

const ROLE_SET = new Set(STAFF_ROLES);
const WRITE_ROLE_SET = new Set(WRITE_ROLES);

export class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function extractDiscordIdentity(user) {
  if (!user || typeof user !== 'object') return { discordId: null, username: null, avatarUrl: null };
  const identities = Array.isArray(user.identities) ? user.identities : [];
  const discordIdentity = identities.find((i) => i && i.provider === 'discord');
  const meta = user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};

  const discordId =
    discordIdentity?.identity_data?.provider_id ||
    discordIdentity?.id ||
    meta.provider_id ||
    meta.sub ||
    null;

  const username =
    discordIdentity?.identity_data?.full_name ||
    discordIdentity?.identity_data?.custom_claims?.global_name ||
    discordIdentity?.identity_data?.preferred_username ||
    meta.full_name ||
    meta.name ||
    meta.preferred_username ||
    discordId;

  const avatarUrl =
    discordIdentity?.identity_data?.avatar_url ||
    meta.avatar_url ||
    meta.picture ||
    null;

  return {
    discordId: discordId ? String(discordId) : null,
    username: username ? String(username) : null,
    avatarUrl: avatarUrl ? String(avatarUrl) : null,
  };
}

export function hasWriteAccess(role) {
  return WRITE_ROLE_SET.has(role);
}

export function isSuperAdmin(role) {
  return role === 'super_admin';
}

export function createAuthenticator({
  supabaseUrl = process.env.VICCS_SUPABASE_URL || '',
  serviceKey = process.env.VICCS_SUPABASE_SERVICE_KEY || '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const cleanBaseUrl = String(supabaseUrl || '').replace(/\/+$/, '');
  const cleanServiceKey = String(serviceKey || '').trim();

  async function authenticate(req) {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AuthError(401, 'MISSING_TOKEN', 'Autenticação obrigatória: envie Authorization: Bearer <jwt>.');
    }

    if (!cleanBaseUrl || !cleanServiceKey) {
      throw new AuthError(
        503,
        'AUTH_NOT_CONFIGURED',
        'Servidor sem VICCS_SUPABASE_URL / VICCS_SUPABASE_SERVICE_KEY configurados.',
      );
    }

    let userRes;
    try {
      userRes = await fetchImpl(`${cleanBaseUrl}/auth/v1/user`, {
        method: 'GET',
        headers: {
          apikey: cleanServiceKey,
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      throw new AuthError(502, 'AUTH_UPSTREAM_ERROR', 'Falha ao validar sessão no serviço de autenticação.');
    }

    if (!userRes.ok) {
      throw new AuthError(401, 'INVALID_TOKEN', 'Sessão inválida ou expirada.');
    }

    const user = await userRes.json();
    const { discordId, username, avatarUrl } = extractDiscordIdentity(user);
    if (!discordId) {
      throw new AuthError(403, 'MISSING_DISCORD_ID', 'Conta autenticada sem identidade Discord vinculada.');
    }

    let roleRes;
    try {
      const qs = new URLSearchParams({
        discord_id: `eq.${discordId}`,
        select: 'role,discord_id',
        limit: '1',
      });
      roleRes = await fetchImpl(`${cleanBaseUrl}/rest/v1/user_roles?${qs.toString()}`, {
        method: 'GET',
        headers: {
          apikey: cleanServiceKey,
          Authorization: `Bearer ${cleanServiceKey}`,
          Accept: 'application/json',
        },
      });
    } catch {
      throw new AuthError(502, 'RBAC_UPSTREAM_ERROR', 'Falha ao consultar permissões no servidor.');
    }

    if (!roleRes.ok) {
      throw new AuthError(502, 'RBAC_QUERY_FAILED', 'Não foi possível verificar o cargo da conta.');
    }

    const rows = await roleRes.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    const role = row?.role ? String(row.role) : null;

    if (!role || !ROLE_SET.has(role)) {
      throw new AuthError(403, 'FORBIDDEN_ROLE', 'Sua conta não possui acesso à equipe administrativa.');
    }

    return {
      userId: user.id ? String(user.id) : null,
      discordId,
      username: username || discordId,
      avatarUrl,
      role,
      canWrite: hasWriteAccess(role),
      canEditCritical: isSuperAdmin(role),
    };
  }

  function requireWrite(actor) {
    if (!actor || !hasWriteAccess(actor.role)) {
      throw new AuthError(403, 'READ_ONLY_ROLE', 'Seu cargo (mod) permite apenas leitura e histórico.');
    }
  }

  return { authenticate, requireWrite, isConfigured: Boolean(cleanBaseUrl && cleanServiceKey) };
}
