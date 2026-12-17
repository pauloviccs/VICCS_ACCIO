# Contexto & Especificação: `viccs-builder` (Build Mode, NPCs e Diálogos)

> **Para quem é este arquivo:** agentes de IA (Claude, Gemini etc.) e desenvolvedores que vão implementar o novo resource **`viccs-builder`** no monorepo `VICCS_ACCIO`.
> **Onde colocar no repositório:** `.agent/skills/world-builder-npc-dialogue.md` (formato das demais skills) ou `.agent/implementation-plans/`.
> **Base da análise:** leitura direta do repositório (`README.md`, `.agent/**`, `server/resources/viccs-admin`, `viccs-zones`, `viccs-ui`, `viccs-quests`, `viccs-core`). Tudo marcado **[VERIFICADO]** foi visto no código; tudo marcado **[VERIFICAR]** NÃO foi confirmado, porque os `hmp-*` e seus `types.d.ts` não estão no Git (só os `viccs-*`). Resolva os **[VERIFICAR]** antes de codar a parte que depende deles (seção 13).

---

## 1. Objetivo (em 6 linhas)

Criar **um novo modal staff** aberto pelo **Painel `F4`** (igual ao PolyZone Studio e ao modal de Feitiços), com a **mesma identidade visual** dos outros scripts do servidor, que permita a **admins** (`admin` / `super_admin`) editar o **mundo livre** em tempo real:

1. **Build Mode de props:** lista de props/assets do Hogwarts Legacy, colocar no mundo, mover/rotacionar (e escalar, se a API permitir) com **Gizmo 3D**, salvar.
2. **Persistência global:** o que o admin coloca fica **salvo no servidor** e visível **para todos** (server e client), reaparecendo após restart, de forma **otimizada** (streaming por proximidade).
3. **Painel de criação de NPCs:** todas as opções necessárias para um NPC totalmente interativo (aparência, posição, comportamento, interação, vínculo com loja/missão/diálogo).
4. **Animações em loop:** lista de animações por NPC, executadas em loop/sequência.
5. **Diálogos com opções:** árvore de diálogo, múltiplas escolhas por nó, **recompensas** e condições, tudo validado no servidor.
6. **Referência de UX:** o modo de decoração da Sala Precisa do Hogwarts Legacy. É apenas inspiração; o nosso é um sistema próprio por script, não há como "acionar" o nativo.

**Fora de escopo (não fazer):** editar o mapa cozido do mod `#1520949`; criar mapas (ver `.agent/dev-progress/GUIA_EDICAO_E_CRIACAO_DE_MAPAS.md`, Caminho 1: camada aditiva via servidor); alterar o framework ArcaneMP ou os `hmp-*` (regra do projeto: o framework fica coeso, só se adiciona/estende).

---

## 2. O que já existe e DEVE ser reaproveitado

| Necessidade | Já existe em | Como reaproveitar |
| :--- | :--- | :--- |
| Abrir modal staff a partir do F4 | `viccs-admin/server/main.js` ação `open-polyzone` (≈ linhas 1666-1690) | Copiar o padrão: checar acesso, `getOptApi('viccs-builder').openStudio`, `closePanel`, auditoria, `setTimeout(95ms)` |
| Card/botão no F4 com capability | `viccs-admin/ui/panel/index.html` (`#card-polyzone-super`) e `ui/panel/app.js` (≈ linhas 224-229 e 1230-1233) | Novo card `#card-builder` com `data-cap="admin.builder.manage"` |
| Estrutura de "Studio" CEF separado | `viccs-zones` (`ui/index.html`, `ui/app.js`, `ui/overlay.html`, `client/main.js`) | Mesmo esquema: `dashboardView` (painel) + `overlayView` (canvas transparente) |
| Controle de foco/teclado | `viccs-zones/client/main.js`: `Hmp.input.controls.acquire`, `Web.focusView(view, true/false)`, atalhos `Hmp.input.shortcuts.register` | Copiar o padrão (inclusive minimizar o painel e devolver a câmera ao admin) |
| Projeção 3D→2D e raycast | `viccs-zones/client/debug-renderer.js`: `Camera.worldToScreen` (+ fallback matemático), `Camera.screenToRay`, `World.lineTrace` | Base do desenho do Gizmo e da mira de colocação |
| Trace de chão pelo client | `viccs:zones:groundTraceRequest` / `groundTraceResult` (`viccs-zones/server/events.js` ≈ linhas 216 e 273) | Mesmo fluxo para "grudar no chão" |
| Voo livre (noclip) do admin | `viccs-zones` (`viccs:zones:flyMode`) e `viccs-admin` (NoClip) | O Builder pede voo ao `viccs-admin` via API opcional, não reimplementa |
| Persistência SQL versionada | `viccs-zones/server/database.js` (`mysql.migrate('viccs-zones', [...])`, `upsert`, exportação atômica `.tmp` → `rename`) | Mesmo padrão em `viccs-builder` |
| Spawn de NPC | `viccs-zones/server/procedural-engine.js` `spawnProceduralMob` (≈ 231-300): `hmpNpcs.spawn({ resource, enemyId, position, yaw, disposition, ... })`, `hmpNpcs.setVirtualWorld`, `hmpNpcs.movement.along(...)`; fallback `NPC.create` | Mesma chamada, com `disposition: 'friendly'` [VERIFICAR valores aceitos] |
| Catálogo de NPCs HL | `hmp-npcs.catalog` (`catalog.has(id)`), 39 entidades HL listadas em `viccs-zones/shared/constants.js` | Fonte da lista de arquétipos |
| Objeto 3D no mundo (props) | `procedural-engine.js` ≈ 480-520: `hmp-interact.register({ ..., object: { model, yaw, collision, streamRange } })` e `resolvePropModelPath()` | Único caminho de criação de prop **confirmado no código** (ver risco R2) |
| Interação 3D / prompt `F` | `hmp-interact` (`register`, `unregister`, `list`, `setEnabled`) + Olho Mágico `Alt` em `viccs-ui` | NPC e props interativos entram aqui. **Sem comando de chat obrigatório.** |
| Notificações, áudio, reward card | `viccs-ui` (`notify`, `audioCue`), `viccs-quests/ui/reward` | Feedback de recompensas |
| Autorização por papel | `viccs-admin` `getAccess` / `hasCapability`; `viccs-zones` `hasDashboardAccess` (usa `ViccsCore.roles.getPlayerRoleInfo`, `Core.groups.effective`, bootstrap `hmp-admin`) | `viccs-builder` replica a checagem (acoplamento zero, regra 4) |
| Auditoria | `ViccsCore.audit.record({ resource, action, actorCharacterId, actorName, targetCharacterId, reason, after })` | Toda ação do Builder é auditada |
| Config + override | `ViccsCore.config.load(RESOURCE, defaultConfig)` + `server/data/viccs-{nome}.json` + `.example.json` | Obrigatório |
| Catálogo de `SM_*`/props já mapeados | `server/data/viccs-seating.example.json` (70+ `propTypes`, 60+ malhas HL) e `LevelObjects.near/objects/describe/seats` (`viccs-ui/client/main.js` ≈ 2081-2260) | Ponto de partida do catálogo e fonte para descobrir malhas existentes no mundo |

