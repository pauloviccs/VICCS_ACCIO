# Skill: Administração e Anti-Cheat

## Quando Usar
Ao criar, configurar ou expandir ferramentas de administração, moderação,
logging, e proteção anti-cheat do servidor.

## Arquitetura

```
┌─────────────────────────────────────────────────────────┐
│                    viccs-admin                           │
│                                                         │
│  Moderação                                              │
│  ├── Kick, Ban (temp/perm), Mute, Warn                 │
│  ├── Teleport, Freeze, Spectate                        │
│  ├── Godmode, Noclip (staff only)                      │
│  └── Audit log de TODAS as ações                       │
│                                                         │
│  Anti-Cheat                                             │
│  ├── Validação server-side de TODAS as ações           │
│  ├── Rate limiting de eventos client→server            │
│  ├── Detection de speed hack, teleport, exploit        │
│  ├── Economia: threshold de transações suspeitas       │
│  └── Auto-report + notificação a staff                 │
│                                                         │
│  Permissões                                             │
│  ├── Role-based: player, vip, helper, mod, admin, dev  │
│  ├── Capability-gated (granular por ação)              │
│  └── Hierarquia de overrides                           │
└─────────────────────────────────────────────────────────┘
```

## Config (config/admin.json)

```json
{
    "$schema": "viccs-config",
    "$resource": "viccs-admin",
    "$version": "1.0.0",

    "roles": {
        "player":  { "level": 0, "capabilities": [] },
        "vip":     { "level": 1, "capabilities": ["vip_perks", "priority_queue"] },
        "helper":  { "level": 2, "capabilities": ["view_reports", "mute_player", "warn_player"] },
        "mod":     { "level": 3, "capabilities": ["kick", "tempban", "teleport", "freeze", "spectate"] },
        "admin":   { "level": 4, "capabilities": ["permban", "unban", "set_role", "spawn_items", "godmode"] },
        "dev":     { "level": 5, "capabilities": ["*"] }
    },

    "antiCheat": {
        "enabled": true,
        "speedThreshold": 2.0,
        "teleportThreshold": 100.0,
        "eventRateLimit": {
            "maxEventsPerSecond": 20,
            "burstAllowance": 5,
            "penaltyType": "warn_then_kick"
        },
        "economyMonitoring": {
            "suspiciousTransactionGalleons": 5000,
            "maxTransactionsPerMinute": 10,
            "autoReportThreshold": 3
        }
    },

    "moderation": {
        "maxWarnsBeforeAction": 3,
        "warnExpiryDays": 30,
        "tempBanDurations": ["1h", "6h", "1d", "3d", "7d", "30d"],
        "appealCooldownDays": 7
    },

    "logging": {
        "logAllCommands": true,
        "logAllTransactions": true,
        "logPlayerMovement": false,
        "logChatMessages": true,
        "retentionDays": 90
    }
}
```

## Comandos Admin (Padrão `Hmp.command.createRouter`)

```javascript
// Registrar comandos usando o roteador real de hmp-lib + auditoria viccs-core
const Hmp = Imports.get('hmp-lib');
const ViccsCore = Imports.get('viccs-core');

function registerCommands() {
    const router = Hmp.command.createRouter({
        prefix: '/',
        logger,
        onError: (player, err) => notify(player, 'error', err?.message || 'Erro no comando'),
    });

    router.register('tp', async (admin, ...args) => {
        if (!hasCapability(admin, 'teleport')) return notify(admin, 'error', 'Sem permissão');
        if (args.length === 1) {
            const target = Hmp.player.find(args[0], PlayerManager.getAll());
            if (!target?.position) return notify(admin, 'error', 'Jogador não encontrado');
            admin.setPosition(target.position.x, target.position.y, target.position.z);
        } else if (args.length === 3) {
            admin.setPosition(Number(args[0]), Number(args[1]), Number(args[2]));
        }
        await ViccsCore?.audit?.record?.({ resource: 'viccs-admin', action: 'tp', actorName: admin.nickname, reason: args.join(' ') });
    });
}
```

