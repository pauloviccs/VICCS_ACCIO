# Contexto Técnico: Ecossistema Chronix, Assets Nativos e Arquitetura ArcaneMP

Este documento serve como base de conhecimento técnico para o desenvolvimento de scripts, interfaces (NUI/WebViews), sistemas de RPG e integração de assets nativos de *Hogwarts Legacy* no **ArcaneMP** (MafiaHub Framework), tomando como referência a arquitetura e identidade visual do servidor **[BR] CHRONIX by Forge** (analisado no vídeo de referência `Rzxs_L5-wR4`, 07m53s).

---

## 1. Como Extrair e Explorar Assets Nativos de *Hogwarts Legacy*

O **ArcaneMP** executa diretamente sobre o motor do *Hogwarts Legacy* (**Unreal Engine 4.27.2** customizada pela Avalanche Software). Isso significa que **todos os assets já instalados no cliente do jogador** (modelos 3D, sistemas de partículas Niagara, efeitos sonoros Wwise e texturas de UI) podem ser instanciados nativamente via código sem precisar ser baixados pelo jogador, bastando apontar o **Asset Path** correto da Unreal Engine.

### 1.1. Ferramentas Necessárias (Pipeline de Extração)

1. **FModel** (`https://fmodel.app` / `github.com/4sval/FModel`):
   * Ferramenta principal para inspecionar os arquivos `.pak`, `.utoc` e `.ucas` localizados em `Hogwarts Legacy\Phoenix\Content\Paks\`.
   * **Configuração no FModel:**
     * Selecione o diretório do jogo e a versão da engine `GAME_UE4_27` (ou o preset específico `Hogwarts Legacy`).
     * Configure o arquivo de mapeamento (`.usmap`), facilmente obtido nos repositórios da comunidade de modding de *Hogwarts Legacy* (NexusMods / `modding.wiki`), para ler propriedades serializadas de Blueprints e DataTables.
     * Exporte texturas `.uasset` diretamente como `.png` ou `.dds` para uso nas interfaces HTML/CSS (WebViews).
2. **Repositórios e Fontes Comunitárias de Assets & Dados:**
   * **Documentação Oficial ArcaneMP (`github.com/arcane-mp/docs` & `docs.arcane.mp`):** Contém os contratos TypeScript oficiais (`Client API` e `Server API`) que definem as assinaturas exatas para instanciar Props, VFX, Áudio e WebViews.
   * **Template Oficial (`github.com/arcane-mp/foundations`):** Estrutura base em TypeScript com tipagem para ambientes `server` e `client`.
   * **Catálogo de Ícones (`github.com/denizwp/hogwarts-icons`):** Repositório open-source com ícones extraídos de *Hogwarts Legacy* prontos para uso web.
   * **Modding Wiki (`modding.wiki/en/hogwartslegacy`):** Documentação sobre a estrutura interna de pastas `/Game/`, tabelas `PhoenixShipData.sqlite` e convenções de nomes da Avalanche.

### 1.2. Mapeamento de Diretórios Internos (`/Game/...`)

Ao navegar pelo **FModel**, o diretório raiz `Phoenix/Content/` corresponde ao prefixo `/Game/` exigido pelas APIs do ArcaneMP. Note o padrão da Unreal Engine: o caminho de um asset exige o nome do pacote seguido de ponto e o nome do objeto (ex.: `/Game/Pasta/NomeDoAsset.NomeDoAsset`).

| Categoria de Asset | Caminho Base no FModel (`Phoenix/Content/...`) | Como Usar no ArcaneMP |
| :--- | :--- | :--- |
| **Ícones e Texturas de UI** | `UI/Icons/...` (Spells, Gear, Potions, Beasts, Talents, Houses) | Exportar via FModel como `.png` e hospedar nos arquivos estáticos da `WebView` (`client/html/assets/...`). |
| **Molduras, Pergaminhos e Ornamentos** | `UI/Textures/...` e `UI/HUD/...` | Exportar como `.png` com canal Alpha para criar bordas douradas, fundos de pergaminho e divisores estilo *Field Guide*. |
| **Tipografia Temática** | `UI/Fonts/...` | Extrair `.ttf`/`.otf` ou usar equivalentes web gratuitos (*Cinzel*, *Cormorant Garamond*, *Crimson Text*) via `@font-face` na WebView. |
| **Modelos 3D (Props / Meshes)** | `Environment/...`, `Props/...`, `Gameplay/...` | Referenciar diretamente via path na API de Props/Blueprints (ex.: `/Game/Gameplay/BroomRaces/Blueprints/BP_RaceRing`). |
| **Partículas e Magias (VFX Niagara)** | `VFX/...` (ex.: `/Game/VFX/.../VFX_NS_Nome.VFX_NS_Nome`) | Instanciar no mundo ou anexar a sockets do personagem/varinha via API `Fx` (Server ou Client). |
| **Efeitos Sonoros (Audio)** | `Audio/...` / eventos Wwise e SoundCues | Disparar via API `Audio` no Client para feedbacks de clique na UI, abertura de menus, moedas e magias. |
| **Animações e Emotes** | `Animation/...` | Reproduzir no personagem local ou em previews de avatar via API `Character` / `AvatarPreview`. |

---

## 2. Análise Frame a Frame do Ecossistema Chronix (`Rzxs_L5-wR4`)

A análise detalhada dos 7m53s do vídeo revela uma arquitetura de servidor **Roleplay Imersivo (Hogwarts RP)** dividida em módulos interconectados que combinam a estética oficial do *Guia de Campo (Field Guide)* de *Hogwarts Legacy* com mecânicas de progressão, economia e socialização típicas de servidores RP modernos.

### 2.1. Identidade Visual e Design System (NUI / WebView)

* **Paleta de Cores:**
  * Fundos translúcidos escuros em azul-ardósia profundo / obsidiana (`rgba(14, 18, 26, 0.88)` a `#12161F`) com efeito `backdrop-filter: blur()`.
  * Acentos metálicos em **Ouro Envelhecido / Latão** (`#C8A86B`, `#DFC07D`) para bordas finas (`1px solid`), cantoneiras ornamentais e estados ativos.
  * Tipografia serifada clássica para títulos e cabeçalhos (*Cinzel* / *Garamond*) combinada com sans-serif limpa de alta legibilidade para descrições, valores e chats.
  * Cores semânticas das Casas para badges, bordas de perfil e rankings: Grifinória (`#740001` / `#D3A625`), Sonserina (`#1A472A` / `#AAAAAA`), Corvinal (`#0E1A40` / `#946B2D`), Lufa-Lufa (`#ECB939` / `#372E29`).
