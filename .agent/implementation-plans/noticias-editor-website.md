# Notícias ACCIO — Editor Rico com Diagramação Texto + Imagem (Website ⇄ Launcher)

> Proposta de arquitetura · 2026-12-17 · Base: leitura do código em `~/workspace/repos/VICCS_ACCIO/website` e `~/workspace/repos/VICCS_ACCIO/launcher`
> Objetivo: o admin diagrama a notícia uma única vez no website (texto formatado + imagens intercaladas, na Nova IDV bordô/ouro) e o jogador vê **exatamente a mesma diagramação** no modal de notícias do launcher — sem HTML livre, sem divergência visual entre os dois clientes.

---

## 1. Estado atual (verificado no código)

### 1.1 Website (`website/`)
- Stack: React 19 + Vite 6 + Tailwind CSS 4 (`@tailwindcss/vite`), `@supabase/supabase-js` ^2.49.1, `lucide-react`. Sem router, sem editor rico, sem biblioteca de markdown/HTML.
- Leitura: `src/components/NewsSection.tsx` (289 linhas) — seção "O Profeta Diário" com filtro por categoria, card destaque (primeiro da lista) + grade de cards, e modal de leitura completa (`max-w-2xl`, `max-h-[86dvh]`).
 - Corpo renderizado como **texto puro**: `<div className="… whitespace-pre-line">{activePost.body}</div>`. Só quebra de linha sobrevive; negrito, título, lista, link e imagem no meio do texto são impossíveis.
 - `image_url` (capa única, `max-h-60 object-cover`) e `cta_label/cta_url` já são renderizados no modal, se existirem.
- Admin: `src/components/AdminPanelModal.tsx` (974 linhas), aba "Notícias". Formulário com título, categoria, resumo, **`body` em `<textarea rows={6}>`**, fixar/publicado. Salva via RPC `upsert_accio_news`, exclui via `delete_accio_news`, lista via `getPublishedNews(30, true)` (inclui rascunhos).
 - **Lacuna**: o formulário **não expõe** `image_url`, `cta_label` nem `cta_url` — os campos existem no tipo/RPC e são exibidos na leitura, mas hoje só podem ser preenchidos direto no banco.
- Dados: `src/lib/supabase.ts` → `getPublishedNews()` lê `accio_news` (`is_published=true`, ordem `is_pinned desc, published_at desc`, limite 18), `subscribeToNews()` escuta Realtime (`postgres_changes` em `accio_news`) e o `App.tsx` refaz a busca a cada evento.
- Tipo: `AccioNewsPost` em `src/types.ts` — `id, published_at, slug, title, category, summary, body: string, image_url, cta_label, cta_url, is_pinned, is_published, author_discord_id, author_name`. Categorias: `atualizacao | evento | loja | comunicado | manutencao`.

### 1.2 Launcher (`launcher/`, Tauri 2)
- Mesma stack web (React 19 + Vite 6 + Tailwind 4 + supabase-js), empacotado em Tauri; `src-tauri/tauri.conf.json` com `"csp": null`.
- Leitura: `src/components/NewsCrystalsModal.tsx` (429 linhas) — modal `max-w-[920px]`, altura `min(560px, 100vh-44px)`, grade `290px (lista) + 1fr (leitor)`. O leitor mostra capa (`max-h-44`), resumo com filete dourado e corpo também em **`whitespace-pre-line` texto puro** (`text-xs`). CTA abre no navegador via `onOpenPortal`.
- Dados: `src/lib/supabase.ts` → `getPublishedNews(15)` com **select explícito de colunas** (`id,published_at,slug,title,category,summary,body,image_url,cta_label,cta_url,is_pinned,is_published,author_name`), `is_published=true` + Realtime no canal `launcher_accio_news`.
- Tipo `AccioNewsPost` **duplicado** em `src/types/launcher.ts` (mesmos campos, sem `created_at/updated_at/author_discord_id`).

### 1.3 Supabase
- Tabela `accio_news` + RPCs `upsert_accio_news` / `delete_accio_news` (escrita só via RPC — bom: é o ponto único para validar no servidor).
- **Não há migrations versionadas no repo**: `supabase/` contém só `.gitkeep`. A definição real da tabela/RPCs/RLS vive apenas no painel do Supabase — qualquer mudança de schema precisa primeiro ser fotografada (dump) e versionada.
- Storage já é usado no website: bucket `character_sheets` (upload de PDF em `src/lib/pdfGenerator.ts`). Não existe bucket de mídia de notícias.
- Auth: Discord via Supabase Auth; cargos em `user_roles` (`user | student | mod | admin | super_admin`, chave `discord_id`). É essa tabela que deve autorizar escrita de notícia e upload de imagem.

