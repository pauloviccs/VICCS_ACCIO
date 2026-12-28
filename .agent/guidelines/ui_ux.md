# UI/UX Guidelines — VICCS Accio HL Server

> **Referência Obrigatória Complementar:** `.agent/skills/visual-consistency-and-magic-motion.md`, `.agent/skills/live-avatar-and-camera-ui.md` e `website/src/index.css` / `website/src/components/ArcaneOrnaments.tsx`.

## Filosofia de Design

> Toda interface in-game (CEF), web e do launcher do VICCS Accio compartilha **exatamente a mesma identidade visual**: a **Nova IDV ACCIO** (bordô/obsidiana + ouro saturado), cuja fonte de verdade é o portal (`website/src/index.css`). O **ArcaneMP** é o **framework** (documentação oficial: `https://docs.arcane.mp`) — não a referência visual. A identidade une elegância arcana sombria (*Wizarding Elegance*), elementos diegéticos de pergaminho e assets nativos de *Hogwarts Legacy*.

## Identidade Visual Oficial (Nova IDV ACCIO)

### Paleta Base & Motor Dinâmico de Casas (`[data-house-theme]`)

```css
/* Nova IDV ACCIO — fonte de verdade: website/src/index.css.
   Propagações que devem acompanhar: server/resources/viccs-ui/ui/tokens.css (CEF) e launcher/src/index.css. */
--color-base: #0A0808;             /* Obsidiana neutra */
--color-surface: #141010;          /* Superfície padrão de molduras (.frame) */
--color-surface-elevated: #1D1515; /* Pills, wells e cabeçalhos elevados */
--color-ink: #f3ede2;              /* Texto principal */
--color-muted: #c2b6aa;            /* Texto secundário */
--color-subtle: #96877a;           /* Metadados e rodapés */
--color-gold: #D89B35;             /* Dourado (paleta da marca) */
--color-gold-bright: #F5D276;      /* Ouro Claro / foco */
--color-gold-deep: #9E4F1C;        /* Cobre (paleta da marca) */
--hair: rgba(216, 155, 53, 0.34);  /* Borda hairline padrão */
--hair-soft: rgba(216, 155, 53, 0.16); /* Borda interna (.frame::before) */
/* Bordô Profundo da marca: #2B080A (fundos radiais / secundário do tema padrão) */

/* Temas Reativos das 4 Casas via [data-house-theme] */
/* gryffindor (padrão ACCIO): #9E4F1C / #2B080A / #F5D276 / #D89B35 — bordô profundo & ouro brilhante */
/* slytherin:  #6e9e81 / #123524 / #9fd3b4 */
/* ravenclaw:  #7e98bd / #112442 / #b6cbe8 */
/* hufflepuff: #c7ac63 / #2e2410 / #ead6a6 */

/* Pergaminho Clássico (Cartas, Chapéu, Profeta Diário) */
/* Gradiente #f6eedc -> #eadbc0 com tinta escura e ouro #d4af37 */
```

### Tipografia

```css
--font-display: 'Cinzel', Georgia, serif;                /* Títulos uppercase + title-glint */
--font-sans: 'Plus Jakarta Sans', system-ui, sans-serif; /* Interface e corpo */
--font-serif: 'EB Garamond', Georgia, serif;             /* Cartas, crônicas e pergaminhos */
--font-mono: 'JetBrains Mono', monospace;                /* Números tabulares, IDs, Galeões e Cristais */
```
*(No CEF in-game, empacotar arquivos `.ttf`/`.woff2` locais em `ui/fonts/` via `files` no `package.json` para não depender de internet.)*

### Geometria, Ornamentos & Efeitos Visuais

```css
/* Moldura Dupla ACCIO (.frame + 4x SVG CornerBracket) */
.frame {
    isolation: isolate;
    position: relative;
    border: 1px solid var(--house-border);
    background: var(--color-surface);
    padding: 1.75rem;
}
.frame::before {
    content: "";
    position: absolute;
    inset: 5px;
    border: 1px solid var(--hair-soft);
    pointer-events: none;
}

/* Botões Hexagonais Chanfrados (--bevel) */
.btn-primary, .btn-secondary {
    clip-path: polygon(12px 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0 50%);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    transition: filter 0.2s, transform 0.2s, background-color 0.2s;
}
```

## Princípios de UI & Animações Mágicas

### 1. Continuidade Site ↔ Jogo + Assets HL + Personagem 3D Vivo
- Toda tela CEF usa `.frame`, cantoneiras `CornerBracket`, `ArcaneDivider`, `.eyebrow`, `.title` e botões `--bevel` idênticos ao `website/`.
- Reaproveitar assets nativos do jogo (`hmp-inventory` ícones nativos, `AvatarPreview`, `CreatorPreview`, `Portrait`, `LocalPlayer.emotePreview`, `LocalPlayer.wand`, `hmp-audio` eventos Wwise) e os emblemas/varinhas de `website/public/`.
- Como WebViews CEF do ArcaneMP renderizam sem GPU (`docs.arcane.mp`), 3D em tempo real no painel usa `AvatarPreview` (`#hole` transparente com `backdrop.match: true`) ou `CreatorPreview`/`Camera` — nunca WebGL pesado dentro do CEF.

