# Guia Definitivo: Como Extrair, Mapear e Utilizar Assets Originais de *Hogwarts Legacy* no ArcaneMP

> **Propósito deste Documento:** Este guia funciona simultaneamente como **documentação técnica de referência para Agentes de IA (Antigravity)** e como **material didático estruturado para o NotebookLM**, explicando desde a arquitetura de armazenamento da Unreal Engine 4.27 até o fluxo prático de extração com FModel, conversão de arquivos e referenciação dentro dos scripts do **ArcaneMP**.

---

## 1. Visão Geral: Por que o ArcaneMP usa Assets Nativos sem Download?

Para entender como servidores avançados (como o ecossistema Chronix) exibem magias complexas, modelos 3D detalhados, sons imersivos e interfaces idênticas ao *Hogwarts Legacy* sem obrigar o jogador a baixar gigabytes de mods externos, é preciso compreender o conceito de **Cliente como Biblioteca de Assets**.

* **O Motor por Trás do Jogo:** O *Hogwarts Legacy* foi construído sobre uma versão customizada da **Unreal Engine 4.27.2** (codinome interno *Phoenix*).
* **O Papel do ArcaneMP:** O mod multiplayer injeta uma camada de rede e scripting (Node.js no servidor e motor V8 no cliente) diretamente na memória do jogo já instalado no computador do jogador.
* **O Resultado Prático:** Todo o conteúdo visual e sonoro do jogo base já está dentro da pasta `Hogwarts Legacy\Phoenix\Content\Paks\` de cada jogador. O servidor não envia o modelo 3D ou o efeito de partícula pela rede — ele envia apenas um **endereço de texto (Asset Path)** dizendo ao cliente: *"Carregue e exiba o asset que já está guardado neste endereço interno do seu jogo"*.

Existem apenas **dois destinos diferentes** para os assets extraídos:
1. **Assets em Tempo Real na Engine (3D, VFX, Áudio, Animações):** Não precisam ser extraídos para o servidor. Você usa o explorador apenas para **descobrir o endereço interno (`/Game/...`)** e colar esse texto no seu código.
2. **Assets de Interface Web (NUI / WebView — Ícones, Molduras, Fontes):** Como a interface do ArcaneMP roda dentro de um navegador embutido (CEF - Chromium Embedded Framework), o HTML/CSS não consegue ler arquivos compactados `.pak` diretamente. Por isso, você **extrai essas imagens como `.png`**, salva na pasta da sua interface e as carrega normalmente via CSS/HTML.

---

## 2. Ferramentas Necessárias e Preparação do Ambiente

Antes de iniciar a coleta de assets, prepare as três ferramentas essenciais da engenharia reversa de Unreal Engine:

### 2.1. FModel (O Explorador Principal)
* **O que é:** Software open-source especializado em abrir arquivos compactados da Unreal Engine (`.pak`, `.utoc`, `.ucas`) e visualizar texturas, modelos, sons e dados internos sem precisar descompactar dezenas de gigabytes no disco.
* **Onde obter:** `https://fmodel.app` (ou `github.com/4sval/FModel`).

### 2.2. Arquivo de Mapeamento (`.usmap`)
* **O que é:** *Hogwarts Legacy* utiliza o sistema *Zen Loader* (`.utoc` / `.ucas`) com propriedades serializadas sem nomes explícitos (*unversioned properties*). O arquivo `.usmap` funciona como um "dicionário tradutor" que permite ao FModel ler corretamente o interior de Blueprints, DataTables e configurações de itens/feitiços.
* **Onde obter:** Repositórios da comunidade de modding de *Hogwarts Legacy* (NexusMods na seção *Modding Tools* ou `modding.wiki/en/hogwartslegacy`).

### 2.3. UModel / UE Viewer (Opcional — Para Inspeção 3D Avançada)
* **O que é:** Visualizador dedicado para inspecionar esqueletos de personagens, sockets de varinhas/mãos (pontos exatos onde partículas são anexadas) e animações frame a frame.

---

## 3. Passo a Passo: Configurando o FModel para *Hogwarts Legacy*

Siga esta sequência exata na primeira vez que abrir o FModel:

