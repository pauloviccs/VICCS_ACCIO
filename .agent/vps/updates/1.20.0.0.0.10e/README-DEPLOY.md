# Pacote Cumulativo `1.20.0.0.0.10e` — VICCS Accio (PRONTO, NÃO PUBLICADO)

- **Arquivo:** `server_1.20.0.0.0.10e.zip`
- **Arquivos:** `733` (`server/data/`: `57`, resources: `42`)
- **Tamanho:** `115024500` bytes
- **SHA-256:** `d2cda585d7a821705c2db0a28a0433fddd87d9c9a3c834dae3d9b51dc3f215be`
- **Critério substituído:** aposenta `"calibrável = equipável"` (`10d`) e ativa **`"calibrável/conjurável por voz = aprendido"`** dentre os `18` feitiços públicos `nativeCastable: true`. Os `4` slots rápidos (`1–4`) seguem inalterados como atalho.
- **Alterações principais:**
  - `server/resources/viccs-voice/server/main.js`: `resolvePlayerSpellSlots` expõe `voiceSpells` (todos os 18 feitiços com `learned`, `equipped`, `slotIndex`, `manaCost`, `cooldownEndsAt`, `nativeTransportId`); `resolveIncantationMatch` remove gate de slot e recusa não aprendido com `reason: 'not_learned'`; calibração (`practice: true` / `calibrationAttempt`) exige `learned === true` preservando calibração de desaprendidos sem apagar; logs `[viccs-voice][cast]` e `[viccs-voice][calibration]` passam a registrar `equipped=true|false` e `slot=1..4|-`; `viccs:voice:castExecute` inclui `nativeSpellId` (`Expulso` isolado só para `Bombarda`).
  - `server/resources/viccs-voice/client/main.js`: `computeListenableIds` usa `voiceSpells` (`learned === true`); `handleCastExecute` usa `Spells.cast(slotIndex)` quando equipado (`0..3`) e `Spells.castRecord(nativeSpellId, 0)` quando aprendido fora dos slots; `startCalibration`/`setPracticeMode` bloqueiam não aprendidos; proteção contra coerção `Number(null) === 0`.
  - `server/resources/viccs-ui/ui/book/voice-tab.{js,css}` e `server/resources/viccs-voice/ui/{index.html,app.js,styles.css}`: listam os `18` feitiços (aprendidos primeiro, com `Espaço 1–4` ou `Grimório`; não aprendidos bloqueados com `"Ainda não aprendido"` sem botão `Calibrar` ativo e exibindo calibração preservada quando existir).
- **Testes:** **`389/389` aprovados** (`33` suítes, `0` falhas — `+3` regressões novas).
- **Rollback preservado:** `1.20.0.0.0.10d` (`038080fcd6aa8a07cccc03318f42bf0ee2f990602227fcd4d36a244675a53fd6`), `10c`, `10b` e `10a`.
- **Auditoria:** `BAD_CRC=None`, `BAD_SLASH=0`, `MISSING=[]`, `LEAKED_COUNT=0`, `HMP_INV_PATCH=True`, `HMP_LOOT_VER=0.13.0`, `VOICE_SPOKEN_COUNT=18`, `VOICE_EXCLUDED_IN_SPOKEN=[]`, `VOICE_UNWRAP_SPELLS_API=True`, `VOICE_LEARNED_GATE=True`, `VOICE_CAST_RECORD=True`, `VOICE_EQUIPPED_LOG=True`, `VOICE_CAL_FLOW_LOG=True`, `VOICE_UI_18_SPELLS=True`, `VOICE_TIMEOUT_MS=8000`.

## Notas de Deploy (somente após autorização do Paulo)
1. Parar o servidor na VPS Windows Server e preservar `10d` para rollback.
2. Extrair `server_1.20.0.0.0.10e.zip` preservando os 6 arquivos locais de segredos (`server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json`).
3. Subir o servidor e confirmar `[viccs-voice] Pronto | runtime=1.20.0 | modo=cast | cast=true | incantations=18`.
4. Executar o checklist de reteste dirigido abaixo.

## Checklist de Reteste Dirigido
- [ ] Aprendido fora dos 4 slots (`Incendio`, `Bombarda`, `Glacius`): conjura por voz com varinha sacada + PTT, debita mana real (`14`/`22`) e loga `[viccs-voice][cast] ... equipped=false slot=- accepted=true`.
- [ ] Não aprendido (mesmo falando `Incendio` ou `Bombarda`/`Expulso`): recusado com `reason=not_learned`, mana intacta, `equipped=false slot=-`.
- [ ] Equipado nos slots (`1–4`): continua conjurando igual via `Spells.cast(slotIndex)` e loga `equipped=true slot=1..4`; teclas `1–4` intactas.
- [ ] Calibração fora do slot: aba Voz e `/voice` listam os 18; aprendido fora do slot mostra `Grimório` e calibra `0/3 → 3/3` sem gastar mana; não aprendido fica bloqueado (`Ainda não aprendido`, sem botão `Calibrar`).
- [ ] Relog: calibração de feitiço fora do slot sobrevive ao relog; se desaprendido/removido, bloqueia conjuração (`not_learned`) mantendo a calibração preservada.
- [ ] Atenção de observabilidade: confirmar em jogo que `Spells.castRecord` dispara `playerSpellCast` sem cobrança dupla de mana em `viccs-spells` (`hmp:spells:cast`).

