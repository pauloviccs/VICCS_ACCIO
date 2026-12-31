# Pacote Cumulativo de Deploy VPS — `1.19.3.0.0.9d` (`ArcaneMP v1.19.3` · `FW 45.2.0` · `hmp-loot 0.13.0` · Leva 6 Swarm R–U)

> **Convenção de nomenclatura:** `9d` é a sequência cumulativa de pacotes do servidor em `.agent/vps/updates/` sobre `1.19.3.0.0.9c`. O **cliente** (`arcanemp-client-1.19.3.zip`) e o **Launcher** (`Accio_RP_Launcher_0.0.8_x64-setup.exe` / `latest.json` / `manifest.json`) permanecem os de `1.19.3.0.0.9a`.
>
> **Nota:** o deploy na VPS é manual pelo Paulo após este pacote; não houve deploy automático na VPS.

---

## 1. Artefato Gerado e Hash Verificado

| Artefato | Arquivos | Tamanho | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `server_1.19.3.0.0.9d.zip` | `731` | `114.944.369` bytes | `62215618235f260b436fcf3900e33318b533dfe436579e117df98e0207d28159` | Pasta pai de `server/` na VPS |

Auditoria automática: `BAD_SLASH=0`, `BAD_CRC=None`, **`LEAKED_COUNT=0`**, `server.json` substituído por `server.json.template`, `hmp-loot/dist/client.js`, `ui/height/index.html`, `nativeAdoptionBridge.js`, `viccs-voice/config/default.json` (`speechCastEnabled: false`), `MAX_SPELL_SLOTS = 4`, `refundMana`, `player.wand?.equipped` (zero `isEquipped` em `handlers.js`) e `AVATAR_DEFAULT_BACKDROP_MATCH = false` confirmados no zip.

---

## 2. Pré-check obrigatório antes do deploy — Query somente leitura `slot_5`

Rode no MariaDB/HeidiSQL da VPS **antes** de subir o `9d` para conhecer quantos personagens possuem `slot_5` preenchido:

```sql
SELECT
  COUNT(*) AS total_rows,
  SUM(CASE WHEN slot_5 IS NOT NULL AND TRIM(slot_5) <> '' THEN 1 ELSE 0 END) AS com_slot_5,
  SUM(CASE WHEN slot_5 IS NOT NULL AND TRIM(slot_5) <> ''
            AND (slot_1 IS NULL OR TRIM(slot_1) = ''
              OR slot_2 IS NULL OR TRIM(slot_2) = ''
              OR slot_3 IS NULL OR TRIM(slot_3) = ''
              OR slot_4 IS NULL OR TRIM(slot_4) = '') THEN 1 ELSE 0 END) AS caso_3_ou_2_espaco_livre,
  SUM(CASE WHEN slot_5 IS NOT NULL AND TRIM(slot_5) <> ''
            AND slot_1 IS NOT NULL AND TRIM(slot_1) <> ''
            AND slot_2 IS NOT NULL AND TRIM(slot_2) <> ''
            AND slot_3 IS NOT NULL AND TRIM(slot_3) <> ''
            AND slot_4 IS NOT NULL AND TRIM(slot_4) <> '' THEN 1 ELSE 0 END) AS caso_4_ou_2_cheios
FROM viccs_character_spell_slots;

SELECT character_id, slot_1, slot_2, slot_3, slot_4, slot_5
FROM viccs_character_spell_slots
WHERE slot_5 IS NOT NULL AND TRIM(slot_5) <> '';
```

### Leitura dos casos da migração preguiçosa (executada no 1º load de cada personagem, idempotente)

- **Caso 1 — `slot_5` vazio (`NULL` / `''`):** nada muda.
- **Caso 2 — `slot_5` não aprendido ou duplicata de `slot_1..slot_4`:** limpa `slot_5` (`NULL`) e registra log; lista de aprendidos permanece intocada.
- **Caso 3 — `slot_5` aprendido com espaço livre em `slot_1..slot_4` (`caso_3_ou_2_espaco_livre`):** move automaticamente para o primeiro slot livre entre `1` e `4`, limpa `slot_5` e salva em uma única escrita.
- **Caso 4 — `slot_5` aprendido e `slot_1..slot_4` todos ocupados (`caso_4_ou_2_cheios`):** desequipa para o Grimório (feitiço continua aprendido!), limpa `slot_5` e emite **um único aviso** em PT-BR ao jogador.
- **Coluna `slot_5`:** permanece dormente no schema nesta release (sem `DROP COLUMN`), sempre gravada como `NULL`.

---

## 3. O que está incluído (cumulativo sobre `1.19.3.0.0.9c`)

