# Deploy Wave 1.20.3.0.0.14b

- **Commit:** `d439c5ea8fb3128f97b45c94c6c641eccec195ab` (`a222d79..d439c5e` em `origin/main`)
- **Pacote:** `server_1.20.3.0.0.14b.zip`
- **Tamanho:** `239921500` bytes
- **Entradas:** `2913`
- **SHA-256:** `8c7a0676261b278e9e5a338382573c127301ce3c5e6dd38342c2d8976d435908`
- **Auditoria:** `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`
- **Rollback preservado:** `rollback/manifest.json.pre_14b_14a`
- **Manifesto preparado (sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`16` mods CurseForge)

## Destaques da wave
- Hardening de `builderAccess.passcodes`: removidos PINs em texto plano (`default.json` e fallback de `server/main.js`), suporte a `passcodeHashes` (`scrypt`) com `crypto.timingSafeEqual` e `VICCS_BUILDER_PASSCODES`.
- Menu Radial (`F6`): `ESC` fecha 1 nível por vez (catálogo/subpainel -> anel -> fechar), `RADIAL_ACTION_DEFS` alinhado 13==13 com a UI e `requireSuperAdmin` no backend, `FAV_STORAGE_KEY` escopado por `characterId`.
- Mod `#12` (`character`): Project ID `1868403` registrado em `mods-registry.default.json` (`unresolved` honesto, sem fabricar `fileId`/`sha256` enquanto API pública retornar 403).
- `hogsmeade-station`: `z` elevado `+120 cm` (`-84959.85` -> `-84839.85`) em `viccs-locations.json` e `viccs-locations.example.json`, com nota do piso verificado (`-84960`) e fallback rápido `hogsmeade-three-broomsticks`.
- `diagon-alley` alinhado com `londonDiagonAlley` (`244.48, -561.85, 302.82`, `yaw: 99.42`).

## Janela de virada
- Preservar `server/server.json` com os `16` CurseForge IDs na VPS (não incluído no ZIP por segurança).
- Confirmar boot limpo, HTTP `200` e SHA-256 idêntico antes de virar `public.accio_settings.launcher_manifest` no Supabase (permanece em `1.20.3.0.0.12o`).

