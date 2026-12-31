# Pacote Cumulativo VPS — `1.20.1.0.0.11h` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Fix Crosshair Mirando + Aulas do Programa no Painel do Professor)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`7330e55`** (`7330e55` sobre `3a0f7db` / `490e15f` / `0a17d05` / `34dcfaf` / `b858fbb`) + `logs/64` e adendo de XP presentes no disco.  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-29`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11h/server_1.20.1.0.0.11h.zip` | `944` | `131.576.214` | `4d546bb239fc65f94feb684c19053b9c59ff853159af9d9e5dc25af93582ee50` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11h/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- `added_vs_11g = []`, `removed_vs_11g = []` (atualização in-place de `viccs-ui` e `viccs-classes`)
- Suíte pré-pacote: **`430/430` verde (`0` falhas)** no working tree (`427/427` isolado em `7330e55`).

---

## 2. Delta sobre `1.20.1.0.0.11g` (`7330e55`)

### A. Crosshair visível ao mirar (`viccs-ui`)
- Detecção dupla do botão direito: `Hmp.input.shortcuts.register` (`crosshair-aim-down` / `crosshair-aim-up`, `key: 'mouse2'`, priority `42`) **+** poll `33ms` com variações de tecla e `Input.isMouseButtonDown(1)` / `isMouseDown(1)` (com guard `typeof Input !== 'undefined'`).
- Log estruturado `[crosshair:diag]` ligável via `config.crosshair.debug` (padrão `false`) ou `featureToggles.debugMode`.
- `hud/app.js` escuta `window.addEventListener` **e** `Web.on('viccs:ui:crosshair:hud')`; `.hud-crosshair` elevado para `z-index: 9999`.

### B. Aulas do programa no Painel do Professor (`viccs-classes`)
- `database.js`: `seedCatalog` alterado para **`INSERT IGNORE INTO viccs_class_lessons`** (preserva edições docentes após restart) + `getLesson` e `updateLesson`.
- `service.js` / `server/main.js`: `buildTeacherState` lista **todas** as aulas marcadas (`Minha Aula` vs `Corpo Docente · Prof. X`) **e** todas as **18 aulas do programa** com os mesmos PNGs HL do Livro do Aluno. Edição (`updateLesson`) autorizada por `assertTeacher`, auditada (`classes.lesson.update`, `before`/`after`) e sincronizada ao vivo no Livro do Aluno (`viccs:classes:curriculumUpdated`).
- `ui/teacher/`: aba **Aulas & Turmas** com filtro por matéria (ícones HL com contraste `brightness(1.4)`), cards `Programa Oficial` / `Editar` e formulário inline.

> **Segredos preservados fora do zip:** `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` não entram no pacote.

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11g/`.
2. Extraia `server_1.20.1.0.0.11h.zip` na pasta pai de `server/`.
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log:
   - **`43/43` resources iniciados** (`0` falhas)
   - Segurar botão direito em jogo exibe a crosshair no centro (acima da HUD) e soltar oculta na hora
   - `[teacher:open] autorizado ... lessons=18` no log, todas as 18 aulas visíveis com ícones HL na aba **Aulas & Turmas** e edição auditada refletindo no Livro do Aluno.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11g/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

