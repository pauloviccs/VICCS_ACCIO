# Deploy — Wave `1.21.1.0.0.14p` (Correções Housing, Peso, Drops, Zonas, Voz & PvP HUD)

## Artefato Auditado

- **Servidor:** `server_1.21.1.0.0.14p.zip`
  - **Tamanho:** `243.154.217` bytes (`3.170` entradas, `127` overrides sobre `14o`)
  - **SHA-256:** `a8f185852434d83038a22ebf4aa05f2a1793be6828336394d3edd07de3df6579`
  - **Auditoria:** `CRC=OK` · `LEAKS=0` · `BOM=0` · `MANIFEST_NO_BOM=True` · `RES_COUNT=49` · `CF_MODS=16`
  - **Arquivos gitignored incluídos explicitamente:** `resources/hmp-pvp/dist/server.js`, `data/viccs-zones.json`, `data/viccs-housing-villages.json`
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`serverVersion = "1.21.1.0.0.14p"`)
- **Rollback preservado:** `rollback/manifest.json.pre_14p_14o` + `14o/server_1.21.1.0.0.14o.zip`

## Escopo da Wave `14p`

1. **Peso → mobilidade / mochila cheia não corre (`viccs-ui`):** `computeMobilityFromWeight` (`normal` `<70%`, `heavy` `70–89%` sem sprint, `burdened` `90–99%` só andar, `overloaded` `>=100%` `0.5×` só andar) + evento `viccs:ui:weightState` + aviso diegético throttled.
2. **Pilar de luz em drops + TTL `190 s` (`viccs-ui`):** `.viccs-drop-beam`/`.viccs-drop-core`/`.viccs-drop-base` verticais (zero `backdrop-filter`, nós/estações discretos); `DEFAULT_DROP_EXPIRE_MS = 190000`.
3. **Drop no chão ao morrer (mantendo `safePins`) (`viccs-ui` + `viccs-core`):** `dropUnsafeItemsToGround` conectado em `viccs-core/server/main.js` e `downedService.js`, preservando `safePins` (`4` slots) e registrando `source: 'death_drop'` + `virtualWorld`.
4. **HUD minimalista dentro da moradia (`viccs-ui`):** `inHouse`/`housingMode`/`houseName` no `hud:meta` + eventos `viccs:housing:house:{entered,left}` + `.hud-root.is-housing-mode` ocultando minimapa, bússola, missões e relógio (preservando layout salvo).
5. **Entrada na casa + fallback real HL + imersão + preços (`viccs-housing`):** `sanctuaryAccess` conectado ao fluxo real (`main.js` → `service.js` → `events.js`); `VERIFIED_LEGACY_INTERIOR_ANCHOR` real (`Três Vassouras`, `M_FT_OLI_3Broomsticks`); remoção de `"instância"`, `"VW"`, `"ACL"`, `"Dashboard → Moradias"`, `"/housinganchor"`; preços balanceados (`1.500/18.000`, `4.500/55.000`, `12.000/150.000`).
6. **Cor de polyzone + Hogwarts completo (`viccs-zones` + `viccs-ui`):** seletor `<input type="color">` + hex + 6 swatches em `/poly`, validado em `normalizeZoneDefinition` e propagado ao mapa (M); `hogwarts_castle_area` (`#D89B35`, geofence real `332000..380500, -482500..-433000`).
7. **Anel 3D de alcance de voz (`viccs-ui`):** `Shapes.create('viccs:voice:range_ring', { type: 'ring', ... })` ao trocar o alcance (`F3`), desaparecendo em `2,5 s`.
8. **PvP dano flutuante e glifo corrigidos (`hmp-pvp` + `viccs-spells` + `viccs-core` + `viccs-ui`):** `hmp-pvp` emite `viccs:combat:pvpDamage` em hits permitidos; `viccs-spells` atribui os `10` feitiços nativos de dano; `mobHealthState` recebe `listPlayers`; `mobGlyphs` emitido por viewer (`excludeSelf: true`).

## Janela VPS (Somente com Autorização)

1. Backup de `server.json`, `data/` (incl. `overrides/`, `viccs-core.json`, `viccs-characters.json`, `viccs-housing-villages.json`, `viccs-zones.json`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e manifesto atual.
2. Parar servidor, extrair `server_1.21.1.0.0.14p.zip` preservando segredos/`overrides/` e reiniciar (`49/49` resources).
3. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (UTF-8 **sem BOM**), confirmar **HTTP `200`** e **SHA-256** antes da virada no Supabase.
4. Rollback: restaurar `rollback/manifest.json.pre_14p_14o` + `14o/server_1.21.1.0.0.14o.zip`.

## Checklist de Aceite em Jogo (`1360x768` e `1920x1080`)

- [ ] Mochila cheia / pesada reduz mobilidade e impede corrida (`C`/`Shift`).
- [ ] Item dropado mostra **pilar de luz vertical** e desaparece após **`190 s`**.
- [ ] Morrer dropa itens não protegidos no chão; `safePins` permanecem no personagem.
- [ ] Comprar/alugar casa (novos preços `1.500/18.000`, `4.500/55.000`, `12.000/150.000`) → clicar **ENTRAR NA MORADIA** entra sem erro de coordenadas → HUD fica minimalista sem minimapa nem bússola.
- [ ] Zero palavras técnicas (`instância`, `VW`, `ACL`, `Dashboard`, `/housinganchor`) na UI do jogador.
- [ ] `/poly` escolhe cor e a mesma cor aparece no mapa (M); área **Castelo de Hogwarts** cobre o castelo inteiro.
- [ ] Trocar range de voz (`F3`) mostra círculo 3D no chão e some após `2,5 s`.
- [ ] Dano PvP exibe números flutuantes (vítima e atacante) e glifo de vida nos outros jogadores (incluindo feitiços nativos).
- [ ] Reconstruir release do Accio RP Launcher quando distribuir o fix `14m` de `CF Error 25`.
