// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared ArcaneMP Ornaments (CEF DOM Helpers)
// Arquivo: ui/ornaments.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    function createCornerBracket(posClass) {
        const svg = svgEl('svg', {
            class: `frame-corner ${posClass}`,
            viewBox: '0 0 40 40',
            'aria-hidden': 'true',
        });
        svg.appendChild(svgEl('path', { d: 'M.75 40V.75H40', 'stroke-width': '1.5' }));
        svg.appendChild(svgEl('path', { d: 'M6 40V16Q6 6 16 6h24', opacity: '.55' }));
        svg.appendChild(svgEl('path', { d: 'M14 10l4 4-4 4-4-4z', fill: 'currentColor', stroke: 'none' }));
        return svg;
    }

    function injectFrameCorners(frameElement) {
        if (!frameElement) return;
        const positions = ['frame-corner-tl', 'frame-corner-tr', 'frame-corner-bl', 'frame-corner-br'];
        for (const pos of positions) {
            if (!frameElement.querySelector(`.${pos}`)) {
                frameElement.prepend(createCornerBracket(pos));
            }
        }
    }

    function createDivider(className) {
        const svg = svgEl('svg', {
            class: `divider ${className || ''}`.trim(),
            viewBox: '0 0 240 14',
            'aria-hidden': 'true',
        });
        svg.appendChild(svgEl('path', { d: 'M100 7H0M140 7h100' }));
        svg.appendChild(svgEl('path', {
            fill: 'currentColor',
            d: 'M104 7l4-4 4 4-4 4zM128 7l4-4 4 4-4 4z',
            opacity: '.6',
        }));
        svg.appendChild(svgEl('path', { d: 'M120 1l6 6-6 6-6-6z' }));
        return svg;
    }

    const VALID_HOUSE_EMBLEMS = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];
    const NEUTRAL_CREST_URL = 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png';

    function normalizeHouseTheme(house) {
        const normalized = String(house || '').trim().toLowerCase();
        return VALID_HOUSE_EMBLEMS.includes(normalized) ? normalized : 'gryffindor';
    }

    function applyHouseTheme(house) {
        const theme = normalizeHouseTheme(house);
        document.documentElement.setAttribute('data-house-theme', theme);
        return theme;
    }

    function getHouseEmblemUrl(house) {
        const normalized = String(house || '').trim().toLowerCase();
        if (VALID_HOUSE_EMBLEMS.includes(normalized)) {
            return `fw://resources/viccs-ui/ui/assets/emblemas/${normalized}.png`;
        }
        return NEUTRAL_CREST_URL;
    }

    function houseEmblemUrl(house) {
        applyHouseTheme(house);
        return getHouseEmblemUrl(house);
    }

    // ─── Dropdown Arcano Customizado (substitui popup branco do CEF OSR) ───

    let activePortal = null;
    let activeSelectEntry = null;
    let bodyObserverStarted = false;

    function closeSelectPortal() {
        if (activePortal) {
            activePortal.classList.add('hidden');
            activePortal.innerHTML = '';
        }
        if (activeSelectEntry) {
            activeSelectEntry.trigger.setAttribute('aria-expanded', 'false');
            activeSelectEntry.wrap.classList.remove('is-open');
            activeSelectEntry = null;
        }
    }

    function ensureSelectPortal() {
        if (!document?.body || typeof HTMLElement === 'undefined') return null;
        if (activePortal && document.body.contains(activePortal)) return activePortal;
        const el = document.createElement('div');
        el.id = 'viccs-select-portal';
        el.className = 'viccs-select-menu hidden';
        el.setAttribute('role', 'listbox');
        document.body.appendChild(el);

        document.addEventListener('pointerdown', (ev) => {
            if (!activeSelectEntry) return;
            const t = ev.target;
            if (el.contains(t) || activeSelectEntry.wrap.contains(t)) return;
            closeSelectPortal();
        }, true);

        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && activeSelectEntry) {
                ev.stopPropagation();
                closeSelectPortal();
            }
        }, true);

        global.addEventListener('resize', closeSelectPortal);
        document.addEventListener('scroll', (ev) => {
            if (activeSelectEntry && ev.target !== el) {
                closeSelectPortal();
            }
        }, true);

        activePortal = el;
        return el;
    }

    function resolveSelectLabel(select) {
        if (!select || !select.options) return '—';
        const idx = select.selectedIndex;
        if (idx >= 0 && select.options[idx]) {
            return select.options[idx].textContent || select.options[idx].label || select.options[idx].value || '—';
        }
        return select.options[0]?.textContent || '—';
    }

    function positionPortalForTrigger(portal, trigger) {
        const rect = trigger.getBoundingClientRect();
        const vh = global.innerHeight || 720;
        const vw = global.innerWidth || 1280;
        const maxH = Math.min(310, Math.max(140, vh - 32));
        const spaceBelow = vh - rect.bottom - 10;
        const spaceAbove = rect.top - 10;
        const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;

        const width = Math.max(rect.width, 190);
        const left = Math.max(8, Math.min(vw - width - 8, rect.left));
        portal.style.width = `${Math.round(width)}px`;
        portal.style.left = `${Math.round(left)}px`;
        portal.style.maxHeight = `${Math.round(Math.min(maxH, openUp ? spaceAbove : spaceBelow))}px`;

        if (openUp) {
            portal.style.top = 'auto';
            portal.style.bottom = `${Math.round(vh - rect.top + 4)}px`;
        } else {
            portal.style.bottom = 'auto';
            portal.style.top = `${Math.round(rect.bottom + 4)}px`;
        }
    }

    function openSelectPortal(entry) {
        const portal = ensureSelectPortal();
        if (!portal) return;

        if (activeSelectEntry === entry) {
            closeSelectPortal();
            return;
        }
        closeSelectPortal();

        const { select, trigger, wrap } = entry;
        if (select.disabled) return;

        portal.innerHTML = '';
        const appendOpt = (opt) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `viccs-select-option${opt.selected ? ' is-selected' : ''}`;
            btn.setAttribute('role', 'option');
            btn.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
            btn.disabled = Boolean(opt.disabled);
            btn.textContent = opt.textContent || opt.label || opt.value;
            btn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (opt.disabled) return;
                const changed = select.value !== opt.value;
                select.value = opt.value;
                entry.syncLabel();
                closeSelectPortal();
                if (changed) {
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                    select.dispatchEvent(new Event('input', { bubbles: true }));
                }
            });
            portal.appendChild(btn);
        };

        for (const child of Array.from(select.children || [])) {
            if (child.tagName === 'OPTGROUP') {
                const grp = document.createElement('div');
                grp.className = 'viccs-select-group';
                grp.textContent = child.label || 'Grupo';
                portal.appendChild(grp);
                for (const opt of Array.from(child.children || [])) {
                    if (opt.tagName === 'OPTION') appendOpt(opt);
                }
            } else if (child.tagName === 'OPTION') {
                appendOpt(child);
            }
        }

        if (portal.childElementCount === 0) {
            const empty = document.createElement('div');
            empty.className = 'viccs-select-empty';
            empty.textContent = 'Sem opções disponíveis';
            portal.appendChild(empty);
        }

        activeSelectEntry = entry;
        wrap.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        portal.classList.remove('hidden');
        positionPortalForTrigger(portal, trigger);

        const activeOpt = portal.querySelector('.is-selected');
        if (activeOpt && typeof activeOpt.scrollIntoView === 'function') {
            activeOpt.scrollIntoView({ block: 'nearest' });
        }
    }

    function enhanceSelectElement(select) {
        if (!select || select.tagName !== 'SELECT' || select.dataset?.viccsEnhanced === '1') return;
        if (typeof HTMLElement === 'undefined' || !select.parentNode) return;

        select.dataset.viccsEnhanced = '1';
        const wrap = document.createElement('div');
        const extraCls = String(select.className || '')
            .replace(/\barcane-select\b/g, '')
            .replace(/\bviccs-native-select\b/g, '')
            .trim();
        wrap.className = `viccs-select ${extraCls}`.trim();

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'viccs-select-trigger';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        if (select.getAttribute('aria-label')) {
            trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
        }

        const labelSpan = document.createElement('span');
        labelSpan.className = 'viccs-select-label';
        const arrowSpan = document.createElement('span');
        arrowSpan.className = 'viccs-select-arrow';
        arrowSpan.setAttribute('aria-hidden', 'true');
        arrowSpan.textContent = '▾';

        trigger.appendChild(labelSpan);
        trigger.appendChild(arrowSpan);

        select.parentNode.insertBefore(wrap, select);
        wrap.appendChild(select);
        wrap.appendChild(trigger);
        select.classList.add('viccs-native-select');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');

        const syncLabel = () => {
            labelSpan.textContent = resolveSelectLabel(select);
            trigger.disabled = Boolean(select.disabled);
        };

        const entry = { select, wrap, trigger, syncLabel };

        trigger.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            openSelectPortal(entry);
        });

        select.addEventListener('change', syncLabel);

        const protoDesc = Object.getOwnPropertyDescriptor(global.HTMLSelectElement.prototype, 'value');
        if (protoDesc && protoDesc.get && protoDesc.set) {
            try {
                Object.defineProperty(select, 'value', {
                    configurable: true,
                    get() {
                        return protoDesc.get.call(this);
                    },
                    set(val) {
                        protoDesc.set.call(this, val);
                        syncLabel();
                    },
                });
            } catch (_) {}
        }

        const idxDesc = Object.getOwnPropertyDescriptor(global.HTMLSelectElement.prototype, 'selectedIndex');
        if (idxDesc && idxDesc.get && idxDesc.set) {
            try {
                Object.defineProperty(select, 'selectedIndex', {
                    configurable: true,
                    get() {
                        return idxDesc.get.call(this);
                    },
                    set(val) {
                        idxDesc.set.call(this, val);
                        syncLabel();
                    },
                });
            } catch (_) {}
        }

        if (typeof global.MutationObserver === 'function') {
            const mo = new global.MutationObserver(() => syncLabel());
            mo.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
        }

        syncLabel();
    }

    function enhanceSelects(root) {
        if (typeof global.document === 'undefined' || typeof global.HTMLElement === 'undefined') return;
        const scope = root && typeof root.querySelectorAll === 'function' ? root : global.document;
        if (!scope || typeof scope.querySelectorAll !== 'function') return;
        for (const sel of Array.from(scope.querySelectorAll('select'))) {
            enhanceSelectElement(sel);
        }
        if (!bodyObserverStarted && global.document.body && typeof global.MutationObserver === 'function') {
            bodyObserverStarted = true;
            const bodyMo = new global.MutationObserver((mutations) => {
                for (const m of mutations) {
                    for (const node of Array.from(m.addedNodes || [])) {
                        if (node.nodeType !== 1) continue;
                        if (node.tagName === 'SELECT') enhanceSelectElement(node);
                        else if (typeof node.querySelectorAll === 'function') {
                            for (const nested of Array.from(node.querySelectorAll('select'))) {
                                enhanceSelectElement(nested);
                            }
                        }
                    }
                }
            });
            bodyMo.observe(global.document.body, { childList: true, subtree: true });
        }
    }

    if (typeof global.document !== 'undefined' && typeof global.HTMLElement !== 'undefined') {
        if (global.document.readyState === 'loading') {
            global.document.addEventListener('DOMContentLoaded', () => enhanceSelects(global.document));
        } else {
            enhanceSelects(global.document);
        }
    }

    global.ViccsOrnaments = Object.freeze({
        injectFrameCorners,
        attachCorners: injectFrameCorners,
        createDivider,
        applyHouseTheme,
        getHouseEmblemUrl,
        houseEmblemUrl,
        enhanceSelects,
        closeSelectPortal,
    });
})(window);

