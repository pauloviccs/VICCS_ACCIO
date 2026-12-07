# Deploy Cumulativo — Versão `1.64.1.0.0.6e`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6e` para **ArcaneMP `1.64.1`**) e entrega:
1. **Sincronia Real Supabase `user_roles` ↔ `hmp-core` (`viccs-core`):** correção do bug em que membros nomeados no site (`mod`, `admin`, `super_admin`) não recebiam acesso automático ao painel `F4`, menu `F10` nem comandos administrativos dentro do jogo.
2. **Gestão de Cargos em Tempo Real no Painel `F4` (`viccs-admin`):** alteração de cargo (`Usuário`, `Estudante`, `Moderador`, `Administrador`, `Super Admin`) de outros jogadores online na aba `Jogadores` com atualização instantânea in-game (`F4` / `F10`) e espelho na tabela `user_roles` do Supabase.
3. **Voice Chat por Proximidade Integrado à HUD (`viccs-ui`):** integração completa à API `Voice` do ArcaneMP (`Sussurro 6m` / `Normal 25m` / `Grito 60m`), atalho `F3` para alternar proximidade (`V` push-to-talk, `F8` silenciar microfone), medalhão animado na HUD sincronizado ao `Voice.getInputLevel()`, indicador em `Nametags`, mute automático ao cair (`playerDied`/`playerDownedEnd`) e proteção de foco CEF.

## Principais Arquivos Alterados/Novos (`1.64.1.0.0.6e`)

- **Supabase Role Bridge & Core:**
  - `server/resources/viccs-core/server/roleBridge.js` (novo)
  - `server/resources/viccs-core/server/main.js` + `package.json`
- **Painel Admin F4 (Cargos & Re-sync):**
  - `server/resources/viccs-admin/server/service.js` + `server/main.js` + `client/main.js`
  - `server/resources/viccs-admin/ui/panel/app.js` + `ui/panel/styles.css`
- **Voice Chat & HUD Animada:**
  - `server/resources/viccs-ui/server/voice.js` (novo) + `server/main.js` + `config/default.json`
  - `server/resources/viccs-ui/client/main.js`
  - `server/resources/viccs-ui/ui/assets/hud/action-voice.svg` (novo)
  - `server/resources/viccs-ui/ui/hud/index.html` + `styles.css` + `app.js`
  - `server/data/viccs-ui.json`, `server/data/viccs-ui.example.json`, `server/data/viccs-spells-balance.json`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `10/10` arquivos `.js` modificados/criados validados sem erros
- **Validação JSON (`JSON.parse`):** `102/102` arquivos válidos (`0` erros)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`148/148` aprovados** (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `362` arquivos em `server/` (`0` divergências de conteúdo em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.958.697` bytes · `362` entradas POSIX (`/`, CRC válido) · SHA-256 `3ce7a3f9a3c2d73f12e23d6cda5aec250f5836971a1c679f9ecfa1b7a3458dbc`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6e` sobre a raiz do servidor na VPS, sobrescrevendo os arquivos (preservando `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Confirme que `server/data/viccs-core.json` na VPS possui `identity.supabaseUrl` e `identity.supabaseServiceKey` válidos para que `roleBridge` leia e grave `public.user_roles`.
4. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Entre com uma conta configurada como `super_admin` no site (ex.: `Coelho` / Discord `293271963693088768`): `F4` e `F10` devem estar liberados imediatamente;
   - No `F4 > Jogadores`, selecione outro jogador conectado, altere o cargo e clique em **Aplicar Cargo**: o alvo recebe o novo acesso na hora;
   - Pressione `V` para falar (o medalhão da HUD pulsa conforme o nível do microfone) e `F3` para alternar entre `Sussurro (6m)`, `Normal (25m)` e `Grito (60m)` (e `F8` para silenciar/reativar o microfone).

