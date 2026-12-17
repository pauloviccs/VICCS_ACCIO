# Skill: Extração e Uso de Assets Nativos (*Hogwarts Legacy* → ArcaneMP)

## Quando Usar

Sempre que precisar descobrir, extrair ou referenciar **ícones, texturas, molduras, mapas topográficos, malhas 3D (`SM_*`/`BP_*`), VFX Niagara/Cascade, áudios Wwise ou animações** originais de *Hogwarts Legacy* (`UE 4.27.2 / Phoenix`) em scripts e WebViews do **ArcaneMP (`1.18.2`)**.

---

## 1. Referências Canônicas

- **Guia Definitivo de Extração:** [`.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`](../context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md)
- **Contexto Arquitetura & Assets (Ref. Chronix):** [`.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md`](../context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md)
- **Catálogo de Mapas & Tiles:** [`server/.agent/scripting/mapa-minimapa-radar/context/Catálogo Completo - Mapas Topográficos e Tiles Hogwarts Legacy.md`](../../server/.agent/scripting/mapa-minimapa-radar/context/Cat%C3%A1logo%20Completo%20-%20Mapas%20Topogr%C3%A1ficos%20e%20Tiles%20Hogwarts%20Legacy.md)
- **Material Visual de Apoio:** [`.agent/assets/pdf/Extraindo_Magia_Sem_Baixar_Nada.pdf`](../assets/pdf/Extraindo_Magia_Sem_Baixar_Nada.pdf)

---

## 2. Pipeline FModel + `.usmap` & Dois Destinos

O cliente já possui `Hogwarts Legacy\Phoenix\Content\Paks\`. Configure o **FModel** em `GAME_UE4_27` (ou preset *Hogwarts Legacy*) com **Local Mapping File (`.usmap`)** e **Loading Mode > All**:

1. **Assets em Tempo Real na Engine (3D, VFX, Áudio, Animações — Zero Download):**
   - Copie o caminho interno e converta `Phoenix/Content/Pasta/Nome.uasset` → **`/Game/Pasta/Nome.Nome`**.
   - Use nas APIs `WorldObject.create`, `Fx`, `Audio` (Wwise events) e `Character`/`playClip`.
2. **Assets de Interface Web (CEF / WebView — Exportar `.png`):**
   - O CEF não lê `.pak`/`.utoc`/`.uasset`/`.dds` diretamente. No FModel, use **Export Texture (`.png`)** preservando canal Alpha.
   - Salve em `server/resources/viccs-ui/ui/assets/...` (ex.: `hl/spells/`, `hl/items/`, `emblemas/`, `maps/`), declare em `files` no `package.json` e carregue via `fw://resources/viccs-ui/ui/assets/...`.

| Pasta FModel (`Phoenix/Content/...`) | Conteúdo | Destino no Projeto |
| --- | --- | --- |
| `UI/Icons/{Spells,Gear,Potions,Beasts,Brooms,Houses}` | Ícones oficiais | Exportar `.png` → `viccs-ui/ui/assets/` |
| `UI/Textures/`, `UI/HUD/`, `UI/Fonts/` | Molduras, pergaminhos, fontes | Exportar `.png`/`.ttf` → `viccs-ui/ui/` |
| `VFX/` | Partículas `VFX_NS_*` / `P_*` | `/Game/...` via `Fx` / `viccs-spells` / `viccs-quests` |
| `Environment/`, `Props/`, `Gameplay/` | `SM_*` e `BP_*` | `/Game/...` via `WorldObject.create` / `viccs-builder` / `viccs-zones` |
| `Audio/`, `Animation/` | Wwise, `SoundCues`, `AM_*` / `AS_*` | Configs JSON (`viccs-seating.json`, `viccs-builder-catalog.json`, `hmp-spells.json`) |
| `Data/`, `Gameplay/` | DataTables e balanceamento | Referência para configs em `server/data/` |

---

## 3. Regras Inegociáveis do Projeto (Config-Driven & CEF OSR)

1. **Catálogo Centralizado:** Nunca espalhe `/Game/...` hardcoded na lógica de gameplay; centralize em `server/data/*.json` + `config/*.default.json` (com validação `normalizeModelPath` / `SAFE_MODEL_RE` no servidor).
2. **Proibição de `backdrop-filter` no CEF OSR:** Embora referências externas (ex.: Chronix) mencionem `backdrop-filter: blur()`, no CEF sem GPU do ArcaneMP `backdrop-filter` é **terminantemente proibido** porque causa glitches visuais graves sob `Lumos` (`logs/45`). Use fundos sólidos/translúcidos de `tokens.css` (`#0A0808` / `#141010` / `--surface-panel-alpha`) + `ornaments.js`.
3. **Nomes Oficiais de Paths:**
   - Emblemas de casas ficam em `ui/assets/emblemas/*.png` (nunca `ui/assets/houses/*.png`).
   - Tiles de radar ficam em `ui/assets/maps/radar/` mantendo os mesmos nomes dos mapas (sem sufixo `-radar.jpg`).

---

## 4. Checklist Rápido de Validação

- [ ] Todos os paths de engine iniciam com `/Game/` e repetem `.NomeDoAsset` ao final?
- [ ] Imagens em WebViews estão em `.png`/`.jpg`/`.svg`/`.webp` declaradas em `package.json` (`files`) e servidas via `fw://resources/...`?
- [ ] Os ícones mantêm o padrão visual original de *Hogwarts Legacy* (sem misturar ícones genéricos)?
- [ ] Pendências de extração estão marcadas com `// TODO [FModel]: extrair de Phoenix/Content/...` e validadas com fallback seguro?
