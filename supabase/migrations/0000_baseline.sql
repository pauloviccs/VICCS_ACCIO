-- ============================================================================
-- BASELINE READ-ONLY SNAPSHOT — Projeto ACCIO_Rp (siwjyavftankitbdagzo)
-- Capturado via Supabase MCP em 2026-12-17 (PostgreSQL 17.12)
-- Escopo: public.accio_news, auth/role helpers, RPCs de notícias, RLS,
-- Realtime e Storage (buckets/policies).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FUNÇÕES DE EXTRAÇÃO DE DISCORD ID & AUTORIZAÇÃO (estado real ao vivo)
-- ----------------------------------------------------------------------------
-- Nota: existem dois helpers equivalentes no schema public que resolvem o
-- discord_id do usuário autenticado via auth.uid() -> auth.identities
-- (provider = 'discord', provider_id) com fallback em auth.users.raw_user_meta_data.

CREATE OR REPLACE FUNCTION public.current_auth_discord_id()
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.current_discord_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
  SELECT COALESCE(
    (
      SELECT NULLIF(i.provider_id, '')
      FROM auth.identities i
      WHERE i.user_id = auth.uid() AND i.provider = 'discord'
      LIMIT 1
    ),
    (
      SELECT COALESCE(
        NULLIF(u.raw_user_meta_data->>'provider_id', ''),
        NULLIF(u.raw_user_meta_data->>'sub', '')
      )
      FROM auth.users u
      WHERE u.id = auth.uid()
    )
  );
$function$;

-- Já existente no banco ao vivo: restringe a ('admin', 'super_admin')
CREATE OR REPLACE FUNCTION public.is_accio_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    WHERE r.discord_id = public.current_discord_id()
      AND r.role IN ('admin', 'super_admin')
  );
$function$;

-- Usada atualmente pelas RPCs upsert_accio_news/delete_accio_news e RLS SELECT:
-- inclui ('mod', 'admin', 'super_admin')
CREATE OR REPLACE FUNCTION public.is_auth_accio_staff()
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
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
$function$;

-- ----------------------------------------------------------------------------
-- 2. TABELA public.accio_news (definição, constraints, índices e Realtime)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.accio_news (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    published_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    slug text,
    title text NOT NULL,
    category text NOT NULL DEFAULT 'comunicado'::text,
    summary text NOT NULL,
    body text NOT NULL,
    image_url text,
    cta_label text,
    cta_url text,
    is_pinned boolean NOT NULL DEFAULT false,
    is_published boolean NOT NULL DEFAULT true,
    author_discord_id text,
    author_name text NOT NULL DEFAULT 'Direção ACCIO RP'::text,
    CONSTRAINT accio_news_pkey PRIMARY KEY (id),
    CONSTRAINT accio_news_slug_key UNIQUE (slug),
    CONSTRAINT accio_news_category_check CHECK (
        category = ANY (ARRAY['atualizacao'::text, 'evento'::text, 'loja'::text, 'comunicado'::text, 'manutencao'::text])
    )
);

CREATE INDEX IF NOT EXISTS idx_accio_news_published
    ON public.accio_news USING btree (is_published, is_pinned DESC, published_at DESC);

-- Triggers em public.accio_news: nenhum trigger ativo no baseline.
-- Publicação supabase_realtime: public.accio_news incluída (junto com accio_settings,
-- character_applications, crystal_wallets, user_roles).

-- ----------------------------------------------------------------------------
-- 3. RLS & POLICIES DE public.accio_news
-- ----------------------------------------------------------------------------
ALTER TABLE public.accio_news ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published news" ON public.accio_news;
CREATE POLICY "Public read published news"
    ON public.accio_news
    AS PERMISSIVE
    FOR SELECT
    TO public
    USING ((is_published = true) OR is_auth_accio_staff());

-- Nota de baseline (gravação via information_schema.role_table_grants):
-- anon e authenticated possuem grants padrão na tabela (INSERT, UPDATE, DELETE, SELECT, etc.),
-- porém sem policies permissivas de INSERT/UPDATE/DELETE, mutações diretas são bloqueadas pela RLS.
-- Escrita ocorre exclusivamente via RPCs SECURITY DEFINER abaixo.

-- ----------------------------------------------------------------------------
-- 4. RPCs DE NOTÍCIAS (estado atual ao vivo)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_accio_news(
    p_id uuid DEFAULT NULL::uuid,
    p_title text DEFAULT NULL::text,
    p_category text DEFAULT 'comunicado'::text,
    p_summary text DEFAULT NULL::text,
    p_body text DEFAULT NULL::text,
    p_image_url text DEFAULT NULL::text,
    p_cta_label text DEFAULT NULL::text,
    p_cta_url text DEFAULT NULL::text,
    p_is_pinned boolean DEFAULT false,
    p_is_published boolean DEFAULT true,
    p_slug text DEFAULT NULL::text
)
RETURNS public.accio_news
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.delete_accio_news(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
BEGIN
    IF NOT public.is_auth_accio_staff() THEN
        RAISE EXCEPTION 'Apenas membros da Staff podem remover notícias.' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.accio_news WHERE id = p_id;
    RETURN FOUND;
END;
$function$;

-- Privilégios de execução das RPCs no baseline:
-- anon: false | authenticated: true | service_role: true
REVOKE ALL ON FUNCTION public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_accio_news(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_accio_news(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. STORAGE (buckets e policies em storage.objects no baseline)
-- ----------------------------------------------------------------------------
-- RLS ativa em storage.buckets (rowsecurity = true) e storage.objects (rowsecurity = true).
-- Buckets existentes ao vivo:
--   1. character_sheets (public = true, file_size_limit = 10485760, allowed_mime_types = ['application/pdf'])
--   2. launcher-updates (public = true, file_size_limit = NULL, allowed_mime_types = NULL)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('character_sheets', 'character_sheets', true, 10485760, ARRAY['application/pdf']),
    ('launcher-updates', 'launcher-updates', true, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Policies atuais em storage.objects:
--   - "Public read character_sheets"   (SELECT, roles={public}, qual: bucket_id = 'character_sheets')
--   - "Public upload character_sheets" (INSERT, roles={public}, with_check: bucket_id = 'character_sheets')
--   - "Public update character_sheets" (UPDATE, roles={public}, qual: bucket_id = 'character_sheets')
--   - "Public read launcher_updates"   (SELECT, roles={public}, qual: bucket_id = 'launcher-updates')

