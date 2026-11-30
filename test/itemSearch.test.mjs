import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesSearch } from '../src/itemSearch.ts';

test('search matches Hebrew text with or without niqqud and combines terms across fields', () => {
  assert.ok(matchesSearch('שבת קומה', 'שַׁבָּת', 'קומה 2'));
  assert.ok(matchesSearch('MEETING', 'Meeting'));
  assert.ok(matchesSearch(' ', 'anything'));
  assert.ok(!matchesSearch('שבת קומה', 'שַׁבָּת', ''));
});
