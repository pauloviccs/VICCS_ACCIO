# ACCIO Roleplay — Identidade Visual & Estúdio Vetorial

Transformação completa do emblema enviado em um **logo vetorial sólido de 4 cores** para a **ACCIO Roleplay**, entregue dentro de um estúdio interativo de branding com **editor de camadas SVG editáveis por IA**, manual de marca completo, variações oficiais, mockups para comunidade e central de exportação.

---

## Revisão do Usuário & Decisões Críticas

> [!IMPORTANT]
> As decisões abaixo refletem suas respostas na etapa de alinhamento e definem o escopo completo da entrega. Ao aprovar este plano, solicitaremos a seleção de uma chave de API paga (necessária para o modelo de geração de camadas SVG editáveis **Nano Banana 3**) antes de iniciar a implementação.

- **Composição de Logo (Confirmado)**: **Kit Completo** contendo as 3 assinaturas oficiais — **Vertical** (emblema acima do lettering), **Horizontal** (emblema à esquerda + nome à direita) e **Ícone / Emblema** isolado.
- **Paleta Sólida de 4 Cores (Confirmado)**: Redução vetorial plana e fiel à arte original — **Ouro Claro** (`#F5D276`), **Dourado** (`#D89B35`), **Cobre** (`#9E4F1C`) e **Bordô Profundo** (`#2B080A`), eliminando névoas/brilhos rasterizados em favor de formas geométricas sólidas de alta precisão.
- **Direção Tipográfica (Confirmado)**: **Serifada épica** (`Cinzel`) em **ACCIO**, harmonizando com as serifas pontiagudas do monograma "A", combinada com **sans-serif limpa e geométrica** (`Plus Jakarta Sans`) em **Roleplay** para legibilidade imediata em qualquer escala.
- **Entregáveis Selecionados (Confirmado)**: Manual de marca completo, Editor vetorial com camadas SVG editáveis por IA, Variações oficiais (escuro, claro e monocromático), Aplicações para comunidade (Discord, avatar e banners) e Exportação de arquivos (`.SVG`, `.PNG` em alta resolução e tokens de design).

---

## 1. Visão Geral & Conceito Central

- **O que o aplicativo entrega**: Um portal editorial de branding combinado com um **estúdio vetorial interativo** construído especificamente para a **ACCIO Roleplay**. A marca já abre pronta com uma reconstrução vetorial sólida fiel ao emblema original (monograma **"A"** com barra transversal curva, haste vertical central finalizada em losango vazado, estrela de 8 pontas no ápice, estrelas laterais de 4 pontas e anéis concêntricos duplos) e oferece geração de novas interpretações em **camadas SVG editáveis via IA** diretamente a partir da imagem anexada.
- **Público-alvo**: Fundadores, diretores criativos e administradores de comunidade da **ACCIO Roleplay** que precisam de arquivos finais vetoriais prontos para Discord, redes sociais, telas de carregamento e comunicação visual consistente.
- **Valor Principal**: Elimina a dependência de imagens rasterizadas com fundo escuro e brilho difuso, entregando um sistema de marca sólido, escalável sem perda de qualidade, editável camada por camada no navegador e pronto para download imediato.

---

## 2. Experiência do Usuário & Design Visual

### Fluxos Principais do Usuário

1. **Apresentação & Comparação (Antes e Depois)**: Na tela inicial, o usuário vê o logo vetorial sólido da **ACCIO Roleplay** em destaque com seletor rápido de assinatura (*Vertical*, *Horizontal*, *Ícone*) e um controle interativo de comparação lado a lado / cortina deslizante contra a imagem original anexada.
2. **Estúdio Vetorial de Camadas (Edição & IA)**:
   - O usuário manipula diretamente as camadas `<g>` do SVG: liga/desliga visibilidade, reordena a pilha (mover para cima/baixo) e isola elementos (anéis externos, estrelas, monograma "A", barra curva, haste central e lettering).
   - Edita textos `<text>` ao vivo (alterando texto principal, subtítulo, espaçamento entre letras e proporção).
   - Reestiliza qualquer uma das 4 cores sólidas ou aplica versões oficiais com um clique.
   - Aciona **"Gerar camadas com IA"** para enviar a imagem de referência anexada + instruções de variação (ex.: emblema sólido 4 cores, versão selo simplificado ou lockup alternativo) ao motor vetorial em camadas (**Nano Banana 3**), montando o SVG higienizado diretamente no editor para manipulação imediata das camadas `<g>` e `<text>`.
3. **Variações Oficiais & Grade de Construção**: Exploração das versões *Fundo Escuro*, *Fundo Claro*, *Monocromático Dourado* e *Monocromático P&B*, com visualização da malha de construção, área de proteção (`x`) e tamanhos mínimos de aplicação. Clique em qualquer variação abre visualização ampliada ou envia direto ao editor.
4. **Manual de Marca (Cores, Fontes & Regras)**: Inspeção dos 4 tons sólidos com cópia em 1 clique (HEX, RGB, CMYK e contraste WCAG), provador tipográfico interativo (`Cinzel` + `Plus Jakarta Sans`) e quadro visual de usos corretos e incorretos.
5. **Aplicações para Comunidade**: Pré-visualização em tempo real — refletindo automaticamente as edições feitas no estúdio — em **Servidor Discord** (ícone circular/squircle, cabeçalho e convite), **Avatar 1:1**, **Banner Widescreen 16:9** e **Marca d'água de cena**.
6. **Central de Exportação**: Download de arquivos `.SVG` limpos e em camadas, `.PNG` com fundo transparente ou sólido em `1024px`, `2048px` ou `4096px`, além de exportação de tokens de marca em `.JSON` e `.CSS`.

