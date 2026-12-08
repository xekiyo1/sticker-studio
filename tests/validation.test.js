import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMedia, normalizePhone } from '../desktop/validation.js';
test('accepts WebP and Ogg signatures', () => {
  assert.doesNotThrow(() => validateMedia('sticker', Buffer.from('RIFF0000WEBP')));
  assert.doesNotThrow(() => validateMedia('audio', Buffer.from('OggS')));
});
test('rejects wrong type and truncated files', () => {
  assert.throws(() => validateMedia('sticker', Buffer.from('RIFF')));
  assert.throws(() => validateMedia('audio', Buffer.from('WEBP')));
  assert.throws(() => validateMedia('file', Buffer.from('OggS')));
});
test('rejects files larger than the local size limit', () => {
  assert.throws(() => validateMedia('audio', Buffer.alloc(20 * 1024 * 1024 + 1)));
});
test('formats international phone and allows empty saved session', () => {
  assert.equal(normalizePhone('+56 9 1234 5678'), '56912345678');
  assert.equal(normalizePhone(''), '');
  assert.throws(() => normalizePhone('abc'));
  assert.throws(() => normalizePhone('123'));
  assert.throws(() => normalizePhone(123));
});