### 2. Animações Suaves, Intuitivas e Premium
- Curvas padrão: `--ease-arcane: cubic-bezier(0.22, 1, 0.36, 1)` e `--ease-sheet: cubic-bezier(0.16, 1, 0.3, 1)`.
- Entrada/saída animada em todo painel (`appleScaleIn`, `title-glint`, glow contido no hover, `.frame-zoom`), animando somente `transform`/`opacity`/`filter`.
- Pausar partículas/timers em `Canvas 2D` quando a WebView estiver oculta e respeitar `prefers-reduced-motion`.

### 3. Feedback Instantâneo & Áudio
- Hover/focus visíveis (`:focus-visible` com outline `--color-gold-bright`) em TODOS os controles interativos.
- Integrar ações relevantes com `hmp-audio` (Wwise) e estados de carregamento claros.

### 4. Acessibilidade & Visão do Jogo
- Contraste mínimo 4.5:1 (WCAG AA) contra fundos claros e escuros do castelo.
- Hit targets confortáveis (`>= 44px`), navegação completa por teclado e fechamento garantido via `ESC` com liberação do lease `Hmp.input.controls`.

## Contrato de Controles & Hubs In-Game (`Alt` vs `Esc`)

> **Regra Obrigatória (`server/.agent/scripting/regras-de-implementacao-experiencia-imersiva-accio.md`):**
- **`Alt` — Olho Mágico (Observação & Interação com o Mundo):**
  - Exibe retículo central discreto **sem bloquear a visão nem abrir menu geral**.
  - Identifica objetos, personagens e pontos próximos registrados (`hmp-interact`, `World.lineTrace`, provedores server-side), distinguindo claramente `Disponível`, `Indisponível` e `Bloqueado` (com motivo breve).
  - Confirma ou cancela a interação focada sem consultas pesadas por frame; servidor revalida distância, estado e permissões antes de executar.
- **`Esc` — Livro do Jogador (Sistemas Pessoais):**
  - Porta de entrada única para os sistemas pessoais do personagem (Casa/Vestes, Ficha, Varinha, Aulas, Evolução, Magias e serviços integrados).
  - Coordena `Game.setPauseMenuEnabled(false)` e `Hmp.input.controls` para que `Esc` feche primeiro qualquer painel aberto e só abra o Livro quando não houver sobreposição ativa.
  - Novos sistemas das Fases 3–6 devem registrar páginas/seções no Livro via `viccs-ui` em vez de criar menus soltos ou comandos de chat obrigatórios.

## Componentes Padrão (`viccs-ui` + `hmp-ui`)

- **Primitivas rápidas:** usar `Imports.get('hmp-ui')` (`notify`, `alert`, `input`, `context`, `progress`) quando o fluxo for utilitário.
- **Painéis ricos/diegéticos:** construir em `viccs-ui` / `viccs-{nome}/ui/` seguindo exatamente os tokens, molduras e animações acima:
  - `ArcaneFrame` (`.frame` + 4 cantoneiras SVG), `ArcaneDivider`, `Eyebrow`, `BevelButton` (`.btn-primary`/`.btn-secondary`), `HouseBadge`, `ParchmentCard`, `LiveDot`.

## Regras Inegociáveis

1. **NUNCA** use HTML/CSS genérico fora dos tokens da Nova IDV ACCIO (`website/src/index.css`). A identidade antiga azul-noite/ouro pálido está aposentada — não reintroduzir.
2. **SEMPRE** anime entrada, transição e saída de elementos de UI com suavidade (`--ease-arcane`).
3. **NUNCA** bloqueie a visão do jogo mais que o necessário em HUDs passivos (manter transparência/glassmorphism e `pointer-events: none` no overlay quando ocioso).
4. **SEMPRE** permita fechar painéis interativos com `ESC` liberando `Hmp.input.controls`.
5. **SEMPRE** reaja ao `[data-house-theme]` da casa do personagem (`hmp-houses`).
6. **SEMPRE** use fontes empacotadas localmente no CEF (`ui/fonts/`) e teste contra cenários claros e escuros do jogo.
7. **SEMPRE** garanta contenção de UI: modais não podem quebrar, dar overlap nem vazar texto para fora dos seus elementos — overflow controlado com scroll interno, quebra de palavras longas, tamanhos máximos e teste em larguras estreitas (ex.: `1360x768`).
8. **SEMPRE (Assets HL Originais):** antes de criar qualquer imagem ou ícone novo, procure primeiro em `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content` (PNG, nome raw) e copie apenas o que o recurso usa, mantendo o **nome raw** original.

