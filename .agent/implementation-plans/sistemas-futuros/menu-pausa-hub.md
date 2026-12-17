# Menu de Pausa / Hub Central do Jogador — Accio (Hogwarts Legacy RP · ArcaneMP)

> Sistema futuro da seção **Sistemas Futuros** do dashboard Accio. Referência visual/comportamental: vídeo Chronix (frames `f0002`, `f0003`, `f0005`, `f0007`, `f0019`, `f0022`, `f0028`, `f0032`, `f0036` em `~/workspace/accio-video/frames/`; sheets `sheet01.jpg`/`sheet02.jpg`). Descrição em palavras próprias, sem copiar textos da tela de referência. Estado atual verificado no repo `~/workspace/repos/VICCS_ACCIO` em 2026-12-17 (leitura de arquivos, sem execução).

---

## 1. O que o vídeo mostra (referência Chronix)

Ao pausar, abre-se uma tela cheia sobre o mundo congelado/escurecido, organizada em três faixas:

- **Barra superior de navegação global:** marca do servidor à esquerda, busca, e abas de grandes áreas (início, mapa, diário de missões, talentos, sociedade, configurações), com contagem de jogadores online à direita. A aba ativa é sublinhada em dourado.
- **Coluna esquerda — cartão do personagem ("Astro Gowdie"):** brasão da casa, nome em serifada grande, subtítulo com casa/ano e local atual (ex.: norte de Hogsmeade), nível de bruxo com barra de XP e fração de progresso, grade de vitais em percentuais (vida, fome, sede, mana) com ícones pequenos, saldo em Galeões, pontos de talento disponíveis, e um bloco de **voz**: volume de vozes em %, estado do chat de voz (ligado), modo de fala (apertar para falar) com a tecla/botão associado e uma nota de que o ajuste fino fica nas configurações do ArcaneMP (F9 na referência).
- **Coluna direita — grade de atalhos pessoais em duas colunas:** inventário, cartas, biblioteca, sala precisa, repertório de animações, duelos, resgate com cristais (coluna 1); feitiços, temporada de inverno, álbum de figurinhas, livro do aluno, carteira de identidade, trocar de personagem, progresso (coluna 2). Cada linha tem ícone pequeno à esquerda, rótulo, e alguns itens exibem **tecla de atalho** à direita (inventário, feitiços, livro do aluno). A carteira de identidade aparece **bloqueada** com microtexto explicando que ainda não foi emitida pelo órgão competente — ou seja, item visível mas indisponível, com motivo, em vez de escondido.
- **Ações de rodapé:** botão principal de continuar (com `ESC`) no topo direito, e embaixo ajuda, relatar um problema e sair do servidor.
- O hub é o **ponto de retorno**: dos frames seguintes, o jogador abre inventário (`f0006`), cartas (`f0011`–`f0015`), animações (`f0020`), resgate (`f0023`), feitiços (`f0026`), temporada (`f0029`–`f0031`), progresso/ofícios (`f0033`–`f0034`) e volta ao pausado entre cada um. Ou seja: não é um menu decorativo, é o **roteador central** de todos os sistemas pessoais.

Leitura de design: densidade alta mas hierárquica — perfil sempre visível à esquerda (contexto), destinos à direita (ação), navegação global no topo (áreas do jogo), saída sempre óbvia.

## 2. Estado atual no Accio (verificado no repo)

O Accio **já tem a espinha dorsal** desse hub — não partir do zero:

