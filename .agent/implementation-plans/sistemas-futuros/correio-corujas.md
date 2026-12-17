# Correio-Coruja (Caixa de Cartas) — Accio (Hogwarts Legacy RP · ArcaneMP)

> Sistema futuro da seção **Sistemas Futuros** do dashboard Accio. Referência: vídeo Chronix, frames `f0011`–`f0015` (caixa de cartas aberta a partir do hub, `f0007`) em `~/workspace/accio-video/frames/`. Descrição em palavras próprias. Estado atual verificado no repo `~/workspace/repos/VICCS_ACCIO` em 2026-12-17 (leitura de arquivos, sem execução). Depende do hub ([menu-pausa-hub.md](menu-pausa-hub.md)) para o atalho "Cartas" com badge de não lidas.

---

## 1. O que o vídeo mostra (referência Chronix)

A tela de cartas é um díptico sobre o mundo escurecido:

- **Coluna esquerda — lista:** cabeçalho com o nome do serviço de correio e ações de fechar, abas para alternar entre recebidas, guardadas, enviadas e correspondentes, um botão de ação em massa para descartar/queimar todas as cartas, e a lista rolável de correspondências: cada item com ícone de envelope, remetente, prévia curta do conteúdo (uma linha truncada) e tempo relativo à direita (minutos/dias). A lista tem scrollbar dourada fina.
- **Coluna direita — folha de leitura:** uma grande folha de pergaminho vazia com textura e bordas irregulares, e ao centro um convite discreto (ícone de pena + texto curto) para escolher uma carta da lista ou escrever uma nova. Ou seja: o estado vazio é diegético — a folha espera a carta — e não um painel de sistema.
- **Rodapé da lista:** botão principal para escrever uma carta nova, com microtexto informando o prazo máximo de entrega da coruja (na referência, até 12 horas) — a entrega **não é instantânea**, é um correio com tempo de voo. Fechar com `ESC` indicado embaixo da folha.

Leitura de design: lista densa e funcional à esquerda (triagem), leitura imersiva em pergaminho à direita (RP). O tempo de entrega é parte da fantasia e também mecânica anti-spam natural.

## 2. Estado atual no Accio (verificado no repo)

**Não existe correio entre jogadores.** O que existe são peças reaproveitáveis:

| Peça | Onde está | Reuso |
|---|---|---|
| Carta de onboarding (jornada inicial) | `viccs-quests/ui/letter/` + eventos `viccs:quests:letter:confirm/close` | Padrão de folha de pergaminho CEF, confirmação server-side com recompensa idempotente (bolsa de Galeões) — modelo de "ler e confirmar" sem duplicar crédito |
| Pergaminho diegético genérico | `viccs-ui` export `parchment` (`viccs:ui:parchment:open`, `ui/parchment/`) | Modal de leitura com emblema da casa, título, parágrafos e assinatura; base visual da folha de leitura |
| Ícone de correio | `viccs-ui/ui/assets/hl/icons/mail.png` já extraído | Ícone do destino no hub e da lista |
| Personagens/perfis | `viccs-characters` (`viccs_character_profiles`, ponte Supabase) | Resolver destinatário por nome de personagem, validar existência/casa/ano |
| Notificação | `viccs-ui` export `notify` (`viccs:ui:notify`) | Avisar "uma coruja chegou" sem abrir a caixa |
| Auditoria/registry/era | `viccs-core` (`audit.record`, `registry`, EraGate, tick `viccs:core:serverTick`) | Auditar envios em massa/moderação; entrega agendada pode piggyback no tick |
| Banco | padrão `hmp-mysql` + `mysql.migrate` por stream (skill `database-persistence.md`) | Novo stream `viccs-mail` version 1 |
| Economia | `viccs-economy` (Galeões, guardrails) | Custo opcional de envio (selo/taxa) e anexos em Galeões — fase 2, com guardrail |

**Gaps:** caixa de entrada/guardadas/enviadas/correspondentes, leitura marcando lida, escrever/enviar com tempo de voo, badge de não lidas no hub, ação em massa (queimar), bloqueio de remetente, moderação (reportar carta), anexos (itens/Galeões) e cartas de sistema (NPCs, escola, temporada) usando o mesmo canal.

## 3. Implementação proposta

Novo resource **`viccs-mail`** (server + client + ui), registrado no hub como destino "Cartas" e no livro como página-resumo opcional. Server-authoritative em tudo: o cliente só pede e exibe.

### 3.1 Modelo de dados e ciclo de vida

Estados da carta: `in_flight` (coruja voando) → `delivered` (na caixa, não lida) → `read` → `kept` (guardada) ou `burned` (soft delete). Enviada aparece na aba de enviadas do remetente desde o envio, com estado de voo.