### 1.4 Nova IDV (tokens já compartilhados — a base do espelhamento)
Os dois `index.css` já duplicam os mesmos tokens: base `#0A0808`, superfície `#141010`, elevada `#1D1515`, tinta `#F3EDE2`, muted `#C2B6AA`, ouro `#D89B35`, ouro vivo `#F5D276`, bordô `#2B080A`, `--hair`/`--hair-soft` (filetes dourados translúcidos) e variáveis dinâmicas `--house-*` por casa (`data-house-theme`: gryffindor = bordô/ouro padrão, slytherin, ravenclaw, hufflepuff). Fontes locais: Cinzel (display), EB Garamond (serifada editorial), JetBrains Mono; a sans difere (website tem arquivos Source Sans 3 em `public/fonts`, launcher tem Plus Jakarta Sans — e o CSS do website declara `"Plus Jakarta Sans"`; conferir o `@font-face` efetivo ao implementar).
**Conclusão**: o espelhamento idêntico é viável porque a linguagem visual já é a mesma; falta o **conteúdo** carregar estrutura em vez de texto puro, e um **único renderer** consumido pelos dois.

---

## 2. Decisão central: documento estruturado (Tiptap/ProseMirror JSON), nunca HTML

| Opção | Veredito |
|---|---|
| HTML livre salvo no banco + `dangerouslySetInnerHTML` | XSS, diagramação imprevisível, divergência website/launcher, sanitizador vira ponto único de falha |
| Markdown | Seguro e simples, mas não expressa diagramação (imagem à esquerda com texto fluindo, legenda, callout, largura) sem extensões customizadas que viram um formato próprio mal documentado |
| **Tiptap (ProseMirror) JSON + renderer React compartilhado** | Estrutura tipada e validável nó a nó; editor WYSIWYG maduro; o mesmo JSON alimenta editor (website) e leitura (website + launcher); launcher **não** precisa do Tiptap, só do renderer puro |

Regras de ouro:
1. **Fonte da verdade** = `body_doc` (jsonb, documento ProseMirror). `body` (texto puro) continua existindo como **derivado** (extração de texto) para compatibilidade com launchers antigos, busca, Discord/embeds e fallback.
2. **Nenhum HTML do autor chega ao DOM.** O renderer constrói elementos React a partir de uma allowlist fechada de nós/marcas/atributos; qualquer coisa fora da lista é descartada (nó desconhecido → renderiza só os filhos de texto, ou nada).
3. **Paleta e tipografia fechadas na IDV**: o autor escolhe *papéis* (destaque dourado, citação, callout bordô), nunca cor/fonte/tamanho livres. Assim a notícia respeita a casa do leitor (`--house-*`) nos dois clientes automaticamente.
4. **Um só renderer, um só CSS de conteúdo** (`.accio-news-content`), compartilhado por cópia sincronizada com verificação (ver §5.3) — é isso que garante "idêntico", não disciplina manual.

---

## 3. Schema

### 3.1 Banco (migration nova, aditiva e retrocompatível)

```sql
-- supabase/migrations/<timestamp>_accio_news_rich_body.sql
alter table public.accio_news
 add column if not exists body_doc jsonb, -- documento ProseMirror (fonte da verdade)
 add column if not exists body_version int not null default 1, -- 1 = texto puro legado, 2 = doc rico
 add column if not exists cover_alt text; -- alt da capa (image_url)

-- Limites de sanidade no banco (defesa em profundidade; validação fina fica na RPC)
alter table public.accio_news
 add constraint accio_news_body_doc_size
 check (body_doc is null or pg_column_size(body_doc) <= 262144); -- 256 KB
```

- `body` permanece `text not null` (derivado). Notícias antigas: `body_doc = null, body_version = 1` → clientes novos convertem em memória (parágrafos por `\n\n`); backfill opcional depois (§8).
- RPC `upsert_accio_news` ganha parâmetros **com default** (`p_body_doc jsonb default null, p_body_version int default 1, p_cover_alt text default null`) para não quebrar clientes atuais durante a transição. Dentro dela:
 1. Autorização: chamador precisa ser `admin`/`super_admin` em `user_roles` (conferir como a RPC atual já faz isso — **não presumir**, ler a definição real antes).
 2. Validação recursiva do JSON (§6.2): tipos de nó/marca da allowlist, atributos permitidos, URLs `https` e host na allowlist, profundidade e nº de nós limitados. Inválido → `raise exception` com mensagem clara (o admin vê o erro; nada é salvo pela metade).
 3. Derivação de `body` a partir do doc (extração de texto no servidor, ou confiar no `p_body` enviado e conferir não-vazio — preferir derivar no servidor para nunca dessincronizar).
