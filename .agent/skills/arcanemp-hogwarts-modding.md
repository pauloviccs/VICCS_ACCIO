# Skill: ArcaneMP (`1.17.2`) + Hogwarts Legacy (`UE 4.27.2`) Modding

## Quando Usar
Sempre que criar, depurar ou expandir scripts `viccs-*`, WebViews CEF, NPCs, props 3D, magias ou integrar assets/blueprints customizados (`.pak`/`.utoc`/`.ucas`/CurseForge) no servidor VICCS Accio.

---

## 1. Referência Canônica (Fonte Única)
- **Skill Global Antigravity:** `~/.gemini/config/skills/arcanemp-hogwarts-modding/SKILL.md` (contém contratos de `1.16.0` → `1.17.2 / FW 44.3.0`, HMP Foundations `v0.12.0` e pipeline UE `4.27.2`).
- **Mapa Técnico do Projeto:** `.agent/context/arcanemp-scripting-foundations.md`.
- **Contratos Tipados Locais:** sempre consultar `server/resources/hmp-<nome>/types.d.ts` antes de chamar exports do HMP Foundations.

---

## 2. Regras Obrigatórias da Engine Atual (`ArcaneMP 1.17.2 / FW 44.3.0`)

1. **Client (`V8` + `CEF sem GPU`) vs Server (`Node.js Autoritativo`):**
   - Nunca usar React/Vue/Three.js/WebGL dentro de WebViews; usar HTML/CSS leve + `AvatarPreview` / `CreatorPreview` / `Portrait` / `Canvas 2D` + ícones locais `fw://resources/...`.
   - Sempre chamar `Web.showView(id)` **antes** de `Web.focusView(id, false)`.
   - **Proibido** depender de `Chat.isUIVisible()` para bloquear controles/voo Noclip: no runtime atual o widget de chat fica com `visible=true` na tela; usar `!Game?.areControlsLocked?.()` ou métodos de digitação ativa.
2. **Módulos e Otimizações `1.17.2`:**
   - Runtime inclui `Gates`, `MenuGatePages`, `UAnimationSharingManager`, `SetMasterPoseComponent` e `UpdateLODStatus_Internal`.
   - Nunca destruir/respawnar personagens (`Character.create`) em 60fps ou a cada pixel durante arrasto de Gizmo; mover in-place quando suportado ou usar ghost 2D/wireframe e confirmar no `commit`.
3. **Mira Universal, Raycast e Seleção de NPCs/Props:**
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

