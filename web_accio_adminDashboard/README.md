# ACCIO RP — Painel de Balanceamento (`web_accio_adminDashboard`)

Painel administrativo web gerado dinamicamente a partir dos manifestos `server/resources/viccs-*/config/balance.manifest.json` (`$schema: "viccs-balance-manifest"`).

## Arquitetura

- **Frontend:** React 19 + Vite 6 + TypeScript + Tailwind CSS v4 (Nova IDV bordô e ouro, fontes locais em `public/fonts/`).
- **Backend:** `node:http` ESM zero-deps (`server/index.mjs`, `server/manifestEngine.mjs`, `server/auth.mjs`).
- **Porta padrão:** `ACCIO_ADMIN_PORT=27090` (nunca `:27080`, reservada ao `manifest-server`).
- **Overrides fora do `server.zip`:** gravados atomicamente (`.tmp` → `fsync` → `rename`) em `ACCIO_OVERRIDES_DIR` (fallback dev: `server/data/overrides/`):
  - `<resource>.json` — overrides ativos com `defaultSnapshot`
  - `history/<resource>/<ts>_<id>.json` — trilha de auditoria e suporte a Desfazer (Undo)
  - `archived/<resource>/<ts>_<key>.json` — chaves órfãs arquivadas explicitamente

## Segurança & RBAC

- Frontend recebe **apenas** `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- Backend usa `VICCS_SUPABASE_URL` e `VICCS_SUPABASE_SERVICE_KEY` somente via variáveis de ambiente.
- Todas as rotas `/api/*` exigem `Authorization: Bearer <jwt>`, validado via `${VICCS_SUPABASE_URL}/auth/v1/user`, com consulta server-side em `public.user_roles`.
- Papéis:
  - `mod`: leitura e histórico (`GET`)
  - `admin`: leitura + edição, desfazer, arquivamento e resolução de conflitos (`POST`/`PUT`)
  - `super_admin`: inclui campos marcados com `critical: true`
- Denylist estrita impede leitura/escrita/listagem de `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-core.json`, `viccs-characters.json`, `viccs-admin-blips.json` e `server.json`.

## Scripts

```bash
npm install
npm run dev        # Frontend Vite (porta 5174 com proxy /api -> :27090)
npm run dev:api    # Backend Node (porta 27090)
npm run typecheck  # tsc --noEmit
npm test           # Testes automatizados (node:test)
npm run build      # Build de produção em dist/
npm start          # Serve API + dist/ na porta 27090
```

## Bandeja do Windows (Tray)

Execute `scripts/IniciarDashboardTray.vbs` para subir o servidor oculto com ícone na bandeja do sistema (`scripts/DashboardTray.ps1`).
