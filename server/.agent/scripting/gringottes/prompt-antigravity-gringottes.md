# Prompt de implementação — Gringottes · Baú e Conta por Personagem

> Pronto para colar no Antigravity. Destino no repositório:
> `.agent/implementation-plans/gringottes/prompt-antigravity-gringottes.md`
> Contexto e plano completos na mesma pasta: `contexto-gringottes.md` e
> `plano-implementacao-gringottes.md`. Se os arquivos ainda não estiverem no repositório,
> extraia o pacote `gringottes.zip` do dashboard na raiz do projeto antes de colar o prompt.

## Prompt principal — colar no Antigravity

```text
Palavras de precisão: character-bound storage, atomic transfer, invariant.

Implemente o sistema de Baú / Armazenamento / Conta por Personagem de Gringottes no Accio Roleplay, pelo plano em .agent/implementation-plans/gringottes/plano-implementacao-gringottes.md e pelo contexto em .agent/implementation-plans/gringottes/contexto-gringottes.md. Leia os dois inteiros antes de qualquer outra coisa.

Regras fechadas, não reabrir: Gringottes é o checkpoint do jogador; a conta começa com 300 de armazenamento e libera +100 três vezes até o nível 60, tudo configurável no painel de balanceamento; expansão de banco comprável com Cristais (conveniência, nunca poder, Cristais nunca convertem para Galeões); a conta só se abre indo até Gringottes e falando com o NPC, sem conta automática; conta unitária por personagem, baú, capacidade e expansões separados por personagem; ao morrer, tudo que está em Gringottes fica guardado e intacto; os itens de Gringottes apenas são deletados se o personagem dono da conta também for, sem expiração nem limpeza automática; uma conta só, sem estado duplicado com o Cofre do ESC da 12u e com o hmp-banking.

Fase 0 primeiro, somente leitura, zero código alterado. Prove contra o disco, com arquivo e linha: onde a conta mora sem duplicar estado (estender viccs-economy ou resource novo viccs-gringottes, com critério); como o inventário conta espaço, peso e pilha hoje (viccs-ui/server/inventory-grid-service.js, config/inventory-grid.default.json, patch local do hmp-inventory) e qual unidade a capacidade 300 usa; como o item é identificado e movido hoje e onde a transferência mochila e baú é atômica de verdade, inclusive com desconexão no meio; como Cristais debitam hoje (viccs-economy/server/crystals.js e RPCs) para a expansão debitar uma vez só, somar uma vez só e registrar no extrato; como a exclusão de personagem funciona hoje (viccs-characters) e onde o baú apaga junto, na mesma operação; como morte e desmaio tratam o inventário, provando que nenhum caminho alcança o baú; como o NPC banqueiro é criado e posicionado pelo viccs-builder e qual modelo de duende banqueiro existe nos assets HL originais; o que o Cofre do ESC já mostra e o que ele passaria a consultar. Cheque upstream do ArcaneMP antes de propor patch em hmp-*. Devolva relatório curto e denso com a prova, o desenho final de tabelas, eventos e config, e as decisões abertas com proposta fundamentada: níveis exatos dos degraus (proposta 20, 40 e 60), unidade da capacidade (proposta: mesma da mochila, pilha ocupa um espaço), tamanho, preço e teto da expansão com Cristais (não invente preço, é decisão de economia), acesso só presencial ou consulta pelo ESC (proposta: movimentação presencial, ESC só consulta), o que pode e o que não pode guardar, nome, modelo e posição do NPC. Pare e aguarde minha aprovação das decisões antes de codar.

Aprovadas as decisões, implemente em swarm com escopo exclusivo de arquivos por frente, integrador único e QA somente leitura: Frente A, conta e NPC banqueiro com diálogo de abertura em PT-BR, abertura única e blip de banco; Frente B, persistência do baú e transferência atômica validada no servidor, anti-dupe com desconexão e retry; Frente C, motor de capacidade 300 mais degraus mais expansões lido da config com hot-reload, aviso ao liberar degrau e compra de expansão com Cristais registrada no extrato; Frente D, interface do baú na identidade bordô e ouro, rica como o inventário, grade com ícones originais HL de nome raw, busca, filtros, ordenação, capacidade sempre visível, depositar e retirar com arrastar e soltar e clique, estados vazio, cheio e recusado em PT-BR dizendo o porquê; Frente E, seção de Gringottes no painel de balanceamento com base, degraus, tamanho, preço e teto da expansão, histórico, undo e RBAC, declarada no balance.manifest.json do resource dono; Frente F, ciclo de vida, morte e desmaio sem tocar no baú e exclusão do personagem apagando conta e conteúdo juntos, com aviso claro antes de confirmar. QA somente leitura caçando dupe, órfão, capacidade negativa, débito duplo, teste vacuously true e texto truncado, com parecer por severidade antes da integração.

Invariantes com teste automatizado na suíte do servidor, no padrão server/tests/fix-30*.test.js: sem dupe com desconexão e retry; sem capacidade negativa e sem depositar além do total; uma conta por personagem e nenhum vazamento entre personagens do mesmo jogador; morte e desmaio nunca tocam no cofre; exclusão do personagem apaga conta e conteúdo sem órfão nem ressurreição; expansão debita uma vez só, soma uma vez só e fica no extrato, e sem saldo ou no teto nada debita; capacidade recalcula certo ao subir de nível, editar a config e relogar. Suítes verdes e boot limpo.

Front-end premium, ícone original HL, zero texto truncado, modal sem quebrar nem sobrepor, sem backdrop-filter, sem emoji no front-end, PT-BR canônico. Assets HL originais (PNG, nome raw): C:\Ferramentas\FModel\Output\Exports\Phoenix\Content — procure ali antes de criar imagem/ícone; copie só o que o recurso usa, mantendo o nome raw.

Entrega no padrão do projeto: commit isolado, push sem force, pacote da próxima wave livre a partir de 1.20.3.0.0.12v auditado com zero segredo e arquivos gitignored conferidos, rollback pre_<wave>, manifest sem BOM, deploy na VPS na janela, virada no Supabase só após servidor rodando e pacote baixável HTTP 200 com hash conferido. Aceite em jogo em 1360x768 e 1920x1080 pelo checklist em .agent/implementation-plans/gringottes/checklist-aceite-gringottes.md. Sem burocracia dentro do Antigravity: Trello, Notion e dashboard são depois, fora daqui. Devolutiva curta e densa, com causa e prova por frente e checklist do que ficou pendente para meu reteste.
```

