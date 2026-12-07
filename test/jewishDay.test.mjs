import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HDate } from '@hebcal/core';
import { dailyTimes, fromDateKey, hebrewDayKey, jewishEvents, localDateKey, places, quietJewishDay } from '../src/jewishDay.ts';

const [jerusalem, , , , newYork] = places;

test('uses the active time zone across the civil date boundary', () => {
  const now = new Date('2026-11-30T23:30:00Z');
  assert.equal(localDateKey(now, jerusalem.zone), '2026-12-01');
  assert.equal(localDateKey(now, newYork.zone), '2026-11-30');
});

test('starts the next Hebrew date at sunset in Jerusalem', () => {
  const key = '2026-09-11';
  const { sunset } = dailyTimes(key, jerusalem);
  assert.equal(hebrewDayKey(key, new Date(+sunset - 1), sunset), key);
  assert.equal(hebrewDayKey(key, sunset, sunset), '2026-09-12');
  const newYear = new HDate(fromDateKey('2026-09-12'));
  assert.deepEqual([newYear.getDate(), newYear.getMonth(), newYear.getFullYear()], [1, 7, 5787]);
});

test('matches Hebcal’s published Jerusalem times to within one minute', () => {
  const { sunset, shemaGRA, shemaMGA, noon, candles } = dailyTimes('2026-11-27', jerusalem);
  for (const [actual, reference] of [
    [sunset, '16:36'], [shemaGRA, '08:52'], [shemaMGA, '08:16'], [noon, '11:27'], [candles, '15:55'],
  ]) {
    assert.ok(Math.abs(+actual - Date.parse(`2026-11-27T${reference}:00+02:00`)) <= 60_000, reference);
  }
});

test('uses DST offsets for the location and respects the Diaspora festival calendar', () => {
  const summer = dailyTimes('2026-07-03', newYork).sunset;
  const winter = dailyTimes('2026-11-27', newYork).sunset;
  const offset = date => new Intl.DateTimeFormat('en', { timeZone: newYork.zone, timeZoneName: 'shortOffset' }).formatToParts(date).find(part => part.type === 'timeZoneName').value;
  assert.equal(offset(summer), 'GMT-4');
  assert.equal(offset(winter), 'GMT-5');
  const pesach = '2026-04-03';
  assert.ok(jewishEvents(pesach, pesach, false).some(event => event.hasFlag('CHAG')));
  assert.ok(!jewishEvents(pesach, pesach, true).some(event => event.hasFlag('CHAG')));
});

test('stays quiet through the end of Shabbat and handles a holiday immediately after it', () => {
  for (const [date, nextDayIsHoliday] of [['2026-11-28', false], ['2026-09-12', true]]) {
    const times = dailyTimes(date, jerusalem);
    assert.ok(quietJewishDay(date, times, new Date(+times.sunset + 60_000), true));
    if (nextDayIsHoliday) {
      assert.ok(times.candles && !times.havdalah);
    } else {
      assert.ok(times.havdalah);
      assert.equal(quietJewishDay(date, times, new Date(+times.havdalah + 60_000), true), false);
    }
  }
});

test('supports a custom elevation and fixed havdalah offset', () => {
  const baseline = dailyTimes('2026-11-28', jerusalem);
  const custom = dailyTimes('2026-11-28', { ...jerusalem, elevation: 750, havdalahMinutes: 72 });
  assert.ok(custom.sunset > baseline.sunset);
  assert.ok(Math.abs((custom.havdalah - custom.sunset) / 60_000 - 72) < 1);
  assert.equal(+custom.night, +baseline.night);
});

test('switches both MGA deadlines using the same day definition without changing GRA or sunset', () => {
  const date = '2026-12-07';
  const fixed = dailyTimes(date, jerusalem);
  const seasonal72 = dailyTimes(date, jerusalem, 'seasonal72');
  const seasonal90 = dailyTimes(date, jerusalem, 'seasonal90');
  const angle16 = dailyTimes(date, jerusalem, 'degrees16');
  const angle19 = dailyTimes(date, jerusalem, 'degrees19');
  for (const time of ['shemaMGA', 'prayerMGA']) {
    assert.ok(seasonal72[time] > fixed[time]); // A winter day is shorter than 12 hours.
    assert.ok(seasonal90[time] < seasonal72[time]);
    assert.ok(angle19[time] < angle16[time]);
  }
  for (const times of [seasonal72, seasonal90, angle16, angle19]) {
    assert.equal(+times.shemaGRA, +fixed.shemaGRA);
    assert.equal(+times.prayerGRA, +fixed.prayerGRA);
    assert.equal(+times.sunset, +fixed.sunset);
  }
});

test('new city presets use their local coordinates and match published Hebcal solar times', () => {
  const fixtures = [
    ['bnei-brak', 295514, '06:26', '16:36'],
    ['beit-shemesh', 295432, '06:24', '16:36'],
    ['beitar-illit', 284375, '06:24', '16:36'],
    ['rekhasim', 293721, '06:26', '16:33'],
    ['eilat', 295277, '06:20', '16:41'],
  ];
  assert.equal(new Set(places.map(place => place.id)).size, places.length);
  for (const [id, geoNameId, sunrise, sunset] of fixtures) {
    const place = places.find(item => item.id === id);
    assert.equal(place.geoNameId, geoNameId);
    assert.equal(place.zone, 'Asia/Jerusalem');
    const times = dailyTimes('2026-12-04', place);
    assert.ok(Math.abs(+times.sunrise - Date.parse(`2026-12-04T${sunrise}:00+02:00`)) <= 60_000, id);
    assert.ok(Math.abs(+times.sunset - Date.parse(`2026-12-04T${sunset}:00+02:00`)) <= 60_000, id);
    assert.ok(+times.candles < +times.sunset, id);
  }
});
