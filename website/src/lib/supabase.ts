import { createClient } from '@supabase/supabase-js';
import { CharacterApplication, DiscordUser, UserRole, UserRoleRecord } from '../types';
import {
  normalizeWebhookStatus,
  sendApplicationStatusToDiscord,
  WebhookApplicationStatus,
} from './discordWebhook';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://siwjyavftankitbdagzo.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpd2p5YXZmdGFua2l0YmRhZ3pvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUyNzU3NjcsImV4cCI6MjExMDg1MTc2N30.wnRe2Pk2f0PQbY4JT-iKjN27_xKot88QO3WY-YkphtU';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function signInWithDiscord() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'discord',
    options: {
      redirectTo: `${window.location.origin}/`,
      scopes: 'identify email'
    }
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function isApplicationActive(
  app?: Pick<CharacterApplication, 'status' | 'deleted_at'> | null
): boolean {
  return Boolean(app && app.status !== 'deleted' && !app.deleted_at);
}

export async function getUserApplications(discordId: string): Promise<CharacterApplication[]> {
  try {
    const { data, error } = await supabase
      .from('character_applications')
      .select('*')
      .eq('discord_id', discordId)
      .neq('status', 'deleted')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Erro ao consultar candidaturas do usuário:', error.message);
      return [];
    }
    return ((data || []) as CharacterApplication[]).filter(isApplicationActive);
  } catch (err) {
    console.error('Falha ao buscar candidaturas no Supabase:', err);
    return [];
  }
}

export async function getExistingApplication(discordId: string): Promise<CharacterApplication | null> {
  const list = await getUserApplications(discordId);
  return list.length > 0 ? list[0] : null;
}

async function dispatchApplicationStatusWebhook(
  app: CharacterApplication,
  targetStatus: WebhookApplicationStatus,
  previousStatus?: string | null
): Promise<boolean> {
  if (!app?.id) return false;

  let shouldSend = true;
  try {
    const { data, error } = await supabase.rpc('claim_application_webhook_dispatch', {
      p_application_id: app.id,
      p_expected_status: targetStatus,
    });
    if (!error && data && typeof data === 'object' && 'claimed' in data) {
      shouldSend = Boolean((data as { claimed?: boolean }).claimed);
      const rpcPrev = (data as { previous_status?: string | null }).previous_status;
      if (rpcPrev && !previousStatus) {
        previousStatus = rpcPrev;
      }
    }
  } catch (claimErr) {
    console.warn('Falha ao reservar disparo de webhook no Supabase:', claimErr);
  }

  if (!shouldSend) return true;

  const sent = await sendApplicationStatusToDiscord(app, {
    status: targetStatus,
    previousStatus,
  });

  if (!sent) {
    try {
      await supabase.rpc('release_application_webhook_dispatch', {
        p_application_id: app.id,
        p_failed_status: targetStatus,
        p_restore_status: previousStatus ?? null,
      });
    } catch {
      // Se não for possível liberar no frontend, o servidor sincroniza via Supabase
    }
  }

  return sent;
}

export async function submitApplication(app: CharacterApplication): Promise<CharacterApplication> {
  const { data, error } = await supabase
    .from('character_applications')
    .insert([app])
    .select()
    .single();

  if (error) throw error;
  const created = data as CharacterApplication;

  const initialStatus = normalizeWebhookStatus(created.status || 'pending') || 'pending';
  dispatchApplicationStatusWebhook(created, initialStatus, null).catch((err) => {
    console.warn('Falha assíncrona ao disparar webhook de pendência no Discord:', err);
  });

  return created;
}

export async function getAllApplications(): Promise<CharacterApplication[]> {
  try {
    const { data, error } = await supabase
      .from('character_applications')
      .select('*')
      .neq('status', 'deleted')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Erro ao listar todas as candidaturas:', error.message);
      return [];
    }
    return ((data || []) as CharacterApplication[]).filter(isApplicationActive);
  } catch (err) {
    console.error('Falha ao buscar todas as candidaturas no Supabase:', err);
    return [];
  }
}