## Validação Anti-Cheat (Server-Side)

```javascript
// Rate limiter por jogador
const rateLimits = new Map();

function checkRateLimit(playerId, eventName) {
    const key = `${playerId}:${eventName}`;
    const now = Date.now();
    const limit = config.antiCheat.eventRateLimit;

    if (!rateLimits.has(key)) {
        rateLimits.set(key, { count: 0, windowStart: now });
    }

    const entry = rateLimits.get(key);

    if (now - entry.windowStart > 1000) {
        entry.count = 0;
        entry.windowStart = now;
    }

    entry.count++;

    if (entry.count > limit.maxEventsPerSecond + limit.burstAllowance) {
        flagSuspicious(playerId, `Rate limit exceeded: ${eventName}`);
        return false;
    }

    return true;
}

// Validação de movimento (anti-speedhack)
function validateMovement(player, newPosition) {
    const distance = calculateDistance(player.position, newPosition);
    const maxDistance = player.speed * deltaTime * config.antiCheat.speedThreshold;

    if (distance > maxDistance) {
        flagSuspicious(player.id, `Speed hack suspected: ${distance}m in ${deltaTime}ms`);
        player.setPosition(player.lastValidPosition);
        return false;
    }

    player.lastValidPosition = newPosition;
    return true;
}
```

## Regras

1. **TODA ação de admin** é logada no audit log — sem exceções
2. **Capabilities são granulares** — NUNCA dê acesso genérico
3. **Anti-cheat é server-side** — client NUNCA é confiável
4. **Rate limiting** em TODOS os eventos client→server
5. **Bans persistem** no banco de dados — sobrevivem a restarts
6. **Staff NUNCA** vê dados sensíveis (IPs, senhas) — apenas IDs de conta

## Notas do Runtime ArcaneMP (`v1.16.0 – v1.18.2 / FW 44.4.0`) & Painel F4 Atual (`viccs-admin`)

- **Moderação & `roleBridge` (`viccs-core` + `viccs-admin`):** cargos `user`, `student`, `mod`, `admin`, `super_admin` sincronizados em tempo real entre `public.user_roles` (Supabase) e `hmp-core`, com troca ao vivo no `F4` e bloqueio de teclas (`Game.setKeySwallowed('i'/'t', ...)`).
- **Módulos Ativos no Painel `F4` / `/painel`:**
  - **Blips do Mapa (`viccs_map_blips`):** criação/edição/remoção de marcadores semânticos com medalhões HL (`quest`, `shop`, `travel`, `danger`, `landmark`, `house`, `magic`, `potion`).
  - **Gringotes:** consulta e ajuste auditado de Galeões (`hmp-banking`) em personagens ativos.
  - **Feitiços & Varinha:** ensinar/revogar feitiços em qualquer jogador (incluindo self) e botão de teste da cena de Olivaras.
  - **Gate PIN Build Mode (`viccs_builder_access_requests`) & Polyzone (`super_admin`):** liberação por PIN de 4 dígitos, aprovação de pedidos pessoais e atalho para `/poly` + `F10` Menu Nativo HL.
  - **Ferramentas 3D:** God Mode, NoClip 3D invisível, Wall Lines, Coords (`Copiar Todas` + 9 formatos), `56` Teleportes, Inspecionar Inventário e Reviver.
- **Stealth Noclip Seguro (`ViccsCore.noclip`):** todo modo Noclip (`viccs-admin`, `viccs-zones`, `viccs-builder`) deve ocultar o avatar localmente (`LocalPlayer.setVisibility(false)` + `setCollision(false)`) e sincronizar no servidor via `ViccsCore.noclip`, que captura e restaura aparência/roupas originais pós-voo (`captureStealthAppearance` / `restoreStealthAppearance`). No cliente, **nunca** bloquear teclas de voo usando `Chat.isUIVisible()` (sempre `true` no `1.17.2+`).
- **Diagnóstico & MenuGate:** nunca chamar métodos debug `_*` (`Blips._setHud`, `World._*`) em produção.

