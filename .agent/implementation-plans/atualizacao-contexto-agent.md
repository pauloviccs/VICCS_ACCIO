# Atualização dos Arquivos de Contexto (`.agent/`) — Nova IDV ACCIO

> **Para quem é este arquivo:** agentes do Google Antigravity (Gemini) no repositório `VICCS_ACCIO`.
> **Estado de referência:** commit `4010633`, versão `1.82.2.0.0.8c` (16/12/2026).
> **Tarefa:** corrigir os arquivos de contexto que ainda documentam a **identidade visual antiga** (azul-noite/ouro pálido herdada do ArcaneMP) como se fosse a oficial. Enquanto isso não for feito, qualquer agente que ler esse contexto vai gerar UI no padrão errado.
> **Arquivo companheiro:** `plano-unificacao-identidade-visual.md` (plano de código). Este aqui é só documentação/contexto — **não alterar código** nesta tarefa.

---

## 1. Valores corretos atuais (usar em todas as correções)

Fonte de verdade: `website/src/index.css` + `.agent/assets/idv/context/implementation_plan.md` + `.agent/indexes/ACCIO Roleplay — Estúdio de Marca.md` (estes dois já estão corretos, não mexer).

```css
/* Nova IDV ACCIO — oficial */
--color-base: #0A0808;              /* obsidiana neutra */
--color-surface: #141010;
--color-surface-elevated: #1D1515;
--color-ink: #f3ede2;
--color-muted: #c2b6aa;
--color-subtle: #96877a;
--color-gold: #D89B35;              /* Dourado (paleta da marca) */
--color-gold-bright: #F5D276;       /* Ouro Claro */
--color-gold-deep: #9E4F1C;         /* Cobre */
/* Bordô Profundo da marca: #2B080A */
--hair: rgba(216, 155, 53, 0.34);
--hair-soft: rgba(216, 155, 53, 0.16);

--font-display: "Cinzel", Georgia, serif;
--font-sans: "Plus Jakarta Sans", system-ui, sans-serif;
--font-mono: "JetBrains Mono", ui-monospace, monospace;
/* Cartas/pergaminho: EB Garamond */
```

Tema padrão/Grifinória: `--house-primary: #9E4F1C`, `--house-secondary: #2B080A`, `--house-accent: #F5D276`, `--house-accent-secondary: #D89B35`, `--house-bg-deep: #0A0808`, `--house-bg-radial: #2B080A`. Sonserina/Corvinal/Lufa-Lufa permanecem como estão (já sincronizados).

**Valores antigos a remover/substituir onde aparecerem como identidade oficial:**
`#090e17`, `#0a0f19`, `#0d1422`, `#ece7da` (como ink oficial), `#b6bbc5`, `#8b93a1`, `#c9b07a`, `#ead6a6`, `#9c7f4a`, `rgba(201, 176, 122, *)`, `Marcellus`, `Source Sans 3`, `Crimson Pro`, tema Grifinória antigo (`#b5675e / #5b1009 / #ead6a6 / #ffc34f / #1c1318`).

