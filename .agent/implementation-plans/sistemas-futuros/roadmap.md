# Roadmap — Sistemas Futuros do Accio (referência: vídeo Chronix)

> Origem: análise frame a frame do vídeo de referência do servidor Chronix
> (472s, 118 frames), cruzada com o repositório `VICCS_ACCIO` (commit
> `57288e2`), com os guias de assets do projeto
> (`.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`,
> `guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`,
> `.agent/skills/hl-native-assets-extraction.md`) e com a documentação
> oficial do ArcaneMP (https://docs.arcane.mp).
> Objetivo: experiência completa de roleplay em Hogwarts, com cada sistema
> conversando com o ecossistema existente (viccs-core/UI e demais viccs-*),
> na Nova IDV ACCIO (bordô/obsidiana, ouro saturado, Cinzel + Plus Jakarta
> Sans, EB Garamond só no pergaminho diegético, sem emoji — apenas ícones,
> contenção sem overlap nem vazamento, temas por casa preservados).
> Cada sistema tem arquivo próprio nesta pasta, com funcionalidade
> observada, estado atual, implementação, assets, riscos, aceite e prompt
> pronto para o Antigravity. Este roadmap define ordem e dependências.

## Leitura honesta do estado atual

O Accio não parte do zero: inventário em grade espacial, mapa/radar,
HUD com necessidades e voz em alcances, grimório com catálogo de
feitiços, Livro do Jogador no Esc e economia em Galeões já existem e, em
alguns pontos, estão à frente do vídeo. O que falta é sobretudo a camada
escolar e social do roleplay: aulas e progressão, correio entre
jogadores, chat com canais, ofícios, talentos, temporada e a loja de
Cristais. Por isso a ordem abaixo prioriza fundações que destravam
vários sistemas de uma vez.

## Ordem de implementação (prioridades)

### Onda 1 — Fundações de navegação e comunicação
1. **menu-pausa-hub.md** — evoluir o Livro do Jogador (Esc) para hub com
   perfil, vitais/voz sempre visíveis, grade de atalhos com badges e
   motivo de bloqueio. É a porta de entrada de todos os sistemas novos;
   sem ele, cada sistema nasce escondido.
2. **configuracoes-chat-voz.md** — settings persistentes por jogador e
   `viccs-chat` com canais IC/OOC local/global e comandos de cena. Maior
   gap social hoje; roleplay sem chat estruturado não se sustenta.
3. **hud-necessidades-voz.md** — fechamento do HUD: relógio/data de RP,
   estado de transmissão inequívoco, contenção em densidades.

### Onda 2 — Vida escolar (coração do RP em Hogwarts)
4. **livro-do-aluno.md** — registro, aulas marcadas/abertas, livro de
   estudos e caderno de reposições como capítulos do Livro existente,
   com `viccs-classes` como domínio acadêmico.
5. **pontos-casa-progressao.md** — pontos nominais com autor e motivo,
   Taça das Casas por ano letivo, progressão por lições e notas.
6. **calendario-escolar.md** — calendário canônico (2000/2001) sempre
   rotulado ao lado da hora real, avisos e professores.
7. **arvore-feiticos-aprendizado.md** — catálogo completo navegável,
   detalhe de feitiço, aprendizado guiado validado pelo servidor e
   atalhos por jogador. Depende do Livro do Aluno para a origem escolar.

### Onda 3 — Economia, coleção e mundo
8. **correio-corujas.md** — `viccs-mail`: cartas entre jogadores com
   tempo de voo, leitura em pergaminho e cartas de sistema. Destrava
   recompensas de temporada e comunicação diegética.
9. **resgate-cristais-loja.md** — `viccs-crystals` com ledger por conta,
   catálogo de vassouras/montarias/cosméticos e coleção intransferível.
   Cristais nunca convertem em Galeões; pacotes/preços/pagamento seguem
   em aberto até decisão do Paulo — estrutura pronta, valores não.
10. **oficios-profissoes.md** — seis trilhas de ofício com XP só do
    servidor, reaproveitando nodes de coleta, inventário e lojas.
11. **talentos.md** — árvore de talentos com carteira no servidor
    (cliente nunca se concede talento), nós ligados a vassoura e feitiços.
12. **temporada-passe.md** — cartela de selos e advento da estação,
    carimbos apenas server-side; depende de correio e Cristais para
    recompensas. Sem passe pago, sem venda de selo.

### Onda 4 — Polimento e sistemas de cena
13. **inventario-itens.md** — evolução do inventário existente: roda de
    espaços rápidos, prévia de necessidades, auditoria de ícones nativos.
14. **mapa-mundo.md** — camada diegética de pergaminho sobre o atlas
    atual, descoberta por personagem e waypoint no radar/bússola.
15. **campeonato-casas.md** — registro do campeonato (partidas, súmulas,
    tabela derivada), disputa em cena arbitrada até haver jogabilidade.
16. **identidade-personagem.md** — carteira de identidade em RP, troca
    segura de personagem, álbum de figurinhas, sala precisa, catálogo
    de animações com roda rápida e duelos regrados (nesta ordem interna).

## Dependências que mandam na ordem

- Hub (1) antes de qualquer tela nova: destino registrado uma vez,
  badge e bloqueio padronizados.
- Livro do Aluno (4) antes de feitiços aprendidos em aula (7) e de
  pontos/progressão (5), que leem lições e presença.
- Correio (8) e Cristais (9) antes de temporada (12), cujas
  recompensas chegam por carta e em Cristais.
- Talentos (11) depois de feitiços (7) e ofícios (10), porque nós
  modificam loadouts e tiers já existentes.
- Campeonato (15) pode entrar a qualquer momento como registro, mas a
  tabela só faz sentido com casas/pontos (5) estabilizados.

## Regras transversais (valem para todos os arquivos)

- **Server-authoritative sempre:** cliente solicita, servidor valida;
  eventos `viccs:{resource}:{ação}`, contratos existentes intocados,
  campo novo só aditivo com fallback.
- **Migrations incrementais** via `MySQL.migrate`; nunca alterar
  migration já aplicada.
- **Assets nativos de Hogwarts Legacy** conforme o guia do repo: FModel
  com `.usmap` sobre os `.pak` do cliente; ícones/texturas exportados em
  PNG para `viccs-ui/ui/assets/...` declarados em `files` no manifest e
  carregados via `fw://resources/...`; 3D/VFX/áudio/animação por path
  `/Game/...` sem download. Catálogo centralizado em `server/data/*.json`,
  nunca path hardcoded na lógica.
- **CEF sem GPU:** sem `backdrop-filter`, fontes empacotadas localmente,
  foco/input conforme a doc oficial, `AvatarPreview` com
  `backdrop.match: true` quando houver preview.
- **Identidade visual:** funcionalidade espelha a referência, visual é
  sempre a Nova IDV ACCIO; ícones no lugar de emoji; nenhum modal
  quebra, sobrepõe ou vaza texto.
- **Finalização de cada entrega:** nova pasta versionada em
  `.agent/vps/updates` seguindo a §11 das regras, commit da subtree do
  website quando houver alteração nele, build do `.exe` quando o
  launcher mudar — conforme o prompt de entrega ao Antigravity.

## Como usar esta pasta no Antigravity

Copie os arquivos desejados para `.agent/implementation-plans/` do
projeto (ou entregue a pasta inteira) e use, por sistema, o prompt que
fecha cada arquivo. Implemente um sistema por tarefa, na ordem das
ondas, confirmando a base (commit atual) antes de começar — se o estado
real divergir do documento, o agente deve parar e reportar, como já
aconteceu e funcionou.