- **Frente R (`80b8d86`):** remoção do slot 5 com teto rígido `MAX_SPELL_SLOTS = 4` (ignora `panel.slotCount: 5` legado com warning), migração preguiçosa idempotente antes do cache/sync, Grimório/HUD em 4 colunas e preservação do caminho custom em `1–4` (`HUD_LAYOUT_MAX_SLOTS = 5` e `editorMaxSlots = 5` intocados).
- **Frente T (`e0074c6`):** instrumentação do `AvatarPreview` (`avatar-hole.js`, `book/app.js`, `inventory/app.js`), checagem real de `state.backdrop` (booleano no `1.19.3`), re-emissão `avatar:bounds` (`450ms`), log throttled (`1500ms`) e timeout honesto de `5000ms` com brasão da casa + `"Tentar novamente"` mantendo `#hole` opaco (zero loading eterno).
- **Frente S (`3acbeb9`):** FSM varinha/mana/ataque básico (`GUARDADA`, `SACANDO`, `NA_MAO`, `GUARDANDO`, `BLOQUEADA_MANA` + `btCombatOwned`), `readServerWandEquipped` priorizando `player.wand.equipped()`, `mouse1` bufferizado (equipa antes de conjurar e re-dispara `Spells._castBasic()` 1x), mana zerada (para toggles, fizzle, auto-guarda, backoff crescente contra BT e histerese `>= 10%`), absorção do equip do Olivaras sem alterar skin e integração do patch `AvatarPreview` (`backdrop.match: false`, `world.depth: 120`, cooldown destroy→create `280ms`, `emotePreview({ show: false })` no reuso e fim da dupla emissão).
- **Frente U (`c4121ac`):** PoC descartável `viccs-voice` usando **apenas** `Speech` nativo local (`sherpa-onnx`, zero CEF Web Speech, zero áudio na rede), default **`speechCastEnabled: false` / `cast: false`** (modo sombra), listen restrito aos 4 slots aprendidos (alias `Bombarda → Expulso`), PTT + varinha sacada, GCD e painel diagnóstico `F8` (`/voice`) com prática binária.
- **Ajuste `viccs-characters` (`8943db1`):** as 3 ocorrências de `player.wand?.isEquipped()` em `viccs-characters/server/handlers.js` (`1116`, `1217`, `1219`) trocadas para `player.wand?.equipped()` com teste estrito.
- **Ajuste `viccs-needs` + `viccs-voice` (`1f54a06`):** `refundMana` nativo adicionado em `viccs-needs` (`tryRefundMana` + `needsApi.refundMana` + sync/histerese) e ligado no `viccs-voice` (com unwrap de `viccsNeeds.needs`); `voice_credit_ledger_fallback` fica aposentado apenas como fallback se `viccs-needs` estiver offline ou lançar erro.

---

## 4. Segredos NÃO incluídos (preservar na VPS)

`server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.

---

## 5. Ordem de deploy & rollback

1. **Rodar a query somente leitura de `slot_5`** (seção 2) no banco da VPS e anotar os totais.
2. **Backup na VPS:** copie `server/` atual para `server_backup_1.19.3.0.0.9c/`.
3. **Parar o servidor** (`ArcaneMPServer.exe`).
4. **Extrair `server_1.19.3.0.0.9d.zip`** sobrescrevendo a pasta pai de `server/` (nenhum segredo será sobrescrito).
5. **Limpar `server/.packages/`** (regenera `.fwpak` limpos incluindo `viccs-voice`, `viccs-spells` 4 slots e `viccs-ui`).
6. **Subir com `Start_Server_VPS_Turbo.bat`**.
7. **Rollback:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.19.3.0.0.9c/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 6. Checklist curto de reteste in-game (Bahia = VPS +5h)

- [ ] **HUD & Grimório com 4 slots + migração `slot_5`:** conferir grid 4 colunas, migração automática dos personagens com `slot_5` (sem perder aprendidos; aviso único no caso 4) e custom funcionando em `1–4`.
- [ ] **Clique esquerdo (`mouse1`) equipando antes de conjurar:** com a varinha guardada, clicar com o botão esquerdo deve sacar a varinha primeiro e só então disparar o ataque básico (1x).
- [ ] **Mana zerada guardando a varinha:** esgotar mana deve parar toggles, bloquear cast com fizzle, guardar a varinha automaticamente (sem lutar em loop com a BT) e recuperar em `>= 10%` sem re-sacar sozinha.
- [ ] **Preview 3D instrumentada:** conferir logs `[viccs-avatar-hole]` e `avatar:diag` nomeando o estado (`backdrop`, `match`, `rx`, `boundsRetries`) e fallback honesto em `5s` (brasão + `"Tentar novamente"`) sem loading eterno nem duplicata.
- [ ] **PoC `viccs-voice` em modo sombra:** abrir `F8` (`/voice`) com `cast: false`, confirmar `Speech.isAvailable()`, escuta restrita aos 4 slots aprendidos com PTT + varinha sacada e rodar a matriz de acerto em **português** com a equipe.

