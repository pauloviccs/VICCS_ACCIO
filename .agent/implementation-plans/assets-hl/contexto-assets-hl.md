# Contexto (.agent) — Assets nativos HL → ArcaneMP / Accio

> Arquivo de contexto para agentes (Antigravity/Gemini e afins). Destino sugerido no repo: `.agent/context/contexto-assets-hl.md` (complementa, não substitui, `guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`, `contexto_de_arquitetura_e_assets_arcanemp_chronix.md` e `.agent/skills/hl-native-assets-extraction.md`). Em conflito sobre framework: https://docs.arcane.mp vence. Em conflito visual: Nova IDV ACCIO vence (website/`tokens.css`), nunca referência externa.

## 1. Modelo mental (não negociar)

Hogwarts Legacy = UE 4.27.2 customizada (*Phoenix*), arquivos em `Phoenix/Content/Paks/` (`.pak`/`.utoc`/`.ucas`) já no cliente de cada jogador. ArcaneMP injeta rede/scripting (Node no servidor, V8 sandboxed no cliente, CEF para UI). Logo, **dois destinos e só dois**:

1. **Engine (zero download):** prop/VFX/áudio/animação referenciados por path `/Game/Pasta/Nome.Nome`. Nunca exportar o arquivo para o servidor.
2. **CEF/WebView (arquivo embarcado):** ícone/moldura/mapa/fonte exportados (`.png` com alpha) para `server/resources/viccs-ui/ui/assets/...`, declarados via `mafiahub.files` (no `viccs-ui` já é `ui/**/*`) e carregados por caminho relativo ou `fw://resources/viccs-ui/ui/...`.

CEF não lê `.pak`/`.utoc`/`.uasset`/`.dds`. Página renderiza sem GPU: sem WebGL, sem animação pesada, **sem `backdrop-filter`** (CEF OSR; glitch sob Lumos — regra do projeto, mesmo que referência externa use blur).

## 2. Extração (resumo operacional; detalhe em `tutorial.md`)

