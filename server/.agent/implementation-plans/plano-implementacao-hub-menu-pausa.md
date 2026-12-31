# Plano de implementação — Hub do menu de pausa (Accio)

Data: 2026-12-28. Sistema: onda 1 dos sistemas futuros (análise Chronix), primeiro a implementar.
Base: `.agent/implementation-plans/sistemas-futuros/menu-pausa-hub.md` + estado real pós-sync de 2026-12-28 (origin/main 97311ac, testes 396/396, ArcaneMP 1.20.1 local / 1.20.0 live, lote 10g aguardando deploy).

## Decisão central (fechada)

Evoluir o Livro do Jogador (`Esc`, `viccs-ui/ui/book`) redesenhando sua página inicial como hub. Não criar segundo menu, não criar tecla nova, não duplicar estado. O hub é janela sobre os contratos dos resources donos: lê por exports/eventos, pede ao dono para validar e executar no servidor, reflete o resultado.

## Layout (fechado)

- Tela cheia sobre o mundo escurecido, IDV bordô/ouro (`#0A0808`, bordô `#2B080A`, ouro `#D89B35`/`#F5D276`), Cinzel nos títulos, Plus Jakarta Sans no corpo, fontes locais.
- Coluna esquerda — perfil: brasão da casa, nome, casa/ano, local atual, nível/XP com barra, vitais em % (vida, fome, sede, mana), Galeões, bloco de voz (estado, tier, tecla PTT configurável do viccs-voice).
- Coluna direita — grade de destinos em 2 colunas: ícone, rótulo, chip de tecla quando existir, badge quando houver pendência real, motivo curto quando bloqueado.
- Rodapé: continuar (ESC), ajuda, relatar problema, sair com segurança (logout ritual existente).
- Avatar 3D: sai da página inicial do hub e continua nas páginas profundas do livro. Nunca sobreposto à grade.
- Contenção: `min-width:0`, ellipsis com `title`, scroll interno na coluna de perfil, teste obrigatório em 1360×768 e 1920×1080, sem `backdrop-filter`, alvos ≥44px, teclado (setas/Tab/Enter/ESC/Q/E), `prefers-reduced-motion`.

## Destinos da primeira leva (fechado)

Disponíveis, roteando para o que já existe:
1. Inventário (`I`) — service `inventory`
2. Feitiços — página `spells` (aprendido = usável, sem conjuntos; slots 1–4 são atalho)
3. Animações/emotes — service `emotes`
4. Trocar de personagem — service `characters`
5. Livro do aluno — página `classes`
6. Mapa (`M`) — destino existente
7. Voz — aba de voz existente (calibrar, PTT, microfone)
8. Ajuda — página estática nova do viccs-ui
9. Relatar problema — formulário curto novo (ver Persistência)

Visíveis e bloqueados com motivo, sem emitir evento:
- Cartas/correio de coruja — "em breve" (sistema da onda 3)
- Biblioteca — "em breve"
- Sala Precisa — "em breve"
- Álbum de figurinhas — "em breve"
- Temporada/passe — "em breve"
- Resgate com Cristais — "em breve" (aguarda gateway/cofundador)
- Carteira de identidade — "ainda não emitida pelo Ministério" (emissão é sistema futuro; hub só reflete)
- Duelos — só habilita com desafio pendente real; sem desafio, bloqueado com motivo

## Contratos (fechado)