---

## 3. Regras inegociáveis do projeto (resumo aplicável)

Fonte completa: `.agent/global-rules/rules.md`, `guidelines/{code_style,resource_conventions,ui_ux}.md`.

1. **Server-authoritative.** O client só renderiza e **solicita**. Posição, escala, existência de prop/NPC, escolha de diálogo e recompensa são **validadas e aplicadas no servidor**.
2. **Config-driven.** Nenhum limite/valor hardcoded: tudo em `config/default.json` + override `server/data/viccs-builder.json` (+ `.example.json`).
3. **Eventos** `viccs:builder:{ação}`. Exports públicos estáveis. Obrigatório exportar **`status()`** (`{ resource, version, enabled, ready, dependencies, stats }`).
4. **Zero acoplamento:** nunca `require` de outro resource; só `Events`, `Imports.get`, `Exports.register`, e `getOptApi()`/`safeImport` para opcionais.
5. **Logs** com prefixo `[viccs-builder]`; `try/catch` em todo async; erro de banco nunca vai ao client; **SQL só com `?`**.
6. **Rate limit** em todo evento client→server (`Hmp.rateLimit.create`) + `Hmp.validation`.
7. **UI:** tokens, molduras e animações do `viccs-ui`/`website/` (seção 6). Fontes **locais**. WebView CEF **sem GPU**: nada de WebGL/Three.js dentro do CEF.
8. **Controles:** `Alt` = Olho Mágico (mundo), `Esc` = Livro. O Studio é ferramenta **staff aberta pelo F4**; `Esc` fecha o Studio e **libera `Hmp.input.controls`**; sempre `Web.focusView(id, false)` ao devolver o controle.
9. **Runtime client:** nunca assumir o global `Input` (`typeof Input !== 'undefined'`); `Camera.activate/restore` só com objeto `{ duration, curve }` ou sem argumento.
10. **Estilo:** 4 espaços, aspas simples, `;` sempre, trailing comma, 120 colunas, arquivos `kebab-case`, cabeçalho padrão `// ═══ VICCS Accio — ... ═══`.
11. **Release:** ao terminar, empacotar em `.agent/vps/updates/<versão>/` (a próxima após `1.64.1.0.0.6n` é **`1.64.1.0.0.6o`**) com `server.zip` e `INSTRUCOES_DEPLOY_VPS_<versão>.md`. Nunca incluir `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`.
12. **Testes:** `node --test server/resources/viccs-*/test/*.test.js`. Estado atual: **168/168** aprovados. Não pode regredir.

---

## 4. Arquitetura proposta

### 4.1 Novo resource

```text
server/resources/viccs-builder/
├── package.json
├── config/default.json
├── shared/
│   ├── constants.js          # enums, limites, tipos de recompensa/condição
│   ├── gizmo-math.js         # matemática PURA do gizmo (testável com node --test)
│   └── validation.js         # normalizeProp / normalizeNpc / normalizeDialogue
├── server/
│   ├── main.js               # boot, exports, registro no ViccsCore.registry
│   ├── access.js             # hasBuilderAccess (admin/super_admin/bootstrap)
│   ├── database.js           # migrations + CRUD (props, npcs, dialogues, claims)
│   ├── spatial-index.js      # grade espacial (células) em memória
│   ├── world-streamer.js     # ativa/hiberna props e NPCs por proximidade
│   ├── props.js              # criar/mover/remover objetos no mundo
│   ├── npcs.js               # spawn, animações em loop, patrulha, interação
│   ├── dialogues.js          # sessão de diálogo, condições, recompensas
│   ├── rewards.js            # aplica recompensas (adaptadores por resource)
│   ├── events.js             # eventos client→server (rate limit + validação)
│   └── commands.js           # /builder (atalho opcional para abrir o Studio)
├── client/
│   ├── main.js               # views, foco, atalhos, ponte CEF↔server
│   ├── gizmo-renderer.js     # projeção + desenho + hit-test do gizmo
│   └── dialogue-view.js      # UI do jogador (diálogo) e câmera
├── ui/
│   ├── studio/               # modal staff (index.html, styles.css, app.js)
│   ├── overlay.html          # canvas transparente (gizmo, rótulos, ghost)
│   └── dialogue/             # caixa de diálogo do jogador (Pergaminho)
└── test/                     # gizmo-math, validation, spatial-index, dialogues, rewards
```

`package.json`: seguir `resource_conventions.md`. **`priority: 45`** (sistemas VICCS 40-59). `resourceDependencies`: `hmp-lib`, `hmp-core`, `hmp-mysql`, `hmp-interact`, `hmp-npcs`, `hmp-ui`, `viccs-core`, `viccs-ui` (todos `0.12.0` para `hmp-*` e `1.0.0` para `viccs-*`). `clientScripts`: `client/gizmo-renderer.js`, `client/dialogue-view.js`, `client/main.js`. `files`: `client/**`, `shared/**`, `ui/**/*`. Todos os demais (`hmp-emotes`, `hmp-inventory`, `hmp-banking`, `hmp-houses`, `viccs-spells`, `viccs-quests`, `viccs-economy`, `hmp-world`) são **opcionais via `getOptApi`**.

`exports` declarados e registrados: `builder`, `openStudio`, `listProps`, `getProp`, `listNpcs`, `getNpc`, `openDialogue`, `status`.

### 4.2 Fluxo F4 → Studio

```text
F4 (viccs-admin) → card "Build Mode" → send('action', { action: 'open-builder' })
  → viccs-admin/server: valida acesso + capability, audita, fecha o F4
  → getOptApi('viccs-builder').openStudio(player)
  → viccs-builder/server: re-valida acesso (não confia no admin), emite 'viccs:builder:openStudio' com snapshot
  → viccs-builder/client: Hmp.input.controls.acquire + Web.showView + Web.focusView(studioView, true)
```

### 4.3 Integração exata no `viccs-admin` (mudança mínima)

