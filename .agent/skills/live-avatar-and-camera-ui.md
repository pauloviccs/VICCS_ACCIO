# Skill: Avatar 3D Vivo, Câmera Cinematográfica & Substituição de UIs (ArcaneMP `1.18.2`)

> **Fontes Oficiais:** `https://docs.arcane.mp/guides/user-interface/avatar-preview/`, `/web-views/`, `/hud-and-nametags/`, `/keys-and-menus/`, `/camera-and-sound/camera/`, `/players/appearance/` e `.agent/context/arcanemp-scripting-foundations.md`.

---

## Quando Usar
Sempre que uma interface in-game (Inventário/Equipamento, Criador de Personagem, Seletor, Loja, Emotes, Ficha do Jogador, Onboarding/Spawn ou Hub Principal) precisar exibir:
- O **personagem 3D em tempo real** integrado a uma WebView CEF (`AvatarPreview`, `CreatorPreview`, `LocalPlayer.emotePreview`);
- **Troca visual de vestes, acessórios e varinha** (`Player.gear`, `Player.wand`, `LocalPlayer.equippedGear`, `LocalPlayer.availableGear`);
- **Câmera cinematográfica, órbita ou enquadramento lateral** (`Camera`, `CreatorPreview.setCamera`, `Hud.hideGroup`);
- **Substituição oficial de UIs HMP** (`hmp.inventory.ui/v1`, `hmp.emotes.ui/v1`, `Game.setMenuPageEnabled`).

---

## 1. Regra de Hardware & Arquitetura Visual no CEF

1. **WebViews CEF no ArcaneMP rodam sem GPU:** nunca usar Three.js/WebGL pesado dentro de painéis in-game (`"Pages render without the GPU, so leave heavy animation and WebGL out"`). Na `v1.16.0+`, chat e menus CEF são compatíveis com DLSS/FSR Frame Generation sem flickering, e o *Skin Cache* padrão de `1 GB` evita partes faltando em multidões.
2. **Para 3D real no jogo, usar as primitivas nativas da Unreal Engine:**
   - **Equipamentos, vestes e corpo do jogador em painéis:** `AvatarPreview` (dentro de um `#hole` transparente no CEF).
   - **Criador de Personagem em tela cheia:** `Creator` + `CreatorPreview` diretamente no mundo.
   - **Miniaturas/retratos de fichas e emotes:** `Portrait.capture()` (cacheado por look/pose) ou `LocalPlayer.emotePreview()`.
   - **Itens individuais (poções, ervas, cartas, vassouras) e varinhas:** usar os ícones nativos em `fw://resources/hmp-inventory/dist/icons/...` (1.848 itens) + recortes PNG / Guia de Campo de varinhas em `fw://resources/viccs-ui/ui/assets/wands/...` com inspeção 2.5D/CSS leve, ou equipar/segurar no avatar quando aplicável (`Player.gear` / `LocalPlayer.wand` / `equipProp`).
3. **`AvatarPreview` aceita apenas `subject: "self"`:** não há renderizador nativo isolado para objetos soltos dentro de um `#hole`; itens vestíveis e varinhas são visualizados em 3D **sobre o próprio personagem vivo**.

---

## 2. Padrão `AvatarPreview` + `#hole` Transparente (Inventário / Equipamento / Ficha)

### 2.1 Regras Obrigatórias do `#hole`
1. **Nada opaco atrás do `#hole`:** `html, body` devem ter `background: transparent`. Pintar o restante do painel com `box-shadow: inset 0 0 0 2px var(--house-border), 0 0 0 100vmax var(--color-surface)` no `#hole` (com `overflow: hidden` no container `.shell`/`.pane`) ou recortando o fundo ao redor.
2. **Proibido animar o `#hole`:** o `AvatarPreview` desenha 1–2 frames atrás do CEF. Se o modal entrar com `scale`/`translate`, enviar `visible: false` durante a transição e só enviar `getBoundingClientRect()` após `animationend`/`transitionend` (ou usar apenas fade de opacidade sem mover o `#hole`).
3. **Respeitar o dono único da figura:** cada cliente possui **1 figura** compartilhada entre `AvatarPreview` e `LocalPlayer.emotePreview`. Sempre chamar `AvatarPreview.destroy(id)` ao fechar a view, trocar para aba sem preview (`visible: false` ou `destroy`), carregar mapa ou parar o resource (`resourceStop`).
4. **Match de cor com `backdrop.match: true`:** configurar `backdrop: { color, gradient, match: true }` e ouvir `window.addEventListener("amp:hole:cover", (e) => { hole.style.background = e.detail?.cover ?? ""; })` para manter a cor idêntica ao CSS em qualquer hora do dia (SDR).

