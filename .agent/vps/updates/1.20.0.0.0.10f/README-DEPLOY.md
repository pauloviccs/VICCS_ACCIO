# Pacote Cumulativo `1.20.0.0.0.10f` — VICCS Accio (PRONTO, NÃO PUBLICADO)

- **Arquivo:** `server_1.20.0.0.0.10f.zip`
- **Arquivos:** `738` (`server/data/`: `57`, resources: `42`)
- **Tamanho:** `115043326` bytes
- **SHA-256:** `9dbb3e39230a88dbc48a1ca7836de901ba5cf501a8b8a88b7cf9345eba9cecb1`
- **Cumulativo sobre `10e`:** inclui critério de voz `"aprendido"` (`10e`) + **Menu Radial no `TAB`** dentro de `viccs-ui`.
- **Contratos & módulos novos (`viccs-ui`):**
  - `server/database.js`: migration v3 `viccs_radial_bindings` (`character_id`, `slot_index` `4..8`, `item_key`, `item_id`, `item_source`, `variation`).
  - `server/inventory-grid-service.js`: contratos `resolveRadialItem` e `useConsumableForRadial` no export `inventoryGrid`.
  - `server/radial-service.js`: export `radial` (zero estado duplicado; slots fixos `1=Varinha`, `2=Vassoura`, `3=Montaria`; slots livres `4..8` validados ao vivo; logs `[viccs-radial][use]`).
  - `client/radial-controller.js` + `client/main.js`: `TAB` (`priority: 30`, abaixo de `viccs-builder: 80` e `viccs-zones: 66/67`, bloqueado em `activeExternalOverlays`/menus/chat/`controls.held()`), `1–8`, `ESC`/centro cancela, delega `toggleLocalWandEquipped()` (`F5`), `Broom`, `FlyingMount` e `GroundMount`.
  - `ui/radial/{index.html,styles.css,app.js}`: anel SVG 8 slots bordô/ouro HBO, ícones reais HL, quantidade `×N`, `+` em vazios, nome central sem truncar, zero emojis, zero `backdrop-filter`.
  - `ui/inventory/{index.html,app.js,styles.css}`: barra `Equipar no Radial (TAB)` com botões `4..8` para itens usáveis/consumíveis no inspetor existente.
- **Testes:** **`394/394` aprovados** (`34` suítes, `0` falhas — `+5` testes novos em `radial-menu.test.js`).
- **Screenshots headless Edge validadas:** `1920x1080`, `1360x768`, `1024x768` (sem quebra/overlap/truncamento).
- **Rollback preservado:** `1.20.0.0.0.10e` (`d2cda585d7a821705c2db0a28a0433fddd87d9c9a3c834dae3d9b51dc3f215be`), `10d`, `10c`, `10b` e `10a`.

## Notas de Deploy (somente após autorização do Paulo)
1. Parar o servidor na VPS Windows Server e preservar `10e` para rollback.
2. Extrair `server_1.20.0.0.0.10f.zip` preservando os 6 arquivos locais de segredos.
3. Subir o servidor e confirmar migration v3 `viccs_radial_bindings` aplicada sem erro.
4. Executar checklist de reteste dirigido em jogo (radial + voz `10e`).

## Checklist de Reteste Dirigido (Radial `TAB`)
- [ ] Segurar `TAB` fora de menus abre o radial; soltar no centro ou apertar `ESC` cancela sem usar nada e libera controles.
- [ ] Teclas `1–8` com radial aberto selecionam e usam direto.
- [ ] Slot `1` (Varinha) e `F5` alternam o mesmo estado (sem `bt_revert`); sem mana, recusa sacar (`WAND_MANA_LOCKED`).
- [ ] Slot `2` (Vassoura) monta/desmonta quando equipada em `ActiveBroom`; sem vassoura exibe aviso honesto.
- [ ] Slot `3` (Montaria) invoca/desmonta `FlyingMount`/`GroundMount` equipada; sem montaria exibe estado desabilitado honesto.
- [ ] Inventário (`I`) → item consumível → `Equipar no Radial (4..8)` persiste pós-relog; usar pelo radial debita do inventário real e aplica efeito; zerar quantidade esvazia o slot (`+`).
- [ ] Abrir `viccs-builder` (`/builder`) ou `viccs-zones` (`/poly`): `TAB` continua exclusivo desses contextos e o radial não abre.
- [ ] PTT configurável do `viccs-voice` continua bloqueando `TAB` como conflito reservado e funcionando normalmente.

