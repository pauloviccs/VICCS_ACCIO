# Pacote Cumulativo de Deploy VPS — `1.19.3.0.0.9c` (`ArcaneMP v1.19.3` · `FW 45.2.0` · `hmp-loot 0.13.0` · Leva 4/5 Swarm L–Q)

> **Convenção de nomenclatura:** `9c` é a sequência cumulativa de pacotes do servidor em `.agent/vps/updates/` sobre `1.19.3.0.0.9b`. O **cliente** (`arcanemp-client-1.19.3.zip`) e o **Launcher** (`Accio_RP_Launcher_0.0.8_x64-setup.exe` / `latest.json` / `manifest.json`) permanecem os de `1.19.3.0.0.9a`.
>
> **Nota:** o deploy na VPS é manual pelo Paulo após este pacote; não houve publicação automática na VPS.

---

## 1. Artefato Gerado e Hash Verificado

| Artefato | Arquivos | Tamanho | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `server.zip` | `723` | `114.909.413` bytes | `36d31eb714412692b36d76619e5e798c2d4aeeea6bcc81f900a48a278c5be3b5` | Pasta pai de `server/` na VPS |

Auditoria automática: `BAD_SLASH=0`, `BAD_CRC=None`, **`LEAKED_COUNT=0`**, `server.json` substituído por `server.json.template`, `hmp-loot/dist/client.js`, `ui/height/index.html`, `nativeAdoptionBridge.js`, `ui/shop/app.js` e `ActiveBroom` confirmados no zip.

---

## 2. O que está incluído (cumulativo sobre `1.19.3.0.0.9b`)

- **Frente L (`449f97c`):** venda de itens para NPC (`viccs-builder/server/shops.js`) corrigida de `entry.count`/`tx.total` para `entry.amount`/`tx.totalPrice`, atomicidade (`tradeInFlight` + `inFlightTrades`), estoque ao vivo e erros PT-BR (incl. rate-limit).
- **Frente M (`efff554`):** skin de varinha travada pós-Olivaras (`WAND_APPEARANCE_LOCKED`, zero `player.wand.setStyle` em `viccs-ui/server/main.js`), `Accio.castAbility` → `ABL_WandCast.ABL_WandCast` (sem `ABL_WandCast_Casual_AccioPage`) e single-flight/buffer/backoff `1800ms` no `F5`.
- **Frente N (`249c7f4`):** troca real e autoritativa de vassoura via `player.inventory.move()` entre `BroomStorage` ↔ `ActiveBroom` dentro do inventário (`EM USO`, duplo clique, `Equipar`/`Guardar Vassoura`) + aba `Wand` somente leitura.
- **Frentes O & P (`23661c6`):** `exitCreatorBackdrop` corrigido de `player.setVisible(null)` → `player.setVisible(true)` com log por etapa (`step` + `message`); etapa pós-criação de altura (`ui/height/*`, `Aluno 0.85x` / `Adulto 1.00x`, adiamento em viagem para Londres, DB `v8` + guarda `player.setScale`).
- **Frente Q (`8d60d45`):** `AvatarPreview` (`resetYaw(-14)`, `Rosto` frente, sem duplo `update()`, reuso no mesmo `(owner, viewId)`, fallback opaco com `slab === false`), `Game.setPauseMenuEnabled(false)` com Mapa 2D customizado ativo + guarda em `ensureNativeMapUnlocked()` (elimina `ESC refused: PauseMenu=true`) e `F5` `clientApplied: true` + backoff.
- **Ajustes finais (`70b8196` & `4205852`):** `BroomDarkWizard1@ActiveBroom` adicionado na allowlist do `nativeAdoptionBridge` (`uniqueOnly: true`, sem duplicar com `BroomStorage`); seletor de modelo de varinha ocultado e bloqueado no estúdio de personagem (`viccs-characters`) após concluir o Olivaras.

---

## 3. Segredos NÃO incluídos (preservar na VPS)

`server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.

---

## 4. Ordem de deploy & rollback

1. **Backup na VPS:** copie `server/` atual para `server_backup_1.19.3.0.0.9b/`.
2. **Parar o servidor** (`ArcaneMPServer.exe`).
3. **Extrair `server.zip`** sobrescrevendo a pasta pai de `server/` (nenhum segredo será sobrescrito).
4. **Limpar `server/.packages/`** (regenera `.fwpak` limpos com `ui/height/*`, `ui/shop/app.js` e `viccs-ui`).
5. **Subir com `Start_Server_VPS_Turbo.bat`**.
6. **Rollback:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.19.3.0.0.9b/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 5. Checklist curto de reteste in-game (Bahia = VPS +5h)

- [ ] **Venda em NPC com relog:** vender item aceito, verificar Galeões e inventário antes e depois de relogar; item recusado/quantidade insuficiente não some e exibe motivo em PT-BR.
- [ ] **`F5` sacar/guardar + `Accio`:** alternar `F5` repetidas vezes e conjurar `Accio` sem `WAND_REVERTED` (fora de combate) e sem `ABL_WandCast_Casual_AccioPage` nos logs.
- [ ] **Trocar vassoura pelo inventário:** com 2 vassouras, equipar a segunda pelo inventário, confirmar `EM USO`, montar com modelo trocado e relogar mantendo (e conferir adoção automática de `ActiveBroom` se vier equipada no primeiro load).
- [ ] **`creator exit`:** sair/cancelar creator e confirmar no log `[PlayerWorld] creator exit ... errors=0 failed=[none]`.
- [ ] **Altura `Aluno`/`Adulto`:** escolher na etapa pós-criação (e conferir no estúdio que não há seletor de varinha pós-Olivaras); confirmar se `Player.setScale` aplica visualmente no `1.19.3` (colisão, câmera, montaria, cloth) ou permanece apenas salvo em DB `v8`.
- [ ] **Preview 3D + `ESC`:** confirmar focos `Rosto` (de frente), `Busto` e `Corpo`, preview única sem duplicação/cenário vazando e `ESC` sem `[MenuGate] ESC refused: PauseMenu=true`.

