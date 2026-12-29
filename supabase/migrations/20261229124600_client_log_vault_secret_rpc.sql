-- ============================================================================
-- MIGRATION: client_log_vault_secret_rpc
-- Projeto: ACCIO_Rp (siwjyavftankitbdagzo)
-- Objetivo:
--   Criar RPC de privilegio minimo (somente service_role) para ler o secret
--   criptografado 'DISCORD_SUPPORT_LOG_WEBHOOK_URL' do Supabase Vault.
--   Nenhum valor de webhook e armazenado nesta migration.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_client_log_webhook_url()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'vault'
AS $$
    SELECT decrypted_secret
      FROM vault.decrypted_secrets
     WHERE name = 'DISCORD_SUPPORT_LOG_WEBHOOK_URL'
     ORDER BY updated_at DESC NULLS LAST, created_at DESC
     LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_client_log_webhook_url() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_client_log_webhook_url() TO service_role;

