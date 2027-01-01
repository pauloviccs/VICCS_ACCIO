# Deploy Wave 1.20.3.0.0.14d — Sistema de Housing Instanciado

- **Commit:** `3ba9621db7bdcdda00792a02fbc72be62faddfea` (`viccs-housing` + ganchos `viccs-builder`/`viccs-quests` + `housing-integration.test.js` + sync Cortex)
- **Pacote:** `server_1.20.3.0.0.14d.zip`
- **Tamanho:** `240367314` bytes
- **Entradas:** `2966` (`55` arquivos adicionados/atualizados sobre `14c`, incluindo `server/data/viccs-housing.json` gitignored)
- **SHA-256:** `a88ee4a0633ffe5fb18c205b33f338d759dcdbac95f6919a759ef6667ef6d5bf`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_CFG=True HAS_HOUSING_PKG=True`
- **Rollback preservado:** `rollback/manifest.json.pre_14d_14c`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.20.3.prepared.json`

## Destaques da wave
- Novo resource **`viccs-housing` (`priority: 62`)**:
  - **Instanced housing:** `virtualWorld = 30000 + houseId`, carga no primeiro ocupante, descarga total ao sair o último (`refcount === 0`), props leves com `opts` planos do ArcaneMP (`x, y, z, pitch, yaw, roll, scale, collision, virtualWorld, streamRange`).
  - **3 tiers fora de Hogwarts:** `cottage_entry` (`60` peças), `hogsmeade_home` (`120`), `manor_prestige` (`220`); dormitórios e regiões `ft_hw_`/`sanctuary_hw` bloqueados.
  - **Prop catalog:** `388` itens reais curados de `PROP_CATALOG` (`412`) + `4` móveis de Marcenaria (`ls_*`) + `16` PNGs raw HL do FModel (`validateAssetPaths().ok === true`).
  - **Modo decorar TS3 & Catálogo UI:** câmera isométrica livre, snap em grade (`50 cm`), mover/girar/elevar/copiar/vender, undo/redo (`50`), zero `backdrop-filter`, zero `text-overflow: ellipsis`, responsivo `1360x768` e `1920x1080`.
  - **Loja NPC em Hogsmeade + anti-P2W:** compra/aluguel/venda de volta em Galeões, Cristais apenas cosméticos (zero vantagem funcional, zero venda de volta por Galeões), baú doméstico 2 fases (`40/70/100` slots) e hook para os `4` móveis `ls_*` de Marcenaria.
  - **ACL, Score & Ranking:** `owner`/`decorator`/`visitor`, `7` tabelas MariaDB (`viccs_houses`, `viccs_house_members`, `viccs_house_layouts`, `viccs_house_inventory`, `viccs_house_storage_items`, `viccs_house_ops`, `viccs_house_seasons`), ranking sazonal somente prestígio (sem Taça das Casas).
  - **Ganchos no Builder/Quests:** ações `housing_shop` e `housing_broker` registradas em `viccs-builder/server/catalogs.js` e despachadas em `viccs-quests/server/main.js`.

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server/server.json` (`16` IDs CurseForge), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `server/data/overrides/`.
2. Extrair `server_1.20.3.0.0.14d.zip`, confirmar criação das `7` tabelas `viccs_house*` no MariaDB, boot `48/48` resources (`viccs-housing` pronto).
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.20.3.prepared.json` **sem BOM**.
4. **Somente após HTTP `200` e SHA-256 conferido (`a88ee4a0…`):** virar `public.accio_settings.launcher_manifest` no Supabase (mantido em `1.20.3.0.0.12o`).
5. **Aceite em jogo (`1360x768` e `1920x1080`):** comprar, decorar, salvar, relogar, visita (ACL), verificar zero texto truncado e zero vazamento de instância.

