# Regras Globais — VICCS Accio HL Server

## Regras Absolutas (NUNCA quebre essas)

### 1. Server-Authoritative SEMPRE

O servidor é a **única fonte de verdade**. O client renderiza e envia requests,
mas NUNCA toma decisões de gameplay. Toda ação do jogador é uma SOLICITAÇÃO
que o server VALIDA antes de aplicar.

### 2. Config-Driven Development (Fácil Manuseio & Override Seguro)

Nenhum valor de gameplay é hardcoded no código. Tudo — dano de magias, preços de
items, timers de cooldown, XP por ação — vem de `config/default.json` (com `featureToggles`,
unidades explícitas e limites claros) e aceita override em `server/data/viccs-{nome}.json`
via `Hmp.config.load`/`Hmp.config.merge`. Mudar o comportamento do servidor deve ser possível
editando apenas configs legíveis por humanos, sem mexer em código.

### 3. Namespace & Contratos Universais de Eventos

Todo evento emitido por resources VICCS segue o formato:

```
viccs:{resource}:{ação}
```

Eventos sem namespace são PROIBIDOS em resources VICCS. Payloads de eventos e exports
públicos DEVEM manter compatibilidade (campos aditivos opcionais, nunca quebrar assinaturas
existentes sem versão/fallback) e expor `status()` para diagnóstico universal.

### 4. Zero Acoplamento Direto & Degradação Graciosa

Resources NUNCA importam código de outros resources via require/import.
Comunicação é APENAS via Event Bus (`Events`) ou `Imports.get('<resource>')` / `Exports.register(...)`.
Dependências opcionais devem ser resolvidas com importação segura (`try/catch`), garantindo que
desabilitar um módulo secundário nunca quebre o servidor — apenas desabilite a integração.

### 5. Consistência de Código

Todo arquivo segue `.agent/guidelines/code_style.md` sem exceções.
Indentação, naming, estrutura, comments — tudo padronizado.

### 6. UI Imersiva, Experiência Jogável & Contrato de Controles (`Alt` vs `Esc`)

Todo elemento visual e fluxo de jogador (WebView CEF, HUD, sobreposição ou página web) DEVE seguir `server/.agent/scripting/regras-de-implementacao-experiencia-imersiva-accio.md`, `.agent/guidelines/ui_ux.md` e `.agent/skills/visual-consistency-and-magic-motion.md`:

- **Gamificação & Continuidade:** fluxos de jogador são experiências interativas dentro do jogo (escolhas, fades, cenas, áudio breve sem loop, recuperação segura de falhas), preservando o ArcaneMP e suas APIs reais sem duplicar sistemas.
- **Contrato Estrito de Controles:**
  - **`Alt` — Olho Mágico (Mundo):** ativa mira/retículo discreto no centro da tela para observar/identificar alvos e interações válidas no mundo (`Disponível`/`Indisponível`/`Bloqueado`) e confirmar/cancelar sem abrir menu geral.
  - **`Esc` — Livro do Jogador (Sistemas Pessoais):** porta de entrada única dos sistemas do personagem (ficha, casa/vestes, varinha, aulas, evolução, magias e serviços HMP/VICCS), com estado atual, próxima ação e requisitos. Nunca abrir sobre outro modal ativo; fechar sempre libera `Hmp.input.controls`.