### Identidade Visual & Tema da Interface

- **Direção Estética**: Monografia editorial de estúdio de branding combinada com precisão de ferramenta criativa profissional — sóbria, arquitetônica e de alto contraste para que a marca **ACCIO Roleplay** seja a única protagonista visual.
- **Paleta & Disciplina 60-30-10**:
  - **60% Tela Neutra (`--background`)**: Obsidiana neutra `#0A0808` (saturação mínima, evitando conflito com o bordô do emblema).
  - **30% Superfícies Estruturais (`--surface`, `--border`)**: Carvão profundo `#141010` com divisórias finas de `1px` (`#282020`), elevação única e separação por espaço em branco (sem cartões aninhados).
  - **10% Destaque Focal (`--primary`, `--accent`)**: Dourado sólido `#D89B35` e Ouro Claro `#F5D276` concentrados estritamente em ações primárias, aba ativa e estados de foco.
- **Tipografia & Hierarquia**:
  - *Display & Marca*: `Cinzel` (pesos 600 e 700) para **ACCIO** e títulos principais de seção, com `text-wrap: balance`.
  - *Interface & Corpo*: `Plus Jakarta Sans` (pesos 400 e 600) para **Roleplay**, navegação, controles e leitura limpa.
  - *Dados & Tokens*: `JetBrains Mono` com `tabular-nums` exclusivamente para códigos HEX, RGB, dimensões e proporções.
- **Estrutura da Barra Superior**: Linha única com 3 zonas — marca textual `ACCIO Roleplay` à esquerda, 5 links concisos de navegação no centro (`Logo`, `Editor Vetorial`, `Variações`, `Manual`, `Aplicações`) e 1 botão primário à direita (`Exportar Kit`).
- **Feedback & Microinterações**: Transições rápidas ($\le 200\text{ms}$) apenas em `transform`/`opacity`, estados de carregamento explícitos durante a vetorização por IA com progresso claro, notificações discretas de cópia/exportação e recuperação segura em caso de erro da API.

---

## 3. Decisões de Produto & Trade-Offs

- **Decisão 1 — Master Vetorial Imediato + Vetorização em Camadas por IA**:
  - *Abordagem Escolhida*: Entregar um SVG mestre sólido de 4 cores fielmente construído com grupos `<g>` semânticos disponível instantaneamente no carregamento, somado ao fluxo de geração em camadas por IA (**Nano Banana 3** `SVG_LAYERING`) que transforma a imagem anexada em novas versões SVG editáveis sob demanda.
  - *Por quê*: Garante zero latência na primeira visualização, fidelidade geométrica absoluta ao monograma "A" e às estrelas da imagem original, e ao mesmo tempo libera o poder completo de criação e variação em camadas editáveis via IA.
  - *Alternativas Descartadas*: Depender apenas de geração por IA no carregamento inicial causaria tela vazia e espera longa antes de exibir o branding.

- **Decisão 2 — Persistência Local de Projetos & Variações**:
  - *Abordagem Escolhida*: Armazenamento no navegador (`localStorage`) para salvar o histórico de SVGs gerados por IA, ajustes de camadas, texto e paleta personalizada.
  - *Por quê*: Este é um estúdio criativo individual sem necessidade de login ou banco multiusuário; a persistência local mantém as edições instantâneas e preserva as gerações entre recarregamentos.
  - *Alternativas Descartadas*: Provisionar autenticação e banco em nuvem adicionaria atrito desnecessário ao fluxo de trabalho criativo.

- **Decisão 3 — Higienização e Manipulação Direta do DOM SVG**:
  - *Abordagem Escolhida*: Todo SVG retornado pela IA (`image/svg+xml`) é decodificado no servidor e higienizado no cliente com `DOMPurify` (perfil SVG estrito) antes de ser montado e indexado para controle real de camadas `<g>`, textos `<text>` e preenchimentos (`fill`/`stroke`).
  - *Por quê*: Garante segurança contra scripts maliciosos e permite que o mesmo conjunto de controles do editor funcione de forma idêntica tanto no logo mestre quanto nos SVGs gerados pelo Nano Banana 3.

---

## 4. Arquitetura Técnica & Estratégia de Dados *(Referência Técnica)*

