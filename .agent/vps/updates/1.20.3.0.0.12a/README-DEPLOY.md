# Pacote Cumulativo VPS — `1.20.3.0.0.12a` (`ArcaneMP v1.20.3` · `Framework-46.1.0`)

> **Status:** **PRONTO LOCALMENTE — DEPLOY, PUBLICAÇÃO E PUSH NÃO EXECUTADOS.**  
> **Commit base da Fase 1:** **`30ea10f`** (`chore(arcanemp): migração v1.20.3 com limites de script e correções de bind`).  
> **Regra de ouro:** **nunca** virar CDN `:27080/manifest.json` nem Supabase `accio_settings.launcher_manifest` para `1.20.3` / `46.1.0` antes de o servidor na VPS confirmar boot limpo `43/43` na `v1.20.3`.

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 | Rollback preservado |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.3.0.0.12a/server_1.20.3.0.0.12a.zip` | `2.439` | `166.239.115` | `4c8f6724b35a9f0c603571ff0db7ab72ed0c5a0f156cdbd457f61e78b71e1909` | `.agent/vps/updates/1.20.1.0.0.11j/server_1.20.1.0.0.11j.zip` (`65acf566…`) |
| `launcher/dist-assets/client/arcanemp-client-1.20.3.zip` | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` | `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` (`4dc1d828…`) |
| `.agent/vps/updates/1.20.3.0.0.12a/launcher/manifest.v1.20.3.prepared.json` | `1` | `7.696` | `12afc5d21a48582e50a3c50e51723d9b014a68adb10537f9b63b92d225d22246` | `launcher/manifest.json` live (`56dc0bb7…`, `1.20.1` / `42`) |
| `server/ArcaneMPServer.exe` *(no zip)* | `1` | `22.606.192` | `a550299801b1e7cac5a366f69a71132b26394ca47f4b62b6fce5d2db7e830452` | — |
| `server/libnode.dll` *(no zip · `26.12.1`)* | `1` | `115.087.360` | `434d02008615056b3318b6a27c20eca1a69621950cfd27368898f358001bc69f` | — |

### Os 5 Binários Atualizados em `arcanemp-client-1.20.3.zip`
- `ArcaneMPClient.dll`: `49.187.696 B` · `5c2dcb3a355beaf1e622edd0f4f78a270db830e1c388c32444f4f204675817cd`
- `ArcaneMPLauncher.exe`: `6.682.992 B` · `8ad2e7f984bd8d77f56c28591bee375450c24eb47f989f09e8b64b0ae773f4b8`
- `crashpad_handler.exe`: `715.120 B` · `9c1c23a609f3e353622f415e7ee91b4b4926feece05aa8a9f3ff6cb8beb59777`
- `epic_sign_in.exe`: `1.108.848 B` · `bf2c589c52260bc2ac122a80873aca6a034a57c38f5bea396dfbeeac5d9a06f8`
- `MafiaHubUpdater.exe`: `276.336 B` · `c8e2fc144ee1980bc2274752fe280be2ee5fa427a4710f3ac1a6e5172341ac10`

### Auditorias Aprovadas
- **Cliente ZIP:** `bad_crc=None`, `bad_slash=0`, `forbidden_hits=[]` (sem `backup/`, `ArcaneMP_launcher.json`, `steam_appid.txt`, `.mafiahub/`), `missing_5=[]`, `has_speech=True`.
- **Servidor ZIP:** `bad_crc=None`, `bad_slash=0`, `secret_leaks=[]`, `test_leaks=[]`, `resource_count=43` (`30` `hmp-*` + `13` `viccs-*`), `added_vs_11j=[]`, `removed_vs_11j=[]`, `server/server.json.template` com `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64` e placeholders de segredo.
- **Testes pré-commit:** **`448/448` verdes** (`46` arquivos `*.test.js`, `0` falhas), `launcher tsc --noEmit` `exit 0`, boot local limpo `43/43` resources (`0` erros, `0` warnings).

---

## 2. Sequência de Deploy em Janela Única (`45.146.81.41`)

1. **Pré-janela (sem impactar jogadores):**
   - Envie `arcanemp-client-1.20.3.zip` para a pasta de arquivos estáticos da CDN (`:27080/client/arcanemp-client-1.20.3.zip`) **sem** alterar `manifest.json` ainda. Confira SHA-256 `33b0e302…`.
   - Envie `server_1.20.3.0.0.12a.zip` para a pasta pai de `server/` na VPS. Confira SHA-256 `4c8f6724…`.
2. **Manutenção do servidor:**
   - Pare `ArcaneMPServer.exe` e faça backup completo de `server/` para `server_backup_pre_1.20.3.0.0.12a/`.
   - Extraia `server_1.20.3.0.0.12a.zip` na pasta pai de `server/` (preserva `server/server.json` e segredos em `server/data/`).
   - **Edite `server/server.json` na VPS** para adicionar explicitamente:
     - `"max-script-ms": 10000`
     - `"max-script-heap-mb": 1024`
     - `"max-script-workers": 64`
   - Apague `server/.packages/` (o primeiro boot reempacotará `viccs-ui` com os tiles `.webp`, ~`101 MB` em `.fwpak`).
   - Inicie com `Start_Server_VPS_Turbo.bat`.
3. **Validação obrigatória antes de anunciar aos jogadores:**
   - Log confirma **`43/43` resources iniciados**, `0` erros, `0` warnings e `HogwartsMP Server successfully started`.
   - Conecte com cliente `v1.20.3` e confira rapidamente: HUD + alertas/XP, Mapa (`M`) tiles, Radial (`TAB`), Voz em grupo, Painel `F4` (`X de Y/128`), Assentos (`Alt+F` + `Espaço`).
4. **Virada do manifesto (SOMENTE após passo 3 verde):**
   - Na CDN `:27080`, faça backup de `manifest.json` (`manifest.1.20.1.bak.json`) e substitua pelo conteúdo de `launcher/manifest.v1.20.3.prepared.json` (conferindo `arcanempVersion: "1.20.3"`, `frameworkVersion: "46.1.0"`, `archiveUrl` -> `1.20.3.zip`, `resources.count: 43`).
   - Valide HTTP `200` em `http://45.146.81.41:27080/manifest.json` e `http://45.146.81.41:27080/client/arcanemp-client-1.20.3.zip`.
   - Atualize `public.accio_settings.launcher_manifest` no Supabase com o **mesmo** JSON de `manifest.v1.20.3.prepared.json`.
   - Só então libere a abertura pública.

## 3. Rollback

1. Reverter `manifest.json` na CDN `:27080` e `public.accio_settings.launcher_manifest` no Supabase para o backup `1.20.1` (`arcanemp-client-1.20.1.zip`, `42` resources).
2. Parar `ArcaneMPServer.exe`, restaurar `server_backup_pre_1.20.3.0.0.12a/` (ou extrair `.agent/vps/updates/1.20.1.0.0.11j/server_1.20.1.0.0.11j.zip` mantendo segredos locais).
3. Apagar `server/.packages/` e subir com `Start_Server_VPS_Turbo.bat`.