| Peça | Onde está | O que já faz |
|---|---|---|
| Livro do Jogador (hub `Esc`) | `server/resources/viccs-ui/ui/book/` (`index.html`, `app.js` 744 linhas, `styles.css`) | Overlay CEF com brasão, nome, menu de páginas (drawer Q/E), avatar 3D (`avatar-hole.js`, arrastar/A/D), resumo de identidade (ano, dormitório, Galeões, mochila), links rápidos (baú, ficha, emotes), grade de cartões do hub (`buildHubCards`) e páginas de detalhe |
| Páginas do livro | `viccs-ui/server/service.js` (`buildBookPayload`) | Páginas `character`, `wand`, `classes`, `spells`, `grimoire`, `system` + páginas externas via `book.registerPageProvider` (já usado por `viccs-admin`, `viccs-economy`, `viccs-quests`, `viccs-spells`) |
| Ações/serviços | `service.js` `PERSONAL_SERVICE_TARGETS` + `handleBookAction` em `viccs-ui/server/main.js` | `inventory`, `sheet`, `emotes`, `characters`, `banking`, `jobs`, `business`, `beasts`, `duel-accept`, `sorting`, `link`, editor de HUD, saída segura (logout ritual) — com disponibilidade detectada (`bankingAvailable` etc.), não presumida |
| Necessidades | `viccs-needs` (`viccs_character_needs`: hunger/thirst/mana/max_mana/shield; evento `viccs:needs:state`/`viccs:needs:updated`) | Fome, sede, mana autoritativos no servidor, com decaimento, alertas críticos e HUD |
| Voz | `viccs-ui/server/voice.js` + client (`voiceConfig`: PTT `V`, ciclo de alcance `F3`, mute `F8`, tiers sussurro/normal/grito, ranges em cm) | Estado de voz, nível de entrada, microfone presente, tiers — já sincronizado com HUD |
| Economia (Galeões) | `viccs-economy` (config central, `creditWithGuardrail`, mint guardrail, auditoria) + `hmp-banking`/`hmp-shops` | Saldo exibido no resumo do livro e no HUD (`viccs:ui:hud:meta`); moeda única `galleons` |
| Feitiços | `viccs-spells` (aprendidos, até 5 slots, painel CEF, página no livro) | Atalho de feitiços já existe como página/painel |
| Personagem/identidade | `viccs-characters` (`viccs_character_profiles`, `viccs_character_wands`, ficha diegética, ponte Supabase opcional) | Perfil RP, varinha, troca de personagem via `serviceTarget: characters` |
| Progresso/quests | `viccs-quests` (termos, jornada inicial, lojas do Beco, página no livro), `viccs-sorting` | Progresso parcial; sem tela única de "progresso" (ofícios/feitiços/escola como no vídeo) |
| Mapa | `viccs-ui/ui/worldmap/` + tecla `M` engolida (`setMapScreenKeySwallowed`) | Mapa já é destino próprio |
| Tokens/IDV no CEF | `viccs-ui/ui/tokens.css` + `ornaments.js` | Ainda na IDV antiga azul-noite (`#090e17`, ouro `#c9b07a`, Cinzel+Spectral empacotadas); a nova IDV bordô/ouro está no website e no plano de unificação, **não** ainda nos tokens do CEF |

**Gaps em relação ao vídeo:** (1) o livro atual é "páginas + cartões", não o layout perfil-à-esquerda + grade-de-atalhos-à-direita com vitais/voz/saldo sempre visíveis; (2) não há destinos para **cartas, biblioteca, sala precisa, álbum, temporada, resgate com Cristais** (sistemas dos outros documentos) nem **badges de não-lido/pendência** nos atalhos; (3) carteira de identidade não existe como item bloqueado com motivo; (4) ajuda/relatar problema não são ações do hub; (5) nível/XP de bruxo e pontos de talento não são agregados no snapshot (progressão vem de `hmp-progression`, ouvida em `hmp:progression:changed`, mas sem cartão de perfil); (6) atalhos de teclado exibidos na grade não são um registro único — cada resource engole sua tecla (`I` inventário, `T` feitiços, `M` mapa) sem catálogo central.

## 3. Implementação proposta (integrando viccs-core / viccs-ui)

**Decisão central: evoluir o Livro do Jogador, não criar um segundo menu.** A skill `create-ui-panel.md` já fixa `Esc` = Livro via `viccs-ui`, `Alt` = Olho Mágico, e sistemas pessoais expõem página/resumo no livro em vez de atalhos concorrentes. O "menu pausa" do Chronix vira, no Accio, a **página inicial (hub) redesenhada do livro**: perfil à esquerda, grade de destinos à direita, mantendo drawer Q/E para páginas profundas.

### 3.1 Snapshot do hub (server-authoritative)

Novo agregador no servidor do `viccs-ui` (`server/hub-snapshot.js`), montado **só no servidor** a partir de fontes autoritativas, nunca de dados do cliente:

