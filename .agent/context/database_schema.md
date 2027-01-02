# Schema de Banco de Dados — VICCS Accio HL Server

> [!NOTE]
> Este documento será expandido conforme os resources forem desenvolvidos.
> A base inicial herda o schema do HMP Foundations (MySQL/MariaDB).

## Bancos de Dados

### 1. MySQL/MariaDB (Jogo — via `hmp-mysql` / Foundations v0.12.0)

Usado pelos resources do servidor para persistir dados de gameplay no schema `hogwartsmp` (`utf8mb4`).  
*(Ambiente local atual: XAMPP MariaDB `10.4.32` operando com todas as migrations; produção recomendada: MySQL `8.x` ou MariaDB `10.6+`.)*

#### Tabelas Ativas Criadas Automaticamente (37 tabelas, 17 migrations)

Gerenciadas por `hmp_schema_migrations` sem importação manual de DDL:

- **Core (`hmp-core`):** `hmp_accounts`, `hmp_account_identities`, `hmp_account_groups`, `hmp_account_metadata`, `hmp_characters`, `hmp_character_groups`, `hmp_character_metadata`
- **Casas (`hmp-houses`):** `hmp_house_memberships`, `hmp_house_membership_audit`, `hmp_house_standings`, `hmp_house_point_transactions`
- **Inventário & Bestas (`hmp-inventory`, `hmp-beasts`):** `hmp_inventory_items`, `hmp_inventory_containers`, `hmp_inventory_native`, `hmp_beast_bags`
- **Economia, Lojas, Empregos & Negócios (`hmp-banking`, `hmp-shops`, `hmp-jobs`, `hmp-business`):** `hmp_bank_accounts`, `hmp_bank_transactions`, `hmp_shop_stock`, `hmp_shop_transactions`, `hmp_job_employments`, `hmp_job_audit`, `hmp_business`, `hmp_business_shop`, `hmp_business_offer`, `hmp_business_audit`
- **Progressão, Mundo & Emotes (`hmp-progression`, `hmp-loot`, `hmp-worldstate`, `hmp-emotes`):** `hmp_progression_profiles`, `hmp_progression_talents`, `hmp_progression_rewards`, `hmp_progression_floo_flames`, `hmp_progression_field_guides`, `hmp_loot_takes`, `hmp_world_state`, `hmp_emote_aliases`
- **Administração (`hmp-admin`):** `hmp_admin_warnings`, `hmp_admin_bans`, `hmp_admin_audit`

#### Tabelas VICCS Ativas (71 tabelas — total de `108` tabelas no `hogwartsmp`)

*(Inclui na wave `14o`–`14r` as 3 tabelas de Sala Precisa em `viccs-housing`: `viccs_house_sanctuary_layouts`, `viccs_house_sanctuary_history`, `viccs_house_expansion_ops`, além das colunas opcionais `village_id`, `lot_id` e `door_*` via `ALTER TABLE` seguro em `viccs_houses`.)*

Criadas automaticamente pelos resources autorais no boot do servidor (`40` versões de migrations VICCS em `16` streams `MySQL.migrate` + `viccs_player_downed`, `viccs_economy_daily_mint`, `viccs_gringottes_{accounts,items,ops}` e `viccs_market_{listings,deliveries,trades,ops}` via `CREATE TABLE IF NOT EXISTS` + `17` migrations HMP = `57` versões; base Fase 2 consolidada em [`viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql) + incrementais [`viccs_accio_hogwartsmp_character_delete_sync_20261201.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql) e [`viccs_accio_builder_20261207.sql`](server/.agent/banco-de-dados/viccs_accio_builder_20261207.sql)):

