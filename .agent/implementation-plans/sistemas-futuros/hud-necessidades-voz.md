# HUD, Necessidades e Voz — Sistema Futuro (Accio)

> Referência de comportamento: vídeo do Chronix (`~/workspace/accio-video/`, sheets e frames lidos, ex. HUD em `f0008.jpg`/`f0009.jpg`/`f0060.jpg`, hub em `f0002.jpg`). Descrição em palavras próprias, sem copiar layout ou identidade do Chronix. Destino visual: Nova IDV Accio. Estado do Accio verificado no repo local em 2026-12-17 (leitura de arquivos, sem executar o servidor).

## 1. O que o vídeo mostra (palavras próprias)

- Em jogo, a HUD é contida: quase tudo some e sobram três conjuntos.
- Canto inferior esquerdo: minimapa circular com moldura fina dourada, relevo simplificado da região, marcador do jogador e um pequeno indicador no topo do círculo. Ele gira/acompanha a orientação sem dominar a tela.
- Centro inferior: um brasão central com barras finas segmentadas dos dois lados — vida de um lado, energia/mana do outro, e barras menores de fome e sede embaixo. Os percentuais exatos aparecem no hub de pausa (vida, fome, sede, mana), não poluindo a HUD.
- Canto inferior direito: uma linha discreta de estado — modo de voz atual com pontinhos de alcance, identificador do personagem e relógio do mundo com a hora. É informação de RP (quem sou, que horas são, até onde minha voz vai) sempre à vista, sem caixa grande.
- Topo central: apenas a marca do servidor, pequena. Notificações pontuais aparecem no canto superior direito como cartão curto e somem.
- Ao abrir painéis, a HUD de mundo recua (minimapa permanece em alguns painéis, barras somem em outros) — há uma hierarquia clara do que fica.

Leitura de design: contenção é o sistema. O jogador lê estado vital de relance, sabe o alcance da própria voz antes de falar, e o relógio ancora o RP no ciclo do mundo.

## 2. Estado atual do Accio (verificado no repo)

A HUD do Accio já é mais completa que a do vídeo em vários pontos; o trabalho é contenção, relógio e acabamento de voz — não reconstrução.

| Peça | Onde | Estado |
|---|---|---|
| HUD CEF | `viccs-ui/ui/hud/{index.html,app.js,styles.css}` | Bússola horizontal no topo com marcadores e alvo, cartão de missão à direita, minimapa + vitais no canto inferior esquerdo, barra de magias e cartão de canto no inferior direito, nametags de NPC |
| Minimapa | `viccs-ui/config/default.json` (`hud.*`) + `worldmap-bridge.js` | Quadrado, estilo ilustrado/radar em canvas, região nomeada, norte, alvo; poll de 1800 ms; mapa-múndi separado na tecla `M` |
| Vitais | HUD + `viccs-needs` | Barras de vida (com escudo mágico sobreposto), mana (com selo "mana lenta"), fome e sede compactas; nome, casa/ano e brasão da casa |
| Necessidades | `viccs-needs/server/{service,main,database}.js`, config própria | Fome/sede 0–100 com decaimento por minuto, mana com regeneração penalizada por fome/sede, escudo até 40 sustentado por saciedade, dano por inanição/desidratação, alertas críticos com cooldown, consumíveis registrados |
| Voz por proximidade | `viccs-ui/server/voice.js` + config `voice.*` | Três alcances (sussurro 6 m, normal 25 m, grito 60 m), PTT em `V`, ciclar alcance em `F3`, mudo em `F8`, modo PTT ou atividade de voz, supressão de ruído, mudo ao morrer, indicador em nametag, eventos `viccs:ui:voice:state/config/peerTalking/tierRequest` |
| Indicador de voz na HUD | `hud/index.html` (`.hud-voice-pill`) | Pílula com ícone SVG, equalizador, texto "Normal · 25m", estados por alcance e mudo; dicas de tecla ao lado |
| Personalização | `viccs-ui/server/database.js` migration v1 | Layouts de HUD por personagem em slots nomeados (`viccs_hud_layouts`), editor visual de arrastar módulos e visibilidade |
| Config de HUD | `viccs-ui/config/default.json` | Poll de 220 ms, esconder grupos nativos, toggles de HUD/olho/livro, tecla da varinha `F5` |