- Leitura pública continua igual; apenas acrescentar `body_doc, body_version, cover_alt` aos selects dos dois clientes. Launcher antigo (select explícito sem as colunas novas) continua funcionando com `body` — **compatibilidade garantida por construção**.

### 3.2 Documento (allowlist fechada — v2)

Nós de bloco:
- `doc` (raiz), `paragraph` (attrs: `align: left|center|right|justify`, padrão `left`)
- `heading` (`level: 2|3` apenas — H1 é o título da notícia, fora do corpo)
- `bulletList`, `orderedList`, `listItem`
- `blockquote`
- `horizontalRule` (divisor ornamental dourado)
- `imageFigure` (custom, §3.3)
- `callout` (custom; attrs: `tone: info|aviso|loja` → filete/ícone por token da IDV; conteúdo = parágrafos)
- `codeBlock` (patch notes técnicas; fonte JetBrains Mono já presente nos dois)

Marcas (inline): `bold`, `italic`, `strike`, `code`, `link` (attrs: `href` validado), `highlight` (sem cor livre: sempre o destaque dourado translúcido da IDV), `underline` (opcional).

**Fora da allowlist de propósito**: cor de texto/fundo livre, tamanho de fonte livre, `fontFamily`, tabelas (fase 2, se houver demanda real de patch notes tabulares), vídeo/iframe/embed (nunca), HTML cru.

### 3.3 Nó de imagem — onde a diagramação acontece

```jsonc
{
 "type": "imageFigure",
 "attrs": {
 "src": "https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/accio-news-media/2026/12/<uuid>.webp",
 "alt": "Salão Principal decorado para o Baile de Inverno", // obrigatório (acessibilidade)
 "caption": "O Salão Principal na abertura da Season 1.", // opcional, legenda editorial
 "layout": "full", // full | wide | center | left | right
 "widthPct": 100 // só p/ center/left/right: 40 | 50 | 60 (enum, não livre)
 }
}
```

- `full`: largura total da coluna de leitura. `wide`: sangra até as bordas do modal (margem negativa controlada pelo CSS compartilhado). `center`: centralizada em `widthPct`. `left`/`right`: flutua e o texto contorna (float + `clear` no próximo heading/divisor) — é o recurso "revista" que texto puro não tinha.
- Como as colunas de leitura têm larguras próximas (website `max-w-2xl` ≈ 672px; leitor do launcher ≈ 920 − 290 − paddings ≈ 590px), a mesma diagramação se mantém; floats colapsam para `full` abaixo de ~520px de largura de coluna (container query no CSS compartilhado), para nunca espremer o texto no launcher.
- `src` **só** pode apontar para o bucket oficial (§6.1) — imagem externa colada por URL é recusada no editor e na RPC (evita hotlink, link quebrado e rastreamento).

Exemplo mínimo de documento:

```jsonc
{ "type": "doc", "content": [
 { "type": "paragraph", "content": [
 { "type": "text", "text": "A Direção anuncia " },
 { "type": "text", "marks": [{ "type": "bold" }], "text": "a abertura da Season 1" },
 { "type": "text", "text": "." } ] },
 { "type": "imageFigure", "attrs": { "src": "https://…/accio-news-media/…webp",
 "alt": "…", "caption": "…", "layout": "right", "widthPct": 50 } },
 { "type": "heading", "attrs": { "level": 2 },
 "content": [{ "type": "text", "text": "O que muda" }] },
 { "type": "bulletList", "content": [ /* listItem > paragraph */ ] }
] }
```

---

## 4. Editor no admin do website

Substituir o `<textarea>` da aba Notícias (`AdminPanelModal.tsx`) por um componente `NewsRichEditor` (Tiptap), mantendo título/categoria/resumo/fixar/publicado como estão e **acrescentando os campos que faltam**: capa (`image_url` com upload + `cover_alt`), `cta_label`, `cta_url`.

Dependências (só no website): `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-text-align`, `@tiptap/extension-highlight`, `@tiptap/extension-underline` — **carregadas com `React.lazy`/dynamic import** apenas quando o painel admin abre, para não pesar o site público. Fixar versões exatas compatíveis com React 19 no `package.json`.

