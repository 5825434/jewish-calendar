import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeBackup, readBackup } from '../src/backup.ts';

const snapshot = {
  version: 1,
  tasks: [{id:'1', title:'משימה', done:false, date:'2026-12-01'}],
  events: [{id:'2', title:'אירוע', date:'2026-12-01', notes:'', kind:'personal', googleId:'third-party-id'}],
  preferences: {theme:'system', activePlace:'jerusalem', savedPlaces:[], times:['sunset'], hidden:[], quiet:false, alerts:{}, alertMode:'app'},
};

test('round trips calendar data without cloud links or account details', () => {
  const result = readBackup(makeBackup({ ...snapshot, token: 'unused' }));
  assert.deepEqual(result.tasks, snapshot.tasks);
  assert.equal(result.events[0].title, 'אירוע');
  assert.ok(!('googleId' in result.events[0]));
  assert.ok(!('token' in result));
});

test('rejects invalid event dates and settings', () => {
  assert.throws(() => readBackup(JSON.stringify({...snapshot, events: [{...snapshot.events[0], date:'2026-02-30'}]})));
  assert.throws(() => readBackup(JSON.stringify({...snapshot, preferences: {...snapshot.preferences, times: ['unknown']}})));
});
