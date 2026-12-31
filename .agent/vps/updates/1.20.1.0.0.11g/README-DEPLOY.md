# Pacote Cumulativo VPS — `1.20.1.0.0.11g` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Fix Painel do Professor + Crosshair Personalizável)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`3a0f7db`** (`490e15f` + `3a0f7db`, sobre `0a17d05` / `34dcfaf` / `b858fbb`) + `logs/64` e adendo de XP presentes no disco.  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11g/server_1.20.1.0.0.11g.zip` | `944` | `131.572.621` | `0832e22f058ed2d3becb93e4908bb364225affb431de1e327ae3d1fce8802748` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11g/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- `added_vs_11f` (`6`):
  - `server/resources/viccs-ui/server/crosshair-service.js`
  - `server/resources/viccs-ui/ui/assets/hl/icons/UI_T_Map_Reticle.png`
  - `server/resources/viccs-ui/ui/assets/hl/icons/UI_T_TUT_AimMode.png`
  - `server/resources/viccs-ui/ui/crosshair/app.js`
  - `server/resources/viccs-ui/ui/crosshair/index.html`
  - `server/resources/viccs-ui/ui/crosshair/styles.css`
- `removed_vs_11f = []`
- Suíte pré-pacote: **`428/428` verde (`0` falhas)** no working tree (`423/423` isolado em `490e15f`, `425/425` isolado em `3a0f7db`).

---

## 2. Delta sobre `1.20.1.0.0.11f`

### A. `490e15f` — Fix Painel do Professor pelo destino do Hub
- `viccs-classes/server/main.js`: listener server-to-server `Events.on('viccs:classes:openTeacher', ...)` (causa raiz do clique silencioso no Hub), logs estruturados `[teacher:open] solicitado|autorizado|recusado`, feedback na tela (`ViccsUi.notify` + `viccs:ui:book:feedback`) e hidratação da aba **Cerimônia** na abertura.
- `viccs-classes/client/main.js`: `pendingTeacherPayload` descarregado em `ready` da WebView + logs de abertura/erro.
- `viccs-ui/server/main.js`: log `[hub:openDestination] despachando evento ...` ao acionar destinos `type: 'event'`.

### B. `3a0f7db` — Crosshair Personalizável com Presets
- **`viccs-ui:5`:** nova tabela `viccs_crosshair_presets` (até `12` presets por personagem, preset padrão **`Padrão Accio`**, server-authoritative pelo `character_id` ativo).
- Editor em `viccs-ui/ui/crosshair/` (estilo Valorant/CS2, bordô/ouro), aberto pelo destino **`crosshair`** no Hub (`ESC`), pelo comando **`/mira`** e pelo botão **Configurar Mira** no editor de HUD.
- Preview ao vivo sobre 4 cenários alternáveis, simulação de movimento/disparo, cor/opacidade/contorno/ponto central/linhas internas e externas/erros dinâmicos, CRUD completo e importar/exportar **`ACCIO-XH1:...`** validado no servidor.
- Crosshair em jogo visível exclusivamente segurando o **botão direito** (`RightMouseButton` / `mouse2`), poll leve `33ms` pausado com modal focado, `reticle` nativo oculto quando ativa.
- Assets HL originais copiados com nome raw: `UI_T_Map_Reticle.png` e `UI_T_TUT_AimMode.png`.

> **Segredos preservados fora do zip:** `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` não entram no pacote.

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11f/`.
2. Extraia `server_1.20.1.0.0.11g.zip` na pasta pai de `server/`.
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log:
   - **`43/43` resources iniciados** (`0` falhas)
   - Migration **`viccs-ui:5`** (`viccs_crosshair_presets`) aplicada sem erro
   - Clique em **Painel do Professor** no Hub abre a WebView com `[teacher:open] autorizado source=hub`
   - `/mira`, Hub (**Mira / Crosshair**) e **Configurar Mira** abrem o editor e a mira aparece apenas ao segurar o botão direito.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11f/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

