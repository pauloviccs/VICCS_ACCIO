# Identidade e Personagem — Sistemas Futuros (Accio)

> Agrupa os atalhos do hub ainda sem sistema fechado: carteira de identidade, trocar de personagem, álbum de figurinhas/colecionáveis, sala precisa, repertório de animações/emotes e duelos. Referência de comportamento: vídeo do Chronix (`~/workspace/accio-video/`, sheets e frames lidos, ex. hub `f0002.jpg`, sala precisa `f0004.jpg`, animações `f0020.jpg`). Descrição em palavras próprias, sem copiar layout, textos ou identidade do Chronix. Destino visual: Nova IDV Accio. Estado do Accio verificado no repo local em 2026-12-17 (leitura de arquivos, sem executar o servidor). Cada subseção é um sistema separável; a ordem sugerida está no fim.

## 1. O que o vídeo mostra (palavras próprias)

- O hub de pausa lista, ao lado do cartão do personagem (nome, casa/ano, nível, percentuais vitais, moeda, voz e chat), uma grade de atalhos em duas colunas. Entre eles, seis interessam aqui:
  - **Carteira de identidade**: atalho presente, mas com aviso de que ainda não foi emitida — a emissão depende de uma mesa/órgão do mundo. Ou seja: identidade é documento diegético obtido em RP, não tela gratuita.
  - **Trocar de personagem**: atalho direto no hub, sem sair do servidor.
  - **Álbum de figurinhas**: coleção própria com entrada no hub, separada do inventário.
  - **Sala precisa**: painel com convites; quem ainda não tem sala lê que todo personagem pode ter uma, concedida por mestres de jogo, missão de RP ou comprada no jogo; quem foi convidado vê a sala de outra pessoa e um botão de visitar.
  - **Repertório de animações**: catálogo grande e buscável de gestos/atividades, com categorias (favoritas, recentes, saudações, reações, sentar e descansar, trabalho, danças, poses de espera, atividades, novas), grade de cartões com prévia, detalhe do gesto (parte do corpo, tipo de execução), botões de reproduzir e de atribuir a uma roda rápida com espaços numerados, tecla da roda e comando de parar a animação. Contador mostra quantas animações existem e paginação organiza o catálogo.
  - **Duelos**: atalho no hub, sem tela mostrada no trecho — existe como destino de primeira classe, não como improviso de combate aberto.
- O padrão comum: tudo que é "do personagem" mora a um clique do hub, com estado honesto (não emitido, sem sala, convidado) em vez de botão morto.

## 2. Estado atual do Accio (verificado no repo)

| Peça | Onde | Estado |
|---|---|---|
| Perfis de personagem | `viccs-characters/server/database.js` (migrations v1–v7) | `viccs_character_profiles`: nome completo, nascimento, origem, sangue, ano, casa, patrono, história, estado de aplicação/revisão, dormitório, exclusão rastreada; `viccs_character_wands`: madeira/núcleo/comprimento/flexibilidade e modelo em jogo |
| Criação/onboarding | `viccs-characters` (client/ui/config) | Código de criação, aplicação aprovada, backdrop de criador, vestes da casa ao selecionar/restaurar, catálogo de varinhas |
| Livro do jogador | `viccs-ui/ui/book/` | Identidade resumida com avatar ao vivo (`AvatarPreview`), casa/ano, atalhos para inventário, ficha/varinha e emotes |
| Colecionáveis | `viccs-ui/server/hl-collectibles.js` | Catálogo HL (lua de demiguise, chave dédala, ficha da casa, página do guia…) com peso/dimensões/raridade/ícone — mas como itens de inventário, não como álbum |
| Zonas/mundo | `viccs-zones`, `viccs-builder` | Resources de zonas e construção/lojas; sala pessoal instanciada não aparece como sistema |
| Feitiços | `viccs-spells` | Magias como resource próprio; duelo regrado (convite, arena, placar) não aparece |
| Sentar/poses | `viccs-ui/server/seating.js`, logout com animações | Há base de animação/pose (sentar, deitar para sair) e botão de emotes no livro; catálogo buscável com roda rápida não está fechado |
| Economia | `viccs-economy` | Galeões com log e anti-exploit — base para comprar sala/figurinha sem inventar moeda |

