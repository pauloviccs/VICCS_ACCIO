# Pacote Cumulativo de Deploy VPS — `1.20.0.0.0.10b` (`ArcaneMP v1.20.0` · `FW 46.0.0`)

> **Status:** `PRONTO LOCALMENTE — AGUARDANDO AUTORIZAÇÃO DO PAULO PARA PUSH / DEPLOY`  
> **Ambiente VPS:** Windows Server · relógio `UTC-08:00` (Pacific), 5h atrás de `America/Bahia` (`UTC-03:00`).  
> **Compatibilidade:** sem mudança de binário de cliente/launcher — `ArcaneMP 1.20.0` (`FW 46.0.0`, commit `39e455c497f727b49a32fc0f8c0d9f899b1d00dc`) e `Launcher v0.0.9.a` (`0.0.9`) permanecem **inalterados**.  
> **Rollback preservado:** `.agent/vps/updates/1.20.0.0.0.10a/` permanece intacto no disco e `launcher-updates` preserva `0.0.5`–`0.0.9`.

---

## 1. Commits Incluídos (sobre `53a9b07`)

- `d05d796` — **Frente A (`Voice UI/imersão`):** versão dinâmica em `/voice` e Livro (`voice-tab.js` + `book/app.js`), aviso visível de fallback de microfone, medidor zerado em silêncio e ao fechar, estado `"Ouvindo…"` distinto de `"Não foi ouvido"`, botão `"Registrar falha"`, métricas de latência/reembolso e rodapé de privacidade sem corte.
- `209a2ed` — **Frente B + QA (`Persistência & Conjuração Server-Authoritative`):** persistência e normalização de microfone (`viccs.voice.device`), persistência e log estruturado de calibração (`viccs.voice.calibration`, `cast=false`, `manaBefore/manaAfter/unchanged`), conjuração real ativa (`speechCastEnabled: true`, `cast: true`, rollback imediato p/ `false`), `minPttHoldMs: 120`, trava `inFlightCastByPlayer`, débito/reembolso integral (inclusive em `forgetPlayer`/`stop`), `targetSpeechId` estrito na calibração, `tryPlayCastClip` seguro e eliminação do warning de sessão `hmp-core` no boot.
- `8516e51` — **Frente C (`Telemetria/Higiene/Estabilidade`):** `wandToggleSeq` monotônico anti-`bt_revert` em F5 rápido, telemetria `owner=inventory` + throttle `avatar-hole.js`, `formatErrorDetail` eliminando `[object Object]` em `Prévia patch falhou`, e declaração de exports/deps nos `package.json` de `viccs-ui`, `viccs-economy`, `viccs-builder` e `viccs-quests`.

---

## 2. Artefato & Auditoria (`2026-12-26`)

| Campo | Valor |
| --- | --- |
| Pacote | `.agent/vps/updates/1.20.0.0.0.10b/server_1.20.0.0.0.10b.zip` |
| Arquivos | `733` |
| Tamanho | `115.007.843` bytes |
| SHA-256 | `ae8fcf3fd9e8aeeac174ce93dc9c9502bfe04ade4c28c18f882d06209986b3d1` |
| Integridade | `BAD_CRC=None` · `BAD_SLASH=0` · `MISSING=[]` · `LEAKED_COUNT=0` |
| Conteúdo | `DATA_FILES=57` · `RESOURCE_COUNT=42` (`30` `hmp-*` + `12` `viccs-*`) |
| Patches/Flags | `HMP_INV_PATCH=True` · `HMP_LOOT_VER=0.13.0` · `VOICE_CORE_DEP=True` · `VOICE_CAST=True` · `VOICE_SPEECH_CAST_ENABLED=True` · `VOICE_MIN_PTT_HOLD_MS=120` · `VOICE_HARDCODED_OLD_VER=False` · `UI_WAND_EXPORT=True` · `ECON_CRYSTALS_EXPORT=True` |
| Testes | `381/381` pass (`33` suítes, `0` fail) · `sync-news-content --check`: OK (`7` arq.) |

