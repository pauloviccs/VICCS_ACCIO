# Árvore/Grade de Feitiços, Aprendizado Guiado e Atalhos de Lançamento

> Seção **Sistemas Futuros** do dashboard Accio (Hogwarts Legacy RP, ArcaneMP).
> Fontes: vídeo Chronix (frames em `~/workspace/accio-video/frames/`, sheets 01–02),
> repo `~/workspace/repos/VICCS_ACCIO` no commit `57288e2`, skills `.agent/skills/spell-system.md`
> e `hl-native-assets-extraction.md`, contexto `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`
> e docs oficiais ArcaneMP (Progression, Custom spells, Events). Verificado em 2026-12-17.
> IDV nova obrigatória em toda UI citada: bordô `#0A0808`/`#2B080A`, ouro `#D89B35`/`#F5D276`,
> Cinzel (títulos) + Plus Jakarta Sans (texto/números), sem emoji (só ícones), contenção visual.

## 1. O que o vídeo Chronix mostra (em palavras próprias)

Três telas distintas compõem o sistema no Chronix:

1. **Grade de feitiços por categoria.** Um painel central escuro com abas de categoria no topo
   (todas / utilidade / controle / força / dano, a julgar pelos rótulos parcialmente legíveis),
   busca no canto superior direito e uma grade de losangos com o ícone de cada feitiço e o nome
   embaixo. Feitiços ainda não aprendidos aparecem apagados na mesma grade — ou seja, o jogador
   enxerga o catálogo inteiro e o que falta conquistar, não só o que já tem. Abaixo da grade há
   uma **faixa de detalhe** do feitiço selecionado: ícone maior, nome em destaque (no frame,
   Incendio), descrição curta e três números grandes à direita — dano (20), recarga (8s) e um
   terceiro valor zerado (provavelmente custo ou nível). Na base do painel fica a **fileira de
   espaços equipados** (oito losangos no frame), para montar o conjunto de lançamento sem sair
   da tela.
2. **Aprendizado guiado (modal Reparo).** Ao aprender um feitiço novo, abre um modal pequeno e
   cerimonial sobre a tela de configurações: nome do feitiço em itálico dourado (Reparo),
   indicador de tentativas (tentativa 2 de 3, com losangos de progresso), uma barra horizontal
   de nível/precisão, texto de estado ("Verificando…"), um botão central de segurar para traçar
   o gesto e, embaixo, as saídas "Pular" e uma ação de refazer/confirmar. É um minijogo de gesto
   com verificação e número limitado de tentativas, não um desbloqueio instantâneo.
3. **Atalhos de lançamento configuráveis.** Nas configurações, uma seção própria lista feitiços
   (inclusive nomes que não são do jogo base, indicando catálogo customizado) cada um com sua
   combinação de teclas atual e um botão para redefinir a tecla. No rodapé, um interruptor
   permite ou não que o sistema **ensine automaticamente um feitiço novo ao aprendê-lo** — ou
   seja, o modal de aprendizado pode ser ligado/desligado pelo jogador.

Leitura de design: o Chronix trata feitiço como **coleção + maestria + ergonomia**: ver tudo,
entender números, aprender com gesto, lançar com a tecla que o jogador escolheu.

## 2. Estado atual do Accio (verificado no repo)

O Accio já tem a fundação mais forte dos quatro sistemas deste pacote — falta a camada de
apresentação/aprendizado, não o motor.

**Existe e funciona (código):**

- `server/resources/viccs-spells/` completo: `server/main.js` (1185 linhas), `server/service.js`,
  `server/database.js`, `client/main.js`, `ui/` (grimório) e testes em `test/service.test.js`.
