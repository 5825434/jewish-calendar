import { useEffect, useMemo, useRef, useState } from 'react';
import { accountKey } from './cloudConfig';
import { alarmInstant, relativeAlarmInstant } from './alarmSchedule';
import { CalendarEvent, occursOn } from './MonthCalendar';
import { Preferences } from './CalendarSettings';
import { clock, dailyTimes, localDateKey, Place, quietJewishDay, readStored, shiftDate, TimeId, timeLabels } from './jewishDay';

type Reminder = { id: string; title: string; at: number; sound?: boolean; high?: boolean; zone?: string };
const minute = 60_000;

export function useReminders(now: Date, today: string, place: Place, events: CalendarEvent[], preferences: Preferences, persistent: boolean, userId?: string) {
  const [dismissed, setDismissed] = useState<Record<string, number>>(() => persistent ? readStored(accountKey('jc.alerts.dismissed', userId), {}) : {});
  const [snoozed, setSnoozed] = useState<Reminder[]>(() => persistent ? readStored(accountKey('jc.alerts.snoozed', userId), []) : []);
  const delivered = useRef(new Set<string>());
  const [queue, setQueue] = useState<Reminder[]>([]);
  const shown = queue[0];
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const deviceToday = localDateKey(now, deviceZone);
  const candidates = useMemo(() => {
    const result: Reminder[] = [];
    for (let offset = -1; offset < 8; offset++) {
      const day = shiftDate(today, offset);
      const deviceDay = shiftDate(deviceToday, offset);
      for (const alarm of preferences.fixedAlarms ?? []) {
        const at = alarmInstant(deviceDay, alarm.time, deviceZone);
        result.push({ id: `clock-${alarm.id}-${deviceDay}-${alarm.time}-${deviceZone}`, title: alarm.title, at, sound: alarm.sound, zone: deviceZone });
      }
      for (const event of events) {
        if (!event.time || event.alert === undefined || !occursOn(event, day) || event.completedDates?.includes(day)) continue;
        result.push({ id: `${event.id}-${day}-${event.time}-${event.alert}-${place.zone}`, title: event.title, at: alarmInstant(day, event.time, place.zone) - event.alert * minute, sound: event.sound, high: event.priority === 'high' });
      }
      if (!Object.keys(preferences.alerts).length) continue;
      const times = dailyTimes(day, place, preferences.mgaMethod);
      for (const id of Object.keys(preferences.alerts) as TimeId[]) {
        const lead = preferences.alerts[id];
        const time = times[id];
        if (lead === undefined || !time || !Number.isFinite(+time)) continue;
        result.push({ id: `${place.id}-${id}-${day}-${lead}${preferences.mgaMethod && preferences.mgaMethod !== 'fixed72' && (id === 'shemaMGA' || id === 'prayerMGA') ? '-' + preferences.mgaMethod : ''}`, title: timeLabels[id], at: relativeAlarmInstant(time, lead), sound: preferences.timeSounds?.[id] });
      }
    }
    return [...result, ...snoozed].sort((a, b) => a.at - b.at);
  }, [events, today, deviceToday, deviceZone, place, preferences.fixedAlarms, preferences.alerts, preferences.mgaMethod, preferences.timeSounds, snoozed]);
  const todayTimes = useMemo(() => preferences.quiet ? dailyTimes(today, place) : undefined, [preferences.quiet, today, place]);
  const jewishQuiet = Boolean(todayTimes && quietJewishDay(today, todayTimes, now, place.israel));
  const { quietFrom, quietUntil } = preferences;
  const localTime = clock(now, place.zone);
  const quiet = jewishQuiet || Boolean(quietFrom && quietUntil && quietFrom !== quietUntil
    && (quietFrom < quietUntil ? localTime >= quietFrom && localTime < quietUntil : localTime >= quietFrom || localTime < quietUntil));

  useEffect(() => {
    if (!persistent) return;
    localStorage.setItem(accountKey('jc.alerts.dismissed', userId), JSON.stringify(dismissed));
    localStorage.setItem(accountKey('jc.alerts.snoozed', userId), JSON.stringify(snoozed));
  }, [dismissed, snoozed, userId, persistent]);

  useEffect(() => {
    const due = candidates.filter(reminder => !dismissed[reminder.id] && !delivered.current.has(reminder.id) && reminder.at <= +now && reminder.at > +now - 2 * minute)
      .sort((a, b) => Number(Boolean(b.high)) - Number(Boolean(a.high)) || a.at - b.at);
    if (!due.length) return;
    delivered.current = new Set(due.map(reminder => reminder.id));
    setDismissed(previous => Object.fromEntries([
      ...Object.entries(previous).filter(([, stamp]) => stamp > +now - 9 * 86400_000),
      ...due.map(reminder => [reminder.id, +now] as const),
    ]));
    setSnoozed(previous => previous.filter(item => !due.some(reminder => reminder.id === item.id) && item.at > +now - 2 * minute));
    if (quiet) return;
    setQueue(previous => [...previous, ...due]);
    if (preferences.alertMode === 'system' && window.desktopAlarm) {
      for (const reminder of due) void window.desktopAlarm.notify(reminder.title, Boolean(reminder.sound)).catch(() => {});
      return;
    }
    if (preferences.alertMode === 'system' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        for (const reminder of due) new Notification(reminder.title, { tag: reminder.id, silent: true });
      } catch {
        // Some mobile browsers support notifications only through a service worker.
      }
    }
    if (due.some(reminder => reminder.sound) && 'AudioContext' in window) {
      try {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.connect(gain).connect(audio.destination);
        gain.gain.value = 0.08;
        oscillator.frequency.value = 660;
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.25);
        oscillator.onended = () => { void audio.close(); };
        if (audio.state === 'suspended') void audio.close();
      } catch {
        // The browser may require a user gesture before allowing audio.
      }
    }
  }, [candidates, dismissed, now, preferences.alertMode, quiet]);

  function snooze(minutes: number) {
    if (!shown || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;
    const at = Date.now() + minutes * minute;
    setSnoozed(previous => [...previous, { ...shown, id: `${shown.id}-snooze-${at}`, at }]);
    setQueue(previous => previous.slice(1));
  }

  return {
    shown, snooze, close: () => setQueue(previous => previous.slice(1)),
    next: candidates.find(reminder => reminder.at > +now && !dismissed[reminder.id]),
  };
}
