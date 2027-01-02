# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Wave 1.21.1.0.0.14r (Pilar visível, anel F3 RGBA, lock polyzone, Housing retorno/portas/blips, Dashboard Moradias Sala Precisa + spec ArcaneMP) concluída e auditada; aguardando aprovação da aba ArcaneMP e janela VPS`

## Artefatos Prontos (`14r`)

- **Pacote Servidor `1.21.1.0.0.14r`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14r/README-DEPLOY.md) (`243.442.014` B, `3.189` entradas, `91` overrides, `49` resources, SHA-256 `fd04e35dcba039310c5bab7c94d28c0095b8abbdcc90ca54b578aa204278d70a`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14r_14q`.
- **Pacote Dashboard `1.21.1.0.0.14r`:** `dashboard_1.21.1.0.0.14r.zip` (`1.283.080` B, `75` entradas, SHA-256 `314e4cf4320e8c06917011411331b0443b0d62780ce0786e046fecb3d21f3c05`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14r`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Aprovação da spec da aba **Atualizar ArcaneMP** para execução na wave `14s`.
2. Janela VPS `14r`: extrair `server_1.21.1.0.0.14r.zip` + `dashboard_1.21.1.0.0.14r.zip` preservando segredos/`overrides/`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes da virada no Supabase.
3. Aceite em jogo (`1360x768` e `1920x1080`) cobrindo pilar visível, anel `F3`, lock `/poly`, entrada/saída Housing + `/saircasa` e portas de lotes no Dashboard.
