# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7c`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`615` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

## Novidades incluídas na `1.17.4.0.0.7c` (além de tudo da `1.17.4.0.0.7a` e `1.17.4.0.0.7b`)

1. **Publicação na Masterlist do ArcaneMP `1.17.4` (`server/server.json`):**
   - Configurado `"server-token"` oficial (`EYh3M3V2eEwcRMV1oDolCTkUQgaz0zKG`).
   - Removida a senha fixa (`"password": ""`) e elevado `"maxplayers"` para `128`.
2. **Endurecimento do Portão de Entrada (`viccs-characters`):**
   - Atualizado `server/data/viccs-characters.example.json` com `"requireWhitelistVerification": true` e `"allowAssertedDiscordInDev": false` para alinhamento com o padrão de produção (jogadores vindos da lista pública sem `?ticket=` ficam bloqueados até validar código `ACCIO-XXXXXXXX` vinculado a uma ficha aprovada).
3. **Blindagem Complementar Já Aplicada no Supabase (`ACCIO_Rp`):**
   - Migration `harden_rls_and_join_ticket_gate`: fechada escrita pública de RLS em `character_applications`, `user_roles` e `accio_settings`; adicionada `get_total_applications_count()`; `issue_server_join_ticket` agora exige ficha `approved` e não deletada.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

> **Atenção obrigatória em `server/data/viccs-characters.json` na VPS:**
> Como `viccs-characters.json` é preservado fora do ZIP para proteger `serviceRoleKey` e webhooks, edite manualmente essas 2 linhas dentro de `featureToggles` em `server/data/viccs-characters.json` na VPS antes de iniciar o servidor:
> ```json
> "requireWhitelistVerification": true,
> "allowAssertedDiscordInDev": false,
> ```

## Passos de Deploy na VPS

1. Parar o processo `ArcaneMPServer` na VPS.
2. Fazer backup rápido do `server/server.json` atual na VPS (caso deseje guardar histórico).
3. Enviar `server.zip` (`15.604.957` bytes, SHA-256 `b480be3deda00959c741fe393b83ada404a37df3291b56958eab08835af00036`) para a raiz acima da pasta `server/` na VPS e extrair sobrescrevendo os arquivos sob `server/`.
4. Conferir e aplicar no `server/data/viccs-characters.json` da VPS: `"requireWhitelistVerification": true` e `"allowAssertedDiscordInDev": false`.
5. Garantir firewall liberado na VPS para **`27016/UDP`** (tráfego de jogo) e **`27017/TCP`** (server-info HTTP) + saída HTTPS para `masterlist.mafiahub.dev`.
6. Iniciar o servidor na VPS e confirmar nos logs o anúncio na masterlist (sem *"Server will not be announced to masterlist"*) e carregamento limpo de `viccs-characters`, `viccs-ui` e `viccs-builder`.

## Validação Rápida Pós-Deploy

1. Verificar no ArcaneMP `1.17.4` (**The castles**) se o servidor aparece na lista pública (`https://masterlist.mafiahub.dev/servers?gameMode=hogwartsmp`) com bandeira **BR**, logo, tagline e links do painel (`https://acciorp.com.br` e `https://discord.gg/bpp4ZhjBT`).
2. Tentar entrar pela lista pública com conta Discord **sem ficha aprovada**: o servidor impede criar personagem e exige código `ACCIO-XXXXXXXX` válido.
3. Tentar entrar via Accio Launcher / código `ACCIO-XXXXXXXX` com ficha aprovada: entra e carrega normalmente.

