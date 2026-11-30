import { useState } from 'react';
import { Temporal } from 'temporal-polyfill';
import type { CalendarEvent } from './MonthCalendar';
import { cloud, webReturnUrl } from './cloudClient';
import { type EventVersion, mergeVersions, sameVersion } from './googleMerge';

type DateTime = { date?: string; dateTime?: string; timeZone?: string };
type GoogleEvent = { id: string; etag: string; summary?: string; description?: string; status?: string;
  recurrence?: string[]; recurringEventId?: string; start?: DateTime; end?: DateTime };
type Link = { localId: string; googleId: string; base: EventVersion };
type Ledger = { calendar: string; zone: string; links: Link[] };
type Conflict = { link: Link; local: EventVersion | null; remote: EventVersion | null; google?: GoogleEvent; localChoice?: EventVersion; googleChoice?: EventVersion };
type Choice = { id: string; name: string };

async function call<T>(body: object): Promise<T> {
  const { data, error } = await cloud!.functions.invoke('google-calendar', { body });
  if (error) throw error;
  return data as T;
}

function localVersion(event: CalendarEvent): EventVersion {
  return { title: event.title, notes: event.notes, date: event.date, time: event.time ?? '' };
}

function googleVersion(event: GoogleEvent, zone: string): EventVersion | undefined {
  if (!event.start || !event.end || event.recurrence || event.recurringEventId || event.status === 'cancelled') return;
  const { start, end } = event;
  let date: string;
  let time = '';
  if (start.date && end.date && Temporal.PlainDate.from(start.date).add({ days: 1 }).toString() === end.date) {
    date = start.date;
  } else if (start.dateTime && end.dateTime) {
    const from = Temporal.Instant.from(start.dateTime).toZonedDateTimeISO(zone);
    const to = Temporal.Instant.from(end.dateTime).toZonedDateTimeISO(zone);
    if (!from.toPlainDate().equals(to.toPlainDate())) return;
    date = from.toPlainDate().toString();
    time = from.toPlainTime().toString({ smallestUnit: 'minute' });
  } else return;
  return { title: event.summary || '(ללא כותרת)', notes: event.description ?? '', date, time };
}

function googleEntry(version: EventVersion, zone: string, existing?: GoogleEvent) {
  let start: DateTime;
  let end: DateTime;
  const current = existing && googleVersion(existing, zone);
  if (current && current.date === version.date && current.time === version.time) {
    start = existing!.start!;
    end = existing!.end!;
  } else if (version.time) {
    const from = Temporal.PlainDateTime.from(`${version.date}T${version.time}`).toZonedDateTime(zone);
    const duration = existing?.start?.dateTime && existing.end?.dateTime
      ? Temporal.Instant.from(existing.start.dateTime).until(Temporal.Instant.from(existing.end.dateTime))
      : { minutes: 30 };
    start = { dateTime: from.toInstant().toString(), timeZone: zone };
    end = { dateTime: from.toInstant().add(duration).toString(), timeZone: zone };
  } else {
    start = { date: version.date };
    end = { date: Temporal.PlainDate.from(version.date).add({ days: 1 }).toString() };
  }
  return { summary: version.title, description: version.notes, start, end };
}

async function listEvents(calendar: string) {
  const entries: GoogleEvent[] = [];
  let page: string | undefined;
  do {
    const result: { items: GoogleEvent[]; next?: string } = await call({ action: 'events', calendar, page });
    entries.push(...result.items);
    page = result.next;
  } while (page);
  return entries;
}

function exportable(event: CalendarEvent) {
  return event.kind !== 'reminder' && event.kind !== 'task' && (!event.repeat || event.repeat === 'none');
}

