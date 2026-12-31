# Pacote Cumulativo de Deploy VPS — `1.19.3.0.0.9e` (`ArcaneMP v1.19.3` · `FW 45.2.0` · `hmp-loot 0.13.0` · Leva 7 Swarm V–AA + Patch `hmp-inventory`)

> **Convenção de nomenclatura:** `9e` é a sequência cumulativa de pacotes do servidor em `.agent/vps/updates/` sobre `1.19.3.0.0.9d`. O **cliente** (`arcanemp-client-1.19.3.zip`) e o **Launcher** (`Accio_RP_Launcher_0.0.8_x64-setup.exe` / `latest.json` / `manifest.json`) permanecem os de `1.19.3.0.0.9a`.
>
> **Nota:** o deploy na VPS é manual pelo Paulo após este pacote; não houve deploy automático na VPS.

---

## 1. Artefato Gerado e Hash Verificado

| Artefato | Arquivos | Tamanho | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `server_1.19.3.0.0.9e.zip` | `733` | `114.969.370` bytes | `b9b5e1418cd8e1059d26e8827768c7cf1d494cc0eb39c773184ee36a4b5791f0` | Pasta pai de `server/` na VPS |

Auditoria automática: `BAD_SLASH=0`, `BAD_CRC=None`, **`LEAKED_COUNT=0`**, `server.json` substituído por `server.json.template`, `voice-tab.js`, ausência de `mafiahub` em `viccs-voice/ui/app.js`, `speechCastEnabled: false`, `readServerHealthSnapshot` em `viccs-spells`, `restoreStarvationStateForChar(charId, player)` em `viccs-needs`, `viccsWaitForConvergedAttach` em `hmp-inventory/dist/server.js`, `handleWiggenweldUse` em `viccs-ui` e `[viccs-ui][wand-fsm]` em `viccs-ui/client/main.js` confirmados no zip.

---

## 2. O que está incluído (cumulativo sobre `1.19.3.0.0.9d`)

### Leva 7 Swarm (`logs/56`, QA `APROVADA`)
- **Frente V + AA (`a483071`):** roteamento separado por posse de view (`localAvatarViews`, `resolveAvatarStateRoute`) em `viccs-ui/client/main.js` — `inventory` (view de `hmp-inventory`) volta a receber `viccs:ui:avatar:state:inventory` sem regredir `book`; logs de transição em `avatar-hole.js` (sem `open` engolir o 1º `state`); e 15 pontos de log `[viccs-ui][wand-fsm]` com dedupe por chave (sem spam no poll estável).
- **Frente W (`29e419f`):** `viccs-core/server/nativeAdoptionBridge.js` usa `findOwnedHolders()`, promove `already_owned`/`character_loading` para `logger.info` com cooldown, segura deltas fora de ordem durante `hmp:character:loading` → `loaded` (`5000ms`/`1500ms`) e isola callbacks por `epochByPlayer`.
- **Frente X (`df3a114`):** `viccs-needs` passa a ler HP real via `Pvp.getVitals`/`hmp-pvp.vitals` (no `1.19.3` não existem `player.health`, `getHealth()` nem `invulnerable`), aviso diegético PT-BR + graça `16s`, pausa `setHealthRecovery(false)`, dreno `-5` (fome) / `-6` (sede) / `-11` (ambos) e parada/restauração imediata ao comer/beber.
- **Frente Y (`1208286`):** Poção Wiggenweld nativa (`WoundCleaning` / `HealthPotionStorage`) via rota autoritativa `potion:use` lendo vida por `hmp-pvp.vitals`/`Pvp.getVitals` + `isDead()` função, recusando vida cheia sem consumir, removendo 1 unidade com `waitForRevision` estrito, `setHealth` 1x (rollback `give` em falha), `invApi.native.save()` e UI sem `-1` otimista falso / erros PT-BR.
- **Frente Z (`c2a5bb5` + bridge em `a483071`):** removido 100% `window.mafiahub` de `viccs-voice/ui/app.js` (causa raiz do travamento `/voice` / `controlsLocked=true`); `createVoicePanelController` garante liberação em `ESC`/Fechar/`/voice`/`resourceStop`; criada aba **Voz** em `viccs-ui/ui/book/` (bordô/ouro, zero emojis, microfone + nível honesto, 4 slots com calibração 3x estritamente binária, privacidade local + proximity, **`cast: false` mantido**).

