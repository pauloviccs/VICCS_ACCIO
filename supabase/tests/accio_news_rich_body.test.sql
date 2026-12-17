-- ============================================================================
-- TESTES SQL — accio_news_rich_body (transacional com ROLLBACK obrigatório)
-- Executar APÓS aplicar 20261217103000_accio_news_rich_body.sql.
-- Não persiste nenhum dado de teste no banco.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    v_admin_uid uuid := gen_random_uuid();
    v_mod_uid   uuid := gen_random_uuid();
    v_user_uid  uuid := gen_random_uuid();

    v_admin_discord text := '999000000000000001';
    v_mod_discord   text := '999000000000000002';
    v_user_discord  text := '999000000000000003';

    v_valid_img text := 'https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/accio-news-media/2026/12/11111111-1111-4111-8111-111111111111.webp';
    v_valid_doc jsonb;
    v_pub_row public.accio_news;
    v_draft_row public.accio_news;
    v_count integer;
    v_big_content jsonb := '[]'::jsonb;
    v_i integer;
BEGIN
    -- 1. Criar identidades e cargos isolados dentro da transação
    INSERT INTO auth.users (id, aud, role, raw_user_meta_data, created_at, updated_at)
    VALUES
        (v_admin_uid, 'authenticated', 'authenticated', jsonb_build_object('provider_id', v_admin_discord), now(), now()),
        (v_mod_uid,   'authenticated', 'authenticated', jsonb_build_object('provider_id', v_mod_discord),   now(), now()),
        (v_user_uid,  'authenticated', 'authenticated', jsonb_build_object('provider_id', v_user_discord),  now(), now());

    INSERT INTO public.user_roles (discord_id, discord_username, role, assigned_by)
    VALUES
        (v_admin_discord, 'test_admin_news', 'admin', 'sql_test'),
        (v_mod_discord,   'test_mod_news',   'mod',   'sql_test'),
        (v_user_discord,  'test_user_news',  'user',  'sql_test');

    v_valid_doc := jsonb_build_object(
        'type', 'doc',
        'content', jsonb_build_array(
            jsonb_build_object(
                'type', 'paragraph',
                'attrs', jsonb_build_object('align', 'left'),
                'content', jsonb_build_array(
                    jsonb_build_object('type', 'text', 'text', 'Abertura oficial '),
                    jsonb_build_object(
                        'type', 'text',
                        'marks', jsonb_build_array(
                            jsonb_build_object('type', 'bold'),
                            jsonb_build_object('type', 'highlight')
                        ),
                        'text', 'Season 1'
                    ),
                    jsonb_build_object(
                        'type', 'text',
                        'marks', jsonb_build_array(
                            jsonb_build_object('type', 'link', 'attrs', jsonb_build_object('href', 'https://acciorp.com/regras'))
                        ),
                        'text', ' (leia as regras)'
                    )
                )
            ),
            jsonb_build_object(
                'type', 'imageFigure',
                'attrs', jsonb_build_object(
                    'src', v_valid_img,
                    'alt', 'Salão Principal iluminado',
                    'caption', 'Cerimônia de abertura',
                    'layout', 'right',
                    'widthPct', 50
                )
            ),
            jsonb_build_object(
                'type', 'callout',
                'attrs', jsonb_build_object('tone', 'info'),
                'content', jsonb_build_array(
                    jsonb_build_object(
                        'type', 'paragraph',
                        'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Aviso importante da direção.'))
                    )
                )
            )
        )
    );

    -- ------------------------------------------------------------------------
    -- TESTE 1: Admin publica notícia rica válida + rascunho + upload storage
    -- ------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_uid::text, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;

    SELECT * INTO v_pub_row FROM public.upsert_accio_news(
        p_id := NULL,
        p_title := 'Teste Notícia Rica Publicada',
        p_category := 'atualizacao',
        p_summary := 'Resumo de teste para validar body_doc v2.',
        p_body := NULL,
        p_image_url := v_valid_img,
        p_cta_label := 'Ver Portal',
        p_cta_url := 'https://acciorp.com',
        p_is_pinned := false,
        p_is_published := true,
        p_slug := 'teste-sql-rich-pub-' || substr(gen_random_uuid()::text, 1, 6),
        p_body_doc := v_valid_doc,
        p_body_version := 2,
        p_cover_alt := 'Capa do Salão Principal'
    );

    IF v_pub_row.body_version <> 2 OR v_pub_row.body_doc IS NULL OR v_pub_row.body NOT LIKE '%Abertura oficial Season 1%' THEN
        RAISE EXCEPTION 'FALHA TESTE 1: body derivado ou body_version incorretos.';
    END IF;

    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('accio-news-media', '2026/12/11111111-1111-4111-8111-111111111111.webp');

    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('accio-news-media', '2026/12/22222222-2222-4222-8222-222222222222.webp');

    SELECT * INTO v_draft_row FROM public.upsert_accio_news(
        p_id := NULL,
        p_title := 'Teste Rascunho Privado',
        p_category := 'comunicado',
        p_summary := 'Resumo de rascunho invisível para anon.',
        p_body := 'Texto de rascunho legado.',
        p_is_published := false,
        p_slug := 'teste-sql-draft-' || substr(gen_random_uuid()::text, 1, 6),
        p_body_doc := NULL,
        p_body_version := 1
    );

    -- ------------------------------------------------------------------------
    -- TESTE 2: Mod é recusado na escrita (RPC e Storage), mas lê rascunho no SELECT
    -- ------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.sub', v_mod_uid::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_mod_uid::text, 'role', 'authenticated')::text, true);

    SELECT count(*) INTO v_count FROM public.accio_news WHERE id = v_draft_row.id;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA TESTE 2a: mod deveria conseguir ler rascunho no SELECT.';
    END IF;

    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Tentativa Mod',
            p_summary := 'Resumo mod proibido',
            p_body := 'Conteúdo mod proibido'
        );
        RAISE EXCEPTION 'FALHA TESTE 2b: mod conseguiu chamar upsert_accio_news.';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        PERFORM public.delete_accio_news(v_pub_row.id);
        RAISE EXCEPTION 'FALHA TESTE 2c: mod conseguiu chamar delete_accio_news.';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        INSERT INTO storage.objects (bucket_id, name)
        VALUES ('accio-news-media', '2026/12/33333333-3333-4333-8333-333333333333.webp');
        RAISE EXCEPTION 'FALHA TESTE 2d: mod conseguiu subir imagem em accio-news-media.';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- ------------------------------------------------------------------------
    -- TESTE 3: Anon só lê publicado e objetos publicados; rascunho invisível
    -- ------------------------------------------------------------------------
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '{"role":"anon"}'::text, true);
    SET LOCAL ROLE anon;

    SELECT count(*) INTO v_count FROM public.accio_news WHERE id = v_pub_row.id;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA TESTE 3a: anon deveria ler notícia publicada.';
    END IF;

    SELECT count(*) INTO v_count FROM public.accio_news WHERE id = v_draft_row.id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA TESTE 3b: anon NÃO deveria ler rascunho.';
    END IF;

    SELECT count(*) INTO v_count
    FROM storage.objects
    WHERE bucket_id = 'accio-news-media'
      AND name = '2026/12/11111111-1111-4111-8111-111111111111.webp';
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA TESTE 3c: anon deveria ver imagem de notícia publicada.';
    END IF;

    SELECT count(*) INTO v_count
    FROM storage.objects
    WHERE bucket_id = 'accio-news-media'
      AND name = '2026/12/22222222-2222-4222-8222-222222222222.webp';
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA TESTE 3d: anon NÃO deveria ver imagem não vinculada a notícia publicada.';
    END IF;

    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Anon hack',
            p_summary := 'Anon tentando escrever',
            p_body := 'Corpo proibido'
        );
        RAISE EXCEPTION 'FALHA TESTE 3e: anon conseguiu executar upsert_accio_news.';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- ------------------------------------------------------------------------
    -- TESTE 4: Admin tentando enviar docs fora da allowlist deve falhar
    -- ------------------------------------------------------------------------
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_uid::text, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;

    -- 4a: Nó proibido (iframe / table / script)
    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Teste Nó Proibido',
            p_summary := 'Resumo de teste negativo',
            p_body_version := 2,
            p_body_doc := '{"type":"doc","content":[{"type":"iframe","attrs":{"src":"https://evil.com"}}]}'::jsonb
        );
        RAISE EXCEPTION 'FALHA TESTE 4a: nó iframe foi aceito.';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- 4b: Link javascript:
    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Teste XSS Link',
            p_summary := 'Resumo de teste negativo',
            p_body_version := 2,
            p_body_doc := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"clique","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}'::jsonb
        );
        RAISE EXCEPTION 'FALHA TESTE 4b: href javascript: foi aceito.';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- 4c: Highlight com cor livre
    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Teste Highlight Cor Livre',
            p_summary := 'Resumo de teste negativo',
            p_body_version := 2,
            p_body_doc := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"cor","marks":[{"type":"highlight","attrs":{"color":"#ff00ff"}}]}]}]}'::jsonb
        );
        RAISE EXCEPTION 'FALHA TESTE 4c: highlight com cor livre foi aceito.';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- 4d: Imagem externa fora do bucket accio-news-media
    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Teste Imagem Externa',
            p_summary := 'Resumo de teste negativo',
            p_body_version := 2,
            p_body_doc := '{"type":"doc","content":[{"type":"imageFigure","attrs":{"src":"https://evil.com/banner.png","alt":"Externa","layout":"full"}}]}'::jsonb
        );
        RAISE EXCEPTION 'FALHA TESTE 4d: imagem externa foi aceita.';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- 4e: Documento excedendo limite de 500 nós
    FOR v_i IN 1..505 LOOP
        v_big_content := v_big_content || jsonb_build_array('{"type":"horizontalRule"}'::jsonb);
    END LOOP;
    BEGIN
        PERFORM public.upsert_accio_news(
            p_title := 'Teste Limite Nós',
            p_summary := 'Resumo de teste negativo',
            p_body_version := 2,
            p_body_doc := jsonb_build_object('type', 'doc', 'content', v_big_content)
        );
        RAISE EXCEPTION 'FALHA TESTE 4e: documento com >500 nós foi aceito.';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    RESET ROLE;
    RAISE NOTICE 'TODOS OS TESTES SQL (accio_news_rich_body) PASSARAM COM SUCESSO.';
END $$;

ROLLBACK;
