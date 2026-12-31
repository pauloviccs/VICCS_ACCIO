# Pacote Cumulativo de Deploy VPS — `1.19.3.0.0.9b` (`ArcaneMP v1.19.3` · `FW 45.2.0` · `hmp-loot 0.13.0` · Levas 1–3 Swarm)

> **Convenção de nomenclatura:** `9b` é a sequência cumulativa de pacotes do servidor em `.agent/vps/updates/` sobre `1.19.3.0.0.9a`. O **cliente** (`arcanemp-client-1.19.3.zip`) e o **Launcher** (`Accio_RP_Launcher_0.0.8_x64-setup.exe` / `latest.json` / `manifest.json`) **não mudaram** desde `1.19.3.0.0.9a` e permanecem válidos.
>
> **Aviso:** se for republicar manifesto/CDN, atualize o **servidor primeiro**, confirme os logs de boot e só atualize o manifesto **por último**.

---

## 1. Artefato Gerado e Hash Verificado

| Artefato | Arquivos | Tamanho | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `server.zip` | `720` | `114.889.834` bytes | `f3e75e34af5b54b6d187c56581d59673825c6769b56de260084486ab2abccd8b` | Pasta pai de `server/` na VPS |

Verificações automáticas: `BAD_SLASH=0`, `BAD_CRC=None`, **`LEAKED_COUNT=0`**, `server.json` substituído por `server.json.template`.

---

## 2. O que está incluído (cumulativo sobre `1.19.3.0.0.9a`)

- **Frente A (`5fb394a`):** alias `Bombarda -> Expulso` em `viccs-spells`, fim de `policy.sync` duplicado, Opção B definitiva no slot 5 + recusa de toggle nativo (`Lumos`/`Disillusionment`), `input buffering` e badges `information scent`.
- **Frente B (`20b0075`):** editor visual de loot de mob e variantes de recurso no Polyzone (`viccs-zones/ui/*`).
- **Frente C (`5918c75`):** pouso suave protegido em zonas no-fly + allowlist/throttle em `onNoFlyReport`.
- **Frente D (`fcee90c`):** drops procedurais usando `itemId`, callback real, fallback `hmp-inventory`, falha alta para `unknown_item` e proteção contra dupe em timeout.
- **Frente E (`bfcc2f4`):** `interactAnim` e `thanksAnim` padrão `'none'` com migração automática de legado `'gesture_greet_ronen'` sem `interactAnimOptIn: true` (sem alterar migrations `v1/v2/v3`).
- **Frente F (`9a9245e`):** convergência Londres (`0x8020cbbd`) / `creatorBackdrop` (`10000..19999 -> 0`), fix `playerMapTravelComplete`, epoch async, cleanup de creator + migration `v8` de presets de altura (`aluno 0.85` / `adulto 1.0`, guarda `player.setScale`).
- **Frente G (`06992c0`):** inventário responsivo (`1024x768`, `1360x768`, `1920x1080`, `800x600`) + slot de Vassoura em modo somente leitura honesto.
- **Frente H (`c959534`):** dono único de `Nametags.setVisible` (`viccs-ui`), política RP desligando nome/barra/voz OOC sobre a cabeça (NPC `#hud-npc-nametags` mantido), blacklist/cleanup de brewing e fix do crash `ReferenceError: Core is not defined` (`viccs-ui/server/main.js`).
- **Frente I (`96d61bb`):** `acromantula_venom` registrado em `hl-collectibles.js` + `item-catalog.js`, varredura de `19` itens de loot e `presets.items` sem `require` cross-resource.
- **Frente J (`87cfa56`):** `viccs-core/server/nativeAdoptionBridge.js` escutando `playerInventoryNativeDelta` com allowlist (`BroomDarkWizard1`, `Wolf_Byproduct`, `Moonstone`), `delta.change` (`int32`) e rate-limit/cota.
- **Frente K (`5e74dbd`):** `Audio.setMutedEvents` e `player.setNametagVisible`/`setNametagHealthVisible` movidos para o **servidor** (`1.19.3`), fixes `RESOURCE_NAME` (`viccs-ui/client/main.js:1878`) e `activeView`/`setControlsLocked` (`viccs-quests/client/main.js:1127-1129`), teste `closure-expulso.test.js`.
- **Upstream `hmp-loot` `v0.13.0` isolado (`1bdb15e`):** atualizado **apenas** `server/resources/hmp-loot/` a partir da release oficial `hmp-foundations-v0.13.0.zip` (`dist/server.js` + novo `dist/client.js` para `worldLootRequest`), com `resourceDependencies` fixadas em `0.12.0` (os outros 29 `hmp-*` seguem em `0.12.0`). `server/data/hmp-loot.json` preservado.

