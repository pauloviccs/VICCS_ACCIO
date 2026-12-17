# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `IDLE / ENTREGA 1.82.2.0.0.8d CONCLUÍDA & SUPABASE APLICADO` — Base **ArcaneMP `1.18.2` (`FW 44.4.0`)**, Launcher **`0.0.5.a`** (`0.0.5`) com Auto-Update nativo Tauri 2 assinado, Nova IDV ACCIO (`Obsidian #0A0808`, `Carmesim #2B080A`, `Ouro Real #D89B35`), central de Notícias + Cristais (`218/218` testes Node + `10/10` testes Rust) e migrations/bucket aplicados ao vivo no projeto Supabase `ACCIO_Rp` (`siwjyavftankitbdagzo`).

## Aplicado no Supabase (`ACCIO_Rp` — `siwjyavftankitbdagzo`)

- **Migrations aplicadas:** `20261217063910_accio_news_crystals_and_launcher_updates` e `20261217064010_harden_crystals_rpc_privileges` (espelhadas em `scripts/migration_accio_rp.sql`, sem apagar dados existentes).
- **Schema & Segurança:** `public.accio_news` (`1` registro inicial), `public.crystal_wallets` (`0` registros), `public.crystal_ledger` (`0` registros) com RLS habilitada (`Owner read` / `Public read published news`, zero escrita direta do cliente), Realtime ativo (`accio_news`, `crystal_wallets`) e privilégios restringidos (`credit_crystals_idempotent` e `spend_crystals_authoritative` exclusivos para `service_role`).
- **Storage Público (`launcher-updates`):** bucket público criado e artefatos da `0.0.5.a` publicados (`Accio_RP_Launcher_0.0.5_x64-setup.exe`, `.sig` e `latest.json`), validados via HTTPS HTTP 200.
- **Segurança Git (`.gitignore`):** `.agent/keys/` integralmente ignorado (`224b6dc`) e planos/specs futuros (`17` arquivos em `sistemas-futuros/` + `latest.json`) consolidados em `e05608b`.

## Pendências Operacionais Restantes (Paulo)

1. **Cristais (Comercial):** definir pacotes, preços em BRL e provedor de pagamento (ponto isolado em [`website/src/lib/crystalsCatalog.ts`](../../website/src/lib/crystalsCatalog.ts)).
2. **Deploy na VPS (`45.146.81.41`):** extrair [`.agent/vps/updates/1.82.2.0.0.8d/server.zip`](../vps/updates/1.82.2.0.0.8d/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8d.md) na pasta pai de `server/` (preservando JSONs privados), apagar `server/.packages/`, garantir `VICCS_SUPABASE_URL` / `VICCS_SUPABASE_SERVICE_KEY` (ou `viccs-core.json`) e atualizar `manifest.json` + `Accio_RP_Launcher_0.0.5_x64-setup.exe` na CDN `:27080` para transição dos clientes `0.0.4.a`.
3. **Backup da Chave Privada Tauri:** realizar backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key` (fora do Git).
4. **Próxima Fase (Phase 5 — não iniciada):** sistemas futuros de referência em `.agent/implementation-plans/sistemas-futuros/` ficam exclusivamente para a próxima etapa após validação desta entrega.
