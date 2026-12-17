# Plano de Implementação — VICCS Accio HL Server

## Visão Geral das Fases

```
Fase 0 ✅  Biblioteca de Contexto (.agent cortex)
Fase 1 ✅/⏳ Setup do Servidor e Infraestrutura (Arcane MP local operacional em server/ + MariaDB ✅; hardening de produção ⏳; Supabase ACCIO_Rp ✅)
Fase 2 ✅  Core Resources & Painel Staff (viccs-core, viccs-ui, viccs-characters, viccs-sorting, viccs-admin + Rework UI/UX 3D + Teleportes F4 + Toggle F10 exclusivo Staff/F4 + Minimapa Ilustrado HL + Ocultar HUD no Mapa M + Olho Mágico Alt+F Sentar/Deitar Direcional + Voice Chat F3/V/F8 + Sync user_roles + Mod #1520949)
Fase 3 🔄  Sistemas de Gameplay & Ferramentas de Mundo (viccs-economy + bridge Cristais, viccs-needs, viccs-quests, viccs-spells, viccs-zones, viccs-builder + Inventário Grid Tarkov/DayZ + Atlas 4K/Radar/viccs-worldmaps.json + atalho F5 + Nova IDV ACCIO em viccs-ui entregues; pendentes viccs-combat, viccs-classes — pacote 1.82.2.0.0.8d / ArcaneMP 1.18.2 com 218/218 testes aprovados)
Fase 4 ⏳  Mundo e Imersão (NPCs, beasts, world)
Fase 5 ✅/⏳ Administração e Plataforma Web (Website Pré-Registro & Painel Admin Web ✅; Painel in-game viccs-admin ✅; anti-cheat server-side ⏳)
Fase 6 ⏳  Polish, Testes e Launch
```

---

## Fase 1 — Setup do Servidor e Infraestrutura

### Objetivos

- Servidor Arcane MP funcional localmente
- Banco de dados MySQL/MariaDB configurado
- Projeto Supabase configurado
- HMP Foundations instalado e validado

### Tarefas

1. Baixar/instalar Arcane MP Server
2. Configurar `server.json` (nome, porta, maxPlayers, etc.)
3. Instalar e configurar MySQL/MariaDB
4. Configurar conexão no `hmp-mysql`
5. Criar projeto Supabase (Auth, Storage, Database)
6. Instalar HMP Foundations (todos os resources `hmp-*`)
7. Validar que o servidor inicia e aceita conexões
8. Testar spawn básico de jogador

### Critério de Sucesso

- Servidor roda localmente sem erros
- Jogador conecta e spawna no mundo
- Banco de dados acessível e funcional

---

## Fase 2 — Core Resources

### Objetivos

- Fundação do ecossistema VICCS
- API compartilhada para todos os resources + Ponte Universal (`ecosystemBridge.js`)
- Framework UI customizado + unificação visual CEF e localização PT-BR
- Sistema de personagens expandido + Cerimônia do Chapéu Seletor + Painel Staff

### Resources (Entregues na Fase 2)

1. **viccs-core** (`priority: 20`)
   - API compartilhada, `EraGate` (anos 2000), `safeImport`, `ticketBridge` e `ecosystemBridge.js`
   - Auditoria central (`viccs_audit`), server tick system e snapshot do Livro do Jogador

2. **viccs-ui** (`priority: 25`)
   - Design system CEF (`tokens.css`, `ornaments.js`), Pergaminho, Fade e Audio Guard
   - Olho Mágico (`Alt`), Livro do Jogador (`Esc`, bypass `F10`) e temas dinâmicos por Casa

3. **viccs-characters** (`priority: 30`)
   - Perfis RP (`viccs_character_profiles` v6 com rastreio de exclusão), 11 famílias de varinhas (`viccs_character_wands` v7 com modelo in-game separado)
   - Ponte segura Supabase ↔ MariaDB (`ACCIO-*`, criação e exclusão bidirecional), uniformes/vestes e webhooks temáticos + `/fichastatus`