- **Tempo de voo:** configurável por distância/faixa (ex.: mesmo castelo 5–15 min de jogo, Hogsmeade 30–60 min, teto de 12 h como na referência para destinos "longe"/offline). Servidor grava `deliver_at`; entrega é processada no tick do `viccs-core` ou timer próprio com lote limitado — nunca por polling do cliente. Destinatário offline recebe ao logar (badge + notify se online no momento da entrega).
- **Correspondentes:** derivado das cartas (remetentes/destinatários distintos), sem tabela própria na fase 1; bloquear remetente é tabela própria.
- **Cartas de sistema:** `sender_kind = 'system'|'npc'|'player'`, remetente exibido por nome diegético (ex.: secretaria da escola); outros resources enviam via export `mail.sendSystem(...)` — é o canal para convites de temporada, avisos de aula, recompensas. Nunca aceitar `sender_kind` vindo do cliente.

### 3.2 Tabelas / migrations (stream novo `viccs-mail`, version 1)

```sql
CREATE TABLE IF NOT EXISTS viccs_letters (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sender_character_id BIGINT NULL,               -- NULL = sistema/NPC
  sender_kind VARCHAR(16) NOT NULL DEFAULT 'player',
  sender_label VARCHAR(96) NOT NULL,             -- nome exibido (snapshot)
  recipient_character_id BIGINT NOT NULL,
  subject VARCHAR(120) NOT NULL DEFAULT '',
  body TEXT NOT NULL,                            -- texto puro, limite validado no server
  status VARCHAR(16) NOT NULL DEFAULT 'in_flight',
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deliver_at TIMESTAMP NULL,
  delivered_at TIMESTAMP NULL,
  read_at TIMESTAMP NULL,
  kept_at TIMESTAMP NULL,
  burned_at TIMESTAMP NULL,                      -- soft delete do destinatário
  sender_burned_at TIMESTAMP NULL,               -- soft delete do remetente
  attachment_kind VARCHAR(16) NULL,              -- fase 2: 'galleons' | 'item'
  attachment_payload TEXT NULL,                  -- JSON fase 2
  attachment_claimed_at TIMESTAMP NULL,
  INDEX idx_letters_recipient (recipient_character_id, status, deliver_at),
  INDEX idx_letters_sender (sender_character_id, sent_at),
  INDEX idx_letters_deliver (status, deliver_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_letter_blocks (
  character_id BIGINT NOT NULL,
  blocked_character_id BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (character_id, blocked_character_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Migrations futuras (anexos, selos) entram como version 2, 3… do mesmo stream; nunca editar a version 1 aplicada (checksum `hmp-mysql`).

### 3.3 Eventos (`viccs:{resource}:{ação}`)

| Evento | Direção | Payload / regra |
|---|---|---|
| `viccs:mail:open` | server → client | abre a caixa (a partir do hub); servidor já manda a primeira página |
| `viccs:mail:list` | CEF → server (`onClient`) | `{ tab:'inbox'|'kept'|'sent'|'correspondents', cursor? }` → resposta `viccs:mail:list:result` paginada (ex.: 30/página, cursor por `id`) |
| `viccs:mail:read` | CEF → server | `{ letterId }` — servidor confere destinatário, marca `read_at`, devolve corpo completo; corpo **não** vai na lista (só prévia gerada no servidor) |
| `viccs:mail:send` | CEF → server | `{ recipientName, subject, body }` — valida destinatário, bloqueio, limites, custo; responde `viccs:mail:send:result` com `deliverAt` estimado |
| `viccs:mail:keep` / `viccs:mail:burn` / `viccs:mail:burnAll` | CEF → server | soft delete/guardar; `burnAll` exige confirmação na UI e só afeta entregues não guardadas |
| `viccs:mail:block` / `viccs:mail:report` | CEF → server | bloquear remetente; reportar grava auditoria (`viccs-core`) para moderação |
| `viccs:mail:delivered` | server interno + notify ao jogador | atualiza badge do hub (`viccs:ui:hub:badgeChanged`) |
| `viccs:mail:claimAttachment` | CEF → server (fase 2) | resgate idempotente de anexo (mesmo padrão da carta de onboarding) |

Exports para outros resources: `mail.sendSystem({ recipientCharacterId, senderLabel, subject, body, deliverInMinutes? })`, `mail.unreadCount(characterId)`, `mail.status()`; registro no `viccs-core` registry e destino no hub com badge = `unreadCount`.

### 3.4 Regras e limites (servidor)

- Assunto ≤120, corpo ≤4.000 caracteres, texto puro (sem HTML — CEF renderiza com `textContent`, nunca `innerHTML` com corpo de carta: anti-XSS no WebView).
- Rate-limit de envio por personagem (ex.: 1/min, 30/dia configurável) com `Hmp.rateLimit`; destinatário inexistente, bloqueado ou o próprio remetente → erro diegético sem vazar existência de personagens de outras contas além do necessário.
- Custo de envio opcional em Galeões via `viccs-economy` (config, padrão desligado na fase 1); se ligado, débito e gravação da carta na mesma transação lógica, com estorno em falha.
- Caixa com teto (ex.: 200 cartas entregues não guardadas); ao estourar, as mais antigas lidas são queimadas automaticamente com aviso — nunca perder carta não lida ou guardada.
- Moderação: carta reportada fica visível para staff via `viccs-admin` (leitura auditada); bloquear impede novas entregas daquele remetente (cartas em voo são descartadas na entrega).

### 3.5 Assets nativos HL e como obtê-los (guia do repo)

Conforme `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` e `.agent/skills/hl-native-assets-extraction.md` (FModel `GAME_UE4_27` + `.usmap`):

- **Ícones:** `mail.png` já existe em `viccs-ui/ui/assets/hl/icons/`; envelope aberto/fechado, pena e selo de cera extrair de `Phoenix/Content/UI/Icons/...` e `UI/Textures/...` via Export Texture (.png) com alpha → `viccs-mail/ui/assets/` (ou `viccs-ui/ui/assets/hl/icons/` se compartilhado), declarados em `files` do `package.json`, servidos via `fw://resources/...`.
- **Pergaminho:** textura de `UI/Textures/` exportada como PNG (fundo da folha) ou o pergaminho CSS já usado em `viccs-ui/ui/parchment` e `viccs-quests/ui/letter` — preferir reaproveitar e só trocar a paleta para a nova IDV.
- **Coruja no mundo (opcional, fase 2):** prop/blueprint de coruja de `Props/`/`Gameplay/` referenciado por path `/Game/...` (converter `Phoenix/Content/Pasta/Nome.uasset` → `/Game/Pasta/Nome.Nome`, via Copy Package Path + `.Nome`), centralizado em config com `// TODO [FModel]:` até confirmar o path exato; voo é cosmético do cliente, a entrega continua sendo do servidor.
- **Sons:** farfalhar de papel/pena e pio curto via Wwise (`audioCue` do `viccs-ui`), paths `/Game/Audio/...` em config, fallback silencioso.

