// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes de Fechamento do HUD (D1..D5)
// Arquivo: server/resources/viccs-ui/test/hud-polish.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const HUD_DIR = path.resolve(__dirname, '..', 'ui', 'hud');
const TOKENS_PATH = path.resolve(__dirname, '..', 'ui', 'tokens.css');
const ICON_ALERT_PATH = path.resolve(__dirname, '..', 'ui', 'assets', 'hl', 'icons', 'UI_T_HUD_NPC_Alert.png');

const {
    DEFAULT_COOLDOWN_MS,
    createNeedsAlertTracker,
    createFeedbackQueue,
} = require(path.join(HUD_DIR, 'hud-alerts.js'));

const {
    HUD_LAYOUT_MAX_SLOTS,
    HUD_LAYOUT_WIDGETS,
    normalizeHudLayout,
    buildHudPayload,
} = require(path.resolve(__dirname, '..', 'server', 'service.js'));

test('D1: escalada, histerese e cooldown >= 45s por eixo sem spam', () => {
    assert.ok(DEFAULT_COOLDOWN_MS >= 45_000, 'Cooldown mínimo deve ser >= 45s');
    const tracker = createNeedsAlertTracker({ cooldownMs: 45_000, displayMs: 4_800 });

    // Estado saudável -> zero alerta
    const healthy = tracker.evaluate({
        health: 100,
        maxHealth: 100,
        needs: { hunger: 80, thirst: 80, mana: 90, manaMax: 100 },
    }, 1_000);
    assert.equal(healthy.triggeredCount, 0);
    assert.equal(healthy.activeAlert, null);
    assert.equal(healthy.bars.healthCritical, false);

    // Vida cai para 22% (<= 25%) -> alerta critical
    const lowHp = tracker.evaluate({
        health: 22,
        maxHealth: 100,
        needs: { hunger: 80, thirst: 80, mana: 90, manaMax: 100 },
    }, 2_000);
    assert.equal(lowHp.bars.healthCritical, true);
    assert.equal(lowHp.bars.healthSevere, false);
    assert.equal(lowHp.triggeredCount, 1);
    assert.equal(lowHp.activeAlert.axis, 'health');
    assert.equal(lowHp.activeAlert.severity, 'critical');

    // Jitter em 22% dentro de 45s -> NAO re-dispara
    const jitter = tracker.evaluate({
        health: 24,
        maxHealth: 100,
        needs: { hunger: 80, thirst: 80, mana: 90, manaMax: 100 },
    }, 10_000);
    assert.equal(jitter.triggeredCount, 0);
    assert.equal(jitter.bars.healthCritical, true);

    // Escalada real (22% -> 12%, critical -> severe) -> escala imediatamente
    const severeHp = tracker.evaluate({
        health: 12,
        maxHealth: 100,
        needs: { hunger: 80, thirst: 80, mana: 90, manaMax: 100 },
    }, 12_000);
    assert.equal(severeHp.bars.healthSevere, true);
    assert.equal(severeHp.triggeredCount, 1);
    assert.equal(severeHp.activeAlert.severity, 'severe');

    // Eixo independente (fome critica) dispara mesmo com vida em cooldown
    const hungerCrit = tracker.evaluate({
        health: 12,
        maxHealth: 100,
        needs: { hunger: 18, thirst: 80, mana: 90, manaMax: 100 },
    }, 13_000);
    assert.equal(hungerCrit.bars.hungerCritical, true);
    assert.equal(hungerCrit.triggeredCount, 1);
    assert.equal(hungerCrit.activeAlert.axis, 'hunger');

    // Histerese: fome sobe para 22 (ainda abaixo de 25 recovery) -> nao re-arma; depois cai -> nao spama
    tracker.evaluate({
        health: 50,
        maxHealth: 100,
        needs: { hunger: 22, thirst: 80, mana: 90, manaMax: 100 },
    }, 15_000);
    const reDropBeforeCooldown = tracker.evaluate({
        health: 50,
        maxHealth: 100,
        needs: { hunger: 18, thirst: 80, mana: 90, manaMax: 100 },
    }, 20_000);
    assert.equal(reDropBeforeCooldown.triggeredCount, 0);

    // Após 45s completos em risco real, volta a avisar discretamente
    const afterCooldown = tracker.evaluate({
        health: 50,
        maxHealth: 100,
        needs: { hunger: 18, thirst: 80, mana: 90, manaMax: 100 },
    }, 60_000);
    assert.equal(afterCooldown.triggeredCount, 1);
    assert.equal(afterCooldown.activeAlert.axis, 'hunger');
});

