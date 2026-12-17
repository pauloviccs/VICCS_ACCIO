# Configurações, Chat e Voz — Sistema Futuro (Accio)

> Referência de comportamento: vídeo do Chronix (`~/workspace/accio-video/`, sheets e frames lidos, ex. configurações em `f0046.jpg`–`f0052.jpg`, hub em `f0002.jpg`). Descrição em palavras próprias, sem copiar layout, textos ou identidade do Chronix. Destino visual: Nova IDV Accio. Estado do Accio verificado no repo local em 2026-12-17 (leitura de arquivos, sem executar o servidor).

## 1. O que o vídeo mostra (palavras próprias)

- Configurações são uma área própria do menu principal, com navegação lateral por assunto: áudio, tela e HUD, chat, voz e tecla de falar, controles, gráficos e lançar feitiços. Cada assunto é uma página de linhas simples: rótulo à esquerda, controle à direita (deslizador com percentual, liga/desliga, seletor).
- Áudio separa efeitos, música e vozes do jogo em deslizadores, com silenciar tudo, som mono, legendas, leitor de menus e volume do leitor — acessibilidade tratada como configuração normal, não escondida. Um aviso diz que são configurações do próprio jogo, guardadas no PC, e que mudam na hora.
- Chat tem página própria: mostrar ou não, tamanho do texto, largura da caixa, quantas linhas ficam visíveis com o chat fechado, horários nas mensagens e quais canais aparecem (local, fora de personagem, global), além de comportamento da caixa ao abrir/fechar.
- Voz aparece em dois lugares: no hub de pausa, um resumo (volume das vozes, modo de falar — apertar para falar — e a tecla atual, com atalho para trocar nas configurações do jogo) e a página dedicada de voz/tecla de falar.
- Lançar feitiços por voz é configuração de primeira classe: confirma que o microfone funciona, escolhe entre só barra de feitiços ou voz + barra, tem botão de testar segurando para falar, e lista os feitiços conhecidos com estado de treinamento — ensinar, refazer ou esquecer cada um. Ensinar é um ritual curto: dizer o nome do feitiço em três tentativas, com medidor de nível, opção de pular e de refazer a última; ao concluir, confirma que o feitiço passou a responder à voz daquela pessoa. Feitiço ainda não treinado não pode ser lançado por voz.

Leitura de design: configuração é por assunto e aplicada na hora; chat é tratado como instrumento de RP (canais e leitura), não como caixa genérica; voz para feitiço é opt-in treinado por pessoa, nunca imposição.

## 2. Estado atual do Accio (verificado no repo)

| Peça | Onde | Estado |
|---|---|---|
| Livro do jogador | `viccs-ui/ui/book/` + config `book.*` | Hub em Esc com páginas (personagem/casa, varinha, aulas, magias, grimório, sistema e controles), avatar ao vivo, atalhos para inventário/ficha/emotes. É o lugar natural das configurações |
| Configurações nativas | tecla `F10` (`book.settingsKey`), `disableNativePauseMenu` | O jogo base tem menu próprio; o Accio já convive com ele em vez de fingir que não existe |
| Voz | `viccs-ui/server/voice.js`, config `voice.*` | PTT `V`, alcance `F3`, mudo `F8`, três alcances, modo PTT/atividade, supressão de ruído, volume padrão — tudo definido pelo servidor, igual para todos |
| HUD personalizável | `viccs_hud_layouts` + editor visual | Slots de layout por personagem já persistem; é a prova de que preferência por jogador cabe no modelo atual |
| Feitiços | `viccs-spells` (client/server/ui) | Resource próprio de magias; lançamento por voz treinada não aparece como sistema |
| Chat | — | Não há resource `viccs-chat` na lista de resources (`viccs-admin/builder/characters/core/economy/needs/quests/sorting/spells/ui/zones`). Canais IC/OOC, tamanho/largura e histórico são gap inteiro, salvo o que o framework der pronto — confirmar na doc antes de assumir |
| Preferências por jogador | — | Não há tabela de settings por conta/personagem; config atual é do servidor (`config/default.json` + overrides em `server/data/`) |

### Gap real

