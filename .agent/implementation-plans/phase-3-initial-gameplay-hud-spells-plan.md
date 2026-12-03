# Plano de Implementação — Fase 3: Experiência Inicial, HUD, Necessidades, Magias & Quests

> **Base:** `server/.agent/implementation-plans/GDD_EXPERIENCIA_INICIAL_HUD_MAGIAS.md`  
> **Coordenadas Oficiais:** `londres_beco_diagonal.txt` (`Sil_LondonDungeon_DungeonMap`) & `hogsmead_estacao_trem.txt` (`Overland`)  
> **Runtime Alvo:** ArcaneMP `1.16.2` (`FW 44.2.0`) + HMP Foundations `v0.12.0`

---

## 1. Distribuição Modular (`server/resources/`)

| Resource | Priority | Papel Principal | Dependências HMP/VICCS |
| :--- | :---: | :--- | :--- |
| **`viccs-needs`** | `42` | Fome, Sede, Mana server-side, leitura de Saúde (`hmp-pvp`/`LocalPlayer`), itens alimentares/bebidas no `hmp-inventory` e restauração (`/reviver`) | `hmp-mysql`, `hmp-lib`, `hmp-core`, `hmp-pvp`, `hmp-inventory`, `viccs-core`, `viccs-ui` |
| **`viccs-spells`** | `44` | Repertório restrito a **Lumos** inicial, persistência de magias aprendidas + **5 slots equipáveis**, bloqueio de duplicatas e painel de equipagem no Livro/atalho | `hmp-mysql`, `hmp-lib`, `hmp-core`, `hmp-spells`, `viccs-core`, `viccs-ui`, `viccs-needs` |
| **`viccs-quests`** | `60` | Chegada em Londres (`Sil_LondonDungeon_DungeonMap`), Termos persistidos, **Quests 1, 2 e 3** (Carta, Materiais em lojas do Beco Diagonal, Guichê Gringotts + Chave de Portal → Estação de Hogsmeade), marcadores de bússola/minimapa e página no Livro | `hmp-mysql`, `hmp-lib`, `hmp-core`, `hmp-inventory`, `hmp-banking`, `hmp-shops`, `hmp-interact`, `hmp-blips`, `viccs-core`, `viccs-ui` |
| **`viccs-ui`** *(evolução)* | `25` | Política central de ocultação da HUD nativa (`Hud.hideGroup` + recuperação `F10`), HUD completa (Saúde/Mana/Fome/Sede, 5 slots de magia, Minimapa quadrado com `MapCapture`/`Minimap` + fallback, Bússola horizontal `Camera.capture`, Tracker de Quests e `reduceMotion`) | Já existentes |
| **`viccs-core`** / **`viccs-sorting`** *(ajustes)* | `20` / `35` | Ponte `ecosystemBridge.js` para `viccs-needs`, `viccs-spells`, `viccs-quests`; `viccs-sorting` respeita conclusão da jornada inicial em Londres antes de teleportar novatos ao Salão Principal | Já existentes |

---

## 2. Schemas MariaDB (`MySQL.migrate`)

- **`viccs-needs` (`v1`):**
  - `viccs_character_needs` (`character_id` PK, `hunger` DECIMAL, `thirst` DECIMAL, `mana` DECIMAL, `max_mana` DECIMAL, `updated_at`)
- **`viccs-spells` (`v1`):**
  - `viccs_character_spells` (`character_id`, `spell_id`, `source`, `learned_at`, PK `(character_id, spell_id)`)
  - `viccs_character_spell_slots` (`character_id` PK, `slot_1`, `slot_2`, `slot_3`, `slot_4`, `slot_5`, `updated_at`)
- **`viccs-quests` (`v1`):**
  - `viccs_terms_acceptances` (`character_id` PK, `account_id`, `discord_id`, `terms_version`, `accepted_at`)
  - `viccs_character_quests` (`character_id`, `quest_id`, `status`, `steps_json`, `reward_claimed` TINYINT(1), `started_at`, `completed_at`, `updated_at`, PK `(character_id, quest_id)`)
  - `viccs_player_quest_state` (`character_id` PK, `tracked_quest_id`, `welcome_seen`, `london_arrived`, `updated_at`)

---

## 3. Pontos Geográficos & Fluxo Inicial

