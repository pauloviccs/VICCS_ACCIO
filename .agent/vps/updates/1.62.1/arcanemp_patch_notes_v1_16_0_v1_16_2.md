# ArcaneMP — Patch Notes (v1.16.0 – v1.16.2)

---

## ArcaneMP v1.16.0

> **Aviso Importante:** Jogadores e proprietários de servidores devem atualizar para a versão `v1.16.0`.
> 
> **Patch do Jogo:** O ArcaneMP agora roda na atualização de dezembro de 2026 da Steam de *Hogwarts Legacy* (`1.0.2206568`).

### Changes (Mudanças)
* **Otimização de Multidões:** Multidões grandes rodam muito melhor. Em um teste com 300 jogadores em Hogsmeade, o *frame time* caiu de cerca de $36\text{ ms}$ para aproximadamente $18\text{ ms}$. Jogadores distantes e fora do campo de visão animam com menos frequência, e apenas os mais próximos projetam sombras e simulam física de tecido.
* **Carregamento de Jogadores:** Outros jogadores agora aparecem dos mais próximos para os mais distantes e permanecem ocultos até que suas roupas sejam carregadas, evitando que pisquem com o traje padrão.
* **Movimentação Suave:** Outros jogadores se movem com mais fluidez, viram de forma mais natural e desaceleram suavemente até parar quando há perda de pacotes.
* **Cache de Proximidade:** Quando um jogador sai do alcance e retorna dentro de $45\text{ segundos}$, seu personagem reaparece imediatamente em vez de carregar novamente.
* **Distância de Renderização:** Jogadores agora são exibidos em um raio de $200\text{ m}$ em vez de $500\text{ m}$. NPCs e objetos do mundo continuam aparecendo a $500\text{ m}$.
* **Interação com Assentos:** Agora é possível sentar-se nas cadeiras, bancos, sofás e poltronas do jogo usando as próprias animações nativas. Pressione `F` para levantar. Não é possível lançar feitiços enquanto estiver sentado.
* **Portas das Salas Comunais:** Quando você abre a entrada da sua sala comunal, outros jogadores também a veem abrir.
* **Marcadores no Mapa:** Marcadores colocados por um servidor agora aparecem nos mapas do mundo aberto (*overland*), do castelo e de Hogsmeade, acompanhados de rótulos.
* **Feitiços Bloqueados:** Um feitiço bloqueado pelo servidor agora falha exibindo o som e a animação nativos de falha de conjuração.
* **Compatibilidade com Frame Generation:** O chat e os menus agora funcionam com a geração de quadros (*Frame Generation*) do DLSS e FSR ativada, sem cintilação (*flickering*).
* **Skin Cache:** O *skin cache* padrão agora é de $1\text{ GB}$, fazendo com que os personagens não sejam mais renderizados em partes em multidões de cerca de $50$ ou mais jogadores.

### Fixes (Correções)
* Corrigido um travamento (*crash*) ao aterrissar para jogadores que definiram `p.ClothPhysics=0` no arquivo `Engine.ini`.
* Corrigido um travamento após a morte de uma criatura montada.
* Corrigido um problema em que a aparência era construída no tipo de corpo errado após alterar o visual.
* Corrigido um problema em que os testes de roupas no criador de personagens eram exibidos para outros jogadores antes da confirmação.
* Corrigido o estado do capuz não correspondendo ao capuz do equipamento vestido.
* Corrigidos os controles deslizantes de tamanho de cabeça, mãos e pés que não estavam sendo aplicados ao seu próprio personagem.
* Corrigido um erro em que a varinha de outro jogador era renderizada até $10$ vezes maior após ele alterar seu tamanho.
* Corrigido um problema em que um montador permanecia invisível após ser exibido novamente.
* Corrigida a incapacidade de andar após manter uma pose de *emote* por vários minutos.
* Corrigido o fechamento da boca entre as palavras durante o chat de voz.
* Corrigido o *push-to-talk* que não funcionava enquanto um painel de menu estava em foco.
* Corrigidos cadeados que reapareciam no lugar errado em algumas portas trancadas novamente.

### Breaking Scripting Changes (Mudanças de Script Incompatíveis)
* `World.suppressLoot` e `World.lootSuppressed` foram removidos. Em vez disso, recuse saques (*loot*) a partir de um script de cliente usando o novo evento `worldLootRequest`.
* Chamadas exclusivas de depuração (*debug*) em `Blips`, `Races`, `Portrait`, `Spells` e `World` agora começam com um sublinhado (*underscore*), como `Blips._setHud`.

