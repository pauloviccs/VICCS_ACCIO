// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Server Bridge do Mapa Cartográfico 2D & Blips
// Arquivo: server/worldmap-bridge.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const Proj = require('../ui/worldmap/projection');
const defaultWorldMapsConfig = require('../config/worldmaps.default.json');
const {
    buildWorldMapConfigPayload,
    buildWorldMapStaticCatalog,
} = require('./service');

const RESOURCE_NAME = 'viccs-ui';

function createWorldMapBridge({
    config,
    worldMapsConfig = null,
    getOptApi,
    isPlayerStaff,
    logger,
    EventsRef,
    PlayerManagerRef,
} = {}) {
    const playerWaypoints = new Map();
    let cachedCustomBlips = null;
    let cachedHousingBlips = null;
    let cachedStaticLocations = null;

    function resolveDataFile(fileName) {
        return path.resolve(__dirname, '../../../data', fileName);
    }

    function readJsonSafe(filePath, fallback = {}) {
        try {
            if (!fs.existsSync(filePath)) return fallback;
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        } catch (_) {
            return fallback;
        }
    }

    const activeWorldMaps = (worldMapsConfig && typeof worldMapsConfig === 'object')
        ? worldMapsConfig
        : readJsonSafe(resolveDataFile('viccs-worldmaps.json'), defaultWorldMapsConfig);
    Proj.configure(activeWorldMaps);

    function loadStaticLocations() {
        if (cachedStaticLocations) return cachedStaticLocations;
        const locationsRaw = readJsonSafe(resolveDataFile('viccs-locations.json'), {});
        const zonesRaw = readJsonSafe(resolveDataFile('viccs-zones.json'), {});
        cachedStaticLocations = buildWorldMapStaticCatalog(locationsRaw, zonesRaw, {}, activeWorldMaps);
        return cachedStaticLocations;
    }

    const ICON_CATEGORY_FALLBACK = {
        quest: 'quest',
        star: 'quest',
        shop: 'shop',
        bank: 'bank',
        gringotts: 'bank',
        mail: 'mail',
        post: 'mail',
        owl: 'mail',
        correio: 'mail',
        travel: 'travel',
        broom: 'travel',
        danger: 'danger',
        skull: 'danger',
        house: 'house',
        wand: 'magic',
        scroll: 'magic',
        potion: 'potion',
        lifeskill: 'lifeskill',
        herbology: 'lifeskill',
        forage: 'lifeskill',
        gathering: 'lifeskill',
        station: 'lifeskill',
        crafting: 'lifeskill',
        node: 'nodes',
        nodes: 'nodes',
        landmark: 'landmark',
        flag: 'landmark',
    };

    const NODE_SKILL_ICONS = Object.freeze({
        woodcutting: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_WoodResource.png',
        mining: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Moonstone.png',
        herbology: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Dittany.png',
    });
    const NODE_FALLBACK_ICON = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Category_Forage.png';
    const NODE_SKILL_LABELS = Object.freeze({
        woodcutting: 'Corte de Madeira',
        mining: 'Mineração',
        herbology: 'Herbologia',
    });
    const NODE_SKILL_COLORS = Object.freeze({
        woodcutting: '#d97706',
        mining: '#94a3b8',
        herbology: '#4ade80',
    });

    function resolveNodeSkillId(node) {
        const raw = String(node?.skillId || node?.skill || '').trim().toLowerCase();
        if (NODE_SKILL_LABELS[raw]) return raw;
        return raw || '';
    }

    function resolveNodeIcon(skillId) {
        return NODE_SKILL_ICONS[skillId] || NODE_FALLBACK_ICON;
    }

    function normalizeBlipRecord(entry) {
        if (!entry || typeof entry !== 'object') return null;
        const px = Number(entry.position?.x ?? entry.x);
        const py = Number(entry.position?.y ?? entry.y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
        const pz = Number(entry.position?.z ?? entry.z);
        const areaId = String(entry.areaId || 'Overland').trim() || 'Overland';
        const mapId = Proj.resolveMapId(areaId, {
            x: px,
            y: py,
            z: Number.isFinite(pz) ? pz : 0,
        }, { detail: true });
        const rawIcon = String(entry.icon || 'landmark').trim() || 'landmark';
        const iconLower = rawIcon.toLowerCase();
        const icon = rawIcon.includes('://') ? rawIcon : iconLower;
        const rawCat = String(entry.category || '').trim().toLowerCase();
        const category = (rawCat && rawCat !== 'custom') ? rawCat : (ICON_CATEGORY_FALLBACK[iconLower] || 'landmark');
        const rawFee = entry.feeGalleons;
        const feeGalleons = (rawFee !== undefined && rawFee !== null && Number.isFinite(Number(rawFee)))
            ? Math.max(0, Math.round(Number(rawFee)))
            : null;
        return {
            id: String(entry.id || ''),
            category,
            kind: entry.kind ? String(entry.kind).trim().toLowerCase() : null,
            icon,
            color: String(entry.color || '#f5c451'),
            label: String(entry.label || entry.id || 'Marcador'),
            description: String(entry.description || ''),
            region: entry.region ? String(entry.region).trim() : '',
            feeGalleons,
            tierLabel: entry.tierLabel ? String(entry.tierLabel).trim() : '',
            areaId,
            mapId,
            position: {
                x: Math.round(px * 100) / 100,
                y: Math.round(py * 100) / 100,
                z: Number.isFinite(pz) ? Math.round(pz * 100) / 100 : 0,
            },
            radiusCm: Math.max(0, Number(entry.radiusCm) || 0),
            nodeId: entry.nodeId ? String(entry.nodeId) : null,
            skillId: entry.skillId ? String(entry.skillId).trim().toLowerCase() : '',
            skillLabel: entry.skillLabel ? String(entry.skillLabel).trim() : '',
            procedural: entry.procedural === true,
            requiresDiscovery: entry.requiresDiscovery === true,
            alwaysVisible: entry.alwaysVisible === true,
            audience: String(entry.audience || 'all').trim().toLowerCase() || 'all',
            enabled: entry.enabled !== false,
            priority: 65,
        };
    }

    function formatStationTierLabel(st) {
        if (!st || typeof st !== 'object') return '';
        if (st.tierLabel) return String(st.tierLabel);
        const minT = Number(st.minTier ?? st.tierMin);
        const maxT = Number(st.maxTier ?? st.tierMax);
        if (Number.isFinite(minT) && Number.isFinite(maxT) && minT > 0 && maxT > 0) {
            return minT === maxT ? `T${minT}` : `T${minT}–T${maxT}`;
        }
        const single = Number(st.tier);
        if (Number.isFinite(single) && single > 0) return `T${single}`;
        return '';
    }

    function getAdminCustomBlips() {
        if (Array.isArray(cachedCustomBlips)) return cachedCustomBlips;
        try {
            const adminApi = getOptApi?.('viccs-admin');
            if (typeof adminApi?.blips?.list === 'function') {
                const fromAdmin = adminApi.blips.list();
                if (Array.isArray(fromAdmin)) {
                    cachedCustomBlips = fromAdmin.map(normalizeBlipRecord).filter(Boolean);
                    return cachedCustomBlips;
                }
            }
        } catch (_) { }
        const fileRows = readJsonSafe(resolveDataFile('viccs-admin-blips.json'), []);
        const list = Array.isArray(fileRows?.blips) ? fileRows.blips : (Array.isArray(fileRows) ? fileRows : []);
        cachedCustomBlips = list.map(normalizeBlipRecord).filter(Boolean);
        return cachedCustomBlips;
    }

    async function collectLifeSkillCustomBlips(player = null) {
        const out = [];
        const proceduralNodeIds = [];
        const buildNodeBlip = (n, { procedural = false } = {}) => {
            if (!n || !n.id || !n.position) return null;
            const skillId = resolveNodeSkillId(n);
            const skillLabel = NODE_SKILL_LABELS[skillId] || 'Ofício';
            const tierLabel = formatStationTierLabel(n);
            const isProc = procedural || n.metadata?.procedural === true;
            const descParts = [`Nó de ${skillLabel}${isProc ? ' (Silvestre)' : ''}`];
            if (tierLabel) descParts.push(tierLabel);
            return normalizeBlipRecord({
                id: `ls_node_${n.id}`,
                nodeId: n.id,
                label: n.label || n.id,
                description: descParts.join(' · '),
                category: 'nodes',
                kind: 'node',
                skillId,
                skillLabel,
                procedural: isProc,
                tierLabel,
                color: NODE_SKILL_COLORS[skillId] || '#a3e635',
                alwaysVisible: false,
                requiresDiscovery: true,
                areaId: n.mapId || 'Overland',
                position: n.position,
                icon: resolveNodeIcon(skillId),
                priority: 52,
            });
        };
        try {
            const lsApi = getOptApi?.('viccs-lifeskills');
            const stationsList = typeof lsApi?.stations?.list === 'function' ? lsApi.stations.list() : [];
            if (Array.isArray(stationsList)) {
                for (const st of stationsList) {
                    if (!st || !st.id || !st.position) continue;
                    const rawFee = Number(st.feeGalleons ?? st.fee ?? 0);
                    out.push(normalizeBlipRecord({
                        id: `ls_station_${st.id}`,
                        label: st.label || st.id,
                        category: 'lifeskill',
                        kind: 'station',
                        alwaysVisible: true,
                        requiresDiscovery: false,
                        areaId: st.mapId || 'Overland',
                        position: st.position,
                        icon: st.icon,
                        region: st.hub || st.region || st.location || st.area || '',
                        feeGalleons: Number.isFinite(rawFee) ? Math.max(0, Math.round(rawFee)) : 0,
                        tierLabel: formatStationTierLabel(st),
                    }));
                }
            }
            const nodesList = typeof lsApi?.stations?.listNodes === 'function' ? lsApi.stations.listNodes() : [];
            if (Array.isArray(nodesList)) {
                for (const n of nodesList) {
                    const blip = buildNodeBlip(n, { procedural: false });
                    if (blip) out.push(blip);
                }
            }
            if (player && typeof lsApi?.stations?.listProceduralNodes === 'function') {
                const procList = await lsApi.stations.listProceduralNodes(player);
                if (Array.isArray(procList)) {
                    for (const pn of procList) {
                        const blip = buildNodeBlip(pn, { procedural: true });
                        if (blip) {
                            out.push(blip);
                            const pid = String(pn.id || '').trim();
                            if (pid) proceduralNodeIds.push(pid);
                        }
                    }
                }
            }
        } catch (_) { }
        return { blips: out.filter(Boolean), proceduralNodeIds };
    }

    function getHousingCustomBlips() {
        if (Array.isArray(cachedHousingBlips)) return cachedHousingBlips;
        try {
            const housingApi = getOptApi?.('viccs-housing');
            const fn = housingApi?.mapBlips?.get?.()?.getBlips
                || housingApi?.housing?.mapBlips?.getBlips
                || housingApi?.mapBlips?.getBlips;
            if (typeof fn === 'function') {
                const list = fn();
                if (Array.isArray(list)) {
                    cachedHousingBlips = list.map(normalizeBlipRecord).filter(Boolean);
                    return cachedHousingBlips;
                }
            }
        } catch (_) { }
        return [];
    }

    async function getAllCustomBlips(player = null) {
        const adminBlips = getAdminCustomBlips();
        const housingBlips = getHousingCustomBlips();
        const { blips: lsBlips, proceduralNodeIds } = await collectLifeSkillCustomBlips(player);
        const out = [];
        const seen = new Set();
        for (const item of [...adminBlips, ...housingBlips, ...lsBlips]) {
            if (!item) continue;
            if (item.id) {
                if (seen.has(item.id)) continue;
                seen.add(item.id);
            }
            out.push(item);
        }
        return { blips: out, proceduralNodeIds };
    }

    async function getPlayerVisibilityContext(player) {
        const staff = isPlayerStaff ? Boolean(await isPlayerStaff(player).catch(() => false)) : false;
        let house = '';
        const groups = new Set();
        try {
            const housesApi = getOptApi?.('hmp-houses');
            const mem = housesApi?.members?.get ? await housesApi.members.get(player) : null;
            if (mem?.house) house = String(mem.house).trim().toLowerCase();
        } catch (_) { }
        try {
            const coreApi = getOptApi?.('hmp-core');
            if (!house) {
                const activeChar = coreApi?.characters?.active?.(player);
                if (activeChar?.house) house = String(activeChar.house).trim().toLowerCase();
            }
            const eff = coreApi?.groups?.effective ? await coreApi.groups.effective(player) : [];
            if (Array.isArray(eff)) {
                for (const g of eff) {
                    const key = String(typeof g === 'string' ? g : (g?.key || g?.name || g?.id || '')).trim().toLowerCase();
                    if (key) groups.add(key);
                }
            }
        } catch (_) { }
        return { staff, house, groups };
    }

    function normalizeDiscoveredNodeIds(raw) {
        const out = new Set();
        if (!raw) return out;
        if (raw instanceof Set || Array.isArray(raw)) {
            for (const entry of raw) {
                const key = String(entry || '').trim();
                if (key) out.add(key);
            }
        }
        return out;
    }

    async function resolveDiscoveredNodeIds(player, options = {}) {
        if (options && (Array.isArray(options.discoveredNodeIds) || options.discoveredNodeIds instanceof Set)) {
            return normalizeDiscoveredNodeIds(options.discoveredNodeIds);
        }
        if (options && (Array.isArray(options.discoveredNodes) || options.discoveredNodes instanceof Set)) {
            return normalizeDiscoveredNodeIds(options.discoveredNodes);
        }
        try {
            const lsApi = getOptApi?.('viccs-lifeskills');
            const discoveredFn = lsApi?.skills?.getDiscoveredNodeIds || lsApi?.getDiscoveredNodeIds;
            if (typeof discoveredFn === 'function') {
                const res = await discoveredFn(player);
                return normalizeDiscoveredNodeIds(res);
            }
            if (typeof lsApi?.map?.listDiscoveredNodeIds === 'function') {
                const res = await lsApi.map.listDiscoveredNodeIds(player);
                return normalizeDiscoveredNodeIds(res);
            }
        } catch (_) { }
        return new Set();
    }

    function filterCustomBlipsForContext(blips, ctx, discoveredNodeIds = new Set()) {
        const out = [];
        for (const b of blips || []) {
            if (!b || b.enabled === false) continue;
            // Nós de ofícios não descobertos nunca vazam no radar global
            if ((b.category === 'nodes' || b.category === 'lifeskill' || b.requiresDiscovery) && (b.nodeId || b.requiresDiscovery) && !b.alwaysVisible) {
                const key = String(b.nodeId || b.id || '').trim();
                if (!key || !discoveredNodeIds.has(key)) continue;
            }
            const aud = String(b.audience || 'all').toLowerCase();
            if (ctx.staff || aud === 'all' || !aud) {
                out.push(b);
                continue;
            }
            if (aud === 'staff') continue;
            if (aud.startsWith('house:') && ctx.house && aud.slice(6) === ctx.house) {
                out.push(b);
                continue;
            }
            if (aud.startsWith('group:') && ctx.groups.has(aud.slice(6))) {
                out.push(b);
            }
        }
        return out;
    }

    function collectVisiblePlayersFor(viewer, wmConfig, isStaff) {
        const mode = wmConfig.showPlayers;
        if (mode === 'none') return [];
        if (mode === 'staff' && !isStaff) return [];
        if (!PlayerManagerRef || typeof PlayerManagerRef.getAll !== 'function') return [];

        const coreApi = getOptApi?.('hmp-core');
        const vLoc = typeof viewer.location === 'function' ? viewer.location() : null;
        const vPos = viewer.position || vLoc?.position || null;
        const vArea = String(vLoc?.areaId || '').trim().toLowerCase();
        const maxDistSq = Math.pow(wmConfig.nearbyPlayersRadiusCm || 9000, 2);
        const out = [];

        for (const peer of PlayerManagerRef.getAll() || []) {
            if (!peer || peer.connected === false || Number(peer.id) === Number(viewer.id)) continue;
            const pLoc = typeof peer.location === 'function' ? peer.location() : null;
            const pPos = peer.position || pLoc?.position || null;
            if (!pPos || !Number.isFinite(Number(pPos.x)) || !Number.isFinite(Number(pPos.y))) continue;
            const pArea = String(pLoc?.areaId || 'Overland').trim();

            if (!(isStaff && wmConfig.showAllPlayersToStaff)) {
                if (vArea && pArea.toLowerCase() !== vArea) continue;
                if (mode === 'nearby' && vPos) {
                    const dx = Number(pPos.x) - Number(vPos.x);
                    const dy = Number(pPos.y) - Number(vPos.y);
                    if ((dx * dx + dy * dy) > maxDistSq) continue;
                }
            }

            const char = coreApi?.characters?.active?.(peer);
            out.push({
                id: `player:${peer.id}`,
                category: 'player',
                icon: 'player',
                color: '#38bdf8',
                label: char?.name || peer.nickname || `Bruxo #${peer.id}`,
                description: char?.house ? `Casa: ${char.house}` : 'Jogador conectado',
                areaId: pArea || 'Overland',
                position: {
                    x: Math.round(Number(pPos.x) * 100) / 100,
                    y: Math.round(Number(pPos.y) * 100) / 100,
                    z: Math.round((Number(pPos.z) || 0) * 100) / 100,
                },
                priority: 25,
            });
        }
        return out;
    }

    function collectVisibleNpcsFor(viewer, wmConfig) {
        if (wmConfig?.showNpcs === false) return [];
        const builderApi = getOptApi?.('viccs-builder');
        if (typeof builderApi?.listNpcs !== 'function') return [];
        let rows = [];
        try {
            rows = builderApi.listNpcs() || [];
        } catch (_) {
            rows = [];
        }
        if (!Array.isArray(rows) || rows.length === 0) return [];

        const vLoc = typeof viewer?.location === 'function' ? viewer.location() : null;
        const viewerVW = Number(viewer?.virtualWorld ?? vLoc?.virtualWorld ?? 0) || 0;
        const out = [];

        for (const npc of rows) {
            if (!npc || npc.enabled === false || !npc.name || !npc.position) continue;
            const px = Number(npc.position.x);
            const py = Number(npc.position.y);
            if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
            const pz = Number(npc.position.z);
            const npcVW = Number(npc.virtualWorld || 0) || 0;
            if (npcVW !== viewerVW) continue;

            const areaId = String(npc.areaId || npc.map || 'Overland').trim() || 'Overland';
            const pos = {
                x: Math.round(px * 100) / 100,
                y: Math.round(py * 100) / 100,
                z: Number.isFinite(pz) ? Math.round(pz * 100) / 100 : 0,
            };
            const mapId = Proj.resolveMapId(areaId, pos, { detail: true });
            const hasShop = Boolean(npc.links?.shopId);
            const hasDialogue = Boolean(npc.links?.dialogueId);
            const isBeast = npc.engine === 'beast';
            const roleLabel = hasShop
                ? 'Comerciante'
                : (hasDialogue ? 'Diálogo & Missão' : (isBeast ? 'Criatura' : 'Personagem'));
            const icon = hasShop ? 'shop' : (hasDialogue ? 'quest' : 'npc');
            const color = hasShop ? '#D89B35' : (hasDialogue ? '#F5D276' : (isBeast ? '#A3E635' : '#6D1B2A'));
            const borderColor = hasShop ? '#F5D276' : (hasDialogue ? '#0A0808' : (isBeast ? '#0A0808' : '#D89B35'));

            out.push({
                id: `npc:${npc.npcId}`,
                npcId: String(npc.npcId),
                category: 'npc',
                icon,
                npcRole: roleLabel,
                shopId: npc.links?.shopId || null,
                dialogueId: npc.links?.dialogueId || null,
                color,
                borderColor,
                label: String(npc.name),
                description: npc.title ? `${npc.title} · ${roleLabel}` : roleLabel,
                areaId,
                mapId,
                virtualWorld: npcVW,
                position: pos,
                priority: hasDialogue ? 58 : (hasShop ? 54 : 46),
            });
        }
        return out;
    }

    const ZONE_DANGER_COLORS = Object.freeze({
        safe: '#D89B35',
        caution: '#C98A2B',
        dangerous: '#8E2428',
        lethal: '#6B1F4E',
    });

    function normalizeZoneKind(rawType) {
        const clean = String(rawType || 'poly').trim().toLowerCase();
        if (clean === 'box' || clean === 'rect' || clean === 'rectangle') return 'box';
        if (clean === 'sphere' || clean === 'circle' || clean === 'cylinder' || clean === 'radius') return 'circle';
        return 'polygon';
    }

    function computeCentroidFromPoints(points) {
        if (!Array.isArray(points) || points.length === 0) return { x: 0, y: 0, z: 0 };
        let sx = 0;
        let sy = 0;
        let count = 0;
        for (const p of points) {
            const px = Number(p?.x);
            const py = Number(p?.y);
            if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
            sx += px;
            sy += py;
            count += 1;
        }
        if (!count) return { x: 0, y: 0, z: 0 };
        return {
            x: Math.round((sx / count) * 100) / 100,
            y: Math.round((sy / count) * 100) / 100,
            z: 0,
        };
    }

    function sanitizeZoneRecord(raw) {
        if (!raw || typeof raw !== 'object') return null;
        if (raw.enabled === false) return null;
        const id = String(raw.zoneId || raw.id || '').trim();
        if (!id) return null;
        const shape = normalizeZoneKind(raw.shape || raw.kind || raw.type);
        const category = String(raw.category || raw.banner?.dangerLevel || raw.dangerLevel || 'safe').trim().toLowerCase() || 'safe';
        const color = String(raw.color || raw.borderColor || ZONE_DANGER_COLORS[category] || '#8E2428').trim();
        const areaId = String(raw.areaId || 'Overland').trim() || 'Overland';
        const virtualWorld = Number.isSafeInteger(Number(raw.virtualWorld)) ? Number(raw.virtualWorld) : 0;
        const name = String(raw.name || raw.label || raw.banner?.title || id).trim();
        const subtitle = String(raw.banner?.subtitle || raw.subtitle || raw.description || '').trim();

        const record = {
            id,
            name,
            subtitle,
            category,
            kind: shape,
            shape,
            color,
            areaId,
            virtualWorld,
        };

        if (shape === 'polygon') {
            const pts = Array.isArray(raw.points)
                ? raw.points
                    .map((p) => {
                        const px = Number(p?.x);
                        const py = Number(p?.y);
                        if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
                        return {
                            x: Math.round(px * 100) / 100,
                            y: Math.round(py * 100) / 100,
                        };
                    })
                    .filter(Boolean)
                : [];
            if (pts.length < 3) return null;
            record.points = pts;
            const c = (raw._centroid && Number.isFinite(Number(raw._centroid.x)) && Number.isFinite(Number(raw._centroid.y)))
                ? {
                    x: Math.round(Number(raw._centroid.x) * 100) / 100,
                    y: Math.round(Number(raw._centroid.y) * 100) / 100,
                    z: Number.isFinite(Number(raw._centroid.z)) ? Math.round(Number(raw._centroid.z) * 100) / 100 : 0,
                }
                : computeCentroidFromPoints(pts);
            record.center = c;
        } else if (shape === 'circle') {
            const cx = Number(raw.center?.x ?? raw.x);
            const cy = Number(raw.center?.y ?? raw.y);
            const cz = Number(raw.center?.z ?? raw.z);
            const rad = Number(raw.radius ?? raw.radiusCm);
            if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rad) || rad <= 0) return null;
            record.center = {
                x: Math.round(cx * 100) / 100,
                y: Math.round(cy * 100) / 100,
                z: Number.isFinite(cz) ? Math.round(cz * 100) / 100 : 0,
            };
            record.radius = Math.round(rad * 100) / 100;
        } else {
            const cx = Number(raw.center?.x ?? raw.x);
            const cy = Number(raw.center?.y ?? raw.y);
            const cz = Number(raw.center?.z ?? raw.z);
            const length = Number(raw.length);
            const width = Number(raw.width);
            if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(length) || !Number.isFinite(width) || length <= 0 || width <= 0) {
                return null;
            }
            record.center = {
                x: Math.round(cx * 100) / 100,
                y: Math.round(cy * 100) / 100,
                z: Number.isFinite(cz) ? Math.round(cz * 100) / 100 : 0,
            };
            record.length = Math.round(length * 100) / 100;
            record.width = Math.round(width * 100) / 100;
            record.heading = Number.isFinite(Number(raw.heading)) ? Math.round(Number(raw.heading) * 100) / 100 : 0;
        }

        record.mapId = Proj.resolveMapId(areaId, record.center, { detail: true });
        return record;
    }

    function collectVisibleZones(viewer = null) {
        let rawList = [];
        try {
            const zonesApi = getOptApi?.('viccs-zones');
            const listFn = typeof zonesApi?.listZones === 'function'
                ? () => zonesApi.listZones()
                : (typeof zonesApi?.zones?.listZones === 'function' ? () => zonesApi.zones.listZones() : null);
            if (listFn) {
                const res = listFn();
                if (Array.isArray(res)) rawList = res;
            }
        } catch (_) {
            rawList = [];
        }
        if (!rawList.length) return [];

        const vLoc = typeof viewer?.location === 'function' ? viewer.location() : null;
        const viewerVW = viewer ? (Number(viewer?.virtualWorld ?? vLoc?.virtualWorld ?? 0) || 0) : null;
        const out = [];
        for (const entry of rawList) {
            const clean = sanitizeZoneRecord(entry);
            if (!clean) continue;
            if (viewerVW !== null && clean.virtualWorld !== viewerVW) continue;
            out.push(clean);
        }
        return out;
    }

    async function syncPlayer(player, options = {}) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return;
        const wmCfg = buildWorldMapConfigPayload(config, activeWorldMaps);
        const ctx = await getPlayerVisibilityContext(player);
        const discoveredNodeIds = await resolveDiscoveredNodeIds(player, options);
        const { blips: allCustomBlips, proceduralNodeIds } = await getAllCustomBlips(player);
        for (const pid of proceduralNodeIds) {
            if (pid) discoveredNodeIds.add(pid);
        }
        const customBlips = filterCustomBlipsForContext(allCustomBlips, ctx, discoveredNodeIds);
        const staticLocations = wmCfg.showLocations ? loadStaticLocations() : [];
        const waypoint = playerWaypoints.get(player.id) || null;
        const players = collectVisiblePlayersFor(player, wmCfg, ctx.staff);
        const npcs = collectVisibleNpcsFor(player, wmCfg);
        const zones = collectVisibleZones(player);

        player.emit('viccs:ui:worldmap:data', JSON.stringify({
            config: wmCfg,
            worldMaps: Proj.getConfigSnapshot(),
            isStaff: ctx.staff,
            locations: staticLocations,
            custom: customBlips,
            npcs,
            players,
            zones,
            waypoint,
            discoveredNodeIds: Array.from(discoveredNodeIds),
        }));
    }

    async function broadcastZonesUpdate() {
        if (!PlayerManagerRef || typeof PlayerManagerRef.getAll !== 'function') return;
        for (const p of PlayerManagerRef.getAll() || []) {
            if (!p || p.connected === false || typeof p.emit !== 'function') continue;
            const zones = collectVisibleZones(p);
            try { p.emit('viccs:ui:worldmap:zones', JSON.stringify({ zones })); } catch (_) { }
        }
    }

    async function broadcastNpcsUpdate() {
        if (!PlayerManagerRef || typeof PlayerManagerRef.getAll !== 'function') return;
        const wmCfg = buildWorldMapConfigPayload(config, activeWorldMaps);
        for (const p of PlayerManagerRef.getAll() || []) {
            if (!p || p.connected === false || typeof p.emit !== 'function') continue;
            const npcs = collectVisibleNpcsFor(p, wmCfg);
            try { p.emit('viccs:ui:worldmap:npcs', JSON.stringify({ npcs })); } catch (_) { }
        }
    }

    async function broadcastCustomBlipsUpdate(nextBlips = null) {
        if (Array.isArray(nextBlips)) {
            cachedCustomBlips = nextBlips.map(normalizeBlipRecord).filter(Boolean);
        } else {
            cachedCustomBlips = null;
        }
        if (!PlayerManagerRef || typeof PlayerManagerRef.getAll !== 'function') return;
        for (const p of PlayerManagerRef.getAll() || []) {
            if (!p || p.connected === false) continue;
            void syncPlayer(p).catch(() => {});
        }
    }

    function syncWaypointBlipMarker(player, waypoint) {
        const blipsApi = getOptApi?.('hmp-blips');
        if (!blipsApi?.markers) return;
        const markerId = `player_waypoint_${player.id}`;
        if (!waypoint?.position) {
            try { blipsApi.markers.remove?.(markerId, RESOURCE_NAME); } catch (_) {}
            return;
        }
        try {
            void blipsApi.markers.upsert?.({
                resource: RESOURCE_NAME,
                id: markerId,
                kind: 'marker',
                position: waypoint.position,
                areaId: waypoint.areaId || 'Overland',
                virtualWorld: 0,
                label: waypoint.label || 'Marcador Pessoal',
                icon: 'UI_T_MiniMap_Waypoint',
                showOnHud: true,
                showDistance: true,
                ttl: 0,
                audience: [player],
            })?.catch?.(() => {});
        } catch (_) {}
    }

    function bindEvents() {
        if (!EventsRef) return;
        EventsRef.onClient('viccs:ui:worldmap:request', (player) => {
            if (!player || player.connected === false) return;
            void syncPlayer(player).catch((err) => {
                logger?.warn?.(`Erro ao sincronizar mapa 2D: ${err instanceof Error ? err.message : String(err)}`);
            });
        });

        EventsRef.onClient('viccs:ui:worldmap:players:request', (player) => {
            if (!player || player.connected === false) return;
            void getPlayerVisibilityContext(player).then((ctx) => {
                const wmCfg = buildWorldMapConfigPayload(config, activeWorldMaps);
                const players = collectVisiblePlayersFor(player, wmCfg, ctx.staff);
                player.emit('viccs:ui:worldmap:players', JSON.stringify({ players, isStaff: ctx.staff }));
            }).catch(() => {});
        });

        EventsRef.onClient('viccs:ui:worldmap:npcs:request', (player) => {
            if (!player || player.connected === false) return;
            const wmCfg = buildWorldMapConfigPayload(config, activeWorldMaps);
            const npcs = collectVisibleNpcsFor(player, wmCfg);
            try { player.emit('viccs:ui:worldmap:npcs', JSON.stringify({ npcs })); } catch (_) { }
        });

        EventsRef.onClient('viccs:ui:worldmap:waypoint:set', (player, raw) => {
            if (!player || player.connected === false) return;
            let body = {};
            try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
            const px = Number(body.position?.x ?? body.x);
            const py = Number(body.position?.y ?? body.y);
            if (!Number.isFinite(px) || !Number.isFinite(py)) return;
            const wp = {
                mapId: String(body.mapId || 'overland'),
                areaId: String(body.areaId || 'Overland'),
                label: String(body.label || 'Marcador Pessoal').slice(0, 64),
                position: {
                    x: Math.round(px * 100) / 100,
                    y: Math.round(py * 100) / 100,
                    z: Number.isFinite(Number(body.position?.z)) ? Math.round(Number(body.position.z) * 100) / 100 : 0,
                },
            };
            playerWaypoints.set(player.id, wp);
            syncWaypointBlipMarker(player, wp);
            player.emit('viccs:ui:worldmap:waypoint', JSON.stringify(wp));
        });

        EventsRef.onClient('viccs:ui:worldmap:waypoint:clear', (player) => {
            if (!player || player.connected === false) return;
            playerWaypoints.delete(player.id);
            syncWaypointBlipMarker(player, null);
            player.emit('viccs:ui:worldmap:waypoint', 'null');
        });

        EventsRef.onClient('viccs:ui:worldmap:staffTeleport', (player, raw) => {
            if (!player || player.connected === false) return;
            let body = {};
            try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
            void (async () => {
                const staff = isPlayerStaff ? await isPlayerStaff(player) : false;
                if (!staff) return;
                const pos = body.position;
                if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) return;
                const targetArea = String(body.areaId || '').trim();
                const curLoc = typeof player.location === 'function' ? player.location() : null;
                const curArea = String(curLoc?.areaId || '').trim();
                const targetZ = Number.isFinite(Number(pos.z)) && Number(pos.z) !== 0
                    ? Number(pos.z)
                    : (curArea.toLowerCase() === 'overland' && Number(curLoc?.position?.z) ? Number(curLoc.position.z) : 500);

                if (targetArea && curArea && targetArea.toLowerCase() !== curArea.toLowerCase() && typeof player.travelToMap === 'function') {
                    const mapPath = Proj.resolveMapPathForArea(targetArea, pos);
                    player.travelToMap(mapPath, { position: { x: Number(pos.x), y: Number(pos.y), z: targetZ } });
                    return;
                }
                if (typeof player.teleport === 'function') {
                    player.teleport(Number(pos.x), Number(pos.y), targetZ, {
                        snapToGround: true,
                        groundSnapDistance: 25000,
                    });
                }
            })().catch(() => {});
        });

        EventsRef.on('viccs:map:customBlipsUpdated', (payload) => {
            const blips = Array.isArray(payload?.blips) ? payload.blips : (Array.isArray(payload) ? payload : null);
            void broadcastCustomBlipsUpdate(blips);
        });

        EventsRef.on('viccs:map:housingBlipsUpdated', (payload) => {
            const blips = Array.isArray(payload?.blips) ? payload.blips : (Array.isArray(payload) ? payload : null);
            cachedHousingBlips = Array.isArray(blips) ? blips.map(normalizeBlipRecord).filter(Boolean) : null;
            if (!PlayerManagerRef || typeof PlayerManagerRef.getAll !== 'function') return;
            for (const p of PlayerManagerRef.getAll() || []) {
                if (!p || p.connected === false) continue;
                void syncPlayer(p).catch(() => {});
            }
        });

        EventsRef.on('viccs:map:npcsUpdated', () => {
            void broadcastNpcsUpdate();
        });

        EventsRef.on('viccs:zones:zoneSaved', () => {
            void broadcastZonesUpdate();
        });

        EventsRef.on('viccs:zones:zoneDeleted', () => {
            void broadcastZonesUpdate();
        });

        EventsRef.on('playerDisconnect', (player) => {
            if (!player) return;
            playerWaypoints.delete(player.id);
            syncWaypointBlipMarker(player, null);
        });
    }

    return {
        bindEvents,
        syncPlayer,
        broadcastCustomBlipsUpdate,
        broadcastNpcsUpdate,
        broadcastZonesUpdate,
        collectVisibleNpcsFor,
        collectVisibleZones,
        loadStaticLocations,
    };
}

module.exports = {
    createWorldMapBridge,
};

