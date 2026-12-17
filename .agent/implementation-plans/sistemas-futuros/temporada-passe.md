# Temporada / Passe de Inverno (Cartela de Selos) — Accio (Hogwarts Legacy RP · ArcaneMP)

> Sistema futuro da seção **Sistemas Futuros** do dashboard Accio. Referência: vídeo Chronix, frames `f0029`–`f0031` (aberto a partir do hub como "Temporada de Inverno") em `~/workspace/accio-video/frames/`. Descrição em palavras próprias. Estado atual verificado no repo `~/workspace/repos/VICCS_ACCIO` em 2026-12-17 (leitura de arquivos, sem execução). Depende do hub ([menu-pausa-hub.md](menu-pausa-hub.md)), do correio ([correio-corujas.md](correio-corujas.md), convites/avisos) e dos Cristais ([resgate-cristais-loja.md](resgate-cristais-loja.md), recompensa premium). Lore Accio: Season 1 de dez/2000 a fev/2001, pós-guerra, cânone preservado — a temporada de inverno cabe dentro da Season 1 sem mudar cânone.

---

## 1. O que o vídeo mostra (referência Chronix)

Um painel de evento sazonal com identidade própria, mais claro que o resto da UI (papel creme, cabeçalho ilustrado de castelo nevado, período do evento no topo), com abas internas: advento, atividades, meu cartão e o baile de inverno. Três telas aparecem:

- **Programação de atividades (`f0029`):** grade de cartões ilustrados de eventos do período — baile, guerra de bolas de neve, feira em Hogsmeade, caça a enfeites perdidos, uma véspera temática de portas, entrega final das casas — cada um com data/hora e, ao selecionar, um bloco de detalhe embaixo com local, como participar e botão de ação (entrar no painel do baile). É um calendário jogável, não só um anúncio.
- **Cartela de selos (`f0030`):** fileira de selos circulares, um por atividade; o primeiro aparece carimbado em vermelho (concluído/recebido) e os demais em cinza aguardando. Abaixo, uma faixa de recompensa de coleção completa: completar os seis carimbos rende um título/coleção temática, Cristais e uma carta lendária, com instrução de onde e até quando resgatar (árvore da casa, data limite). Contador de progresso no topo da cartela.
- **Calendário do advento (`f0031`):** grade de dias numerados coloridos por estado (resgatado, disponível hoje, futuro), com o presente do dia detalhado embaixo (na referência, poções) e botão para abrir o presente. Um presente por dia, sem acumular retroativo infinito.

Leitura de design: o passe aqui não é trilha paga de níveis — é **participação em eventos de RP carimbada numa cartela**, com recompensa de coleção completa e um advento diário leve. O progresso é social e presencial (estar no baile, na feira), o que combina com servidor RP e com a Season 1 do Accio.

## 2. Estado atual no Accio (verificado no repo)

**Não existe temporada, passe, cartela nem advento.** Peças reaproveitáveis:

| Peça | Onde está | Reuso |
|---|---|---|
| Era/calendário canônico | `viccs-core` EraGate (`viccs_era_state`, `viccs:core:eraChanged`) + skill `canon-era-and-calendar.md` (relógio canônico, `viccs:clock:dayChanged/holidayStarted` previstos) | Janela da temporada amarrada à era Season 1 (dez/2000–fev/2001); "dia do advento" pelo relógio do servidor, não do cliente |
| Quests/eventos | `viccs-quests` (`viccs_character_quests`, jornada inicial, interações de local `listLocationInteractions/triggerLocationInteraction`, página no livro) | Atividades como quests/interações de local com conclusão server-side; carimbo nasce de conclusão validada |
| Zonas | `viccs-zones` (PolyZone, banner de entrada, `isPlayerInside`) | Presença em evento (baile no Salão, feira em Hogsmeade) validada por zona + janela de horário |
| Builder/NPCs | `viccs-builder` (NPCs com diálogo/recompensa, `viccs_dialogue_claims`, lojas) | NPC anfitrião do evento, livro de presença, entrega de recompensa com claim idempotente |
| Cristais | sistema futuro `viccs-crystals` (`crystals.grant` idempotente por referência) | Recompensa de coleção completa (na referência, 500 Cristais) sem tocar Galeões |
| Correio | sistema futuro `viccs-mail` (`mail.sendSystem`) | Carta lendária da recompensa e convites/lembretes de atividade |
| Itens de advento | `viccs-economy` config (poção Wiggenweld e consumíveis precificados) + `hmp-inventory` | Presente diário como item real concedido pelo servidor |
| Casas/pontos | `hmp-houses` (ouvido em `hmp:houses:changed`), página `character` do livro | Entrega final das casas e placar da temporada por casa |
| Auditoria/registry | `viccs-core` | Auditar carimbo, resgate de advento e recompensa final |

