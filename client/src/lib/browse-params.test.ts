import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBrowseParams } from './browse-params.ts';

test('parses valid params', () => {
  assert.deepEqual(
    parseBrowseParams({ genre: '28', year: '2024', rating: '7.5', lang: 'ko', sort: 'title', new: 'true', free: 'true', page: '3' }),
    { genre: 28, year: 2024, rating: 7.5, lang: 'ko', sort: 'title', new: true, free: true, page: 3 },
  );
});

test('defaults and drops anything the API would reject', () => {
  assert.deepEqual(
    parseBrowseParams({
      genre: 'abc',
      year: '1',
      rating: '99',
      lang: 'EN',
      sort: 'x',
      new: 'maybe',
      free: 'yes',
      page: '-3',
    }),
    { genre: undefined, year: undefined, rating: undefined, lang: undefined, sort: 'popularity', new: undefined, free: undefined, page: 1 },
  );
  assert.equal(parseBrowseParams({ page: '501' }).page, 1);
  assert.equal(parseBrowseParams({ page: '2.5' }).page, 1);
  assert.equal(parseBrowseParams({ genre: ['1', '2'] }).genre, undefined); // repeated param
  assert.equal(parseBrowseParams({ rating: '' }).rating, undefined);
  assert.equal(parseBrowseParams({ rating: '0' }).rating, 0);
  assert.equal(parseBrowseParams({ sort: 'constructor' }).sort, 'popularity'); // prototype key
});
