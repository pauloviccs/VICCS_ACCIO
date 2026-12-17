# Pacote Cumulativo VPS — `1.82.2.0.0.8a` (`ArcaneMP v1.18.2` · `FW 44.4.0`)

> **Nota sobre o nome da pasta:** Pasta nomeada `1.82.2.0.0.8a` conforme solicitado; os binários oficiais desta entrega correspondem ao **ArcaneMP `v1.18.2` (`Framework 44.4.0`)** (progressão `1.17.4` → `1.18.1` → `1.18.2`).

Entrega cumulativa completa para a VPS de produção (`WIN-TVJFV24LUKT`), unindo os novos binários **ArcaneMP `v1.18.2` (`server/` + `client/`)** a todas as entregas anteriores do ecossistema VICCS (`1.17.4.0.0.7n` Atlas 4K / Radar / `AvatarPreview` `1:1` / NPC `interactAnim` + `1.17.4.0.0.7o_specs_update` tuning V8/CPU/MariaDB).

---

## 1. Artefatos Verificados Desta Entrega

| Artefato | Tamanho | SHA-256 | Observações |
| --- | ---: | --- | --- |
| [`server.zip`](server.zip) | `113.334.728` bytes | `766879372ae02ad9fe70bee49cd450db6fd9b438c283d9e8f3bc0906c5ae09b6` | `703` arquivos (`server/` completo + `ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll` `1.18.2`, `41` resources, `data/`, `server.json`, tuning VPS; `badSlash=0`, `leaked=0`) |
| [`launcher/dist-assets/client/arcanemp-client-1.18.2.zip`](launcher/dist-assets/client/arcanemp-client-1.18.2.zip) | `320.249.990` bytes | `f3ec7fee8e80c0b8a1b32d5394f50b7880d623bfa30017afc5894492fbbf4352` | `257` arquivos do runtime cliente `ArcaneMP 1.18.2` (`ArcaneMPClient.dll`, `ArcaneMPLauncher.exe`, `RemoteAvatar_P.*`, `libcef.dll`, `libnode.dll`, `locales/`, `speech/`) |
| [`launcher/manifest.json`](launcher/manifest.json) | — | — | Manifesto regenerado (`arcanempVersion: "1.18.2"`, `frameworkVersion: "44.4.0"`, `41` resources, mod `#1520949`) |

---

## 2. Novidades do Runtime `ArcaneMP v1.18.2` Incluídas

- **Expressões Faciais no Jogador Local:** expressões enviadas pelo servidor (ex.: `/face` no `hmp-emotes`) agora também aparecem no rosto do próprio jogador local (antes apenas os outros jogadores viam).
- **Correções no `AvatarPreview`:**
  - Luz de estúdio não vaza mais para o personagem no mundo, jogadores/NPCs ao redor nem gera feixes volumétricos na neblina.
  - O preview permanece travado no lugar quando a câmera se move/gira (sem atraso/desvio de 1 frame).
  - Personagens usando escala padrão completa (`scale: 1.0`) não têm mais sua escala reaplicada a cada `500 ms`, eliminando a reconstrução repetida de roupas.
- **Carregamento de `.pak` do Servidor:** `.pak` enviados pelo servidor voltaram a ser aceitos e carregados normalmente pelo cliente.
- **Nova API Client `Billboards`:** renderiza imagens do resource (`PNG`, `JPEG`, `BMP`) ou páginas web offscreen (`16..4096`, sem input) sobre texturas de materiais de placas, quadros, jogadores e entidades, mantendo a iluminação original e restaurando o material ao destruir.

---

## 3. Arquivos Preservados na VPS (NÃO incluídos no `server.zip`)

- `server/data/hmp-mysql.json` *(conferir `"connectionLimit": 12`)*
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, `*.test.js`, `hl-world-atlas.json` e `logs/`

---

## 4. Passo a Passo de Deploy na VPS (`45.146.81.41`)

### Parte A — Servidor de Jogo (`server/`)
1. Pare o `ArcaneMPServer.exe` na VPS.
2. Envie e extraia `server.zip` (`113.334.728` bytes) sobrescrevendo os arquivos na pasta pai de `server/`.
3. Apague a pasta `server/.packages/` para regenerar os `.fwpak` limpos no novo runtime `1.18.2`.
4. Caso ainda não tenha calibrado o MariaDB nesta VPS, abra `Accio_Server_Manager.bat`, aperte **`T`** (otimiza `C:\xampp\mysql\bin\my.ini` para `384M` InnoDB + `skip-name-resolve`) e reinicie o MySQL pela opção **`5`**.
5. Suba o servidor em produção com **`Start_Server_VPS_Turbo.bat`** (aplica `NODE_OPTIONS`, `UV_THREADPOOL_SIZE=6`, prioridade `High` e auto-restart).

### Parte B — CDN HTTP do Launcher (`:27080` + `scripts/manifest-server.mjs`)
1. Copie para a raiz servida pelo `manifest-server.mjs` na VPS:
   - `launcher/manifest.json` → `/manifest.json`
   - `launcher/dist-assets/client/arcanemp-client-1.18.2.zip` → `/client/arcanemp-client-1.18.2.zip`
2. Atualize o espelho `launcher_manifest` no **Supabase (`ACCIO_Rp` → SQL Editor)** colando o conteúdo completo de `launcher/manifest.json`:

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

3. Teste a saúde da CDN `:27080`:

```powershell
Invoke-RestMethod "http://45.146.81.41:27080/health"
(Invoke-RestMethod "http://45.146.81.41:27080/manifest.json").clientRuntime | Select-Object arcanempVersion, frameworkVersion, archiveSha256
Invoke-WebRequest -Method Head "http://45.146.81.41:27080/client/arcanemp-client-1.18.2.zip" | Select-Object StatusCode
```

