# Skill: Build Mode 3D, NPC Studio, Diálogos & Lojas (`viccs-builder`)

## Quando Usar

Sempre que criar, manter ou estender o `/builder`, manipulação de props/level objects no Gizmo 3D, criação/animação de NPCs no Studio, árvores de diálogo server-authoritative ou o sistema **Create a Shop** (`viccs_npc_shops`).

---

## 1. Arquitetura do `viccs-builder`

| Módulo | Arquivo | Responsabilidade |
| --- | --- | --- |
| Matemática 3D | `shared/gizmo-math.js` | Projeção câmera, interseção raio × cápsula (`raySegmentClosestDistance`), `computeBoxCorners`, `signedAngleScreen2D`. |
| Renderizador & Mira | `client/gizmo-renderer.js` | Raycast dual (`World.lineTrace` + cápsula NPC + `LevelObjects.describe`) e desenho 2D do Gizmo sobre `Camera.worldToScreen`/`screenToRay`. |
| Cliente & FreeCam | `client/main.js` | Voo Noclip (`!isChatTypingActive()`), `FreeCam` 360° segurando `RMB` (`Camera.activate`/`getLookInput`/`setPose`), bloqueio seguro e integração `ViccsCore.noclip`. |
| Props & Overrides | `server/props.js` + `server/world-streamer.js` | `412` props HL, `WorldObject.create` (`Quaternion.fromEuler`), streaming por células (`shared/spatial-index.js`) e `viccs_world_level_overrides` (hide/clone/restore). |
| Colisores Físicos | `server/colliders.js` | `createColliderSyncManager` via `Collider.create` (`blocks: ['characters', 'spells']`) com bypass automático para staff em NoClip. |
| NPCs & Animações | `server/npcs.js` + `server/events.js` | `Character.create` / `hmp-npcs` / `Beast.create`, agendador agrupado `500 ms` (`10.750+` clipes), `buildSmoothTransitionChain`, `interaction.interactAnim` + retorno limpo via `HL_NEUTRAL_TRANSITION_CLIP`, e export `listNpcs()` + evento `viccs:map:npcsUpdated` para o Atlas/Radar/Bússola. |
| Diálogos & Recompensas | `server/dialogues.js` + `server/rewards.js` | Árvores server-authoritative (`viccs_npc_dialogues` + `viccs_dialogue_claims`), opções vinculadas a `viccs-locations.json` (`locationBehaviorId`) e rollback atômico. |
| Lojas (`Create a Shop`) | `server/shops.js` + `client/shop-view.js` + `ui/shop/` | Lojas configuráveis (`viccs_npc_shops` v3), compra/venda autoritativa via `hmp-banking` + `hmp-inventory` e SFX server-authoritative (`hmp-audio` + fallback `ViccsUi.audioCue`). |
| Gate de Acesso (`F4`) | `server/access.js` + `viccs-admin/server/builder-gate.js` | PIN 4 dígitos (`builderAccess.passcodes`) + `viccs_builder_access_requests` aprovado por `super_admin`. |

---

## 2. Regras Críticas do Runtime (`ArcaneMP 1.18.2 / FW 44.4.0`)

1. **Rotações e Câmera:**
   - Converter sempre `[pitch, yaw, roll]` para `Quaternion.fromEuler(pitchRad, yawRad, rollRad)` antes de aplicar em `Entity.rotation`.
   - Não cancelar `cameraHold` no evento `blur` quando `Web.focusView(..., false)` devolver o foco ao jogo durante o `RMB` no Gizmo/FreeCam.
2. **Animações de NPCs & Interação (`F` / `ALT`):**
   - Toda animação de interação configurada em `interaction.interactAnim` **deve** retornar ao clipe idle/neutral configurado (`HL_NEUTRAL_TRANSITION_CLIP`) após a duração prevista — nunca travar o NPC em loop infinito pós-interação.
   - Clipes entre poses distintas devem passar por `buildSmoothTransitionChain` e evitar clipes problemáticos/inválidos (ex.: `Nurturing_Brewing_CompleteBrewing_Play` em loop).
   - **Proibido** passar `opts.label`/`opts.name` nativo em `Character.create` — nametags de NPCs usam `#hud-npc-nametags` em `viccs-ui`.
3. **TDZ & Modais do Studio CEF:**
   - Declarar estados/refs antes de funções/listeners que os lêem (`ui/studio/app.js` — prevenção de *Temporal Dead Zone*), usar seletores em lista (`ViccsOrnaments.enhanceSelects()`) e emitir `viccs:ui:overlayClosed` ao fechar via `ESC`.
4. **Áudio & Persistência:**
   - `viccs-builder/package.json` deve declarar `hmp-audio` e `hmp-mysql`. Recompensas e compras são validadas 100% no servidor antes de emitir feedback/SFX.

