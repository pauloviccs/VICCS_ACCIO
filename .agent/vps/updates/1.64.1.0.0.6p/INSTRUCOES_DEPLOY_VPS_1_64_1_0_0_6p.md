# Deploy Cumulativo — Versão `1.64.1.0.0.6p`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6o` para **ArcaneMP `1.64.1`**) e adiciona o sistema de **Autenticação por Senha (4 Dígitos) & Pedidos de Acesso** ao **Build Mode (`viccs-builder`)** dentro do Painel **`F4`** (`viccs-admin`):

1. **Modal de Acesso com Senha de 4 Dígitos no Painel `F4` (`viccs-admin`):**
   - O botão **`Build Mode`** agora fica visível na aba **Poderes** para **toda a equipe com acesso ao F4** (`mod`, `moderator`, `admin`, `super_admin` e bootstrap);
   - Ao clicar, abre o **Modal de Autenticação Mágica** (`#builder-gate-modal`, mesma identidade visual ArcaneMP/ACCIO com animação suave `--ease-sheet`) solicitando uma senha numérica de **4 dígitos**;
   - **Chave configurável de senhas (`builderAccess.passcodes`):** configurada em [`viccs-admin/config/default.json`](../../../../server/resources/viccs-admin/config/default.json) e [`viccs-admin.example.json`](../../../../server/data/viccs-admin.example.json) com **3 variações iniciais** (`"8827"`, `"4913"`, `"7364"`), proteção anti-força bruta (`rateLimit`) e auditoria em `viccs_audit`.

2. **Solicitação de Acesso & Cadastro de Senha Pessoal + Lista Exclusiva Super Admin:**
   - Na mesma tela do modal, qualquer membro da equipe sem a senha mestra encontra instruções claras e formulário para **solicitar acesso ao Build Mode e cadastrar uma senha pessoal de 4 dígitos** (+ motivo opcional);
   - Apenas jogadores com cargo **`super_admin`** (ou bootstrap) visualizam no Painel `F4` o card **`Requerimentos de Acesso · Build Mode`** listando todos os pedidos com **Nome da Conta**, **Account ID & Player ID**, **Nome e ID do Personagem**, **Cargo**, **Casa**, **Motivo** e a **Senha de 4 dígitos solicitada**, com botões **Aprovar Senha** e **Recusar/Revogar** persistidos em `viccs_builder_access_requests` ([`builder-gate.js`](../../../../server/resources/viccs-admin/server/builder-gate.js));
   - Ao validar qualquer senha configurada ou senha pessoal aprovada, `viccs-admin` autoriza a sessão no servidor em `viccs-builder` (`grantAuthorizedSession`) e abre o Studio.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `viccs-builder` e `viccs-admin` válidos sem erros
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`176/176` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `593` arquivos (`MISMATCHES=0` vs. `server/` local; testes `*.test.js`, `*.bak`, `.log`, `server.json`, `viccs-admin-builder-requests.json` e credenciais excluídos)
- **`server.zip`:** `15.551.594` bytes · `593` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `A01EFED7E2616139629044083B3CDAD8844ED4E556038A1DB2553B8317B93F70`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6p` sobre a pasta raiz na VPS, preservando `server/server.json` e credenciais (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`).
3. Opcional: as tabelas `viccs_world_props`, `viccs_world_npcs`, `viccs_npc_dialogues`, `viccs_dialogue_claims` e `viccs_builder_access_requests` são criadas automaticamente no boot (`MySQL.migrate`), ou podem ser aplicadas antes via [`viccs_accio_builder_20261207.sql`](../../../../server/.agent/banco-de-dados/viccs_accio_builder_20261207.sql).
4. Atualize a versão exibida na listagem `ACCIO RP` no painel da **MafiaHub** para `Versão: 1.64.1.0.0.6p` e inicie o servidor.