- **`viccs-core` (`MySQL.migrate` v2 + `downedService.js`):**
  - `viccs_audit` (`id`, `resource`, `action`, `actor_character_id`, `actor_name`, `target_character_id`, `reason`, `before_json`, `after_json`, `created_at`)
  - `viccs_era_state` (`id`, `era_id`, `academic_year`, `headmaster`, `term`, `updated_at`)
  - `viccs_character_xp` [v2] (`character_id` PK, `xp`, `level`, `updated_at`)
  - `viccs_xp_ledger` [v2] (`id` PK, `character_id`, `source`, `reference_id`, `amount`, `reason`, `created_at` — idempotente por `character_id + source + reference_id`)
  - `viccs_player_downed` (`downedService.js`, estado persistido de desmaio com countdown `90s` e resolução automática ao expirar/desconectar)
- **`viccs-characters` (9 migrations):**
  - `viccs_character_profiles` (`character_id` PK, `supabase_application_id` UNIQUE via `idx_viccs_profiles_app_unique`, `deleted_application_id` [v6], `discord_id`, `full_name`, `birth_date`, `birth_place`, `blood_status`, `dormitory` [v4], `preferred_house` [v4], `academic_year`, `patronus`, `character_backstory` [LONGTEXT v2], `word_count` [v4], `house`, `secondary_house`, `hatstall`, `sorted_at`, `application_status` [v5], `application_reviewed_by` [v5], `application_reviewer_notes` [v5], `application_status_updated_at` [v5], `intro_completed`, `robes_house` [v3], `robes_applied` [v3], `deleted_at` [v6], `deleted_by` [v6], `deleted_reason` [v6], `created_at`, `updated_at`)
  - `viccs_character_wands` (`character_id` PK, `wood`, `core`, `length`, `flexibility`, `handle_id`, `ingame_style_id` [v7], `ingame_wood` [v7], `ingame_core` [v7], `ingame_length` [v7], `ingame_flexibility` [v7], `ollivanders_completed_at` [v7], `wand_look_json` [v9 — cor/textura `shaft`/`handle`, `scale`/`length` `0.5..2.0`], `chosen_at`, `updated_at`)
  - *(v8: colunas de preset/escala pós-criação de altura `Aluno 0.85x` / `Adulto 1.00x`; v9: `wand_look_json` server-authoritative para ArcaneMP `v1.21.1`.)*
- **`viccs-sorting` (3 migrations):**
  - `viccs_sorting_sessions` (`character_id` PK, `status`, `question_ids_json`, `option_tokens_json`, `current_index`, `scores_json`, `is_hatstall`, `primary_house`, `secondary_house`, `score_diff`, `preferred_house` [v2], `suggested_house` [v2], `player_choice` [v2], `started_at`, `completed_at`, `updated_at`)
  - `viccs_sorting_ceremonies` [v3] (cerimônias coletivas conduzidas pelo corpo docente no Salão Principal)
  - `viccs_sorting_ceremony_queue` [v3] (fila persistida, ordem, status por aluno, resultados minigame vs website e decisão final)
- **`viccs-classes` (3 migrations):**
  - `viccs_class_subjects`, `viccs_class_lessons` (`icon` e `archived` soft-delete em [v3]; reativação automática das `18` aulas se `activeCount === 0`), `viccs_class_offerings`, `viccs_class_enrollments`, `viccs_class_completions`, `viccs_class_makeups`, `viccs_class_teachers`, `viccs_class_learning_sessions`, `viccs_house_point_entries`
  - `viccs_character_professions` [v2] (profissão atribuída pelo F4 com auditoria)
- **`viccs-collectibles` (1 migration):**
  - `viccs_collectible_progress`, `viccs_challenge_claims`, `viccs_chest_claims`
- **`viccs-talents` (1 migration):**
  - `viccs_character_talents`, `viccs_talent_ledger`
- **`viccs-lifeskills` (1 migration):**
  - `viccs_lifeskill_progress`, `viccs_lifeskill_discoveries`, `viccs_lifeskill_ledger`, `viccs_lifeskill_furniture`
