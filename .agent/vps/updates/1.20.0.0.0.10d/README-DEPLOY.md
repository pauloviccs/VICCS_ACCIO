# Pacote Cumulativo `1.20.0.0.0.10d` — VICCS Accio (PRONTO, NÃO PUBLICADO)

- **Arquivo:** `server_1.20.0.0.0.10d.zip`
- **Arquivos:** `733` (`server/data/`: `57`, resources: `42`)
- **Tamanho:** `115020569` bytes
- **SHA-256:** `038080fcd6aa8a07cccc03318f42bf0ee2f990602227fcd4d36a244675a53fd6`
- **Commits:**
  - `e0749db` — `fix(viccs-voice): debitar mana real via viccs-spells e sanear lista calibravel (18 equipaveis)`
  - `312e6de` — `fix(viccs-voice,viccs-ui): estabilizar botao Calibrar contra re-render e instrumentar [cal-flow]`
  - `0945009` — `test(viccs-voice,viccs-ui): regressoes de mana real, lista equipavel e 10 cliques de calibracao`
- **Rollback preservado:** `1.20.0.0.0.10c` (`d5b182386ac3a463050462d3bf60795021da52f38a012f7ea8bafa8c16d15e69`), `10b` e `10a`
- **Auditoria:** `BAD_CRC=None`, `BAD_SLASH=0`, `MISSING=[]`, `LEAKED_COUNT=0`, `HMP_INV_PATCH=True`, `HMP_LOOT_VER=0.13.0`, `VOICE_SPOKEN_COUNT=18`, `VOICE_EXCLUDED_IN_SPOKEN=[]`, `VOICE_UNWRAP_SPELLS_API=True`, `VOICE_CAL_FLOW_LOG=True`, `VOICE_SLOTS_KEY_STABLE=True`, `VOICE_TIMEOUT_MS=8000`

## Notas de Deploy (somente após autorização do Paulo)
1. Parar o servidor na VPS Windows Server e preservar `10c` para rollback.
2. Extrair `server_1.20.0.0.0.10d.zip` preservando os 6 arquivos locais de segredos (`server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json`).
3. Subir o servidor e confirmar `[viccs-voice] Pronto | runtime=1.20.0 | modo=cast | cast=true | incantations=18`.
4. Executar o checklist de reteste dirigido da leva `logs/60`.

