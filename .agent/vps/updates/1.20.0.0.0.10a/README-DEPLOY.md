# Pacote Cumulativo de Deploy VPS — `1.20.0.0.0.10a` (`ArcaneMP v1.20.0` · `FW 46.0.0` · `Launcher v0.0.9.a`)

> **Convenção de nomenclatura:** sucessor direto da série `1.19.3.0.0.9e`, já com prefixo `1.20.0` (`6a..6s` = `1.64.1`, `7a..7c` = `1.72.2`, `8a..8f` = `1.18.2`, `9a..9e` = `1.19.3`, **`10a` = `1.20.0`**). O Launcher assinado desta entrega é o **`v0.0.9.a` (`0.0.9`)**.
>
> **Ambiente VPS:** Windows Server · relógio **`UTC-08:00` (Pacific)**, **5h atrás** de `America/Bahia` (`UTC-03:00`).  
> **Estado do projeto:** servidor ainda em desenvolvimento, não lançado — **sem anúncio público**.  
> **Compatibilidade dura:** cliente e servidor `1.20.0` (`Framework-46.0.0`, hash `55c497f727b49a32fc0f8c0d9f899b1d00dc`) exigem versão idêntica. Cliente antigo não entra em servidor novo e vice-versa.  
> **Status atual:** **LIVE EM PRODUÇÃO (`2026-12-25`)** — VPS atualizada (`:27080` HTTP `200`), `launcher-updates` publicado (`0.0.9` `.exe`/`.sig` + `latest.json` com SHA-256 conferido via HTTPS, `0.0.5`–`0.0.8` preservados) e `public.accio_settings.launcher_manifest` sincronizado via MCP (`updated_at: 2026-12-25 13:15:28.593994+00`).

---

## 1. Artefatos Gerados e Hashes Verificados (`2026-12-25`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.0.0.0.10a/1.20.0.0.0.10a.zip` *(combo `server/` + `launcher/` + `README-DEPLOY.md`)* | `738` | `123.669.111` | `5e1ad1a161602275d4f3fdc8a039a2831a4d07860cc65d3e3005c38fd10d0506` | Pacote único de transporte |
| `.agent/vps/updates/1.20.0.0.0.10a/server_1.20.0.0.0.10a.zip` *(espelhado em `server/`)* | `733` | `114.993.220` | `d19fa7639f12a7ed27d7ad4e8868fd4009e16726145997a39c0efd76495e7c4d` | Pasta pai de `server/` na VPS |
| `.agent/vps/updates/1.20.0.0.0.10a/client/arcanemp-client-1.20.0.zip` *(espelho de `launcher/dist-assets/client/`)* | `258` | `321.703.136` | `ad5faae24feddfe113bc9af780cfa17fe09cc31bb7ae4d17547fece43e60283a` | CDN `:27080/client/arcanemp-client-1.20.0.zip` |
| `.agent/vps/updates/1.20.0.0.0.10a/launcher/Accio_RP_Launcher_0.0.9_x64-setup.exe` | `1` | `8.680.549` | `c25914d0740bc0c16405de788d61ad3dfb00bb6ca600843fda68e15bb348ef25` | Supabase `launcher-updates` + CDN `:27080/launcher/` |
| `.agent/vps/updates/1.20.0.0.0.10a/launcher/Accio_RP_Launcher_0.0.9_x64-setup.exe.sig` | `1` | `448` | `1e5df80de51d07c5297cba826aa810023cd8b10a8697f442b6fdaadac1f037b6` | Supabase `launcher-updates` |
| `.agent/vps/updates/1.20.0.0.0.10a/launcher/latest.json` (`[OBRIGATÓRIA]`) | `1` | `1.220` | `856d5d2846bc28c75ae4efee4cbe2eff3e828aeff438a8242fd83f81b2184460` | Supabase `launcher-updates/latest.json` *(por último)* |
| `.agent/vps/updates/1.20.0.0.0.10a/launcher/manifest.json` (`1.20.0` / `FW 46.0.0` / `0.0.9.a` / `42` resources) | `1` | `7.263` | `ea1969dbd361990b4ba306fa2d5d223bf1686d1ebdc2d49a0c3dfcf33c867b46` | CDN `:27080/manifest.json` e Supabase `accio_settings.launcher_manifest` |

Auditoria automática do `server_1.20.0.0.0.10a.zip`:

