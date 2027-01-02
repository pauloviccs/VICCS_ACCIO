# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Wave 1.21.1.0.0.14q (Inventário & Equipamentos server-authoritative + UI/UX premium com animações, SFX, drag-and-drop e ícones raw HL) concluída, validada e auditada; aguardando janela VPS e aceite em jogo`

## Artefatos Prontos (`14q`)

- **Pacote Servidor `1.21.1.0.0.14q`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14q/README-DEPLOY.md) (`243.415.213` B, `3.187` entradas, `20` overrides, `49` resources, SHA-256 `d711521652c6f83d2a189f9edd71b1d501fb4f89d21f165c464ef6620cb53ec7`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14q_14p`.
- **Arquivos gitignored preservados/incluídos:** `resources/hmp-inventory/dist/client.js`, `resources/hmp-pvp/dist/server.js`, `data/viccs-zones.json`, `data/viccs-housing-villages.json`.
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14q`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14q`: preservar segredos/`data/overrides/`, extrair `server_1.21.1.0.0.14q.zip`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes de virar Supabase.
2. Aceite em jogo (`1360x768` e `1920x1080`): equipar/desequipar roupas nativas e custom logo após spawn + relogar, drag-and-drop, comparação, erro real sem falso positivo e itens das waves `14o–14p`.
3. Reconstruir release do Accio RP Launcher para distribuir o fix `14m` de `CF Error 25` (`mod_sync.rs`).
