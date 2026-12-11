# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `CONCLUÍDA` (Pacotes cumulativos `1.17.4.0.0.7d` → `1.17.4.0.0.7h`, Inventário Grid Tarkov/DayZ, correções `logs/37`..`logs/41`, `200/200` testes e sincronização de overview/memória + Git em **2026-12-10**).

## Entregas Recentes Consolidadas
- **Pacote VPS Mais Recente (`1.17.4.0.0.7h` — pronto para deploy):**
  - Corrige `ReferenceError: safeParse is not defined` em `viccs:inventory:consumeFx` (`viccs-ui/client/main.js`), adiciona pré-carregamento/retry em `playClientSfx`, re-registro resiliente de consumíveis em `viccs-needs/server/main.js` ao reiniciar `hmp-inventory` e rollback limpo do estado visual `.is-consuming` em `actionError` (`viccs-ui/ui/inventory/app.js`).
  - Bloqueia a tecla física `I` (`setInventoryKeySwallowed`) contra o menu nativo `Equipamento / Field Guide` em `viccs-ui/client/main.js` (liberada em `F10` Staff e `resourceStop`).
  - Restaura SFX de comércio e diálogos em `viccs-builder` (`hmp-audio` em `package.json`, `preferServerAudio: true` em `shops.js`/`server/main.js`, remoção de conflito `opts.bank` + fallback `ViccsUi.audioCue` em `validation.js` e suporte `hmp-audio` local no `shop-view.js`).
  - **`200/200` testes aprovados** (`11` arquivos `*.test.js`, `0` falhas, `0` ignorados); pacote [`server.zip`](../vps/updates/1.17.4.0.0.7h/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7h.md) com `627` entradas (`15.781.900` bytes, SHA-256 `a37a5385e2c473c26ddc54488af688aacfa6b96f6c956f8164fa8c863c9aaf42`).
- **Base Acumulada `7d` → `7g` Incluída:**
  - `7d`: Builder 100% por listas, **Create a Shop** (`viccs_npc_shops` v3 + NUI `ui/shop/`), menu expansível no Livro `ESC` e fechamento do Mapa `M` com `ESC` (`6c5136b`).
  - `7e`: Aba **Gringotes** no F4, **debuff de mana** + **Escudo Mágico** (`viccs-needs` v2) + **dano letal por fome/sede zeradas**, fade suave da HUD no Mapa `M`, resolução de conflito `ESC` (`/builder` e `/poly` via `viccs:ui:overlayClosed`) e SFX/animações categorizadas de NPCs.
  - `7f`: Rework **Inventário Grid Tarkov/DayZ** (`viccs-ui` `v2` `viccs_inventory_layouts`, `grid-engine.js`, `viccs-inventory.json`, consumo visual em tempo real e **Expansor de Mochila Mágica**) + correção do loop eterno de "borbulhar" (`Nurturing_Brewing_CompleteBrewing_Play`) e clipes legados (`logs/38`).
  - `7g`: Abertura garantida da WebView Grid (`hmp-inventory` `DEFAULT_VIEW_URL`), seletor `#inp-node-speaker` por lista de NPCs e pré-load curado de soundbanks.
- **Sincronização do Cortex & Git:**
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](../overview/PROJECT_STATUS.md), [`README.md`](../../README.md), [`active_task.md`](active_task.md), [`todos.md`](todos.md) e [`changelog.md`](changelog.md).

## Próximo Passo Operacional
- Extrair `.agent/vps/updates/1.17.4.0.0.7h/server.zip` na VPS (limpando `.packages/` e preservando os 4 JSONs secretos em `server/data/`), confirmar as migrations `viccs_npc_shops` (`v3`), `viccs_character_needs` (`v2`) e `viccs_inventory_layouts` (`v2`) e validar em jogo consumo no Grid, tecla `I` isolada do menu nativo e SFX de lojas/NPCs.
