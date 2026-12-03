# Active Task — VICCS Accio RP

## Estado Atual

- Nenhuma tarefa de código em aberto (**Ciclo cumulativo `1.62.1.0.0.5l` → `1.62.1.0.0.5m` concluído, empacotado, sincronizado em documentação/memória e pronto no Git**).
- **Baseline Verificada (`2026-12-03`):**
  - **Servidor (`node --test`):** `120/120` testes aprovados (`0` falhas, `0` pulados) cobrindo os **`9` resources `viccs-*`** (`viccs-admin`, `viccs-characters`, `viccs-core`, `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-sorting`, `viccs-spells`, `viccs-ui`), `31` migrations MariaDB (`48` tabelas no `hogwartsmp`, incluindo `viccs_character_wands` v7) e configurações em `server/data/`.
  - **Pacote VPS Mais Recente (`.agent/vps/updates/1.62.1.0.0.5m/`):** `server.zip` local (`348` arquivos, `12.859.527` bytes, SHA-256 `a5fbc64509201e78d1f5b8301491d796782d74270248b9e24faa5d7085cb41ad`, `0` divergências contra `server/`) + [`INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5m.md`](.agent/vps/updates/1.62.1.0.0.5m/INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5m.md).
  - **Regra de Release:** `.agent/global-rules/rules.md` (Regra 11) registra empacotamento cumulativo alfabético em `.agent/vps/updates/<versao>` a cada nova compilação.

## Próxima Ação

1. Extrair `.agent/vps/updates/1.62.1.0.0.5m/server.zip` sobre a raiz do servidor na VPS (`ArcaneMPServer.exe` parado) e validar em jogo via **F4 > Poderes > Testar Varinha** (minigame numerado `01..N`, alternância **Corpo Inteiro / Foco na Varinha / Erguer Varinha** e cutscene em 2 estágios) + compra inicial no Olivaras pela Quest 2.
