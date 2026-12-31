import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createManifestEngine } from '../server/manifestEngine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_SERVER_ROOT = path.resolve(__dirname, '../../server');

const ADMIN_ACTOR = {
  discordId: '2002',
  username: 'Admin12s',
  role: 'admin',
};

function makeTempDir(prefix = 'accio-lifeskills-12s-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function getNested(obj, dotPath) {
  return String(dotPath)
    .split('.')
    .reduce((cur, part) => (cur && typeof cur === 'object' ? cur[part] : undefined), obj);
}

function hasNested(obj, dotPath) {
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, part)) {
      return false;
    }
    cur = cur[part];
  }
  return true;
}

function buildValidAlternateValue(field) {
  if (field.type === 'boolean') return !field.defaultValue;
  if (field.type === 'enum') {
    const other = (field.options || []).find((opt) => opt.value !== field.defaultValue);
    return other ? other.value : field.defaultValue;
  }
  if (field.type === 'integer') {
    const step = Number.isInteger(field.step) && field.step > 0 ? field.step : 1;
    const base = typeof field.defaultValue === 'number' ? field.defaultValue : (field.min ?? 0);
    if (typeof field.max === 'number' && base + step <= field.max) return base + step;
    if (typeof field.min === 'number' && base - step >= field.min) return base - step;
    return base;
  }
  if (field.type === 'number') {
    const step = typeof field.step === 'number' && field.step > 0 ? field.step : 0.1;
    const base = typeof field.defaultValue === 'number' ? field.defaultValue : (field.min ?? 0);
    const round = (v) => Math.round(v * 1e6) / 1e6;
    if (typeof field.max === 'number' && round(base + step) <= field.max) return round(base + step);
    if (typeof field.min === 'number' && round(base - step) >= field.min) return round(base - step);
    return base;
  }
  return `${String(field.defaultValue ?? '')}_12s`;
}

function build12sFixtureDefault() {
  return {
    $schema: 'viccs-config',
    $resource: 'viccs-lifeskills',
    $version: '1.2.0',
    scale: {
      maxLevel: 50,
      xpMultiplier: 1,
      enforceYearCaps: true,
    },
    mana: {
      enabled: true,
      costMultiplier: 1.0,
      baseCostBySkill: {
        woodcutting: 8,
        herbology: 6,
        mining: 10,
      },
    },
    integration: {
      spellsBonusEnabled: true,
      herbologyPotionBonusPct: 12.5,
      xpShareMultiplier: 0.5,
    },
    gather: {
      requireTool: false,
      respawnSeconds: 45,
      yieldVariance: 0.25,
    },
  };
}

function build12sFixtureManifest() {
  return {
    $schema: 'viccs-balance-manifest',
    $version: '1.2.0',
    resource: 'viccs-lifeskills',
    label: 'Ofícios e Life Skills',
    overrideFile: 'viccs-lifeskills.json',
    defaultFile: 'config/default.json',
    hotReload: true,
    restartRequired: false,
    fields: [
      {
        path: 'mana.enabled',
        type: 'boolean',
        label: 'Ativar custo de mana em ofícios',
        category: 'Mana',
        default: true,
      },
      {
        path: 'mana.costMultiplier',
        type: 'number',
        label: 'Multiplicador de custo de mana',
        category: 'Mana',
        min: 0,
        max: 5,
        step: 0.05,
        default: 1.0,
        unit: 'x',
      },
      {
        path: 'mana.baseCostBySkill.woodcutting',
        type: 'integer',
        label: 'Custo base de mana — Lenha',
        category: 'Mana',
        min: 0,
        max: 100,
        step: 1,
        default: 8,
        unit: 'MP',
      },
      {
        path: 'mana.baseCostBySkill.herbology',
        type: 'integer',
        label: 'Custo base de mana — Herbologia',
        category: 'Mana',
        min: 0,
        max: 100,
        step: 1,
        default: 6,
        unit: 'MP',
      },
      {
        path: 'mana.baseCostBySkill.mining',
        type: 'integer',
        label: 'Custo base de mana — Mineração',
        category: 'Mana',
        min: 0,
        max: 100,
        step: 1,
        default: 10,
        unit: 'MP',
      },
      {
        path: 'integration.spellsBonusEnabled',
        type: 'boolean',
        label: 'Bônus de feitiços em ofícios',
        category: 'Integração',
        default: true,
      },
      {
        path: 'integration.herbologyPotionBonusPct',
        type: 'number',
        label: 'Bônus herbologia em poções',
        category: 'Integração',
        min: 0,
        max: 100,
        step: 0.5,
        default: 12.5,
        unit: '%',
      },
      {
        path: 'gather.requireTool',
        type: 'boolean',
        label: 'Exigir ferramenta na coleta',
        category: 'Coleta',
        default: false,
      },
      {
        path: 'gather.respawnSeconds',
        type: 'integer',
        label: 'Tempo de respawn de nodos',
        category: 'Coleta',
        min: 5,
        max: 600,
        step: 5,
        default: 45,
        unit: 's',
      },
      {
        path: 'gather.yieldVariance',
        type: 'number',
        label: 'Variação de rendimento na coleta',
        category: 'Coleta',
        min: 0,
        max: 1,
        step: 0.05,
        default: 0.25,
      },
    ],
  };
}

