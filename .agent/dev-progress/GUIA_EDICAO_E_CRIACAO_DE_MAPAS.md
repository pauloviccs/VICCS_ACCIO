# Guia Prático: Como Editar o Beco Diagonal Atual e Criar Novos Mapas/Interiores para o VICCS Accio

> **Objetivo deste guia:** Explicar de forma simples, direta e técnica:
> 1. Como o mapa atual do Beco Diagonal (**Mod CurseForge `#1520949` / `Sil_LondonDungeon`**) funciona por dentro.
> 2. Quais são as formas reais de **editar ou expandir** o mapa atual.
> 3. Quais ferramentas instalar e o passo a passo completo para **criar novos mapas e interiores do zero**.
> 4. Como **importar e distribuir** esses mapas dentro do **Servidor ArcaneMP** e do **Accio RP Launcher**.

---

## 1. Entendendo a Base (Por que Mod de Mapa Funciona Assim?)

Imagine um bolo já assado: você consegue colocar cobertura, velas e frutas em cima dele, mas **não consegue desfazer a massa para trocar a farinha de dentro** facilmente.

No *Hogwarts Legacy* (feito em **Unreal Engine 4.27**), qualquer mapa pronto vem em arquivos **cozidos (*cooked*)** no formato **IoStore**:
* `.uplugin`: ficha de identificação do mod (nome, autor, versão).
* `.pak`, `.ucas`, `.utoc`: os pacotes compactados e otimizados onde ficam os mapas (`.umap`), modelos 3D, texturas e tabelas (`.uasset`).

No seu PC, o mod atual do Beco Diagonal fica em:
```text
%USERPROFILE%\Documents\Hogwarts Legacy\Mods\87986\1520949_9012969\
├── Sil_LondonDungeon.uplugin
└── Content\Paks\WindowsNoEditor\
    ├── Sil_LondonDungeonpakchunk0-WindowsNoEditor.pak
    ├── Sil_LondonDungeonpakchunk0-WindowsNoEditor.ucas
    └── Sil_LondonDungeonpakchunk0-WindowsNoEditor.utoc
```
*(Além dos arquivos opcionais `pakchunk0optional`.)*

