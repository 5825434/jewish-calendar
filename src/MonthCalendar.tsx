import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, X, Star, Pencil } from 'lucide-react';
import { HDate, gematriya, HebrewCalendar } from '@hebcal/core';
import './month-calendar.css';
import { dateKey, fromDateKey, jewishEvents as getJewishEvents, readStored } from './jewishDay';

export type EventKind = 'personal' | 'birthday' | 'anniversary' | 'yahrzeit' | 'reminder' | 'task';
type JewishDayEvent = { id: string; title: string; date: string; category: string };
export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  kind: EventKind;
  notes: string;
  time?: string;
  priority?: 'normal' | 'high';
  alert?: number;
  sound?: boolean;
  repeat?: 'none' | 'gregorian' | 'hebrew' | 'weekly' | 'monthly';
};

export const STORAGE_KEY = 'jc.events.v1';
const weekdays = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
export const kindLabels: Record<EventKind, string> = {
  personal: 'אירוע אישי',
  birthday: 'יום הולדת',
  anniversary: 'יום נישואין / יום שנה',
  yahrzeit: 'יארצייט / אזכרה',
  reminder: 'תזכורת',
  task: 'משימה',
};

export function hebrewDate(date: Date, year = false) {
  const h = new HDate(date);
  return gematriya(h.getDate()) + ' ב' + new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {month:'long'}).format(date) + (year ? ' ' + gematriya(h.getFullYear()) : '');
}
function monthStart(date: Date, mode = 'hebrew') {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() - (mode === 'hebrew' ? new HDate(d).getDate() : d.getDate()) + 1);
  return d;
}
function monthLabel(date: Date, mode: string) {
  if (mode === 'gregorian') return new Intl.DateTimeFormat('he-IL', {month:'long',year:'numeric'}).format(date);
  const h = new HDate(date);
  return new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {month:'long'}).format(date) + ' ' + gematriya(h.getFullYear());
}
function hebrewMonthDay(date: Date) {
  return gematriya(new HDate(date).getDate());
}

export function readEvents(): CalendarEvent[] {
  const value = readStored<CalendarEvent[]>(STORAGE_KEY, []);
  return Array.isArray(value) ? value : [];
}

export function occursOn(event: CalendarEvent, key: string) {
  if (event.date === key) return true;
  if (key < event.date) return false;
  if (event.repeat === 'weekly') return fromDateKey(key).getDay() === fromDateKey(event.date).getDay();
  if (event.repeat === 'monthly') return key.slice(8) === event.date.slice(8);
  if (event.repeat === 'hebrew') {
    const original = fromDateKey(event.date);
    const year = new HDate(fromDateKey(key)).getFullYear();
    const occurrence = event.kind === 'yahrzeit'
      ? HebrewCalendar.getYahrzeit(year, original)
      : HebrewCalendar.getBirthdayOrAnniversary(year, original);
    return occurrence !== undefined && dateKey(occurrence.greg()) === key;
  }
  return event.repeat === 'gregorian' && key.slice(5) === event.date.slice(5);
}

