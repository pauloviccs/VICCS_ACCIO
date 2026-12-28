// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Menu Radial no TAB (Controlador Cliente)
// Arquivo: client/radial-controller.js
//
// Compatível com Node (`module.exports`) para testes unitários e
// com o runtime V8 do cliente ArcaneMP (via Global ou require).
// ═══════════════════════════════════════════════════════════════

(function (root) {
    'use strict';

    const RADIAL_TOTAL_SLOTS = 8;
    const RADIAL_DEFAULT_DEADZONE_PX = 68;

    function resolveSegmentFromPoint(dx, dy, deadzonePx = RADIAL_DEFAULT_DEADZONE_PX, slotCount = RADIAL_TOTAL_SLOTS) {
        const x = Number(dx) || 0;
        const y = Number(dy) || 0;
        const dist = Math.hypot(x, y);
        if (dist < Math.max(12, Number(deadzonePx) || RADIAL_DEFAULT_DEADZONE_PX)) {
            return null;
        }
        // Slot 1 no topo (12h), seguindo sentido horário (1..8)
        const degFromRight = (Math.atan2(y, x) * 180) / Math.PI;
        const step = 360 / slotCount;
        const degFromTop = (degFromRight + 90 + 360 + step / 2) % 360;
        const idx = Math.floor(degFromTop / step);
        return Math.max(1, Math.min(slotCount, idx + 1));
    }

    function readNativeBroomState(broomGlobal) {
        if (!broomGlobal || typeof broomGlobal !== 'object') {
            return {
                apiAvailable: false,
                equipped: false,
                mounted: false,
                canMount: false,
                canDismount: false,
                reason: 'broom_api_unavailable',
                subtitle: 'Vassoura indisponível neste cliente',
            };
        }
        let equipped = false;
        let mounted = false;
        let canMount = false;
        let canDismount = false;
        try { equipped = broomGlobal.isEquipped?.() === true; } catch (_) {}
        try { mounted = broomGlobal.isMounted?.() === true; } catch (_) {}
        try {
            const cm = broomGlobal.canMount?.(true);
            canMount = cm === true || (cm === null && equipped);
        } catch (_) {
            canMount = equipped;
        }
        try { canDismount = broomGlobal.canDismount?.() === true; } catch (_) { canDismount = mounted; }
        let subtitle = 'Nenhuma vassoura equipada';
        let reason = null;
        if (mounted) {
            subtitle = 'Desmontar da vassoura';
        } else if (equipped) {
            subtitle = canMount ? 'Montar na vassoura' : 'Vassoura indisponível aqui';
            if (!canMount) reason = 'broom_cannot_mount';
        } else {
            reason = 'broom_not_equipped';
        }
        return {
            apiAvailable: true,
            equipped,
            mounted,
            canMount,
            canDismount,
            available: mounted || equipped,
            reason,
            subtitle,
        };
    }

    function readNativeMountState(flyingMountGlobal, groundMountGlobal) {
        const hasFlying = Boolean(flyingMountGlobal && typeof flyingMountGlobal === 'object');
        const hasGround = Boolean(groundMountGlobal && typeof groundMountGlobal === 'object');
        if (!hasFlying && !hasGround) {
            return {
                apiAvailable: false,
                family: null,
                equipped: false,
                mounted: false,
                summoning: false,
                available: false,
                reason: 'mount_api_unavailable',
                label: 'Montaria',
                subtitle: 'Montaria indisponível neste cliente',
            };
        }

        const probe = (api, family, label) => {
            if (!api) return { family, label, equipped: false, mounted: false, summoning: false };
            let equipped = false;
            let mounted = false;
            let summoning = false;
            try { equipped = api.isEquipped?.() === true; } catch (_) {}
            try { mounted = api.isMounted?.() === true; } catch (_) {}
            try { summoning = api.summoning?.() === true; } catch (_) {}
            return { family, label, equipped, mounted, summoning };
        };

        const flying = probe(flyingMountGlobal, 'flying', 'Montaria Alada');
        const ground = probe(groundMountGlobal, 'ground', 'Montaria Terrestre');

        const active = flying.mounted || flying.summoning
            ? flying
            : (ground.mounted || ground.summoning
                ? ground
                : (flying.equipped
                    ? flying
                    : (ground.equipped ? ground : null)));

        if (!active) {
            return {
                apiAvailable: true,
                family: null,
                equipped: false,
                mounted: false,
                summoning: false,
                available: false,
                reason: 'mount_not_equipped',
                label: 'Montaria',
                subtitle: 'Nenhuma montaria equipada',
            };
        }

        const subtitle = active.mounted
            ? `Desmontar (${active.label})`
            : (active.summoning ? 'Invocando montaria...' : `Invocar ${active.label}`);
        return {
            apiAvailable: true,
            family: active.family,
            equipped: active.equipped,
            mounted: active.mounted,
            summoning: active.summoning,
            available: true,
            reason: null,
            label: active.label,
            subtitle,
        };
    }

    function executeLocalFixedSlot(slot, deps = {}) {
        const s = Math.trunc(Number(slot));
        if (s === 1) {
            if (typeof deps.toggleWand !== 'function') {
                return { ok: false, kind: 'wand', reason: 'wand_contract_unavailable' };
            }
            const ok = deps.toggleWand();
            return { ok: ok !== false, kind: 'wand', reason: ok === false ? 'wand_toggle_blocked' : 'ok' };
        }

        if (s === 2) {
            const broom = deps.broom || null;
            const st = readNativeBroomState(broom);
            if (!st.apiAvailable) {
                return { ok: false, kind: 'broom', reason: 'broom_api_unavailable', message: st.subtitle };
            }
            if (st.mounted) {
                if (typeof broom.dismount !== 'function') {
                    return { ok: false, kind: 'broom', reason: 'broom_dismount_unavailable', message: 'Desmontar indisponível.' };
                }
                const res = Boolean(broom.dismount(true));
                return { ok: res, kind: 'broom', action: 'dismount', reason: res ? 'ok' : 'broom_dismount_refused' };
            }
            if (!st.equipped) {
                return { ok: false, kind: 'broom', reason: 'broom_not_equipped', message: 'Nenhuma vassoura equipada.' };
            }
            if (typeof broom.mount !== 'function') {
                return { ok: false, kind: 'broom', reason: 'broom_mount_unavailable', message: 'Montar indisponível.' };
            }
            const res = broom.mount();
            const ok = res !== false;
            return { ok, kind: 'broom', action: 'mount', reason: ok ? 'ok' : 'broom_mount_refused' };
        }

        if (s === 3) {
            const flying = deps.flyingMount || null;
            const ground = deps.groundMount || null;
            const st = readNativeMountState(flying, ground);
            if (!st.apiAvailable) {
                return { ok: false, kind: 'mount', reason: 'mount_api_unavailable', message: st.subtitle };
            }
            if (!st.family) {
                return { ok: false, kind: 'mount', reason: 'mount_not_equipped', message: 'Nenhuma montaria equipada.' };
            }
            const api = st.family === 'flying' ? flying : ground;
            if (st.mounted) {
                if (typeof api.dismount !== 'function') {
                    return { ok: false, kind: 'mount', reason: 'mount_dismount_unavailable' };
                }
                const ok = api.dismount() !== false;
                return { ok, kind: 'mount', family: st.family, action: 'dismount', reason: ok ? 'ok' : 'mount_dismount_refused' };
            }
            if (!st.equipped) {
                return { ok: false, kind: 'mount', reason: 'mount_not_equipped', message: 'Nenhuma montaria equipada.' };
            }
            if (typeof api.mount !== 'function') {
                return { ok: false, kind: 'mount', reason: 'mount_mount_unavailable' };
            }
            const ok = api.mount({ transition: true }) !== false;
            return { ok, kind: 'mount', family: st.family, action: 'mount', reason: ok ? 'ok' : 'mount_mount_refused' };
        }

        return { ok: false, kind: 'unknown', reason: 'invalid_fixed_slot' };
    }

    function createRadialController(deps = {}) {
        const canOpenFn = typeof deps.canOpen === 'function' ? deps.canOpen : () => true;
        const onStateChange = typeof deps.onStateChange === 'function' ? deps.onStateChange : () => {};
        const onRequestUse = typeof deps.onRequestUse === 'function' ? deps.onRequestUse : () => {};
        const onCancel = typeof deps.onCancel === 'function' ? deps.onCancel : () => {};
        const onRequestState = typeof deps.onRequestState === 'function' ? deps.onRequestState : () => {};
        const readFixedState = typeof deps.readFixedState === 'function' ? deps.readFixedState : () => ({});

        let open = false;
        let selectedSlot = null;
        let serverState = { slots: [] };

        function enrichSlots() {
            const fixed = readFixedState() || {};
            const rawSlots = Array.isArray(serverState?.slots) && serverState.slots.length === RADIAL_TOTAL_SLOTS
                ? serverState.slots
                : Array.from({ length: RADIAL_TOTAL_SLOTS }, (_, i) => ({
                    slot: i + 1,
                    kind: i === 0 ? 'wand' : (i === 1 ? 'broom' : (i === 2 ? 'mount' : 'empty')),
                    fixed: i < 3,
                    label: i === 0 ? 'Varinha' : (i === 1 ? 'Vassoura' : (i === 2 ? 'Montaria' : 'Slot vazio')),
                    subtitle: i >= 3 ? 'Abra o Inventário (I) para equipar' : '',
                    available: i === 0,
                    amount: i >= 3 ? 0 : null,
                }));

            return rawSlots.map((slot) => {
                if (!slot) return slot;
                if (slot.slot === 1 && slot.kind === 'wand') {
                    const equipped = fixed.wandEquipped !== undefined ? Boolean(fixed.wandEquipped) : Boolean(slot.equipped);
                    const manaLocked = fixed.wandManaLocked !== undefined ? Boolean(fixed.wandManaLocked) : Boolean(slot.manaLocked);
                    return {
                        ...slot,
                        equipped,
                        manaLocked,
                        available: true,
                        subtitle: manaLocked ? 'Mana esgotada' : (equipped ? 'Guardar varinha' : 'Sacar varinha'),
                    };
                }
                if (slot.slot === 2 && slot.kind === 'broom' && fixed.broom) {
                    const b = fixed.broom;
                    return {
                        ...slot,
                        apiAvailable: b.apiAvailable,
                        mounted: Boolean(b.mounted),
                        equipped: Boolean(b.equipped),
                        available: Boolean(b.apiAvailable && (b.mounted || b.equipped)),
                        subtitle: b.subtitle || slot.subtitle,
                        disabledReason: b.reason || null,
                    };
                }
                if (slot.slot === 3 && slot.kind === 'mount' && fixed.mount) {
                    const m = fixed.mount;
                    return {
                        ...slot,
                        apiAvailable: m.apiAvailable,
                        family: m.family,
                        mounted: Boolean(m.mounted),
                        equipped: Boolean(m.equipped),
                        label: m.label || slot.label,
                        available: Boolean(m.apiAvailable && (m.mounted || m.equipped)),
                        subtitle: m.subtitle || slot.subtitle,
                        disabledReason: m.reason || null,
                    };
                }
                return { ...slot };
            });
        }

        function snapshot() {
            return {
                open,
                selectedSlot,
                slots: enrichSlots(),
            };
        }

        function emit() {
            onStateChange(snapshot());
        }

        function openRadial() {
            if (open) return true;
            if (!canOpenFn()) return false;
            open = true;
            selectedSlot = null;
            try { onRequestState(); } catch (_) {}
            emit();
            return true;
        }

        function setSelectedSlot(slot) {
            if (!open) return false;
            const n = slot === null || slot === undefined ? null : Math.trunc(Number(slot));
            const next = n !== null && Number.isInteger(n) && n >= 1 && n <= RADIAL_TOTAL_SLOTS ? n : null;
            if (next === selectedSlot) return true;
            selectedSlot = next;
            emit();
            return true;
        }

        function cancel(reason = 'cancel') {
            if (!open) return false;
            open = false;
            selectedSlot = null;
            emit();
            onCancel(reason);
            return true;
        }

        function release() {
            if (!open) return { action: 'noop', slot: null };
            const chosen = selectedSlot;
            open = false;
            selectedSlot = null;
            emit();
            if (chosen === null) {
                onCancel('release_center');
                return { action: 'cancel', slot: null };
            }
            onRequestUse(chosen);
            return { action: 'use', slot: chosen };
        }

        function selectByNumber(num) {
            if (!open) return { action: 'ignored', slot: null };
            const n = Math.trunc(Number(num));
            if (!Number.isInteger(n) || n < 1 || n > RADIAL_TOTAL_SLOTS) {
                return { action: 'ignored', slot: null };
            }
            selectedSlot = n;
            open = false;
            selectedSlot = null;
            emit();
            onRequestUse(n);
            return { action: 'use', slot: n };
        }

        function applyServerState(nextState) {
            if (!nextState || typeof nextState !== 'object') return;
            serverState = nextState;
            if (open) emit();
        }

        return Object.freeze({
            open: openRadial,
            cancel,
            release,
            setSelectedSlot,
            selectByNumber,
            applyServerState,
            snapshot,
            isOpen: () => open,
            getSelectedSlot: () => selectedSlot,
        });
    }

    const api = Object.freeze({
        RADIAL_TOTAL_SLOTS,
        RADIAL_DEFAULT_DEADZONE_PX,
        resolveSegmentFromPoint,
        readNativeBroomState,
        readNativeMountState,
        executeLocalFixedSlot,
        createRadialController,
    });

    if (root) root.ViccsRadialController = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);