1. **`ui/panel/index.html`:** novo `<article class="tp-home-banner power-test-banner hidden" id="card-builder" data-cap="admin.builder.manage">` na aba **Poderes**, copiando o card do Polyzone. Eyebrow: `Exclusivo Admin · Build Mode`. Título: `Build Mode · Mundo, NPCs & Diálogos`. Botão `#btn-open-builder` (`btn-primary btn-compact`).
2. **`ui/panel/app.js`:** referenciar `card-builder`/`btn-open-builder`; no bloco que hoje faz `canOpenPolyzone` (≈ 224-229) mostrar o card se `capabilities.has('admin.builder.manage')`; no `click` fazer `send('action', { action: 'open-builder' })`.
3. **`server/main.js`:** nova ramificação `if (action === 'open-builder')` espelhando `open-polyzone`: checar `access.capabilities.includes('admin.builder.manage')`; mensagem de feedback se o resource estiver inativo; `closePanel(player)`; `recordAudit(player, 'admin.builder.open', player, 'Painel F4 -> Build Mode')`; `setTimeout(95)` chamando `openStudio`.
4. **`config/default.json` → `access.roleRules`:** `admin` e `super_admin` já têm `"*"`. **Não** adicionar `admin.builder.manage` a `mod`/`moderator`. Se o grupo precisar ser explícito, listar a capability só em `admin`.
5. **`test/service.test.js`:** cobrir a nova capability (admin ok, mod negado).
6. **Não** adicionar `viccs-builder` em `resourceDependencies` do `viccs-admin` (é opcional, como `viccs-zones`).

---

## 5. Identidade visual e interface (obrigatório)

Fonte: `.agent/guidelines/ui_ux.md`, `.agent/skills/{create-ui-panel,visual-consistency-and-magic-motion}.md`, `viccs-admin/ui/panel/{index.html,styles.css}`.

- `<html lang="pt-BR" data-house-theme="gryffindor">` (o tema real vem de `viccs:theme:changed`).
- Importar `fw://resources/viccs-ui/ui/tokens.css` e `fw://resources/viccs-ui/ui/ornaments.js`; chamar `ViccsOrnaments.enhanceSelects()` (o `<select>` branco nativo do CEF é proibido).
- Casca idêntica ao F4: `#studio-overlay.overlay` > `section.frame.admin-shell` > `header.admin-header` (`.eyebrow`, `h1.title`, `.admin-subtitle`, `.quick-pills`, botão `Fechar` com `<kbd class="kbd-inline">ESC</kbd>`) > `#admin-divider` > `nav.admin-tabs` (`.tab-btn[role=tab]`) > `main.admin-body` (`.tab-panel`) > `footer.admin-footer` (legenda de atalhos + `.admin-feedback` com `aria-live`).
- Componentes: `.frame` + cantoneiras, `.btn-primary` / `.btn-secondary` chanfrados (`--bevel`), `.arcane-input`, `.arcane-select`, `.state-pill`, `.power-card`, `.check-row`, `.field-row`, `.kbd-inline`, `.section-meta`, `.empty-box`. Reutilizar as classes do `viccs-admin/ui/panel/styles.css` (copiar para `ui/studio/styles.css`; não inventar CSS genérico).
- Tipografia (Nova IDV ACCIO): `Cinzel` (títulos), `Plus Jakarta Sans` (corpo), `EB Garamond` (cartas/pergaminho), `JetBrains Mono` (IDs/coordenadas). Base `#0A0808`, ouro `#D89B35`/`#F5D276`. Fontes **empacotadas localmente**.
- Animação: só `transform`/`opacity`/`filter`, `--ease-arcane`; respeitar `prefers-reduced-motion`; hit targets ≥ 44 px; `:focus-visible` em tudo.
- **Sem 3D dentro do CEF.** Miniaturas 3D de assets não existem; a lista é texto + categoria + busca, e a **pré-visualização é um "fantasma" no mundo** (seção 7.3). Para NPC humano usar `AvatarPreview` somente se necessário e seguindo as restrições da doc (1 figura por client, sem animar o `#hole`).

### 5.1 Abas do Studio

| Aba | Conteúdo |
| :--- | :--- |
| **Props** | Catálogo (busca, categorias, favoritos, recentes), controles de colocação, lista dos props colocados na área (filtro por distância/categoria), ações em lote |
| **Transformação** | Posição/rotação/escala numéricas, modo do gizmo, snap, "grudar no chão", duplicar, remover, travar |
| **NPCs** | Lista de NPCs, painel de criação/edição (seção 8), botão "Posicionar com gizmo", testar animação/diálogo |
| **Diálogos** | Editor de nós e opções, condições, recompensas, validador, "Testar como jogador" |
| **Mundo** | Estatísticas (`status()`), props/NPCs ativos vs. hibernados, exportar/importar JSON, auditoria recente |

Rodapé fixo com a legenda dos atalhos do modo ativo.

---

## 6. Controles e estados do Studio

Contrato (`Alt`/`Esc` da seção 3) respeitado; o Studio usa `Hmp.input.controls.acquire({ resource: 'viccs-builder', id: 'studio' })`.

| Estado | Foco CEF | Câmera | O que o admin faz |
| :--- | :--- | :--- | :--- |
| **Painel** | `focusView(studio, true)`, cursor livre | congelada | Navega abas, escolhe asset/NPC |
| **Mira (Aim)** | `focusView(studio, false)` | livre (voo noclip) | Mira com o retículo central, coloca/seleciona (`Camera.screenToRay({ x: .5, y: .5 })` + `World.lineTrace`) |
| **Gizmo** | `focusView(overlay, true)`, cursor livre | congelada | Arrasta as alças do gizmo com o mouse |

Teclas sugeridas (**validar conflitos** em `Hmp.input.shortcuts`; já usadas: `F3`, `F4`, `F6`, `F8`, `F10`, `K`, `I`, `M`, `V`, `Alt`, `Esc`): `Tab` alterna Painel/Mira/Gizmo (padrão do `/poly`), `1/2/3` modo mover/rotacionar/escalar, `Enter` confirma, `Delete` remove, `Ctrl+Z`/`Ctrl+Y` desfaz/refaz, `Ctrl+D` duplica, `X` alterna espaço Mundo/Local. Documentar a lista final no rodapé e em `GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`.

`Esc`: sai do Gizmo → Mira → Painel → fecha o Studio, nessa ordem; ao fechar sempre `Web.focusView(..., false)`, soltar o lease, restaurar câmera e **limpar tudo em `resourceStop`**.

---

## 7. Módulo A: Build Mode de props

### 7.1 Catálogo de assets

- **Arquivo de dados:** `server/data/viccs-builder-catalog.json` (+ `.example.json`), carregado no boot, indexado em memória.
- **Entrada:**

```json
{
    "id": "chest_hw_a",
    "label": "Baú de Hogwarts (A)",
    "category": "Containers",
    "tags": ["baú", "hogwarts", "container"],
    "model": "/Game/Environment/Hogwarts/Meshes/Containers/Hogwarts/BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C",
    "defaults": { "scale": 1.0, "collision": true },
    "validated": true,
    "source": "constants.js"
}
```

