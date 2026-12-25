import test from 'node:test';
import assert from 'node:assert/strict';

import { STRINGS, LANGS, detectLanguage, t, formatScore } from '../../web/js/i18n.js';

test('every string key exists in both nl and en with non-empty text', () => {
  assert.deepEqual([...LANGS].sort(), ['en', 'nl']);
  const enKeys = Object.keys(STRINGS.en).sort();
  const nlKeys = Object.keys(STRINGS.nl).sort();

  assert.deepEqual(nlKeys, enKeys, 'nl and en must contain the exact same set of keys');
  assert.ok(enKeys.length > 40, 'Should have full localized string coverage');

  for (const key of enKeys) {
    assert.equal(typeof STRINGS.en[key], 'string', `en[${key}] must be a string`);
    assert.equal(typeof STRINGS.nl[key], 'string', `nl[${key}] must be a string`);
    assert.ok(STRINGS.en[key].trim().length > 0, `en[${key}] must not be empty`);
    assert.ok(STRINGS.nl[key].trim().length > 0, `nl[${key}] must not be empty`);
  }
});

test('language detection and formatting helpers work for nl and en', () => {
  assert.equal(detectLanguage('nl-NL'), 'nl');
  assert.equal(detectLanguage('nl-BE'), 'nl');
  assert.equal(detectLanguage('nl'), 'nl');
  assert.equal(detectLanguage('en-US'), 'en');
  assert.equal(detectLanguage('fr-FR'), 'en');

  assert.equal(t('nl', 'table.lantern.name'), 'Lantaarnfeest');
  assert.equal(t('en', 'table.lantern.name'), 'Lantern Festival');
  assert.equal(formatScore(12345, 'en'), '12,345');
  assert.equal(formatScore(12345, 'nl'), '12.345');
});
