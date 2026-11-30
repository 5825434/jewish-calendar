import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, X, Star } from 'lucide-react';
import { calendar as hebcal, HDate, gematriya } from '@hebcal/core';
import './month-calendar.css';

type EventKind = 'personal' | 'birthday' | 'yahrzeit' | 'reminder';
type JewishDayEvent = { id: string; title: string; date: string; category: string };
type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  kind: EventKind;
  notes: string;
};

const STORAGE_KEY = 'jc.events.v1';
const weekdays = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
const kindLabels: Record<EventKind, string> = {
  personal: 'אירוע אישי',
  birthday: 'יום הולדת',
  yahrzeit: 'יארצייט / אזכרה',
  reminder: 'תזכורת',
};

function dateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromDateKey(value: string) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function hebrewDate(date: Date, year = false) {
  const h = new HDate(date);
  return gematriya(h.getDate()) + ' ב' + new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {month:'long'}).format(date) + (year ? ' ' + gematriya(h.getFullYear()) : '');
}
function monthStart(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() - new HDate(d).getDate() + 1);
  return d;
}
function monthLabel(date: Date) {
  const h = new HDate(date);
  return new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {month:'long'}).format(date) + ' ' + gematriya(h.getFullYear());
}
function hebrewMonthDay(date: Date) {
  return gematriya(new HDate(date).getDate());
}