- **`validated`**: só `true` quando o servidor **conseguiu criar e destruir** o objeto (teste real). Props com `validated: false` aparecem **desabilitados** no Studio com o motivo. Isto existe por causa do erro real `rejected mesh path` (`logs/25`, ver `.agent/vps/updates/1.64.1.0.0.6l/`): o `WorldObject.create` **só aceita certos caminhos**.
- **Como popular "todos os assets":** (1) semear com os caminhos já confirmados (`viccs-zones/shared/constants.js`, `RESOURCE_PROP_PRESETS`; `viccs-seating.example.json`); (2) criar `scripts/build-prop-catalog.mjs` que converte um export do **FModel** (somente leitura, ver Guia de Mapas, seção 2) em `catalog.json`, classificando por pasta (`/Game/Environment/...`, `/Game/Gameplay/...`); (3) comando staff `/builder probe <categoria|id>` que testa criar+destruir em lote e grava `validated`. O catálogo completo é **dado**, não código: o agente de IA não deve inventar caminhos. Se um caminho não puder ser validado, fica `validated: false`.
- Normalizar caminhos com a mesma regra de `resolvePropModelPath` (sufixo `.Nome` automático para `/Game/...` sem ponto).
- **Busca:** índice em memória (label + tags + categoria), resposta paginada (≤ 60 itens) via `viccs:builder:catalog:query`; nunca enviar o catálogo inteiro ao CEF.

### 7.2 Registro de um prop colocado

```json
{
    "propId": "p_8f3a1c",
    "catalogId": "chest_hw_a",
    "model": "/Game/.../BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C",
    "position": { "x": 366784.0, "y": -461527.0, "z": -82610.0 },
    "rotation": { "pitch": 0.0, "yaw": 90.0, "roll": 0.0 },
    "scale": { "x": 1.0, "y": 1.0, "z": 1.0 },
    "map": "Overland",
    "areaId": null,
    "virtualWorld": 0,
    "floorId": null,
    "collision": true,
    "locked": false,
    "rev": 1
}
```

Unidades: **centímetros** (Unreal), ângulos em **graus**. `map`/`areaId`/`virtualWorld`/`floorId` seguem o que o `viccs-zones` já usa para não "vazar" props entre mapas (Overland, Castelo, Hogsmeade, Beco Diagonal `Sil_LondonDungeon`, Virtual Worlds).

### 7.3 Fluxo de colocação

1. Admin escolhe o asset no catálogo → estado **Mira**.
2. Client mostra o **fantasma** no ponto do retículo (`Camera.screenToRay` → `World.lineTrace` com `channel: 'visibility'`, `ignoreLocalPlayer: true`). [VERIFICAR] se existe objeto "só local" para o fantasma; se não, o fantasma é um objeto real marcado `preview` visível só para o admin (`setVisibleFor`, como o palco do Olivaras em `viccs-quests`) e destruído ao cancelar.
3. `Enter`/clique → `viccs:builder:prop:place` (`catalogId`, posição, yaw). Servidor valida (secção 11), cria o objeto, grava, devolve `propId`.
4. O prop recém-criado entra **selecionado com o gizmo**. Ajusta e confirma → `prop:commit`.

### 7.4 Gizmo 3D

**Não existe gizmo nativo.** Implementar como **canvas 2D no `overlay.html`** (padrão do `debug-renderer.js` do `viccs-zones`), com matemática pura em `shared/gizmo-math.js`.

- **Modos:** mover (3 eixos + 3 planos + centro livre no plano do chão), rotacionar (anéis por eixo; mínimo obrigatório: **yaw**), escalar (uniforme + eixos, se a API aceitar, ver R1).
- **Espaços:** Mundo e Local (alternar).
- **Desenho por frame:** projetar origem + pontas dos eixos com `Camera.worldToScreen` (usar o fallback matemático do `debug-renderer.js` quando indisponível). Tamanho do gizmo em pixels constante, independente da distância.
- **Hit-test:** distância 2D ponto→segmento com tolerância de ~10 px; alça sob o cursor destacada (ouro `--color-gold-bright`); eixos X/Y/Z com cores distintas e **contraste ≥ 4.5:1**.
- **Arrasto (funções puras e testáveis):**
  - eixo: ponto mais próximo entre a **reta do eixo** e o **raio do mouse** (`Camera.screenToRay`);
  - plano: interseção raio×plano;
  - rotação: ângulo entre o vetor inicial e o atual no plano ortogonal ao eixo;
  - escala: razão de distâncias ao centro projetado.
- **Snap** (config): passos de posição `1/5/10/25/50/100 cm`, ângulo `5/15/45/90°`, escala `0.05`; `Shift` = fino, `Ctrl` = snap. **Grudar no chão:** pedir `groundTrace` ao client (padrão do `/poly`).
- **Precisão alternativa:** campos numéricos na aba Transformação + setas/`PageUp/PageDown` (nudge), úteis se o arrasto por mouse ficar limitado (R5).
- **Rede:** durante o arrasto enviar `viccs:builder:prop:transform` a **≤ 10 Hz** (`rateLimit`), servidor aplica no objeto vivo **sem gravar no banco**; só `prop:commit` (ao soltar/confirmar) grava (com `rev + 1`). Cancelar restaura o último `rev` confirmado.
- **Undo/Redo:** pilha por sessão (profundidade configurável), cada item = `{ propId, antes, depois }`. Remover é desfazível enquanto a sessão durar (soft delete).

### 7.5 Operações

Colocar, mover, rotacionar, escalar, duplicar (com deslocamento), remover, travar/destravar (`locked`), selecionar por mira, selecionar da lista, **multi-seleção** e mover em grupo (fase posterior), agrupar por "set" (campo `groupId`, útil para decorar cômodos inteiros).

---

## 8. Módulo B: NPCs

### 8.1 Campos do painel de criação (todas as opções)

| Grupo | Campos |
| :--- | :--- |
| **Identidade** | `npcId` (slug único), nome exibido, título/cargo, exibir nametag, papel (`generic`, `shopkeeper`, `professor`, `questgiver`, `guard`), era (`EraGate`: nome/cargo por era) |
| **Modelo** | Arquétipo do `hmp-npcs.catalog` (39 entidades HL) **ou** humano via `Character.create` com aparência/vestes [VERIFICAR]; escala; cor/variação quando suportado |
| **Posição** | Posição, yaw (gizmo), `map`/`areaId`/`virtualWorld`/`floorId`, "usar minha posição atual" |
| **Estado** | `enabled`, invencível, `disposition` (`friendly`/`neutral`/`hostile`), respawn no restart, vida máxima |
| **Comportamento** | `idle` (parado), `wander` (raio), `patrol` (lista de pontos com `wait` e `gait`, via `hmp-npcs.movement.along`), `follow` (alvo, distância), olhar para o jogador próximo (`lookAt`) |
| **Animações** | Lista ordenada (seção 8.2) |
| **Interação** | Rótulo do prompt ("Falar com {npc.name}"), `radius`/`promptDistance`, cooldown, requisitos (casa, grupo/cargo, item, feitiço, Galeões, etapa de missão), mensagem de bloqueio (estado `Bloqueado` do Olho Mágico) |
| **Vínculos** | `dialogueId` (Módulo C), `shopId` (`hmp-shops`), `questId` (`viccs-quests`) |
| **Som** | Cue ao iniciar/encerrar diálogo (`viccs-ui.audioCue`, one-shot, **sem loop**) |
| **Meta** | Notas internas, `createdBy`, `updatedBy`, `rev` |

