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

function makeTempDir(prefix = 'accio-conflicts-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

describe('manifestEngine — Prevenção de falsos conflitos pós-deploy fb07b9b', () => {
  let tmpRoot;
  let serverRoot;
  let overridesDir;

  before(() => {
    tmpRoot = makeTempDir();
    serverRoot = path.join(tmpRoot, 'server');
    overridesDir = path.join(tmpRoot, 'overrides');

    const cfgDir = path.join(serverRoot, 'resources', 'viccs-sample', 'config');
    writeJson(path.join(cfgDir, 'default.json'), {
      tuning: {
        nullSnapshotNum: 1.0,
        omittedSnapshotBool: true,
        stringNumSnapshot: 1.0,
        floatJitter: 0.3,
        stringBoolSnapshot: false,
        convergedValue: 2.5,
        realConflict: 2.0,
        negativeZero: 0,
      },
    });
    writeJson(path.join(cfgDir, 'balance.manifest.json'), {
      $schema: 'viccs-balance-manifest',
      $version: '1.0.0',
      resource: 'viccs-sample',
      label: 'Sample',
      defaultFile: 'default.json',
      fields: [
        { path: 'tuning.nullSnapshotNum', label: 'Null Snap', type: 'number', min: 0, max: 10, step: 0.1 },
        { path: 'tuning.omittedSnapshotBool', label: 'Omitted Snap', type: 'boolean' },
        { path: 'tuning.stringNumSnapshot', label: 'String Num', type: 'number', min: 0, max: 10, step: 0.1 },
        { path: 'tuning.floatJitter', label: 'Float Jitter', type: 'number', min: 0, max: 10, step: 0.1 },
        { path: 'tuning.stringBoolSnapshot', label: 'String Bool', type: 'boolean' },
        { path: 'tuning.convergedValue', label: 'Converged', type: 'number', min: 0, max: 10, step: 0.1 },
        { path: 'tuning.realConflict', label: 'Real Conflict', type: 'number', min: 0, max: 10, step: 0.1 },
        { path: 'tuning.negativeZero', label: 'Neg Zero', type: 'number', min: -5, max: 5, step: 1 },
      ],
    });

    writeJson(path.join(overridesDir, '.dashboard', 'viccs-sample.meta.json'), {
      $schema: 'viccs-balance-override',
      resource: 'viccs-sample',
      updatedAt: '2026-01-01T12:00:00.000Z',
      entries: {
        'tuning.nullSnapshotNum': {
          value: 1.75,
          defaultSnapshot: null,
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.omittedSnapshotBool': {
          value: false,
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.stringNumSnapshot': {
          value: 1.5,
          defaultSnapshot: '1.0',
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.floatJitter': {
          value: 0.8,
          defaultSnapshot: 0.1 + 0.2, // 0.30000000000000004
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.stringBoolSnapshot': {
          value: true,
          defaultSnapshot: 'false',
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.convergedValue': {
          value: 2.5,
          defaultSnapshot: 1.0,
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.negativeZero': {
          value: 2,
          defaultSnapshot: -0,
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
        'tuning.realConflict': {
          value: 1.5,
          defaultSnapshot: 1.0,
          updatedAt: '2026-01-01T12:00:00.000Z',
        },
      },
    });
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('manifestos reais em server/ iniciam limpos com 0 conflitos', () => {
    const emptyOverrides = path.join(tmpRoot, 'empty-overrides');
    const realEngine = createManifestEngine({
      serverRoot: REPO_SERVER_ROOT,
      overridesDir: emptyOverrides,
    });
    const list = realEngine.listResourcesSummary();
    assert.equal(list.length, 12);
    for (const res of list) {
      assert.equal(res.stats.conflictCount, 0, `${res.resource} não deve ter conflitos em servidor limpo`);
    }
  });

  it('elimina falsos conflitos sem apagar override válido e preserva conflito real', () => {
    const engine = createManifestEngine({ serverRoot, overridesDir });
    const rec = engine.getResource('viccs-sample');
    const byPath = new Map(rec.fields.map((f) => [f.path, f]));

    // 7 casos normalizados / migrados -> override válido preservado, SEM conflito
    for (const [p, expectedVal] of [
      ['tuning.nullSnapshotNum', 1.75],
      ['tuning.omittedSnapshotBool', false],
      ['tuning.stringNumSnapshot', 1.5],
      ['tuning.floatJitter', 0.8],
      ['tuning.stringBoolSnapshot', true],
      ['tuning.convergedValue', 2.5],
      ['tuning.negativeZero', 2],
    ]) {
      const f = byPath.get(p);
      assert.equal(f.conflict, false, `${p} não deveria gerar falso conflito`);
      assert.equal(f.status, 'override', `${p} deve permanecer status=override`);
      assert.equal(f.effectiveValue, expectedVal, `${p} não pode perder o override válido`);
    }

    // 1 conflito REAL preservado
    const real = byPath.get('tuning.realConflict');
    assert.equal(real.conflict, true);
    assert.equal(real.status, 'conflict');
    assert.equal(real.defaultSnapshot, 1.0);
    assert.equal(real.defaultValue, 2.0);
    assert.equal(real.overrideValue, 1.5);
    assert.equal(real.effectiveValue, 1.5);
    assert.equal(rec.stats.conflictCount, 1);
    assert.equal(rec.stats.overrideCount, 7);
  });
});
