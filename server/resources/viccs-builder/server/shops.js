// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder NPC Shop Registry & Runtime Trade Engine
// Arquivo: server/shops.js
// Descrição: Criação intuitiva de lojas para NPCs, sincronização
//            com hmp-shops, UI diegética e reações HL (SFX/VFX/Anim).
// ═══════════════════════════════════════════════════════════════

'use strict';

const { normalizeShopInput, cleanText, sanitizeAudioCue, sanitizeVfxPath, sanitizeAnimPath, dispatchWorldAudioFx } = require('../shared/validation');

function isCrystalCurrency(raw) {
    const cur = String(raw || '').trim().toLowerCase();
    return cur === 'crystals' || cur === 'crystal' || cur === 'cristais' || cur === 'cristal';
}

function isOfferAvailableInCalendar(offer, calState) {
    if (!offer || typeof offer !== 'object') return false;
    if (offer.crystalAllowed === true || isCrystalCurrency(offer.currency || offer.currencyId)) {
        return false;
    }
    // Fail-open quando calState é null/indefinido para retrocompatibilidade
    if (!calState || typeof calState !== 'object') return true;

    if (Array.isArray(offer.seasons) && offer.seasons.length > 0) {
        const curSeason = String(calState.season || '').trim().toLowerCase();
        const allowedSeasons = offer.seasons.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean);
        if (allowedSeasons.length > 0 && !allowedSeasons.includes(curSeason)) {
            return false;
        }
    }

    if (Array.isArray(offer.events) && offer.events.length > 0) {
        const rawActive = calState.activeEvent;
        const activeEventId = typeof rawActive === 'string'
            ? rawActive.trim().toLowerCase()
            : String(rawActive?.id || '').trim().toLowerCase();
        const allowedEvents = offer.events.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean);
        if (allowedEvents.length > 0 && (!activeEventId || !allowedEvents.includes(activeEventId))) {
            return false;
        }
    }

    return true;
}

function resolveSeasonalPrice(basePrice, offer, calState) {
    if (basePrice === null || basePrice === undefined) return basePrice;
    const numeric = Number(basePrice);
    if (!Number.isFinite(numeric) || numeric <= 0) return basePrice;
    if (offer?.priceLocked === true || !calState || typeof calState !== 'object') {
        return Math.round(numeric);
    }
    const rawMult = calState.multipliers?.shopPriceMult;
    if (rawMult === undefined || rawMult === null || !Number.isFinite(Number(rawMult))) {
        return Math.round(numeric);
    }
    const mult = Math.max(0.5, Math.min(2.5, Number(rawMult)));
    return Math.max(1, Math.round(numeric * mult));
}

