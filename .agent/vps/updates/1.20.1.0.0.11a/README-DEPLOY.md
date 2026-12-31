# Pacote Cumulativo VPS — `1.20.1.0.0.11a` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Hub `140e799`)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY NA VPS PENDENTE (SEM ACESSO REMOTO SSH/RDP NESTA MÁQUINA).**  
> **Base:** `origin/main` local em `13d19ec` (inclui `10e` voz aprendida, `10f` menu radial `TAB`, `10g` fixes `logs/61`, **`140e799` Hub do Menu de Pausa** e binários **`ArcaneMP 1.20.1` / `FW 46.0.0`**).  
> **Compatibilidade dura:** cliente e servidor `1.20.1` (`Framework-46.0.0`, commit `c4c93b1fd88f5822b45737c54269dc1961f59eea`) exigem versão idêntica. **Não atualize `public.accio_settings.launcher_manifest` no Supabase antes de subir o servidor e `arcanemp-client-1.20.1.zip` na CDN `:27080`.**

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11a/server_1.20.1.0.0.11a.zip` | `752` | `115.472.672` | `c045e2ff348e01ae10cc434e2b88120604f1e4f34640fb4334bbfdb5ce50ab5d` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` *(já pronto)* | `258` | `321.710.906` | `4dc1d8280c7ad1cf43a219a7e9e9dfdb113e4d9bce592c65280d9f0cc68492df` | CDN `:27080/client/arcanemp-client-1.20.1.zip` |
| `.agent/vps/updates/1.20.1.0.0.11a/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` e Supabase `accio_settings.launcher_manifest` |

*(Sem rebuild do Launcher desktop: `launcher/latest.json` permanece preservado em `0.0.9`.)*

### Auditoria Automática Aprovada
- `BAD_CRC = None`, `BAD_SLASH = 0`, `LEAKED_SECRETS = []`, `TEST_LEAKS = []`
- `DATA_FILES = 57`, `RESOURCE_COUNT = 42` (`30` `hmp-*` + `12` `viccs-*`)
- `HMP_INV_PATCH = True` (`VICCS LOCAL PATCH` em `hmp-inventory/dist/server.js`)
- `HMP_LOOT_VER = 0.13.0`
- `HUB_SNAPSHOT = True`, `HUB_ICONS_OK = 13/13` (nomes raw HL em `viccs-ui/ui/assets/hl/icons/`, incl. `UI_T_MoonstonePowder.png`)
- `VOICE_LEARNED_GATE = True`, `RADIAL_OK = True`
- Suíte servidor: **`403/403` aprovados (`0` falhas)** · JSONs `server/data/`: **`61/61` válidos** · PS1 syntax (`runtime-tuning`, `start-server`, `server-manager`): **`0` erros**.

---

## 2. Conteúdo Cumulativo (sobre `1.20.0.0.0.10a` live)

1. **Engine `ArcaneMP 1.20.1` (`FW 46.0.0`):** `ArcaneMPServer.exe` `1.20.1` (`ca87f9f3…`), `crashpad_handler.exe`, `libnode.dll`.
2. **Conjuração por voz (`10e`):** server-authoritative (`cast: true`), critério **aprendido = calibrável/conjurável** (`18` feitiços `nativeCastable: true`, `not_learned`, mana real via `viccs-spells`, reembolso `viccs-needs.refundMana`).
3. **Menu Radial no `TAB` (`10f`) & Correções `logs/61` (`10g`):** `viccs_radial_bindings` (`v3`), grade do inventário sem sobreposição em `1×1`..`4×1` (`1024×768` sem overflow), radial sem `controls.acquire`, SFX único discreto por categoria com alternância e cooldown `450 ms`.
4. **Hub do Menu de Pausa (`140e799`):** evolução do Livro `ESC` (`viccs-ui/ui/book`), perfil à esquerda + grade 2 colunas à direita (`17` destinos: 9 disponíveis, 8 bloqueados com motivo), migration **`viccs-ui:4`** (`viccs_hub_preferences` + `viccs_problem_reports`), `hub-snapshot.js` server-authoritative (zero polling CEF, cache `2s`), `13` ícones PNG raw do FModel, foco/lease em `try/finally` + `viccs:ui:overlayClosed`.

---

## 3. Segredos Preservados (NÃO incluídos no zip)

- `server/server.json` *(incluído apenas `server/server.json.template`)*
- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- `server/data/hl-world-atlas.json`

---

## 4. Ordem Exata de Deploy (Windows Server `45.146.81.41`)

1. **Backup para rollback:**
   - Pare `ArcaneMPServer.exe`.
   - Copie `server/` atual para `server_backup_1.20.0.0.0.10a/`.
   - Preserve `arcanemp-client-1.20.0.zip` e o `manifest.json` atual na CDN `:27080`.
2. **Servidor (`1.20.1`):**
   - Extraia `server_1.20.1.0.0.11a.zip` sobrescrevendo a pasta pai de `server/` (nenhum segredo será tocado).
   - Apague `server/.packages/` para regenerar `.fwpak` limpos no `Framework-46.0.0`.
   - Suba com `Start_Server_VPS_Turbo.bat` e confirme no log:
     - `42` resources ativos em `ArcaneMP 1.20.1` / `FW 46.0.0`
     - Migration **`viccs-ui:4`** (`viccs_hub_preferences`, `viccs_problem_reports`) aplicada sem erro
     - `viccs-voice` em `modo=cast | cast=true | incantations=18`.
3. **CDN HTTP `:27080`:**
   - Envie `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` → `/client/arcanemp-client-1.20.1.zip` (**mantenha `arcanemp-client-1.20.0.zip` para rollback**).
   - Envie `.agent/vps/updates/1.20.1.0.0.11a/launcher/manifest.json` → `/manifest.json`.
   - Valide HTTP `200` e SHA-256 em ambas as URLs.
4. **Supabase (`public.accio_settings`):**
   - **Somente depois** dos passos 2 e 3 validados, atualize `key = 'launcher_manifest'` com o JSON de `.agent/vps/updates/1.20.1.0.0.11a/launcher/manifest.json`.

### Rollback
- **Servidor:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.0.0.0.10a/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.
- **CDN / Launcher:** restaure `/manifest.json` apontando para `arcanemp-client-1.20.0.zip` e reverta `accio_settings.launcher_manifest` (`1.20.0`).

---

## 5. Checklist de Reteste Dirigido em Jogo (`1.20.1`)

- [ ] Login via cliente `1.20.1` OK e recusa limpa de cliente `1.20.0`.
- [ ] `ESC` abre o Hub completo em `1360×768` e `1920×1080` sem overlap/scroll nem Avatar 3D na página inicial.
- [ ] Os 9 destinos disponíveis abrem corretamente e `ESC` no destino não reabre o hub; os 8 bloqueados não emitem evento.
- [ ] Saldo, vitais `%` e PTT atualizam com o hub aberto sem reabrir.
- [ ] `Relatar Problema`: grava em `viccs_problem_reports`, audita em `viccs_audit` e barra 3º envio em `< 60s`.
- [ ] `TAB` (Menu Radial + `WASD`), inventário `1×1`..`4×1` em `1024×768`, SFX discreto (`450 ms`), voz aprendida fora dos slots (`not_learned`, mana real, `10` cliques em `Calibrar`) e `F5` sem regressão.

