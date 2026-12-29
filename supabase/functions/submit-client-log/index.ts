// Supabase Edge Function: submit-client-log
// IMPORTANTE: NAO publicada/deployed automaticamente.
// Secrets exigidos no deploy:
//   - DISCORD_SUPPORT_LOG_WEBHOOK_URL (URL completa do webhook do canal de suporte)
//   - SUPABASE_URL (injetado automaticamente pelo runtime Supabase)
//   - SUPABASE_ANON_KEY (injetado automaticamente pelo runtime Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY (injetado automaticamente pelo runtime Supabase)

import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const MAX_TITLE_LEN = 100;
const MAX_DESC_LEN = 500;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MiB (margem segura abaixo dos 10 MiB do Discord)
const ALLOWED_EXT_RE = /\.(log|zip|txt)$/i;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(status: number, body: Record<string, unknown>, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || 'ArcaneMP.log';
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  if (!ALLOWED_EXT_RE.test(cleaned)) {
    return `${cleaned}.log`;
  }
  return cleaned;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function extractDiscordIdentity(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}) {
  const meta = user.user_metadata || {};
  const customClaims = (meta.custom_claims as Record<string, unknown> | undefined) || {};
  const discordId = String(meta.provider_id || meta.sub || user.id);
  const username = String(
    customClaims.global_name || meta.full_name || meta.name || user.email?.split('@')[0] || 'Bruxo'
  )
    .trim()
    .slice(0, 80);
  return { discordId, username: username || 'Bruxo' };
}

