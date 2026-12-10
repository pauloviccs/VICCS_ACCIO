# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7a`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`613` arquivos de `server/data/` e `server/resources/`, verificados byte a byte com `0` divergências e `0` arquivos secretos incluídos).

## Correções incluídas na `1.17.4.0.0.7a`

1. **Alinhamento 3D de Gizmo e Bounding Box (`viccs-builder`):**
   - Corrigida a base da câmera em `shared/gizmo-math.js` (`cross(forward, right)` com `+Z` positivo para cima) e adicionado `computeBoxCorners` + `signedAngleScreen2D`.
   - Integração com `Camera.worldToScreen` e `Camera.screenToRay` (`ray.dir`) em `client/gizmo-renderer.js`, traçado dual (`visibility` + `objectTypes: ['pawn']`), OBB rotacionada/escalada visível tanto em Props quanto em NPCs e separação de `rootPosition` vs `bounds.center` ao clonar objetos nativos (`LevelObjects.describe`).
2. **Rotação, Escala e Sincronização de Props & NPCs (`viccs-builder`):**
   - `server/props.js` e `server/npcs.js` passam `Quaternion.fromEuler(pitchRad, yawRad, rollRad)` em runtime (`Entity.rotation`) evitando rejeição por `{ pitch, yaw, roll }` na `1.17.4`.
   - `server/npcs.js` garante respawn sincronizado de NPCs humanos (`Character.create`) ao confirmar alterações (`commitNpc`) ou após debounce de arraste (`180ms`), re-ancorando zonas do `hmp-interact`.
3. **Voo Livre (Noclip), Ergonomia 3D + Sala Precisa & HUD (`viccs-builder`):**
   - Bloqueio limpo das teclas de movimento em voo (`W/A/S/D/Space/C`) em `11ms`, scroll do mouse para velocidade de voo ou rotação no eixo Z na Mira, toggle de encaixe/superfície (`B`), rotação rápida (`R`) e duplicação (`Ctrl+D`), além de compactação da `.hud-bar` no `ui/overlay.html` para resoluções como `1360x768`.
4. **Ocultação de Nametags em Menus (`viccs-ui` e `viccs-builder`):**
   - `Nametags.setVisible(false)` automático quando Book (`ESC`), Pergaminho ou painel Studio/Diálogo estiverem abertos, restaurando ao fechar ou reiniciar o resource.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

O pacote exclui intencionalmente arquivos sensíveis/locais da VPS e suítes de teste:
- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários de servidor (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. **Parar** o processo `ArcaneMPServer` na VPS.
2. Fazer backup rápido das pastas `server/resources/viccs-builder` e `server/resources/viccs-ui` atuais na VPS.
3. Enviar `server.zip` (`15.596.572` bytes) para a raiz acima da pasta `server/` na VPS e **extrair sobrescrevendo** (as entradas do ZIP já estão sob o prefixo `server/data/...` e `server/resources/...`, portanto suas configs secretas em `server/data/` não serão sobrescritas).
4. Iniciar o servidor na VPS e acompanhar o console confirmando carregamento limpo de `viccs-ui` e `viccs-builder`.

## Validação Recomendada In-Game

- Abrir `/builder`, alternar para **Mira** (`N` para Voo Livre) e confirmar caixa 3D alinhada ao redor de bancos/objetos nativos e NPCs (ex.: `Timothy Teasdale`).
- Selecionar prop e NPC no **Gizmo 3D**, testar Mover (`1`), Rotacionar (`2`, com `+Z` azul apontando para cima) e Escalar (`3`), confirmar atualização para outros jogadores ao soltar o gizmo (`commit`).
- Abrir o Livro do Jogador (`ESC`) próximo a um NPC e confirmar que o nametag não sobrepõe a interface.

