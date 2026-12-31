// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Studio Visual Catalog Artwork Resolver
// Arquivo: ui/studio/catalog-art.js
// Descrição: Associa props e NPCs às texturas originais do
//            Hogwarts Legacy (viccs-ui) com fallback por categoria.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const HL_UI = 'fw://resources/viccs-ui/ui/assets';
    const BUILDER_ASSETS = 'fw://resources/viccs-builder/ui/assets';
    const HL_PROPS_UI = `${BUILDER_ASSETS}/hl-props`;
    const PROP_ICON_MAP_URL = `${BUILDER_ASSETS}/prop-icon-map.json`;
    const CAT_UI = `${BUILDER_ASSETS}/categories`;

    let propIconMap = Object.create(null);
    let propIconMapPromise = null;
    let propIconMapLoaded = false;

    function normalizeLookupKey(raw) {
        return String(raw || '').trim().toLowerCase();
    }

    function setPropIconMap(rawMap) {
        const next = Object.create(null);
        if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
            for (const [k, v] of Object.entries(rawMap)) {
                const key = normalizeLookupKey(k);
                const val = String(v || '').trim();
                if (key && val && /^[A-Za-z0-9_.\-]+\.png$/i.test(val)) {
                    next[key] = val;
                }
            }
        }
        propIconMap = next;
        propIconMapLoaded = true;
        return propIconMap;
    }

    function getPropIconMap() {
        return { ...propIconMap };
    }

    function loadPropIconMap(urlOverride) {
        if (propIconMapLoaded && !urlOverride) {
            return Promise.resolve(propIconMap);
        }
        if (propIconMapPromise && !urlOverride) {
            return propIconMapPromise;
        }
        if (typeof global.fetch !== 'function') {
            return Promise.resolve(propIconMap);
        }
        const urls = urlOverride
            ? [String(urlOverride)]
            : ['../assets/prop-icon-map.json', PROP_ICON_MAP_URL];

        const tryFetch = (idx) => {
            if (idx >= urls.length) {
                return Promise.resolve(propIconMap);
            }
            return global.fetch(urls[idx])
                .then((res) => {
                    if (!res || !res.ok) throw new Error(`HTTP ${res?.status || 0}`);
                    return res.json();
                })
                .then((json) => setPropIconMap(json))
                .catch(() => tryFetch(idx + 1));
        };

        const p = tryFetch(0).finally(() => {
            if (!urlOverride) propIconMapPromise = null;
        });
        if (!urlOverride) propIconMapPromise = p;
        return p;
    }

    const CATEGORY_PLACEHOLDERS = Object.freeze({
        'Artes das Trevas & Curiosidades': `${CAT_UI}/artes-trevas.svg`,
        'Baús & Recipientes': `${CAT_UI}/baus-recipientes.svg`,
        'Biblioteca & Estudo': `${CAT_UI}/biblioteca-estudo.svg`,
        'Decoração Geral': `${CAT_UI}/decoracao-geral.svg`,
        'Iluminação & Braseiros': `${CAT_UI}/iluminacao-braseiros.svg`,
        'Mobília · Cadeiras & Bancos': `${CAT_UI}/mobilia-cadeiras.svg`,
        'Mobília · Camas': `${CAT_UI}/mobilia-camas.svg`,
        'Mobília · Mesas & Armários': `${CAT_UI}/mobilia-mesas.svg`,
        'Plantas & Vasos': `${CAT_UI}/plantas-vasos.svg`,
        'Poções & Ingredientes': `${CAT_UI}/pocoes-ingredientes.svg`,
        'Quadribol & Troféus': `${CAT_UI}/quadribol-trofeus.svg`,
        'Recursos & Colheita': `${CAT_UI}/recursos-colheita.svg`,
        'Tapetes, Tapeçarias & Brasões': `${CAT_UI}/tapetes-brasoes.svg`,
    });

    const PROP_KEYWORD_TEXTURES = [
        [/cauldron|caldeir/i, `${HL_UI}/hl/items/pewter-cauldron.png`],
        [/wiggenweld|healing/i, `${HL_UI}/hl/icons/wiggenweld-potion.jpg`],
        [/edurus/i, `${HL_UI}/hl/potions/edurus.jpg`],
        [/potion|elixir|bottle|flask|vial|phial/i, `${HL_UI}/hl/items/spring-water-flask.png`],
        [/mandrake/i, `${HL_UI}/hl/items/mandrake.jpg`],
        [/chomping|cabbage/i, `${HL_UI}/hl/items/chomping-cabbage.jpg`],
        [/tentacula/i, `${HL_UI}/hl/items/venomous-tentacula.jpg`],
        [/mallowsweet/i, `${HL_UI}/hl/items/mallowsweet.png`],
        [/lacewing/i, `${HL_UI}/hl/items/lacewing-flies.png`],
        [/horklump/i, `${HL_UI}/hl/items/horklump-juice.png`],
        [/leech/i, `${HL_UI}/hl/items/leech-juice.png`],
        [/ashwinder/i, `${HL_UI}/hl/items/ashwinder-eggs.png`],
        [/moonstone/i, `${HL_UI}/hl/items/moonstone.png`],
        [/fertilis/i, `${HL_UI}/hl/items/fertiliser.png`],
        [/gryffindor/i, `${HL_UI}/emblemas/gryffindor.png`],
        [/slytherin/i, `${HL_UI}/emblemas/slytherin.png`],
        [/ravenclaw/i, `${HL_UI}/emblemas/ravenclaw.png`],
        [/hufflepuff/i, `${HL_UI}/emblemas/hufflepuff.png`],
        [/crest|hogwarts|emblem|banner|shield/i, `${HL_UI}/seals/hogwarts-crest.png`],
        [/spellbook|book|tome|journal|grimoire|ledger|folio|dictionary/i, `${HL_UI}/hl/items/spellbook-y1.png`],
        [/scroll|letter|envelope|parchment|quill|paper|note/i, `${HL_UI}/hl/icons/mail.png`],
        [/globe|map|orrery|astrolabe|compass|telescope/i, `${HL_UI}/hl/icons/map.png`],
        [/broom|quidditch|nimbus|comet/i, `${HL_UI}/hl/brooms/wildfire.jpg`],
        [/wand/i, `${HL_UI}/hl/items/wand.jpg`],
        [/galleon|coin|gold|treasure|pouch/i, `${HL_UI}/hl/items/galleons.png`],
        [/butterbeer|barrel|keg|mug|tankard/i, `${HL_UI}/hl/items/butterbeer.png`],
        [/pumpkin/i, `${HL_UI}/hl/items/pumpkin-juice.png`],
        [/frog/i, `${HL_UI}/hl/items/chocolate-frog.png`],
        [/pasty|pie|cake|bread|food|plate/i, `${HL_UI}/hl/items/cauldron-cake.png`],
        [/robe|cloak|coat|mannequin|outfit|garment/i, `${HL_UI}/hl/items/school-robe.png`],
        [/rune|ancient|arcane|crystal|orb/i, `${HL_UI}/hl/icons/ancient-magic.png`],
    ];

    function categoryFallback(category) {
        return CATEGORY_PLACEHOLDERS[category] || `${CAT_UI}/decoracao-geral.svg`;
    }

    function extractModelAssetName(modelPath) {
        const raw = String(modelPath || '').trim();
        if (!raw) return '';
        const tail = raw.split('/').pop() || raw;
        return tail.split('.')[0] || tail;
    }

    function resolvePropArt(item) {
        const fallback = categoryFallback(item?.category);
        const assetBase = extractModelAssetName(item?.model);

        // Prioridade 1: PNG original do Hogwarts Legacy (FModel) em ui/assets/hl-props/
        const lookupKeys = [
            normalizeLookupKey(item?.id),
            normalizeLookupKey(assetBase),
        ];
        for (const key of lookupKeys) {
            if (key && propIconMap[key]) {
                return {
                    src: `${HL_PROPS_UI}/${propIconMap[key]}`,
                    fallback,
                    isNativeIcon: true,
                    isHlPropIcon: true,
                };
            }
        }

        // Prioridade 2: texturas curadas de viccs-ui (fallback temático antes de SVG genérico)
        const hay = `${item?.id || ''} ${item?.label || ''} ${assetBase}`;
        for (const [rx, url] of PROP_KEYWORD_TEXTURES) {
            if (rx.test(hay)) {
                return { src: url, fallback, isNativeIcon: true, isHlPropIcon: false };
            }
        }
        return { src: fallback, fallback, isNativeIcon: false, isHlPropIcon: false };
    }

    function formatDisplayLabel(rawLabel) {
        return String(rawLabel || '')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/_/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function resolveNpcArt(entry, engine = 'human') {
        const id = String(entry?.id || '');
        const grp = String(entry?.group || '').toLowerCase();
        const defaultHuman = `${CAT_UI}/npc-human.svg`;

        if (engine === 'beast') {
            return { src: `${CAT_UI}/npc-beast.svg`, fallback: `${CAT_UI}/npc-beast.svg` };
        }
        if (engine === 'archetype') {
            if (/mandrake/i.test(id)) return { src: `${HL_UI}/hl/items/mandrake.jpg`, fallback: `${CAT_UI}/npc-creature.svg` };
            if (/chompingcabbage/i.test(id)) return { src: `${HL_UI}/hl/items/chomping-cabbage.jpg`, fallback: `${CAT_UI}/npc-creature.svg` };
            if (/venomoustentacula/i.test(id)) return { src: `${HL_UI}/hl/items/venomous-tentacula.jpg`, fallback: `${CAT_UI}/npc-creature.svg` };
            if (/toadstool/i.test(id)) return { src: `${CAT_UI}/plantas-vasos.svg`, fallback: `${CAT_UI}/npc-creature.svg` };
            return { src: `${CAT_UI}/npc-creature.svg`, fallback: `${CAT_UI}/npc-creature.svg` };
        }

        if (/ollivander/i.test(id)) return { src: `${HL_UI}/hl/icons/shop-ollivanders.png`, fallback: `${CAT_UI}/npc-vendor.svg` };
        if (/pippin/i.test(id)) return { src: `${HL_UI}/hl/icons/shop-pippins.png`, fallback: `${CAT_UI}/npc-vendor.svg` };
        if (/augustushill|robes/i.test(id)) return { src: `${HL_UI}/hl/icons/shop-robes.png`, fallback: `${CAT_UI}/npc-vendor.svg` };
        if (/albie|spintwitches/i.test(id)) return { src: `${HL_UI}/hl/icons/shop-spintwitches.png`, fallback: `${CAT_UI}/npc-vendor.svg` };
        if (/cauldronshop/i.test(id)) return { src: `${HL_UI}/hl/icons/shop-cauldrons.png`, fallback: `${CAT_UI}/npc-vendor.svg` };
        if (/gryffindor/i.test(id)) return { src: `${HL_UI}/emblemas/gryffindor.png`, fallback: defaultHuman };
        if (/slytherin/i.test(id)) return { src: `${HL_UI}/emblemas/slytherin.png`, fallback: defaultHuman };
        if (/ravenclaw/i.test(id)) return { src: `${HL_UI}/emblemas/ravenclaw.png`, fallback: defaultHuman };
        if (/hufflepuff/i.test(id)) return { src: `${HL_UI}/emblemas/hufflepuff.png`, fallback: defaultHuman };
        if (/sortinghat|niamh|ignatia/i.test(id)) return { src: `${HL_UI}/seals/hogwarts-crest.png`, fallback: defaultHuman };
        if (/ruthsinger|georgeosric|hector/i.test(id)) return { src: `${HL_UI}/seals/ministry-of-magic-seal.png`, fallback: defaultHuman };
        if (/nick|baron|friar|helena|deek|scrope|howler|fantasm/i.test(id + ' ' + grp)) {
            return { src: `${CAT_UI}/npc-ghost.svg`, fallback: defaultHuman };
        }
        if (/vendor|comerciante/i.test(id + ' ' + grp)) {
            return { src: `${CAT_UI}/npc-vendor.svg`, fallback: defaultHuman };
        }
        if (/prof/i.test(grp)) {
            return { src: `${HL_UI}/hl/icons/main-quest.png`, fallback: defaultHuman };
        }
        return { src: defaultHuman, fallback: defaultHuman };
    }

    global.ViccsBuilderCatalogArt = {
        HL_PROPS_UI,
        PROP_ICON_MAP_URL,
        CATEGORY_PLACEHOLDERS,
        categoryFallback,
        setPropIconMap,
        getPropIconMap,
        loadPropIconMap,
        resolvePropArt,
        resolveNpcArt,
        formatDisplayLabel,
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);

