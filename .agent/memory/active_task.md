# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `PRONTO PARA DEPLOY (NÃO PUBLICADO) — Pacote 1.20.0.0.0.10g + Binários/Manifesto ArcaneMP 1.20.1 em origin/main (sync 2026-12-28)` — VPS/CDN ainda em **`1.20.0.0.0.10a`** (ArcaneMP `1.20.0` FW `46.0.0` + Launcher `v0.0.9.a` live). Entregas `10e`, `10f`, `10g` e `manifest.json` `1.20.1` **já commitadas e enviadas em `origin/main` (`97311ac`)**, com **`396/396` testes do servidor (`34` suítes)**, **`10/10` Notícias/Editor** e **`sync-news-content --check` OK** verificados em `2026-12-28`.

## Artefatos Live vs. Prontos

- **Live na VPS (`1.20.0.0.0.10a`):** `.agent/vps/updates/1.20.0.0.0.10a/server_1.20.0.0.0.10a.zip` — no disco local contém o bundle completo com `client/arcanemp-client-1.20.0.zip` (`740` arq. / `445.372.551` B / SHA-256 `f3056aa3603417207d7f6c8b67385a2aec49eef826e760fb363b72f7d3bb63e7`).
- **Pacotes Prontos (NÃO publicados):**
  - **`1.20.0.0.0.10g` (mais recente):** `738` arq. / `115.045.130` B / SHA-256 `d8c4ead8ceb077c1add51214a987c97e57e6201487cd77a29c0ba5da677e4166` *(gerado antes da troca dos binários locais para `1.20.1`)*.
  - `1.20.0.0.0.10f` (**rollback preservado**): `738` arq. / `115.043.326` B / SHA-256 `9dbb3e39230a88dbc48a1ca7836de901ba5cf501a8b8a88b7cf9345eba9cecb1`.
  - `1.20.0.0.0.10e`: `733` arq. / `115.024.500` B / SHA-256 `d2cda585d7a821705c2db0a28a0433fddd87d9c9a3c834dae3d9b51dc3f215be`.
- **Cliente `1.20.1` Local (NÃO publicado):** `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` (`258` entradas / `321.710.906` B / SHA-256 `4dc1d8280c7ad1cf43a219a7e9e9dfdb113e4d9bce592c65280d9f0cc68492df`) e `launcher/manifest.json` (`7.428` B / SHA-256 `4c240e152aacfcc4267a4c1c88e4c0039893a5ca973de16454b9acd6517e24a0`).
- **Cliente `1.20.0` (LIVE / rollback):** `http://45.146.81.41:27080/client/arcanemp-client-1.20.0.zip` (`321.703.136` B / SHA-256 `ad5faae24feddfe113bc9af780cfa17fe09cc31bb7ae4d17547fece43e60283a`).
- **Binários `1.20.1` Locais:** `ArcaneMPClient.dll` (`49.123.184` B / `ed4469a1…`), `ArcaneMPLauncher.exe` (`6.678.384` B / `6fc7f3d1…`), `ArcaneMPServer.exe` (`22.401.904` B / `ca87f9f3…`).
- **Launcher Assinado (`0.0.9.a`, sem rebuild):** `latest.json` restaurado em `0.0.9` / `installerSha256: c25914d0740bc0c16405de788d61ad3dfb00bb6ca600843fda68e15bb348ef25`.

## Commits Recentes Enviados (`origin/main` = `97311ac`)

- `97311ac` — `chore(launcher,docs): manifest ArcaneMP 1.20.1, notas 10e/10f/10g e sync overview`
- `18466bb` — `feat(viccs-ui): menu radial no TAB, fix grade inventario e SFX discreto`
- `b0015cd` — `feat(viccs-voice,viccs-ui): conjuracao e calibracao por feitico aprendido (18)`
- `efa9c30` — `docs: sync project overview e notas de deploy 10b/10c/10d`
- `0945009` — `test(viccs-voice,viccs-ui): regressoes de mana real, lista equipavel e 10 cliques de calibracao`
- `312e6de` — `fix(viccs-voice,viccs-ui): estabilizar botao Calibrar contra re-render e instrumentar [cal-flow]`
- `e0749db` — `fix(viccs-voice): debitar mana real via viccs-spells e sanear lista calibravel (18 equipaveis)`
- `ffff1c2` — `feat(viccs-voice,viccs-ui): rework visual da aba Voz e painel /voice com icones e dicas foneticas`
- `e6a3adc` — `fix(viccs-voice,viccs-ui): PTT unico configuravel, alinhamento nativo e log [cast]`
- `8516e51` / `209a2ed` / `d05d796` — Frentes C / B+QA / A

## Próximos Passos

1. Aguardar autorização do Paulo para possível regeneração do `10g` incluindo `ArcaneMPServer.exe` `1.20.1`, upload de `arcanemp-client-1.20.1.zip` + `manifest.json` na CDN `:27080` e deploy na VPS (preservando os 6 arquivos locais de segredos e `10f`/`10a` + `arcanemp-client-1.20.0.zip`).
2. Rodar reteste dirigido em jogo (`1.20.1`): inventário `1×1`..`4×1` em `1360×768`/`1024×768`, `TAB` radial + `WASD` (`Web.focusView`), SFX único discreto por categoria (`450 ms`), voz aprendida fora dos slots (`not_learned`, mana real, `10` cliques em `Calibrar`) e handshake `1.20.0 ↔ 1.20.1`.
3. Reconciliar subtree `website/` (`accio_rp_website.git` em `2063075` vs split local `d5de54c`) na próxima mudança web e avaliar limpeza de `client/build-manifest.json` (`1.16.1`).
