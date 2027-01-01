// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Global Market Persistence (MySQL + Memory)
// Arquivo: server/market-db.js
// Convenção: viccs_market_listings, viccs_market_deliveries,
//            viccs_market_trades, viccs_market_ops.
// ═══════════════════════════════════════════════════════════════

'use strict';

const MARKET_LISTINGS_SQL = `CREATE TABLE IF NOT EXISTS viccs_market_listings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    seller_char_id BIGINT NOT NULL,
    seller_name VARCHAR(128) NOT NULL DEFAULT '',
    item_key VARCHAR(191) NOT NULL,
    source VARCHAR(16) NOT NULL DEFAULT 'custom',
    item_id VARCHAR(191) NOT NULL,
    variation VARCHAR(128) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 1,
    unit_price INT NOT NULL,
    total_price BIGINT NOT NULL,
    currency VARCHAR(24) NOT NULL DEFAULT 'galleons',
    metadata LONGTEXT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    closed_at DATETIME NULL,
    KEY idx_market_listings_status_exp (status, expires_at),
    KEY idx_market_listings_item_status (item_id, status),
    KEY idx_market_listings_seller_status (seller_char_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MARKET_DELIVERIES_SQL = `CREATE TABLE IF NOT EXISTS viccs_market_deliveries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    recipient_char_id BIGINT NOT NULL,
    kind VARCHAR(16) NOT NULL,
    source VARCHAR(16) NOT NULL DEFAULT 'custom',
    item_id VARCHAR(191) NOT NULL DEFAULT '',
    item_key VARCHAR(191) NOT NULL DEFAULT '',
    variation VARCHAR(128) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 0,
    galleons BIGINT NOT NULL DEFAULT 0,
    reason VARCHAR(64) NOT NULL DEFAULT '',
    ref_listing_id BIGINT NULL,
    metadata LONGTEXT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL,
    claimed_at DATETIME NULL,
    KEY idx_market_deliveries_recip_status (recipient_char_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MARKET_TRADES_SQL = `CREATE TABLE IF NOT EXISTS viccs_market_trades (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    listing_id BIGINT NOT NULL,
    seller_char_id BIGINT NOT NULL,
    buyer_char_id BIGINT NOT NULL,
    item_id VARCHAR(191) NOT NULL,
    item_key VARCHAR(191) NOT NULL DEFAULT '',
    variation VARCHAR(128) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 1,
    unit_price INT NOT NULL,
    gross_total BIGINT NOT NULL,
    fee_galleons BIGINT NOT NULL DEFAULT 0,
    net_seller BIGINT NOT NULL,
    currency VARCHAR(24) NOT NULL DEFAULT 'galleons',
    metadata LONGTEXT NULL,
    traded_at DATETIME NOT NULL,
    KEY idx_market_trades_item_time (item_id, traded_at),
    KEY idx_market_trades_seller (seller_char_id, traded_at),
    KEY idx_market_trades_buyer (buyer_char_id, traded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MARKET_OPS_SQL = `CREATE TABLE IF NOT EXISTS viccs_market_ops (
    idempotency_key VARCHAR(128) NOT NULL PRIMARY KEY,
    character_id BIGINT NOT NULL,
    op_type VARCHAR(24) NOT NULL,
    status VARCHAR(24) NOT NULL,
    error_code VARCHAR(64) NULL,
    payload LONGTEXT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    KEY idx_market_ops_char_status (character_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

function toCharId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toNonNegInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function toSqlDateTime(value = Date.now()) {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function toTimestampMs(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value instanceof Date) return value.getTime();
    if (!value) return 0;
    const raw = String(value).trim();
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
        ? `${raw.replace(' ', 'T')}Z`
        : raw;
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : 0;
}

function safeJsonParse(raw, fallback = {}) {
    if (!raw) return fallback;
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function safeJsonStringify(obj) {
    try {
        return JSON.stringify(obj && typeof obj === 'object' ? obj : {});
    } catch (_) {
        return '{}';
    }
}

function affectedRowsOf(res) {
    if (!res) return 0;
    if (typeof res.affectedRows === 'number') return res.affectedRows;
    if (Array.isArray(res) && res[0] && typeof res[0].affectedRows === 'number') return res[0].affectedRows;
    return 0;
}

function insertIdOf(res) {
    if (!res) return 0;
    if (typeof res.insertId === 'number' && res.insertId > 0) return res.insertId;
    if (Array.isArray(res) && res[0] && typeof res[0].insertId === 'number' && res[0].insertId > 0) {
        return res[0].insertId;
    }
    return 0;
}

function rowsOf(res) {
    if (!res) return [];
    if (Array.isArray(res)) {
        if (res.length === 2 && Array.isArray(res[0]) && !Array.isArray(res[1])) return res[0];
        return res;
    }
    if (Array.isArray(res.rows)) return res.rows;
    return [];
}

function mapListingRow(row) {
    if (!row || typeof row !== 'object') return null;
    const unitPrice = toNonNegInt(row.unit_price, 0);
    const quantity = toNonNegInt(row.quantity, 0);
    return {
        id: toId(row.id),
        sellerCharId: toCharId(row.seller_char_id),
        sellerName: String(row.seller_name || ''),
        itemKey: String(row.item_key || ''),
        source: String(row.source || 'custom'),
        itemId: String(row.item_id || ''),
        variation: String(row.variation || ''),
        quantity,
        unitPrice,
        totalPrice: toNonNegInt(row.total_price, unitPrice * quantity),
        currency: String(row.currency || 'galleons'),
        metadata: safeJsonParse(row.metadata, {}),
        status: String(row.status || 'active'),
        createdAt: row.created_at ? String(row.created_at) : null,
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        closedAt: row.closed_at ? String(row.closed_at) : null,
    };
}

function mapDeliveryRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        id: toId(row.id),
        recipientCharId: toCharId(row.recipient_char_id),
        kind: String(row.kind || 'item'),
        source: String(row.source || 'custom'),
        itemId: String(row.item_id || ''),
        itemKey: String(row.item_key || ''),
        variation: String(row.variation || ''),
        quantity: toNonNegInt(row.quantity, 0),
        galleons: toNonNegInt(row.galleons, 0),
        reason: String(row.reason || ''),
        refListingId: row.ref_listing_id ? toId(row.ref_listing_id) : null,
        metadata: safeJsonParse(row.metadata, {}),
        status: String(row.status || 'pending'),
        createdAt: row.created_at ? String(row.created_at) : null,
        claimedAt: row.claimed_at ? String(row.claimed_at) : null,
    };
}

function mapTradeRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        id: toId(row.id),
        listingId: toId(row.listing_id),
        sellerCharId: toCharId(row.seller_char_id),
        buyerCharId: toCharId(row.buyer_char_id),
        itemId: String(row.item_id || ''),
        itemKey: String(row.item_key || ''),
        variation: String(row.variation || ''),
        quantity: toNonNegInt(row.quantity, 0),
        unitPrice: toNonNegInt(row.unit_price, 0),
        grossTotal: toNonNegInt(row.gross_total, 0),
        feeGalleons: toNonNegInt(row.fee_galleons, 0),
        netSeller: toNonNegInt(row.net_seller, 0),
        currency: String(row.currency || 'galleons'),
        metadata: safeJsonParse(row.metadata, {}),
        tradedAt: row.traded_at ? String(row.traded_at) : null,
    };
}

function mapOpRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        idempotencyKey: String(row.idempotency_key || ''),
        characterId: toCharId(row.character_id),
        opType: String(row.op_type || ''),
        status: String(row.status || ''),
        errorCode: row.error_code ? String(row.error_code) : null,
        payload: safeJsonParse(row.payload, {}),
        createdAt: row.created_at ? String(row.created_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function emptyPriceStats() {
    return {
        avg: null,
        min: null,
        max: null,
        totalQty: 0,
        tradeCount: 0,
    };
}

function createMysqlMarketRepository({ mysql = null, logger = null } = {}) {
    let ready = false;
    let initPromise = null;

    function canQuery() {
        return Boolean(mysql && typeof mysql.query === 'function');
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            if (!canQuery()) {
                ready = false;
                return false;
            }
            try {
                await mysql.query(MARKET_LISTINGS_SQL);
                await mysql.query(MARKET_DELIVERIES_SQL);
                await mysql.query(MARKET_TRADES_SQL);
                await mysql.query(MARKET_OPS_SQL);
                ready = true;
                return true;
            } catch (error) {
                ready = false;
                logger?.warn?.(`[viccs-economy][market-db] Falha ao inicializar tabelas MySQL: ${error instanceof Error ? error.message : String(error)}`);
                return false;
            }
        })();
        return initPromise;
    }

    async function createListing({
        sellerCharId,
        sellerName = '',
        itemKey,
        source = 'custom',
        itemId,
        variation = '',
        quantity = 1,
        unitPrice,
        totalPrice = null,
        currency = 'galleons',
        metadata = {},
        expiresAt,
    }) {
        const cid = toCharId(sellerCharId);
        const qty = Math.max(1, toNonNegInt(quantity, 1));
        const unit = Math.max(1, toNonNegInt(unitPrice, 1));
        const total = totalPrice !== null ? toNonNegInt(totalPrice, unit * qty) : (unit * qty);
        const nowSql = toSqlDateTime();
        const expSql = toSqlDateTime(expiresAt || (Date.now() + 72 * 3600 * 1000));
        const res = await mysql.query(
            `INSERT INTO viccs_market_listings
                (seller_char_id, seller_name, item_key, source, item_id, variation, quantity, unit_price, total_price, currency, metadata, status, created_at, expires_at, closed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, NULL)`,
            [
                cid,
                String(sellerName || '').trim().slice(0, 128),
                String(itemKey || '').trim().slice(0, 191),
                String(source || 'custom').trim().slice(0, 16),
                String(itemId || '').trim().slice(0, 191),
                String(variation || '').trim().slice(0, 128),
                qty,
                unit,
                total,
                String(currency || 'galleons').trim().slice(0, 24),
                safeJsonStringify(metadata),
                nowSql,
                expSql,
            ],
        );
        const id = insertIdOf(res);
        if (id > 0) return getListing(id);
        return mapListingRow({
            id: 0,
            seller_char_id: cid,
            seller_name: sellerName,
            item_key: itemKey,
            source,
            item_id: itemId,
            variation,
            quantity: qty,
            unit_price: unit,
            total_price: total,
            currency,
            metadata,
            status: 'active',
            created_at: nowSql,
            expires_at: expSql,
            closed_at: null,
        });
    }

    async function getListing(listingId) {
        const id = toId(listingId);
        if (!id || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT * FROM viccs_market_listings WHERE id = ? LIMIT 1',
            [id],
        ));
        return rows.length ? mapListingRow(rows[0]) : null;
    }

    async function listActiveListings({ itemId = '', limit = 500 } = {}) {
        if (!canQuery()) return [];
        const safeLimit = Math.max(1, Math.min(1000, toNonNegInt(limit, 500)));
        if (itemId) {
            const rows = rowsOf(await mysql.query(
                `SELECT * FROM viccs_market_listings
                 WHERE status = 'active' AND item_id = ?
                 ORDER BY unit_price ASC, id ASC
                 LIMIT ${safeLimit}`,
                [String(itemId).trim()],
            ));
            return rows.map(mapListingRow).filter(Boolean);
        }
        const rows = rowsOf(await mysql.query(
            `SELECT * FROM viccs_market_listings
             WHERE status = 'active'
             ORDER BY created_at DESC, id DESC
             LIMIT ${safeLimit}`,
        ));
        return rows.map(mapListingRow).filter(Boolean);
    }

    async function listListingsBySeller(sellerCharId, { includeClosed = true, limit = 100 } = {}) {
        const cid = toCharId(sellerCharId);
        if (!cid || !canQuery()) return [];
        const safeLimit = Math.max(1, Math.min(500, toNonNegInt(limit, 100)));
        const sql = includeClosed
            ? `SELECT * FROM viccs_market_listings WHERE seller_char_id = ? ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}`
            : `SELECT * FROM viccs_market_listings WHERE seller_char_id = ? AND status = 'active' ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}`;
        const rows = rowsOf(await mysql.query(sql, [cid]));
        return rows.map(mapListingRow).filter(Boolean);
    }

    async function countActiveListingsBySeller(sellerCharId) {
        const cid = toCharId(sellerCharId);
        if (!cid || !canQuery()) return 0;
        const rows = rowsOf(await mysql.query(
            `SELECT COUNT(*) AS total FROM viccs_market_listings WHERE seller_char_id = ? AND status = 'active'`,
            [cid],
        ));
        return toNonNegInt(rows[0]?.total, 0);
    }

    async function claimListingForPurchase(listingId, expectedStatus = 'active') {
        const id = toId(listingId);
        if (!id || !canQuery()) return { ok: false, listing: null };
        const res = await mysql.query(
            `UPDATE viccs_market_listings SET status = 'purchasing' WHERE id = ? AND status = ?`,
            [id, String(expectedStatus || 'active')],
        );
        if (affectedRowsOf(res) === 0) {
            return { ok: false, listing: await getListing(id) };
        }
        return { ok: true, listing: await getListing(id) };
    }

    async function finalizeListingSold(listingId) {
        const id = toId(listingId);
        if (!id || !canQuery()) return { ok: false, listing: null };
        const nowSql = toSqlDateTime();
        const res = await mysql.query(
            `UPDATE viccs_market_listings SET status = 'sold', closed_at = ? WHERE id = ? AND status = 'purchasing'`,
            [nowSql, id],
        );
        return { ok: affectedRowsOf(res) > 0, listing: await getListing(id) };
    }

    async function releaseListingToActive(listingId) {
        const id = toId(listingId);
        if (!id || !canQuery()) return { ok: false, listing: null };
        const res = await mysql.query(
            `UPDATE viccs_market_listings SET status = 'active', closed_at = NULL WHERE id = ? AND status = 'purchasing'`,
            [id],
        );
        return { ok: affectedRowsOf(res) > 0, listing: await getListing(id) };
    }

    async function cancelListingAtomic(listingId, sellerCharId) {
        const id = toId(listingId);
        const cid = toCharId(sellerCharId);
        if (!id || !cid || !canQuery()) return { ok: false, listing: null };
        const nowSql = toSqlDateTime();
        const res = await mysql.query(
            `UPDATE viccs_market_listings SET status = 'cancelled', closed_at = ? WHERE id = ? AND seller_char_id = ? AND status = 'active'`,
            [nowSql, id, cid],
        );
        const listing = await getListing(id);
        return { ok: affectedRowsOf(res) > 0, listing };
    }

    async function expireActiveListings(nowMs = Date.now()) {
        if (!canQuery()) return [];
        const nowSql = toSqlDateTime(nowMs);
        const candidates = rowsOf(await mysql.query(
            `SELECT * FROM viccs_market_listings WHERE status = 'active' AND expires_at <= ? ORDER BY id ASC LIMIT 200`,
            [nowSql],
        )).map(mapListingRow).filter(Boolean);

        const expired = [];
        for (const row of candidates) {
            const res = await mysql.query(
                `UPDATE viccs_market_listings SET status = 'expired', closed_at = ? WHERE id = ? AND status = 'active'`,
                [nowSql, row.id],
            );
            if (affectedRowsOf(res) > 0) {
                expired.push({ ...row, status: 'expired', closedAt: nowSql });
            }
        }
        return expired;
    }

    async function createDelivery({
        recipientCharId,
        kind = 'item',
        source = 'custom',
        itemId = '',
        itemKey = '',
        variation = '',
        quantity = 0,
        galleons = 0,
        reason = '',
        refListingId = null,
        metadata = {},
    }) {
        const cid = toCharId(recipientCharId);
        const nowSql = toSqlDateTime();
        const res = await mysql.query(
            `INSERT INTO viccs_market_deliveries
                (recipient_char_id, kind, source, item_id, item_key, variation, quantity, galleons, reason, ref_listing_id, metadata, status, created_at, claimed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL)`,
            [
                cid,
                String(kind || 'item').trim().slice(0, 16),
                String(source || 'custom').trim().slice(0, 16),
                String(itemId || '').trim().slice(0, 191),
                String(itemKey || '').trim().slice(0, 191),
                String(variation || '').trim().slice(0, 128),
                toNonNegInt(quantity, 0),
                toNonNegInt(galleons, 0),
                String(reason || '').trim().slice(0, 64),
                refListingId ? toId(refListingId) : null,
                safeJsonStringify(metadata),
                nowSql,
            ],
        );
        const id = insertIdOf(res);
        if (id > 0) return getDelivery(id);
        return mapDeliveryRow({
            id: 0,
            recipient_char_id: cid,
            kind,
            source,
            item_id: itemId,
            item_key: itemKey,
            variation,
            quantity: toNonNegInt(quantity, 0),
            galleons: toNonNegInt(galleons, 0),
            reason,
            ref_listing_id: refListingId,
            metadata,
            status: 'pending',
            created_at: nowSql,
            claimed_at: null,
        });
    }

    async function getDelivery(deliveryId) {
        const id = toId(deliveryId);
        if (!id || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT * FROM viccs_market_deliveries WHERE id = ? LIMIT 1',
            [id],
        ));
        return rows.length ? mapDeliveryRow(rows[0]) : null;
    }

    async function listDeliveries(charId, { status = 'pending', limit = 100 } = {}) {
        const cid = toCharId(charId);
        if (!cid || !canQuery()) return [];
        const safeLimit = Math.max(1, Math.min(500, toNonNegInt(limit, 100)));
        const sql = status
            ? `SELECT * FROM viccs_market_deliveries WHERE recipient_char_id = ? AND status = ? ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}`
            : `SELECT * FROM viccs_market_deliveries WHERE recipient_char_id = ? ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}`;
        const params = status ? [cid, String(status)] : [cid];
        const rows = rowsOf(await mysql.query(sql, params));
        return rows.map(mapDeliveryRow).filter(Boolean);
    }

    async function claimDelivery(deliveryId, charId) {
        const id = toId(deliveryId);
        const cid = toCharId(charId);
        if (!id || !cid || !canQuery()) return { ok: false, delivery: null };
        const nowSql = toSqlDateTime();
        const res = await mysql.query(
            `UPDATE viccs_market_deliveries SET status = 'claimed', claimed_at = ? WHERE id = ? AND recipient_char_id = ? AND status = 'pending'`,
            [nowSql, id, cid],
        );
        const delivery = await getDelivery(id);
        return { ok: affectedRowsOf(res) > 0, delivery };
    }

    async function revertDeliveryToPending(deliveryId, charId) {
        const id = toId(deliveryId);
        const cid = toCharId(charId);
        if (!id || !cid || !canQuery()) return { ok: false, delivery: null };
        const res = await mysql.query(
            `UPDATE viccs_market_deliveries SET status = 'pending', claimed_at = NULL WHERE id = ? AND recipient_char_id = ? AND status = 'claimed'`,
            [id, cid],
        );
        return { ok: affectedRowsOf(res) > 0, delivery: await getDelivery(id) };
    }

    async function recordTrade({
        listingId,
        sellerCharId,
        buyerCharId,
        itemId,
        itemKey = '',
        variation = '',
        quantity = 1,
        unitPrice,
        grossTotal,
        feeGalleons = 0,
        netSeller,
        currency = 'galleons',
        metadata = {},
        tradedAt = Date.now(),
    }) {
        const tradedSql = toSqlDateTime(tradedAt);
        const res = await mysql.query(
            `INSERT INTO viccs_market_trades
                (listing_id, seller_char_id, buyer_char_id, item_id, item_key, variation, quantity, unit_price, gross_total, fee_galleons, net_seller, currency, metadata, traded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                toId(listingId),
                toCharId(sellerCharId),
                toCharId(buyerCharId),
                String(itemId || '').trim().slice(0, 191),
                String(itemKey || '').trim().slice(0, 191),
                String(variation || '').trim().slice(0, 128),
                Math.max(1, toNonNegInt(quantity, 1)),
                toNonNegInt(unitPrice, 0),
                toNonNegInt(grossTotal, 0),
                toNonNegInt(feeGalleons, 0),
                toNonNegInt(netSeller, 0),
                String(currency || 'galleons').trim().slice(0, 24),
                safeJsonStringify(metadata),
                tradedSql,
            ],
        );
        const id = insertIdOf(res);
        return mapTradeRow({
            id,
            listing_id: listingId,
            seller_char_id: sellerCharId,
            buyer_char_id: buyerCharId,
            item_id: itemId,
            item_key: itemKey,
            variation,
            quantity,
            unit_price: unitPrice,
            gross_total: grossTotal,
            fee_galleons: feeGalleons,
            net_seller: netSeller,
            currency,
            metadata,
            traded_at: tradedSql,
        });
    }

    async function listTradesForChar(charId, { limit = 50 } = {}) {
        const cid = toCharId(charId);
        if (!cid || !canQuery()) return [];
        const safeLimit = Math.max(1, Math.min(200, toNonNegInt(limit, 50)));
        const rows = rowsOf(await mysql.query(
            `SELECT * FROM viccs_market_trades
             WHERE seller_char_id = ? OR buyer_char_id = ?
             ORDER BY traded_at DESC, id DESC
             LIMIT ${safeLimit}`,
            [cid, cid],
        ));
        return rows.map(mapTradeRow).filter(Boolean);
    }

    async function getPriceStats(itemId, days = 7) {
        const id = String(itemId || '').trim();
        if (!id || !canQuery()) return emptyPriceStats();
        const safeDays = Math.max(1, Math.min(365, toNonNegInt(days, 7)));
        const sinceSql = toSqlDateTime(Date.now() - safeDays * 86400 * 1000);
        const rows = rowsOf(await mysql.query(
            `SELECT
                SUM(gross_total) AS sum_gross,
                SUM(quantity) AS total_qty,
                MIN(unit_price) AS min_price,
                MAX(unit_price) AS max_price,
                COUNT(*) AS trade_count
             FROM viccs_market_trades
             WHERE item_id = ? AND traded_at >= ?`,
            [id, sinceSql],
        ));
        const r = rows[0] || {};
        const tradeCount = toNonNegInt(r.trade_count, 0);
        const totalQty = toNonNegInt(r.total_qty, 0);
        if (!tradeCount || !totalQty) return emptyPriceStats();
        return {
            avg: Math.round((Number(r.sum_gross || 0) / totalQty) * 100) / 100,
            min: toNonNegInt(r.min_price, 0),
            max: toNonNegInt(r.max_price, 0),
            totalQty,
            tradeCount,
        };
    }

    async function getPriceStatsBulk(itemIds, days = 7) {
        const uniqueIds = [...new Set((Array.isArray(itemIds) ? itemIds : []).map((x) => String(x || '').trim()).filter(Boolean))];
        const out = {};
        if (!uniqueIds.length || !canQuery()) return out;
        const safeDays = Math.max(1, Math.min(365, toNonNegInt(days, 7)));
        const sinceSql = toSqlDateTime(Date.now() - safeDays * 86400 * 1000);
        const placeholders = uniqueIds.map(() => '?').join(',');
        const rows = rowsOf(await mysql.query(
            `SELECT
                item_id,
                SUM(gross_total) AS sum_gross,
                SUM(quantity) AS total_qty,
                MIN(unit_price) AS min_price,
                MAX(unit_price) AS max_price,
                COUNT(*) AS trade_count
             FROM viccs_market_trades
             WHERE item_id IN (${placeholders}) AND traded_at >= ?
             GROUP BY item_id`,
            [...uniqueIds, sinceSql],
        ));
        for (const id of uniqueIds) out[id] = emptyPriceStats();
        for (const r of rows) {
            const id = String(r.item_id || '');
            const tradeCount = toNonNegInt(r.trade_count, 0);
            const totalQty = toNonNegInt(r.total_qty, 0);
            if (!id || !tradeCount || !totalQty) continue;
            out[id] = {
                avg: Math.round((Number(r.sum_gross || 0) / totalQty) * 100) / 100,
                min: toNonNegInt(r.min_price, 0),
                max: toNonNegInt(r.max_price, 0),
                totalQty,
                tradeCount,
            };
        }
        return out;
    }

    async function getOp(idempotencyKey) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        if (!key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT * FROM viccs_market_ops WHERE idempotency_key = ? LIMIT 1',
            [key],
        ));
        return rows.length ? mapOpRow(rows[0]) : null;
    }

    async function createOpIntent({
        idempotencyKey,
        characterId,
        opType,
        status = 'pending',
        errorCode = null,
        payload = {},
    }) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        const cid = toCharId(characterId);
        if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
        const nowSql = toSqlDateTime();
        const res = await mysql.query(
            `INSERT IGNORE INTO viccs_market_ops
                (idempotency_key, character_id, op_type, status, error_code, payload, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                key,
                cid,
                String(opType || '').trim().slice(0, 24),
                String(status || 'pending').trim().slice(0, 24),
                errorCode ? String(errorCode).trim().slice(0, 64) : null,
                safeJsonStringify(payload),
                nowSql,
                nowSql,
            ],
        );
        return { inserted: affectedRowsOf(res) > 0, op: await getOp(key) };
    }

    async function updateOpStatus(idempotencyKey, { status, errorCode = undefined, payload = undefined } = {}) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        if (!key || !canQuery()) return null;
        const nowSql = toSqlDateTime();
        const fields = ['updated_at = ?'];
        const params = [nowSql];
        if (status !== undefined) {
            fields.push('status = ?');
            params.push(String(status).trim().slice(0, 24));
        }
        if (errorCode !== undefined) {
            fields.push('error_code = ?');
            params.push(errorCode ? String(errorCode).trim().slice(0, 64) : null);
        }
        if (payload !== undefined) {
            fields.push('payload = ?');
            params.push(safeJsonStringify(payload));
        }
        params.push(key);
        await mysql.query(
            `UPDATE viccs_market_ops SET ${fields.join(', ')} WHERE idempotency_key = ?`,
            params,
        );
        return getOp(key);
    }

    async function deleteCharacterMarketData(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) {
            return { cancelledListings: 0, deletedDeliveries: 0, deletedOps: 0 };
        }
        const nowSql = toSqlDateTime();
        const runDelete = async (executor) => {
            const listRes = await executor.query(
                `UPDATE viccs_market_listings SET status = 'deleted', closed_at = ? WHERE seller_char_id = ? AND status = 'active'`,
                [nowSql, cid],
            );
            const delivRes = await executor.query(
                `DELETE FROM viccs_market_deliveries WHERE recipient_char_id = ? AND status = 'pending'`,
                [cid],
            );
            const opsRes = await executor.query(
                `DELETE FROM viccs_market_ops WHERE character_id = ? AND status = 'pending'`,
                [cid],
            );
            // NÃO remove viccs_market_trades (histórico liquidado de compradores permanece íntegro).
            return {
                cancelledListings: affectedRowsOf(listRes),
                deletedDeliveries: affectedRowsOf(delivRes),
                deletedOps: affectedRowsOf(opsRes),
            };
        };

        if (typeof mysql.transaction === 'function') {
            return mysql.transaction((tx) => runDelete(tx));
        }
        return runDelete(mysql);
    }

    return Object.freeze({
        kind: 'mysql',
        init,
        isReady: () => ready,
        createListing,
        getListing,
        listActiveListings,
        listListingsBySeller,
        countActiveListingsBySeller,
        claimListingForPurchase,
        finalizeListingSold,
        releaseListingToActive,
        cancelListingAtomic,
        expireActiveListings,
        createDelivery,
        getDelivery,
        listDeliveries,
        claimDelivery,
        revertDeliveryToPending,
        recordTrade,
        listTradesForChar,
        getPriceStats,
        getPriceStatsBulk,
        getOp,
        createOpIntent,
        updateOpStatus,
        deleteCharacterMarketData,
    });
}

