# Estrutura de pastas — Assets HL no Accio

> Base: estrutura real conferida no repo em 17/12/2026 (`server/resources/viccs-ui/ui/assets/` já existe com `emblemas/`, `hl/`, `hud/`, `items/`, `maps/`, `seals/`, `wands/`; `hl/` com 129 arquivos). Isto **documenta e estende** o que existe — não é ordem para reorganizar o que já funciona. Mover/renomear asset existente só com tarefa explícita e grep de referências.

## 1. Árvore (UI/CEF — arquivo embarcado)

```text
server/resources/viccs-ui/
├── package.json                  # mafiahub.files: ["client/main.js", "ui/**/*"] — ui/ inteiro embarca
└── ui/
    ├── tokens.css                # Nova IDV (fonte visual da tela; asset HL não define cor/fonte)
    ├── fonts/                    # Cinzel, Plus Jakarta Sans, JetBrains Mono, EB Garamond (empacotadas)
    └── assets/
        ├── emblemas/             # brasões das casas — NUNCA assets/houses/
        │   ├── grifinoria.png    # (nomes atuais no repo têm acento/maiúscula; manter os existentes)
        │   ├── sonserina.png
        │   ├── corvinal.png
        │   └── lufa-lufa.png
        ├── hl/                   # assets extraídos do Hogwarts Legacy p/ UI
        │   ├── spells/           # UI/Icons/Spells        → incendio.png, accio.png, ...
        │   ├── potions/          # UI/Icons/Potions       → wiggenweld.png, ...
        │   ├── items/            # UI/Icons/Gear + itens  → ...
        │   ├── brooms/           # UI/Icons/Brooms        → ...
        │   ├── collectibles/     # colecionáveis/páginas   → ...
        │   └── icons/            # UI/Icons/Beasts, UI/Textures, UI/HUD, molduras, divisores
        ├── hud/                  # elementos próprios do HUD Accio (não-HL ou tratados)
        ├── items/                # ícones próprios/legados fora de hl/ (não duplicar com hl/items/)
        ├── maps/
        │   ├── radar/            # tiles — mesmo nome do mapa, SEM sufixo -radar
        │   └── blips/            # marcadores do minimapa
        ├── seals/                # selos próprios Accio
        └── wands/
            ├── cutouts/
            └── sketches/
```

Regras:

- Asset HL novo de UI entra em `hl/<categoria>/`. Se a categoria não existir (ex.: `beasts/`), criar só com uso real aprovado — não criar pasta vazia “para o futuro” nem espalhar em `icons/` o que tem categoria própria clara.
- `items/` (raiz) vs `hl/items/`: o que veio do HL vai para `hl/items/`; o legado próprio fica onde está. Antes de adicionar, procurar duplicado nos dois.
- Endereço para outra tela/resource: `fw://resources/viccs-ui/ui/assets/hl/spells/incendio.png`. Dentro da página, preferir caminho relativo.
- Fonte HL (`UI/Fonts/`) **não** entra por padrão: a Nova IDV já define as fontes empacotadas. Só com decisão explícita do Paulo, em `ui/fonts/`, com `@font-face` em `tokens.css`.

## 2. Engine (path, sem arquivo)

Nenhuma pasta nova: path `/Game/...` vive no catálogo/config do resource dono.

```text
server/
├── data/                         # configs versionadas/exemplo por sistema
│   ├── viccs-spells.example.json          # feitiço → ícone hl/spells + VFX /Game/VFX/... + som
│   ├── viccs-builder-catalog.example.json # prop → /Game/.../BP_... ou SM_...
│   ├── viccs-seating.example.json         # animação/assento → /Game/Animation/...
│   ├── viccs-inventory.example.json       # item → ícone + prop de chão
│   └── viccs-ui.example.json              # sons de UI / cues compartilhados
└── resources/
    ├── viccs-core/               # server-only: registry/EraGate/config/auditoria — SEM assets, SEM files
    ├── viccs-ui/                 # UI compartilhada + assets HL de UI (acima)
    ├── viccs-spells/  viccs-quests/  viccs-builder/  viccs-zones/
    ├── viccs-characters/  viccs-sorting/  viccs-economy/  viccs-needs/  viccs-admin/
    └── <resource>/config/*.default.json   # defaults do sistema, incl. paths validados
```

- Exemplo de entrada de catálogo (formato ilustrativo; seguir o schema real do arquivo):

```jsonc
{
  "incendio": {
    // origem FModel: Phoenix/Content/UI/Icons/Spells/<arquivo>.uasset
    "icon": "assets/hl/spells/incendio.png",
    // TODO [FModel]: confirmar em Phoenix/Content/VFX/ antes de preencher
    "vfx": null,
    "sound": null
  }
}
```

- `null` + `TODO [FModel]` + fallback é o estado honesto de asset não confirmado. Path preenchido sem confirmação no FModel é bug, não progresso.

## 3. Fora do repo (nunca versionar)

```text
C:\Ferramentas\FModel\            # ou equivalente na máquina do Paulo
├── FModel.exe
├── Output\Exports\               # exportação bruta (PNG/DD/modelo) — matéria-prima, não entrega
└── mapping\                      # .usmap da comunidade, se um dia precisar — fora do git
```

Também fora: chave AES (se existir), `.pak`/`.utoc`/`.ucas` do jogo, instalador de fork, screenshot de referência pesado. No repo só entra o PNG final otimizado e o path em config.

## 4. Nomenclatura

| Item | Padrão | Exemplo |
|---|---|---|
| Arquivo PNG novo | minúsculas, hífen, sem prefixo HL (`UI_T_Icon_`, `T_`) | `incendio.png`, `pocao-wiggenweld.png` |
| ID semântico (catálogo/evento) | minúsculas com `_` ou como o sistema já usa — não renomear ID existente | `incendio`, `house_points` |
| Path de engine | exatamente como no FModel, convertido | `/Game/VFX/.../VFX_NS_X.VFX_NS_X` |
| TODO de extração | comentário padronizado | `// TODO [FModel]: extrair de Phoenix/Content/UI/Icons/Spells/` |
| Tile de radar | mesmo nome do mapa | `maps/radar/<mapa>.jpg` (sem `-radar`) |
| Brasão | pasta `emblemas/` | nunca `houses/` |

Acentos/maiúsculas em arquivo existente (ex.: emblemas atuais) ficam como estão até uma tarefa própria de renomeação com grep de referências — renomear por estética quebra `fw://` silenciosamente.

## 5. Ao adicionar um asset (resumo)

1. Confirmar no FModel e anotar origem (`tutorial.md`).
2. PNG → `hl/<categoria>/` (ou pasta própria existente); path → catálogo do dono.
3. Conferir `mafiahub.files`, duplicado, peso e alpha.
4. Registrar origem/`TODO [FModel]` no catálogo; fallback se faltar.
5. Passar `checklist-assets.md` e verificar in-game.
