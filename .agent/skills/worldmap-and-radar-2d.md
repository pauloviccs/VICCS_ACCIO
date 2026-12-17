# Skill: Atlas Cartográfico 2D Medieval 4K & Radar em Tempo Real

## Quando Usar

Sempre que alterar o Mapa Global (`M`), o Radar da HUD, projeções de coordenadas (`projection.js`), zonas cartográficas (Terras Altas, Castelo de Hogwarts, Hogsmeade, Beco Diagonal, Masmorras) ou blips semânticos no Painel `F4` (`viccs-admin` + `viccs-ui`).

---

## 1. Arquitetura de Arquivos & Assets

| Camada | Arquivo | Papel |
| --- | --- | --- |
| Projeção & Geofence | `server/resources/viccs-ui/ui/worldmap/projection.js` | UMD compartilhado (Node + CEF): `configure()`, resolve `mapPath` / `areaId` / `matchBounds`, projeção mundo UE ↔ `[0..1]`. |
| Config de Ligações de Mapas | `server/data/viccs-worldmaps.json` (+ `.example.json` & `config/worldmaps.default.json`) | Mapeia `mapPaths`, `areaIds`, `aliases`, `matchBounds`, `bounds`, `image`, `radarImage`, `hiddenMapIds` (`tactical_grid`/`dungeon`). |
| Interface Mapa `M` | `server/resources/viccs-ui/ui/worldmap/{index.html,styles.css,app.js}` | Atlas 2D interativo (`tokens.css` + `ornaments.js`), abas dinâmicas sem `Mapa Local`, categoria e filtro `NPCs`, emblemas em `ui/assets/emblemas/`. |
| Assets 4K (Mapa `M`) | `server/resources/viccs-ui/ui/assets/maps/*.jpg` | 9 mapas `4096×4096` / `2730×4096`: `highlands-medieval.jpg`, `hogwarts-castle-medieval.jpg`, `hogwarts-floor-{subsolo,terreo,salas,torres}.jpg`, `hogsmeade-medieval.jpg`, `diagon-medieval.jpg`, `dungeon-parchment.jpg`. |
| Tiles Leves de Radar | `server/resources/viccs-ui/ui/assets/maps/radar/*.jpg` | Mesmos nomes em `ui/assets/maps/radar/` (`highlands-medieval.jpg`, `diagon-medieval.jpg`, `hogsmeade-medieval.jpg`, `hogwarts-castle-medieval.jpg`, `hogwarts-floor-*.jpg`, nunca sufixo `-radar`). |
| 8 Medalhões HL | `server/resources/viccs-ui/ui/assets/maps/blips/blip_*.png` | `quest`, `shop`, `travel`, `danger`, `landmark`, `house`, `magic`, `potion` (gerados via Nano Banana estilo Hogwarts Legacy). |
| NPCs no Mapa/Bússola/Radar | `viccs-ui/server/worldmap-bridge.js`, `viccs-ui/client/main.js`, `ui/hud/app.js`, `viccs-builder` | Bridge consulta `viccs-builder.listNpcs()` (`viccs:map:npcsUpdated`) + `viccs:npcs:nametags:sync` e projeta blips no Mapa `M`, Radar e Bússola (`#hud-compass-markers`). |
| Blips Dinâmicos (`F4`) | `server/resources/viccs-admin/server/blips-store.js` | Persistência em MariaDB (`viccs_map_blips` via `hmp-mysql` `statements[]`) + fallback JSON e broadcast `viccs:map:customBlipsUpdated`. |

---

## 2. Regras Críticas do Runtime (`ArcaneMP 1.18.2`)

1. **Prioridade Real de Área, Config `viccs-worldmaps.json` & Fim do `"Dungeon"` (`resolveEffectiveAreaId`):**
   - Sempre priorizar `LocalPlayer.location().map` / `areaId` não genérico antes de inferir por `matchBounds`/geofence.
   - Mapas customizados/mods (como `/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap` no First Spawn do Beco Diagonal) costumam ser reportados pelo HL como categoria `'Dungeon'`; **`tactical_grid`/`dungeon` é oculto ao cliente** (`hideTacticalGrid: true`, sem botão `#wm-tactical-btn`), e `'Dungeon'` é desambiguado por `mapPath` → `matchBounds` → `dungeonFallbackMapId` (`diagon_alley`).
   - Validar geofence antes de resolver Castelo de Hogwarts vs Hogsmeade (bounds calibrados `hogsmeade`: `minX: 373500..405700`, `minY: -536500..-471500`).
2. **Bloqueio Total do Mapa 3D Nativo (`MapPawn`):**
   - Manter `useMapCapture: false` e `worldMap.showNativeMapIcons: false` em `server/data/viccs-ui.json`.
   - Ao abrir/fechar o Atlas `M` (ou pressionar `ESC`), manter `isCustomWorldMapActive` + `worldMapCloseGraceUntil` e emitir `viccs:ui:overlayClosed` para impedir retorno ao `MapPawn` 3D nativo ou abertura acidental do Livro `ESC`.
3. **Sem Blips Externos nem Categoria Genérica:**
   - Proibido carregar marcos externos (`hl-world-atlas.json`); exibir apenas missões ativas automáticas, lojas/locais configurados, jogadores permitidos, waypoints e blips da Staff (`viccs_map_blips`) nas 8 categorias semânticas (sem `"Blips Admin"`/`custom`).
   - Aplicar clipping nos pinos dentro das bordas do pergaminho e rótulo `· AQUI` apenas para o nível/região em que o jogador realmente está.