4. **viccs-sorting** (`priority: 35`)
   - Motor *Fail-Proof* do Chapéu Seletor (`viccs_sorting_sessions` v2, 12 dilemas, Hatstall `< 1.6`)
   - Teleporte ao Salão Principal (`FT_HW_GreatHall`), escolha canônica do portal (`AWAITING_CHOICE`) e sync `hmp-houses`

5. **viccs-admin** (`priority: 40` · antecipado da Fase 5)
   - Painel Admin & Moderação (`F4`, `/painel`, página staff no Livro): God Powers, NoClip 3D, Wall Lines, Coords (9 formatos), Teleportes (`/tpto`, `/tpme`, `/tpcoords`, `/tpmap`), Inspec e Revive (`/reviver`)

### Critério de Conclusão

- `viccs-core` exporta API funcional consumida por todos os resources (`ecosystemBridge.js`)
- `viccs-ui` renderiza componentes com estética Wizarding Elegance alinhada ao `website/`
- Jogadores vinculam ficha via `ACCIO-*`, passam pelo Chapéu Seletor e acessam Painel Staff (`130/130` testes passando nos `9` resources `viccs-*`)

---

## Fase 3 — Sistemas de Gameplay

### Objetivos

- Mecânicas centrais de jogo funcionais
- Sistemas integrados via Event Bus
- Tudo configurável via JSON

### Resources (em ordem de prioridade real / roadmap)

1. **viccs-economy** (`priority: 35` — ✅ Entregue)
   - Política econômica configurável (`server/data/viccs-economy.json`), controle inicial de Galeões e integração Gringotts ↔ Lojas

2. **viccs-needs** (`priority: 42` — ✅ Entregue)
   - Vitais de fome, sede, mana e bem-estar persistidos em `viccs_character_needs` com HUD SVG

3. **viccs-spells** (`priority: 44` — ✅ Entregue base / 🔄 Expansão futura)
   - Magias básicas, barra rápida de 5 slots (`K`), persistência (`viccs_character_spells` / `viccs_character_spell_slots`) e futura integração com combate

4. **viccs-quests** (`priority: 60` — ✅ Entregue jornada inicial / 🔄 Expansão futura)
   - Termos fullscreen (`viccs_character_terms`), Carta no inventário, jornada inicial Q1→Q3 (Olivaras cutscene fixa, Gringotts, Chave de Portal → Hogsmeade + vassoura *Aparadora da Lua*), banners épicos, recompensa clicável e VFX/SFX

5. **viccs-zones** (`priority: 30` — ✅ Entregue · PolyZone Studio `/poly`, `/polynodes`, `SpatialHashGrid`, Noclip 3D, Preview 3D near-plane, catálogo 39 entidades HL + Blueprints oficiais e `viccs_zones`)

6. **viccs-builder** (`priority: 45` — ✅ Entregue · Build Mode 3D `/builder` + Gate PIN 4 dígitos no `F4`, 412 props HL + Gizmo 3D, NPC Studio animado e Árvores de Diálogo server-authoritative com streaming espacial em MariaDB)

7. **Inventário Grid Tarkov/DayZ (`viccs-ui` + `hmp-inventory` — ✅ Entregue / ⏳ Sub-sistemas extras)**
   - Inventário espacial 2D (`viccs_inventory_layouts` v2), rotação `R`, peso, auto-pack, Expansor de Mochila Mágica (`magic_bag_expander`) e todos os coletáveis HL integrados ao `hmp-inventory` (`hmp.inventory.ui/v1`).

8. **viccs-combat** (`priority: 48` — ⏳ Pendente)
   - PvP e PvE expandido, duelos formais e sistema de dano integrado

9. **viccs-classes** (`priority: 50` — ⏳ Pendente)
   - Matérias, progressão acadêmica, schedule de aulas e XP por matéria