### Gap real, por subseção

Carteira de identidade não existe como documento apresentável; trocar de personagem não tem fluxo seguro descrito; álbum não existe (colecionável é só item); sala precisa não existe; repertório de animações é parcial (emotes sem catálogo/roda); duelos não têm sistema. Abaixo, cada um com desenho próprio.

---

## 3. Carteira de identidade

**Conceito.** Documento diegético do personagem: nome, casa, ano, nascimento/origem quando fizer sentido revelar, foto/retrato, número de registro e selo de emissão. Emitida em RP (secretaria/Ministério por staff ou NPC com custo e fila), não nasce com o personagem. Antes da emissão, o hub mostra estado "não emitida" e onde emitir — como no vídeo, honestidade de estado.

**Uso.** Mostrar a outro jogador (ele vê o documento, não sua ficha inteira), apresentar a autoridade/porta que exige, comprovar ano/casa sem metagaming de interface. Campos sensíveis (sangue, história) fora da carteira por padrão; o dono escolhe o que a carteira mostra dentro do permitido.

**Implementação.** `viccs-characters` ganha emissão e apresentação; retrato via `Portrait.capture` ou avatar ao vivo em miniatura, conforme doc do ArcaneMP. Servidor monta o documento a partir do perfil (cliente nunca envia os campos), valida distância para mostrar e registra apresentações relevantes (autoridade) sem virar vigilância de RP comum.

Eventos: `viccs:characters:idCardRequest` (emitir/renovar), `viccs:characters:idCardShow` (`{targetPlayerId}`), `viccs:characters:idCardPresented` (servidor→alvo, documento já montado), `viccs:characters:idCardState`.

Migration: `viccs-characters` v8 — `viccs_character_id_cards` (`character_id` PK, `registry_number` único, `issued_at`, `issued_by`, `visible_fields_json`, `revoked_at`). Número de registro gerado no servidor, nunca sequencial previsível demais se virar dado de RP sensível.

**Riscos.** Carteira virar "ficha completa" e matar descoberta em RP; falsificação como mecânica só se a staff quiser (documento falso é sistema próprio, não bug). Retrato desatualizado após troca de visual: recapturar na renovação.

**Aceite.** Sem emissão, hub explica onde emitir; emitida, mostrar a jogador próximo exibe só campos permitidos; revogada deixa de valer na hora; relogar mantém estado.

## 4. Trocar de personagem

**Conceito.** Voltar à seleção e entrar com outro personagem da mesma conta sem fechar o jogo, com o mesmo cuidado de um logout: salvar estado, sair de cena com dignidade, não usar troca como fuga de RP/consequência.

**Regras.** Bloqueado em combate/duelo, em aula com chamada aberta, morto/caído, com troca recente (cooldown configurável) ou em zona restrita — motivo sempre exibido. Troca passa por fade e tela de seleção existente; personagem que sai fica "ausente" no mundo (sem corpo fantasma explorável), conforme o que o framework suportar — confirmar na doc o que acontece com o pawn ao trocar.

**Implementação.** Orquestração no `viccs-core` chamando `viccs-characters` (salvar/restaurar), `viccs-needs`/`viccs-economy` (persistir antes de sair) e `viccs-ui` (fechar views, desfocar, limpar HUD do personagem anterior). Preferências de conta permanecem; estado de personagem não vaza para o outro (inventário, necessidades, casa/tema recarregam do novo).

Eventos: `viccs:core:characterSwitchRequest`, `viccs:core:characterSwitchState` (`{phase: saving|selecting|loading|done|blocked, reason?}`).

