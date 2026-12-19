# ⚡ ACCIO Roleplay — Portal Oficial de Pré-Registro & Whitelist

![ACCIO Roleplay Banner](public/assets/logohigh_4x.jpg)

> **Portal oficial de convocação, criação de personagem e admissão ministerial do servidor ACCIO Roleplay (Hogwarts Legacy / [Arcane MP](https://arcane.mp/)).**  
> **Produção (Vercel):** [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) — modal **Validação** abre apenas por ação explícita do usuário (sem pop-up automático ao carregar) e testes de editor (`tests/newsEditorSchema.test.ts`) consomem a cópia local `src/news-content/*.ts` para build standalone.

---

## 📖 Visão Geral

Esta aplicação web em **React 19 + Vite 6 + TypeScript** gerencia o pré-cadastro oficial de pioneiros, a criação de ficha no padrão de *Hogwarts Legacy*, a geração de pergaminhos de matrícula em PDF e a moderação ministerial em tempo real via **Supabase (`ACCIO_Rp`)** e **Discord**.

---

## ✨ Funcionalidades Implementadas

- 📜 **Carta de Hogwarts 3D (`HogwartsLetterModal.tsx`):**
  - Apresentação tridimensional na primeira visita do usuário com lacre de cera carmesim e partículas douradas (`canvas-confetti`).
  - Persistência de visualização em `localStorage` (`accio_letter_opened_v2`) e acesso rápido pela Navbar.

- 🏰 **Estandartes 3D & Motor Dinâmico de Temas (`CastleBanners3D.tsx` + `index.css`):**
  - Estandartes das Quatro Casas (Grifinória, Sonserina, Corvinal e Lufa-Lufa) renderizados em **Three.js** com simulação de tecido ao vento e iluminação de tochas.
  - Alternância dinâmica de tema global via atributo `data-house-theme` no documento, adaptando cores, gradientes, partículas (`ParticleCanvas`) e modais.

- 🔑 **Autenticação Discord OAuth2 & RBAC (`supabase.ts`):**
  - Login via Discord através do Supabase Auth (e opção de vinculação na ficha quando necessário).
  - Controle de cargos (`user`, `student`, `mod`, `admin`, `super_admin`) na tabela `user_roles`.

- ✍️ **Criação de Personagem & Oficina Ollivanders (`WhitelistFormModal.tsx`):**
  - Fluxo em 4 etapas com seletor de dormitório (`Bruxo / Wizard` vs `Bruxa / Witch`), linhagem mágica e escolha da Casa.
  - **11 Famílias Canônicas de Cabos de Varinha** em PNG transparente (`public/wands/cutouts/`) com alternador entre **`3D Macro`** e **`Guia de Campo`** (sketch em pergaminho).
  - Seletores de madeira, comprimento, flexibilidade e núcleos com descrição canônica de Garrick Ollivanders.
  - Validador de crônica com exigência mínima de **3.000 palavras** (`MIN_WORDS_BACKSTORY = 3000`) e auto-save em `localStorage`.

- 📄 **Gerador de Pergaminho em PDF (`pdfGenerator.ts`):**
  - Gera documento A4 estilizado como pergaminho envelhecido com `html2canvas` e `jsPDF`.
  - Faz download automático para o jogador e envia para o bucket público `character_sheets` no Supabase Storage.

- 🎫 **Bilhete de Embarque, Código In-Game & Validação (`TicketModal.tsx`, `GameSyncCodeCard.tsx`, `ValidationModal.tsx`, `EnchantedSubmissionModal.tsx`):**
  - Bilhete sequencial único (`#ACCIO-0001`, `#ACCIO-0002`, ...) formatado por `ticketFormat.ts` e exibição fiel da Casa resolvida após o Chapéu Seletor (`houseResolution.ts` + Realtime).
  - Emissão autenticada de código único temporário de 8 caracteres (`ACCIO-XXXXXXXX`, validade de 30 min via RPC `issue_server_link_code`) para vincular e pré-preencher o personagem no servidor **Arcane MP**.

- 🛡️ **Painel Ministerial, Realtime & Webhooks Temáticos (`AdminPanelModal.tsx`, `NewsAdminPanel.tsx`, `AppleTimerModal.tsx`, `src/config/webhooks.json`):**
  - Revisão de candidaturas em tempo real (`supabase_realtime`) com filtros por Casa/status, notas do revisor, download de PDF, gestão de cargos RBAC e aba **Notícias** restrita a `admin`/`super_admin` (`mod` não acessa).
  - Editor rico Tiptap lazy-loaded (`React.lazy(() => import('./NewsAdminPanel'))` + `NewsRichEditor.tsx` + `newsEditorSchema.ts`) isolado do bundle público inicial, produzindo documento JSON (`body_doc`, `body_version = 2`) espelhado por allowlist fechada (sem HTML cru), upload comprimido para `accio-news-media` (`newsMediaUpload.ts`), capa + `cover_alt`, CTA HTTPS, preview alternável Website/Launcher nos 4 temas de casa, rascunho local automático e banner de conversão para notícias legadas (`v1 → v2`).
  - Ocultação automática de personagens deletados (`deleted_at`) no front-end e modais (`App.tsx`, `ValidationModal.tsx`, `AdminPanelModal.tsx`, `supabase.ts`), além da Nova Identidade Visual ACCIO (`#0A0808` Obsidian, `#141010`, `#2B080A` Carmesim, `#D89B35` / `#F5D276` Ouro Real, fontes `Cinzel`, `Plus Jakarta Sans`, `EB Garamond` e `JetBrains Mono`) com responsividade completa iOS/Android e favicons multi-dispositivo.
  - Modal de cronômetro estilo iOS sincronizado via `supabase_realtime` com a chave `countdown_timer` em `accio_settings` (prazo padrão de 61 dias / `2027-01-21T23:59:59.000Z`).
  - Webhooks automáticos no Discord via `discordWebhook.ts` e configuração centralizada em [`src/config/webhooks.json`](src/config/webhooks.json) (Pendente / Reprovado -> Ministério da Magia; Aprovado -> Expresso de Hogwarts) com deduplicação atômica no Supabase (`claim_application_webhook_dispatch`).

- ✨ **Sistema `AccioIcon` & Navbar Reorganizada (`AccioIcon.tsx`, `AccioIcon.README.md`, `Navbar.tsx`):** `18` ícones SVG animados inline (`24×24`, `stroke 1.5`, `currentColor`, `prefers-reduced-motion`), navegação sem duplicação de `Validação`, `Painel ADM` em linha única, estado ativo dinâmico por scroll, tooltips obsidian/ouro em `1024px`, menu hambúrguer animado em mobile e `MusicPlayerWidget` contido em `360px` com play/pause direto.

- 📰 **O Profeta Diário & Carteira Global de Cristais (`NewsSection.tsx`, `CrystalsModal.tsx`, `src/lib/crystalsCatalog.ts`):**
  - Central de Notícias sincronizada em tempo real com `public.accio_news` (categorias unificadas, destaque fixado, leitor modal em `createPortal` com `<NewsContent>` sincronizado de `shared/news-content/`, suporte a `body_doc` v2 + fallback legado `v1` e gestão exclusiva de `admin`/`super_admin`).
  - Cofre de Cristais vinculado globalmente à conta Discord (`crystal_wallets` + `crystal_ledger`), com bloqueio explícito de conversão para Galeões; pacotes comerciais, preços em BRL e gateway de pagamento isolados em `crystalsCatalog.ts` (aguardando definição).

- 🎵 **Trilha Sonora & Efeitos Sonoros (`audio.ts`, `MusicPlayerWidget.tsx`):**
  - Efeitos sonoros procedurais gerados via **Web Audio API** (`soundManager`).
  - Player flutuante com 6 faixas MP3 em `public/audio/`, controle de volume, shuffle e crossfade contextual.

---

## 🛠️ Stack Tecnológica

- **Frontend:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) (~5.7.2) + [Tiptap v3](https://tiptap.dev/) (lazy-loaded apenas no `NewsAdminPanel`)
- **Build Tool:** [Vite 6](https://vite.dev/)
- **Estilização:** [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`, `clsx`, `tailwind-merge`)
- **3D & Gráficos:** [Three.js](https://threejs.org/), Canvas 2D, [canvas-confetti](https://www.npmjs.com/package/canvas-confetti)
- **PDF:** [jsPDF](https://www.npmjs.com/package/jspdf) + [html2canvas](https://html2canvas.hertzen.com/)
- **Ícones:** [Lucide React](https://lucide.dev/)
- **Backend / BaaS:** [Supabase](https://supabase.com/) (PostgreSQL, Auth Discord, Storage `character_sheets`, Realtime WebSockets)

---

## 🚀 Como Executar Localmente

### 1. Instalar Dependências
```bash
cd website
npm install
```

### 2. Configurar Variáveis de Ambiente
Crie um arquivo `.env` na pasta `website/` baseado em [`.env.example`](.env.example):
```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anonima-publicavel

# Opcionais (sobrescrevem src/config/webhooks.json quando preenchidos)
VITE_DISCORD_WEBHOOK_APPROVED=
VITE_DISCORD_WEBHOOK_REJECTED=
VITE_DISCORD_WEBHOOK_PENDING=
```

### 3. Iniciar Servidor de Desenvolvimento
```bash
npm run dev
```
O servidor Vite inicia na porta `3000` (`http://localhost:3000`, configurado em `vite.config.ts`).

### 4. Compilar para Produção
```bash
npm run build
```

---

## 🗄️ Estrutura do Banco de Dados (Supabase)

O schema oficial está documentado em [`../scripts/migration_accio_rp.sql`](../scripts/migration_accio_rp.sql) e [`../.agent/context/database_schema.md`](../.agent/context/database_schema.md):

- **`character_applications`**: Armazena as fichas de personagens, dados da varinha, crônica (>= 3.000 palavras), status (`pending`, `approved`, `rejected`, `revision_requested`, `deleted`), notas de revisão, exclusão sincronizada e `pdf_url`.
- **`accio_settings`**: Configurações globais sincronizadas em Realtime (`countdown_timer` e `launcher_manifest`).
- **`user_roles`**: Controle de permissões RBAC por `discord_id` (`user`, `student`, `mod`, `admin`, `super_admin`).
- **`accio_news`, `crystal_wallets` & `crystal_ledger`**: Publicações oficiais da Central de Notícias, saldo global de Cristais por conta Discord e livro-razão idempotente (com RLS e RPCs dedicadas).
- **`server_join_tickets` & `server_link_codes`**: Ponte anti-spoofing Site/Launcher ↔ ArcaneMP (`ACCIO-XXXXXXXX` e tickets Click-n-Play).
- **Storage Buckets `character_sheets`, `launcher-updates` & `accio-news-media`:** Armazenamento público dos PDFs de matrícula (limite de 10 MB), artefatos assinados do auto-update do Launcher (`latest.json`, `.exe`, `.sig`) e mídia das notícias (`image/webp`, `image/png`, `image/jpeg`, limite de 5 MB, upload restrito a `admin`/`super_admin`).

---

## ⚖️ Licença & Isenção de Responsabilidade

ACCIO Roleplay é um projeto comunitário sem fins lucrativos desenvolvido para o framework **Arcane MP**.  
*Hogwarts Legacy* e o *Wizarding World* são marcas registradas da Warner Bros. Entertainment Inc. e Avalanche Software. Este projeto não possui afiliação oficial com as detentoras da propriedade intelectual.