- `BAD_CRC=None`, `BAD_SLASH=0`, **`LEAKED_COUNT=0`**, `MISSING=[]`
- `DATA_FILES=57` (57 JSONs públicos/exemplos em `server/data/`), `RESOURCE_COUNT=42` (`30` `hmp-*` + `12` `viccs-*`)
- `HMP_INV_PATCH=True` (`viccsWaitForConvergedAttach` + `VICCS LOCAL PATCH` preservado em `hmp-inventory/dist/server.js`)
- `HMP_LOOT_VER=0.13.0`, `VOICE_CORE_DEP=True` (`viccs-core` declarado em `viccs-voice/package.json`), `VOICE_CAST=False`, `VOICE_ENABLED=False`
- `server/ArcaneMPServer.exe` (`22.402.776` B, `ArcaneMP 1.20.0` / `Framework-46.0.0`)
- Testes (workspace completo): **`369/369` (`33` suítes, `0` falhas)** · `cargo test`: **`10/10`** · Notícias/Editor: **`10/10`** · `sync-news-content --check`: **OK**
- Clone limpo `git archive HEAD` (`QA-08` conhecido, sem `server/resources/hmp-*/` gitignored): `293` pass / `58` fail (`13` suítes que leem `hmp-*` diretamente)

---

## 2. Destino dos `hmp-*` (Auditoria Upstream `arcane-mp/foundations` `44ef561` · `v0.15.0`)

- **Compatibilidade upstream:** `COMPATIBILITY.md` oficial cobre até `ArcaneMP 1.18` (nenhum requisito obrigatório de `1.20.0`).
- **`hmp-inventory` (`0.12.0` + patch local):** **MANTIDO.** O upstream `0.15.0` (`native.ts`/`main.ts`) **ainda não** corrige a convergência pós-`NATIVE_APPLY_FAILED` em `rev + 1` nem retorna a Promise em `hmp:character:loading`, e uma substituição cega sobrescreveria PT-BR, ícones HL e `ui.url`. Patch validado por `viccs-core/test/inventory-load-convergence.test.js`.
- **`hmp-loot` (`0.13.0`):** **MANTIDO** (`World.setLootPolicy` + `worldLootRequest`, sem `World.suppressLoot`, compatível com `1.16+`–`1.20.0`).
- **Demais `28` `hmp-*` (`0.12.0`):** **MANTIDOS** sem troca (zero exigência `1.20.0`; `hmp-mysql 0.15.0` altera padrão `allowPublicKeyRetrieval` sem benefício para MariaDB local).
- **`playClip` (`upperBody`/`blendIn`/`blendOut`):** oportunidade futura — **não incluído** nesta entrega.

---

## 3. Segredos NÃO incluídos (preservar na VPS)

`server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json`, `server/data/viccs-core.json` e `server/data/viccs-admin-blips.json`.  
*Se for instalação nova, renomeie `server/server.json.template` para `server/server.json` e preencha `server-token` / `package-secret`. A chave privada do Tauri permanece apenas fora do repo em `%USERPROFILE%\.tauri\accio-rp-launcher.key`.*

---

## 4. Ordem Exata de Deploy (Windows Server — somente após autorização)

1. **Backup obrigatório para rollback:**
   - Pare `ArcaneMPServer.exe` na VPS.
   - Copie `server/` atual para `server_backup_1.19.3.0.0.9e/`.
   - Guarde cópia do `manifest.json` atual do CDN (`:27080`).
2. **Servidor primeiro (`1.20.0`):**
   - Extraia `server_1.20.0.0.0.10a.zip` sobrescrevendo a pasta pai de `server/` (nenhum segredo será sobrescrito).
   - Remova `server/.packages/` para regenerar `.fwpak` limpos no `Framework-46.0.0`.
   - Suba com `Start_Server_VPS_Turbo.bat` e confirme no log: `42` resources ativos, **`viccs-voice` sem aviso de dependência de `viccs-core`**, `modo=shadow | cast=false`, e `Voice Chat ... Sussurro 300cm, Normal 700cm, Grito 1500cm`.
3. **CDN HTTP `:27080`:**
   - Remova `arcanemp-client-1.19.3.zip` (após backup) e copie `launcher/dist-assets/client/arcanemp-client-1.20.0.zip` → `/client/arcanemp-client-1.20.0.zip`.
   - Copie `Accio RP Launcher_0.0.9_x64-setup.exe` → `/launcher/Accio_RP_Launcher_0.0.9_x64-setup.exe`.
   - Copie `launcher/manifest.json` → `/manifest.json`.
   - Valide HTTP `200` e SHA-256 em todas as URLs novas.