```js
// viccs-ui/server/hub-snapshot.js — monta o payload da página inicial
async function buildHubSnapshot(player, ctx) {
  return {
    character: { id, name, house, houseLabel, academicYearLabel, locationLabel },
    progression: { level, xp, xpNext, talentPoints },        // hmp-progression / viccs-quests
    vitals: { healthPct, hungerPct, thirstPct, manaPct },    // player.health + viccs-needs
    wallet: { galleons, crystals },                          // viccs-economy (+ Cristais, doc resgate)
    voice: { enabled, tier, tierLabel, pttKey, volumePct, hasMicrophone },
    destinations: [ /* ver 3.2 */ ],
    identityCard: { issued: false, reason: '…' },            // bloqueado com motivo, como no vídeo
  };
}
```

- Vitais: ler `viccs-needs` pelo export `needs` (não duplicar estado); saúde de `player.health` como já faz `viccs-needs/server/main.js`.
- Saldo: Galeões via `viccs-economy`/`hmp-banking` (mesma fonte do `hud:meta`); Cristais entram quando o sistema de resgate existir — campo opcional, UI esconde se `null`.
- Voz: reutilizar `buildVoiceConfigPayload`/`voice.js`; volume e PTT são preferência do cliente, mas o hub só **exibe** e oferece atalho para configurações — não grava nada sem passar pelo servidor.
- Cache curto por personagem (ex.: 2 s) + invalidação pelos eventos já ouvidos em `viccs-ui/server/main.js` (`hmp:banking:*`, `hmp:progression:changed`, `hmp:spells:*`, `hmp:inventory:changed`, `viccs:needs:updated`). Nada de polling do CEF.

### 3.2 Registro de destinos (destinations registry)

Generalizar o que hoje é lista fixa em `service.js`: cada resource registra seu destino no hub, como já faz com páginas:

```js
// export novo em viccs-ui: hub.registerDestination({ id, label, icon, group, order,
//   shortcut?, badge?(player)=>number|string|null, available?(player)=>{ok,reason?},
//   action: { type:'page'|'service'|'event', target } })
```

Destinos iniciais (ordem da grade, duas colunas): inventário (`I`, service `inventory`), cartas (badge = não lidas, doc correio), biblioteca (página futura; até existir, bloqueado com motivo), sala precisa (bloqueado/convites, futuro), animações (service `emotes`), duelos (service `duel-accept`, badge quando houver desafio pendente), resgate com Cristais (doc resgate); feitiços (página `spells`), temporada (doc temporada, badge = selo resgatável), álbum de figurinhas (futuro, bloqueado com motivo), livro do aluno (página `classes`/registro escolar), carteira de identidade (bloqueada até emissão — ver 3.4), trocar de personagem (service `characters`), progresso (página nova agregando ofícios/feitiços/escola a partir de quests/spells/classes).

Regras: destino indisponível **continua visível**, esmaecido, com motivo curto (padrão da carteira no vídeo); badge só aparece com número real vindo do servidor; atalho exibido vem do registro, e a tecla continua sendo engolida pelo dono atual (`Game.setKeySwallowed`) — o hub não captura teclas novas.

### 3.3 Eventos (`viccs:{resource}:{ação}`)

| Evento | Direção | Payload / uso |
|---|---|---|
| `viccs:ui:hub:snapshot` | server → client → CEF | payload completo da página inicial ao abrir/atualizar |
| `viccs:ui:hub:openDestination` | CEF → client → server (`Events.onClient`) | `{ destinationId }` — servidor revalida disponibilidade antes de rotear |
| `viccs:ui:hub:badgeChanged` | server interno | resource avisa que seu badge mudou; hub reemite snapshot se aberto |
| `viccs:ui:menuState` / `viccs:ui:overlayClosed` | existentes | sincronizar abertura/fechamento, suprimir nametags, evitar reabertura por `ESC` (regra da skill de UI) |
| `viccs:ui:hub:reportProblem` | CEF → server | abre fluxo de relato (ver 3.5); servidor grava com contexto (personagem, local, timestamp) |

