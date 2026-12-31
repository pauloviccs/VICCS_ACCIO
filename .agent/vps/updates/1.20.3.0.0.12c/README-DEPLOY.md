# Pacote Cumulativo VPS — `1.20.3.0.0.12c` (`ArcaneMP v1.20.3` · `Framework-46.1.0` · Bugs Críticos, Desmaio 90s, PvP Global, Hot-Reload & Restart Imersivo)

> **Status:** **EMPACOTADO E AUDITADO LOCALMENTE — DEPLOY REMOTO NÃO EXECUTADO** *(esta máquina não possui acesso SSH/WinRM/SCP/RDP configurado para `45.146.81.41`)*.  
> **Commits incluídos:** **`30ea10f`** (`v1.20.3`) + **`c6849f9`** (`progressao`) + **`7325431`** (`hotfix 403 dashboard`) + **`fb07b9b`** (`feat(servidor): desmaio, PvP global, painel com hot-reload e correções de integridade`).  
> **Arquivos gitignored incluídos no zip:** `server/data/viccs-locations.json` (Enfermaria + Hogsmeade), `server/resources/hmp-blips/dist/client.js` (dedup tint), `server/resources/hmp-{progression,interact,doors}/package.json` (exports declarados).  
> **Regra de ouro:** **nunca** virar `:27080/manifest.json` nem Supabase `public.accio_settings.launcher_manifest` para `1.20.3` / `46.1.0` / `45` resources antes de confirmar boot limpo **`45/45`** na VPS.

---

## 1. Artefatos e Hashes Verificados (`2026-12-30`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 | Rollback preservado |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.3.0.0.12c/server_1.20.3.0.0.12c.zip` | `2.591` | `225.864.323` | `f2f19ab491c3c4b8b19a94077dcae576524b6bca07297b2a55a9aee5c49d81e3` | `1.20.3.0.0.12b` (`fb9aef78…`) / `1.20.3.0.0.12a` (`4c8f6724…`) |
| `.agent/vps/updates/1.20.3.0.0.12c/dashboard_1.20.3.0.0.12c.zip` | `23` | `597.744` | `7c8d8ce3ed71ba39305365baf80d321fcd99551b77a4aa07da3c2315341d8f41` | `1.20.3.0.0.12b_hotfix1` (`8842b43e…`) |
| `launcher/dist-assets/client/arcanemp-client-1.20.3.zip` | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` | `arcanemp-client-1.20.1.zip` |
| `.agent/vps/updates/1.20.3.0.0.12c/launcher/manifest.v1.20.3.prepared.json` | `1` | `7.995` | `0734d894cc2de5b99a1fbd826b400c738af2f1979723bc1ca0d9cde4ce433a44` | `manifest.json` live (`1.20.1` / `42`) |

### Auditoria Automática Aprovada
- **`server_1.20.3.0.0.12c.zip`:** `bad_crc=None`, `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, **`45` resources** (`30` `hmp-*` + `15` `viccs-*`), **`8` `balance.manifest.json`**, `viccs-locations.json` + patches `hmp-*` + módulos Fase 1 presentes.
- **`dashboard_1.20.3.0.0.12c.zip`:** `bad_crc=None`, `bad_slash=0`, `leaks=[]`, `tests=[]`, **zero `.env`**, **zero `node_modules/`**, **zero `service_role`** (JWT em `dist/` verificado como `role: anon`).
- **Testes pré-empacote:** **`505/505`** servidor + **`12/12`** painel = **`517/517` verdes**.
- **Boot local (MariaDB):** `HogwartsMP Server successfully started`, `0` erros, `0` warnings de export não declarado, migrations `viccs_player_downed`, `viccs_character_spell_loadouts`, `viccs-classes v3` e `5` lojas do Beco Diagonal confirmadas.

---

## 2. Sequência de Deploy na VPS (`45.146.81.41`)

