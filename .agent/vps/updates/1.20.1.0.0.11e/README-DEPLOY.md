# Pacote Cumulativo VPS — `1.20.1.0.0.11e` (`ArcaneMP v1.20.1` · `FW 46.0.0` · `logs/64` + XP + Cerimônia do Chapéu Seletor)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` em **`b858fbb`** + correções de `logs/64` e adendo de XP presentes no disco (cumulativo sobre `11a` Hub + `11b` fixes `logs/62` + `11c` Ciclo Escolar + `11d` hotfix boot `viccs-classes`).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11e/server_1.20.1.0.0.11e.zip` | `933` | `131.520.361` | `09a56d2f3d2b10d152e6c7761d1486637f4dafbd32f7ac0594b5321cd2de9c28` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11e/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`
- `resource_count = 43` (`30` `hmp-*` + `13` `viccs-*`)
- Suíte pré-pacote: **`421/421` verde (`0` falhas)**

---

## 2. Delta sobre `1.20.1.0.0.11d`

### A. Fixes `logs/64` + Adendo de XP (presentes no disco)
- Brasão neutro (`seals/hogwarts-crest.png`) para personagens `unaffiliated`/sem casa em `viccs-ui`, `classes-tab.js`, `hud`, `inventory`, `worldmap`, `avatar-hole.js` e `viccs-characters`.
- Painel Admin F4 (`viccs-admin`): nova seção **Cargos Escolares & Profissões** (`admin.school.manage`), com auditoria completa (`before`/`after`), sem tocar `user_roles` do Supabase.
- **`viccs-classes:2`:** tabela `viccs_character_professions` + catálogo `server/data/viccs-professions.json` (12 profissões) + export `professions` + push ao vivo no Hub (`teacherChanged`/`professionChanged`).
- Recompensa de XP (`source: quest_completed`, padrão `80`, caps `maxStepXp: 200` / `maxQuestXp: 500`) em `viccs-core`, `viccs-builder` (`Diálogos & Recompensas`) e `viccs-quests` (Q1–Q3), com preview antes da conclusão e referência idempotente.

### B. Cerimônia do Chapéu Seletor (`b858fbb`)
- **`viccs-sorting:3`:** coluna `answers_summary_json` em `viccs_sorting_sessions` + tabelas `viccs_sorting_ceremonies` e `viccs_sorting_ceremony_queue`.
- Fila coletiva conduzida pelo corpo docente (`server/ceremony-queue.js`), desempate determinístico (`tieBreakOrder: ["G","R","H","S"]` + prioridade para `preferredHouse`), escolha final **Resultado do Minigame** vs **Resultado do Website**, XP `milestone_completed` (`100`) idempotente, auditoria completa e envio aos 4 Salões Comunais (`Overland`).
- Aba **Cerimônia** no Painel do Professor (`viccs-classes`, sem dependência circular) + PNGs raw `UI_T_SortingHatImage.png` e `UI_T_LORE_Grandstaircase_SortingHat.png`.
- Cachecol automático `Neck_001_Basic` em `viccs-characters` `houseRobes`.
- Push imediato no Hub/Livro do Aluno em `viccs:sorting:completed`.

> **Atenção — config secreta excluída do zip:** `server/data/viccs-characters.json` não vai no pacote por conter `serviceRoleKey`. Na VPS, se esse arquivo sobrescrever `houseRobes`, adicione `"neckItemId": "Neck_001_Basic"` e `"unaffiliatedNeckItemId": ""` dentro de `houseRobes` (o `config/default.json` já traz ambos como padrão).

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11d/`.
2. Extraia `server_1.20.1.0.0.11e.zip` na pasta pai de `server/` (nenhum segredo será sobrescrito).
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log:
   - **`43/43` resources iniciados** (`0` falhas)
   - Migrations **`viccs-classes:2`** e **`viccs-sorting:3`** aplicadas sem erro
   - Brasão neutro de Hogwarts exibido para personagens sem casa
   - Aba **Cerimônia** visível no Painel do Professor e seção **Cargos Escolares & Profissões** visível no F4.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11d/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

