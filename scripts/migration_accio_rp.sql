-- ========================================================
-- ACCIO ROLEPLAY (ARCANE MP) — DATABASE MIGRATION SCRIPT
-- Projeto: ACCIO_Rp (Ref: siwjyavftankitbdagzo)
-- ========================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. TABELA character_applications
CREATE TABLE IF NOT EXISTS public.character_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    discord_id TEXT NOT NULL,
    discord_username TEXT NOT NULL,
    discord_avatar TEXT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    birth_place TEXT NOT NULL,
    blood_status TEXT NOT NULL,
    preferred_house TEXT NOT NULL,
    wand_wood TEXT NOT NULL,
    wand_core TEXT NOT NULL,
    wand_length TEXT NOT NULL,
    wand_flexibility TEXT NOT NULL,
    wand_handle TEXT NOT NULL,
    patronus TEXT,
    character_backstory TEXT NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    rp_experience TEXT,
    rules_accepted BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewer_notes TEXT,
    reviewed_by TEXT,
    pdf_url TEXT
);

-- Colunas de sincronia bidirecional Jogo <-> Site (Fase 2), Número do Bilhete Único & Dormitório
CREATE SEQUENCE IF NOT EXISTS public.character_applications_registration_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS registration_number BIGINT;
ALTER TABLE public.character_applications
    ALTER COLUMN registration_number SET DEFAULT nextval('public.character_applications_registration_number_seq');
ALTER SEQUENCE public.character_applications_registration_number_seq
    OWNED BY public.character_applications.registration_number;
CREATE UNIQUE INDEX IF NOT EXISTS idx_character_applications_registration_number
    ON public.character_applications (registration_number);

ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS dormitory TEXT NOT NULL DEFAULT 'wizard';
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS sorted_house TEXT;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS secondary_house TEXT;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS is_hatstall BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS sorted_at TIMESTAMPTZ;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS game_character_id BIGINT;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS deleted_by TEXT;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS deleted_reason TEXT;
ALTER TABLE public.character_applications ADD COLUMN IF NOT EXISTS last_game_character_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_character_applications_discord_id ON public.character_applications(discord_id);
CREATE INDEX IF NOT EXISTS idx_character_applications_status ON public.character_applications(status);
CREATE INDEX IF NOT EXISTS idx_character_applications_created_at ON public.character_applications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_character_applications_deleted_at ON public.character_applications(deleted_at) WHERE deleted_at IS NOT NULL;

-- 3. TABELA accio_settings (Cronômetro Apple, Fases & Configs em Realtime)
CREATE TABLE IF NOT EXISTS public.accio_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.accio_settings (key, value, updated_at)
VALUES (
    'countdown_timer',
    '{"target_date": "2027-01-21T23:59:59.000Z", "days": 60, "hours": 0, "minutes": 0, "seconds": 0, "updated_by": "Ministério da Magia"}'::jsonb,
    now()
)
ON CONFLICT (key) DO NOTHING;

-- 4. TABELA user_roles (RBAC: user, student, mod, admin, super_admin)
CREATE TABLE IF NOT EXISTS public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    discord_id TEXT NOT NULL UNIQUE,
    discord_username TEXT NOT NULL,
    discord_avatar TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    assigned_by TEXT DEFAULT 'Sistema'
);

CREATE INDEX IF NOT EXISTS idx_user_roles_discord_id ON public.user_roles(discord_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

-- Super admin padrão PauloViccs
INSERT INTO public.user_roles (discord_id, discord_username, role, assigned_by)
VALUES 
    ('1466833236213891085', 'pauloviccs', 'super_admin', 'Fundador'),
    ('149567984597466064', 'pauloviccs', 'super_admin', 'Fundador')
ON CONFLICT (discord_id) DO UPDATE SET role = 'super_admin';

-- 5. STORAGE BUCKET PARA FICHAS EM PDF
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'character_sheets',
    'character_sheets',
    true,
    10485760,
    ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 6. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.character_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accio_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read applications" ON public.character_applications;
CREATE POLICY "Public read applications" ON public.character_applications FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert applications" ON public.character_applications;
CREATE POLICY "Public insert applications" ON public.character_applications FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update applications" ON public.character_applications;
CREATE POLICY "Public update applications" ON public.character_applications FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read settings" ON public.accio_settings;
CREATE POLICY "Public read settings" ON public.accio_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public upsert settings" ON public.accio_settings;
CREATE POLICY "Public upsert settings" ON public.accio_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read user_roles" ON public.user_roles;
CREATE POLICY "Public read user_roles" ON public.user_roles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert user_roles" ON public.user_roles;
CREATE POLICY "Public insert user_roles" ON public.user_roles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update user_roles" ON public.user_roles;
CREATE POLICY "Public update user_roles" ON public.user_roles FOR UPDATE USING (true) WITH CHECK (true);

-- 7. STORAGE POLICIES
DROP POLICY IF EXISTS "Public read character_sheets" ON storage.objects;
CREATE POLICY "Public read character_sheets" ON storage.objects FOR SELECT USING (bucket_id = 'character_sheets');

DROP POLICY IF EXISTS "Public upload character_sheets" ON storage.objects;
CREATE POLICY "Public upload character_sheets" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'character_sheets');

DROP POLICY IF EXISTS "Public update character_sheets" ON storage.objects;
CREATE POLICY "Public update character_sheets" ON storage.objects FOR UPDATE USING (bucket_id = 'character_sheets');

-- 8. REALTME PUBLICATION
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'accio_settings'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.accio_settings;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'user_roles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.user_roles;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'character_applications'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.character_applications;
    END IF;
END $$;


