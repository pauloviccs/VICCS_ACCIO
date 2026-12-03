# Deploy na VPS — Atualização ArcaneMP `v1.16.2` (`Framework 44.2.0`)

> **Nota sobre a versão:** Os patch notes e os binários oficiais desta pasta correspondem ao **ArcaneMP `v1.16.2` (`Framework 44.2.0`)** (pasta nomeada `1.62.1` conforme solicitação).

## 1. Arquivos Prontos Nesta Pasta (Hierarquia Original)

```text
1.62.1/
├── arcanemp_patch_notes_v1_16_0_v1_16_2.md
├── INSTRUCOES_DEPLOY_VPS_1_62_1.md
├── server/
│   ├── ArcaneMPServer.exe                  (1.16.2 / FW 44.2.0)
│   ├── crashpad_handler.exe
│   ├── libnode.dll
│   └── data/
│       └── hmp-loot.json                   (fix: chests/pouches=false por remoção de World.suppressLoot na v1.16.0+)
└── launcher/
    ├── manifest.json                       (apontando para 1.16.2 + arcanemp-client-1.16.2.zip)
    └── dist-assets/
        └── client/
            └── arcanemp-client-1.16.2.zip  (405.698.456 bytes | SHA-256: b006f474a5bd63d332b9df7fdfeac5e377e0689b0c8e676279a0647883bf69b4)
```

> **Caso a entrega `0.0.4.a` + Sync de Exclusão ainda não tenha sido aplicada na VPS**, lembre-se também de incluir:
> - `launcher/dist-assets/launcher/Accio.RP.Launcher_0.0.4_x64-setup.exe`
> - `server/resources/viccs-characters/` e `server/resources/viccs-sorting/`
> - Executar `server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` no MariaDB da VPS.

---

## 2. Como Aplicar na VPS (`45.146.81.41`)

1. **Parar o servidor de jogo** (`ArcaneMPServer.exe`) na VPS.
2. **Copiar a pasta `server/` desta entrega** por cima da pasta `server/` da VPS:
   - Substitui apenas `ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll` e `data/hmp-loot.json`.
   - **Não sobrescreve** `server.json`, `hmp-mysql.json`, `viccs-*.json` nem `resources/`.
3. **Copiar a pasta `launcher/` desta entrega** para a raiz servida pela CDN HTTP (`scripts/manifest-server.mjs` na porta `27080`):
   - `manifest.json` → `/manifest.json`
   - `dist-assets/client/arcanemp-client-1.16.2.zip` → `/client/arcanemp-client-1.16.2.zip`
4. **Iniciar novamente o `ArcaneMPServer.exe`** na VPS e conferir nos logs que subiu sem erro do `World.suppressLoot`.

---

## 3. Atualizar o Espelho no Supabase (`ACCIO_Rp`)

No **SQL Editor** do Supabase (`ACCIO_Rp`), cole o conteúdo completo de `launcher/manifest.json` no lugar indicado:

```sql
INSERT INTO public.accio_settings (key, value, updated_at)
VALUES (
    'launcher_manifest',
    $manifest$
    -- COLE AQUI TODO O CONTEUDO DE launcher/manifest.json --
    $manifest$::jsonb,
    now()
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = EXCLUDED.updated_at
RETURNING
    key,
    updated_at,
    value->'launcher'->>'displayVersion' AS launcher_version,
    value->'clientRuntime'->>'arcanempVersion' AS arcanemp_version;
```

---

## 4. Teste Rápido de Saúde da CDN (`:27080`)

```powershell
Invoke-RestMethod "http://45.146.81.41:27080/health"
(Invoke-RestMethod "http://45.146.81.41:27080/manifest.json").clientRuntime | Select-Object arcanempVersion, frameworkVersion, archiveSha256
Invoke-WebRequest -Method Head "http://45.146.81.41:27080/client/arcanemp-client-1.16.2.zip" | Select-Object StatusCode
```

