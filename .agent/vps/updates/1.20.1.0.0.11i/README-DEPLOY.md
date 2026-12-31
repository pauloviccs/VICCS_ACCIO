# Pacote Cumulativo VPS — `1.20.1.0.0.11i` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Âncora Central Fixa da Crosshair)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`e3adf04`** (`e3adf04` sobre `7330e55` / `3a0f7db` / `490e15f` / `0a17d05` / `34dcfaf` / `b858fbb`) + `logs/64` e adendo de XP presentes no disco.  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11i/server_1.20.1.0.0.11i.zip` | `944` | `131.576.315` | `fa1f7a3fb86d64a16160278e9a797b9ca3c15b011f5085336de05b81f92a0b44` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11i/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- `added_vs_11h = []`, `removed_vs_11h = []` (atualização in-place de `viccs-ui`)
- Asserções do zip aprovadas: `id="xh-anchor"` presente, `#hud-crosshair` fora e antes de `#hud-root`, `.xh-anchor` em `hud/styles.css`, `Math.round` em `renderHudCrosshair` (`hud/app.js`), além das asserções cumulativas de `11h`.
- Suíte pré-pacote: **`431/431` verde (`0` falhas)** no working tree (`428/428` isolado em `e3adf04`).

---

## 2. Delta sobre `1.20.1.0.0.11h` (`e3adf04`)

### Âncora central fixa da crosshair fora do `#hud-root` (`viccs-ui`)
- `ui/hud/index.html`: `#hud-crosshair` movido para fora de `#hud-root`, diretamente sob `<body>`, contendo o elemento interno `#xh-anchor`.
- `ui/hud/styles.css`: regra `.xh-anchor` (`left: 50%; top: 50%; width: 0; height: 0;`) garantindo centro exato da viewport sem herdar layout/transform de `#hud-root` nem projeção 3D.
- `ui/hud/app.js`: `renderHudCrosshair` usa offsets inteiros com `Math.round`, mantendo a mira imóvel em `1360x768` e `1920x1080` (`0.00px` de desvio entre cenas), visível exclusivamente enquanto o botão direito está pressionado.

> **Segredos preservados fora do zip:** `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` não entram no pacote.

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11h/`.
2. Extraia `server_1.20.1.0.0.11i.zip` na pasta pai de `server/`.
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log e em jogo:
   - **`43/43` resources iniciados** (`0` falhas).
   - Segurar o botão direito exibe a crosshair fixa exatamente no centro da tela em `1360x768` e `1920x1080`, imóvel ao girar a câmera para qualquer ponto do cenário; soltar oculta imediatamente.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11h/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