Funcionalidades da toolbar (ícones `lucide-react`, já usado no projeto; visual na IDV: fundo `#0A0808`, filetes `--hair`, ativo em ouro):
- Parágrafo / Título 2 / Título 3, negrito, itálico, sublinhado, tachado, código inline, destaque dourado
- Listas (bullets/numerada), citação, bloco de código, divisor ornamental, callout (3 tons)
- Alinhamento (esquerda/centro/direita/justificado)
- Link (prompt inline com validação `https://`; no launcher abre no navegador externo, no website em nova aba com `rel="noopener noreferrer"`)
- **Imagem**: botão + arrastar-e-soltar + colar (paste) → upload (§6.1) → insere `imageFigure`; selecionar a imagem abre controles de layout (`full/wide/center/left/right`), largura (40/50/60), legenda e alt. Placeholder com progresso durante o upload; erro de upload não perde o texto já escrito.
- Desfazer/refazer, contagem de palavras/caracteres.
- **Pré-visualização espelhada**: alternador "Website / Launcher" que renderiza o doc com o **mesmo renderer e CSS** da leitura, nas larguras reais (672px e ~590px, incluindo a moldura do modal do launcher). É a garantia prática de "o que eu diagramo é o que o jogador vê".
- Rascunho local automático (`localStorage` por `editingNewsId`/novo) para não perder edição se o modal fechar; limpo ao salvar com sucesso.
- Ao abrir notícia legada (`body_version=1`): converter `body` → doc (parágrafos por linha em branco) e avisar "convertida para o editor rico ao salvar".
- Validação antes de salvar: título ≥ 3, resumo ≥ 5 (regras atuais), doc não-vazio, toda imagem com `alt` preenchido, links válidos. Erros apontados no próprio editor, não só no feedback genérico.

O editor usa a classe `.accio-news-content` no conteúdo editável (ProseMirror) — ou seja, **editar já é ver** com a tipografia final (Cinzel nos títulos, EB Garamond no corpo editorial, filetes dourados), respeitando o tema de casa ativo via `--house-*`.

---

## 5. Renderer compartilhado (o coração do espelhamento)

### 5.1 Contrato
```ts
// news-content/NewsContent.tsx — idêntico nos dois repos (ver 5.3)
export function NewsContent({ doc, legacyBody, onOpenLink }: {
 doc: AccioNewsDoc | null;
 legacyBody: string; // fallback v1
 onOpenLink?: (url: string) => void; // launcher: navegador externo; website: nova aba
}): JSX.Element
```
- Renderização recursiva pura nó → elemento React. **Zero `dangerouslySetInnerHTML`**, zero dependência (o launcher não ganha peso nem superfície de ataque).
- Allowlist aplicada de novo na leitura (defesa em profundidade): nó/marca/atributo desconhecido é ignorado; `href`/`src` revalidados (protocolo + host); imagem com `src` fora do bucket oficial não renderiza.
- `doc` nulo/ inválido → fallback para `legacyBody` em parágrafos (nunca tela em branco).
- Imagens com `loading="lazy"`, `decoding="async"`, dimensões reservadas via `aspect-ratio` quando conhecido (evitar salto de layout no modal), `alt` sempre presente.

### 5.2 CSS de conteúdo único
`news-content/news-content.css` com escopo `.accio-news-content`: tipografia, espaçamentos, headings com filete dourado, citação, callout por tom, divisor ornamental, listas, código, links (ouro, sublinhado discreto), `imageFigure` (layouts, legenda em EB Garamond itálica muted, borda `--hair-soft`), floats + colapso responsivo por container query, `clear` após floats. Tudo via tokens existentes (`--house-*`, `--hair`, cores da IDV) — nenhuma cor nova hardcoded fora dos tokens. Importado nos dois `index.css`.

Ajustes de leitura ao adotar: no website, o modal troca `whitespace-pre-line` por `<NewsContent>`; no launcher, idem no leitor direito. Resumo (lead com filete dourado) e capa permanecem como estão nos dois — já são espelhados. Unificar também os rótulos de categoria (website usa "Atualizações/Loja & Cristais", launcher "Atualização/Loja") — divergência pequena, mas é o tipo de coisa que quebra o "idêntico".