E no servidor, ele está ligado em dois lugares:
1. Em [server.json](file:///c:/Games/VICCS_Accio_HL_Server/server/server.json): `"mods": ["1520949"]` (faz o servidor exigir o mod e o cliente montá-lo).
2. Em [viccs-admin/config/default.json](file:///c:/Games/VICCS_Accio_HL_Server/server/resources/viccs-admin/config/default.json#L294-L310): o preset `diagon-alley` aponta para `map: "/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap"` com `usePlayerStart: true`.

---

## 2. Ferramentas Necessárias

Dependendo do que você quer fazer, estas são as ferramentas reais usadas pela comunidade e oficialmente pela Warner/Avalanche:

| Ferramenta | Para que serve | Onde conseguir / Requisitos |
| :--- | :--- | :--- |
| **Hogwarts Legacy Creator Kit** | **Criar mapas, interiores, dungeons e mods completos** (Unreal Engine `4.27.2` oficial com todos os assets do jogo). | **Epic Games Store** (gratuito, requer conta WB Games + Epic + CurseForge). **Atenção:** exige cerca de **450 GB a 600 GB livres em SSD**. |
| **FModel** | **Inspecionar/visualizar** o que há dentro de mods (`.pak`/`.ucas`/`.utoc`) ou do jogo base, achar caminhos de mapas, subníveis e nomes de objetos (*somente leitura*). | GitHub oficial (`4sval/FModel`). |
| **retoc** | **Descompactar** (`.utoc/.ucas` → `.uasset/.umap`) e **recompactar** containers IoStore da Unreal `4.27`. | GitHub (`trumank/retoc`) — ferramenta CLI. |
| **UAssetGUI** | **Editar propriedades internas** de `.uasset` / `.umap` já descompactados (ex.: textos, tabelas, posições/coordenadas de atores). | GitHub (`atenfyr/UAssetGUI`). |
| **CurseForge for Studios** | Publicar (mesmo em rascunho/privado para testes) e usar o **Cloud Cooking** oficial que gera o Mod ID para o jogo e para o ArcaneMP. | Portal web CurseForge (integrado ao Creator Kit). |

---

## 3. Parte A — Como Editar o Mapa Atual do Beco Diagonal (`#1520949`)

Como `Sil_LondonDungeon` já está **cozido (`.ucas`/`.utoc`)**, o Creator Kit **não consegue** abrir o `.umap` pronto como se fosse um projeto editável normal. Então você tem **3 caminhos reais**, do mais prático ao mais radical:

### Caminho 1 (Recomendado): Editar/Expandir por Camada Aditiva (Sem Quebrar o Mod `#1520949`)
Em vez de mexer nos arquivos originais do mod (que dificulta atualizações e pode quebrar colisões/luzes), você usa o Beco Diagonal `#1520949` como **chão/cenário base** e adiciona coisas por cima via **Servidor ArcaneMP** ou via **Sublevel Complementar**:

1. **Pelo Servidor ArcaneMP (zero recompilação de mapa):**
   * Use `hmp-npcs` para posicionar lojistas, aurores e figurantes dentro das ~15 lojas do Beco.
   * Use `hmp-interact` + `WorldObject.create` / `Blueprints` (suportados no ArcaneMP `1.16.2`) para colocar placas, caldeirões, portas interativas (`hmp-doors`), cofres, caixas, portais de loja (`hmp-shops` / `hmp-business`) e pontos de entrada para novos interiores criados por você!
   * **Vantagem:** Você ajusta tudo em JSON/JS e reinicia o resource sem baixar 160+ MB de mod a cada mudança.

2. **Via Sublevel Complementar (Adicionando áreas/objetos 3D novos no Beco):**
   * Você cria **um mod novo pequeno** no Creator Kit contendo apenas os móveis novos, prédios extras ou um subnível inteiro (ex.: `/MeuMod/Maps/Beco_Extensao_Sublevel`) alinhado às mesmas coordenadas do Beco Diagonal.
   * No servidor (`viccs-admin` ou seu resource de portal), ao chamar `player.travelToMap(...)`, você passa o seu subnível na lista `levels`:
     ```js
     player.travelToMap('/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap', {
       usePlayerStart: true,
       levels: ['/MeuMod/Maps/Beco_Extensao_Sublevel']
     });
     ```
   * O jogo carrega o Beco Diagonal oficial **e** soma o seu subnível por cima!

---

### Caminho 2 (Avançado / Cirúrgico): Inspecionar e Alterar Dados/Atores de `#1520949` com `FModel` + `retoc` + `UAssetGUI`
Use este caminho **apenas** para ajustes pontuais (ex.: descobrir nomes de subníveis/atores, alterar um texto de tabela ou deslocar/esconder um objeto específico pelo transform). **Não serve para esculpir prédios ou reconstruir ruas.**

#### Passo 1 — Inspecionar o mod com o **FModel**
1. Abra o **FModel** e aponte o diretório para `Documents\Hogwarts Legacy\Mods\87986\1520949_9012969\Content\Paks\WindowsNoEditor`.
2. Selecione versão **UE 4.27** (`GAME_HogwartsLegacy` se aplicável para arquivos base; para mod IoStore sem encriptação, carregue os `.utoc`).
3. Navegue em `Sil_LondonDungeon/Content/Maps/` para ver exatamente:
   * Quais subníveis existem dentro do mod.
   * Quais DataTables ou Blueprints existem.
   * Quais posições `(X, Y, Z)` determinados atores usam no `.umap` (exportando o JSON de leitura pelo FModel).

#### Passo 2 — Descompactar o container IoStore com o **retoc**
1. Crie uma pasta de trabalho, por exemplo `C:\ModWork\Sil_Unpacked\`.
2. Abra o PowerShell na pasta onde baixou o `retoc.exe` e rode:
   ```powershell
   .\retoc.exe to-legacy --version UE4_27 `
     --input "$env:USERPROFILE\Documents\Hogwarts Legacy\Mods\87986\1520949_9012969\Content\Paks\WindowsNoEditor" `
     --output "C:\ModWork\Sil_Unpacked"
   ```
3. Isso converte os arquivos `.utoc`/`.ucas` em arquivos soltos `.uasset` e `.umap`.

#### Passo 3 — Editar com **UAssetGUI**
1. Abra o **UAssetGUI** (configurado para `UE4_27`), carregue o `.uasset` (ex.: DataTable) ou `.umap` desejado de `C:\ModWork\Sil_Unpacked\`.
2. Edite apenas valores pontuais (ex.: texto de tabela, `RelativeLocation` / `RelativeScale3D` de um StaticMeshActor para mover/ocultar um objeto). Salve o arquivo.

#### Passo 4 — Reempacotar de volta para `.utoc` / `.ucas` / `.pak`
1. Use o `retoc` para converter de volta para IoStore (Zen):
   ```powershell
   .\retoc.exe to-zen --version UE4_27 `
     --input "C:\ModWork\Sil_Unpacked" `
     --output "C:\ModWork\Sil_Output\Sil_LondonDungeon_Edit_P.utoc"
   ```
2. **Importante:** Como isso gera um mod modificado diferente do original `#1520949`, você **não pode** deixar dois mods conflitantes com os mesmos caminhos ativos ao mesmo tempo — teria que distribuir o pacote alterado como **Custom Pak (`customPaks`)** ou em substituição controlada pelo Launcher.

---

### Caminho 3 (Controle Total): Reconstruir ou Pedir Projeto-Fonte
* O `.uplugin` do mod mostra que o autor é **`silverxstardust`**. Se a equipe quiser editar a arquitetura inteira visualmente no editor 3D da Unreal, só há duas vias:
  1. Contatar o autor para obter/licenciar o projeto-fonte do Creator Kit, **ou**
  2. Construir um Beco Diagonal próprio no **Hogwarts Legacy Creator Kit** (tutorial na Parte B abaixo) — o que dá **100% de controle** sobre lojas, otimização FPS e interiores conectados.

---

## 4. Parte B — Tutorial: Como Criar Novos Mapas e Interiores do Zero

Este é o fluxo oficial para criar **um novo interior** (ex.: *Ministério da Magia*, *Sede da Ordem*, *Lojas internas do Beco Diagonal*, *Enfermaria expandida*, *Salas de Aula extras*, *Masmorra de Evento*) ou **um mapa isolado inteiro**.

### Passo 1: Instalar o Hogwarts Legacy Creator Kit
1. Abra a **Epic Games Store** no PC, procure por **Hogwarts Legacy Creator Kit** e instale em um SSD rápido (reserve **450–600 GB livres**).
2. Vincule sua conta **WB Games** + **Epic Games** + **CurseForge** (se for usar o Cloud Cooking oficial).
3. **Regra importante:** Sempre abra o Creator Kit **pelo botão Iniciar da Epic Games Store** (não dê duplo clique direto no `.uproject` nem desative plugins nativos do projeto, pois isso quebra a validação na hora de empacotar).

### Passo 2: Criar um Novo Mod no Template de Mapa/Dungeon
1. Com o Creator Kit aberto, clique em **Create Mod** na barra superior.
2. Escolha o template **Dungeon Mod** (ele já cria as pastas `Maps/`, `Data/`, o arquivo `DungeonTable` e referências de iluminação prontas).
3. Dê um nome limpo **sem espaços nem acentos** (use apenas letras, números e `_`, ex.: `Accio_Ministerio_Interior`).
4. Clique em **Create Mod**.

### Passo 3: Montar o Mapa / Interior (`.umap`)
1. No **Content Browser**, vá até a pasta `Maps/` do seu mod e abra o mapa template (ou crie um novo Level lá dentro).
2. *(Dica de ouro)* Confira na janela **Levels** qual nível/subnível está selecionado em negrito (**Current Level**) antes de arrastar objetos para a cena.
3. **Construa o ambiente:**
   * Arraste paredes, pisos, tetos, colunas, móveis e props da biblioteca nativa do Hogwarts Legacy que já vem dentro do Creator Kit.
   * Adicione iluminação (`PointLight`, `SpotLight`, `DirectionalLight` / `SkyLight` / `ExponentialHeightFog` se for área aberta) — interiores sem luz ficam totalmente escuros.
4. **Adicione os pontos obrigatórios:**
   * **`PlayerStart`:** Coloque pelo menos um `PlayerStart` onde o jogador deve nascer ao teleportar com `usePlayerStart: true` no ArcaneMP.
   * **`NavMeshBoundsVolume`:** Envolva todo o chão caminhável e faça o build de navegação (essencial se for colocar NPCs ou criaturas com movimento).
5. **Se quiser dividir em subníveis (opcional, bom para mapas grandes):**
   * Crie subníveis separados para Estrutura/Geometria (`_Render`), Luz (`_Light`) e Efeitos (`_FX`) na janela **Levels** — exatamente como o próprio Hogwarts Legacy faz em Azkaban (`Azkaban_Dungeon` + `Azkaban_Render_1` + `Azkaban_Dungeon_Light`).

### Passo 4: Registrar o Mapa na `DungeonTable` (Opcional para Portas Nativas)
*Se o mapa for acessado apenas por scripts do ArcaneMP (`travelToMap`), o `PlayerStart` já resolve o spawn. Mas se você também quiser usar portas/entradas nativas do jogo ou registrar na UI do Creator Kit:*
1. Abra a pasta `Data/` do seu mod e abra a tabela **`DungeonTable`**.
2. Edite ou adicione uma linha:
   * **Row Name:** Nome exato do seu mapa (ex.: `Accio_Ministerio_Interior`).
   * **Dungeon Level:** Aponte para o arquivo `.umap` que você criou em `Maps/`.
3. *(Opcional — Entrada física no Overland)* Abra um setor do `Overland` (`Content > Levels > Overland > ...`), arraste `BP_DungeonEntrance`, aponte **Dungeon Name** para a sua linha e clique em **Register Dungeon**. Dentro do interior, configure a saída com a Tag `<NomeDaDungeon>_EXIT`.
4. Gere o minimapa pela ferramenta do kit e preencha os nomes na tabela de localização.

### Passo 5: Cozinhar e Empacotar o Seu Mapa (2 Opções)

#### Opção A — Oficial via CurseForge Cloud Cooking (Gera Mod ID igual ao `#1520949`)
*É o jeito mais seguro e compatível com `server.json -> mod.curseforge.mods`:*
1. No Creator Kit, use o widget de upload/publicação para enviar o mod ao **CurseForge for Studios**.
2. Os servidores da CurseForge/WB fazem o **Cloud Cooking** (cozinham e validam tudo automaticamente; acompanhe o *Message Log* se houver erro de validação).
3. Você **não precisa deixar público**: mantenha o projeto como **Draft / Unpublished** e adicione até 5 contas na aba **Team Members / Testers** (com *Cross Platform Testing*) — ou publique quando estiver pronto.
4. Baixe pelo cliente do jogo para obter a pasta completa `Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>\` (contendo o `.uplugin` + `.pak`/`.ucas`/`.utoc`) e o **Mod ID** numérico.

#### Opção B — Cozimento Local em `.pak` / `.ucas` / `.utoc` (Para Teste Rápido ou `customPaks`)
1. No Content Browser do Creator Kit, selecione a pasta raiz do seu mod (mapas, materiais, meshes, tabelas).
2. Clique com o botão direito → **Asset Actions → Assign to Chunk...** → informe um Chunk ID livre (ex.: `111`) → clique em **Save All**.
3. No menu superior: **File → Package Project → Build Configuration → Shipping**.
4. Clique em **File → Package Project → Windows (x64)** e escolha uma pasta de saída (ex.: `C:\ModBuild\`). *(O primeiro cook demora bastante; os próximos são incrementais.)*
5. Ao concluir, entre em:
   ```text
   C:\ModBuild\WindowsNoEditor\Phoenix\Content\Paks\
   ```
   Você encontrará o trio `pakchunk111-WindowsNoEditor.pak`, `.ucas` e `.utoc`.
6. **Para testar offline no jogo base antes do servidor:**
   Renomeie os 3 arquivos mantendo exatamente o mesmo prefixo terminado em `_P` (ex.: `AccioMinisterio_P.pak`, `AccioMinisterio_P.ucas`, `AccioMinisterio_P.utoc`) e copie para:
   ```text
   ...\Hogwarts Legacy\Phoenix\Content\Paks\~mods\
   ```
   *(Crie a pasta `~mods` se não existir.)*

> **Nota importante sobre a Opção B vs Opção A:** O carregador oficial de mods in-game do Hogwarts Legacy valida mods pelo ecossistema CurseForge/Cloud Cooking. Por isso, para distribuição limpa e garantida aos jogadores via `server.json` + `library.json`, **a Opção A (CurseForge Mod ID — público ou privado via `manifest.json` + VPS)** é o padrão mais estável. Se optar por **Custom Paks** diretos (`customPaks` no Launcher), teste antes no cliente ArcaneMP para confirmar que o pacote cozido localmente monta sem erros no `client/files/paks/`.

---

## 5. Parte C — Como Importar o Mapa no Servidor ArcaneMP e no Accio RP Launcher

Depois de ter o mapa pronto e empacotado, siga os 3 passos abaixo para colocá-lo rodando no servidor e acessível para todos os jogadores:

### Passo 1 — Distribuir os Arquivos aos Jogadores (Via Accio RP Launcher + VPS)

#### Caso 1: Seu mapa é um Mod CurseForge (tem `<modId>_<fileId>` e `.uplugin`)
1. Adicione o ID numérico em [server/server.json](file:///c:/Games/VICCS_Accio_HL_Server/server/server.json):
   ```json
   "mod": {
     "curseforge": {
       "mods": ["1520949", "SEU_NOVO_MOD_ID"]
     },
     "autoRespawn": true
   }
   ```
2. Compacte a pasta do mod (`Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>\`) em um `.zip` mantendo a estrutura (`.uplugin` e `Content\...` dentro de `<modId>_<fileId>.zip` ou na raiz conforme o padrão atual de `1520949_9012969.zip`) e coloque em:
   ```text
   launcher/dist-assets/mods/<modId>_<fileId>.zip
   ```
3. Rode o gerador de manifesto para atualizar [launcher/manifest.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.json) com tamanho e SHA-256 automaticamente:
   ```powershell
   npm --prefix launcher run manifest
   ```
4. Suba o `.zip` e o `manifest.json` atualizado para a **VPS (`45.146.81.41:27080`)**, onde roda [scripts/manifest-server.mjs](file:///c:/Games/VICCS_Accio_HL_Server/scripts/manifest-server.mjs), e atualize a chave `launcher_manifest` na tabela `public.accio_settings` do **Supabase (`ACCIO_Rp`)**.
5. Pronto: o [mod_sync.rs](file:///c:/Games/VICCS_Accio_HL_Server/launcher/src-tauri/src/mod_sync.rs) do **Accio RP Launcher** vai baixar, extrair para `Documents\Hogwarts Legacy\Mods\87986\` e registrar em `library.json` (com UTF-8 BOM) automaticamente no PC de todo jogador!

#### Caso 2: Seu mapa é um Custom Pak direto (`.pak` / `.ucas` / `.utoc` sem CurseForge)
1. Coloque os arquivos `MeuMapa_P.pak`, `MeuMapa_P.ucas` e `MeuMapa_P.utoc` na pasta servida pela VPS (`launcher/dist-assets/mods/`).
2. Calcule o SHA-256 e o tamanho em bytes de cada arquivo (`Get-FileHash <arquivo> -Algorithm SHA256` no PowerShell).
3. Adicione os 3 arquivos em `customPaks` dentro de [launcher/manifest.example.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.example.json) e rode `npm --prefix launcher run manifest`:
   ```json
   "customPaks": [
     {
       "filename": "MeuMapa_P.pak",
       "downloadUrl": "http://45.146.81.41:27080/mods/MeuMapa_P.pak",
       "sha256": "<sha256_64_chars>",
       "size": 123456
     },
     {
       "filename": "MeuMapa_P.ucas",
       "downloadUrl": "http://45.146.81.41:27080/mods/MeuMapa_P.ucas",
       "sha256": "<sha256_64_chars>",
       "size": 12345678
     },
     {
       "filename": "MeuMapa_P.utoc",
       "downloadUrl": "http://45.146.81.41:27080/mods/MeuMapa_P.utoc",
       "sha256": "<sha256_64_chars>",
       "size": 45678
     }
   ]
   ```
4. Suba os arquivos e o `manifest.json` para a VPS e atualize o `launcher_manifest` no Supabase. O `mod_sync.rs` do Launcher baixa e valida tudo automaticamente dentro de `client/files/paks/`.

---

### Passo 2 — Cadastrar o Mapa no Painel F4 (`viccs-admin`) para Testar ao Vivo

Para poder ir até o novo mapa imediatamente com `/tpworld` ou pela aba **Teleportes** do painel **F4**:

1. Descubra o caminho exato do `.umap` (olhando no Creator Kit ou no FModel). Regra de caminho da Unreal Engine:
   * Se o plugin se chama `Accio_Ministerio_Interior` e o arquivo está em `Content/Maps/Ministerio_Atrio.umap`, o caminho para o servidor é:
     ```text
     /Accio_Ministerio_Interior/Maps/Ministerio_Atrio
     ```
2. Adicione um novo preset em [server/resources/viccs-admin/config/default.json](file:///c:/Games/VICCS_Accio_HL_Server/server/resources/viccs-admin/config/default.json) (ou em `server/data/viccs-admin.json` como override):
   ```json
   {
     "id": "ministerio-atrio",
     "name": "Ministério da Magia · Átrio",
     "category": "special",
     "categoryLabel": "Locais Isolados & Especiais",
     "subtitle": "Mapa customizado do Ministério da Magia (Mod #SEU_MOD_ID).",
     "method": "map",
     "areaId": "Ministerio_Atrio",
     "map": "/Accio_Ministerio_Interior/Maps/Ministerio_Atrio",
     "usePlayerStart": true,
     "levels": [],
     "requiresMod": {
       "provider": "curseforge",
       "id": "SEU_MOD_ID",
       "label": "Mod CurseForge #SEU_MOD_ID"
     },
     "tags": ["ministerio", "atrio", "londres", "custom"]
   }
   ```
   > **Regra crítica do ArcaneMP:** Se usar `"usePlayerStart": true` (sem `"position"`), **NUNCA** defina `"yaw"`! O host rejeita `travelToMap` com o erro `options.yaw needs options.position`. Quando você já estiver dentro do mapa, abra o F4 → aba **Coords**, copie suas coordenadas `{ x, y, z, yaw }` e só então adicione `"position"` + `"yaw"` (removendo `"usePlayerStart": true`) se quiser spawnar em um ponto específico.
3. Reinicie o servidor e teste no chat com `/tpworld ministerio-atrio` (ou pelo botão **Teleportar** na aba Teleportes do **F4**).

---

### Passo 3 — Criar Portas/Portais Automáticos para Jogadores (RP Imersivo)

Quando o mapa estiver testado, jogadores comuns não devem usar comando `/tpworld`. Conecte a entrada física (por exemplo, a lareira do Caldeirão Furado ou uma cabine telefônica de Londres) usando `hmp-interact` + `player.travelToMap` no servidor:

```js
// Exemplo conceitual server-side (resource VICCS + hmp-interact):
// 1. Registra ponto de interação no Overland ou no Beco Diagonal
// 2. Ao jogador pressionar [F] (ou confirmar pelo Olho Mágico Alt):
player.travelToMap('/Accio_Ministerio_Interior/Maps/Ministerio_Atrio', {
  // Se quiser spawnar direto no PlayerStart do mapa:
  // (deixe sem position e sem yaw)
  // Se quiser ponto exato em cm:
  position: { x: 1200, y: -450, z: 120 },
  yaw: 90,
  // Opcional: subníveis extras
  // levels: ['/Accio_Ministerio_Interior/Maps/Ministerio_Light']
});
```

E dentro do novo mapa, coloque outro ponto `hmp-interact` na porta de saída chamando `player.travelToMap('/Game/Levels/Overland/Overland', { position: { x, y, z }, yaw })` (ou `player.fastTravel('FT_HW_GreatHall')` / ponto em Hogsmeade) para devolver o jogador ao mundo principal!

---

## 6. Resumo Rápido de Decisão (Qual Caminho Escolher?)

| O que você quer fazer? | Melhor solução |
| :--- | :--- |
| Colocar NPCs, lojas, portas interativas e móveis/objetos no Beco Diagonal atual (`#1520949`) | **Caminho 1.1:** Scripts no servidor (`hmp-npcs`, `hmp-interact`, `hmp-shops`, `hmp-doors`, `WorldObject`/`Blueprints`) — sem mexer nos arquivos do mod. |
| Acrescentar prédios/salas extras conectadas ao Beco Diagonal atual | **Caminho 1.2:** Criar mod complementar no **Creator Kit** e carregar via `levels` em `travelToMap`, ou criar um interior separado e conectar por porta `hmp-interact`. |
| Descobrir nomes internos de subníveis/atores do Beco Diagonal `#1520949` | **FModel** (leitura direta dos `.utoc/.ucas` em `1520949_9012969`). |
| Alterar texto/tabela ou deslocar 1 objeto específico de um mod cozido | **retoc** (`to-legacy` / `to-zen`) + **UAssetGUI**. |
| Criar novos mapas, salões, escolas, ministério ou um Beco Diagonal 100% seu | **Hogwarts Legacy Creator Kit** (Epic Games) + **Dungeon Mod Template** + **CurseForge Cloud Cooking** (ou `customPaks`) + **Launcher + `viccs-admin`**. |