Migration: nenhuma obrigatória; se houver cooldown persistente, coluna `last_switch_at` por conta em tabela do `viccs-core`.

**Riscos.** Duplicar item/moeda trocando no meio de transação (bloquear troca com operação econômica/inventário em andamento); HUD/tema do personagem anterior piscando no novo; foco preso na seleção.

**Aceite.** Troca limpa em área segura; bloqueios exibem motivo; nada do personagem A aparece no B; voltar ao A restaura posição/estado salvos.

## 5. Álbum de figurinhas e colecionáveis

**Conceito.** Coleção de longo prazo separada da mochila: figurinhas/cartas de bruxos, criaturas, lugares e feitos da Season, com páginas por tema, repetidas trocáveis e raridade. Colecionável de mundo (lua de demiguise, página do guia) pode alimentar o álbum como registro de descoberta sem sair do inventário — duas leituras do mesmo feito.

**Obtenção.** Pacotes comprados com Galeões, recompensa de aula/quest, troca entre jogadores, eventos da Season. Servidor sorteia conteúdo do pacote (cliente nunca sorteia), com tabela de raridade em config e log de abertura para auditoria.

**Implementação.** Novo módulo no `viccs-ui` (apresentação) com autoridade no servidor; catálogo em config (id, tema, raridade, arte). Arte: retratos/ícones nativos HL extraídos via FModel (`UI/Icons/Beasts`, retratos) ou arte própria na IDV para figurinha do Accio; moldura de carta em CSS bordô/ouro, sem emoji. Repetida vira item trocável ou essência para completar página — decidir uma economia só, simples.

Eventos: `viccs:ui:albumState`, `viccs:ui:albumOpenPack` (`{packId}`), `viccs:ui:albumTradeOffer/Accept` (troca atômica como entregar item), `viccs:ui:albumPageComplete` (recompensa de página, se houver).

Migrations: `viccs_album_owned` (`character_id`, `sticker_id`, `count`, PK composta), `viccs_album_packs_log` (aberturas). Catálogo fora do banco, em config versionada.

**Riscos.** Álbum virar caça-níquel disfarçada (pacote pago com moeda premium exige decisão explícita da staff e transparência de chances); inflação de repetidas sem destino; arte sem direito/origem clara — usar asset nativo do jogo ou arte própria, nunca imagem baixada sem registro.

**Aceite.** Abrir pacote credita figurinhas uma única vez mesmo com clique duplo; repetida conta certo; troca é atômica; página completa é reconhecida; álbum não ocupa peso/grade da mochila.

## 6. Sala precisa

**Conceito.** Espaço pessoal instanciado por personagem, obtido por concessão de mestre/staff, missão de RP ou compra com Galeões — três portas, um registro. Dono convida; convidado visita; dono pode revogar. Estado honesto no hub: sem sala (como obter), com sala (entrar, convites), convidado (visitar quem convidou).

**Implementação.** Instância em mundo virtual/área separada usando o que `viccs-zones`/framework oferecerem para isolamento — confirmar na doc limites de virtual world, portas e persistência de props antes de prometer decoração livre. Começar contido: sala padrão com variações de tema por casa, poucos pontos de decoração com props nativos mapeados, sem editor livre na v1. Entrada/saída por ponto diegético (porta/parede) + atalho no hub; saída devolve ao ponto de origem salvo no servidor.

Eventos: `viccs:zones:roomState`, `viccs:zones:roomEnter/Leave`, `viccs:zones:roomInvite/Revoke`, `viccs:zones:roomVisit` (`{ownerCharacterId}` — servidor valida convite vigente).

Migrations: `viccs_rooms` (`owner_character_id` PK, `theme`, `acquired_via`, `created_at`), `viccs_room_invites` (dono, convidado, expira em), `viccs_room_decor` (pontos ocupados) se decoração entrar.

