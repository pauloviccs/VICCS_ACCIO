-- ============================================================================
-- MIGRATION: client_log_submissions
-- Projeto: ACCIO_Rp (siwjyavftankitbdagzo)
-- Objetivo:
--   1. Criar tabela public.client_log_submissions para auditoria e rate limit
--      server-side (1 envio bem-sucedido a cada 5 minutos por user_id).
--   2. Bloquear acesso direto de anon/authenticated (somente service_role via
--      Edge Function submit-client-log).
--   3. Criar RPCs atomicas reserve_client_log_submission e
--      finalize_client_log_submission com advisory lock por usuario.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.client_log_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    discord_id text NOT NULL,
    discord_username text NOT NULL,
    title text NOT NULL,
    description text NOT NULL,
    file_name text NOT NULL,
    original_size_bytes bigint NOT NULL DEFAULT 0,
    uploaded_size_bytes bigint NOT NULL DEFAULT 0,
    compressed boolean NOT NULL DEFAULT false,
    truncated boolean NOT NULL DEFAULT false,
    launcher_version text NOT NULL DEFAULT '',
    client_version text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'pending',
    error_message text,
    created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT client_log_submissions_title_len CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
    CONSTRAINT client_log_submissions_desc_len CHECK (char_length(btrim(description)) BETWEEN 1 AND 500),
    CONSTRAINT client_log_submissions_orig_size_check CHECK (original_size_bytes >= 0),
    CONSTRAINT client_log_submissions_up_size_check CHECK (uploaded_size_bytes >= 0),
    CONSTRAINT client_log_submissions_status_check CHECK (status IN ('pending', 'sent', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_client_log_submissions_user_created
    ON public.client_log_submissions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_client_log_submissions_user_sent
    ON public.client_log_submissions (user_id, created_at DESC)
    WHERE status = 'sent';

ALTER TABLE public.client_log_submissions ENABLE ROW LEVEL SECURITY;

-- Defesa em profundidade: zero acesso direto do cliente; apenas service_role.
REVOKE ALL ON TABLE public.client_log_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.client_log_submissions TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_client_log_submission(
    p_user_id uuid,
    p_discord_id text,
    p_discord_username text,
    p_title text,
    p_description text,
    p_file_name text,
    p_original_size_bytes bigint DEFAULT 0,
    p_uploaded_size_bytes bigint DEFAULT 0,
    p_compressed boolean DEFAULT false,
    p_truncated boolean DEFAULT false,
    p_launcher_version text DEFAULT '',
    p_client_version text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_window constant interval := interval '5 minutes';
    v_inflight_window constant interval := interval '60 seconds';
    v_now timestamptz := timezone('utc'::text, now());
    v_last_sent timestamptz;
    v_inflight timestamptz;
    v_next_allowed timestamptz;
    v_retry_seconds integer;
    v_submission_id uuid;
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'user_id obrigatorio';
    END IF;

    -- Serializa requisicoes concorrentes do mesmo usuario na transacao.
    PERFORM pg_advisory_xact_lock(hashtext('client_log_submit:' || p_user_id::text));

    -- 1. Envio bem-sucedido nos ultimos 5 minutos bloqueia novo envio.
    SELECT created_at
      INTO v_last_sent
      FROM public.client_log_submissions
     WHERE user_id = p_user_id
       AND status = 'sent'
       AND created_at > (v_now - v_window)
     ORDER BY created_at DESC
     LIMIT 1;

    IF v_last_sent IS NOT NULL THEN
        v_next_allowed := v_last_sent + v_window;
        v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_allowed - v_now)))::integer);
        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'rate_limited',
            'retry_after_seconds', v_retry_seconds,
            'next_allowed_at', v_next_allowed
        );
    END IF;

    -- 2. Envio pendente recente (ultimos 60s) evita duplicidade de duplo clique.
    SELECT created_at
      INTO v_inflight
      FROM public.client_log_submissions
     WHERE user_id = p_user_id
       AND status = 'pending'
       AND created_at > (v_now - v_inflight_window)
     ORDER BY created_at DESC
     LIMIT 1;

    IF v_inflight IS NOT NULL THEN
        v_next_allowed := v_inflight + v_inflight_window;
        v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_allowed - v_now)))::integer);
        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'in_progress',
            'retry_after_seconds', v_retry_seconds,
            'next_allowed_at', v_next_allowed
        );
    END IF;

    INSERT INTO public.client_log_submissions (
        user_id,
        discord_id,
        discord_username,
        title,
        description,
        file_name,
        original_size_bytes,
        uploaded_size_bytes,
        compressed,
        truncated,
        launcher_version,
        client_version,
        status,
        created_at
    )
    VALUES (
        p_user_id,
        COALESCE(NULLIF(btrim(p_discord_id), ''), p_user_id::text),
        COALESCE(NULLIF(btrim(p_discord_username), ''), 'Bruxo'),
        btrim(p_title),
        btrim(p_description),
        left(COALESCE(NULLIF(btrim(p_file_name), ''), 'ArcaneMP.log'), 160),
        GREATEST(0, COALESCE(p_original_size_bytes, 0)),
        GREATEST(0, COALESCE(p_uploaded_size_bytes, 0)),
        COALESCE(p_compressed, false),
        COALESCE(p_truncated, false),
        left(COALESCE(btrim(p_launcher_version), ''), 64),
        left(COALESCE(btrim(p_client_version), ''), 64),
        'pending',
        v_now
    )
    RETURNING id INTO v_submission_id;

    RETURN jsonb_build_object(
        'allowed', true,
        'submission_id', v_submission_id,
        'retry_after_seconds', 0
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_client_log_submission(
    p_submission_id uuid,
    p_status text,
    p_error_message text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    IF p_status NOT IN ('sent', 'failed') THEN
        RAISE EXCEPTION 'status invalido: %', p_status;
    END IF;

    UPDATE public.client_log_submissions
       SET status = p_status,
           error_message = CASE
               WHEN p_status = 'failed' THEN left(COALESCE(p_error_message, ''), 500)
               ELSE NULL
           END
     WHERE id = p_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_client_log_submission(uuid, text, text, text, text, text, bigint, bigint, boolean, boolean, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_client_log_submission(uuid, text, text, text, text, text, bigint, bigint, boolean, boolean, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.finalize_client_log_submission(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_client_log_submission(uuid, text, text) TO service_role;