### 5.3 Como compartilhar código sem monorepo (hoje são dois `package.json` independentes)
Opção recomendada, menor atrito: pasta-fonte única `shared/news-content/` na raiz do repo (tipos + renderer + CSS + validador + conversão legado) e script `scripts/sync-news-content.mjs` que copia para `website/src/news-content/` e `launcher/src/news-content/`; um check (`--check`, comparando hash) roda antes do build/CI e **falha se alguém editar a cópia em vez da fonte**. Alternativa mais limpa a médio prazo: npm workspaces na raiz com pacote interno `@accio/news-content` (`file:`/workspace) — adotar se o repo migrar para workspaces por outro motivo; não vale a migração só por isso. O mesmo mecanismo pode, depois, unificar `AccioNewsPost`/`NewsCategory` hoje duplicados.

---

## 6. Segurança e upload de imagens

### 6.1 Supabase Storage
- Bucket novo **`accio-news-media`**: leitura pública (as notícias são públicas; URL pública simples funciona igual no website e no Tauri), escrita **só** para `admin`/`super_admin`.
- Policies de Storage usando o mesmo critério da RPC: função auxiliar `public.is_accio_admin()` (security definer, lê `user_roles` pelo `discord_id` do JWT — conferir como o `discord_id` é extraído hoje nas RPCs existentes e reusar exatamente o mesmo caminho).
- Restrições do bucket: `file_size_limit` 5 MB; `allowed_mime_types`: `image/webp, image/png, image/jpeg` (sem SVG — vetor de XSS armazenado; sem GIF animado na v1).
- Caminho do objeto: `AAAA/MM/<uuid>.<ext>` (sem nome original do usuário). `upsert: false`.
- No cliente, antes do upload: redimensionar/recomprimir via canvas para no máximo 1600px no maior lado e WebP qualidade ~0.82 (notícia não precisa de foto de 8 MB; protege o modal do launcher e o egress do Supabase). Manter PNG se houver transparência detectada.
- Órfãos: imagem enviada e depois removida do doc vira órfã no bucket. Aceitável na v1 (custo baixo); registrar rotina futura de limpeza (comparar objetos × `src`s referenciados) — **nunca** apagar automaticamente sem essa conferência.
- Excluir notícia não apaga imagens na v1 (evita quebrar outra notícia que reuse a mesma imagem).

### 6.2 Sanitização em três camadas
1. **Editor** (UX): só produz nós/marcas da allowlist; links/imagens validados ao inserir.
2. **RPC no servidor** (autoridade): validação recursiva do `body_doc` em PL/pgSQL — allowlist de `type`, atributos por tipo, enums (`level`, `align`, `layout`, `widthPct`, `tone`), `href`/`src` com `https` e host permitido (links: qualquer host https; imagens: só o host do Storage do projeto + prefixo do bucket), limites (≤ 500 nós, profundidade ≤ 8, texto total ≤ 50 mil caracteres, ≤ 30 imagens). Se PL/pgSQL recursivo ficar pesado de manter, alternativa: Edge Function `validate-news-doc` chamada pela RPC via `pg_net` — preferir PL/pgSQL puro pela simplicidade operacional, com testes SQL.
3. **Renderer** (defesa em profundidade): reaplica a allowlist; mesmo um doc adulterado direto no banco não vira XSS nem quebra o layout.

Links: `javascript:`, `data:`, `file:` etc. recusados nas três camadas. No launcher, link clicado vai para `onOpenPortal` (navegador externo via plugin opener já presente) — nunca navegação dentro do webview do Tauri. Recomendar ainda definir uma CSP mínima no `tauri.conf.json` (hoje `null`) restringindo `img-src` ao host do Supabase + assets locais, em etapa separada e testada (risco de quebrar outras telas se feita junto).

### 6.3 Autorização
Escrita continua só via RPC (nenhum `insert/update` direto do cliente em `accio_news`); upload só com cargo admin; leitura pública só de `is_published=true` (conferir RLS atual ao fotografar o schema). O `anon key` já exposto no cliente é o desenho normal do Supabase — a proteção real é RLS + RPC, e é por isso que a validação mora no servidor.

---