- **`viccs-economy` (`CREATE TABLE IF NOT EXISTS` em `server/service.js:418`, `server/gringottes-db.js` e `server/market-db.js`):**
  - `viccs_economy_daily_mint` (`character_id`, `day_key` PK composta, `minted`, `updated_at`)
  - `viccs_gringottes_accounts` (`character_id` PK, `opened_at`, `expansions_purchased`, `opened_by_npc_id`, `updated_at`)
  - `viccs_gringottes_items` (`id` PK, `character_id`, `item_key`, `source`, `item_id`, `variation`, `quantity`, `metadata_json`, `slot_index`, `created_at`, `updated_at` — UNIQUE `(character_id, item_key)`)
  - `viccs_gringottes_ops` (`idempotency_key` PK, `character_id`, `op_type`, `status`, `payload_json`, `error_code`, `created_at`, `updated_at` — idempotência/transferência atômica 2 fases)
  - `viccs_market_listings` (`id` PK, `seller_char_id`, `seller_name`, `item_key`, `source`, `item_id`, `variation`, `quantity`, `unit_price`, `total_price`, `currency`, `metadata`, `status`, `created_at`, `expires_at`, `closed_at` — escrow e order book)
  - `viccs_market_deliveries` (`id` PK, `recipient_char_id`, `kind`, `source`, `item_id`, `item_key`, `variation`, `quantity`, `galleons`, `reason`, `ref_listing_id`, `metadata`, `status`, `created_at`, `claimed_at`)
  - `viccs_market_trades` (`id` PK, `listing_id`, `seller_char_id`, `buyer_char_id`, `item_id`, `item_key`, `variation`, `quantity`, `unit_price`, `gross_total`, `fee_galleons`, `net_seller`, `currency`, `metadata`, `traded_at` — histórico e price discovery)
  - `viccs_market_ops` (`idempotency_key` PK, `character_id`, `op_type`, `status`, `error_code`, `payload`, `created_at`, `updated_at`)
- **`viccs-ui` (6 migrations) + `viccs-ui-keybinds` (1 migration):**
  - `viccs_hud_layouts` (`id`, `character_id`, `slot_index`, `slot_name`, `is_active`, `layout_json`, `updated_at` — até 5 slots nomeados por personagem)
  - `viccs_inventory_layouts` [v2] (`character_id` PK, `bonus_rows`, `bonus_weight_kg`, `placements_json`, `safe_pins_json`, `updated_at`)
  - `viccs_radial_bindings` [v3] (`character_id`, `slot_index` `4..8`, `item_key`, `item_id`, `item_source`, `variation`, `updated_at` — PK composta)
  - `viccs_hub_preferences` [v4, v6] (preferências do hub do menu de pausa por personagem + `system_prefs_json` [v6])
  - `viccs_problem_reports` [v4] (relatos de problema enviados pelo hub com rate-limit e auditoria)
  - `viccs_crosshair_presets` [v5] (até 12 presets de crosshair por personagem, código `ACCIO-XH1:...`)
  - `viccs_player_keybinds` [`viccs-ui-keybinds` v1] (atalhos remapeáveis e configurações de câmera por personagem)
- **`viccs-needs` (2 migrations):**
  - `viccs_character_needs` (`character_id` PK, `hunger`, `thirst`, `mana`, `max_mana`, `shield` [v2], `updated_at`)
- **`viccs-quests` (2 migrations):**
  - `viccs_character_terms` (`character_id` PK, `account_id`, `terms_version`, `accepted_at`)
  - `viccs_character_quests` (`character_id` PK, `stage`, `q1_completed_at`, `q2_completed_at`, `q3_completed_at`, `portkey_used_at`, `updated_at`)
  - `viccs_quests` [v2] (catálogo editável de quests da equipe, incl. seed idempotente `onboarding_diagon`)
  - `viccs_character_quest_steps` [v2] (progresso granular e recompensas por etapa)