### 2.2 Template Client (`client/main.js`)
```javascript
let previewId = 0;
let currentYaw = -15;

function openWithAvatar(view, bgColor, bgBottom) {
    previewId = AvatarPreview.create({
        anchor: { view, rect: { x: 0, y: 0, w: 0, h: 0, visible: false } },
        backdrop: { color: bgColor, gradient: bgBottom, match: true },
        camera: { framing: 'full', yaw: currentYaw },
        light: { rig: 'studio', scale: 1 },
        world: { scale: 1.0, depth: 120, margin: 16, isolate: true },
    });

    Web.on(view, 'avatar:hole', (hole) => {
        if (!previewId) return;
        AvatarPreview.update(previewId, {
            anchor: {
                view,
                rect: {
                    x: Number(hole?.x) || 0,
                    y: Number(hole?.y) || 0,
                    w: Number(hole?.w) || 0,
                    h: Number(hole?.h) || 0,
                    visible: Boolean(hole?.visible),
                },
            },
        });
    });

    Web.on(view, 'avatar:rotate', (payload) => {
        if (!previewId) return;
        currentYaw = ((currentYaw + (Number(payload?.deltaYaw) || 0)) % 360 + 360) % 360;
        AvatarPreview.update(previewId, { camera: { yaw: currentYaw } });
    });

    Web.on(view, 'avatar:framing', (payload) => {
        if (!previewId) return;
        const framing = ['full', 'body', 'head'].includes(payload?.framing) ? payload.framing : 'full';
        AvatarPreview.update(previewId, { camera: { framing } });
    });
}
```

### 2.3 Template DOM (`ui/app.js`)
```javascript
const hole = document.getElementById('avatar-hole');
let lastSent = '';

function reportHole(force = false, allowVisible = true) {
    if (!hole) return;
    const box = hole.getBoundingClientRect();
    const visible = allowVisible && box.width > 10 && box.height > 10;
    const payload = {
        x: Math.round(box.left),
        y: Math.round(box.top),
        w: Math.round(box.width),
        h: Math.round(box.height),
        visible,
    };
    const key = JSON.stringify(payload);
    if (key === lastSent && !force) return;
    lastSent = key;
    callEvent('avatar:hole', key);
}

window.addEventListener('amp:hole:cover', (event) => {
    if (hole) hole.style.background = event.detail?.cover ?? '';
});

if (typeof ResizeObserver === 'function' && hole) {
    new ResizeObserver(() => reportHole(false)).observe(hole);
}
window.addEventListener('resize', () => reportHole(false));
```

---

## 3. Criador & Seletor Cinematográfico (`CreatorPreview` + `Camera`)

1. **Enquadramento Lateral (estilo The Sims 4 / BG3):** usar `CreatorPreview.setCamera({ dist, height, pitch, fov, shift })` ajustando `shift` (ex.: `shift: -28` a `-42` dependendo do preset `full`/`face`/`bust`) para posicionar o personagem livre à esquerda/centro enquanto o painel minimalista flutua à direita em `#141010` translúcido (superfície da Nova IDV ACCIO).
2. **Rotação Fluida & Zoom:** suportar arraste horizontal no canvas vazio do CEF (`pointermove` -> `callEvent('creator:rotate', { yaw })`), botões de zoom (`dist`/`height` para Rosto / Busto / Corpo Inteiro) e `CreatorPreview.freeze()` ou `CreatorPreview.playIdle()` durante edição de cabelo/maquiagem.
3. **Limpeza Garantida:** sempre chamar `CreatorPreview.restoreCamera()` e `CreatorPreview.freeze(false)` no cancelamento, confirmação e `resourceStop`.

---

## 4. Câmeras Cinematográficas & Higiene de HUD

