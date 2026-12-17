# Prompt de Entrega ao Antigravity — Unificação da IDV + Notícias & Cristais (ACCIO Roleplay)

> Como usar: cole este prompt inteiro como primeira mensagem da tarefa no Antigravity.
> Modelos previstos: Gemini 4 Carbon em High com Orchestrator (orquestração, decomposição
> em fases e revisão cruzada) e Gemini 4 Hydrogen em High (execução e revisão de código).
> Repositório: VICCS_ACCIO, raiz local C:\Games\VICCS_Accio_HL_Server.
> Estado de referência: commit 4010633, pacote 1.82.2.0.0.8c, launcher 0.0.4.a.
> Se o estado real do repositório divergir disso, pare, reporte a divergência e só
> continue depois de confirmar qual é a base correta. Nunca presuma.

## 1. Missão

Executar, na ordem e sem pular fases, os documentos que estão em
.agent/implementation-plans/:

1. plano-unificacao-identidade-visual.md — fases de código da unificação visual
   (tokens, tipografia, hex hardcoded, wall do admin, espaçamento, contexto).
2. decisoes-noticias-cristais-launcher.md — aba de Notícias no website, currency
   premium Cristais e modal de notícias + saldo no launcher, com temas por casa.
3. atualizacao-contexto-agent.md — correção dos arquivos de contexto da .agent
   (executar na fase final do plano, nunca antes do código que ela documenta).
4. prompt-auto-update-launcher.md — implementação do sistema de auto-update ao launcher.
5. contexto-auto-update-launcher.md

O objetivo é propagar a Nova IDV ACCIO (já aplicada no website: base #0A0808,
bordô #2B080A, ouro #D89B35/#F5D276, Cinzel + Plus Jakarta Sans + EB Garamond
para cartas) para a UI in-game (CEF) e para o launcher, e entregar Notícias &
Cristais sincronizados entre website, Supabase, launcher e servidor — sem quebrar
absolutamente nada dos sistemas e do back-end existentes.

## 2. Fontes de verdade (nesta ordem, em caso de conflito)