- Catálogo config-driven com **39 feitiços** em `config/default.json` (Controle 10, Utilitária 9,
  Dano 7, Força 4, Defesa 3, Imperdoáveis 3, Avançada 3), cada um com categoria, descrição,
  ícone, custo/dreno de mana, recarga, dano, dano a objeto, alcance, duração, multiplicador PvP,
  tipo de efeito, habilidade de conjuração, VFX de boca/impacto e SFX. `config/balance.default.json`
  sobrescreve o balanceamento dos mesmos 39 sem tocar no catálogo.
- Persistência MariaDB (`mysql.migrate('viccs-spells', …)` v1): `viccs_character_spells`
  (aprendidos + origem) e `viccs_character_spell_slots` (5 espaços). Iniciante aprende Lumos.
- Server-authoritative de verdade: `enforceStrictLearnedPolicy`, sincronização com `hmp-spells`
  (`grants.grant/revoke`, `loadouts.setAssignments`, `policy.sync`), validação de slot em
  `assignSpellSlot` (só feitiço aprendido, sem duplicar), mana via `viccs-needs`, recarga
  reconciliada com `Spells.cooldowns()` nativo no cliente, falha de conjuração com animação/SFX.
- API interna `learnSpellForCharacter`/`unlearnSpellForCharacter` exportada (origem `quest`,
  `lesson`, `admin`, `starter`), eventos `viccs:spells:learned`/`revoked`/`updated`/`state`.
- Grimório atual (tecla **K**): mostra os 5 espaços ativos (teclas 1–5) e a grade **só dos
  aprendidos**, com categoria, recarga, dano e descrição em cada cartão; clicar equipa no espaço
  selecionado. Ícones HL já extraídos: 41 arquivos em `viccs-ui/ui/assets/hl/spells/`.
- Cliente já registra atalhos via `Hmp.input.shortcuts.register` (painel em K, espaços 1–5 para
  conjuração customizada; o 5º espaço e feitiços não-nativos passam pelo servidor).

**Não existe ainda:**

- Grade do catálogo completo com bloqueados, abas/filtro por categoria, busca e painel de
  detalhe (dano/recarga/mana/alcance/duração/requisito) — o grimório atual é lista de aprendidos.
- Aprendizado guiado: nenhum uso de `SpellLearning` no repo (grep sem resultados); aprender hoje
  é concessão direta via quest/admin/origem, sem gesto, tentativas nem modal.
- Atalhos por jogador: a tecla do painel é config global (`panel.shortcutKey: "k"`) e os espaços
  são fixos 1–5; não há tabela de binds, tela de redefinição nem interruptor "ensinar ao aprender".
- Requisitos de aprendizado no catálogo (ano escolar, aula, quest, nível): a skill
  `spell-system.md` desenha `requirements`, mas o `default.json` real não tem esse campo; quem
  decide hoje é quem chama `learnSpell`.
- Conjuntos de feitiços (spell sets) além dos 5 espaços: o nativo suporta até 4 conjuntos de 4
  (talentos Spell Knowledge I–III / `bonusLoadouts`), o Accio usa 5 espaços próprios e não expõe
  conjuntos na UI.

## 3. Desenho do sistema para o Accio

### 3.1 Grade por categoria + detalhe (evolução do grimório, não tela nova)

- Reaproveitar `viccs-spells/ui/` e o evento de estado existente; o servidor passa a enviar o
  **catálogo completo saneado** (sem VFX/SFX/paths internos) com, por feitiço: `id`, nome,
  categoria, ícone, descrição, dano, recarga, mana, alcance, duração, `learned`, `equippedSlot`,
  requisito legível (ex.: "Aula de Feitiços — 2º ano") e origem do aprendizado quando houver.
- Abas: Todas, Utilitária, Controle, Força, Dano, Defesa, Avançada, Imperdoáveis (esta última só
  visível com permissão/flag de lore, para não banalizar). Busca por nome/incantação. Ordenação
  fixa por categoria e depois por "ordem de aprendizado" do catálogo.
- Losangos: aprendido = ícone cheio + filete ouro; bloqueado = ícone dessaturado + cadeado
  (ícone, não emoji) + requisito no detalhe; equipado = marcador do número do espaço.