- Ferramenta: **FModel** (https://fmodel.app/download · https://github.com/4sval/FModel/releases), preset `Hogwarts Legacy` ou `GAME_UE4_27`, Loading Mode All. Build nova do jogo que não abre no FModel genérico → fork **FModel-HL** citado pela Modding Wiki (https://www.modding.wiki/en/hogwartslegacy/developers/json2da). UModel (https://www.gildor.org/en/projects/umodel) só para inspecionar esqueleto/socket/animação.
- **AES/`.usmap`:** não reproduzir, não versionar, não pedir chave em chat/repo. Relatos da comunidade: HL sem criptografia AES e sem unversioned properties; guias locais mandam `.usmap`. Regra: tentar sem; `.usmap` da comunidade (compatível com a versão do jogo) só se Blueprint/DataTable abrir ilegível, guardado fora do repo.
- **Fonte local permanente (PNG, nome raw):** `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content` — **procure ali antes de criar imagem/ícone; copie só o que o recurso usa, mantendo o nome raw.**
- Exportação bruta fica fora do git (`Output/Exports/` do FModel). Só entra no repo o arquivo efetivamente usado pelo recurso, **mantendo o nome raw** original (com origem registrada no catálogo).
- **Nunca inventar path.** Asset não visto aberto no FModel = placeholder `// TODO [FModel]: extrair de Phoenix/Content/...` + fallback seguro. Exemplo de formato ≠ asset confirmado.

## 3. Conversão de path

```text
Phoenix/Content/<Pasta>/<Nome>.uasset  →  /Game/<Pasta>/<Nome>.<Nome>
```

Atalho FModel: Copy Package Path + acrescentar `.<Nome>`. Path sem o sufixo repetido não carrega.

## 4. Onde cada asset mora no Accio

| Tipo | Origem HL (`Phoenix/Content/...`) | Destino |
|---|---|---|
| Ícones feitiço/poção/item/criatura/vassoura | `UI/Icons/{Spells,Potions,Gear,Beasts,Brooms}` | PNG em `viccs-ui/ui/assets/hl/{spells,potions,items,icons,brooms}/` |
| Brasões de casa | `UI/Icons/Houses/` | Já existe: `viccs-ui/ui/assets/emblemas/*.png` — **nunca** `assets/houses/` |
| Molduras/pergaminho/HUD | `UI/Textures/`, `UI/HUD/` | PNG em `hl/icons/` ou `hud/`, sobre tokens Nova IDV |
| Mapas/tiles de radar | (catálogo de mapas do projeto) | `ui/assets/maps/radar/` com o mesmo nome do mapa, sem sufixo `-radar` |
| VFX | `VFX/` (`VFX_NS_*`, `P_*`) | Path em config de `viccs-spells`/`viccs-quests`, API `Fx` |
| Props/meshes | `Environment/`, `Props/`, `Gameplay/` (`SM_*`, `BP_*`) | Path em catálogo `viccs-builder`/`viccs-zones`, `WorldObject.create` |
| Áudio | `Audio/` (Wwise/SoundCue) | Registry de sons (UI/gameplay), API `Audio` |
| Animação | `Animation/` (`AM_*`, `AS_*`) | Config do sistema dono, `Character`/`playClip` |
| DataTables | `Data/`, `Gameplay/` | Só leitura/referência p/ `server/data/*.json` |

Estrutura completa e nomenclatura: `estrutura-pastas.md` (mesma pasta deste arquivo).

## 5. Arquitetura: catálogo, autoridade, viccs-core

- **Catálogo centralizado, config-driven:** nenhum `/Game/...` hardcoded em lógica de gameplay. Path/ícone vive em `server/data/*.json` + `config/*.default.json` do resource dono, com validação server-side (`normalizeModelPath`/`SAFE_MODEL_RE` onde já existe). Gameplay usa ID semântico (`incendio`, `COIN_GAIN`); servidor valida e emite o ID; cliente/UI resolve no catálogo e executa localmente.
- **Autoridade:** servidor (Node) decide regra, inventário, Galeões/Cristais, pontos de casa, permissão; cliente (V8) apresenta e captura input; UI (CEF) só renderiza e devolve `callEvent(nome, payload)` (exatamente 2 argumentos, payload JSON em texto ou `null`). Evento antes da página escutar é perdido: página sinaliza prontidão (`x:ready`).
- **`viccs-core` não é depósito de assets.** Ele é server-only (registry/saúde, EraGate, config em camadas, auditoria, bridges; priority 20, sem `files`/UI). Catálogo de asset fica no resource dono; UI compartilhada fica no `viccs-ui` (priority 25, depende do `viccs-core` — dependência existente, não criar ciclo nem dependência nova no core para guardar path/ícone).
- **Manifest:** tudo que chega ao jogador é derivado do `package.json`/`mafiahub`: `clientScripts`+`sharedScripts`+`files`+`package.json` embarcam; `serverScripts` nunca. Asset novo em resource sem `files` cobrindo a pasta = asset que não existe para o jogador. Conferir antes de commitar (doc: https://docs.arcane.mp/guides/user-interface/web-views/ e https://docs.arcane.mp/guides/getting-started/first-resource/).
- **Foco/input:** view focada captura todo o input (inclusive ESC e área transparente); nunca focar view oculta; toda tela interativa precisa de saída (botão/ESC → `callEvent` → script esconde/destrói). HUD passivo: transparente, `pointer-events: none` ocioso. Trocar asset não pode mudar contrato de evento, foco nem layout sem tarefa explícita.

## 6. Nova IDV aplicada a assets HL

Asset HL é conteúdo; identidade é ACCIO: base `#0A0808`, superfície `#141010`, elevada `#1D1515`, ink `#f3ede2`, muted `#c2b6aa`, ouro `#D89B35`, ouro claro `#F5D276`, cobre `#9E4F1C`, bordô profundo `#2B080A`; Cinzel/Plus Jakarta Sans/JetBrains Mono, EB Garamond em cartas. Temas de casa via `[data-house-theme]` obrigatórios; Grifinória/padrão conforme website, demais casas já sincronizadas (conferir, não “melhorar”).

Proibido reintroduzir: `#090e17`, `#0a0f19`, `#0d1422`, `#c9b07a`, `#ead6a6`, `#9c7f4a`, `rgba(201,176,122,*)`, Marcellus/Source Sans 3/Crimson Pro como identidade, azul-ardósia/blur do Chronix. Ícone HL com fundo que briga com a IDV resolve-se no slot (fundo/borda dos tokens), não repintando a tela nem editando o ícone para “combinar” sem decisão do Paulo.

## 7. Qualidade e limites

- PNG com alpha, resolução proporcional ao uso, peso revisado (pacote do resource é download de todos). Sem duplicar asset já existente com outro nome.
- Fallback sempre: ícone/efeito ausente não quebra tela nem sistema (placeholder da Nova IDV ou no-op logado).
- Não redistribuir asset bruto fora do servidor (site público, pack avulso, loja). Página pública usa arte própria/licenciada.
- Uma mudança de asset não mistura refactor de sistema, troca de evento ou migração de token. Commit pequeno, verificável in-game (claro/escuro, duas casas quando houver tema).

## 8. Checklist do agente antes de entregar

Ver `checklist-assets.md` (mesma pasta). Mínimo: path no formato `/Game/...Nome.Nome` ou PNG sob `files`; origem FModel registrada ou `TODO [FModel]`; catálogo atualizado, lógica sem path hardcoded; Nova IDV sem valor antigo; sem `backdrop-filter`; fallback testado; teste do resource na linha de base ou melhor.
