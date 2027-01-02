# Deploy — Wave `1.21.1.0.0.14q` (Inventário & Equipamentos Server-Authoritative + UI/UX Premium)

## Artefato Auditado

- **Servidor:** `server_1.21.1.0.0.14q.zip`
  - **Tamanho:** `243.415.213` bytes (`3.187` entradas, `20` overrides sobre `14p`)
  - **SHA-256:** `d711521652c6f83d2a189f9edd71b1d501fb4f89d21f165c464ef6620cb53ec7`
  - **Auditoria:** `CRC=OK` · `LEAKS=0` · `BOM=0` · `MANIFEST_NO_BOM=True` · `RES_COUNT=49` · `CF_MODS=16`
  - **Arquivos gitignored preservados/incluídos:** `resources/hmp-inventory/dist/client.js`, `resources/hmp-pvp/dist/server.js`, `data/viccs-zones.json`, `data/viccs-housing-villages.json`
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`serverVersion = "1.21.1.0.0.14q"`)
- **Rollback preservado:** `rollback/manifest.json.pre_14q_14p` + `14p/server_1.21.1.0.0.14p.zip`

## Causas Raízes Corrigidas & Evoluções UI/UX

1. **`gear-link-service.js`:** removido hack `player.gear.apply.length < 2` (bindings C++/V8 têm `length === 0`); removidos 2 `timer.unref()` que penduravam timeout; verificação pós-condição obrigatória (`readEquippedGear` + retry `<= 3×120 ms` → `GEAR_APPLY_NOT_CONFIRMED`); fallback `player.gear.equip`/`unequip`; `ensureNativeGearGranted` para custom wearables (`GEAR_NOT_OWNED_NATIVE` se recusado); `persistPlayerGear` envia `{ force: true, allowAllEmpty: true }`.
2. **`viccs-ui/server/{service,main}.js` + `config/default.json`:** `normalizeEquipmentRequest` preserva `sourceKey`; `equippedCustomByPlayer` enviado como 3º argumento em `buildMergedEquipmentSnapshot`; logs diagnósticos `[viccs-ui][equip]`; cues distintos `'equip'`, `'unequip'`, `'equipError'`.
3. **`viccs-characters/server/{handlers,service}.js`:** `buildGearSnapshotFromState` aceita `allowUnverified: true`; `{ force: true }` cancela checkpoints `[1200, 3200, 6500] ms` via `restoringGeneration` + janela de proteção de `30 s` para slots recém-equipados.
4. **`hmp-inventory/dist/client.js`:** merge defensivo de `availableBySlot` e ressincronização dupla em `260 ms` + `800 ms`.
5. **UI/UX premium (`ui/inventory/{index.html,styles.css,app.js,equipment-assets.js}` + 8 PNGs raw `UI_T_Empty_*.png`):** normalização string/objeto; match de `variation`; estado `is-applying` (`3,5 s`); toast diegético `#inv-toast`; chimes Web Audio distintos (`equip`/`unequip`/`error`); animações 60fps (`eqSlotEquipFlash`, `eqSlotUnequipFade`, `eqErrorShake`); drag-and-drop com highlight de slot compatível; duplo clique; comparação rápida `#eq-compare-bar`; botão **"Equipar"** na aba Inventário (Grade); `#eq-load-more` reativado; `1360x768` ampliado (`192 px`); **zero `backdrop-filter`**.

## Janela VPS (Somente com Autorização)

1. Backup de `server.json`, `data/` (incl. `overrides/`, segredos, `viccs-zones.json`, `viccs-housing-villages.json`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e manifesto atual.
2. Parar servidor, extrair `server_1.21.1.0.0.14q.zip` preservando segredos/`overrides/` e reiniciar (`49/49` resources).
3. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (UTF-8 **sem BOM**), confirmar **HTTP `200`** e **SHA-256** antes da virada no Supabase.
4. Rollback: restaurar `rollback/manifest.json.pre_14q_14p` + `14p/server_1.21.1.0.0.14p.zip`.

## Checklist de Aceite em Jogo (`1360x768` e `1920x1080`)

- [ ] Equipar/desequipar roupa nativa e custom (`diagon_school_robes`) logo após spawn (0–6 s) aplica no personagem 3D e **persiste após relogar**.
- [ ] Quando o jogo não confirma a troca, UI **não mente**: exibe erro real, shake + chime grave.
- [ ] Slots vazios exibem ícones raw HL `UI_T_Empty_*.png`; preenchidos exibem badge **"Equipado"** + flash dourado + chime ascendente.
- [ ] Drag-and-drop destaca slot compatível, duplo clique equipa/desequipa, painel `#eq-compare-bar` compara *Atual vs Selecionado* e aba Inventário (Grade) exibe botão **"Equipar"**.
- [ ] `1360x768` e `1920x1080` sem truncamento apertado nem quebra do cutout do avatar 3D.
