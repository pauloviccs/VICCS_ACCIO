# Checklist de aceite — Gringottes · Baú e Conta por Personagem

> Aceite em jogo pelo Paulo, em 1360×768 e 1920×1080, depois da implementação em swarm.
> Destino no repositório: `.agent/implementation-plans/gringottes/checklist-aceite-gringottes.md`
> Marcar cada item também no dashboard do projeto (aba Gringottes e Testes de Fases).

**Palavras de precisão: character-bound storage, atomic transfer, invariant.**

## Antes de começar

- [ ] Wave do Gringottes deployada na VPS e pacote baixável com HTTP 200 e hash conferido
- [ ] Personagem de teste sem conta em Gringottes e um segundo personagem do mesmo jogador
- [ ] Itens variados na mochila: pilha grande, item com durabilidade, item de quest, item vinculado
- [ ] Cristais suficientes para uma expansão e, depois, saldo insuficiente de propósito

## Abertura da conta (Frente A)

- [ ] Sem conta, o Cofre do ESC e qualquer atalho não abrem baú nenhum e ensinam o caminho
- [ ] Chegar a Gringottes pelo blip de banco e encontrar o NPC banqueiro no lugar
- [ ] Primeira conversa explica capacidade, regras e expansão em PT-BR, sem prometer o que não existe
- [ ] Abrir a conta mostra 300 de capacidade inicial
- [ ] Falar com o NPC de novo abre o baú direto, sem criar segunda conta nem apagar nada
- [ ] O segundo personagem não enxerga a conta nem o conteúdo do primeiro

## Depositar e retirar (Frentes B e D)

- [ ] Depositar por arrastar e soltar e por clique, com ícone original HL e nome legível
- [ ] Retirar pelos mesmos gestos, item volta íntegro para a mochila (quantidade e durabilidade)
- [ ] Pilha ocupa o espaço combinado na decisão de unidade, sem contar duas vezes
- [ ] Busca, filtros e ordenação funcionam com o baú cheio de itens diferentes
- [ ] Capacidade sempre visível (usado de total) e atualiza na hora a cada movimentação
- [ ] Encher o baú até o limite: o próximo depósito recusa com motivo em PT-BR e nada muda
- [ ] Item não permitido recusa com motivo, sem sumir da mochila
- [ ] Desconectar no meio de um depósito e relogar: item em um lugar só, nunca nos dois, nunca em nenhum
- [ ] Longe de Gringottes, movimentação recusada com motivo (se o acesso for só presencial)
- [ ] Interface sem texto truncado, modal sem quebrar nem sobrepor, nas duas resoluções

## Capacidade e expansão (Frentes C e E)

- [ ] Subir de nível cruzando um degrau libera +100 na hora e avisa o jogador
- [ ] Editar base, degraus ou expansão no painel reflete no baú sem reiniciar o servidor
- [ ] Comprar expansão debita Cristais uma vez, soma capacidade na hora e aparece no extrato
- [ ] Sem saldo, a compra recusa sem debitar nada; no teto de compras, idem
- [ ] Cristais nunca viram Galeões em nenhum caminho da compra

## Morte, relog e exclusão (Frente F)

- [ ] Morrer com o baú cheio: conteúdo intacto ao voltar, item por item
- [ ] Desmaiar idem, sem tocar no cofre
- [ ] Relogar e reiniciar o servidor: conta, conteúdo e capacidade exatamente como estavam
- [ ] Excluir o personagem de teste avisa antes que a conta e o conteúdo de Gringottes vão junto
- [ ] Depois da exclusão, nenhum resíduo da conta aparece para o jogador nem no banco de dados
- [ ] O outro personagem do mesmo jogador segue com o baú dele intacto

## Fechamento

- [ ] Suítes do servidor verdes e boot limpo registrados na devolutiva
- [ ] QA somente leitura sem bloqueador em aberto
- [ ] Logs de cliente e servidor do reteste enviados para análise, com o relógio da VPS
      convertido (Pacific, somar 5h)
- [ ] Regras e frentes marcadas como validadas na aba Gringottes do dashboard