test('D2: coalesce de +XP, destaque ouro para level up e feitiço aprendido e TTL', () => {
    const q = createFeedbackQueue({
        xpCoalesceMs: 2_200,
        xpTtlMs: 3_200,
        levelTtlMs: 4_600,
        spellTtlMs: 4_400,
    });

    const first = q.pushXp({ amount: 40, reason: 'Lição concluída', levelAfter: 2 }, 1_000);
    assert.equal(first.title, '+40 XP');
    assert.equal(first.tone, 'xp');

    // Segundo ganho dentro da janela -> coalesce para +90 XP
    const merged = q.pushXp({ amount: 50, reason: 'Feitiço praticado', levelAfter: 2 }, 2_000);
    assert.equal(merged.title, '+90 XP');
    assert.equal(merged.count, 2);

    // Subida de nível enfileirada com tone=gold sem ser esmagada
    q.pushXp({ amount: 60, levelAfter: 3, leveledUp: true }, 2_500);
    assert.equal(q.getPendingCount(), 1);

    // Avança para além do TTL do XP -> aparece Level 3 em ouro
    const lvl = q.getActive(6_000);
    assert.equal(lvl.kind, 'level_up');
    assert.equal(lvl.tone, 'gold');
    assert.equal(lvl.title, 'Nível 3 Alcançado');

    // Feitiço aprendido entra em ouro
    q.pushSpellLearned({ spellId: 'Accio', name: 'Accio', icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/accio.png' }, 6_200);
    const spell = q.getActive(11_000);
    assert.equal(spell.kind, 'spell_learned');
    assert.equal(spell.tone, 'gold');
    assert.equal(spell.subtitle, 'Accio');

    // Auto-dismiss após expirar TTL
    assert.equal(q.getActive(16_000), null);
});

test('D2: buildHudPayload preserva level autoritativo vindo de viccs-core', () => {
    const withLvl = buildHudPayload({ hasCharacter: true, name: 'Teste', level: 7 });
    assert.equal(withLvl.level, 7);
    const withoutLvl = buildHudPayload({ hasCharacter: true, name: 'Teste', level: null });
    assert.equal(withoutLvl.level, null);
});

test('D3: contratos de layout intactos (6 widgets incluindo seasonClock e notifications, 5 slots) e ancora crosshair fora de hud-root', () => {
    assert.deepEqual([...HUD_LAYOUT_WIDGETS], ['compass', 'quests', 'vitals', 'spells', 'seasonClock', 'notifications']);
    assert.equal(HUD_LAYOUT_MAX_SLOTS, 5);

    const normalized = normalizeHudLayout({
        compass: { leftPct: 50, topPct: 2 },
        quests: { hidden: true },
        unknownFutureWidget: { leftPct: 10, topPct: 10 },
    });
    assert.deepEqual(normalized.compass, { leftPct: 50, topPct: 2 });
    assert.deepEqual(normalized.quests, { hidden: true });
    assert.equal(normalized.vitals, null);
    assert.equal(normalized.spells, null);
    assert.equal('unknownFutureWidget' in normalized, false);

    const html = fs.readFileSync(path.join(HUD_DIR, 'index.html'), 'utf8');
    const crosshairIdx = html.indexOf('id="hud-crosshair"');
    const anchorIdx = html.indexOf('id="xh-anchor"');
    const hudRootIdx = html.indexOf('id="hud-root"');
    assert.ok(crosshairIdx > 0 && anchorIdx > crosshairIdx && hudRootIdx > crosshairIdx, 'Crosshair e #xh-anchor devem estar fora e antes de #hud-root');

    const vitalsStart = html.indexOf('id="hud-bottom-left"');
    const spellsStart = html.indexOf('id="hud-bottom-right"');
    const alertIdx = html.indexOf('id="hud-vitals-alert"');
    const levelBadgeIdx = html.indexOf('id="hud-level-badge"');
    assert.ok(alertIdx > vitalsStart && alertIdx < spellsStart, '#hud-vitals-alert deve estar ancorado dentro de vitais');
    assert.ok(levelBadgeIdx > vitalsStart && levelBadgeIdx < spellsStart, '#hud-level-badge deve estar dentro de vitais');

    const feedbackIdx = html.indexOf('id="hud-feedback-strip"');
    assert.ok(feedbackIdx > hudRootIdx && feedbackIdx < vitalsStart, '#hud-feedback-strip deve ficar abaixo da bússola');
});

test('D4: controles interativos do Editor de Layout possuem min-height 44px', () => {
    const css = fs.readFileSync(path.join(HUD_DIR, 'styles.css'), 'utf8');
    for (const selector of [
        '.hud-widget-vis-btn',
        '.hud-ed-vis-btn',
        '.hud-ed-input',
        '.hud-editor-head .btn-secondary',
    ]) {
        const idx = css.indexOf(selector);
        assert.ok(idx >= 0, `Seletor não encontrado: ${selector}`);
        const block = css.slice(idx, css.indexOf('}', idx) + 1);
        assert.match(block, /min-height:\s*44px/, `${selector} deve ter min-height: 44px`);
    }
});

test('D5: ícone HL raw presente, zero backdrop-filter, zero emoji e zero canal/rádio de voz', () => {
    assert.ok(fs.existsSync(ICON_ALERT_PATH), 'UI_T_HUD_NPC_Alert.png deve existir em assets/hl/icons');

    const files = [
        path.join(HUD_DIR, 'index.html'),
        path.join(HUD_DIR, 'styles.css'),
        path.join(HUD_DIR, 'app.js'),
        path.join(HUD_DIR, 'hud-alerts.js'),
        TOKENS_PATH,
    ];
    for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        assert.doesNotMatch(content, /backdrop-filter|backdropFilter/i, `backdrop-filter proibido em ${path.basename(file)}`);
        const emojiMatch = content.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu);
        assert.equal(emojiMatch, null, `Emoji/símbolo encontrado em ${path.basename(file)}: ${emojiMatch}`);
    }

    const html = fs.readFileSync(path.join(HUD_DIR, 'index.html'), 'utf8');
    assert.match(html, /UI_T_HUD_NPC_Alert\.png/);
    assert.doesNotMatch(html, /canal de voz|frequência de voz|rádio/i);

    const serverMain = fs.readFileSync(path.resolve(__dirname, '..', 'server', 'main.js'), 'utf8');
    assert.match(serverMain, /Events\.on\('viccs:spells:learned'/);
    assert.match(serverMain, /viccs:ui:hud:xp/);
    assert.match(serverMain, /viccs:ui:hud:spellLearned/);
});

