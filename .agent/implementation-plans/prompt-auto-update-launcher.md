# Prompt de Implementação — Auto-Update do Launcher ACCIO (plugin oficial do Tauri 2)

> Como usar: cole este prompt inteiro como primeira mensagem da tarefa no Antigravity,
> junto do arquivo contexto-auto-update-launcher.md (mesma pasta). Modelos previstos:
> Gemini 4 Carbon em High com Orchestrator e Gemini 4 Hydrogen em High.
> Repositório: VICCS_ACCIO, raiz local C:\Games\VICCS_Accio_HL_Server, launcher em launcher/.
> Estado de referência: commit 4010633, launcher 0.0.4.a. Se o estado real divergir,
> pare e reporte antes de editar qualquer arquivo.

## 1. Missão

Implementar o auto-update oficial do launcher migrando do atualizador caseiro atual
(launcher/src-tauri/src/updater.rs, manifesto HTTP + SHA-256 opcional) para o plugin
oficial updater do Tauri 2, com assinatura obrigatória e endpoint HTTPS, seguindo o
documento de contexto companheiro. A entrega é a versão-ponte: a primeira versão com
o plugin, ainda distribuída pelo mecanismo atual, já capaz de se atualizar sozinha
nas próximas releases.

## 2. Fontes de verdade (nesta ordem)

1. Documentação oficial do plugin updater do Tauri: https://tauri.app/plugin/updater/
   (assinatura, createUpdaterArtifacts, endpoints, latest.json, installMode).
2. contexto-auto-update-launcher.md (estado atual, lacunas, migração e aceite).
3. .agent/global-rules/rules.md (regras absolutas e §11 de empacotamento para a VPS)
   e .agent/guidelines/ui_ux.md (Nova IDV ACCIO, temas por casa, contenção de UI).
4. O código atual do launcher. Nada de presumir API do plugin de memória: confira
   nomes de comandos, permissões e formato do JSON na documentação oficial.

## 3. Invariantes — o que NÃO pode quebrar

- Login Discord/Supabase, personagens aprovados, temas por casa, sincronia de
  mods/runtime/resources pelo manifesto, Click-n-Play, logs e ajustes continuam
  exatamente como estão. O manifesto (CDN :27080 + fallback Supabase
  accio_settings.launcher_manifest) continua servindo mods/runtime; o auto-update
  novo usa endpoint próprio e não altera o formato do manifesto.
- O atualizador caseiro NÃO é removido nesta tarefa: ele entrega a versão-ponte para
  quem está na 0.0.4.a. Só sinalize no relatório quando ele poderá sair.
- Falha de update nunca bloqueia o Play nem o boot. Sem rede, sem endpoint ou com
  assinatura inválida, o launcher abre e joga normalmente, apenas sem atualizar.
- Contenção de UI: modal/aviso de update sem overlap, sem vazamento de texto, com
  progresso legível, na janela mínima atual (1060x660) e acima.
- Segredos fora do repositório: a chave privada de assinatura e a senha dela nunca
  são commitadas, logadas ou coladas em relatório. Se a chave ainda não existir,
  gere o par conforme a doc oficial, entregue a pública para o tauri.conf.json e
  instrua o Paulo sobre custódia/backup da privada antes de qualquer build de release.
  dangerousInsecureTransportProtocol é proibido neste projeto: endpoint só HTTPS.

## 4. Escopo de implementação (nesta ordem)

1. Linha de base: registrar commit, versões atuais (package.json, tauri.conf.json,
   Cargo.toml, displayVersion) e confirmar que npm run tauri:build gera o .exe hoje.
2. Dependências: adicionar tauri-plugin-updater (Rust) e @tauri-apps/plugin-updater
   (front) nas versões compatíveis com o Tauri 2 já usado; plugin process apenas se
   for usar relaunch(). Registrar o plugin em lib.rs e as permissões mínimas em
   src-tauri/capabilities/default.json (updater:default e, se aplicável,
   process:allow-restart), sem afrouxar o restante.
3. Configuração: bundle.createUpdaterArtifacts: true; plugins.updater.pubkey com o
   conteúdo da chave pública; endpoints com a URL HTTPS definida com o Paulo
   (recomendação do contexto: latest.json em GitHub Releases); windows.installMode
   passive, compatível com o NSIS currentUser atual.
4. Fluxo no front: checagem no boot sem bloquear a abertura; aviso reaproveitando a
   UI atual (TitleBar/Ajustes) com versão nova e notas; aplicar com progresso
   (Started/Progress/Finished), instalação e reabertura; erros tratados com mensagem
   clara e log via logger existente, sem expor detalhes internos ao jogador.
5. Versão-ponte: incrementar a versão de forma consistente em todos os lugares
   (semver cresce de verdade; displayVersion acompanha o padrão atual), build com
   as variáveis TAURI_SIGNING_PRIVATE_KEY e TAURI_SIGNING_PRIVATE_KEY_PASSWORD no
   ambiente (nunca em arquivo do repo), conferindo instalador NSIS + .sig gerados.
6. Publicação preparada (não publicar sem o Paulo): montar o latest.json no formato
   oficial (version semver, notes, pub_date RFC 3339, platforms.windows-x86_64 com
   url HTTPS e signature = conteúdo do .sig) e deixar instalador, .sig e latest.json
   prontos na pasta da nova versão em .agent/vps/updates/<versao>/launcher/, com
   instruções de publicação na ordem certa (artefato primeiro, latest.json por último)
   e de atualização do manifesto/Supabase para a versão-ponte chegar a quem está na
   versão atual.

## 5. Verificação obrigatória

- Build limpo do front (tsc + vite) e do Tauri, com artefatos listados e SHA-256.
- Teste de ponta a ponta local: instalar a versão-ponte, publicar uma versão de teste
  maior no endpoint de teste, e confirmar detecção, notas, download com progresso,
  instalação passive, reabertura na versão nova e preservação de settings/login/tema.
- Teste negativo: artefato adulterado ou .sig trocado é recusado e o launcher segue
  utilizável. Endpoint fora do ar: boot e Play normais.
- Regressão: manifesto de mods, sincronia, login e Click-n-Play conferidos após a
  mudança. Declare o que foi testado de verdade e o que depende do Paulo (chave,
  publicação, teste em outra máquina).

## 6. Finalização e relatório

- Nova pasta de versão em C:\Games\VICCS_Accio_HL_Server\.agent\vps\updates\<versao>
  seguindo a §11 das regras globais (sequência de sufixo atual, sem sobrescrever
  versões anteriores), com launcher/ contendo o .exe da versão-ponte, o .sig, o
  latest.json e as instruções de publicação/deploy.
- Se website/ mudar por algum motivo, commit na subtree do website ao final
  (deploy automático na Vercel), confirmando o remote antes e nunca usando --force.
- Relatório final: diff por arquivo, versões antes/depois, permissões adicionadas,
  endpoint configurado, onde a chave pública foi embutida (sem expor a privada),
  testes executados com resultado, artefatos e hashes, passo a passo do que o Paulo
  precisa publicar e em que ordem, e quando o atualizador caseiro poderá ser removido.
  Nada reportado como concluído sem ter sido verificado.
