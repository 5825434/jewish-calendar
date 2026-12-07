import '@hebcal/learning/dafYomi';
import { localPlaces } from './placeCatalog.ts';
import { calendar, DailyLearning, CandleLightingEvent, HDate, HavdalahEvent, Location, Zmanim } from '@hebcal/core';

export type Place = { id: string; name: string; latitude: number; longitude: number; zone: string; israel: boolean; candleMinutes?: number; elevation?: number; havdalahMinutes?: number; geoNameId?: number };

export const places: Place[] = [
  { id: 'jerusalem', name: 'ירושלים', latitude: 31.76904, longitude: 35.21633, zone: 'Asia/Jerusalem', israel: true, candleMinutes: 40 },
  { id: 'tel-aviv', name: 'תל אביב', latitude: 32.08088, longitude: 34.78057, zone: 'Asia/Jerusalem', israel: true },
  { id: 'haifa', name: 'חיפה', latitude: 32.81841, longitude: 34.9885, zone: 'Asia/Jerusalem', israel: true, candleMinutes: 30 },
  { id: 'beer-sheva', name: 'באר שבע', latitude: 31.25181, longitude: 34.7913, zone: 'Asia/Jerusalem', israel: true },
  { id: 'new-york', name: 'ניו יורק', latitude: 40.71427, longitude: -74.00597, zone: 'America/New_York', israel: false },
  { id: 'london', name: 'לונדון', latitude: 51.50853, longitude: -0.12574, zone: 'Europe/London', israel: false },
  { id: 'paris', name: 'פריז', latitude: 48.85341, longitude: 2.3488, zone: 'Europe/Paris', israel: false },
  ...localPlaces,
];

export function readStored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function dateKey(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function fromDateKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  return date;
}

export function shiftDate(key: string, days: number) {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function localDateKey(instant: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const get = (type: string) => parts.find(part => part.type === type)?.value;
  return [get('year'), get('month'), get('day')].join('-');
}

export function clock(instant: Date | undefined, zone: string) {
  return instant && Number.isFinite(+instant)
    ? new Intl.DateTimeFormat('he-IL', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant)
    : '—';
}

export const timeLabels = {
  sunrise: 'נץ החמה', dawn: 'עלות השחר', recognition: 'משיכיר', shemaMGA: 'סוף זמן שמע · מג״א',
  shemaGRA: 'סוף זמן שמע · גר״א', prayerMGA: 'סוף זמן תפילה · מג״א',
  prayerGRA: 'סוף זמן תפילה · גר״א', noon: 'חצות היום', earlyMincha: 'מנחה גדולה',
  lateMincha: 'מנחה קטנה', plag: 'פלג המנחה', sunset: 'שקיעה', night: 'צאת הכוכבים',
  midnight: 'חצות הלילה', candles: 'הדלקת נרות', havdalah: 'צאת שבת או חג',
};
export type TimeId = keyof typeof timeLabels;
export const timeIds = Object.keys(timeLabels) as TimeId[];

export const mgaMethods = {
  fixed72: '72 דקות קבועות',
  seasonal72: '72 דקות זמניות',
  seasonal90: '90 דקות זמניות',
  degrees16: '16.1 מעלות',
  degrees19: '19.8 מעלות',
} as const;
export type MgaMethod = keyof typeof mgaMethods;
export const defaultMgaMethod: MgaMethod = 'fixed72';

function mgaTimes(times: Zmanim, method: MgaMethod) {
  switch (method) {
    case 'degrees16': return [times.sofZmanShmaMGA16Point1(), times.sofZmanTfillaMGA16Point1()];
    case 'degrees19': return [times.sofZmanShmaMGA19Point8(), times.sofZmanTfillaMGA19Point8()];
    case 'seasonal72':
    case 'seasonal90': {
      const sunrise = +times.seaLevelSunrise();
      const dayLength = +times.seaLevelSunset() - sunrise;
      const margin = dayLength * (method === 'seasonal72' ? 72 : 90) / 720;
      const dawn = sunrise - margin;
      const hour = (dayLength + 2 * margin) / 12;
      return [new Date(dawn + 3 * hour), new Date(dawn + 4 * hour)];
    }
    default: return [times.sofZmanShmaMGA(), times.sofZmanTfillaMGA()];
  }
}

function hebcalLocation(place: Place) {
  return new Location(place.latitude, place.longitude, place.israel, place.zone, place.name, undefined, undefined, place.elevation);
}

export function dailyTimes(key: string, place: Place, method = defaultMgaMethod): Partial<Record<TimeId, Date>> {
  const date = new HDate(fromDateKey(key));
  const location = hebcalLocation(place);
  const useElevation = Boolean(place.elevation);
  const times = new Zmanim(location, date, useElevation);
  const timed = calendar({
    start: date, end: date, il: place.israel, location, candlelighting: true,
    candleLightingMins: place.candleMinutes, useElevation,
    ...(place.havdalahMinutes === undefined ? { havdalahDeg: 8.5 } : { havdalahMins: place.havdalahMinutes }),
  });
  const [shemaMGA, prayerMGA] = mgaTimes(times, method);
  return {
    sunrise: times.neitzHaChama(), dawn: times.alotHaShachar(), recognition: times.misheyakir(),
    shemaMGA, shemaGRA: times.sofZmanShma(),
    prayerMGA, prayerGRA: times.sofZmanTfilla(),
    noon: times.chatzot(), earlyMincha: times.minchaGedola(), lateMincha: times.minchaKetana(),
    plag: times.plagHaMincha(), sunset: times.sunset(), night: times.tzeit(8.5),
    midnight: times.chatzotNight(),
    candles: timed.find(event => event instanceof CandleLightingEvent)?.eventTime,
    havdalah: timed.find(event => event instanceof HavdalahEvent)?.eventTime,
  };
}

export function dafYomi(key: string) {
  return DailyLearning.lookup('dafYomi', new HDate(fromDateKey(key)), false)?.render('he');
}

export function hebrewDayKey(civilKey: string, instant: Date, sunset: Date | undefined) {
  return sunset && instant >= sunset ? shiftDate(civilKey, 1) : civilKey;
}

export function jewishEvents(start: string, end: string, israel: boolean) {
  return calendar({ start: new HDate(fromDateKey(start)), end: new HDate(fromDateKey(end)), il: israel, sedrot: true, omer: true });
}

export function quietJewishDay(key: string, times: Partial<Record<TimeId, Date>>, now: Date, israel: boolean) {
  const current = hebrewDayKey(key, now, times.sunset);
  return Boolean(times.havdalah && now < times.havdalah && current !== key)
    || fromDateKey(current).getDay() === 6
    || jewishEvents(current, current, israel).some(event => event.hasFlag('CHAG'));
}
