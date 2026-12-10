# VICCS Accio RP — Servidor Base ArcaneMP (`server/`)

Estrutura base preparada de acordo com a documentação oficial do **ArcaneMP** (`https://arcane.mp/hosting` e `https://docs.arcane.mp/guides/hosting-a-server/run-a-server/`).

## O que já está instalado e testado aqui

- **Runtime Windows do ArcaneMP `1.64.1` (`FW 44.2.0`)** (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) instalado em `server/`, e launcher base do jogador em `../client/ArcaneMPLauncher.exe` (além do **Accio RP Launcher `v0.0.4.a`** em `../launcher/`).
- `server.json` (e modelo `server.example.json`) configurado na porta `27016` (UDP + TCP — evitando conflito local com o `AppleMobileDeviceProcess` que ocupa `127.0.0.1:27015` no Windows), `maxplayers: 32`, `server-token: ""` (não listado na masterlist pública, acessível via Direct Connect em `127.0.0.1:27016`), `"mods": ["1520949"]` (**Diagon Alley London & Knockturn Alley**) e `mod.autoRespawn: true`.
- **HMP Foundations v0.12.0 + Resources Autorais VICCS** instalados em `resources/` (`41` resources JS: `30` módulos oficiais `hmp-*` localizados em PT-BR com rework visual CEF + toasts `overflow-wrap`, retorno exato à última posição em `hmp-spawn`, método `equipped()` + limpeza `"look"` / `unequip('Back')` + roda HSV `#RRGGBB` em `hmp-characters` e `data/hmp-loot.json` compatível com `1.64.1` + `11` módulos `viccs-core`, `viccs-ui`, `viccs-economy`, `viccs-needs`, `viccs-spells`, `viccs-characters`, `viccs-sorting`, `viccs-quests`, `viccs-admin`, `viccs-zones` e `viccs-builder`, incluindo jornada inicial em Londres/Beco Diagonal até Hogsmeade, necessidade/mana com dreno contínuo + pausa de regen, política econômica, grimório de 5 slots com config dinâmica `data/viccs-spells-balance.json` + normalização de paths Unreal + cooldown em toggles + falas `nonverbal`, HUD diegético com animações arcanas 60fps sem loop de cooldown + **minimapa ilustrado estilo Hogwarts Legacy (`minimapStyle: "illustrated"`)** + ocultamento total no Mapa (`M`) + Editor Visual + **Voice Chat por proximidade (`F3`/`V`/`F8`)** + **sistema de Sentar/Deitar direcional em móveis default HL via Olho Mágico (`Alt` + `F`, `data/viccs-seating.json`)**, ritual **"Sair e Fechar o Jogo"**, aba de **56 teleportes especiais** + cargos/feitiços em `F4`, **PolyZone Studio (`/poly`)**, **Build Mode 3D (`/builder` + PIN no `F4`)**, sincronização bidirecional de exclusão de personagens e toggle `F10` de Menu Nativo restrito à Staff/`F4`). Veja a referência completa em [../.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md](../.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md).
- Configurações em `data/hmp-*.json` + `data/viccs-*.json` (`57` arquivos) e credenciais gravadas em `data/hmp-mysql.json` apontando para o banco `hogwartsmp` no MySQL/MariaDB do XAMPP (`127.0.0.1:3306`, usuário dedicado `hogwartsmp`, validado com `54` tabelas e `34` migrations em runtime: `17` HMP Foundations + `17` VICCS).
- Dump SQL completo da Fase 2 em `.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql` e incrementais em `.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` e `.agent/banco-de-dados/viccs_accio_builder_20261207.sql`.
- Pastas `logs/` e `start-server.ps1` com checagem automática de executável e banco antes de iniciar.

---

## Como iniciar, logar e jogar localmente

1. Certifique-se de que o **MySQL** no **XAMPP Control Panel** está rodando (`Running` na porta `3306`) — ou deixe o próprio painel iniciar para você.
2. Dê um duplo clique em **`Accio_Server_Manager.bat`** na pasta `server\` (não execute como Administrador):
   - Use **`[1]` Iniciar Servidor (Modo Padrão)** para boot normal, ou
   - Use **`[2]` Iniciar Servidor com SUPER ADMIN** para gerar/ativar a chave do comando `/admin` e gerenciar contas, backups e `server.json` pelo painel.
3. Aguarde aparecer `HogwartsMP Server successfully started` no terminal.
4. Execute `c:\Games\VICCS_Accio_HL_Server\client\ArcaneMPLauncher.exe` (ou escolha a opção **`[4]`** no painel), abra **Play → Direct Connect** e conecte em **`127.0.0.1:27016`**.

---

## Observação sobre o banco para produção

O XAMPP local roda **MariaDB 10.4.32**. No teste inicial local, todas as 17 migrations e os 30 resources do **HMP Foundations v0.12.0** subiram sem erros; porém, antes de abrir o servidor publicamente para outros jogadores em produção, a matriz oficial de compatibilidade do Foundations recomenda **MySQL 8.x** ou **MariaDB 10.6+**.

---

## Quando for abrir para outros jogadores

1. Libere a porta **`27015` UDP e TCP** no Firewall do Windows e no Port Forwarding do roteador (UDP para tráfego de jogo e TCP para download de resources/API HTTP). Nunca exponha a porta `3306` do banco.
2. Cadastre o servidor no painel da MafiaHub (<https://mafiahub.dev/dashboard/servers>) e preencha `"server-token"` no `server.json` (arquivo ignorado no `.gitignore`).
3. Opcionalmente preencha `"package-secret"` no `server.json` para proteger a chave dos pacotes de assets enviados aos clientes.