### 8.2 Animações em loop

```json
"animations": {
    "mode": "loop",
    "items": [
        { "id": "idle_read", "clip": "/Game/Animation/Human/<clip>.<clip>", "loop": true, "durationMs": 0, "gapMs": 0, "weight": 1 },
        { "id": "wave",      "clip": "/Game/Animation/Human/<clip>.<clip>", "loop": false, "durationMs": 3000, "gapMs": 8000, "weight": 2 }
    ],
    "playOnlyWhenPlayersNear": true
}
```

- Modos: `loop` (um clipe contínuo), `sequence` (ordem fixa), `random` (peso), `idleThenRandom`.
- **Lista de animações:** montar a partir do `hmp-emotes` (`emotes`, `aliases`; catálogo já traz `enter/loop/exit` verificado, ver `viccs-seating.example.json`) **[VERIFICAR export exato]**. Formato de clipe confirmado: `/Game/Animation/Human/Hu_..._anm.Hu_..._anm` (ver `viccs-quests/client/main.js` linhas 38-40).
- **Como tocar em NPC:** o único precedente confirmado no repo é `LocalPlayer.playClip(clip, { loop, hold })` (jogador local). Para NPC **[VERIFICAR]**: método de `hmp-npcs`/`NPC` para reproduzir clipe, ou StateBag. Se for client-side, o servidor envia `{ npcId, clip, loop }` só aos clients próximos.
- **Otimização:** o agendador de animação roda **só para NPCs ativos** (perto de jogadores). Nada de timer por NPC: um único tick agrupado (ex. 500 ms).
- No painel: botão **Pré-visualizar** (toca no NPC real, só para o admin), reordenar por arrastar, duplicar item.

### 8.3 Pipeline de spawn (`server/npcs.js`)

1. `normalizeNpc(def)` valida e aplica defaults.
2. Se `hmpNpcs.catalog.has(archetype)` → `hmpNpcs.spawn({ resource: 'viccs-builder', enemyId, position, yaw, disposition, scale, ... })`; senão fallback nativo (`NPC.create`), como em `spawnProceduralMob`.
3. `hmpNpcs.setVirtualWorld` quando `virtualWorld > 0`.
4. Registrar interação em `hmp-interact.register({ id, resource, label, position, radius, promptDistance, requirements, handler })`. O handler abre o diálogo (`dialogues.open(player, npcId)`).
5. Aplicar comportamento (`movement.along`/wander/follow) e iniciar o agendador de animação.
6. Hibernar/reativar pelo `world-streamer` (seção 10).

---

## 9. Módulo C: Diálogos com opções e recompensas

### 9.1 Modelo de dados (JSON, armazenado em `viccs_npc_dialogues.definition_json`)

```json
{
    "dialogueId": "fig_boas_vindas",
    "label": "Boas-vindas do Prof. Fig",
    "start": "n1",
    "nodes": {
        "n1": {
            "speaker": "{npc.name}",
            "text": "Ah, {player.name}! Da casa {player.house}, certo? Em que posso ajudar?",
            "anim": "wave",
            "options": [
                {
                    "id": "o_missao",
                    "label": "Preciso de uma tarefa.",
                    "conditions": [{ "type": "minGalleons", "value": 0 }],
                    "next": "n2"
                },
                {
                    "id": "o_presente",
                    "label": "Você disse que tinha um presente?",
                    "conditions": [{ "type": "notClaimed" }],
                    "rewards": [
                        { "type": "item", "itemId": "<id válido no hmp-inventory>", "count": 1 },
                        { "type": "galleons", "amount": 5 }
                    ],
                    "once": true,
                    "next": "n3"
                },
                { "id": "o_sair", "label": "Até logo.", "end": true }
            ]
        },
        "n2": { "speaker": "{npc.name}", "text": "...", "options": [{ "id": "o_voltar", "label": "Voltar", "next": "n1" }] },
        "n3": { "speaker": "{npc.name}", "text": "Aproveite!", "options": [{ "id": "o_fim", "label": "Obrigado.", "end": true }] }
    }
}
```

- Variáveis de texto: `{player.name}`, `{player.house}`, `{npc.name}` (resolvidas **no servidor** antes de enviar).
- Cada nó: `speaker`, `text`, `anim` (id da animação do NPC), `audioCue` opcional, `options[]` (**mínimo 1**, máximo configurável, sugerido 6).
- Cada opção: `id` (único no diálogo), `label`, `conditions[]`, `rewards[]`, `once`, `cooldownMs`, `next` **ou** `end: true`, `onSelect` (eventos/flags).

### 9.2 Condições (todas verificadas no servidor)

`house`, `group`/`role`, `hasItem`, `hasSpell`, `minGalleons`, `questStage`, `flag`, `notClaimed`, `era`. Opção com condição falsa aparece **desabilitada com motivo breve** (alinhado ao estado `Bloqueado` do Olho Mágico) ou oculta, conforme `hideWhenLocked`.

### 9.3 Recompensas (adaptadores em `server/rewards.js`)

| Tipo | Destino | Observação |
| :--- | :--- | :--- |
| `item` | `hmp-inventory` (`player.inventory.patch(ops)` aceita apenas `give`, `remove`, `move`; **nunca `equip`**) | Validar `itemId` contra o catálogo do `hmp-inventory` |
| `galleons`/`sickles`/`knuts` | `viccs-economy` / `hmp-banking` [VERIFICAR contrato] | Política de moeda: 1 Galeão = 17 Sicles; 1 Sicle = 29 Nuques |
| `spell` | `viccs-spells` (mesma API usada pelo modal de ensino do F4, persiste em `viccs_character_spells`) [VERIFICAR nome do export] | Fonte `source: 'dialogue'` |
| `housePoints` | `hmp-houses.points` (ledger auditado) | Limites estritos |
| `questStage` | `viccs-quests` [VERIFICAR API] | Opcional |
| `notify` | `viccs-ui.notify` | Sempre mostrar o que foi recebido |

