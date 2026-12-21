# Pacote de Deploy VPS — `1.19.3.0.0.9a` (`ArcaneMP v1.19.3` · `FW 45.2.0` · `Launcher v0.0.8.a`)

> **Convenção de nomenclatura (intencional):** o sufixo **`0.0.9a`** identifica a **série de pacotes do servidor/ArcaneMP** em `.agent/vps/updates/` (`6a..6s` = `1.64.1`, `7a..7c` = `1.72.2`, `8a..8f` = `1.18.2`, **`9a` = `1.19.3`**) e **não** é a versão do Launcher. O Launcher compilado dentro desta entrega é o **`v0.0.8.a` (`0.0.8`)** — mesma independência já ocorrida na série `8` (`8a` com Launcher `0.0.4.a`, `8d` com `0.0.5.a`, `8e` com `0.0.6.a`, `8f` com `0.0.7.a`).
>
> **Aviso de compatibilidade obrigatória:** clientes e servidores anteriores ao **ArcaneMP `1.19.0` não conectam** na `1.19.3`. **Suba o servidor primeiro** e só depois publique o `latest.json` / `manifest.json` para evitar que jogadores atualizados tentem conectar em um servidor antigo (`1.18.2`).

---

## 1. Artefatos e Hashes Verificados

| Artefato | Tamanho | SHA-256 | Destino |
| --- | ---: | --- | --- |
| `server.zip` (`715` arquivos, `41` resources + binários `1.19.3`) | `114.836.407` bytes | `8c50525771356539a1699c84227f21e0c392cf230567462231f2e98a8da4341f` | Pasta pai de `server/` na VPS |
| `launcher/Accio_RP_Launcher_0.0.8_x64-setup.exe` | `8.683.470` bytes | `2bd963a3ce103e9e65e1e781e8766418b2dc57779fb4ef19244fe07445644a35` | Supabase Storage `launcher-updates` (e CDN `:27080/launcher/`) |
| `launcher/Accio_RP_Launcher_0.0.8_x64-setup.exe.sig` | `448` bytes | `7b2ace401daf5a12d00fcab09d7916d94b153f790da64559034db43254c22d97` | Supabase Storage `launcher-updates` |
| `launcher/latest.json` (`[OBRIGATÓRIA]` em `notes`) | `1.197` bytes | `a4cc0d6a5983004fb46dbfb8821d8746648c61a03e9c9574cb28bd5a5092db50` | Supabase Storage `launcher-updates` *(por último)* |
| `launcher/manifest.json` (`1.19.3` / `FW 45.2.0` / `0.0.8.a`) | `7.140` bytes | `a4ce19b1a6d3b1920164cc42976ac7d2e17b5922917377b57972afda3e808a6e` | CDN `:27080/manifest.json` e Supabase `accio_settings.launcher_manifest` |
| *(Separado, em `launcher/dist-assets/client/`)* `arcanemp-client-1.19.3.zip` (`257` arquivos) | `321.673.208` bytes | `d7b3dbae977d0e8643b5f8bdc6685861da11e91893695ba813987c4a4b22ffe3` | CDN `:27080/client/arcanemp-client-1.19.3.zip` |

---

## 2. Segredos NÃO incluídos (preencher/preservar manualmente na VPS)

Nenhum segredo, token ou chave privada está neste pacote (`0` achados na varredura automática). Preserve os arquivos já existentes na VPS (ou crie a partir dos templates/exemplos):

1. `server/server.json` — use `server/server.json.template` se for instalação nova e preencha:
   - `"server-token"`: token oficial da masterlist ArcaneMP (`<PREENCHER_SERVER_TOKEN>`)
   - `"package-secret"`: opcional (`<OPCIONAL_PREENCHER_PACKAGE_SECRET>`)