4. **Supabase Storage (`launcher-updates`) + `accio_settings`:**
   - Envie `Accio_RP_Launcher_0.0.9_x64-setup.exe` e `.sig` (**mantenha `0.0.5`–`0.0.8` no bucket para rollback**).
   - Atualize `public.accio_settings` (`key = 'launcher_manifest'`) via MCP com o conteúdo exato de `launcher/manifest.json` (preservando `countdown_timer`, notícias, jogadores e Cristais intactos).
   - Por último, substitua `latest.json` no bucket `launcher-updates`.

### Rollback

- **Servidor:** pare `ArcaneMPServer.exe`, restaure `server_backup_1.19.3.0.0.9e/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.
- **Launcher / Updater:** aponte `launcher-updates/latest.json` novamente para `Accio_RP_Launcher_0.0.8_x64-setup.exe` (preservado no bucket com `.sig`), restaure `accio_settings.launcher_manifest` (`0.0.8.a` / `1.19.3` / `45.2.0`) e `/manifest.json` + `arcanemp-client-1.19.3.zip` no CDN `:27080`.

---

## 5. Checklist de Reteste In-Game da Fase (`1.20.0` · Bahia = VPS +5h)

- [ ] **Login com cliente `1.20.0`:** conectar via Accio RP Launcher `0.0.9.a` (ou `ArcaneMPLauncher.exe` `1.20.0`) e confirmar spawn normal; no log do servidor confirmar sessão autenticada sem erro de versão.
- [ ] **Recusa de cliente antigo:** tentar conectar com cliente `1.19.3` (backup local) no servidor `1.20.0` (e/ou cliente `1.20.0` em servidor `1.19.3`); confirmar bloqueio/rejeição limpa antes do gameplay.
- [ ] **Launcher atualizando da versão anterior (`0.0.8.a` → `0.0.9.a`):** abrir Launcher `0.0.8.a`, confirmar aviso flutuante com tag `[OBRIGATÓRIA]`, baixar/instalar `0.0.9.a`, validar que `arcanemp-client-1.20.0.zip` (incl. `speech/`) sincroniza com SHA-256 exato sem resíduo da `1.19.3`.
- [ ] **Aglomeração / de-sync:** reunir 2+ jogadores na mesma área (Beco Diagonal e Castelo), verificar aparência/roupas/varinha/movimento sincronizados entre todos os clientes e sem `dropped/unadopted` indevido no log do servidor.
- [ ] **Voice PTT e aba `Voz` em sombra (`cast: false`):** testar `V` (PTT) + `F3` (`3/7/15 m`) com 2 jogadores; abrir aba `Voz` no Livro `ESC`, confirmar microfone + nível + calibração 3x binária dos 4 slots (`Reconhecido`/`Não reconhecido`) **sem conjurar feitiço e sem debitar mana**; no log confirmar `viccs-voice` iniciado **sem** warning de dependência de `viccs-core`.
- [ ] **Itens da leva 7 ainda pendentes de validação em jogo:**
  - [ ] **`/voice` abrindo e fechando sem travar:** testar `ESC`, botão Fechar e `/voice` novamente — movimento, HUD, `ESC` e chat voltam sempre (zero `controlsLocked=true` preso).
  - [ ] **Preview do inventário `ready`:** abrir inventário e confirmar `rx > 0`, `ready=true`, sem timeout/retry em loop e sem regredir a preview do Livro.
  - [ ] **Relog sem descarte de vassoura:** relogar repetidas vezes e confirmar no log convergência limpa via patch local `hmp-inventory` (`[VICCS PATCH] Inventory load converged` se houver `rev N` divergente), sem `Could not load inventory` falso nem perda de `BroomDarkWizard1`.
  - [ ] **Fome e sede drenando vida:** zerar fome ou sede, confirmar aviso diegético PT-BR + graça `16s`, dreno gradual (`-5`/`-6`/`-11`), parada imediata ao comer/beber e `setHealthRecovery(true)` ao reviver.
  - [ ] **Wiggenweld curando e recusando com vida cheia:** usar poção ferido (sobe vida e consome 1 unidade após relog); com vida cheia recusa em PT-BR sem consumir.
  - [ ] **FSM da varinha nomeando transições no log:** procurar `[viccs-ui][wand-fsm]` exibindo `GUARDADA`, `SACANDO`, `NA_MAO`, `GUARDANDO`, `BLOQUEADA_MANA` com causa (sem spam).
