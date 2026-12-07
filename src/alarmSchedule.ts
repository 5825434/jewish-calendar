import { Temporal } from 'temporal-polyfill';

export type FixedAlarm = { id: string; title: string; time: string; sound: boolean };

export function alarmInstant(day: string, time: string, zone: string) {
  return Temporal.PlainDateTime.from(`${day}T${time}`).toZonedDateTime(zone).epochMilliseconds;
}

export function relativeAlarmInstant(time: Date, minutesBefore: number) {
  return +time - minutesBefore * 60_000;
}

export function relativeAlarmLabel(minutesBefore: number) {
  if (minutesBefore === 0) return 'בזמן עצמו';
  return minutesBefore > 0 ? `${minutesBefore} דקות מראש` : `${-minutesBefore} דקות אחרי`;
}