- Painel de detalhe inferior (como no vídeo, mas na IDV nova): ícone grande, nome em Cinzel,
  descrição, grade de números (Dano, Recarga, Mana, Alcance, Duração) e ações contextuais:
  "Equipar no espaço N", "Remover do espaço", ou, se bloqueado e elegível, "Aprender" (abre o
  fluxo guiado). Números vêm do balanceamento já mesclado (`mergeSpellBalanceConfig`), nunca de
  texto fixo na UI.
- Fileira de espaços no topo ou na base mantendo os 5 atuais; arrastar é opcional — clique no
  espaço + clique no feitiço já funciona e é mais seguro no CEF.

### 3.2 Aprendizado guiado (gesto + verificação, servidor decide)

Usar a API nativa documentada em vez de reinventar o traço em HTML:

- `SpellLearning.start(spell)` roda a lição do próprio jogo (traçar a forma seguindo a faísca e
  apertar o botão dos checkpoints); `SpellLearning.supportedSpells()` diz quais têm lição nativa.
- Para feitiços customizados do catálogo Accio sem lição nativa, `SpellLearning.define(id, lesson)`
  cria lição própria (a partir do visual de uma lição base via `look`, ou `path` próprio em canvas
  1024×1024, até 16 checkpoints, `finalButton`, `chaser`). Lição definida é do resource e some
  quando ele para — definir no boot do cliente.
- O resultado chega em `spellLearningFinished` (`completed`/`cancelled`/`failed`) e **não concede
  nada**: quem concede é o servidor, após validar a sessão de aprendizado (ver §4). Isso replica o
  modal do vídeo (tentativas, verificação, pular) com o gesto nativo, que é superior ao botão de
  segurar visto no frame.
- Modal Accio (IDV nova) antes/depois da lição nativa: cartão de apresentação (nome, categoria,
  o que faz, requisito cumprido), contador de tentativas (ex.: 3 por sessão), estados
  "Preparando o gesto…", "Verificando…", sucesso (selo ouro, "Reparo aprendido", botão
  "Equipar agora") e falha (tentativas restantes, "Tentar de novo", "Pular por agora").
  Pular **não** aprende; apenas adia — o feitiço continua elegível na grade.
- Interruptor do jogador "Ensinar com gesto ao aprender" (como no rodapé do Chronix): ligado =
  concessão por quest/aula dispara a lição; desligado = aprende direto e a lição vira opcional
  na grade ("Praticar gesto"). Guardar a preferência no servidor (ver migration).
- Elegibilidade é do servidor: requisito (aula/quest/ano/nível/flag de lore) avaliado em
  `viccs-spells` com dados de `viccs-quests`/`viccs-core`; a UI só mostra o texto do requisito.

### 3.3 Atalhos de lançamento configuráveis

- Cada jogador pode remapear: tecla do grimório e tecla de cada um dos 5 espaços. Padrões atuais
  (K e 1–5) viram o default da tabela, não mais constante.
- Captura de tecla na UI de configurações (seção "Lançar feitiços", espelhando o vídeo): clicar
  em "Redefinir", pressionar a tecla, validar conflito com binds reservados do Accio (M mapa,
  Esc livro, F-keys de staff, 1–5 nativos quando o espaço é nativo) e salvar no servidor.
- Cliente relê os binds do estado e re-registra com `Hmp.input.shortcuts.register`, dispondo os
  registros antigos (o padrão de `registerShortcut`/`slotShortcutDisposers` já existe).
- Cuidado: espaços 1–4 com feitiço nativo são conjurados pelo diamante do jogo; remapear a tecla
  de um espaço nativo exige interceptar e chamar a conjuração customizada
  (`viccs:spells:slot:cast`) ou `Spells.cast(slot)` — validar em jogo antes de prometer; se o
  nativo não aceitar, limitar o remapeamento ao grimório + espaço 5 + feitiços não-nativos e
  dizer isso na tela, sem fingir que remapeou.
