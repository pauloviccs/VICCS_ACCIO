# Pacote Cumulativo VPS — `1.20.3.0.0.12b` (`ArcaneMP v1.20.3` · `Framework-46.1.0` · Primeira Leva da Progressão + Painel Web)

> **Status:** **PRONTO LOCALMENTE — DEPLOY, PUBLICAÇÃO E PUSH NÃO EXECUTADOS.**  
> **Commits incluídos:** **`30ea10f`** (migração `v1.20.3`) + **`c6849f9`** (`feat(progressao): manifesto de balanceamento, painel da equipe, colecionáveis e skill tree`).  
> **Regra de ouro:** **nunca** virar `:27080/manifest.json` nem Supabase `accio_settings.launcher_manifest` para `1.20.3` / `46.1.0` / `45` resources antes de o servidor na VPS confirmar boot limpo **`45/45`**.

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 | Rollback preservado |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.3.0.0.12b/server_1.20.3.0.0.12b.zip` | `2.567` | `227.019.584` | `fb9aef78eb3c74c1f651207d3feee23b3b1ed6edb240ab8077eeba0b05df431c` | `1.20.3.0.0.12a` (`4c8f6724…`) / `1.20.1.0.0.11j` (`65acf566…`) |
| `.agent/vps/updates/1.20.3.0.0.12b/dashboard_1.20.3.0.0.12b.zip` | `23` | `590.371` | `6650c4485ce345bb390c2b7486341c3dea20761c3dfc6922e9b305d40d424be4` | *(serviço novo na porta `:27090`)* |
| `launcher/dist-assets/client/arcanemp-client-1.20.3.zip` | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` | `arcanemp-client-1.20.1.zip` (`4dc1d828…`) |
| `.agent/vps/updates/1.20.3.0.0.12b/launcher/manifest.v1.20.3.prepared.json` | `1` | `7.995` | `0734d894cc2de5b99a1fbd826b400c738af2f1979723bc1ca0d9cde4ce433a44` | `launcher/manifest.json` live (`56dc0bb7…`, `1.20.1` / `42`) |

### Auditoria Automática Aprovada
- **`server_1.20.3.0.0.12b.zip`:** `crc=None`, `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, **`45` resources** (`30` `hmp-*` + `15` `viccs-*`), **`8` `balance.manifest.json`**, `suppressGameLoot.chests: true`, `mob_defeated.ready: true`, `item_collected.ready: true`, `server.json.template` com `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`.
- **`dashboard_1.20.3.0.0.12b.zip`:** `crc=None`, `bad_slash=0`, `leaks=[]` (**zero `.env`**, **zero `service_role`**, **zero `node_modules/`**).
- **Testes pré-pacote:** **`472/472`** servidor + **`7/7`** dashboard = **`479/479` verdes**, boot local limpo **`45/45`**.

---

## 2. Sequência de Deploy na VPS (`45.146.81.41`)

### A. Servidor de Jogo (`server_1.20.3.0.0.12b.zip`)
1. Suba `arcanemp-client-1.20.3.zip` para `:27080/client/` (sem virar `manifest.json` ainda) e confira SHA-256 `33b0e302…`.
2. Suba `server_1.20.3.0.0.12b.zip` para a pasta pai de `server/` e confira SHA-256 `fb9aef78…`.
3. Pare `ArcaneMPServer.exe` e faça backup completo de `server/` para `server_backup_pre_1.20.3.0.0.12b/`.
4. Extraia `server_1.20.3.0.0.12b.zip` sobrescrevendo `server/` *(preserva `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-core.json`, `viccs-characters.json`, `viccs-admin-blips.json` e qualquer `overrides/`)*.
5. Confira no `server/server.json` da VPS os limites explícitos: `"max-script-ms": 10000`, `"max-script-heap-mb": 1024`, `"max-script-workers": 64`.
6. Crie `C:\accio-overrides` (se ainda não existir) e defina `ACCIO_OVERRIDES_DIR=C:\accio-overrides` no ambiente do servidor.
7. Apague `server/.packages/` e inicie com `Start_Server_VPS_Turbo.bat`.
8. Confirme no log: **`45/45` resources iniciados**, `0` erros, `viccs-collectibles` inscrito em `hmp-loot.lootables.onTaken` e `viccs-talents` (`50` nós, teto `60` pts).

### B. Painel de Balanceamento (`dashboard_1.20.3.0.0.12b.zip`, porta `:27090`)
1. Extraia `dashboard_1.20.3.0.0.12b.zip` em `C:\` (gerando `C:\web_accio_adminDashboard\`). Confira SHA-256 `6650c448…`.
2. Copie `.env.vps.template` para `.env` na pasta do painel e preencha **na VPS**:
   - `VICCS_SUPABASE_SERVICE_KEY` *(mesmo valor de `server/data/viccs-core.json` → `identity.supabaseServiceKey`)*
   - `VITE_SUPABASE_ANON_KEY` *(chave pública anon do projeto `siwjyavftankitbdagzo`)*
   - `ACCIO_SERVER_ROOT` *(caminho real da pasta `server` na VPS)*
   - `ACCIO_OVERRIDES_DIR=C:\accio-overrides`
   - `ACCIO_ADMIN_PORT=27090` (separado da CDN `:27080`; use `ACCIO_ADMIN_HOST=127.0.0.1` atrás de proxy TLS ou libere só via firewall/VPN para a equipe).
3. Inicie com `scripts\IniciarDashboardTray.vbs` (ou `npm start` em `C:\web_accio_adminDashboard\`).
4. Valide:
   - `http://127.0.0.1:27090/health` → HTTP `200`
   - `http://127.0.0.1:27090/api/resources` (sem token) → HTTP `401`
   - Login Discord (`admin`/`super_admin`) listando os **8** manifestos e gravando em `C:\accio-overrides\`.

### C. Virada do Manifesto (SOMENTE após A + B verdes)
1. Faça backup do `manifest.json` atual na CDN `:27080`.
2. Substitua por `launcher/manifest.v1.20.3.prepared.json` (`1.20.3`, `46.1.0`, `45` resources).
3. Atualize `public.accio_settings.launcher_manifest` no Supabase com o mesmo JSON.
4. Valide HTTP `200` em `:27080/manifest.json` e `:27080/client/arcanemp-client-1.20.3.zip`.

---

## 3. Rollback
1. Reverta `:27080/manifest.json` e `public.accio_settings.launcher_manifest` para `1.20.1` (`arcanemp-client-1.20.1.zip`, `42` resources).
2. Pare `ArcaneMPServer.exe` e restaure `server_backup_pre_1.20.3.0.0.12b/` (ou `1.20.3.0.0.12a` / `1.20.1.0.0.11j`).
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Pare o processo do painel `:27090` (não afeta o servidor de jogo).

