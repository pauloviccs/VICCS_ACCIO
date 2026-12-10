import { createClient } from '@supabase/supabase-js';
import { CharacterApplication, DiscordUser, JoinTicketResult, UserRole } from '../types/launcher';

// Mesma instancia Supabase oficial ACCIO_Rp usada pelo website/
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://siwjyavftankitbdagzo.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpd2p5YXZmdGFua2l0YmRhZ3pvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUyNzU3NjcsImV4cCI6MjExMDg1MTc2N30.wnRe2Pk2f0PQbY4JT-iKjN27_xKot88QO3WY-YkphtU';

export const PORTAL_URL = import.meta.env.VITE_PORTAL_URL || 'https://acciorp.com.br';
export const DISCORD_INVITE_URL = import.meta.env.VITE_DISCORD_INVITE_URL || 'https://discord.gg/bpp4ZhjBT';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

export function extractDiscordUser(sessionUser: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): DiscordUser {
  const meta = sessionUser.user_metadata || {};
  const customClaims = (meta.custom_claims as Record<string, unknown> | undefined) || {};
  return {
    id: String(meta.provider_id || meta.sub || sessionUser.id),
    username: String(meta.full_name || meta.name || sessionUser.email?.split('@')[0] || 'Bruxo'),
    global_name: (customClaims.global_name as string | undefined) || (meta.full_name as string | undefined),
    avatar: (meta.avatar_url as string | undefined) || (meta.picture as string | undefined) || null,
    email: sessionUser.email,
  };
}

export async function buildDiscordOAuthUrl(redirectTo: string): Promise<string> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'discord',
    options: {
      redirectTo,
      scopes: 'identify email',
      skipBrowserRedirect: true,
    },
  });
  if (error || !data?.url) {
    throw error || new Error('Nao foi possivel gerar a URL de autenticacao Discord.');
  }
  return data.url;
}

export async function completeOAuthCallback(payload: {
  code?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  error?: string | null;
  errorDescription?: string | null;
}) {
  if (payload.error || payload.errorDescription) {
    throw new Error(decodeURIComponent(payload.errorDescription || payload.error || 'Autenticacao cancelada.'));
  }
  if (payload.code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(payload.code);
    if (error) throw error;
    return data.session;
  }
  if (payload.accessToken && payload.refreshToken) {
    const { data, error } = await supabase.auth.setSession({
      access_token: payload.accessToken,
      refresh_token: payload.refreshToken,
    });
    if (error) throw error;
    return data.session;
  }
  throw new Error('Retorno OAuth sem codigo nem token de sessao.');
}

export async function getUserApplications(discordId: string): Promise<CharacterApplication[]> {
  const { data, error } = await supabase
    .from('character_applications')
    .select(
      'id,registration_number,created_at,discord_id,discord_username,first_name,last_name,blood_status,dormitory,preferred_house,sorted_house,secondary_house,is_hatstall,wand_wood,wand_core,wand_length,wand_flexibility,wand_handle,patronus,status,reviewer_notes,game_character_id,last_game_character_id,deleted_at,deleted_by,deleted_reason'
    )
    .eq('discord_id', discordId)
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('[launcher] Erro ao consultar fichas:', error.message);
    return [];
  }
  return (data || []) as CharacterApplication[];
}

export function subscribeToUserApplications(
  discordId: string,
  onChange: () => void
): () => void {
  const channel = supabase
    .channel(`launcher_apps_${discordId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'character_applications',
        filter: `discord_id=eq.${discordId}`,
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchUserRole(discordId: string, discordUsername: string, avatar: string | null): Promise<UserRole> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('discord_id', discordId)
    .maybeSingle();

  if (!error && data?.role) {
    return data.role as UserRole;
  }

  const { data: inserted } = await supabase
    .from('user_roles')
    .upsert(
      {
        discord_id: discordId,
        discord_username: discordUsername,
        discord_avatar: avatar,
        role: 'user',
        assigned_by: 'Launcher',
      },
      { onConflict: 'discord_id', ignoreDuplicates: true }
    )
    .select('role')
    .maybeSingle();

  return (inserted?.role as UserRole) || 'user';
}

export async function issueServerJoinTicket(applicationId?: string | null): Promise<JoinTicketResult> {
  const { data, error } = await supabase.rpc('issue_server_join_ticket', {
    p_application_id: applicationId || null,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Falha ao gerar ticket seguro de embarque no servidor.');
  }
  return data as JoinTicketResult;
}

