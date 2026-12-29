# viccs-voice

Conjuração por voz **server-authoritative** usando **apenas** a API nativa local `Speech` do **ArcaneMP 1.20.3** (`FW 46.1.0`, `sherpa-onnx` + `zipformer2` + `whisper/tiny.en` em `client/speech/` — nenhum áudio sai da máquina, sem CEF Web Speech e sem reconhecedor próprio).

## Estado padrão (conjuração ativa com rollback rápido)

- `config/default.json` vem com **`speechCastEnabled: true`** e **`cast: true`**.
- **Rollback rápido para modo sombra (só log)**: defina `speechCastEnabled: false` e `cast: false` em `config/default.json`.
- Fora da calibração, a escuta **só** ativa quando **PTT está segurado E a varinha está sacada** e fica restrita aos **4 slots nativos aprendidos** (`maxSlots: 4`).
- Calibração (`practice === true`) **nunca** conjura nem debita mana.
- Atalho do painel de diagnóstico: **`F8`** (ou comando `/voice`).
- `runtimeVersion` é resolvido dinamicamente (`Server.version` / `Client.version` → `config.runtimeVersion` → `'1.20.3'`).

## Janelas, limiares e proteção contra falso positivo (`config/default.json`)

| Chave | Padrão | Função |
| --- | --- | --- |
| `maxSlots` | `4` | Escuta restrita aos 4 slots nativos equipados e aprendidos. |
| `minPttHoldMs` | `120` | Rejeita toque acidental curtíssimo de PTT em modo `cast` (`0` em calibração). |
| `clientDebounceMs` | `650` | Debounce mínimo no cliente entre dois eventos consecutivos. |
| `filters.allowDuplicateWindowMs` | `450` | Bloqueia repetição do mesmo `speechId` dentro da janela (cliente e servidor). |
| `filters.maxEventsPerWindow` / `filters.windowMs` | `4` / `3000` | Rate limit por jogador no servidor. |
| `globalCooldownMs` | `1200` | Cooldown global curto entre conjurações por voz aceitas. |
| `castAckTimeoutMs` | `2500` | Timeout para ack de `Spells.cast`; ao expirar dispara fizzle + reembolso total de mana. |
| `minConfidence` | `null` | `Speech` do ArcaneMP 1.20.0 emite apenas `{ id: string }` (sem score/confiança). |
| `castAnimation` | `{ clip: null, upperBody: true, blendIn: 0.12, blendOut: 0.18 }` | Opcional; `playClip` é envolvido em `try/catch` para ignorar graciosamente `unsupported_option` do FW 46.1.0 sem bloquear `Spells.cast`. |

## Persistência real via `hmp-core` metadata

- **Microfone (`viccs.voice.device`)**: salvo por conta (fallback personagem/memória). Normaliza numeração dinâmica do Windows (ex.: `"Microfone (3- Fifine Microphone)"` → `"microfone (fifine microphone)"`). Se o salvo divergir do endpoint ativo, sinaliza `deviceFallback: true` + mensagem PT-BR, aplica o match normalizado quando existir e converge via `viccs:voice:saveDevice`.
- **Calibração (`viccs.voice.calibration`)**: salva por personagem (`{ target, bySpeechId: { [speechId]: { hits, target, calibrated, lastAt } } }`). Ao relogar, feitiços calibrados seguem como `Calibrado`.

## Logs estruturados

- Calibração: `[viccs-voice][calibration] player=#<id> slot=<n> speech=<id> attempt=<hits>/<target> heard=<heard> recognized=<bool> confidence=n/a cast=false manaBefore=<v> manaAfter=<v> unchanged=<bool>`
- Mana (débito/reembolso): `[viccs-voice][mana] action=debit|refund player=#<id> req=<reqId> spell=<id> amount=<v> method=<metodo> balance=<v>`
- Microfone: `[viccs-voice][device] player=#<id> saved=<device> key=<normalizada> storage=<destino>`

## APIs nativas usadas (ArcaneMP 1.20.3)

### `Speech`
- `Speech.isAvailable(): boolean` — `true` apenas em sessão, com voz ligada, microfone aberto e modelo carregado.
- `Speech.incantations(): string[]` — 21 IDs fixos embutidos no cliente.
- `Speech.listen(ids: string[]): void` — substitui a lista deste resource; lança `TypeError` para ID desconhecido.
- `Speech.stop(): void` — para a escuta (fallback seguro no client: `Speech.listen([])`).
- Evento `incantation` — payload **`{ id: string }` apenas** (sem áudio bruto, sem texto livre, sem score/confiança).

### `Voice`
- `Voice.getInputDevice()`, `Voice.getInputDevices()`, `Voice.setInputDevice(name)`
- `Voice.getTransmitMode()` (`'pushToTalk' | 'voiceActivity'`)
- `Voice.getPushToTalkKey()`
- `Voice.isTalking()`
- `Voice.getInputLevel()` (`0..1` somente enquanto `isTalking()` é `true`; estritamente `0` em silêncio)

### `LocalPlayer.wand` & `Spells`
- `LocalPlayer.wand.isEquipped(): boolean | null` (`null` sem pawn)
- `LocalPlayer.playClip(clip, { upperBody, blendIn, blendOut })` (opcional e tolerante a `unsupported_option`)
- `Spells.cast(slotIndex)` / `Spells.fizzle()` / `Spells.loadout(idx)` / `Spells.currentLoadout()`

## Cruzamento real: 21 `incantations` (1.20.0) × catálogo Accio (39 feitiços)

- **21/21** IDs do `Speech.incantations()` existem no catálogo `hmp-spells` e no catálogo Accio (incluindo o alias `Bombarda → Expulso`, porque o binário emite `{ id: "Expulso" }` ao ouvir `"bombarda"` ou `"expulso"`).
- **17 feitiços** do catálogo Accio **não** existem em `Speech.incantations()` 1.20.0: `Alohomora`, `Aguamenti`, `Confundo`, `Disillusionment`, `Engorgio`, `Episkey`, `ExpectoPatronum`, `FiendFyre`, `Finite`, `Firestorm` (colisão intencional: `incantation: "Incendio"`), `Incarcerous`, `Obliviate`, `Petrificus`, `Reducio`, `Silencio`, `Stupefy`, `Transformation`.

## Limitações conhecidas

1. **Matriz de acerto pt-BR pendente**: `client/speech/` embarca `whisper/tiny.en` + modelo `zipformer2` com fonemas ARPABET (inglês). Falta teste real em campo com sotaques pt-BR.
2. **Sem score/confidence**: a API `Speech` não expõe confiança numérica nem transcrição livre; por isso `minConfidence` é `null`.
3. **Reembolso de mana (`viccs-needs.refundMana`)**: usa `viccs-needs.refundMana` nativo (incluindo unwrap de `viccsNeeds.needs`); o ledger local (`voice_credit_ledger_fallback`) só entra se `viccs-needs` estiver indisponível ou lançar erro.
4. **Calibração**: feedback estritamente binário (`Reconhecido` / `Não reconhecido`). Não promete nem realiza treino/adaptação do modelo.

## Testes

```bash
node --test server/resources/viccs-voice/test/voice-poc.test.js
```
