# Accio — Ícones animados SVG + reorganização do menu superior do website

> Arquivo de contexto / prompt para o Antigravity (Gemini). Escopo: **somente o front-end do website** (`acciorp.vercel.app`). Não tocar em servidor, launcher, Supabase, rotas de API, autenticação ou regras de negócio.

---

## PROMPT PRONTO PARA COLAR NO ANTIGRAVITY

Você vai trabalhar **apenas no front-end do website do Accio**. Antes de qualquer código, inspecione o repositório, a estrutura atual do website, os componentes do header/menu superior, os tokens da identidade visual (bordô/ouro) e como os ícones são renderizados hoje. Preserve todas as rotas, modais, estados de autenticação, saldos (Cristais), seletor de casa e comportamento existente. Nada que já funciona pode quebrar.

### Problema

O menu superior atual está poluído (cluttered): muitos itens de texto lado a lado — Início, Estandartes, Notícias, Sistemas, Carta, Validação, Painel ADM — competindo com seletor de casa (ex.: Corvinal), saldo de Cristais, Validação, Bilhete e o bloco de perfil. Falta hierarquia visual, respiro e uma linguagem de ícones própria da identidade do Accio.

### Referência visual (vídeo anexado)

A referência são os ícones da barra lateral do Muse: ícones de linha (stroke) em SVG, finos e elegantes, cada um com microanimação própria ao passar o mouse / ao ativar — o traço se desenha, partes do ícone se movem com sutileza (rotação leve, abertura, pulso discreto), o estado ativo ganha destaque e há tooltip com o nome. É essa sensação de "ícone vivo, mas refinado" que queremos trazer para a identidade visual do Accio — **não copiar os ícones do Muse**, e sim criar um sistema de ícones animados próprio, com temática bruxa/Hogwarts e a paleta bordô/ouro do Accio.

### O que construir

**1. Sistema de ícones animados SVG do Accio (`AccioIcon`)**

- Componente único e reutilizável de ícone, com variantes por nome (ex.: `inicio`, `estandartes`, `noticias`, `sistemas`, `carta`, `validacao`, `painel-adm`, `bilhete`, `cristais`, `casa`, `perfil`, `discord`, `entrar`).
- SVG inline (sem fonte de ícones, sem emoji, sem imagem raster), grade 24×24, traço \~1.5px, pontas arredondadas, `currentColor` para herdar a cor do contexto (ouro `#D89B35` / ouro claro `#F5D276` no hover/ativo, tinta `#f3ede2` em repouso sobre fundo `#0A0808`/`#141010`).
- Cada ícone tem uma microanimação **própria e temática**, disparada em hover/foco e no estado ativo, por exemplo:
    - Início (castelo/porta): a porta se entreabre / luz acende na janela.
    - Estandartes (bandeira/estandarte): o tecido ondula (skew/path morph leve).
    - Notícias (pergaminho/jornal): o pergaminho desenrola / linhas de texto surgem.
    - Sistemas (engrenagem/constelação): rotação lenta e precisa.
    - Carta (envelope lacrado): a aba abre e o selo pulsa.
    - Validação (selo/escudo com check): o check se desenha (stroke-dashoffset).
    - Painel ADM (chave/varinha de comando): giro curto e brilho na ponta.
    - Bilhete (ticket): perfuração/perforation desliza, leve inclinação.
    - Cristais (cristal): facetas acendem em sequência, brilho interno.
    - Casa (brasão/escudo): contorno se desenha e preenche com a cor da casa selecionada (house tinting existente).
- Animações curtas (180–320ms), easing suave, **sem loop infinito** em repouso (nada piscando no menu), respeitando `prefers-reduced-motion` (sem animação, só troca de cor).
- Acessibilidade: `aria-hidden` no SVG, nome acessível no botão/link, foco visível com anel dourado, tooltip com o rótulo em hover/foco quando o item estiver só com ícone.
- Performance: animações só com `transform`/`opacity`/`stroke-dashoffset`; nenhum layout shift; ícones não podem aumentar o bundle de forma relevante (tree-shaking por ícone ou mapa leve).

**2. Reorganização do menu superior (despoluir sem remover função)**

- Reorganizar a hierarquia: navegação principal à esquerda/centro com ícone + rótulo curto; ações da conta à direita agrupadas (casa, Cristais, Bilhete, perfil) com separadores sutis e respiro.
- Itens secundários podem virar só-ícone com tooltip em larguras menores; em telas estreitas, menu colapsável (hambúrguer animado no mesmo sistema) sem vazar texto nem quebrar layout.
- Estado ativo da página atual claramente indicado (ícone em ouro claro, sublinhado/indicador fino, `aria-current="page"`).
- Painel ADM só aparece para quem já tem permissão hoje (não mudar regra de visibilidade); Validação/Bilhete mantêm exatamente o comportamento atual.
- Manter a contenção de modais: nenhum modal quebra, sobrepõe ou vaza texto, inclusive em telas estreitas.

**3. Aplicação na identidade visual**

- Documentar o sistema no código (comentário/README curto do componente): grade, traço, cores, tempos de animação, como adicionar um ícone novo.
- Usar os mesmos ícones animados, de forma consistente, nos pontos óbvios do website onde hoje há ícone genérico ou emoji (header, botões principais, cards de casas quando fizer sentido) — sem redesenhar as páginas.

### Critérios de aceite

1. Menu superior visivelmente mais limpo: hierarquia clara, respiro, nenhum item removido ou escondido sem acesso equivalente.
2. Cada item de navegação tem ícone SVG animado próprio, com hover/foco/ativo funcionando e tooltip quando só-ícone.
3. Nenhuma rota, modal, login, saldo de Cristais, seletor de casa ou permissão mudou de comportamento.
4. `prefers-reduced-motion` respeitado; navegação por teclado completa; foco visível.
5. Sem emojis no front-end; sem biblioteca pesada nova sem justificar; build e testes existentes passando.
6. Responsivo: menu não quebra nem vaza em telas estreitas (testar \~360px, \~768px, desktop).
7. Entregar em etapas pequenas e revisáveis, com resumo do que mudou em cada arquivo e screenshots antes/depois do header (desktop e mobile).

### Fora de escopo

Servidor ArcaneMP, launcher Tauri, Supabase/migrations, conteúdo de lore, preços de Cristais, qualquer mudança de regra de negócio. Se algo fora do front-end parecer necessário, pare e reporte em vez de alterar.

---