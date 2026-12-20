# Skill: ArcaneMP (`1.19.3`) + Hogwarts Legacy (`UE 4.27.2`) Modding

## Quando Usar
Sempre que criar, depurar ou expandir scripts `viccs-*`, WebViews CEF, **Billboards** 3D, NPCs, props 3D, magias ou integrar assets/blueprints customizados (`.pak`/`.utoc`/`.ucas`/CurseForge) no servidor VICCS Accio.

---

## 1. Referência Canônica (Fonte Única)
- **Skill Global Antigravity:** `~/.gemini/config/skills/arcanemp-hogwarts-modding/SKILL.md` (contém contratos de `1.16.0` → `1.19.3 / FW 45.2.0`, HMP Foundations `v0.12.0` e pipeline UE `4.27.2`).
- **Mapa Técnico do Projeto:** `.agent/context/arcanemp-scripting-foundations.md`.
- **Extração & Uso de Assets Nativos HL:** `.agent/skills/hl-native-assets-extraction.md`, `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` e `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`.
- **Contratos Tipados Locais:** sempre consultar `server/resources/hmp-<nome>/types.d.ts` antes de chamar exports do HMP Foundations.

---

## 2. Regras Obrigatórias da Engine Atual (`ArcaneMP 1.19.3 / FW 45.2.0`)

1. **Client (`V8` + `CEF sem GPU`) vs Server (`Node.js Autoritativo`):**
   - Nunca usar React/Vue/Three.js/WebGL nem `backdrop-filter` dentro de WebViews (evita glitches de renderização em `Lumos` e queda de FPS em OSR). Usar HTML/CSS leve (`tokens.css` + `ornaments.js`) + `AvatarPreview` / `CreatorPreview` / `Portrait` / `Canvas 2D` (`{ willReadFrequently: true }`) + ícones locais `fw://resources/...`.
   - Sempre chamar `Web.showView(id)` **antes** de `Web.focusView(id, false)`.
   - Substituir `<select>` nativos por `ViccsOrnaments.enhanceSelects()` para não abrir popups brancos do CEF OSR.
   - **Proibido** depender de `Chat.isUIVisible()` para bloquear controles/voo Noclip: no runtime `1.17.2+` o widget de chat fica com `visible=true` na tela; usar `!isChatTypingActive()` / `!Game?.areControlsLocked?.()`.
   - **Handshakes CEF:** páginas usam `callEvent(...)` + `window.addEventListener(...)` (`CustomEvent`), e teclas nativas conflitantes (`I` Equipamento, `T` Feitiços) devem ser suprimidas via `Game.setKeySwallowed(...)` quando o painel customizado estiver ativo.
2. **Módulos e Otimizações `1.17.4`:**
   - **Rotações de Entidade:** `Entity.rotation` no `1.17.4` exige `Quaternion.fromEuler(pitchRad, yawRad, rollRad)` (nunca passar `{ pitch, yaw, roll }` direto).
   - **Colisões Físicas:** NPCs e props usam `Collider.create` (`blocks: ['characters', 'spells']`) com bypass automático (`setCollisionFor(player, false)`) durante NoClip (`ViccsCore.noclip`).
   - **`AvatarPreview` 1:1:** manter `world: { scale: 1.0, depth: 120, margin: 16, isolate: true }` (escalas `< 1.0` explodem Chaos Cloth de vestes/cabelos).
   - **`useMapCapture: false` + `MapPawn`:** em servidores usando Atlas 2D (`viccs-ui`), manter `MapCapture` desligado (ou pausado em transições) e bloquear retorno ao `MapPawn` 3D nativo ao fechar o mapa customizado.
   - **Nametags em HUDs:** nunca passar `opts.label`/`opts.name` nativo em NPCs (`Post::CharacterOverlays` desenha por cima de todo CEF); usar `#hud-npc-nametags` sincronizado por `viccs:ui:menuState`.
   - **Migrations `hmp-mysql`:** usar `mysql.migrate(key, [{ version, name, statements: [...] }])` com `name <= 128` chars e **nunca** editar migrations já aplicadas.
