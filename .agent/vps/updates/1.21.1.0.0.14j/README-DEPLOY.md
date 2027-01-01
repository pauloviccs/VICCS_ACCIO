# Deploy Wave 1.21.1.0.0.14j — Morte no Chão, 20 Feitiços + Debuffs, Slots Rápidos, Tela de Carregamento (`viccs-loading`) & Grimório Gamificado

- **Pacote Servidor:** `server_1.21.1.0.0.14j.zip`
- **Tamanho:** `240995380` bytes | **Entradas:** `3056` (`38` arquivos sobre `14i`, incl. novo resource **`viccs-loading`** = **`49` resources**, `data/viccs-spells-balance.json` gitignored)
- **SHA-256 Servidor:** `94a1659ae5cd9f7d0f04ed2aacf1aa2054677505f49dc4423c81f013ba7d750e`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_LOADING=True HAS_DEBUFFS=True HAS_EFFECTS=True HAS_BAL=True HAS_VILLAGES=True HAS_ZONES=True CF_MODS=16 RES_COUNT=49`
- **Cliente ZIP (inalterado de `14f`):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`)
- **Rollback preservado:** `rollback/manifest.json.pre_14j_14i`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.1.prepared.json` (`resources.serverVersion = "1.21.1.0.0.14j"`, **`49` resources**, `16` mods CurseForge)

## Destaques da wave (`logs/92`)
1. **Morte/desmaio derruba no chão (`downedService.js`):** `player.setRagdoll(true)` ao cair em desmaio/`playerDied` (fallback `setCrouching(true)`), `setRagdoll(false)` ao reviver/limpar, e listener no evento primário `playerDownedEnded`.
2. **Avada Kedavra letal + Crucio pesado + Imperius + 20 feitiços (`spell-effects.js`):**
   - Corrigidos Bug A (sem `pvp²` nem remultiplicar `overrideDamage`), Bug B (sem absorção dupla de escudo), Bug C/D (nativos também executam efeitos server-side: `AvadaKedavra`, `Crucio`, `Imperius`, `Descendo`, `Depulso`, `ArrestoMomentum`, `Transformation`), e 20 `castAbility` quebrados em `logs/92`.
   - `AvadaKedavra` (`9999`, letal instantâneo até `2800 cm`), `Crucio` (`75` + `3×25` DoT = `150` + debuff `"Dor Atroz"`), `Imperius` (`45` + `"Sob Imperius"`), `ExpectoPatronum` (self-heal `25` + escudo `30` sempre), `Episkey` (`35` + revive), `Incarcerous` (`18` + root), `FiendFyre` (AoE `1200 cm`, `65` + `3×18` DoT), `Oppugno` (`38`), `Obliviate` (`"Memória Apagada"`), `Petrificus` (`24` + ragdoll `3.5s`), `Silencio` (`silencedUntil` `4.5s`), `Reducio`/`Engorgio`/`Transformation` (`setScale` com restore), `Descendo` (`30` + ragdoll `1.2s`), `Aguamenti` (`20` + apaga chamas), `Confundo` (`14` + `"Confuso"`), `Depulso` (`22` + knockback `+420 cm`), `ArrestoMomentum` (`slow_freeze` `4.5s`).
   - **Overlay diegético de debuffs:** `viccs-spells/ui/debuffs/` (`zIndex: 185`, PNGs reais dos feitiços, countdown, vinheta temática, zero `backdrop-filter`).
3. **Slots rápidos & Cooldown/Mana server-authoritative:** removidos **`Expulso`, `Protego`, `Stupefy` e `Revelio`** dos 4 slots rápidos (sanitizados automaticamente no load/sync); cooldown, mana, `silencedUntil` e `manaDepleted` (`viccs:needs:manaDepleted`/`manaRecovered`) validados no servidor para **todos** os casts (`slot`, `voice`, **`native`**) com `viccs:spells:nativeBlock` e `viccs:spells:manaLock`; `Stupefy` CD ajustado de `0.2s` → `2.5s`.
4. **Nova Tela de Carregamento (`viccs-loading`, `49º` resource / `14º` manifesto):** fiel às 2 referências Nano Banana — vídeo de fundo personalizável + áudio, Play/Pause, Loop, Mute/Volume (`localStorage`), logo animada `ACCIO_4Colors_RBG.svg`, dica RP, aviso de cadastro no website, 3 botões clicáveis, painel expandível "Info", `zIndex: 250`, fechamento suave em `loadingFinished`, **21 campos no Dashboard com hot-reload `5s`**.
5. **Front-end de Feitiços Gamificado (`K` + Livro `Grimório`):** clique rápido no card (slot selecionado ou próximo vazio), micro-botões **`1` `2` `3` `4`**, **drag-and-drop** direto nos 4 espaços com destaque dourado, e seção separada **"Feitiços Nativos · Atalhos Fixos"**.

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server.json`, `viccs-characters.json` (**não** vai no ZIP), segredos e `server/data/overrides/`.
2. Extrair `server_1.21.1.0.0.14j.zip` (inclui `resources/viccs-loading/` e `data/viccs-spells-balance.json`), confirmar boot **`49/49`** e **`14` manifests** no Dashboard.
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM** e virar Supabase **somente após HTTP `200` + SHA-256** (`94a1659a…` / `9c50a860…`).
4. **Aceite em jogo (`1360x768` e `1920x1080`):** tela de carregamento (`play/pause`, `loop`, `mute`, `Info`, botões); morte/desmaio derrubando no chão; `AvadaKedavra` matando instantâneo; `Crucio` dano alto + debuff; `Obliviate`/`Imperius`/`Confundo`/`Silencio` exibindo chips de debuff; `Expulso`/`Protego`/`Stupefy`/`Revelio` fora dos 4 slots e barrados em CD/sem mana; equipar rápido `1–4` e drag-and-drop no `K` e no Livro.
