# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7e`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`621` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`15.659.419` bytes)
- **SHA-256 (`server.zip`):** `3c013b3d47f50c898ea3f65da19edaac3f270802e910168a37278ac13ca3d019`
- **Suíte de testes automatizados validada após todas as edições:** `198 / 198` aprovados (`0` falhas, `0` ignorados).

## Correções e Novidades da `1.17.4.0.0.7e` (cumulativo)

1. **SFX, Vozes HL Categorizadas e Animações de NPCs (`viccs-builder`):**
   - Catálogo de SFX nativos do Hogwarts Legacy (`CURATED_SFX_CUES` + aliases dinâmicos de `hmp-audio`) organizado em **categorias** com `<optgroup>` em todos os seletores de NPC, Nós de Diálogo e Lojas no `/builder`.
   - Correção na reprodução de áudio de NPCs e diálogos (`onInteractNpc`, `dialogues.js` e `fx:preview`): passou a emitir `viccs:builder:shop:fx` diretamente para o client com suporte espacial 3D via `Audio.playSoundAt` (com fallback para `Audio.playSound`), sem auto-cancelamento e com encerramento seguro para cues sustentados como `accio_cast`.
   - Correção completa de **animações em NPCs humanos (`Character`)**: `resolveClipPath` agora resolve IDs curados (ex.: `gesture_greet_ronen`, `gesture_think`) além de caminhos `/Game/...` e `hmp-emotes`; `applyCharacterClip` verifica retorno booleano de `handle.playClip` e faz fallback de assinatura; `spawnRuntimeNpc` aplica retry pós-spawn (`350ms` e `950ms`) para aguardar a montagem do esqueleto no `CcdWire`; `previewAnimation` e `triggerDialogueNodeAnimation` respeitam janela de retenção sem serem sobrescritos pelo loop de idle.

2. **Resolução de Conflito de `ESC` no Mapa `M`, Build Mode (`F4`) e Nodes Mode (`F4` PolyZone):**
   - Adicionados listeners `Escape` nativos na camada CEF em `viccs-builder/ui/studio/app.js` e `viccs-zones/ui/app.js` (respeitando `ViccsOrnaments` quando dropdowns estão abertos).
   - Novo barramento `viccs:ui:overlayClosed` e rastreamento `activeExternalOverlays` com janela de proteção (`450ms`) em `viccs-ui/client/main.js`, garantindo que fechar o Studio, PolyZone Studio, Painel Admin ou lojas/diálogos com `ESC` nunca abra acidentalmente o Livro do Jogador.

3. **Fade Suave da HUD durante o Mapa Nativo `M` (`viccs-ui`):**
   - Corrigida a detecção de sessão ativa do Mapa Nativo (`MapPawn` / `_mapState` / `_menuPagesState` / `Minimap.state`) para não encerrar prematuramente após o término do `[MenuTransition]` inicial (`2,6s`), mantendo a HUD oculta e evitando capturas desnecessárias de `MapCapture` enquanto o mapa estiver aberto.
   - Adicionada transição suave de fade-out (`~280ms` antes de `Web.hideView`) ao ocultar a HUD e retorno em fade-in suave (`viccs:ui:hud:fadeIn`) somente quando o Mapa fechar, permitindo que `ESC` ou `M` fechem o mapa normalmente.

4. **Aba "Gringottes" no Painel Administrativo F4 (`viccs-admin`):**
   - Nova capacidade `admin.gringotts.manage` liberada para Moderadores, Administradores e Super Admins (`viccs-admin/config/default.json` e `server/service.js`).
   - Consulta no MariaDB todos os personagens criados **ativos (`deleted_at IS NULL AND status = 'active'`)**, excluindo personagens deletados, permitindo filtrar/selecionar na lista, consultar cofre e saldo de Galeões (`hmp-banking`), **Dar Galeões** e **Retirar Galeões** em personagens online ou offline com auditoria e notificação em tempo real.

5. **Debuff de Regeneração de Mana e Escudo Mágico por Saciedade (`viccs-needs` + `viccs-spells` + `viccs-ui`):**
   - **5a. Debuff de Mana (`manaRegenPenaltyThreshold` / `manaRegenMinMultiplier`):** Fome e sede abaixo do limiar configurado reduzem gradualmente a velocidade de regeneração de mana, com indicador visual discreto na barra de mana (`Regen XX%`).
   - **5b. Escudo Mágico ("Sobrevida"):** Manter fome e sede plenas (`>= 98%`) recarrega um Escudo Mágico configurável (`shieldMax: 40`), exibido na HUD sobre a barra de Vitalidade em gradiente **azul-ciano luminoso com brilho arcano** e selo `✦ Escudo Mágico +X`. O escudo absorve dano de feitiços (`viccs-spells`), PvP (`hmp-pvp` prioridade `10`) e quedas de HP monitoradas antes de atingir a vida real.

6. **Dano Progressivo por Fome/Sede Zeradas até a Morte (`viccs-needs`):**
   - Quando fome ou sede atingem `0`, o servidor aplica dano configurável periodicamente na vida real (`player.setHealth`) até `0` de vida (morte), respeitando jogadores já abatidos ou com God Mode ativo, com alertas visuais e notificações no jogo.
   - Nova migration incremental **`version: 2`** em MariaDB (`viccs_character_needs.shield`).

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Parar o processo `ArcaneMPServer` na VPS.
2. Enviar `server.zip` (`15.659.419` bytes, SHA-256 `3c013b3d47f50c898ea3f65da19edaac3f270802e910168a37278ac13ca3d019`) para a pasta raiz acima de `server/` na VPS e extrair sobrescrevendo os arquivos sob `server/`.
3. Iniciar `ArcaneMPServer`: o resource `viccs-needs` aplicará automaticamente a migration SQL **`version: 2`** adicionando a coluna `shield` em `viccs_character_needs` sem afetar registros existentes.