### 3 Ajustes finais pré-`9e`
- **Ajuste 1 (`558b86e` — `viccs-spells/server/main.js`):** substituídas as 3 leituras fantasma `player.health`/`getHealth` (`heal`, dano e `patronus_ward`) por `readServerHealthSnapshot` (`hmp-pvp.vitals` → `Pvp.getVitals` → fallback legado), com teste estrito `1.19.3`.
- **Ajuste 2 (`59e9fc9` — `viccs-needs/server/main.js`):** no caminho `player.isDead()`, agora chama `restoreStarvationStateForChar(charId, player)` para religar `setHealthRecovery(true)` no respawn, com teste.
- **Ajuste 3 (patch local `hmp-inventory/dist/server.js`, entregue neste zip):** upstream oficial `arcane-mp/foundations` (`refs/heads/main = 887da8f`, `v0.13.0`) **não** corrige a convergência pós-`NATIVE_APPLY_FAILED` em `rev + 1` (e sobrescreveria PT-BR/ícones HL/`ui.url`). Aplicado patch local mínimo e documentado em [`.agent/context/hmp-inventory-local-patch.md`](../../../context/hmp-inventory-local-patch.md) com retorno explícito da Promise em `hmp:character:loading` e checagem de convergência estrita (`ROW_MISMATCH`/`UNEXPECTED_ROW` de itens já esperados com todas as linhas intactas) + teste [`inventory-load-convergence.test.js`](../../../../server/resources/viccs-core/test/inventory-load-convergence.test.js). Nenhum outro `hmp-*` foi tocado. *(Nota: `server/resources/hmp-inventory/` é gitignored no monorepo, portanto o código patchado segue neste zip e o registro/diff está salvo no `.agent`.)*

---

## 3. Segredos NÃO incluídos (preservar na VPS)

`server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.

---

## 4. Ordem de deploy & rollback

1. **Backup na VPS:** copie `server/` atual para `server_backup_1.19.3.0.0.9d/`.
2. **Parar o servidor** (`ArcaneMPServer.exe`).
3. **Extrair `server_1.19.3.0.0.9e.zip`** sobrescrevendo a pasta pai de `server/` (nenhum segredo será sobrescrito; **`hmp-inventory/dist/server.js` patchado já está incluído**).
4. **Limpar `server/.packages/`** (regenera `.fwpak` limpos incluindo `viccs-voice`, aba `Voz` em `viccs-ui/ui/book/` e `viccs-ui/client/main.js`).
5. **Subir com `Start_Server_VPS_Turbo.bat`**.
6. **Rollback:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.19.3.0.0.9d/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 5. Checklist curto de reteste in-game (Bahia = VPS +5h)

- [ ] **`/voice` abrindo e fechando sem travar:** testar abrir/fechar por `ESC`, botão Fechar e `/voice` de novo — movimento, HUD, `ESC` e chat voltam sempre (zero `controlsLocked=true` preso).
- [ ] **Aba `Voz` em Configurações calibrando:** ver os 4 slots, escolher microfone, testar nível falando no PTT, calibrar 1 encantamento 3x com feedback binário (`Reconhecido`/`Não reconhecido`) em modo sombra (`cast: false`).
- [ ] **Preview do inventário `ready`:** abrir inventário e confirmar `rx > 0`, `ready=true`, sem timeout/retry em loop e sem regredir a preview do Livro.
- [ ] **Relog sem descarte de vassoura:** relogar repetidas vezes e confirmar no log convergência limpa (sem `Could not load inventory` falso nem perda de `BroomDarkWizard1`).
- [ ] **Fome e sede drenando vida:** zerar fome ou sede, confirmar aviso diegético PT-BR + graça `16s`, dreno de vida gradual (`-5`/`-6`/`-11`) e parada imediata ao comer/beber (e `setHealthRecovery(true)` ao reviver).
- [ ] **Wiggenweld curando e recusando com vida cheia:** usar poção ferido (sobe vida e consome 1 unidade após relog); com vida cheia recusa em PT-BR sem consumir.
- [ ] **FSM da varinha nomeando transições no log:** procurar `[viccs-ui][wand-fsm]` mostrando `GUARDADA`, `SACANDO`, `NA_MAO`, `GUARDANDO`, `BLOQUEADA_MANA` com causa (sem spam).

