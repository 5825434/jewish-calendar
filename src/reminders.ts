import { useEffect, useMemo, useState } from 'react';
import { Temporal } from 'temporal-polyfill';
import { CalendarEvent, occursOn } from './MonthCalendar';
import { Preferences } from './CalendarSettings';
import { dailyTimes, Place, quietJewishDay, readStored, shiftDate, TimeId, timeLabels } from './jewishDay';

type Reminder = { id: string; title: string; at: number; sound?: boolean };
const minute = 60_000;

function eventTime(day: string, time: string, zone: string) {
  return Temporal.PlainDateTime.from(`${day}T${time}`).toZonedDateTime(zone).epochMilliseconds;
}

export function useReminders(now: Date, today: string, place: Place, events: CalendarEvent[], preferences: Preferences) {
  const [dismissed, setDismissed] = useState<Record<string, number>>(() => readStored('jc.alerts.dismissed', {}));
  const [snoozed, setSnoozed] = useState<Reminder[]>(() => readStored('jc.alerts.snoozed', []));
  const [shown, setShown] = useState<Reminder | undefined>();
  const candidates = useMemo(() => {
    const result: Reminder[] = [];
    for (let offset = 0; offset < 8; offset++) {
      const day = shiftDate(today, offset);
      for (const event of events) {
        if (!event.time || event.alert === undefined || !occursOn(event, day)) continue;
        result.push({ id: `${event.id}-${day}-${event.time}-${event.alert}-${place.zone}`, title: event.title, at: eventTime(day, event.time, place.zone) - event.alert * minute, sound: event.sound });
      }
      if (!Object.keys(preferences.alerts).length) continue;
      const times = dailyTimes(day, place);
      for (const id of Object.keys(preferences.alerts) as TimeId[]) {
        const lead = preferences.alerts[id];
        const time = times[id];
        if (lead === undefined || !time || !Number.isFinite(+time)) continue;
        result.push({ id: `${place.id}-${id}-${day}-${lead}`, title: timeLabels[id], at: +time - lead * minute });
      }
    }
    return [...result, ...snoozed].sort((a, b) => a.at - b.at);
  }, [events, today, place, preferences.alerts, snoozed]);
  const todayTimes = useMemo(() => preferences.quiet ? dailyTimes(today, place) : undefined, [preferences.quiet, today, place]);
  const quiet = todayTimes && quietJewishDay(today, todayTimes, now, place.israel);

  useEffect(() => {
    localStorage.setItem('jc.alerts.dismissed', JSON.stringify(dismissed));
    localStorage.setItem('jc.alerts.snoozed', JSON.stringify(snoozed));
  }, [dismissed, snoozed]);

  useEffect(() => {
    if (shown) return;
    const due = candidates.find(reminder => !dismissed[reminder.id] && reminder.at <= +now && reminder.at > +now - 2 * minute);
    if (!due) return;
    setDismissed(previous => Object.fromEntries([...Object.entries(previous).filter(([, stamp]) => stamp > +now - 9 * 86400_000), [due.id, +now]]));
    setSnoozed(previous => previous.filter(item => item.id !== due.id && item.at > +now - 2 * minute));
    if (quiet) return;
    setShown(due);
    if (preferences.alertMode === 'system' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(due.title, { tag: due.id, silent: !due.sound });
      } catch {
        // Some mobile browsers support notifications only through a service worker.
      }
    }
    if (due.sound && 'AudioContext' in window) {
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
  }, [candidates, dismissed, now, preferences.alertMode, quiet, shown]);

  function snooze() {
    if (!shown) return;
    const at = Date.now() + 5 * minute;
    setSnoozed(previous => [...previous, { ...shown, id: `${shown.id}-snooze-${at}`, at }]);
    setShown(undefined);
  }

  return {
    shown, snooze, close: () => setShown(undefined),
    next: candidates.find(reminder => reminder.at > +now && !dismissed[reminder.id]),
  };
}