1. Documentação oficial do ArcaneMP (<https://docs.arcane.mp>) para tudo que envolve
   framework, CEF/web views, resources, eventos e AvatarPreview. Ela vence este prompt.
2. .agent/global-rules/rules.md (regras absolutas do projeto, incluindo a §11 de
   empacotamento/versionamento para a VPS) e .agent/guidelines/ui_ux.md já atualizado.
3. website/src/index.css para os valores oficiais da Nova IDV ACCIO.
4. Os três documentos de .agent/implementation-plans/ citados acima.
5. O código atual do repositório. Arquivos de contexto que ainda citem a IDV antiga
   (azul-noite #090e17, ouro pálido #c9b07a, Marcellus/Source Sans) estão
   desatualizados e NÃO são referência visual.

## 3. Invariantes — o que NÃO pode quebrar (regra máxima desta tarefa)

- Back-end intocado salvo onde o plano manda: nenhuma mudança em lógica de gameplay,
  economia de Galeões, banco do servidor, autenticação, whitelist, tickets de entrada
  ou sincronização de mods/resources. Server-authoritative sempre: o client solicita,
  o servidor valida.
- Contratos preservados: nomes e payloads de eventos (namespace viccs:{resource}:{ação}),
  callEvent/Web.emit do CEF, comandos Tauri do launcher e RPCs do Supabase existentes
  não mudam de assinatura. Campo novo só aditivo e opcional, com fallback.
- Cristais: saldo da conta (não do personagem), ledger com cada crédito/débito,
  crédito de compra idempotente (webhook repetido não credita duas vezes), regras de
  acesso do Supabase impedindo o cliente de alterar o próprio saldo, gasto validado
  pelo servidor. Cristais NUNCA convertem em Galeões. Pacotes, preços e meio de
  pagamento estão em aberto: não invente valores nem provedor; deixe a estrutura
  pronta e sinalizada para o Paulo definir.
- Temas por casa do launcher e do CEF ([data-house-theme]) continuam funcionando e
  se estendem ao modal novo. Personagem sem casa usa o ouro padrão.
- Contenção de UI (regra do Paulo): nenhum modal quebra, dá overlap ou vaza texto
  para fora do elemento, em nenhuma largura. Overflow controlado com scroll interno,
  quebra de palavras/caminhos longos, tamanhos máximos e teste em largura estreita.
- CEF sem GPU/WebGL; foco captura input e ESC sempre fecha liberando o input;
  arquivos novos de UI dentro do files do manifesto do resource; backdrop de
  AvatarPreview/CreatorPreview atualizado junto da paleta, com match: true.
- Nenhum segredo no código, nos commits ou nos pacotes: senhas, tokens, chaves e os
  arquivos privados listados na §11 das regras globais ficam fora de tudo que for
  gerado. Se encontrar segredo exposto, não o copie nem o repita no relatório;
  apenas sinalize o arquivo.
- Nada de refatoração oportunista: diff mínimo por fase, sem renomear arquivos,
  sem trocar biblioteca, sem formatar o que não foi tocado.

## 4. Como trabalhar (Carbon High + Orchestrator / Hydrogen High)

- Orchestrator: decomponha a tarefa nas fases dos documentos, uma por vez, na ordem.
  Nunca execute duas fases em paralelo sobre os mesmos arquivos. Ao fim de cada fase,
  faça uma revisão cruzada (o outro modelo revisa o diff) antes de avançar.
- Antes de editar qualquer arquivo, leia-o inteiro e liste no plano da fase: arquivos
  que serão tocados, o que muda em cada um e como será verificado. Se um arquivo
  fora da lista precisar mudar, pare e justifique antes.
- Linha de base primeiro (Fase 0 do plano): registrar commit, rodar os testes
  existentes e anotar o resultado, tirar screenshots de referência. Nenhuma fase pode
  piorar a linha de base; se piorar, reverta a fase e reporte.
- Uma fase por commit, mensagem citando a fase. Nunca misture troca de identidade
  com mudança de comportamento, nem código com a atualização de contexto da .agent.
- Verificação obrigatória por fase: testes do resource/frente tocada, grep de
  conferência dos valores antigos, build da frente (website/launcher) quando aplicável
  e conferência visual nas telas alteradas, incluindo personagem de outra casa e
  largura estreita. Declare explicitamente o que foi verificado e o que só o Paulo
  pode validar em jogo.
- Se algo estiver ambíguo ou faltar decisão (preço, provedor de pagamento, texto de
  notícia), não invente: implemente o restante, deixe o ponto isolado e marcado como
  pendente de decisão no relatório final.

## 5. Finalização obrigatória (só depois de todas as fases aprovadas)

### 5.1 Nova versão para a VPS em .agent\vps\updates (local, no projeto)

Seguir a §11 de .agent/global-rules/rules.md à risca:

- Criar a nova pasta cumulativa em C:\Games\VICCS_Accio_HL_Server\.agent\vps\updates\<versao>,
  incrementando o sufixo da sequência atual baseada na versão do ArcaneMP
  (última conhecida: 1.82.2.0.0.8c; a próxima segue o sufixo alfabético, ex.: 8d —
  confirme a maior pasta existente antes de nomear, nunca sobrescreva uma versão).
- Copiar para .agent/vps/updates/<versao>/server/ apenas os arquivos seguros
  necessários à VPS (scripts de inicialização, server.json, data/ públicos e
  .example.json, resources ativos), excluindo node_modules, test/, *.test.js,
  .agent/, .packages/, logs e credenciais sensíveis (hmp-mysql.json,
  hmp-webhooks.json, viccs-characters.json, viccs-core.json, viccs-admin-blips.json).
- Gerar server.zip na pasta da versão, com raiz server/ e 0 divergências de SHA-256
  em relação à pasta server/ gerada, e o arquivo
  INSTRUCOES_DEPLOY_VPS_<versao>.md com resumo das mudanças, contagens de verificação
  (arquivos, testes, hashes) e instruções de extração na VPS, no padrão das versões
  anteriores. Não apague nem altere pastas de versões anteriores: são histórico.

### 5.2 Website: commit na subtree (deploy automático na Vercel)

- Se qualquer arquivo de website/ mudou, ao final faça o commit no monorepo e o push
  da subtree para o repositório do website (accio_rp_website), que dispara o deploy
  automático na Vercel. Confirme o nome do remote com git remote -v antes; o fluxo
  conhecido do projeto é git subtree push --prefix=website <remote-do-website> main.
  Nunca use --force. Se a subtree divergir, pare e reporte em vez de forçar.
- Registre no relatório: hash do commit do monorepo, hash do push da subtree e a
  confirmação de que o deploy da Vercel foi disparado (ou o que falta para confirmar).

### 5.3 Launcher: novo instalável .exe + arquivos na pasta de updates da VPS

- Se o launcher mudou, incremente a versão de forma consistente em todos os lugares
  (launcher/package.json version e displayVersion, launcher/src-tauri/tauri.conf.json,
  launcher/src-tauri/Cargo.toml e a constante de versão no código Rust), seguindo o
  padrão atual (0.0.4.a → próximo sufixo).
- Build do instalável: em launcher/, npm run tauri:build (gera o .exe NSIS).
  Regenere o manifesto com npm run manifest e confira installerUrl e installerSha256.
- Copie para a pasta da nova versão em .agent/vps/updates/<versao>/launcher/:
  o instalável .exe gerado, o manifest.json atualizado e um arquivo de notas da
  versão do launcher (o que mudou, versão anterior → nova, SHA-256 do instalável).
  Esses são os arquivos que sobem para a VPS (CDN) e alimentam o manifesto no
  Supabase (accio_settings.launcher_manifest) — indique no relatório exatamente o
  que o Paulo precisa publicar e onde, sem publicar nada por conta própria.

## 6. Relatório final (formato obrigatório)

Entregue um relatório único contendo: fases executadas com hash de cada commit;
arquivos tocados por fase; testes rodados e resultado comparado à linha de base;
greps de conferência e resultado; screenshots antes/depois ou a lista do que o Paulo
deve validar em jogo; pasta da nova versão criada em .agent/vps/updates com
contagens e SHA-256 do server.zip; commits da subtree do website e estado do deploy
na Vercel (se aplicável); versão nova do launcher, caminho do .exe buildado e dos
arquivos copiados para a pasta de updates (se aplicável); pendências e decisões em
aberto, sem valores inventados. Se qualquer item não foi feito, diga explicitamente
que não foi feito e por quê — nunca reporte como concluído o que não foi verificado.
