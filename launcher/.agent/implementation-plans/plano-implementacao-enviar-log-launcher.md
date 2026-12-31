# Plano de implementação — Enviar log do cliente pelo launcher

## Contexto
Hoje o envio de log é manual: o usuário abre a pasta do cliente, acha `ArcaneMP.log` e posta em um canal do Discord. A feature automatiza esse fluxo dentro do launcher, na instalação selecionada, com título e descrição do problema.

## Fase 0 — Validação contra o disco (sem código)
1. Mapear onde o launcher guarda a instalação selecionada e onde ficam os logs do cliente nessa estrutura, incluindo rotação de arquivos e qual é o mais recente.
2. Mapear a tela de configurações atual e o ponto exato da seção "Suporte".
3. Mapear como o launcher já fala com serviços externos (Supabase, manifest, notícias) e qual canal seguro pode receber o envio sem embutir segredo no binário.
4. Confirmar limites do destino Discord: tamanho de anexo, formato de mensagem única com arquivo, e o que acontece acima do limite.
5. Retornar divergências deste plano com decisão fechada para cada uma e parar para aprovação.

## Fase 1 — Interface
- Seção "Suporte" nas configurações: "Enviar log do cliente" e "Abrir pasta de logs".
- Modal do formulário: título (100), descrição (500) com contador, resumo do que será enviado (arquivo, tamanho, data), botões Enviar e Cancelar.
- Estados: enviando com progresso, sucesso, erro com tentar de novo, espera de rate limit.
- IDV bordô/ouro, sem emoji, alvos >= 44px, sem quebra/overlap nas resoluções suportadas.

## Fase 2 — Coleta e preparo do log
- Localizar o log mais recente da instalação selecionada; se não existir, mensagem clara sem envio.
- Ler com segurança mesmo se o jogo tiver acabado de fechar; nunca travar o launcher.
- Redigir credenciais/tokens por padrão conhecido para [REDACTED].
- Compactar em .zip quando acima do limite; truncar pelas últimas linhas só como último recurso, declarando na mensagem.

## Fase 3 — Envio
- Uma única mensagem no canal de suporte: título, descrição, usuário da conta, versão do launcher, versão do cliente/pacote, data/hora e anexo.
- Canal de envio conforme aprovado na Fase 0, sem segredo em texto claro no binário.
- Rate limit local de 1 envio a cada 5 minutos; falha de rede não perde o texto digitado.

## Fase 4 — Testes e evidência
- Testes: log mais recente, formulário, redação, compactação/truncamento, rate limit, erro/retry.
- Suíte completa verde, build do launcher, screenshots do modal e dos estados.
- Checklist de reteste: enviar log real de teste e confirmar a mensagem única no Discord.

## Riscos
- Segredo embutido no binário vaza para qualquer usuário: mitigado pelo canal aprovado na Fase 0.
- Log com credencial do usuário: mitigado pela redação antes do envio.
- Spam no canal: mitigado por rate limit e descrição obrigatória.
- Arquivo grande demais: mitigado por zip e truncamento declarado.