export function subscribeToUserApplications(discordId: string, onChange: () => void): () => void {
  if (!discordId) return () => { };
  const channel = supabase
    .channel(`user_apps_${discordId}`)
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

export function subscribeToAllApplications(onChange: () => void): () => void {
  const channel = supabase
    .channel('admin_all_applications_changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'character_applications',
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

export async function updateApplicationStatus(
  id: string,
  status: 'pending' | 'approved' | 'rejected',
  reviewerNotes?: string,
  reviewedBy: string = 'Ministério da Magia'
): Promise<CharacterApplication | null> {
  try {
    const { data: currentRow } = await supabase
      .from('character_applications')
      .select('status')
      .eq('id', id)
      .maybeSingle();

    const previousStatus = (currentRow as { status?: string } | null)?.status || null;

    const { data, error } = await supabase
      .from('character_applications')
      .update({
        status,
        reviewer_notes: reviewerNotes,
        reviewed_by: reviewedBy,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Erro ao atualizar status da candidatura:', error.message);
      return null;
    }

    const updated = data as CharacterApplication;
    if (previousStatus !== status) {
      dispatchApplicationStatusWebhook(updated, status, previousStatus).catch((err) => {
        console.warn(`Falha assíncrona ao despachar webhook (${status}) no Discord:`, err);
      });
    }

    return updated;
  } catch (err) {
    console.error('Falha de rede ao atualizar status:', err);
    return null;
  }
}

export async function getTotalApplicationsCount(): Promise<number> {
  try {
    const { data, error } = await supabase.rpc('get_total_applications_count');

    if (error) {
      console.warn('Falha na consulta de contagem:', error.message);
      return 0;
    }
    return Number(data ?? 0);
  } catch (err) {
    console.error('Falha de rede ao consultar contagem:', err);
    return 0;
  }
}

export interface DeleteApplicationResult {
  deleted: boolean;
  already_deleted?: boolean;
  application_id: string;
  registration_number?: number;
  character_name?: string;
  previous_status?: string;
  last_game_character_id?: number | null;
  deleted_at?: string;
  deleted_by?: string;
}

export async function deleteCharacterApplication(
  applicationId: string,
  reason?: string
): Promise<DeleteApplicationResult> {
  const { data, error } = await supabase.rpc('soft_delete_character_application', {
    p_application_id: applicationId,
    p_reason: reason?.trim() || null,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Não foi possível deletar o personagem.');
  }

  return data as DeleteApplicationResult;
}

export interface CountdownTimerData {
  target_date: string;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  updated_by?: string;
}

export async function getCountdownTimer(): Promise<CountdownTimerData | null> {
  try {
    const { data, error } = await supabase
      .from('accio_settings')
      .select('value')
      .eq('key', 'countdown_timer')
      .maybeSingle();

    if (error || !data) {
      console.warn('Erro ao consultar cronômetro de accio_settings:', error?.message);
      return null;
    }
    return data.value as CountdownTimerData;
  } catch (err) {
    console.error('Falha de rede ao consultar cronômetro:', err);
    return null;
  }
}

export async function updateCountdownTimer(timer: CountdownTimerData): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('accio_settings')
      .upsert({
        key: 'countdown_timer',
        value: timer,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });

    if (error) {
      console.error('Erro ao atualizar cronômetro em accio_settings:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Falha de rede ao salvar cronômetro:', err);
    return false;
  }
}

export function subscribeToCountdownTimer(onUpdate: (timer: CountdownTimerData) => void): () => void {
  const channel = supabase
    .channel('accio_settings_timer_changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'accio_settings',
        filter: 'key=eq.countdown_timer',
      },
      (payload) => {
        if (payload.new && (payload.new as any).value) {
          onUpdate((payload.new as any).value as CountdownTimerData);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// -------------------------------------------------------------
// SISTEMA DE CARGOS & RBAC (Role-Based Access Control)
// Cargos permitidos: user, student, mod, admin, super_admin
// -------------------------------------------------------------

export async function getUserRole(discordId: string): Promise<UserRoleRecord | null> {
  try {
    const { data, error } = await supabase
      .from('user_roles')
      .select('*')
      .eq('discord_id', discordId)
      .maybeSingle();

    if (error) {
      console.warn('Erro ao consultar cargo do usuário:', error.message);
      return null;
    }
    return data as UserRoleRecord | null;
  } catch (err) {
    console.error('Falha de rede ao consultar cargo:', err);
    return null;
  }
}

export function resolveDiscordAvatarUrl(discordId: string, avatar?: string | null): string | null {
  if (!avatar) return null;
  if (avatar.startsWith('http://') || avatar.startsWith('https://')) {
    return avatar;
  }
  return `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.png`;
}

export async function syncUserRole(user: DiscordUser): Promise<UserRoleRecord> {
  // Se for o fundador (PauloViccs) ou ID cadastrado, concede super_admin
  const isFounder =
    user.id === '149567984597466064' ||
    user.id === '1466833236213891085' ||
    user.username.toLowerCase() === 'pauloviccs';

  const defaultRole: UserRole = isFounder ? 'super_admin' : 'user';

  try {
    const existing = await getUserRole(user.id);
    if (existing) {
      // Se for fundador e ainda não for super_admin, eleva
      if (isFounder && existing.role !== 'super_admin') {
        await updateUserRole(user.id, 'super_admin', 'Fundador');
        return { ...existing, role: 'super_admin' };
      }
      return existing;
    }

    const newRecord: UserRoleRecord = {
      discord_id: user.id,
      discord_username: user.global_name || user.username,
      discord_avatar: resolveDiscordAvatarUrl(user.id, user.avatar),
      role: defaultRole,
      assigned_by: isFounder ? 'Fundador' : 'Primeiro Login Discord',
    };

    const { data, error } = await supabase
      .from('user_roles')
      .insert([newRecord])
      .select()
      .single();

    if (error) {
      console.warn('Erro ao inserir cargo inicial:', error.message);
      return newRecord;
    }
    return data as UserRoleRecord;
  } catch (err) {
    console.error('Falha de rede ao sincronizar cargo:', err);
    return {
      discord_id: user.id,
      discord_username: user.username,
      role: defaultRole,
    };
  }
}

export async function getAllUserRoles(): Promise<UserRoleRecord[]> {
  try {
    const { data, error } = await supabase
      .from('user_roles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Erro ao listar cargos de usuários:', error.message);
      return [];
    }
    return (data || []) as UserRoleRecord[];
  } catch (err) {
    console.error('Falha de rede ao buscar todos os cargos:', err);
    return [];
  }
}

export async function updateUserRole(
  discordId: string,
  role: UserRole,
  assignedBy: string = 'Ministério da Magia'
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_roles')
      .update({
        role,
        assigned_by: assignedBy,
        updated_at: new Date().toISOString(),
      })
      .eq('discord_id', discordId);

    if (error) {
      console.error('Erro ao atualizar cargo no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Falha de rede ao atualizar cargo:', err);
    return false;
  }
}

export function subscribeToUserRoles(onUpdate: (roleRecord: UserRoleRecord) => void): () => void {
  const channel = supabase
    .channel('user_roles_realtime_changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_roles',
      },
      (payload) => {
        if (payload.new) {
          onUpdate(payload.new as UserRoleRecord);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}


export interface ServerLinkCodeResult {
  code: string;
  expires_at: string;
  application_id?: string | null;
  application_status?: string | null;
  character_name?: string | null;
  preferred_house?: string | null;
  dormitory?: string | null;
}

export async function issueServerLinkCode(
  applicationId?: string | null,
  forceNew = false
): Promise<ServerLinkCodeResult> {
  const { data, error } = await supabase.rpc('issue_server_link_code', {
    p_application_id: applicationId || null,
    p_force_new: forceNew,
  });
  if (error) {
    throw new Error(error.message || 'Falha ao gerar o código de embarque.');
  }
  if (!data || typeof (data as ServerLinkCodeResult).code !== 'string') {
    throw new Error('Resposta inválida do servidor ao emitir código de vínculo.');
  }
  return data as ServerLinkCodeResult;
}