## 4. UI na nova IDV

- Díptico: lista em painel `#0A0808`/`#2B080A` com borda ouro `#D89B35`, aba ativa sublinhada em `#F5D276`; folha de leitura em pergaminho claro (contraste diegético) com texto escuro em serifada de carta (EB Garamond quando empacotada; Spectral até lá), títulos da lista em **Cinzel**, metadados/prévias em **Plus Jakarta Sans**.
- Sem emoji: envelope/pena/selo são ícones PNG/SVG; não lida = ponto/selo ouro + remetente em ouro claro; lida = esmaecida.
- Escrever carta: a folha vira formulário (destinatário com autocomplete de personagens conhecidos — lista vem do servidor, limitada), assunto, corpo com contador, botão de enviar com selo; erro de validação aparece na própria folha, sem fechar.
- **Contenção:** lista com scroll interno e itens de altura fixa, prévia com ellipsis de 1 linha, folha com `max-height` e scroll interno para cartas longas, nome de remetente truncado; teste em 1360×768 e 1920×1080, sem overlap entre lista e folha, sem vazamento de texto longo sem espaços (`overflow-wrap:anywhere`).
- Sem `backdrop-filter`; alvos ≥44px; teclado: setas na lista, Enter lê, `Esc` volta/fecha (sem reabrir o hub no mesmo aperto), Tab entre abas; `prefers-reduced-motion` desliga a animação da folha.

## 5. Riscos / bugs a evitar

- **XSS no CEF:** corpo/assunto/nome sempre via `textContent`; nunca interpolar em `innerHTML`.
- **Spam/assédio:** rate-limit + bloqueio + reportar desde a fase 1; tempo de voo não substitui moderação.
- **Entrega duplicada:** transição `in_flight → delivered` com `UPDATE ... WHERE status='in_flight'` e checagem de linhas afetadas; notify/badge só após a transição.
- **Anexo duplicado (fase 2):** resgate idempotente com `attachment_claimed_at` na mesma transação do crédito (padrão da carta de onboarding do `viccs-quests`).
- **Vazar corpo na lista:** lista só recebe prévia truncada gerada no servidor; corpo completo só em `viccs:mail:read` do destinatário.
- **Foco preso:** fechar a caixa libera `Hmp.input.controls` e foco CEF em `try/finally`/`resourceStop`; um modal focado por vez (hub fecha antes).
- **Relógio:** `deliver_at` em horário do servidor/banco, nunca do cliente; era/calendário canônico (Season 1, dez/2000–fev/2001) é exibição diegética, não relógio de entrega.

## 6. Critérios de aceite

