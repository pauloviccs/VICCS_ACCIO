-- ============================================================================
-- MIGRATION: accio_news_rich_body
-- Projeto: ACCIO_Rp (siwjyavftankitbdagzo)
-- Objetivo:
--   1. Adicionar body_doc (ProseMirror/Tiptap JSONB), body_version e cover_alt
--      em public.accio_news de forma aditiva, idempotente e retrocompatível.
--   2. Criar bucket accio-news-media (leitura pública do publicado, escrita só
--      admin/super_admin via public.is_accio_admin(), 5 MB, webp/png/jpeg).
--   3. Atualizar upsert_accio_news v2 e delete_accio_news para autorização
--      exclusiva via public.is_accio_admin(), validação recursiva estrita da
--      allowlist v2 e derivação de body no servidor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EVOLUÇÃO ADITIVA DA TABELA public.accio_news (sem alterar dados legados)
-- ----------------------------------------------------------------------------
ALTER TABLE public.accio_news
    ADD COLUMN IF NOT EXISTS body_doc jsonb,
    ADD COLUMN IF NOT EXISTS body_version integer NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS cover_alt text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'accio_news_body_doc_size'
          AND conrelid = 'public.accio_news'::regclass
    ) THEN
        ALTER TABLE public.accio_news
            ADD CONSTRAINT accio_news_body_doc_size
            CHECK (body_doc IS NULL OR pg_column_size(body_doc) <= 262144);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'accio_news_body_version_check'
          AND conrelid = 'public.accio_news'::regclass
    ) THEN
        ALTER TABLE public.accio_news
            ADD CONSTRAINT accio_news_body_version_check
            CHECK (body_version IN (1, 2));
    END IF;
END $$;

-- Defesa em profundidade: clientes só leem via RLS SELECT; escrita apenas via RPC SECURITY DEFINER.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.accio_news FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.accio_news TO anon, authenticated;

-- Mantém policy de leitura existente ("Public read published news") usando is_auth_accio_staff()
-- para que mod/admin/super_admin continuem lendo rascunhos, enquanto anônimos veem apenas is_published = true.
DROP POLICY IF EXISTS "Public read published news" ON public.accio_news;
CREATE POLICY "Public read published news"
    ON public.accio_news
    AS PERMISSIVE
    FOR SELECT
    TO public
    USING ((is_published = true) OR public.is_auth_accio_staff());