**Gaps:** definição de temporada/atividades em config, cartela por personagem, validação de participação, advento diário, recompensa de coleção, painel CEF, badge no hub (selo/presente disponível) e encerramento de temporada (arquivar cartela, não apagar).

## 3. Implementação proposta

Novo resource **`viccs-season`** (server + client + ui), com a temporada definida em **config versionada** (atividades, janelas, recompensas) e o progresso no banco. Server-authoritative: carimbo e presente só nascem de validação no servidor.

### 3.1 Modelo

- **Temporada:** `season_id` (ex.: `winter-2000`), janela `starts_at/ends_at` (relógio real do servidor; exibição diegética na era), tema e arte.
- **Atividades:** lista em config — id, título, descrição, local/zona, janela, como carimba: `presence` (estar na zona durante a janela, com tempo mínimo), `quest` (concluir quest do `viccs-quests`), `npc` (falar/assinar com NPC do builder), `minigame` (resultado validado por outro sistema). Cada atividade rende **1 selo**.
- **Cartela:** por personagem e temporada; selo é linha única `(character_id, season_id, activity_id)`. Coleção completa = todos os selos da config → recompensa final resgatável uma vez (título cosmético + Cristais via `crystals.grant` + carta via `mail.sendSystem`), com prazo de resgate após o fim (ex.: até a árvore da casa, como na referência — local diegético via interação/zona, ou botão no painel se o Paulo preferir simplicidade; decidir na config `claimMode: 'panel'|'location'`).
- **Advento:** um presente por dia da janela (config: dia → recompensa item/Cristais/cosmético); resgatar só no dia (fuso do servidor), sem retroativo além de uma graça configurável (ex.: ontem ainda pode). Idempotente por `(character_id, season_id, day)`.
- **Sem passe pago:** não há trilha premium comprável neste desenho; Cristais entram como recompensa, não como atalho para comprar selo. Se um dia houver passe, é decisão separada do Paulo — selo de participação em RP não se vende, ou a cartela perde o sentido.

### 3.2 Tabelas / migrations (stream novo `viccs-season`, version 1)