## 7. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Schema/RPC reais não versionados (`supabase/` vazio) | Migration escrita às cegas quebra produção | **Passo zero**: dump do schema atual (`accio_news`, RPCs, RLS, policies de Storage) para `supabase/migrations/0000_baseline.sql` antes de qualquer alteração |
| Launcher antigo em campo | Jogador sem atualizar vê notícia quebrada | `body` derivado sempre preenchido; select antigo ignora colunas novas; rollout do banco antes dos clientes |
| Divergência website × launcher com o tempo | "Idêntico" apodrece | Fonte única `shared/news-content/` + sync com `--check` no build; pré-visualização nas duas larguras no editor |
| XSS via doc adulterado / link / imagem | Compromete site e webview do launcher | Allowlist em 3 camadas; sem HTML; sem SVG; URLs validadas; CSP do Tauri como etapa seguinte |
| Peso do Tiptap no site público | LCP pior para jogador | Dynamic import só no painel admin; renderer de leitura sem dependências |
| Imagens pesadas / egress | Modal lento, custo Supabase | Recompressão cliente (≤1600px WebP), limite 5 MB no bucket, `loading=lazy` |
| Floats (`left/right`) em coluna estreita | Texto espremido no launcher | Container query colapsa para `full` < ~520px; pré-visualização launcher no editor |
| Realtime com `body_doc` grande | Payloads maiores a cada edição | Padrão atual já é "evento → refetch"; manter; limite de 256 KB no doc |
| Edição simultânea por dois admins | Sobrescrita silenciosa | V1: último salva vence (registrar); futuro: `updated_at` otimista na RPC |
| Fontes sans divergentes (Source Sans 3 × Plus Jakarta) | Microdiferença tipográfica | Corpo editorial em EB Garamond (presente nos dois); alinhar a sans na unificação da IDV |
| Órfãos no Storage | Custo/lixo acumulado | Rotina manual/futura de conferência; nunca delete automático cego |

---

## 8. Plano de implantação (ordem importa)

1. **Baseline**: fotografar schema/RPCs/RLS atuais para `supabase/migrations/`; confirmar como a RPC autoriza admin e como extrai o `discord_id`.
2. **Banco**: migration aditiva (`body_doc`, `body_version`, `cover_alt`, constraint de tamanho), bucket `accio-news-media` + policies, RPC `upsert_accio_news` v2 (parâmetros com default + validação + derivação de `body`). Testes SQL de validação (doc válido, nó proibido, `javascript:`, imagem externa, doc gigante).
3. **Compartilhado**: `shared/news-content/` (tipos, allowlist, validador TS espelhando o SQL, conversão legado→doc, extração doc→texto, `NewsContent.tsx`, `news-content.css`) + script de sync/check.
4. **Leitura**: website (`NewsSection`) e launcher (`NewsCrystalsModal`) passam a usar `NewsContent` com fallback legado; selects ganham as colunas novas; rótulos de categoria unificados.
5. **Editor**: `NewsRichEditor` no admin (lazy), upload com recompressão, capa/CTA expostos, pré-visualização Website/Launcher, rascunho local.
6. **Backfill opcional**: converter notícias antigas para `body_version=2` (script ou ao editar cada uma); sem pressa — o fallback cobre.
7. **Verificação**: mesma notícia de teste diagramada (todos os nós/layouts) conferida lado a lado website × launcher, nos 4 temas de casa; launcher antigo (build anterior) ainda lê a notícia pelo `body`.

Critérios de aceite: (a) notícia com imagem à direita + legenda + callout + lista aparece com a mesma diagramação nos dois; (b) doc adulterado via API é recusado pela RPC; (c) imagem externa/`javascript:` recusados; (d) notícia legada continua legível nos dois; (e) build do site público sem Tiptap no bundle inicial.

---

## 9. Prompt completo para o Antigravity

Copiar e colar como tarefa (ajustar apenas se o baseline revelar algo diferente do §1):

