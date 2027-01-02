# Release — Accio RP Launcher `v0.0.11` (`0.0.11.a`)

**Status:** Empacotado, assinado (Minisign `DED6972351D99D15`), auditado e **pré-publicado no Supabase Storage (`launcher-updates`)**. **Virada (`latest.json` e `accio_settings.launcher_manifest`) pendente da janela de liberação.**

## Artefatos Auditados

| Arquivo | Tamanho | SHA-256 | Supabase Storage (`HTTP 200`) |
| --- | ---: | --- | --- |
| `Accio_RP_Launcher_0.0.11_x64-setup.exe` | `9.265.758` B (`8,84 MiB`) | `b68330868b78619ae25a686a304ff799daa8afc1797595016b45172191430a5f` | `.../launcher-updates/Accio_RP_Launcher_0.0.11_x64-setup.exe` |
| `Accio_RP_Launcher_0.0.11_x64-setup.exe.sig` | `452` B | `5885587073a5b936e43c1683b7397ffe97b6af45593fe62b3d3cc7cdf6718beb` | `.../launcher-updates/Accio_RP_Launcher_0.0.11_x64-setup.exe.sig` |
| `staged/latest.json` (UTF-8 **sem BOM**) | `1.611` B | Pronto para virada na janela | Ainda em `0.0.10` no live |
| `staged/manifest.json` (UTF-8 **sem BOM**) | `34.520` B | Pronto para virada na janela | Alinhado com `1.21.1.0.0.14s` (`49` resources, `16` mods) |

## Rollback Preservado (`0.0.10`)

- `rollback/latest.json.0.0.10.bak` — SHA-256 `aad8b50e613fd393df7b19382408762319c81f6f9ce6bda08f15440cb813f56a`
- `rollback/manifest.json.0.0.10.bak` — SHA-256 `be08dbacf5de9e13ed079c98a990fc6cb1e645897a3134bfa9f85ae49fd95c6b`
- Bucket `launcher-updates` preserva intactos `Accio_RP_Launcher_0.0.10_x64-setup.exe` e `.sig` (além de `0.0.9..0.0.5`).

## Procedimento de Virada (Somente na Janela)

1. Confirmar HTTP `200` + SHA-256 do `.exe` e `.sig` em `https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/`.
2. Enviar `staged/latest.json` (UTF-8 sem BOM) sobrescrevendo `launcher-updates/latest.json` (`x-upsert: true`, `Content-Type: application/json`, `Cache-Control: max-age=60`).
3. Copiar `staged/manifest.json` para `launcher/manifest.json` (VPS `:27080/manifest.json`) e atualizar `public.accio_settings` (`key = 'launcher_manifest'`) no Supabase.
4. Confirmar um cliente `0.0.10` detectando e atualizando para `0.0.11` com sucesso.

## Procedimento de Rollback

1. Reenviar `rollback/latest.json.0.0.10.bak` como `launcher-updates/latest.json`.
2. Restaurar `rollback/manifest.json.0.0.10.bak` em `launcher/manifest.json` na VPS `:27080` e no `accio_settings.launcher_manifest`.
