# Release — Accio RP Launcher `v0.0.12` (`0.0.12.a`)

**Status:** Empacotado, assinado (Minisign `DED6972351D99D15`), auditado e **pré-publicado no Supabase Storage (`launcher-updates`)**. **Virada (`latest.json`, `manifest.json` VPS `:27080` e `accio_settings.launcher_manifest`) pendente da janela de liberação.**

## Correções

1. **Fim do loop falso de atualização (`v0.0.10.a` → `v0.0.11.a`):** `LAUNCHER_SEMVER = env!("CARGO_PKG_VERSION")` e `LAUNCHER_DISPLAY_VERSION = concat!(env!("CARGO_PKG_VERSION"), ".a")` em `launcher/src-tauri/src/manifest.rs` (fonte única da verdade); teste unitário `display_version_tracks_cargo_pkg_version` adicionado; fallback hardcoded `'0.0.10.a'` removido de `SettingsStage.tsx`.
2. **Fix `os error 32` (`updater.rs`):** `out.flush()`, `out.sync_all()` e **`drop(out)`** explícito antes do SHA-256 e `Command::spawn`, com retry curto (6×) para `ERROR_SHARING_VIOLATION` (`32`).
3. **Logos SVG oficiais (`Manual de Marca e Logos`):** 3 SVGs copiados para `launcher/public/assets/logo/`; `accio-roleplay-icon-solid-4.svg` aplicado em `IconRail.tsx`, `OpeningSplash.tsx`, `HomeStage.tsx`, `NewsHeroCarousel.tsx` e `index.html`.
4. **Identidade do toast (`FloatingUpdateToast.tsx`):** botão primário bordô e ouro (sem verde de tema de casa sobre o aviso).

## Artefatos Auditados

| Arquivo | Tamanho | SHA-256 | Supabase Storage (`HTTP 200`) |
| --- | ---: | --- | --- |
| `Accio_RP_Launcher_0.0.12_x64-setup.exe` | `9.275.691` B (`8,85 MiB`) | `5f72f8d8f0ae868b975e4a4f255b1965a6e0b4bedb7cd3b127c03e11a6ff1c92` | `.../launcher-updates/Accio_RP_Launcher_0.0.12_x64-setup.exe` |
| `Accio_RP_Launcher_0.0.12_x64-setup.exe.sig` | `452` B | `4b968c4c9a803ecab0757f87c46d773ef245184610eec35d92b247aad293c013` | `.../launcher-updates/Accio_RP_Launcher_0.0.12_x64-setup.exe.sig` |
| `staged/latest.json` (UTF-8 **sem BOM**) | `1.473` B | Pronto para virada na janela | Live segue em `0.0.11` |
| `staged/manifest.json` (UTF-8 **sem BOM**) | `34.387` B | Pronto para virada na janela | Live VPS segue em `0.0.11.a` |

## Rollback Preservado (`0.0.11`)

- `rollback/latest.json.0.0.11.bak` — SHA-256 `f1fbc693d1940b8d7719922415936e015ee202c362cdf198e6d878271c977562`
- `rollback/manifest.json.0.0.11.a.bak` — SHA-256 `50b3ea9f1617b9eabdbd6ef2e6453098b132ff3b78cb50cd7856104d603b6f1d`

## Procedimento de Virada (Somente na Janela)

1. Confirmar HTTP `200` + SHA-256 do `.exe` e `.sig` no bucket `launcher-updates`.
2. Sobrescrever `launcher-updates/latest.json` com `staged/latest.json` (UTF-8 sem BOM).
3. Atualizar `launcher/manifest.json` na VPS `:27080` e `public.accio_settings.launcher_manifest` no Supabase com `staged/manifest.json` (UTF-8 sem BOM).
4. Confirmar um cliente `0.0.11` atualizando automaticamente para `0.0.12.a` e **sem** pedir nova atualização após reiniciar.