function truncateField(value: string, max: number): string {
  const safe = value.trim();
  if (!safe) return '-';
  return safe.length > max ? `${safe.slice(0, max - 3)}...` : safe;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Metodo nao permitido.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  let discordWebhookUrl = (Deno.env.get('DISCORD_SUPPORT_LOG_WEBHOOK_URL') || '').trim();

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return jsonResponse(500, { ok: false, error: 'Configuracao Supabase incompleta na Edge Function.' });
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!discordWebhookUrl) {
    const { data: vaultUrl, error: vaultErr } = await adminClient.rpc('get_client_log_webhook_url');
    if (!vaultErr && typeof vaultUrl === 'string') {
      discordWebhookUrl = vaultUrl.trim();
    }
  }

  if (!discordWebhookUrl || !discordWebhookUrl.startsWith('https://discord.com/api/webhooks/')) {
    return jsonResponse(503, {
      ok: false,
      error: 'Destino de suporte ainda nao configurado no servidor.',
    });
  }

  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse(401, { ok: false, error: 'Autenticacao obrigatoria para enviar log.' });
  }

  // 1. Valida JWT usando anon key + Authorization header do usuario.
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResponse(401, { ok: false, error: 'Sessao invalida ou expirada. Faca login novamente.' });
  }

  const { discordId, username } = extractDiscordIdentity(userData.user);

  // 2. Parse e validacao estrita do multipart/form-data.
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonResponse(400, { ok: false, error: 'Requisicao multipart invalida.' });
  }

  const title = String(formData.get('title') || '').trim();
  const description = String(formData.get('description') || '').trim();
  const launcherVersion = String(formData.get('launcher_version') || '').trim().slice(0, 64);
  const clientVersion = String(formData.get('client_version') || '').trim().slice(0, 64);
  const occurredAt = String(formData.get('occurred_at') || new Date().toISOString()).trim().slice(0, 64);
  const originalSizeBytes = Math.max(0, Math.trunc(Number(formData.get('original_size_bytes') || 0) || 0));
  const compressed = String(formData.get('compressed') || '').toLowerCase() === 'true';
  const truncated = String(formData.get('truncated') || '').toLowerCase() === 'true';
  const fileEntry = formData.get('file');

  if (!title || title.length > MAX_TITLE_LEN) {
    return jsonResponse(400, { ok: false, error: `Titulo obrigatorio (1 a ${MAX_TITLE_LEN} caracteres).` });
  }
  if (!description || description.length > MAX_DESC_LEN) {
    return jsonResponse(400, { ok: false, error: `Descricao obrigatoria (1 a ${MAX_DESC_LEN} caracteres).` });
  }
  if (!(fileEntry instanceof File)) {
    return jsonResponse(400, { ok: false, error: 'Arquivo de log ausente.' });
  }

  const rawFileName = fileEntry.name || 'ArcaneMP.log';
  if (!ALLOWED_EXT_RE.test(rawFileName)) {
    return jsonResponse(400, { ok: false, error: 'Extensao de arquivo nao permitida (apenas .log, .zip ou .txt).' });
  }
  const safeFileName = sanitizeFileName(rawFileName);
  if (fileEntry.size <= 0) {
    return jsonResponse(400, { ok: false, error: 'Arquivo de log vazio.' });
  }
  if (fileEntry.size > MAX_UPLOAD_BYTES) {
    return jsonResponse(413, { ok: false, error: 'Arquivo excede o limite maximo de 8 MiB.' });
  }

  // 3. Rate limit server-side atomico (1 envio/5min por user_id) via service_role.
  const { data: reserveData, error: reserveErr } = await adminClient.rpc('reserve_client_log_submission', {
    p_user_id: userData.user.id,
    p_discord_id: discordId,
    p_discord_username: username,
    p_title: title,
    p_description: description,
    p_file_name: safeFileName,
    p_original_size_bytes: originalSizeBytes || fileEntry.size,
    p_uploaded_size_bytes: fileEntry.size,
    p_compressed: compressed,
    p_truncated: truncated,
    p_launcher_version: launcherVersion,
    p_client_version: clientVersion,
  });

  if (reserveErr || !reserveData) {
    return jsonResponse(500, { ok: false, error: 'Falha ao validar limite de envio no servidor.' });
  }

  const reserve = reserveData as {
    allowed?: boolean;
    submission_id?: string;
    reason?: string;
    retry_after_seconds?: number;
  };

  if (!reserve.allowed) {
    const retryAfter = Math.max(1, Number(reserve.retry_after_seconds || 300));
    const message =
      reserve.reason === 'in_progress'
        ? 'Ja existe um envio em andamento para sua conta. Aguarde alguns segundos.'
        : `Aguarde ${Math.ceil(retryAfter / 60)} min para enviar outro log.`;
    return jsonResponse(
      429,
      {
        ok: false,
        error: message,
        retryAfterSeconds: retryAfter,
      },
      { 'Retry-After': String(retryAfter) }
    );
  }

  const submissionId = String(reserve.submission_id);

  // 4. Monta uma unica mensagem Discord (payload_json + files[0]).
  const fileNotes: string[] = [];
  if (compressed) fileNotes.push('Compactado (.zip)');
  if (truncated) fileNotes.push('TRUNCADO (apenas ultimas linhas que couberam no limite)');

  const embed: Record<string, unknown> = {
    title: truncateField(title, 256),
    description: truncateField(description, 4096),
    color: truncated ? 0xD89B35 : 0x7A1C24,
    fields: [
      { name: 'Usuario', value: truncateField(`${username} (${discordId})`, 256), inline: true },
      { name: 'Launcher', value: truncateField(launcherVersion || '-', 128), inline: true },
      { name: 'Cliente / Pacote', value: truncateField(clientVersion || '-', 128), inline: true },
      {
        name: 'Arquivo',
        value: truncateField(
          `${safeFileName}\nOriginal: ${formatBytes(originalSizeBytes || fileEntry.size)} · Enviado: ${formatBytes(fileEntry.size)}`,
          512
        ),
        inline: true,
      },
      { name: 'Data/Hora', value: truncateField(occurredAt, 128), inline: true },
      ...(fileNotes.length > 0
        ? [{ name: 'Observacoes do Anexo', value: fileNotes.join(' · '), inline: false }]
        : []),
    ],
    footer: { text: `Accio RP Launcher · ID ${submissionId.slice(0, 8)}` },
    timestamp: new Date().toISOString(),
  };

  const discordForm = new FormData();
  discordForm.append(
    'payload_json',
    JSON.stringify({
      content: truncated
        ? 'Aviso: o log excedeu o limite mesmo compactado e foi truncado para as ultimas linhas.'
        : undefined,
      allowed_mentions: { parse: [] },
      embeds: [embed],
    })
  );
  const fileBytes = await fileEntry.arrayBuffer();
  const mime = safeFileName.toLowerCase().endsWith('.zip') ? 'application/zip' : 'text/plain; charset=utf-8';
  discordForm.append('files[0]', new Blob([fileBytes], { type: mime }), safeFileName);

  try {
    const discordRes = await fetch(`${discordWebhookUrl}?wait=true`, {
      method: 'POST',
      body: discordForm,
    });

    if (!discordRes.ok) {
      const errText = (await discordRes.text()).slice(0, 300);
      await adminClient.rpc('finalize_client_log_submission', {
        p_submission_id: submissionId,
        p_status: 'failed',
        p_error_message: `Discord HTTP ${discordRes.status}: ${errText}`,
      });
      return jsonResponse(502, {
        ok: false,
        error: `Falha ao entregar o log no canal de suporte (HTTP ${discordRes.status}). Tente novamente.`,
      });
    }

    await adminClient.rpc('finalize_client_log_submission', {
      p_submission_id: submissionId,
      p_status: 'sent',
      p_error_message: null,
    });

    return jsonResponse(200, {
      ok: true,
      submissionId,
      fileName: safeFileName,
      uploadedSizeBytes: fileEntry.size,
      compressed,
      truncated,
      cooldownSeconds: 300,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    await adminClient.rpc('finalize_client_log_submission', {
      p_submission_id: submissionId,
      p_status: 'failed',
      p_error_message: errMsg.slice(0, 300),
    });
    return jsonResponse(502, {
      ok: false,
      error: 'Erro de rede ao encaminhar o log ao canal de suporte. Tente novamente.',
    });
  }
});

