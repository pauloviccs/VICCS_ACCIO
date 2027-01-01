# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14j (morte no chão, 20 feitiços+debuffs, viccs-loading 49º resource, Grimório gamificado) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14j`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14j/README-DEPLOY.md) (`240.995.380` B, `3.056` entradas, `49` resources incl. `viccs-loading`, SHA-256 `94a1659ae5cd9f7d0f04ed2aacf1aa2054677505f49dc4423c81f013ba7d750e`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14j_14i`.
- **Dashboard `14i` (mantido, lê `14` manifests automaticamente):** `dashboard_1.21.1.0.0.14i.zip` (`6b41ef40…`, `23/23` pass).
- **Cliente ZIP `1.21.1`:** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14j`, **`49` resources**).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server.json`, `viccs-characters.json` (**não** vai no ZIP), segredos e `overrides/`; subir `server_1.21.1.0.0.14j.zip` (confirmar boot **`49/49`** e **`14` manifests** no Dashboard).
2. Trocar `:27080/manifest.json` sem BOM e virar Supabase só após HTTP `200` + SHA-256 (`94a1659a…` / `9c50a860…`).
3. Aceite em jogo (`1360x768` e `1920x1080`): `viccs-loading`, morte no chão (`setRagdoll`), `AvadaKedavra` letal, `Crucio` + debuffs visuais, `Expulso`/`Protego`/`Stupefy`/`Revelio` fora dos 4 slots e barrados em CD/mana, Grimório gamificado.