2. `server/data/hmp-mysql.json` — host, porta, usuário, senha do MariaDB `hogwartsmp` (recomendado `"connectionLimit": 12`).
3. `server/data/hmp-webhooks.json` — URLs dos webhooks Discord.
4. `server/data/viccs-characters.json` — URL do Supabase e chave server-side + webhook.
5. `server/data/viccs-core.json` — configurações privadas / JWT de ponte.
6. `server/data/viccs-admin-blips.json` — estado privado/local de blips (se existir na VPS).

*A chave privada de assinatura do Tauri permanece apenas fora do repositório em `%USERPROFILE%\.tauri\accio-rp-launcher.key` (mantenha backup offline seguro).*

---

## 3. Ordem exata de subida (compatibilidade pré-`1.19.0`)

1. **Backup na VPS (obrigatório para rollback):** copie a pasta `server/` atual para `server_backup_1.18.2/`.
2. **Servidor primeiro (`1.19.3`):**
   - Pare `ArcaneMPServer.exe`.
   - Extraia `server.zip` sobrescrevendo a pasta pai de `server/`. *(Seus segredos acima **não** serão sobrescritos.)*
   - Remova `server/.packages/` para regenerar os `.fwpak` limpos no `Framework 45.2.0`.
   - Suba com `Start_Server_VPS_Turbo.bat` e confirme no log que os `41` resources carregaram e o voice chat registrou **`Sussurro 300cm, Normal 700cm, Grito 1500cm`**.
3. **CDN HTTP `:27080`:**
   - Copie `launcher/dist-assets/client/arcanemp-client-1.19.3.zip` → `/client/arcanemp-client-1.19.3.zip`.
   - Copie `launcher/Accio_RP_Launcher_0.0.8_x64-setup.exe` → `/launcher/Accio_RP_Launcher_0.0.8_x64-setup.exe`.
   - Copie `launcher/manifest.json` → `/manifest.json`.
   - Teste:
     ```powershell
     Invoke-RestMethod "http://45.146.81.41:27080/health"
     (Invoke-RestMethod "http://45.146.81.41:27080/manifest.json").clientRuntime | Select-Object arcanempVersion, frameworkVersion, archiveSha256
     ```
4. **Supabase Storage (`launcher-updates`) + `accio_settings` (somente após validar o servidor):**
   - Envie `Accio_RP_Launcher_0.0.8_x64-setup.exe` e `Accio_RP_Launcher_0.0.8_x64-setup.exe.sig` (**mantendo `0.0.5`, `0.0.6` e `0.0.7` no bucket para rollback**).
   - Atualize `public.accio_settings` (`key = 'launcher_manifest'`) com o conteúdo completo de `launcher/manifest.json`.
   - Por último, substitua `latest.json` no bucket `launcher-updates`.

---

## 4. Rollback (se algo der errado)

- **Servidor:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.18.2/` (ou re-extraia `1.82.2.0.0.8a/server.zip` + `1.82.2.0.0.8f/server.zip`), apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.
- **Launcher / Updater:** no Supabase Storage `launcher-updates`, aponte `latest.json` novamente para `Accio_RP_Launcher_0.0.7_x64-setup.exe` (com a assinatura `.sig` da `0.0.7`, preservada no bucket) e restaure `accio_settings.launcher_manifest` + `/manifest.json` da `1.82.2.0.0.8f`.

---

## 5. Aviso sugerido aos jogadores

> **Atualização obrigatória — ArcaneMP 1.19.3 & Launcher v0.0.8.a**  
> O servidor agora opera no **ArcaneMP 1.19.3 (Framework 45.2.0)**. Jogadores com cliente anterior à `1.19.0` **não conseguirão conectar**.  
> Abra o **Accio RP Launcher** para instalar a atualização **v0.0.8.a** (com novo destaque de notícias em slide e aviso flutuante de atualização) e sincronizar automaticamente o cliente `1.19.3`.  
> **Mudanças em jogo:** novos alcances de voz (`3 m` sussurro / `7 m` fala / `15 m` grito; name tags em `25 m`), feitiços agora acertam pilotos de vassoura (com altura real corrigida) e animações de caminhada por gênero/disfarce.

