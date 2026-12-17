# **Catálogo Completo — Mapas Topográficos e Tiles de Hogwarts Legacy (Referências em Alta Resolução)**

Este documento reúne todas as referências oficiais, mapas topográficos completos, mapas regionais (um por um), plantas das alas do Castelo de Hogwarts e métodos técnicos para extrair os tiles originais sem marcadores diretamente dos arquivos do jogo.

# **1\. Mapas Completos em Alta Resolução (Visão Geral)**

* **Mapa Topográfico Limpo das Terras Altas (Sem Ícones):** [Visualizar Imagem em Alta Resolução (1700x1166)](https://media.mapgenie.io/v2/assets/prod/games/hogwarts-legacy/preview.jpg) — Ideal como base limpa de relevo, hidrografia e malha de coordenadas.  
* **Mapa Mundi Completo das Terras Altas (15 Regiões Delimitadas):** [Visualizar Mapa Completo (1900x2850)](https://game-maps.com/HL/img/Hogwarts-Legacy-World-Map.jpg) — Delimitação completa das fronteiras de todas as regiões e vilarejos (Hamlets).  
* **Mapa Aéreo Topográfico Limpo de Hogsmeade (Sem Ícones):** [Visualizar Mapa Topográfico Hogsmeade (1167x1200)](https://api-cdn.wemod.com/game_map_full_thumbnails/61/938147.webp) — Traçado completo de ruas, pontes, rios e telhados da vila sem sobreposição de marcadores.  
* **Mapa Detalhado de Hogsmeade (Com Lojas e Pontos):** [Visualizar Mapa Detalhado Hogsmeade (1900x1900)](https://game-maps.com/HL/img/Map-Hogsmeade.jpg)  
* **Mapa Ilustrado Estilo Pergaminho — Castelo de Hogwarts:** [Visualizar Pergaminho Hogwarts](https://www.reddit.com/r/HarryPotterGame/comments/12cavez/hogwarts_castle_map/) — Planta baixa ilustrada com legenda numerada das 7 alas e terrenos externos.  
* **Mapa Ilustrado Estilo Pergaminho — Vila de Hogsmeade:** [Visualizar Pergaminho Hogsmeade](https://www.reddit.com/r/HarryPotterGame/comments/138jtrf/hogsmeade_map_hogwarts_legacy/) — Planta baixa ilustrada com legenda numerada de todos os 25 estabelecimentos.

# **2\. Plataformas de Tiles Interativos (Zoom Máximo e Camadas)**

Para navegar e inspecionar cada quadrante (tile) individualmente com controle de camadas (ocultando ícones para visualizar apenas o terreno):

* **MapGenie — Mapa Interativo Completo (World, Hogwarts e Hogsmeade):** [Acessar MapGenie Hogwarts Legacy](https://mapgenie.io/hogwarts-legacy/maps/world) — Clique em "Hide All" no painel esquerdo para obter o mapa topográfico limpo em qualquer nível de zoom.  
* **TH.GL — Banco de 46 Mapas Interativos (Overland \+ Todos os Andares de Hogwarts):** [Acessar Mapas Interativos TH.GL (PT-BR)](https://hogwarts.th.gl/pt-BR) — Separa o mapa de Overland e os múltiplos níveis verticais internos do castelo (Level 01 a Level 05+).  
* **Game-Maps — Índice Geral de Mapas Estáticos por Região:** [Acessar Índice Game-Maps](https://game-maps.com/HL/Hogwarts-Legacy.asp)  
* **Guides4Gamers — Mapa do Castelo de Hogwarts:** [Acessar Mapa do Castelo Guides4Gamers](https://guides4gamers.com/hogwarts-legacy/maps/hogwarts/)

# **3\. Mapas Regionais das Terras Altas (Highlands) — Um por Um**

O mapa topográfico externo de Hogwarts Legacy é dividido em 15 regiões principais (de norte a sul):

1. **North Ford Bog (Pântano do Vau Norte):** Área pantanosa no extremo norte com ruínas e vilarejo de Pitt-Upon-Ford.  
2. **Forbidden Forest (Floresta Proibida):** Região densa ao norte de Hogwarts e oeste de Hogsmeade.  
3. **Hogsmeade Valley (Vale de Hogsmeade):** [Mapa Regional 1900x1900](https://game-maps.com/HL/img/Map-Hogsmeade-Valley.jpg) — Inclui o entorno de Hogsmeade e Upper Hogsfield.  
4. **Hogsmeade (Vila de Hogsmeade):** [Mapa da Vila 1900x1900](https://game-maps.com/HL/img/Map-Hogsmeade.jpg) — Mapa dedicado e ampliado da vila bruxa.  
5. **North Hogwarts Region (Região Norte de Hogwarts):** Encostas e montanhas ao norte/noroeste do castelo.  
6. **South Hogwarts Region (Região Sul de Hogwarts):** Inclui os terrenos do castelo, Lago Negro, Aranshire e Lower Hogsfield.  
7. **Hogwarts Valley (Vale de Hogwarts):** [Mapa Regional 1900x1900](https://game-maps.com/HL/img/Map-Hogwarts-Valley.jpg) — Região central com Keenbridge e Brocburrow.  
8. **Feldcroft Region (Região de Feldcroft):** Planalto sudoeste com o vilarejo de Feldcroft e o Castelo de Rookwood.  
9. **South Sea Bog (Pântano do Mar Sul):** Área alagada que conecta a região central ao túnel costeiro.  
10. **Coastal Cavern (Caverna Costeira):** Passagem subterrânea/costeira que dá acesso ao sul do mapa.  
11. **Poidsear Coast (Costa de Poidsear):** Litoral norte da porção sul, com o Castelo de Poidsear.  
12. **Marunweem Lake (Lago Marunweem):** Região central da porção sul com o vilarejo de Marunweem e a grande ponte.  
13. **Manor Cape (Cabo da Mansão):** Península sudoeste da costa sul com Bainburgh e a Mansão.  
14. **Cragcroftshire:** Região sudeste com o vilarejo costeiro de Cragcroft.  
15. **Clagmar Coast (Costa de Clagmar):** Extremo sudeste do mapa topográfico.

# **4\. Alas, Sub-Mapas e Níveis Verticais do Castelo de Hogwarts — Guia de Referência**

O mapa interno do Castelo de Hogwarts ([Índice Completo do Castelo](https://game-maps.com/HL/Hogwarts-Castle-Map.asp)) é estruturado em duas camadas lógicas complementares:

* **Divisão Arquitetônica (7 Alas e \~30 Sub-mapas):** Organização usada na interface 3D do jogo e nas plantas estáticas, agrupando pátios, torres, masmorras e salas comunais por setor funcional.  
* **Divisão por Fatias de Elevação Vertical (**`Hogwarts Level 01` **a** `40+`**):** Como o castelo foi erguido sobre penhascos irregulares (do nível do Lago Negro até os pináculos das torres), os arquivos internos da Unreal Engine fatiaram a altitude (eixo Z) em cerca de 40 níveis verticais para renderizar os *tiles* 2D conforme a cota da câmera.

## **Resumo Estrutural das 7 Alas**

1. 

| Ala do Castelo | Sub-mapas Principais | Amplitude Vertical (Eixo Z) | Chamas de Flu |
| :---- | :---- | :---- | :---: |
| **1\. The Astronomy Wing** | 4 zonas principais | Subsolo (-1) ao Pináculo (+6) | 7 |
| **2\. The Bell Tower Wing** | 4 zonas \+ área externa norte | Térreo Externo (0) ao Campanário (+6) | 5 |
| **3\. The Grand Staircase** | 7 zonas principais | Subaquático (-2) ao Escritório do Diretor (+7) | 8 |
| **4\. The Great Hall** | 6 zonas principais | Nível do Lago (-2) ao Mezanino (+1) | 4 |
| **5\. The Library Annex** | 6 zonas principais | Subsolo (-2) às Vigas/Torre (+5) | 5 |
| **6\. The South Wing** | 6 zonas \+ saída sul | Térreo (0) à Ala Hospitalar (+5) | 5 |
| **7\. Secret Rooms** | 2 zonas (+ 4 viveiros) | Subterrâneo Profundo (-3) / Instância (+7) | 2 |

## **Detalhamento por Ala, Sub-mapas, Níveis Verticais e Chamas de Flu**

### **1\. The Astronomy Wing (Ala de Astronomia)**

Localizada no setor noroeste do castelo, concentra as torres mais altas de observação e as salas de aula de magia teórica e defensiva.

* **Sub-mapas:**  
  * **Astronomy Tower (Torre de Astronomia):** Sala de Aula de Astronomia, escadarias em espiral superiores e Terraço do Telescópio.  
  * **Defence Against the Dark Arts Tower (Torre de DCAT):** Sala de Feitiços (*Charms Classroom*), Sala de Defesa Contra as Artes das Trevas (*DADA Classroom*) e Sala/Escritório do Prof. Fig (*Professor Fig's Classroom*).  
  * **Transfiguration Courtyard (Pátio de Transfiguração):** Pátio interno aberto, Sala de Transfiguração (*Transfiguration Classroom*) e corredor lateral de acesso à Sala de Alquimia.  
  * **Dungeons & Undercroft (Masmorras e A Cripta):** A Cripta secreta (*Undercroft*) e os corredores de masmorra que conectam à Ala da Grande Escadaria.  
* **Níveis Verticais:**  
  * **Subsolo (-1):** Masmorras inferiores e A Cripta (*Undercroft*).  
  * **Térreo (0):** Pátio de Transfiguração e Sala de Transfiguração.  
  * **Níveis Intermediários (+1 a \+3):** Sala do Prof. Fig, Sala de DCAT e Sala de Feitiços.  
  * **Níveis Superiores (+4 a \+6):** Escadaria da Torre de Astronomia e Plataforma do Telescópio.  
* **Chamas de Flu (7):** *Astronomy Tower*, *Charms Classroom*, *Defence Against the Dark Arts Classroom*, *Defence Against the Dark Arts Tower*, *Professor Fig's Classroom*, *Transfiguration Classroom* e *Transfiguration Courtyard*.

### **2\. The Bell Tower Wing (Ala da Torre do Sino)**

Situada no extremo norte, faz a transição entre o interior do castelo, as estufas e os terrenos externos voltados para a Floresta Proibida.

* **Sub-mapas:**  
  * **Bell Tower (Torre do Sino):** Campanário superior (com o puzzle dos sinos), Sala de Música e escadarias internas.  
  * **Bell Tower Courtyard (Pátio da Torre do Sino):** Pátio fechado de ligação entre o Salão Norte, o Salão Central e as Estufas.  
  * **North Hall (Salão Norte):** Corredores principais, galerias de retratos, Sala de História da Magia e passagens internas.  
  * **West Tower & North Grounds (Torre Oeste e Terrenos Norte):** Torre Oeste (*West Tower*), Gramado da Aula de Voo (*Flying Class Lawn*), Sala de Criaturas Mágicas (*Beasts Classroom*) e Saída Norte de Hogwarts (*Hogwarts North Exit*).  
* **Níveis Verticais:**  
  * **Térreo Externo (0):** Gramado da Aula de Voo, Sala de Criaturas Mágicas, Saída Norte e Pátio da Torre do Sino.  
  * **Níveis Intermediários (+1 a \+3):** Salão Norte, Sala de História da Magia e passarelas de ligação com o Anexo da Biblioteca.  
  * **Níveis Superiores (+4 a \+6):** Torre Oeste e Campanário da Torre do Sino.  
* **Chamas de Flu (5):** *Beasts Classroom*, *Bell Tower Courtyard*, *Flying Class Lawn*, *Hogwarts North Exit* e *West Tower*.

### **3\. The Grand Staircase (A Grande Escadaria)**

Eixo vertical central do castelo, conectando as profundezas subaquáticas do Lago Negro até o ponto administrativo mais elevado da escola.

* **Sub-mapas:**  
  * **Grand Staircase (A Grande Escadaria):** Escadaria circular mágica em espiral, dividida na navegação entre a base (*Lower Grand Staircase*), o corpo central (*Grand Staircase*) e o topo (*Grand Staircase Tower*).  
  * **Trophy Room (Sala de Troféus):** Galeria circular no topo da torre, com a gárgula que dá acesso ao Escritório do Diretor (*Headmaster's Office*).  
  * **Quad Courtyard (Pátio Quadrilátero):** Pátio aberto central adjacente à base da escadaria e ao Viaduto.  
  * **Ravenclaw Tower (Torre da Corvinal):** Escadaria de acesso com a aldrava de águia e terraço externo de pouso.  
  * **Ravenclaw Common Room (Sala Comunal da Corvinal):** Salão circular e dormitórios superiores da Corvinal.  
  * **Slytherin Dungeon (Masmorra da Sonserina):** Corredores subterrâneos de pedra úmida e acesso ao Scriptorium de Salazar Slytherin.  
  * **Slytherin Common Room (Sala Comunal da Sonserina):** Salão subterrâneo com janelas submersas voltadas para o fundo do Lago Negro.  
* **Níveis Verticais:**  
  * **Subterrâneo Subaquático (-2 a \-1):** Masmorra da Sonserina, Scriptorium e Sala Comunal da Sonserina.  
  * **Térreo (0):** Base da Grande Escadaria (*Lower Grand Staircase*) e Pátio Quadrilátero.  
  * **Níveis Intermediários (+1 a \+4):** Degraus em espiral da Grande Escadaria e base da Torre da Corvinal.  
  * **Níveis Superiores / Pináculo (+5 a \+7):** Sala Comunal da Corvinal, Sala de Troféus e Escritório do Diretor.  
* **Chamas de Flu (8):** *Grand Staircase*, *Grand Staircase Tower*, *Lower Grand Staircase*, *Quad Courtyard*, *Ravenclaw Common Room*, *Ravenclaw Tower*, *Slytherin Common Room* e *Trophy Room*.

### **4\. The Great Hall (O Grande Salão)**

Ocupa o promontório rochoso ao sul/sudoeste do castelo, descendo em degraus monumentais desde o salão principal até o nível da água do Lago Negro.

* **Sub-mapas:**  
  * **Great Hall (O Grande Salão):** Salão principal das refeições com as quatro mesas das casas, mesa dos professores e teto encantado.  
  * **Entrance Hall & Reception Hall (Salão de Entrada e Salão de Recepção):** Vestíbulo monumental com as ampulhetas de pontos das casas e escadarias de acesso.  
  * **Viaduct Courtyard (Pátio do Viaduto):** Pátio externo com fonte central que conecta o Grande Salão à ponte do Viaduto.  
  * **Boathouse & Underground Harbour (Casa dos Barcos e Porto Subterrâneo):** Cais de madeira na base do penhasco e caverna aquática subterrânea.  
  * **Hogwarts Kitchens (Cozinhas de Hogwarts):** Subsolo abaixo do Grande Salão (acessado pelo retrato da pera).  
  * **Hufflepuff Common Room (Sala Comunal da Lufa-Lufa):** Subsolo circular próximo às cozinhas (acessado pelos barris empilhados).  
* **Níveis Verticais:**  
  * **Nível do Lago (-2):** Casa dos Barcos (*Boathouse*) e Porto Subterrâneo (*Underground Harbour*).  
  * **Subsolo (-1):** Cozinhas de Hogwarts e Sala Comunal da Lufa-Lufa.  
  * **Térreo (0):** Grande Salão, Salão de Entrada, Salão de Recepção e Pátio do Viaduto.  
  * **Mezanino (+1):** Galerias superiores do Salão de Recepção.  
* **Chamas de Flu (4):** *Boathouse*, *Great Hall*, *Hufflepuff Common Room* e *Viaduct Courtyard*.

### **5\. The Library Annex (Anexo da Biblioteca)**

Núcleo de circulação horizontal e vertical do castelo, conectando o Viaduto, a Biblioteca, as Estufas e as salas de Poções e Adivinhação.

* **Sub-mapas:**  
  * **Central Hall (Salão Central):** Átrio vertical de 3 níveis com a fonte central e escadarias monumentais que interligam quatro alas.  
  * **Library (Biblioteca):** Salão principal da biblioteca em dois pavimentos.  
  * **Library Restricted Section (Seção Reservada da Biblioteca):** Área restrita no térreo e acesso às câmaras antigas subterrâneas abaixo da biblioteca.  
  * **Greenhouses (Estufas):** Conjunto de estufas de Herbologia e passarela envidraçada externa.  
  * **Potions Classroom & Long Gallery (Sala de Poções e Longa Galeria):** Sala de Poções e o corredor longo que liga o Salão Central à Entrada do Viaduto.  
  * **Viaduct Entrance, Divination & Arithmancy Classrooms (Entrada do Viaduto, Salas de Adivinhação e Aritmancia):** Pavilhão leste sobre a ponte do Viaduto, passarelas nas vigas de madeira superiores e torre da Sala de Adivinhação.  
* **Níveis Verticais:**  
  * **Subsolo (-2 a \-1):** Câmaras subterrâneas abaixo da Seção Reservada da Biblioteca.  
  * **Térreo (0):** Base do Salão Central, Sala de Poções, Longa Galeria, Estufas e Entrada do Viaduto.  
  * **Níveis Intermediários (+1 a \+2):** Mezaninos do Salão Central, andar principal/superior da Biblioteca e Sala de Aritmancia.  
  * **Níveis Superiores (+3 a \+5):** Vigas de madeira superiores da Entrada do Viaduto e Sala de Adivinhação (acessada por escada retrátil no teto).  
* **Chamas de Flu (5):** *Central Hall*, *Divination Classroom*, *Greenhouses*, *Library* e *Potions Classroom*.

### **6\. The South Wing (Ala Sul)**

Situada na extremidade sul do complexo principal, abriga os aposentos docentes, a enfermaria, a torre da Grifinória e a ponte de saída para Lower Hogsfield. ([Planta da Torre dos Professores 1900x1900](https://game-maps.com/HL/img/Map-Faculty-Tower.jpg))

* **Sub-mapas:**  
  * **Clock Tower Courtyard (Pátio da Torre do Relógio):** Pátio interno (arena de duelos *Crossed Wands*) junto à entrada da ponte de madeira.  
  * **Clock Tower (Torre do Relógio):** Mecanismo gigante de engrenagens e pêndulo dividido em 4 patamares verticais.  
  * **Hospital Wing (Ala Hospitalar):** Enfermaria no topo da estrutura da Torre dos Professores/Relógio, com acesso direto ao Banheiro dos Monitores (*Prefects' Bathroom*).  
  * **Faculty Tower (Torre dos Professores):** Corredores em espiral com os escritórios e aposentos dos professores.  
  * **Gryffindor Tower (Torre da Grifinória):** Patamares de acesso e corredores externos até o retrato da Mulher Gorda.  
  * **Gryffindor Common Room (Sala Comunal da Grifinória):** Salão principal e dormitórios da Grifinória.  
  * **Hogwarts South Exit (Saída Sul de Hogwarts):** Ponte coberta de madeira que cruza o desfiladeiro em direção ao sul.  
* **Níveis Verticais:**  
  * **Térreo (0):** Pátio da Torre do Relógio, base da Torre dos Professores e Saída Sul (Ponte de Madeira).  
  * **Níveis Intermediários (+1 a \+3):** Andares da Torre dos Professores, patamares das engrenagens da Torre do Relógio e Torre da Grifinória.  
  * **Níveis Superiores (+4 a \+5):** Sala Comunal da Grifinória, Banheiro dos Monitores e Ala Hospitalar.  
* **Chamas de Flu (5):** *Clock Tower Courtyard*, *Faculty Tower*, *Gryffindor Common Room*, *Hogwarts South Exit* e *Hospital Wing*.

### **7\. Secret Rooms (Salas Secretas e Subterrâneo Profundo)**

Agrupa duas áreas especiais que ficam isoladas da malha de corredores convencionais do castelo:

* **Sub-mapas:**  
  * **The Room of Requirement (A Sala Precisa):**  
    * *Salão Principal Customizável* (onde são conjuradas bancadas e decoração).  
    * **4 Viveiros Mágicos (Vivariums):** Floresta (*Forest*), Costa (*Coastal*), Pântano (*Swamp*) e Montanha (*Mountain/Grassland*) — cada um funciona como um sub-mapa instanciado próprio acessado pelos portais internos.  
  * **The Map Chamber (A Câmara dos Mapas):** Câmara subterrânea profunda abaixo dos alicerces de Hogwarts, conectada por escadaria em espiral e passagens antigas à Torre dos Guardiões (*Keepers*).  
* **Níveis Verticais:**  
  * **Subterrâneo Profundo (-3):** Câmara dos Mapas (cota mais baixa mapeada sob todo o castelo).  
  * **Nível Instanciado (+7 / Equivalente ao 7º Andar):** Sala Precisa e seus 4 Viveiros.  
* **Chamas de Flu (2):** *Room of Requirement* e *The Map Chamber*.

## **Arquitetura Recomendada para Reconstrução 2D / Web UI**

* **Malha Principal (6 Alas Principais):** Compartilham uma projeção ortográfica contínua em bibliotecas como Leaflet ou MapLibre (`CRS.Simple`), permitindo alinhar os *tiles* sobre uma grade `(X, Y)` mestre com um seletor de camada vertical (`Z-Level` / Andar: Subsolo, Térreo, Intermediários e Torres).  
* **Mapas-Filhos Isolados (**`Secret Rooms`**):** A Sala Precisa (com seus 4 viveiros) e a Câmara dos Mapas devem ser implementadas como sub-mapas isolados ou *overlays* modais, pois suas escalas e coordenadas internas não se sobrepõem fisicamente de forma proporcional à planta baixa externa do castelo.

# **5\. Como Extrair os Tiles Originais 100% Limpos Diretamente do Jogo (.pak)**

Para obter os arquivos de textura nativos do jogo em resolução máxima (sem qualquer ícone de interface ou compressão web), utilize o **FModel** apontando para a instalação local do Hogwarts Legacy:

1. Baixe e abra o [FModel para Hogwarts Legacy](https://www.nexusmods.com/hogwartslegacy/mods/2464) (configure a versão da Unreal Engine para **4.27.2**).  
2. Aponte o diretório para a pasta `Hogwarts Legacy\Phoenix\Content\Paks` e carregue os pacotes `pakchunk0-WindowsNoEditor.pak` até `pakchunk11-WindowsNoEditor.utoc`.  
3. Na aba **Folders**, navegue até os diretórios de texturas de interface e mapa:  
   * `Phoenix > Content > UI > Map` (contém os tiles topográficos do mapa-múndi, máscaras de regiões e camadas de relevo).  
   * `Phoenix > Content > UI > Icons > Map` e `MiniMap` (ícones vetoriais/UI separados).  
4. Clique com o botão direito sobre a pasta `Map` e selecione **Save Folder's Packages Textures** para exportar todos os tiles originais em `.png` diretamente para a pasta `Output\Exports`.

