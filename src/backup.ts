import { z } from 'zod';
import type { Snapshot } from './App';
import { mgaMethods, timeIds } from './jewishDay.ts';

const id = z.string().min(1).max(3000);
const date = z.iso.date();
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const lead = z.number().int().min(0).max(1440);
const zman = z.enum(timeIds);
const schedule = z.object({
  id,
  title: z.string().min(1).max(2000),
  time: time.optional(),
  repeat: z.enum(['none', 'weekly', 'monthly', 'gregorian', 'hebrew']).optional(),
  priority: z.enum(['normal', 'high']).optional(),
  alert: lead.optional(),
  sound: z.boolean().optional(),
});
const zone = z.string().refine(value => {
  try {
    new Intl.DateTimeFormat('he-IL', { timeZone: value });
    return true;
  } catch {
    return false;
  }
});
const backup = z.object({
  version: z.literal(1),
  tasks: z.array(schedule.extend({ done: z.boolean(), date: date.optional(), doneDates: z.array(date).optional() })),
  events: z.array(schedule.extend({
    date, notes: z.string(), kind: z.enum(['personal', 'birthday', 'anniversary', 'yahrzeit', 'reminder']),
  })),
  preferences: z.object({
    theme: z.enum(['system', 'light', 'dark']),
    activePlace: id,
    savedPlaces: z.array(z.object({
      id, name: z.string().min(1), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
      zone, israel: z.boolean(), candleMinutes: z.number().int().min(1).max(120).optional(),
      elevation: z.number().int().min(0).max(9000).optional(), havdalahMinutes: z.number().int().min(1).max(180).optional(),
    })),
    times: z.array(zman), timesVersion: z.literal(2).optional(),
    fixedAlarms: z.array(z.object({ id, title: z.string().min(1).max(90), time, sound: z.boolean() })).optional(), hidden: z.array(z.enum(['times', 'tasks', 'reminders'])),
    mgaMethod: z.enum(Object.keys(mgaMethods) as (keyof typeof mgaMethods)[]).optional(),
    quiet: z.boolean(), quietFrom: time.or(z.literal('')).optional(), quietUntil: time.or(z.literal('')).optional(),
    timeSounds: z.partialRecord(zman, z.boolean()).optional(),
    alerts: z.partialRecord(zman, z.number().int().min(-1440).max(1440)), alertMode: z.enum(['app', 'system']),
  }),
});

export function readBackup(raw: string): Snapshot {
  return backup.parse(JSON.parse(raw));
}

export function makeBackup(snapshot: Snapshot) {
  return JSON.stringify(backup.parse(snapshot), null, 2);
}