### Critério de Sucesso

- Jogador lança magias, compra items, completa quests
- Sistemas conversam entre si via eventos
- Toda mecânica ajustável via config sem tocar em código

---

## Fase 4 — Mundo e Imersão

### Resources

1. **viccs-world** — Clima, tempo, zonas, eventos mundiais
2. **viccs-npc** — NPCs com IA, schedules, diálogos
3. **viccs-beasts** — Criaturas mágicas expandidas
4. **viccs-housing** — Habitações de jogadores
5. **viccs-crafting** — Poções, Herbologia, crafting completo
6. **viccs-social** — Chat RP, emotes, owl mail

---

## Fase 5 — Administração e Plataforma

### Resources e Projetos

1. **viccs-admin** — Painel in-game entregue antecipadamente na Fase 2; expansão pendente para heurísticas anti-cheat server-side e auditoria econômica
2. **Website** — Site público (informações, regras, aplicações, exclusão sincronizada) — ✅ Entregue
3. **Painel Admin Web** — Gestão remota via Supabase — ✅ Entregue
4. **Accio RP Launcher (`v0.0.5.a` / `0.0.5`)** — Cliente desktop Tauri v2 + Rust + React 19 (Nova IDV ACCIO, OAuth2, 1-clique `arcanemp://`, Mural de Notícias `accio_news`, Carteira de Cristais, Auto-Update nativo `tauri-plugin-updater` assinado via Minisign no bucket `launcher-updates`, Sync CurseForge `#1520949`, ArcaneMP `1.18.2` / `FW 44.4.0`, logs diagnósticos e filtro estrito de fichas aprovadas ativas) — ✅ Entregue (`10/10` testes Cargo)

---

## Fase 6 — Polish e Launch

1. Testes de carga e performance
2. Balanceamento de mecânicas (via config ajustments)
3. Documentação para jogadores
4. Beta fechado com community testers
5. Iteração baseada em feedback
6. Launch público

---

## Gate Obrigatório de Imersão & UX (Fases 2 a 6)

Todo módulo construído a partir da Fase 2 até a Fase 6 **DEVE** cumprir `server/.agent/scripting/regras-de-implementacao-experiencia-imersiva-accio.md`:

1. **Separação Rígida `Alt` vs `Esc`:**
   - **`Alt` (Olho Mágico):** exclusivamente observação e mira de alvos no mundo (sem travar câmera ou controles, sem exibir menus de sistemas pessoais, sempre validando estado no servidor em `Disponível` / `Indisponível` / `Bloqueado`). Novos resources (Aulas em Fase 4, Duelos/Lojas em Fase 3/5, Eventos em Fase 6) usam `viccs-ui.eye.registerTargetProvider(...)`.
   - **`Esc` (Livro do Jogador):** único hub pessoal do jogador. Novos systems/features nas Fases 3 a 6 expõem suas páginas no Livro via `viccs-ui.book.registerPageProvider(...)`, ocultando páginas indisponíveis e exibindo estado atual + próximo passo + requisito faltante. Nunca criar novos atalhos ou menus soltos concorrentes.
2. **6 Perguntas Obrigatórias antes de implementar qualquer sistema/tela:**
   - Objetivo único, informação em 3 segundos, ação principal + controle, entrada/confirmação/saída sem conflito, comportamento em falha/ausência de requisito, e coerência de texto/visual/áudio/era.
3. **Continuidade e Recuperação Segura:**
   - Nenhuma falha parcial pode perder progresso persistido, prender controles/fade, repetir etapas já concluídas ao reconectar ou sobrescrever itens/vestes equipados manualmente pelo jogador.
4. **Acessibilidade & Áudio:**
   - Navegação por teclado, foco claro, alvos clicáveis >= `44px`, respeito a `@media (prefers-reduced-motion: reduce)` e feedback sonoro `hmp-audio` estritamente one-shot e leve.
