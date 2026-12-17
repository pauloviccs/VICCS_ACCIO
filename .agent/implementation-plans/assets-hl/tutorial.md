# Tutorial — Assets nativos de Hogwarts Legacy no Accio (ArcaneMP)

> Para o Paulo e para agentes. Fontes locais: `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`, `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`, `.agent/skills/hl-native-assets-extraction.md` (repo `VICCS_ACCIO`). Fontes web consultadas em 17/12/2026, listadas no fim. Em conflito sobre o framework, vence a doc oficial do ArcaneMP: https://docs.arcane.mp

## 1. A ideia em uma frase

O jogador já tem o jogo inteiro instalado. O servidor **não envia** modelo 3D, partícula nem som — envia um **endereço de texto** (`/Game/...`) e o cliente carrega o asset que já está no disco dele. Só a interface web (CEF) é exceção: ela não lê `.pak`, então ícone/moldura/fonte de UI precisam ser **exportados como arquivo** (`.png`) e embarcados no resource.

| Destino | O que | O que você faz | Download p/ jogador |
|---|---|---|---|
| **Engine** (mundo) | Props `SM_*`/`BP_*`, VFX Niagara `VFX_NS_*`/`P_*`, áudio Wwise, animações `AM_*`/`AS_*` | Descobre o path no FModel e referencia no código/config | Zero |
| **CEF / WebView** (UI) | Ícones, molduras, pergaminhos, mapas/tiles, fontes | Exporta `.png` (alpha) e salva em `viccs-ui/ui/assets/...` | Vai no pacote do resource (`files`) |

Regra prática: se aparece **no mundo 3D ou sai pela caixa de som da engine**, é path. Se aparece **dentro de um painel HTML**, é arquivo exportado.

## 2. Downloads (só fontes oficiais/comunidade conhecida)

| Ferramenta | Para quê | Link |
|---|---|---|
| **FModel** (principal) | Explorar `.pak`/`.utoc`/`.ucas`, preview, exportar textura, copiar path | Download: https://fmodel.app/download · Releases: https://github.com/4sval/FModel/releases · Instalação: https://github.com/4sval/FModel/wiki/Installing-FModel |
| **FModel-HL** (fork da comunidade HL) | Versão especial p/ builds pós-jan/2025 do jogo, citada na Modding Wiki | Guia que a referencia: https://www.modding.wiki/en/hogwartslegacy/developers/json2da · fork antigo: https://github.com/LongerWarrior/FModel/releases/tag/HW_1.0.0.0 |
| **UModel / UE Viewer** (opcional) | Inspecionar esqueleto, sockets (ponta da varinha/mão), animação frame a frame | https://www.gildor.org/en/projects/umodel · fonte: https://github.com/gildor2/UEViewer |
| **Modding Wiki — HL** | Setup, estrutura interna, guias da comunidade | https://modding.wiki/en/hogwartslegacy/developers/getting-started |
| **ArcaneMP — doc oficial** | Manifest, Web views/CEF, APIs | https://docs.arcane.mp · Web views: https://docs.arcane.mp/guides/user-interface/web-views/ · Primeiro resource: https://docs.arcane.mp/guides/getting-started/first-resource/ · Scripting: https://arcane.mp/scripting |
| **Foundations** (stack oficial) | Resources `hmp-*` de referência | https://github.com/arcane-mp/foundations |

Pré-requisitos do FModel: Windows, executável portátil (extrair o `.zip` numa pasta própria — ele cria `Output/` ao lado do exe) e .NET recente (a wiki de instalação indica .NET 10+ na versão atual; conferir na página ao baixar).

## 3. Configurar o FModel para Hogwarts Legacy