1. **Settings por jogador persistentes**: áudio/HUD/chat/voz/controles são hoje iguais para todos ou vivem no menu nativo. Falta a camada do Accio: o que é do servidor (alcances de voz, regras de canal), o que é do jogador (volumes, tamanho do chat, tecla de falar) e o que é do jogo base (gráficos, leitor de menus) — sem duplicar o que o nativo já guarda no PC.
2. **Chat RP com canais**: local IC por proximidade, OOC local, global (se a regra da Season permitir), sussurro/grito escritos, `/me` e `/do` para ação, horários opcionais, tamanho/largura/linhas configuráveis. Sem isso, RP escrito depende de improviso.
3. **Tecla de falar trocável**: PTT fixo em `V` pelo servidor; jogador com outro layout/teclado precisa trocar sem pedir a staff. Idem alcance e mudo.
4. **Lançar feitiços por voz**: não existe. É o item mais delicado — reconhecimento de fala, privacidade (áudio não pode sair do PC sem consentimento claro), acessibilidade (nunca ser o único caminho) e justiça em duelo.
5. **Página de controles honesta**: listar teclas do Accio (inventário, livro, mapa, olho, varinha, voz) num lugar só, marcando o que é trocável e o que é do jogo base.

## 3. Implementação proposta (viccs-core / viccs-ui + novo viccs-chat)

### 3.1 Modelo de configurações em três camadas

- **Servidor** (config do resource, como hoje): alcances de voz, canais existentes e suas regras, limites (tamanho máximo do chat, taxa de mensagens), feitiços lançáveis por voz.
- **Jogador** (persistido, §4): volumes do Accio, densidade da HUD, minimapa, chat (mostrar, tamanho, largura, linhas fechado, horários, canais visíveis), voz (tecla de falar/alcance/mudo, modo PTT ou atividade, volume das vozes), acessibilidade da UI do Accio (reduzir movimento, escala da interface).
- **Jogo base** (menu nativo, `F10`): gráficos, música/efeitos do jogo, legendas, leitor de menus. A página do Accio **aponta** para lá com explicação curta em vez de duplicar controles que não controla. Se a API do ArcaneMP expuser alguma dessas opções (confirmar em docs.arcane.mp, seção HUD/settings), aí sim espelhar.

Aplicação imediata: mudar deslizador/seletor aplica na hora e salva com debounce; sem botão "salvar" para preferência simples. Restaurar padrão por página e geral, com confirmação.

Validação: servidor normaliza tudo que recebe (faixas, enums, teclas permitidas) como já faz `normalizeVoiceConfig`; preferência inválida volta ao padrão sem erro para o jogador. Tecla trocável não pode colidir com tecla reservada (Esc, teclas de painel) — colisão avisa e mantém a anterior.

### 3.2 Chat RP (`viccs-chat`, server-authoritative)

Canais propostos, todos com regra no servidor:

- **Local IC**: texto dito pelo personagem, alcance por proximidade (configurável, ex. sussurro/ normal/grito escritos espelhando os alcances de voz). Nome exibido é o do personagem.
- **Ação (`/me`, `/do`)**: mesmo alcance local, formatação distinta (itálico, sem aspas), para descrever gesto e ambiente.
- **OOC local**: fora de personagem, alcance curto, prefixo claro e cor distinta; pode ser desligado por quem não quer ver.
- **Global OOC**: só se a regra da Season aprovar; com cooldown e moderação (staff pode silenciar canal e jogador). Padrão sugerido: desligado em cena, ligado apenas para avisos — decidir com a staff, não por padrão técnico.
- **Sistema/avisos**: mensagens do servidor (aula começando, toque de recolher) em estilo próprio, não confundível com jogador.

Regras: servidor decide quem recebe (proximidade calculada no servidor, nunca lista vinda do cliente), taxa anti-spam por canal, tamanho máximo, filtro de palavras configurável com log para staff, histórico curto ao relogar só do que era para aquele jogador. Chat fechado mostra últimas N linhas esmaecidas e some; abrir foca a caixa sem travar o mundo além do necessário (ver §6).

Eventos: `viccs:chat:send` (cliente→servidor `{channel, text}`), `viccs:chat:message` (servidor→destinatários `{channel, fromName, text, at}`), `viccs:chat:system`, `viccs:chat:moderation` (staff). Nome do remetente vem do servidor a partir do personagem, nunca do payload do cliente.

### 3.3 Voz e tecla de falar

