# Deploy Cumulativo — Versão `1.62.1.0.0.5j`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5j`), corrigindo a cutscene da primeira varinha no Olivaras (câmera sem travar e sem atravessar paredes), adicionando banners épicos centralizados para início e conclusão de missões com VFX/SFX oficiais de Hogwarts Legacy, adicionando SFX/VFX em marcos/etapas de quest, deixando os toasts do `hmp-ui` sutis fora da HUD do jogador com alertas sonoros por tipo e centralizando tudo em arquivo de configuração.

## Novidades desta versão (`1.62.1.0.0.5j`)

1. **Correção da Cutscene da Primeira Varinha no Olivaras**:
   - Corrigido `resources/viccs-quests/client/main.js` (`playOllivandersWandCutscene`, `pickCollisionSafeOrbitPose` e `cleanupWandCutscene`):
     - Substituída a projeção frontal fixa que atravessava o balcão/parede por validação espacial com `World.lineTrace` e `Camera.orbit(...)` em ângulos seguros ao redor do personagem.
     - Executa o equipamento nativo (`LocalPlayer.wand.equip()`, `ABL_WandEquip`) e as animações originais do jogo (`Hu_BM_Inv_DH_Wand_Acquire_RF_anm` e `Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm`), acompanhadas de Niagara VFX oficiais (`VFX_NS_Lumos_LensFlare_Muzzle`, `VFX_NS_Fireflies`) e SFX Wwise (`fgb_magic_item_pickup_Play`, `COM_38_Chest_Appearing_Stinger`).
     - Devolução garantida do controle e da câmera ao jogador no fim (ou interrupção/failsafe de `5200 ms`): `LocalPlayer.stopEmote()`, `LocalPlayer.restorePlayerInput()`, `Camera.clearLookAt()`, `Camera.stop()`, `Camera.restore(0.35)` + `Camera.restore(0)` de garantia após `420 ms` e liberação do `controlLease`.

2. **Títulos Épicos Centralizados + VFX/SFX Oficiais de Hogwarts Legacy nas Missões**:
   - Criada a camada visual `resources/viccs-quests/ui/banner/{index.html,styles.css,app.js}` com brasão oficial (`main-quest.png`), linhas douradas expansivas, tipografia cinemática e fila de banners (`MISSÃO CONCLUÍDA` / `NOVA MISSÃO`).
   - Ajustado `resources/viccs-quests/ui/reward/styles.css` para que o card de recompensa apareça abaixo do banner centralizado sem colisão visual.
   - Integrado em `resources/viccs-quests/server/main.js` e `client/main.js` com `Fx.spawn`/`Fx.destroy` (`/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE` e `/Game/VFX/Niagara/AmbientFX/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local`) e Wwise SFX via `hmp-audio` + `Audio.playSound`.

3. **SFX/VFX ao Aceitar Missões, Progredir Etapas e Concluir Marcos**:
   - `resources/viccs-quests/server/main.js` agora detecta novas etapas de materiais coletados (`prevCompletedMaterialsByChar` em `buildFullState`), aceitação dos Termos/Carta (`processTermsDecision`), confirmações (`letter:confirmRead`, `gringotts:claim`) e ativação da Chave de Portal (`handlePortkeyUse`), tocando os efeitos e sons configurados em `data/viccs-notifications.json`.

4. **Notificações Mais Sutis Fora da HUD + SFX de Alerta + Arquivo de Configuração**:
   - Criados `data/viccs-notifications.json` e `data/viccs-notifications.example.json` centralizando posição, largura, limite simultâneo, opacidade, janela anti-duplicata, sons Wwise por tipo (`inform`, `success`, `warning`, `error`), `questsAudio` e `questsVfx`.
   - Atualizados `resources/hmp-ui/dist/{server.js,client.js,index.html}`:
     - Toasts movidos de `top: 24px; right: 24px` (sobreposto à HUD de Jornada Ativa) para `top: 20px; left: 24px`, mais compactos (`310 px`), translúcidos (`opacity: 0.84`), com limite visível e prevenção de fila descartada no boot antes do WebView ficar pronto.
     - Servidor envia `hmp-ui:config` na conexão/carga do personagem; cliente toca `Audio.playSound(...)` por severidade com cooldown e fallback Web Audio suave quando necessário.

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test`):** `113/113` aprovados (`0` falhas, `0` pulados)
- **Sintaxe JS e JSON:** `node --check` em `7` scripts alterados/criados na `5j` e `ConvertFrom-Json` em `data/viccs-notifications.json` e `data/viccs-notifications.example.json` aprovados
- **Arquivos empacotados:** `322` arquivos em `server/` e `server.zip` (`12.619.269` bytes) com `0` divergências de SHA-256 em relação ao `server/` local

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` sobre a raiz do servidor na VPS, garantindo a atualização de `data/viccs-notifications.json`, `data/viccs-notifications.example.json`, `resources/hmp-ui/dist/*` e `resources/viccs-quests/*`.
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Aceitar os Termos / iniciar a jornada e conferir o banner épico + SFX;
   - Comprar a varinha no Olivaras e validar que a câmera enquadra o personagem sem atravessar paredes e devolve 100% do controle ao término;
   - Adquirir itens da lista, abrir Gringotts e usar a Chave de Portal verificando banners, VFX e SFX;
   - Verificar que notificações (`hmp-ui`) aparecem sutis no canto superior esquerdo sem cobrir o rastreador de missões da direita e emitem o som correspondente.

