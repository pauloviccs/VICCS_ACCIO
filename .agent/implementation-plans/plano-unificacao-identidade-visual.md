# Plano de Unificação da Identidade Visual — ACCIO Roleplay

> **Para quem é este arquivo:** agentes do Google Antigravity (Gemini) trabalhando no repositório `VICCS_ACCIO`.
> **Estado de referência:** commit `4010633`, versão `1.82.2.0.0.8c` (16/12/2026).
> **Objetivo:** propagar a Nova IDV ACCIO — já aplicada no website — para a UI in-game (CEF) e para o launcher, eliminando a identidade antiga herdada do ArcaneMP. Executar as fases **na ordem**, uma por vez, validando cada uma antes da próxima. Não pular fases.

---

## 1. Fontes de verdade (nesta ordem)

1. **Identidade visual:** `website/src/index.css` (tokens já migrados) + `.agent/assets/idv/context/implementation_plan.md` e `.agent/indexes/ACCIO Roleplay — Estúdio de Marca.md` (paleta sólida de 4 cores da marca).
2. **Framework:** documentação oficial do ArcaneMP — https://docs.arcane.mp (consultada em 16/12/2026: guias *Web views* e *Avatar preview*). É a fonte primária para tudo que envolve CEF, resources e eventos. Em caso de conflito entre este plano e a doc oficial, a doc oficial vence.
3. **Código atual** do repositório. Arquivos de contexto em `.agent/` que citam a paleta antiga estão **desatualizados** (ver arquivo companheiro `atualizacao-contexto-agent.md`) e NÃO devem ser usados como referência visual até serem atualizados.

### Valores oficiais da Nova IDV ACCIO

```css
/* Base e superfícies */
--color-base: #0A0808;              /* obsidiana neutra */
--color-surface: #141010;
--color-surface-elevated: #1D1515;
--color-ink: #f3ede2;               /* texto principal */
--color-muted: #c2b6aa;             /* texto secundário */
--color-subtle: #96877a;            /* metadados */

/* Paleta sólida da marca (4 cores) */
--color-gold: #D89B35;              /* Dourado */
--color-gold-bright: #F5D276;       /* Ouro Claro */
--color-gold-deep: #9E4F1C;         /* Cobre */
/* Bordô Profundo: #2B080A (fundos radiais / secundário da casa padrão) */

--hair: rgba(216, 155, 53, 0.34);
--hair-soft: rgba(216, 155, 53, 0.16);

/* Tipografia */
--font-display: "Cinzel", Georgia, serif;                 /* títulos uppercase */
--font-sans: "Plus Jakarta Sans", system-ui, sans-serif;  /* interface e corpo */
--font-mono: "JetBrains Mono", ui-monospace, monospace;   /* números, IDs, Galeões */
/* Serifada de carta/pergaminho: EB Garamond (já existe em website/public/fonts/) */
```

Tema padrão / Grifinória (de `website/src/index.css`): `--house-primary: #9E4F1C`, `--house-secondary: #2B080A`, `--house-accent: #F5D276`, `--house-accent-secondary: #D89B35`, `--house-bg-deep: #0A0808`, `--house-bg-radial: #2B080A`, `--house-card-bg: rgba(20,16,16,0.92)`, `--house-modal-bg: rgba(10,8,8,0.97)`, gradientes de botão `#F5D276 → #D89B35 → #9E4F1C` com texto `#0A0808`.
Os temas Sonserina, Corvinal e Lufa-Lufa **já estão sincronizados** entre website, CEF e launcher — não alterar os valores deles, apenas conferir.

### Valores antigos que devem desaparecer das três frentes

`#090e17`, `#0a0f19`, `#0d1422`, `#c9b07a`, `#ead6a6`, `#9c7f4a`, `rgba(201,176,122,*)`, fontes `Marcellus`, `Source Sans 3` e `Crimson Pro` como identidade (fallbacks genéricos de sistema são aceitáveis; nome de fonte não empacotada, não).

---

## 2. Restrições do ArcaneMP para UI (doc oficial)

Resumo do que a documentação impõe e que condiciona este plano:

