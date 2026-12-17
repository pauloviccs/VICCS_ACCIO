# Mapa do Mundo (pergaminho, regiões, legenda/filtros e localização)

> Seção **Sistemas Futuros** do dashboard Accio (Hogwarts Legacy RP, ArcaneMP).
> Fontes: vídeo Chronix (frames em `~/workspace/accio-video/frames/`, sheets 01–02),
> repo `~/workspace/repos/VICCS_ACCIO` no commit `57288e2`, skill
> `.agent/skills/worldmap-and-radar-2d.md`, `hl-native-assets-extraction.md`, contexto
> `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`, catálogo cartográfico em
> `server/.agent/scripting/mapa-minimapa-radar/` e docs oficiais ArcaneMP.
> Verificado em 2026-12-17.
> IDV nova obrigatória em toda UI citada: bordô `#0A0808`/`#2B080A`, ouro `#D89B35`/`#F5D276`,
> Cinzel (títulos) + Plus Jakarta Sans (texto/números), sem emoji (só ícones), contenção visual.

## 1. O que o vídeo Chronix mostra (em palavras próprias)

O mapa do Chronix ocupa a tela inteira como uma **folha de pergaminho**: fundo bege envelhecido
com dobras e manchas, sobre o qual o terreno aparece colorido (verde de vegetação, azul de rios
e lagos) recortado no contorno da região, com uma **linha de fronteira avermelhada** desenhando
o limite da área. No topo, uma faixa escura anuncia onde o jogador está ("Perto de Hogsmeade"),
em letras claras sobre placa translúcida. À direita, uma **legenda em cartão de pergaminho**
lista os tipos de marcador com seu símbolo (locais, viagens, missões e afins, na leitura
possível dos itens). Marcadores pequenos pontilham o terreno, uma rosa dos ventos discreta marca
o norte no fundo do pergaminho e, no rodapé, uma barra fina de dicas de controle (mover, zoom,
marcar rota) em texto pequeno.

Leitura de design: é um mapa de **orientação e atmosfera**, não de precisão — o pergaminho manda
no clima, a fronteira da região e o nome do lugar respondem "onde estou", e a legenda curta
ensina os símbolos sem transformar a tela num painel de dados. Comparado aos outros sistemas do
vídeo, é a tela mais diegética: parece um objeto do mundo bruxo aberto na frente do jogador.

## 2. Estado atual do Accio (verificado no repo) — o mapa já existe e é forte

Diferente dos outros três sistemas deste pacote, aqui o Accio **já está à frente** do que o vídeo
mostra em função; o trabalho futuro é de acabamento, descoberta e integração, não de construção.

**Existe e funciona (código):**

- Atlas 2D próprio na tecla **M** (`viccs-ui/ui/worldmap/`: `app.js` 1280 linhas, `projection.js`
  857, `styles.css`, `index.html`), com o mapa 3D nativo (`MapPawn`) bloqueado e fechamento sem
  cair no Livro (Esc) por graça de fechamento (`isCustomWorldMapActive`, `worldMapCloseGraceUntil`).
- **9 mapas medievais 4K** em `viccs-ui/ui/assets/maps/` (Terras Altas, Castelo de Hogwarts,
  4 andares do castelo — subsolo/térreo/salas/torres —, Hogsmeade, Beco Diagonal, masmorra em
  pergaminho) + tiles leves de radar com os mesmos nomes em `assets/maps/radar/`.
- Abas de região dinâmicas (Terras Altas, Castelo, Hogsmeade, Beco Diagonal), seletor de andares
  do castelo, zoom/pan em canvas, rosa dos ventos, escala e coordenadas, centralizar no jogador,
  enquadrar, waypoint pessoal (clique direito marca/remove rota, pílula de rota ativa).
- **Legenda/filtros já superiores aos do vídeo:** busca textual, filtros por categoria com
  contadores (Missões, NPCs, Lojas, Chama de Flu, Locais, Perigos, Casas, Magia, Poções,
  Jogadores), lista de legenda clicável com distância até cada marco, cartão inspetor do marco
  selecionado (categoria, descrição, metadados, marcar rota, teleportar para staff) e
  8 medalhões de blip em `assets/maps/blips/` (quest, shop, travel, danger, landmark, house,
  magic, potion).