* **Padrão de Componentes UI:**
  * Slots quadrados/losangulares inspirados nos slots de equipamentos e feitiços do jogo base.
  * Barras de progresso finas com brilho dourado nas extremidades.
  * Tooltips flutuantes ao passar o mouse sobre itens/magias exibindo raridade, descrição lore-friendly e atributos.

---

### 2.2. Listagem Completa dos Sistemas Identificados no Vídeo

#### A. Sistema de HUD & Sobreposição de Tela (Always-On HUD)
1. **Indicadores de Status do Personagem (Canto Inferior Direito):**
   * Barras/ícones minimalistas para Vitalidade (HP), Energia/Fôlego, Fome e Sede (mecânicas clássicas de sobrevivência/RP adaptadas com ícones temáticos).
   * Roda/Slots ativos de feitiços equipados (1 a 4) espelhando o layout nativo do *Hogwarts Legacy*, permitindo alternância rápida de conjuntos (*Spell Sets*).
2. **Minimapa e Bússola Circular (Canto Inferior Esquerdo):**
   * Minimapa circular com moldura dourada ornamental, indicador de direção do jogador, blips dinâmicos para lojas, salas comunais, pontos de aula, NPCs de missão e jogadores próximos.
3. **Status de Ambiente, Relógio RP e Economia (Canto Superior Direito):**
   * Exibição do horário in-game (ciclo dia/noite sincronizado), clima atual, saldo em **Galeões / Sicles / Nuques** e identificador do personagem (ID / Nome RP / Casa).
