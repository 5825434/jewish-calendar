import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeVersions } from '../src/googleMerge.ts';

const base = { title: 'פגישה', notes: '', date: '2026-12-01', time: '18:00' };

test('merges edits to different fields', () => {
  const result = mergeVersions(base, { ...base, time: '19:00' }, { ...base, notes: 'קומה 2' });
  assert.deepEqual(result.value, { ...base, time: '19:00', notes: 'קומה 2' });
});

test('asks about conflicting updates and preserves independent edits regardless of choice', () => {
  const result = mergeVersions(base, { ...base, time: '19:00' }, { ...base, time: '20:00', notes: 'קומה 2' });
  assert.deepEqual(result.conflict, ['time']);
  assert.deepEqual(result.localChoice, { ...base, time: '19:00', notes: 'קומה 2' });
  assert.deepEqual(result.googleChoice, { ...base, time: '20:00', notes: 'קומה 2' });
});

test('propagates deletion of an unchanged event and preserves deletion-versus-edit conflicts', () => {
  assert.deepEqual(mergeVersions(base, null, base), { value: null });
  assert.deepEqual(mergeVersions(base, { ...base, time: '20:00' }, null), { conflict: ['deletion'] });
  assert.deepEqual(mergeVersions(base, null, null), { value: null });
});