Regras: aplicar as recompensas de uma opção de forma **atômica** (se uma falha, nenhuma é entregue; tentar reverter as já aplicadas e logar); respeitar **limites por config** (máx. de Galeões/itens por opção, lista de itens permitidos, teto de pontos); **`once` e `cooldownMs` por personagem** via `viccs_dialogue_claims` (chave `character_id + dialogue_id + option_id`).

### 9.4 Fluxo (server-authoritative)

```text
Olho Mágico (Alt) mira NPC → prompt "Falar" → F
→ hmp-interact handler (server) → dialogues.open(player, npcId)
   valida: distância, NPC enabled, requisitos, jogador sem outro diálogo/modal ativo
→ server guarda sessão { characterId, npcId, dialogueId, nodeId } e emite 'viccs:builder:dialogue:node' (texto já resolvido + opções visíveis/desabilitadas)
→ client abre UI de diálogo, Camera.lookAt(NPC), Hmp.input.controls.acquire
→ jogador escolhe: Events.emitServer('viccs:builder:dialogue:choose', { optionId })  (rate limit)
→ server valida: sessão existe, optionId pertence ao nó ATUAL, condições, claims → aplica rewards → grava claim → avança nó
→ ... até end → 'viccs:builder:dialogue:close' → client Camera.restore() (sem argumento ou com objeto) + libera controles
```

Cancelamento/recuperação: `Esc` fecha o diálogo sem aplicar nada pendente; desconexão, morte, teleporte ou distância excedida **encerram a sessão no servidor**; ao fechar sempre liberar `Hmp.input.controls` e `Web.focusView(id, false)`. O client **nunca** envia o `nodeId` de destino: só `optionId`.

### 9.5 UI do jogador

Caixa de diálogo diegética no estilo **Pergaminho** (`viccs-ui`), com moldura `.frame`, nome do NPC (`.eyebrow`), texto (`EB Garamond`), opções como botões chanfrados, teclas `1..6`/mouse/`Enter`, efeito de digitação curto (opcional, respeitar `prefers-reduced-motion`), `Esc` fecha. Recompensa recebida: usar o padrão do card de recompensa (`viccs-quests/ui/reward`) via API do `viccs-ui`, sem importar código do `viccs-quests`.

### 9.6 Editor (aba Diálogos)

Lista de nós + formulário de opções (não precisa de editor de grafos visual na 1ª versão; mostrar "próximo nó" como seletor). **Validador** obrigatório antes de salvar: `start` existe; todo `next` aponta para nó existente; todo nó tem ao menos uma saída; ids únicos; recompensas dentro dos limites; `itemId`/`spellId` existem; sem nós inalcançáveis (aviso). Botão **Testar como jogador** (roda a mesma pipeline sem gravar claims).

---

## 10. Persistência e otimização

### 10.1 Tabelas (via `MySQL.migrate('viccs-builder', [...])`, versionadas)

