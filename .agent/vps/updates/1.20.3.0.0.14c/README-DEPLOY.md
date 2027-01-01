# Deploy Wave 1.20.3.0.0.14c

- **Commit:** `85a126b49f59220bc77929f18a260da1b2be9916` (`d439c5e..85a126b` em `origin/main`)
- **Pacote:** `server_1.20.3.0.0.14c.zip`
- **Tamanho:** `239921912` bytes
- **Entradas:** `2913`
- **SHA-256:** `088fb9aaa2ec51c89a29796902335e883ee1363e37a62a2cf67520665cf228a4`
- **Auditoria:** `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`
- **Rollback preservado:** `rollback/manifest.json.pre_14c_14b`
- **Manifesto preparado (sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`16` mods CurseForge)

## Destaques da wave
- `viccs-characters/server/handlers.js`: `exitCreatorBackdrop()` sempre emite `viccs:characters:creator:backdrop` com `{ enabled: false, reason }` (antes do early return `if (!state)`), desligando `creatorAnchorTimer` no cliente e eliminando o rubberband/teleporte de volta para a Ala Hospitalar.
- `viccs-ui/ui/hud`: marcadores da bússola ficam somente no trilho superior (`top: 5px;`), sem cobrir os graus; rótulo alinhado movido para `#hud-compass-marker-pill` dentro de `.hud-compass-meta` (zero sobreposição e zero `ellipsis`).
- `.hud-minimap-region` ajustado (`white-space: normal`, `box-sizing: border-box`, `max-width: 156px` / `132px` em `<=1480px`), evitando overflow da pílula e deslocamento do minimapa.
- Inclui todo o acumulado da `1.20.3.0.0.14a` e `1.20.3.0.0.14b` (radial `F6`, props `412`, hardening PINs `scrypt`, `diagon-alley` alinhado, `hogsmeade-station` `+120 cm`, mod `#12` `1868403` em `unresolved`).

## Janela de virada
- Preservar `server/server.json` com os `16` CurseForge IDs na VPS (não entra no ZIP por segurança).
- Confirmar boot limpo, HTTP `200` e SHA-256 idêntico antes de virar `public.accio_settings.launcher_manifest` no Supabase (mantido em `1.20.3.0.0.12o`).