- **Web views são páginas de navegador desenhadas sobre o jogo**, criadas/controladas pelo global `Web` no client script; a página fala com o script via `callEvent(nome, payload)` (exatamente 2 argumentos; payload é JSON em texto ou `null`) e recebe eventos via `Web.emit` → `CustomEvent` no `window`. Evento enviado antes de a página escutar é perdido — a página deve sinalizar prontidão (ex.: `callEvent("x:ready", null)`).
- **Arquivos da página precisam estar listados em `files` no manifesto** (`package.json` → `mafiahub.files`, ex.: `"ui/**"`) para chegarem aos jogadores. Endereço de arquivo embarcado: `fw://resources/<resource>/<path>`; dentro da página, usar caminhos relativos (`style.css`, `fonts/...`). Caminho começando com `/` aponta para outro resource. **Consequência direta:** toda fonte/asset novo do CEF precisa estar dentro da pasta coberta por `files` do seu resource — no `viccs-ui` já é `ui/**/*`, então `ui/fonts/` está coberto.
- **Páginas renderizam sem GPU**: nada de WebGL ou animação pesada dentro do CEF. Animar só `transform`/`opacity`/`filter`, com moderação. 3D no painel é via `AvatarPreview`/`CreatorPreview`, não WebGL.
- **Fundo da página é transparente** salvo o que ela pintar. HUD passivo deve manter transparência e `pointer-events: none` quando ocioso.
- **View com foco captura todo o input** (teclado e mouse, inclusive ESC e áreas transparentes); o jogo não recebe nada e key bindings não disparam. Nunca focar view oculta. A página não devolve foco sozinha: precisa de botão/ESC chamando `callEvent` para o script destruir/esconder a view. Tecla Enter chega como keydown mas não digita caractere — tratar em listener, não confiar em submit de formulário.
- **Origem travada:** cada view fica presa à origem com que foi criada; navegação cross-origin é recusada. Todas as páginas de resources compartilham a origem `fw://resources` e podem ler arquivos/storage umas das outras — não guardar nada sensível em página.
- **AvatarPreview:** o retângulo ("hole") precisa ficar transparente, sem nada opaco atrás (inclusive fundo da página); moldura opaca de 2–4px sobre a borda; não animar o hole (reportar `visible: false` enquanto move); backdrop sem `match: true` sofre exposição/grading do mundo e **não bate com a cor CSS** — ao trocar a paleta, atualizar também as cores de backdrop passadas no client script (ex.: `{ color: "#15120e", gradient: ... }`) para os novos tons e preferir `match: true`.
- **Servidor não abre UI diretamente:** `player.showUI/hideUI/sendUI` dependem de um resource cliente chamado `ui` que não vem no Foundations; o padrão é evento próprio via `player.emit` + views nos client scripts. Este plano não muda contratos de eventos — só visual.

---

## 3. Estado atual (diagnóstico)

| Frente | Arquivo de tokens | Identidade hoje |
|---|---|---|
| Website (React 19 + Vite + Tailwind 4) | `website/src/index.css` | **Nova IDV** (bordô/obsidiana + ouro saturado, Cinzel + Plus Jakarta Sans) |
| UI in-game CEF (HTML/CSS/JS vanilla, 26 telas) | `server/resources/viccs-ui/ui/tokens.css` | Antiga (azul-noite `#090e17`, ouro pálido, Marcellus/Source Sans como nomes não empacotados) |
| Launcher (Tauri v2 + React 19 + Tailwind 4) | `launcher/src/index.css` | Antiga (mesmos valores do CEF) |

- 25 das 26 telas HTML importam `tokens.css`; a exceção é `server/resources/viccs-admin/ui/wall/index.html` (overlay de staff em canvas, estilo inline, fonte antiga).
- O comentário no topo de `tokens.css` afirma ser "espelho fiel de website/src/index.css" — **falso hoje**; corrigir na Fase 1.
- Fontes empacotadas no CEF: apenas `Cinzel-Variable.ttf` e `Spectral-Regular.ttf` em `server/resources/viccs-ui/ui/fonts/`. `Marcellus`, `Source Sans 3` e `Crimson Pro` são só nomes de fallback que não existem offline — o CEF cai para Spectral/sistema.
- Hex hardcoded fora dos tokens (contagem de ocorrências `#hex` no CSS): HUD `server/resources/viccs-ui/ui/hud/styles.css` é o pior (53), depois admin panel (19) e inventory (15); parchment, zones e sorting também têm. Números exatos variam com o push — reconferir com grep na Fase 3.
- Não existe escala formal de espaçamento/tamanhos nos tokens; valores são ad hoc por tela.

---

## 4. Fases de execução (ordem de impacto)

### Fase 0 — Preparação e linha de base

1. Confirmar que está no commit mais recente da `main` e registrar o hash.
2. Rodar os testes existentes (`node --test` nos resources que têm `test/`) e anotar o resultado como linha de base. Nenhuma fase pode piorar esse resultado.
3. Tirar screenshots de referência (antes) de: HUD, livro (ESC), inventário, mapa, painel admin (F4), tela de seleção de casa, launcher (home) e website (home). Guardar fora do repo ou em pasta ignorada.

