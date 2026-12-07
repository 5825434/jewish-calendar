import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alarmInstant, relativeAlarmInstant } from '../src/alarmSchedule.ts';
import { dailyTimes, dafYomi, places } from '../src/jewishDay.ts';

test('anchors a daily alarm to the device zone across the daylight-saving change', () => {
  assert.equal(new Date(alarmInstant('2026-03-07', '07:00', 'America/New_York')).toISOString(), '2026-03-07T12:00:00.000Z');
  assert.equal(new Date(alarmInstant('2026-03-08', '07:00', 'America/New_York')).toISOString(), '2026-03-08T11:00:00.000Z');
});

test('schedules alerts on either side of a zman', () => {
  const sunset = dailyTimes('2026-11-27', places[0]).sunset;
  assert.equal(relativeAlarmInstant(sunset, 15), +sunset - 900000);
  assert.equal(relativeAlarmInstant(sunset, -15), +sunset + 900000);
});

test('calculates sunrise and displays the Bavli page at the start of the fourteenth cycle', () => {
  const { sunrise, sunset } = dailyTimes('2026-11-27', places[0]);
  assert.ok(+sunrise < +sunset);
  assert.match(dafYomi('2020-01-05'), /ברכות דף ב׳/);
  assert.match(dafYomi('2020-01-06'), /ברכות דף ג׳/);
});
