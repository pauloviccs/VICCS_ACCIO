# Deploy na VPS — Atualização `1.62.1.0.0.5a` (`Server v0.5.0` / 38 Resources)

> Pacote incremental completo contendo os novos sistemas (`viccs-needs`, `viccs-spells`, `viccs-quests`), upgrades de HUD/minimap/bússola, selos oficiais e políticas nativas (`viccs-ui`), painel admin com **Reiniciar Criação** (`viccs-admin`), integrações (`viccs-core`, `viccs-characters`, `viccs-sorting`), políticas de magia (`hmp-spells.json`) e sincronia do **Manifesto do Launcher (`launcher/manifest.json`)**.

## 1. Estrutura desta Pasta (Espelho da Raiz do VPS)

```text
1.62.1.0.0.5a/
├── INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5a.md
├── launcher/
│   ├── manifest.example.json          (38 resources / serverVersion 0.5.0)
│   └── manifest.json                  (38 resources / serverVersion 0.5.0 / ArcaneMP 1.16.2)
├── scripts/
│   └── migration_accio_rp.sql         (espelho atualizado do manifesto para Supabase)
└── server/
    ├── README.md
    ├── data/
    │   ├── hmp-spells.json            (regra inicial restrita apenas a Lumos)
    │   ├── viccs-needs.example.json
    │   ├── viccs-quests.example.json
    │   ├── viccs-spells.example.json
    │   └── viccs-ui.example.json
    └── resources/
        ├── viccs-admin/               (painel F4 completo + Reiniciar Criação de Personagem)
        ├── viccs-characters/          (handlers.js, supabaseBridge.js, vínculo preservado no reset)
        ├── viccs-core/                (ecosystemBridge.js e núcleo)
        ├── viccs-sorting/             (handlers.js e cerimônia)
        ├── viccs-needs/               (módulo completo; registro de consumíveis pré-DB)
        ├── viccs-spells/              (módulo completo + UI temática HL)
        ├── viccs-quests/              (Termos automáticos / F6, travelToMap Londres/Hogsmeade, UI temática HL)
        └── viccs-ui/                  (HUD bússola/quests direita, minimapa + radar, selos HL, política nativa `*`)
```

> **Sobre `client/` e `server/.packages/` (.fwpak):**
> - Os arquivos `.js`/UI/SVG dos resources **não** vão para a pasta `client/`: quando `ArcaneMPServer.exe` inicia no VPS após a cópia de `server/resources/`, o próprio servidor gera/atualiza os `.fwpak` em `server/.packages/` e os entrega automaticamente ao `ArcaneMPClient.dll` por hash na conexão (`filesBaseUrl`).
> - Caso o VPS ainda não tenha os binários `1.16.2` (`ArcaneMPServer.exe`, `libnode.dll`, `crashpad_handler.exe`, `arcanemp-client-1.16.2.zip`, `data/hmp-loot.json`), aplique também a pasta irmã `1.62.1/`.

---

## 2. Como Aplicar na VPS (`45.146.81.41`)

1. **Parar o servidor de jogo** (`ArcaneMPServer.exe`) na VPS.
2. **Copiar `server/`, `launcher/` e `scripts/`** de dentro de `1.62.1.0.0.5a/` para a raiz do projeto na VPS, aceitando sobrescrever os arquivos existentes.
   - Isso **não** sobrescreve `server/server.json`, `server/data/hmp-mysql.json`, nem `server/data/viccs-*.json` existentes.
3. **Reiniciar o serviço da CDN (`scripts/manifest-server.mjs`, porta `27080`)** se necessário para servir o novo `launcher/manifest.json` (`38` resources).
4. **Atualizar o espelho do manifesto no Supabase (`ACCIO_Rp` → SQL Editor)** para que o Launcher sincronize os 38 resources mesmo se a CDN estiver em cache:
   - Cole o conteúdo integral de `launcher/manifest.json` na tabela `public.accio_settings` (`key = 'launcher_manifest'`).
5. **Iniciar `ArcaneMPServer.exe`** na VPS e conferir nos logs a criação automática das 5 novas tabelas MariaDB (`viccs_character_needs`, `viccs_character_spells`, `viccs_character_spell_slots`, `viccs_character_terms`, `viccs_character_quests`) e a recompilação dos pacotes em `server/.packages/`.

