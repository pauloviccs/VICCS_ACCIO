# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14h (9 correções críticas de logs/90) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14h`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14h/README-DEPLOY.md) (`240.830.600` B, `3.017` entradas, `40` arquivos sobre `14g`, SHA-256 `3317b2a3b732c55f21a098d4bbf4bdf18d7c0bcd906bb0bb85ce0599cef121dc`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_NPC_PNG=True HAS_VILLAGES=True HAS_ZONES=True CF_MODS=16 RES_COUNT=48`), rollback `rollback/manifest.json.pre_14h_14g`.
- **Cliente ZIP `1.21.1` (mantido de `14f`):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` e `.agent/vps/updates/1.21.1.0.0.14h/launcher/manifest.v1.21.1.prepared.json` (`serverVersion = 1.21.1.0.0.14h`, `48` resources).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server/server.json`, `server/data/viccs-characters.json` (`supabaseSync: true`, `requireWhitelistVerification: true`), segredos e `overrides/`; extrair `server_1.21.1.0.0.14h.zip`.
2. Trocar `:27080/manifest.json` pelo preparado **sem BOM** e só virar Supabase após HTTP `200` + SHA-256 (`3317b2a3…` / `9c50a860…`).
3. Aceite em jogo (`1360x768` e `1920x1080`): andar padrão (`C`/`Shift`), Floresta Proibida vermelha no `M`, cadastro aprovado obrigatório, `/reviver` sem ir para Ala Hospitalar, PvP ON sem auto-target, Housing real via NPC Creator (sem HUD sobreposta), blip NPC bordô e ouro.
