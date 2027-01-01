// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Core Ecosystem Tests
// Arquivo: test/service.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
    deepMergePlain,
    loadLayeredConfig,
    loadCentralLocations,
    safeImportWith,
    createEraGate,
    createRegistry,
    sanitizeAuditEntry,
    summarizeRobesInventory,
    buildPlayerBookSnapshot,
} = require('../server/service');
const {
    formatHouseLabel,
    buildCapabilitiesSnapshot,
} = require('../server/ecosystemBridge');

test('deepMergePlain preserves defaults, merges nested objects and blocks prototype keys', () => {
    const base = {
        featureToggles: { enabled: true, debugMode: false },
        canonEra: { eraId: 'post-war-2000s', academicYear: 2000 },
        list: [1, 2],
    };

    const override = JSON.parse('{"featureToggles":{"debugMode":true},"list":[9],"__proto__":{"polluted":true}}');
    const merged = deepMergePlain(base, override);

    assert.equal(merged.featureToggles.enabled, true);
    assert.equal(merged.featureToggles.debugMode, true);
    assert.equal(merged.canonEra.academicYear, 2000);
    assert.deepEqual(merged.list, [9]);
    assert.equal({}.polluted, undefined);
});

test('loadLayeredConfig loads data/<resource>.json override when present', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-core-cfg-'));
    fs.mkdirSync(path.join(tempDir, 'data'));
    fs.writeFileSync(
        path.join(tempDir, 'data', 'viccs-core.json'),
        JSON.stringify({ canonEra: { academicYear: 2001 } }),
        'utf8',
    );

    const cfg = loadLayeredConfig(
        'viccs-core',
        { canonEra: { eraId: 'post-war-2000s', academicYear: 2000 } },
        { cwd: tempDir },
    );

    assert.equal(cfg.canonEra.eraId, 'post-war-2000s');
    assert.equal(cfg.canonEra.academicYear, 2001);
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test('EraGate enforces year bounds, eraIds and needsReview safely', () => {
    const gate = createEraGate({ eraId: 'post-war-2000s', academicYear: 2000 }, true);

    assert.equal(gate.isAvailable({ availableFrom: 1998, availableUntil: 2005 }), true);
    assert.equal(gate.isAvailable({ availableFrom: 2002 }), false);
    assert.equal(gate.isAvailable({ eraIds: ['1991-1998'] }), false);
    assert.equal(gate.isAvailable({ needsReview: true }), false);

    gate.setEra({ academicYear: 2002, enforce: false });
    assert.equal(gate.isAvailable({ eraIds: ['1991-1998'] }), true);
    assert.equal(gate.isAvailable({ needsReview: true }), false);
});

test('Registry orders resources by priority and reports status safely even on throw', () => {
    const registry = createRegistry();
    registry.register('viccs-sorting', { priority: 35, ready: true });
    registry.register('viccs-core', {
        priority: 20,
        ready: true,
        statusProvider: () => ({ ready: true, ok: 1 }),
    });
    registry.register('viccs-broken', {
        priority: 30,
        ready: false,
        statusProvider: () => { throw new Error('boom'); },
    });

    const snap = registry.snapshot();
    assert.equal(registry.count(), 3);
    assert.deepEqual(snap.map((s) => s.name), ['viccs-core', 'viccs-broken', 'viccs-sorting']);
    assert.equal(snap[0].details.ok, 1);
    assert.equal(snap[1].details.error, 'boom');
});

test('safeImportWith degrades gracefully when optional module is absent', () => {
    const missing = safeImportWith(() => { throw new Error('not loaded'); }, 'viccs-prophet');
    const present = safeImportWith((name) => ({ name }), 'viccs-ui');

    assert.equal(missing, null);
    assert.deepEqual(present, { name: 'viccs-ui' });
});

test('sanitizeAuditEntry validates required action and truncates long reasons', () => {
    assert.throws(() => sanitizeAuditEntry({ resource: 'viccs-core' }), TypeError);

    const entry = sanitizeAuditEntry({
        resource: 'viccs-sorting',
        action: 'house.assigned',
        actorCharacterId: 42,
        actorName: 'McGonagall',
        reason: 'x'.repeat(300),
        before: null,
        after: { house: 'gryffindor' },
    }, 50);

    assert.equal(entry.actorCharacterId, 42);
    assert.equal(entry.reason.length, 50);
    assert.equal(entry.afterJson, '{"house":"gryffindor"}');
});


test('ecosystem helpers map Portuguese house names and module capabilities', () => {
    assert.equal(formatHouseLabel('slytherin'), 'Sonserina');
    assert.equal(formatHouseLabel('HUFFLEPUFF'), 'Lufa-Lufa');
    assert.equal(formatHouseLabel('unknown'), null);

    const caps = buildCapabilitiesSnapshot({
        'hmp-houses': { ok: true },
        'hmp-beasts': null,
    });
    assert.deepEqual(caps, {
        'hmp-houses': true,
        'hmp-beasts': false,
    });
});

test('summarizeRobesInventory tracks equipped uniform, custom gear, and sync state non-destructively', () => {
    const synced = summarizeRobesInventory({
        house: 'gryffindor',
        profile: { robes_house: 'gryffindor', robes_applied: 1 },
        nativeRows: [
            { itemId: 'Outfit_001_Basic', holder: 'Outfit', count: 1, equipped: true },
            { itemId: 'Back_001_Basic', holder: 'Back', count: 1, equipped: true },
        ],
    });
    assert.equal(synced.hasCompleteUniformEquipped, true);
    assert.equal(synced.hasCustomGearEquipped, false);
    assert.equal(synced.needsReapply, false);

    const customGear = summarizeRobesInventory({
        house: 'slytherin',
        profile: { robes_house: 'slytherin', robes_applied: 1 },
        nativeRows: [
            { itemId: 'Outfit_012_Common', holder: 'Outfit', count: 1, equipped: true },
            { itemId: 'Outfit_001_Basic', holder: 'Outfit', count: 1, equipped: false },
            { itemId: 'Back_001_Basic', holder: 'Back', count: 1, equipped: true },
        ],
    });
    assert.equal(customGear.hasCustomGearEquipped, true);
    assert.equal(customGear.hasAnySchoolRobe, true);
    assert.equal(customGear.needsReapply, false);

    const pending = summarizeRobesInventory({
        house: 'ravenclaw',
        profile: { robes_house: null, robes_applied: 0 },
        nativeRows: [],
    });
    assert.equal(pending.needsReapply, true);
    assert.equal(pending.canReapply, true);
});

test('buildPlayerBookSnapshot surfaces nextStep, resume sorting state, and synced metrics', () => {
    const resuming = buildPlayerBookSnapshot({
        playerId: 3,
        nickname: 'Cedrico',
        accountId: 9,
        isTicketBridgeConfigured: true,
        verifiedDiscordId: null,
        character: { id: 12, name: 'Cedrico Diggory' },
        sorting: { status: 'IN_PROGRESS', answeredCount: 5, totalQuestions: 8 },
        capabilities: { 'hmp-spells': false, 'hmp-banking': true },
    });
    assert.equal(resuming.onboarding.needsLink, true);
    assert.equal(resuming.onboarding.hasResumeSorting, true);
    assert.equal(resuming.recommendations.some((r) => r.id === 'link-account'), true);
    assert.equal(resuming.recommendations.some((r) => r.id === 'resume-sorting'), true);

    const ready = buildPlayerBookSnapshot({
        playerId: 4,
        nickname: 'Luna',
        accountId: 10,
        character: { id: 21, name: 'Luna Lovegood' },
        house: 'ravenclaw',
        profile: { academic_year: 4, blood_status: 'pure-blood', birth_place: 'Ottery St Catchpole', patronus: 'Lebre', intro_completed: 1, robes_house: 'ravenclaw', robes_applied: 1 },
        wand: { wood: 'Sabugueiro', core: 'Pelo de Testrálio', length: '11 polegadas', flexibility: 'Flexível', handle_id: 'botanical-gold' },
        sorting: { status: 'COMPLETED', answeredCount: 8, totalQuestions: 8 },
        nativeRows: [
            { itemId: 'Outfit_001_Basic', holder: 'Outfit', count: 1, equipped: true },
            { itemId: 'Back_001_Basic', holder: 'Back', count: 1, equipped: true },
        ],
        progression: { level: 3, experiencePoints: 450, talentPoints: 2 },
        talents: [{ talentId: 'accio_mastery', status: 'owned' }],
        flooFlames: ['hogwarts_great_hall'],
        spellsResolved: { entitlements: { spells: ['Lumos', 'Accio'] }, policy: { bonusLoadouts: 1 } },
        lessonsCount: 4,
        bankingGalleons: 125,
        capabilities: { 'hmp-spells': true, 'hmp-banking': true, 'hmp-inventory': true },
    });
    assert.equal(ready.character.houseLabel, 'Corvinal');
    assert.equal(ready.robes.needsReapply, false);
    assert.equal(ready.spells.unlockedCount, 2);
    assert.equal(ready.resources.galleons, 125);
    assert.equal(ready.recommendations.length, 0);
});

test('ticketBridge previewLinkCode checks without consuming, while consumeLinkCodeForPlayer redeems atomically', async () => {
    const { createTicketBridge } = require('../server/ticketBridge');
    const prevFetch = global.fetch;
    const fetchLog = [];
    const linkIdentityCalls = [];
    const sessionObj = { playerId: 9, account: { id: 42 } };
    const player = { id: 9, nickname: 'Astro' };

    global.fetch = async (url, init = {}) => {
        const method = init.method || 'GET';
        fetchLog.push({ url, method, body: init.body ? JSON.parse(init.body) : null });

        if (method === 'GET' && url.includes('server_link_codes?code=eq.VICCS-AST-777')) {
            return {
                ok: true,
                json: async () => [{
                    id: 'code-1',
                    code: 'VICCS-AST-777',
                    discord_id: '149567984597466064',
                    application_id: 'app-uuid-9',
                    expires_at: '2099-01-01T00:00:00.000Z',
                    used_at: null,
                }],
            };
        }
        if (method === 'GET' && url.includes('server_link_codes?code=eq.ACCIO-USED1111')) {
            return {
                ok: true,
                json: async () => [{
                    id: 'code-used',
                    code: 'ACCIO-USED1111',
                    discord_id: '149567984597466064',
                    application_id: 'app-uuid-9',
                    expires_at: '2099-01-01T00:00:00.000Z',
                    used_at: '2026-11-28T00:10:00.000Z',
                }],
            };
        }
        if (method === 'GET' && url.includes('server_link_codes?code=eq.ACCIO-EXP1111')) {
            return {
                ok: true,
                json: async () => [{
                    id: 'code-exp',
                    code: 'ACCIO-EXP1111',
                    discord_id: '149567984597466064',
                    application_id: 'app-uuid-9',
                    expires_at: '2020-01-01T00:00:00.000Z',
                    used_at: null,
                }],
            };
        }
        if (method === 'GET' && url.includes('character_applications?id=eq.app-uuid-9')) {
            return {
                ok: true,
                json: async () => [{
                    id: 'app-uuid-9',
                    status: 'approved',
                    deleted_at: null,
                }],
            };
        }
        if (method === 'PATCH' && url.includes('server_link_codes?code=eq.VICCS-AST-777')) {
            return {
                ok: true,
                json: async () => [{
                    id: 'code-1',
                    code: 'VICCS-AST-777',
                    discord_id: '149567984597466064',
                    application_id: 'app-uuid-9',
                    expires_at: '2099-01-01T00:00:00.000Z',
                    used_at: init.body ? JSON.parse(init.body).used_at : '2026-11-28T00:00:00.000Z',
                }],
            };
        }
        return { ok: true, json: async () => [] };
    };

    try {
        const bridge = createTicketBridge({
            core: {
                sessions: { get: (p) => (p === player ? sessionObj : null) },
                accounts: {
                    linkIdentity: async (accountId, principal) => {
                        linkIdentityCalls.push({ accountId, principal });
                        return true;
                    },
                },
            },
            config: {
                identity: {
                    supabaseTicketValidation: true,
                    supabaseUrl: 'https://example.supabase.co',
                    supabaseServiceKey: 'service-key-test',
                    timeoutMs: 3000,
                },
            },
            logger: { warn: () => {}, info: () => {} },
        });

        const ticketTypo = await bridge.previewLinkCode(player, '#ACCIO-0001');
        assert.equal(ticketTypo.ok, false);
        assert.match(ticketTypo.reason, /Bilhete/i);
        assert.equal(fetchLog.length, 0);

        const usedRes = await bridge.previewLinkCode(player, 'ACCIO-USED1111');
        assert.equal(usedRes.ok, false);
        assert.match(usedRes.reason, /utilizado|substituído/i);

        const expRes = await bridge.previewLinkCode(player, 'ACCIO-EXP1111');
        assert.equal(expRes.ok, false);
        assert.match(expRes.reason, /expirou/i);

        const preview = await bridge.previewLinkCode(player, 'viccs-ast-777');
        assert.equal(preview.ok, true);
        assert.equal(preview.code, 'VICCS-AST-777');
        assert.equal(preview.discordId, '149567984597466064');
        assert.equal(preview.applicationId, 'app-uuid-9');
        assert.equal(fetchLog.filter((f) => f.method === 'PATCH').length, 0);
        assert.equal(linkIdentityCalls.length, 0);

        const wrongDiscord = await bridge.consumeLinkCodeForPlayer(player, 'VICCS-AST-777', {
            expectedDiscordId: '999999999',
        });
        assert.equal(wrongDiscord.ok, false);
        assert.equal(fetchLog.filter((f) => f.method === 'PATCH').length, 0);

        const consumed = await bridge.consumeLinkCodeForPlayer(player, 'VICCS-AST-777', {
            expectedDiscordId: '149567984597466064',
        });
        assert.equal(consumed.ok, true);
        assert.equal(consumed.applicationId, 'app-uuid-9');
        assert.equal(fetchLog.filter((f) => f.method === 'PATCH').length, 1);
        assert.equal(linkIdentityCalls.length, 1);
        assert.equal(linkIdentityCalls[0].accountId, 42);
        assert.equal(linkIdentityCalls[0].principal.subject, '149567984597466064');
        assert.equal(bridge.getVerifiedSession(player).applicationId, 'app-uuid-9');
    } finally {
        global.fetch = prevFetch;
    }
});

test('ecosystemBridge dispatches viccs:sorting:completed webhook with destination + message payload', async () => {
    const { createEcosystemBridge } = require('../server/ecosystemBridge');
    const eventMap = new Map();
    const webhookCalls = [];

    const bridge = createEcosystemBridge({
        core: {},
        events: {
            on: (name, fn) => eventMap.set(name, fn),
            emit: () => {},
        },
        safeImport: (name) => (name === 'hmp-webhooks' ? {
            send: (destination, message) => {
                webhookCalls.push({ destination, message });
                return true;
            },
        } : null),
        auditApi: null,
        ticketBridge: null,
        config: {
            featureToggles: { ecosystemWebhooks: true },
            webhooks: { defaultDestination: 'discord', emitSortingWebhook: true },
        },
        logger: { debug: () => {}, warn: () => {}, info: () => {} },
    });

    bridge.registerListeners();
    eventMap.get('viccs:sorting:completed')({
        playerId: 3,
        characterId: 7,
        primaryHouse: 'ravenclaw',
        hatstall: true,
    });

    await new Promise((r) => setTimeout(r, 10));
    assert.equal(webhookCalls.length, 1);
    assert.equal(webhookCalls[0].destination, 'discord');
    assert.match(webhookCalls[0].message.description, /Corvinal/);
});

test('loadCentralLocations reads data/viccs-locations.json overrides over defaults', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-loc-cfg-'));
    fs.mkdirSync(path.join(tempDir, 'data'));
    fs.writeFileSync(
        path.join(tempDir, 'data', 'viccs-locations.json'),
        JSON.stringify({ spawns: { londonDiagonAlley: { yaw: 120.5 } } }),
        'utf8',
    );
    const loaded = loadCentralLocations({
        spawns: { londonDiagonAlley: { areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 109.96 } },
    }, { cwd: tempDir });
    assert.equal(loaded.spawns.londonDiagonAlley.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(loaded.spawns.londonDiagonAlley.yaw, 120.5);
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test('roleBridge resolves Discord ID from Steam/profile/identities and syncs Supabase user_roles <-> hmp-core groups', async () => {
    const {
        createRoleBridge,
        resolveEffectiveRoleFromGroups,
        normalizeRoleKey,
    } = require('../server/roleBridge');

    assert.equal(normalizeRoleKey('moderator'), 'mod');
    assert.equal(normalizeRoleKey('SUPER_ADMIN'), 'super_admin');
    assert.equal(resolveEffectiveRoleFromGroups([{ key: 'super_admin', grade: 1 }]).label, 'Super Admin');

    const accountGroups = new Map([[77, []]]);
    const linkedIdentities = [];
    const emittedEvents = [];
    const supabaseRows = new Map([['293271963693088768', { discord_id: '293271963693088768', discord_username: 'Coelho', role: 'super_admin' }]]);

    const player = { id: 12, nickname: 'Coelho', discordId: '' };
    const session = {
        player,
        account: { id: 77 },
        principal: { provider: 'client-steam', subject: '76561198000000000', trust: 'asserted' },
    };

    const roleBridge = createRoleBridge({
        core: {
            sessions: { get: (p) => (p === player ? session : null) },
            characters: { active: () => ({ id: 501, name: 'Coelho Bruxo' }) },
            accounts: {
                linkIdentity: async (accId, principal) => {
                    linkedIdentities.push({ accId, principal });
                    return true;
                },
            },
            groups: {
                listAccount: async (accId) => accountGroups.get(accId) || [],
                listCharacter: async () => [],
                effective: async () => accountGroups.get(77) || [],
                setAccount: async (accId, key, grade, metadata) => {
                    const list = (accountGroups.get(accId) || []).filter((g) => g.key !== key);
                    const next = { scope: 'account', key, grade, metadata };
                    list.push(next);
                    accountGroups.set(accId, list);
                    return next;
                },
                removeAccount: async (accId, key) => {
                    const prev = accountGroups.get(accId) || [];
                    const next = prev.filter((g) => g.key !== key);
                    accountGroups.set(accId, next);
                    return next.length !== prev.length;
                },
            },
        },
        mysql: {
            query: async () => [],
            single: async () => ({ discord_id: '293271963693088768' }),
        },
        config: {
            identity: {
                supabaseUrl: 'https://example.supabase.co',
                supabaseServiceKey: 'service-key',
            },
        },
        events: {
            emit: async (name, payload) => {
                emittedEvents.push({ name, payload });
            },
        },
        logger: { info: () => {}, warn: () => {}, debug: () => {} },
        fetchImpl: async (url, init = {}) => {
            const method = init.method || 'GET';
            if (method === 'GET' && url.includes('user_roles?discord_id=eq.293271963693088768')) {
                const row = supabaseRows.get('293271963693088768');
                return { ok: true, status: 200, json: async () => (row ? [row] : []) };
            }
            if (method === 'PATCH' && url.includes('user_roles?discord_id=eq.293271963693088768')) {
                const body = JSON.parse(init.body);
                const existing = supabaseRows.get('293271963693088768');
                if (!existing) return { ok: true, status: 200, json: async () => [] };
                const updated = { ...existing, ...body };
                supabaseRows.set('293271963693088768', updated);
                return { ok: true, status: 200, json: async () => [updated] };
            }
            return { ok: true, status: 200, json: async () => [] };
        },
    });

    const synced = await roleBridge.syncPlayerRole(player, { force: true });
    assert.equal(synced.ok, true);
    assert.equal(synced.changed, true);
    assert.equal(synced.discordId, '293271963693088768');
    assert.equal(synced.roleKey, 'super_admin');
    assert.equal(accountGroups.get(77).some((g) => g.key === 'super_admin' && g.grade === 1), true);
    assert.equal(linkedIdentities.some((l) => l.principal.provider === 'client-discord' && l.principal.subject === '293271963693088768'), true);
    assert.equal(emittedEvents.some((e) => e.name === 'hmp:groups:changed' && e.payload.roleKey === 'super_admin'), true);

    const updated = await roleBridge.setPlayerRole({
        targetPlayer: player,
        targetDisplayName: 'Coelho Bruxo',
        roleKey: 'mod',
        assignedBy: 'PauloViccs',
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.roleKey, 'mod');
    assert.equal(updated.supabaseSynced, true);
    assert.equal(supabaseRows.get('293271963693088768').role, 'mod');
    assert.equal(accountGroups.get(77).some((g) => g.key === 'mod'), true);
    assert.equal(accountGroups.get(77).some((g) => g.key === 'super_admin'), false);
    assert.equal(emittedEvents.some((e) => e.name === 'viccs:roles:changed' && e.payload.roleKey === 'mod'), true);
});



test('1.64.1.0.0.6r createNoclipBridge coordena multiplas fontes, oculta personagem e restaura roupas ao sair', async () => {
    const { createNoclipBridge } = require('../server/noclipBridge');
    const eventHandlers = new Map();
    const clientHandlers = new Map();
    const emittedServer = [];
    const emittedAll = [];
    const playerEmits = [];
    const visibleCalls = [];
    const invulnCalls = [];
    const stealthCalls = [];
    let godActive = false;

    const fakePlayer = {
        id: 42,
        connected: true,
        emit: (ev, raw) => playerEmits.push({ ev, data: JSON.parse(raw) }),
        setVisible: (v) => visibleCalls.push(v),
        setInvulnerable: (v) => invulnCalls.push(v),
        setHealthRecovery: () => {},
        gear: { equipped: () => ({ Outfit: 'Outfit_028_Common', Back: null }) },
        getLook: () => ({ format: 'arcanemp-look', version: 5, gear: ['GA_Outfit_028_M'], presets: { hairColour: '#112233' } }),
    };

    const bridge = createNoclipBridge({
        events: {
            on: (ev, fn) => eventHandlers.set(ev, fn),
            onClient: (ev, fn) => clientHandlers.set(ev, fn),
            emit: (ev, payload) => emittedServer.push({ ev, payload }),
            emitAllClients: (ev, raw) => emittedAll.push({ ev, data: JSON.parse(raw) }),
        },
        safeImport: (name) => {
            if (name === 'viccs-characters') {
                return {
                    wardrobe: {
                        captureStealthAppearance: (p, opts) => stealthCalls.push({ op: 'capture', id: p.id, opts }),
                        restoreStealthAppearance: async (p, opts) => stealthCalls.push({ op: 'restore', id: p.id, opts }),
                    },
                };
            }
            if (name === 'viccs-admin') {
                return { god: { isActive: () => godActive } };
            }
            return null;
        },
        resolvePlayer: (id) => (Number(id) === 42 ? fakePlayer : null),
    });
    bridge.registerListeners();

    const r1 = bridge.enter(fakePlayer, 'viccs-admin', { hideFromPlayers: true, hideLocal: true });
    assert.equal(r1.ok, true);
    assert.equal(r1.hidden, true);
    assert.deepEqual(visibleCalls, [false]);
    assert.deepEqual(invulnCalls, [true]);
    assert.equal(stealthCalls.length, 1);
    assert.equal(stealthCalls[0].op, 'capture');
    assert.equal(emittedAll.some((e) => e.ev === 'viccs:core:noclipPeer' && e.data.playerId === 42 && e.data.hidden === true), true);

    // Segunda fonte (viccs-builder) nao recaptura nem sobrescreve o snapshot original
    const r2 = bridge.enter(fakePlayer, 'viccs-builder', { hideFromPlayers: true, hideLocal: true });
    assert.deepEqual(r2.activeSources.sort(), ['viccs-admin', 'viccs-builder']);
    assert.equal(stealthCalls.length, 1);

    // Sair apenas do viccs-builder mantem personagem escondido por causa do viccs-admin
    const x1 = bridge.exit(fakePlayer, 'viccs-builder');
    assert.equal(x1.hidden, true);
    assert.deepEqual(visibleCalls, [false]);
    assert.equal(stealthCalls.length, 1);

    // Sair da ultima fonte restaura setVisible(null), notifica cliente e restaura roupas
    const x2 = bridge.exit(fakePlayer, 'viccs-admin');
    assert.equal(x2.hidden, false);
    assert.deepEqual(visibleCalls, [false, null]);
    assert.equal(stealthCalls.length, 2);
    assert.equal(stealthCalls[1].op, 'restore');
    assert.equal(playerEmits.some((e) => e.ev === 'viccs:core:noclipVisibility' && e.data.hidden === false), true);
    assert.equal(emittedAll.some((e) => e.ev === 'viccs:core:noclipPeer' && e.data.playerId === 42 && e.data.hidden === false), true);

    // Confirmacao de pouso seguro desativa invulnerabilidade quando God Mode esta desligado
    clientHandlers.get('viccs:core:noclipLanded')(fakePlayer);
    assert.deepEqual(invulnCalls, [true, false]);

    // Se God Mode estiver ativo, sair de noclip preserva invulnerabilidade
    godActive = true;
    bridge.enter(fakePlayer, 'viccs-zones', { hideFromPlayers: true, hideLocal: true });
    bridge.exit(fakePlayer, 'viccs-zones', { immediate: true });
    assert.deepEqual(invulnCalls, [true, false, true]);
});
