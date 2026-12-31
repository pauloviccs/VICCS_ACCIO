# Pacote Cumulativo VPS — `1.20.1.0.0.11c` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Ciclo Escolar `7f337da`)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` local em **`7f337da`** (cumulativo sobre `11a` Hub `140e799` + `11b` fixes `logs/62` `e5ecc53` + **`7f337da` Ciclo Escolar Completo & XP**).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11c/server_1.20.1.0.0.11c.zip` | `928` | `125.352.216` | `e6fa3bb228019e896e319754b6c195cc2247d5a056122bfe64c5a5258ccf029d` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` *(inalterado)* | `258` | `321.710.906` | `4dc1d8280c7ad1cf43a219a7e9e9dfdb113e4d9bce592c65280d9f0cc68492df` | CDN `:27080/client/arcanemp-client-1.20.1.zip` |
| `.agent/vps/updates/1.20.1.0.0.11c/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `BAD_CRC = None`, `BAD_SLASH = 0`, `LEAKED_SECRETS = []`, `TEST_LEAKS = []`
- `ADDED_VS_11B = 24`, `REMOVED_VS_11B = 0` (`viccs-classes` completo + `7` PNGs HL raw + `xpService.js` + `classes-tab.js` + `viccs-xp.json` + `viccs-xp.example.json`)
- `DATA_FILES = 59`, `RESOURCE_COUNT = 43` (`30` `hmp-*` + `13` `viccs-*`, incluindo **`viccs-classes` `priority: 52`**)
- `CLS_ICONS = 7`, `XP_JSON = True`, `XP_SVC = True`, `CORE_MIGRATION_V2 = True`, `CLASSES_TAB = True`, `HUB_HIDDEN_SUPPORT = True`
- `DATA_JSON_VALID = 63/63` (`0` inválidos) · Suíte pré-commit (`7f337da`): **`413/413` verde (`0` falhas)**

---

## 2. Migrations Incrementais (Aplicadas no Boot · Supabase Intacto)

- **`viccs-core:2`:** `viccs_character_xp`, `viccs_xp_ledger` (`UNIQUE uq_viccs_xp_reference`).
- **`viccs-classes:1`:** `viccs_class_teachers`, `viccs_class_subjects`, `viccs_class_lessons`, `viccs_class_offerings`, `viccs_class_enrollments`, `viccs_class_completions`, `viccs_class_makeups`, `viccs_class_learning_sessions`, `viccs_house_point_entries`.

*(Lembrete: cadastre professores em `viccs_class_teachers` para liberar o card **Painel do Professor** no hub — alunos nunca veem o destino.)*

---

## 3. Segredos Preservados (NÃO incluídos no zip)

- `server/server.json` *(incluído apenas `server/server.json.template`)*
- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- `server/data/hl-world-atlas.json`

---

## 4. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup da pasta `server/` atual para `server_backup_1.20.1.0.0.11b/`.
2. Extraia `server_1.20.1.0.0.11c.zip` sobrescrevendo a pasta pai de `server/` (nenhum segredo será tocado; `server/data/viccs-xp.json` **está** incluso).
3. Apague `server/.packages/` para regenerar `.fwpak` limpos (incl. `viccs-classes`, `classes-tab.js` e `7` PNGs raw novos).
4. Suba com `Start_Server_VPS_Turbo.bat` e confirme no log:
   - `43` resources ativos em `ArcaneMP 1.20.1` / `FW 46.0.0`
   - Migrations **`viccs-core:2`** e **`viccs-classes:1`** aplicadas sem erro
   - `viccs-classes` inicializado com `6` matérias e `18` lições.
5. *(Apenas se ainda estiver em `1.20.0`)*: suba `arcanemp-client-1.20.1.zip` e `manifest.json` para a CDN `:27080` e só depois atualize `public.accio_settings.launcher_manifest` no Supabase.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11b/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 5. Checklist de Reteste Dirigido (`1.20.1.0.0.11c`)

- [ ] Aluno (`ESC`) **não** vê **Painel do Professor** no hub.
- [ ] Cadastrar professor em `viccs_class_teachers` → card aparece no hub e abre as 3 abas (`Minhas Turmas`, `Calendário`, `Ensinar Feitiço`).
- [ ] Criar aula (`Reparo`), inscrever aluno, marcar presença e lançar `+10` pontos com motivo → refletido em `Meu Registro` e `Minha Casa`.
- [ ] Iniciar minigame `Reparo` (`3` tentativas): 1 falha não concede feitiço/XP; sucesso concede `Reparo` (`source='lesson'`, usável fora dos 4 slots e por voz) + **`+90 XP`** (`50` feitiço + `40` lição) refletidos ao vivo no hub.
- [ ] Repetir minigame mostra selo `Prática`, sem XP extra nem duplicata; `Caderno de Reposições` exibe `6` páginas.
- [ ] Não-regressão: `11b` (Grimório no Livro, modal `K` sem corte, `TAB 4..8` inclusive `1×1`, Compartimento Seguro `4/4`, Equipamento 3D sem hash cru).

