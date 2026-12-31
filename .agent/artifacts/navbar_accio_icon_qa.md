# Comparativo Visual — `AccioIcon` & Nova Barra Superior do Website

> Entrega restrita ao front-end em `website/`. Nenhuma alteração foi feita em servidor, launcher, Supabase, rotas, autenticação, permissões ou regras de negócio.

## Antes vs. Depois

````carousel
![Antes (1360px, logado) — logo esmagado à esquerda, Painel ADM em 2 linhas e Validação duplicado](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/before_1360_logged_in.png)
<!-- slide -->
![Antes (1360px, deslogado) — logo esmagado e links sem ícones](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/before_1360_logged_out.png)
<!-- slide -->
![Depois (1360x768) — logo nítido, ícones SVG animados, separador hairline e barra ativa centralizada](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/after_1360.png)
<!-- slide -->
![Depois (1024x768) — modo só-ícone limpo com tooltip flutuante obsidian/ouro](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/after_1024_tooltip.png)
<!-- slide -->
![Depois (768x1024) — tablet com gaveta de 2 colunas e ícone hambúrguer → X](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/after_768_menu_open.png)
<!-- slide -->
![Depois (360x740, fechado) — emblema compacto e botões 100% contidos na moldura](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/after_360_closed.png)
<!-- slide -->
![Depois (360x740, aberto) — gaveta vertical limpa com todos os 8 itens e ícones](C:/Users/oldga/.gemini/antigravity/brain/053ab88b-31c2-42f6-a64c-b660bf093483/visual_qa/after_360_open.png)
````

## Resumo de Critérios de Aceite

| Critério | Status | Detalhe |
| --- | --- | --- |
| Menu superior mais limpo sem remover funções | ✅ | Logo com `shrink-0` (emblema circular `< 420px`), `Validação` sem duplicação, `Painel ADM` em 1 linha (`ADM` em `xl`, `Painel ADM` em `2xl`), separador vertical entre navegação e ações da conta |
| Ícones SVG animados próprios (`AccioIcon`) | ✅ | 18 variantes (`24×24`, `stroke 1.5`, `currentColor`), microanimação própria de `180–320ms` sem loop em repouso |
| Estado ativo dinâmico & tooltip | ✅ | `IntersectionObserver` sobre `#top`, `#castle-exploration`, `#news-section`, `#features`, sublinhado centralizado e tooltips obsidian/ouro |
| Acessibilidade & `prefers-reduced-motion` | ✅ | `aria-hidden="true"` nos SVGs, `aria-current="page"` no item ativo, foco visível e `@media (prefers-reduced-motion: reduce)` |
| Sem emojis na UI / sem lib nova | ✅ | Apenas SVG inline leve (`+~1.5 kB` gzip no bundle). *Nota: `discordWebhook.ts` mantém emojis somente nos embeds enviados ao Discord (fora do DOM da UI).* |
| Responsivo (`360px`, `768px`, `1024px`, `1360px`) | ✅ | Revalidado ao vivo sem cache após correção da barra ativa e do overflow em `360px` |

> [!NOTE]
> Observação fora da Navbar detectada durante o QA em `360px`: o widget flutuante de música (`MusicPlayerWidget`, canto inferior esquerdo) encosta parcialmente na borda esquerda do card `Livro da Admissão · 1º Lote` quando a página está no topo. Não foi alterado para manter o escopo cirúrgico.