function readEvents(): CalendarEvent[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export default function MonthCalendar() {
  const today = new Date();
  const [visibleMonth, setVisibleMonth] = useState(monthStart(today));
  const [selectedDate, setSelectedDate] = useState(dateKey(today));
  const [events, setEvents] = useState<CalendarEvent[]>(readEvents);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<EventKind>('personal');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  }, [events]);

  const cells = useMemo(() => {
    const first = visibleMonth;
    const offset = first.getDay();
    const days = new HDate(first).daysInMonth();
    const count = Math.ceil((offset + days) / 7) * 7;
    return Array.from({ length: count }, (_, index) => {
      const day = index - offset + 1;
      return new Date(first.getFullYear(), first.getMonth(), first.getDate() + day - 1, 12);
    });
  }, [visibleMonth]);

  const selectedEvents = events
    .filter(event => event.date === selectedDate)
    .sort((a, b) => a.title.localeCompare(b.title, 'he'));

  const jewishEvents = useMemo<JewishDayEvent[]>(() => {
    const generated = hebcal({ year: new HDate(visibleMonth).getFullYear(), isHebrewYear: true, il: true, sedrot: true, omer: true });
    return generated.map((event, index) => {
      const gregorianDate = event.getDate().greg();
      return { id: 'jewish-' + index + '-' + dateKey(gregorianDate), title: event.render('he') || event.getDesc(), date: dateKey(gregorianDate), category: event.getDesc() };
    });
  }, [visibleMonth]);

  const selectedJewishEvents = jewishEvents.filter(event => event.date === selectedDate);

  const monthEvents = events.filter(event => {
    const date = fromDateKey(event.date);
    return dateKey(monthStart(date)) === dateKey(visibleMonth);
  });

  function changeMonth(amount: number) {
    const next = new Date(visibleMonth);
    next.setDate(next.getDate() + (amount > 0 ? new HDate(next).daysInMonth() : -1));
    const first = monthStart(next);
    setVisibleMonth(first);
    setSelectedDate(dateKey(first));
  }

  function addEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    setEvents(current => [...current, {
      id: crypto.randomUUID(),
      title: title.trim(),
      date: selectedDate,
      kind,
      notes: notes.trim(),
    }]);
    setTitle('');
    setNotes('');
    setKind('personal');
    setShowForm(false);
  }

  function removeEvent(id: string) {
    setEvents(current => current.filter(event => event.id !== id));
  }

  return (
    <section className="calendar-workspace" aria-label="לוח שנה חודשי">
      <div className="calendar-toolbar">
        <div>
          <div className="calendar-eyebrow"><CalendarDays size={16} /> לוח השנה שלי</div>
          <h2>{monthLabel(visibleMonth)}</h2>
          <p>בחירת יום, תאריך עברי והאירועים האישיים שלך</p>
        </div>
        <div className="calendar-controls">
          <button type="button" onClick={() => setVisibleMonth(monthStart(today))}>החודש הנוכחי</button>
          <button type="button" className="calendar-arrow" onClick={() => changeMonth(1)} aria-label="חודש הבא"><ChevronRight /></button>
          <button type="button" className="calendar-arrow" onClick={() => changeMonth(-1)} aria-label="חודש קודם"><ChevronLeft /></button>
        </div>
      </div>

      <div className="calendar-layout">
        <div className="month-grid-card">
          <div className="month-grid weekdays">
            {weekdays.map(day => <div key={day}>{day}</div>)}
          </div>
          <div className="month-grid">
            {cells.map((date, index) => {
              const key = dateKey(date);
              const inMonth = dateKey(monthStart(date)) === dateKey(visibleMonth);
              const dayEvents = events.filter(event => event.date === key);
              const jewishDayEvents = jewishEvents.filter(event => event.date === key);
              const active = key === selectedDate;
              const isToday = key === dateKey(today);
              return (
                <button
                  type="button"
                  key={key + '-' + index}
                  className={['day-cell', !inMonth ? 'outside' : '', active ? 'selected' : '', isToday ? 'today' : ''].join(' ')}
                  onClick={() => setSelectedDate(key)}
                  aria-pressed={active}
                >
                  <span className="day-number">{hebrewMonthDay(date)}</span>
                  <span className="hebrew-day">{date.getDate()}.{date.getMonth() + 1}</span>
                  <span className="day-dots">
                    {jewishDayEvents.length > 0 && <i className="event-dot jewish" title={jewishDayEvents.map(event => event.title).join(', ')} />}
                    {dayEvents.slice(0, 3).map(event => <i key={event.id} className={'event-dot ' + event.kind} />)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="calendar-legend">
            <span><i className="event-dot personal" /> אירוע</span>
            <span><i className="event-dot birthday" /> יום הולדת</span>
            <span><i className="event-dot yahrzeit" /> יארצייט</span>
            <span><i className="event-dot reminder" /> תזכורת</span>
          </div>
        </div>

        <aside className="selected-day-card">
          <div className="selected-day-heading">
            <div>
              <small>היום שנבחר</small>
              <h3>{hebrewDate(fromDateKey(selectedDate), true)}</h3>
              <p>{new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }).format(fromDateKey(selectedDate))}</p>
              {selectedJewishEvents.length > 0 && <div className="jewish-day-events">{selectedJewishEvents.map(event => <span key={event.id}><Star size={12} /> {event.title}</span>)}</div>}
            </div>
            <span className="selected-day-icon"><CalendarDays /></span>
          </div>
          <button type="button" className="add-calendar-event" onClick={() => setShowForm(value => !value)}>
            {showForm ? <X size={17} /> : <Plus size={17} />}
            {showForm ? 'סגירת טופס' : 'הוספת אירוע ליום זה'}
          </button>

          {showForm && (
            <form className="calendar-event-form" onSubmit={addEvent}>
              <label>שם האירוע
                <input autoFocus value={title} onChange={event => setTitle(event.target.value)} placeholder="לדוגמה: יום הולדת לאבא" required maxLength={90} />
              </label>
              <label>סוג האירוע
                <select value={kind} onChange={event => setKind(event.target.value as EventKind)}>
                  {Object.entries(kindLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              <label>הערות (לא חובה)
                <textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="פרטים נוספים..." rows={2} maxLength={300} />
              </label>
              <button className="save-calendar-event" type="submit" disabled={!title.trim()}>שמירת האירוע</button>
            </form>
          )}

          {selectedJewishEvents.length > 0 && <div className="jewish-events-list"><b>מועדי ישראל ופרשת השבוע</b>{selectedJewishEvents.map(event => <div key={event.id}>{event.title}</div>)}</div>}
          <div className="selected-events">
            <div className="selected-events-title"><b>אירועים ביום זה</b><span>{selectedEvents.length}</span></div>
            {selectedEvents.length === 0 ? (
              <div className="empty-day">אין אירועים בתאריך הזה.<br />אפשר להוסיף אירוע אישי או תזכורת.</div>
            ) : selectedEvents.map(event => (
              <article className="calendar-event-item" key={event.id}>
                <i className={'event-dot ' + event.kind} />
                <div className="calendar-event-copy">
                  <b>{event.title}</b>
                  <small>{kindLabels[event.kind]}</small>
                  {event.notes && <p>{event.notes}</p>}
                </div>
                <button type="button" onClick={() => removeEvent(event.id)} aria-label={`מחיקת ${event.title}`}><Trash2 size={16} /></button>
              </article>
            ))}
          </div>
          <div className="month-summary">
            <b>{monthEvents.length}</b>
            <span>אירועים בחודש המוצג</span>
          </div>
        </aside>
      </div>
      <p className="calendar-storage-note">מועדי ישראל ופרשות השבוע מחושבים באמצעות ספריית Hebcal. האירועים האישיים נשמרים בדפדפן ובמכשיר הנוכחי בלבד; סנכרון לחשבון Google יתווסף בשלב נפרד.</p>
    </section>
  );
}
