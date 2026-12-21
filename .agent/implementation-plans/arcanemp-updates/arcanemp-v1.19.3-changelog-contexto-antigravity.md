# ArcaneMP v1.19.3 — Contexto de atualização para o Antigravity

> Documento de contexto para alimentar o Antigravity (agente de código do projeto Accio Roleplay | HL) com as informações da nova versão do ArcaneMP.
> Fonte: changelog oficial da v1.19.3, transcrito integralmente abaixo em inglês, sem alterações.
> Versão anterior documentada: v1.19.2 (atualização obrigatória; clientes/servidores pré-1.19.0 não conectam nela).

## Resumo executivo (leitura rápida)

- **Feitiços x vassoura:** feitiços agora acertam jogadores montados em vassoura — antes atravessavam o piloto.
- **Altura do piloto:** jogadores em vassoura aparecem na altura real para os outros — antes eram vistos cerca de 83 cm mais altos.
- **Animações de andar:** cada jogador anda com as animações do gênero do seu personagem nas telas dos outros — antes todos pareciam andar como homem. Vale também para disfarces (disguises).
- **Andar mirando:** jogadores que andam enquanto miram agora mexem as pernas nas telas dos outros — antes deslizavam pelo chão.
- **Voice chat:** todo falante passa por jitter buffer, sem limite de quantos falantes simultâneos são tratados.
- **Para criadores de servidor:**
  - `Game.setCursorPosition(x, y)` — scripts podem posicionar o cursor do mouse. Só funciona com o cursor visível (control lock ou web view focada ativa); caso contrário, não faz nada e retorna `false`.
  - `Herbology.place` ganha a opção `hideReadyIcon` — esconde o ícone sobre a planta madura que mostra o nome da planta e o rendimento (yield) do próprio jogo. Usar se o servidor der uma quantidade diferente. O timer de crescimento e o prompt de coletar continuam aparecendo.
  - Scripts iniciam mais rápido e chamadas para eles custam menos — parte da atualização para o **Framework 45.2.0**.

## Implicações para o Accio (verificar antes de atualizar)

1. **Combate aéreo:** feitiços acertando pilotos de vassoura muda o PvP/voo — revisar regras de RP e qualquer sistema que assumia imunidade em voo.
2. **Animações:** gênero do personagem e disfarces passam a refletir nas animações vistas pelos outros; validar personagens/disfarces customizados do Accio.
3. **Voice chat:** jitter buffer sem cap de falantes — testar em cena cheia (servidor alvo de 200 slots) junto com os novos alcances da v1.19.2 (7 m / 3 m / 15 m).
4. **UI/scripts:** `Game.setCursorPosition(x, y)` pode ajudar fluxos de UI com cursor visível (control lock/web view); lembrar que fora dessas condições retorna `false` e não faz nada — tratar o retorno.
5. **Herbologia:** se o Accio customiza rendimento de plantas, usar `hideReadyIcon` em `Herbology.place` para não exibir o yield padrão do jogo e confundir o jogador.
6. **Framework 45.2.0:** scripts mais rápidos e chamadas mais baratas — revalidar performance e compatibilidade dos resources do Accio após a atualização.

---

## Changelog oficial — v1.19.3 (transcrição integral)

**ArcaneMP v1.19.3**

**Fixes**
- Spells now hit players riding a broom. Before, they flew straight through the rider.
- Players on a broom now appear at their real height. Other players used to see them about 83 cm too high.
- Each player now walks with the animations for their character's gender. Before, every player looked like they walked as a man on other players' screens. This also applies to disguises.
- Players who walk while aiming now move their legs on other players' screens. Before, they slid across the ground.
- Voice chat now plays every speaker through a jitter buffer, with no cap on how many speakers it handles at once.

**For server creators**
- Scripts can now place the mouse cursor with `Game.setCursorPosition(x, y)`. This only works while the cursor is visible, which means a control lock or a focused web view is active. Otherwise the call does nothing and returns `false`.
- `Herbology.place` takes a new `hideReadyIcon` option. It hides the icon above a ripe plant that shows the plant's name and the game's own yield. Use it if your server gives a different amount. The growing timer and the prompt to collect still show.
- Scripts start faster, and calls into them cost less. This is part of the update to Framework 45.2.0.