1. **Apontar o Diretório do Jogo:**
   * Abra o FModel e clique em **Directory > Selector**.
   * Selecione a pasta raiz de instalação do jogo (onde está o executável `HogwartsLegacy.exe`, geralmente `...\SteamLibrary\steamapps\common\Hogwarts Legacy\`).
2. **Definir a Versão da Unreal Engine:**
   * No seletor de versão (*UE Version*), escolha **`GAME_UE4_27`** (ou a opção dedicada **`Hogwarts Legacy`**, caso disponível na sua versão do FModel).
3. **Vincular o Arquivo `.usmap`:**
   * Acesse **Settings (Configurações)** no menu superior.
   * Habilite a opção **Local Mapping File** e aponte para o arquivo `.usmap` do *Hogwarts Legacy* que você baixou.
   * Salve e reinicie o FModel se solicitado.
4. **Carregar os Arquivos Base (`.utoc` / `.pak`):**
   * Na aba **Archives**, você verá arquivos como `pakchunk0-WindowsNoEditor.utoc` até `pakchunk15...`.
   * Selecione **Loading Mode > All** (ou dê duplo clique nos arquivos principais) para montar a árvore completa de diretórios do jogo.

---

## 4. Mapa Completo de Diretórios Internos (`Phoenix/Content/`)

Ao expandir a árvore de pastas no FModel, você verá a raiz **`Phoenix/Content/`**. Esta é a lista oficial de onde cada tipo de recurso está escondido dentro do jogo:

### 4.1. Ícones e Texturas para Interfaces (WebView / NUI)
Estes arquivos devem ser **exportados como `.png`** para serem usados no HTML/CSS das suas telas (Inventário, Grimório, HUD, Lojas):

| Pasta no FModel (`Phoenix/Content/...`) | Conteúdo Encontrado | Aplicação nos Sistemas do Servidor |
| :--- | :--- | :--- |
| `UI/Icons/Spells/` | Ícones circulares e losangulares de todas as magias (*Incendio*, *Accio*, *Revelio*, *Avada Kedavra*, etc.) | HUD de atalhos de feitiços e tela de Grimório. |
| `UI/Icons/Gear/` | Ícones de chapéus, óculos, capas, uniformes, luvas, cachecóis e varinhas | Slots de equipamento e grid do Inventário. |
| `UI/Icons/Potions/` | Frascos de poções (*Wiggenweld*, *Edurus*, *Maxima*, *Felix Felicis*) e ingredientes | Lojas de botica, bancadas de poções e consumíveis. |
| `UI/Icons/Beasts/` | Retratos de criaturas mágicas (*Testrálio*, *Hipogrifo*, *Pelúcio*, *Fênix*) | Sistema de montarias, animais de estimação e cuidados. |
| `UI/Icons/Brooms/` | Modelos de vassouras (*Nimbus*, *Firebolt*, *Cleansweep*, *Ember Dash*) | Inventário de montarias voadoras e lojas de quadribol. |
| `UI/Icons/Houses/` | Brasões oficiais da Grifinória, Sonserina, Corvinal e Lufa-Lufa | Seleção de Casa, Placar da Taça das Casas e Nametags. |
| `UI/Textures/` e `UI/HUD/` | Molduras douradas, divisores ornamentais, texturas de pergaminho e brilhos de fundo | Estilização visual das janelas estilo *Field Guide*. |
| `UI/Fonts/` | Arquivos de fonte originais usadas nos menus e textos do *Guia de Campo* | Tipografia autêntica carregada via `@font-face` no CSS. |

### 4.2. Assets Nativos de Mundo, Efeitos e Áudio (Referência Direta via Código)
Para estes arquivos, você **não exporta o arquivo** — apenas copia o **caminho interno** para usar nas APIs do ArcaneMP:

| Pasta no FModel (`Phoenix/Content/...`) | Conteúdo Encontrado | Uso no ArcaneMP |
| :--- | :--- | :--- |
| `VFX/` | Sistemas de partículas Niagara (`NS_...`) e Cascade (`P_...`) de faíscas, fumaça, escudos, portais, poções borbulhando e feitiços | Instanciar efeitos visuais no mundo ou na ponta da varinha (`Fx API`). |
| `Environment/` e `Props/` | Meshes estáticos (`SM_...`) e Blueprints (`BP_...`) de caldeirões, baús, livros, mesas, corujas, plaquinhas e móveis | Criação de cenários customizados, loot no chão e pontos de interação (`Prop API`). |
| `Audio/` | Eventos sonoros Wwise e `SoundCues` de cliques de menu, moedas caindo, páginas virando, sinos de Hogwarts e conjurações | Feedback auditivo imersivo ao abrir menus ou executar ações (`Audio API`). |
| `Animation/` | Montagens e sequências de animação (`AM_...`, `AS_...`) de acenos, sentar, estudar, duelar e conjurar | Sistema de emotes/animações RP e poses no criador de personagem. |
| `Data/` e `Gameplay/` | Tabelas de dados (`DataTables`) com nomes internos, cores de raridade e parâmetros balanceados do jogo original | Consulta de referência para balanceamento de itens e magias. |

---

## 5. Como Exportar e Converter Assets Corretamente

### 5.1. Exportando Ícones e Texturas para WebView (`.png`)
1. No FModel, navegue até a pasta desejada (ex.: `Phoenix/Content/UI/Icons/Spells/`).
2. Clique com o botão direito sobre o arquivo `.uasset` (ex.: `UI_T_Icon_Spell_Incendio.uasset`) ou sobre a pasta inteira.
3. Selecione **Export Texture (.png)** (ou **Save Texture**).
4. O FModel salvará a imagem já recortada e com transparência (canal Alpha) na pasta `Output\Exports\` do próprio FModel.
5. **Boas Práticas de Organização:** Renomeie e organize os `.png` extraídos em subpastas limpas dentro do seu projeto ArcaneMP (ex.: `client/ui/assets/icons/spells/incendio.png`) para facilitar a manutenção pelos desenvolvedores e agentes de IA.

### 5.2. Regra de Ouro para Copiar Caminhos Internos (`/Game/...`)
A Unreal Engine exige uma sintaxe rigorosa ao referenciar um asset por texto. Se faltar um caractere ou o sufixo estiver errado, o asset não será carregado.

* **Caminho exibido no FModel:**
  `Phoenix/Content/VFX/Spells/Incendio/VFX_NS_Incendio_Impact.uasset`
* **Conversão obrigatória para o ArcaneMP:**
  1. Substitua `Phoenix/Content/` por **`/Game/`**.
  2. Remova a extensão `.uasset`.
  3. Repita o nome final do arquivo separado por um **ponto (`.`)**.
* **Resultado Final Válido:**
  `/Game/VFX/Spells/Incendio/VFX_NS_Incendio_Impact.VFX_NS_Incendio_Impact`

> **Dica de Atalho no FModel:** Clique com o botão direito em qualquer asset no FModel e selecione **Copy Package Path**. Ele copiará `/Game/Pasta/NomeDoAsset`. Basta adicionar `.NomeDoAsset` ao final para obter a referência completa exigida pela engine.

---

## 6. Padrão de Arquitetura para Uso em Scripts (Diretriz para IA)

Para evitar que caminhos longos da Unreal Engine fiquem espalhados e difíceis de manter pelos scripts do servidor e do cliente, adote sempre o padrão de **Catálogo Centralizado de Assets** na pasta compartilhada (`shared/`):

1. **Nunca hardcode caminhos `/Game/...` diretamente dentro da lógica de gameplay.**
2. **Crie dicionários semânticos (Registries/Configs):**
   * `shared/assets/spells.registry.ts` → Mapeia cada feitiço do servidor para seu ícone `.png` (UI), seu caminho VFX `/Game/VFX/...` e seu som `/Game/Audio/...`.
   * `shared/assets/items.registry.ts` → Mapeia cada item do inventário para seu ícone `UI/Icons/...` e seu modelo 3D `/Game/Props/...` (usado quando o item é jogado no chão).
   * `shared/assets/ui-sounds.registry.ts` → Mapeia eventos de interface (`OPEN_MENU`, `CLOSE_MENU`, `EQUIP_ITEM`, `COIN_GAIN`, `HOUSE_POINTS`) para seus respectivos sons nativos.
3. **Fluxo de Execução entre Servidor, Cliente e WebView:**
   * O **Servidor** valida a regra de negócio (ex.: jogador aprendeu *Incendio* ou ganhou 50 Galeões) e dispara um evento leve contendo apenas o **ID semântico** (`"incendio"` ou `"COIN_GAIN"`).
   * O **Cliente** consulta o catálogo compartilhado, encontra o caminho nativo `/Game/...` ou o ícone `.png` correspondente e executa localmente o efeito visual, o som Wwise ou atualiza a tela HTML.

---

## 7. Checklist Rápido de Validação de Assets

Antes de finalizar qualquer novo sistema ou interface no projeto, valide estes 4 pontos:

* [ ] **Prefixo Correto:** Todos os caminhos de assets nativos começam com `/Game/` e terminam com `.NomeDoAsset`?
* [ ] **Formatos Web:** Todas as texturas usadas dentro da `WebView` foram exportadas em `.png` (nunca `.uasset` ou `.dds` direto no HTML)?
* [ ] **Consistência Visual:** Os ícones extraídos mantêm o estilo artístico original do *Hogwarts Legacy* (sem misturar ícones vetoriais genéricos de bibliotecas externas)?
* [ ] **Fallback Seguro:** Caso um asset ainda não tenha sido extraído do FModel, ele está claramente marcado no catálogo com um comentário padrão (`// TODO [FModel]: extrair de Phoenix/Content/...`)?