**Segredos NÃO incluídos (preservar na VPS):** `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.

---

## 3. Estado Atual do Supabase (verificado somente leitura em `2026-12-26`)

- `public.accio_settings` (`key = 'launcher_manifest'`): `launcher_ver=0.0.9.a`, `launcher_semver=0.0.9`, `arcanemp_ver=1.20.0`, `fw_ver=46.0.0`, `resource_count=42`, `updated_at=2026-12-25 13:15:28.593994+00`.
- Bucket `launcher-updates`: `latest.json` (`1.220` B) + `Accio_RP_Launcher_0.0.9_x64-setup.exe` (`8.680.549` B) + `.sig` (`448` B) + versões `0.0.5`–`0.0.8` preservadas.
- **Nenhuma alteração no Supabase é necessária para o deploy de `10b`** (sem mudança de schema, sem novo instalador do launcher).

---

## 4. Plano de Deploy (NÃO EXECUTADO — aguardar autorização)

1. **VPS Windows Server (preparação e backup):**
   - Parar `ArcaneMPServer.exe` com segurança.
   - Fazer backup completo da pasta `server/` atual para `server_backup_1.20.0.0.0.10a/`.
   - Conferir SHA-256 do `server_1.20.0.0.0.10b.zip` transferido (`ae8fcf3fd9e8aeeac174ce93dc9c9502bfe04ade4c28c18f882d06209986b3d1`).
2. **Aplicar pacote `1.20.0.0.0.10b`:**
   - Extrair `server_1.20.0.0.0.10b.zip` na pasta pai de `server/` (nenhum segredo será sobrescrito).
   - Apagar `server/.packages/` para regenerar os `.fwpak` limpos (`viccs-voice`, `viccs-ui`, `viccs-characters`, `viccs-economy`, `viccs-builder`, `viccs-quests`).
   - Iniciar com `Start_Server_VPS_Turbo.bat` e confirmar no log: `42` resources, `viccs-voice` com `modo=cast | cast=true`, zero warning de exports/dependências nos `viccs-*`, zero warning de `hmp-spells` pré-sessão.
3. **CDN / `latest.json` (conferência — sem republicação):**
   - Confirmar `:27080/manifest.json` (`42` resources, `1.20.0`, `FW 46.0.0`) e `launcher-updates/latest.json` (`0.0.9.a`) respondendo HTTP `200`. *(Só atualizar `manifest.json`/`latest.json` em janela futura se houver nova versão de launcher ou cliente.)*
4. **Supabase (conferência somente leitura na mesma janela):**
   - Confirmar `public.accio_settings.launcher_manifest` intacto (`0.0.9.a` / `1.20.0` / `46.0.0` / `42` resources). Nenhuma escrita necessária.

### Rollback Rápido

- **Servidor:** parar `ArcaneMPServer.exe`, restaurar `server_backup_1.20.0.0.0.10a/`, apagar `server/.packages/` e subir `Start_Server_VPS_Turbo.bat`.
- **Rollback lógico apenas de voz (sem voltar build):** definir `"speechCastEnabled": false, "cast": false` em `server/resources/viccs-voice/config/default.json` e reiniciar `viccs-voice`.
- **Launcher / Updater:** inalterados em `0.0.9.a` (`0.0.8` preservado no bucket `launcher-updates`).

---

## 5. Pendências para o Reteste Dirigido do Paulo

- Calibrar os 4 slots, confirmar `"Ouvindo…"` / `"Registrar falha"`, logs `[viccs-voice][calibration]` (`cast=false`, `unchanged=true`) e persistência pós-relog (incluindo fallback visível de microfone se aplicável).
- Conjurar `Lumos` e `Accio` por voz (varinha sacada + PTT `V` `>120ms`), conferir `mana: -X`, `Captura → Evento`, `RTT Servidor` e ausência de falso positivo (conversa sem PTT, toque `<120ms`, varinha guardada, voz de outro jogador).
- Drenar mana até `BLOQUEADA_MANA` e confirmar reembolso em `[viccs-voice][mana]` + recuperação sem spam.
- Fechar `/voice` via `ESC`, botão Fechar e `/voice`; testar F5 rápido sem `bt_revert` falso; relogar 3× conferindo vassoura única; abrir `I` → `Equipamento 3D` conferindo telemetria `[viccs-avatar-hole][inventory]`.
- Testar fome/sede via admin e Wiggenweld (ferido vs vida cheia) + conferir visualmente rodapé de privacidade sem corte (`1080p` e janela menor).