### Gap real

1. **Relógio do mundo**: não há hora RP visível na HUD (nem data do calendário da Season). O vídeo mostra hora sempre presente; no Accio, o jogador não sabe se é madrugada ou hora da aula sem abrir painel.
2. **Contenção**: a HUD atual mostra muita dica permanente (fileira de teclas no canto, cartão de missão, bússola completa). Falta modo contido: dicas somem após uso/aprendizado ou por configuração, e elementos só aparecem quando relevantes (barra cheia e estável pode esmaecer).
3. **Energia/fôlego**: há vida, mana, fome, sede e escudo — não há fôlego para corrida/natação/escalada. Se o design quiser, é vital novo no `viccs-needs`, não só barra nova.
4. **Minimapa circular como opção**: o atual é quadrado; circular é preferência comum e combina com a moldura de brasão. Deve ser opção de layout, não troca forçada.
5. **Voz falando, não só alcance**: a pílula mostra alcance; falta estado "transmitindo agora" inequívoco (o equalizador existe no HTML, precisa amarrar ao evento de fala local) e leitura de quem está falando perto (nametag já previsto em config, confirmar comportamento).
6. **Percentuais sob demanda**: hub/livro mostram estado, mas passar o mouse/segurar tecla para ver números exatos na HUD não está especificado.

## 3. Implementação proposta (viccs-core / viccs-ui / viccs-needs)

### 3.1 Relógio e calendário RP

- Fonte única no servidor (`viccs-core`): hora do mundo derivada do ciclo configurado da Season (dez/2000–fev/2001), não do relógio do PC do jogador. Servidor envia âncora (hora RP + instante) e taxa; cliente interpola localmente e ressincroniza em intervalos largos ou ao trocar de zona — sem poll curto.
- HUD mostra `HH:MM` discreto no cartão de canto, junto de voz e moeda; data completa (dia/mês/ano RP) só no livro/hub e em tooltip. Ícone de período (amanhecer/dia/entardecer/noite) em SVG de traço, sem emoji.
- Eventos: `viccs:core:clockSync` (servidor→cliente, âncora+taxa), `viccs:core:clockPhase` (mudança de período, para sistemas de aula/toque de recolher reagirem no servidor — a HUD só reflete).

### 3.2 Contenção e modos de HUD

- Três densidades por jogador: Completa (atual), Contida (sem fileira de dicas, bússola só com alvo/marcadores, cartão de missão recolhido a uma linha), Mínima (vitais + voz + relógio). Troca rápida por tecla configurável e persistência junto do layout (ver `configuracoes-chat-voz.md`).
- Dicas de tecla: aparecem nas primeiras sessões e somem por uso (contador local) ou de imediato no modo contido. Nunca somem sem caminho de volta nas configurações.
- Barras estáveis e cheias esmaecem para opacidade baixa; qualquer queda, dano ou estado crítico restaura opacidade total com transição suave. Vida e voz nunca somem por completo.
- Painéis abertos definem o que recua: inventário/livro escondem barras e bússola, mantêm minimapa opcional; mapa esconde tudo exceto relógio. Uma tabela única de visibilidade por contexto no cliente, sem cada painel improvisar.

### 3.3 Necessidades: acabamento

- Manter o modelo do `viccs-needs` (decaimento, escudo por saciedade, mana penalizada, dano por inanição). Ajustes de comunicação: limiares com ícone pulsante discreto e som one-shot opcional ao entrar em crítico (respeitando cooldown já existente), e previsão simples no hub ("sede crítica em ~X min" pelo decaimento atual).
- Fôlego (se aprovado): vital 0–100 no `viccs-needs`, drena correndo/nadando, regenera parado/andando, sem fôlego = sem correr (não dano). Barra fina sob a vida, só visível abaixo de 100% ou em uso. Servidor valida movimento? Não — fôlego é ritmo, não anti-cheat; servidor guarda o valor e o cliente reporta esforço com teto de taxa validado.
- Sono é decisão de design maior (ciclo de descanso em dormitório); não entra sem regra de RP aprovada. Registrar como questão aberta, não implementar por inércia.