- **`viccs-spells` (3 migrations):**
  - `viccs_character_spells` (`character_id`, `spell_id`, `source`, `learned_at`)
  - `viccs_character_spell_slots` (`character_id` PK, `slot_1`..`slot_5`, `active_loadout_index` [v3], `updated_at`)
  - `viccs_character_spell_loadouts` [v2] (`character_id`, `loadout_index`, `slot_1`..`slot_4`, `updated_at` — 4 conjuntos I–IV persistentes)
- **`viccs-builder` (3 migrations):**
  - `viccs_world_props` (`prop_id` PK, `catalog_id`, `label`, `model_path`, `pos_x..z`, `rot_pitch/yaw/roll`, `scale_x..z`, `map_id`, `area_id`, `virtual_world`, `cell_x/cell_y`, `collision`, `locked`, `group_id`, `draw_distance`, `source_level_key` [v2], `rev`, `deleted_at`)
  - `viccs_world_level_overrides` [v2] (`override_key` PK, `action`, `prop_id`, `level_name`, `mesh_path`, `actor_name`, `pos_x..z`, `updated_by`, `deleted_at`, `created_at`, `updated_at`)
  - `viccs_world_npcs` (`npc_id` PK, `name`, `engine`, `model_id`, `pos_x..z`, `yaw`, `map_id`, `virtual_world`, `cell_x/cell_y`, `enabled`, `definition_json`, `rev`, `deleted_at`)
  - `viccs_npc_dialogues` (`dialogue_id` PK, `label`, `definition_json`, `rev`, `deleted_at`)
  - `viccs_dialogue_claims` (`character_id`, `dialogue_id`, `option_id`, `claim_count`, `last_claimed_at` — PK composta)
  - `viccs_npc_shops` [v3] (`shop_id` PK, `label`, `description`, `currency`, `npc_id`, `enabled`, `definition_json`, `rev`, `created_by`, `updated_by`, `deleted_at`, `created_at`, `updated_at`)
- **`viccs-admin` (3 migrations: `viccs-admin-builder-gate` v1 + `viccs-admin-blips` v1..v2):**
  - `viccs_builder_access_requests` (`id` PK, `account_id`, `player_id`, `account_name`, `character_id`, `character_name`, `house_label`, `role_key`, `role_label`, `requested_pin`, `reason`, `status`, `reviewed_by`, `reviewed_at`, `created_at`)
  - `viccs_map_blips` (`id` PK, `label`, `description`, `category` [v2], `icon`, `color`, `area_id`, `x`, `y`, `z`, `radius_cm`, `audience`, `enabled`, `created_by`, `updated_at`)
- **`viccs-zones` (1 migration):**
  - `viccs_zones` (`zone_id` PK, `label`, `type`, `enabled`, `virtual_world`, `floor_id`, `min_z`, `max_z`, `definition_json`, `updated_by`, `created_at`, `updated_at`)
- **`viccs-housing` (`CREATE TABLE IF NOT EXISTS` em `server/database.js` — `7` tabelas):**
  - `viccs_houses`, `viccs_house_members`, `viccs_house_layouts`, `viccs_house_inventory`, `viccs_house_storage_items`, `viccs_house_ops`, `viccs_house_seasons`

#### Tabelas VICCS Custom (Fases 3–4 — A criar)

```sql
-- Sistema de Magia
spells_learned (character_id, spell_id, mastery_level, learned_at)
spell_cooldowns (character_id, spell_id, available_at)

-- Progressão Acadêmica
academic_progress (character_id, subject_id, level, xp, grade)
class_attendance (id, character_id, class_id, attended_at, performance)

-- Missões
quest_progress (character_id, quest_id, stage, started_at, data)
quest_completions (id, character_id, quest_id, completed_at, rewards_given)

-- Crafting
recipes_known (character_id, recipe_id, discovered_at)
crafting_log (id, character_id, recipe_id, success, crafted_at)

-- Habitações
player_housing (id, character_id, location_id, furniture_data, unlocked_at)

-- Social
relationships (id, character_a, character_b, type, level, created_at)
owl_mail (id, from_character, to_character, subject, body, sent_at, read)

-- Beasts
beast_collection (id, character_id, beast_type, name, bonding_level, captured_at)
vivarium_state (character_id, vivarium_id, layout_data)
```

