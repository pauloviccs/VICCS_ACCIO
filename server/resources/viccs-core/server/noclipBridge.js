// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Noclip Visibility & Appearance Preservation Bridge
// Arquivo: server/noclipBridge.js
// Descrição: Coordena contagem de fontes ativas de NoClip entre
//            viccs-admin, viccs-zones e viccs-builder, ocultando
//            o personagem no servidor/cliente e restaurando suas
//            exatas roupas, look e varinha ao reaparecer.
// ═══════════════════════════════════════════════════════════════

'use strict';

function cloneDeepSafe(value) {
    if (value === null || value === undefined) return value;
    try {
        return JSON.parse(JSON.stringify(value));
    } catch (_) {
        return null;
    }
}

function readLocalEquippedGear(player) {
    try {
        const g = player?.gear;
        if (!g || !('equipped' in g)) return null;
        const raw = typeof g.equipped === 'function' ? g.equipped() : g.equipped;
        return raw && typeof raw === 'object' ? cloneDeepSafe(raw) : null;
    } catch (_) {
        return null;
    }
}

function createNoclipBridge({
    events = null,
    safeImport = null,
    listPlayers = null,
    resolvePlayer = null,
    logger = null,
} = {}) {
    const activeByPlayer = new Map(); // playerId -> { player, sources: Set<string>, hideFromPlayers: boolean, hideLocal: boolean, fallbackSnapshot: object|null }
    const landingTimers = new Map(); // playerId -> Timeout

    function getCharactersWardrobe() {
        try {
            return safeImport?.('viccs-characters')?.wardrobe || null;
        } catch (_) {
            return null;
        }
    }

    function isGodActiveFor(playerId) {
        try {
            const adminApi = safeImport?.('viccs-admin');
            return Boolean(adminApi?.god?.isActive?.(playerId));
        } catch (_) {
            return false;
        }
    }

    function clearLandingTimer(playerId) {
        const timer = landingTimers.get(playerId);
        if (timer) {
            clearTimeout(timer);
            landingTimers.delete(playerId);
        }
    }

    function captureFallbackSnapshot(player) {
        if (!player) return null;
        let look = null;
        let wandStyle = null;
        try {
            if (typeof player.getLook === 'function') look = cloneDeepSafe(player.getLook());
        } catch (_) {}
        try {
            if (typeof player.wand?.style === 'function') wandStyle = player.wand.style() || null;
        } catch (_) {}
        return {
            equipped: readLocalEquippedGear(player),
            look,
            wandStyle,
        };
    }

    async function restoreFallbackSnapshot(player, snapshot) {
        if (!player || player.connected === false || !snapshot) return;
        try {
            if (snapshot.equipped && player.gear && typeof player.gear.apply === 'function') {
                const slotMap = {};
                for (const slotName of ['Outfit', 'Back', 'Head', 'Neck', 'Hand', 'Face']) {
                    const entry = snapshot.equipped[slotName];
                    if (entry && typeof entry === 'object' && entry.itemId) {
                        slotMap[slotName] = entry.variation
                            ? { itemId: String(entry.itemId), variation: String(entry.variation) }
                            : String(entry.itemId);
                    } else if (typeof entry === 'string' && entry.trim()) {
                        slotMap[slotName] = entry.trim();
                    } else {
                        slotMap[slotName] = null;
                    }
                }
                const ret = player.gear.apply(slotMap, () => {});
                if (ret && typeof ret.then === 'function') await ret.catch(() => {});
            }
        } catch (_) {}
        try {
            if (snapshot.look && typeof player.setLook === 'function') {
                const ret = player.setLook(snapshot.look, () => {});
                if (ret && typeof ret.then === 'function') await ret.catch(() => {});
            }
        } catch (_) {}
        try {
            if (snapshot.wandStyle && typeof player.wand?.setStyle === 'function') {
                const cur = player.wand?.style?.();
                if (cur !== snapshot.wandStyle) {
                    const ret = player.wand.setStyle(snapshot.wandStyle, () => {});
                    if (ret && typeof ret.then === 'function') await ret.catch(() => {});
                }
            }
        } catch (_) {}
    }

    function broadcastPeerHidden(playerId, hidden) {
        if (!events || typeof events.emitAllClients !== 'function') return;
        try {
            events.emitAllClients('viccs:core:noclipPeer', JSON.stringify({
                playerId: Number(playerId),
                hidden: Boolean(hidden),
            }));
        } catch (_) {}
    }

    function applyServerVisible(player, visible) {
        if (!player || typeof player.setVisible !== 'function') return;
        if (visible) {
            try {
                player.setVisible(null);
            } catch (_) {
                try { player.setVisible(true); } catch (_e) {}
            }
        } else {
            try {
                player.setVisible(false);
            } catch (_) {}
        }
    }

    function finalizeLandingInvulnerability(playerId, explicitPlayer = null) {
        clearLandingTimer(playerId);
        if (activeByPlayer.has(playerId)) return;
        if (isGodActiveFor(playerId)) return;
        const player = explicitPlayer || resolvePlayer?.(playerId) || null;
        if (!player || player.connected === false) return;
        try {
            if (typeof player.setInvulnerable === 'function') {
                player.setInvulnerable(false);
            }
        } catch (_) {}
    }

    function enter(player, source = 'unknown', options = {}) {
        const pid = Number(player?.id || 0);
        if (!player || player.connected === false || !Number.isSafeInteger(pid) || pid <= 0) {
            return { ok: false, hidden: false, activeSources: [] };
        }
        const src = String(source || 'unknown').trim() || 'unknown';
        const hideFromPlayers = options.hideFromPlayers !== false;
        const hideLocal = options.hideLocal !== false;

        clearLandingTimer(pid);

        let entry = activeByPlayer.get(pid);
        const wasEmpty = !entry;
        if (!entry) {
            entry = {
                player,
                sources: new Set(),
                hideFromPlayers,
                hideLocal,
                fallbackSnapshot: null,
            };
            activeByPlayer.set(pid, entry);
        } else {
            entry.player = player;
            entry.hideFromPlayers = entry.hideFromPlayers || hideFromPlayers;
            entry.hideLocal = entry.hideLocal || hideLocal;
        }
        entry.sources.add(src);

        if (wasEmpty) {
            const wardrobe = getCharactersWardrobe();
            if (wardrobe && typeof wardrobe.captureStealthAppearance === 'function') {
                try {
                    wardrobe.captureStealthAppearance(player, { reason: `noclip:${src}` });
                } catch (err) {
                    logger?.warn?.(`[viccs-core] Falha ao capturar aparência pré-noclip (#${pid}): ${err instanceof Error ? err.message : String(err)}`);
                }
            } else {
                entry.fallbackSnapshot = captureFallbackSnapshot(player);
            }

            try {
                if (typeof player.setHealthRecovery === 'function') player.setHealthRecovery(true);
                if (typeof player.setInvulnerable === 'function') player.setInvulnerable(true);
            } catch (_) {}

            if (entry.hideFromPlayers) {
                applyServerVisible(player, false);
                broadcastPeerHidden(pid, true);
            }
        }

        const activeSources = [...entry.sources];
        try {
            player.emit('viccs:core:noclipVisibility', JSON.stringify({
                playerId: pid,
                hidden: Boolean(entry.hideLocal),
                hideFromPlayers: Boolean(entry.hideFromPlayers),
                sources: activeSources,
            }));
        } catch (_) {}

        if (wasEmpty) {
            try {
                events?.emit?.('viccs:core:noclipStateChanged', {
                    playerId: pid,
                    hidden: true,
                    sources: activeSources,
                });
            } catch (_) {}
        }

        return { ok: true, hidden: Boolean(entry.hideLocal), activeSources };
    }

    function exit(player, source = 'unknown', options = {}) {
        const pid = Number(player?.id || 0);
        if (!Number.isSafeInteger(pid) || pid <= 0) {
            return { ok: false, hidden: false, activeSources: [] };
        }
        const src = String(source || 'unknown').trim() || 'unknown';
        const entry = activeByPlayer.get(pid);
        if (!entry) {
            return { ok: true, hidden: false, activeSources: [] };
        }

        const targetPlayer = player || entry.player;
        entry.sources.delete(src);

        if (entry.sources.size > 0) {
            const remaining = [...entry.sources];
            try {
                targetPlayer?.emit?.('viccs:core:noclipVisibility', JSON.stringify({
                    playerId: pid,
                    hidden: Boolean(entry.hideLocal),
                    hideFromPlayers: Boolean(entry.hideFromPlayers),
                    sources: remaining,
                }));
            } catch (_) {}
            return { ok: true, hidden: Boolean(entry.hideLocal), activeSources: remaining };
        }

        activeByPlayer.delete(pid);

        if (targetPlayer && targetPlayer.connected !== false) {
            applyServerVisible(targetPlayer, true);
            broadcastPeerHidden(pid, false);

            try {
                targetPlayer.emit('viccs:core:noclipVisibility', JSON.stringify({
                    playerId: pid,
                    hidden: false,
                    hideFromPlayers: false,
                    sources: [],
                }));
            } catch (_) {}

            const wardrobe = getCharactersWardrobe();
            if (wardrobe && typeof wardrobe.restoreStealthAppearance === 'function') {
                void Promise.resolve(wardrobe.restoreStealthAppearance(targetPlayer, { reason: `noclip:${src}` })).catch((err) => {
                    logger?.warn?.(`[viccs-core] Falha ao restaurar aparência pós-noclip (#${pid}): ${err instanceof Error ? err.message : String(err)}`);
                });
            } else if (entry.fallbackSnapshot) {
                void restoreFallbackSnapshot(targetPlayer, entry.fallbackSnapshot);
            }

            if (options.immediate || options.keepInvulnerable) {
                if (!options.keepInvulnerable) {
                    finalizeLandingInvulnerability(pid, targetPlayer);
                }
            } else {
                const graceMs = Math.max(1500, Math.min(20000, Number(options.landingGraceMs) || 10500));
                clearLandingTimer(pid);
                const timer = setTimeout(() => finalizeLandingInvulnerability(pid), graceMs);
                if (typeof timer?.unref === 'function') timer.unref();
                landingTimers.set(pid, timer);
            }
        } else {
            clearLandingTimer(pid);
            broadcastPeerHidden(pid, false);
        }

        try {
            events?.emit?.('viccs:core:noclipStateChanged', {
                playerId: pid,
                hidden: false,
                sources: [],
            });
        } catch (_) {}

        return { ok: true, hidden: false, activeSources: [] };
    }

    function confirmLanded(player) {
        const pid = Number(player?.id || 0);
        if (!Number.isSafeInteger(pid) || pid <= 0) return false;
        if (activeByPlayer.has(pid)) return false;
        finalizeLandingInvulnerability(pid, player);
        return true;
    }

    function clearPlayer(playerOrId, options = {}) {
        const pid = typeof playerOrId === 'object' ? Number(playerOrId?.id || 0) : Number(playerOrId || 0);
        if (!Number.isSafeInteger(pid) || pid <= 0) return;
        clearLandingTimer(pid);
        const entry = activeByPlayer.get(pid);
        if (!entry) return;
        const target = typeof playerOrId === 'object' ? playerOrId : entry.player;
        activeByPlayer.delete(pid);
        if (target && target.connected !== false && options.restore !== false) {
            applyServerVisible(target, true);
            const wardrobe = getCharactersWardrobe();
            if (wardrobe && typeof wardrobe.restoreStealthAppearance === 'function') {
                void Promise.resolve(wardrobe.restoreStealthAppearance(target, { immediate: true })).catch(() => {});
            } else if (entry.fallbackSnapshot) {
                void restoreFallbackSnapshot(target, entry.fallbackSnapshot);
            }
            if (!isGodActiveFor(pid)) {
                try { target.setInvulnerable?.(false); } catch (_) {}
            }
            try {
                target.emit('viccs:core:noclipVisibility', JSON.stringify({
                    playerId: pid,
                    hidden: false,
                    hideFromPlayers: false,
                    sources: [],
                }));
            } catch (_) {}
        }
        broadcastPeerHidden(pid, false);
    }

    function syncHiddenPeersToPlayer(player) {
        if (!player || player.connected === false) return;
        const hiddenIds = [];
        for (const [pid, entry] of activeByPlayer.entries()) {
            if (entry?.hideFromPlayers) hiddenIds.push(pid);
        }
        if (hiddenIds.length > 0) {
            try {
                player.emit('viccs:core:noclipPeersSync', JSON.stringify({ hiddenPlayerIds: hiddenIds }));
            } catch (_) {}
        }
    }

    function registerListeners() {
        if (!events) return;
        events.onClient?.('viccs:core:noclipLanded', (player) => {
            if (!player || player.connected === false) return;
            confirmLanded(player);
        });
        events.on?.('hmp:session:ready', (session) => {
            if (session?.player) syncHiddenPeersToPlayer(session.player);
        });
        events.on?.('hmp:character:unloading', (payload) => {
            if (payload?.session?.player) {
                clearPlayer(payload.session.player, { restore: true });
            }
        });
        events.on?.('playerDisconnect', (player) => {
            if (player) clearPlayer(player, { restore: false });
        });
    }

    function cleanupAll() {
        for (const pid of [...activeByPlayer.keys()]) {
            const p = resolvePlayer?.(pid) || activeByPlayer.get(pid)?.player || null;
            clearPlayer(p || pid, { restore: true });
        }
        for (const timer of landingTimers.values()) clearTimeout(timer);
        landingTimers.clear();
        activeByPlayer.clear();
    }

    return {
        enter,
        exit,
        confirmLanded,
        clearPlayer,
        registerListeners,
        cleanupAll,
        isActive: (playerOrId) => {
            const pid = typeof playerOrId === 'object' ? Number(playerOrId?.id || 0) : Number(playerOrId || 0);
            return activeByPlayer.has(pid);
        },
        getSources: (playerOrId) => {
            const pid = typeof playerOrId === 'object' ? Number(playerOrId?.id || 0) : Number(playerOrId || 0);
            const entry = activeByPlayer.get(pid);
            return entry ? [...entry.sources] : [];
        },
        listHiddenPlayerIds: () => [...activeByPlayer.keys()].filter((pid) => activeByPlayer.get(pid)?.hideFromPlayers),
        listAllPlayersCount: () => (typeof listPlayers === 'function' ? listPlayers().length : 0),
    };
}

module.exports = {
    createNoclipBridge,
};

