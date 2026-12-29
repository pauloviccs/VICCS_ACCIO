# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `SYNC 2026-12-29 — main em e3adf04 + pacote cumulativo 1.20.1.0.0.11i pronto localmente (deploy remoto VPS pendente por ausência de SSH/RDP)`

## Artefatos & Commits Principais (`main` = `e3adf04`)

- **Pacote VPS Mais Recente (`1.20.1.0.0.11i`):** [server_1.20.1.0.0.11i.zip](../vps/updates/1.20.1.0.0.11i/server_1.20.1.0.0.11i.zip) (`944` arquivos / `131.576.315` B / SHA-256 `fa1f7a3fb86d64a16160278e9a797b9ca3c15b011f5085336de05b81f92a0b44`), rollback `1.20.1.0.0.11h` (`4d546bb2…`).
- **Cliente `1.20.1`:** `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` (`258` entradas / `321.710.906` B / SHA-256 `4dc1d828…`) e `launcher/manifest.json` (`1.20.1` / `FW 46.0.0`).
- **Launcher Assinado (`0.0.9.a`):** `latest.json` preservado em `0.0.9`.

## Commits Desta Leva (sobre `97311ac`)

- `e3adf04` — `fix(viccs-ui): âncora central fixa da crosshair fora do hud-root`
- `7330e55` — `fix: crosshair visível ao mirar e aulas do programa no Painel do Professor`
- `3a0f7db` — `feat(viccs-ui): crosshair personalizável com presets`
- `490e15f` — `fix(viccs-classes): abrir Painel do Professor pelo destino do hub`
- `0a17d05` — `feat(viccs-quests): painel de gestão de quests da equipe`
- `34dcfaf` — `fix(viccs-admin): capability de cargos escolares e contenção da aba Blips do Mapa`
- `b858fbb` — `feat(viccs-sorting): cerimônia do Chapéu Seletor em fila conduzida pelo corpo docente`
- `0a8027c` — `fix(viccs-classes): usar Imports.get e APIs reais do host no boot`
- `7f337da` — `feat(viccs-classes): painel do professor e do aluno, minigame de aprendizado e XP`
- `e5ecc53` — `fix(viccs-ui): grimório no Livro, overflow do modal K, badges do radial, compartimento seguro e imagens do equipamento`
- `140e799` — `feat(viccs-ui): hub do menu de pausa sobre o Livro do Jogador`
- `13d19ec` — `docs: sync project overview 2026-12-28 + regra permanente de assets HL originais`

## Working Tree Fora dos Commits

- Lote `logs/64` + adendo de XP (modificações em `viccs-admin`, `viccs-builder`, `viccs-characters`, `viccs-classes` v2/`professions`, `viccs-core/server/xpService.js`, `viccs-quests`, `viccs-ui`, `server/data/viccs-xp.example.json`, `viccs-professions.example.json`, `viccs-classes/test/logs64-fixes.test.js`).
- `M .agent/vps/updates/1.19.3.0.0.9{b,c,d,e}/README-DEPLOY.md` e untracked em `.agent/` (`artifacts/`, `assets/`, `vps/updates/1.20.1.0.0.11a..11i/`, etc.) + `server/.agent/implementation-plans/plano-implementacao-hub-menu-pausa.md`.

## Verificação (`2026-12-29`)

- **Servidor (`41` arquivos `*.test.js`):** **`431/431` verde** no working tree (`428/428` isolado em `e3adf04`).
- **Notícias / Editor:** **`10/10` verde** (`0` falhas).
- **`scripts/sync-news-content.mjs --check`:** **OK (`7` arquivos)**.

## Próximos Passos

1. Efetuar deploy remoto do pacote **`1.20.1.0.0.11i`** na VPS (`45.146.81.41`) conforme [README-DEPLOY.md](../vps/updates/1.20.1.0.0.11i/README-DEPLOY.md).
2. Executar reteste dirigido em jogo (crosshair fixa no centro só com RMB, `18` aulas do programa editáveis no Painel do Professor, cerimônia em fila, Gestão de Quests e cargos/profissões).
3. Avaliar commit isolado do lote `logs/64` + adendo de XP e reconciliar subtree `website/`.