export default function GoogleCalendar({ userId, events, zone, ledgers, saveLedger, updateEvents }: {
  userId: string; events: CalendarEvent[]; zone: string; ledgers: Ledger[]; saveLedger: (ledger: Ledger) => void;
  updateEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
}) {
  const [connected, setConnected] = useState<boolean>();
  const [calendars, setCalendars] = useState<Choice[]>([]);
  const [selected, setSelected] = useState(ledgers.length === 1 ? ledgers[0].calendar : '');
  const [eventId, setEventId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const ledger = ledgers.find(item => item.calendar === selected);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      if (navigator.locks) {
        await navigator.locks.request(`jc.google.${userId}`, { ifAvailable: true }, async lock => {
          if (!lock) throw new Error('sync-in-progress');
          await action();
        });
      } else await action();
    } catch {
      setMessage('פעולת Google Calendar לא הושלמה. בדוק את החיבור ונסה שוב.');
    } finally {
      setBusy(false);
    }
  }

  async function loadCalendars() {
    const status = await call<{ connected: boolean }>({ action: 'status' });
    setConnected(status.connected);
    if (!status.connected) return;
    const result = await call<{ items: Choice[] }>({ action: 'calendars' });
    setCalendars(result.items);
  }

  function editLocal(link: Link, value: EventVersion | null, remote?: GoogleEvent) {
    updateEvents(current => {
      const item = current.find(event => event.id === link.localId);
      if (!value) return current.filter(event => event.id !== link.localId);
      const changed: CalendarEvent = {
        id: link.localId, kind: 'personal', ...item, ...value, time: value.time || undefined,
        googleCalendar: selected, googleId: remote?.id ?? link.googleId,
      };
      return item ? current.map(event => event.id === link.localId ? changed : event) : [...current, changed];
    });
  }

  async function apply(link: Link, value: EventVersion | null, remote: EventVersion | null, existing: GoogleEvent | undefined, current: Ledger) {
    let saved = existing;
    if (!sameVersion(value, remote)) {
      if (existing && !existing.etag) throw new Error('missing-google-etag');
      const patch = value ? googleEntry(value, current.zone, existing) : null;
      const result = await call<{ stale?: boolean; item?: GoogleEvent }>({
        action: 'write', calendar: current.calendar, id: link.googleId, etag: existing?.etag, entry: patch,
      });
      if (result.stale) throw new Error('stale-google-event');
      saved = result.item;
    }
    editLocal(link, value, saved);
    const links = current.links.filter(item => item.googleId !== link.googleId);
    if (value) links.push({ ...link, base: value });
    const updated = { ...current, links };
    saveLedger(updated);
    return updated;
  }

  async function sync() {
    const list = await listEvents(selected);
    const remote = new Map(list.filter(item => item.status !== 'cancelled').map(item => [item.id, item]));
    const local = new Map(events.map(item => [item.id, item]));
    let current = ledger ?? { calendar: selected, zone, links: [] };
    const linked = new Set(current.links.map(item => item.googleId));
    const pending: Conflict[] = [];
    let unsupported = 0;
    for (const link of current.links) {
      const entry = local.get(link.localId);
      const google = remote.get(link.googleId);
      const remoteVersion = google ? googleVersion(google, current.zone) : null;
      if (remoteVersion === undefined || (entry && !exportable(entry))) {
        unsupported++;
        continue;
      }
      const localState = entry ? localVersion(entry) : null;
      const result = mergeVersions(link.base, localState, remoteVersion);
      if (result.conflict) pending.push({ link, local: localState, remote: remoteVersion, google, localChoice: result.localChoice, googleChoice: result.googleChoice });
      else if (!sameVersion(result.value, localState) || !sameVersion(result.value, remoteVersion)) {
        current = await apply(link, result.value, remoteVersion, google, current);
      } else if (!sameVersion(result.value, link.base)) {
        current = { ...current, links: current.links.filter(item => item.googleId !== link.googleId) };
        if (result.value) current.links.push({ ...link, base: result.value });
        saveLedger(current);
      }
    }
    for (const item of remote.values()) {
      if (linked.has(item.id)) continue;
      const base = googleVersion(item, current.zone);
      if (!base) { unsupported++; continue; }
      const existing = events.find(event => event.googleCalendar === selected && event.googleId === item.id);
      const id = existing?.id ?? 'google:' + selected + ':' + item.id;
      const link = { localId: id, googleId: item.id, base };
      if (existing && !sameVersion(localVersion(existing), base)) {
        pending.push({ link, local: localVersion(existing), remote: base, google: item });
        continue;
      }
      editLocal(link, base, item);
      current = { ...current, links: [...current.links, link] };
    }
    saveLedger(current);
    setConflicts(pending);
    setReviewed(true);
    setMessage((pending.length ? 'יש עריכות שמצריכות בחירה.' : 'הסנכרון הושלם.') + (unsupported ? ` דולגו ${unsupported} אירועים במבנה שאינו נתמך.` : ''));
  }

  async function exportEvent() {
    const event = events.find(item => item.id === eventId);
    if (!event || !exportable(event) || event.googleId || !ledger) return;
    const payload = new TextEncoder().encode(JSON.stringify([userId, selected, event.id]));
    const digest = await crypto.subtle.digest('SHA-256', payload);
    const id = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const base = localVersion(event);
    const remote = (await listEvents(selected)).find(item => item.id === id && item.status !== 'cancelled');
    if (remote) {
      const version = googleVersion(remote, ledger.zone);
      if (!version) throw new Error('unsupported');
      const link = { localId: event.id, googleId: id, base: version };
      if (!sameVersion(version, base)) {
        setConflicts(previous => [...previous, { link, local: base, remote: version, google: remote }]);
        return;
      }
      await apply(link, base, version, remote, ledger);
    } else {
      await apply({ localId: event.id, googleId: id, base }, base, null, undefined, ledger);
    }
    setEventId('');
    setMessage('האירוע קושר ליומן שנבחר.');
  }

  async function resolve(conflict: Conflict, value: EventVersion | null) {
    if (!ledger) return;
    // A deleted Google event may have a reserved ID. Recreate with a fresh ID if the local version wins.
    const link = value && !conflict.google
      ? { ...conflict.link, googleId: crypto.randomUUID().replaceAll('-', '') }
      : conflict.link;
    if (link.googleId === conflict.link.googleId) {
      await apply(link, value, conflict.remote, conflict.google, ledger);
    } else {
      await apply(link, value, null, undefined, { ...ledger, links: ledger.links.filter(item => item.googleId !== conflict.link.googleId) });
    }
    setConflicts(items => items.filter(item => item !== conflict));
  }

  const callback = new URLSearchParams(location.search).get('googleCalendar');
  return <section className="cloud-section">
    <h3>Google Calendar</h3>
    <p>בוחרים יומן ומסנכרנים אותו לפי דרישה. אירועים חוזרים ואירועים מרובי ימים מדולגים. אירועים מקומיים נשלחים ליומן רק לאחר בחירה מפורשת.</p>
    {callback === 'failed' && <p role="status">ההרשאה ליומן לא התקבלה.</p>}
    {message && <p role="status">{message}</p>}
    {connected === undefined && <button disabled={busy} onClick={() => void run(loadCalendars)}>בדיקת החיבור ליומן</button>}
    {connected === false && <button disabled={busy} onClick={() => void run(async () => {
      const result = await call<{ url: string }>({ action: 'connect', returnUrl: webReturnUrl() });
      location.assign(result.url);
    })}>מתן הרשאת Google Calendar</button>}
    {connected === true && <>
      <label>יומן Google לסנכרון<select value={selected}
        onChange={event => { setSelected(event.target.value); setEventId(''); setReviewed(false); setConflicts([]); }} disabled={busy}>
        <option value="">בחר יומן</option>
        {ledgers.filter(item => !calendars.some(calendar => calendar.id === item.calendar)).map(item => <option key={item.calendar} value={item.calendar}>יומן מקושר שאינו זמין כרגע</option>)}
        {calendars.map(calendar => <option value={calendar.id} key={calendar.id}>{calendar.name}</option>)}
      </select></label>
      <div className="form-row">
        <button disabled={busy || !calendars.some(calendar => calendar.id === selected)} onClick={() => void run(sync)}>סנכרון עכשיו</button>
        <button disabled={busy} onClick={() => void run(async () => {
          await call({ action: 'disconnect' });
          setConnected(false);
          setReviewed(false);
          setConflicts([]);
          setMessage('הרשאת Google Calendar בוטלה.');
        })}>ניתוק Google Calendar</button>
      </div>
      {reviewed && ledger && <div className="form-row">
        <label>אירוע מקומי לשליחה ליומן<select value={eventId} onChange={event => setEventId(event.target.value)}>
          <option value="">בחר אירוע</option>
          {events.filter(event => exportable(event) && !event.googleId).map(event => <option key={event.id} value={event.id}>{event.title} · {event.date}</option>)}
        </select></label>
        <button disabled={busy || !eventId} onClick={() => void run(exportEvent)}>קישור האירוע ליומן</button>
      </div>}
      {conflicts.map(conflict => <div className="time-setting" key={conflict.link.googleId}>
        <b>בחר גרסה לשמירה בשני היומנים</b>
        {([[conflict.localChoice ?? conflict.local, 'לוח יהודי'], [conflict.googleChoice ?? conflict.remote, 'Google Calendar']] as const).map(([version, name]) =>
          <div key={name}><p>{name} · {version ? <>{version.title} · <bdi>{version.date} {version.time}</bdi>{version.notes && <> · {version.notes}</>}</> : 'האירוע נמחק'}</p>
            <button disabled={busy} onClick={() => void run(() => resolve(conflict, version))}>שמירת גרסת {name}</button></div>)}
      </div>)}
    </>}
  </section>;
}

export type { Ledger };
