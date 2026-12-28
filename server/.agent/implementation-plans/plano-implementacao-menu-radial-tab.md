# Plano de implementação — Menu radial no TAB (Accio)

## Objetivo

Segurar TAB abre menu radial de 8 slots; soltar usa; ESC ou soltar no centro cancela; teclas 1-8 selecionam com o radial aberto. Slots fixos: varinha (sacar/guardar), vassoura, montaria. Slots livres (5): itens/consumíveis equipados pelo jogador.

Inspiração: TAB da Chronix (imagem de referência do Paulo, 2026-12-27). Visual Accio bordô/ouro HBO, não o verde da referência.

## Princípio de arquitetura (regra do Paulo)

O radial se comunica 100% com os outros scripts, mantendo o ecossistema entre resources:

- **Sem estado duplicado:** o radial não guarda item, quantidade nem efeito. Lê do inventário, pede uso pelo contrato existente, reflete o resultado.
- **Única persistência nova:** mapeamento slot livre → item escolhido, por personagem, validado no servidor contra o inventário real a cada abertura/uso.
- **Só contrato:** exports e eventos entre resources. Proibido ler arquivo, tabela ou variável interna de outro resource. Contrato que faltar nasce no resource dono, pequeno e testado.
- **Servidor é a autoridade:** cliente só pede; quem valida posse, quantidade, cooldown e efeito é o resource dono. Recusa com reason distinguível e log `[viccs-radial][use]`.

## Contexto verificado (repo, HEAD efa9c30)

| Sistema | Dono | Contrato atual |
| --- | --- | --- |
| Inventário | viccs-ui | export `inventoryGrid`; eventos `viccs:inventory:grid:state`, `viccs:inventory:consumed`, `viccs:inventory:consumeFx`; ação `viccs:inventory:grid:action` |
| Varinha | viccs-ui | export `wand`; toggle F5 (`wandToggleKey`), FSM anti-`bt_revert` resolvida |
| Necessidades | viccs-needs | export `needs` |
| Feitiços/aprendidos | viccs-spells | export `spells` |
| Ecossistema | viccs-core | exports `ecosystem`/`bridge` |
| Voz/PTT | viccs-voice | TAB na lista de conflitos do PTT configurável |
| Contextos do TAB | viccs-builder, viccs-zones | TAB usado em contexto; radial não abre nesses contextos |

Decisões relacionadas já fechadas:

- Sem conjuntos de feitiços (Paulo, 2026-12-27): qualquer feitiço aprendido é usável fora dos 4 slots rápidos; TAB livre para o radial.
- Calibrável/conjurável por voz = aprendido, não equipado (prompt separado, entra antes do deploy do pacote 10d).

## Perguntas abertas (resolver na Fase 0, antes de código)

1. **Vassoura/montaria:** existe contrato nativo chamável no ArcaneMP? Verificar docs.arcane.mp e repos upstream. Se não existir, slot nasce reservado/desabilitado com indicação honesta; nada de fingir funcionamento.
2. **Uso de consumível por itemId fora da grade:** o `inventoryGrid` já expõe isso ou precisa de export novo no viccs-ui?
3. **Onde mora o radial:** módulo novo dentro do viccs-ui (preferência) ou resource próprio com justificativa clara.
4. **Equipar slot livre:** fluxo pelo inventário existente (arrastar/marcar) sem UI paralela de inventário.

## Fases

### Fase 0 — Plano confirmado, nenhum código

- [ ] Ler contratos reais listados acima e confirmar assinaturas.
- [ ] Verificar doc/upstream do ArcaneMP sobre vassoura/montaria e registrar a resposta aqui.
- [ ] Fechar as 4 perguntas abertas e atualizar este plano.
- [ ] Paulo aprova o plano antes da Fase 1.

- Aceite: plano atualizado com contratos nomeados (arquivo/função) e nenhuma pergunta aberta sem dono.

### Fase 1 — Contratos que faltam (nos resources donos)

- [ ] Export de uso de consumível por itemId no viccs-ui, se a Fase 0 confirmar a falta, com teste.
- [ ] Leitura de estado para o radial (itens equipáveis, quantidades) pelo contrato, sem acesso interno.

- Aceite: testes dos contratos novos verdes; nenhum comportamento existente alterado.

### Fase 2 — Servidor do radial

- [ ] Persistência do mapeamento slot livre → item, por personagem.
- [ ] Validação no servidor a cada abertura/uso contra o inventário real.
- [ ] Logs estruturados `[viccs-radial][use]` com reason distinguível em recusa.

- Aceite: teste de slot apontando para item inexistente recusado sem efeito; mapeamento sobrevive a relog.

### Fase 3 — Cliente e interação

- [ ] Segurar TAB abre, mouse aponta, soltar usa; centro/ESC cancela; 1-8 seleciona.
- [ ] Não abre nos contextos de builder/zones; não interfere no PTT configurável nem no F5.
- [ ] Varinha pelo radial e pelo F5 alternam o mesmo estado, sem bt\_revert.

- Aceite: testes de interação/cancelamento; nenhum travamento de controles.

### Fase 4 — UI bordô/ouro

- [ ] Identidade HBO bordô/ouro, ícones reais, quantidade em consumível, slot vazio com "+".
- [ ] Nome do item no centro sem truncar; sem emojis no front-end.
- [ ] Screenshots em 1920x1080, 1360x768, 1024x768 sem quebra/overlap/vazamento.

- Aceite: screenshots aprovadas pelo Paulo.

### Fase 5 — Integração e pacote

- [ ] Suíte completa verde (base 386/386 + novos; reportar total).
- [ ] Pacote gerado e auditado no padrão 10b/10c/10d (hash, rollback preservado), sem publicar.
- [ ] Checklist de reteste dirigido em jogo entregue na devolutiva.

- Aceite: reteste do Paulo em jogo; publicação só com autorização dele.

## Fora de escopo

- Conjuntos/loadouts de feitiços (aposentados).
- Radial de feitiços: o radial é de itens; feitiço fora dos slots se conjura por voz.
- Qualquer mudança nos 4 slots rápidos (1-4), no PTT ou no F5.
- Trello, Notion, dashboard e espelhamento: burocracia fora do Antigravity, feita depois pela Gatilherma.

## Riscos conhecidos

- TAB é tecla disputada: PTT configurável, builder e zones precisam de teste de não-interferência em toda fase que tocar input.
- Vassoura/montaria podem não ter contrato nativo; o plano assume slot reservado até prova em contrário.
- UI em CEF: validar nas três resoluções antes de declarar pronto; screenshot headless não substitui o reteste em jogo.