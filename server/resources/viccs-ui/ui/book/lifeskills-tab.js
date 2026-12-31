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
            label: 'Corte de Madeira',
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

    const mountedViews = new WeakMap();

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

    function setImgSrcSafe(img, src) {
        if (!img || img.dataset?.rawSrc === src) return;
        img.dataset.rawSrc = src;
        img.src = src;
    }

    function ensureMountedView(container) {
        const existing = mountedViews.get(container);
        if (existing && existing.rootEl.parentNode === container) {
            return existing;
        }

        const rootEl = el('section', 'ls-root');
        rootEl.setAttribute('aria-label', 'Ofícios e Mestrias');

        // ── Cabeçalho persistente ──
        const hero = el('header', 'ls-hero');
        const heroCopy = el('div', 'ls-hero-copy');
        const heroSub = el('p', 'ls-hero-sub', 'Evolua os 6 ofícios do mundo bruxo dentro do teto do seu ano escolar e acumule Aptidão após atingir o limite.');
        heroCopy.append(
            el('span', 'ls-eyebrow', 'Livro de Ofícios • Maestria Artesanal'),
            el('h2', 'ls-hero-title', 'Ofícios & Especializações'),
            heroSub,
        );

        const metrics = el('div', 'ls-hero-metrics');

        const specChip = el('div', 'ls-metric-chip is-spec');
        specChip.appendChild(el('span', 'ls-metric-label', 'Especialização de Topo'));
        const specVal = el('div', 'ls-metric-val');
        const specPips = el('span', 'ls-spec-pips');
        const specText = el('span', '', '0/2');
        specVal.append(specPips, specText);
        const specSub = el('span', 'ls-metric-sub', 'Libera receitas T4–T5');
        specChip.append(specVal, specSub);

        const capChip = el('div', 'ls-metric-chip');
        const capVal = el('div', 'ls-metric-val', 'Nv 15');
        const capSub = el('span', 'ls-metric-sub', '1º Ano • XP extra gera Aptidão');
        capChip.append(el('span', 'ls-metric-label', 'Teto do Ano Escolar'), capVal, capSub);

        const bonusChip = el('div', 'ls-metric-chip');
        const bonusVal = el('div', 'ls-metric-val', 'Nenhum ativo');
        const bonusSub = el('span', 'ls-metric-sub', 'Sem modificador de profissão');
        bonusChip.append(el('span', 'ls-metric-label', 'Bônus de Cargo'), bonusVal, bonusSub);

        metrics.append(specChip, capChip, bonusChip);
        hero.append(heroCopy, metrics);

        const emptyBox = el('div', 'ls-empty');
        emptyBox.setAttribute('role', 'status');
        emptyBox.hidden = true;

        const feedbackBar = el('div', 'ls-feedback-bar');
        feedbackBar.hidden = true;

        const skillsGrid = el('div', 'ls-skills-grid');

        const discSection = el('section', 'ls-discovered');
        const discHead = el('div', 'ls-disc-header');
        const discTitleWrap = el('div', 'ls-disc-title-wrap');
        const discTitle = el('h3', 'ls-disc-title', 'Estações & Nós Descobertos (0)');
        discTitleWrap.append(el('span', 'ls-eyebrow', 'Cartografia de Campo'), discTitle);

        const filterRow = el('div', 'ls-disc-filters');
        const filterChips = new Map();
        const filterDefs = [
            { id: 'all', label: 'Todos', icon: FILTER_ICONS.all },
            { id: 'station', label: 'Estações', icon: FILTER_ICONS.station },
            { id: 'node', label: 'Nós', icon: FILTER_ICONS.node },
        ];
        const view = {
            rootEl,
            heroSub,
            metrics,
            specPips,
            specText,
            specSub,
            capVal,
            capSub,
            bonusVal,
            bonusSub,
            emptyBox,
            feedbackBar,
            skillsGrid,
            skillCards: new Map(),
            discSection,
            discTitle,
            filterChips,
            discEmpty: el('div', 'ls-empty'),
            discGrid: el('div', 'ls-disc-grid'),
            discRows: new Map(),
            latestPayload: null,
            latestOnAction: null,
            latestSkills: [],
            latestMaxSpecs: MAX_SPECIALIZATIONS,
            latestActiveSpecsCount: 0,
            rerender: () => render(container, view.latestPayload, view.latestOnAction),
            triggerAction: (actionId, data) => {
                if (typeof view.latestOnAction === 'function') {
                    view.latestOnAction(actionId, data);
                }
            },
        };

        for (const f of filterDefs) {
            const chip = el('button', 'ls-filter-chip');
            chip.type = 'button';
            chip.append(createIcon(resolveIconUrl(f.icon), '', ''), el('span', '', f.label));
            chip.addEventListener('click', () => {
                if (uiState.discoveredFilter === f.id) return;
                uiState.discoveredFilter = f.id;
                view.rerender();
            });
            filterRow.appendChild(chip);
            filterChips.set(f.id, chip);
        }

        discHead.append(discTitleWrap, filterRow);
        discSection.append(discHead, view.discEmpty, view.discGrid);

        rootEl.append(hero, emptyBox, feedbackBar, skillsGrid, discSection);

        if (container.firstChild) container.replaceChildren(rootEl);
        else container.appendChild(rootEl);

        mountedViews.set(container, view);
        return view;
    }

    function createSkillCardNode(view, key) {
        const card = el('article', 'ls-skill-card');
        card.dataset.skillKey = key;

        const top = el('div', 'ls-skill-top');
        const iconFrame = el('div', 'ls-icon-frame');
        const iconImg = createIcon(`${HL_ICON_BASE}UI_T_Category_Resources.png`, 'ls-skill-icon', '');
        iconImg.dataset.rawSrc = '';
        iconFrame.appendChild(iconImg);

        const headCopy = el('div', 'ls-skill-head-copy');
        const nameRow = el('div', 'ls-skill-name-row');
        const nameEl = el('h3', 'ls-skill-name', '');
        const levelPill = el('span', 'ls-level-pill', '');
        nameRow.append(nameEl, levelPill);
        const capLine = el('div', 'ls-skill-cap-line', '');
        headCopy.append(nameRow, capLine);
        top.append(iconFrame, headCopy);

        const badgesRow = el('div', 'ls-badges-row');

        const xpBlock = el('div', 'ls-xp-block');
        const xpMeta = el('div', 'ls-xp-meta');
        const xpText = el('span', '', '');
        const xpPct = el('span', 'ls-xp-pct', '0%');
        xpMeta.append(xpText, xpPct);
        const xpTrack = el('div', 'ls-xp-track');
        xpTrack.setAttribute('role', 'progressbar');
        xpTrack.setAttribute('aria-valuemin', '0');
        xpTrack.setAttribute('aria-valuemax', '100');
        const xpFill = el('div', 'ls-xp-fill');
        xpTrack.appendChild(xpFill);
        xpBlock.append(xpMeta, xpTrack);

        const footer = el('div', 'ls-card-footer');
        const specBtn = el('button', 'ls-btn', '');
        specBtn.type = 'button';
        const filterBtn = el('button', 'ls-btn is-subtle', 'Estações');
        filterBtn.type = 'button';
        footer.append(specBtn, filterBtn);

        card.append(top, badgesRow, xpBlock, footer);

        const ref = {
            card,
            iconImg,
            nameEl,
            levelPill,
            capLine,
            badgesRow,
            badgesSig: '',
            xpText,
            xpPct,
            xpTrack,
            xpFill,
            specBtn,
            filterBtn,
            skill: null,
        };

        specBtn.addEventListener('click', () => {
            const skill = ref.skill;
            if (!skill) return;
            const maxSpecs = view.latestMaxSpecs;
            const activeSpecsCount = view.latestActiveSpecsCount;
            const nextEnable = !skill.specialized;
            if (!nextEnable) {
                uiState.feedback = `Solicitada remoção de Especialização em ${skill.label}.`;
                view.triggerAction('respec', { fromSkillId: skill.id, toSkillId: null, label: skill.label });
            } else if (activeSpecsCount >= maxSpecs) {
                const firstActive = view.latestSkills.find((s) => s.specialized && s.id !== skill.id);
                uiState.feedback = `Solicitada troca de Especialização de Topo para ${skill.label} (máx. ${maxSpecs}).`;
                view.triggerAction('respec', {
                    fromSkillId: firstActive?.id || null,
                    toSkillId: skill.id,
                    skillId: skill.id,
                    label: skill.label,
                });
            } else {
                uiState.feedback = `Solicitada ativação de Especialização em ${skill.label}.`;
                view.triggerAction('specialize', {
                    skillId: skill.id,
                    label: skill.label,
                });
            }
            view.rerender();
        });

        filterBtn.addEventListener('click', () => {
            const skill = ref.skill;
            if (!skill) return;
            uiState.selectedSkillId = uiState.selectedSkillId === skill.canonId ? null : skill.canonId;
            view.rerender();
        });

        return ref;
    }

    function updateSkillBadges(ref, skill) {
        const badgeSpecs = [];
        if (skill.specialized) badgeSpecs.push({ cls: 'ls-badge is-spec', text: 'Especialização de Topo', dot: true });
        badgeSpecs.push({ cls: `ls-badge ${skill.specialized ? 'is-tier-high' : 'is-tier-low'}`, text: skill.tierRange });
        if (skill.aptitude > 0 || skill.atCap || skill.aptitudeXp > 0) {
            const aptText = skill.aptitude > 0
                ? `Aptidão +${skill.aptitude}`
                : (skill.aptitudeXp > 0 ? `Aptidão (${skill.aptitudeXp} XP)` : 'Aptidão Ativa');
            badgeSpecs.push({ cls: 'ls-badge is-aptitude', text: aptText });
        }
        const bonusText = formatBonusLabel(skill.roleBonus);
        if (bonusText) badgeSpecs.push({ cls: 'ls-badge is-bonus', text: bonusText });

        const sig = badgeSpecs.map((b) => `${b.cls}:${b.text}:${b.dot ? 1 : 0}`).join('|');
        if (sig === ref.badgesSig) return;
        ref.badgesSig = sig;
        const nodes = badgeSpecs.map((spec) => {
            const badge = el('span', spec.cls, spec.dot ? '' : spec.text);
            if (spec.dot) badge.append(el('span', 'ls-badge-dot'), el('span', '', spec.text));
            return badge;
        });
        ref.badgesRow.replaceChildren(...nodes);
    }

    function createDiscRowNode(view, key) {
        const row = el('div', 'ls-disc-card');
        row.dataset.discKey = key;
        const iconImg = createIcon(`${HL_ICON_BASE}UI_T_Category_Resources.png`, 'ls-disc-icon', '');
        iconImg.dataset.rawSrc = '';

        const info = el('div', 'ls-disc-info');
        const nameEl = el('div', 'ls-disc-name', '');
        const metaEl = el('div', 'ls-disc-meta', '');
        info.append(nameEl, metaEl);

        const actions = el('div', 'ls-disc-actions');
        const tierBadge = el('span', 'ls-badge is-tier-low', 'T1–T2');
        const wpBtn = el('button', 'ls-btn is-subtle', 'Marcar Rota');
        wpBtn.type = 'button';
        actions.append(tierBadge, wpBtn);

        row.append(iconImg, info, actions);

        const ref = { row, iconImg, nameEl, metaEl, tierBadge, wpBtn, item: null };
        wpBtn.addEventListener('click', () => {
            const item = ref.item;
            if (!item?.position) return;
            view.triggerAction('mark-route', {
                id: item.id,
                kind: item.kind,
                label: item.label,
                areaId: item.areaId,
                position: item.position,
            });
        });
        return ref;
    }

    function render(container, payload = {}, onAction = null) {
        if (!container) return;
        const view = ensureMountedView(container);
        view.latestPayload = payload;
        view.latestOnAction = onAction;

        const isObject = Boolean(payload && typeof payload === 'object');
        const isEmpty = !isObject || Object.keys(payload).length === 0;
        const isFailed = isObject && payload.ok === false;

        if (isEmpty || isFailed) {
            const message = isFailed
                ? String(payload.reason || payload.message || 'Não foi possível carregar os dados de Ofícios no momento.')
                : 'Os dados de Ofícios ainda não foram recebidos. Feche e reabra o livro ou tente novamente em instantes.';
            if (isFailed) {
                console.warn('[lifeskills-tab] payload com ok: false:', payload.code || '', message);
            } else {
                console.warn('[lifeskills-tab] payload vazio ou inválido recebido em render().');
            }
            view.heroSub.hidden = true;
            view.metrics.hidden = true;
            view.feedbackBar.hidden = true;
            view.skillsGrid.hidden = true;
            view.discSection.hidden = true;
            view.emptyBox.textContent = message;
            view.emptyBox.hidden = false;
            return;
        }

        view.heroSub.hidden = false;
        view.metrics.hidden = false;
        view.emptyBox.hidden = true;
        view.skillsGrid.hidden = false;
        view.discSection.hidden = false;

        const safePayload = payload;
        const skills = normalizeSkills(safePayload);
        const discovered = normalizeDiscovered(safePayload);
        const maxSpecs = Math.max(1, Number(safePayload.maxTopSpecializations ?? safePayload.maxSpecializations ?? MAX_SPECIALIZATIONS) || MAX_SPECIALIZATIONS);
        const activeSpecsCount = skills.filter((s) => s.specialized).length;
        const globalRoleBonus = formatBonusLabel(safePayload.profession || safePayload.roleBonus || safePayload.professionBonus);
        const { academicYearLabel: yearLabel, yearCap } = resolveYearMeta(safePayload);

        view.latestSkills = skills;
        view.latestMaxSpecs = maxSpecs;
        view.latestActiveSpecsCount = activeSpecsCount;

        // ── Métricas do cabeçalho in-place ──
        if (view.specPips.childElementCount !== maxSpecs) {
            const pips = [];
            for (let i = 0; i < maxSpecs; i++) pips.push(el('span', 'ls-spec-pip'));
            view.specPips.replaceChildren(...pips);
        }
        [...view.specPips.children].forEach((pip, i) => {
            pip.classList.toggle('is-filled', i < activeSpecsCount);
        });
        view.specText.textContent = `${activeSpecsCount}/${maxSpecs}`;
        view.specSub.textContent = activeSpecsCount >= maxSpecs ? 'Limite ativo · troque se desejar' : 'Libera receitas T4–T5';
        view.capVal.textContent = `Nv ${yearCap}`;
        view.capSub.textContent = `${yearLabel} • XP extra gera Aptidão`;
        view.bonusVal.textContent = globalRoleBonus || 'Nenhum ativo';
        view.bonusSub.textContent = globalRoleBonus ? 'Aplicado em XP / rendimento' : 'Sem modificador de profissão';

        if (uiState.feedback) {
            view.feedbackBar.textContent = uiState.feedback;
            view.feedbackBar.hidden = false;
        } else {
            view.feedbackBar.hidden = true;
        }

        // ── Reconciliação in-place dos 6 Cards de Ofício (sem destruir <img>) ──
        const liveSkillKeys = new Set();
        skills.forEach((skill, idx) => {
            const key = skill.canonId;
            liveSkillKeys.add(key);
            let ref = view.skillCards.get(key);
            if (!ref) {
                ref = createSkillCardNode(view, key);
                view.skillCards.set(key, ref);
            }
            ref.skill = skill;
            ref.card.style.setProperty('--ls-idx', String(idx));
            ref.card.classList.toggle('is-specialized', skill.specialized);
            ref.card.classList.toggle('is-filtered', uiState.selectedSkillId === skill.canonId);

            setImgSrcSafe(ref.iconImg, skill.icon);
            if (ref.iconImg.alt !== skill.label) ref.iconImg.alt = skill.label;
            ref.nameEl.textContent = skill.label;
            ref.levelPill.textContent = `Nv ${skill.level}/${skill.levelCap}`;
            ref.capLine.textContent = skill.atCap
                ? `Teto do ${skill.yearLabel} atingido`
                : `Teto do ${skill.yearLabel}: Nv ${skill.levelCap}`;

            updateSkillBadges(ref, skill);

            const roundedPct = Math.round(skill.xpPct);
            ref.xpText.textContent = skill.atCap
                ? `Pós-teto • ${skill.aptitudeXp} XP em Aptidão`
                : `${skill.xp} / ${skill.xpNext} XP`;
            ref.xpPct.textContent = `${roundedPct}%`;
            ref.xpTrack.setAttribute('aria-valuenow', String(roundedPct));
            ref.xpFill.classList.toggle('is-capped', skill.atCap);
            ref.xpFill.style.transform = `scaleX(${Math.max(0.02, Math.min(1, skill.xpPct / 100)).toFixed(4)})`;

            ref.specBtn.className = `ls-btn ${skill.specialized ? 'is-active' : (activeSpecsCount < maxSpecs ? 'is-primary' : '')}`.trim();
            ref.specBtn.textContent = skill.specialized
                ? 'Trocar / Desativar'
                : (activeSpecsCount >= maxSpecs ? 'Trocar Selo' : 'Ativar Especialização');

            const isSelected = uiState.selectedSkillId === skill.canonId;
            ref.filterBtn.className = `ls-btn is-subtle${isSelected ? ' is-active' : ''}`;
            ref.filterBtn.textContent = isSelected ? 'Mostrar Todos' : 'Estações';

            if (view.skillsGrid.children[idx] !== ref.card) {
                view.skillsGrid.insertBefore(ref.card, view.skillsGrid.children[idx] || null);
            }
        });
        for (const [key, ref] of view.skillCards.entries()) {
            if (!liveSkillKeys.has(key)) {
                ref.card.remove();
                view.skillCards.delete(key);
            }
        }

        // ── Reconciliação in-place de Estações & Nós Descobertos ──
        for (const [fId, chip] of view.filterChips.entries()) {
            chip.classList.toggle('is-active', uiState.discoveredFilter === fId);
        }

        let visibleCount = 0;
        const liveDiscKeys = new Set();
        discovered.forEach((item) => {
            const key = `${item.kind}:${item.id}`;
            liveDiscKeys.add(key);
            const matchesFilter = (uiState.discoveredFilter === 'all' || item.kind === uiState.discoveredFilter)
                && (!uiState.selectedSkillId || !item.skillId || item.skillId === uiState.selectedSkillId);
            if (matchesFilter) visibleCount++;

            let ref = view.discRows.get(key);
            if (!ref) {
                ref = createDiscRowNode(view, key);
                view.discRows.set(key, ref);
                view.discGrid.appendChild(ref.row);
            }
            ref.item = item;
            ref.row.hidden = !matchesFilter;
            setImgSrcSafe(ref.iconImg, item.icon);
            if (ref.iconImg.alt !== item.label) ref.iconImg.alt = item.label;
            ref.nameEl.textContent = item.label;
            const feeLabel = item.feeGalleons > 0 ? `${item.feeGalleons} G` : 'Livre (0 G)';
            ref.metaEl.textContent = `${item.kind === 'station' ? 'Estação' : 'Nó'} · ${item.region} · ${feeLabel}`;
            ref.tierBadge.className = `ls-badge ${item.tierHigh ? 'is-tier-high' : 'is-tier-low'}`;
            ref.tierBadge.textContent = item.tierLabel;
            ref.wpBtn.hidden = !item.position;
        });
        for (const [key, ref] of view.discRows.entries()) {
            if (!liveDiscKeys.has(key)) {
                ref.row.remove();
                view.discRows.delete(key);
            }
        }

        view.discTitle.textContent = `Estações & Nós Descobertos (${visibleCount})`;
        if (visibleCount === 0) {
            view.discEmpty.textContent = uiState.selectedSkillId
                ? 'Nenhuma estação ou nó descoberto para este filtro. Explore o castelo e as Terras Altas.'
                : 'Nenhum ponto de coleta ou estação descoberto ainda. Interaja com mesas e recursos no mundo para registrá-los aqui.';
            view.discEmpty.hidden = false;
            view.discGrid.hidden = true;
        } else {
            view.discEmpty.hidden = true;
            view.discGrid.hidden = false;
        }
    }

    root.ViccsLifeSkillsTab = {
        render,
        CANONICAL_SKILLS,
    };
}(typeof window !== 'undefined' ? window : globalThis));
