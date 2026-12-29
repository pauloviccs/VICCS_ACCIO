// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes do Painel de Gestão de Quests da Equipe
// Arquivo: server/resources/viccs-quests/test/quest-editor.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const questConfig = require('../config/default.json');
const { createDatabase } = require('../server/database');
const { createQuestManager, buildQuestPreview, normalizeQuestInput } = require('../server/quest-editor-service');
const { resolveStaffAccess } = require('../../viccs-admin/server/service');
const adminConfig = require('../../viccs-admin/config/default.json');

function createInMemoryQuestsMysql() {
    const migrations = [];
    const quests = new Map();
    const steps = new Map(); // `${cid}:${qid}:${sid}`
    const legacyChars = new Set();

    return {
        migrations,
        legacyChars,
        async migrate(stream, list) {
            migrations.push({ stream, versions: list.map((m) => m.version) });
        },
        async single(sql, params = []) {
            if (sql.includes('FROM viccs_quests WHERE quest_id = ?')) return quests.get(String(params[0])) || null;
            if (sql.includes('COUNT(DISTINCT character_id) AS cnt FROM viccs_character_quest_steps')) {
                const qid = String(params[0]);
                const chars = new Set([...steps.values()].filter((r) => r.quest_id === qid).map((r) => r.character_id));
                return { cnt: chars.size };
            }
            if (sql.includes('COUNT(*) AS cnt FROM viccs_character_quests')) {
                return { cnt: legacyChars.size };
            }
            if (sql.includes('FROM viccs_character_quest_steps WHERE character_id = ? AND quest_id = ? AND step_id = ?')) {
                return steps.get(`${params[0]}:${params[1]}:${params[2]}`) || null;
            }
            return null;
        },
        async query(sql, params = []) {
            if (sql.includes('FROM viccs_quests ORDER BY')) return [...quests.values()];
            if (sql.includes('INSERT INTO viccs_quests')) {
                const row = {
                    quest_id: params[0], title: params[1], description: params[2],
                    category: params[3], status: params[4], is_onboarding: params[5],
                    marker_json: params[6], steps_json: params[7], total_rewards_json: params[8],
                    updated_by: params[9], updated_at: new Date(),
                };
                quests.set(String(row.quest_id), row);
                return [];
            }
            if (sql.includes('DELETE FROM viccs_quests')) {
                quests.delete(String(params[0]));
                return [];
            }
            if (sql.includes('INSERT IGNORE INTO viccs_character_quest_steps')) {
                const key = `${params[0]}:${params[1]}:${params[2]}`;
                if (!steps.has(key)) steps.set(key, { character_id: params[0], quest_id: params[1], step_id: params[2] });
                return [];
            }
            if (sql.includes('FROM viccs_character_quest_steps WHERE character_id = ? AND quest_id = ?')) {
                return [...steps.values()].filter((r) => r.character_id === params[0] && r.quest_id === params[1]);
            }
            return [];
        },
    };
}

test('admin.quests.manage restrita a super_admin, admin e bootstrap (mod e jogador comum recusados)', () => {
    const rules = adminConfig.access.roleRules;
    assert.equal(resolveStaffAccess({ groups: [{ key: 'super_admin', grade: 1 }], roleRules: rules }).capabilities.includes('admin.quests.manage'), true);
    assert.equal(resolveStaffAccess({ groups: [{ key: 'admin', grade: 1 }], roleRules: rules }).capabilities.includes('admin.quests.manage'), true);
    assert.equal(resolveStaffAccess({ groups: [], roleRules: rules, isHmpBootstrapped: true }).capabilities.includes('admin.quests.manage'), true);
    assert.equal(resolveStaffAccess({ groups: [{ key: 'mod', grade: 1 }], roleRules: rules }).capabilities.includes('admin.quests.manage'), false);
    assert.equal(resolveStaffAccess({ groups: [{ key: 'student', grade: 1 }], roleRules: rules }).capabilities.includes('admin.quests.manage'), false);
});