### Diagrama de Arquitetura & Fluxo de Componentes

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                        CLIENTE WEB (React + Tailwind)                       │
├──────────────────────────────┬──────────────────────────────────────────────┤
│  Navegação & Vitrine         │  Estúdio Vetorial de Camadas                 │
│  ┌────────────────────────┐  │  ┌──────────────┐ ┌──────────────┐ ┌───────┐ │
│  │ Barra Superior (3 Zon.)│  │  │ Camadas <g>  │ │ Canvas SVG   │ │Texto  │ │
│  │ Hero + Comparador      │  │  │ Visib./Ordem │ │ + Grade/Zoom │ │& Cores│ │
│  │ Variações + Lightbox   │  │  │ + Gerar IA   │ │ (DOMPurify)  │ │4 Tons │ │
│  └────────────────────────┘  │  └──────┬───────┘ └──────┬───────┘ └───┬───┘ │
│                              │         └────────────────┼─────────────┘     │
│  Manual & Aplicações         │                          ▼                   │
│  ┌────────────────────────┐  │            ┌───────────────────────────┐     │
│  │ Paleta / Fontes / Uso  │  │            │ Motor de Estado da Marca  │     │
│  │ Mockups Discord/Banner │  │            │ (SVG Ativo + Histórico +  │     │
│  │ Exportador SVG/PNG/CSS │  │            │  localStorage)            │     │
│  └────────────────────────┘  │            └─────────────┬─────────────┘     │
└──────────────────────────────┴──────────────────────────┼───────────────────┘
                                                          │ POST /api/vectorize-svg
                                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        SERVIDOR EXPRESS (Node / TS)                         │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Lê imagem de referência anexada + prompt de estilo sólido 4 cores     │  │
│  │ Chama cliente dedicado v1beta (`gemini-nano-banana-3`, SVG_LAYERING)  │  │
│  │ Extrai parte `image/svg+xml` (UTF-8) + preview PNG e retorna JSON     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Modelo de Dados & Estado

- **Estado da Marca (`BrandState`)**:
  - `activeLockup`: `"vertical" | "horizontal" | "icon"`
  - `activeColorway`: `"solid-4" | "light-bg" | "mono-gold" | "mono-dark" | "mono-light"`
  - `palette`: Os 4 tokens sólidos editáveis (`lightGold`, `gold`, `copper`, `burgundy`) com valores HEX sincronizados em toda a interface e nos mockups.
  - `wordmark`: `{ primary: "ACCIO", secondary: "ROLEPLAY", letterSpacing: number, scale: number }`
- **Estado do Documento SVG (`VectorDocument`)**:
  - `source`: `"master" | "ai-generated"`
  - `svgMarkup`: String SVG higienizada via `DOMPurify` com `USE_PROFILES: { svg: true }`
  - `layers`: Lista derivada dos grupos `<g>` de primeiro nível (`id`, `label`, `visible`, `order`, `elementCount`)
  - `textNodes`: Lista derivada dos nós `<text>` editáveis presentes no SVG ativo
  - `savedVariants`: Galeria persistida em `localStorage` com miniaturas, data e marcação SVG para alternar entre versões sem perder trabalho.

### Mapeamento Interativo de Componentes & Manipuladores

- **Comparador Hero**: Slider contínuo de `0%` a `100%` alternando entre a arte anexada original e o vetor sólido, além de botões de troca imediata de lockup (`Vertical`, `Horizontal`, `Ícone`).
- **Painel de Camadas `<g>`**: Alternância de visibilidade por camada, reordenação `Subir` / `Descer` manipulando a ordem real dos nós `<g>` no SVG, e botão `Isolar` para focar um único grupo.
- **Gerador Vetorial por IA**: Formulário enxuto com presets de direção (*Emblema Sólido 4 Cores*, *Lockup Vertical Completo*, *Lockup Horizontal*, *Selo Minimalista*) + campo de ajuste livre. Envia requisição `POST` ao servidor, exibe estado de progresso com opção de cancelamento/recuperação de erro, higieniza o `image/svg+xml` retornado e carrega automaticamente as novas camadas no editor.
- **Inspetor de Texto & Cores**: Inputs controlados que atualizam nós `<text>` e atributos `fill`/`stroke` no SVG ativo em tempo real, refletindo instantaneamente nos mockups de comunidade (Discord, avatar, banner) e no exportador.
- **Exportador Multi-Formato**: Serializa o SVG ativo (respeitando visibilidade, ordem de camadas, textos e cores atuais) para download `.svg`; renderiza o mesmo SVG em `<canvas>` offscreen na resolução escolhida (`1024px`, `2048px`, `4096px`) para download `.png`; gera e copia/baixa tokens `.json` e `.css`.

### Integração de Servidor & Modelo

- **Servidor Express Full-Stack**: Monta o middleware Vite em desenvolvimento na porta `3000` e expõe a rota `POST /api/vectorize-svg`.
- **Cliente Gemini Dedicado (`v1beta`)**: Utiliza `@google/genai >= 3.8.0` exclusivamente no servidor com `process.env.GEMINI_API_KEY`, cabeçalho `User-Agent: "aistudio-build"`, `apiVersion: "v1beta"` e timeout estendido (`300_000ms`), invocando `gemini-nano-banana-3` com `imageConfig: { task: ImageTask.SVG_LAYERING }` e `thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }` em chamada de turno único, enviando a imagem anexada como referência visual e retornando o código `image/svg+xml` decodificado e a prévia PNG.