Regra geral de edição: manter a estrutura e o tom de cada arquivo; trocar valores, nomes de fonte e descrições de identidade. Onde um arquivo disser "identidade do ArcaneMP + ACCIO" como se fossem a mesma, reescrever para: identidade é a **Nova IDV ACCIO** (bordô/obsidiana + ouro saturado); o ArcaneMP é o **framework** (doc oficial https://docs.arcane.mp), não a referência visual. Pergaminho clássico de cartas (`#f6eedc → #eadbc0`) continua válido como elemento diegético — só a fonte muda para EB Garamond.

---

## 2. Inventário do que está desatualizado (verificado por grep em 16/12/2026)

### 2.1 `.agent/guidelines/ui_ux.md` — o mais importante

É a guideline oficial de UI e hoje documenta a identidade antiga como oficial:

- Título da seção "Identidade Visual Oficial (ArcaneMP + ACCIO)" e a filosofia que afirma que CEF, web e ArcaneMP compartilham "exatamente a mesma identidade visual" — reescrever conforme a regra geral acima.
- Bloco de paleta base inteiro (`#090e17` … `--hair-soft: rgba(201,176,122,0.14)`) — substituir pelos valores da seção 1.
- Comentário de temas de casa: Grifinória antiga — substituir; demais casas conferir.
- Bloco de tipografia (`Marcellus`/`Source Sans 3`/`Crimson Pro`/`JetBrains Mono`) — substituir pela stack nova, mantendo a nota de empacotar fontes locais no CEF (`ui/fonts/` via `files` no manifesto — isso continua correto e é exigência da doc do ArcaneMP).
- Manter intactos: geometria `.frame`/cantoneiras/`--bevel`, princípios de animação, contrato Alt/Esc, componentes padrão e regras inegociáveis — só ajustar referências a cor/fonte dentro deles (ex.: outline de foco continua `--color-gold-bright`, cujo valor muda).
- Acrescentar nota de sincronia: fonte da IDV é `website/src/index.css`; `server/resources/viccs-ui/ui/tokens.css` e `launcher/src/index.css` são propagações que devem acompanhar.

### 2.2 `.agent/global-rules/rules.md` (linha ~43)

- Item "Identidade Visual & Assets" cita `#090e17`, `#c9b07a` e tipografia `Marcellus`/`Cinzel` + `Source Sans 3` + `Crimson Pro`. Substituir por `#0A0808`, `#D89B35`/`#F5D276` e `Cinzel` + `Plus Jakarta Sans` + `EB Garamond` (cartas) + `JetBrains Mono`. Manter o restante do item (`.frame`, `--bevel`, `[data-house-theme]`, fontes locais, `--ease-arcane`, assets HL).

### 2.3 `.agent/skills/visual-consistency-and-magic-motion.md`

- Bloco de tokens com `--color-base: #090e17`, `--color-gold: #c9b07a`, `--color-gold-bright: #ead6a6` — substituir pela seção 1.
- Linha da Grifinória antiga e a da Lufa-Lufa citando `#ead6a6` como accent — Grifinória pelos valores novos; Lufa-Lufa conferir contra `website/src/index.css` e alinhar.
- Cartas/pergaminho: manter papel `#f6eedc → #eadbc0`, trocar `Crimson Pro` por `EB Garamond`.
- Linhas de tipografia (display/corpo/narrativa) — substituir pela stack nova.

### 2.4 `.agent/skills/create-ui-panel.md`

- Árvore de arquivos comentando "paleta #090e17" — atualizar a referência.
- Template de CSS embutido (`--font-display: "Marcellus"...`, `--font-sans: "Source Sans 3"...`, `--color-base: #090e17`, `--house-accent: #ead6a6`) — substituir pelos valores novos, porque esse template é copiado para painéis novos. Conferir também qualquer outro hex antigo no arquivo inteiro.

### 2.5 `.agent/skills/live-avatar-and-camera-ui.md` (linha ~143)

- Checklist de revisão pergunta se a UI mantém `#090e17`, `#0a0f19` etc. — trocar para os valores novos (`#0A0808`, `#141010`, `[data-house-theme]`, `.frame`, `--bevel` de `viccs-ui/ui/tokens.css`).
- Aproveitar para conferir as cores de backdrop de `AvatarPreview` citadas no arquivo: devem ser os novos tons escuros quentes e, conforme a doc oficial (https://docs.arcane.mp/guides/user-interface/avatar-preview/), usar `backdrop.match: true` para a cor bater com o CSS.

### 2.6 `server/.agent/scripting/viccs-builder-contexto.md`

- Linha de tipografia (`Marcellus`/`Cinzel`, `Source Sans 3`, `JetBrains Mono`, "fontes empacotadas localmente") — atualizar para Cinzel / Plus Jakarta Sans / JetBrains Mono, mantendo a exigência de empacotamento local.
- Menção a diálogo em pergaminho com `Crimson Pro` — trocar para EB Garamond.
- Grep no arquivo inteiro por hex antigos e corrigir os que forem identidade.

### 2.7 `.agent/skills/pdf-editorial-design.md`

- Display `Cinzel (ou Marcellus)` → só `Cinzel`. Corpo `Crimson Pro / Spectral` → `EB Garamond` (Spectral só se for decisão editorial registrada). É skill de PDF, não de UI — ajuste leve, sem reescrever o resto.

### 2.8 Arquivos de status/versão (desatualizados por versão, não por identidade)

- `.agent/overview/PROJECT_STATUS.md` e `.agent/memory/active_task.md`: citam pacote atual `1.82.2.0.0.8a`; o repositório está em `1.82.2.0.0.8c` (commit `4010633`), com `1.82.2.0.0.8b` e `1.82.2.0.0.8c` já em `.agent/vps/updates/`. Atualizar versão atual, contagem de pacotes e próximos passos que já foram cumpridos — **sem inventar** estado de deploy: se não houver evidência no repo de que 8b/8c foram deployados na VPS, escrever exatamente isso ("pacote compilado; deploy a confirmar pelo Paulo").
- Conferir `.agent/memory/todos.md` e `.agent/memory/changelog.md` pelo mesmo critério: fechar o que o código já mostra feito, não apagar histórico.

### 2.9 Não mexer

- `.agent/vps/updates/**` — histórico de deploy, valores antigos ali são registro, não referência.
- `.agent/assets/**` — referências visuais e IDV; `implementation_plan.md` da IDV já está correto.
- `.agent/indexes/ACCIO Roleplay — Estúdio de Marca.md` — já está na nova IDV.
- Skills sem referência visual antiga (lore, sistemas, economia etc.) — fora do escopo.

---

## 3. Procedimento

1. Rodar o grep de conferência antes e depois:
   `grep -rnE '#090e17|#0a0f19|#0d1422|#c9b07a|#ead6a6|#9c7f4a|Marcellus|Source Sans|Crimson Pro' .agent server/.agent --include='*.md'`
   Ignorar resultados em `.agent/vps/updates/` e `.agent/assets/`.
2. Editar arquivo por arquivo na ordem da seção 2 (2.1 primeiro). Um commit por arquivo ou um commit único "docs(agent): nova IDV" — decisão do Paulo; nunca misturar com mudança de código.
3. Depois das edições, rodar o grep de novo: resultado esperado é **zero** fora das pastas ignoradas, ou apenas menções explícitas do tipo "identidade antiga (não usar)".
4. Conferir também `grep -rnE 'ArcaneMP \+ ACCIO|identidade.*ArcaneMP' .agent server/.agent --include='*.md'` para caçar a formulação antiga fora dos arquivos listados.
5. Se encontrar arquivo desatualizado não listado aqui, corrigir pelo mesmo critério e anotar no commit.

## 4. Aceite

- [ ] `ui_ux.md` documenta a Nova IDV como oficial, com valores idênticos a `website/src/index.css`
- [ ] `rules.md`, skills visuais e contexto do builder sem valores/fontes antigos
- [ ] Template de painel novo (`create-ui-panel.md`) nasce na nova IDV
- [ ] Status/memória na versão `1.82.2.0.0.8c`, sem estado de deploy inventado
- [ ] Grep de conferência limpo fora de histórico/assets
- [ ] Nenhum arquivo de código alterado nesta tarefa