**Riscos.** Sala como esconderijo de consequência de RP (regra de entrada em perseguição/combate é decisão de staff, registrada); convite eterno esquecido (expiração padrão); custo de instâncias simultâneas (teto e reaproveitamento); decoração com prop não mapeado quebrando a cena (só catálogo confirmado).

**Aceite.** Sem sala, hub explica as três vias; convidado entra e sai no ponto certo; revogar expulsa na próxima entrada (ou na hora, se a regra for essa); dono reloga e a sala continua dele.

## 7. Repertório de animações e emotes

**Conceito.** Catálogo buscável de gestos, poses e atividades com categorias, favoritas, recentes, prévia, reprodução no personagem e roda rápida atribuível — a peça mais "usável todo dia" deste arquivo. Animação é linguagem de RP: sentar, ler, acenar, reverência de duelo, trabalhar.

**Implementação.** Catálogo em config: id, nome PT-BR, categoria, clip nativo (`/Game/Animation/...` confirmado, nunca chute), parte do corpo, loop ou execução única, pode andar ou trava movimento, prévia (ícone nativo ou captura). Reproduzir valida contexto no servidor (morto, em duelo, sentado, carregando) e sincroniza para quem está perto pelo mecanismo do framework; parar é sempre possível e imediato. Roda rápida: 8 espaços como a de itens, tecla segurada sem foco, favoritas/recentes por jogador.

Prévia sem custo: ícone/cartão estático no catálogo; prévia animada só no detalhe, com `AvatarPreview.play` no retângulo transparente e `backdrop.match` — um preview por vez, sem animar o `#hole`.

Eventos: `viccs:ui:emotesState` (catálogo permitido + favoritas/recentes/roda), `viccs:ui:emotePlay` (`{emoteId}`), `viccs:ui:emoteStop`, `viccs:ui:emoteWheelAssign`.

Migrations: `viccs_emote_prefs` (`character_id`, favoritas/roda em JSON versionado, recentes com teto). Catálogo fora do banco.

**Riscos.** Clip que trava o personagem (todo emote tem saída testada: mover, parar, tomar dano); emote usado para atravessar parede/ganhar vantagem (trava de movimento declarada por clip e validada); catálogo gigante sem busca decente vira enfeite — busca por nome/categoria desde a v1, como no vídeo.

**Aceite.** Buscar, favoritar, atribuir à roda e reproduzir pela roda funcionam; parar é imediato; emote em loop não impede sair; outro jogador perto vê a animação sincronizada.

## 8. Duelos

**Conceito.** Confronto regrado entre dois bruxos: convite, aceite, área/ritual de início (reverência), regras da casa de duelo (feitiços permitidos, sem itens ou com itens declarados), fim por rendição/queda/tempo, registro de resultado. Duelo é esporte e aula, não PvP aberto com outro nome.

**Implementação.** Máquina de estados no servidor (`viccs-spells` + `viccs-core`): `convidado → aceito → posicionando → lutando → encerrado`. Servidor valida feitiço permitido, distância de arena, vida/escudo de duelo separados do estado de mundo (sair do duelo restaura, sem morte real salvo regra explícita da Season), e interferência de terceiros (espectador não acerta duelista). Placar e histórico por personagem; ranking só se a staff quiser competição permanente.

Eventos: `viccs:spells:duelInvite/Accept/Decline`, `viccs:spells:duelState` (fase, vida de duelo, tempo), `viccs:spells:duelEnd` (vencedor, motivo), `viccs:spells:duelForfeit`.

Migrations: `viccs_duels_log` (participantes, vencedor, motivo, duração, regras) para histórico/auditoria; estado vivo em memória do servidor, nunca no cliente.

**Riscos.** Duelo como farm de recompensa entre contas combinadas (recompensa modesta/cooldown entre os mesmos oponentes); feitiço fora da lista vazando por outro caminho de lançamento (validar no servidor em todo cast durante o duelo); espectador griefando (isolamento de dano); voz para feitiço dando vantagem (mesmo tempo de conjuração que tecla, ver `configuracoes-chat-voz.md`).