-- ----------------------------------------------------------------------------
-- 2. HELPERS DE VALIDAÇÃO DE URLs & ALLOWLIST DO DOCUMENTO (v2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_valid_accio_https_url(p_url text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
    SELECT p_url IS NOT NULL
       AND length(p_url) BETWEEN 10 AND 2048
       AND p_url ~ '^https://[^\s<>"''`]+$'
       AND p_url !~ E'[\\x01-\\x1F\\x7F]';
$$;

CREATE OR REPLACE FUNCTION public.is_valid_accio_news_media_url(p_url text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
    SELECT p_url IS NOT NULL
       AND length(p_url) BETWEEN 70 AND 512
       AND p_url !~ '\.\.'
       AND p_url !~ E'[\\x01-\\x1F\\x7F\\s?#]'
       AND p_url ~ '^https://siwjyavftankitbdagzo\.supabase\.co/storage/v1/object/public/accio-news-media/[A-Za-z0-9/_-]+\.(webp|png|jpg|jpeg)$';
$$;

CREATE OR REPLACE FUNCTION public._walk_accio_news_node(
    p_node jsonb,
    p_depth integer,
    p_parent_type text,
    INOUT io_node_count integer,
    INOUT io_image_count integer,
    INOUT io_text_chars integer,
    INOUT io_plain_text text
)
RETURNS record
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
    v_type text;
    v_attrs jsonb;
    v_content jsonb;
    v_marks jsonb;
    v_key text;
    v_child jsonb;
    v_mark jsonb;
    v_mark_type text;
    v_mark_attrs jsonb;
    v_text text;
    v_align text;
    v_tone text;
    v_src text;
    v_alt text;
    v_caption text;
    v_layout text;
    v_href text;
    v_block_text text;
    v_child_idx integer := 0;
BEGIN
    IF p_depth > 8 THEN
        RAISE EXCEPTION 'Documento excede a profundidade máxima permitida (8 níveis).' USING ERRCODE = '22023';
    END IF;

    IF p_node IS NULL OR jsonb_typeof(p_node) <> 'object' THEN
        RAISE EXCEPTION 'Nó inválido no documento: objeto JSON esperado.' USING ERRCODE = '22023';
    END IF;

    io_node_count := io_node_count + 1;
    IF io_node_count > 500 THEN
        RAISE EXCEPTION 'Documento excede o limite máximo de 500 nós.' USING ERRCODE = '22023';
    END IF;

    FOR v_key IN SELECT jsonb_object_keys(p_node)
    LOOP
        IF v_key NOT IN ('type', 'attrs', 'content', 'text', 'marks') THEN
            RAISE EXCEPTION 'Propriedade não permitida no nó ("%").', v_key USING ERRCODE = '22023';
        END IF;
    END LOOP;

    v_type := p_node->>'type';
    IF v_type IS NULL THEN
        RAISE EXCEPTION 'Nó sem atributo "type".' USING ERRCODE = '22023';
    END IF;

    -- Validação hierárquica (pai -> filho)
    IF p_parent_type IS NULL THEN
        IF v_type <> 'doc' THEN
            RAISE EXCEPTION 'Raiz do documento deve ser do tipo "doc" (recebido: "%").', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF p_parent_type = 'doc' THEN
        IF v_type NOT IN ('paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'horizontalRule', 'codeBlock', 'callout', 'imageFigure') THEN
            RAISE EXCEPTION 'Bloco "%" não permitido na raiz do documento.', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF p_parent_type IN ('bulletList', 'orderedList') THEN
        IF v_type <> 'listItem' THEN
            RAISE EXCEPTION 'Listas aceitam apenas nós "listItem" (recebido: "%").', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF p_parent_type IN ('listItem', 'blockquote') THEN
        IF v_type NOT IN ('paragraph', 'bulletList', 'orderedList') THEN
            RAISE EXCEPTION 'Bloco "%" não permitido dentro de "%".', v_type, p_parent_type USING ERRCODE = '22023';
        END IF;
    ELSIF p_parent_type = 'callout' THEN
        IF v_type <> 'paragraph' THEN
            RAISE EXCEPTION 'Callout aceita apenas blocos "paragraph" (recebido: "%").', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF p_parent_type IN ('paragraph', 'heading', 'codeBlock') THEN
        IF v_type <> 'text' THEN
            RAISE EXCEPTION 'Nó "%" aceita apenas nós inline "text" (recebido: "%").', p_parent_type, v_type USING ERRCODE = '22023';
        END IF;
    ELSE
        RAISE EXCEPTION 'Nó "%" não pode conter filhos.', p_parent_type USING ERRCODE = '22023';
    END IF;

    v_attrs := p_node->'attrs';
    IF v_attrs IS NOT NULL AND jsonb_typeof(v_attrs) NOT IN ('object', 'null') THEN
        RAISE EXCEPTION 'Atributos inválidos no nó "%".', v_type USING ERRCODE = '22023';
    END IF;

    -- Validação específica de cada tipo da allowlist
    IF v_type IN ('doc', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'horizontalRule', 'codeBlock', 'text') THEN
        IF v_attrs IS NOT NULL AND jsonb_typeof(v_attrs) = 'object' AND EXISTS (SELECT 1 FROM jsonb_object_keys(v_attrs)) THEN
            RAISE EXCEPTION 'Nó "%" não aceita atributos personalizados.', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF v_type = 'paragraph' THEN
        IF v_attrs IS NOT NULL AND jsonb_typeof(v_attrs) = 'object' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_attrs)
            LOOP
                IF v_key <> 'align' THEN
                    RAISE EXCEPTION 'Atributo "%" não permitido em paragraph.', v_key USING ERRCODE = '22023';
                END IF;
            END LOOP;
            IF v_attrs ? 'align' AND jsonb_typeof(v_attrs->'align') <> 'null' THEN
                v_align := v_attrs->>'align';
                IF jsonb_typeof(v_attrs->'align') <> 'string' OR v_align NOT IN ('left', 'center', 'right', 'justify') THEN
                    RAISE EXCEPTION 'Alinhamento inválido em paragraph ("%").', COALESCE(v_align, 'null') USING ERRCODE = '22023';
                END IF;
            END IF;
        END IF;
    ELSIF v_type = 'heading' THEN
        IF v_attrs IS NULL OR jsonb_typeof(v_attrs) <> 'object' THEN
            RAISE EXCEPTION 'Heading exige atributo "level" (2 ou 3).' USING ERRCODE = '22023';
        END IF;
        FOR v_key IN SELECT jsonb_object_keys(v_attrs)
        LOOP
            IF v_key <> 'level' THEN
                RAISE EXCEPTION 'Atributo "%" não permitido em heading.', v_key USING ERRCODE = '22023';
            END IF;
        END LOOP;
        IF jsonb_typeof(v_attrs->'level') <> 'number' OR (v_attrs->>'level') NOT IN ('2', '3') THEN
            RAISE EXCEPTION 'Nível de heading inválido (permitido apenas 2 ou 3).' USING ERRCODE = '22023';
        END IF;
    ELSIF v_type = 'callout' THEN
        IF v_attrs IS NULL OR jsonb_typeof(v_attrs) <> 'object' THEN
            RAISE EXCEPTION 'Callout exige atributo "tone".' USING ERRCODE = '22023';
        END IF;
        FOR v_key IN SELECT jsonb_object_keys(v_attrs)
        LOOP
            IF v_key <> 'tone' THEN
                RAISE EXCEPTION 'Atributo "%" não permitido em callout.', v_key USING ERRCODE = '22023';
            END IF;
        END LOOP;
        v_tone := v_attrs->>'tone';
        IF jsonb_typeof(v_attrs->'tone') <> 'string' OR v_tone NOT IN ('info', 'aviso', 'loja') THEN
            RAISE EXCEPTION 'Tom de callout inválido ("%"; permitido: info, aviso, loja).', COALESCE(v_tone, 'null') USING ERRCODE = '22023';
        END IF;
    ELSIF v_type = 'imageFigure' THEN
        IF v_attrs IS NULL OR jsonb_typeof(v_attrs) <> 'object' THEN
            RAISE EXCEPTION 'imageFigure exige atributos src, alt e layout.' USING ERRCODE = '22023';
        END IF;
        FOR v_key IN SELECT jsonb_object_keys(v_attrs)
        LOOP
            IF v_key NOT IN ('src', 'alt', 'caption', 'layout', 'widthPct') THEN
                RAISE EXCEPTION 'Atributo "%" não permitido em imageFigure.', v_key USING ERRCODE = '22023';
            END IF;
        END LOOP;

        IF jsonb_typeof(v_attrs->'src') <> 'string' THEN
            RAISE EXCEPTION 'imageFigure exige "src" em texto.' USING ERRCODE = '22023';
        END IF;
        v_src := trim(v_attrs->>'src');
        IF NOT public.is_valid_accio_news_media_url(v_src) THEN
            RAISE EXCEPTION 'URL de imagem fora do bucket oficial accio-news-media.' USING ERRCODE = '22023';
        END IF;

        IF jsonb_typeof(v_attrs->'alt') <> 'string' THEN
            RAISE EXCEPTION 'Toda imagem exige texto alternativo ("alt") obrigatório.' USING ERRCODE = '22023';
        END IF;
        v_alt := trim(v_attrs->>'alt');
        IF char_length(v_alt) < 1 OR char_length(v_alt) > 300 THEN
            RAISE EXCEPTION 'Texto alternativo ("alt") deve ter entre 1 e 300 caracteres.' USING ERRCODE = '22023';
        END IF;

        v_caption := NULL;
        IF v_attrs ? 'caption' AND jsonb_typeof(v_attrs->'caption') <> 'null' THEN
            IF jsonb_typeof(v_attrs->'caption') <> 'string' THEN
                RAISE EXCEPTION 'Legenda ("caption") inválida.' USING ERRCODE = '22023';
            END IF;
            v_caption := trim(v_attrs->>'caption');
            IF char_length(v_caption) > 400 THEN
                RAISE EXCEPTION 'Legenda da imagem excede 400 caracteres.' USING ERRCODE = '22023';
            END IF;
        END IF;

        IF jsonb_typeof(v_attrs->'layout') <> 'string' THEN
            RAISE EXCEPTION 'Layout da imagem é obrigatório.' USING ERRCODE = '22023';
        END IF;
        v_layout := v_attrs->>'layout';
        IF v_layout NOT IN ('full', 'wide', 'center', 'left', 'right') THEN
            RAISE EXCEPTION 'Layout de imagem inválido ("%").', v_layout USING ERRCODE = '22023';
        END IF;

        IF v_layout IN ('center', 'left', 'right') THEN
            IF NOT (v_attrs ? 'widthPct')
               OR jsonb_typeof(v_attrs->'widthPct') <> 'number'
               OR (v_attrs->>'widthPct') NOT IN ('40', '50', '60') THEN
                RAISE EXCEPTION 'Layouts center/left/right exigem widthPct em (40, 50, 60).' USING ERRCODE = '22023';
            END IF;
        ELSE
            IF v_attrs ? 'widthPct' AND jsonb_typeof(v_attrs->'widthPct') <> 'null' THEN
                RAISE EXCEPTION 'widthPct é permitido apenas nos layouts center, left e right.' USING ERRCODE = '22023';
            END IF;
        END IF;

        io_image_count := io_image_count + 1;
        IF io_image_count > 30 THEN
            RAISE EXCEPTION 'Documento excede o limite máximo de 30 imagens.' USING ERRCODE = '22023';
        END IF;

        IF v_caption IS NOT NULL AND char_length(v_caption) > 0 THEN
            io_plain_text := io_plain_text || format(E'\n\n[Imagem: %s — %s]', v_alt, v_caption);
        ELSE
            io_plain_text := io_plain_text || format(E'\n\n[Imagem: %s]', v_alt);
        END IF;
    END IF;

    -- Nó de texto e marcas inline
    IF v_type = 'text' THEN
        IF p_node ? 'content' AND jsonb_typeof(p_node->'content') <> 'null' THEN
            RAISE EXCEPTION 'Nó "text" não pode possuir content.' USING ERRCODE = '22023';
        END IF;
        IF NOT (p_node ? 'text') OR jsonb_typeof(p_node->'text') <> 'string' THEN
            RAISE EXCEPTION 'Nó "text" deve possuir campo textual.' USING ERRCODE = '22023';
        END IF;
        v_text := p_node->>'text';
        io_text_chars := io_text_chars + char_length(v_text);
        IF io_text_chars > 50000 THEN
            RAISE EXCEPTION 'Documento excede o limite máximo de 50.000 caracteres.' USING ERRCODE = '22023';
        END IF;

        v_marks := p_node->'marks';
        IF v_marks IS NOT NULL AND jsonb_typeof(v_marks) <> 'null' THEN
            IF jsonb_typeof(v_marks) <> 'array' THEN
                RAISE EXCEPTION 'Campo "marks" inválido em nó text.' USING ERRCODE = '22023';
            END IF;
            IF p_parent_type = 'codeBlock' AND jsonb_array_length(v_marks) > 0 THEN
                RAISE EXCEPTION 'Blocos de código não aceitam marcas inline.' USING ERRCODE = '22023';
            END IF;
            FOR v_mark IN SELECT jsonb_array_elements(v_marks)
            LOOP
                IF jsonb_typeof(v_mark) <> 'object' THEN
                    RAISE EXCEPTION 'Marca inválida no nó text.' USING ERRCODE = '22023';
                END IF;
                FOR v_key IN SELECT jsonb_object_keys(v_mark)
                LOOP
                    IF v_key NOT IN ('type', 'attrs') THEN
                        RAISE EXCEPTION 'Propriedade "%" não permitida em marca.', v_key USING ERRCODE = '22023';
                    END IF;
                END LOOP;
                v_mark_type := v_mark->>'type';
                IF v_mark_type IS NULL OR v_mark_type NOT IN ('bold', 'italic', 'strike', 'code', 'underline', 'highlight', 'link') THEN
                    RAISE EXCEPTION 'Marca "%" não permitida pela allowlist.', COALESCE(v_mark_type, 'null') USING ERRCODE = '22023';
                END IF;

                v_mark_attrs := v_mark->'attrs';
                IF v_mark_type = 'link' THEN
                    IF v_mark_attrs IS NULL OR jsonb_typeof(v_mark_attrs) <> 'object' THEN
                        RAISE EXCEPTION 'Marca "link" exige atributo "href".' USING ERRCODE = '22023';
                    END IF;
                    FOR v_key IN SELECT jsonb_object_keys(v_mark_attrs)
                    LOOP
                        IF v_key <> 'href' THEN
                            RAISE EXCEPTION 'Atributo "%" não permitido em link.', v_key USING ERRCODE = '22023';
                        END IF;
                    END LOOP;
                    IF jsonb_typeof(v_mark_attrs->'href') <> 'string' THEN
                        RAISE EXCEPTION 'URL do link deve ser string.' USING ERRCODE = '22023';
                    END IF;
                    v_href := trim(v_mark_attrs->>'href');
                    IF NOT public.is_valid_accio_https_url(v_href) THEN
                        RAISE EXCEPTION 'Link inválido: apenas URLs https:// seguras são permitidas.' USING ERRCODE = '22023';
                    END IF;
                ELSE
                    IF v_mark_attrs IS NOT NULL AND jsonb_typeof(v_mark_attrs) = 'object' AND EXISTS (SELECT 1 FROM jsonb_object_keys(v_mark_attrs)) THEN
                        RAISE EXCEPTION 'Marca "%" não aceita atributos personalizados.', v_mark_type USING ERRCODE = '22023';
                    END IF;
                END IF;
            END LOOP;
        END IF;

        io_plain_text := io_plain_text || v_text;
        RETURN;
    END IF;

    IF v_type = 'horizontalRule' THEN
        IF p_node ? 'content' AND jsonb_typeof(p_node->'content') <> 'null' THEN
            RAISE EXCEPTION 'horizontalRule não pode conter filhos.' USING ERRCODE = '22023';
        END IF;
        io_plain_text := io_plain_text || E'\n\n---';
        RETURN;
    END IF;

    IF v_type = 'imageFigure' THEN
        IF p_node ? 'content' AND jsonb_typeof(p_node->'content') <> 'null' THEN
            RAISE EXCEPTION 'imageFigure não pode conter filhos.' USING ERRCODE = '22023';
        END IF;
        RETURN;
    END IF;

    -- Nós com filhos (content)
    v_content := p_node->'content';
    IF v_type IN ('doc', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'callout') THEN
        IF v_content IS NULL OR jsonb_typeof(v_content) <> 'array' OR jsonb_array_length(v_content) = 0 THEN
            RAISE EXCEPTION 'Bloco "%" não pode ser vazio.', v_type USING ERRCODE = '22023';
        END IF;
    ELSIF v_content IS NOT NULL AND jsonb_typeof(v_content) NOT IN ('array', 'null') THEN
        RAISE EXCEPTION 'Campo "content" inválido no bloco "%".', v_type USING ERRCODE = '22023';
    END IF;

    IF v_content IS NOT NULL AND jsonb_typeof(v_content) = 'array' THEN
        FOR v_child IN SELECT jsonb_array_elements(v_content)
        LOOP
            v_child_idx := v_child_idx + 1;
            v_block_text := '';

            SELECT r.io_node_count, r.io_image_count, r.io_text_chars, r.io_plain_text
            INTO io_node_count, io_image_count, io_text_chars, v_block_text
            FROM public._walk_accio_news_node(
                v_child,
                p_depth + 1,
                v_type,
                io_node_count,
                io_image_count,
                io_text_chars,
                ''
            ) AS r;

            v_block_text := trim(both E'\n' from v_block_text);
            IF char_length(v_block_text) > 0 THEN
                IF v_type = 'doc' THEN
                    io_plain_text := CASE
                        WHEN char_length(io_plain_text) = 0 THEN v_block_text
                        ELSE io_plain_text || E'\n\n' || v_block_text
                    END;
                ELSIF v_type = 'bulletList' THEN
                    io_plain_text := CASE
                        WHEN char_length(io_plain_text) = 0 THEN '• ' || v_block_text
                        ELSE io_plain_text || E'\n• ' || v_block_text
                    END;
                ELSIF v_type = 'orderedList' THEN
                    io_plain_text := CASE
                        WHEN char_length(io_plain_text) = 0 THEN v_child_idx::text || '. ' || v_block_text
                        ELSE io_plain_text || E'\n' || v_child_idx::text || '. ' || v_block_text
                    END;
                ELSIF v_type IN ('listItem', 'blockquote', 'callout') THEN
                    io_plain_text := CASE
                        WHEN char_length(io_plain_text) = 0 THEN v_block_text
                        ELSE io_plain_text || E'\n' || v_block_text
                    END;
                ELSE
                    io_plain_text := io_plain_text || v_block_text;
                END IF;
            END IF;
        END LOOP;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_accio_news_doc(p_doc jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
    v_node_count integer := 0;
    v_image_count integer := 0;
    v_text_chars integer := 0;
    v_plain_text text := '';
BEGIN
    IF p_doc IS NULL OR jsonb_typeof(p_doc) <> 'object' THEN
        RAISE EXCEPTION 'body_doc inválido: documento JSON esperado.' USING ERRCODE = '22023';
    END IF;

    IF pg_column_size(p_doc) > 262144 THEN
        RAISE EXCEPTION 'body_doc excede o tamanho máximo de 256 KB.' USING ERRCODE = '22023';
    END IF;

    SELECT r.io_node_count, r.io_image_count, r.io_text_chars, r.io_plain_text
    INTO v_node_count, v_image_count, v_text_chars, v_plain_text
    FROM public._walk_accio_news_node(p_doc, 1, NULL, 0, 0, 0, '') AS r;

    v_plain_text := trim(v_plain_text);
    IF char_length(v_plain_text) < 1 THEN
        RAISE EXCEPTION 'O documento precisa conter texto ou imagem com descrição.' USING ERRCODE = '22023';
    END IF;

    RETURN v_plain_text;
END;
$$;

REVOKE ALL ON FUNCTION public._walk_accio_news_node(jsonb, integer, text, integer, integer, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._walk_accio_news_node(jsonb, integer, text, integer, integer, integer, text) TO service_role;

REVOKE ALL ON FUNCTION public.validate_accio_news_doc(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_accio_news_doc(jsonb) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. RPCs ATUALIZADAS (escrita exclusiva admin/super_admin via is_accio_admin)
-- ----------------------------------------------------------------------------
-- Remove a assinatura antiga (11 args) e eventual assinatura v2 (14 args) para
-- evitar ambiguidade de sobrecarga no PostgREST e garantir idempotência.
DROP FUNCTION IF EXISTS public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text);
DROP FUNCTION IF EXISTS public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text, jsonb, integer, text);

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
    p_slug text DEFAULT NULL::text,
    p_body_doc jsonb DEFAULT NULL::jsonb,
    p_body_version integer DEFAULT 1,
    p_cover_alt text DEFAULT NULL::text
)
RETURNS public.accio_news
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
    v_discord_id text;
    v_author_name text;
    v_clean_category text;
    v_clean_slug text;
    v_clean_image_url text;
    v_clean_cover_alt text;
    v_clean_cta_label text;
    v_clean_cta_url text;
    v_body_version integer;
    v_final_body text;
    v_final_doc jsonb;
    v_row public.accio_news;
BEGIN
    -- (a) Autorização estrita: apenas admin / super_admin (mod NÃO publica nem edita)
    IF NOT public.is_accio_admin() THEN
        RAISE EXCEPTION 'Apenas administradores (admin/super_admin) podem publicar ou editar notícias.' USING ERRCODE = '42501';
    END IF;

    IF p_title IS NULL OR length(trim(p_title)) < 3 THEN
        RAISE EXCEPTION 'Título inválido (mínimo 3 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF p_summary IS NULL OR length(trim(p_summary)) < 5 THEN
        RAISE EXCEPTION 'Resumo inválido (mínimo 5 caracteres).' USING ERRCODE = '22023';
    END IF;

    v_clean_image_url := NULLIF(trim(COALESCE(p_image_url, '')), '');
    v_clean_cover_alt := NULLIF(trim(COALESCE(p_cover_alt, '')), '');
    v_clean_cta_label := NULLIF(trim(COALESCE(p_cta_label, '')), '');
    v_clean_cta_url := NULLIF(trim(COALESCE(p_cta_url, '')), '');

    IF v_clean_image_url IS NOT NULL AND NOT public.is_valid_accio_news_media_url(v_clean_image_url) THEN
        RAISE EXCEPTION 'Imagem de capa deve apontar para o bucket oficial accio-news-media.' USING ERRCODE = '22023';
    END IF;
    IF v_clean_cover_alt IS NOT NULL AND length(v_clean_cover_alt) > 300 THEN
        RAISE EXCEPTION 'Texto alternativo da capa excede 300 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_clean_cta_url IS NOT NULL AND NOT public.is_valid_accio_https_url(v_clean_cta_url) THEN
        RAISE EXCEPTION 'URL do botão CTA deve iniciar com https:// válido.' USING ERRCODE = '22023';
    END IF;

    -- (b) Validação do documento e (c) derivação do body no servidor
    v_body_version := COALESCE(p_body_version, CASE WHEN p_body_doc IS NOT NULL THEN 2 ELSE 1 END);
    IF v_body_version NOT IN (1, 2) THEN
        RAISE EXCEPTION 'body_version inválido (permitido: 1 ou 2).' USING ERRCODE = '22023';
    END IF;

    IF v_body_version = 2 THEN
        IF p_body_doc IS NULL THEN
            RAISE EXCEPTION 'body_doc é obrigatório quando body_version = 2.' USING ERRCODE = '22023';
        END IF;
        IF v_clean_image_url IS NOT NULL AND v_clean_cover_alt IS NULL THEN
            RAISE EXCEPTION 'Texto alternativo da capa (cover_alt) é obrigatório quando há imagem de capa.' USING ERRCODE = '22023';
        END IF;
        v_final_body := public.validate_accio_news_doc(p_body_doc);
        v_final_doc := p_body_doc;
    ELSE
        IF p_body_doc IS NOT NULL THEN
            RAISE EXCEPTION 'body_doc não pode ser enviado com body_version = 1.' USING ERRCODE = '22023';
        END IF;
        IF p_body IS NULL OR length(trim(p_body)) < 5 THEN
            RAISE EXCEPTION 'Conteúdo inválido (mínimo 5 caracteres).' USING ERRCODE = '22023';
        END IF;
        v_final_body := trim(p_body);
        v_final_doc := NULL;
    END IF;

    v_discord_id := public.current_discord_id();
    SELECT COALESCE(discord_username, 'Admin ACCIO') INTO v_author_name
    FROM public.user_roles
    WHERE discord_id = v_discord_id
    LIMIT 1;

    v_clean_category := CASE
        WHEN p_category IN ('atualizacao', 'evento', 'loja', 'comunicado', 'manutencao') THEN p_category
        ELSE 'comunicado'
    END;

    v_clean_slug := NULLIF(trim(COALESCE(p_slug, '')), '');

    -- (d) Upsert
    IF p_id IS NOT NULL THEN
        UPDATE public.accio_news
        SET
            updated_at = timezone('utc'::text, now()),
            title = trim(p_title),
            category = v_clean_category,
            summary = trim(p_summary),
            body = v_final_body,
            body_doc = v_final_doc,
            body_version = v_body_version,
            image_url = v_clean_image_url,
            cover_alt = v_clean_cover_alt,
            cta_label = v_clean_cta_label,
            cta_url = v_clean_cta_url,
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
        body_doc,
        body_version,
        image_url,
        cover_alt,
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
        v_final_body,
        v_final_doc,
        v_body_version,
        v_clean_image_url,
        v_clean_cover_alt,
        v_clean_cta_label,
        v_clean_cta_url,
        COALESCE(p_is_pinned, false),
        COALESCE(p_is_published, true),
        v_discord_id,
        COALESCE(v_author_name, 'Admin ACCIO')
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_accio_news(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
BEGIN
    IF NOT public.is_accio_admin() THEN
        RAISE EXCEPTION 'Apenas administradores (admin/super_admin) podem remover notícias.' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.accio_news WHERE id = p_id;
    RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text, jsonb, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_accio_news(uuid, text, text, text, text, text, text, text, boolean, boolean, text, jsonb, integer, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_accio_news(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_accio_news(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. BUCKET STORAGE accio-news-media & POLICIES
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'accio-news-media',
    'accio-news-media',
    true,
    5242880,
    ARRAY['image/webp', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Leitura na API storage.objects: staff lê tudo (incl. rascunhos em prévia);
-- público/anon só lê objetos vinculados a notícias com is_published = true.
DROP POLICY IF EXISTS "Public read published accio_news_media" ON storage.objects;
CREATE POLICY "Public read published accio_news_media"
    ON storage.objects
    FOR SELECT
    TO public
    USING (
        bucket_id = 'accio-news-media'
        AND (
            public.is_auth_accio_staff()
            OR EXISTS (
                SELECT 1
                FROM public.accio_news n
                WHERE n.is_published = true
                  AND (
                      (n.image_url IS NOT NULL AND strpos(n.image_url, '/accio-news-media/' || storage.objects.name) > 0)
                      OR (n.body_doc IS NOT NULL AND strpos(n.body_doc::text, '/accio-news-media/' || storage.objects.name) > 0)
                  )
            )
        )
    );

-- Escrita estrita para admin/super_admin (caminho AAAA/MM/<uuid>.<ext>)
DROP POLICY IF EXISTS "Admin upload accio_news_media" ON storage.objects;
CREATE POLICY "Admin upload accio_news_media"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'accio-news-media'
        AND public.is_accio_admin()
        AND name ~ '^[0-9]{4}/(0[1-9]|1[0-2])/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg|jpeg)$'
    );

DROP POLICY IF EXISTS "Admin update accio_news_media" ON storage.objects;
CREATE POLICY "Admin update accio_news_media"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (bucket_id = 'accio-news-media' AND public.is_accio_admin())
    WITH CHECK (bucket_id = 'accio-news-media' AND public.is_accio_admin());

DROP POLICY IF EXISTS "Admin delete accio_news_media" ON storage.objects;
CREATE POLICY "Admin delete accio_news_media"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (bucket_id = 'accio-news-media' AND public.is_accio_admin());