### 3.4 Voz: indicador completo

- Pílula de voz com três leituras: alcance atual (nome + metros), transmitindo (equalizador animado + anel), mudo/sem microfone (ícone cortado + motivo curto). Trocar alcance mostra confirmação breve no centro inferior e some.
- Pontinhos de alcance (1/2/3) como leitura rápida além do texto, úteis em tela pequena.
- Quem fala perto: indicador no nametag do falante (já previsto `showNametagIndicator`), sem lista de falantes ocupando a tela. Em modo contido, só nametag; na completa, também nome breve no canto.
- Eventos existentes bastam (`viccs:ui:voice:state`, `peerTalking`); acrescentar `viccs:ui:voice:transmitting` local (cliente→HUD, sem ir ao servidor) para latência zero do equalizador.

### 3.5 Minimapa

- Opção circular/quadrado e tamanho (P/M/G) por jogador, reaproveitando o mesmo canvas/radar e a projeção do mapa-múndi. Moldura dourada fina, norte fixo ou rotativo por configuração.
- Marcadores com teto e prioridade (alvo de missão > jogador próximo > NPC > ponto de interesse), para o minimapa não virar confete em área cheia. Bússola e minimapa compartilham a mesma fonte de marcadores.

## 4. Migrations incrementais

- **viccs-ui v3** (compartilhada com inventário, coordenar numeração): colunas em `viccs_hud_layouts` ou tabela `viccs_player_hud_prefs` — densidade, formato/tamanho do minimapa, norte rotativo, mostrar relógio/percentuais. Preferência é do jogador (conta), não do personagem, quando a conta tiver vários personagens — decidir com `identidade-personagem.md` e manter consistente.
- **viccs-needs v-next** (se fôlego aprovado): coluna `stamina` na tabela de necessidades com padrão 100; migration aditiva, sem reescrever linhas.
- Relógio não precisa de tabela nova se a âncora viver na config/estado do servidor; se a Season pausar/avançar manualmente, persistir âncora em tabela de estado do `viccs-core` com migration própria.

Toda migration aditiva e idempotente no padrão `mysql.migrate`, com fallback em memória.

## 5. Assets nativos HL (conforme guias do repo)

- Ícones de vital/voz/relógio: SVG de traço próprio na IDV (como `ui/assets/hud/vital-*.svg` e `action-*.svg` atuais) ou PNG nativo extraído via FModel (`Phoenix/Content/UI/HUD/...`, `UI/Icons/...`) quando existir equivalente oficial. Sem emoji em nenhum estado.
- Brasão da casa no centro das barras: emblemas já compartilhados em `viccs-ui/ui/assets/emblemas/`, tingidos pelo tema da casa.
- Sons de alerta/consumo: Wwise one-shot via `hmp-audio`, curtos e raros; alerta crítico não pode virar loop.
- Nenhum asset de mundo novo é necessário para HUD; minimapa continua ilustrado/radar em canvas 2D (CEF sem GPU), sem captura 3D pesada por padrão (`useMapCapture` segue desligado salvo prova de performance).

## 6. UI na Nova IDV e regras do ArcaneMP

- Base `#0A0808`, ouro `#D89B35`/`#F5D276`, Cinzel para títulos/relógio se houver rótulo, Plus Jakarta Sans para texto, números tabulares para hora e percentuais. Tema por casa tinge brasão, barras de mana/escudo e anel de voz; vida/fome/sede mantêm cor semântica própria e legível nos quatro temas.
- HUD é view **sem foco**: nunca captura teclado/mouse; painéis focados por cima dela seguem a regra das docs (view focada recebe tudo, inclusive Esc, e keybinds não disparam). Fechar painel devolve o mundo sem tocar na HUD.
- CEF sem GPU: canvas do minimapa/radar com taxa limitada (poll atual de 1800 ms para dados, desenho só quando muda), animações só em `transform`/`opacity`, nada de blur grande animado. Arquivos em `files` do manifest, servidos por `fw://resources/viccs-ui/ui/hud/...`.
- Atualização de vitais por evento quando muda + poll leve de segurança (220 ms atual é teto, não meta): barra não precisa de 60 fps, precisa não mentir.

