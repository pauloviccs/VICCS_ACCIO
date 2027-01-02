# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Wave 1.21.1.0.0.14p (Housing entrada/imersão/preços, peso→mobilidade, pilar de luz 190s, drop na morte, HUD minimalista, cor polyzone + Hogwarts, anel de voz 3D e PvP HUD real) concluída, validada e auditada; aguardando janela VPS e aceite em jogo`

## Artefatos Prontos (`14p`)

- **Pacote Servidor `1.21.1.0.0.14p`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14p/README-DEPLOY.md) (`243.154.217` B, `3.170` entradas, `127` overrides, `49` resources, SHA-256 `a8f185852434d83038a22ebf4aa05f2a1793be6828336394d3edd07de3df6579`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14p_14o`.
- **Arquivos gitignored incluídos no ZIP `14p`:** `resources/hmp-pvp/dist/server.js`, `data/viccs-zones.json`, `data/viccs-housing-villages.json`.
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14p`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14p`: preservar segredos/`data/overrides/`, extrair `server_1.21.1.0.0.14p.zip`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes de virar Supabase.
2. Aceite em jogo (`1360x768` e `1920x1080`) cobrindo os 13 itens da `14p` e os itens da `14o` (Sala Precisa).
3. Reconstruir release do Accio RP Launcher para distribuir o fix `14m` de `CF Error 25` (`mod_sync.rs`).