- Combinações com modificador (Shift/Ctrl/Alt + tecla) só se `Hmp.input.shortcuts` suportar —
  confirmar na doc/runtime; caso contrário, tecla única + aviso.

## 4. Implementação (server-authoritative)

Arquitetura: lógica continua em `viccs-spells` (dono do catálogo), UI no grimório existente e na
seção de configurações do `viccs-ui` (Livro), `viccs-core` apenas como ponte de snapshot
(capabilities já expõem `hmp-spells`). Nada de autoridade no cliente: ele pede, o servidor decide.

**Eventos novos** (padrão `viccs:{resource}:{ação}`, payload JSON como no restante do projeto):

| Direção | Evento | Payload / regra |
|---|---|---|
| cliente → servidor | `viccs:spells:catalog:request` | pede catálogo completo + estado (substitui/estende `panel:request`) |
| servidor → cliente | `viccs:spells:catalog:state` | catálogo saneado, aprendidos, espaços, binds, preferência de lição |
| cliente → servidor | `viccs:spells:learn:request` | `{ spellId }` — servidor valida elegibilidade e cria sessão |
| servidor → cliente | `viccs:spells:learn:session` | `{ sessionId, spellId, attempt, maxAttempts, lessonId, expiresAt }` |
| cliente → servidor | `viccs:spells:learn:result` | `{ sessionId, status }` vindo de `spellLearningFinished` |
| servidor → cliente | `viccs:spells:learn:resolved` | `{ spellId, learned, attemptsLeft, reason }` + reusa `viccs:spells:learned` |
| cliente → servidor | `viccs:spells:binds:update` | `{ binds: { panel, slot1..slot5 }, teachOnLearn }` validado no servidor |
| servidor → cliente | `viccs:spells:binds:state` | binds efetivos após validação/conflito |

Regras anti-abuso da sessão de aprendizado: sessão única por personagem, `sessionId` aleatório
com expiração curta (ex.: 120s), tentativas contadas **no servidor**, resultado só aceito para a
sessão vigente e uma única vez; `completed` forjado sem sessão não aprende nada. Como o gesto roda
no cliente, um cliente modificado pode fingir conclusão — mitigação honesta: a elegibilidade
(aula/quest feita) já foi validada no servidor antes da sessão, então o gesto é cerimônia de RP,
não a trava de progressão. Registrar origem `lesson` em `viccs_character_spells.source`.

**Migrations incrementais** (`mysql.migrate('viccs-spells', …)`, sem alterar a v1):

- **v2** `create viccs_character_spell_binds`: `character_id` PK, `panel_key`, `slot_1_key` …
  `slot_5_key` (VARCHAR(16) NULL = padrão), `teach_on_learn` TINYINT(1) DEFAULT 1, `updated_at`.
- **v3** `create viccs_character_spell_learning`: `character_id`, `spell_id`, `attempts` INT,
  `last_attempt_at`, `completed_at` NULL, PK composta — histórico para o contador de tentativas
  sobreviver a relog e para a staff auditar. Sessão ativa fica em memória do servidor.
- Catálogo ganha campos opcionais por feitiço em `config/default.json`: `learnRequirement`
  (`{ type: 'lesson'|'quest'|'year'|'flag', id, label }`), `lessonId` (lição nativa ou definida),
  `sortOrder`. Sem campo = comportamento atual (só concessão externa), retrocompatível.

**Fases sugeridas:** (1) catálogo completo + abas/busca/detalhe na UI, sem mudar aprendizado;
(2) binds por jogador + tela de configurações; (3) lição guiada para feitiços com lição nativa
(Reparo primeiro, como no vídeo) e depois lições definidas para os customizados;
(4) requisitos no catálogo ligados a aulas/quests quando `viccs-classes` existir.