**Aceite:** linha de base registrada; testes no estado conhecido.

### Fase 1 — Sincronizar tokens CEF e launcher com o website

Arquivos: `server/resources/viccs-ui/ui/tokens.css`, `launcher/src/index.css`. Referência: `website/src/index.css`.

1. Substituir, nos dois arquivos, todos os valores base/superfície/texto/ouro/hair pelos valores oficiais da seção 1.
2. Substituir o bloco do tema padrão e o bloco `[data-house-theme="gryffindor"]` pelos valores do website (seção 1). Conferir Sonserina/Corvinal/Lufa-Lufa contra o website e só corrigir se divergirem.
3. Atualizar os nomes de fonte nos tokens para Cinzel / Plus Jakarta Sans / JetBrains Mono (o empacotamento vem na Fase 2; manter Spectral como fallback serifado temporário no CEF até lá).
4. Corrigir o comentário de cabeçalho do `tokens.css` para descrever a relação real: fonte da IDV é `website/src/index.css`; este arquivo é a propagação para o CEF e deve ser mantido em sincronia manual.
5. Buscar nos client scripts cores de backdrop do `AvatarPreview`/`CreatorPreview` (grep por `backdrop` em `server/resources/*/client/`) e atualizar para os novos tons (`#141010`/`#0A0808`), com `match: true` onde o padrão atual permitir.
6. Grep de conferência nos dois arquivos: zero ocorrências dos valores antigos listados na seção 1.

**Aceite:** grep limpo nos dois arquivos de tokens; as 25 telas CEF e o launcher repintados só pela troca de tokens, sem tocar em layout; screenshots (depois) das mesmas telas da Fase 0 mostrando bordô/ouro saturado; contraste de texto principal ≥ 4.5:1 sobre `--color-surface`.

**Verificação:** in-game — abrir HUD, livro, inventário, mapa, admin e seleção de casa, em cenário claro e escuro do castelo, e com personagem de cada casa (o tema reativo precisa continuar funcionando). Launcher — abrir home, settings e mods. Website — nenhuma mudança esperada.

### Fase 2 — Tipografia empacotada e unificada

1. CEF: baixar/adicionar em `server/resources/viccs-ui/ui/fonts/` os arquivos de **Plus Jakarta Sans** (400/600/700), **JetBrains Mono** (400/700) e **EB Garamond** (400/700 + itálico, para cartas/pergaminho) — preferir reaproveitar os TTFs já existentes em `website/public/fonts/` quando forem a mesma fonte. Declarar `@font-face` em `tokens.css` com caminho relativo e `font-display: swap`. Confirmar que `ui/**/*` no `package.json` do `viccs-ui` cobre os novos arquivos (cobre; não precisa editar manifesto).
2. Remover dos tokens CEF qualquer nome de fonte não empacotada (Marcellus, Source Sans 3, Crimson Pro). Spectral pode permanecer como fallback declarado ou sair, se nada mais a usar — decidir pelo grep de uso e registrar a decisão no commit.
3. Launcher: empacotar as mesmas fontes localmente (sem depender de Google Fonts em runtime) e alinhar `--font-display/--font-sans/--font-mono` com o website.
4. Website: conferir se ainda carrega Source Sans 3 de `website/public/fonts/` em algum lugar; se for resíduo, remover o uso (não necessariamente apagar o arquivo — decisão do Paulo).

**Aceite:** nenhuma tela CEF depende de internet para fonte; títulos em Cinzel, corpo em Plus Jakarta Sans, números em JetBrains Mono, cartas em EB Garamond, nas três frentes; grep por `Marcellus|Source Sans|Crimson` em `server/resources/`, `launcher/src/` e `website/src/` retorna zero (exceto comentários históricos, que devem ser removidos).

**Verificação:** in-game offline (sem rede) — abrir livro, carta/pergaminho e HUD e confirmar as fontes certas; launcher aberto sem rede; website com DevTools confirmando as famílias carregadas.

### Fase 3 — Limpar hex hardcoded das telas mais vistas

Ordem: HUD → admin panel → inventory → parchment → zones → sorting → demais telas.

Para cada tela (`styles.css` correspondente em `server/resources/*/ui/`):

