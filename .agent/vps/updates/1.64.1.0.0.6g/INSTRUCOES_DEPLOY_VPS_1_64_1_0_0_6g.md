# Deploy Cumulativo — Versão `1.64.1.0.0.6g`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6g` para **ArcaneMP `1.64.1`**) e entrega:

1. **Sistema de Sentar / Deitar Expandido, Orientação 3D e Cancelamento com `ESPAÇO` (`viccs-ui` + `viccs-seating.json`):**
   - Catálogo ampliado (`70+` `propTypes` e `60+` modelos/blueprints de Hogwarts Legacy em `seating.default.json` e `viccs-seating.json`, cobrindo camas de dormitório/enfermaria, bancos do Grande Salão/pátios, poltronas, sofás/divãs, bancos de taverna/poções e carteiras);
   - Leituras reais de `LevelSeat` (`kind`, `prop`, `dist`) e consulta espacial correta via `LevelObjects.near` + `LevelObjects.describe` no cliente, com deduplicação espacial contra assentos nativos e probing de direção (`probeYaw` via `World.lineTrace`, orientação automática pelo eixo longo em camas e eixo curto em bancos/sofás, e `surfaceZ`);
   - Correção da tecla `Espaço` (`W` e `Espaço` via `Hmp.input.shortcuts.register` prioridade `120` + `Key.bind` direto + polling `30ms` com `standGraceMs: 200`), removendo bloqueios falsos de `eyeOpen` / `Game.areControlsLocked()` e executando `LocalPlayer.stopEmote()` + `LocalPlayer.releaseAnchor()` de forma imediata ao pressionar `Espaço`.
2. **Correção do Grimório (`K`) ao Equipar e Conjurar Feitiços (`viccs-spells`):**
   - Removidas as chamadas inexistentes a `Input.showCursor(...)` que causavam `ReferenceError: Input is not defined` ao abrir/fechar o Grimório;
   - Corrigido o envio de eventos para `Events.emitServer(eventName, JSON.stringify({ slotIndex, spellId }))` com argumento único (compatível com o contrato `EventBus` de 1 payload do ArcaneMP, evitando perda do `spellId` ao equipar);
   - Suporte a atalhos `1..5` para conjuração do 5º espaço da barra e feitiços customizados (`nativeCastable: false`), mantendo `Lumos` nativo (`nativeCastable: true`) e filtrando feitiços customizados do `loadout0` nativo para não corromper o diamante de 4 slots.
3. **Catálogo Completo dos 39 Feitiços com Ícones, Nomes, Descrições, SFX, VFX e Efeitos (`viccs-spells`, `viccs-admin`, `viccs-ui`, `hmp-spells.json`):**
   - Download dos 11 ícones oficiais restantes de Hogwarts Legacy + geração de 14 ícones em estilo losango/xilogravura HL para feitiços customizados (`41` assets `.png` no total em `server/resources/viccs-ui/ui/assets/hl/spells/`);
   - Todos os 39 feitiços completos em `viccs-spells/config/default.json`, `balance.default.json`, `viccs-spells-balance.json` e `viccs-spells-balance.example.json` (preservando overrides existentes como `Stupefy` cooldown `0.2s`), com nomes/descrições em português, `castAbility`, `muzzleVfx`, `impactVfx`, `castSfx`, `impactSfx`, cura (`Episkey`), dissipação (`Finite`), dano e efeitos de alvo sincronizados.

## Principais Arquivos Alterados (`1.64.1.0.0.6g`)

- **Sistema de Sentar / Deitar (`viccs-ui`):**
  - `server/resources/viccs-ui/config/seating.default.json`
  - `server/data/viccs-seating.json` e `server/data/viccs-seating.example.json`
  - `server/resources/viccs-ui/server/seating.js`
  - `server/resources/viccs-ui/client/main.js`
  - `server/resources/viccs-ui/ui/hud/app.js`
  - `server/resources/viccs-ui/test/service.test.js`
- **Ícones de Feitiços (`viccs-ui` assets):**
  - `server/resources/viccs-ui/ui/assets/hl/spells/*.png` (25 novos/atualizados, totalizando 41 ícones)
- **Feitiços & Admin (`viccs-spells`, `viccs-admin`, `data`):**
  - `server/data/hmp-spells.json`
  - `server/data/viccs-spells-balance.json` e `server/data/viccs-spells-balance.example.json`
  - `server/resources/viccs-spells/config/default.json` e `balance.default.json`
  - `server/resources/viccs-spells/server/service.js` e `server/main.js`
  - `server/resources/viccs-spells/client/main.js` e `ui/app.js`
  - `server/resources/viccs-spells/test/service.test.js`
  - `server/resources/viccs-admin/server/service.js` e `test/service.test.js`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `11/11` arquivos `.js` alterados validados sem erros (`NODE_CHECK_OK`)
- **Validação JSON (`JSON.parse`):** `8/8` arquivos JSON alterados válidos (`JSON_PARSE_OK 8`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`155/155` aprovados** (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `388` arquivos em `server/` (`MISMATCHES=0` em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `14.516.208` bytes · `388` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `612C481A3A764CDCED8AEB3DC839F7664168A97C02FDC3593E67668B6F76D849`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6g` sobre a raiz do servidor na VPS, sobrescrevendo os arquivos (preservando `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Segure `Alt` perto de cadeiras, poltronas, bancos, sofás e camas do castelo/Hogsmeade, confirme a orientação correta ao sentar/deitar e pressione **`Espaço`** para cancelar a animação e levantar na hora;
   - Pressione **`K`** para abrir o Grimório, equipe feitiços nativos e customizados em qualquer dos 5 slots (sem erros de `Input`), confira todos os ícones visíveis no Grimório, HUD e painel `F4`, e dispare tanto feitiços nativos (`1-4`) quanto customizados (`1-5` / slot `5`) verificando animação, SFX, VFX e efeitos no alvo.

