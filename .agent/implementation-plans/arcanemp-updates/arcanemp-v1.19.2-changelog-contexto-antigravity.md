# ArcaneMP v1.19.2 (stable) — Contexto de atualização para o Antigravity

> Documento de contexto para alimentar o Antigravity (agente de código do projeto Accio Roleplay | HL) com as informações da nova versão do ArcaneMP.
> Fonte: changelog oficial da v1.19.2, transcrito integralmente abaixo em inglês, sem alterações.
> Observação: o texto oficial identifica a versão como **v1.19.2**. Se a build instalada for outra numeração, confirmar antes de aplicar qualquer migração.

## Resumo executivo (leitura rápida)

- **Atualização obrigatória:** jogadores e donos de servidor precisam atualizar para a v1.19.2. Clientes e servidores anteriores à 1.19.0 **não conectam** nela.
- **Voice chat:** alcances reduzidos — fala normal 7 m (antes 25 m), sussurro 3 m (antes 8 m), grito 15 m (antes 60 m). Name tags continuam visíveis a 25 m.
- **Performance em servidor cheio:** atualizações (mira, timers, cuidado com feras etc.) só são enviadas quando algo muda e só para quem pode ver; entrada em servidor movimentado não congela mais os scripts por longos períodos ao carregar a lista de feitiços; menos microtravamentos (porta da Sala Precisa e entradas das casas).
- **Mundo sincronizado:** animais de fazenda e nove tipos de vida selvagem agora aparecem iguais para todos os jogadores.
- **Mods:** antes de copiar os mods do servidor, o jogo verifica espaço em disco; se não houver, a entrada para e informa quanto espaço cada mod precisa. Mod copiado parcialmente (ex.: disco cheio) não quebra mais o jogo a cada inicialização — é ignorado e recopado ao entrar de novo.
- **Correções de crash e visual:** crashes com formas animais (Diricawl, Chicken, Grouse), feras reagindo a atacante já removido, meshes de personagem modados; animações de forma animal parada; jogadores flutuando/afundando; ataques atravessando o personagem após voo de vassoura; cores da casa antiga em equipamentos; varinha guardada por script reaparecendo após esquiva; gelo do Glacius persistindo; Onyx Hippogriff perdendo a pelagem; entidades não aparecendo na 1.19.0.
- **Para criadores de servidor:** rotas de blip podem guiar com a Charmed Compass; scripts podem desligar a execução automática de um NPC específico; personagens podem seguir rotas aéreas, objetos podem carregar passageiros, scripts podem empurrar uma vassoura ou definir sua velocidade; objetos de nível reportam rotação e escala no mundo; os resources `roles`, `housing`, `npcs` e `rp-inventory` salvam sem bloquear o servidor, e parar um resource espera o save terminar.

## Implicações para o Accio (verificar antes de atualizar)

1. **Compatibilidade:** como clientes/servidores pré-1.19.0 não conectam na 1.19.2, a atualização do servidor exige comunicar os jogadores e alinhar a versão do launcher/cliente.
2. **Voice chat / RP:** os novos alcances (7 m / 3 m / 15 m) mudam a dinâmica de conversa em cena — considerar se regras de RP, tutoriais ou textos de ajuda citam os alcances antigos (25 m / 8 m / 60 m) e atualizar.
3. **Performance:** servidor alvo de 200 slots se beneficia das otimizações de rede e de entrada; validar em staging com carga antes de produção.
4. **Mods:** a checagem de espaço em disco e a recuperação de mod parcial afetam o fluxo de entrada dos jogadores; testar com o catálogo de mods do Accio.
5. **Resources:** se o Accio usa `roles`, `housing`, `npcs` ou `rp-inventory` (ou forks deles), o novo salvamento não bloqueante muda o comportamento ao parar resources — revisar scripts que assumiam save síncrono.
6. **Novas capacidades de script:** rotas aéreas para personagens, objetos com passageiros, controle de vassoura por script, blips com Charmed Compass e desligar execução automática por NPC podem destravar sistemas planejados — avaliar na fase correspondente, sem antecipar escopo.

---

## Changelog oficial — v1.19.2 (transcrição integral)

# v1.19.2

Players and server owners must update to v1.19.2. Clients and servers from before 1.19.0 cannot connect to it.

## Changes
- Voice chat ranges are now 7 m for normal speech, 3 m for whispering and 15 m for shouting, down from 25, 8 and 60 m. Name tags still show at 25 m.
- In a crowd, you now hear only the players nearest to you, and their voice arrives without falling behind.
- Farm animals and nine kinds of wildlife now appear the same for every player.
- Full servers run lighter: players' aim, timers, beast care and other updates are only sent when something changed, and only to the players who can see them.
- Joining a busy server no longer freezes its scripts for long stretches while the spell list loads.
- Fewer short freezes: the Room of Requirement door and house entrances no longer stall the game every few seconds while they are not loaded.
- Before copying a server's mods, the game now checks that your drive has room. If it does not, the join stops and tells you how much space each mod needs.

## Fixes
- Fixed a crash for everyone nearby when a player in a Diricawl, Chicken or Grouse form ran.
- Fixed a crash for everyone nearby when a beast reacted to an attacker that was already gone.
- Fixed a crash, or bones bending the wrong way, with some modded character meshes.
- Fixed the game crashing on every start after a mod was copied only in part, usually because the drive was full. The broken mod is now skipped, and joining the server again copies it again.
- Fixed players in an animal form twitching and walking off while they stood still.
- Fixed other players appearing to float a few centimetres above paths, or to sink into the floor after a size change.
- Fixed attacks and traces passing through your character after a broom ride.
- Fixed worn gear showing the old house colours after a house change.
- Fixed a wand put away by a script coming back out after a dodge.
- Fixed Glacius ice staying on screen after a frozen player thawed.
- Fixed the Onyx Hippogriff losing its coat after it spawned.
- Fixed some entities not showing up for players in 1.19.0.

## For server creators
- Blip routes can now guide players with the Charmed Compass.
- Server scripts can turn off automatic execution for a single NPC.
- Characters can follow paths through the air, objects can carry riders, and scripts can push a broom or set its speed.
- Level objects now report their world rotation and scale.
- The roles, housing, npcs and rp-inventory resources now save without blocking the server, and stopping a resource waits for its save to finish.