1. Listar os hex com grep e classificar: cor de identidade (vira token existente), cor semântica nova (criar token nomeado em `tokens.css`, ex.: `--color-danger`, `--color-success`, sempre derivado da paleta), cor de casa (usar `--house-*`), cor funcional de mapa/radar/canvas (pode ficar, mas documentar com comentário por que é exceção).
2. Substituir por `var(--...)`. Não mudar layout, tamanhos nem comportamento nesta fase — só a origem da cor.
3. Repetir o grep: meta é zero hex de identidade fora de `tokens.css`.

**Aceite:** HUD, admin e inventory sem hex de identidade hardcoded; tokens novos criados estão documentados com comentário em `tokens.css`; visual idêntico ou intencionalmente alinhado à nova IDV (comparar screenshots).

**Verificação:** in-game nas telas alteradas, claro/escuro, duas casas diferentes; testes do resource continuam passando.

### Fase 4 — Trazer o wall do admin para o design system

Arquivo: `server/resources/viccs-admin/ui/wall/index.html` (overlay canvas de staff, `pointer-events: none`, estilo inline).

1. Importar `tokens.css` do `viccs-ui` pelo mesmo caminho relativo usado pelas outras telas de outros resources (conferir como `viccs-quests`/`viccs-sorting` importam) e usar as variáveis para cores de linha/texto do canvas (ler via `getComputedStyle` se o desenho for em canvas 2D).
2. Trocar a fonte inline antiga pela stack oficial.
3. Manter o comportamento: overlay transparente, sem capturar input, sem foco. Não transformar em painel interativo.

**Aceite:** 26/26 telas HTML usando os tokens; wall visualmente coerente com o resto; nenhum input bloqueado.

**Verificação:** in-game com staff — ativar o wall, confirmar desenho e que o jogo continua recebendo input normalmente.

### Fase 5 — Escala de espaçamento e tamanhos nos tokens

1. Adicionar em `tokens.css` (e espelhar no launcher) uma escala simples, ex.: `--space-1: 4px` até `--space-8: 64px` (passos 4/8/12/16/24/32/48/64) e raios/alturas de controle padrão, respeitando hit targets ≥ 44px.
2. **Não** refatorar todas as telas de uma vez: aplicar a escala nas telas tocadas nas Fases 3–4 e deixar o restante para quando forem editadas. Telas novas nascem usando a escala.
3. Documentar a escala no cabeçalho de `tokens.css`.

**Aceite:** escala definida e documentada; nenhuma regressão visual nas telas convertidas.

### Fase 6 — Atualizar o contexto dos agentes

Executar o arquivo companheiro `atualizacao-contexto-agent.md`, que lista arquivo por arquivo o que está desatualizado em `.agent/` e `server/.agent/` e os valores corretos. Esta fase é obrigatória: sem ela, os próximos agentes voltam a gerar UI na identidade antiga.

**Aceite:** grep por `#090e17|#c9b07a|Marcellus|Source Sans 3` em `.agent/` e `server/.agent/` (fora de `vps/updates/` históricos e `assets/`) retorna zero, ou apenas menções explicitamente marcadas como "identidade antiga, não usar".

---

## 5. Regras durante todo o plano

- Uma fase por commit (ou por PR), mensagem citando a fase. Nunca misturar troca de identidade com mudança de comportamento/eventos.
- Não alterar contratos `callEvent`/`Web.emit`, nomes de eventos, nem lógica de servidor. Se uma cor estiver hardcoded em JS que monta payload, trocar só o valor da cor.
- Respeitar as restrições da seção 2 (sem GPU/WebGL no CEF, foco, origem, `files` no manifesto).
- Contraste mínimo 4.5:1 (WCAG AA) para texto; `:focus-visible` visível em todo controle; ESC sempre fecha painel interativo liberando o input.
- Temas de casa via `[data-house-theme]` continuam obrigatórios em toda tela CEF.
- Ao final de cada fase, registrar no commit: arquivos tocados, grep de conferência rodado e como foi verificado (in-game/launcher/website).

## 6. Checklist final de unificação

- [ ] Tokens CEF, launcher e website com os mesmos valores base/ouro/fontes
- [ ] Tema padrão/Grifinória igual nas três frentes; outras casas conferidas
- [ ] Fontes empacotadas localmente nas três frentes, sem dependência de rede no CEF/launcher
- [ ] Zero hex de identidade hardcoded fora dos arquivos de tokens
- [ ] 26/26 telas CEF no design system (incluindo wall)
- [ ] Backdrops de AvatarPreview/CreatorPreview nos novos tons
- [ ] Escala de espaçamento definida e documentada
- [ ] Contexto `.agent/` atualizado (Fase 6)
- [ ] Screenshots antes/depois arquivados e testes na linha de base ou melhores