```sql
-- v1
CREATE TABLE IF NOT EXISTS viccs_world_props (
    prop_id VARCHAR(40) NOT NULL PRIMARY KEY,
    catalog_id VARCHAR(96) NOT NULL,
    model_path VARCHAR(255) NOT NULL,
    pos_x DOUBLE NOT NULL, pos_y DOUBLE NOT NULL, pos_z DOUBLE NOT NULL,
    rot_pitch DOUBLE NOT NULL DEFAULT 0, rot_yaw DOUBLE NOT NULL DEFAULT 0, rot_roll DOUBLE NOT NULL DEFAULT 0,
    scale_x DOUBLE NOT NULL DEFAULT 1, scale_y DOUBLE NOT NULL DEFAULT 1, scale_z DOUBLE NOT NULL DEFAULT 1,
    map_id VARCHAR(160) NOT NULL DEFAULT 'Overland',
    area_id VARCHAR(160) NULL,
    virtual_world INT NOT NULL DEFAULT 0,
    floor_id INT NULL,
    cell_x INT NOT NULL, cell_y INT NOT NULL,
    collision TINYINT(1) NOT NULL DEFAULT 1,
    locked TINYINT(1) NOT NULL DEFAULT 0,
    group_id VARCHAR(40) NULL,
    rev INT NOT NULL DEFAULT 1,
    created_by VARCHAR(120) NULL, updated_by VARCHAR(120) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_viccs_props_cell (map_id, virtual_world, cell_x, cell_y)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- NPCs: colunas de posição/mapa/célula indexadas + definition_json LONGTEXT (campos da seção 8.1)
CREATE TABLE IF NOT EXISTS viccs_world_npcs ( npc_id VARCHAR(64) PRIMARY KEY, /* idem props p/ posição e célula */ enabled TINYINT(1), definition_json LONGTEXT NOT NULL, rev INT NOT NULL DEFAULT 1, /* auditoria e timestamps */ ... );

CREATE TABLE IF NOT EXISTS viccs_npc_dialogues ( dialogue_id VARCHAR(64) PRIMARY KEY, label VARCHAR(160), definition_json LONGTEXT NOT NULL, rev INT NOT NULL DEFAULT 1, /* auditoria e timestamps */ ... );

CREATE TABLE IF NOT EXISTS viccs_dialogue_claims (
    character_id BIGINT NOT NULL, dialogue_id VARCHAR(64) NOT NULL, option_id VARCHAR(64) NOT NULL,
    claim_count INT NOT NULL DEFAULT 1, last_claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (character_id, dialogue_id, option_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

(Ajustar tipos de `character_id` ao que `viccs_character_*` já usa, ver `.agent/context/database_schema.md`. Atualizar esse arquivo e gerar o `.sql` incremental em `server/.agent/banco-de-dados/`.)

- **Fonte da verdade = MariaDB.** Diferente do `viccs-zones` (que espelha em JSON), props podem ser milhares: **não** regravar JSON a cada edição. Oferecer `/builder export` e `/builder import` (JSON, escrita atômica `.tmp` → `rename`) para backup/migração.
- **Concorrência:** coluna `rev`; `UPDATE ... WHERE prop_id = ? AND rev = ?`; se falhar, devolver conflito e recarregar. Além disso, `editingBy` em memória (travar prop em edição por outro admin).
- **Persistir só no commit**; gravações em **lote com debounce** (ex. 500 ms) para duplicações/movimentos em grupo, dentro de transação.

### 10.2 Streaming por proximidade (`spatial-index.js` + `world-streamer.js`)

- Índice em memória por **célula** (ex. `cellSize` 10000 cm, configurável), chave `map|virtualWorld|cx|cy`. **Não importar** a `SpatialHashGrid` do `viccs-zones` (regra 4): reimplementar o mínimo (≈ 100 linhas) com testes.
- Boot: carregar **registros** do banco em memória (leve), **sem criar objetos 3D ainda**; hidratar em lotes por tick (ex. 25 entidades/tick) para não travar o start.
- Tick agrupado (ex. 1000 ms): para cada jogador, ativar células dentro de `activateRadius`; **hibernar** (destruir objeto, manter registro) as células sem jogador por `hibernateAfterMs` (histerese para evitar ativa/desativa repetidos), exatamente como `hibernateZone` no `procedural-engine.js`.
- O jogo já faz streaming do lado do client por `streamRange` (o `object.streamRange: 45000` usado no `viccs-zones`; render de objetos/NPCs até **500 m**, doc `arcanemp-scripting-foundations.md` §5.3). Usar valor ≤ 45000 cm. [VERIFICAR] se `streamRange` também reduz o custo de rede.
- Limites configuráveis: `maxPropsTotal`, `maxPropsPerCell`, `maxActiveEntities`, `maxNpcsTotal`. Ao atingir, recusar com feedback claro.
- Otimizações específicas: instanciar um único objeto por prop (sem timers por prop); NPC animado só quando há jogador perto; sem polling por frame no servidor; payload do Studio paginado; atualização de lista via diffs (`rev`).

---

## 11. Segurança, validação e auditoria

- **Acesso:** `hasBuilderAccess(player)` em **todo** handler (não só ao abrir). Papéis: `admin`, `super_admin`, ou bootstrap `hmp-admin` (mesmo esquema do `viccs-zones`). Revalidar quando o cargo mudar (`viccs-admin` já tem `revalidateStaffSessions`: o Builder deve fechar o Studio de quem perdeu acesso, via `viccs:admin:permissions` ou checagem periódica).
- **Validação (`shared/validation.js`):** números finitos; coordenadas dentro de limites configuráveis; escala entre `minScale` e `maxScale`; distância admin→alvo ≤ `maxEditDistance` (impede edição remota por client adulterado); modelo ∈ catálogo `validated`; ids com regex `^[a-z0-9_]{3,64}$`; texto de diálogo com tamanho máximo e **escape/sanitização** antes de ir ao CEF (nunca `innerHTML` com texto de admin ou de jogador).
- **Rate limit:** `Hmp.rateLimit.create` por evento (transform ≤ 12/s, place ≤ 5/s, choose ≤ 4/s).
- **Auditoria:** `ViccsCore.audit.record` em `builder.open`, `prop.place/remove/commit`, `npc.save/remove`, `dialogue.save`, `reward.granted` (com `after` resumido). Nunca logar tokens/credenciais.
- **Reversibilidade:** remoção de prop/NPC = **soft delete** (`deleted_at`) com comando de restauração; exportação periódica opcional.
- **Anti-abuso de recompensa:** limites por opção e por dia (config), `once`/`cooldown`, claims transacionais (INSERT ... ON DUPLICATE) para impedir duplo clique/corrida.

---

## 12. Esqueleto de `config/default.json`

```json
{
    "$schema": "viccs-config",
    "$resource": "viccs-builder",
    "$version": "1.0.0",
    "$description": "Build Mode de props, NPCs interativos e diálogos com recompensas",

    "featureToggles": { "enabled": true, "debugMode": false, "enableProps": true, "enableNpcs": true, "enableDialogues": true, "enableCommands": true },

    "access": { "allowedRoles": ["admin", "super_admin"], "allowHmpAdminBootstrap": true },

    "limits": {
        "maxPropsTotal": 5000,
        "maxPropsPerCell": 400,
        "maxNpcsTotal": 200,
        "maxActiveEntities": 800,
        "minScale": 0.1,
        "maxScale": 10.0,
        "maxEditDistanceCm": 30000,
        "undoDepth": 50,
        "// maxEditDistanceCm": "centímetros; distância máxima entre o admin e o prop editado"
    },

    "streaming": {
        "cellSizeCm": 10000,
        "activateRadiusCm": 45000,
        "hibernateAfterMs": 30000,
        "hydrateBatchPerTick": 25,
        "tickMs": 1000
    },

    "gizmo": {
        "positionSnapCm": [1, 5, 10, 25, 50, 100],
        "angleSnapDeg": [5, 15, 45, 90],
        "transformSendHz": 10,
        "handlePickTolerancePx": 10
    },

    "npc": { "defaultInteractRadiusCm": 240, "defaultPromptDistanceCm": 210, "animationTickMs": 500, "hmpNpcsResource": "viccs-builder" },

    "dialogue": { "maxOptionsPerNode": 6, "maxTextLength": 600, "maxNodes": 60, "sessionTimeoutMs": 120000, "hideWhenLocked": false },

    "rewards": { "maxGalleonsPerOption": 50, "maxItemsPerOption": 5, "maxHousePointsPerOption": 10, "allowedItemIds": [] },

    "rateLimits": { "transformPerSec": 12, "placePerSec": 5, "choosePerSec": 4, "savePerSec": 3 }
}
```

(Todo número com comentário `//` de unidade e limite seguro, como exige `resource_conventions.md`. Criar `server/data/viccs-builder.example.json` e `viccs-builder-catalog.example.json`.)

---

## 13. Incógnitas a resolver ANTES de implementar (`[VERIFICAR]`)

| # | Risco | Por que importa | Como verificar | Plano B |
| :--- | :--- | :--- | :--- | :--- |
| **R1** | API real de `WorldObject` em runtime: criar, **mover, rotacionar (pitch/roll), escalar, destruir** | O único criador confirmado no repo é `hmp-interact.register({ object: { model, yaw, collision, streamRange } })`, que só mostra **yaw** | `server/resources/hmp-*/types.d.ts`, `hmp-interact/README.md`, docs `docs.arcane.mp` (WorldObject) | Recriar o objeto a cada commit (destroy+create); limitar rotação a yaw e escala uniforme |
| **R2** | **Whitelist de caminhos** aceitos (`rejected mesh path`) | "Todos os assets do jogo" pode ser inviável se só alguns caminhos forem aceitos | `/builder probe` em lote; registrar `validated` | Catálogo só com os validados; documentar a lacuna |
| **R3** | Fonte da lista completa de props | Não há lista no repo | Export do FModel + `LevelObjects.objects/describe` no mundo | Catálogo curado por categoria, crescendo por `probe` |
| **R4** | Tocar animação em **NPC** (não jogador) | Só `LocalPlayer.playClip` aparece no repo | `hmp-npcs` types/README, `NPC` na doc ArcaneMP | Se for apenas client: server envia clipe aos clients próximos |
| **R5** | Mouse livre + gizmo sem perder a câmera | CEF focado captura mouse/teclado | Protótipo com `Web.focusView(overlay, true)` + `Camera.screenToRay(x, y)` com coordenadas de tela | Estado Gizmo com câmera congelada (seção 6) + nudge numérico |
| **R6** | NPC **humano** com aparência (`Character.create`, vestes) | Papéis como professor/lojista precisam parecer humanos | GDD §`hw-npcs`; `hmp-characters` appearance JSON | Começar só com arquétipos do `hmp-npcs.catalog` |
| **R7** | `disposition` aceita `friendly`? Invencibilidade? | O repo só usa `hostile` | types do `hmp-npcs.spawn` | Fallback `NPC.create` nativo |
| **R8** | Limites de entidades e custo de rede | Define `maxActiveEntities` | Teste de carga na VPS | Reduzir `activateRadius` |
| **R9** | Contratos de `hmp-banking`/`viccs-economy`/`viccs-spells`/`viccs-quests` para recompensas | Adaptadores de `rewards.js` | Ler `exports` e `types.d.ts`; `viccs-economy` API | Entregar só `item`/`notify` na v1 |
| **R10** | `.agent/skills/npc-beast-system.md` usa `new NPC({...})` e `stateBag` | É **modelo de planejamento**, não API confirmada (o código real usa `hmpNpcs.spawn`/`NPC.create`) | Comparar com `procedural-engine.js` | Seguir o código real |

