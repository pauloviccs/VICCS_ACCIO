# Pacote Cumulativo `1.20.0.0.0.10c` — VICCS Accio (PRONTO, NÃO PUBLICADO)

- **Arquivo:** `server_1.20.0.0.0.10c.zip`
- **Arquivos:** `733` (`server/data/`: `57`, resources: `42`)
- **Tamanho:** `115017202` bytes
- **SHA-256:** `d5b182386ac3a463050462d3bf60795021da52f38a012f7ea8bafa8c16d15e69`
- **Commits:** `e6a3adc` (PTT único configurável + log `[viccs-voice][cast]`) e `ffff1c2` (rework visual da aba Voz e `/voice` com ícones HL e dicas fonéticas PT-BR)
- **Rollback preservado:** `1.20.0.0.0.10b` (`ae8fcf3fd9e8aeeac174ce93dc9c9502bfe04ade4c28c18f882d06209986b3d1`) e `1.20.0.0.0.10a`
- **Auditoria:** `BAD_CRC=None`, `BAD_SLASH=0`, `MISSING=[]`, `LEAKED_COUNT=0`, `HMP_INV_PATCH=True`, `HMP_LOOT_VER=0.13.0`, `VOICE_CAST=True`, `VOICE_PTT_SYNC=True`, `VOICE_CAST_LOG=True`, `VOICE_PHONETIC_HINTS=True`, `VOICE_HARDCODED_OLD_VER=False`

## Notas de Deploy (somente após autorização do Paulo)
1. Parar o servidor na VPS Windows Server e fazer backup rápido da pasta `server/resources/` atual (ou manter `10b`).
2. Extrair `server_1.20.0.0.0.10c.zip` preservando os 6 arquivos locais de segredos/config (`server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json`).
3. Subir o servidor, validar `[viccs-voice] Pronto | runtime=1.20.0 | modo=cast | cast=true` e `[viccs-voice][ptt] PTT nativo alinhado`.
4. Executar o checklist de reteste dirigido em jogo (sem push/publicação no Supabase nesta etapa — apenas servidor).
5. Em caso de falha: restaurar `server_1.20.0.0.0.10b.zip` mantendo os 6 arquivos locais de segredos.