## 5. Assets HL nativos (conforme o guia)

- Ícones de feitiço: já extraídos de `Phoenix/Content/UI/Icons/Spells/` para
  `viccs-ui/ui/assets/hl/spells/*.png` (41 arquivos) e servidos via `fw://resources/…`; conferir
  cobertura dos 39 do catálogo e marcar faltantes com `// TODO [FModel]: Phoenix/Content/UI/Icons/Spells/…`.
- Cadeado, losango vazio e selo de aprendizado: exportar de `Phoenix/Content/UI/Textures/` e
  `UI/HUD/` (molduras/divisores do Field Guide) como PNG com alfa; nada de emoji nem ícone genérico.
- VFX/SFX de conjuração e de sucesso da lição: paths `/Game/...` já catalogados por feitiço
  (`muzzleVfx`, `impactVfx`, `castSfx`) — centralizados no config, nunca hardcoded na UI.
- A lição nativa traz a própria arte do gesto; lições definidas reusam `look` de uma lição base,
  sem asset novo. Proibido `backdrop-filter` no CEF OSR (glitch sob Lumos) — fundos sólidos da IDV.

## 6. UI na IDV nova

- Fundo bordô profundo `#0A0808` com painel `#2B080A` em gradiente contido, filetes ouro
  `#D89B35`, destaques e números em `#F5D276`, texto em off-white quente.
- Cinzel só em título, nome do feitiço e abas; Plus Jakarta Sans em descrição, números e botões.
- Cor de categoria como acento fino (filete do losango), não como fundo saturado — contenção:
  o vídeo usa verde-ardósia; o Accio traduz a estrutura, não a paleta.
- Estados legíveis sem cor sozinha: bloqueado tem cadeado + texto de requisito; equipado tem
  número do espaço; foco de teclado visível para navegar a grade sem mouse.

## 7. Riscos e bugs prováveis

- **Diamante nativo × 5 espaços Accio:** o jogo tem 4 slots por conjunto; o 5º espaço e feitiços
  não-nativos já passam pelo servidor. Remapear teclas 1–4 pode conflitar com o lançamento nativo
  e com a troca de conjuntos (F1–F4/roda do mouse) — testar em jogo com feitiço nativo e custom.
- **Lição nativa exige UI nativa ociosa** ("idle native UI", uma lição por vez no cliente):
  fechar grimório/Livro antes de `SpellLearning.start`, tratar `cancelled` sem punir tentativa
  quando o cancelamento for do sistema (viagem, morte, desconexão).
- **Nomes de lock divergem do nome exibido** (Bombarda = `Spell_Expulso`, Basic Cast =
  `Spell_Stupefy`): manter mapa lock↔catálogo num lugar só; relock de Stupefy remove o Basic Cast.
- **Catálogo completo vaza spoiler** (Imperdoáveis/Avançada): flag de visibilidade por categoria
  e por personagem; staff vê tudo.
- **Payload grande** ao abrir o grimório (39 feitiços × detalhe): enviar uma vez por abertura,
  sem VFX/SFX/paths; atualizações seguintes só com delta (`learned`, `slotChanged` já existem).
- **Bind em conflito com outros resources** (mapa M, Livro Esc, voz, staff): lista de teclas
  reservadas compartilhada via `viccs-core`, validação no servidor e no cliente.

## 8. Critérios de aceite

1. Grimório mostra os 39 feitiços do catálogo em abas por categoria, com busca; bloqueados
   apagados com cadeado e requisito; aprendidos equipáveis nos 5 espaços como hoje.
2. Detalhe do feitiço selecionado exibe dano/recarga/mana/alcance/duração idênticos ao
   balanceamento mesclado do servidor (mudar `balance.default.json` reflete na tela).
