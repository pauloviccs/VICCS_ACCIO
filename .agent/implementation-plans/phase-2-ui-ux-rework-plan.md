# Plano de Implementação — Rework UI/UX Fase 2 (`viccs-*` + `hmp-*`)

- **Status:** ✅ Concluído e validado localmente (`v0.4.3`–`v0.4.4` · `55/55` testes em `node --test`)
- **Escopo:** Fase 2 UI/UX — Hub/Livro do Jogador, HUD Minimalista, Criador/Seletor de Personagem em Vanilla JS, Spawn Cinemático, Inventário estilo Tarkov + Equipamento 3D Live (`AvatarPreview`), Ficha/Varinha 3D, Cerimônia de Seleção Cinemática, Emotes, Lojas e Toggle Global `F10`.
- **Spec Visual & Técnica:** `design_spec_ui_ux_rework.md` (Artifact da sessão).

## Etapas

1. **[x]** Criar Spec Arquitetural e registrar plano de implementação no `.agent`.
2. **[x] Infraestrutura `viccs-ui` (Coordenador `AvatarPreview`, `ui/avatar-hole.js`, Livro/Hub `Esc` com Diamond Cards + HUD Minimalista):**
   - Criar `server/resources/viccs-ui/ui/avatar-hole.js` (`#hole`, `amp:hole:cover`, `ResizeObserver`, framing, drag-yaw).
   - Atualizar `server/resources/viccs-ui/client/main.js` e `server/main.js` com gerenciador único de `AvatarPreview`, ocultamento coordenado de `Hud.hideGroup`, toggles de HUD, bridge segura `player.gear` / `player.wand` e toggle global `F10` (Modo Menu Nativo).
   - Atualizar `server/resources/viccs-ui/config/default.json` com `featureToggles.hudEnabled` e seção `hud`.
   - Rework de `server/resources/viccs-ui/ui/book/{index.html,styles.css,app.js}` e criação de `server/resources/viccs-ui/ui/hud/{index.html,styles.css,app.js}`.
   - Expandir `server/resources/viccs-ui/test/service.test.js`.
3. **[x] `hmp-characters` (Criador Vanilla JS + Seletor Assimétrico) & `hmp-spawn` Cinemático:**
   - Reescrever `server/resources/hmp-characters/dist/creator.html` e `creator.js` em vanilla JS leve preservando todos os eventos do `hmp-characters/dist/client.js`.
   - Rework de `server/resources/hmp-characters/dist/index.html` e `server/resources/hmp-spawn/dist/{index.html,client.js}`.
   - Validar contrato do criador e spawn em VM/sintaxe.
4. **[x] Inventário Tarkov + Equipamento 3D + Compartimento Seguro (`hmp.inventory.ui/v1`):**
   - Criar `server/resources/viccs-ui/ui/inventory/{index.html,styles.css,app.js}` (aba Inventário Grid + Seguro + Inspeção 2.5D; aba Equipamento 8 slots ao redor de `#hole` `AvatarPreview` + estilos de varinha).
   - Configurar `server/data/hmp-inventory.json` (`ui.url`) e sincronizar feedback/troca de `gear` & `wand` via `viccs-ui` / `hmp-inventory`.
   - Testar lógica pura e fluxo DOM em Node.
5. **[x] Rework `viccs-characters` (Ficha 3D + Varinha), `viccs-sorting` (Câmera + Painel Flutuante), `hmp-emotes` e `hmp-business`:**
   - Atualizar UIs e clientes garantindo limpeza de `Camera`, `Hud.hideGroup`, exclusividade `AvatarPreview` vs `emotePreview` e captura de `F10` nas WebViews CEF.
6. **[x] Verificação Integral & Sync `.agent`:**
   - Rodar `node --test`, `node --check`, validação JSON e atualizar `.agent/overview/PROJECT_STATUS.md`, `.agent/memory/*` e `README.md`.