```sql
CREATE TABLE IF NOT EXISTS viccs_season_stamps (
  character_id BIGINT NOT NULL,
  season_id VARCHAR(48) NOT NULL,
  activity_id VARCHAR(64) NOT NULL,
  stamped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  source VARCHAR(24) NOT NULL,               -- presence|quest|npc|minigame|admin
  PRIMARY KEY (character_id, season_id, activity_id),
  INDEX idx_stamps_season (season_id, activity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_season_advent_claims (
  character_id BIGINT NOT NULL,
  season_id VARCHAR(48) NOT NULL,
  day_key VARCHAR(10) NOT NULL,              -- AAAA-MM-DD no fuso do servidor
  reward_id VARCHAR(64) NOT NULL,
  claimed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (character_id, season_id, day_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_season_rewards (
  character_id BIGINT NOT NULL,
  season_id VARCHAR(48) NOT NULL,
  reward_id VARCHAR(64) NOT NULL,            -- ex.: collection_complete
  claimed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (character_id, season_id, reward_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Definição da temporada/atividades/advento em `config/default.json` + `server/data/viccs-season.example.json` (config em camadas do `viccs-core`); encerrar temporada é trocar a config ativa — cartelas antigas ficam arquivadas pelas tabelas, consultáveis como histórico.

### 3.3 Eventos e exports (`viccs:{resource}:{ação}`)

| Evento / export | Direção | Uso |
|---|---|---|
| `viccs:season:open` | server → client | abre o painel a partir do hub, com snapshot (atividades, selos, advento, recompensa) |
| `viccs:season:snapshot` | CEF → server | `{ tab }` → `viccs:season:snapshot:result` |
| `viccs:season:claimAdvent` | CEF → server | `{ dayKey }` — servidor confere dia/janela/graça, concede item/Cristais idempotente |
| `viccs:season:claimCollection` | CEF → server (se `claimMode:'panel'`) | recompensa de coleção completa, uma vez |
| `viccs:season:stamp` | server interno | outro sistema confirma participação → carimba e avisa (`notify` + badge do hub) |
| export `season.stamp(characterId, activityId, source)` | server → server | quests/zonas/NPC chamam ao validar participação; idempotente pela PK |
| export `season.progress(characterId)` | server → server | selos X/Y, presente de hoje disponível?, recompensa resgatável? — alimenta badge do hub |

Presença: `viccs-zones` avisa entrada/saída; o `viccs-season` acumula tempo na zona durante a janela da atividade e carimba ao atingir o mínimo — nunca confiar em "estou aqui" do cliente. Quest/NPC: conclusão já é server-side nos resources donos; eles chamam `season.stamp`.

### 3.4 Recompensas e integrações

- **Advento:** item via `hmp-inventory` (ex.: poções), Cristais via `crystals.grant` com referência `season:<season_id>:advent:<day>:<account_id>`, ou cosmético via coleção de Cristais — sempre idempotente e auditado.
- **Coleção completa:** título cosmético (exibido no hub/perfil, sem atributo), Cristais (referência `season:<season_id>:collection:<account_id>`) e carta lendária via `mail.sendSystem` com remetente diegético. Nenhuma recompensa em Galeões por padrão — temporada não injeta moeda de RP; se o Paulo quiser Galeões em alguma atividade, passa pelo guardrail do `viccs-economy`.
- **Casas:** atividade de entrega final pode somar pontos de casa via `hmp-houses` apenas por ação de staff/sistema de pontos existente — a cartela em si não move placar.
- **Convites:** abertura da temporada e lembrete de atividade por `mail.sendSystem` (uma vez por atividade, sem spam) e notify ao carimbar.

### 3.5 Assets nativos HL e como obtê-los (guia do repo)

Conforme `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` e `.agent/skills/hl-native-assets-extraction.md` (FModel `GAME_UE4_27` + `.usmap`):

- **Arte do cabeçalho e cartões de atividade:** ilustrações próprias na IDV (geradas/editadas pelo Paulo) ou texturas de `Phoenix/Content/UI/Textures/` exportadas como PNG; não copiar a arte da referência. Neve/castelo podem vir de screenshots do próprio servidor com tratamento bordô/ouro.
- **Selos:** desenho próprio SVG (cera bordô para carimbado, cinza-ouro para aguardando) com ícone da atividade ao centro — ícones HL de `UI/Icons/...` exportados como PNG quando existirem equivalentes (vassoura, poção, carta).
- **Presentes do advento:** ícones de item já extraídos (`viccs-ui/ui/assets/hl/potions/`, `items/`) para o presente do dia.
- **Mundo:** árvore da casa, decoração do baile e feira são props nativos por path `/Game/...` via `viccs-builder`/`viccs-zones` (converter `Phoenix/Content/...` → `/Game/Nome.Nome`, config centralizada, `// TODO [FModel]:` até confirmar). Sons de sino/carimbo via Wwise (`audioCue`), fallback silencioso.