3. **Novidades & Correções `1.18.2` (`FW 44.4.0`):**
   - **API `Billboards` (Client-side):** substitui uma textura de material (`slot` `0..255`, `parameter` ex. `"Diffuse Map"` / `"Diffuse"`) em qualquer entidade (`entity` network id) por imagem (`PNG`/`JPEG`/`BMP` declarada em `files`) ou página web offscreen (`web: { url, width, height }`, `16..4096`, padrão `1024×512`, sem input). Limite `256` por cliente, `key <= 128` chars, preserva iluminação original e restaura o material no `destroy`/`resourceStop`.
   - **API `Shapes` (Client-side):** formas geométricas 3D no mundo (`ring | sphere | box | cylinder | polygon | line`, até `1024` por cliente, com `attachTo` e `ground`).
   - **Correções `AvatarPreview`:** luz de estúdio isolada (não vaza mais para o personagem/mundo nem gera feixes na neblina), sem atraso/desvio de 1 frame ao girar a câmera, e sem reconstrução de roupas a cada 500ms em escala `1.0`.
   - **Expressões Faciais, Varinha `F5` & `.pak` do Servidor:** `/face` e expressões faciais agora aparecem também no rosto do próprio jogador local; alternância rápida da varinha via `F5` usa `LocalPlayer.wand.equip()/unequip()` + `player.wand.equip()/unequip()` autoritativo (`viccs:ui:wand:toggle`); arquivos `.pak` enviados pelo servidor voltaram a montar e carregar corretamente no cliente.
4. **Novidades & Correções `1.19.2` + `1.19.3` (`FW 45.2.0`):**
   - **Compatibilidade:** clientes/servidores pré-`1.19.0` não conectam.
   - **Voice Chat:** padrão `3 m` (sussurro) / `7 m` (normal) / `15 m` (grito), name tags `25 m`, jitter buffer sem cap de falantes simultâneos.
   - **Combate & Animações:** feitiços agora acertam pilotos de vassoura e altura do piloto corrigida (`-83 cm`); caminhada respeita gênero/disfarce e pernas se movem ao andar mirando.
   - **APIs Novas:** `Game.setCursorPosition(x, y)` (retorna `false` sem cursor visível), `Herbology.place` opção `hideReadyIcon`, Charmed Compass em rotas de blip, rotação/escala em `LevelObjects`, rotas aéreas/passageiros e controle de vassoura por script.
5. **Mira Universal, Raycast e Seleção de NPCs/Props:**
   - `World.lineTrace({ traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true })` frequentemente atravessa cápsulas de NPCs/Pawns e acerta o chão atrás.
   - Sempre calcular interseção 3D raio × cápsula (`GizmoMath.raySegmentClosestDistance`) contra NPCs/entidades dentro de `hitDistCm` antes de retornar `levelObject`.
   - Props nativos do mapa usam `LevelObjects.describe(key)` + `hide/show` combinados com `WorldObject.create`.

---

## 3. Pipeline Modding *Hogwarts Legacy* (`Phoenix` / UE `4.27.2`) ↔ Servidor

1. **Projeto Unreal:** UE **`4.27.2`** customizada com projeto nomeado estritamente **`Phoenix`** (`Use Pak File` + `Use IO Store` + `Generate Chunks` + `Allow ChunkID Assignments`). Assets em `/Game/Mods/<NomeDoMod>/...` com Chunk ID único (`111+`).
2. **Descoberta de Assets Originais:** usar **FModel** para confirmar paths exatos (`/Game/.../SM_*.SM_*`, `/Game/Animation/...`) e **UAssetGUI** / **DB Browser** (`PhoenixShipData.sqlite`) ao inspecionar tabelas nativas em desenvolvimento single-player/local.
3. **Entrega aos Jogadores (Multiplayer):**
   - Declarar mods CurseForge em `server/server.json` (`"mod": { "curseforge": { "mods": ["ID"] } }`) para sincronia automática via **`ModSync`**, ou colocar `.pak/.utoc/.ucas` em `client/files/paks/` (`PakMount`) sem duplicar em `~mods/` ou `Saved/Paks/`.
   - Todo path `/Game/...` vindo de UI/client é **obrigatório** passar por `normalizeModelPath` / `SAFE_MODEL_RE` + `rateLimit` no servidor antes de chegar ao `WorldObject.create` ou `playClip`.