- Fontes de marco ao vivo: missões ativas, lojas/locais configurados, NPCs do `viccs-builder`
  via `worldmap-bridge.js` (`viccs:map:npcsUpdated`, também alimenta radar e bússola da HUD com
  alcance/limite configuráveis), jogadores permitidos e blips da staff persistidos em MariaDB
  (`viccs_map_blips` via `viccs-admin`, broadcast `viccs:map:customBlipsUpdated`).
- Projeção mundo↔mapa calibrada e documentada na skill: matriz afim 1:1 em Hogsmeade,
  similaridade conformal no Beco Diagonal, **determinante sempre positivo** (nada de espelhar),
  bússola com norte real (`yawToCompassDeg`, sem offset), resolução de área priorizando
  `LocalPlayer.location()` e desambiguando o "Dungeon" genérico dos mapas customizados, grade
  tática oculta do jogador, layout compacto pensado para 1360×768.

**Diferenças/gaps em relação ao vídeo e ao desenho futuro:**

- **Clima de pergaminho:** o atlas Accio é painel escuro com mapa dentro; o Chronix é a folha
  inteira. Falta a camada diegética opcional (moldura de pergaminho, fronteira de região
  desenhada, placa "onde estou" com nome do lugar) sem perder busca/filtros/inspetor.
