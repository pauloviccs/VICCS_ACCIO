import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_LOG_MAX_DESCRIPTION_LENGTH,
  CLIENT_LOG_MAX_TITLE_LENGTH,
  CLIENT_LOG_MAX_UPLOAD_BYTES,
  formatBytesCompact,
  formatCooldownMmSs,
  shouldCompressClientLog,
  validateClientLogForm,
} from '../src/lib/clientLogValidation.ts';

test('rejeita titulo e descricao vazios ou somente espacos', () => {
  const res = validateClientLogForm({ title: '   ', description: '\n  ' });
  assert.equal(res.valid, false);
  assert.ok(res.titleError);
  assert.ok(res.descriptionError);
});

test('rejeita titulo acima de 100 e descricao acima de 500 caracteres', () => {
  const res = validateClientLogForm({
    title: 'a'.repeat(CLIENT_LOG_MAX_TITLE_LENGTH + 1),
    description: 'b'.repeat(CLIENT_LOG_MAX_DESCRIPTION_LENGTH + 1),
  });
  assert.equal(res.valid, false);
  assert.match(res.titleError || '', /100/);
  assert.match(res.descriptionError || '', /500/);
});

test('aceita limites exatos de 100 e 500 caracteres e retorna contadores e trim', () => {
  const res = validateClientLogForm({
    title: '  ' + 'x'.repeat(96) + '  ',
    description: 'y'.repeat(CLIENT_LOG_MAX_DESCRIPTION_LENGTH),
  });
  assert.equal(res.valid, true);
  assert.equal(res.titleError, null);
  assert.equal(res.descriptionError, null);
  assert.equal(res.titleCount, 100);
  assert.equal(res.descriptionCount, 500);
  assert.equal(res.cleanTitle.length, 96);
});

test('formata bytes, cooldown MM:SS e flag de compressao em 8 MiB', () => {
  assert.equal(formatBytesCompact(0), '0 B');
  assert.equal(formatBytesCompact(1536), '1.5 KiB');
  assert.equal(formatBytesCompact(9316865), '8.89 MiB');
  assert.equal(formatCooldownMmSs(300), '05:00');
  assert.equal(formatCooldownMmSs(65), '01:05');
  assert.equal(formatCooldownMmSs(-4), '00:00');
  assert.equal(shouldCompressClientLog(CLIENT_LOG_MAX_UPLOAD_BYTES), false);
  assert.equal(shouldCompressClientLog(CLIENT_LOG_MAX_UPLOAD_BYTES + 1), true);
});