- Página de voz: modo (apertar para falar / atividade), teclas de falar/alcance/mudo trocáveis com captura "pressione uma tecla", volume das vozes, supressão de ruído, testar microfone (medidor local, sem transmitir), alcance padrão ao entrar.
- O servidor continua dono dos alcances e do mudo por estado (morto, duelo, aula); preferência do jogador nunca amplia alcance além do configurado.
- Resumo no hub/livro como no vídeo: volume, modo e tecla atual, com atalho para a página. Um lugar só edita; o resumo só mostra.

### 3.4 Lançar feitiços por voz (fase separada, opt-in)

- Só depois de chat/settings estáveis. Pré-requisitos a confirmar na doc/API e em teste real: reconhecimento de fala local disponível no cliente, latência, comportamento sem microfone, e se algum áudio sai da máquina. **Se o áudio precisar sair do PC, o recurso exige consentimento explícito, explicação clara e alternativa equivalente por tecla — ou não entra.**
- Desenho se aprovado: modo barra / voz+barra; treinamento por feitiço em três tentativas guardado **localmente** (perfil de voz não sobe para o servidor); feitiço não treinado não lança por voz; servidor valida aprendizado do feitiço, cooldown e contexto exatamente como no lançamento por tecla — voz é só outro gatilho, sem vantagem mecânica.
- Em duelo, voz e tecla têm o mesmo tempo de conjuração; reconhecimento falho não consome recurso nem expõe o jogador além do que a tecla exporia.

### 3.5 Controles e gráficos

- Página de controles lista todas as teclas do Accio com função e estado (trocável/fixa/nativa), agrupadas (mundo, painéis, voz, combate). Trocar tecla vale na hora e persiste.
- Gráficos: página curta que explica o que o Accio controla (escala da UI, reduzir movimento, densidade da HUD) e direciona o resto ao menu do jogo (`F10`), sem prometer controle que não existe.

## 4. Migrations incrementais

- **viccs-ui v-next**: `viccs_player_settings` — `account_id` (ou `character_id`, decidir com identidade; preferência de acessibilidade tende a ser da conta), `settings_json` versionado, `updated_at`. JSON versionado com normalização no servidor permite evoluir sem migration por campo; campo desconhecido é ignorado, campo inválido volta ao padrão.
- **viccs-chat v1**: `viccs_chat_mutes` (jogador, canal, até quando, por quem, motivo) e, se histórico for aprovado, `viccs_chat_log` com retenção curta e expurgo automático. Log de chat é dado sensível de RP: acesso só staff, retenção mínima, nunca exposto a jogador.
- Treinamento de voz para feitiços: **sem tabela** — perfil local no PC do jogador, apagável na página de configurações.

Migrations aditivas no padrão `mysql.migrate`, fallback em memória para settings (perder preferência sem banco é aceitável; perder moderação, não — mudo sem banco deve falhar fechado para o canal global).

## 5. Assets nativos HL (conforme guias do repo)

- Ícones de canal/voz/acessibilidade: SVG de traço próprio na IDV; ícones de feitiço na lista de treinamento são os PNG nativos extraídos (`Phoenix/Content/UI/Icons/Spells/` via FModel) ou os já servidos pelo ecossistema de magias — nunca emoji, nunca ícone genérico de biblioteca externa.
- Sons de interface (abrir página, confirmar, erro de tecla): Wwise one-shot via `hmp-audio`, curtos, respeitando o volume de efeitos que o próprio jogador configurou.
- Nenhum asset de mundo novo; chat e settings são WebView pura.

## 6. UI na Nova IDV e regras do ArcaneMP

- Base `#0A0808`, ouro `#D89B35`/`#F5D276`, Cinzel nos títulos de página, Plus Jakarta Sans nos rótulos e no chat, números tabulares nos percentuais. Tema por casa tinge acentos e canal IC do próprio jogador; OOC e sistema têm cor semântica estável nos quatro temas para leitura rápida.
- Contenção: linhas simples, um controle por linha, deslizador fino dourado; chat sem caixa pesada — texto com sombra leve sobre o mundo, fundo só quando aberto/editando.
- Foco/input (docs.arcane.mp, "Web views"): página de configurações aberta é view focada (recebe tudo, inclusive Esc; keybinds não disparam) e fecha pedindo ao cliente. Chat é o caso delicado: fechado, é overlay sem foco; ao abrir para digitar, foca só a caixa e devolve o foco ao enviar/fechar — a página não devolve foco sozinha, o cliente faz isso. Captura de tecla nova acontece dentro da view focada, sem vazar para o jogo.
- CEF sem GPU: lista de mensagens com teto de nós no DOM (reciclar linhas), sem animação por mensagem além de fade curto em `opacity`; arquivos em `files` do manifest, `fw://resources/...` com caminhos relativos na página. Fontes locais empacotadas.

