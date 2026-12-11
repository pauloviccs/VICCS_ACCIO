# Sistema de Inventário Grid (Tarkov / DayZ + ACCIO RP)

## Visão Geral

O sistema substitui a lista plana anterior por um **inventário espacial 2D autoritativo** renderizado em [`viccs-ui/ui/inventory/`](../../server/resources/viccs-ui/ui/inventory/index.html) (carregado via contrato `hmp.inventory.ui/v1` em `server/data/hmp-inventory.json`) e sincronizado por [`viccs-ui/server/`](../../server/resources/viccs-ui/server/main.js).

## Arquitetura de Arquivos

| Camada | Arquivo | Responsabilidade |
| --- | --- | --- |
| Balanceamento Configurável | `server/resources/viccs-ui/config/inventory-grid.default.json` | Tamanhos `w×h`, pesos em kg, rotacionabilidade, categorias PT-BR, VFX/SFX de uso, capacidade base e bônus do Expansor. Override em `server/data/viccs-inventory.json`. |
| Motor Espacial Compartilhado | `server/resources/viccs-ui/ui/inventory/grid-engine.js` | UMD (Node + CEF): matriz de ocupação, `canPlaceItem`, rotação 90°, `findFirstFreeSpot`, `autoPackItems` (largest-first) e cálculo de peso usado/livre. |
| Persistência SQL | `server/resources/viccs-ui/server/database.js` | Migration v2 `viccs_inventory_layouts` por `character_id` (`bonus_rows`, `bonus_weight_kg`, `placements_json`). |
| Serviço Autoritativo | `server/resources/viccs-ui/server/inventory-grid-service.js` | Consolida snapshot `hmp-inventory`, valida `place`/`rotate`/`organize`, processa o item `magic_bag_expander` e dispara eventos `viccs:inventory:consumed` / `consumeFx`. |
| Ponte Client HMP | `server/resources/hmp-inventory/dist/client.js` | Repassa eventos bidirecionais `viccs:inventory:grid:*` e `viccs:inventory:consumed` entre a WebView e o servidor sem quebrar `hmp-inventory`. |
| Interface NUI | `server/resources/viccs-ui/ui/inventory/{index.html,styles.css,app.js}` | Header com Nome do Personagem + Casa, barras de Peso (Usado/Livre) e Slots, filtros por categoria, compartimento seguro, grid Tarkov com Drag & Drop, Rotação (`R`), Organizar, Inspeção 2.5D e animação em tempo real de consumo. |
| Assets | `server/resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png` | Ícone estilo Hogwarts Legacy do item `magic_bag_expander`, também exposto no catálogo de lojas (`viccs-builder/server/catalogs.js`). |

## Tabela MariaDB (`viccs_inventory_layouts`)

Adicionada via `mysql.migrate('viccs-ui', ...)` versão `2`:

```sql
CREATE TABLE IF NOT EXISTS viccs_inventory_layouts (
    character_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    bonus_rows INT UNSIGNED NOT NULL DEFAULT 0,
    bonus_weight_kg DOUBLE NOT NULL DEFAULT 0,
    placements_json LONGTEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
```

## Item: Expansor de Mochila Mágica (`magic_bag_expander`)

- **Registro:** `hmp-inventory.items.register(...)` pelo `viccs-ui` na inicialização, com ícone `fw://resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png`.
- **Loja / Builder Studio:** presente em `viccs-builder/server/catalogs.js` e `FALLBACK_ITEMS` para seleção direta nas listas do F4 *Create a Shop*.
- **Tamanho padrão no grid:** `2 × 2` células (`0.45 kg`).
- **Efeito ao usar:** se `bonusRows < (maxRows - baseRows)`, incrementa `+expanderRowStep` linhas (padrão `+1` linha = `+10` espaços) e `+expanderBonusKg` (`+10 kg`), atualiza a mochila, toca VFX/SFX arcano e persiste no banco.

## Eventos & Contrato NUI

- **WebView -> Client (`hmp-inventory/dist/client.js`) -> Server (`viccs-ui`):**
  - `invgrid:request`: solicita estado completo do grid + specs de balanceamento.
  - `invgrid:place`: `{ key, x, y, rotated }` — valida limites e colisões no servidor e persiste.
  - `invgrid:organize`: executa *auto-pack* no servidor e retorna novo mapa de posições.
  - `invgrid:safe`: `{ key, safe }` — fixa/remove item no compartimento seguro persistente.
- **Server (`viccs-ui`) -> Client (`hmp-inventory` / `viccs-ui`) -> WebView:**
  - `viccs:inventory:grid:state`: `{ characterName, house, grid, weight, categories, placements, itemSpecs, safePins, items }`.
  - `viccs:inventory:consumed`: `{ key, itemName, label, deltaAmount, remainingAmount, floatingText, vfx, sfx }` — dispara animação visual de consumo no tile em tempo real.
  - `viccs:inventory:consumeFx`: enviado para `viccs-ui/client/main.js` para executar `Fx.spawn` e SFX Wwise one-shot seguro (`hmp-audio` / `Audio.playSound`) fora da WebView.