1. Do hub, "Cartas" abre a caixa com abas (recebidas/guardadas/enviadas/correspondentes), lista paginada e folha vazia diegética; badge do hub = não lidas reais.
2. Escrever e enviar para outro personagem: carta aparece em "enviadas" em voo, chega após o tempo configurado, destinatário online recebe notify e badge; offline recebe ao logar.
3. Ler marca como lida (badge cai), guardar move para guardadas, queimar remove (soft), queimar todas pede confirmação e preserva guardadas/não lidas conforme regra exibida.
4. Bloquear remetente impede novas entregas; reportar grava auditoria; rate-limit barra envio em rajada com mensagem clara.
5. Carta de sistema via `mail.sendSystem` chega com remetente diegético e não pode ser respondida como jogador (responder só se houver personagem remetente).
6. Nova IDV, sem emoji, contenção em 1360×768/1920×1080, corpo longo rola dentro da folha.
7. Testes do resource (validação, voo/entrega, idempotência, bloqueio) passam; migration version 1 sobe limpa em banco vazio e em banco existente.

## 7. Prompt pronto para o Antigravity (Gemini High)

```text
Você é o agente de implementação do Accio (Hogwarts Legacy RP no ArcaneMP 1.18.2 / FW 44.4.0),
rodando em Gemini High. Leia antes de codar: .agent/skills/create-ui-panel.md,
.agent/skills/inter-resource-communication.md, .agent/skills/database-persistence.md,
.agent/skills/hl-native-assets-extraction.md, .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md
e sistemas-futuros/correio-corujas.md + menu-pausa-hub.md. Consulte docs.arcane.mp (WebViews/foco)
como fonte principal de API. Não quebre o back-end: reaproveite viccs-ui (tokens, parchment, notify,
hub.registerDestination), viccs-characters (resolver destinatário), viccs-core (audit/registry/tick) e
o padrão de confirmação idempotente da carta do viccs-quests.

Tarefa: crie o resource viccs-mail (server/client/ui, package.json com files client+ui e dependências
hmp-lib, hmp-mysql, hmp-core, viccs-core, viccs-ui).
1. Banco: stream viccs-mail version 1 com viccs_letters e viccs_letter_blocks exatamente como no documento
   (utf8mb4, índices, soft delete). Nunca edite migration aplicada; prepared statements sempre.
2. Server autoritativo: estados in_flight/delivered/read/kept/burned; deliver_at por config (teto 12h);
   entrega em lote no tick/timer com UPDATE condicional anti-duplicação; eventos viccs:mail:open/list/read/
   send/keep/burn/burnAll/block/report (+ :result) validados no servidor; lista paginada só com prévia,
   corpo só no read do destinatário; limites assunto 120/corpo 4000, rate-limit de envio, teto de caixa,
   bloqueio e report com auditoria. Exports mail.sendSystem, mail.unreadCount, mail.status; registre o
   destino Cartas no hub com badge de não lidas e viccs:ui:hub:badgeChanged na entrega.
3. CEF: díptico lista+folha de pergaminho na nova IDV (#0A0808/#2B080A, ouro #D89B35/#F5D276, Cinzel +
   Plus Jakarta Sans locais, serifada de carta na folha, sem emoji, ícones PNG/SVG — mail.png já existe em
   viccs-ui/ui/assets/hl/icons). Abas recebidas/guardadas/enviadas/correspondentes, escrever carta na
   própria folha com autocomplete vindo do servidor, estado vazio diegético, confirmação para queimar
   todas. Contenção total em 1360x768 e 1920x1080 (scroll interno, ellipsis, overflow-wrap), sem
   backdrop-filter, alvos >=44px, teclado e prefers-reduced-motion. Corpo/assunto/nomes sempre com
   textContent, nunca innerHTML.
4. Foco/controles: um modal focado por vez, Hmp.input.controls com owner único e liberação em
   try/finally/resourceStop, viccs:ui:menuState/overlayClosed sincronizados.
5. Testes do resource (validação, voo/entrega idempotente, bloqueio, rate-limit, badge) e atualização de
   .agent/context/architecture.md/database_schema.md se o padrão do repo pedir. Anexos em Galeões/itens
   ficam para a fase 2 — deixe os campos e o evento claimAttachment previstos, sem implementar crédito agora.

Finalização (quando o Paulo pedir o pacote): pacote cumulativo em .agent/vps/updates/<versão>/ conforme
.agent/skills/vps-deploy-and-tuning.md (sem segredos/test/.agent), com INSTRUCOES_DEPLOY_VPS_<versão>.md
(tamanho, SHA-256, passo a passo); mudança em website/ exige push do subtree accio_rp_website.git;
mudança de launcher/runtime exige npm run manifest em launcher/, espelho do manifesto e novo .exe.
Não invente estado de deploy. Entregue resumo, arquivos, testes e bloqueios com motivo.
```