---

## 3. Segredos NÃO incluídos (preservar na VPS)

`server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.

---

## 4. Ordem de deploy & rollback

1. **Backup na VPS:** copie `server/` atual para `server_backup_1.19.3.0.0.9a/` (preservando também `server/resources/hmp-loot` `0.12.0`).
2. **Parar o servidor** (`ArcaneMPServer.exe`).
3. **Extrair `server.zip`** sobrescrevendo a pasta pai de `server/` (nenhum segredo será sobrescrito).
4. **Limpar `server/.packages/`** (regenera `.fwpak` limpos, incluindo o novo `hmp-loot/dist/client.js`).
5. **Subir com `Start_Server_VPS_Turbo.bat`** e conferir no log:
   - `41` resources iniciados (`hmp-loot` **`ready`** **sem** `"no Lootables builtin"`).
   - `[viccs-builder] Migrados N NPC(s) legado(s)...` (se houver NPC legado).
   - `Audio.setMutedEvents` aplicado no boot sem erro.
   - *(Somente se algo de manifesto/CDN for republicado, atualizar `manifest.json` por último.)*
6. **Rollback:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.19.3.0.0.9a/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 5. Checklist de reteste com a equipe (horário Bahia = VPS +5h)

- [ ] **Boot `hmp-loot 0.13.0`:** zero `"This server build has no Lootables builtin"` no server log.
- [ ] **Slot 5 & `Expulso` (chars 20, 24, 28):** zero `[hmp-spells] could not restore 1 native slot(s)`; `Bombarda` no slot 5 conjura efeito/som; `Lumos`/`Disillusionment` no slot 5 recusam com aviso sem drenar mana.
- [ ] **Londres (`PlayerWorld`) & creator:** 2+ jogadores saindo/cancelando creator e entrando em Londres → todos no mesmo `PlayerWorld` (`0x8020cbbd`) se vendo mutuamente.
- [ ] **Adoção nativa (`nativeAdoptionBridge`):** linhas `[native-adoption] adotado ...` para `BroomDarkWizard1`, `Wolf_Byproduct`, `Moonstone` e queda de `Dropping unadopted native addition(s)`.
- [ ] **Drops procedurais & `acromantula_venom`:** matar aranha entrega `acromantula_venom` com ícone e label; Polyzone Studio abre editor visual com catálogo real (`presets.items`).
- [ ] **Zona no-fly:** entrar voando resulta em aviso + pouso suave sem dano de queda.
- [ ] **NPCs (`viccs-builder`):** interagir, abrir diálogo e loja sem gesto `gesture_greet_ronen` não intencional.
- [ ] **Inventário `1360x768` / `1920x1080`:** nenhuma coluna/célula cortada; aba `Vassoura` exibe vassouras possuídas em modo somente leitura.
- [ ] **Nameplates, caldeirão & troca de roupa:** 2 clientes sem nome/barra/voz OOC após abrir/fechar menus e Studio; zero loop de caldeirão; trocar roupa não derruba `viccs-ui` (`Core is not defined` ausente).

