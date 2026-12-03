# Deploy Cumulativo — Versão `1.62.1.0.0.5e`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5e`), incluindo a correção da troca de peças no Criador de Personagens (`3. Vestes`).

## O que foi corrigido nesta versão (`1.62.1.0.0.5e`)

1. **Causa raiz das peças não trocando (`Roupa 07/15/18`, `Chapéu 09`, etc.)**:
   - No servidor (`viccs-characters/server/handlers.js`), a função `applyCreatorWardrobeNativePreview` chamava `player.inventory.replace(rows)` sem o campo obrigatório `variation` exigido pelo `ArcaneMPServer.exe` (`Gear requires a stable variation and one item per inventory row`). Como o erro era capturado silenciosamente, o inventário nativo permanecia em `0 rows` (sem nova revisão após a revisão 3), deixando o traje padrão travado no boneco e disparando avisos `GEAR_SLOT_EMPTY` no `player.gear.apply`/`unequip` de slots já vazios.
2. **Solução aplicada**:
   - `applyCreatorWardrobeNativePreview` agora sincroniza o inventário nativo via `player.inventory.patch` atômico (`op: 'remove'` apenas dos itens substituídos/removidos + `op: 'give'` com `equipped: true`, `identified: true`, `hoodUp`), com fallback automático para `inventory.replace` incluindo `variation` determinística, `unique: true` e `holder` do `InventoryCatalog`.
   - `player.gear.apply` agora envia **apenas o diferencial** real contra `player.gear.equipped` — enviando `Slot: null` somente quando o slot realmente possui uma peça equipada (eliminando falhas `GEAR_SLOT_EMPTY`), e reaplica o visual ao concluir a viagem para `Sil_LondonDungeon_DungeonMap`.
   - Aumentada a janela do `wardrobeRateLimiter` (`50` cliques / `4s`) e removido `zeroStats`/`stats` fora do contrato do `op: 'give'` na concessão final em `hmp-characters/dist/server.js`, mantendo `hoodUp` e diferencial seguro de `gear.apply`.
   - Erros de `inventory.replace` / `inventory.patch` / `gear.apply` agora são registrados em log para diagnóstico imediato.

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o arquivo `server.zip` sobre o diretório raiz do servidor na VPS, sobrescrevendo os arquivos existentes:
   - `resources/hmp-characters/`
   - `resources/hmp-inventory/`
   - `resources/viccs-core/`, `viccs-ui/`, `viccs-characters/`, `viccs-needs/`, `viccs-spells/`, `viccs-quests/`, `viccs-economy/`, `viccs-admin/`, `viccs-sorting/`
   - `data/*`
3. Caso ainda não tenha aplicado a migration SQL cumulativa da linha `5b+` (e atualizado o `launcher/manifest.json`), execute `scripts/migration_accio_rp.sql` no MariaDB e atualize o manifesto do launcher com `launcher/manifest.json`.
4. Inicie o `ArcaneMPServer.exe` e valide no Criador de Personagens (`3. Vestes`) a troca de `Roupa 07/15/18`, `Capa`, `Cachecol`, `Chapéu 09`, `Luvas`, `Óculos` e o botão `Erguer capuz da capa`.

