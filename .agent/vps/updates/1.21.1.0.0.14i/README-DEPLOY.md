# Deploy Wave 1.21.1.0.0.14i — Fix TP `(0,0,0)` + Aba Moradias (Coordenadas) no Dashboard

- **Pacote Servidor:** `server_1.21.1.0.0.14i.zip`
- **Tamanho Servidor:** `240838740` bytes | **Entradas:** `3019` (`4` arquivos sobre `14h`)
- **SHA-256 Servidor:** `62ddae58d6e021a4db9a8ed01c00100d6cf4a55e976a0b49eb3068b0c9c42ae5`
- **Auditoria Servidor:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_TEST=True HAS_VILLAGES=True HAS_ZONES=True CF_MODS=16 RES_COUNT=48`
- **Pacote Dashboard:** `dashboard_1.21.1.0.0.14i.zip` (`1208809` bytes, `69` entradas, `CRC=OK`, `LEAKS=0`)
- **SHA-256 Dashboard:** `6b41ef409f196ee87b047076f0241b2e9f27dd44e2614bcea79a6d7bf7f946b1`
- **Pacote Cliente (inalterado de `14f`):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`)
- **Rollback preservado:** `rollback/manifest.json.pre_14i_14h`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.1.prepared.json` (`resources.serverVersion = "1.21.1.0.0.14i"`, `48` resources, `16` mods CurseForge)

## Causas raiz (`logs/91`) e correções
1. **TP para o meio do nada (`(0, 0, 0)`):** `hogwarts-mp.log:L88801–88803` e `ArcaneMP.log:L68782–68786` comprovaram `Casa #1 carregada em VW=30001` → `DestinationTeleport destination (0, 0, 0) ground snapped false` (porque `default.json` trazia `interiorAnchor: (0,0,0)` sem validação).
   - `instances.js`: `isValidHousingAnchor()` bloqueia origem `< 10 cm`, `NaN`, piso fora de `[-150000, 150000]` e áreas de Hogwarts/dormitórios; `enter()` retorna `interior_not_configured` com mensagem PT-BR clara em vez de teleportar para o vazio.
2. **Bug bônus no disconnect (`logs/91:L88903`):** `rotation must be a Vector3 (euler degrees) or Quaternion` corrigido em `instances.js:applyPlayerTransform()` usando a assinatura real ArcaneMP `1.21.1`: `player.teleport(x, y, z, { yaw, snapToGround: true, groundSnapDistance: 2000 })`.
3. **Configuração fácil de coordenadas (Dashboard + in-game):**
   - **Hot-reload `5s`:** `viccs-housing/server/main.js` agora aplica `instancing.interiorAnchor`, `instancing.exteriorDefault` e `tiers.<tierId>.interiorAnchor` direto em `instanceManager.updateAnchors(...)`.
   - **Comando staff in-game:** `/housinganchor <default|exterior|cottage_entry|hogsmeade_home|manor_prestige>` captura posição ao vivo, valida piso/bounds/fora de Hogwarts, salva atomicamente em `data/overrides/viccs-housing.json` e aplica na hora.
   - **Nova aba `Moradias` no `web_accio_adminDashboard`:** `housingCoordsEngine.mjs` + `HousingCoordsSection.tsx` com as 5 âncoras + 7 vilas, parser inteligente **Colar `/coords`**, validação server-side (`ORIGIN_FORBIDDEN`, `FLOOR_Z_OUT_OF_RANGE`, `HOGWARTS_FORBIDDEN`, aviso Overland), histórico e undo.

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server/server.json`, `server/data/viccs-characters.json` (**não** vai no ZIP), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `server/data/overrides/`.
2. Extrair `server_1.21.1.0.0.14i.zip` no servidor e `dashboard_1.21.1.0.0.14i.zip` no diretório do painel (reiniciar serviço do painel).
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM** e virar Supabase **somente após HTTP `200` + SHA-256** (`62ddae58…` / `6b41ef40…` / `9c50a860…`).
4. **Aceite:** tentar entrar na casa sem âncora configurada → deve recusar com `interior_not_configured` (zero TP para `0,0,0`); configurar âncora real via **`/housinganchor cottage_entry`** ou aba **`Moradias`** no Dashboard (`Colar /coords`) → entrar na instância e confirmar piso correto + sair sem erro de `rotation`.