### 2. Supabase PostgreSQL (Plataforma — ACCIO_Rp)

> **Projeto Oficial:** `ACCIO_Rp` (ID/Ref: `siwjyavftankitbdagzo`)  
> **Organização:** `VICCS` (`viccssupabase0@gmail.com`)  
> **Região:** `sa-east-1` (São Paulo, Brasil) | **PostgreSQL:** 17.12

Usado pela plataforma web para pré-registro de pioneiros, admissão ministerial, gerenciamento de permissões RBAC, sincronização em tempo real e armazenamento de documentos em PDF.

#### Tabelas de Produção Ativas

```sql
-- 1. Candidaturas de Whitelist & Criação de Personagem
CREATE TABLE public.character_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_number BIGINT NOT NULL UNIQUE, -- Sequencial automático (#ACCIO-0001, #ACCIO-0002...)
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    discord_id TEXT NOT NULL,
    discord_username TEXT NOT NULL,
    discord_avatar TEXT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    birth_place TEXT NOT NULL,
    blood_status TEXT NOT NULL,       -- 'pure-blood', 'half-blood', 'muggle-born'
    dormitory TEXT NOT NULL DEFAULT 'wizard', -- 'witch', 'wizard'
    preferred_house TEXT NOT NULL,    -- 'gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'
    wand_wood TEXT NOT NULL,
    wand_core TEXT NOT NULL,          -- Pena de Fênix, Fibra de Coração de Dragão, etc.
    wand_length TEXT NOT NULL,        -- Ex: 11 polegadas
    wand_flexibility TEXT NOT NULL,   -- Flexível, Firme, Rígida, etc.
    wand_handle TEXT NOT NULL,        -- 11 famílias canônicas de Hogwarts Legacy
    patronus TEXT,
    character_backstory TEXT NOT NULL,-- Mínimo 3.000 palavras
    word_count INTEGER NOT NULL DEFAULT 0,
    rp_experience TEXT,
    rules_accepted BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'revision_requested', 'deleted'
    reviewer_notes TEXT,
    reviewed_by TEXT,
    pdf_url TEXT,                     -- Link público do pergaminho em PDF
    sorted_house TEXT,                -- Sincronizado pelo servidor após Chapéu Seletor
    secondary_house TEXT,
    is_hatstall BOOLEAN NOT NULL DEFAULT false,
    sorted_at TIMESTAMPTZ,
    game_character_id BIGINT,
    last_game_character_id BIGINT,    -- Último ID no jogo antes da exclusão sincronizada
    deleted_at TIMESTAMPTZ,
    deleted_by TEXT,
    deleted_reason TEXT,
    webhook_notified_status TEXT,     -- Deduplicação atômica de webhooks Discord
    webhook_notified_at TIMESTAMPTZ
);
-- RPCs de Webhook/Sincronia/Exclusão:
-- claim_application_webhook_dispatch(UUID, TEXT), release_application_webhook_dispatch(UUID, TEXT, TEXT), list_pending_status_webhooks(INTEGER)
-- soft_delete_character_application(UUID, TEXT), mark_character_application_deleted_by_server(UUID, BIGINT, TEXT, TEXT)

-- Índices ativos:
-- idx_character_applications_registration_number (registration_number UNIQUE)
-- idx_character_applications_discord_id (discord_id)
-- idx_character_applications_status (status)
-- idx_character_applications_created_at (created_at DESC)
-- idx_character_applications_deleted_at (deleted_at) WHERE deleted_at IS NOT NULL

-- 2. Configurações Globais & Realtime (Cronômetro Apple, Manifesto do Launcher, Fases)
CREATE TABLE public.accio_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
-- Chaves padrão:
-- • 'countdown_timer' (target_date, days, hours, minutes, seconds)
-- • 'launcher_manifest' (schemaVersion, launcher v0.0.10.a / semver 0.0.10, mantido em 1.20.3.0.0.12o sem BOM com 47 resources, clientRuntime ArcaneMP 1.20.3 · FW 46.1.0, updated_at 2026-12-31 03:49:08.415204+00; pacote cumulativo 1.20.3.0.0.14c sem BOM preparado em .agent/vps/updates/1.20.3.0.0.14c/launcher/manifest.v1.20.3.prepared.json com 16 mods CurseForge, rollback pre_14c)

-- 3. Controle de Acesso Baseado em Cargos (RBAC)
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_number BIGINT NOT NULL UNIQUE, -- Sequencial automático (#ACCIO-0001, #ACCIO-0002...)
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    discord_id TEXT NOT NULL UNIQUE,
    discord_username TEXT NOT NULL,
    discord_avatar TEXT,
    role TEXT NOT NULL DEFAULT 'user', -- 'user', 'student', 'mod', 'admin', 'super_admin'
    assigned_by TEXT DEFAULT 'Sistema'
);

-- 4. Ponte Segura Jogo <-> Site (Anti-Spoofing Tickets & Códigos Direct Connect)
CREATE TABLE public.server_join_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash TEXT NOT NULL UNIQUE,
    discord_id TEXT NOT NULL,
    application_id UUID REFERENCES public.character_applications(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.server_link_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,        -- Ex.: ACCIO-A1B2C3D4
    discord_id TEXT NOT NULL,
    application_id UUID REFERENCES public.character_applications(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- RLS ativado sem políticas para anon/authenticated (acesso exclusivo via service_role).
-- RPCs autenticadas (SECURITY DEFINER):
-- • public.issue_server_link_code(p_application_id UUID DEFAULT NULL, p_force_new BOOLEAN DEFAULT false) (30 min de validade)
-- • public.issue_server_join_ticket(p_application_id UUID DEFAULT NULL) (5 min de validade, emite ticket único SHA-256 para o Accio RP Launcher Click-n-Play)

-- 5. Notícias Oficiais & Carteira Global de Cristais (migrations 20261217063910, 20261217064010 & 20261217103000)
CREATE TABLE public.accio_news (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    published_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    slug TEXT UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'comunicado', -- 'atualizacao', 'evento', 'loja', 'comunicado', 'manutencao'
    summary TEXT NOT NULL,
    body TEXT NOT NULL,                          -- Derivado server-side de body_doc (ou legado v1)
    body_doc JSONB,                              -- Documento Tiptap/ProseMirror JSON validado por allowlist (<= 262.144 bytes)
    body_version INTEGER NOT NULL DEFAULT 1 CHECK (body_version IN (1, 2)),
    image_url TEXT,
    cover_alt TEXT,
    cta_label TEXT,
    cta_url TEXT,
    is_pinned BOOLEAN NOT NULL DEFAULT false,
    is_published BOOLEAN NOT NULL DEFAULT true,
    author_discord_id TEXT,
    author_name TEXT NOT NULL DEFAULT 'Direção ACCIO RP'
);

CREATE TABLE public.crystal_wallets (
    discord_id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    lifetime_purchased BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_purchased >= 0),
    lifetime_bonus BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_bonus >= 0),
    lifetime_spent BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_spent >= 0)
);

CREATE TABLE public.crystal_ledger (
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
-- RLS: leitura restrita ao dono (crystal_wallets/crystal_ledger) e public/staff via is_auth_accio_staff() (accio_news); zero mutação direta pelo cliente.
-- Migrations versionadas em supabase/migrations/: 0000_baseline.sql e 20261217103000_accio_news_rich_body.sql (+ testes em supabase/tests/accio_news_rich_body.test.sql).
-- RPCs SECURITY DEFINER:
-- • public.upsert_accio_news(...) [14 params incl. p_body_doc/p_body_version/p_cover_alt] / public.delete_accio_news(UUID) -> authenticated (somente admin/super_admin via public.is_accio_admin()) + service_role; validador allowlist recursivo (validate_accio_news_doc) + derivação de body no servidor
-- • public.get_crystal_wallet_summary(TEXT, INTEGER) -> authenticated (titular) + service_role
-- • public.credit_crystals_idempotent(...) / public.spend_crystals_authoritative(...) -> exclusivo service_role (bloqueia conversão para Galeões)

-- 6. Envio de Log do Cliente & Rate Limit Server-Side (migrations 20261229123000 & 20261229124600)
CREATE TABLE public.client_log_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    discord_id TEXT NOT NULL,
    discord_username TEXT NOT NULL,
    title TEXT NOT NULL,               -- CHECK char_length(btrim(title)) BETWEEN 1 AND 100
    description TEXT NOT NULL,         -- CHECK char_length(btrim(description)) BETWEEN 1 AND 500
    file_name TEXT NOT NULL,
    original_size_bytes BIGINT NOT NULL DEFAULT 0,
    uploaded_size_bytes BIGINT NOT NULL DEFAULT 0,
    compressed BOOLEAN NOT NULL DEFAULT false,
    truncated BOOLEAN NOT NULL DEFAULT false,
    launcher_version TEXT NOT NULL DEFAULT '',
    client_version TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'sent', 'failed'
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
-- Índices: idx_client_log_submissions_user_created, idx_client_log_submissions_user_sent (parcial status='sent')
-- RLS ativado sem policies para anon/authenticated (zero acesso direto do cliente).
-- RPCs SECURITY DEFINER (exclusivo service_role):
-- • public.reserve_client_log_submission(...) -> pg_advisory_xact_lock + rate limit 1 envio/5 min por user_id
-- • public.finalize_client_log_submission(UUID, TEXT, TEXT) -> marca 'sent' ou 'failed' (erro não consome rate limit)
-- • public.get_client_log_webhook_url() -> lê 'DISCORD_SUPPORT_LOG_WEBHOOK_URL' criptografado no Supabase Vault (0.3.2)
-- Edge Function: submit-client-log (v2 ACTIVE, verify_jwt: true, supabase/functions/submit-client-log/index.ts)
```

