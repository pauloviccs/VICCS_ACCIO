# Pacote Cumulativo VPS — `1.20.1.0.0.11b` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Hub `140e799` + Fixes `logs/62` `e5ecc53`)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` local em **`e5ecc53`** (inclui `11a` / `140e799` Hub do Menu de Pausa + **`e5ecc53` correções `logs/62`**).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — **não** há alteração de cliente nem do Launcher desktop; se a VPS já está em `1.20.1.0.0.11a`, basta atualizar o zip do servidor e reiniciar após limpar `server/.packages/`.

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11b/server_1.20.1.0.0.11b.zip` | `904` | `124.450.108` | `8b3443c4f746aa350c0ca1e1ec9aedf22bab92005cc897777947696cf1efcd74` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` *(sem alteração)* | `258` | `321.710.906` | `4dc1d8280c7ad1cf43a219a7e9e9dfdb113e4d9bce592c65280d9f0cc68492df` | CDN `:27080/client/arcanemp-client-1.20.1.zip` |
| `.agent/vps/updates/1.20.1.0.0.11b/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `BAD_CRC = None`, `BAD_SLASH = 0`, `TEST_LEAKS = []`
- `ADDED_VS_11A = 152`, `REMOVED_VS_11A = 0` (`equipment-assets.js` + `120` gear PNGs + `24` wand PNGs + `7` category fallback PNGs)
- `DATA_FILES = 57`, `RESOURCE_COUNT = 42` (`30` `hmp-*` + `12` `viccs-*`)
- `HMP_INV_PATCH = True` (`VICCS LOCAL PATCH` em `hmp-inventory/dist/server.js`), `HMP_LOOT_VER = 0.13.0`
- `HUB_SNAPSHOT = True`, `EQ_ASSETS = True`, `GEAR_PNGS = 120`, `WAND_PNGS = 24`, `UI_T_ICONS = 20` (`13` Hub + `7` Equipamento)
- `SPELLS_SCROLL_OK = True`, `GRIMOIRE_PROVIDER_OK = True`, `SAFE_LOG_OK = True`, `RADIAL_GRID_OK = True`
- Suíte servidor pré-commit (`e5ecc53`): **`409/409` aprovados (`0` falhas)**
- Segredos em `server/data/` e `server/server.json`: **100% excluídos** (apenas `server/resources/viccs-ui/server/hl-world-atlas.json` estático permanece, idêntico à `11a`).

---

## 2. Delta sobre `1.20.1.0.0.11a` (`e5ecc53` — correções `logs/62`)

1. **Grimório real no Livro (`ESC`):** `viccs-spells` expõe `grimoire: buildClientPayload(entry)` + `assign-slot`/`clear-slot` sem dependência circular; `viccs-ui/server/service.js` deduplica `id: 'spells'`, preserva `grimoire` e remove `Conjuntos Bônus`.
2. **Overflow do modal `K`:** `.spell-modal` com `overflow: hidden` e rolagem interna em `.spell-modal-scroll`; cards `height: 100%` e alvos `≥ 44px` sem corte da 2ª fileira.
3. **Badges do radial `TAB 4–8` no inventário:** `radialBindings` (somente slots livres `4..8`) no payload `viccs:inventory:grid:state`, atualização ao vivo via `onBindingsChanged`, badge `TAB N` inclusive em tiles `1×1` (Wiggenweld) e chip ativo `.is-bound`.
4. **Compartimento Seguro:** hit-test `hitTestSafeDropZone` no drag/drop sobre `#inv-safe-grid`; validação real no servidor (`item_missing`, `already_pinned`, `safe_full` recusando o 5º item com mensagem honesta em PT-BR) e log `[viccs-ui][safe]`.
5. **Equipamento 3D:** `120` PNGs raw de vestuário + `24` PNGs raw de estilo de varinha + `7` fallbacks de categoria copiados do FModel com nome raw preservado; `equipment-assets.js` impede hash cru e formata varinha como `"Estilo T000 · Madeira M02 · Cabo H002"` (somente leitura / Olivaras).

*(Sem novas migrations de banco: permanece `viccs-ui:4`.)*

---

## 3. Segredos Preservados (NÃO incluídos no zip)

- `server/server.json` *(incluído apenas `server/server.json.template`)*
- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- `server/data/hl-world-atlas.json`

---

## 4. Ordem de Deploy na VPS (Windows Server `45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup da pasta `server/` atual para `server_backup_1.20.1.0.0.11a/`.
2. Extraia `server_1.20.1.0.0.11b.zip` sobrescrevendo a pasta pai de `server/` (nenhum segredo será tocado).
3. Apague `server/.packages/` para regenerar `.fwpak` limpos (incl. `151` PNGs raw novos + `equipment-assets.js`).
4. Suba com `Start_Server_VPS_Turbo.bat` e confirme no log `42` resources ativos em `ArcaneMP 1.20.1` / `FW 46.0.0` sem erros.
5. *(Apenas se a VPS ainda estiver em `1.20.0`)*: envie `arcanemp-client-1.20.1.zip` e `manifest.json` para a CDN `:27080` e só depois atualize `public.accio_settings.launcher_manifest` no Supabase.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11a/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

---

## 5. Checklist de Reteste Dirigido (`logs/62`)

- [ ] `ESC` → **Feitiços**: 4 espaços + feitiços aprendidos dentro do Livro, equipar/remover reflete no modal `K`.
- [ ] `K` com 7+ feitiços: moldura inferior/cantoneiras intactas sem cortar a 2ª fileira.
- [ ] `I`: vincular Wiggenweld (`1×1`) ao slot `5` e consumível `1×2` ao slot `4` → badges `TAB 4`/`TAB 5` visíveis, texto no inspetor, clique no chip ativo remove; varinha/vassoura sem badge `TAB`.
- [ ] `I`: arrastar 4 itens ao **Compartimento Seguro** (fixam sem erro) e tentar um 5º (recusa com `"Compartimento seguro cheio (4/4)"` e log `[viccs-ui][safe] ... reason=safe_full`).
- [ ] `I` → **Equipamento 3D**: miniaturas HL em listas e cards equipados, nomes legíveis sem hash e varinha `"Estilo T000 · Madeira M02 · Cabo H002"` somente leitura.

