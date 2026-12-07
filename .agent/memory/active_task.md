# Active Task — VICCS Accio RP

## Estado Atual

- Nenhuma tarefa de código em aberto (**Ciclo cumulativo `1.64.1.0.0.6i` → `1.64.1.0.0.6n` (`viccs-zones` PolyZone Studio + Noclip 3D + Nodes In-Game + Dropdowns Customizados CEF + Ground Trace Real) concluído, testado e sincronizado**).
- **Baseline Verificada (`2026-12-07`):**
  - **Servidor (`node --test`):** **`168/168` testes aprovados** (`0` falhas, `0` cancelados, `0` pulados) cobrindo os **`10` resources `viccs-*`**, **`49` tabelas no MariaDB (`hogwartsmp`)** incluindo `viccs_zones`, e **`53` arquivos de config/dados** em `server/data/`.
  - **Pacote VPS Mais Recente (`.agent/vps/updates/1.64.1.0.0.6n/`):** `server.zip` local (`561` arquivos, `15.429.878` bytes, POSIX `/`, `CRC_BAD: None`, SHA-256 `95550802D00C6E53651BAD25BAFD6FDF2424541B1BB6562DD740D137B086E655`, `MISMATCHES=0` contra `server/`, `0` segredos vazados) + [`INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md`](.agent/vps/updates/1.64.1.0.0.6n/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md).
  - **Tutorial & Referência:** [`.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md) + `server/resources/viccs-zones/README.md`.

## Próxima Ação

1. Extrair `.agent/vps/updates/1.64.1.0.0.6n/server.zip` na VPS (`ArcaneMPServer.exe` `1.64.1` parado, preservando `server.json` e credenciais em `server/data/`) e validar in-game: `/poly`, `F4 → Polyzone`, Voo Noclip 3D, Nodes procedurais ancorados no terreno real, banner centralizado e dropdowns escuros.
2. Seguir para os próximos módulos de gameplay da Fase 3/4 (`viccs-classes` e `viccs-combat`).