**Aceite.** Convite/aceite/recusa funcionam à distância de RP; feitiço proibido é recusado com motivo; fim restaura estado de mundo; resultado fica registrado; terceiro não interfere.

---

## 9. UI comum na Nova IDV e regras do ArcaneMP

- Hub e painéis na base `#0A0808`, ouro `#D89B35`/`#F5D276`, Cinzel nos títulos, Plus Jakarta Sans no corpo, tema por casa tingindo acentos. Documento de identidade e páginas de álbum podem usar pergaminho diegético (`#f6eedc`→`#eadbc0`, EB Garamond + Cinzel) como as cartas já fazem — pergaminho é exceção diegética, não fundo padrão.
- Sem emoji: ícones SVG de traço ou PNG nativo HL. Estado vazio sempre explica o próximo passo (emitir, obter sala, treinar), nunca botão morto.
- Views focadas (álbum, repertório, carteira) seguem as docs: recebem todo input inclusive Esc, keybinds não disparam, fechamento pede ao cliente. Rodas rápidas (emotes/itens) são overlay sem foco enquanto a tecla está segurada.
- CEF sem GPU: catálogos grandes com lista virtualizada/paginada e teto de nós; `AvatarPreview` um por vez, `backdrop.match: true`, `#hole` sem animação enquanto visível; arquivos em `files` do manifest, `fw://resources/...`, fontes locais.
- Assets de mundo (clips de animação, props da sala, VFX de duelo) por caminho `/Game/<pasta>/<Nome>.<Nome>` confirmado via FModel/catálogo; pendência marcada no catálogo, nunca caminho inventado em código.

## 10. Ordem sugerida e dependências

1. **Repertório de animações** — uso diário, sem economia, reaproveita emotes/poses existentes.
2. **Carteira de identidade** — pequena, diegética, usa perfil que já existe.
3. **Trocar de personagem** — depende de salvar/restaurar confiável de todos os resources; fazer quando inventário/economia estiverem estáveis.
4. **Álbum** — depende de decisão de economia (pacote, repetida, recompensa).
5. **Sala precisa** — depende de confirmar instanciamento no framework e regra de RP.
6. **Duelos** — depende de feitiços estáveis e regra de arena aprovada pela staff.

## 11. Prompt para o Antigravity

```text
Contexto: Accio Roleplay (Hogwarts Legacy RP no ArcaneMP). Leia antes de codar:
- server/resources/viccs-characters/ (database v1-v7, config)
- server/resources/viccs-ui/ (book, hl-collectibles, seating)
- .agent/skills/visual-consistency-and-magic-motion.md
- .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md
- Docs oficiais: https://docs.arcane.mp (Web views, Avatar preview, Portrait)
- Este arquivo: sistemas-futuros/identidade-personagem.md

Tarefa: implementar UMA subseção por vez, nesta ordem, parando para minha
aprovação entre elas: 1) repertório de animações com busca/categorias/
favoritas/roda rápida; 2) carteira de identidade emitida em RP; 3) trocar de
personagem com bloqueios e salvamento completo; 4) álbum de figurinhas com
sorteio no servidor; 5) sala precisa com convites; 6) duelos regrados.
Regras: servidor autoritativo em tudo (documento, sorteio, convite, duelo);
eventos viccs:{resource}:{ação} como no arquivo; migrations aditivas
mysql.migrate; clips/props só com caminho /Game/... confirmado, pendência
marcada no catálogo. UI Nova IDV: #0A0808, ouro #D89B35/#F5D276, Cinzel +
Plus Jakarta Sans, pergaminho só diegético, sem emoji, tema por casa.
CEF sem GPU, foco conforme as docs, AvatarPreview com backdrop.match.
Não implemente falsificação de documento, pacote pago com moeda premium nem
ranking de duelos sem eu aprovar explicitamente.
```
