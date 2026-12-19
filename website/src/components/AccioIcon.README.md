# `AccioIcon` — Sistema de Ícones Animados SVG (ACCIO Roleplay)

Sistema próprio e leve de ícones SVG inline em linha (`stroke`) para o portal **ACCIO Roleplay**, inspirado na elegância de microanimações discretas e tooltips flutuantes, mantendo a paleta bordô/obsidiana + ouro (`#0A0808`, `#141010`, `#D89B35`, `#F5D276`, `#f3ede2`).

## Especificações

- **Grade:** `24×24` (`viewBox="0 0 24 24"`)
- **Traço:** `1.5px` padrão (`strokeLinecap="round"`, `strokeLinejoin="round"`, `fill="none"`)
- **Cor:** `currentColor` (herda do contexto e reage a `[data-house-theme]`)
- **Animação:**
  - Disparada em `:hover`, `:focus-visible` do container pai `.accio-icon-trigger` ou estado ativo (`.is-active` / `active={true}`).
  - Duração: `180–320ms` com curva `--ease-arcane: cubic-bezier(0.22, 1, 0.36, 1)`.
  - Apenas `transform`, `opacity` e `stroke-dashoffset` (zero layout shift).
  - **Sem loop infinito em repouso.**
  - Respeita `prefers-reduced-motion: reduce` (desliga transições de movimento, mantendo troca de cor).
- **Acessibilidade:** `aria-hidden="true"` e `focusable="false"` no `<svg>`; o nome acessível fica no `<button>`/`<a>` pai via texto visível ou `aria-label`.

## Variantes disponíveis

`inicio`, `estandartes`, `noticias`, `sistemas`, `carta`, `validacao`, `painel-adm`, `bilhete`, `cristais`, `casa`, `perfil`, `discord`, `entrar`, `sair`, `som`, `mudo`, `menu`, `ficha`.

## Como usar

```tsx
<button type="button" className="accio-icon-trigger" aria-label="Notícias">
  <AccioIcon name="noticias" size={16} />
  <span>Notícias</span>
</button>
```

Para itens só-ícone com tooltip flutuante:

```tsx
<button
  type="button"
  className="accio-icon-trigger accio-tooltip-host"
  data-tooltip="Bilhete"
  aria-label="Abrir bilhete"
>
  <AccioIcon name="bilhete" size={16} />
</button>
```

## Como adicionar um novo ícone

1. Adicione o nome em `AccioIconName` em [`AccioIcon.tsx`](./AccioIcon.tsx).
2. Desenhe os traços na grade `24×24` dentro de `renderIconPaths`.
3. Declare a microanimação correspondente (usando somente `transform`, `opacity` ou `stroke-dashoffset`) na seção `/* ─── AccioIcon ─── */` de [`../index.css`](../index.css).

