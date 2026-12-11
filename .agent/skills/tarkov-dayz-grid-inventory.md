# Skill: Inventário Espacial Grid-Based (Escape From Tarkov / DayZ + Hogwarts Legacy)

## Quando Usar

Sempre que um inventário, baú, mochila ou contêiner exigir gerenciamento espacial em grade 2D com itens de múltiplos tamanhos (`Width × Height`), rotação (`R`), arrastar e soltar com ghost preview, organização automática (*auto-pack*) e peso configurável.

---

## Princípios Arquiteturais (Padrão Tarkov / DayZ)

### 1. Modelo Espacial Desacoplado da Visualização
O servidor autoritativo é a única fonte da verdade para os dados (`hmp-inventory` + tabela de layout `viccs_inventory_layouts`):
- **Dimensões do Grid:** Matriz `cols × rows` (padrão `10 × 5 = 50` células base, expansível até `10 × 10 = 100` via *Expansor de Mochila Mágica*).
- **Posicionamento de Cada Item (`PlacementRecord`):**
  - `key`: identificador único da instância (`c:<name>:<slot>` para custom, `n:<itemId>:<variation>` para nativo).
  - `x`, `y`: coordenada superior-esquerda (`0 <= x < cols`, `0 <= y < rows`).
  - `w`, `h`: largura e altura base do item em células (definidas no arquivo de balanceamento).
  - `rotated`: booleano (`false` = `w × h`, `true` = `h × w`).

### 2. Regras Matemáticas de Colisão & Rotação
1. **Dimensão Efetiva:**
   ```js
   const effW = rotated ? h : w;
   const effH = rotated ? w : h;
   ```
2. **Validação de Limites (*Boundary Check*):**
   `x >= 0 && y >= 0 && (x + effW) <= cols && (y + effH) <= rows`
3. **Detecção de Colisão (*AABB / Matriz de Ocupação*):**
   - Nenhuma célula `(cx, cy)` no retângulo `[x, x + effW) × [y, y + effH)` pode estar ocupada por outro item (`ignoreKey` exclui apenas o próprio item durante arrasto ou rotação no local).
   - **Troca Inteligente (*Auto-Swap* / *Stack*):** Se dois itens idênticos forem soltos um sobre o outro (quando aplicável no backend) ou se o usuário soltar em espaço livre, o backend valida antes de persistir.
4. **Rotação (`R` no teclado ou botão na UI):**
   - Durante o drag, pressionar `R` alterna `dragRotated` e recalcula imediatamente o ghost preview (`valid` / `invalid`).
   - Com um item selecionado, pressionar `R` tenta rotacionar *in-place* (mesma âncora `x, y`), ou nos offsets vizinhos mais próximos se encostar na borda, enviando o novo estado ao servidor.

### 3. Algoritmo de Organização Automática (*Largest-First Bin Packing*)
Para o botão **Organizar**:
1. Ordenar itens do inventário por:
   - Maior área (`w * h`) decrescente;
   - Maior dimensão (`Math.max(w, h)`) decrescente;
   - Categoria e nome alfabético.
2. Para cada item, escanear o grid linha por linha (`y = 0..rows-1`, `x = 0..cols-1`) testando a orientação padrão (`w × h`) e, se `rotatable !== false` e não couber, a orientação rotacionada (`h × w`).
3. Caso o inventário possua itens legados acima da capacidade atual, gerar células virtuais extras ao final para jamais ocultar ou perder nenhum item do jogador.

### 4. Cálculo de Peso & Balanceamento Configurável
- Tudo parametrizado em `viccs-ui/config/inventory-grid.default.json` (com override opcional em `server/data/viccs-inventory.json`):
  - `weight.baseMaxKg`, `weight.expanderBonusKg`, `weight.maxCapKg`
  - `items.<nameOrPrefix>`: `{ w, h, weightKg, rotatable, category, rarity, useVfx, useSfx }`
- **Peso Usado vs Livre:**
  `usedKg = sum(item.amount * spec.weightKg)`
  `freeKg = Math.max(0, maxKg - usedKg)`
- Itens nunca têm dimensão ou peso hardcoded dentro da UI; a UI consulta o mapa consolidado entregue pelo servidor.

### 5. UX Tátil, Ghost Preview & Consumo em Tempo Real
- **Drag & Drop sem lag no CEF:**
  - Drag baseado em Pointer Events (`pointerdown` / `pointermove` / `pointerup`) dentro do container do grid (sem depender do DnD nativo lento do Chromium).
  - Ghost flutuante acompanha o cursor com a cor da Casa e mostra marcação verde (`is-drop-valid`) ou vermelha (`is-drop-invalid`) nas células sob a âncora calculada (`Math.floor`).
- **Consumo em Tempo Real com VFX & SFX:**
  - Ao consumir comida, poção ou *Expansor de Mochila Mágica*:
    1. O card/tile executa animação mágica imediata (`is-consuming` com dissolve dourado/esmeralda + floating label `-1` / `+Fome`).
    2. O backend decrementa atomicamente via `hmp-inventory`, atualiza peso/slots/grid e emite `viccs:inventory:consumed` + `viccs:inventory:consumeFx` para tocar SFX one-shot seguro (`hmp-audio`) e VFX Niagara opcional no mundo.
    3. Quando `amount <= 0`, o tile dissolve suavemente sem "piscar" ou travar a seleção.

### 6. Expansão Progressiva sem Quebra de Layout
- O grid principal vive dentro de um container rolável (`overflow-y: auto`) com `grid-template-columns: repeat(var(--inv-cols, 10), var(--inv-cell, 52px))` e variáveis CSS responsivas (`--inv-cell`).
- Ao usar o item **`magic_bag_expander` ("Expansor de Mochila Mágica")**, novas linhas (`+1` linha = `+10` slots e `+10 kg` por padrão) são liberadas no servidor, persistidas no MariaDB e animadas com brilho arcano no rodapé do grid — sem jamais expandir ou quebrar modais, cabeçalho ou coluna de inspeção.