## 7. Riscos e bugs prováveis

- **Relógio divergente**: interpolar sem ressincronizar faz cada jogador viver uma hora. Âncora do servidor + correção suave (acelerar/frear, nunca saltar para trás na tela).
- **HUD que mente**: barra otimista no cliente divergindo do servidor em dano/consumo. Cliente desenha o último estado do servidor; animação interpola entre estados, não inventa valor.
- **Contenção que esconde perigo**: esmaecer barra cheia é seguro; esmaecer estado crítico, nunca. Crítico sempre opacidade total + ícone.
- **Voz transmitindo sem saber**: PTT preso ou atividade de voz aberta sem indicador claro é problema de privacidade. Estado de transmissão sempre visível, inclusive em modo mínimo.
- **Custo de canvas**: radar + bússola + nametags redesenhando juntos derrubam o CEF. Um loop de desenho, taxa por elemento, pausa total com painel de tela cheia.
- **Fôlego como punição**: dreno rápido demais transforma deslocamento em frustração. Começar generoso, medir, apertar depois se preciso.

## 8. Critérios de aceite

- [ ] Relógio RP igual para dois jogadores lado a lado após 30 min de sessão, sem saltos visíveis; data da Season correta no livro.
- [ ] Modos Completa/Contida/Mínima trocam por tecla e persistem ao relogar; nenhum modo esconde vida, transmissão de voz ou estado crítico.
- [ ] Trocar alcance de voz mostra nome+metros+pontinhos e confirmação breve; falar anima o equalizador sem atraso perceptível; mudo mostra motivo.
- [ ] Fome/sede críticas alertam uma vez por cooldown, com ícone e (se ligado) som curto; hub mostra previsão de tempo até crítico.
- [ ] Minimapa circular/quadrado e tamanhos funcionam com os mesmos marcadores da bússola, sem duplicar fonte de dados.
- [ ] Abrir inventário/livro/mapa recua a HUD conforme a tabela de contextos e fechar restaura exatamente o estado anterior.
- [ ] HUD aberta por 1 h não acumula listeners nem degrada FPS de forma crescente.

## 9. Prompt para o Antigravity

```text
Contexto: Accio Roleplay (Hogwarts Legacy RP no ArcaneMP). Leia antes de codar:
- server/resources/viccs-ui/ui/hud/ e config/default.json (hud, voice)
- server/resources/viccs-ui/server/voice.js
- server/resources/viccs-needs/ (service, config)
- .agent/skills/visual-consistency-and-magic-motion.md
- Docs oficiais: https://docs.arcane.mp (Web views, HUD)
- Este arquivo: sistemas-futuros/hud-necessidades-voz.md

Tarefa: evoluir a HUD existente, sem reconstruir:
1) Relógio RP server-authoritative no viccs-core (âncora+taxa, interpolação no
   cliente, evento viccs:core:clockSync), hora discreta no cartão de canto.
2) Densidades Completa/Contida/Mínima com persistência, dicas que somem por
   uso, barras cheias esmaecidas e críticos sempre visíveis.
3) Pílula de voz completa: alcance (nome/metros/pontinhos), transmitindo em
   tempo real, mudo com motivo; nametag de quem fala.
4) Minimapa circular como opção + tamanhos, mesma fonte de marcadores da
   bússola. Fôlego só se eu aprovar à parte.
HUD sem foco; painéis focados seguem as docs (Esc preso na view, keybinds não
disparam). CEF sem GPU: canvas com taxa limitada, animar transform/opacity.
Nova IDV: #0A0808, ouro #D89B35/#F5D276, Cinzel + Plus Jakarta Sans, sem
emoji, tema por casa. Migrations aditivas no padrão mysql.migrate.
Entregue em etapas com teste manual descrito por etapa.
```