### For Server Creators (Para Criadores de Servidores)
* **Props e Cosméticos:** Os jogadores podem segurar até $6$ objetos (*props*) ao mesmo tempo, cada um com sua própria escala e materiais. Slots cosméticos permitem que os jogadores usem equipamentos ou malhas extras por cima de seus trajes.
* **Encantamentos por Voz:** Scripts de cliente podem ouvir nomes de feitiços falados no próprio microfone de chat de voz do jogador. Seu script decide o que cada palavra faz.
* **Novos Recursos:** Moderação (banimentos, expulsões com motivo, congelamentos e registro de ações da equipe) e assentos (*seats*). O recurso `roles` agora conta com hierarquias (*ranks*) e poderes.
* **Loot:** `worldLootRequest` pode recusar baús do jogo, bolsas, pilhas de Nuques (*Knut stacks*) e pedras da lua (*moonstones*).
* **Mundo e Santuário:** Mantenha entradas de salas comunais abertas ou fechadas, silencie sons do jogo pelo nome com `Audio.setMutedEvents` e desative vasos de plantas, estações de poções e o Tear Encantado da Sala Precisa por tipo.
* **Controle do Jogador:** Desative a conjuração e a mira, bloqueie uma tecla nativa para que não seja capturada pelo jogo e reproduza os ataques nativos de uma forma animal.
* **Outras Adições:** `Camera.worldToScreen` e `Camera.screenToRay`, avisos de interação que seguem uma entidade em movimento, o alvo da conjuração em `playerSpellCast` e fontes personalizadas em rótulos de texto no mundo. `NPC.create` agora aceita inimigos modificados (*modded*), e o saque de abates (*kill loot*) pode nomear itens modificados.

---

## ArcaneMP v1.16.1

### Changes (Mudanças)
* O ArcaneMP agora oferece suporte ao patch de dezembro de 2026 de *Hogwarts Legacy* na Epic Games Store (versão `1.0.2206568`). Jogadores da Epic precisam atualizar o *Hogwarts Legacy* para esta versão para jogar. A versão anterior da Epic não é mais suportada.

### Fixes (Correções)
* Corrigido um problema em que outros jogadores andavam em câmera lenta. Isso podia ocorrer após as alterações da `v1.16.0` em grandes grupos de jogadores.
* Corrigido um travamento do jogo introduzido na `v1.16.0`, que podia acontecer quando o personagem de outro jogador usava uma habilidade que o fazia virar a cabeça em direção a algo.

---

## ArcaneMP v1.16.2

> Esta atualização corrige portas, jogadores afundando no chão e diversos travamentos (*crashes*).

### Fixes (Correções)

#### Outros Jogadores
* As portas voltam a abrir quando outro jogador passa por elas. Desde a última atualização, uma porta permanecia fechada na sua tela, a menos que você mesmo a abrisse.
* Outros jogadores não afundam mais no chão enquanto saltam obstáculos, escalam, usam escadas ou nadam (anteriormente podiam aparecer até $60\text{ cm}$ abaixo do nível correto).
* Outros jogadores agora pisam no chão conforme a visão do seu jogo, incluindo em escadas e sobre pequenos vãos.
* Em uma multidão, um jogador próximo ao limite de corpos totalmente animados agora aguarda $4\text{ segundos}$ antes de mudar para a animação mais leve. Em um Salão Principal lotado, esses jogadores alternavam centenas de vezes por minuto, e alguns acabavam afundando no chão.
* O tamanho da sua própria colisão não permanece mais reduzido caso você ressuscite (*respawn*) ou mude de forma no meio de um salto, escalada, escada ou nado.

#### Vassouras
* Vassouras com modelo em escala reduzida, como as vassouras de dragão, agora mantêm seu tamanho. Elas estavam sendo esticadas de volta ao tamanho original a cada quadro (*frame*), junto com quem as montava.

#### Travamentos (Crashes)
* Corrigido um travamento na inicialização na versão Steam, causado pela verificação da Steam no inicializador (*launcher*).
* Corrigido um travamento na inicialização enquanto o jogo preparava seus *shaders*.
* Corrigido um travamento ao desconectar enquanto o jogo ainda estava carregando seus ativos iniciais (*startup assets*).
* Corrigido um travamento após viajar ou desconectar depois que uma corrida redimensionava partes do mundo.
* Corrigido um travamento na movimentação do personagem após a configuração de animação de um personagem ser substituída.
* Corrigido um travamento quando um script usava um objeto de jogo que já havia sido removido pelo próprio jogo.

### Changes (Mudanças)
* Os relatórios de travamento (*crash reports*) agora incluem o uso de memória no momento da falha e o despejo da GPU (*GPU dump*) para travamentos gráficos, ajudando a diferenciar falhas por falta de memória de outros tipos.
* Os registros (*logs*) do cliente e do servidor estão mais curtos. Mensagens rotineiras de inicialização e carregamento foram removidas, e as verificações de inventário e alvo de feitiços são registradas apenas quando algo falha.