## 4. UI na nova IDV

- Painel em papel creme diegético **dentro** da moldura bordô/ouro da IDV (o contraste claro é a identidade do evento, como na referência, mas a moldura, abas e botões seguem `#0A0808`/`#2B080A`/`#D89B35`/`#F5D276`); títulos **Cinzel**, corpo **Plus Jakarta Sans**, serifada de carta nos textos diegéticos. Sem emoji.
- Abas: atividades (grade de cartões + detalhe), minha cartela (selos + faixa de recompensa), advento (grade de dias + presente do dia), e baile/evento principal quando houver painel próprio.
- Estados sempre legíveis por mais de um sinal: selo carimbado = cera bordô + ícone cheio + rótulo "carimbado"; aguardando = cinza + contorno; dia do advento resgatado/disponível/futuro com cor + ícone + texto, nunca só cor.
- **Contenção:** grade de atividades com scroll interno, detalhe com altura máxima, cartela que quebra em duas fileiras em 1360×768 sem esmagar selos, advento com células fixas; sem overlap/vazamento, sem `backdrop-filter`. Alvos ≥44px, teclado (abas/setas/Enter/`Esc`), `prefers-reduced-motion` (sem animação de carimbo).

## 5. Riscos / bugs a evitar

- **Carimbo forjado:** cliente nunca pede selo direto; só sistemas server-side chamam `season.stamp` após validar presença/quest/NPC. Evento de CEF para carimbar não existe.
- **Presença fantasma:** tempo em zona contado no servidor com entrada/saída do `viccs-zones`; desconectar no meio não completa o mínimo; atividade fora da janela não carimba retroativo.
- **Advento duplicado/retroativo:** PK `(personagem, temporada, dia)` + dia calculado no fuso do servidor; graça configurável e explícita na UI.
- **Recompensa duplicada:** PK da recompensa + referências idempotentes de Cristais/carta; resgatar duas vezes (painel + local) resulta em uma concessão.
- **Virada de temporada:** config nova não apaga cartela antiga; badge do hub só reflete a temporada ativa; recompensa da anterior respeita o prazo de resgate configurado.
- **Spam de convite:** um `mail.sendSystem` por atividade por personagem, registrado; lembrete é opt-in na config.
- **Cânone:** atividades e textos dentro da Season 1 (dez/2000–fev/2001), sem mudar detalhes canônicos; nomes de evento são do Accio, não cópia da referência.

## 6. Critérios de aceite

1. Hub abre a temporada ativa com abas de atividades, cartela e advento; período e progresso X/Y corretos; fora de temporada, destino mostra a próxima/encerrada com motivo, sem painel quebrado.
2. Participar de uma atividade (presença na zona pelo tempo mínimo, quest concluída ou NPC) carimba o selo uma única vez, com notify e atualização da cartela/badge.
3. Advento: presente de hoje resgatável uma vez (item/Cristais entram de verdade), dias futuros bloqueados, ontem só dentro da graça configurada.
4. Coleção completa libera a recompensa (título + Cristais + carta) uma única vez, pelo modo configurado (painel ou local), mesmo clicando duas vezes.
5. Nenhum caminho concede Galeões ou selo por compra; Cristais concedidos aparecem no saldo do resgate com referência da temporada.
6. Nova IDV com papel diegético contido na moldura, sem emoji, contenção em 1360×768/1920×1080, estados legíveis sem depender só de cor.
7. Testes do resource (carimbo idempotente, presença mínima, advento/graça, recompensa única, virada de temporada) passam; migration version 1 sobe em banco vazio e existente.

## 7. Prompt pronto para o Antigravity (Gemini High)

