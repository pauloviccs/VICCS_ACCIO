// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Accio + Protego Dedicated Repro Logger
// Arquivo: server/accio-protego-repro.js
// Descrição: Telemetria estruturada sob demanda para reproduzir
//            inconsistências de Accio/Protego (SEM patch no escuro!).
//            Desligada por padrão; ativar via ACCIO_PROTEGO_REPRO=1
//            ou comando staff.
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_BUFFER_SIZE = 200;

function createAccioProtegoRepro({
    enabled = undefined,
    env = typeof process !== 'undefined' ? process.env : {},
    maxEntries = DEFAULT_BUFFER_SIZE,
    logger = null,
    now = () => Date.now(),
} = {}) {
    let active = enabled !== undefined
        ? Boolean(enabled)
        : String(env?.ACCIO_PROTEGO_REPRO || '').trim() === '1';
    const capacity = Math.max(16, Math.trunc(Number(maxEntries) || DEFAULT_BUFFER_SIZE));
    const buffer = [];

    function push(entry) {
        buffer.push(entry);
        if (buffer.length > capacity) {
            buffer.splice(0, buffer.length - capacity);
        }
    }

    function record(raw = {}) {
        if (!active) return null;
        const hpBefore = Number.isFinite(Number(raw.hpBefore)) ? Number(raw.hpBefore) : null;
        const hpAfter = Number.isFinite(Number(raw.hpAfter)) ? Number(raw.hpAfter) : null;
        const entry = {
            timestamp: Number(raw.timestamp) || now(),
            kind: String(raw.kind || 'event'),
            spell: raw.spell ? String(raw.spell) : null,
            casterId: raw.casterId !== undefined && raw.casterId !== null ? Number(raw.casterId) : null,
            npcId: raw.npcId !== undefined && raw.npcId !== null ? String(raw.npcId) : null,
            templateName: raw.templateName ? String(raw.templateName) : null,
            shield: raw.shield === 'on' || raw.shield === true
                ? 'on'
                : (raw.shield === 'off' || raw.shield === false ? 'off' : null),
            hpBefore,
            hpAfter,
            hpDelta: hpBefore !== null && hpAfter !== null ? Math.round((hpAfter - hpBefore) * 100) / 100 : null,
            copyHidden: raw.copyHidden === true,
            demoted: raw.demoted === true,
            extra: raw.extra && typeof raw.extra === 'object' ? { ...raw.extra } : null,
        };
        push(entry);
        logger?.debug?.(`[accio-protego-repro] ${JSON.stringify(entry)}`);
        return entry;
    }

    function recordCast({ spell, casterId = null, npcId = null, templateName = null, shield = null, extra = null } = {}) {
        return record({ kind: 'cast', spell, casterId, npcId, templateName, shield, extra });
    }

    function recordShield({ casterId = null, npcId = null, templateName = null, shield = 'on', extra = null } = {}) {
        return record({ kind: 'shield', spell: 'Protego', casterId, npcId, templateName, shield, extra });
    }

    function recordNpcDamage({ spell = null, casterId = null, npcId, templateName = null, shield = null, hpBefore = null, hpAfter = null, extra = null } = {}) {
        return record({ kind: 'damage', spell, casterId, npcId, templateName, shield, hpBefore, hpAfter, extra });
    }

    function recordCopyState({ npcId, templateName = null, copyHidden = false, demoted = false, extra = null } = {}) {
        return record({ kind: 'npc_copy', npcId, templateName, copyHidden, demoted, extra });
    }

    function summarize() {
        const byKind = {};
        const bySpell = {};
        let damageWithShieldOn = 0;
        let damageWithShieldOff = 0;
        let zeroDeltaHits = 0;
        let copyHiddenEvents = 0;
        let demotedEvents = 0;
        let accioEvents = 0;
        let protegoEvents = 0;

        for (const e of buffer) {
            byKind[e.kind] = (byKind[e.kind] || 0) + 1;
            if (e.spell) {
                const key = e.spell.toLowerCase();
                bySpell[key] = (bySpell[key] || 0) + 1;
                if (key === 'accio') accioEvents += 1;
                if (key === 'protego') protegoEvents += 1;
            }
            if (e.kind === 'damage') {
                if (e.shield === 'on') damageWithShieldOn += 1;
                if (e.shield === 'off') damageWithShieldOff += 1;
                if (e.hpDelta === 0) zeroDeltaHits += 1;
            }
            if (e.copyHidden) copyHiddenEvents += 1;
            if (e.demoted) demotedEvents += 1;
        }

        return {
            enabled: active,
            capacity,
            totalEvents: buffer.length,
            accioEvents,
            protegoEvents,
            byKind,
            bySpell,
            anomalies: {
                damageWithShieldOn,
                zeroDeltaHits,
                copyHiddenEvents,
                demotedEvents,
            },
            damageWithShieldOff,
            recent: buffer.slice(-10).map((e) => ({ ...e })),
        };
    }

    return Object.freeze({
        isEnabled: () => active,
        setEnabled: (flag) => {
            active = Boolean(flag);
            return active;
        },
        record,
        recordCast,
        recordShield,
        recordNpcDamage,
        recordCopyState,
        getEntries: () => buffer.map((e) => ({ ...e })),
        clear: () => {
            buffer.length = 0;
        },
        summarize,
    });
}

module.exports = {
    createAccioProtegoRepro,
    DEFAULT_BUFFER_SIZE,
};