Roteamento: `page` troca a página do livro; `service` reaproveita `open-service`/`handleBookAction` existentes; `event` emite o evento do resource dono (ex.: `viccs:mail:open`, `viccs:crystals:open`, `viccs:season:open`) e fecha/minimiza o livro conforme o painel destino — nunca dois modais focados ao mesmo tempo (foco CEF é exclusivo; ver docs ArcaneMP de WebViews).

### 3.4 Carteira de identidade (item bloqueado → sistema)

Fase 1 (hub): apenas estado `issued:false` + motivo, lido de `viccs-characters` (perfil sem registro ministerial). Fase 2 (fora deste doc): emissão via NPC/quest grava `identity_card_issued_at` no perfil e o destino passa a abrir a ficha ministerial (`sheet`). O hub não decide emissão — só reflete.

### 3.5 Ajuda e relatar problema

Ajuda: página estática do livro (controles, voz, regras resumidas) via `registerPageProvider` do próprio `viccs-ui`. Relatar: formulário curto no CEF (categoria + texto, limite de caracteres), servidor valida, grava em tabela própria (3.6) e audita via `viccs-core` (`audit.record`); rate-limit com `Hmp.rateLimit` como nos demais painéis. Sem anexos na fase 1.

### 3.6 Tabelas / migrations (incrementais, nunca editar migration aplicada)

Stream existente `viccs-ui` está na **version 2** (`viccs_hud_layouts`, `viccs_inventory_layouts`). Nova **version 3** em `viccs-ui/server/database.js`:

```sql
CREATE TABLE IF NOT EXISTS viccs_hub_preferences (
  character_id BIGINT NOT NULL PRIMARY KEY,
  pinned_destinations TEXT NULL,          -- JSON: ordem/favoritos do jogador
  last_destination VARCHAR(64) NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_problem_reports (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT NOT NULL,
  account_id BIGINT NULL,
  category VARCHAR(32) NOT NULL,
  body VARCHAR(1000) NOT NULL,
  location_label VARCHAR(128) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_reports_character (character_id),
  INDEX idx_reports_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Nenhuma tabela nova para o snapshot (é leitura agregada). Identidade: coluna nova só na fase 2, em migration nova do stream `viccs-characters` (hoje version 7 → version 8), nunca editando as anteriores (checksum do `hmp-mysql`).

### 3.7 Assets nativos HL e como obtê-los (guia do repo)

Seguir `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` + `.agent/skills/hl-native-assets-extraction.md` (FModel `GAME_UE4_27` + `.usmap`, Loading Mode All):

- **Ícones da grade e vitais:** preferir os SVGs próprios já em `viccs-ui/ui/assets/hud/` (`action-bag/book/eye/galleons/map/spells/voice/wand`, `vital-health/hunger/mana/thirst`) — coerentes e leves. Para destinos novos (carta, biblioteca, álbum, cristal, temporada), extrair PNG de `Phoenix/Content/UI/Icons/...` (ex.: `mail.png` já existe em `ui/assets/hl/icons/`) via **Export Texture (.png)** com alpha, salvar em `viccs-ui/ui/assets/hl/icons/`, declarar em `files` (`ui/**/*` já cobre) e carregar via `fw://resources/viccs-ui/ui/assets/...`. Sem emoji: só ícone SVG/PNG.
- **Brasões:** `ui/assets/emblemas/*.png` (nome oficial do projeto, nunca `houses/`).
- **Pergaminho/molduras:** `UI/Textures/` e `UI/HUD/` exportados como PNG, ou os ornamentos SVG de `ornaments.js` (cantoneiras `.frame`) — preferir SVG para não pesar o CEF.
- **Sons:** eventos Wwise nativos via `audioCue` do `viccs-ui` (abrir/fechar/clique), caminho `/Game/Audio/...` descoberto no FModel e centralizado em config — nunca hardcoded na lógica; pendência marcada `// TODO [FModel]: extrair de Phoenix/Content/...` com fallback silencioso.

## 4. UI na nova IDV

