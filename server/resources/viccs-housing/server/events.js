// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Server Events (Rate-limited & Authoritative)
// Arquivo: server/events.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function safeParsePayload(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
        return {};
    }
}

function createEventLimiter(minIntervalMs = 120) {
    const last = new Map();
    let opCount = 0;
    return function allow(playerId, key) {
        const k = `${playerId}:${key}`;
        const now = Date.now();
        if (++opCount % 250 === 0 && last.size > 500) {
            const cutoff = now - 60000;
            for (const [ek, ts] of last.entries()) {
                if (ts < cutoff) last.delete(ek);
            }
        }
        const prev = last.get(k) || 0;
        if (now - prev < minIntervalMs) return false;
        last.set(k, now);
        return true;
    };
}

function emitJson(player, eventName, payload) {
    try {
        player?.emit?.(eventName, JSON.stringify(payload || {}));
    } catch (_) {
        // Ignora erro de socket encerrado
    }
}

function registerHousingEvents({
    events = global.Events,
    housingService,
    housingEconomy,
    catalog,
    instanceManager,
    sanctuaryAccess = null,
    notify,
    logger,
}) {
    if (!events || typeof events.onClient !== 'function') {
        logger?.warn?.('[viccs-housing] Events.onClient indisponível — eventos de cliente não registrados.');
        return;
    }

    const allowFast = createEventLimiter(120);
    const allowWrite = createEventLimiter(250);

    async function sendHubState(player, houseId = null) {
        const res = await housingService.getHubPayload(player, { houseId });
        emitJson(player, 'viccs:housing:hub:data', res);
        return res;
    }

    async function sendCatalogData(player, query = {}) {
        const items = catalog.query({
            q: String(query.q || '').trim(),
            category: String(query.category || '').trim(),
            rarity: String(query.rarity || '').trim(),
            origin: String(query.origin || '').trim(),
            functionalTag: String(query.functionalTag || '').trim(),
            shopOnly: Boolean(query.shopOnly),
            offset: Math.max(0, Math.trunc(Number(query.offset) || 0)),
            limit: Math.max(1, Math.min(200, Math.trunc(Number(query.limit) || 120))),
        });
        const payload = {
            ok: true,
            items: Array.isArray(items) ? items : (items?.items || []),
            total: Number(items?.total ?? (Array.isArray(items) ? items.length : 0)),
            categories: catalog.getCategories(),
            sets: catalog.getSets(),
        };
        emitJson(player, 'viccs:housing:catalog:data', payload);
        return payload;
    }

    async function sendShopData(player, houseId = null) {
        const hub = await housingService.getHubPayload(player, { houseId });
        const shopItems = catalog.query({ shopOnly: true, limit: 250 });
        const cosmeticItems = catalog.query({ origin: 'cosmetic', limit: 100 });
        const carpentryHooks = typeof housingEconomy?.listCarpentryHooks === 'function'
            ? housingEconomy.listCarpentryHooks()
            : [];
        const resolvedHouseId = Number(houseId || hub?.house?.id || 0) || null;
        const [balanceGalleons, balanceCrystals, rawInventory] = await Promise.all([
            typeof housingEconomy?.getPlayerGalleonsBalance === 'function'
                ? housingEconomy.getPlayerGalleonsBalance(player)
                : 0,
            typeof housingEconomy?.getPlayerCrystalsBalance === 'function'
                ? housingEconomy.getPlayerCrystalsBalance(player)
                : 0,
            resolvedHouseId && typeof housingEconomy?.listHouseInventory === 'function'
                ? housingEconomy.listHouseInventory(resolvedHouseId)
                : [],
        ]);
        const houseInventory = typeof housingEconomy?.enrichHouseInventory === 'function'
            ? await housingEconomy.enrichHouseInventory(rawInventory)
            : rawInventory;

        const payload = {
            ok: true,
            shopLabel: 'Mercado de Mobílias · Hogsmeade',
            houseId: resolvedHouseId,
            balanceGalleons,
            balanceCrystals,
            items: Array.isArray(shopItems) ? shopItems : (shopItems?.items || []),
            cosmetics: Array.isArray(cosmeticItems) ? cosmeticItems : (cosmeticItems?.items || []),
            houseInventory,
            carpentryHooks,
            crystalPolicy: 'Cristais: apenas cosméticos',
        };
        emitJson(player, 'viccs:housing:shop:data', payload);
        return payload;
    }

    async function sendDecorateState(player, houseId = null) {
        const hub = await housingService.getHubPayload(player, { houseId });
        const house = hub?.house || null;
        const layout = house && typeof housingService?.getLayout === 'function'
            ? await housingService.getLayout(house.id)
            : (hub?.layout || []);
        const inventory = house && typeof housingEconomy?.listHouseInventory === 'function'
            ? await housingEconomy.listHouseInventory(house.id)
            : [];
        const tier = hub?.tiers?.find((t) => t.id === house?.tierId) || hub?.tiers?.[0] || null;
        const payload = {
            ok: Boolean(house),
            house,
            tier,
            layout,
            inventory,
            pieceCount: Array.isArray(layout) ? layout.length : 0,
            maxProps: Number(tier?.maxProps || 60),
            score: hub?.score || { total: 0, breakdown: {} },
            instanceStats: instanceManager?.getActiveStats?.() || {},
        };
        emitJson(player, 'viccs:housing:decorate:state', payload);
        return payload;
    }

    function onClientSafe(eventName, handler) {
        events.onClient(eventName, async (player, raw) => {
            try {
                await handler(player, raw);
            } catch (err) {
                logger?.warn?.(`[viccs-housing][events] Erro em ${eventName}: ${err?.message || String(err)}`);
                emitJson(player, 'viccs:housing:error', {
                    event: eventName,
                    code: err?.code || 'housing_event_error',
                    message: err?.message || 'Erro interno ao processar ação de moradia.',
                });
            }
        });
    }

    onClientSafe('viccs:housing:hub:request', async (player, raw) => {
        if (!allowFast(player.id, 'hub')) return;
        const p = safeParsePayload(raw);
        await sendHubState(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:catalog:request', async (player, raw) => {
        if (!allowFast(player.id, 'catalog')) return;
        await sendCatalogData(player, safeParsePayload(raw));
    });

    onClientSafe('viccs:housing:shop:request', async (player, raw) => {
        if (!allowFast(player.id, 'shop')) return;
        const p = safeParsePayload(raw);
        await sendShopData(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:decorate:request', async (player, raw) => {
        if (!allowFast(player.id, 'decorate')) return;
        const p = safeParsePayload(raw);
        await sendDecorateState(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:house:ensure', async (player, raw) => {
        if (!allowWrite(player.id, 'ensure')) return;
        const p = safeParsePayload(raw);
        const res = await housingService.ensureEntryHouse(player, {
            areaId: p.areaId,
            regionId: p.regionId,
            title: p.title,
        });
        await sendHubState(player, res?.house?.id || null);
    });

    onClientSafe('viccs:housing:house:enter', async (player, raw) => {
        if (!allowWrite(player.id, 'enter')) return;
        const p = safeParsePayload(raw);
        let houseId = Number(p.houseId || 0);
        if (!houseId && typeof housingService.listMyHousesAndInvites === 'function') {
            const mine = await housingService.listMyHousesAndInvites(player);
            houseId = Number(mine?.ownHouse?.id || 0);
        }
        const res = await housingService.enterHouse(player, houseId, {
            isStaff: Boolean(player.isStaff || player.isAdmin),
            returnDoor: p.returnDoor,
        });
        if (!res?.ok) {
            const msg = res?.message || `Não foi possível entrar (${res?.code || 'erro'}).`;
            notify?.(player, { title: 'Moradia', message: msg, tone: 'warning' });
            emitJson(player, 'viccs:housing:house:error', {
                ok: false,
                code: res?.code || 'enter_failed',
                message: msg,
                houseId,
            });
            return;
        }
        emitJson(player, 'viccs:housing:house:entered', { ...res, ok: true });
    });

    onClientSafe('viccs:housing:house:leave', async (player, raw) => {
        if (!allowWrite(player.id, 'leave')) return;
        const p = safeParsePayload(raw);
        const res = await housingService.leaveHouse(player, { returnDoor: p.returnDoor || null });
        emitJson(player, 'viccs:housing:house:left', { ...res, ok: Boolean(res?.ok) });
    });

    onClientSafe('viccs:housing:tier:transact', async (player, raw) => {
        if (!allowWrite(player.id, 'tier')) return;
        const p = safeParsePayload(raw);
        const res = await housingEconomy.purchaseOrRentTier(player, {
            houseId: p.houseId || null,
            tierId: p.tierId,
            mode: p.mode === 'buy' ? 'buy' : 'rent',
            currency: p.currency,
            idempotencyKey: p.idempotencyKey,
        });
        emitJson(player, 'viccs:housing:tier:result', res);
        await sendHubState(player, res?.house?.id || res?.houseId || p.houseId || null);
    });

    onClientSafe('viccs:housing:guest:set', async (player, raw) => {
        if (!allowWrite(player.id, 'guest_set')) return;
        const p = safeParsePayload(raw);
        const target = {
            characterId: Number(p.targetCharacterId ?? p.characterId ?? 0),
            characterName: String(p.targetName ?? p.characterName ?? ''),
        };
        const res = await housingService.setGuestPermission(player, Number(p.houseId || 0), target, {
            role: p.role,
            canEnter: p.canEnter,
            canDecorate: p.canDecorate,
            canUseChest: p.canUseChest,
        }, { isStaff: Boolean(player.isStaff || player.isAdmin) });
        emitJson(player, 'viccs:housing:guest:result', res);
        await sendHubState(player, Number(p.houseId || 0) || null);
    });

    onClientSafe('viccs:housing:guest:remove', async (player, raw) => {
        if (!allowWrite(player.id, 'guest_rm')) return;
        const p = safeParsePayload(raw);
        const res = await housingService.removeGuest(player, Number(p.houseId || 0), Number(p.targetCharacterId || p.characterId || 0));
        emitJson(player, 'viccs:housing:guest:result', res);
        await sendHubState(player, Number(p.houseId || 0) || null);
    });

    onClientSafe('viccs:housing:layout:op', async (player, raw) => {
        if (!allowFast(player.id, 'layout_op')) return;
        const p = safeParsePayload(raw);
        const res = await housingService.validateAndApplyLayoutOp(player, Number(p.houseId || 0), p.op || p);
        emitJson(player, 'viccs:housing:layout:result', res);
        if (res?.ok) {
            await sendDecorateState(player, Number(p.houseId || 0));
        }
    });

    onClientSafe('viccs:housing:shop:buy', async (player, raw) => {
        if (!allowWrite(player.id, 'shop_buy')) return;
        const p = safeParsePayload(raw);
        const res = await housingEconomy.buyShopItem(player, {
            houseId: p.houseId,
            itemId: p.itemId,
            quantity: p.quantity,
            currency: p.currency,
            idempotencyKey: p.idempotencyKey,
        });
        emitJson(player, 'viccs:housing:shop:result', res);
        await sendShopData(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:shop:sell', async (player, raw) => {
        if (!allowWrite(player.id, 'shop_sell')) return;
        const p = safeParsePayload(raw);
        const res = await housingEconomy.sellBackItem(player, {
            houseId: p.houseId,
            itemId: p.itemId,
            quantity: p.quantity,
            idempotencyKey: p.idempotencyKey,
        });
        emitJson(player, 'viccs:housing:shop:result', res);
        await sendShopData(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:shop:importCraft', async (player, raw) => {
        if (!allowWrite(player.id, 'shop_craft')) return;
        const p = safeParsePayload(raw);
        const res = typeof housingEconomy?.importCraftedFurniture === 'function'
            ? await housingEconomy.importCraftedFurniture(player, {
                houseId: p.houseId,
                itemId: p.itemId,
                quantity: p.quantity,
                idempotencyKey: p.idempotencyKey,
            })
            : { ok: false, code: 'lifeskills_unavailable', message: 'Em breve / Craft na oficina: integração direta indisponível.' };
        emitJson(player, 'viccs:housing:shop:result', res);
        await sendShopData(player, p.houseId || null);
    });

    onClientSafe('viccs:housing:furniture:use', async (player, raw) => {
        if (!allowWrite(player.id, 'furn_use')) return;
        const p = safeParsePayload(raw);
        const res = await housingService.useFunctionalFurniture(player, Number(p.houseId || 0), String(p.instanceUid || ''));
        emitJson(player, 'viccs:housing:furniture:result', res);
    });

    events.on('playerDisconnect', (player) => {
        if (player && sanctuaryAccess && typeof sanctuaryAccess.handleDisconnect === 'function') {
            Promise.resolve(sanctuaryAccess.handleDisconnect(player)).catch((err) => {
                logger?.warn?.(`[viccs-housing] Falha ao liberar santuário no disconnect: ${err?.message || String(err)}`);
            });
        }
        if (player && instanceManager && typeof instanceManager.leave === 'function') {
            Promise.resolve(instanceManager.leave(player)).catch((err) => {
                logger?.warn?.(`[viccs-housing] Falha ao liberar instância no disconnect: ${err?.message || String(err)}`);
            });
        }
    });
}

module.exports = {
    registerHousingEvents,
};