## Bloco de aprovação — colar depois que a Fase 0 voltar

```text
Palavras de precisão: character-bound storage, atomic transfer, invariant.

Aprovado. Inicie a implementação de Gringottes em swarm com escopo exclusivo de arquivos, integrador único e QA somente leitura, pelas decisões fechadas na Fase 0 e pelo plano em .agent/implementation-plans/gringottes/plano-implementacao-gringottes.md. Regras que não mudam: 300 de base, +100 três vezes até o nível 60 configurável, expansão com Cristais sem converter para Galeões, abertura só falando com o NPC em Gringottes, conta unitária por personagem, morte não toca no baú, conteúdo só apaga junto com o personagem, transferência atômica sem dupe e uma conta só sem estado duplicado com o Cofre do ESC e o hmp-banking.

Front-end premium, ícone original HL, zero texto truncado. Assets HL originais (PNG, nome raw): C:\Ferramentas\FModel\Output\Exports\Phoenix\Content — procure ali antes de criar imagem/ícone; copie só o que o recurso usa, mantendo o nome raw.

Commit isolado, push sem force, pacote auditado zero segredo, rollback pre_<wave>, deploy na VPS na janela, virada só após servidor rodando e pacote baixável HTTP 200 e hash, manifest sem BOM. Aceite em jogo em 1360x768 e 1920x1080 pelo checklist de aceite. Suítes verdes, boot limpo. Devolutiva curta e densa com causa por frente e checklist.
```