test('Migration viccs-quests:2 + seed idempotente onboarding_diagon + CRUD auditado + archive vs delete + XP idempotente', async () => {
    const mysql = createInMemoryQuestsMysql();
    const db = createDatabase({ mysql, logger: { info() {} } });
    await db.init();
    assert.deepEqual(mysql.migrations[0], { stream: 'viccs-quests', versions: [1, 2] });

    const audits = [];
    const xpLedger = new Map();
    const xpGrants = [];
    const manager = createQuestManager({
        database: db,
        config: questConfig,
        viccsCore: {
            audit: { record: async (entry) => { audits.push(entry); } },
            xp: {
                getConfig: () => ({ sources: { quest_completed: { defaultAmount: 80 } }, limits: { maxStepXp: 200, maxQuestXp: 500 } }),
                grant: async (g) => {
                    if (xpLedger.has(g.reference)) return { ok: true, duplicate: true, granted: false };
                    xpLedger.set(g.reference, g);
                    xpGrants.push(g);
                    return { ok: true, duplicate: false, granted: true };
                },
            },
        },
        logger: { info() {}, warn() {} },
    });

    const actor = { characterId: 1, name: 'SuperAdmin' };

    // Seed inicial do Beco Diagonal
    const seeded = await manager.seedOnboardingIfMissing();
    assert.equal(seeded.questId, 'onboarding_diagon');
    assert.equal(seeded.isOnboarding, true);
    assert.equal(seeded.steps.length, 3);

    // Edita Beco Diagonal e garante que seed é idempotente (não sobrescreve)
    const editedOnb = await manager.updateQuest(actor, 'onboarding_diagon', { ...seeded, title: 'Beco Diagonal Editado' });
    assert.equal(editedOnb.ok, true);
    await manager.seedOnboardingIfMissing();
    assert.equal((await manager.getQuest('onboarding_diagon')).title, 'Beco Diagonal Editado');

    // Valida limite de XP (etapa > 200 recusado, quest > 500 recusado)
    const badStep = normalizeQuestInput({
        questId: 'q_bad', title: 'Bad',
        steps: [{ id: 's1', title: 'S1', rewards: [{ type: 'xp', amount: 250 }] }],
    }, { xpConfig: { limits: { maxStepXp: 200, maxQuestXp: 500 } } });
    assert.equal(badStep.ok, false);

    // Cria quest nova
    const created = await manager.createQuest(actor, {
        questId: 'enigma_torre',
        title: 'Enigma da Torre',
        description: 'Investigue o observatório.',
        category: 'side',
        status: 'active',
        marker: { label: 'Torre de Astronomia', areaId: 'Overland', x: 356000, y: -455000, z: -76000 },
        steps: [
            { id: 's1', title: 'Subir a torre', objective: 'Alcance o topo.', dialogueMode: 'inline', inlineText: 'Olhe as estrelas.', rewards: [{ type: 'xp', amount: 50 }] },
            { id: 's2', title: 'Decifrar o mapa', objective: 'Clique no mapa estelar.', dialogueMode: 'builder', dialogueId: 'dlg_astro', rewards: [{ type: 'galleons', amount: 20 }, { type: 'xp', amount: 60 }] },
        ],
        totalRewards: [{ type: 'xp', amount: 120 }],
    });
    assert.equal(created.ok, true);

    // Preview antes da conclusão
    const prev = buildQuestPreview(created.quest);
    assert.equal(prev.totalXpPreview, 230);
    assert.equal(prev.firstObjective, 'Alcance o topo.');

    // Duplica e exclui cópia sem progresso (delete real)
    const dup = await manager.duplicateQuest(actor, 'enigma_torre');
    assert.equal(dup.ok, true);
    const delCopy = await manager.deleteOrArchiveQuest(actor, dup.quest.questId);
    assert.equal(delCopy.deleted, true);
    assert.equal(await manager.getQuest(dup.quest.questId), null);

    // Completa etapas de enigma_torre -> XP idempotente
    const c1 = await manager.completeStepForCharacter({ player: { id: 9 }, characterId: 42, questId: 'enigma_torre', stepId: 's1' });
    assert.equal(c1.xpAwarded, 50);
    const c1Dup = await manager.completeStepForCharacter({ player: { id: 9 }, characterId: 42, questId: 'enigma_torre', stepId: 's1' });
    assert.equal(c1Dup.duplicate, true);
    assert.equal(c1Dup.xpAwarded, 0);
    const c2 = await manager.completeStepForCharacter({ player: { id: 9 }, characterId: 42, questId: 'enigma_torre', stepId: 's2' });
    assert.equal(c2.allDone, true);
    assert.equal(c2.xpAwarded, 180); // 60 etapa + 120 quest completa
    assert.equal(xpGrants.length, 3);

    // Toggle status + arquivamento suave quando já há progresso
    await manager.toggleQuestStatus(actor, 'enigma_torre', 'disabled');
    assert.equal((await manager.getQuest('enigma_torre')).status, 'disabled');
    const arch = await manager.deleteOrArchiveQuest(actor, 'enigma_torre');
    assert.equal(arch.archived, true);
    assert.equal((await manager.getQuest('enigma_torre')).status, 'archived');

    // Auditoria e assets HL
    assert.ok(audits.some((a) => a.action === 'quests.editor.create'));
    assert.ok(audits.some((a) => a.action === 'quests.editor.update'));
    assert.ok(audits.some((a) => a.action === 'quests.editor.duplicate'));
    assert.ok(audits.some((a) => a.action === 'quests.editor.delete'));
    assert.ok(audits.some((a) => a.action === 'quests.editor.archive'));
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', 'ui', 'assets', 'hl', 'UI_T_Category_Quests.png')));
    assert.equal(fs.readFileSync(path.resolve(__dirname, '..', 'ui', 'editor', 'styles.css'), 'utf8').includes('backdrop-filter'), false);
});

