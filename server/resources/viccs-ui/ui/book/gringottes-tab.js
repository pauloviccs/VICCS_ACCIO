// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Página "Cofre de Gringottes" do Livro do Aluno (ESC)
// Contrato: window.ViccsGringottesTab = { render(container, payload, onAction, pageMeta) }
// Arquivo: ui/book/gringottes-tab.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const GALLEONS_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png';

    const STATUS_LABELS = Object.freeze({
        completed: 'Concluída',
        pending: 'Pendente',
        failed: 'Falhou',
        compensated: 'Estornada',
    });

    const PHYSICAL_ACTION_MESSAGES = Object.freeze({
        deposit: 'Depósitos em espécie são realizados nos guichês físicos de Gringotts, no Beco Diagonal. Leve seus Galeões em bolsa até um duende atendente.',
        withdraw: 'Saques em espécie exigem presença física nos cofres de Gringotts, no Beco Diagonal. O Livro do Aluno é apenas para consulta e auditoria.',
        transfer: 'Transferências entre contas bancárias são autorizadas presencialmente em Gringotts, no Beco Diagonal, mediante identificação da conta de destino (HMP-...).',
    });

    const TX_TYPE_LABELS = Object.freeze({
        credit: 'Crédito em cofre',
        debit: 'Débito bancário',
        deposit: 'Depósito em espécie',
        withdraw: 'Saque em espécie',
        transfer: 'Transferência bancária',
    });

    // Glifos geométricos rúnicos em SVG puro (sem dependência de fonte ou emoji)
    const RUNE_GLYPHS = Object.freeze([
        'M-4,7 L-4,-7 M-4,-7 L4,-2 M-4,-1 L3,3',
        'M0,-7 L0,7 M0,-7 L5,-2 M0,1 L5,6',
        'M-4,-7 L0,0 L4,-7 M0,0 L0,7',
        'M-4,-7 L4,0 L-4,7 L-4,-7',
        'M0,-7 L0,7 M-5,-2 L5,-2',
        'M-4,7 L0,-7 L4,7 M-2,2 L2,2',
        'M-4,-7 L4,7 M4,-7 L-4,7',
        'M-3,-7 L3,-7 L-3,0 L3,7 L-3,7',
        'M0,-7 L5,0 L0,7 L-5,0 Z',
        'M-4,-7 L-4,7 M-4,0 L4,-7 M-4,0 L4,7',
        'M-5,-5 L0,-1 L5,-5 M0,-1 L0,7',
        'M-3,7 L-3,-7 L4,-3 L-3,1',
        'M-4,-6 L4,-6 L-4,6 L4,6',
        'M0,-7 L0,7 M-4,-3 L0,-7 L4,-3',
        'M-4,7 L-4,-7 L4,7 L4,-7',
        'M-4,-2 A4,4 0 1,1 4,-2 A4,4 0 1,1 -4,-2 M0,2 L0,7',
    ]);

    const viewStateMap = new WeakMap();

    let numberFmt = null;
    try {
        numberFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
    } catch (_) {
        numberFmt = null;
    }

    let dateFmt = null;
    try {
        dateFmt = new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch (_) {
        dateFmt = null;
    }

    function formatInt(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return '0';
        const rounded = Math.trunc(num);
        return numberFmt ? numberFmt.format(rounded) : String(rounded);
    }

    function formatDateShort(value) {
        if (!value) return '';
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        if (dateFmt) return dateFmt.format(date);
        const dd = String(date.getDate()).padStart(2, '0');
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        return `${dd}/${mm}`;
    }

    function computeConversions(balance, sicklesPerGalleon = 17, knutsPerSickle = 29) {
        const spg = Math.max(1, Math.trunc(Number(sicklesPerGalleon) || 17));
        const kps = Math.max(1, Math.trunc(Number(knutsPerSickle) || 29));
        const kpg = spg * kps;
        const hasBalance = balance !== null && balance !== undefined && Number.isFinite(Number(balance));
        const galleons = hasBalance ? Math.max(0, Math.trunc(Number(balance))) : 0;
        return {
            hasBalance,
            galleons,
            sicklesPerGalleon: spg,
            knutsPerSickle: kps,
            knutsPerGalleon: kpg,
            totalSickles: galleons * spg,
            totalKnuts: galleons * kpg,
        };
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function svgEl(tag, attrs = {}) {
        const node = document.createElementNS(SVG_NS, tag);
        for (const [key, val] of Object.entries(attrs)) {
            node.setAttribute(key, String(val));
        }
        return node;
    }

    function buildGearPath(cx, cy, teeth, outerR, innerR, holeR) {
        const parts = [];
        const step = (Math.PI * 2) / teeth;
        for (let i = 0; i < teeth; i += 1) {
            const a0 = i * step;
            const a1 = a0 + step * 0.22;
            const a2 = a0 + step * 0.32;
            const a3 = a0 + step * 0.62;
            const a4 = a0 + step * 0.72;
            const pts = [
                [cx + Math.cos(a0) * innerR, cy + Math.sin(a0) * innerR],
                [cx + Math.cos(a1) * innerR, cy + Math.sin(a1) * innerR],
                [cx + Math.cos(a2) * outerR, cy + Math.sin(a2) * outerR],
                [cx + Math.cos(a3) * outerR, cy + Math.sin(a3) * outerR],
                [cx + Math.cos(a4) * innerR, cy + Math.sin(a4) * innerR],
            ];
            parts.push(`${i === 0 ? 'M' : 'L'}${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`);
            for (let j = 1; j < pts.length; j += 1) {
                parts.push(`L${pts[j][0].toFixed(1)},${pts[j][1].toFixed(1)}`);
            }
        }
        parts.push('Z');
        if (holeR > 0) {
            parts.push(`M${(cx + holeR).toFixed(1)},${cy.toFixed(1)}`);
            parts.push(`A${holeR},${holeR} 0 1,0 ${(cx - holeR).toFixed(1)},${cy.toFixed(1)}`);
            parts.push(`A${holeR},${holeR} 0 1,0 ${(cx + holeR).toFixed(1)},${cy.toFixed(1)}Z`);
        }
        return parts.join(' ');
    }

    function buildKeyholePath(cx, cy, scale = 1) {
        const r = 4.2 * scale;
        const h = 11 * scale;
        const w = 2.8 * scale;
        return [
            `M${(cx - w).toFixed(1)},${(cy + h).toFixed(1)}`,
            `L${(cx + w).toFixed(1)},${(cy + h).toFixed(1)}`,
            `L${(cx + w * 0.72).toFixed(1)},${(cy + r * 0.75).toFixed(1)}`,
            `A${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${(cx - w * 0.72).toFixed(1)},${(cy + r * 0.75).toFixed(1)}`,
            'Z',
        ].join(' ');
    }

    function createVaultLockSvg() {
        const svg = svgEl('svg', {
            viewBox: '0 0 360 360',
            class: 'gv-vault-svg',
            'aria-hidden': 'true',
        });

        const defs = svgEl('defs');
        const brassGrad = svgEl('linearGradient', { id: 'gv-brass', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
        brassGrad.append(
            svgEl('stop', { offset: '0%', 'stop-color': '#f5d276' }),
            svgEl('stop', { offset: '38%', 'stop-color': '#d89b35' }),
            svgEl('stop', { offset: '72%', 'stop-color': '#8f6020' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#4f3312' }),
        );

        const darkRingGrad = svgEl('radialGradient', { id: 'gv-cavity', cx: '50%', cy: '46%', r: '56%' });
        darkRingGrad.append(
            svgEl('stop', { offset: '0%', 'stop-color': '#2c1e13' }),
            svgEl('stop', { offset: '62%', 'stop-color': '#120c09' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#070505' }),
        );

        const bronzeGrad = svgEl('linearGradient', { id: 'gv-bronze', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
        bronzeGrad.append(
            svgEl('stop', { offset: '0%', 'stop-color': '#c9933c' }),
            svgEl('stop', { offset: '50%', 'stop-color': '#7e5520' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#3f280f' }),
        );

        defs.append(brassGrad, darkRingGrad, bronzeGrad);
        svg.appendChild(defs);

        // Anel externo estrutural
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 170, fill: '#140f0c', stroke: 'url(#gv-brass)', 'stroke-width': 3.5 }));
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 158, fill: 'none', stroke: '#5d3e18', 'stroke-width': 12 }));
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 151, fill: 'none', stroke: '#d89b35', 'stroke-width': 1.2, opacity: '0.72' }));

        // Rebites da moldura externa
        for (let i = 0; i < 16; i += 1) {
            const angle = (i * Math.PI * 2) / 16 + Math.PI / 16;
            const rx = 180 + Math.cos(angle) * 158;
            const ry = 180 + Math.sin(angle) * 158;
            svg.appendChild(svgEl('circle', { cx: rx.toFixed(1), cy: ry.toFixed(1), r: 3.1, fill: '#f5d276', stroke: '#3a240c', 'stroke-width': 1 }));
        }

        // Traves estruturais (cruzeta de travamento)
        const crossGroup = svgEl('g', { class: 'gv-crossbars' });
        for (const deg of [0, 90, 180, 270]) {
            const bar = svgEl('rect', {
                x: 170,
                y: 6,
                width: 20,
                height: 36,
                rx: 3,
                fill: 'url(#gv-bronze)',
                stroke: '#f5d276',
                'stroke-width': 0.9,
                transform: `rotate(${deg} 180 180)`,
            });
            crossGroup.appendChild(bar);
        }
        svg.appendChild(crossGroup);

        // Cavidade rúnica escura
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 142, fill: 'url(#gv-cavity)', stroke: '#b8822a', 'stroke-width': 2 }));

        // Anel rúnico giratório (GPU transform)
        const runeRing = svgEl('g', { class: 'gv-ring-runes' });
        runeRing.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 138, fill: 'none', stroke: 'url(#gv-brass)', 'stroke-width': 2.2 }));
        runeRing.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 112, fill: 'none', stroke: 'url(#gv-brass)', 'stroke-width': 2 }));
        for (let i = 0; i < RUNE_GLYPHS.length; i += 1) {
            const deg = i * (360 / RUNE_GLYPHS.length);
            const g = svgEl('g', { transform: `rotate(${deg} 180 180)` });
            g.appendChild(svgEl('line', {
                x1: 180,
                y1: 42,
                x2: 180,
                y2: 68,
                stroke: 'rgba(216, 155, 53, 0.35)',
                'stroke-width': 1,
                transform: `rotate(${360 / RUNE_GLYPHS.length / 2} 180 180)`,
            }));
            g.appendChild(svgEl('path', {
                d: RUNE_GLYPHS[i],
                fill: 'none',
                stroke: '#f5d276',
                'stroke-width': 1.5,
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                transform: 'translate(180 55)',
            }));
            runeRing.appendChild(g);
        }
        svg.appendChild(runeRing);

        // Fundo interno das engrenagens
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 108, fill: '#120b09', stroke: '#8f6020', 'stroke-width': 2.2 }));
        svg.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 101, fill: 'none', stroke: 'rgba(245, 210, 118, 0.2)', 'stroke-width': 1, 'stroke-dasharray': '4 5' }));

        // Engrenagens planetárias com fechaduras
        const planets = [
            { cx: 180, cy: 120, r: 24, teeth: 10, dir: 1 },
            { cx: 232, cy: 210, r: 24, teeth: 10, dir: -1 },
            { cx: 128, cy: 210, r: 24, teeth: 10, dir: 1 },
        ];
        const planetEls = planets.map((p, idx) => {
            const g = svgEl('g', {
                class: `gv-gear-planet gv-gear-planet-${idx}`,
                'data-cx': p.cx,
                'data-cy': p.cy,
                'data-dir': p.dir,
            });
            g.style.transformOrigin = `${p.cx}px ${p.cy}px`;
            g.style.transformBox = 'view-box';
            g.appendChild(svgEl('path', {
                d: buildGearPath(p.cx, p.cy, p.teeth, p.r, p.r - 5.5, 0),
                fill: 'url(#gv-bronze)',
                stroke: '#f5d276',
                'stroke-width': 0.9,
            }));
            g.appendChild(svgEl('circle', { cx: p.cx, cy: p.cy, r: p.r - 9, fill: '#1b120d', stroke: '#d89b35', 'stroke-width': 1.2 }));
            g.appendChild(svgEl('path', { d: buildKeyholePath(p.cx, p.cy - 2, 0.8), fill: '#080605', stroke: '#d89b35', 'stroke-width': 0.7 }));
            svg.appendChild(g);
            return g;
        });

        // Engrenagem central principal
        const sunGear = svgEl('g', { class: 'gv-gear-sun' });
        sunGear.appendChild(svgEl('path', {
            d: buildGearPath(180, 180, 14, 48, 39, 14),
            fill: 'url(#gv-brass)',
            'fill-rule': 'evenodd',
            stroke: '#4e3312',
            'stroke-width': 1.2,
        }));
        sunGear.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 28, fill: '#1a110c', stroke: '#f5d276', 'stroke-width': 1.8 }));
        sunGear.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 19, fill: 'url(#gv-bronze)', stroke: '#f5d276', 'stroke-width': 1.2 }));
        sunGear.appendChild(svgEl('path', { d: buildKeyholePath(180, 178, 0.95), fill: '#0a0706', stroke: '#d89b35', 'stroke-width': 0.7 }));
        svg.appendChild(sunGear);

        // Ponteiro indicador de latão
        const needle = svgEl('g', { class: 'gv-needle' });
        needle.appendChild(svgEl('path', {
            d: 'M176,184 L180,58 L184,184 Z',
            fill: 'url(#gv-brass)',
            stroke: '#3a240c',
            'stroke-width': 1,
        }));
        needle.appendChild(svgEl('circle', { cx: 180, cy: 180, r: 9, fill: '#f5d276', stroke: '#4a3010', 'stroke-width': 1.6 }));
        svg.appendChild(needle);

        return { svg, runeRing, sunGear, planetEls, needle };
    }

    function applyVaultRotation(svgRefs, turns) {
        if (!svgRefs) return;
        const runeDeg = turns * 45;
        const sunDeg = turns * -72;
        const needleDeg = 52 + turns * 67.5;
        svgRefs.runeRing.style.transform = `rotate(${runeDeg}deg)`;
        svgRefs.sunGear.style.transform = `rotate(${sunDeg}deg)`;
        svgRefs.needle.style.transform = `rotate(${needleDeg}deg)`;
        svgRefs.planetEls.forEach((planet, idx) => {
            const dir = idx % 2 === 0 ? 1 : -1;
            planet.style.transform = `rotate(${turns * 108 * dir}deg)`;
        });
    }

    function normalizePayload(payload) {
        const src = payload && typeof payload === 'object' ? payload : {};
        const sicklesPerGalleon = Math.max(1, Math.trunc(Number(src.sicklesPerGalleon) || 17));
        const knutsPerSickle = Math.max(1, Math.trunc(Number(src.knutsPerSickle) || 29));
        const rawBal = src.balance;
        const balance = (rawBal !== null && rawBal !== undefined && Number.isFinite(Number(rawBal)))
            ? Math.max(0, Math.trunc(Number(rawBal)))
            : null;
        const accountNumber = String(src.accountNumber || 'N/D').trim() || 'N/D';
        const verified = src.verified !== undefined
            ? Boolean(src.verified)
            : (accountNumber !== 'N/D' && src.accountStatus !== 'unavailable');
        const transactions = Array.isArray(src.transactions) ? src.transactions.filter(Boolean) : [];
        const actionsEnabled = {
            refresh: src.actionsEnabled?.refresh !== false,
            deposit: Boolean(src.actionsEnabled?.deposit),
            withdraw: Boolean(src.actionsEnabled?.withdraw),
            transfer: Boolean(src.actionsEnabled?.transfer),
        };
        const rawVault = src.vault && typeof src.vault === 'object' ? src.vault : null;
        const vaultBase = Math.max(0, Math.trunc(Number(rawVault?.baseCapacity ?? rawVault?.base ?? rawVault?.baseSlots ?? 300) || 0));
        const vaultLevelBonus = Math.max(0, Math.trunc(Number(rawVault?.levelBonus ?? 0) || 0));
        const vaultExpSize = Math.max(0, Math.trunc(Number(rawVault?.expansionSize ?? 100) || 0));
        const vaultExpCount = Math.max(0, Math.trunc(Number(rawVault?.expansionsPurchased ?? rawVault?.expansions ?? 0) || 0));
        const vaultExpBonusRaw = rawVault?.expansionBonus;
        const vaultExpBonus = vaultExpBonusRaw !== undefined && vaultExpBonusRaw !== null && Number.isFinite(Number(vaultExpBonusRaw))
            ? Math.max(0, Math.trunc(Number(vaultExpBonusRaw)))
            : (vaultExpCount * vaultExpSize);
        const vaultTotalRaw = rawVault?.total ?? rawVault?.capacity ?? rawVault?.maxSlots;
        const vaultTotal = vaultTotalRaw !== undefined && vaultTotalRaw !== null && Number.isFinite(Number(vaultTotalRaw))
            ? Math.max(0, Math.trunc(Number(vaultTotalRaw)))
            : (rawVault?.opened ? (vaultBase + vaultLevelBonus + vaultExpBonus) : 0);
        const vaultUsed = Math.max(0, Math.trunc(Number(rawVault?.used ?? rawVault?.usedSlots ?? 0) || 0));
        const vault = {
            opened: Boolean(rawVault?.opened),
            used: vaultUsed,
            total: vaultTotal,
            base: vaultBase || 300,
            levelBonus: vaultLevelBonus,
            expansionBonus: vaultExpBonus,
        };
        return {
            accountNumber,
            accountStatus: String(src.accountStatus || (verified ? 'active' : 'unavailable')),
            verified,
            currencyLabel: String(src.currencyLabel || 'Galeões'),
            balance,
            sicklesPerGalleon,
            knutsPerSickle,
            transactions,
            transactionsNote: String(src.transactionsNote || ''),
            summary: src.summary && typeof src.summary === 'object' ? src.summary : {},
            priceTable: src.priceTable && typeof src.priceTable === 'object' ? src.priceTable : null,
            vault,
            actionsEnabled,
            branchNotice: String(
                src.branchNotice
                || 'Depósitos em espécie, saques e transferências são realizados nos guichês físicos de Gringotts, no Beco Diagonal.',
            ),
        };
    }

    function getState(container) {
        let state = viewStateMap.get(container);
        if (!state) {
            state = {
                turns: 0,
                inspected: false,
                ratesOpen: false,
                notice: '',
                activeAction: null,
            };
            viewStateMap.set(container, state);
        }
        return state;
    }

    function buildRatesDrawer(data) {
        const drawer = el('section', 'gv-rates-drawer');
        drawer.setAttribute('aria-label', 'Tabela Econômica Oficial e Tributos');

        const pt = data.priceTable || {};
        const ex = pt.exchange || {};
        const ob = pt.onboarding || {};
        const fs = pt.fiscal || {};
        const spg = Number(ex.sicklesPerGalleon || data.sicklesPerGalleon || 17);
        const kps = Number(ex.knutsPerSickle || data.knutsPerSickle || 29);
        const kpg = Number(ex.knutsPerGalleon || spg * kps);

        const head = el('div', 'gv-rates-head');
        head.append(
            el('span', 'gv-rates-title', 'Cotação Oficial & Tributos'),
            el('span', 'gv-rates-sub', `1 Galeão = ${spg} Sicles = ${formatInt(kpg)} Nuques`),
        );
        drawer.appendChild(head);

        const kpis = el('div', 'gv-rates-kpis');
        const kpiDefs = [
            { label: 'Bolsa Carta (Q1)', value: `${formatInt(ob.q1Stipend ?? data.summary.q1Stipend ?? 0)} G` },
            { label: 'Bolsa Gringotts (Q3)', value: `${formatInt(ob.q3StudentBag ?? data.summary.q3StudentBag ?? 0)} G` },
            { label: 'Materiais 1º Ano', value: `${formatInt(ob.starterMaterialsCost ?? data.summary.starterMaterialsCost ?? 0)} G` },
            { label: 'Taxa Comercial', value: `${Number(fs.commercialTaxPercent ?? data.summary.commercialTaxPercent ?? 0)}%` },
            { label: 'Tarifa Transferência', value: `${Number(fs.transferFeePercent ?? data.summary.transferFeePercent ?? 0)}% (>= ${formatInt(fs.transferFeeMinAmount ?? 50)} G)` },
            { label: 'Teto Diário Emissão', value: `${formatInt(fs.dailyMintCap ?? data.summary.dailyMintCap ?? 120)} G` },
        ];
        for (const item of kpiDefs) {
            const chip = el('div', 'gv-kpi-chip');
            chip.append(el('span', '', item.label), el('strong', '', item.value));
            kpis.appendChild(chip);
        }
        drawer.appendChild(kpis);

        const items = Array.isArray(pt.items) ? pt.items : [];
        if (items.length > 0) {
            const secLabel = el('div', 'gv-rates-section-label', 'Tabela de Referência de Itens');
            const table = el('table', 'gv-price-table');
            const thead = el('thead');
            const trHead = el('tr');
            const thItem = el('th', '', 'Item');
            const thCat = el('th', '', 'Categoria');
            const thBuy = el('th', 'is-num', 'Compra');
            const thSell = el('th', 'is-num', 'Venda');
            trHead.append(thItem, thCat, thBuy, thSell);
            thead.appendChild(trHead);

            const tbody = el('tbody');
            for (const row of items) {
                const tr = el('tr');
                tr.append(
                    el('td', '', String(row.label || row.id || '')),
                    el('td', 'gv-price-cat', String(row.category || '')),
                    el('td', 'is-num', row.buyPrice !== null && row.buyPrice !== undefined ? `${formatInt(row.buyPrice)} G` : '—'),
                    el('td', 'is-num', row.sellPrice !== null && row.sellPrice !== undefined ? `${formatInt(row.sellPrice)} G` : '—'),
                );
                tbody.appendChild(tr);
            }
            table.append(thead, tbody);
            drawer.append(secLabel, table);
        }

        const salaries = Array.isArray(pt.salaries) ? pt.salaries : [];
        if (salaries.length > 0) {
            const salLabel = el('div', 'gv-rates-section-label', 'Remuneração de Referência');
            const salGrid = el('div', 'gv-salaries-grid');
            for (const sal of salaries) {
                const card = el('div', 'gv-salary-item');
                card.append(el('span', '', String(sal.label || sal.id || '')), el('strong', '', `${formatInt(sal.amount)} G`));
                salGrid.appendChild(card);
            }
            drawer.append(salLabel, salGrid);
        }

        return drawer;
    }

    function buildRefreshSvg() {
        const svg = svgEl('svg', { viewBox: '0 0 24 24', class: 'gv-refresh-icon', 'aria-hidden': 'true' });
        svg.appendChild(svgEl('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }));
        svg.appendChild(svgEl('polyline', { points: '21 3 21 9 15 9' }));
        return svg;
    }

    function render(container, payload, onAction) {
        if (!container) return;
        const data = normalizePayload(payload);
        const conv = computeConversions(data.balance, data.sicklesPerGalleon, data.knutsPerSickle);
        const state = getState(container);
        const emitAction = typeof onAction === 'function' ? onAction : () => {};

        const rootEl = el('div', 'gv-root');
        rootEl.setAttribute('data-gringottes-root', 'true');

        // ── Coluna Esquerda: Fechadura Mecânica do Cofre ──
        const vaultCol = el('div', 'gv-vault-col');
        const vaultStage = el('div', 'gv-vault-stage');

        const vaultBtn = el('button', `gv-vault-btn${state.inspected ? ' is-inspected' : ''}`);
        vaultBtn.type = 'button';
        vaultBtn.setAttribute('data-gv-action', 'inspect');
        vaultBtn.setAttribute('aria-label', 'Inspecionar Cofre de Gringottes');
        vaultBtn.setAttribute('aria-pressed', state.inspected ? 'true' : 'false');

        const svgRefs = createVaultLockSvg();
        applyVaultRotation(svgRefs, state.turns);
        vaultBtn.appendChild(svgRefs.svg);
        vaultStage.appendChild(vaultBtn);

        const plaque = el('div', `gv-seal-plaque${data.verified ? '' : ' is-pending'}`);
        plaque.setAttribute('data-gv-seal', data.verified ? 'verified' : 'pending');
        const sealDot = el('span', 'gv-seal-dot');
        sealDot.setAttribute('aria-hidden', 'true');
        const formattedAcc = data.accountNumber.startsWith('#') ? data.accountNumber : `#${data.accountNumber}`;
        const sealText = data.verified
            ? `${formattedAcc} · CONTA VERIFICADA`
            : `${formattedAcc} · VERIFICAÇÃO PENDENTE`;
        plaque.append(sealDot, el('span', '', sealText));

        const hint = el('p', 'gv-vault-hint', 'Clique no cofre para inspecionar o mecanismo rúnico');

        const inspectPanel = el('div', 'gv-inspect-panel');
        inspectPanel.setAttribute('data-gv-inspect-panel', 'true');
        inspectPanel.hidden = !state.inspected;
        inspectPanel.appendChild(el('div', 'gv-inspect-title', 'Inspeção do Cofre · Travas Íntegras'));

        const r1 = el('div', 'gv-inspect-row');
        r1.append(el('span', '', 'Registro da Conta'), el('strong', '', formattedAcc));
        const r2 = el('div', 'gv-inspect-row');
        r2.append(
            el('span', '', 'Lastro em Sicles'),
            el('strong', '', conv.hasBalance ? `${formatInt(conv.totalSickles)} Sicles` : 'Indisponível'),
        );
        const r3 = el('div', 'gv-inspect-row');
        r3.append(
            el('span', '', 'Lastro em Nuques'),
            el('strong', '', conv.hasBalance ? `${formatInt(conv.totalKnuts)} Nuques` : 'Indisponível'),
        );
        const rNote = el('p', 'gv-inspect-note', data.branchNotice);
        inspectPanel.append(r1, r2, r3, rNote);

        vaultBtn.addEventListener('click', () => {
            state.turns += 1;
            state.inspected = true;
            vaultBtn.classList.add('is-inspected');
            vaultBtn.setAttribute('aria-pressed', 'true');
            applyVaultRotation(svgRefs, state.turns);
            inspectPanel.hidden = false;
            hint.textContent = `Mecanismo girado (${state.turns}x) · Clique novamente para conferir outro ângulo`;
        });

        vaultCol.append(vaultStage, plaque, hint, inspectPanel);

        // ── Coluna Direita: Saldo, Ações e Extrato ──
        const infoCol = el('div', 'gv-info-col');

        // 1) Cartão de Saldo em Relevo
        const balanceCard = el('section', 'gv-balance-card');
        balanceCard.setAttribute('aria-label', 'Saldo do Cofre');

        const balanceMain = el('div', 'gv-balance-main');
        const coinFrame = el('div', 'gv-coin-frame');
        const coinImg = document.createElement('img');
        coinImg.className = 'gv-coin-img';
        coinImg.src = GALLEONS_ICON;
        coinImg.alt = 'Galeão de Gringotts';
        coinFrame.appendChild(coinImg);

        const balanceCopy = el('div', 'gv-balance-copy');
        balanceCopy.appendChild(el('span', 'gv-balance-kicker', 'Saldo Disponível em Cofre'));

        const valRow = el('div', 'gv-balance-value-row');
        const numText = conv.hasBalance ? formatInt(conv.galleons) : '—';
        const unitText = conv.hasBalance
            ? (conv.galleons === 1 ? 'Galeão' : data.currencyLabel)
            : 'Indisponível';
        const balNum = el('strong', 'gv-balance-num', numText);
        balNum.setAttribute('data-gv-balance', conv.hasBalance ? String(conv.galleons) : '');
        valRow.append(balNum, el('span', 'gv-balance-unit', unitText));
        balanceCopy.appendChild(valRow);

        const convLine = el(
            'span',
            'gv-balance-conv',
            conv.hasBalance
                ? `Equivalente: ${formatInt(conv.totalSickles)} Sicles · ${formatInt(conv.totalKnuts)} Nuques`
                : 'Aguardando sincronização com Gringotts.',
        );
        convLine.setAttribute('data-gv-conversion', 'true');
        const rateLine = el(
            'span',
            'gv-balance-rate',
            `Câmbio canônico: 1 Galeão = ${conv.sicklesPerGalleon} Sicles · ${conv.knutsPerSickle} Nuques por Sicle`,
        );
        balanceCopy.append(convLine, rateLine);
        balanceMain.append(coinFrame, balanceCopy);

        const refreshBtn = el('button', 'gv-refresh-btn');
        refreshBtn.type = 'button';
        refreshBtn.setAttribute('data-gv-action', 'refresh');
        refreshBtn.append(buildRefreshSvg(), el('span', '', 'Atualizar Saldo'));
        refreshBtn.addEventListener('click', () => {
            refreshBtn.classList.remove('is-spin');
            void refreshBtn.offsetWidth;
            refreshBtn.classList.add('is-spin');
            state.notice = '';
            state.activeAction = null;
            emitAction('refresh', { source: 'gringottes-tab' });
        });

        balanceCard.append(balanceMain, refreshBtn);

        // 2) Grade 2×2 de Ações
        const tray = el('section', 'gv-actions-tray');
        tray.setAttribute('aria-label', 'Operações de Gringotts');
        const grid = el('div', 'gv-actions-grid');

        const noticeBox = el('div', 'gv-action-notice');
        noticeBox.setAttribute('role', 'status');
        noticeBox.setAttribute('data-gv-notice', 'true');
        noticeBox.hidden = !state.notice;
        if (state.notice) {
            noticeBox.append(el('strong', '', 'Agência Física · '), document.createTextNode(state.notice));
        }

        const ratesDrawer = buildRatesDrawer(data);
        ratesDrawer.setAttribute('data-gv-rates-drawer', 'true');
        ratesDrawer.hidden = !state.ratesOpen;

        const actionDefs = [
            { id: 'deposit', label: 'DEPOSITAR', physical: true, sub: data.actionsEnabled.deposit ? 'Mover da bolsa' : 'Agência física · Beco' },
            { id: 'withdraw', label: 'SACAR', physical: true, sub: data.actionsEnabled.withdraw ? 'Levar em espécie' : 'Agência física · Beco' },
            { id: 'transfer', label: 'TRANSFERIR', physical: true, sub: data.actionsEnabled.transfer ? 'Enviar para conta' : 'Agência física · Beco' },
            { id: 'toggle-rates', label: 'COTAÇÃO & TRIBUTOS', physical: false, sub: state.ratesOpen ? 'Ocultar tabela oficial' : 'Ver tabela oficial' },
        ];

        const btnRefs = {};
        for (const act of actionDefs) {
            const isPhysical = act.physical && !data.actionsEnabled[act.id];
            const classes = [
                'gv-action-btn',
                isPhysical ? 'is-physical' : '',
                act.id === 'toggle-rates' && state.ratesOpen ? 'is-active' : '',
                state.activeAction === act.id ? 'is-active' : '',
            ].filter(Boolean).join(' ');

            const btn = el('button', classes);
            btn.type = 'button';
            btn.setAttribute('data-gv-action', act.id);
            if (act.id === 'toggle-rates') {
                btn.setAttribute('aria-expanded', state.ratesOpen ? 'true' : 'false');
            }
            const lblEl = el('span', 'gv-action-label', act.label);
            const subEl = el('span', 'gv-action-sub', act.sub);
            btn.append(lblEl, subEl);
            btnRefs[act.id] = { btn, subEl };

            btn.addEventListener('click', () => {
                if (act.id === 'toggle-rates') {
                    state.ratesOpen = !state.ratesOpen;
                    ratesDrawer.hidden = !state.ratesOpen;
                    btn.classList.toggle('is-active', state.ratesOpen);
                    btn.setAttribute('aria-expanded', state.ratesOpen ? 'true' : 'false');
                    subEl.textContent = state.ratesOpen ? 'Ocultar tabela oficial' : 'Ver tabela oficial';
                    return;
                }

                if (data.actionsEnabled[act.id]) {
                    emitAction(act.id, { source: 'gringottes-tab' });
                    return;
                }

                const msg = PHYSICAL_ACTION_MESSAGES[act.id] || data.branchNotice;
                state.notice = msg;
                state.activeAction = act.id;
                Object.entries(btnRefs).forEach(([id, ref]) => {
                    if (id === 'toggle-rates') return;
                    ref.btn.classList.toggle('is-active', id === act.id);
                });
                noticeBox.replaceChildren(
                    el('strong', '', 'Agência Física · '),
                    document.createTextNode(msg),
                );
                noticeBox.hidden = false;
                emitAction(act.id, { source: 'gringottes-tab', physicalOnly: true });
            });

            grid.appendChild(btn);
        }

        tray.append(grid, noticeBox);

        // 2b) Card compacto somente leitura: Armazenamento do Cofre
        const vaultCard = el('section', 'gv-storage-card');
        vaultCard.setAttribute('aria-label', 'Armazenamento do Cofre (Somente Consulta)');
        vaultCard.setAttribute('data-gv-vault-storage', 'true');

        const vaultHead = el('div', 'gv-storage-head');
        vaultHead.append(
            el('span', 'gv-storage-title', 'Armazenamento do Cofre (Somente Consulta)'),
            el(
                'span',
                `gv-storage-badge${data.vault.opened ? '' : ' is-closed'}`,
                data.vault.opened ? `${formatInt(data.vault.used)} / ${formatInt(data.vault.total)} espaços` : 'Conta não aberta',
            ),
        );
        vaultCard.appendChild(vaultHead);

        if (!data.vault.opened) {
            const closedMsg = el(
                'p',
                'gv-storage-closed',
                'Conta não aberta — visite Ragnok em Gringottes (Beco Diagonal).',
            );
            closedMsg.setAttribute('data-gv-vault-closed', 'true');
            vaultCard.appendChild(closedMsg);
        } else {
            const pct = data.vault.total > 0
                ? Math.max(0, Math.min(100, Math.round((data.vault.used / data.vault.total) * 100)))
                : 0;
            const capEl = el('div', 'gv-storage-capacity', `${formatInt(data.vault.used)} / ${formatInt(data.vault.total)} espaços`);
            capEl.setAttribute('data-gv-vault-capacity', 'true');

            const track = el('div', 'gv-storage-track');
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', 'Ocupação do Cofre');
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', String(Math.max(1, data.vault.total)));
            track.setAttribute('aria-valuenow', String(data.vault.used));
            const fill = el('div', `gv-storage-fill${pct >= 100 ? ' is-full' : ''}`);
            fill.style.width = `${pct}%`;
            track.appendChild(fill);

            const breakdown = el(
                'div',
                'gv-storage-breakdown',
                `Base ${formatInt(data.vault.base)} + Nível +${formatInt(data.vault.levelBonus)} + Expansões +${formatInt(data.vault.expansionBonus)}`,
            );
            breakdown.setAttribute('data-gv-vault-breakdown', 'true');

            const note = el(
                'p',
                'gv-storage-note',
                'Depósitos, retiradas e expansões do cofre são realizados presencialmente com Ragnok em Gringottes (Beco Diagonal).',
            );
            vaultCard.append(capEl, track, breakdown, note);
        }

        // 3) Cartão de Couro: Transações Recentes
        const ledger = el('section', 'gv-ledger-card');
        ledger.setAttribute('aria-label', 'Transações Recentes');

        const ledgerHead = el('div', 'gv-ledger-head');
        ledgerHead.append(
            el('span', 'gv-ledger-title', 'Transações Recentes'),
            el('span', 'gv-ledger-count', data.transactions.length > 0 ? `${data.transactions.length} reg.` : 'Sem registros'),
        );
        ledger.appendChild(ledgerHead);

        if (data.transactions.length > 0) {
            const list = el('ul', 'gv-tx-list');
            for (const tx of data.transactions) {
                const isIn = tx.direction === 'in' || tx.type === 'credit' || tx.type === 'deposit';
                const li = el('li', 'gv-tx-row');

                const dot = el('span', `gv-tx-dot ${isIn ? 'is-in' : 'is-out'}`);
                dot.setAttribute('aria-hidden', 'true');

                const body = el('div', 'gv-tx-body');
                const top = el('div', 'gv-tx-top');
                const sign = isIn ? '+' : '-';
                top.append(
                    el('span', `gv-tx-amount ${isIn ? 'is-in' : 'is-out'}`, `${sign}${formatInt(tx.amount)} G`),
                    el('span', 'gv-tx-memo', tx.memo || TX_TYPE_LABELS[tx.type] || 'Movimentação bancária'),
                );
                const when = formatDateShort(tx.createdAt);
                const metaParts = [when, tx.reference ? `Ref. ${tx.reference}` : ''].filter(Boolean);
                body.appendChild(top);
                if (metaParts.length > 0) {
                    body.appendChild(el('span', 'gv-tx-meta', metaParts.join(' · ')));
                }

                const statusLabel = STATUS_LABELS[tx.status] || tx.status || 'Concluída';
                const statusBadge = el('span', 'gv-tx-status', statusLabel);

                li.append(dot, body, statusBadge);
                list.appendChild(li);
            }
            ledger.appendChild(list);
        } else {
            const emptyMsg = data.transactionsNote
                || 'Nenhuma movimentação registrada recentemente neste cofre. Compras no Beco Diagonal e bolsas acadêmicas aparecerão aqui.';
            const emptyEl = el('p', 'gv-ledger-empty', emptyMsg);
            emptyEl.setAttribute('data-gv-empty', 'true');
            ledger.appendChild(emptyEl);
        }

        infoCol.append(balanceCard, vaultCard, tray, ratesDrawer, ledger);
        rootEl.append(vaultCol, infoCol);
        container.replaceChildren(rootEl);
    }

    const api = Object.freeze({
        render,
        normalizePayload,
        computeConversions,
        GALLEONS_ICON,
    });

    if (root && typeof root === 'object') {
        root.ViccsGringottesTab = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
}(typeof window !== 'undefined' ? window : globalThis));