O jogo é **UE 4.27.2 customizada** (codinome interno *Phoenix*); os arquivos ficam em `Hogwarts Legacy\Phoenix\Content\Paks\` (`pakchunk*-WindowsNoEditor.pak/.utoc/.ucas` + `global.utoc/.ucas`).

1. Extraia o FModel numa pasta dedicada (ex.: `C:\Ferramentas\FModel\`) e abra `FModel.exe`.
2. **Directory → Selector** (ou “Add Undetected Game”, se não detectar): aponte para a raiz da instalação (onde está `HogwartsLegacy.exe`, ex.: `...\SteamLibrary\steamapps\common\Hogwarts Legacy\`). Alguns guias da comunidade apontam direto para `Phoenix\Content\Paks` — se a árvore não montar, tente a outra forma.
3. **UE Version:** preset **`Hogwarts Legacy`**, se existir na sua versão; senão **`GAME_UE4_27`**.
4. **Loading Mode → All** na aba Archives, para montar a árvore completa (`Phoenix/Content/...`).
5. Defina a pasta de saída (Settings → Output Directory) num lugar fora do repo, ex.: `C:\Ferramentas\FModel\Output\`. Exportação bruta **não** entra no git; só o arquivo final, renomeado e otimizado, entra no resource.

### 3.1 AES e `.usmap` — leia antes de caçar chave

- **Este tutorial não reproduz nenhuma chave AES**, e você provavelmente não precisa de nenhuma: relatos da comunidade indicam que os arquivos do HL **não são criptografados com AES** e que o jogo **não usa unversioned properties** (logo, `.usmap` não seria obrigatório para navegar/exportar textura).
- Os guias locais do Accio, porém, mandam configurar **Local Mapping File (`.usmap`)** — ele ajuda a ler propriedades serializadas de Blueprints/DataTables quando elas vêm sem nome. Trate como **opcional/condicional**: primeiro tente sem; se Blueprint/DataTable abrir ilegível, aí sim baixe o `.usmap` de fonte da comunidade HL (Modding Wiki / NexusMods, seção de ferramentas) compatível com a **versão atual do seu jogo**, e aponte em Settings → Local Mapping File.
- Se o FModel atual não abrir os arquivos de uma build nova do jogo, a Modding Wiki indica o **FModel-HL** (fork específico, compatível com versões pós-jan/2025) em vez do FModel genérico. Confira a data/versão antes de baixar qualquer fork.
- Erro comum citado na wiki: falta de `oo2core_9_win64.dll` (Oodle) em `Output\.data\`. Se aparecer, siga a instrução da página do JSON2DA linkada acima — não baixe DLL de site aleatório.
- Nunca cole chave, `.usmap` ou arquivo do jogo em repositório público, chat ou documento do projeto. Ferramenta e mapping ficam **na sua máquina**.

## 4. Onde fica cada coisa (`Phoenix/Content/`)

| Pasta no FModel | Conteúdo | Destino no Accio |
|---|---|---|
| `UI/Icons/Spells/` | Ícones de feitiços | Exportar PNG → `viccs-ui/ui/assets/hl/spells/` |
| `UI/Icons/Gear/` | Chapéus, capas, uniformes, varinhas… | PNG → `hl/items/` (conferir o que já existe) |
| `UI/Icons/Potions/` | Poções e ingredientes | PNG → `hl/potions/` |
| `UI/Icons/Beasts/`, `UI/Icons/Brooms/` | Criaturas, vassouras | PNG → `hl/icons/` ou pasta própria, seguindo `estrutura-pastas.md` |
| `UI/Icons/Houses/` | Brasões das casas | **Não duplicar**: o projeto usa `ui/assets/emblemas/*.png` |
| `UI/Textures/`, `UI/HUD/` | Molduras, divisores, pergaminho | PNG com alpha → `hl/icons/` ou `hud/` |
| `UI/Fonts/` | Fontes do jogo (`.ufont` ≈ TTF) | Só com decisão do Paulo — a Nova IDV usa Cinzel/Plus Jakarta Sans/EB Garamond/JetBrains Mono empacotadas |
| `VFX/` | Niagara `VFX_NS_*`, Cascade `P_*` | Path `/Game/VFX/...` via API `Fx` / configs de `viccs-spells`, `viccs-quests` |
| `Environment/`, `Props/`, `Gameplay/` | `SM_*`, `BP_*` (caldeirão, baú, móvel…) | Path via `WorldObject.create` / catálogos de `viccs-builder`, `viccs-zones` |
| `Audio/` | Eventos Wwise, SoundCues | Path/nome de evento via API `Audio` / registry de sons de UI |
| `Animation/` | `AM_*`/`AS_*` (emote, sentar, conjurar) | Path via `Character`/`playClip` |
| `Data/`, `Gameplay/` | DataTables, balanceamento original | Referência de leitura p/ configs em `server/data/` — não copiar tabela inteira |

> Nomes de pasta/asset acima são o mapa dos guias locais; **confirme na sua árvore do FModel** antes de registrar qualquer path. Asset que você não viu aberto no FModel não entra em config como se existisse — entra como `TODO [FModel]`.

## 5. Exportar ícone/textura para a UI (CEF)

1. Navegue até a pasta (ex.: `Phoenix/Content/UI/Icons/Spells/`) e localize o `.uasset` da textura.
2. Botão direito → **Export Texture (.png)** / **Save Texture** (pasta inteira também exporta). O FModel salva com transparência em `Output\Exports\`.
3. Confira o PNG: alpha presente, sem fundo preto embutido, resolução suficiente para o maior tamanho de exibição (slot de HUD ≠ tela cheia — não embarque 1024px para um slot de 48px sem motivo; peso do pacote é download de todo jogador).
4. Renomeie para o padrão do projeto (minúsculas, sem prefixo `UI_T_Icon_...`): ex. `incendio.png`. Veja `estrutura-pastas.md`.
5. Copie para `server/resources/viccs-ui/ui/assets/hl/<categoria>/`.
6. **Manifest:** no `viccs-ui`, `package.json` → `mafiahub.files` já é `["client/main.js", "ui/**/*"]`, então arquivo novo sob `ui/` já embarca — **não precisa editar manifesto**. Em outro resource, confira o `files` dele antes (doc: https://docs.arcane.mp/guides/user-interface/web-views/).
7. Na página, referencie por **caminho relativo** (ex.: `../assets/hl/spells/incendio.png`, conforme a tela) ou pelo endereço completo `fw://resources/viccs-ui/ui/assets/hl/spells/incendio.png` quando vier de outro resource. Caminho começando com `/` aponta para outro resource.
8. Registre no catálogo (seção 7) com a origem: `// origem FModel: Phoenix/Content/UI/Icons/Spells/<arquivo>.uasset`.