1. **Esconder HUD nativa sem alterar preferências do jogador:** usar `Hud.hideGroup(group)` em `Hud.groups()` ao abrir experiências full-viewport (Intro/Onboarding, Seleção, Chapéu Seletor em cena) e `Hud.showGroup(group)` ao sair — **nunca** `Settings.setHud`.
2. **Limpar câmera em qualquer saída:**
   - Sempre chamar `Camera.clearLookAt()` antes de um novo `Camera.activate()` ou `Camera.restore()`.
   - Verificar `if (Camera.active) Camera.restore({ duration: 0 })` em `resourceStop`.
   - Parar fades presos com `Camera.stopFade()` em fluxos de erro/desconexão.
3. **Suprimir páginas nativas substituídas:** se um resource VICCS assumir Inventário ou Equipamento no lugar do Field Guide nativo, manter `Game.setPauseMenuEnabled(false)` (já gerenciado pelo `viccs-ui` para o Livro do Jogador) ou `Game.setMenuPageEnabled('inventory', false)` / `'gear'`, conforme a arquitetura do hub.

---

## 5. Contratos de Substituição HMP (`hmp.inventory.ui/v1` & `hmp.emotes.ui/v1`)

- **Inventário (`hmp.inventory.ui/v1`):** configurável em `server/data/hmp-inventory.json` (`"ui": { "url": "fw://resources/..." }`).
  - Nota: o `hmp-inventory/dist/client.js` padrão encaminha apenas `ready`, `close`, `refresh`, `use`, `model`, `actionError`, `configure` e `viccs:theme`. Para acoplar `AvatarPreview`, `LocalPlayer.equippedGear()`, `LocalPlayer.availableGear()` e `Player.gear.apply` / `Player.wand.setStyle`, o módulo cliente (em `viccs-inventory` ou adaptação compatível no bridge) deve gerenciar o `AvatarPreview` + eventos de equipamento autoritativo no servidor.
- **Emotes (`hmp.emotes.ui/v1`):** configurável em `server/data/hmp-emotes.json`, com suporte nativo a `LocalPlayer.emotePreview` e `Portrait.capture`.

---

## 6. Checklist Antes de Codar

1. A UI mantém a Nova IDV ACCIO (`#0A0808`, `#141010`, ouro `#D89B35`/`#F5D276`, `Cinzel` + `Plus Jakarta Sans`), `[data-house-theme]`, `.frame` + `.frame-corner` e `--bevel` de `viccs-ui/ui/tokens.css`? As cores de `backdrop` do `AvatarPreview`/`CreatorPreview` estão nos tons escuros quentes novos (`#141010`/`#0A0808`) com `backdrop.match: true`, conforme a doc oficial?
2. Nenhum `#hole` do `AvatarPreview` está sendo animado com `transform` enquanto `visible: true`?
3. Todo recurso vivo (`AvatarPreview`, `CreatorPreview`, `Camera`, `Hud.hideGroup`, `Hmp.input.controls`) é liberado em `close`, `cancel`, `playerDisconnect` e `resourceStop`?
4. Toda ação de equipar, consumir, mover item, alterar estilo de varinha ou confirmar aparência é validada no servidor (`Server-Authoritative`)?
5. **Primitivas de Câmera, Áudio, Chaos Cloth & MenuGate (`1.16.0 – v1.18.2 / FW 44.4.0`):** manter `world: { scale: 1.0, depth: 120, margin: 16, isolate: true }` no `AvatarPreview` (escalas menores distorcem/explodem Chaos Cloth de vestes e cabelos; na `1.18.2`, a luz de estúdio não vaza para o mundo/neblina, o preview não desliza 1 frame ao mover a câmera e escala `1.0` não reconstrói roupas a cada 500ms). Utilizar `Billboards` (`create`/`update`/`destroy`) para exibir imagens ou WebViews offscreen não interativas diretamente sobre superfícies/materiais 3D de entidades; utilizar `Camera.worldToScreen` / `Camera.screenToRay` para projeções/raycasts diegéticos, `Web.showView(id)` sempre **antes** de `Web.focusView(id, false)`, `Audio.setMutedEvents`, respeitar `MenuGatePages` e nunca invocar métodos `_*` (`Portrait._*`).