- **Perguntas Obrigatórias (Fases 2–6):** nenhum sistema de jogador é considerado especificado/concluído sem definir o que o jogador vê/faz, resposta e conclusão, cancelamento/recuperação de falha, persistência autoritativa, ponto real de integração HMP/ArcaneMP e preservação do front-end.
- **Identidade Visual & Assets:** continuidade exata com a **Nova IDV ACCIO** do `website/` (fonte de verdade: `website/src/index.css`; base `#0A0808`, bordô profundo `#2B080A`, ouro `#D89B35`/`#F5D276`, cobre `#9E4F1C`, `[data-house-theme]`, molduras `.frame` + `.frame-corner`, botões chanfrados `--bevel`, tipografia `Cinzel` + `Plus Jakarta Sans` + `EB Garamond` em cartas/pergaminho + `JetBrains Mono` em números/IDs). O ArcaneMP é o framework (doc oficial `https://docs.arcane.mp`), não a referência visual — a identidade antiga azul-noite/ouro pálido está aposentada. Fontes locais, animações `--ease-arcane`, contenção de UI obrigatória (modais sem quebra, overlap ou vazamento de texto) e ícones/VFX/SFX oficiais de *Hogwarts Legacy* (`resources/viccs-ui/ui/assets/hl/`, `/Game/VFX/...`, Wwise events).
- **Contrato Estrito do Runtime Cliente (`ArcaneMPClient.dll` `1.20.1` local / `1.20.0` live na VPS · `FW 46.0.0`):**
  - Compatibilidade dura: cliente e servidor exigem match exato de versão (`1.20.0` ou `1.20.1`; cliente antigo não entra em servidor novo e vice-versa).
  - Nunca assumir global `Input` no V8 cliente (inexistente no runtime — sempre checar `typeof Input !== 'undefined'`); usar `Hmp.input.controls.acquire(...)` + `Web.focusView(viewId, true/false)`.
  - `Web.focusView(view, true)` (`1.20.0`/`1.20.1`) mantém captura combinada de teclado e mouse (não existe `setInputMode('GameAndUI')`/`showCursor` no runtime JS).
  - `Game.setCursorPosition(x, y)` (`1.19.3+`) só funciona com cursor visível (control lock ou web view focada); fora disso não faz nada e retorna `false`.
  - Voice chat (`1.19.2+`): padrão **`3 m` (sussurro) / `7 m` (normal) / `15 m` (grito)**; feitiços agora **acertam pilotos em vassoura** (`1.19.3+`).
  - Views visíveis que recebem `Web.focusView(id, true)` (ex.: HUD editor ou modais sem `hideView`) DEVEM chamar explicitamente `Web.focusView(id, false)` ao fechar, caso contrário o CEF mantém teclado e mouse presos.
  - `Camera.activate(view, transition)` e `Camera.restore(transition)` exigem objeto `CameraTransition` (`{ duration, curve }`) ou chamada sem argumentos em `Camera.restore()` — nunca passar número solto; `Camera.orbit` aceita apenas `{ radius, height, speed }`. Cutscenes internas devem validar obstáculo com `World.lineTrace(..., { channel: 'camera', ignoreSelf: true })`.
- **Configs Centralizadas Obrigatórias (`server/data/`):** spawn/teleport (`viccs-locations.json`), vestes iniciais do criador (`viccs-creator-wardrobe.json`), economia (`viccs-economy.json`), notificações/VFX/SFX (`viccs-notifications.json`), todos sincronizados com `.example.json`.

### 7. Logs Obrigatórios

Todo resource loga com prefixo `[viccs-{nome}]`.
Inicialização, erros, e ações críticas são SEMPRE logados.

### 8. Error Handling

Operações assíncronas SEMPRE têm try/catch.
Erros de banco de dados NUNCA são expostos ao client.
Falhas silenciosas são proibidas — sempre log o erro.

### 9. Segurança

- Dados do client NUNCA são confiáveis
- SQL sempre usa prepared statements (?)
- Senhas, tokens, chaves NUNCA no código ou logs
- Rate limiting em eventos client→server
- Audit log de ações administrativas

### 10. Modularidade

Cada funcionalidade é um resource independente.
Dependencies declaradas no package.json.
Remoção de um resource NÃO deve quebrar o servidor — apenas desabilitar a feature.

### 11. Empacotamento & Versionamento de Releases para a VPS (`.agent/vps/updates`)

Sempre que uma nova compilação/entrega de servidor for concluída:

- Crie a nova pasta cumulativa em `.agent/vps/updates/<versao>` seguindo a sequência alfabética atual baseada na versão do ArcaneMP (ex.: `1.17.4.0.0.7n` → `1.17.4.0.0.7o_specs_update` → ..., incrementando o sufixo alfabético/numérico).
- Copie para `.agent/vps/updates/<versao>/server/` os arquivos seguros necessários à VPS (scripts de inicialização `runtime-tuning.ps1`/`*.ps1`/`*.bat`, `server.json`, `data/` públicos/`.example.json` + os resources ativos em `resources/`, excluindo `node_modules`, `test/`, `*.test.js`, `.agent/`, `.packages/`, logs e credenciais sensíveis como `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json`).
- Gere `server.zip` na pasta da versão (com raiz `server/` e `0` divergências de SHA-256) e o respectivo arquivo `INSTRUCOES_DEPLOY_VPS_<versao>.md` contendo o resumo das mudanças, contagens de verificação e instruções de extração na VPS.

### 12. Assets HL Originais (Regra Permanente)

- **Fonte local oficial (PNG, nome raw):** `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content`.
- **SEMPRE** procure ali antes de criar qualquer imagem ou ícone novo.
- Copie **somente** o que o recurso efetivamente usa, **mantendo o nome raw** original do arquivo (não renomear ao copiar).

## Hierarquia de Prioridade

Quando houver conflito entre diretrizes:

1. **Segurança** > tudo (nunca comprometa segurança por conveniência)
2. **Consistência** > velocidade (melhor demorar e manter padrão)
3. **Config-driven** > hardcoded (mesmo que seja "mais rápido")
4. **Server authority** > client trust (mesmo que adicione latência)
5. **Modularidade** > monólito (mesmo que pareça "overhead")