-- ═══════════════════════════════════════════════════════════════
-- 9. PONTE SEGURA JOGO <-> SITE (ANTI-SPOOFING TICKETS & CÓDIGOS)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.server_join_tickets (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    discord_id TEXT NOT NULL,
    application_id UUID REFERENCES public.character_applications(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_join_tickets_discord_id
    ON public.server_join_tickets (discord_id);

CREATE INDEX IF NOT EXISTS idx_server_join_tickets_expires_at
    ON public.server_join_tickets (expires_at);

CREATE TABLE IF NOT EXISTS public.server_link_codes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    discord_id TEXT NOT NULL,
    application_id UUID REFERENCES public.character_applications(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_link_codes_discord_id
    ON public.server_link_codes (discord_id);

ALTER TABLE public.server_join_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_link_codes ENABLE ROW LEVEL SECURITY;

-- Nota: Nenhuma política SELECT/INSERT/UPDATE para anon ou authenticated.
-- Apenas a service_role do servidor consulta/consome tickets e códigos.

-- Remover assinaturas antigas para evitar ambiguidade RPC no PostgREST
DROP FUNCTION IF EXISTS public.issue_server_link_code();
DROP FUNCTION IF EXISTS public.issue_server_link_code(UUID);

-- RPC autenticada para gerar (ou reutilizar se ainda ativo) código único de criação por ficha (ex.: ACCIO-A1B2C3D4)
CREATE OR REPLACE FUNCTION public.issue_server_link_code(
    p_application_id UUID DEFAULT NULL,
    p_force_new BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
    v_discord_id TEXT;
    v_app_id UUID;
    v_app_status TEXT;
    v_char_name TEXT;
    v_house TEXT;
    v_dormitory TEXT;
    v_game_char_id BIGINT;
    v_deleted_at TIMESTAMPTZ;
    v_code TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Sessão Discord não autenticada no site.' USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(
        (
            SELECT NULLIF(i.provider_id, '')
            FROM auth.identities i
            WHERE i.user_id = v_uid AND i.provider = 'discord'
            LIMIT 1
        ),
        NULLIF(u.raw_user_meta_data->>'provider_id', ''),
        NULLIF(u.raw_user_meta_data->>'sub', '')
    )
    INTO v_discord_id
    FROM auth.users u
    WHERE u.id = v_uid;

    IF v_discord_id IS NULL THEN
        RAISE EXCEPTION 'Nenhuma conta Discord vinculada foi encontrada na sessão.' USING ERRCODE = '42501';
    END IF;

    IF p_application_id IS NOT NULL THEN
        SELECT id, status, trim(first_name || ' ' || last_name), preferred_house, dormitory, game_character_id, deleted_at
        INTO v_app_id, v_app_status, v_char_name, v_house, v_dormitory, v_game_char_id, v_deleted_at
        FROM public.character_applications
        WHERE id = p_application_id
          AND discord_id = v_discord_id
        LIMIT 1;
    ELSE
        SELECT id, status, trim(first_name || ' ' || last_name), preferred_house, dormitory, game_character_id, deleted_at
        INTO v_app_id, v_app_status, v_char_name, v_house, v_dormitory, v_game_char_id, v_deleted_at
        FROM public.character_applications
        WHERE discord_id = v_discord_id
          AND status <> 'deleted'
          AND deleted_at IS NULL
        ORDER BY
            (CASE WHEN game_character_id IS NULL THEN 0 ELSE 1 END),
            (CASE WHEN status = 'approved' THEN 0 ELSE 1 END),
            created_at DESC
        LIMIT 1;
    END IF;

    IF v_app_id IS NULL THEN
        RAISE EXCEPTION 'Nenhuma ficha correspondente a este Discord foi encontrada.' USING ERRCODE = 'P0002';
    END IF;

    IF v_app_status = 'deleted' OR v_deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'Esta ficha/personagem foi deletada e não pode gerar código de embarque.' USING ERRCODE = 'P0002';
    END IF;

    IF v_game_char_id IS NOT NULL THEN
        RAISE EXCEPTION 'Esta ficha já está vinculada a um personagem criado no jogo (#%). Crie uma nova ficha no portal para outro personagem.', v_game_char_id USING ERRCODE = '23505';
    END IF;

    IF NOT COALESCE(p_force_new, false) THEN
        SELECT code, expires_at
        INTO v_code, v_expires_at
        FROM public.server_link_codes
        WHERE discord_id = v_discord_id
          AND application_id = v_app_id
          AND used_at IS NULL
          AND expires_at > NOW() + INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 1;

        IF v_code IS NOT NULL THEN
            RETURN jsonb_build_object(
                'code', v_code,
                'expires_at', v_expires_at,
                'application_id', v_app_id,
                'application_status', v_app_status,
                'character_name', v_char_name,
                'preferred_house', v_house,
                'dormitory', v_dormitory
            );
        END IF;
    END IF;

    UPDATE public.server_link_codes
    SET used_at = NOW()
    WHERE discord_id = v_discord_id
      AND application_id = v_app_id
      AND used_at IS NULL;

    v_code := 'ACCIO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    v_expires_at := NOW() + INTERVAL '30 minutes';

    INSERT INTO public.server_link_codes (code, discord_id, application_id, expires_at)
    VALUES (v_code, v_discord_id, v_app_id, v_expires_at);

    RETURN jsonb_build_object(
        'code', v_code,
        'expires_at', v_expires_at,
        'application_id', v_app_id,
        'application_status', v_app_status,
        'character_name', v_char_name,
        'preferred_house', v_house,
        'dormitory', v_dormitory
    );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_server_link_code(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_server_link_code(UUID, BOOLEAN) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. RASTREIO ATÔMICO DE WEBHOOKS DE STATUS (PENDING / APPROVED / REJECTED)
-- ---------------------------------------------------------------------------
ALTER TABLE public.character_applications
    ADD COLUMN IF NOT EXISTS webhook_notified_status TEXT NULL,
    ADD COLUMN IF NOT EXISTS webhook_notified_at TIMESTAMPTZ NULL;

CREATE OR REPLACE FUNCTION public.claim_application_webhook_dispatch(
    p_application_id UUID,
    p_expected_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_app public.character_applications%ROWTYPE;
    v_prev_notified TEXT;
    v_backstory_excerpt TEXT;
BEGIN
    SELECT *
    INTO v_app
    FROM public.character_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('claimed', false, 'reason', 'not_found');
    END IF;

    IF v_app.status NOT IN ('pending', 'approved', 'rejected') THEN
        RETURN jsonb_build_object('claimed', false, 'reason', 'unsupported_status', 'status', v_app.status);
    END IF;

    IF p_expected_status IS NOT NULL AND v_app.status IS DISTINCT FROM p_expected_status THEN
        RETURN jsonb_build_object('claimed', false, 'reason', 'status_mismatch', 'status', v_app.status);
    END IF;

    IF v_app.webhook_notified_status IS NOT DISTINCT FROM v_app.status THEN
        RETURN jsonb_build_object('claimed', false, 'reason', 'already_notified', 'status', v_app.status);
    END IF;

    v_prev_notified := v_app.webhook_notified_status;

    UPDATE public.character_applications
    SET
        webhook_notified_status = v_app.status,
        webhook_notified_at = timezone('utc'::text, now())
    WHERE id = v_app.id
    RETURNING * INTO v_app;

    v_backstory_excerpt := CASE
        WHEN length(COALESCE(v_app.character_backstory, '')) > 500
            THEN left(v_app.character_backstory, 500)
        ELSE COALESCE(v_app.character_backstory, '')
    END;

    RETURN jsonb_build_object(
        'claimed', true,
        'previous_status', v_prev_notified,
        'status', v_app.status,
        'application', jsonb_build_object(
            'id', v_app.id,
            'registration_number', v_app.registration_number,
            'discord_id', v_app.discord_id,
            'discord_username', v_app.discord_username,
            'discord_avatar', v_app.discord_avatar,
            'first_name', v_app.first_name,
            'last_name', v_app.last_name,
            'birth_date', v_app.birth_date,
            'birth_place', v_app.birth_place,
            'blood_status', v_app.blood_status,
            'dormitory', v_app.dormitory,
            'preferred_house', v_app.preferred_house,
            'sorted_house', v_app.sorted_house,
            'wand_wood', v_app.wand_wood,
            'wand_core', v_app.wand_core,
            'wand_length', v_app.wand_length,
            'wand_flexibility', v_app.wand_flexibility,
            'wand_handle', v_app.wand_handle,
            'patronus', v_app.patronus,
            'word_count', v_app.word_count,
            'backstory_excerpt', v_backstory_excerpt,
            'status', v_app.status,
            'reviewer_notes', v_app.reviewer_notes,
            'reviewed_by', v_app.reviewed_by,
            'game_character_id', v_app.game_character_id,
            'created_at', v_app.created_at,
            'updated_at', v_app.updated_at
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.release_application_webhook_dispatch(
    p_application_id UUID,
    p_failed_status TEXT,
    p_restore_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.character_applications
    SET
        webhook_notified_status = p_restore_status,
        webhook_notified_at = CASE WHEN p_restore_status IS NULL THEN NULL ELSE webhook_notified_at END
    WHERE id = p_application_id
      AND webhook_notified_status = p_failed_status;

    RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_pending_status_webhooks(
    p_limit INTEGER DEFAULT 25
)
RETURNS TABLE (
    id UUID,
    registration_number BIGINT,
    discord_id TEXT,
    discord_username TEXT,
    discord_avatar TEXT,
    first_name TEXT,
    last_name TEXT,
    birth_date TEXT,
    birth_place TEXT,
    blood_status TEXT,
    dormitory TEXT,
    preferred_house TEXT,
    sorted_house TEXT,
    wand_wood TEXT,
    wand_core TEXT,
    wand_length TEXT,
    wand_flexibility TEXT,
    wand_handle TEXT,
    patronus TEXT,
    word_count INTEGER,
    backstory_excerpt TEXT,
    status TEXT,
    webhook_notified_status TEXT,
    reviewer_notes TEXT,
    reviewed_by TEXT,
    game_character_id BIGINT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        ca.id,
        ca.registration_number,
        ca.discord_id,
        ca.discord_username,
        ca.discord_avatar,
        ca.first_name,
        ca.last_name,
        ca.birth_date,
        ca.birth_place,
        ca.blood_status,
        ca.dormitory,
        ca.preferred_house,
        ca.sorted_house,
        ca.wand_wood,
        ca.wand_core,
        ca.wand_length,
        ca.wand_flexibility,
        ca.wand_handle,
        ca.patronus,
        ca.word_count,
        left(COALESCE(ca.character_backstory, ''), 500) AS backstory_excerpt,
        ca.status,
        ca.webhook_notified_status,
        ca.reviewer_notes,
        ca.reviewed_by,
        ca.game_character_id,
        ca.created_at,
        ca.updated_at
    FROM public.character_applications ca
    WHERE ca.status IN ('pending', 'approved', 'rejected')
      AND ca.webhook_notified_status IS DISTINCT FROM ca.status
    ORDER BY ca.updated_at ASC NULLS LAST, ca.created_at ASC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 25), 100));
$$;

REVOKE ALL ON FUNCTION public.claim_application_webhook_dispatch(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_application_webhook_dispatch(UUID, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.release_application_webhook_dispatch(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_application_webhook_dispatch(UUID, TEXT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.list_pending_status_webhooks(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_pending_status_webhooks(INTEGER) TO service_role;

-- ---------------------------------------------------------------------------
-- 10. EMISSÃO SEGURA DE JOIN TICKET PARA O LAUNCHER (CLICK-N-PLAY)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.issue_server_join_ticket();
DROP FUNCTION IF EXISTS public.issue_server_join_ticket(UUID);

CREATE OR REPLACE FUNCTION public.issue_server_join_ticket(
    p_application_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
    v_discord_id TEXT;
    v_discord_username TEXT;
    v_app_id UUID;
    v_app_status TEXT;
    v_char_name TEXT;
    v_deleted_at TIMESTAMPTZ;
    v_ticket TEXT;
    v_token_hash TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Sessão Discord não autenticada.' USING ERRCODE = '42501';
    END IF;

    SELECT
        COALESCE(
            (
                SELECT NULLIF(i.provider_id, '')
                FROM auth.identities i
                WHERE i.user_id = v_uid AND i.provider = 'discord'
                LIMIT 1
            ),
            NULLIF(u.raw_user_meta_data->>'provider_id', ''),
            NULLIF(u.raw_user_meta_data->>'sub', '')
        ),
        COALESCE(
            NULLIF(u.raw_user_meta_data->'custom_claims'->>'global_name', ''),
            NULLIF(u.raw_user_meta_data->>'full_name', ''),
            NULLIF(u.raw_user_meta_data->>'name', ''),
            'Bruxo'
        )
    INTO v_discord_id, v_discord_username
    FROM auth.users u
    WHERE u.id = v_uid;

    IF v_discord_id IS NULL THEN
        RAISE EXCEPTION 'Nenhuma conta Discord vinculada foi encontrada na sessão.' USING ERRCODE = '42501';
    END IF;

    IF p_application_id IS NOT NULL THEN
        SELECT id, status, trim(first_name || ' ' || last_name), deleted_at
        INTO v_app_id, v_app_status, v_char_name, v_deleted_at
        FROM public.character_applications
        WHERE id = p_application_id
          AND discord_id = v_discord_id
        LIMIT 1;

        IF v_app_id IS NULL THEN
            RAISE EXCEPTION 'A ficha selecionada não pertence a esta conta Discord.' USING ERRCODE = 'P0002';
        END IF;

        IF v_app_status = 'deleted' OR v_deleted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Esta ficha/personagem foi deletada. Selecione outra ficha ativa ou crie uma nova no portal.' USING ERRCODE = 'P0002';
        END IF;
    ELSE
        SELECT id, status, trim(first_name || ' ' || last_name)
        INTO v_app_id, v_app_status, v_char_name
        FROM public.character_applications
        WHERE discord_id = v_discord_id
          AND status <> 'deleted'
          AND deleted_at IS NULL
        ORDER BY
            (CASE WHEN status = 'approved' THEN 0 ELSE 1 END),
            created_at DESC
        LIMIT 1;
    END IF;

    v_ticket := 'acciotk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    v_token_hash := encode(sha256(convert_to(v_ticket, 'UTF8')), 'hex');
    v_expires_at := NOW() + INTERVAL '5 minutes';

    INSERT INTO public.server_join_tickets (token_hash, discord_id, application_id, expires_at)
    VALUES (v_token_hash, v_discord_id, v_app_id, v_expires_at);

    RETURN jsonb_build_object(
        'ticket', v_ticket,
        'expires_at', v_expires_at,
        'discord_id', v_discord_id,
        'application_id', v_app_id,
        'application_status', v_app_status,
        'nickname', COALESCE(NULLIF(v_char_name, ''), v_discord_username, 'Bruxo')
    );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_server_join_ticket(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_server_join_ticket(UUID) TO authenticated;

-- 10.1 EXCLUSAO BIDIRECIONAL DE PERSONAGEM / FICHA (SITE / ADMIN / SERVIDOR)
CREATE OR REPLACE FUNCTION public.soft_delete_character_application(
    p_application_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
    v_discord_id TEXT;
    v_actor_name TEXT;
    v_actor_role TEXT;
    v_app public.character_applications%ROWTYPE;
    v_clean_reason TEXT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Sessão Discord não autenticada.' USING ERRCODE = '42501';
    END IF;

    SELECT
        COALESCE(
            (
                SELECT NULLIF(i.provider_id, '')
                FROM auth.identities i
                WHERE i.user_id = v_uid AND i.provider = 'discord'
                LIMIT 1
            ),
            NULLIF(u.raw_user_meta_data->>'provider_id', ''),
            NULLIF(u.raw_user_meta_data->>'sub', '')
        ),
        COALESCE(
            NULLIF(u.raw_user_meta_data->'custom_claims'->>'global_name', ''),
            NULLIF(u.raw_user_meta_data->>'full_name', ''),
            NULLIF(u.raw_user_meta_data->>'name', ''),
            'Bruxo'
        )
    INTO v_discord_id, v_actor_name
    FROM auth.users u
    WHERE u.id = v_uid;

    IF v_discord_id IS NULL THEN
        RAISE EXCEPTION 'Nenhuma conta Discord vinculada foi encontrada na sessão.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_app
    FROM public.character_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ficha não encontrada.' USING ERRCODE = 'P0002';
    END IF;

    IF v_app.discord_id <> v_discord_id THEN
        SELECT role INTO v_actor_role
        FROM public.user_roles
        WHERE discord_id = v_discord_id
        LIMIT 1;

        IF v_actor_role IS NULL OR v_actor_role NOT IN ('mod', 'admin', 'super_admin') THEN
            RAISE EXCEPTION 'Você não tem permissão para deletar este personagem.' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF v_app.status = 'deleted' OR v_app.deleted_at IS NOT NULL THEN
        UPDATE public.server_link_codes
        SET used_at = COALESCE(used_at, v_now)
        WHERE application_id = v_app.id AND used_at IS NULL;

        UPDATE public.server_join_tickets
        SET used_at = COALESCE(used_at, v_now)
        WHERE application_id = v_app.id AND used_at IS NULL;

        RETURN jsonb_build_object(
            'deleted', true,
            'already_deleted', true,
            'application_id', v_app.id,
            'registration_number', v_app.registration_number,
            'character_name', trim(COALESCE(v_app.first_name, '') || ' ' || COALESCE(v_app.last_name, '')),
            'previous_status', v_app.status,
            'last_game_character_id', COALESCE(v_app.last_game_character_id, v_app.game_character_id),
            'deleted_at', v_app.deleted_at,
            'deleted_by', v_app.deleted_by
        );
    END IF;

    v_clean_reason := NULLIF(left(trim(COALESCE(p_reason, '')), 500), '');

    UPDATE public.character_applications
    SET
        status = 'deleted',
        deleted_at = v_now,
        deleted_by = COALESCE(NULLIF(v_actor_name, ''), v_discord_id),
        deleted_reason = COALESCE(v_clean_reason, CASE WHEN v_app.discord_id <> v_discord_id THEN 'Deletado pela equipe ministerial' ELSE 'Deletado pelo jogador no portal' END),
        last_game_character_id = COALESCE(game_character_id, last_game_character_id),
        game_character_id = NULL,
        webhook_notified_status = 'deleted',
        webhook_notified_at = COALESCE(webhook_notified_at, v_now),
        updated_at = v_now
    WHERE id = v_app.id;

    UPDATE public.server_link_codes
    SET used_at = v_now
    WHERE application_id = v_app.id AND used_at IS NULL;

    UPDATE public.server_join_tickets
    SET used_at = v_now
    WHERE application_id = v_app.id AND used_at IS NULL;

    RETURN jsonb_build_object(
        'deleted', true,
        'already_deleted', false,
        'application_id', v_app.id,
        'registration_number', v_app.registration_number,
        'character_name', trim(COALESCE(v_app.first_name, '') || ' ' || COALESCE(v_app.last_name, '')),
        'previous_status', v_app.status,
        'last_game_character_id', COALESCE(v_app.game_character_id, v_app.last_game_character_id),
        'deleted_at', v_now,
        'deleted_by', COALESCE(NULLIF(v_actor_name, ''), v_discord_id)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_character_application(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soft_delete_character_application(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_character_application_deleted_by_server(
    p_application_id UUID DEFAULT NULL,
    p_game_character_id BIGINT DEFAULT NULL,
    p_deleted_by TEXT DEFAULT 'Servidor In-Game',
    p_reason TEXT DEFAULT 'Personagem deletado no jogo'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_app public.character_applications%ROWTYPE;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF p_application_id IS NOT NULL THEN
        SELECT * INTO v_app
        FROM public.character_applications
        WHERE id = p_application_id
        FOR UPDATE;
    ELSIF p_game_character_id IS NOT NULL AND p_game_character_id > 0 THEN
        SELECT * INTO v_app
        FROM public.character_applications
        WHERE (game_character_id = p_game_character_id OR last_game_character_id = p_game_character_id)
        ORDER BY (CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END), updated_at DESC
        LIMIT 1
        FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('deleted', false, 'reason', 'not_found');
    END IF;

    UPDATE public.character_applications
    SET
        status = 'deleted',
        deleted_at = COALESCE(deleted_at, v_now),
        deleted_by = COALESCE(NULLIF(trim(deleted_by), ''), NULLIF(trim(p_deleted_by), ''), 'Servidor In-Game'),
        deleted_reason = COALESCE(NULLIF(trim(deleted_reason), ''), NULLIF(trim(p_reason), ''), 'Personagem deletado no jogo'),
        last_game_character_id = COALESCE(game_character_id, last_game_character_id, p_game_character_id),
        game_character_id = NULL,
        webhook_notified_status = COALESCE(webhook_notified_status, 'deleted'),
        webhook_notified_at = COALESCE(webhook_notified_at, v_now),
        updated_at = v_now
    WHERE id = v_app.id;

    UPDATE public.server_link_codes
    SET used_at = COALESCE(used_at, v_now)
    WHERE application_id = v_app.id AND used_at IS NULL;

    UPDATE public.server_join_tickets
    SET used_at = COALESCE(used_at, v_now)
    WHERE application_id = v_app.id AND used_at IS NULL;

    RETURN jsonb_build_object(
        'deleted', true,
        'application_id', v_app.id,
        'last_game_character_id', COALESCE(v_app.game_character_id, v_app.last_game_character_id, p_game_character_id),
        'deleted_at', COALESCE(v_app.deleted_at, v_now)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_character_application_deleted_by_server(UUID, BIGINT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_character_application_deleted_by_server(UUID, BIGINT, TEXT, TEXT) TO service_role;

-- 11. SEED DO MANIFESTO REMOTO DO ACCIO RP LAUNCHER EM accio_settings
INSERT INTO public.accio_settings (key, value, updated_at)
VALUES (
    'launcher_manifest',
    $manifest${
  "schemaVersion": 1,
  "generatedAt": "2026-12-01T22:00:10.000Z",
  "launcher": {
    "displayVersion": "0.0.4.a",
    "semver": "0.0.4",
    "channel": "alpha",
    "githubRepo": "",
    "releaseTag": "launcher-v0.0.4.a",
    "installerUrl": "http://45.146.81.41:27080/launcher/Accio.RP.Launcher_0.0.4_x64-setup.exe",
    "installerSha256": "0fb709e96b421595669e431ab520abd6bfd689369a0e5dae081c56598557da1d",
    "releaseNotes": [
      "Versao 0.0.4.a: apenas personagens aprovados e ativos aparecem para selecao e Play.",
      "Sincronia em tempo real + foco/pos-jogo para remover personagens deletados da lista.",
      "Splash screen inicial e identificadores atualizados para a versao 0.0.4.a."
    ]
  },
  "servers": {
    "production": {
      "id": "production",
      "label": "Accio RP · Oficial",
      "host": "45.146.81.41",
      "port": 27016,
      "filesBaseUrl": "http://45.146.81.41:27016",
      "staffOnly": false
    },
    "local": {
      "id": "local",
      "label": "Dev Local (127.0.0.1)",
      "host": "127.0.0.1",
      "port": 27016,
      "filesBaseUrl": "http://127.0.0.1:27016",
      "staffOnly": true
    }
  },
  "clientRuntime": {
    "arcanempVersion": "1.17.4",
    "frameworkVersion": "44.3.0",
    "archiveUrl": "http://45.146.81.41:27080/client/arcanemp-client-1.17.4.zip",
    "archiveSha256": "f7cc170f477d8db5445bc48878ae0990e607c9f8615e055face3adc69b0dcc1d",
    "requiredFiles": [
      {
        "path": "ArcaneMPLauncher.exe",
        "sha256": "cd71f1b29a6bc24db3ffcde411937e52071e66675f64a3324ae11cb7c802e3ef",
        "size": 6665216
      },
      {
        "path": "ArcaneMPClient.dll",
        "sha256": "e14d7710c4ba134c5b1e073d062f051e3c562c665fd7ff49c52973f0d24ee322",
        "size": 45476352
      },
      {
        "path": "files/paks/RemoteAvatar_P.pak",
        "sha256": "8132a6734d29cc77b3c5452c14b47afc064761539aea8da1e1ae40f7163341fe",
        "size": 339
      },
      {
        "path": "files/paks/RemoteAvatar_P.ucas",
        "sha256": "ff9005cc4446d603b568397c523c7e5f54de4726be48140672fc8eca31fb01c0",
        "size": 100976
      },
      {
        "path": "files/paks/RemoteAvatar_P.utoc",
        "sha256": "8d64d43a3d10611f1ea9ed0ab1852120bc83082900323a5dc3c013609d5fc4a8",
        "size": 1467
      }
    ]
  },
  "curseforgeMods": [
    {
      "modId": "1520949",
      "fileId": "9012969",
      "name": "Diagon Alley London & Knockturn Alley",
      "slug": "diagon-alley-london",
      "pluginName": "Sil_LondonDungeon",
      "folderName": "1520949_9012969",
      "requiredFile": "Sil_LondonDungeon.uplugin",
      "downloadUrl": "http://45.146.81.41:27080/mods/1520949_9012969.zip",
      "fallbackUrl": "",
      "sha256": "",
      "size": 168666547
    }
  ],
  "customPaks": [],
  "resources": {
    "serverVersion": "0.5.0",
    "count": 41,
    "items": [
      { "name": "hmp-activities", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-admin", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-audio", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-banking", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-beasts", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-blips", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-business", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-characters", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-core", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-doors", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-duels", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-emotes", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-express", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-houses", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-interact", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-inventory", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-jobs", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-lib", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-loot", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-mysql", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-npcs", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-progression", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-pvp", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-shops", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-spawn", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-spells", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-ui", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-webhooks", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-world", "version": "0.12.0", "kind": "hmp" },
      { "name": "hmp-worldstate", "version": "0.12.0", "kind": "hmp" },
      { "name": "viccs-admin", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-builder", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-characters", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-core", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-economy", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-needs", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-quests", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-sorting", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-spells", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-ui", "version": "1.0.0", "kind": "viccs" },
      { "name": "viccs-zones", "version": "1.0.0", "kind": "viccs" }
    ]
  }
}$manifest$::jsonb,
    now()
)
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- NOTÍCIAS OFICIAIS & CRISTAIS (CONTA GLOBAL SUPABASE)
-- ============================================================================

-- Helper seguro: extrai discord_id da sessão JWT autenticada via Supabase Auth
CREATE OR REPLACE FUNCTION public.current_auth_discord_id()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
    v_discord_id TEXT;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT COALESCE(
        (
            SELECT NULLIF(i.provider_id, '')
            FROM auth.identities i
            WHERE i.user_id = v_uid AND i.provider = 'discord'
            LIMIT 1
        ),
        NULLIF(u.raw_user_meta_data->>'provider_id', ''),
        NULLIF(u.raw_user_meta_data->>'sub', '')
    )
    INTO v_discord_id
    FROM auth.users u
    WHERE u.id = v_uid;

    RETURN v_discord_id;
END;
$$;

-- Helper seguro: verifica se o usuário autenticado tem cargo de Staff em user_roles
CREATE OR REPLACE FUNCTION public.is_auth_accio_staff()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_discord_id TEXT;
    v_role TEXT;
BEGIN
    v_discord_id := public.current_auth_discord_id();
    IF v_discord_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT role INTO v_role
    FROM public.user_roles
    WHERE discord_id = v_discord_id
    LIMIT 1;

    RETURN v_role IN ('mod', 'admin', 'super_admin');
END;
$$;

-- 9. TABELA accio_news (Feed sincronizado Site + Launcher)
CREATE TABLE IF NOT EXISTS public.accio_news (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    published_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    slug TEXT UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'comunicado' CHECK (category IN ('atualizacao', 'evento', 'loja', 'comunicado', 'manutencao')),
    summary TEXT NOT NULL,
    body TEXT NOT NULL,
    image_url TEXT,
    cta_label TEXT,
    cta_url TEXT,
    is_pinned BOOLEAN NOT NULL DEFAULT false,
    is_published BOOLEAN NOT NULL DEFAULT true,
    author_discord_id TEXT,
    author_name TEXT NOT NULL DEFAULT 'Direção ACCIO RP'
);

CREATE INDEX IF NOT EXISTS idx_accio_news_published ON public.accio_news(is_published, is_pinned DESC, published_at DESC);

ALTER TABLE public.accio_news ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published news" ON public.accio_news;
CREATE POLICY "Public read published news"
    ON public.accio_news
    FOR SELECT
    USING (is_published = true OR public.is_auth_accio_staff());

DROP POLICY IF EXISTS "Staff manage news" ON public.accio_news;

-- RPCs autenticadas para publicação/remoção de notícias por Staff
CREATE OR REPLACE FUNCTION public.upsert_accio_news(
    p_id UUID DEFAULT NULL,
    p_title TEXT DEFAULT NULL,
    p_category TEXT DEFAULT 'comunicado',
    p_summary TEXT DEFAULT NULL,
    p_body TEXT DEFAULT NULL,
    p_image_url TEXT DEFAULT NULL,
    p_cta_label TEXT DEFAULT NULL,
    p_cta_url TEXT DEFAULT NULL,
    p_is_pinned BOOLEAN DEFAULT false,
    p_is_published BOOLEAN DEFAULT true,
    p_slug TEXT DEFAULT NULL
)
RETURNS public.accio_news
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_discord_id TEXT;
    v_author_name TEXT;
    v_clean_category TEXT;
    v_clean_slug TEXT;
    v_row public.accio_news;
BEGIN
    IF NOT public.is_auth_accio_staff() THEN
        RAISE EXCEPTION 'Apenas membros da Staff podem publicar ou editar notícias.' USING ERRCODE = '42501';
    END IF;

    IF p_title IS NULL OR length(trim(p_title)) < 3 THEN
        RAISE EXCEPTION 'Título inválido.' USING ERRCODE = '22023';
    END IF;
    IF p_summary IS NULL OR length(trim(p_summary)) < 5 THEN
        RAISE EXCEPTION 'Resumo inválido.' USING ERRCODE = '22023';
    END IF;
    IF p_body IS NULL OR length(trim(p_body)) < 5 THEN
        RAISE EXCEPTION 'Conteúdo inválido.' USING ERRCODE = '22023';
    END IF;

    v_discord_id := public.current_auth_discord_id();
    SELECT COALESCE(discord_username, 'Staff ACCIO') INTO v_author_name
    FROM public.user_roles
    WHERE discord_id = v_discord_id
    LIMIT 1;

    v_clean_category := CASE
        WHEN p_category IN ('atualizacao', 'evento', 'loja', 'comunicado', 'manutencao') THEN p_category
        ELSE 'comunicado'
    END;

    v_clean_slug := NULLIF(trim(COALESCE(p_slug, '')), '');

    IF p_id IS NOT NULL THEN
        UPDATE public.accio_news
        SET
            updated_at = timezone('utc'::text, now()),
            title = trim(p_title),
            category = v_clean_category,
            summary = trim(p_summary),
            body = trim(p_body),
            image_url = NULLIF(trim(COALESCE(p_image_url, '')), ''),
            cta_label = NULLIF(trim(COALESCE(p_cta_label, '')), ''),
            cta_url = NULLIF(trim(COALESCE(p_cta_url, '')), ''),
            is_pinned = COALESCE(p_is_pinned, false),
            is_published = COALESCE(p_is_published, true),
            slug = COALESCE(v_clean_slug, slug)
        WHERE id = p_id
        RETURNING * INTO v_row;

        IF v_row.id IS NULL THEN
            RAISE EXCEPTION 'Notícia não encontrada para atualização.' USING ERRCODE = 'P0002';
        END IF;
        RETURN v_row;
    END IF;

    INSERT INTO public.accio_news (
        slug,
        title,
        category,
        summary,
        body,
        image_url,
        cta_label,
        cta_url,
        is_pinned,
        is_published,
        author_discord_id,
        author_name
    )
    VALUES (
        COALESCE(
            v_clean_slug,
            regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::text, 1, 6)
        ),
        trim(p_title),
        v_clean_category,
        trim(p_summary),
        trim(p_body),
        NULLIF(trim(COALESCE(p_image_url, '')), ''),
        NULLIF(trim(COALESCE(p_cta_label, '')), ''),
        NULLIF(trim(COALESCE(p_cta_url, '')), ''),
        COALESCE(p_is_pinned, false),
        COALESCE(p_is_published, true),
        v_discord_id,
        COALESCE(v_author_name, 'Staff ACCIO')
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_accio_news(p_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF NOT public.is_auth_accio_staff() THEN
        RAISE EXCEPTION 'Apenas membros da Staff podem remover notícias.' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.accio_news WHERE id = p_id;
    RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_accio_news(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_accio_news(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.delete_accio_news(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_accio_news(UUID) TO authenticated, service_role;

-- 10. CARTEIRA & LEDGER DE CRISTAIS (Moeda Premium Account-Wide; NUNCA converte em Galeões)
CREATE TABLE IF NOT EXISTS public.crystal_wallets (
    discord_id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    lifetime_purchased BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_purchased >= 0),
    lifetime_bonus BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_bonus >= 0),
    lifetime_spent BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_spent >= 0)
);

CREATE TABLE IF NOT EXISTS public.crystal_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    discord_id TEXT NOT NULL REFERENCES public.crystal_wallets(discord_id) ON DELETE RESTRICT,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('purchase', 'bonus', 'spend', 'refund', 'admin_adjustment')),
    amount BIGINT NOT NULL CHECK (amount <> 0),
    balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
    idempotency_key TEXT NOT NULL UNIQUE,
    reference_id TEXT,
    payment_provider TEXT,
    package_id TEXT,
    character_id BIGINT,
    item_sku TEXT,
    reason TEXT NOT NULL DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_crystal_ledger_discord_created ON public.crystal_ledger(discord_id, created_at DESC);

ALTER TABLE public.crystal_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crystal_ledger ENABLE ROW LEVEL SECURITY;

-- Somente leitura pelo próprio titular autenticado (ou service_role). Mutações diretas pelo cliente são estritamente bloqueadas.
DROP POLICY IF EXISTS "Owner read crystal wallet" ON public.crystal_wallets;
CREATE POLICY "Owner read crystal wallet"
    ON public.crystal_wallets
    FOR SELECT
    TO authenticated
    USING (discord_id = public.current_auth_discord_id());

DROP POLICY IF EXISTS "Owner read crystal ledger" ON public.crystal_ledger;
CREATE POLICY "Owner read crystal ledger"
    ON public.crystal_ledger
    FOR SELECT
    TO authenticated
    USING (discord_id = public.current_auth_discord_id());

-- Leitura segura da carteira do jogador autenticado (ou lookup autoritativo via service_role)
CREATE OR REPLACE FUNCTION public.get_crystal_wallet_summary(
    p_discord_id TEXT DEFAULT NULL,
    p_ledger_limit INTEGER DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_jwt_role TEXT;
    v_target_discord_id TEXT;
    v_wallet public.crystal_wallets;
    v_limit INTEGER;
    v_entries JSONB;
BEGIN
    v_jwt_role := COALESCE(current_setting('request.jwt.claim.role', true), '');
    IF v_jwt_role = 'service_role' AND p_discord_id IS NOT NULL AND length(trim(p_discord_id)) > 0 THEN
        v_target_discord_id := trim(p_discord_id);
    ELSE
        v_target_discord_id := public.current_auth_discord_id();
    END IF;

    IF v_target_discord_id IS NULL THEN
        RAISE EXCEPTION 'Sessão Discord não autenticada.' USING ERRCODE = '42501';
    END IF;

    v_limit := GREATEST(1, LEAST(50, COALESCE(p_ledger_limit, 15)));

    SELECT * INTO v_wallet
    FROM public.crystal_wallets
    WHERE discord_id = v_target_discord_id;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', l.id,
                'created_at', l.created_at,
                'entry_type', l.entry_type,
                'amount', l.amount,
                'balance_after', l.balance_after,
                'package_id', l.package_id,
                'character_id', l.character_id,
                'item_sku', l.item_sku,
                'reason', l.reason
            )
            ORDER BY l.created_at DESC
        ),
        '[]'::jsonb
    )
    INTO v_entries
    FROM (
        SELECT *
        FROM public.crystal_ledger
        WHERE discord_id = v_target_discord_id
        ORDER BY created_at DESC
        LIMIT v_limit
    ) l;

    RETURN jsonb_build_object(
        'discord_id', v_target_discord_id,
        'balance', COALESCE(v_wallet.balance, 0),
        'lifetime_purchased', COALESCE(v_wallet.lifetime_purchased, 0),
        'lifetime_bonus', COALESCE(v_wallet.lifetime_bonus, 0),
        'lifetime_spent', COALESCE(v_wallet.lifetime_spent, 0),
        'updated_at', v_wallet.updated_at,
        'recent_ledger', v_entries
    );
END;
$$;

-- Crédito idempotente de Cristais (somente service_role / webhook backend verificado)
CREATE OR REPLACE FUNCTION public.credit_crystals_idempotent(
    p_discord_id TEXT,
    p_amount BIGINT,
    p_idempotency_key TEXT,
    p_entry_type TEXT DEFAULT 'purchase',
    p_payment_provider TEXT DEFAULT NULL,
    p_package_id TEXT DEFAULT NULL,
    p_reference_id TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT 'Crédito de Cristais',
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing public.crystal_ledger;
    v_wallet public.crystal_wallets;
    v_next_balance BIGINT;
    v_ledger public.crystal_ledger;
BEGIN
    IF p_discord_id IS NULL OR length(trim(p_discord_id)) = 0 THEN
        RAISE EXCEPTION 'discord_id obrigatório.' USING ERRCODE = '22023';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Quantidade de Cristais deve ser positiva.' USING ERRCODE = '22023';
    END IF;
    IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 6 THEN
        RAISE EXCEPTION 'idempotency_key obrigatório.' USING ERRCODE = '22023';
    END IF;
    IF p_entry_type NOT IN ('purchase', 'bonus', 'refund', 'admin_adjustment') THEN
        RAISE EXCEPTION 'entry_type inválido para crédito.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_existing
    FROM public.crystal_ledger
    WHERE idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF v_existing.id IS NOT NULL THEN
        SELECT * INTO v_wallet FROM public.crystal_wallets WHERE discord_id = v_existing.discord_id;
        RETURN jsonb_build_object(
            'ok', true,
            'idempotent', true,
            'ledger_id', v_existing.id,
            'discord_id', v_existing.discord_id,
            'amount', v_existing.amount,
            'balance', COALESCE(v_wallet.balance, v_existing.balance_after)
        );
    END IF;

    INSERT INTO public.crystal_wallets (discord_id)
    VALUES (trim(p_discord_id))
    ON CONFLICT (discord_id) DO NOTHING;

    SELECT * INTO v_wallet
    FROM public.crystal_wallets
    WHERE discord_id = trim(p_discord_id)
    FOR UPDATE;

    v_next_balance := v_wallet.balance + p_amount;

    INSERT INTO public.crystal_ledger (
        discord_id,
        entry_type,
        amount,
        balance_after,
        idempotency_key,
        reference_id,
        payment_provider,
        package_id,
        reason,
        metadata
    )
    VALUES (
        trim(p_discord_id),
        p_entry_type,
        p_amount,
        v_next_balance,
        trim(p_idempotency_key),
        NULLIF(trim(COALESCE(p_reference_id, '')), ''),
        NULLIF(trim(COALESCE(p_payment_provider, '')), ''),
        NULLIF(trim(COALESCE(p_package_id, '')), ''),
        COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Crédito de Cristais'),
        COALESCE(p_metadata, '{}'::jsonb)
    )
    RETURNING * INTO v_ledger;

    UPDATE public.crystal_wallets
    SET
        balance = v_next_balance,
        lifetime_purchased = lifetime_purchased + CASE WHEN p_entry_type = 'purchase' THEN p_amount ELSE 0 END,
        lifetime_bonus = lifetime_bonus + CASE WHEN p_entry_type = 'bonus' THEN p_amount ELSE 0 END,
        updated_at = timezone('utc'::text, now())
    WHERE discord_id = trim(p_discord_id);

    RETURN jsonb_build_object(
        'ok', true,
        'idempotent', false,
        'ledger_id', v_ledger.id,
        'discord_id', v_ledger.discord_id,
        'amount', v_ledger.amount,
        'balance', v_next_balance
    );
END;
$$;

-- Débito autoritativo de Cristais no servidor ArcaneMP (nunca converte em Galeões)
CREATE OR REPLACE FUNCTION public.spend_crystals_authoritative(
    p_discord_id TEXT,
    p_amount BIGINT,
    p_idempotency_key TEXT,
    p_character_id BIGINT DEFAULT NULL,
    p_item_sku TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT 'Consumo autoritativo no servidor',
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing public.crystal_ledger;
    v_wallet public.crystal_wallets;
    v_next_balance BIGINT;
    v_ledger public.crystal_ledger;
    v_sku_lower TEXT;
BEGIN
    IF p_discord_id IS NULL OR length(trim(p_discord_id)) = 0 THEN
        RAISE EXCEPTION 'discord_id obrigatório.' USING ERRCODE = '22023';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Quantidade de Cristais deve ser positiva.' USING ERRCODE = '22023';
    END IF;
    IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 6 THEN
        RAISE EXCEPTION 'idempotency_key obrigatório.' USING ERRCODE = '22023';
    END IF;

    v_sku_lower := lower(COALESCE(p_item_sku, '') || ' ' || COALESCE(p_reason, ''));
    IF v_sku_lower ~ '(galleon|galeao|galeoes|galeões)' THEN
        RAISE EXCEPTION 'Cristais nunca podem ser convertidos em Galeões.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_existing
    FROM public.crystal_ledger
    WHERE idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF v_existing.id IS NOT NULL THEN
        SELECT * INTO v_wallet FROM public.crystal_wallets WHERE discord_id = v_existing.discord_id;
        RETURN jsonb_build_object(
            'ok', true,
            'idempotent', true,
            'ledger_id', v_existing.id,
            'discord_id', v_existing.discord_id,
            'spent', ABS(v_existing.amount),
            'balance', COALESCE(v_wallet.balance, v_existing.balance_after)
        );
    END IF;

    SELECT * INTO v_wallet
    FROM public.crystal_wallets
    WHERE discord_id = trim(p_discord_id)
    FOR UPDATE;

    IF v_wallet.discord_id IS NULL OR v_wallet.balance < p_amount THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'insufficient_crystals',
            'balance', COALESCE(v_wallet.balance, 0),
            'required', p_amount
        );
    END IF;

    v_next_balance := v_wallet.balance - p_amount;

    INSERT INTO public.crystal_ledger (
        discord_id,
        entry_type,
        amount,
        balance_after,
        idempotency_key,
        character_id,
        item_sku,
        reason,
        metadata
    )
    VALUES (
        trim(p_discord_id),
        'spend',
        -p_amount,
        v_next_balance,
        trim(p_idempotency_key),
        p_character_id,
        NULLIF(trim(COALESCE(p_item_sku, '')), ''),
        COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Consumo autoritativo no servidor'),
        COALESCE(p_metadata, '{}'::jsonb)
    )
    RETURNING * INTO v_ledger;

    UPDATE public.crystal_wallets
    SET
        balance = v_next_balance,
        lifetime_spent = lifetime_spent + p_amount,
        updated_at = timezone('utc'::text, now())
    WHERE discord_id = trim(p_discord_id);

    RETURN jsonb_build_object(
        'ok', true,
        'idempotent', false,
        'ledger_id', v_ledger.id,
        'discord_id', v_ledger.discord_id,
        'spent', p_amount,
        'balance', v_next_balance
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_crystal_wallet_summary(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_crystal_wallet_summary(TEXT, INTEGER) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.credit_crystals_idempotent(TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_crystals_idempotent(TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;
REVOKE ALL ON FUNCTION public.spend_crystals_authoritative(TEXT, BIGINT, TEXT, BIGINT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spend_crystals_authoritative(TEXT, BIGINT, TEXT, BIGINT, TEXT, TEXT, JSONB) TO service_role;

-- Publicação Realtime para Notícias e Carteira de Cristais
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'accio_news'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.accio_news;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'crystal_wallets'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.crystal_wallets;
    END IF;
END $$;

-- Nota de lançamento inicial (pode ser editada ou removida pela Staff no Painel ADM)
INSERT INTO public.accio_news (slug, title, category, summary, body, is_pinned, is_published, author_name)
VALUES (
    'edicao-inaugural-profeta-accio',
    'Crônicas de Hogwarts — Portal, Launcher e Cristais Sincronizados',
    'atualizacao',
    'Nova Identidade Visual Obsidian & Carmesim aplicada em todo o ecossistema e estreia oficial da central de Notícias e carteira de Cristais.',
    E'O ecossistema ACCIO Roleplay passa a operar com sincronização direta entre Portal Web, Launcher Oficial e servidor ArcaneMP.\n\n• Identidade Visual Unificada: superfícies Obsidian Slate (#0A0808), destaques Ouro Real (#D89B35) e tipografia editorial Cinzel + Plus Jakarta Sans em todas as interfaces.\n• Central de Notícias: comunicados, notas de atualização e eventos da comunidade passam a ser publicados em tempo real no site e no launcher.\n• Cristais da Conta: a moeda premium global da conta Discord fica vinculada ao Supabase com livro-razão auditável e nunca poderá ser convertida em Galeões no roleplay.',
    true,
    true,
    'Direção ACCIO RP'
)
ON CONFLICT (slug) DO NOTHING;

-- Bucket público para artefatos assinados do Auto-Update Tauri 2 (latest.json, .exe e .sig)
INSERT INTO storage.buckets (id, name, public)
VALUES ('launcher-updates', 'launcher-updates', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read launcher_updates" ON storage.objects;
CREATE POLICY "Public read launcher_updates"
    ON storage.objects
    FOR SELECT
    USING (bucket_id = 'launcher-updates');