```text
Você é o agente de implementação do Accio (Hogwarts Legacy RP no ArcaneMP 1.18.2 / FW 44.4.0),
rodando em Gemini High. Leia antes de codar: .agent/skills/create-ui-panel.md,
.agent/skills/inter-resource-communication.md, .agent/skills/database-persistence.md,
.agent/skills/canon-era-and-calendar.md, .agent/skills/hl-native-assets-extraction.md,
.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md e
sistemas-futuros/temporada-passe.md + menu-pausa-hub.md + correio-corujas.md + resgate-cristais-loja.md.
Consulte docs.arcane.mp (WebViews/foco) como fonte principal de API. Não quebre o back-end: reaproveite
viccs-core (EraGate/audit/registry), viccs-quests (conclusão de quest), viccs-zones (presença),
viccs-builder (NPC/claim), viccs-crystals (grant idempotente) e viccs-mail (sendSystem). Lore: Season 1
dez/2000-fev/2001, cânone preservado, textos e nomes de evento próprios do Accio.

Tarefa: crie o resource viccs-season (server/client/ui, files client+ui, dependências hmp-lib,
hmp-mysql, hmp-core, viccs-core, viccs-ui).
1. Config versionada da temporada (season_id, janela, atividades com modo de carimbo
   presence/quest/npc/minigame, zona e tempo mínimo quando presença, advento dia->recompensa, recompensa
   de coleção completa, claimMode panel|location, graça do advento) em config/default.json +
   server/data/viccs-season.example.json. Sem passe pago e sem venda de selo.
2. Banco: stream viccs-season version 1 com viccs_season_stamps, viccs_season_advent_claims e
   viccs_season_rewards exatamente como no documento (PKs idempotentes, utf8mb4). Nunca edite migration
   aplicada; prepared statements.
3. Server autoritativo: export season.stamp (só server-side, idempotente) e season.progress; presença
   contada no servidor via viccs-zones durante a janela; eventos viccs:season:open/snapshot/
   claimAdvent/claimCollection (+ :result) validados no servidor (dia no fuso do servidor, janela,
   graça, posse de todos os selos). Recompensas: item via hmp-inventory, Cristais via crystals.grant
   com referência idempotente, carta via mail.sendSystem, título cosmético sem atributo. Nenhum Galeão
   por padrão. Destino no hub com badge (presente de hoje/selo novo/recompensa resgatável) e
   viccs:ui:hub:badgeChanged. Convite por correio uma vez por atividade, sem spam.
4. CEF: painel papel diegético dentro da moldura bordô/ouro da nova IDV (#0A0808/#2B080A, ouro
   #D89B35/#F5D276, Cinzel + Plus Jakarta Sans locais, sem emoji). Abas atividades/cartela/advento,
   selos SVG (cera bordô carimbado vs cinza aguardando, sempre com rótulo), grade do advento com estado
   por cor+ícone+texto. Contenção em 1360x768/1920x1080, sem backdrop-filter, alvos >=44px, teclado,
   prefers-reduced-motion.
5. Assets: ícones HL exportados via FModel conforme o guia do repo (UI/Icons -> PNG em ui/assets,
   declarados em files); arte de cabeçalho/cartões própria do Accio; props de mundo só via
   builder/zones com path /Game/... em config e TODO [FModel] até confirmar.
6. Testes (carimbo idempotente, presença mínima, advento/graça/fuso, recompensa única, virada de
   temporada sem apagar cartela) e atualização de .agent/context/architecture.md/database_schema.md se
   o padrão pedir.

Finalização (quando o Paulo pedir o pacote): pacote cumulativo em .agent/vps/updates/<versão>/ conforme
.agent/skills/vps-deploy-and-tuning.md (sem segredos/test/.agent), com INSTRUCOES_DEPLOY_VPS_<versão>.md
(tamanho, SHA-256, passo a passo); mudança em website/ exige push do subtree accio_rp_website.git;
mudança de launcher/runtime exige npm run manifest em launcher/, espelho do manifesto e novo .exe.
Não invente estado de deploy. Entregue resumo, arquivos, testes e bloqueios com motivo.
```