1. **Chegada em Londres — Beco Diagonal (`londres_beco_diagonal.txt`):**
   - `map: "/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap"`, `areaId: "Sil_LondonDungeon_DungeonMap"`, `position: { x: 305.65, y: -1162.27, z: 308.65 }`, `yaw: 109.96`, `virtualWorld: 0`.
2. **Termos & Boas-Vindas Diegéticas:**
   - Modal CEF (`viccs-quests/ui/terms/`) dentro da identidade `viccs-ui`. Sem aceite explícito, não concede Quest 1. Se fechar, reabre no próximo acesso elegível ou pelo Livro.
3. **Quest 1 — A Carta de Instruções:**
   - Item `sealed_letter` (ou `admission_letter`) registrado como `usable: true` no `hmp-inventory`. Ler a carta abre o pergaminho diegético (`viccs-ui` / `viccs-quests`) e confirma leitura no servidor → concede recompensa configurável de Galeões (`hmp-banking`) apenas 1 vez (`reward_claimed`).
4. **Quest 2 — Reunir os Materiais:**
   - Lojas configuráveis no Beco Diagonal registradas via `hmp-shops` vendendo itens configuráveis (`pewter_cauldron`, `glass_phials`, `brass_scales`, `spellbook_year1`, mais alimentos/bebidas em estabelecimento do Beco / Caldeirão Furado) e respeitando nomes/ícones canônicos quando mapeados pelo `hmp-inventory` (`native:*`).
   - Cada material tem etapa individual recalculada pelo inventário real confirmado no servidor (`hmp-inventory.inventory.get`). Se removido antes da conclusão, volta a pendente.
5. **Quest 3 — A Bolsa de Estudante em Gringotts → Estação de Hogsmeade:**
   - Ponto de interação `hmp-interact` no guichê de Gringotts (validação estrita de proximidade server-side).
   - Ao confirmar no guichê, credita bolsa configurável de Galeões via `hmp-banking`, informa novo saldo e motivo, e entrega `portkey_hogsmeade` (Chave de Portal configurável).
   - Usar a Chave de Portal (via inventário ou ponto de saída/Olho Mágico) valida posse no servidor, aplica Fade (`viccs-ui`), teleporta para **Estação de Trem de Hogsmeade** (`hogsmead_estacao_trem.txt`: `map: "/Game/Levels/Overland/Overland"`, `areaId: "Overland"`, `position: { x: 399893.84, y: -486100.69, z: -84959.85 }`, `yaw: -73.38`, `virtualWorld: 0`) e conclui a introdução!
6. **Integração com `viccs-sorting`:**
   - Enquanto o personagem ainda não concluiu a jornada inicial (`introCompleted` false), `viccs-sorting` não puxa o novato automaticamente no spawn em Londres; ao finalizar a Quest 3 em Hogsmeade (ou mediante interação no barco/Salão Principal), o fluxo segue naturalmente para a Seleção.

---

## 4. Política de Ícones & Itens Canônicos

- **Itens nativos mapeados (`native:*`):** mantêm exatamente `label` e `icon` canônicos do catálogo `hmp-inventory`.
- **Itens personalizados VICCS:** usam ícones dedicados em `viccs-ui/ui/assets/items/` (`carta-selada.png`, `bolsa-evidencias.png` e novos SVGs leves locais para `caldeirao`, `balanca`, `frascos`, `grimorio`, `chave-portal`, `suco-abobora`, `cerveja-amanteigada`, `bolo-caldeirao`, `sapo-chocolate`) declarados no `files` do `viccs-ui/package.json`.

---

## 5. Verificação Planejada

- Testes unitários puros (`service.test.js`) em `viccs-needs`, `viccs-spells`, `viccs-quests` e `viccs-ui` cobrindo:
  - Termos sem aceite bloqueando Quest 1 e persistência de aceite;
  - Quest 1 sem duplicidade de recompensa ao reler carta;
  - Quest 2 reagindo a adição e remoção de materiais no inventário;
  - Quest 3 validando distância no guichê + posse da Chave de Portal + idempotência;
  - Decaimento e consumo cruzado equilibrado de fome/sede + limites + Mana;
  - Política estrita `Lumos` inicial + bloqueio ao tentar equipar magia não aprendida + bloqueio de duplicata em 5 slots;
  - Bússola, marcadores e renderização DOM/VM da HUD completa no CEF.
- `node --check` em todos os arquivos `.js` e validação JSON de todos os configs.

