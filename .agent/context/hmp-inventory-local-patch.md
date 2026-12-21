# Patch Local — `hmp-inventory 0.12.0` (`dist/server.js`)

**Data:** `2026-12-21`  
**Autorização:** explícita do Paulo (Leva 7 — ajuste 3 pré-pacote `1.19.3.0.0.9e`).  
**Upstream verificado:** `https://github.com/arcane-mp/foundations.git` (`refs/heads/main = 887da8ff02fe8ea9e7c48dfa697941c8696797ba`, `v0.13.0`).

## Por que patch local em vez de atualizar para `0.13.0`?

1. **Upstream `0.13.0` NÃO corrige a convergência pós-`NATIVE_APPLY_FAILED`:** `attach()` em `resources/hmp-inventory/dist/server.js:553-568` continua idêntico ao `0.12.0` (sem checar a revisão seguinte `rev + 1`).
2. **Localizações PT-BR e ícones HL:** o `hmp-inventory` local (`0.12.0`) possui traduções PT-BR, `HL_NATIVE_ICONS` e `ui.url: "fw://resources/viccs-ui/ui/inventory/index.html"` que seriam sobrescritos por uma troca de pasta cega.

## Escopo mínimo aplicado (`server/resources/hmp-inventory/dist/server.js`)

1. **Convergência pós-`NATIVE_APPLY_FAILED` em `attach()` (marcador `[VICCS LOCAL PATCH — hmp-inventory 0.12.0]`):**
   - Helpers: `viccsParseRecoverableApplyErrors`, `viccsExpectedRowsIntact`, `viccsWaitForConvergedAttach`.
   - Só atua quando **todos** os erros do `NATIVE_APPLY_FAILED` forem `ROW_MISMATCH` ou `UNEXPECTED_ROW` em `itemId@holder` que **já existem** nas linhas carregadas do banco (`rows`).
   - Aguarda até `3 × 80ms` pelo avanço de `player.inventory.revision > replacedRevision`, chama `waitForRevision(nextRev)`, exige `applyErrors` vazio e **todas** as linhas esperadas intactas com `count >= esperado`.
   - Se convergir limpo: registra `logger.info('[VICCS PATCH] Inventory load converged ...')` e retorna `true` sem falso `error`.
   - Se falhar qualquer checagem (item faltando, revisão estagnada, erro desconhecido): **propaga o erro original** (nunca engole falha real).
2. **Retorno explícito da Promise em `Events.on("hmp:character:loading", ...)`:**
   - Passou de arrow de expressão implícita para bloco com `return resource.onCharacterLoading(payload).catch(...)`, garantindo que qualquer caller (`hmp-core`) aguarde `attach()`.

## Teste de regressão permanente

- [`server/resources/viccs-core/test/inventory-load-convergence.test.js`](../../server/resources/viccs-core/test/inventory-load-convergence.test.js) (`3` testes cobrindo Promise explícita, convergência em `UNEXPECTED_ROW`/`ROW_MISMATCH` com linhas intactas e propagação de erro em perda de item/erro desconhecido/revisão estagnada).

## Ao atualizar `hmp-inventory` no futuro

- Conferir se a nova versão do upstream já implementa tolerância/convergência para `rev + 1` em `attach()`.
  - **Se sim:** descartar este patch local e remover este aviso.
  - **Se não:** reaplicar os 3 trechos marcados com `[VICCS LOCAL PATCH — hmp-inventory 0.12.0]` e re-executar `inventory-load-convergence.test.js`.

