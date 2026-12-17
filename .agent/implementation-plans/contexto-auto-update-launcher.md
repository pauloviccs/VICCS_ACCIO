# Contexto — Auto-Update do Launcher ACCIO (tarefa futura)

> **Para quem é este arquivo:** agentes do Google Antigravity (Gemini) no repositório
> VICCS_ACCIO, quando o Paulo pedir a implementação do auto-update do launcher.
> **Estado de referência:** commit 4010633, pacote 1.82.2.0.0.8c, launcher 0.0.4.a.
> **Prompt companheiro:** prompt-auto-update-launcher.md, nesta mesma pasta.
> **Fontes:** código atual do launcher + documentação oficial do plugin updater do
> Tauri (https://tauri.app/plugin/updater/, consultada em 17/12/2026).

---

## 1. O que já existe hoje (não partir do zero)

O launcher (Tauri 2 + React 19 + Vite, instalador NSIS currentUser, versão
0.0.4 / display 0.0.4.a) já tem um atualizador caseiro funcional:

- launcher/src-tauri/src/updater.rs: check_for_launcher_update lê o manifesto
  (launcher.installerUrl, installerSha256, releaseNotes) e, se githubRepo estiver
  preenchido, consulta releases do GitHub (tags launcher-v*) atrás de um .exe mais novo.
  download_and_run_installer baixa o instalador para a pasta updates do app data,
  confere o SHA-256 se ele estiver preenchido, executa o instalador e o app sai.
- Comandos Tauri check_launcher_update e install_launcher_update registrados em
  lib.rs; front-end chama via tauriBridge no boot e mostra o aviso na TitleBar e em
  Ajustes (SettingsStage), com botão de aplicar.
- Manifesto: launcher/manifest.json gerado por scripts/generate-manifest.mjs
  (npm run manifest), servido pela CDN da VPS na porta 27080, com fallback no
  Supabase (accio_settings.launcher_manifest). O manifesto também carrega mods,
  runtime do ArcaneMP e resources — o auto-update não pode quebrar esse papel.
- Versionamento do launcher: semver em package.json/tauri.conf.json/Cargo.toml
  (0.0.4) + displayVersion com sufixo de canal (0.0.4.a); comparação própria em
  updater.rs (a < b < rc < release).

## 2. Lacunas do atualizador caseiro (o motivo da tarefa)

1. **Transporte sem TLS:** installerUrl e CDN usam HTTP puro na VPS (:27080).
   Quem estiver no caminho da rede pode trocar o instalador.
2. **Integridade opcional:** se installerSha256 estiver vazio, nenhum hash é
   conferido; e o SHA-256 vem do mesmo manifesto que aponta a URL, ou seja, quem
   altera um altera o outro. No caminho do GitHub, o hash conferido é o do manifesto,
   não o do asset baixado — pode reprovar update legítimo ou aprovar o errado.
3. **Sem assinatura:** não há assinatura criptográfica do artefato verificada com
   chave embutida no app. SHA-256 sozinho não prova origem.
4. **UX mínima:** sem progresso de download, sem notas da versão estruturadas no
   fluxo de aplicar, sem canal (alpha/stable) de verdade, sem rollback e sem
   registro claro de falha para suporte (além do log geral).
5. **Sem garantia de cadeia:** se uma release sair sem hash ou com manifesto
   desatualizado, o update simplesmente não acontece ou falha silenciosamente.

## 3. Abordagem recomendada: plugin oficial updater do Tauri 2

Migrar para o plugin oficial (tauri-plugin-updater no Rust +
@tauri-apps/plugin-updater no front), mantendo o manifesto atual para mods/runtime.
Resumo da doc oficial (https://tauri.app/plugin/updater/):

- **Assinatura obrigatória e indesligável:** par de chaves gerado com
  npm run tauri signer generate. A chave pública vai embutida no tauri.conf.json
  (plugins.updater.pubkey, conteúdo, nunca caminho de arquivo); a privada assina
  cada artefato no build via variáveis TAURI_SIGNING_PRIVATE_KEY e
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD (arquivo .env não funciona). Perder a chave
  privada significa não conseguir mais atualizar quem já tem o app instalado:
  custódia e backup da chave são decisão do Paulo, fora do repositório.
- **Artefatos de update:** bundle.createUpdaterArtifacts: true faz o tauri build
  gerar, ao lado do instalador NSIS, o arquivo .sig correspondente.
- **Endpoint:** plugins.updater.endpoints é uma lista de URLs tentadas em ordem;
  TLS é exigido em produção (dangerousInsecureTransportProtocol existe, mas NÃO
  deve ser usado neste projeto). Dois formatos: JSON estático (latest.json com
  version semver, notes, pub_date e platforms.windows-x86_64 com url e signature —
  signature é o conteúdo do .sig, não link) ou servidor dinâmico (204 quando não há
  update; 200 com version/url/signature/notes), com variáveis {{target}}, {{arch}}
  e {{current_version}} na URL.
- **Fluxo no app:** check() → se houver update, downloadAndInstall(eventos de
  progresso Started/Progress/Finished) → relaunch() (plugin process). No Windows o
  app encerra antes de instalar; installMode passive é o padrão recomendado
  (janela pequena de progresso, sem interação) e combina com installMode
  currentUser já usado no NSIS.
- **Permissões:** adicionar updater:default (e process:allow-restart, se usar
  relaunch) em src-tauri/capabilities/default.json, mantendo o restante mínimo.
- **Versão:** o plugin compara semver de verdade. O displayVersion com sufixo
  (0.0.4.a) continua sendo só exibição; a versão do updater é o semver do
  tauri.conf.json, que precisa crescer a cada release publicada.

## 4. Onde hospedar o endpoint (decisão do Paulo, com recomendação)

O endpoint precisa ser HTTPS. Opções, da mais simples para a mais controlada:

1. **GitHub Releases (recomendado para começar):** publicar o instalador, o .sig e
   um latest.json como assets da release launcher-v<versao>; endpoint fixo
   https://github.com/pauloviccs/VICCS_ACCIO/releases/latest/download/latest.json.
   HTTPS e disponibilidade de graça, sem tocar na VPS. O manifesto de mods continua
   na CDN/Supabase como hoje.
2. **VPS com HTTPS:** reverse proxy (Caddy/Nginx) com certificado válido na frente
   da pasta de updates, servindo latest.json e o instalador. Mantém tudo na infra
   própria, mas exige domínio/certificado e manutenção.
3. **Supabase Storage:** bucket público com latest.json e instalador. Funciona, mas
   mistura distribuição de binário com o banco do jogo; só se as opções acima não
   servirem.

Em qualquer opção: o latest.json só é atualizado DEPOIS que o artefato assinado já
está publicado, e a release anterior permanece disponível para rollback manual.

## 5. Migração sem quebrar quem já tem o launcher

- A primeira versão com o plugin ainda é entregue pelo atualizador caseiro atual
  (manifesto + instalador), porque quem está na 0.0.4.a não conhece o plugin.
  Essa versão-ponte já nasce com pubkey e endpoint configurados.
- Da versão-ponte em diante, o plugin oficial assume o auto-update. O código
  caseiro (updater.rs) só é removido numa release posterior, depois de confirmado
  que a base instalada migrou — e a remoção não pode tocar nos comandos de
  manifesto/sincronia de mods.
- Manter o aviso visual atual (TitleBar/Ajustes) reaproveitando a UI: muda a fonte
  da checagem e o fluxo de aplicar (com progresso), não o layout nem os temas por casa.
- Contenção de UI continua valendo: modal de update sem overlap nem vazamento,
  em qualquer largura da janela (mínimo atual 1060x660).

## 6. Segurança e operação

- Chave privada fora do repositório, com backup offline; senha da chave idem.
  Nunca commitar, nunca colar em log, relatório ou documento.
- Assinatura do updater não substitui assinatura Authenticode do Windows
  (SmartScreen): são coisas distintas; certificado de código é decisão separada.
- Canal alpha/stable, se um dia existir, é endpoint separado por canal — não
  misturar no mesmo latest.json.
- Falha de checagem/download nunca bloqueia o Play: update é oferecido, não imposto,
  salvo decisão futura do Paulo para versão mínima obrigatória (fora deste escopo).
- Logs do updater entram no logger.rs existente, com redação de tokens como já é feito.

## 7. Critérios de aceite da implementação

- Build gera instalador NSIS + .sig; latest.json válido (semver, url, signature).
- Launcher antigo (versão-ponte) detecta a versão nova, mostra notas, baixa com
  progresso, instala em modo passive e reabre já atualizado, preservando settings,
  login e temas por casa.
- Artefato adulterado ou assinatura errada é recusado pelo plugin (teste negativo).
- Sem rede ou endpoint fora do ar: launcher abre normal, sem travar o Play.
- Manifesto de mods/runtime e sincronia continuam funcionando como antes.
- Finalização no padrão do projeto: nova versão em .agent/vps/updates/<versao>/
  com o instalável e os arquivos de publicação, conforme as regras globais §11.
