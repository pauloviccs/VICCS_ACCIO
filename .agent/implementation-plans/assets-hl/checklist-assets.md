# Checklist — Assets HL (extração → integração → aceite)

> Uso: um checklist por entrega/sistema. Item não aplicável = marcar `n/a` com motivo, não apagar. Referências: `tutorial.md`, `contexto-assets-hl.md`, `estrutura-pastas.md` (mesma pasta).

## A. Antes de extrair (Paulo, na máquina com o jogo)

- [ ] Cópia legal do HL instalada e atualizada; versão do jogo anotada
- [ ] FModel de fonte oficial (https://fmodel.app/download ou releases no GitHub), pasta própria, .NET conforme a wiki de instalação
- [ ] Preset `Hogwarts Legacy` ou `GAME_UE4_27`; diretório = raiz da instalação (ou `Phoenix\Content\Paks`); Loading Mode All; árvore `Phoenix/Content/` montada
- [ ] Tentou **sem** AES/`.usmap` primeiro; se precisou de FModel-HL ou `.usmap` da comunidade, fonte e versão registradas **fora do repo**
- [ ] Nenhuma chave, `.usmap`, `.pak` ou exportação bruta será versionada/compartilhada
- [ ] Lista fechada do que extrair (sistema → ID semântico → asset), aprovada antes de exportar em massa

## B. Extração no FModel

- [ ] Asset aberto/visto no FModel (não é nome de memória, vídeo ou guia)
- [ ] UI: exportado como **PNG com alpha**; conferido sem fundo preto embutido
- [ ] UI: resolução proporcional ao maior uso; peso do arquivo revisado
- [ ] Engine: path copiado (Copy Package Path) e convertido para `/Game/Pasta/Nome.Nome`
- [ ] Origem anotada: `Phoenix/Content/<pasta>/<arquivo>.uasset` para cada item
- [ ] Exportação bruta ficou fora do repo; só o arquivo final renomeado entra

## C. Integração no repo

- [ ] PNG no destino de `estrutura-pastas.md` (`viccs-ui/ui/assets/hl/...`, `emblemas/`, `maps/radar/`…), nome em minúsculas sem prefixo `UI_T_...`
- [ ] Sem duplicar asset existente com outro nome; sem mover/renomear asset antigo sem tarefa explícita
- [ ] `mafiahub.files` do resource cobre a pasta (no `viccs-ui`, `ui/**/*` já cobre); nada sensível em `clientScripts`/`files`
- [ ] Path/ícone registrado **no catálogo/config do resource dono** (`server/data/*.json`, `config/*.default.json`), com origem FModel comentada
- [ ] Zero `/Game/...` ou caminho de ícone hardcoded em lógica de gameplay; gameplay usa ID semântico
- [ ] Nada de catálogo de assets no `viccs-core`; nenhuma dependência nova/ciclo criado
- [ ] Asset faltante = `// TODO [FModel]: extrair de Phoenix/Content/...` + fallback seguro (tela/sistema não quebra)
- [ ] Referência na página por caminho relativo ou `fw://resources/<resource>/<path>`; nenhum `.uasset`/`.dds`/`.pak` no HTML/CSS

## D. Nova IDV e CEF

- [ ] Tela nos tokens oficiais (`#0A0808`/`#141010`, ouro `#D89B35`/`#F5D276`, cobre `#9E4F1C`, bordô `#2B080A`; Cinzel/Plus Jakarta Sans/JetBrains Mono/EB Garamond)
- [ ] Grep limpo nos arquivos tocados: `#090e17|#0a0f19|#0d1422|#c9b07a|#ead6a6|#9c7f4a|Marcellus|Source Sans 3|Crimson Pro`
- [ ] Sem `backdrop-filter`, WebGL ou animação pesada nova no CEF
- [ ] `[data-house-theme]` funcionando; valores de Sonserina/Corvinal/Lufa-Lufa não alterados
- [ ] Contraste de texto ≥ 4.5:1 sobre a superfície; `:focus-visible` visível
- [ ] HUD passivo transparente e sem capturar input; painel interativo fecha no ESC/botão liberando o input; nenhuma view oculta focada
- [ ] Contrato `callEvent`/`Web.emit` intacto (2 argumentos, JSON/`null`, prontidão `x:ready`)

## E. Não quebrar sistemas

- [ ] Commit/hash de partida e linha de base de testes registrados (`node --test` onde houver `test/`)
- [ ] Nenhuma regra de servidor, evento, layout ou espaçamento alterado “de carona”
- [ ] Servidor continua autoridade (regra/inventário/moeda/pontos); cliente/UI só apresentam
- [ ] Testes finais na linha de base ou melhores; resultado anotado
- [ ] Verificação in-game: telas tocadas em cenário claro e escuro; duas casas quando houver tema; fallback com asset removido/ausente
- [ ] O que **não** foi verificado está dito explicitamente (não afirmar teste que não rodou)
- [ ] Commit pequeno por sistema/entrega, mensagem citando Phase 5/assets; screenshots antes/depois arquivados quando houver mudança visual

## F. Direitos e publicação

- [ ] Asset HL só embarcado no resource do servidor, no mínimo necessário
- [ ] Nada de pack avulso, site público ou loja com asset bruto extraído
- [ ] Página pública, se houver, só com arte própria/licenciada