Regra para o agente: **se um [VERIFICAR] não puder ser confirmado, implementar o Plano B e registrar a limitação** em `PROJECT_STATUS.md`; nunca inventar assinatura de API.

---

## 14. Plano de implementação (fases com critério de aceite)

| Fase | Entrega | Aceite |
| :--- | :--- | :--- |
| **0. Pré-voo** | Resolver R1, R2, R4, R7 em protótipo curto; ler `types.d.ts` | Tabela da seção 13 preenchida com "confirmado/plano B" |
| **1. Esqueleto + F4** | Resource `viccs-builder` (boot, config, `status()`, registry), card no F4, ação `open-builder`, Studio vazio com abas | Admin abre/fecha o Studio pelo F4; mod negado; `Esc` libera controles; testes de acesso |
| **2. Props: catálogo + colocar** | Catálogo + busca, fantasma, `prop:place`, persistência MariaDB, hidratação no boot | Prop colocado sobrevive a restart e aparece para outro jogador |
| **3. Gizmo** | `gizmo-math.js` (+ testes), overlay canvas, mover/rotacionar/(escalar), snap, chão, undo/redo, commit/cancel | Arrastar move o prop; cancelar restaura; testes de matemática passam |
| **4. Streaming** | Índice espacial, ativação/hibernação, limites | Props longe hibernam e voltam ao chegar; sem stutter no boot com N props de teste |
| **5. NPCs** | Painel completo, spawn, comportamento, interação via `hmp-interact`, animações em loop | NPC persiste, anima em loop, hiberna fora de alcance |
| **6. Diálogos** | Editor + validador, sessão server-side, UI do jogador, condições, recompensas, claims | Opção `once` só paga uma vez por personagem; client adulterado não consegue pular nó nem duplicar recompensa |
| **7. Polimento** | Multi-seleção/grupos, export/import, auditoria na aba Mundo, performance | Checklist da seção 15 |

Sempre que possível, uma fase = um PR/commit com testes.

### Testes automatizados mínimos (`node --test`)

`gizmo-math` (projeção de arrasto por eixo/plano, rotação, snap, escala), `validation` (limites, ids, números inválidos), `spatial-index` (inserir/mover/consultar por raio/células), `dialogues` (validador de grafo, avanço de nó, rejeição de `optionId` fora do nó atual, `once`/`cooldown`), `rewards` (atomicidade e limites), `access` (admin ok, mod negado, bootstrap ok).

---

## 15. Definition of Done

- [ ] Resource segue `resource_conventions.md`, `code_style.md` e `rules.md` (logs `[viccs-builder]`, `try/catch`, rate limit, `status()`).
- [ ] UI idêntica aos demais scripts (tokens, `.frame`, botões chanfrados, `enhanceSelects`, fontes locais, `data-house-theme`).
- [ ] Fechar o Studio/diálogo sempre libera `Hmp.input.controls`, `Web.focusView(id, false)` e restaura a câmera; `resourceStop` limpa views, objetos preview e timers.
- [ ] Persistência verificada: restart do servidor, outro jogador conectando depois, mapa/Virtual World corretos.
- [ ] Servidor valida **tudo**; client adulterado testado manualmente (posição remota, escala absurda, `optionId` inventado, spam de eventos).
- [ ] `node --test` ≥ **168 + novos** testes aprovados; `node --check` em todos os `.js`.
- [ ] Documentação atualizada: `README.md` (tabela de resources autorais, contagem de resources 40 → 41), `.agent/overview/PROJECT_STATUS.md`, `.agent/memory/{changelog,todos}.md`, `.agent/context/database_schema.md`, `.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md` (atalhos e `/builder`).
- [ ] Pacote de release `.agent/vps/updates/1.64.1.0.0.6o/` com `server.zip`, `INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6o.md` e SQL incremental; dados `.example.json` sincronizados.
- [ ] As **6 Perguntas Obrigatórias** (`ui_ux.md`, regra 6) respondidas para o fluxo do jogador (diálogo): ver abaixo.

### 6 Perguntas Obrigatórias (fluxo de diálogo do jogador)

1. **O que o jogador vê/faz?** Mira o NPC com `Alt` (Olho Mágico), vê `Disponível/Bloqueado`, pressiona `F`, lê o texto e escolhe uma opção.
2. **Resposta e conclusão?** O servidor avança o nó, entrega a recompensa com feedback visível (notificação/card) e encerra no nó `end`.
3. **Cancelamento/recuperação de falha?** `Esc`, morte, desconexão ou distância encerram a sessão sem efeito pendente; falha de recompensa não avança nem duplica.
4. **Autoridade e persistência?** Servidor valida sessão/nó/condições; claims em `viccs_dialogue_claims`.
5. **Ponto real de integração ArcaneMP/HMP?** `hmp-interact` + `hmp-npcs` + Olho Mágico (`viccs-ui`); adaptadores de recompensa nos resources donos de cada dado.
6. **Front-end preservado?** Sim: nenhuma alteração em ArcaneMP/`hmp-*`; só adição de `viccs-builder` e do card no F4.

---

## 16. Anti-padrões (não fazer)

- Hardcodar posições, modelos, textos ou valores de recompensa no código.
- Importar código de outro resource com `require`.
- Confiar em posição/escala/`nodeId`/recompensa vindos do client.
- Usar Three.js/WebGL no CEF, `<select>` nativo, `alert()`, ou CSS fora dos tokens do `viccs-ui`.
- Criar comando de chat como **única** forma de interagir com NPCs (usar Olho Mágico + `F`).
- Criar um timer por prop/NPC; recarregar o JSON inteiro a cada edição.
- Inventar assinatura de API (`WorldObject`, animação de NPC): marque `[VERIFICAR]`, teste, ou use o Plano B.
- Tocar áudio em loop (apenas cues one-shot via `viccs-ui.audioCue`).
- Alterar o front-end/framework do ArcaneMP: apenas estender.
