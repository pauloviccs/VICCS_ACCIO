# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14i (Fix TP 0,0,0 + Aba Moradias no Dashboard) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14i`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14i/README-DEPLOY.md) (`240.838.740` B, `3.019` entradas, SHA-256 `62ddae58d6e021a4db9a8ed01c00100d6cf4a55e976a0b49eb3068b0c9c42ae5`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True CF_MODS=16 RES_COUNT=48`), rollback `rollback/manifest.json.pre_14i_14h`.
- **Pacote Dashboard `1.21.1.0.0.14i`:** `dashboard_1.21.1.0.0.14i.zip` (`1.208.809` B, `69` entradas, SHA-256 `6b41ef409f196ee87b047076f0241b2e9f27dd44e2614bcea79a6d7bf7f946b1`, `CRC=OK LEAKS=0`).
- **Cliente ZIP `1.21.1` (mantido de `14f`):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14i`, `48` resources).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server.json`, `viccs-characters.json` (**não** vai no ZIP), segredos e `overrides/`; subir `server_1.21.1.0.0.14i.zip` e `dashboard_1.21.1.0.0.14i.zip`.
2. Trocar `:27080/manifest.json` sem BOM e virar Supabase só após HTTP `200` + SHA-256 (`62ddae58…` / `6b41ef40…` / `9c50a860…`).
3. Configurar coordenadas reais das casas pela aba **`Moradias`** no Dashboard ou in-game via **`/housinganchor <key>`** e validar entrada/saída na instância.