- Paleta: fundo obsidiana `#0A0808`, bordô profundo `#2B080A` em radiais/secundário, ouro `#D89B35` e ouro claro `#F5D276`; tingimento por casa via `[data-house-theme]` mantido (a casa tinge acentos, não troca a base bordô).
- Tipografia: **Cinzel** nos títulos/rótulos de destino (uppercase, tracking), **Plus Jakarta Sans** no corpo/números (empacotar TTF local em `viccs-ui/ui/fonts/` conforme plano de unificação — hoje o CEF só tem Cinzel+Spectral; Spectral fica como fallback de carta/pergaminho até EB Garamond entrar). Sem fonte remota.
- Componentes: `.frame` com cantoneiras, `--bevel` nos botões, divisor ornamental, barras de vital finas com brilho dourado na ponta, badge circular ouro com número em `#0A0808`, tecla de atalho em chip mono discreto.
- **Contenção (regra inegociável):** grade com `min-width:0` em cada célula, rótulo com ellipsis + `title`, motivo de bloqueio truncado em 2 linhas, coluna de perfil com scroll interno se a altura apertar, painel com `max-width/max-height` e teste obrigatório em **1360×768** e 1920×1080; nenhum texto vazando, nenhum overlap com avatar 3D (o avatar ocupa a coluna de perfil ou some na página inicial — decidir no protótipo, nunca sobrepor a grade).
- Sem `backdrop-filter` (CEF OSR sem GPU — glitch sob Lumos, proibido pela skill de assets/UI); fundos sólidos/translúcidos dos tokens.
- Acessibilidade: alvos ≥44×44px, navegação por teclado (setas/Tab + Enter, `Esc` continua, Q/E troca página), foco visível ouro, `prefers-reduced-motion`.

## 5. Riscos / bugs a evitar

- **Dois modais focados:** abrir destino sem liberar foco/`Hmp.input.controls` do livro trava o jogador; sempre fechar/minimizar o livro antes, com `try/finally` e liberação em `resourceStop` (skill de UI, regra 3).
- **`ESC` reabrindo o livro:** fechar destino com `ESC` não pode reabrir o hub no mesmo aperto — usar `viccs:ui:overlayClosed` e a janela de graça já existente no client.
- **Snapshot velho:** saldo/vitais mudando com hub aberto — reemitir por eventos existentes, não por timer no CEF; badge de cartas/duelos idem.
- **Confiar no cliente:** disponibilidade, badge e saldo são calculados no servidor; `openDestination` revalida (personagem carregado, destino existe, requisito ok) antes de rotear.
- **Teclas concorrentes:** não criar atalho novo sem checar os já engolidos (`I`, `T`, `M`, `V`, `F3`, `F5`, `F8`, `F10`, `Alt`, `Esc`) e os do ArcaneMP nativo; exibir no chip só tecla que realmente funciona.
- **Avatar 3D:** nunca animar o `#hole` com `visible:true`; backdrop do preview atualizado para `#141010`/`#0A0808` (plano de unificação).
- **Nome/local longos:** nome de personagem e local truncam com ellipsis; percentuais sempre 0–100 clampados no servidor.
- **Migration:** version 3 nova no stream `viccs-ui`; não tocar versions 1–2 (checksum).

## 6. Critérios de aceite

1. `Esc` abre o hub com perfil (nome, casa/ano, local, nível/XP), vitais %, Galeões (e Cristais quando existir), voz (estado/tier/PTT) e grade completa de destinos em até 3 s de leitura, em 1360×768 sem overlap/vazamento.
2. Cada destino disponível abre o sistema certo e retorna ao hub ou ao jogo sem prender foco; destino indisponível aparece esmaecido com motivo e não emite evento.
3. Badges (cartas não lidas, duelo pendente, selo de temporada) refletem o servidor e somem após a ação correspondente.
4. Saldo/vitais atualizam com o hub aberto ao receber Galeões/comer, sem reabrir.
5. Relatar problema grava linha em `viccs_problem_reports` com personagem/categoria/texto e confirma na UI; spam é barrado por rate-limit.
6. Nenhum emoji na UI; ícones SVG/PNG; nova IDV aplicada (bordô/ouro, Cinzel + Plus Jakarta Sans locais).
7. Testes do `viccs-ui` (`test/service.test.js`) ganham casos do snapshot/registro e passam; nenhum comportamento atual do livro (páginas, Q/E, avatar, logout) regride.

## 7. Prompt pronto para o Antigravity (Gemini High)