- Novo agregador server-side `viccs-ui/server/hub-snapshot.js`: monta o snapshot só no servidor a partir de fontes autoritativas — personagem/casa/ano/local (viccs-characters), vitais (export `needs` do viccs-needs + `player.health`), Galeões (viccs-economy, mesma fonte do `hud:meta`), voz (viccs-voice, fonte única da tecla PTT), destinos com disponibilidade/motivo/badge calculados no servidor.
- Registro de destinos: export novo `hub.registerDestination({ id, label, icon, group, order, shortcut?, badge?, available?, action })` no viccs-ui, generalizando `PERSONAL_SERVICE_TARGETS` e `book.registerPageProvider` existentes. Resource novo registra destino sem tocar no hub.
- Eventos: `viccs:ui:hub:snapshot` (server→CEF), `viccs:ui:hub:openDestination` (CEF→server, revalida antes de rotear), `viccs:ui:hub:badgeChanged` (interno), `viccs:ui:hub:reportProblem` (CEF→server). Reusar `viccs:ui:menuState` e `viccs:ui:overlayClosed`.
- Atualização com hub aberto: reemitir snapshot pelos eventos já ouvidos (`viccs:needs:updated`, banking, progression, inventory), sem polling no CEF. Cache curto por personagem (2s) com invalidação por evento.
- Foco: um modal focado por vez; abrir destino libera o foco do livro antes; ESC do destino não reabre o hub no mesmo aperto; liberação em `try/finally` e `resourceStop`.

## Assets (fechado)

- Assets HL originais (PNG, nome raw): `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content` — procure ali antes de criar imagem/ícone; copie só o que o recurso usa, mantendo o nome raw.
- Ícones de destino e vitais: primeiro os SVGs próprios em `viccs-ui/ui/assets/hud/`; para destinos novos, PNG original de `Phoenix/Content/UI/Icons/...` copiado para `viccs-ui/ui/assets/hl/icons/` com nome raw, carregado via `fw://resources/viccs-ui/ui/assets/...`.
- Brasões: `ui/assets/emblemas/*.png`. Sem emoji no front-end.
- Sons de abrir/fechar/clique: eventos Wwise nativos centralizados em config, com fallback silencioso; nunca hardcoded na lógica.

## Persistência (fechado)

- Migration nova e incremental no próximo número livre do stream `viccs-ui` (conferir o stream real antes; o sync de 2026-12-28 registra `viccs_radial_bindings` v3, então o próximo é v4 — nunca editar migration aplicada).
- Tabelas: `viccs_hub_preferences` (destinos fixados/último destino por personagem) e `viccs_problem_reports` (personagem, conta, categoria, texto ≤1000, local, status, timestamps, índices). Prepared statements, utf8mb4.
- Relatar problema: rate-limit, auditoria via viccs-core, confirmação na UI. Sem anexos nesta leva.
- Supabase MCP 100% funcional: inspecionar estrutura/dados reais antes de qualquer mudança de schema e verificar depois.

## Fases

- Fase 0 — plano: agente lê contratos reais e devolve este plano validado/ajustado contra o disco. Portão: aprovação expressa antes de código.
- Fase 1 — servidor: hub-snapshot, registro de destinos, eventos, migration, testes unitários do snapshot/registro/bloqueio/badge.
- Fase 2 — CEF: página inicial nova do livro, grade, perfil, ajuda, relatar problema, contenção e teclado.
- Fase 3 — integração: destinos da primeira leva roteando, badges reais, atualização ao vivo, foco/ESC.
- Fase 4 — evidência: suíte completa verde, screenshots 1360×768 e 1920×1080, checklist de reteste dirigido em jogo. Sem push/publicação/deploy sem autorização expressa.

## Critérios de aceite

1. ESC abre o hub com perfil, vitais %, Galeões, voz e grade completa; leitura em até 3s; 1360×768 sem overlap/vazamento.
2. Cada destino disponível abre o sistema certo e volta sem prender foco; bloqueado aparece esmaecido com motivo e não emite evento.
3. Saldo e vitais atualizam com o hub aberto, sem reabrir.
4. Relatar problema grava linha e confirma na UI; spam barrado por rate-limit.
5. Nenhum emoji; ícones SVG/PNG originais; IDV bordô/ouro aplicada.
6. Suíte completa verde (base 396/396 + novos casos); livro atual (páginas, Q/E, avatar nas páginas profundas, logout, radial TAB, voz aprendida) sem regressão.
7. Devolutiva curta e densa com testes, arquivos, bloqueios e checklist de reteste.
