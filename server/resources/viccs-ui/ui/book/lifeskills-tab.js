// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Página "Ofícios" do Livro do Aluno
// Contrato: window.ViccsLifeSkillsTab = { render(container, payload, onAction) }
// Arquivo: ui/book/lifeskills-tab.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

    const CANONICAL_SKILLS = Object.freeze([
        {
            id: 'herbology',
            label: 'Herbologia',
            icon: 'UI_T_HerbologyStationClassroom.png',
            aliases: ['herbology', 'herbologia', 'botanica', 'botany', 'plants'],
        },
        {
            id: 'potions',
            label: 'Poções',
            icon: 'UI_T_PotionStationClassroom.png',
            aliases: ['potions', 'pocoes', 'poções', 'brewing', 'pocao'],
        },
        {
            id: 'mining',
            label: 'Mineração',
            icon: 'UI_T_Moonstone.png',
            aliases: ['mining', 'mineracao', 'mineração', 'moonstone', 'lapidary', 'gemas', 'pedra'],
        },
        {
            id: 'blacksmithing',
            label: 'Forja',
            icon: 'UI_T_Sanc_IdentificationStation_01.png',
            aliases: ['blacksmithing', 'forja', 'smithing', 'forge', 'ferreiro', 'metalurgy'],
        },
        {
            id: 'woodcutting',
            label: 'Woodcutting',
            icon: 'UI_T_WoodResource.png',
            aliases: ['woodcutting', 'lenha', 'madeira', 'corte', 'corte de madeira', 'forestry', 'wood'],
        },
        {
            id: 'carpentry',
            label: 'Marcenaria',
            icon: 'UI_T_Sanc_ChoppingStation.png',
            aliases: ['carpentry', 'marcenaria', 'woodcraft', 'mobiliario', 'carpintaria'],
        },
    ]);

    const FILTER_ICONS = Object.freeze({
        all: 'UI_T_Category_Resources.png',
        station: 'UI_T_Category_Recipes.png',
        node: 'UI_T_Category_Forage.png',
    });

    const MAX_SPECIALIZATIONS = 2;

    const uiState = {
        discoveredFilter: 'all',
        selectedSkillId: null,
        feedback: '',
    };

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function resolveIconUrl(iconInput, fallbackFile = 'UI_T_Category_Resources.png') {
        const raw = String(iconInput || '').trim();
        if (!raw) return `${HL_ICON_BASE}${fallbackFile}`;
        if (raw.startsWith('fw://') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
            return raw;
        }
        return `${HL_ICON_BASE}${raw}`;
    }

    function findCanonicalSkill(skillLike) {
        const key = String(skillLike?.id ?? skillLike?.key ?? skillLike?.skillId ?? '').trim().toLowerCase();
        const name = String(skillLike?.name ?? skillLike?.label ?? '').trim().toLowerCase();
        for (const canon of CANONICAL_SKILLS) {
            if (canon.id === key || canon.aliases.includes(key) || canon.aliases.includes(name)) {
                return canon;
            }
        }
        return null;
    }

    function resolveYearMeta(payload) {
        const rawYear = Number(payload?.academicYear ?? payload?.year ?? 0);
        const academicYearLabel = String(
            payload?.academicYearLabel
            || payload?.yearLabel
            || (Number.isFinite(rawYear) && rawYear > 0 ? `${Math.trunc(rawYear)}º Ano` : '1º Ano'),
        );
        const capVal = Number(payload?.capForYear ?? payload?.yearCap ?? payload?.levelCap ?? 0);
        const yearCap = Math.max(1, Number.isFinite(capVal) && capVal > 0 ? capVal : 15);
        return { academicYearLabel, yearCap };
    }

    function normalizeSkills(payload) {
        const rawList = Array.isArray(payload?.skills)
            ? payload.skills
            : (Array.isArray(payload?.lifeskills) ? payload.lifeskills : []);
        const { academicYearLabel: defaultYearLabel, yearCap: defaultCap } = resolveYearMeta(payload);
        const byCanonical = new Map();

        for (const raw of rawList) {
            if (!raw || typeof raw !== 'object') continue;
            const canon = findCanonicalSkill(raw);
            const id = String(raw.id ?? raw.key ?? raw.skillId ?? canon?.id ?? '').trim();
            if (!id) continue;
            const level = Math.max(1, Number(raw.level ?? 1) || 1);
            const levelCap = Math.max(1, Number(raw.capForYear ?? raw.yearCap ?? raw.levelCap ?? defaultCap) || defaultCap);
            const xp = Math.max(0, Number(raw.xp ?? raw.xpIntoLevel ?? 0) || 0);
            const xpNext = Math.max(1, Number(raw.nextLevelXp ?? raw.nextXp ?? raw.xpNext ?? raw.xpForNextLevel ?? 100) || 100);
            const xpPct = Number.isFinite(Number(raw.xpPct))
                ? Math.max(0, Math.min(100, Number(raw.xpPct)))
                : Math.max(0, Math.min(100, Math.round((xp / xpNext) * 100)));
            const aptitude = Math.max(0, Number(raw.aptitudeLevel ?? raw.aptitude ?? raw.aptitudePoints ?? 0) || 0);
            const aptitudeXp = Math.max(0, Number(raw.aptitudeXp ?? raw.xpOverflow ?? 0) || 0);
            const specialized = Boolean(raw.specialized ?? raw.isSpecialized ?? raw.topSpecialization);
            const atCap = Boolean(raw.atCap ?? (level >= levelCap));
            const entry = {
                id,
                canonId: canon?.id || id.toLowerCase(),
                label: String(canon?.label ?? raw.label ?? raw.name ?? id),
                icon: resolveIconUrl(raw.icon || canon?.icon, canon?.icon || 'UI_T_Category_Resources.png'),
                level,
                levelCap,
                yearLabel: String(raw.yearLabel || defaultYearLabel),
                xp,
                xpNext,
                xpPct: atCap && !aptitudeXp ? 100 : xpPct,
                aptitude,
                aptitudeXp,
                atCap,
                specialized,
                tierRange: String(raw.tierRange || (specialized ? 'T1–T5' : 'T1–T3')),
                roleBonus: raw.bonus || raw.roleBonus || raw.professionBonus || null,
            };
            byCanonical.set(entry.canonId, entry);
        }

        const ordered = [];
        for (const canon of CANONICAL_SKILLS) {
            if (byCanonical.has(canon.id)) {
                ordered.push(byCanonical.get(canon.id));
                byCanonical.delete(canon.id);
            } else {
                ordered.push({
                    id: canon.id,
                    canonId: canon.id,
                    label: canon.label,
                    icon: resolveIconUrl(canon.icon),
                    level: 1,
                    levelCap: defaultCap,
                    yearLabel: defaultYearLabel,
                    xp: 0,
                    xpNext: 100,
                    xpPct: 0,
                    aptitude: 0,
                    aptitudeXp: 0,
                    atCap: false,
                    specialized: false,
                    tierRange: 'T1–T3',
                    roleBonus: null,
                });
            }
        }
        for (const extra of byCanonical.values()) ordered.push(extra);
        return ordered;
    }

    function normalizeDiscovered(payload) {
        const out = [];
        const stations = Array.isArray(payload?.stations)
            ? payload.stations
            : (Array.isArray(payload?.discoveredStations) ? payload.discoveredStations : []);
        const nodes = Array.isArray(payload?.discoveredNodes)
            ? payload.discoveredNodes
            : (Array.isArray(payload?.discoveredNodeIds)
                ? payload.discoveredNodeIds.map((id) => (typeof id === 'string' ? { id, label: id, kind: 'node' } : id))
                : []);
        const combined = Array.isArray(payload?.discovered) ? payload.discovered : [];

        const pushItem = (raw, fallbackKind) => {
            if (!raw || typeof raw !== 'object') return;
            const kind = String(raw.kind || fallbackKind || 'node').toLowerCase() === 'station' ? 'station' : 'node';
            const canon = findCanonicalSkill({ id: raw.skillId || raw.skill || raw.craft, name: raw.skillLabel || '' });
            const fee = Number(raw.feeGalleons ?? raw.fee ?? 0) || 0;
            const rawHub = String(raw.hub || raw.region || raw.location || raw.area || '').trim();
            const region = rawHub
                ? (rawHub.toLowerCase() === 'hogwarts' ? 'Hogwarts' : (rawHub.toLowerCase() === 'hogsmeade' ? 'Hogsmeade' : rawHub))
                : (fee > 0 ? 'Hogsmeade' : 'Hogwarts');
            const tierNum = Number(raw.tierMax ?? raw.maxTier ?? raw.tier ?? 1) || 1;
            const tierLabel = String(raw.tierLabel || (tierNum >= 3 ? 'T3–T5' : 'T1–T2'));
            const fallbackIcon = kind === 'station'
                ? (canon?.icon || 'UI_T_Category_Recipes.png')
                : (canon?.icon || 'UI_T_Category_Forage.png');
            out.push({
                id: String(raw.id ?? raw.stationId ?? raw.nodeId ?? raw.label ?? out.length),
                kind,
                skillId: String(raw.skillId || canon?.id || '').toLowerCase(),
                label: String(raw.label ?? raw.name ?? raw.id ?? 'Local Descoberto'),
                region,
                feeGalleons: fee,
                tierLabel,
                tierHigh: /T3|T4|T5/.test(tierLabel) || Number(raw.tier) >= 3,
                icon: resolveIconUrl(raw.icon, fallbackIcon),
                areaId: raw.areaId || 'Overland',
                position: raw.position || null,
            });
        };

        for (const s of stations) pushItem(s, 'station');
        for (const n of nodes) pushItem(n, 'node');
        for (const c of combined) pushItem(c, c?.kind || 'node');
        return out;
    }

    function formatBonusLabel(bonus) {
        if (!bonus) return '';
        if (typeof bonus === 'string') return bonus;
        const pct = Number(bonus.pct ?? bonus.percent ?? bonus.xpBonusPct ?? bonus.yieldBonusPct ?? 0);
        const label = String(bonus.label || bonus.role || bonus.profession || '');
        if (Number.isFinite(pct) && pct > 0) return label ? `${label} (+${pct}%)` : `Bônus (+${pct}%)`;
        return label;
    }

    function createIcon(src, className, alt = '') {
        const img = document.createElement('img');
        img.className = className;
        img.src = src;
        img.alt = alt;
        img.addEventListener('error', () => {
            console.warn('[lifeskills-tab] ícone falhou:', src);
            img.src = `${HL_ICON_BASE}UI_T_Category_Resources.png`;
        }, { once: true });
        return img;
    }

    function render(container, payload = {}, onAction = null) {
        if (!container) return;
        const isObject = Boolean(payload && typeof payload === 'object');
        const isEmpty = !isObject || Object.keys(payload).length === 0;
        const isFailed = isObject && payload.ok === false;

        if (isEmpty || isFailed) {
            const rootEl = el('section', 'ls-root');
            rootEl.setAttribute('aria-label', 'Ofícios e Mestrias');
            const hero = el('header', 'ls-hero');
            const heroCopy = el('div', 'ls-hero-copy');
            heroCopy.append(
                el('span', 'ls-eyebrow', 'Livro de Ofícios • Maestria Artesanal'),
                el('h2', 'ls-hero-title', 'Ofícios & Especializações'),
            );
            hero.appendChild(heroCopy);
            rootEl.appendChild(hero);

            const message = isFailed
                ? String(payload.reason || payload.message || 'Não foi possível carregar os dados de Ofícios no momento.')
                : 'Os dados de Ofícios ainda não foram recebidos. Feche e reabra o livro ou tente novamente em instantes.';
            if (isFailed) {
                console.warn('[lifeskills-tab] payload com ok: false:', payload.code || '', message);
            } else {
                console.warn('[lifeskills-tab] payload vazio ou inválido recebido em render().');
            }
            const emptyBox = el('div', 'ls-empty', message);
            emptyBox.setAttribute('role', 'status');
            rootEl.appendChild(emptyBox);

            container.innerHTML = '';
            container.appendChild(rootEl);
            return;
        }

        const safePayload = payload;
        const skills = normalizeSkills(safePayload);
        const discovered = normalizeDiscovered(safePayload);
        const maxSpecs = Math.max(1, Number(safePayload.maxTopSpecializations ?? safePayload.maxSpecializations ?? MAX_SPECIALIZATIONS) || MAX_SPECIALIZATIONS);
        const activeSpecsCount = skills.filter((s) => s.specialized).length;
        const globalRoleBonus = formatBonusLabel(safePayload.profession || safePayload.roleBonus || safePayload.professionBonus);
        const { academicYearLabel: yearLabel, yearCap } = resolveYearMeta(safePayload);

        const triggerAction = (actionId, data) => {
            if (typeof onAction === 'function') {
                onAction(actionId, data);
            }
        };

        const rerender = () => render(container, safePayload, onAction);

        const rootEl = el('section', 'ls-root');
        rootEl.setAttribute('aria-label', 'Ofícios e Mestrias');

        // ── Cabeçalho ──
        const hero = el('header', 'ls-hero');
        const heroCopy = el('div', 'ls-hero-copy');
        heroCopy.append(
            el('span', 'ls-eyebrow', 'Livro de Ofícios • Maestria Artesanal'),
            el('h2', 'ls-hero-title', 'Ofícios & Especializações'),
            el('p', 'ls-hero-sub', 'Evolua os 6 ofícios do mundo bruxo dentro do teto do seu ano escolar e acumule Aptitude após atingir o limite.'),
        );

        const metrics = el('div', 'ls-hero-metrics');

        // Chip: Especializações de Topo (X/2)
        const specChip = el('div', 'ls-metric-chip is-spec');
        specChip.appendChild(el('span', 'ls-metric-label', 'Especialização de Topo'));
        const specVal = el('div', 'ls-metric-val');
        const pips = el('span', 'ls-spec-pips');
        for (let i = 0; i < maxSpecs; i++) {
            const pip = el('span', `ls-spec-pip${i < activeSpecsCount ? ' is-filled' : ''}`);
            pips.appendChild(pip);
        }
        specVal.append(pips, el('span', '', `${activeSpecsCount}/${maxSpecs}`));
        specChip.append(
            specVal,
            el('span', 'ls-metric-sub', activeSpecsCount >= maxSpecs ? 'Limite ativo · troque se desejar' : 'Libera receitas T4–T5'),
        );

        // Chip: Teto do Ano Escolar
        const capChip = el('div', 'ls-metric-chip');
        capChip.append(
            el('span', 'ls-metric-label', 'Teto do Ano Escolar'),
            el('div', 'ls-metric-val', `Nv ${yearCap}`),
            el('span', 'ls-metric-sub', `${yearLabel} • XP extra gera Aptitude`),
        );

        // Chip: Bônus de Cargo / Profissão
        const bonusChip = el('div', 'ls-metric-chip');
        bonusChip.append(
            el('span', 'ls-metric-label', 'Bônus de Cargo'),
            el('div', 'ls-metric-val', globalRoleBonus || 'Nenhum ativo'),
            el('span', 'ls-metric-sub', globalRoleBonus ? 'Aplicado em XP / rendimento' : 'Sem modificador de profissão'),
        );

        metrics.append(specChip, capChip, bonusChip);
        hero.append(heroCopy, metrics);
        rootEl.appendChild(hero);

        if (uiState.feedback) {
            rootEl.appendChild(el('div', 'ls-feedback-bar', uiState.feedback));
        }

        // ── Grid dos 6 Cards de Ofício ──
        const grid = el('div', 'ls-skills-grid');
        skills.forEach((skill, idx) => {
            const card = el(
                'article',
                `ls-skill-card${skill.specialized ? ' is-specialized' : ''}${uiState.selectedSkillId === skill.canonId ? ' is-filtered' : ''}`,
            );
            card.style.setProperty('--ls-idx', String(idx));

            const top = el('div', 'ls-skill-top');
            const iconFrame = el('div', 'ls-icon-frame');
            iconFrame.appendChild(createIcon(skill.icon, 'ls-skill-icon', skill.label));

            const headCopy = el('div', 'ls-skill-head-copy');
            const nameRow = el('div', 'ls-skill-name-row');
            nameRow.append(
                el('h3', 'ls-skill-name', skill.label),
                el('span', 'ls-level-pill', `Nv ${skill.level}/${skill.levelCap}`),
            );
            const capNote = skill.atCap
                ? `Teto do ${skill.yearLabel} atingido`
                : `Teto do ${skill.yearLabel}: Nv ${skill.levelCap}`;
            headCopy.append(nameRow, el('div', 'ls-skill-cap-line', capNote));
            top.append(iconFrame, headCopy);
            card.appendChild(top);

            // Badges: Especialização, Aptitude, Tier, Bônus de cargo
            const badges = el('div', 'ls-badges-row');
            if (skill.specialized) {
                const b = el('span', 'ls-badge is-spec');
                b.append(el('span', 'ls-badge-dot'), el('span', '', 'Especialização de Topo'));
                badges.appendChild(b);
            }
            const tierBadge = el('span', `ls-badge ${skill.specialized ? 'is-tier-high' : 'is-tier-low'}`, skill.tierRange);
            badges.appendChild(tierBadge);
            if (skill.aptitude > 0 || skill.atCap || skill.aptitudeXp > 0) {
                const aptText = skill.aptitude > 0
                    ? `Aptitude +${skill.aptitude}`
                    : (skill.aptitudeXp > 0 ? `Aptitude (${skill.aptitudeXp} XP)` : 'Aptitude Ativa');
                badges.appendChild(el('span', 'ls-badge is-aptitude', aptText));
            }
            const bonusText = formatBonusLabel(skill.roleBonus);
            if (bonusText) {
                badges.appendChild(el('span', 'ls-badge is-bonus', bonusText));
            }
            card.appendChild(badges);

            // Barra de XP com shimmer dourado (GPU transform scaleX)
            const xpBlock = el('div', 'ls-xp-block');
            const xpMeta = el('div', 'ls-xp-meta');
            const xpLabel = skill.atCap
                ? `Pós-teto • ${skill.aptitudeXp} XP em Aptitude`
                : `${skill.xp} / ${skill.xpNext} XP`;
            xpMeta.append(
                el('span', '', xpLabel),
                el('span', 'ls-xp-pct', `${Math.round(skill.xpPct)}%`),
            );
            const xpTrack = el('div', 'ls-xp-track');
            xpTrack.setAttribute('role', 'progressbar');
            xpTrack.setAttribute('aria-valuemin', '0');
            xpTrack.setAttribute('aria-valuemax', '100');
            xpTrack.setAttribute('aria-valuenow', String(Math.round(skill.xpPct)));
            const xpFill = el('div', `ls-xp-fill${skill.atCap ? ' is-capped' : ''}`);
            xpFill.style.transform = `scaleX(${Math.max(0.02, Math.min(1, skill.xpPct / 100)).toFixed(4)})`;
            xpTrack.appendChild(xpFill);
            xpBlock.append(xpMeta, xpTrack);
            card.appendChild(xpBlock);

            // Rodapé com ações
            const footer = el('div', 'ls-card-footer');
            const specBtn = el(
                'button',
                `ls-btn ${skill.specialized ? 'is-active' : (activeSpecsCount < maxSpecs ? 'is-primary' : '')}`,
                skill.specialized
                    ? 'Trocar / Desativar'
                    : (activeSpecsCount >= maxSpecs ? 'Trocar Selo' : 'Ativar Especialização'),
            );
            specBtn.type = 'button';
            specBtn.addEventListener('click', () => {
                const nextEnable = !skill.specialized;
                if (!nextEnable) {
                    uiState.feedback = `Solicitada remoção de Especialização em ${skill.label}.`;
                    triggerAction('respec', { fromSkillId: skill.id, toSkillId: null, label: skill.label });
                } else if (activeSpecsCount >= maxSpecs) {
                    const firstActive = skills.find((s) => s.specialized && s.id !== skill.id);
                    uiState.feedback = `Solicitada troca de Especialização de Topo para ${skill.label} (máx. ${maxSpecs}).`;
                    triggerAction('respec', {
                        fromSkillId: firstActive?.id || null,
                        toSkillId: skill.id,
                        skillId: skill.id,
                        label: skill.label,
                    });
                } else {
                    uiState.feedback = `Solicitada ativação de Especialização em ${skill.label}.`;
                    triggerAction('specialize', {
                        skillId: skill.id,
                        label: skill.label,
                    });
                }
                rerender();
            });

            const filterBtn = el(
                'button',
                `ls-btn is-subtle${uiState.selectedSkillId === skill.canonId ? ' is-active' : ''}`,
                uiState.selectedSkillId === skill.canonId ? 'Mostrar Todos' : 'Estações',
            );
            filterBtn.type = 'button';
            filterBtn.addEventListener('click', () => {
                uiState.selectedSkillId = uiState.selectedSkillId === skill.canonId ? null : skill.canonId;
                rerender();
            });

            footer.append(specBtn, filterBtn);
            card.appendChild(footer);
            grid.appendChild(card);
        });
        rootEl.appendChild(grid);

        // ── Lista Compacta de Estações & Nós Descobertos ──
        const discSection = el('section', 'ls-discovered');
        const discHead = el('div', 'ls-disc-header');
        const discTitleWrap = el('div', 'ls-disc-title-wrap');
        const filteredDiscovered = discovered.filter((item) => {
            if (uiState.discoveredFilter !== 'all' && item.kind !== uiState.discoveredFilter) return false;
            if (uiState.selectedSkillId && item.skillId && item.skillId !== uiState.selectedSkillId) return false;
            return true;
        });

        discTitleWrap.append(
            el('span', 'ls-eyebrow', 'Cartografia de Campo'),
            el('h3', 'ls-disc-title', `Estações & Nós Descobertos (${filteredDiscovered.length})`),
        );

        const filterRow = el('div', 'ls-disc-filters');
        const filterDefs = [
            { id: 'all', label: 'Todos', icon: FILTER_ICONS.all },
            { id: 'station', label: 'Estações', icon: FILTER_ICONS.station },
            { id: 'node', label: 'Nós', icon: FILTER_ICONS.node },
        ];
        for (const f of filterDefs) {
            const chip = el('button', `ls-filter-chip${uiState.discoveredFilter === f.id ? ' is-active' : ''}`);
            chip.type = 'button';
            chip.append(createIcon(resolveIconUrl(f.icon), '', ''), el('span', '', f.label));
            chip.addEventListener('click', () => {
                uiState.discoveredFilter = f.id;
                rerender();
            });
            filterRow.appendChild(chip);
        }
        discHead.append(discTitleWrap, filterRow);
        discSection.appendChild(discHead);

        if (filteredDiscovered.length === 0) {
            discSection.appendChild(
                el(
                    'div',
                    'ls-empty',
                    uiState.selectedSkillId
                        ? 'Nenhuma estação ou nó descoberto para este filtro. Explore o castelo e as Terras Altas.'
                        : 'Nenhum ponto de coleta ou estação descoberto ainda. Interaja com mesas e recursos no mundo para registrá-los aqui.',
                ),
            );
        } else {
            const discGrid = el('div', 'ls-disc-grid');
            for (const item of filteredDiscovered) {
                const row = el('div', 'ls-disc-card');
                row.appendChild(createIcon(item.icon, 'ls-disc-icon', item.label));

                const info = el('div', 'ls-disc-info');
                const feeLabel = item.feeGalleons > 0 ? `${item.feeGalleons} G` : 'Livre (0 G)';
                info.append(
                    el('div', 'ls-disc-name', item.label),
                    el('div', 'ls-disc-meta', `${item.kind === 'station' ? 'Estação' : 'Nó'} · ${item.region} · ${feeLabel}`),
                );

                const actions = el('div', 'ls-disc-actions');
                actions.appendChild(el('span', `ls-badge ${item.tierHigh ? 'is-tier-high' : 'is-tier-low'}`, item.tierLabel));
                if (item.position) {
                    const wpBtn = el('button', 'ls-btn is-subtle', 'Marcar Rota');
                    wpBtn.type = 'button';
                    wpBtn.addEventListener('click', () => {
                        triggerAction('mark-route', {
                            id: item.id,
                            kind: item.kind,
                            label: item.label,
                            areaId: item.areaId,
                            position: item.position,
                        });
                    });
                    actions.appendChild(wpBtn);
                }
                row.append(info, actions);
                discGrid.appendChild(row);
            }
            discSection.appendChild(discGrid);
        }

        rootEl.appendChild(discSection);

        container.innerHTML = '';
        container.appendChild(rootEl);
    }

    root.ViccsLifeSkillsTab = {
        render,
        CANONICAL_SKILLS,
    };
}(typeof window !== 'undefined' ? window : globalThis));
