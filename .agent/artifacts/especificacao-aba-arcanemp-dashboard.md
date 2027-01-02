# Especificação — Aba **Atualizar ArcaneMP** no Dashboard (Elaboração Pré-Código)

> **Status:** Proposta para aprovação antes da implementação de código (conforme solicitado pelo Paulo).

## 1. Objetivo

Permitir que um `super_admin` publique atualizações do **runtime ArcaneMP** (`arcanempVersion`, `frameworkVersion`, `archiveUrl`, `archiveSha256`, `requiredFiles`) diretamente pelo **`web_accio_adminDashboard`**, sem editar JSONs manualmente na VPS e **sem expor segredos** de `server/server.json`.

## 2. O que já existe e será reutilizado

- `web_accio_adminDashboard/server/launcherEngine.mjs` já implementa todo o ciclo sobre `public.accio_settings` (`key = 'launcher_manifest'`) no Supabase:
  - Concorrência otimista por `updated_at`
  - Upload com Signed URL no Storage
  - Histórico local + rollback (`undo`)
  - Trava `super_admin`
- `launcher/manifest.example.json` já possui o bloco **`clientRuntime`**:
  ```json
  {
    "arcanempVersion": "1.21.1",
    "frameworkVersion": "46.1.0",
    "archiveUrl": "http://45.146.81.41:27080/client/arcanemp-client-1.21.1.zip",
    "archiveSha256": "<sha256>",
    "requiredFiles": [...]
  }
  ```
- `scripts/manifest-server.mjs` já serve `/client/<arquivo>` a partir de `launcher/dist-assets`.
- `server/server.json` permanece **bloqueado** em `DENIED_FILENAMES` (`manifestEngine.mjs:14`) porque contém `server-token`, `password` e `package-secret`.

## 3. Arquitetura Proposta (Backend + Frontend)

### Backend (`web_accio_adminDashboard/server/arcanempEngine.mjs` + rotas em `index.mjs`)

| Rota | Permissão | Função |
| --- | --- | --- |
| `GET /api/arcanemp` | `mod+` (leitura) | Retorna `clientRuntime` atual no Supabase, status read-only sanitizado da versão do servidor (`serverVersion`, `resourceCount`, **zero tokens/senhas**) e histórico local (cap 50) |
| `POST /api/arcanemp/upload-url` | `super_admin` | Gera URL assinada de upload (ou salva em staging local seguro) para `arcanemp-client-<versao>.zip` (validação extensão `.zip`, magic bytes `PK\x03\x04` e SHA-256 calculado no servidor!) |
| `PUT /api/arcanemp` | `super_admin` | Atualiza **somente** `launcher_manifest.clientRuntime` preservando `.launcher`, `resources`, `customPaks` e `curseforgeMods`, gravando snapshot anterior no histórico e validando `expectedUpdatedAt` (concorrência otimista) |
| `POST /api/arcanemp/history/:id/undo` | `super_admin` | Reverte instantaneamente o `clientRuntime` para o snapshot selecionado (com validação de concorrência) |
| `POST /api/arcanemp/verify-url` | `admin+` | Faz probe HTTP `HEAD`/`GET` (somente no host permitido do manifesto) para confirmar **HTTP `200`** e **tamanho** antes de liberar o botão **"Publicar Virada"** |

### Guardrails de Segurança

- `server/server.json` **nunca** é lido para edição nem retornado cru.
- Validação de `archiveSha256` (`/^[a-f0-9]{64}$/i`) e versão SemVer antes de aceitar publicação.
- Bloqueio automático do botão **"Publicar Virada"** enquanto o probe HTTP `200` + hash conferido não passarem.
- Escrita atômica + auditoria no webhook de staff existente.
- Manifest publicado **sempre em UTF-8 sem BOM**.

### Frontend (`web_accio_adminDashboard/src/components/ArcaneMPSection.tsx`)

Fluxo guiado em **3 passos claros** (*progressive disclosure*):

1. **Versão Atual (Comparativo):** lado a lado entre *Publicado no Launcher (`clientRuntime`)* e *Servidor local (read-only sanitizado)* — alerta visual imediato se as versões divergirem!
2. **Enviar Pacote do Cliente:** `FilePickerField` 1-clique para `arcanemp-client-<versao>.zip` (ou URL manual), barra de progresso, cálculo automático do SHA-256 e lista editável de `requiredFiles`.
3. **Conferir & Publicar:** botão **"Testar URL (HTTP 200)"** → selo verde `Pronto para Virada` → botão **"Publicar no Manifesto"** (com histórico/rollback de 1 clique embaixo).

## 4. O que muda na aba **Moradias — Âncoras & Vilas** com `Sanctuary` (Sala Precisa)

- Quando `sanctuary.interiorMode === 'sanctuary'` (padrão desde a `14o`):
  - As **4 âncoras de interior** (`default`, `cottage_entry`, `hogsmeade_home`, `manor_prestige`) deixam de ser usadas para entrada — permanecem apenas como **fallback legado** caso `interiorMode` seja alternado para `'legacy'`.
  - Os parâmetros da Sala Precisa (`interiorMode`, `saveDebounceMs`, `minScale`/`maxScale`, cotas `120/300/600`, `1/2/3` alas, `1/2/4` viveiros, `moonstone.*`, `market.feePercent`, `expansionPrices.*`) **já existem** na aba **Balanceamento** (`viccs-housing/config/balance.manifest.json`, hot-reload `5s`).
  - O papel operacional da aba **Moradias — Âncoras & Vilas** passa a ser: **(1)** âncora exterior de segurança, **(2)** posição das 7 vilas e **(3)** **portas reais de entrada e saída de cada lote/casa nos vilarejos** (`coordsStatus: 'verified'`). *(Já sendo aplicado na `14r` pela Frente B!)*

## 5. Plano de Implementação (após aprovação)

1. Criar `web_accio_adminDashboard/server/arcanempEngine.mjs` + suíte `tests/arcanemp-section.test.mjs`.
2. Registrar as 5 rotas `/api/arcanemp*` em `server/index.mjs`.
3. Criar `src/components/ArcaneMPSection.tsx` e adicionar aba **`ArcaneMP`** em `src/App.tsx`.
4. Rodar testes, `vite build`, empacotar novo `dashboard_1.21.1.0.0.14s.zip`, auditar, commitar e push.