Proibido na UI: `.uasset`, `.dds`, `.pak` direto no HTML/CSS — o CEF não lê. E **sem `backdrop-filter`** no CEF OSR do ArcaneMP (glitch sob Lumos, regra do projeto): fundo sólido/translúcido dos tokens da Nova IDV.

## 6. Copiar path de engine (3D/VFX/áudio/animação)

Conversão obrigatória:

```text
FModel:   Phoenix/Content/VFX/Spells/Incendio/VFX_NS_Incendio_Impact.uasset
ArcaneMP: /Game/VFX/Spells/Incendio/VFX_NS_Incendio_Impact.VFX_NS_Incendio_Impact
```

1. `Phoenix/Content/` → `/Game/`
2. Remova `.uasset`
3. Repita o nome final após um ponto: `.NomeDoAsset`

Atalho: botão direito no asset → **Copy Package Path** (copia `/Game/Pasta/Nome`); acrescente `.Nome` no fim. Exemplo acima é ilustrativo do formato (veio do guia local) — valide o asset real na sua instalação antes de usar.

Depois: **não cole o path na lógica**. Ele vai para o catálogo/config do sistema dono (seção 7), e o gameplay usa o ID semântico (`incendio`, `COIN_GAIN`, `house_points`…).

## 7. Catálogo centralizado (como o Accio organiza)

- Paths `/Game/...` e ícones vivem em **config/registry**, nunca espalhados: `server/data/*.json` + `config/*.default.json` do resource dono (ex.: `viccs-spells`, `viccs-builder-catalog`, `viccs-seating`), com validação no servidor (`normalizeModelPath`/`SAFE_MODEL_RE`, conforme a skill local).
- Fluxo: servidor valida a regra e emite só o **ID semântico** → cliente/UI consulta o catálogo → executa VFX/som local ou troca o ícone. Cliente nunca decide regra de jogo.
- Asset ainda não extraído: placeholder explícito com fallback seguro (ícone genérico da Nova IDV ou nenhum efeito), marcado assim:

```js
// TODO [FModel]: extrair de Phoenix/Content/UI/Icons/Spells/ e salvar em viccs-ui/ui/assets/hl/spells/
icon: "assets/hl/spells/_fallback.png"
```

