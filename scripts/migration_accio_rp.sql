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
