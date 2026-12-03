# Deploy na VPS — Atualização `1.62.1.0.0.5b` (`Server v0.5.0` / 38 Resources)

> Pacote cumulativo (`1.62.1.0.0.5a` + `1.62.1.0.0.5b`) com todas as correções dos logs 11, 12 e 13: carregamento `fw://` das interfaces, trava pós-criação corrigida, Vestes estilo Sims 4 configuráveis sem presets e com bloqueio + bônus zero, atalho `I` e uso de itens no Inventário, Mapa `M`, Termos legais, spawn em Londres e coordenadas centralizadas.

## 1. Correções e Recursos Incluídos nesta Entrega

- **Termos em Tela Cheia, Carta, Gringotts e Grimório `[K]` (`viccs-quests` & `viccs-spells`):**
  - Corrigido o endereço das WebViews de relativo (`ui/...`, que gerava `ERR_NAME_NOT_RESOLVED` no `ArcaneMP.log`) para `fw://resources/viccs-quests/ui/...` e `fw://resources/viccs-spells/ui/index.html`. Agora tanto o botão **Abrir Pergaminho em Tela Cheia** (no Livro `[ESC]`) quanto `[F6]`, Carta e `[K]` carregam normalmente.
- **Trava na Câmera após Criar Personagem & Troca ao Vivo (`hmp-characters`):**
  - Movidas as funções `sanitizeWardrobeSelection` e `applyCreatorWardrobe` do escopo interno de `pushCreatorSnapshot` para o escopo global do módulo em `client.js` (eliminando os `ReferenceError` no `creator:wardrobe` e `creator:confirm`).
- **Etapa `3. Vestes` estilo Sims 4 + Config de Bloqueio e Status Zero (`server/data/viccs-creator-wardrobe.json`, `viccs-characters` & `hmp-characters`):**
  - Seleção individual por peça sem presets (**Roupa**, **Capa**, **Cachecol**, **Chapéu**, **Luvas**, **Óculos** + capuz) com troca em tempo real no modelo 3D e salvamento no personagem (`viccs:starterWardrobe`).
  - `server/data/viccs-creator-wardrobe.json` permite bloquear itens específicos (`blockedItems`), padrões (`blockedPatterns` — casas, uniformes, professores) e garante bônus zero acima de `initialStats` (`enforceZeroBonusStats: true`, `maxGearOffense: 0`, `maxGearDefense: 0`, `maxRarityTier: "Basic"`).
- **Inventário: Tecla `I`, "Usar Item" e Contraste (`hmp-inventory`, `viccs-ui` & `server/data/hmp-inventory.json`):**
  - Corrigido o parser de `hmp-inventory:use` quando o framework já entrega objeto desserializado (eliminando o falso `[Inventário] That slot is empty`).
  - Registrado atalho `I` para abrir/fechar o inventário (`hmp-inventory:openRequest` + fechamento por `I`/`Esc` na UI), ajustado o contraste do botão `.use:hover` no fallback de `hmp-inventory` e incluído `server/data/hmp-inventory.json` (sem duplicata de `sealed_letter` no kit inicial).
- **Mapa `M`, Spawn em Londres e Coordenadas (`viccs-ui`, `viccs-core`, `viccs-quests`, `viccs-admin`):**
  - Tecla `M` abre o mapa nativo; HUD nativa não vaza no Livro `ESC`; personagens novos viajam direto para Londres / Beco Diagonal e usam `server/data/viccs-locations.json`.

---

## 2. Estrutura desta Pasta

```text
1.62.1.0.0.5b/
├── INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5b.md
├── launcher/
│   ├── manifest.example.json
│   └── manifest.json
├── scripts/
│   └── migration_accio_rp.sql
├── server.zip
└── server/
    ├── README.md
    ├── data/
    │   ├── hmp-inventory.json                 (UI VICCS + sem carta duplicada)
    │   ├── hmp-spells.json
    │   ├── viccs-creator-wardrobe.json        (NOVO — bloqueio de trajes/casas + zero status)
    │   ├── viccs-creator-wardrobe.example.json
    │   ├── viccs-locations.json               (NOVO — coordenadas centralizadas)
    │   ├── viccs-locations.example.json
    │   └── viccs-*.example.json
    └── resources/
        ├── hmp-characters/
        ├── hmp-inventory/
        ├── viccs-admin/
        ├── viccs-characters/
        ├── viccs-core/
        ├── viccs-needs/
        ├── viccs-quests/
        ├── viccs-sorting/
        ├── viccs-spells/
        └── viccs-ui/
```

---

## 3. Como Aplicar na VPS (`45.146.81.41`)

1. Pare o `ArcaneMPServer.exe` na VPS.
2. Copie o conteúdo de `1.62.1.0.0.5b/` (`server/`, `launcher/`, `scripts/`) para a raiz da instalação na VPS e aceite sobrescrever os arquivos existentes (`viccs-characters.json` com chaves privadas não é tocado).
3. Inicie `ArcaneMPServer.exe` para recompilar os `.fwpak` de `hmp-characters`, `hmp-inventory`, `viccs-quests`, `viccs-spells`, `viccs-characters` e `viccs-ui` em `server/.packages/` e entregá-los aos clientes na próxima conexão.

