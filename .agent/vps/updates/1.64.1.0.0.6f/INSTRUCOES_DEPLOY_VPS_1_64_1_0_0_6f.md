# Deploy Cumulativo — Versão `1.64.1.0.0.6f`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6f` para **ArcaneMP `1.64.1`**) e entrega:
1. **Modal de Gestão de Feitiços no Painel Admin `F4` (`viccs-admin` + `viccs-spells`):** novo modal mágico para a staff escolher qualquer jogador online (inclusive o próprio administrador) e **Ensinar Feitiço** ou **Remover Acesso** em 1 clique por cartão, com filtro por categoria/status, busca rápida, persistência no MySQL (`viccs_character_spells` sem re-conceder feitiços iniciais revogados no relog), sincronização imediata via `hmp-spells` e log de auditoria.
2. **Animação, VFX e SFX de Falha ao Conjurar Sem Mana (`viccs-spells`):** quando a mana acaba e o jogador tenta conjurar um feitiço (pelo slot ou tecla nativa), o cliente e o servidor disparam o mesmo ritual de falha de varinha (`Spells.fizzle()` no ArcaneMP com fallback para `ABL_WandCastFail` + `UI_Menu_Close` + `VFX_P_BasicCast_Fizzle`) usado quando o feitiço está em cooldown.
3. **Contador Mágico Centralizado no Ritual de Log-Off (`viccs-ui`):** correção do bridge CEF (`callEvent('ready')` no lugar de `mp.trigger`, além de fila `pendingLogoutState`) e redesign do overlay de saída (`#logout-card`) centralizado na tela com astrolábio orbital SVG, lettering em Cinzel e barra de progresso sem perder a visibilidade do mundo 3D ao sentar para sair.

## Principais Arquivos Alterados (`1.64.1.0.0.6f`)

- **Gestão e Falha Sem Mana em Feitiços (`viccs-spells`):**
  - `server/resources/viccs-spells/server/database.js`
  - `server/resources/viccs-spells/server/main.js`
  - `server/resources/viccs-spells/client/main.js`
  - `server/resources/viccs-spells/test/service.test.js`
- **Modal F4 de Feitiços (`viccs-admin`):**
  - `server/resources/viccs-admin/server/service.js`
  - `server/resources/viccs-admin/server/main.js`
  - `server/resources/viccs-admin/client/main.js`
  - `server/resources/viccs-admin/ui/panel/index.html` + `app.js` + `styles.css`
  - `server/resources/viccs-admin/test/service.test.js`
- **Ritual de Log-Off Centralizado (`viccs-ui`):**
  - `server/resources/viccs-ui/client/main.js`
  - `server/resources/viccs-ui/ui/logout/index.html` + `styles.css` + `app.js`
  - `server/resources/viccs-ui/test/service.test.js`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `12/12` arquivos `.js` modificados validados sem erros (`SYNTAX_OK`)
- **Validação JSON (`JSON.parse`):** `102/102` arquivos válidos (`0` erros)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`151/151` aprovados** (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `362` arquivos em `server/` (`0` divergências de conteúdo em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.968.542` bytes · `362` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `7027F34FCC31327D56A044C512536E0133CEECF3A0061CABA5C12220B1C65677`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6f` sobre a raiz do servidor na VPS, sobrescrevendo os arquivos (preservando `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Abra o painel `F4` (aba **Poderes** → *Ensinar & Revogar Feitiços*, ou aba **Jogadores** → botão **Magias** em qualquer jogador, inclusive você mesmo), ensine/remova um feitiço com 1 clique e confirme que a barra/grimório atualiza na hora e permanece salva ao relogar;
   - Esgote a mana conjurando (ex.: `Lumos`) e tente lançar um feitiço sem mana suficiente: o personagem deve reproduzir a animação, VFX e SFX de falha mágica da varinha;
   - Abra o menu (`ESC` / `Sistema`) e inicie a saída segura: ao sentar, o contador mágico centralizado deve aparecer no meio da tela com contagem regressiva até o desligamento seguro.