function createMemoryMarketRepository() {
    const listings = new Map();
    const deliveries = new Map();
    const trades = new Map();
    const ops = new Map();
    let nextListingId = 1;
    let nextDeliveryId = 1;
    let nextTradeId = 1;

    function clone(obj) {
        return obj ? JSON.parse(JSON.stringify(obj)) : obj;
    }

    function computeStatsFromTrades(list) {
        if (!list.length) return emptyPriceStats();
        let sumGross = 0;
        let totalQty = 0;
        let min = Infinity;
        let max = -Infinity;
        for (const t of list) {
            sumGross += t.grossTotal;
            totalQty += t.quantity;
            if (t.unitPrice < min) min = t.unitPrice;
            if (t.unitPrice > max) max = t.unitPrice;
        }
        if (totalQty <= 0) return emptyPriceStats();
        return {
            avg: Math.round((sumGross / totalQty) * 100) / 100,
            min: Number.isFinite(min) ? min : null,
            max: Number.isFinite(max) ? max : null,
            totalQty,
            tradeCount: list.length,
        };
    }

    return Object.freeze({
        kind: 'memory',
        async init() { return true; },
        isReady: () => true,

        async createListing({
            sellerCharId,
            sellerName = '',
            itemKey,
            source = 'custom',
            itemId,
            variation = '',
            quantity = 1,
            unitPrice,
            totalPrice = null,
            currency = 'galleons',
            metadata = {},
            expiresAt,
        }) {
            const qty = Math.max(1, toNonNegInt(quantity, 1));
            const unit = Math.max(1, toNonNegInt(unitPrice, 1));
            const nowSql = toSqlDateTime();
            const expSql = toSqlDateTime(expiresAt || (Date.now() + 72 * 3600 * 1000));
            const row = {
                id: nextListingId++,
                sellerCharId: toCharId(sellerCharId),
                sellerName: String(sellerName || '').trim().slice(0, 128),
                itemKey: String(itemKey || '').trim().slice(0, 191),
                source: String(source || 'custom').trim().slice(0, 16),
                itemId: String(itemId || '').trim().slice(0, 191),
                variation: String(variation || '').trim().slice(0, 128),
                quantity: qty,
                unitPrice: unit,
                totalPrice: totalPrice !== null ? toNonNegInt(totalPrice, unit * qty) : (unit * qty),
                currency: String(currency || 'galleons').trim().slice(0, 24),
                metadata: clone(metadata && typeof metadata === 'object' ? metadata : {}),
                status: 'active',
                createdAt: nowSql,
                expiresAt: expSql,
                closedAt: null,
            };
            listings.set(row.id, row);
            return clone(row);
        },

        async getListing(listingId) {
            return clone(listings.get(toId(listingId)) || null);
        },

        async listActiveListings({ itemId = '', limit = 500 } = {}) {
            const safeLimit = Math.max(1, Math.min(1000, toNonNegInt(limit, 500)));
            const filterId = String(itemId || '').trim().toLowerCase();
            const out = [];
            for (const row of listings.values()) {
                if (row.status !== 'active') continue;
                if (filterId && row.itemId.toLowerCase() !== filterId) continue;
                out.push(clone(row));
            }
            if (filterId) {
                out.sort((a, b) => (a.unitPrice - b.unitPrice) || (a.id - b.id));
            } else {
                out.sort((a, b) => (toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt)) || (b.id - a.id));
            }
            return out.slice(0, safeLimit);
        },

        async listListingsBySeller(sellerCharId, { includeClosed = true, limit = 100 } = {}) {
            const cid = toCharId(sellerCharId);
            const safeLimit = Math.max(1, Math.min(500, toNonNegInt(limit, 100)));
            const out = [];
            for (const row of listings.values()) {
                if (row.sellerCharId !== cid) continue;
                if (!includeClosed && row.status !== 'active') continue;
                out.push(clone(row));
            }
            out.sort((a, b) => (toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt)) || (b.id - a.id));
            return out.slice(0, safeLimit);
        },

        async countActiveListingsBySeller(sellerCharId) {
            const cid = toCharId(sellerCharId);
            let count = 0;
            for (const row of listings.values()) {
                if (row.sellerCharId === cid && row.status === 'active') count += 1;
            }
            return count;
        },

        async claimListingForPurchase(listingId, expectedStatus = 'active') {
            const row = listings.get(toId(listingId));
            if (!row || row.status !== String(expectedStatus || 'active')) {
                return { ok: false, listing: clone(row || null) };
            }
            row.status = 'purchasing';
            return { ok: true, listing: clone(row) };
        },

        async finalizeListingSold(listingId) {
            const row = listings.get(toId(listingId));
            if (!row || row.status !== 'purchasing') {
                return { ok: false, listing: clone(row || null) };
            }
            row.status = 'sold';
            row.closedAt = toSqlDateTime();
            return { ok: true, listing: clone(row) };
        },

        async releaseListingToActive(listingId) {
            const row = listings.get(toId(listingId));
            if (!row || row.status !== 'purchasing') {
                return { ok: false, listing: clone(row || null) };
            }
            row.status = 'active';
            row.closedAt = null;
            return { ok: true, listing: clone(row) };
        },

        async cancelListingAtomic(listingId, sellerCharId) {
            const row = listings.get(toId(listingId));
            const cid = toCharId(sellerCharId);
            if (!row || row.sellerCharId !== cid || row.status !== 'active') {
                return { ok: false, listing: clone(row || null) };
            }
            row.status = 'cancelled';
            row.closedAt = toSqlDateTime();
            return { ok: true, listing: clone(row) };
        },

        async expireActiveListings(nowMs = Date.now()) {
            const nowSql = toSqlDateTime(nowMs);
            const expired = [];
            for (const row of listings.values()) {
                if (row.status !== 'active') continue;
                if (toTimestampMs(row.expiresAt) <= nowMs) {
                    row.status = 'expired';
                    row.closedAt = nowSql;
                    expired.push(clone(row));
                }
            }
            return expired;
        },

        async createDelivery({
            recipientCharId,
            kind = 'item',
            source = 'custom',
            itemId = '',
            itemKey = '',
            variation = '',
            quantity = 0,
            galleons = 0,
            reason = '',
            refListingId = null,
            metadata = {},
        }) {
            const nowSql = toSqlDateTime();
            const row = {
                id: nextDeliveryId++,
                recipientCharId: toCharId(recipientCharId),
                kind: String(kind || 'item').trim().slice(0, 16),
                source: String(source || 'custom').trim().slice(0, 16),
                itemId: String(itemId || '').trim().slice(0, 191),
                itemKey: String(itemKey || '').trim().slice(0, 191),
                variation: String(variation || '').trim().slice(0, 128),
                quantity: toNonNegInt(quantity, 0),
                galleons: toNonNegInt(galleons, 0),
                reason: String(reason || '').trim().slice(0, 64),
                refListingId: refListingId ? toId(refListingId) : null,
                metadata: clone(metadata && typeof metadata === 'object' ? metadata : {}),
                status: 'pending',
                createdAt: nowSql,
                claimedAt: null,
            };
            deliveries.set(row.id, row);
            return clone(row);
        },

        async getDelivery(deliveryId) {
            return clone(deliveries.get(toId(deliveryId)) || null);
        },

        async listDeliveries(charId, { status = 'pending', limit = 100 } = {}) {
            const cid = toCharId(charId);
            const safeLimit = Math.max(1, Math.min(500, toNonNegInt(limit, 100)));
            const out = [];
            for (const row of deliveries.values()) {
                if (row.recipientCharId !== cid) continue;
                if (status && row.status !== status) continue;
                out.push(clone(row));
            }
            out.sort((a, b) => (toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt)) || (b.id - a.id));
            return out.slice(0, safeLimit);
        },

        async claimDelivery(deliveryId, charId) {
            const row = deliveries.get(toId(deliveryId));
            const cid = toCharId(charId);
            if (!row || row.recipientCharId !== cid || row.status !== 'pending') {
                return { ok: false, delivery: clone(row || null) };
            }
            row.status = 'claimed';
            row.claimedAt = toSqlDateTime();
            return { ok: true, delivery: clone(row) };
        },

        async revertDeliveryToPending(deliveryId, charId) {
            const row = deliveries.get(toId(deliveryId));
            const cid = toCharId(charId);
            if (!row || row.recipientCharId !== cid || row.status !== 'claimed') {
                return { ok: false, delivery: clone(row || null) };
            }
            row.status = 'pending';
            row.claimedAt = null;
            return { ok: true, delivery: clone(row) };
        },

        async recordTrade({
            listingId,
            sellerCharId,
            buyerCharId,
            itemId,
            itemKey = '',
            variation = '',
            quantity = 1,
            unitPrice,
            grossTotal,
            feeGalleons = 0,
            netSeller,
            currency = 'galleons',
            metadata = {},
            tradedAt = Date.now(),
        }) {
            const row = {
                id: nextTradeId++,
                listingId: toId(listingId),
                sellerCharId: toCharId(sellerCharId),
                buyerCharId: toCharId(buyerCharId),
                itemId: String(itemId || '').trim().slice(0, 191),
                itemKey: String(itemKey || '').trim().slice(0, 191),
                variation: String(variation || '').trim().slice(0, 128),
                quantity: Math.max(1, toNonNegInt(quantity, 1)),
                unitPrice: toNonNegInt(unitPrice, 0),
                grossTotal: toNonNegInt(grossTotal, 0),
                feeGalleons: toNonNegInt(feeGalleons, 0),
                netSeller: toNonNegInt(netSeller, 0),
                currency: String(currency || 'galleons').trim().slice(0, 24),
                metadata: clone(metadata && typeof metadata === 'object' ? metadata : {}),
                tradedAt: toSqlDateTime(tradedAt),
            };
            trades.set(row.id, row);
            return clone(row);
        },

        async listTradesForChar(charId, { limit = 50 } = {}) {
            const cid = toCharId(charId);
            const safeLimit = Math.max(1, Math.min(200, toNonNegInt(limit, 50)));
            const out = [];
            for (const row of trades.values()) {
                if (row.sellerCharId !== cid && row.buyerCharId !== cid) continue;
                out.push(clone(row));
            }
            out.sort((a, b) => (toTimestampMs(b.tradedAt) - toTimestampMs(a.tradedAt)) || (b.id - a.id));
            return out.slice(0, safeLimit);
        },

        async getPriceStats(itemId, days = 7) {
            const id = String(itemId || '').trim().toLowerCase();
            if (!id) return emptyPriceStats();
            const safeDays = Math.max(1, Math.min(365, toNonNegInt(days, 7)));
            const sinceMs = Date.now() - safeDays * 86400 * 1000;
            const matching = [];
            for (const row of trades.values()) {
                if (row.itemId.toLowerCase() !== id) continue;
                if (toTimestampMs(row.tradedAt) < sinceMs) continue;
                matching.push(row);
            }
            return computeStatsFromTrades(matching);
        },

        async getPriceStatsBulk(itemIds, days = 7) {
            const out = {};
            const uniqueIds = [...new Set((Array.isArray(itemIds) ? itemIds : []).map((x) => String(x || '').trim()).filter(Boolean))];
            if (!uniqueIds.length) return out;
            const safeDays = Math.max(1, Math.min(365, toNonNegInt(days, 7)));
            const sinceMs = Date.now() - safeDays * 86400 * 1000;
            const byLower = new Map();
            for (const id of uniqueIds) {
                out[id] = emptyPriceStats();
                byLower.set(id.toLowerCase(), id);
            }
            const buckets = new Map();
            for (const row of trades.values()) {
                const canonical = byLower.get(row.itemId.toLowerCase());
                if (!canonical) continue;
                if (toTimestampMs(row.tradedAt) < sinceMs) continue;
                let list = buckets.get(canonical);
                if (!list) {
                    list = [];
                    buckets.set(canonical, list);
                }
                list.push(row);
            }
            for (const [id, list] of buckets.entries()) {
                out[id] = computeStatsFromTrades(list);
            }
            return out;
        },

        async getOp(idempotencyKey) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            return clone(ops.get(key) || null);
        },

        async createOpIntent({
            idempotencyKey,
            characterId,
            opType,
            status = 'pending',
            errorCode = null,
            payload = {},
        }) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            const cid = toCharId(characterId);
            if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
            if (ops.has(key)) return { inserted: false, op: clone(ops.get(key)) };
            const nowSql = toSqlDateTime();
            const row = {
                idempotencyKey: key,
                characterId: cid,
                opType: String(opType || '').trim().slice(0, 24),
                status: String(status || 'pending').trim().slice(0, 24),
                errorCode: errorCode ? String(errorCode).trim().slice(0, 64) : null,
                payload: clone(payload && typeof payload === 'object' ? payload : {}),
                createdAt: nowSql,
                updatedAt: nowSql,
            };
            ops.set(key, row);
            return { inserted: true, op: clone(row) };
        },

        async updateOpStatus(idempotencyKey, { status, errorCode = undefined, payload = undefined } = {}) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            const row = ops.get(key);
            if (!row) return null;
            if (status !== undefined) row.status = String(status).trim().slice(0, 24);
            if (errorCode !== undefined) row.errorCode = errorCode ? String(errorCode).trim().slice(0, 64) : null;
            if (payload !== undefined) row.payload = clone(payload && typeof payload === 'object' ? payload : {});
            row.updatedAt = toSqlDateTime();
            return clone(row);
        },

        async deleteCharacterMarketData(characterId) {
            const cid = toCharId(characterId);
            const nowSql = toSqlDateTime();
            let cancelledListings = 0;
            for (const row of listings.values()) {
                if (row.sellerCharId === cid && row.status === 'active') {
                    row.status = 'deleted';
                    row.closedAt = nowSql;
                    cancelledListings += 1;
                }
            }
            let deletedDeliveries = 0;
            for (const [id, row] of deliveries.entries()) {
                if (row.recipientCharId === cid && row.status === 'pending') {
                    deliveries.delete(id);
                    deletedDeliveries += 1;
                }
            }
            let deletedOps = 0;
            for (const [k, row] of ops.entries()) {
                if (row.characterId === cid && row.status === 'pending') {
                    ops.delete(k);
                    deletedOps += 1;
                }
            }
            return { cancelledListings, deletedDeliveries, deletedOps };
        },

        _dump() {
            return {
                listings: [...listings.values()].map(clone),
                deliveries: [...deliveries.values()].map(clone),
                trades: [...trades.values()].map(clone),
                ops: [...ops.values()].map(clone),
            };
        },

        _setListingExpiresAt(listingId, expiresAt) {
            const row = listings.get(toId(listingId));
            if (row) row.expiresAt = toSqlDateTime(expiresAt);
        },
    });
}

module.exports = {
    MARKET_LISTINGS_SQL,
    MARKET_DELIVERIES_SQL,
    MARKET_TRADES_SQL,
    MARKET_OPS_SQL,
    createMysqlMarketRepository,
    createMemoryMarketRepository,
};