## 7. Riscos e bugs prováveis

- **Chat como vetor de spam/abuso**: sem taxa, cooldown e moderação desde o v1, o global vira problema no primeiro dia. Moderação não é fase 2.
- **Proximidade vazando**: calcular destinatário no cliente ou mandar para todos e filtrar na tela expõe conversa IC a quem não estava perto. Servidor filtra antes de enviar, sempre.
- **Tecla trocada que trava o jogador**: capturar Esc ou tecla de painel como PTT prende o jogador. Lista de teclas reservadas + restaurar padrão acessível por mouse.
- **Settings divergindo entre personagens**: decidir conta vs personagem antes de persistir; trocar depois migra preferência de todo mundo.
- **Voz para feitiço e privacidade**: gravar/processar voz sem transparência quebra confiança. Consentimento, processamento local preferencial, apagar perfil em um clique, alternativa por tecla sempre equivalente.
- **Duplicar o menu nativo**: controlar volume que o jogo também controla gera dois donos do mesmo valor. Cada opção tem um dono declarado na página.
- **Histórico de chat como arquivo permanente**: reter tudo para sempre cria risco e custo. Retenção curta, expurgo automático, acesso registrado.

## 8. Critérios de aceite

- [ ] Mudar volume/HUD/chat/voz aplica na hora, persiste ao relogar e ao trocar de personagem conforme a decisão conta/personagem; restaurar padrão funciona por página e geral.
- [ ] Tecla de falar/alcance/mudo trocável com captura, sem aceitar tecla reservada nem colisão silenciosa.
- [ ] Chat local IC só chega a quem está no alcance (teste com três jogadores em distâncias distintas); `/me` e `/do` formatam diferente; OOC pode ser ocultado por quem recebe.
- [ ] Tamanho, largura, linhas com chat fechado e horários obedecem à configuração em tempo real, sem reabrir o jogo.
- [ ] Spam é contido por taxa/cooldown; staff silencia jogador/canal e o efeito é imediato e registrado.
- [ ] Abrir configurações, digitar no chat e fechar tudo em sequência nunca deixa foco preso nem tecla vazando para o mundo.
- [ ] (Se voz-feitiço entrar) Treinar, testar, esquecer e apagar perfil funcionam; sem treinamento não lança por voz; tecla lança igual, sem desvantagem.

## 9. Prompt para o Antigravity

```text
Contexto: Accio Roleplay (Hogwarts Legacy RP no ArcaneMP). Leia antes de codar:
- server/resources/viccs-ui/ (book, voice.js, config/default.json)
- .agent/skills/visual-consistency-and-magic-motion.md
- Docs oficiais: https://docs.arcane.mp (Web views, HUD/settings, Voice)
- Este arquivo: sistemas-futuros/configuracoes-chat-voz.md

Tarefa em fases, sem pular a moderação:
1) Settings por jogador persistentes (viccs_player_settings, JSON versionado,
   normalização no servidor): áudio do Accio, HUD, chat, voz/teclas,
   acessibilidade da UI. O que é do jogo base aponta para o menu nativo (F10),
   sem duplicar controle.
2) Novo viccs-chat server-authoritative: local IC por proximidade, /me, /do,
   OOC local ocultável, sistema; global só atrás de flag da staff. Taxa
   anti-spam, mudo por staff, log com retenção curta. Eventos viccs:chat:*.
3) Página de voz com teclas trocáveis (captura, reservadas bloqueadas) e
   teste de microfone local. Servidor continua dono dos alcances.
4) Lançar feitiços por voz: NÃO implementar sem eu aprovar após você confirmar
   na doc/teste onde o áudio é processado. Se aprovado: opt-in, perfil local,
   treinamento por feitiço, servidor valida igual ao lançamento por tecla.
UI Nova IDV: #0A0808, ouro #D89B35/#F5D276, Cinzel + Plus Jakarta Sans, sem
emoji, tema por casa, contenção. Foco conforme as docs: settings focada,
chat fechado sem foco e aberto focando só a caixa via cliente. CEF sem GPU.
Entregue fase a fase com critérios de aceite do arquivo conferidos.
```