```text
Você é o agente de implementação do Accio (Hogwarts Legacy RP no ArcaneMP 1.18.2 / FW 44.4.0),
rodando em Gemini High. Leia antes de codar: .agent/skills/create-ui-panel.md,
.agent/skills/inter-resource-communication.md, .agent/skills/database-persistence.md,
.agent/skills/hl-native-assets-extraction.md, .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md
e o documento sistemas-futuros/menu-pausa-hub.md. Consulte docs.arcane.mp (WebViews/foco) como fonte
principal de API. Não quebre o back-end existente: o Livro do Jogador (Esc, viccs-ui/ui/book) continua
sendo o hub; você vai redesenhar a página inicial dele e adicionar um registro de destinos.

Tarefa:
1. Server (viccs-ui): crie server/hub-snapshot.js agregando, só no servidor, personagem/casa/ano/local,
   nível/XP/pontos de talento (hmp-progression), vitais (player.health + export needs do viccs-needs),
   Galeões (viccs-economy/hmp-banking; Cristais opcional/null), voz (server/voice.js) e destinos com
   disponibilidade+motivo+badge calculados no servidor. Exporte hub.registerDestination e emita
   viccs:ui:hub:snapshot; trate viccs:ui:hub:openDestination (Events.onClient) revalidando tudo antes
   de rotear para página do livro, serviceTarget existente ou evento do resource dono.
2. Destinos iniciais: inventário(I), cartas(badge não lidas, evento viccs:mail:open), biblioteca(bloqueado
   com motivo), sala precisa(bloqueado/convites), animações(emotes), duelos(duel-accept, badge),
   resgate com Cristais(viccs:crystals:open), feitiços(página spells), temporada(viccs:season:open),
   álbum(bloqueado com motivo), livro do aluno(página classes), carteira de identidade(bloqueada com
   motivo até emissão), trocar de personagem(characters), progresso(página nova). Indisponível continua
   visível e esmaecido, nunca escondido, nunca emite evento.
3. CEF (ui/book): página inicial com perfil à esquerda e grade de destinos em 2 colunas à direita, na nova
   IDV (fundo #0A0808, bordô #2B080A, ouro #D89B35/#F5D276, Cinzel + Plus Jakarta Sans locais, sem emoji,
   só ícones SVG/PNG de ui/assets/hud e ui/assets/hl/icons). Contenção total: min-width:0, ellipsis,
   scroll interno, sem overlap/vazamento em 1360x768 e 1920x1080. Sem backdrop-filter. Alvos >=44px,
   teclado (setas/Tab/Enter/Esc/Q/E), prefers-reduced-motion.
4. Ajuda (página estática) e Relatar problema (form curto, rate-limit, grava em viccs_problem_reports e
   audita via viccs-core). Migration NOVA version 3 no stream viccs-ui (viccs_hub_preferences +
   viccs_problem_reports); nunca edite migrations aplicadas. Prepared statements, utf8mb4, índices.
5. Foco/controles: um modal focado por vez; Hmp.input.controls com owner único e liberação em
   try/finally e resourceStop; viccs:ui:menuState e viccs:ui:overlayClosed sincronizados; ESC do destino
   não reabre o hub. Não crie atalho de tecla novo sem checar I/T/M/V/F3/F5/F8/F10/Alt/Esc.
6. Testes: estenda viccs-ui/test/service.test.js (snapshot, registro, destino bloqueado, badge) e rode a
   suíte do resource. Atualize .agent/context/architecture.md e database_schema.md se o padrão do repo pedir.

Finalização (quando o Paulo pedir o pacote): gere o pacote cumulativo em .agent/vps/updates/<versão>/
seguindo .agent/skills/vps-deploy-and-tuning.md (sem segredos, sem test/, sem .agent/), com
INSTRUCOES_DEPLOY_VPS_<versão>.md (tamanho, SHA-256, passo a passo); se houver mudança em website/,
faça o push do subtree accio_rp_website.git; se houver mudança de launcher/runtime, rode npm run manifest
em launcher/, espelhe o manifesto e gere o .exe do launcher. Não invente estado de deploy: reporte
"pacote compilado; deploy a confirmar" se não houver evidência. Entregue resumo do que mudou, arquivos,
testes rodados e o que ficou bloqueado com motivo.
```
