-- ============================================================================
-- ACCIO ROLEPLAY (ARCANE MP) — INCREMENTAL MIGRATION (MariaDB / MySQL)
-- Escopo: Sincronizacao bidirecional de exclusao de personagens
-- Data: 2026-12-01
-- Banco alvo: hogwartsmp
-- ============================================================================

-- 1. Colunas de rastreio de exclusao na tabela `viccs_character_profiles`
--    Mantemos historico de auditoria liberando `supabase_application_id`
--    (indice unico) ao mover o UUID para `deleted_application_id`.
ALTER TABLE `viccs_character_profiles`
    ADD COLUMN IF NOT EXISTS `deleted_application_id` varchar(64) DEFAULT NULL AFTER `supabase_application_id`,
    ADD COLUMN IF NOT EXISTS `deleted_at` timestamp NULL DEFAULT NULL AFTER `robes_applied`,
    ADD COLUMN IF NOT EXISTS `deleted_by` varchar(120) DEFAULT NULL AFTER `deleted_at`,
    ADD COLUMN IF NOT EXISTS `deleted_reason` text DEFAULT NULL AFTER `deleted_by`;

CREATE INDEX IF NOT EXISTS `idx_viccs_profiles_deleted_app`
    ON `viccs_character_profiles` (`deleted_application_id`);

CREATE INDEX IF NOT EXISTS `idx_viccs_profiles_deleted_at`
    ON `viccs_character_profiles` (`deleted_at`);

-- 2. Reconciliar perfis cujo personagem ja foi marcado como 'deleted' em `hmp_characters`
UPDATE `viccs_character_profiles` p
INNER JOIN `hmp_characters` c ON c.`id` = p.`character_id`
SET
    p.`deleted_application_id` = COALESCE(p.`deleted_application_id`, p.`supabase_application_id`),
    p.`supabase_application_id` = NULL,
    p.`application_status` = 'deleted',
    p.`house` = NULL,
    p.`secondary_house` = NULL,
    p.`hatstall` = 0,
    p.`robes_house` = NULL,
    p.`robes_applied` = 0,
    p.`deleted_at` = COALESCE(p.`deleted_at`, c.`deleted_at`, CURRENT_TIMESTAMP()),
    p.`deleted_by` = COALESCE(p.`deleted_by`, 'In-Game Cleanup'),
    p.`deleted_reason` = COALESCE(p.`deleted_reason`, 'Personagem deletado no jogo')
WHERE c.`status` = 'deleted'
  AND (p.`deleted_at` IS NULL OR p.`supabase_application_id` IS NOT NULL OR p.`application_status` <> 'deleted');

-- 3. Remover registros orfaos de varinha, sessao de chapeu e casa de personagens deletados
DELETE w FROM `viccs_character_wands` w
INNER JOIN `hmp_characters` c ON c.`id` = w.`character_id`
WHERE c.`status` = 'deleted';

DELETE s FROM `viccs_sorting_sessions` s
INNER JOIN `hmp_characters` c ON c.`id` = s.`character_id`
WHERE c.`status` = 'deleted';

DELETE m FROM `hmp_house_memberships` m
INNER JOIN `hmp_characters` c ON c.`id` = m.`character_id`
WHERE c.`status` = 'deleted';