describe('viccs-lifeskills 12s — campos aninhados (mana.*, integration.*, gather.*), hot-reload, histórico e undo', () => {
  let tmpRoot;
  let fixtureServerRoot;
  let fixtureOverridesDir;
  let fixtureConfigDir;
  let engine;

  before(() => {
    tmpRoot = makeTempDir();
    fixtureServerRoot = path.join(tmpRoot, 'fixture-server');
    fixtureOverridesDir = path.join(tmpRoot, 'fixture-overrides');
    fixtureConfigDir = path.join(fixtureServerRoot, 'resources', 'viccs-lifeskills', 'config');

    writeJson(path.join(fixtureConfigDir, 'default.json'), build12sFixtureDefault());
    writeJson(path.join(fixtureConfigDir, 'balance.manifest.json'), build12sFixtureManifest());

    engine = createManifestEngine({
      serverRoot: fixtureServerRoot,
      overridesDir: fixtureOverridesDir,
      processStart: '2026-01-01T00:00:00.000Z',
    });
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. Lê campos de 3 níveis e preserva metadados min/max/step/type/requiresRestart=false', () => {
    const rec = engine.getResource('viccs-lifeskills');
    assert.equal(rec.requiresRestart, false);
    assert.equal(rec.stats.conflictCount, 0);

    const byPath = new Map(rec.fields.map((f) => [f.path, f]));
    const wood = byPath.get('mana.baseCostBySkill.woodcutting');
    assert.ok(wood);
    assert.equal(wood.type, 'integer');
    assert.equal(wood.min, 0);
    assert.equal(wood.max, 100);
    assert.equal(wood.step, 1);
    assert.equal(wood.defaultValue, 8);
    assert.equal(wood.effectiveValue, 8);
    assert.equal(wood.requiresRestart, false);

    const herb = byPath.get('mana.baseCostBySkill.herbology');
    assert.ok(herb);
    assert.equal(herb.defaultValue, 6);
    assert.equal(herb.effectiveValue, 6);

    const manaEnabled = byPath.get('mana.enabled');
    assert.equal(manaEnabled.type, 'boolean');
    assert.equal(manaEnabled.defaultValue, true);

    const yieldVar = byPath.get('gather.yieldVariance');
    assert.equal(yieldVar.type, 'number');
    assert.equal(yieldVar.defaultValue, 0.25);
  });

  it('2. Valida tipos e limites (min/max/integer/boolean/number) em campos 12s', () => {
    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'mana.baseCostBySkill.woodcutting',
        value: -1,
        actor: ADMIN_ACTOR,
      }),
      { code: 'OUT_OF_BOUNDS', status: 400 },
    );

    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'mana.baseCostBySkill.woodcutting',
        value: 101,
        actor: ADMIN_ACTOR,
      }),
      { code: 'OUT_OF_BOUNDS', status: 400 },
    );

    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'mana.baseCostBySkill.woodcutting',
        value: 12.5,
        actor: ADMIN_ACTOR,
      }),
      { code: 'INVALID_INTEGER', status: 400 },
    );

    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'mana.enabled',
        value: 'false',
        actor: ADMIN_ACTOR,
      }),
      { code: 'INVALID_TYPE', status: 400 },
    );

    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'gather.yieldVariance',
        value: 1.2,
        actor: ADMIN_ACTOR,
      }),
      { code: 'OUT_OF_BOUNDS', status: 400 },
    );

    assert.throws(
      () => engine.setOverride({
        resourceId: 'viccs-lifeskills',
        fieldPath: 'integration.herbologyPotionBonusPct',
        value: '15',
        actor: ADMIN_ACTOR,
      }),
      { code: 'INVALID_TYPE', status: 400 },
    );
  });

  it('3. Grava 3 níveis, boolean, number e integer em overrides/viccs-lifeskills.json sem exigir restart, gera histórico e faz undo completo', () => {
    const projectedPath = path.join(fixtureOverridesDir, 'viccs-lifeskills.json');

    const sWood1 = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.baseCostBySkill.woodcutting',
      value: 14,
      reason: 'Balanceamento lenha v1',
      actor: ADMIN_ACTOR,
    });
    const sHerb1 = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.baseCostBySkill.herbology',
      value: 0,
      reason: 'Herbologia gratuita em evento',
      actor: ADMIN_ACTOR,
    });
    const sWood2 = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.baseCostBySkill.woodcutting',
      value: 20,
      reason: 'Balanceamento lenha v2',
      actor: ADMIN_ACTOR,
    });
    const sBool = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.enabled',
      value: false,
      reason: 'Teste sem mana',
      actor: ADMIN_ACTOR,
    });
    const sNum = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'integration.herbologyPotionBonusPct',
      value: 22.3,
      reason: 'Ajuste fino fora do step',
      actor: ADMIN_ACTOR,
    });
    const sGather = engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'gather.requireTool',
      value: true,
      reason: 'Exigir ferramenta',
      actor: ADMIN_ACTOR,
    });

    // Projecao JSON aninhada limpa e atomica (sem .tmp)
    assert.equal(fs.existsSync(projectedPath), true);
    const projected = readJson(projectedPath);
    assert.deepEqual(projected, {
      mana: {
        enabled: false,
        baseCostBySkill: {
          woodcutting: 20,
          herbology: 0,
        },
      },
      integration: {
        herbologyPotionBonusPct: 22.3,
      },
      gather: {
        requireTool: true,
      },
    });
    assert.equal(
      fs.readdirSync(fixtureOverridesDir).some((f) => f.endsWith('.tmp')),
      false,
    );

    // Hot-reload: modifiedSinceBootCount > 0 mas restartPendingCount === 0
    assert.equal(sGather.resource.stats.overrideCount, 5);
    assert.equal(sGather.resource.stats.modifiedSinceBootCount, 5);
    assert.equal(sGather.resource.stats.restartPendingCount, 0);

    // Historico contem todas as 6 gravacoes com diff correto
    const histBeforeUndo = engine.listHistory('viccs-lifeskills');
    assert.equal(histBeforeUndo.length, 6);
    const wood2Entry = histBeforeUndo.find((h) => h.id === sWood2.historyEntry.id);
    assert.equal(wood2Entry.diff.from, 14);
    assert.equal(wood2Entry.diff.to, 20);
    assert.equal(wood2Entry.actor.discordId, ADMIN_ACTOR.discordId);

    // Undo parcial em woodcutting v2 -> restaura v1 (14) e preserva herbology (0)
    const undoWood2 = engine.undoHistory({
      resourceId: 'viccs-lifeskills',
      historyId: sWood2.historyEntry.id,
      reason: 'Voltar para lenha v1',
      actor: ADMIN_ACTOR,
    });
    assert.equal(undoWood2.historyEntry.action, 'undo');
    assert.equal(undoWood2.historyEntry.undoneHistoryId, sWood2.historyEntry.id);
    assert.equal(getNested(readJson(projectedPath), 'mana.baseCostBySkill.woodcutting'), 14);
    assert.equal(getNested(readJson(projectedPath), 'mana.baseCostBySkill.herbology'), 0);

    // Undo em woodcutting v1 -> remove somente woodcutting e mantem herbology=0
    engine.undoHistory({
      resourceId: 'viccs-lifeskills',
      historyId: sWood1.historyEntry.id,
      reason: 'Voltar lenha ao default',
      actor: ADMIN_ACTOR,
    });
    const afterWoodReset = readJson(projectedPath);
    assert.equal(hasNested(afterWoodReset, 'mana.baseCostBySkill.woodcutting'), false);
    assert.equal(getNested(afterWoodReset, 'mana.baseCostBySkill.herbology'), 0);

    // Undo dos demais (incluindo valores falsy: herbology=0 e mana.enabled=false)
    for (const h of [sHerb1, sBool, sNum, sGather]) {
      engine.undoHistory({
        resourceId: 'viccs-lifeskills',
        historyId: h.historyEntry.id,
        reason: 'Limpeza completa',
        actor: ADMIN_ACTOR,
      });
    }

    const finalRec = engine.getResource('viccs-lifeskills');
    assert.equal(finalRec.stats.overrideCount, 0);
    assert.equal(finalRec.stats.conflictCount, 0);
    assert.equal(fs.existsSync(projectedPath), false, 'projected override deve ser removido quando vazio');
  });

  it('4. Conflito 3 vias em campo de 3 níveis (mana.baseCostBySkill.woodcutting)', () => {
    engine.setOverride({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.baseCostBySkill.woodcutting',
      value: 12,
      reason: 'Ajuste equipe',
      actor: ADMIN_ACTOR,
    });

    const updatedDefault = build12sFixtureDefault();
    updatedDefault.mana.baseCostBySkill.woodcutting = 15;
    writeJson(path.join(fixtureConfigDir, 'default.json'), updatedDefault);

    const conflicted = engine.getResource('viccs-lifeskills');
    const wood = conflicted.fields.find((f) => f.path === 'mana.baseCostBySkill.woodcutting');
    assert.equal(wood.conflict, true);
    assert.equal(wood.status, 'conflict');
    assert.equal(wood.defaultSnapshot, 8);
    assert.equal(wood.defaultValue, 15);
    assert.equal(wood.overrideValue, 12);

    const adopted = engine.resolveConflict({
      resourceId: 'viccs-lifeskills',
      fieldPath: 'mana.baseCostBySkill.woodcutting',
      action: 'adopt_default',
      reason: 'Adotar novo custo base',
      actor: ADMIN_ACTOR,
    });
    const woodAfter = adopted.resource.fields.find((f) => f.path === 'mana.baseCostBySkill.woodcutting');
    assert.equal(woodAfter.conflict, false);
    assert.equal(woodAfter.status, 'default');
    assert.equal(woodAfter.effectiveValue, 15);
  });

  it('5. Manifesto real em server/resources/viccs-lifeskills/config/balance.manifest.json — edição, projeção e undo dinâmicos', (t) => {
    const realOverridesDir = makeTempDir('accio-lifeskills-real-');
    try {
      const realEngine = createManifestEngine({
        serverRoot: REPO_SERVER_ROOT,
        overridesDir: realOverridesDir,
        processStart: '2026-01-01T00:00:00.000Z',
      });
      const rec = realEngine.getResource('viccs-lifeskills');
      assert.equal(rec.requiresRestart, false);
      assert.equal(rec.stats.conflictCount, 0);

      const wave12sFields = rec.fields.filter((f) => (
        f.path.startsWith('mana.')
        || f.path.startsWith('integration.')
        || f.path.startsWith('gather.')
      ));
      const targets = wave12sFields.length > 0 ? wave12sFields : rec.fields;

      if (wave12sFields.length === 0) {
        t.diagnostic(
          'Campos mana.*/integration.*/gather.* ainda não gravados no manifesto real; validando campos atuais em override isolado.',
        );
      } else {
        t.diagnostic(`Validando ${wave12sFields.length} campos reais de mana.*/integration.*/gather.*.`);
      }

      const projectedPath = path.join(realOverridesDir, 'viccs-lifeskills.json');
      const savedIds = [];

      for (const field of targets) {
        if (field.locked) continue;
        const alt = buildValidAlternateValue(field);
        if (alt === field.defaultValue) continue;
        const res = realEngine.setOverride({
          resourceId: 'viccs-lifeskills',
          fieldPath: field.path,
          value: alt,
          reason: `teste-12s-${field.path}`,
          actor: { ...ADMIN_ACTOR, role: 'super_admin' },
        });
        assert.equal(res.unchanged, false, `${field.path} deveria registrar override`);
        assert.equal(res.resource.stats.restartPendingCount, 0, `${field.path} é hot-reload`);
        assert.equal(getNested(readJson(projectedPath), field.path), alt);
        savedIds.push({ id: res.historyEntry.id, path: field.path });
      }

      assert.ok(savedIds.length > 0);
      assert.equal(realEngine.listHistory('viccs-lifeskills').length, savedIds.length);

      for (const item of savedIds) {
        realEngine.undoHistory({
          resourceId: 'viccs-lifeskills',
          historyId: item.id,
          reason: `undo-12s-${item.path}`,
          actor: { ...ADMIN_ACTOR, role: 'super_admin' },
        });
      }

      const afterUndo = realEngine.getResource('viccs-lifeskills');
      assert.equal(afterUndo.stats.overrideCount, 0);
      assert.equal(afterUndo.stats.conflictCount, 0);
      assert.equal(fs.existsSync(projectedPath), false);
    } finally {
      fs.rmSync(realOverridesDir, { recursive: true, force: true });
    }
  });
});
