# Pacote Cumulativo VPS — `1.20.1.0.0.11f` (`ArcaneMP v1.20.1` · `FW 46.0.0` · `logs/65` + Painel de Gestão de Quests)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`0a17d05`** (`34dcfaf` + `0a17d05`) + correções de `logs/64` e adendo de XP presentes no disco (cumulativo sobre `11a` Hub + `11b` fixes `logs/62` + `11c` Ciclo Escolar + `11d` hotfix boot `viccs-classes` + `11e` `logs/64` + Cerimônia do Chapéu Seletor).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11f/server_1.20.1.0.0.11f.zip` | `938` | `131.542.700` | `b242ad0a5c53b55ce0ee33d05bbfb40e226d4a068e3b0e6679d2270a9739030e` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11f/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- `added_vs_11e` (`5`):
  - `server/resources/viccs-quests/server/quest-editor-service.js`
  - `server/resources/viccs-quests/ui/assets/hl/UI_T_Category_Quests.png`
  - `server/resources/viccs-quests/ui/editor/app.js`
  - `server/resources/viccs-quests/ui/editor/index.html`
  - `server/resources/viccs-quests/ui/editor/styles.css`
- `removed_vs_11e = []`
- Suíte pré-pacote: **`425/425` verde (`0` falhas)** no working tree (`420/420` isolado em `34dcfaf`, `422/422` isolado em `0a17d05`).

---

## 2. Delta sobre `1.20.1.0.0.11e`

### A. `34dcfaf` — Fixes `logs/65` em `viccs-admin`
- Capability `'admin.school.manage'` adicionada a `ALL_CAPABILITIES` em `viccs-admin/server/service.js` (`super_admin`, `admin` e `bootstrap` autorizados; `mod` e jogador comum recusados).
- Aba **Blips do Mapa**: CSS solto pós `.spells-modal-footer` removido, `.blips-grid`, `.blips-form-fields .tp-field` e `.blips-save-row` com contenção (`min-width: 0`, `width: 100%`, alvos `>= 44px`), `.blip-row` empilhado e abas do F4 em 1 linha.

### B. `0a17d05` — Painel de Gestão de Quests da Equipe em `viccs-quests` + F4
- **`viccs-quests:2`:** tabelas `viccs_quests` e `viccs_character_quest_steps` (`v1` intacta), seed idempotente de `onboarding_diagon` (Beco Diagonal) sem sobrescrever edições nem progresso legado em `viccs_character_quests`.
- Capability `'admin.quests.manage'` registrada em `ALL_CAPABILITIES` (`admin`, `super_admin` e `bootstrap`), botão **Gestão de Quests** no F4 e comando `/questsadmin`.
- View separada `viccs-quests/ui/editor/` em 3 colunas (lista, editor completo e **Preview do Jogador** antes da conclusão), asset HL raw `UI_T_Category_Quests.png`, polish de layout (`152px` no seletor de tipo de recompensa e `white-space: nowrap` nos valores da preview).
- Arquivamento suave (`status = 'archived'`) quando há progresso de jogadores; exclusão definitiva com confirmação quando não há progresso. Todas as mutações auditadas em `viccs_audit`.
- XP via `viccs-core.xp.grant` (`source: quest_completed`), idempotente por personagem/quest/etapa, respeitando caps de `server/data/viccs-xp.json` (`defaultQuestXp: 80`, `maxStepXp: 200`, `maxQuestXp: 500`).

> **Atenção — config secreta excluída do zip:** `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` não vão no pacote. Mantenha os arquivos reais já presentes em `server/data/` na VPS. Se `viccs-characters.json` na VPS sobrescrever `houseRobes`, confirme `"neckItemId": "Neck_001_Basic"` e `"unaffiliatedNeckItemId": ""`.

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11e/`.
2. Extraia `server_1.20.1.0.0.11f.zip` na pasta pai de `server/` (nenhum segredo será sobrescrito).
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log:
   - **`43/43` resources iniciados** (`0` falhas)
   - Migration **`viccs-quests:2`** aplicada sem erro (e `viccs-classes:2`, `viccs-sorting:3` mantidas se vindo de versão anterior)
   - Seção **Cargos Escolares & Profissões** visível e liberada para `super_admin`/`admin` no F4 (sem erro de permissão)
   - Aba **Blips do Mapa** contida sem vazamento nem campos cortados
   - Botão **Gestão de Quests** no F4 e `/questsadmin` abrindo o editor completo com `onboarding_diagon` carregada.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11e/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