```text
TAREFA — Notícias ACCIO: editor rico com diagramação texto+imagem espelhada website ⇄ launcher

CONTEXTO
Repo com website/ (React 19 + Vite 6 + Tailwind 4), launcher/ (Tauri 2, mesma stack web)
e supabase/ (hoje só .gitkeep — schema NÃO versionado). Notícias vivem na tabela
public.accio_news; leitura pública de is_published=true ordenada por is_pinned desc,
published_at desc, com Realtime (evento -> refetch) nos dois clientes. Escrita só via
RPC upsert_accio_news / delete_accio_news a partir da aba Notícias de
website/src/components/AdminPanelModal.tsx, onde hoje o corpo é um <textarea> de texto
puro. A leitura (website/src/components/NewsSection.tsx e
launcher/src/components/NewsCrystalsModal.tsx) renderiza body com whitespace-pre-line.
image_url/cta_label/cta_url existem no tipo e na leitura, mas o formulário admin não
os expõe. Nova IDV já compartilhada nos dois index.css: base #0A0808, superfície
#141010, elevada #1D1515, tinta #F3EDE2, muted #C2B6AA, ouro #D89B35, ouro vivo
#F5D276, bordô #2B080A, tokens --hair/--hair-soft e --house-* por casa
(data-house-theme). Fontes locais: Cinzel, EB Garamond, JetBrains Mono.
Auth: Discord via Supabase; cargos em user_roles (user|student|mod|admin|super_admin).

OBJETIVO
Admin diagrama a notícia uma vez no website (texto formatado + imagens intercaladas)
e o jogador vê a MESMA diagramação no modal do launcher. Formato: documento
Tiptap/ProseMirror JSON validado por allowlist. NUNCA HTML livre, NUNCA
dangerouslySetInnerHTML. O launcher NÃO recebe o Tiptap — só um renderer React puro.

PASSO ZERO — BASELINE (obrigatório, antes de qualquer alteração)
1. Fotografe o estado real do Supabase: definição de accio_news, das RPCs
 upsert_accio_news/delete_accio_news, RLS/policies da tabela e de Storage.
 Grave como supabase/migrations/0000_baseline.sql (somente leitura do banco;
 se não tiver acesso, PARE e me peça o dump — não presuma a definição).
2. Confirme e registre: como a RPC autoriza admin/super_admin e como extrai o
 discord_id do JWT. Reuse exatamente esse mecanismo em tudo que criar.

BANCO — migration aditiva e retrocompatível
supabase/migrations/<timestamp>_accio_news_rich_body.sql:
- alter table accio_news add column body_doc jsonb,
 add column body_version int not null default 1, add column cover_alt text;
- constraint: body_doc nulo ou pg_column_size <= 262144.
- body (texto puro) continua existindo e SEMPRE preenchido: é o derivado do doc
 (extração de texto) para launchers antigos, busca e fallback.
- upsert_accio_news ganha p_body_doc jsonb default null,
 p_body_version int default 1, p_cover_alt text default null (defaults para não
 quebrar clientes atuais). Dentro da RPC, nesta ordem: (a) autorização admin;
 (b) validação recursiva do doc (allowlist abaixo) com raise exception clara;
 (c) derivação de body a partir do doc no servidor; (d) upsert.
- Bucket de Storage accio-news-media: leitura pública; escrita só admin/super_admin
 via função public.is_accio_admin() (security definer, mesmo critério da RPC);
 file_size_limit 5MB; allowed_mime_types image/webp, image/png, image/jpeg
 (SEM svg, SEM gif).
- Testes SQL da validação: doc válido passa; nó fora da allowlist falha;
 href javascript: falha; imagem fora do bucket falha; doc > limites falha.

ALLOWLIST DO DOCUMENTO (v2 — fechada; qualquer coisa fora é recusada na RPC e
ignorada no renderer)
Blocos: doc, paragraph (align: left|center|right|justify), heading (level 2|3),
bulletList, orderedList, listItem, blockquote, horizontalRule, codeBlock,
callout (tone: info|aviso|loja; conteúdo: parágrafos),
imageFigure (attrs: src, alt obrigatório, caption opcional,
layout: full|wide|center|left|right, widthPct: 40|50|60 só p/ center/left/right).
Marcas: bold, italic, strike, code, underline, highlight (SEM cor livre — sempre
o destaque dourado da IDV), link (href https validado).
PROIBIDO: cor/fonte/tamanho livres, tabela, vídeo/iframe/embed, HTML cru.
Limites: <=500 nós, profundidade <=8, texto total <=50000 chars, <=30 imagens.
src de imagem: somente https no host do Storage deste projeto com prefixo do
bucket accio-news-media. href: somente https (qualquer host).

CÓDIGO COMPARTILHADO — fonte única do espelhamento
Crie shared/news-content/ na raiz: tipos (AccioNewsDoc etc.), constantes da
allowlist, validador TS espelhando o SQL, conversão legado->doc (parágrafos por
linha em branco), extração doc->texto puro, NewsContent.tsx (renderer recursivo
puro, zero dependências, reaplica a allowlist, fallback para body legado em
parágrafos, imagens loading=lazy + alt sempre, links via callback onOpenLink) e
news-content.css (escopo .accio-news-content; tipografia Cinzel/EB Garamond;
filetes --hair; cores SÓ via tokens --house-*/IDV existentes; layouts de
imageFigure incl. float left/right com clear em heading/divisor e colapso para
full via container query abaixo de ~520px de coluna; legenda EB Garamond itálica
muted; callout por tone; divisor ornamental dourado).
scripts/sync-news-content.mjs copia shared/news-content/ para
website/src/news-content/ e launcher/src/news-content/; modo --check compara
hashes e falha se uma cópia divergir da fonte. Rode o sync e deixe as cópias
commitadas. NUNCA edite as cópias à mão.

LEITURA
- website NewsSection e launcher NewsCrystalsModal: trocar o bloco
 whitespace-pre-line por <NewsContent doc legacyBody onOpenLink>; capa e resumo
 (lead com filete dourado) permanecem. Selects ganham body_doc, body_version,
 cover_alt. Unificar rótulos de categoria entre os dois clientes.
- Links: website abre em nova aba rel="noopener noreferrer"; launcher usa o
 onOpenPortal existente (navegador externo) — nunca navegar dentro do webview.

EDITOR — website, aba Notícias do AdminPanelModal
- Substituir o textarea por NewsRichEditor (Tiptap: @tiptap/react,
 @tiptap/starter-kit, extension-link, extension-text-align, extension-highlight,
 extension-underline; versões fixas compatíveis com React 19), carregado com
 dynamic import/React.lazy só ao abrir o painel admin — o bundle público do site
 NÃO pode conter o Tiptap.
- Nós customizados imageFigure e callout conforme a allowlist; o conteúdo
 editável usa a classe .accio-news-content (editar = ver com a tipografia final,
 respeitando o tema de casa ativo).
- Toolbar na IDV (fundo #0A0808, filetes --hair, ativo em ouro, ícones
 lucide-react): parágrafo/H2/H3, bold, italic, underline, strike, code,
 highlight, listas, blockquote, codeBlock, divisor, callout (3 tons),
 alinhamento, link (validação https inline), imagem, desfazer/refazer,
 contagem de palavras.
- Imagem: botão + drag-and-drop + paste -> recomprimir no cliente via canvas
 (máx. 1600px no maior lado, WebP ~0.82; PNG se houver transparência) -> upload
 para accio-news-media em AAAA/MM/<uuid>.<ext> (upsert:false) -> inserir
 imageFigure. Placeholder com progresso; falha de upload não perde o texto.
 Imagem selecionada: controles de layout, widthPct, legenda e alt.
- Expor no formulário os campos que faltam: capa (upload -> image_url +
 cover_alt), cta_label, cta_url.
- Pré-visualização alternável Website (672px) / Launcher (~590px, moldura do
 modal) usando o MESMO NewsContent + CSS da leitura.
- Rascunho local automático (localStorage por id/novo), limpo ao salvar.
- Notícia legada (body_version=1) abre convertida para doc, com aviso de que será
 salva no formato rico. Validação antes de salvar: título>=3, resumo>=5, doc
 não-vazio, alt em toda imagem, links válidos — erros apontados no editor.

REGRAS INEGOCIÁVEIS
- Nada de HTML do autor no DOM; nada de dangerouslySetInnerHTML; nada de cor/
 fonte/tamanho livres; nada de imagem externa por URL; nada de SVG.
- Escrita em accio_news só via RPC; upload só admin; leitura pública só
 is_published=true. Não enfraquecer RLS existente.
- Compatibilidade: launcher antigo (select sem as colunas novas) continua lendo
 pelo body derivado. Banco sobe antes dos clientes.
- Não mexer em Cristais, candidaturas, cargos nem no restante do admin além da
 aba Notícias. Não definir CSP do Tauri nesta tarefa (etapa separada).
- Seguir os padrões do código existente (componentes funcionais, Tailwind 4,
 tokens CSS, lucide-react, soundManager/soundFx nos cliques onde já é padrão).

ENTREGA E VERIFICAÇÃO
Trabalhe em etapas pequenas e mostre diff por etapa: (1) baseline, (2) migration
+ bucket + RPC + testes SQL, (3) shared/news-content + sync, (4) leitura nos
dois clientes, (5) editor. Ao final, demonstre: notícia de teste com todos os
nós/layouts idêntica no website e no launcher nos 4 temas de casa; RPC recusando
doc adulterado, javascript: e imagem externa; notícia legada legível nos dois;
build do website sem Tiptap no bundle inicial; tsc/build limpos nos dois apps.
Não faça deploy nem aplique migration em produção sem minha aprovação explícita
de cada etapa.
```

---

*Documento de proposta — nenhum código foi alterado. Próxima decisão do Paulo: aprovar a allowlist (§3.2) e o layout de imagens (§3.3), e autorizar o passo zero (baseline do Supabase) no Antigravity.*