- `viccs-core` é a espinha dorsal (registry de saúde, EraGate, config em camadas, auditoria — só `serverScripts`, sem UI). **Catálogo de assets não mora no `viccs-core`**; ele mora no resource dono do sistema e, para UI compartilhada, no `viccs-ui`. Não crie dependência nova no core só para guardar path.

## 8. Nova IDV: asset HL entra, identidade antiga não volta

- Ícone/moldura HL é **conteúdo**; a moldura da tela, cor, fonte e espaçamento são da **Nova IDV ACCIO** (bordô/obsidiana + ouro saturado): base `#0A0808`, superfície `#141010`, ouro `#D89B35`/`#F5D276`, cobre `#9E4F1C`, bordô `#2B080A`; Cinzel (títulos), Plus Jakarta Sans (corpo), JetBrains Mono (números), EB Garamond (cartas).
- Não ressuscitar azul-noite `#090e17`, ouro pálido `#c9b07a`/`#ead6a6`, Marcellus/Source Sans 3/Crimson Pro — nem “porque o asset original combina”. Se o ícone HL tiver fundo/tons que brigam com a IDV, trate com fundo de slot dos tokens, não repintando a tela.
- Referência visual externa (Chronix etc.) é estudo de sistema, **não** paleta: o contexto Chronix cita `backdrop-filter: blur()` e azul-ardósia — ambos fora do Accio (CEF OSR + Nova IDV).

## 9. Direitos e limites (importante)

- Extrair da **sua cópia legal** para estudar/referenciar no seu servidor é o fluxo da comunidade; **redistribuir** asset bruto do jogo (pacote de ícones, modelo, som) fora do contexto do servidor — site público, download avulso, venda — é outra coisa e não deve ser feito. Ícone embarcado no resource só chega a quem já tem o jogo e conecta no servidor; mesmo assim, mantenha o mínimo necessário e nunca publique o acervo extraído como “pack”.
- Não extraia nem compartilhe chave AES, executável, `.pak` ou mapping de terceiros.
- Se um dia o Accio tiver página/loja pública, use arte própria/licenciada nela, não asset HL extraído.

## 10. Problemas comuns

| Sintoma | Causa provável | Correção |
|---|---|---|
| Árvore vazia / archives não montam | Diretório errado ou preset de engine errado | Raiz da instalação (ou `Phoenix\Content\Paks`), preset HL/`GAME_UE4_27`, Loading Mode All |
| Build nova do jogo não abre | FModel genérico atrasado | FModel-HL da comunidade (seção 3.1), conferindo versão/data |
| Blueprint/DataTable ilegível | Propriedade sem nome | `.usmap` compatível da comunidade em Local Mapping File |
| Erro de Oodle/DLL | `oo2core_9_win64.dll` ausente | Seguir a wiki HL (seção 3.1), sem DLL de site aleatório |
| PNG com fundo preto | Exportou sem alpha / textura é máscara | Reexportar como PNG, conferir canais; se for máscara, tratar como máscara no CSS, não como ícone |
| Ícone não aparece in-game | Fora do `files`, caminho absoluto errado ou cache de pacote | Conferir `mafiahub.files`, caminho relativo/`fw://resources/...`, reconectar |
| VFX/prop não spawna | Path sem `.Nome` final, asset de outro chunk não carregado, ou path inventado | Recopiar com Copy Package Path + `.Nome`; testar isolado antes de ligar no sistema |
| Tela “quebrou” após asset novo | PNG gigante / `backdrop-filter` / foco de view | Reduzir imagem, remover blur, conferir foco/ESC (doc Web views) |

## 11. Fontes

Locais (repo): guia completo de extração, contexto Chronix e skill `hl-native-assets-extraction` (caminhos na abertura). Web (17/12/2026): FModel (download/releases/wiki de instalação), Modding Wiki HL (Getting Started; JSON2DA p/ FModel-HL e Oodle), ArcaneMP docs (Web views; First resource; Scripting), Foundations, UModel. Divergência registrada: guias locais tratam `.usmap` como passo padrão; relatos web indicam HL sem AES e sem unversioned properties — por isso a seção 3.1 manda tentar sem e só adicionar mapping se precisar.