function createShopService({
    config,
    database,
    getShopsApi,
    getInventoryApi,
    getCoreApi,
    getAudioApi,
    getViccsUiApi,
    getCalendarApi = null,
    viccsCore,
    onNpcReaction = null,
    logger,
}) {
    const shops = new Map();
    const hmpDisposers = new Map();
    const pendingSyncIds = new Set();
    const sessions = new Map();
    const inFlightTrades = new Set();

    function readCalendarState() {
        try {
            const calApi = typeof getCalendarApi === 'function' ? getCalendarApi() : getCalendarApi;
            const st = typeof calApi?.getState === 'function' ? calApi.getState() : null;
            return st && typeof st === 'object' ? st : null;
        } catch (_) {
            return null;
        }
    }

    function findMissingShopItems(shop) {
        const invApi = getInventoryApi?.();
        if (typeof invApi?.items?.get !== 'function') return null;
        const missing = [];
        for (const offer of (Array.isArray(shop?.offers) ? shop.offers : [])) {
            const itemId = String(offer?.item || '').trim();
            if (!itemId) continue;
            if (!invApi.items.get(itemId)) {
                missing.push(itemId);
            }
        }
        return missing;
    }

    function emitShopError(player, message, code = null) {
        if (!player || player.connected === false) return;
        try {
            const payload = code ? { message, code } : { message };
            player.emit('viccs:builder:shop:error', JSON.stringify(payload));
        } catch (_) { }
    }

    function localizeTradeError(err, kind) {
        const code = String(err?.code || '').trim();
        const rawMsg = cleanText(err instanceof Error ? err.message : String(err), 180);
        const lower = rawMsg.toLowerCase();
        if (code === 'HMP_SHOP_ITEMS' || lower.includes('do not have enough of that item')) {
            return 'Você não possui itens suficientes na mochila para concluir esta venda.';
        }
        if (code === 'HMP_SHOP_FUNDS' || lower.includes('do not have enough')) {
            return 'Você não possui Galeões suficientes para concluir esta compra.';
        }
        if (code === 'HMP_SHOP_DIRECTION' || lower.includes('cannot be sold') || lower.includes('cannot be bought')) {
            return kind === 'sell'
                ? 'Este comerciante não compra este item.'
                : 'Este item não está disponível para compra.';
        }
        if (code === 'HMP_SHOP_BUSY' || lower.includes('already in progress')) {
            return 'Uma transação já está em andamento. Aguarde um instante.';
        }
        if (code === 'HMP_SHOP_OUT_OF_STOCK' || lower.includes('out of stock')) {
            return 'Este item está esgotado no estoque da loja.';
        }
        if (code === 'HMP_SHOP_QUANTITY' || lower.includes('quantity is invalid')) {
            return 'Quantidade solicitada inválida para esta oferta.';
        }
        if (code === 'HMP_SHOP_CHARACTER' || lower.includes('select a character')) {
            return 'Selecione um personagem antes de negociar.';
        }
        if (code === 'HMP_SHOP_NOT_FOUND' || (lower.includes('does not exist') && lower.includes('shop'))) {
            return 'Loja indisponível no serviço de comércio no momento.';
        }
        if (code === 'HMP_SHOP_OFFER') {
            return 'Esta oferta não está mais disponível nesta loja.';
        }
        if (code === 'HMP_SHOP_CURRENCY' || lower.includes('currency provider')) {
            return 'Não foi possível processar o pagamento em Galeões agora. Nada foi alterado.';
        }
        if (lower.includes('removed only part of the sale')) {
            return 'Não foi possível remover os itens da mochila. Nada foi alterado.';
        }
        if (lower.includes('accepted only part of the purchase')) {
            return 'Não foi possível entregar os itens na mochila. Nada foi cobrado.';
        }
        return rawMsg || 'Operação não concluída.';
    }

    function unregisterFromHmp(shopId) {
        const disp = hmpDisposers.get(shopId);
        if (typeof disp === 'function') {
            try { disp(); } catch (_) { }
        }
        hmpDisposers.delete(shopId);
        pendingSyncIds.delete(shopId);
        try {
            const hmpShops = getShopsApi?.();
            hmpShops?.shops?.unregister?.(shopId, 'viccs-builder');
        } catch (_) { }
    }

    function syncOneToHmpShops(shop, options = {}) {
        const deferMissingItems = options?.deferMissingItems === true;
        unregisterFromHmp(shop.shopId);
        if (!shop.enabled || !Array.isArray(shop.offers) || shop.offers.length === 0) {
            return false;
        }
        if (isCrystalCurrency(shop.currency) || shop.crystalAllowed === true) {
            logger?.warn?.(`[viccs-builder] Loja '${shop.shopId}' bloqueada: Cristais não são permitidos.`);
            return false;
        }
        const hmpShops = getShopsApi?.();
        if (typeof hmpShops?.shops?.register !== 'function') {
            pendingSyncIds.add(shop.shopId);
            return false;
        }

        const calState = options?.calState !== undefined ? options.calState : readCalendarState();
        const availableOffers = shop.offers.filter((offer) => isOfferAvailableInCalendar(offer, calState));
        if (availableOffers.length === 0) {
            return false;
        }

        if (deferMissingItems) {
            const missing = findMissingShopItems({ ...shop, offers: availableOffers });
            if (missing === null || missing.length > 0) {
                pendingSyncIds.add(shop.shopId);
                logger?.debug?.(
                    `[viccs-builder] Registro da loja '${shop.shopId}' aguardando itens (${missing === null ? 'hmp-inventory indisponível' : missing.join(', ')}).`,
                );
                return false;
            }
        }

        try {
            const reqs = { character: true };
            if (shop.requiredHouse) reqs.house = shop.requiredHouse;
            if (shop.requiredGroup) reqs.group = shop.requiredGroup;

            const dispose = hmpShops.shops.register({
                id: shop.shopId,
                resource: 'viccs-builder',
                label: shop.label,
                description: shop.description || undefined,
                currency: 'galleons',
                requirements: reqs,
                offers: availableOffers.map((offer) => ({
                    id: offer.id,
                    item: offer.item,
                    label: offer.label || undefined,
                    description: offer.description || undefined,
                    icon: offer.icon || undefined,
                    buyPrice: offer.buyPrice !== null && offer.buyPrice !== undefined
                        ? resolveSeasonalPrice(offer.buyPrice, offer, calState)
                        : undefined,
                    sellPrice: offer.sellPrice !== null && offer.sellPrice !== undefined
                        ? resolveSeasonalPrice(offer.sellPrice, offer, calState)
                        : undefined,
                    stock: offer.stock !== null && offer.stock !== undefined ? Number(offer.stock) : null,
                    maxQuantity: Math.max(1, Number(offer.maxQuantity) || 20),
                })),
            });
            if (typeof dispose === 'function') {
                hmpDisposers.set(shop.shopId, dispose);
            }
            pendingSyncIds.delete(shop.shopId);
            return true;
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Falha ao registrar loja '${shop.shopId}' no hmp-shops: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    function syncAllToHmpShops(options = {}) {
        let count = 0;
        for (const shop of shops.values()) {
            if (syncOneToHmpShops(shop, options)) count++;
        }
        return count;
    }

    function syncPendingToHmpShops(options = {}) {
        let count = 0;
        for (const shopId of [...pendingSyncIds]) {
            const shop = shops.get(shopId);
            if (!shop) {
                pendingSyncIds.delete(shopId);
                continue;
            }
            if (syncOneToHmpShops(shop, options)) count++;
        }
        return count;
    }

    async function hydrateFromDb(options = {}) {
        const rows = typeof database?.listShops === 'function' ? await database.listShops() : [];
        shops.clear();
        pendingSyncIds.clear();
        for (const row of rows) {
            const norm = normalizeShopInput(row, { config });
            if (!norm.ok) continue;
            shops.set(norm.value.shopId, norm.value);
        }
        syncAllToHmpShops(options);
        return shops.size;
    }

    async function saveShop(raw, actorName = null) {
        const norm = normalizeShopInput(raw, { config, actorName });
        if (!norm.ok) return { ok: false, error: norm.error };

        const existing = shops.get(norm.value.shopId);
        const saved = {
            ...norm.value,
            rev: existing ? Number(existing.rev || 1) + 1 : 1,
            createdBy: existing?.createdBy || norm.value.createdBy || actorName || null,
            updatedBy: actorName || norm.value.updatedBy || null,
        };

        await database?.upsertShop?.(saved);
        shops.set(saved.shopId, saved);
        syncOneToHmpShops(saved);

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'shop.saved',
                actorName: actorName || 'Staff',
                reason: saved.shopId,
                after: { label: saved.label, offers: saved.offers.length, npcId: saved.npcId },
            });
        } catch (_) { }

        return { ok: true, shop: saved };
    }

    async function removeShop(shopId, actorName = null) {
        const id = String(shopId || '').trim();
        if (!shops.has(id)) {
            return { ok: false, error: 'Loja não encontrada.' };
        }
        unregisterFromHmp(id);
        shops.delete(id);
        await database?.softDeleteShop?.(id, actorName);
        return { ok: true, shopId: id };
    }

    function resolveShopDefinition(shopId) {
        const id = String(shopId || '').trim();
        if (!id) return null;
        if (shops.has(id)) return { ...shops.get(id), external: false };

        const hmpShops = getShopsApi?.();
        const ext = typeof hmpShops?.shops?.get === 'function' ? hmpShops.shops.get(id) : null;
        if (!ext) return null;

        return {
            shopId: String(ext.id),
            label: String(ext.label || ext.id),
            description: String(ext.description || ''),
            currency: String(ext.currency || 'galleons'),
            npcId: null,
            enabled: true,
            greeting: String(ext.description || 'Bem-vindo(a)! Escolha o que deseja negociar.'),
            thanksBuyMsg: 'Obrigado pela compra! Faça bom uso.',
            thanksSellMsg: 'Negócio fechado! Aqui estão os seus Galeões.',
            openCue: config?.shop?.defaultOpenCue || 'UI_Menu_Open',
            buyCue: config?.shop?.defaultBuyCue || 'fgb_magic_item_pickup_Play',
            sellCue: config?.shop?.defaultSellCue || 'COM_38_Chest_Appearing_Stinger',
            errorCue: config?.shop?.defaultErrorCue || 'UI_Vendor_Not_Enough_Money',
            openVfx: config?.shop?.defaultOpenVfx || '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
            tradeVfx: config?.shop?.defaultTradeVfx || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
            thanksAnim: config?.shop?.defaultThanksAnim || 'none',
            requiredHouse: ext.requirements?.house || null,
            requiredGroup: ext.requirements?.group || null,
            offers: Array.isArray(ext.offers) ? ext.offers.map((o) => ({
                id: String(o.id),
                item: String(o.item),
                label: o.label || null,
                description: o.description || null,
                icon: o.icon || null,
                category: null,
                buyPrice: o.buyPrice !== undefined && o.buyPrice !== null ? Number(o.buyPrice) : null,
                sellPrice: o.sellPrice !== undefined && o.sellPrice !== null ? Number(o.sellPrice) : null,
                stock: o.stock !== undefined ? o.stock : null,
                maxQuantity: Math.max(1, Number(o.maxQuantity) || 20),
            })) : [],
            external: true,
        };
    }

    async function readPlayerBalance(player) {
        try {
            const hmpShops = getShopsApi?.();
            if (typeof hmpShops?.currencies?.balance === 'function') {
                const res = await hmpShops.currencies.balance(player, 'galleons');
                if (res && res.balance !== undefined) return Math.max(0, Number(res.balance) || 0);
                if (typeof res === 'number') return Math.max(0, res);
            }
        } catch (_) { }
        return 0;
    }

    async function readPlayerInventoryCounts(player) {
        const counts = new Map();
        try {
            const invApi = getInventoryApi?.();
            if (typeof invApi?.inventory?.get === 'function') {
                const state = await invApi.inventory.get(player);
                for (const entry of (Array.isArray(state?.items) ? state.items : [])) {
                    const qty = Math.max(0, Math.trunc(Number(entry?.amount ?? entry?.count) || 0));
                    if (qty <= 0) continue;
                    const name = String(entry?.name || '').toLowerCase();
                    if (name) {
                        counts.set(name, (counts.get(name) || 0) + qty);
                    }
                    const itemId = String(entry?.itemId || '').toLowerCase();
                    if (itemId && itemId !== name) {
                        counts.set(itemId, (counts.get(itemId) || 0) + qty);
                    }
                }
            }
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Falha ao ler inventário do jogador #${player?.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
        return counts;
    }

    async function readLiveStocks(shop, liveShop) {
        const stockMap = new Map();
        const hmpShops = getShopsApi?.();
        if (typeof hmpShops?.stock?.get !== 'function') return stockMap;
        const finiteOffers = (shop.offers || []).filter((o) => {
            const liveOffer = Array.isArray(liveShop?.offers)
                ? liveShop.offers.find((lo) => String(lo.id) === String(o.id))
                : null;
            const initial = liveOffer && liveOffer.stock !== undefined ? liveOffer.stock : o.stock;
            return initial !== null && initial !== undefined;
        });
        await Promise.all(finiteOffers.map(async (offer) => {
            try {
                const live = await hmpShops.stock.get(shop.shopId, offer.id);
                if (live !== null && live !== undefined && Number.isFinite(Number(live))) {
                    stockMap.set(String(offer.id), Math.max(0, Math.trunc(Number(live))));
                }
            } catch (_) { }
        }));
        return stockMap;
    }

    function resolveOwnedCount(offer, def, invCounts) {
        const candidates = [def?.name, offer?.item, def?.nativeId];
        for (const raw of candidates) {
            const key = String(raw || '').toLowerCase();
            if (key && invCounts.has(key)) {
                return invCounts.get(key);
            }
        }
        return 0;
    }

    function enrichOffer(offer, invCounts, liveShop, liveStockMap = null, calState = null) {
        const invApi = getInventoryApi?.();
        const def = typeof invApi?.items?.get === 'function' ? invApi.items.get(offer.item) : null;
        const canonicalName = String(def?.name || offer.item || '').toLowerCase();
        const ownedCount = resolveOwnedCount(offer, def, invCounts);

        const liveOffer = Array.isArray(liveShop?.offers)
            ? liveShop.offers.find((o) => String(o.id) === String(offer.id))
            : null;
        const stockFromMap = liveStockMap?.has(String(offer.id)) ? liveStockMap.get(String(offer.id)) : undefined;
        const currentStock = stockFromMap !== undefined
            ? stockFromMap
            : (liveOffer && liveOffer.stock !== undefined ? liveOffer.stock : offer.stock);

        const icon = offer.icon
            || def?.icon
            || (canonicalName.includes('letter')
                ? 'fw://resources/viccs-ui/ui/assets/hl/items/sealed-letter.png'
                : 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png');

        return {
            id: offer.id,
            item: offer.item,
            label: offer.label || def?.label || offer.item,
            description: offer.description || def?.description || '',
            category: offer.category || def?.category || 'Miscellaneous',
            icon,
            buyPrice: resolveSeasonalPrice(offer.buyPrice, offer, calState),
            sellPrice: resolveSeasonalPrice(offer.sellPrice, offer, calState),
            stock: currentStock,
            maxQuantity: Math.max(1, Number(offer.maxQuantity) || 20),
            ownedCount,
        };
    }

    async function buildShopClientPayload(player, shop, npc = null, extra = {}) {
        const hmpShops = getShopsApi?.();
        const liveShop = typeof hmpShops?.shops?.get === 'function' ? hmpShops.shops.get(shop.shopId) : null;
        const calState = extra.calState !== undefined ? extra.calState : readCalendarState();
        const [balance, invCounts, liveStockMap] = await Promise.all([
            readPlayerBalance(player),
            readPlayerInventoryCounts(player),
            readLiveStocks(shop, liveShop),
        ]);
        const availableOffers = (shop.offers || []).filter((o) => isOfferAvailableInCalendar(o, calState));

        return {
            shopId: shop.shopId,
            label: shop.label,
            description: shop.description || '',
            currency: 'Galeões',
            house: String(player?.house || 'gryffindor').toLowerCase(),
            npcId: npc?.npcId || shop.npcId || null,
            npcName: npc?.name || shop.label,
            npcTitle: npc?.title || 'Comerciante',
            npcPosition: npc?.position || player?.position || null,
            greeting: shop.greeting || 'Bem-vindo(a)!',
            balance,
            offers: availableOffers.map((o) => enrichOffer(o, invCounts, liveShop, liveStockMap, calState)),
            speech: extra.speech || null,
            speechTone: extra.speechTone || 'neutral',
            testMode: Boolean(extra.testMode),
            ...(calState?.season ? { season: calState.season } : {}),
        };
    }

    async function triggerEffects(player, npc, { cue = null, vfx = null, anim = null } = {}) {
        if (!player || player.connected === false) return;
        const targetPos = npc?.position || player?.position || null;

        if (anim && npc?.npcId && typeof onNpcReaction === 'function') {
            try { onNpcReaction(npc.npcId, sanitizeAnimPath(anim, 160) || anim); } catch (_) { }
        }

        dispatchWorldAudioFx({
            player,
            cue,
            vfx,
            position: targetPos,
            positional: Boolean(npc?.position),
            preferServerAudio: true,
            audioApi: getAudioApi?.(),
            viccsUiApi: getViccsUiApi?.(),
            resourceName: 'viccs-builder',
            ownerId: 'shop',
        });
    }

    async function checkShopAccess(player, shop) {
        const coreApi = getCoreApi?.();
        const char = coreApi?.characters?.active?.(player);
        if (!char?.id) {
            return { ok: false, reason: 'Selecione um personagem antes de negociar.' };
        }
        if (shop.requiredHouse) {
            const h = String(player?.house || '').toLowerCase();
            if (h !== shop.requiredHouse.toLowerCase()) {
                return { ok: false, reason: `Esta loja atende apenas membros de ${shop.requiredHouse}.` };
            }
        }
        if (shop.requiredGroup) {
            const hasGroup = Boolean(await coreApi?.groups?.has?.(player, shop.requiredGroup, 1));
            if (!hasGroup) {
                return { ok: false, reason: `Requer cargo/grupo '${shop.requiredGroup}'.` };
            }
        }
        return { ok: true };
    }

    async function openShopForPlayer(player, shopId, npc = null, options = {}) {
        if (!player || player.connected === false) return { ok: false, error: 'Jogador desconectado.' };
        const shop = resolveShopDefinition(shopId);
        if (!shop) {
            return { ok: false, error: 'Loja não encontrada ou ainda não configurada.' };
        }
        if (!shop.enabled && !options.testMode) {
            return { ok: false, error: 'Esta loja está temporariamente fechada.' };
        }
        if (isCrystalCurrency(shop.currency) || shop.crystalAllowed === true) {
            return { ok: false, error: 'Cristais são estritamente bloqueados em lojas; use apenas Galeões.' };
        }

        if (!options.testMode) {
            const access = await checkShopAccess(player, shop);
            if (!access.ok) {
                return { ok: false, error: access.reason };
            }
        }

        // Ensure shop is synced with hmp-shops runtime even if hmp-shops restarted after hydrate
        if (!shop.external) {
            const hmpShops = getShopsApi?.();
            if (hmpShops?.shops?.get && !hmpShops.shops.get(shop.shopId)) {
                syncOneToHmpShops(shop);
            }
        }

        const session = {
            playerId: player.id,
            shopId: shop.shopId,
            npc,
            npcId: npc?.npcId || shop.npcId || null,
            npcPosition: npc?.position || null,
            testMode: Boolean(options.testMode),
            openedAt: Date.now(),
        };
        sessions.set(player.id, session);

        const payload = await buildShopClientPayload(player, shop, npc, {
            speech: shop.greeting,
            speechTone: 'greeting',
            testMode: options.testMode,
        });

        const shopOpenAnim = String(npc?.interaction?.interactAnim || 'none').trim();
        await triggerEffects(player, npc, {
            cue: sanitizeAudioCue(npc?.audio?.onOpenCue || shop.openCue),
            vfx: npc?.vfx?.onOpenVfx || shop.openVfx,
            anim: shopOpenAnim && shopOpenAnim.toLowerCase() !== 'none' ? shopOpenAnim : null,
        });

        player.emit('viccs:builder:shop:open', JSON.stringify(payload));
        return { ok: true, payload };
    }

    async function handleTrade(player, kind, shopId, offerId, rawQty) {
        if (!player || player.connected === false) return { ok: false, error: 'Jogador desconectado.' };
        if (inFlightTrades.has(player.id)) {
            const msg = 'Uma transação já está em andamento. Aguarde um instante.';
            emitShopError(player, msg, 'HMP_SHOP_BUSY');
            return { ok: false, error: msg, code: 'HMP_SHOP_BUSY' };
        }
        inFlightTrades.add(player.id);

        try {
            const session = sessions.get(player.id);
            const requestedShopId = String(shopId || '').trim();
            if (session?.shopId && requestedShopId && requestedShopId !== session.shopId) {
                const msg = 'Esta oferta não pertence à loja aberta.';
                emitShopError(player, msg, 'HMP_SHOP_OFFER');
                return { ok: false, error: msg };
            }

            const resolvedShopId = requestedShopId || session?.shopId || '';
            const shop = resolveShopDefinition(resolvedShopId);
            if (!shop) {
                const msg = 'Loja não encontrada.';
                emitShopError(player, msg, 'HMP_SHOP_NOT_FOUND');
                return { ok: false, error: msg };
            }
            if (!shop.enabled && !session?.testMode) {
                const msg = 'Esta loja está temporariamente fechada.';
                emitShopError(player, msg, 'HMP_SHOP_CLOSED');
                return { ok: false, error: msg };
            }
            if (isCrystalCurrency(shop.currency) || shop.crystalAllowed === true) {
                const msg = 'Cristais são estritamente bloqueados em lojas; use apenas Galeões.';
                emitShopError(player, msg, 'HMP_SHOP_CURRENCY');
                return { ok: false, error: msg };
            }
            if (!session?.testMode) {
                const access = await checkShopAccess(player, shop);
                if (!access.ok) {
                    emitShopError(player, access.reason, 'HMP_SHOP_ACCESS');
                    return { ok: false, error: access.reason };
                }
            }

            if (session?.npcPosition && player.position && !session.testMode) {
                const dist = Math.hypot(
                    Number(player.position.x) - Number(session.npcPosition.x),
                    Number(player.position.y) - Number(session.npcPosition.y),
                    Number(player.position.z) - Number(session.npcPosition.z),
                );
                if (dist > 650) {
                    const msg = 'Você se afastou demais do comerciante.';
                    emitShopError(player, msg, 'HMP_SHOP_TOO_FAR');
                    closeSession(player, 'too_far');
                    return { ok: false, error: msg };
                }
            }

            const cleanOfferId = String(offerId || '').trim();
            const offer = (shop.offers || []).find((o) => String(o.id) === cleanOfferId) || null;
            const calState = readCalendarState();
            if (!offer || !isOfferAvailableInCalendar(offer, calState)) {
                const msg = 'Esta oferta não está mais disponível nesta loja.';
                emitShopError(player, msg, 'HMP_SHOP_OFFER');
                return { ok: false, error: msg };
            }

            const unitPrice = kind === 'sell' ? offer.sellPrice : offer.buyPrice;
            if (unitPrice === null || unitPrice === undefined || !Number.isFinite(Number(unitPrice)) || Number(unitPrice) < 0) {
                const msg = kind === 'sell'
                    ? 'Este comerciante não compra este item.'
                    : 'Este item não está disponível para compra.';
                emitShopError(player, msg, 'HMP_SHOP_DIRECTION');
                return { ok: false, error: msg };
            }

            const parsedQty = rawQty === undefined || rawQty === null ? 1 : Number(rawQty);
            if (!Number.isSafeInteger(parsedQty) || parsedQty < 1 || parsedQty > 999) {
                const msg = 'Quantidade inválida. Informe um número inteiro positivo.';
                emitShopError(player, msg, 'HMP_SHOP_QUANTITY');
                return { ok: false, error: msg };
            }
            const maxQty = Math.max(1, Number(offer.maxQuantity) || 20);
            if (parsedQty > maxQty) {
                const msg = `Quantidade máxima por troca para este item é ${maxQty}.`;
                emitShopError(player, msg, 'HMP_SHOP_QUANTITY');
                return { ok: false, error: msg };
            }
            const quantity = parsedQty;

            const hmpShops = getShopsApi?.();
            const txFn = kind === 'sell' ? hmpShops?.transactions?.sell : hmpShops?.transactions?.buy;
            if (typeof txFn !== 'function') {
                const msg = 'Serviço de comércio (hmp-shops) indisponível.';
                emitShopError(player, msg, 'HMP_SHOP_UNAVAILABLE');
                return { ok: false, error: msg };
            }

            if (!shop.external && typeof hmpShops?.shops?.get === 'function' && !hmpShops.shops.get(shop.shopId)) {
                const synced = syncOneToHmpShops(shop);
                if (!synced || !hmpShops.shops.get(shop.shopId)) {
                    const msg = 'Esta loja não pôde ser sincronizada com o serviço de comércio.';
                    emitShopError(player, msg, 'HMP_SHOP_NOT_FOUND');
                    return { ok: false, error: msg };
                }
            }

            const npc = session?.npc || (shop.npcId ? { npcId: shop.npcId, position: session?.npcPosition || player.position } : null);

            try {
                const tx = await txFn(player, shop.shopId, cleanOfferId, quantity, {
                    source: 'viccs-builder',
                    reason: `${kind}:${shop.shopId}:${cleanOfferId}`,
                });

                const speech = kind === 'sell'
                    ? (shop.thanksSellMsg || 'Negócio fechado! Aqui estão os seus Galeões.')
                    : (shop.thanksBuyMsg || 'Obrigado pela compra! Faça bom uso.');
                const cue = kind === 'sell'
                    ? (npc?.audio?.onTradeCue || shop.sellCue)
                    : (npc?.audio?.onTradeCue || shop.buyCue);
                const vfx = npc?.vfx?.onTradeVfx || shop.tradeVfx;

                const rawThanksAnim = String(shop.thanksAnim || 'none').trim();
                const thanksAnim = rawThanksAnim && rawThanksAnim.toLowerCase() !== 'none'
                    ? (sanitizeAnimPath(rawThanksAnim, 160) || rawThanksAnim)
                    : null;

                await triggerEffects(player, npc, {
                    cue: sanitizeAudioCue(cue),
                    vfx,
                    anim: thanksAnim,
                });

                const payload = await buildShopClientPayload(player, shop, npc, {
                    speech,
                    speechTone: 'thanks',
                    testMode: session?.testMode,
                });
                const totalPrice = Number(tx?.totalPrice ?? tx?.total ?? 0);
                payload.lastTrade = {
                    kind,
                    item: tx?.item || cleanOfferId,
                    quantity: Number(tx?.quantity || quantity),
                    total: Number.isFinite(totalPrice) ? totalPrice : 0,
                    message: speech,
                };

                player.emit('viccs:builder:shop:update', JSON.stringify(payload));
                return { ok: true, tx, payload };
            } catch (err) {
                const msg = localizeTradeError(err, kind);
                await triggerEffects(player, npc, {
                    cue: shop.errorCue || 'UI_Vendor_Not_Enough_Money',
                });
                emitShopError(player, msg, err?.code || null);
                return { ok: false, error: msg };
            }
        } finally {
            inFlightTrades.delete(player.id);
        }
    }

    function closeSession(player, reason = 'closed') {
        if (!player) return false;
        const session = sessions.get(player.id);
        const had = sessions.delete(player.id);
        if (had && player.connected !== false) {
            try {
                player.emit('viccs:builder:shop:close', JSON.stringify({ reason }));
            } catch (_) { }
            const closeCue = sanitizeAudioCue(session?.npc?.audio?.onCloseCue);
            if (closeCue && (reason === 'closed' || reason === 'player_closed')) {
                void triggerEffects(player, session.npc, { cue: closeCue }).catch(() => { });
            }
        }
        return had;
    }

    function destroyAllRuntime() {
        for (const id of [...hmpDisposers.keys()]) {
            unregisterFromHmp(id);
        }
        sessions.clear();
    }

    return {
        hydrateFromDb,
        syncAllToHmpShops,
        syncPendingToHmpShops,
        getPendingSyncCount: () => pendingSyncIds.size,
        listShops: () => [...shops.values()].map((s) => ({ ...s, offers: [...(s.offers || [])] })),
        getShop: (id) => {
            const s = shops.get(String(id || ''));
            return s ? { ...s, offers: [...(s.offers || [])] } : null;
        },
        saveShop,
        removeShop,
        openShopForPlayer,
        executeBuy: (player, shopId, offerId, qty) => handleTrade(player, 'buy', shopId, offerId, qty),
        executeSell: (player, shopId, offerId, qty) => handleTrade(player, 'sell', shopId, offerId, qty),
        closeSession,
        destroyAllRuntime,
        isOfferAvailableInCalendar,
        resolveSeasonalPrice,
        stats: () => ({
            totalShops: shops.size,
            pendingShopSync: pendingSyncIds.size,
            activeShopSessions: sessions.size,
        }),
    };
}

module.exports = {
    createShopService,
    isOfferAvailableInCalendar,
    resolveSeasonalPrice,
};