3. Personagem elegível aprende Reparo pela lição guiada: modal de apresentação, gesto nativo,
   verificação, sucesso concede e persiste (`source='lesson'`), relog mantém; 3 falhas encerram
   a sessão sem aprender; pular não aprende nem trava nova tentativa.
4. Cliente forjando `learn:result` sem sessão válida não aprende; tentativa é contada no servidor.
5. Remapear tecla do grimório e de espaço persiste por personagem, sobrevive a relog, conflito
   com tecla reservada é recusado com mensagem clara; padrão K/1–5 intacto para quem nunca mexeu.
6. Interruptor "ensinar ao aprender" desligado faz concessão por quest aprender direto; ligado,
   dispara a lição.
7. UI 100% IDV nova (bordô/ouro, Cinzel + Plus Jakarta Sans, sem emoji, sem `backdrop-filter`),
   legível em 1360×768.

## 9. Prompt pronto para o Antigravity

```text
Contexto: servidor Accio (Hogwarts Legacy RP no ArcaneMP), repo VICCS_ACCIO. Leia antes de codar:
.agent/skills/spell-system.md, .agent/skills/hl-native-assets-extraction.md,
.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md e a doc oficial
https://docs.arcane.mp/guides/players/progression/ (seções Spells e Spell lessons) e
https://docs.arcane.mp/guides/players/custom-spells/ (Lessons of your own).
Estado atual: viccs-spells já tem catálogo de 39 feitiços (config/default.json +
balance.default.json), persistência MariaDB v1 (viccs_character_spells,
viccs_character_spell_slots), grimório na tecla K só com aprendidos e 5 espaços (1–5),
sincronização com hmp-spells. Não recrie o motor; evolua-o.

Tarefa em fases, uma por vez, com testes (node --test nos test/ existentes + novos):
1) Grade completa: servidor envia catálogo saneado (sem VFX/SFX/paths) via
   viccs:spells:catalog:state; grimório ganha abas por categoria, busca, bloqueados com
   cadeado+requisito e painel de detalhe (dano/recarga/mana/alcance/duração do balanceamento
   mesclado). Campos novos opcionais no catálogo: learnRequirement, lessonId, sortOrder.
2) Binds por jogador: migration v2 viccs_character_spell_binds (panel_key, slot_1..5_key,
   teach_on_learn), eventos viccs:spells:binds:update/state com validação de teclas reservadas
   no servidor, seção "Lançar feitiços" nas configurações do viccs-ui, re-registro via
   Hmp.input.shortcuts dispondo os antigos. Padrões K/1–5 preservados.
3) Aprendizado guiado: migration v3 viccs_character_spell_learning; sessão de aprendizado no
   servidor (sessionId, expiração, tentativas contadas no servidor, uso único); cliente usa
   SpellLearning.start/define e reporta spellLearningFinished via viccs:spells:learn:result;
   servidor concede com source='lesson' reusando learnSpellForCharacter. Modal de
   apresentação/sucesso/falha na IDV nova; pular não aprende. Comece por Reparo.

Regras inegociáveis: server-authoritative (cliente nunca concede feitiço, tentativa ou bind);
eventos no padrão viccs:{resource}:{ação} com payload JSON; migrations incrementais via
mysql.migrate sem alterar versões existentes; assets HL só via guia FModel (ícones em
viccs-ui/ui/assets/hl/spells/, TODO [FModel] para faltantes, paths /Game/... só no config);
UI na IDV nova — bordô #0A0808/#2B080A, ouro #D89B35/#F5D276, Cinzel nos títulos e Plus
Jakarta Sans no texto, sem emoji (só ícones), sem backdrop-filter no CEF, contida e legível
em 1360×768. Não quebre: política estrita de aprendidos, sync com hmp-spells, mana do
viccs-needs, recarga reconciliada com Spells.cooldowns(). Ao final de cada fase, liste o que
mudou, os testes rodados e o que precisa de validação em jogo (diamante nativo x teclas 1–4,
lição com UI nativa ociosa).
```
