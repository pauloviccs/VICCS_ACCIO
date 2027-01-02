# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14o (Housing Sala Precisa / Sanctuary — Frentes A–F + QA Read-Only) concluída, validada e auditada; aguardando janela VPS e aceite em jogo`

## Artefatos Prontos (`14o`)

- **Pacote Servidor `1.21.1.0.0.14o`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14o/README-DEPLOY.md) (`242.929.296` B, `3.136` entradas, `82` overrides, `49` resources, SHA-256 `688a368da6df6aa33aa44e9993d2b10845b6bd0ab3868faeabd1e5957f45513b`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14o_14n`.
- **Dashboard `14m` (mantido — descobre automaticamente os 25 novos campos de `Sala Precisa` e `Expansões`):** `dashboard_1.21.1.0.0.14m.zip` (`2b9a25f89d82dd7002838639a48e2a629f04c4b2b5e4ed9ec8cf6d6c74464f37`, `34/34` pass).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14o`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14o`: preservar segredos/`data/overrides/`, extrair `server_1.21.1.0.0.14o.zip`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes de virar Supabase.
2. Executar aceite em jogo (`1360x768` e `1920x1080`) cobrindo entrada/saída pela porta real, ACL/desconexão, escrituras em cadeia, rollback `interiorMode: 'legacy'` e itens pendentes das waves `14k–14n`.
3. Reconstruir release do Accio RP Launcher para distribuir o fix `14m` de `CF Error 25` (`mod_sync.rs`).