- **Localização nomeada:** o Accio sabe a área/mapa e marca "· AQUI" no nível certo, mas não
  mostra uma placa de lugar próximo ("Perto de Hogsmeade", "Floresta Proibida — Clareira das
  Acromântulas") derivada das zonas do `viccs-zones` e dos marcos próximos.
- **Descoberta:** tudo que está configurado aparece para todos; não há "descoberto ao visitar"
  por personagem (marcos de exploração, Chamas de Flu acesas, regiões reveladas), que é o loop
  clássico do jogo base e combina com RP de exploração.
- **Filtros persistentes:** categoria/busca/aba não sobrevivem a fechar e reabrir nem a relog;
  legenda do vídeo é fixa e simples — a do Accio é melhor, mas podia lembrar a preferência.
- **Integração com sistemas futuros:** ofícios (nodes de coleta), talentos e feitiços ainda não
  têm categoria própria de marco (ex.: bancada, veio de minério descoberto, mesa de adivinhação),
  e o waypoint não vira rota no radar/bússola de forma explícita para o jogador.

## 3. Desenho do sistema para o Accio (evolução, não reconstrução)

### 3.1 Camada diegética de pergaminho sobre o atlas atual

- Moldura de folha: borda de pergaminho com cantoneiras da IDV ao redor do viewport do mapa,
  textura sutil nas margens (nunca sobre o terreno a ponto de prejudicar leitura), placa superior
  central com o nome do lugar atual em Cinzel sobre bordô translúcido sólido.
- Fronteiras de região desenhadas no canvas a partir de polígonos config-driven (reaproveitar a
  geometria das zonas do `viccs-zones` quando a zona for região de mapa; linha fina avermelhada
  contida ou ouro envelhecido, com nome da região ao passar o mouse/zoom afastado).
- Legenda-cartão recolhível à direita no modo "pergaminho" para quem quer a tela limpa do vídeo,
  sem remover a barra lateral atual de busca/filtros/lista — são dois modos da mesma tela:
  **Atlas** (completo, padrão) e **Pergaminho** (limpo, legenda curta, só marcos principais).
  Alternância por botão e preferência salva.

### 3.2 Localização nomeada ("onde estou")

- Servidor/cliente resolve o nome do lugar por prioridade: zona nomeada do `viccs-zones` onde o
  jogador está → marco nomeado mais próximo dentro de raio configurável ("Perto de X") → região
  do mapa atual. Atualiza ao trocar de zona/mapa, não a cada frame.
- A mesma placa alimenta o banner de entrada de zona já existente (não duplicar anúncio: banner
  é o evento, placa do mapa é o estado).
- No inspetor e na lista, distância e direção aproximada ("320 m a nordeste") a partir da
  projeção/bússola já calibradas.

### 3.3 Descoberta por personagem

- Marcos marcados como `discoverable` no config/blip só aparecem (no mapa, radar e bússola)
  depois de o personagem chegar perto (raio por categoria) ou interagir; Chama de Flu descoberta
  vira ponto de viagem conhecido, no espírito do jogo base.
- Região não visitada pode aparecer atenuada no modo Pergaminho (véu de pergaminho) e revelar ao
  entrar — efeito visual no canvas, sem esconder marcos de missão ativa (missão sempre visível,
  para ninguém ficar perdido por desenho).
- Descoberta é do servidor: cliente reporta posição já conhecida pelo servidor; quem decide
  "descobriu" é o servidor comparando com a posição autoritativa, nunca um evento "descobri"
  solto do cliente.

### 3.4 Filtros, preferências e integração

- Persistir por personagem: modo (Atlas/Pergaminho), aba/região preferida, categorias ligadas,
  busca não (busca é efêmera). Categorias novas quando os sistemas irmãos existirem: `craft`
  (bancadas/estações de ofício), `resource` (nodes descobertos), reusando medalhões novos no
  mesmo estilo dos 8 atuais.
- Waypoint pessoal também no radar e na bússola da HUD (mesma fonte de verdade), com distância
  viva; rota é direção, não caminho calculado (sem pathfinding prometido).
- Compartilhar marco com grupo/casa fica para depois; se entrar, é evento de servidor com
  consentimento de quem recebe, nunca broadcast aberto de posição.

## 4. Implementação (server-authoritative)

Onde mora: continua em `viccs-ui` (atlas, radar, bússola, `worldmap-bridge.js`) com dados de
`viccs-zones` (zonas/fronteiras), `viccs-builder` (NPCs/lojas), `viccs-admin` (blips da staff) e
`viccs-quests` (missões). `viccs-core` só entra se a preferência/descoberta morar nas tabelas dele;
o desenho abaixo põe as tabelas novas no `viccs-ui`, dono do mapa.

**Eventos** (manter os existentes `viccs:map:npcsUpdated` e `viccs:map:customBlipsUpdated`;
novos no mesmo padrão `viccs:{resource}:{ação}`):

| Direção | Evento | Payload / regra |
|---|---|---|
| servidor → cliente | `viccs:map:place:changed` | `{ placeId, label, nearLabel, regionId }` ao trocar de lugar nomeado |
| servidor → cliente | `viccs:map:discovery:state` | ids descobertos do personagem (carga inicial + delta) |
| servidor → cliente | `viccs:map:discovered` | `{ blipId, label }` para toast discreto "Local descoberto" |
| cliente → servidor | `viccs:map:prefs:update` | `{ mode, regionTab, categories[] }` validado contra o catálogo |
| servidor → cliente | `viccs:map:prefs:state` | preferências efetivas ao abrir o mapa |
| cliente → servidor | `viccs:map:waypoint:set` | `{ mapId, position }` ou `null` — servidor guarda e devolve p/ radar/bússola |

Posição do jogador para descoberta: usar a posição que o servidor já conhece do jogador
(movimento replicado), com checagem em tick espaçado (ex.: a cada 2s, só marcos descobríveis
ainda não descobertos da região atual) — nada de polling do cliente nem de confiar em coordenada
enviada pela UI.

**Migrations incrementais** (novas versões em `mysql.migrate('viccs-ui', …)`, hoje na v2;
não alterar v1/v2):

- **v3** `create viccs_character_map_discoveries`: `character_id`, `blip_id` VARCHAR(96),
  `discovered_at`, PK composta.
- **v4** `create viccs_character_map_prefs`: `character_id` PK, `mode` VARCHAR(16) DEFAULT
  'atlas', `region_tab` VARCHAR(48) NULL, `categories_json` TEXT NULL, `waypoint_json` TEXT NULL,
  `updated_at`.
- Config: polígonos de fronteira e lugares nomeados em `server/data/viccs-worldmaps.example.json`
  (estender o formato atual de mapas), marcos ganham `discoverable`/`discoverRadiusM` opcionais
  (sem campo = visível como hoje, retrocompatível).

**Fases sugeridas:** (1) placa de lugar nomeado + fronteiras de região + modo Pergaminho com
legenda-cartão; (2) preferências persistentes + waypoint no radar/bússola; (3) descoberta por
personagem (marcos e Chamas de Flu) com toast; (4) categorias de ofício/recurso quando os
sistemas irmãos entrarem.

## 5. Assets HL nativos (conforme o guia)

- Mapas atuais são arte própria medieval 4K (não extração direta) e continuam sendo a base;
  tiles de radar idem, mesmos nomes, sem sufixo `-radar`.
- Textura de pergaminho, rosa dos ventos e ornamentos de legenda: referência em
  `Phoenix/Content/UI/Textures/` e `UI/HUD/` via FModel (exportar PNG com alfa para
  `viccs-ui/ui/assets/maps/frame/`), redesenhados na IDV nova; catálogo de regiões/tiles do HL
  em `server/.agent/scripting/mapa-minimapa-radar/context/` continua sendo a referência de
  quais regiões e Chamas de Flu existem no jogo base.
- Medalhões de blip novos (craft/resource): gerar no mesmo estilo dos 8 atuais ou exportar de
  `UI/Icons/` quando houver equivalente; faltante com `// TODO [FModel]: Phoenix/Content/UI/Icons/…`.
- Emblemas de casa sempre de `ui/assets/emblemas/*.png`. Proibido `backdrop-filter` no CEF OSR;
  véu de região não descoberta é preenchimento sólido translúcido no canvas.

## 6. UI na IDV nova

- O pergaminho é a exceção quente da IDV: folha bege contida dentro da moldura bordô
  `#0A0808`/`#2B080A`, placa de lugar e painéis em bordô sólido, filetes e destaques em ouro
  `#D89B35`/`#F5D276`. Não pintar a tela inteira de bege sem moldura — o Accio mantém a
  identidade ao redor da folha.
- Cinzel no nome do lugar, título da região e cabeçalho da legenda; Plus Jakarta Sans em busca,
  filtros, distâncias e dicas. Sem emoji; símbolos de legenda são os medalhões.
- Contenção: fronteira fina, véu suave, legenda curta no modo Pergaminho; o modo Atlas mantém a
  densidade atual sem virar planilha.

## 7. Riscos e bugs prováveis (inclui os já conhecidos da skill do mapa)

- **Projeção espelhada ou bússola girada:** qualquer polígono/placa novo usa a mesma
  `projection.js` com determinante positivo e norte real; testar Hogsmeade (matriz 1:1) e Beco
  Diagonal (similaridade) depois de mexer — fronteira desenhada com outra matemática denuncia o erro.
- **Área errada em mapa customizado** ("Dungeon" genérico, Beco Diagonal no spawn): placa de
  lugar usa a mesma resolução de área do atlas (`resolveEffectiveAreaId`), nunca uma segunda lógica.
- **Mapa nativo vazando** ao fechar (MapPawn) ou Livro abrindo junto: manter graça de fechamento
  e `viccs:ui:overlayClosed`; modo Pergaminho não pode criar um segundo caminho de abertura.
- **Descoberta escondendo o essencial:** missão ativa, loja de quest e Chama de Flu necessária
  para sair de um lugar nunca ficam atrás de descoberta; véu de região não esconde marco de missão.
- **Custo de checagem de descoberta** com muitos marcos/jogadores: tick espaçado, só região
  atual, só não descobertos, índice espacial simples se a lista crescer.
- **Waypoint/posição como vazamento de RP:** waypoint é pessoal; compartilhar posição exige
  consentimento e nunca é padrão. Blip de jogador continua só para quem já é permitido hoje.
- **Performance do canvas 4K** com fronteiras + véu + marcos: desenhar fronteira/véu em camada
  fora de tela reaproveitada por zoom, marcos por cima; medir em 1360×768.

## 8. Critérios de aceite

1. Abrir o mapa (M) mostra placa com o lugar atual correto em Hogsmeade, Castelo (por andar),
   Beco Diagonal e Terras Altas, atualizando ao trocar de zona sem reabrir.
2. Modo Pergaminho exibe folha com fronteira de região, legenda-cartão curta e marcos principais;
   modo Atlas mantém busca, filtros com contadores, lista com distâncias e inspetor como hoje;
   a preferência persiste após relog.
3. Filtros por categoria e aba de região persistem por personagem; busca continua efêmera.
4. Marco descobrível só aparece (mapa/radar/bússola) após o personagem chegar perto, com toast
   "Local descoberto" uma única vez e persistência após relog; missão ativa aparece sempre.
5. Waypoint marcado no mapa aparece no radar e na bússola com distância viva e some ao remover.
6. Nenhuma regressão: projeção sem espelho, bússola com norte real, mapa nativo bloqueado,
   Esc fecha sem abrir o Livro, layout íntegro em 1360×768.
7. UI na IDV nova ao redor da folha (bordô/ouro, Cinzel + Plus Jakarta Sans, sem emoji, sem
   `backdrop-filter`).

## 9. Prompt pronto para o Antigravity

```text
Contexto: servidor Accio (Hogwarts Legacy RP no ArcaneMP), repo VICCS_ACCIO. Leia antes de codar:
.agent/skills/worldmap-and-radar-2d.md (inteira — regras de projeção det > 0, bússola real,
bloqueio do MapPawn, emblemas e tiles de radar), .agent/skills/hl-native-assets-extraction.md e
o catálogo em server/.agent/scripting/mapa-minimapa-radar/context/.
Estado atual: o atlas 2D na tecla M já existe e é forte (viccs-ui/ui/worldmap/, 9 mapas 4K +
radar, abas de região, andares do castelo, busca, filtros com contadores, lista com distâncias,
inspetor, waypoint, NPCs via worldmap-bridge, blips da staff em MariaDB). NÃO reconstrua o mapa;
evolua-o sem regredir projeção, bússola, fechamento ou layout 1360×768.

Tarefa em fases, uma por vez, com testes:
1) Placa de lugar nomeado ("Perto de Hogsmeade") resolvida por zona do viccs-zones -> marco
   próximo -> região, reusando resolveEffectiveAreaId; evento viccs:map:place:changed.
   Fronteiras de região em polígonos config-driven desenhadas no canvas com a mesma
   projection.js. Modo Pergaminho (folha com moldura bordô, legenda-cartão recolhível, marcos
   principais) alternável com o modo Atlas atual.
2) Preferências por personagem: migration v4 em mysql.migrate('viccs-ui')
   (viccs_character_map_prefs: mode, region_tab, categories_json, waypoint_json) sem alterar
   v1/v2; eventos viccs:map:prefs:update/state e viccs:map:waypoint:set; waypoint visível
   também no radar e na bússola da HUD com distância viva.
3) Descoberta por personagem: migration v3 viccs_character_map_discoveries; marcos com
   discoverable/discoverRadiusM opcionais no config (sem campo = visível como hoje); servidor
   decide descoberta pela posição autoritativa em tick espaçado, nunca por evento do cliente;
   viccs:map:discovery:state/discovered com toast discreto. Missão ativa nunca fica oculta.

Regras inegociáveis: server-authoritative para descoberta, preferência e waypoint; eventos no
padrão viccs:{resource}:{ação} com payload JSON, mantendo viccs:map:npcsUpdated e
viccs:map:customBlipsUpdated; migrations incrementais sem reescrever versões; assets conforme
o guia FModel (pergaminho/rosa/ornamentos de Phoenix/Content/UI/Textures e UI/HUD exportados
para viccs-ui/ui/assets/maps/frame/, TODO [FModel] para faltantes, emblemas sempre de
ui/assets/emblemas/, tiles de radar com o mesmo nome do mapa); UI na IDV nova — moldura e
painéis bordô #0A0808/#2B080A, ouro #D89B35/#F5D276, folha de pergaminho contida dentro da
moldura, Cinzel nos títulos/lugar e Plus Jakarta Sans no texto, sem emoji (só medalhões),
sem backdrop-filter no CEF. Ao final de cada fase, liste arquivos mudados, testes rodados e
validações em jogo (placa em cada região, fronteira sem espelho em Hogsmeade/Beco, Esc sem
abrir o Livro, descoberta uma única vez).
```