export default function MonthCalendar({ todayKey, date, setDate, israel, events, setEvents, tasks }: {
  todayKey: string; date: string; setDate: (date: string) => void; israel: boolean;
  events: CalendarEvent[]; tasks: CalendarEvent[]; setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
}) {
  const today = fromDateKey(todayKey);
  const [mode, setMode] = useState(() => localStorage.getItem('jc.calendar.mode') === 'gregorian' ? 'gregorian' : 'hebrew');
  const [visibleMonth, setVisibleMonth] = useState(() => monthStart(fromDateKey(date), mode));
  const selectedDate = date;
  const setSelectedDate = setDate;
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState(dateKey(today));
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<EventKind>('personal');
  const [notes, setNotes] = useState('');
  const [repeat, setRepeat] = useState<'none' | 'gregorian' | 'hebrew' | 'weekly' | 'monthly'>('none');

  useEffect(() => setVisibleMonth(monthStart(fromDateKey(date), mode)), [date, mode]);

  const cells = useMemo(() => {
    const first = visibleMonth;
    const offset = first.getDay();
    const days = mode === 'hebrew' ? new HDate(first).daysInMonth() : new Date(first.getFullYear(), first.getMonth()+1, 0).getDate();
    const count = Math.ceil((offset + days) / 7) * 7;
    return Array.from({ length: count }, (_, index) => {
      const day = index - offset + 1;
      return new Date(first.getFullYear(), first.getMonth(), first.getDate() + day - 1, 12);
    });
  }, [visibleMonth, mode]);

  const entries = [...events, ...tasks];
  const selectedEvents = entries
    .filter(event => occursOn(event, selectedDate))
    .sort((a, b) => a.title.localeCompare(b.title, 'he'));

  const jewishEvents = useMemo<JewishDayEvent[]>(() => {
    const generated = getJewishEvents(dateKey(cells[0]), dateKey(cells[cells.length - 1]), israel);
    return generated.map((event, index) => {
      const gregorianDate = event.getDate().greg();
      return { id: 'jewish-' + index + '-' + dateKey(gregorianDate), title: event.render('he') || event.getDesc(), date: dateKey(gregorianDate), category: event.getDesc() };
    });
  }, [cells, israel]);

  const selectedJewishEvents = jewishEvents.filter(event => event.date === selectedDate);

  const monthEvents = entries.filter(event => cells.some(date => dateKey(monthStart(date, mode)) === dateKey(visibleMonth) && occursOn(event, dateKey(date))));

  function toggleMode() {
    const next = mode === 'hebrew' ? 'gregorian' : 'hebrew';
    setMode(next);
    localStorage.setItem('jc.calendar.mode', next);
    setVisibleMonth(monthStart(fromDateKey(selectedDate), next));
  }

  function changeMonth(amount: number) {
    const next = new Date(visibleMonth);
    next.setDate(next.getDate() + (amount > 0 ? (mode === 'hebrew' ? new HDate(next).daysInMonth() : new Date(next.getFullYear(), next.getMonth()+1, 0).getDate()) : -1));
    const first = monthStart(next, mode);
    setVisibleMonth(first);
    setSelectedDate(dateKey(first));
  }

  const [time, setTime] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high'>('normal');
  const [alert, setAlert] = useState('');
  const [sound, setSound] = useState(false);
  const [hebrewInput, setHebrewInput] = useState(false);
  const [dateError, setDateError] = useState('');

  function openEvent(existing?: CalendarEvent) {
    setEditingId(existing?.id ?? null);
    setTitle(existing?.title ?? '');
    setNotes(existing?.notes ?? '');
    setKind(existing?.kind ?? 'personal');
    setRepeat(existing?.repeat ?? 'none');
    setEventDate(existing?.date ?? selectedDate);
    setTime(existing?.time ?? '');
    setPriority(existing?.priority ?? 'normal');
    setAlert(existing?.alert === undefined ? '' : String(existing.alert));
    setSound(existing?.sound ?? false);
    setHebrewInput(false);
    setDateError('');
    setShowForm(true);
  }

  function addEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let originalDate = eventDate;
    if (hebrewInput) {
      const data = new FormData(event.currentTarget);
      const day = Number(data.get('hebrewDay'));
      const month = Number(data.get('hebrewMonth'));
      const year = Number(data.get('hebrewYear'));
      const date = new HDate(day, month, year);
      if (date.getDate() !== day || date.getMonth() !== month || date.getFullYear() !== year) {
        setDateError('התאריך העברי אינו קיים בשנה שנבחרה.');
        return;
      }
      originalDate = dateKey(date.greg());
    }
    if (!title.trim() || !originalDate) return;
    const updated: CalendarEvent = {
      id: editingId ?? crypto.randomUUID(),
      title: title.trim(),
      date: originalDate,
      time: time || undefined,
      priority,
      alert: time && alert !== '' ? Number(alert) : undefined,
      sound,
      kind,
      notes: notes.trim(),
      repeat,
    };
    setEvents(current => editingId ? current.map(item => item.id === editingId ? updated : item) : [...current, updated]);
    setEditingId(null);
    setTitle('');
    setNotes('');
    setRepeat('none');
    setKind('personal');
    setShowForm(false);
  }

  function removeEvent(id: string) {
    const item = events.find(event => event.id === id);
    if (item?.repeat && item.repeat !== 'none' && !window.confirm('למחוק את האירוע ואת כל המופעים שלו?')) return;
    setEvents(current => current.filter(event => event.id !== id));
    if (editingId === id) { setEditingId(null); setShowForm(false); }
  }

  return (
    <section className="calendar-workspace" aria-label="לוח שנה חודשי">
      <div className="calendar-toolbar">
        <div>
          <div className="calendar-eyebrow"><CalendarDays size={16} /> לוח השנה שלי</div>
          <h2>{monthLabel(visibleMonth, mode)}</h2>
          <p>בחירת יום, תאריך עברי והאירועים האישיים שלך</p>
        </div>
        <div className="calendar-controls">
          <button type="button" aria-label="החלפת סוג לוח שנה" onClick={toggleMode}>{mode === 'hebrew' ? 'לועזי' : 'עברי'}</button>
          <button type="button" onClick={() => { setVisibleMonth(monthStart(today, mode)); setSelectedDate(dateKey(today)); }}>החודש הנוכחי</button>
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
              const inMonth = dateKey(monthStart(date, mode)) === dateKey(visibleMonth);
              const dayEvents = entries.filter(event => occursOn(event, key));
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
                  <span className="day-number">{mode === 'hebrew' ? hebrewMonthDay(date) : date.getDate()}</span>
                  <span className="hebrew-day">{mode === 'hebrew' ? date.getDate() + '.' + (date.getMonth() + 1) : hebrewDate(date)}</span>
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
          <button type="button" className="add-calendar-event" onClick={() => showForm ? setShowForm(false) : openEvent()}>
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
                  {Object.entries(kindLabels).filter(([value]) => value !== 'task').map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              <label>סוג תאריך
                <select value={hebrewInput ? 'hebrew' : 'civil'} onChange={event => { setHebrewInput(event.target.value === 'hebrew'); setDateError(''); }}>
                  <option value="civil">לועזי</option><option value="hebrew">עברי</option>
                </select>
              </label>
              {hebrewInput ? <div className="form-row">
                <label>יום עברי<input name="hebrewDay" type="number" min="1" max="30" required defaultValue={new HDate(fromDateKey(eventDate || selectedDate)).getDate()} /></label>
                <label>חודש עברי<select name="hebrewMonth" defaultValue={new HDate(fromDateKey(eventDate || selectedDate)).getMonth()}>
                  {['ניסן', 'אייר', 'סיוון', 'תמוז', 'אב', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר / אדר א׳', 'אדר ב׳'].map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
                </select></label>
                <label>שנה עברית<input name="hebrewYear" type="number" min="4000" max="6500" required defaultValue={new HDate(fromDateKey(eventDate || selectedDate)).getFullYear()} /></label>
              </div> : <label>תאריך מקורי (לועזי)
                <input type="date" required value={eventDate} onChange={event => setEventDate(event.target.value)} />
                {eventDate && <small>{hebrewDate(fromDateKey(eventDate), true)}</small>}
              </label>}
              {dateError && <small role="alert">{dateError}</small>}
              <label>שעה במיקום הפעיל<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
              <label>עדיפות<select value={priority} onChange={event => setPriority(event.target.value === 'high' ? 'high' : 'normal')}><option value="normal">רגילה</option><option value="high">גבוהה</option></select></label>
              {time && <><label>התראה בדקות לפני השעה<input type="number" min="0" max="1440" value={alert} onChange={event => setAlert(event.target.value)} placeholder="ללא התראה" /></label>
              <label className="inline-option"><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} /> צליל להתראה</label></>}
              <label>חזרה על האירוע
                <select value={repeat} onChange={event => setRepeat(event.target.value as 'none' | 'gregorian' | 'hebrew' | 'weekly' | 'monthly')}>
                  <option value="none">חד פעמי</option><option value="weekly">כל שבוע</option><option value="monthly">כל חודש לועזי</option><option value="gregorian">כל שנה בתאריך הלועזי</option><option value="hebrew">כל שנה בתאריך העברי</option>
                </select>
              </label>
              {repeat === 'hebrew' && kind === 'yahrzeit' && <small>יש להזין את תאריך הפטירה המקורי. החישוב לפי כללי Hebcal; יש לוודא התאמה למנהג המשפחה ולתאריך העברי בפועל, במיוחד לאחר השקיעה.</small>}
              <label>הערות (לא חובה)
                <textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="פרטים נוספים..." rows={2} maxLength={300} />
              </label>
              <button className="save-calendar-event" type="submit" disabled={!title.trim() || (!eventDate && !hebrewInput)}>{editingId ? 'שמירת השינויים בכל המופעים' : 'שמירת האירוע'}</button>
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
                  <b>{event.title} {event.time && <time>{event.time}</time>}</b>
                  <small>{kindLabels[event.kind]}{event.repeat === 'gregorian' ? ' · חוזר לפי הלועזי' : event.repeat === 'hebrew' ? ' · חוזר לפי העברי' : event.repeat === 'weekly' ? ' · חוזר כל שבוע' : event.repeat === 'monthly' ? ' · חוזר כל חודש לועזי' : ''}</small>
                  {event.notes && <p>{event.notes}</p>}
                </div>
                {event.kind !== 'task' && <><button type="button" onClick={() => openEvent(event)} aria-label={`עריכת ${event.title}`}><Pencil size={16} /></button>
                <button type="button" onClick={() => removeEvent(event.id)} aria-label={`מחיקת ${event.title}`}><Trash2 size={16} /></button></>}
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