4. **Chat RP & Log de Ações (Canto Superior Esquerdo):**
   * Caixa de chat estilizada com abas/prefixos de comando (`/me`, `/do`, `/gritar`, `/sussurrar`, `/ooc`, `/coruja`), suporte a mensagens de proximidade e notificações de sistema com ícones.
5. **Nametags 3D & Indicador de Voz (Sobre os Jogadores):**
   * Exibição limpa acima da cabeça com Nome do Personagem (ou "Desconhecido" / ID antes de se apresentar), emblema da Casa/Ano letivo e indicador visual dinâmico quando o jogador ativa o microfone (*Voice Chat* por proximidade).

#### B. Sistema de Criação e Personalização de Personagem (Character Creator)
* **Câmera Interativa & Avatar Preview:** Uso da API de câmera do ArcaneMP (`Camera` / `CreatorPreview`) posicionando o personagem em ambiente iluminado com rotação 360° e zoom rosto/corpo.
* **Customização Modular:** Seleção de gênero/corpo, predefinições faciais, tom de pele, penteados, cor de cabelo, olhos, cicatrizes/sardas e escolha inicial de origem/idade bruxa.
* **Seleção de Varinha (Olivaras / Onboarding):** Interface dedicada para escolher madeira, núcleo (Pena de Fênix, Corda de Coração de Dragão, Pelo de Unicórnio), comprimento e flexibilidade, refletindo no modelo/efeito da varinha equipada.

#### C. Sistema de Inventário, Mochila e Equipamentos (Gear & Bag)
* **Grid de Inventário com Peso/Capacidade:** Interface modal centralizada dividida entre o boneco/slots equipados à esquerda (Chapéu, Óculos, Capa/Manto, Uniforme/Traje, Luvas, Cachecol, Varinha, Vassoura) e o grid de itens à direita.
* **Categorização e Filtros:** Abas para Todos, Vestimentas, Poções, Ingredientes/Plantas, Livros/Pergaminhos e Itens de Missão, utilizando diretamente os ícones extraídos de `UI/Icons/Gear` e `UI/Icons/Potions`.
* **Ações de Item:** Menu contextual ou botões para *Usar/Equipar*, *Dropar no chão* (instanciando um Prop 3D interativo no mundo via `WorldLoot` / `Props`) e *Entregar para jogador próximo*.

#### D. Sistema de Grimório, Feitiços e Aprendizado (Spellbook & Loadout)
* **Catálogo de Magias por Categoria:** Organização por cores/tipos exatamente como no jogo original:
  * **Controle** (Amarelo — *Levioso*, *Arresto Momentum*, *Glacius*, *Transformation*)
  * **Força** (Roxo — *Accio*, *Depulso*, *Descendo*, *Flipendo*)
  * **Dano** (Vermelho — *Incendio*, *Confringo*, *Diffindo*, *Expelliarmus*, *Bombarda*)
  * **Utilidade / Transfiguração** (Azul/Verde — *Lumos*, *Reparo*, *Wingardium Leviosa*, *Disillusionment*)
  * **Maldições Imperdoáveis** (Verde Escuro — bloqueadas por progressão/alinhamento RP)
* **Desbloqueio Progressivo:** Feitiços bloqueados aparecem acinzentados com ícone de cadeado, exigindo participação em aulas, leitura de tomos ou nível de ano letivo para serem liberados e arrastados para os slots de conjuração.

#### E. Sistema Escolar, Casas e Taça das Casas (Hogwarts Academy & House Cup)
* **Cerimônia / Seleção de Casa:** Definição de vínculo com Grifinória, Sonserina, Corvinal ou Lufa-Lufa, restringindo o acesso físico às **Salas Comunais** (portas/passagens configuradas via `Doors` / `Gates` verificando a Casa do jogador).
* **Placar da Taça das Casas (House Points):** Interface/HUD que exibe a pontuação em tempo real das quatro casas, permitindo que jogadores com cargo de *Professor*, *Monitor* ou *Diretor* adicionem ou removam pontos com justificativa anunciada no servidor.
* **Sistema de Aulas e Profissões:** Quadros de horários/chamadas, bancadas de **Poções** (`Brewing`), estufas de **Herbologia** (`Herbology`) e duelos supervisionados, recompensando os alunos com XP acadêmico e pontos de Casa.

