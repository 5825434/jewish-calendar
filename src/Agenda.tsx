import { CalendarEvent, kindLabels, occursOn } from './MonthCalendar';
import { dateKey, fromDateKey, jewishEvents, shiftDate } from './jewishDay';
import { useMemo, useState } from 'react';
import { matchesSearch } from './itemSearch';
import { hebrewDate } from './scheduleDate';

export default function Agenda({ date, days, israel, events, openDay }: {
  date: string; days: number; israel: boolean; events: CalendarEvent[]; openDay: (date: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [highOnly, setHighOnly] = useState(false);
  const holidays = useMemo(() => jewishEvents(date, shiftDate(date, days - 1), israel), [date, days, israel]);
  const rows = Array.from({ length: days }, (_, i) => {
    const key = shiftDate(date, i);
    return {
      key,
      personal: events.filter(event => matchesSearch(query, event.title, event.notes) && occursOn(event, key) && (kind === 'all' || event.kind === kind) && (!highOnly || event.priority === 'high'))
        .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title, 'he')),
      jewish: kind === 'all' && !highOnly ? holidays.filter(event => dateKey(event.getDate().greg()) === key && matchesSearch(query, event.render('he'))) : [],
    };
  }).filter(row => (days <= 7 && !query.trim()) || row.personal.length || row.jewish.length);
  return <section className="panel">
    <div className="form-row filters">
      <label>חיפוש בטווח המוצג<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>סוג אירוע<select value={kind} onChange={event => setKind(event.target.value)}>
        <option value="all">כל הסוגים</option>
        {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="inline-option"><input type="checkbox" checked={highOnly} onChange={event => setHighOnly(event.target.checked)} /> עדיפות גבוהה בלבד</label>
    </div>
    {rows.length === 0 && <p className="muted">אין אירועים בטווח שנבחר.</p>}
    {rows.map(row => <div className="agenda-day" key={row.key}>
      <button className="date-link" onClick={() => openDay(row.key)}>{hebrewDate(fromDateKey(row.key))} · {new Intl.DateTimeFormat('he-IL', { weekday: 'short', day: 'numeric', month: 'short' }).format(fromDateKey(row.key))}</button>
      {row.jewish.map((event, i) => <p key={i}>{event.render('he')}</p>)}
      {row.personal.map(event => <p key={event.id}>{event.time && <time>{event.time} · </time>}{event.title} <small>{kindLabels[event.kind]}{event.completedDates?.includes(row.key) ? ' · הושלמה' : ''}</small></p>)}
      {!row.jewish.length && !row.personal.length && <small>אין אירועים</small>}
    </div>)}
  </section>;
}
