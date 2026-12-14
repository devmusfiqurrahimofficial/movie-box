import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeNext, validateRows, type LinkRow } from './admin-rules.ts';

const row = (p: Partial<LinkRow> = {}): LinkRow => ({
  label: 'Drive',
  url: 'https://drive.google.com/x',
  quality: '1080p',
  size: '1.4 GB',
  ...p,
});

test('validateRows accepts good rows and empty drafts', () => {
  assert.equal(validateRows([row(), row({ quality: '', size: '' })], true), null);
  assert.equal(validateRows([], false), null);
});

test('validateRows rejects bad input with the row number', () => {
  assert.match(validateRows([row(), row({ label: '  ' })], false)!, /Link 2: label/);
  assert.match(validateRows([row({ url: 'http://x.com' })], false)!, /https/);
  assert.match(validateRows([row({ url: 'javascript:alert(1)' })], false)!, /https/);
  assert.match(validateRows([row({ url: 'https://' })], false)!, /https/);
  assert.match(validateRows([row({ label: 'x'.repeat(101) })], false)!, /too long/);
  assert.match(validateRows([row({ quality: '<b>' })], false)!, /quality/);
  assert.match(validateRows([row({ size: 'huge' })], false)!, /size/);
  assert.match(validateRows([], true)!, /at least one link/);
  assert.match(validateRows(Array.from({ length: 21 }, () => row()), false)!, /20/);
});

test('safeNext only allows /admin paths', () => {
  assert.equal(safeNext('/admin/links'), '/admin/links');
  assert.equal(safeNext('/admin'), '/admin');
  assert.equal(safeNext('/admin?x=1'), '/admin?x=1');
  for (const bad of [null, '', '//evil.com', 'https://evil.com/admin', '/administrator', '/', '/admin\\@evil.com', '/movie/1'])
    assert.equal(safeNext(bad), '/admin', String(bad));
});
