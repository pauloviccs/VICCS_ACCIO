# Pacote Cumulativo VPS — `1.20.1.0.0.11j` (`ArcaneMP v1.20.1` · `FW 46.0.0` · HUD Alertas Diegéticos/XP + Mapa Mundial em Pirâmide de Tiles)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`e82fd90`** (`e82fd90` + `9eb399d` sobre `fc79be6` / `2207b87` / `a4f6bf7` / `e3adf04`) + `logs/64` e adendo de XP presentes no disco (já incluídos desde `11i`).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop (`v0.0.10.a` live).

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11j/server_1.20.1.0.0.11j.zip` | `2.439` | `166.143.067` | `65acf566fef701f4d02b126ee90ba7722d5f3f9ec80551734a0bd5ff554ff80f` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11j/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (somente após confirmar boot `43/43`) |

### Auditoria Automática Aprovada
- `bad_crc = None`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- `tile_entries = 1.492` (`8` `manifest.json` + `1.484` `.webp`, ~`33 MB` distribuídos em `diagon_alley`, `hogsmeade`, `hogwarts`, `hogwarts_salas`, `hogwarts_subsolo`, `hogwarts_terreo`, `hogwarts_torres`, `overland`)
- `added_vs_11i_total = 1.495` (`3` arquivos não-tile + `1.492` entradas de tiles) · `removed_vs_11i = []`
- Asserções verificadas dentro do zip: `id="xh-anchor"` e `#hud-crosshair` fora/antes de `#hud-root`, `.xh-anchor` em `hud/styles.css`, `Math.round` em `hud/app.js`, `hud-alerts.js` em `hud/index.html`, `tile-layer.js` em `worldmap/index.html`, e `server/server.json.template` apenas com placeholders (`<PREENCHER_SERVER_TOKEN>`).
- Validação pré-pacote:
  - **`442/442` testes do servidor aprovados** (`43` arquivos `*.test.js`, `0` falhas, `13.3 s`).
  - **`65/65` JSONs em `server/data/*.json` válidos** (`0` erros).
  - **`node --check` aprovado** nos `8` arquivos JS alterados/adicionados em `viccs-ui`.
  - **Parser PowerShell sem erros** em `runtime-tuning.ps1`, `start-server.ps1` e `server-manager.ps1`.

---

## 2. Delta sobre `1.20.1.0.0.11i` (`9eb399d` + `e82fd90`)

### A. Fechamento do HUD com Alertas Diegéticos e Feedback de XP (`9eb399d` · `viccs-ui`)
- Novos: `ui/hud/hud-alerts.js` e `ui/assets/hl/icons/UI_T_HUD_NPC_Alert.png`.
- Atualizados: `client/main.js`, `server/main.js`, `server/service.js`, `ui/hud/{app.js,index.html,styles.css}`.

### B. Mapa Mundial em Alta Resolução com Pirâmide de Tiles (`e82fd90` · `viccs-ui`)
- Novos: `ui/worldmap/tile-layer.js` + `1.492` arquivos em `ui/assets/maps/tiles/` (`8` mapas com `manifest.json` + `.webp`).
- Atualizados: `config/worldmaps.default.json`, `ui/worldmap/{app.js,index.html,projection.js,styles.css}`.

### C. Documentação
- Atualizado: `server/README.md`.

> **Segredos preservados fora do zip:** `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json` e `hl-world-atlas.json` não entram no pacote. Também excluídos: `test/`, `*.test.js`, `.agent/`, `.packages/`, `node_modules/`, `logs/`, `viccs-ui/scripts/` e `__pycache__/`.

> **Nota sobre `.fwpak` / tempo de boot:** os `1.484` tiles `.webp` (~`33 MB`) fazem parte de `viccs-ui`. Ao apagar `server/.packages/`, o primeiro boot vai reempacotar `viccs-ui` e o primeiro download do cliente para esse resource ficará maior em ~`33 MB`.

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup da pasta `server/` atual para `server_backup_pre_1.20.1.0.0.11j/`.
2. Envie `.agent/vps/updates/1.20.1.0.0.11j/server_1.20.1.0.0.11j.zip` para a pasta pai de `server/` na VPS e confira o SHA-256:
   - Esperado: `65acf566fef701f4d02b126ee90ba7722d5f3f9ec80551734a0bd5ff554ff80f`
   - PowerShell na VPS: `Get-FileHash .\server_1.20.1.0.0.11j.zip -Algorithm SHA256`
3. Extraia `server_1.20.1.0.0.11j.zip` na pasta pai de `server/` (sobrescrevendo `server/`, preservando seus arquivos de segredo `server/server.json` e `server/data/*.json` locais que não estão no zip).
4. Apague `server/.packages/` para forçar recompilação limpa dos `.fwpak`.
5. Inicie com `Start_Server_VPS_Turbo.bat`.
6. Confirme no log e em jogo:
   - **`43/43` resources iniciados** (`0` falhas).
   - HUD exibindo alertas diegéticos e feedback de XP sem erro no console CEF.
   - Mapa Mundial (`M`) carregando tiles em alta resolução ao dar zoom/pan em `overland`, `hogwarts` (andares), `hogsmeade` e `diagon_alley`.
   - Crosshair central fixa (`#xh-anchor`) visível apenas ao segurar o botão direito (`1360x768` e `1920x1080`).
7. **Depois** de confirmar `43/43` estável em produção, atualize o manifesto do Launcher/Supabase (`42` → `43` resources, incluindo `viccs-classes`).

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_pre_1.20.1.0.0.11j/` para `server/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

