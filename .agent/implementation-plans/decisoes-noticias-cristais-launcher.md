# Decisões — Notícias, Cristais e Modal do Launcher

> **Para quem é este arquivo:** agentes do Google Antigravity (Gemini) no repositório `VICCS_ACCIO`.
> **Origem:** decisões aprovadas pelo Paulo no dashboard do projeto (17/12/2026).
> **Arquivos companheiros:** `plano-unificacao-identidade-visual.md` e `atualizacao-contexto-agent.md`, nesta mesma pasta.
> **Framework:** consultar sempre a documentação oficial do ArcaneMP (https://docs.arcane.mp) — é a fonte principal de informação do projeto.

---

## 1. Currency premium: Cristais (aprovado)

- Nome oficial resumido: **Cristais**. Nome completo de origem: Cristais de Pedra da Lua (a Pedra da Lua / Moonstone é recurso canônico de Hogwarts Legacy, usado na conjuração e na Sala Precisa).
- Em toda a interface (website, launcher e UI in-game) exibir apenas **“Cristais”** — ex.: saldo `◆ 1.250 Cristais`. O nome completo pode aparecer uma única vez em texto explicativo da loja.
- Cristais são a currency **comprável no website**, distinta dos **Galeões** (com Sicles e Nuques), que continuam sendo a moeda gratuita ganha jogando.
- Saldo é **da conta**, não do personagem: todos os personagens do jogador enxergam o mesmo saldo.
- Cristais são gastos em **cosméticos, conveniências e itens da loja premium** (decisão do Paulo).
- Cristais **nunca** convertem em Galeões — decisão fechada do Paulo, para proteger a economia do jogo. Não implementar essa conversão.
- Em aberto (decisão do Paulo): pacotes e preços no website, e o meio de pagamento. Não inventar valores nem meio de pagamento até o Paulo definir.

## 2. Notícias no website e modal no launcher

- O website ganha uma **aba de Notícias**. A equipe publica a notícia uma vez; é a fonte única.
- O launcher ganha um **modal de notícias sincronizado**: hero de notícia, cards de notícias/notas de atualização, coluna social e o saldo de Cristais do jogador.
- Wireframe inspirado no launcher da Riot e no Azoth Launcher (hero grande + cards embaixo + coluna social), **sem quebrar a IDV Accio**: bordô/obsidiana, ouro saturado, Cinzel + Plus Jakarta Sans, moldura dupla com cantoneiras e botões hexagonais chanfrados. Nada de cantos arredondados ou paleta das referências.
- **Temas por casa se mantêm e se estendem ao modal**: acentos (borda/brilho do modal, aba ativa, chip da casa, botão principal, destaques) tingem conforme a casa do personagem selecionado. Personagem sem casa usa o ouro padrão.

## 3. Sincronização (website · Supabase · launcher · servidor)

- **Supabase é a fonte única**: tabelas de notícias, carteira (saldo de Cristais por conta) e ledger (cada crédito/débito registrado). Regras de acesso impedem o cliente de alterar o próprio saldo.
- **Compra:** pagamento aprovado no website dispara a confirmação (webhook) e o crédito entra no ledger uma única vez, mesmo se a confirmação repetir (proteção contra crédito duplicado).
- **Launcher:** lê notícias e saldo ao abrir e atualiza sozinho quando algo muda (realtime ou consulta periódica). Botão de compra leva à loja do website. O launcher apenas exibe — nunca decide saldo.
- **Servidor (ArcaneMP):** ao gastar Cristais no jogo, o servidor valida e debita no mesmo ledger. Galeões seguem no banco do servidor, separados da currency premium.
- Notícia publicada no website aparece no modal sem atualizar o launcher — é conteúdo, não versão nova.

## 4. Criação de personagem

- A tela de criação de personagem (4 etapas: Aparência, Detalhes, Vestes e História, com estúdio de câmera) entra no escopo da unificação visual — ver preview antes/depois no dashboard e as fases do plano de unificação.

## 5. Regra de contenção de UI (vale para tudo)

- Muito cuidado com quebras no front-end: modais não podem quebrar, dar overlap nem vazar textos para fora dos seus modais/elementos.
- Garantir contenção: overflow controlado com scroll interno onde necessário, quebra de palavras longas, tamanhos máximos e teste em larguras estreitas sem vazamento.
- No CEF, respeitar as restrições da doc oficial do ArcaneMP (sem GPU/WebGL, foco captura input, ESC fecha painel liberando o input, arquivos em `files` no manifesto).
