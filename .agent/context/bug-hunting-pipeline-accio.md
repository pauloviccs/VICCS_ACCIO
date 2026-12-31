# Bug hunting no Accio — como transformar relato + logs em correção

Modelo de trabalho Paulo + Gatilherma + Antigravity (swarm), a partir dos testes em equipe de 2026-12-20.

## Princípio
Relato cru do jogador não é bug report fraco: é sintoma observado. O trabalho de transformar sintoma em causa é nosso, não de quem testou. Texto simples + logs correlacionados é suficiente para montar contexto essencial; vídeo e imagem aceleram, mas não são pré-requisito.

## Fontes, em ordem de valor
1. **Relato cru** — o que a pessoa viu, onde, quando, com quem. Guardar verbatim, sem corrigir a linguagem dela.
2. **Server log da janela do teste** — fonte da verdade do estado compartilhado.
3. **Client logs de cada tester** — divergência entre clientes é o próprio sintoma em bugs de replicação.
4. **Vídeo/imagem quando existir** — evidência visual, timestamps para cruzar com log.
5. **Código e docs do ArcaneMP** — hipótese de causa só depois de cruzar 1–3.

## Pipeline
1. **Ingestão (Gatilherma):** cada relato vira um card de bug com: sintoma verbatim, quem viu, onde (mapa/zona), quando (janela de horário), quem mais estava, o que funcionava ao mesmo tempo (ouvir voz e ver efeitos enquanto a aparência estava invisível é dado, não detalhe).
2. **Correlação de logs (frente própria, somente leitura):** alinhar server log e client logs pela janela; marcar divergências entre clientes, erros, warnings de replicação/spawn/aparência, e o que o servidor acreditava ser verdade.
3. **Classificação:** severidade (bloqueia jogar / quebra imersão / cosmético), camada provável (replicação de aparência, UI, input, economia, mundo), e palavra de precisão do glossário quando couber (ex.: liveness, linearizability, graceful degradation, input buffering).
4. **Agrupamento para swarm:** bugs da mesma camada e de arquivos disjuntos viram frentes paralelas; bugs que tocam os mesmos arquivos vão em sequência dentro da mesma frente. Um integrador, QA somente leitura.
5. **Prompt por frente:** sintoma + evidência de log citada (linha/horário) + hipótese a confirmar ou refutar + invariante que não pode quebrar + critério de aceite verificável + teste de regressão/property test para o bug não voltar.
6. **Verificação empírica:** correção só fecha com prova: teste automatizado quando der, ou reteste em equipe com o mesmo cenário (mesmo mapa, mesmo número de jogadores) e logs novos limpos na janela.
7. **Registro:** resultado entra no placar do dia (tempo, conflitos, retrabalho, notas do QA) e bug corrigido vira item de changelog em linguagem de jogador quando for publicado.

## Template de entrada (colar como vier)
```
BUG: <relato cru, nas palavras de quem viu>
QUEM VIU: <nome/personagem>
ONDE: <mapa/zona>
QUANDO: <data e hora aproximada>
QUEM MAIS ESTAVA: <nomes>
O QUE FUNCIONAVA: <voz, efeitos, chat, movimento...>
MÍDIA: <link ou "sem vídeo">
LOGS: <arquivos anexados ou caminho>
```

## Exemplos de ontem, já classificados
- **Aparência invisível no mapa de Londres (Beco Diagonal):** jogadores não se viam, mas se ouviam e viam efeitos de feitiço; cada cliente via um subconjunto diferente dos outros. Leitura: camada de replicação/spawn de aparência, não de presença nem de voz. Palavras: linearizability (todos os clientes deveriam convergir para o mesmo estado), liveness (aparência eventualmente aparece). Evidência decisiva: comparar os 4 client logs com o server log na mesma janela.
- **Slot 5 da interface de feitiços não funciona:** sintoma sem causa conhecida. Leitura: camada de UI/input. Palavras: input buffering, information scent. Evidência decisiva: client log ao tentar equipar/usar o slot 5 e o estado do Grimório naquele personagem.