#### F. Sistema de Interação Contextual no Mundo (World Prompts & Props)
* **Prompts de Proximidade (`[E]` / `[F]`):** Indicadores diegéticos limpos na tela ao se aproximar de portas trancadas (exigindo *Alohomora* ou chave), cadeiras/bancos (`LevelSeat`), caldeirões, baús de loot, NPCs comerciantes e quadros de avisos.
* **Lojas e Comércio Bruxo (Hogsmeade / Beco Diagonal):** Interfaces de compra e venda categorizadas (Dedo-de-Mel, Zonko's, Madame Malkin, Botica J. Pippin) com pré-visualização de preço em Galeões e estoque.
* **Montarias e Vassouras (`Broom` / `FlyingMount`):** Inventário de vassouras e criaturas voadoras, zonas restritas de voo (bloqueio automático dentro do castelo/interiores) e anéis de corrida aérea.

#### G. Menu Rápido / Roda de Ações e Animações (Radial Wheel / F-Keys)
* **Roda de Emotes e Posturas:** Menu radial (estilo *Emote Wheel*) para sentar, cruzar braços, ler livro, segurar lanterna/varinha em pose RP, reverenciar em duelo e expressões faciais.
* **Menu Geral do Jogador (Field Guide Menu):** Hub central em abas (Personagem, Inventário, Grimório, Mapa, Correio Coruja, Configurações/Atalhos) unificando toda a experiência sob uma única identidade visual.

---

## 3. Regras de Ouro para o Agente de IA (Antigravity)

Sempre que você gerar ou refatorar código para este projeto ArcaneMP, siga rigorosamente estas diretrizes:

1. **Separação Estrita de Ambientes (`server` vs `client` vs `ui`):**
   * **`server/` (Node.js):** Detém toda a autoridade sobre inventário, dinheiro (Galeões), pontos das Casas, permissões de portas, validação de aprendizado de feitiços, persistência em banco de dados e sincronização de estado (`StateBag` / `Events`). Nunca confie em dados enviados pelo cliente sem validação.
   * **`client/` (V8 Sandboxed):** Gerencia criação da `WebView`, captura de teclas (`Key`), câmera (`Camera`), áudio local (`Audio`), prompts de proximidade, `Nametags` e repasse de eventos entre a UI e o Servidor.
   * **`ui/` (HTML/CSS/JS dentro da WebView):** Responsável apenas pela renderização visual e envio de callbacks (`emit` / `postMessage`) para o script `client`.
2. **Uso Prioritário de Assets Nativos:**
   * Antes de sugerir SVGs genéricos ou assets externos pesados, utilize os caminhos nativos do jogo (`/Game/...`) para VFX, Props e Áudio, e ícones extraídos de `Phoenix/Content/UI/Icons/...` para a WebView.
   * Quando um caminho exato de asset `/Game/...` ainda não tiver sido extraído via FModel pelo usuário, crie um arquivo de configuração centralizado (ex.: `shared/assets.config.ts`) com placeholders documentados indicando exatamente qual pasta do FModel inspecionar (ex.: `// TODO [FModel]: Phoenix/Content/UI/Icons/Spells/UI_T_Icon_Incendio.png`).
3. **Coerência Estética (Identidade Visual):**
   * Toda nova interface HTML/CSS criada deve seguir o **Design System Hogwarts Field Guide**: fundo escuro translúcido (`#12161F` com `88%` opacidade e blur), bordas finas douradas (`#C8A86B`), cantoneiras ornamentais em CSS/SVG, fontes serifadas nos títulos e feedback sonoro nativo ao abrir, fechar ou clicar em botões.
4. **Boas Práticas de Performance no ArcaneMP:**
   * Utilize uma única `WebView` principal (SPA — Single Page Application) com roteamento interno de telas/modais (HUD, Inventário, Grimório, Lojas, Criador) em vez de instanciar múltiplas WebViews simultâneas, reduzindo consumo de memória CEF e garantindo transições instantâneas.
   * Gerencie o foco do cursor e bloqueio de controles do jogo (`Web.setFocus` / controle de input) de forma centralizada sempre que um modal interativo for aberto ou fechado.