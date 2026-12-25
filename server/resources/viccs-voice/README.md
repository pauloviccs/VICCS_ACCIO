# viccs-voice (PoC descartável)

Prova de conceito descartável de conjuração por voz usando **apenas** a API nativa local `Speech` do **ArcaneMP 1.20.0** (`sherpa-onnx` + `zipformer2` + `whisper/tiny.en` em `client/speech/` — nenhum áudio sai da máquina, sem CEF Web Speech e sem reconhecedor próprio).

## Estado padrão (seguro)

- `config/default.json` vem com **`speechCastEnabled: false`** e **`cast: false`**.
- Por padrão roda em **modo sombra (só log/diagnóstico)**: ouve somente os 4 slots aprendidos quando **PTT está segurado E a varinha está sacada**, mede latência e registra no console, **sem conjurar e sem debitar mana**.
- Atalho do painel de diagnóstico: **`F8`** (ou comando `/voice`).

## APIs reais verificadas no binário `client/ArcaneMPClient.dll` (1.19.3, mantidas como base na 1.20.0)

### `Speech`
- `Speech.isAvailable(): boolean` — `true` apenas em sessão, com voz ligada, microfone aberto e modelo carregado.
- `Speech.incantations(): string[]` — 21 IDs fixos embutidos no cliente.
- `Speech.listen(ids: string[]): void` — substitui a lista deste resource; lança `TypeError` para ID desconhecido.
- `Speech.stop(): void` — para a escuta (fallback seguro no client: `Speech.listen([])`).
- Evento `incantation` — payload **`{ id: string }` apenas** (sem áudio bruto, sem texto livre, sem score/confiança). Por isso `minConfidence` é `null` no `config/default.json`.

### `Voice`
- `Voice.getInputDevice()`, `Voice.getInputDevices()`
- `Voice.getTransmitMode()` (`'pushToTalk' | 'voiceActivity'`)
- `Voice.getPushToTalkKey()`
- `Voice.isTalking()`
- `Voice.getInputLevel()` (`0..1` somente enquanto `isTalking()` é `true`)

### `LocalPlayer.wand` & `Spells`
- `LocalPlayer.wand.isEquipped(): boolean | null` (`null` sem pawn)
- `Spells.cast(slotIndex)` / `Spells.fizzle()` / `Spells.loadout(idx)` / `Spells.currentLoadout()`

## Cruzamento real: 21 `incantations` (1.19.3) × catálogo Accio (39 feitiços)

- **21/21** IDs do `Speech.incantations()` existem no catálogo `hmp-spells` e no catálogo Accio (incluindo o alias `Bombarda → Expulso`, porque o binário emite `{ id: "Expulso" }` ao ouvir `"bombarda"` ou `"expulso"`).
- **17 feitiços** do catálogo Accio **não** existem em `Speech.incantations()` 1.19.3: `Alohomora`, `Aguamenti`, `Confundo`, `Disillusionment`, `Engorgio`, `Episkey`, `ExpectoPatronum`, `FiendFyre`, `Finite`, `Firestorm` (colisão intencional: `incantation: "Incendio"`), `Incarcerous`, `Obliviate`, `Petrificus`, `Reducio`, `Silencio`, `Stupefy`, `Transformation`.

## Limitações conhecidas (não provado nesta PoC)

1. **Matriz de acerto pt-BR pendente**: o diretório `client/speech/` embarca `whisper/tiny.en` + modelo `zipformer2` com fonemas ARPABET (inglês). Falta teste real em campo com sotaques pt-BR da equipe.
2. **Sem score/confidence**: a API `Speech` não expõe confiança numérica nem transcrição livre; portanto não é possível filtrar por `minConfidence` sem modificar o host.
3. **Reembolso de mana (`viccs-needs.refundMana`)**: o `viccs-voice` agora usa `viccs-needs.refundMana` nativo (incluindo unwrap de `viccsNeeds.needs`); o ledger local (`voice_credit_ledger_fallback`) fica aposentado apenas como fallback de segurança se `viccs-needs` estiver indisponível ou lançar erro.
4. **Modo prática**: fornece apenas feedback binário (`Reconhecido` / `Não reconhecido`). Não promete nem realiza treino/adaptação do modelo.

## Testes

```bash
node --test server/resources/viccs-voice/test/voice-poc.test.js
```