### A. Servidor de Jogo (`server_1.20.3.0.0.12c.zip`)
1. Suba `arcanemp-client-1.20.3.zip` para `:27080/client/` (sem virar `manifest.json` ainda) e confira SHA-256 `33b0e302…`.
2. Suba `server_1.20.3.0.0.12c.zip` para `C:\` e confira SHA-256 `f2f19ab4…`.
3. Pare `ArcaneMPServer.exe` e faça backup de `C:\server\` para `C:\server_backup_pre_1.20.3.0.0.12c\`.
4. Extraia `server_1.20.3.0.0.12c.zip` em `C:\` sobrescrevendo `C:\server\` *(preserva `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-core.json`, `viccs-characters.json`, `viccs-admin-blips.json` e `C:\server\data\overrides\`)*.
5. Confira em `C:\server\server.json`:
   - `"max-script-ms": 10000`
   - `"max-script-heap-mb": 1024`
   - `"max-script-workers": 64`
6. Apague `C:\server\.packages\` e inicie com `C:\server\Start_Server_VPS_Turbo.bat` *(para o botão Restart do painel encerrar/reiniciar automaticamente, mantenha `-AutoRestart` ativo no `start-server.ps1`)*.
7. Confirme no log:
   - `45/45` resources iniciados, `0` erros
   - `[downedService] Pvp.configure aplicado: {"who":"everyone","defeat":"kneel","kneelHp":1,"kneelSeconds":0}`
   - `[viccs-quests] Inicializado com sucesso (5 lojas no Beco Diagonal)`
   - `[viccs-classes] Tabelas ... verificadas (v3)`
   - `[viccs-spells] Tabelas ... viccs_character_spell_loadouts verificadas`

### B. Painel de Balanceamento (`dashboard_1.20.3.0.0.12c.zip`, `:27090`)
1. Pare o processo atual do painel (`:27090`) e faça backup do `.env` existente.
2. Extraia `dashboard_1.20.3.0.0.12c.zip` em `C:\` sobrescrevendo `C:\web_accio_adminDashboard\` *(preserva `.env` existente)*. Confira SHA-256 `7c8d8ce3…`.
3. Variáveis opcionais novas no `.env` da VPS (veja `.env.example`, zero segredos em código):
   - `ACCIO_TRUST_PROXY=true` *(somente se atrás de proxy reverso Caddy/Nginx)*
   - `ACCIO_ADMIN_TLS_CERT=` / `ACCIO_ADMIN_TLS_KEY=` *(opcional para HTTPS direto)*
   - `ACCIO_AUDIT_WEBHOOK_URL=` *(opcional, webhook Discord `https://discord.com/api/webhooks/...`)*
   - Confira `ACCIO_OVERRIDES_DIR=C:\server\data\overrides` (mesma pasta lida por `viccs-core`, `viccs-spells` e `viccs-collectibles` no hot-reload de `5s` e pelo `.control/` do Restart).
4. Reinicie o painel (`scripts\IniciarDashboardTray.vbs` ou `npm start`).
5. Valide:
   - `http://127.0.0.1:27090/health` → HTTP `200`
   - `http://127.0.0.1:27090/api/resources` (sem token) → HTTP `401`
   - Login da equipe → banner `restartPendingCount` só acende para alterações `modifiedSinceBoot`, `sliderStep` flexível, botão **Restart** mostrando estado `online` e `autoRestart`.

### C. Virada do Manifesto (SOMENTE após A + B verdes)
1. Faça backup do `manifest.json` live na CDN `:27080`.
2. Publique `launcher/manifest.v1.20.3.prepared.json` (`1.20.3`, `46.1.0`, `45` resources) e atualize `public.accio_settings.launcher_manifest` no Supabase com o mesmo conteúdo.
3. Confirme HTTP `200` em `:27080/manifest.json` e `:27080/client/arcanemp-client-1.20.3.zip`.

---

## 3. Rollback Rápido
1. Reverta `:27080/manifest.json` e `public.accio_settings.launcher_manifest` para o backup `1.20.1` (`42` resources).
2. Pare `ArcaneMPServer.exe` e restaure `C:\server_backup_pre_1.20.3.0.0.12c\` (ou extraia `server_1.20.3.0.0.12b.zip`).
3. Pare o painel `:27090` e restaure `dashboard_1.20.3.0.0.12b_hotfix1.zip`.
4. Apague `C:\server\.packages\` e suba com `Start_Server_VPS_Turbo.bat`.