#### Storage Buckets (Supabase Storage)

- **`character_sheets`** (Público, limite de 10 MB, `application/pdf`): Fichas de matrícula em PDF.
- **`launcher-updates`** (Público, leitura `Public read launcher_updates`): Artefatos assinados do Tauri 2 Updater (`latest.json` em **`0.0.10`**, `Accio_RP_Launcher_0.0.10_x64-setup.exe` `9.227.611` B SHA-256 `4f2dc58f…`, `.sig` `452` B; versões `0.0.5`–`0.0.9` preservadas para rollback).
- **`accio-news-media`** (Público para leitura, limite de 5 MB, `image/webp`, `image/png`, `image/jpeg`): Mídia das notícias diagramadas; upload/update/delete restritos a `admin`/`super_admin` via `public.is_accio_admin()`.

#### Segurança (RLS) & Publicações Realtime

- **RLS Ativo:** Mutações diretas em `crystal_wallets`, `crystal_ledger` e `accio_news` bloqueadas para `anon`/`authenticated`; leituras protegidas por política.
- **Publicação `supabase_realtime`:** Ativa para `accio_settings`, `user_roles`, `character_applications`, `accio_news` e `crystal_wallets`.

## Convenções

- **Nomes de tabelas**: snake_case, plural
- **PKs**: `id` (INT AUTO_INCREMENT ou UUID)
- **FKs**: `{entidade}_id` referenciando a PK da tabela
- **Timestamps**: `created_at`, `updated_at` com DEFAULT CURRENT_TIMESTAMP
- **Soft deletes**: campo `deleted_at` NULLABLE quando necessário
- **JSON data**: tipo TEXT com JSON serializado para dados flexíveis (appearance, furniture, layout)
