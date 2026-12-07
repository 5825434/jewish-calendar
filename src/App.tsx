import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, MapPin, Moon, Pencil, Plus, Settings, Sun, Sunset, Trash2 } from 'lucide-react';
import BackupControls from './BackupControls';
import AllTimesDialog from './AllTimesDialog';
import MinutePicker from './MinutePicker';
import TimeAlarmDialog from './TimeAlarmDialog';
import { relativeAlarmLabel } from './alarmSchedule';
import AlarmPanel from './AlarmPanel';
import Agenda from './Agenda';
import CalendarSettings, { Preferences } from './CalendarSettings';
import MonthCalendar, { CalendarEvent, occursOn, readEvents, STORAGE_KEY } from './MonthCalendar';
import { clock, dafYomi, dailyTimes, defaultMgaMethod, mgaMethods, fromDateKey, hebrewDayKey, jewishEvents, localDateKey, places, readStored, shiftDate, timeIds, timeLabels, type TimeId } from './jewishDay';
import { useReminders } from './reminders';
import { formHebrewDate, hebrewDate, Repeat, repeatLabels } from './scheduleDate';
import { accountKey, installedApp } from './cloudConfig';
import { matchesSearch } from './itemSearch';
import TaskDetails, { TaskSettings, taskDefaults } from './TaskDetails';

type Task = {
  id: string; title: string; done: boolean; date?: string; repeat?: Repeat;
  time?: string; alert?: number; priority?: 'normal' | 'high'; sound?: boolean; doneDates?: string[];
};

function isRecurring(task: Task) {
  return task.date && task.repeat && task.repeat !== 'none';
}

function taskDone(task: Task, day: string) {
  return isRecurring(task) ? Boolean(task.doneDates?.includes(day)) : task.done;
}

function taskEntry(task: Task): CalendarEvent | undefined {
  if (!task.date) return undefined;
  const { id, title, date, repeat, time, alert, priority, sound } = task;
  return { id, title, date, repeat, time, alert, priority, sound, kind: 'task', notes: '',
    completedDates: isRecurring(task) ? task.doneDates : task.done ? [date] : [] };
}

function taskOnDate(task: Task, day: string) {
  const entry = taskEntry(task);
  return !entry || occursOn(entry, day);
}

type Tab = 'day' | 'tasks' | 'calendar' | 'alarm';
type View = 'week' | 'month' | 'agenda';
const tabLabels = { day: 'היום', calendar: 'לוח שנה', tasks: 'משימות', alarm: 'שעון מעורר' };
const viewLabels = { week: 'שבוע', month: 'חודש', agenda: 'סדר יום' };
const gregorian = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function withSunrise(preferences: Preferences): Preferences {
  if (preferences.timesVersion === 2) return preferences;
  return { ...preferences, timesVersion: 2, times: [...new Set([...preferences.times, 'sunrise'] as const)] };
}

function initialPreferences(userId?: string, persistent = true): Preferences {
  const oldTheme = userId || !persistent ? null : localStorage.getItem('jc.theme');
  const defaults: Preferences = {
    theme: oldTheme === 'light' || oldTheme === 'dark' ? oldTheme : 'system',
    activePlace: places.find(place => persistent && !userId && place.name === localStorage.getItem('jc.city'))?.id ?? 'jerusalem',
    savedPlaces: [], times: [...new Set(['shemaMGA', 'shemaGRA', 'noon', 'sunset', ...timeIds] as const)],
    timesVersion: 2, hidden: [], quiet: false, alerts: {}, alertMode: 'app',
  };
  return persistent ? withSunrise(readStored(accountKey('jc.preferences', userId), defaults)) : defaults;
}

export type Snapshot = { version: 1; preferences: Preferences; tasks: Task[]; events: CalendarEvent[] };
type AppProps = {
  userId?: string;
  accountButton?: React.ReactNode;
  guestSnapshot?: React.RefObject<Snapshot | undefined>;
  accountPanel?: (snapshot: Snapshot, restore: (snapshot: Snapshot) => void, importGuest: (snapshot?: Snapshot) => void,
    updateEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>) => React.ReactNode;
};

export default function App({ userId, accountButton, accountPanel, guestSnapshot }: AppProps) {
  const persistent = Boolean(userId) || installedApp;
  const [selection, setSelection] = useState<string>();
  const [preferences, setPreferences] = useState(() => (!userId ? guestSnapshot?.current?.preferences : undefined) ?? initialPreferences(userId, persistent));
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const [tasks, setTasks] = useState<Task[]>(() => !userId && guestSnapshot?.current ? guestSnapshot.current.tasks : persistent ? readStored(accountKey('jc.tasks', userId), []) : []);
  const [events, setEvents] = useState<CalendarEvent[]>(() => !userId && guestSnapshot?.current ? guestSnapshot.current.events : persistent ? readEvents(accountKey(STORAGE_KEY, userId)) : []);
  const [taskQuery, setTaskQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [taskDate, setTaskDate] = useState('');
  const [taskHebrew, setTaskHebrew] = useState(false);
  const [taskSettings, setTaskSettings] = useState<TaskSettings>(taskDefaults);
  const [taskError, setTaskError] = useState('');
  const [taskFormVersion, setTaskFormVersion] = useState(0);
  const [editing, setEditing] = useState<string>();
  const [tab, setTab] = useState<Tab>('day');
  const [view, setView] = useState<View>('month');
  const [timeAlarm, setTimeAlarm] = useState<{ id: TimeId; anchor: DOMRect }>();
  const [settings, setSettings] = useState(false);
  const [allTimes, setAllTimes] = useState(false);
  const [now, setNow] = useState(new Date());
  const [permissionNote, setPermissionNote] = useState('');
  const [backupNote, setBackupNote] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    const media = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setSystemDark(media.matches);
    media.addEventListener('change', change);
    return () => { clearInterval(timer); media.removeEventListener('change', change); };
  }, []);
  useEffect(() => {
    if (!userId && guestSnapshot) guestSnapshot.current = { version: 1, preferences, tasks, events };
    if (!persistent) return;
    localStorage.setItem(accountKey('jc.tasks', userId), JSON.stringify(tasks));
    localStorage.setItem(accountKey(STORAGE_KEY, userId), JSON.stringify(events));
    localStorage.setItem(accountKey('jc.preferences', userId), JSON.stringify(preferences));
  }, [tasks, events, preferences, userId, persistent, guestSnapshot]);

  const place = useMemo(() => [...places, ...preferences.savedPlaces].find(place => place.id === preferences.activePlace) ?? places[0], [preferences.activePlace, preferences.savedPlaces]);
  const today = localDateKey(now, place.zone);
  const date = selection ?? today;
  const isToday = date === today;
  const times = useMemo(() => dailyTimes(date, place, preferences.mgaMethod), [date, place, preferences.mgaMethod]);
  const dayKey = isToday ? hebrewDayKey(today, now, times.sunset) : date;
  const daf = useMemo(() => dafYomi(dayKey), [dayKey]);
  const dateHeb = hebrewDate(fromDateKey(dayKey), true);
  const dark = preferences.theme === 'system' ? systemDark : preferences.theme === 'dark';
  const dayInfo = useMemo(() => jewishEvents(dayKey, dayKey, place.israel), [dayKey, place.israel]);
  const parasha = useMemo(() => jewishEvents(dayKey, shiftDate(dayKey, 6), place.israel).find(event => event.hasFlag('PARSHA_HASHAVUA')), [dayKey, place.israel]);
  const agendaEvents = useMemo(() => [...events, ...tasks.flatMap(task => {
    const entry = taskEntry(task);
    return entry ? [entry] : [];
  })], [events, tasks]);
  const reminders = useReminders(now, today, place, agendaEvents, preferences, persistent, userId);
  const nextAlarmZone = reminders.next?.zone ?? place.zone;
  const dayTasks = tasks.filter(task => taskOnDate(task, date));
  const dayEvents = agendaEvents.filter(event => event.kind !== 'task' && occursOn(event, date));

  function toggleTask(id: string) {
    setTasks(previous => previous.map(task => {
      if (task.id !== id) return task;
      if (!isRecurring(task)) return { ...task, done: !task.done };
      const dates = task.doneDates ?? [];
      return { ...task, doneDates: dates.includes(date) ? dates.filter(day => day !== date) : [...dates, date] };
    }));
  }

  function clearTaskForm() {
    setDraft('');
    setTaskDate('');
    setTaskHebrew(false);
    setTaskSettings(taskDefaults);
    setTaskError('');
    setTaskFormVersion(version => version + 1);
    setEditing(undefined);
  }

  function saveTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    const due = taskHebrew ? formHebrewDate(event.currentTarget) : taskDate || undefined;
    if (taskHebrew && !due) {
      setTaskError('תאריך היעד העברי אינו קיים.');
      return;
    }
    const repeat = due ? taskSettings.repeat : 'none';
    const time = due && taskSettings.time ? taskSettings.time : undefined;
    const update = { title, date: due, repeat, time, priority: taskSettings.priority,
      alert: time && taskSettings.alert !== '' ? Number(taskSettings.alert) : undefined, sound: taskSettings.sound };
    if (editing) setTasks(previous => previous.map(task => {
      if (task.id !== editing) return task;
      const scheduleChanged = task.date !== due || (task.repeat ?? 'none') !== repeat;
      return { ...task, ...update, done: repeat === 'none' && !isRecurring(task) && task.done,
        doneDates: scheduleChanged ? undefined : task.doneDates };
    }));
    else setTasks(previous => [...previous, { id: crypto.randomUUID(), done: false, ...update }]);
    clearTaskForm();
  }

  function editTask(task: Task) {
    setEditing(task.id);
    setDraft(task.title);
    setTaskDate(task.date ?? '');
    setTaskHebrew(false);
    setTaskError('');
    setTaskFormVersion(version => version + 1);
    setTaskSettings({ repeat: task.repeat ?? 'none', time: task.time ?? '', priority: task.priority ?? 'normal',
      alert: task.alert === undefined ? '' : String(task.alert), sound: task.sound ?? false });
  }

  function savePreferences(value: Preferences) {
    setPreferences(value);
    setSettings(false);
    setPermissionNote('');
    requestNotifications(value);
  }

  function requestNotifications(value: Preferences) {
    if (value.alertMode !== 'system' || window.desktopAlarm) return;
    if (!('Notification' in window)) {
      setPermissionNote('התראות מערכת אינן זמינות בדפדפן זה. התראות יופיעו ביישום.');
      return;
    }
    void Notification.requestPermission().then(permission => {
      if (permission !== 'granted') setPermissionNote('הרשאת התראות מערכת טרם ניתנה. התראות יופיעו ביישום.');
    }).catch(() => setPermissionNote('הדפדפן לא העניק הרשאת התראות מערכת.'));
  }

  const step = tab === 'calendar' && view !== 'month' ? (view === 'week' ? 7 : 30) : 1;
  const visibleTimes = preferences.times.filter(id => id !== 'candles' && id !== 'havdalah' || times[id]);
  const previewTimes = [...new Set([...visibleTimes.filter(id => id !== 'sunrise').slice(0, 4), ...visibleTimes.filter(id => id === 'candles' || id === 'havdalah')])];
  const orderedTimes = useMemo(() => timeIds
    .filter(id => (id !== 'candles' && id !== 'havdalah') || times[id])
    .map(id => ({ id, hour: clock(times[id], place.zone) }))
    .sort((a, b) => Number(a.hour === '—') - Number(b.hour === '—') || a.hour.localeCompare(b.hour))
    .map(item => item.id), [times, place.zone]);

  function timeCard(id: TimeId) {
    return <button type="button" className="timeCard" key={id} aria-haspopup="dialog"
      onClick={event => setTimeAlarm({ id, anchor: event.currentTarget.getBoundingClientRect() })}>
      {id === 'sunset' ? <Sunset /> : <Clock3 />}<div><small>{timeLabels[id]}{(id === 'shemaMGA' || id === 'prayerMGA') && <><br />{mgaMethods[preferences.mgaMethod ?? defaultMgaMethod]}</>}</small><b><bdi>{clock(times[id], place.zone)}</bdi></b></div>
      {preferences.alerts[id] !== undefined && <small className="time-alarm-mark"><Bell size={14} aria-hidden="true" />{relativeAlarmLabel(preferences.alerts[id]!)}</small>}
    </button>;
  }
  function restore(snapshot: Snapshot) {
    setPreferences(withSunrise(snapshot.preferences));
    setTasks(snapshot.tasks);
    setEvents(snapshot.events);
  }

  const mergeItems = <T extends { id: string },>(current: T[], incoming: T[]) => {
    const items = new Map(current.map(item => [item.id, item]));
    for (const item of incoming) if (!items.has(item.id)) items.set(item.id, item);
    return [...items.values()];
  };

  function importGuest(snapshot?: Snapshot) {
    setTasks(current => mergeItems(current, [...readStored<Task[]>('jc.tasks', []), ...snapshot?.tasks ?? []]));
    setEvents(current => mergeItems(current, [...readEvents(), ...snapshot?.events ?? []]));
  }

  function importBackup(backup: Snapshot) {
    setTasks(current => mergeItems(current, backup.tasks));
    setEvents(current => mergeItems(current, backup.events));
    setPreferences(withSunrise(backup.preferences));
    setSettings(false);
    setBackupNote("הגיבוי שוחזר.");
  }

  return <div className={dark ? 'app dark' : 'app light'}>
    <aside className="sidebar">
      <div className="brand"><span className="brandIcon"><CalendarDays /></span><div><b>לוח יהודי</b><small>הזמן שלך, בסדר שלך</small></div></div>
      <nav aria-label="תפריט ראשי">
        <button className={tab === 'day' ? 'nav active' : 'nav'} aria-current={tab === 'day' ? 'page' : undefined} onClick={() => setTab('day')}><Sun /> היום</button>
        <button className={tab === 'calendar' ? 'nav active' : 'nav'} aria-current={tab === 'calendar' ? 'page' : undefined} onClick={() => setTab('calendar')}><CalendarDays /> לוח שנה</button>
        <button className={tab === 'alarm' ? 'nav active' : 'nav'} aria-current={tab === 'alarm' ? 'page' : undefined} onClick={() => setTab('alarm')}><Bell /> שעון מעורר</button>
        <button className={tab === 'tasks' ? 'nav active' : 'nav'} aria-current={tab === 'tasks' ? 'page' : undefined} onClick={() => setTab('tasks')}><Check /> משימות <span className="count">{dayTasks.filter(task => !taskDone(task, date)).length}</span></button>
      </nav>
      <div className="sideBottom">
        <div className="location"><MapPin /><div><small>מיקום פעיל</small><b>{place.name}</b></div><button onClick={() => setSettings(true)} aria-label="הגדרות מיקום"><Settings /></button></div>
        <small>{userId ? 'חשבון אישי' : persistent ? 'מצב אורח · נשמר במכשיר זה' : 'מצב אורח'}</small>
      </div>
    </aside>
    <main>
      <header><span>לוח יהודי　/　{tabLabels[tab]}</span><div>
        {accountButton}
        <button className="iconBtn" onClick={() => setPreferences(value => ({ ...value, theme: dark ? 'light' : 'dark' }))} aria-label="החלפת ערכת נושא">{dark ? <Sun /> : <Moon />}</button>
        <button className="settingsBtn" onClick={() => setSettings(true)} aria-label="הגדרות"><Settings /> הגדרות</button>
      </div></header>
      <div className="content">
        {!persistent && <p className="guest-note">מצב אורח בדפדפן. הנתונים לא יישמרו לאחר טעינה מחדש או סגירת הדף.</p>}
        {permissionNote && <p role="status" className="panel">{permissionNote}</p>}
        {backupNote && <p role="status" className="panel">{backupNote} <button className="date-link" onClick={() => setBackupNote("")}>סגירה</button></p>}
        {reminders.shown && <div className="panel alert-banner" role="alert">
          <b>{reminders.shown.title}</b>
          <MinutePicker key={reminders.shown.id} label="נודניק" min={1} initial="5" presets={[1, 5, 10, 15, 20, 30, 60]} onConfirm={reminders.snooze} /><button onClick={reminders.close}>סגירה</button>
        </div>}
        <div className="welcome">
          <div><h1>{tab === 'day' && isToday ? 'היום שלך' : tab === 'day' ? dateHeb : tabLabels[tab]}</h1>
          <p>{dateHeb} · {gregorian.format(fromDateKey(date))}</p></div>
          <div className="dateNav">
            <button onClick={() => setSelection(shiftDate(date, -step))} aria-label="אחורה"><ChevronRight /></button>
            <button onClick={() => setSelection(undefined)}>היום</button>
            <button onClick={() => setSelection(shiftDate(date, step))} aria-label="קדימה"><ChevronLeft /></button>
          </div>
        </div>
        {tab === 'day' && <>
          <section className="hero">
            <div className="heroTop"><span>סדר היום</span><small>{dateHeb}</small></div>
            <div className="heroMain"><div><small>השעה כעת</small><strong><bdi>{clock(now, place.zone)}</bdi></strong>
              <p>השקיעה {isToday ? 'היום' : 'בתאריך שנבחר'} · <bdi>{clock(times.sunset, place.zone)}</bdi></p></div>
              <div className="sunGraphic" aria-hidden="true">☀</div>
            </div>
            <div className="heroFoot"><span>{place.name} · <bdi>{place.zone}</bdi></span>{parasha && <span>פרשת השבוע · {parasha.render('he')}</span>}{daf && <span>{daf}</span>}</div>
          </section>
          {!preferences.hidden.includes('times') && <>
            <div className="sectionHead"><div><h2>זמני היום</h2><small>Hebcal · סוגי חישוב ומנהגים בהמשך העמוד</small></div>
              <button type="button" aria-haspopup="dialog" onClick={() => setAllTimes(true)}>כל הזמנים ←</button></div>
            <div className="times">{previewTimes.map(timeCard)}</div>
          </>}
          <div className="panels">
            {!preferences.hidden.includes('tasks') && <section className="panel">
              <div className="panelHead"><div><h2>המשימות שלי</h2><small>{dayTasks.filter(task => taskDone(task, date)).length} מתוך {dayTasks.length} הושלמו</small></div><button onClick={() => setTab('tasks')}>לכל המשימות ←</button></div>
              {dayTasks.slice(0, 4).map(task => <button className="task" key={task.id} onClick={() => toggleTask(task.id)} aria-pressed={taskDone(task, date)}><span aria-hidden="true" className={taskDone(task, date) ? 'check checked' : 'check'}>{taskDone(task, date) ? '✓' : ''}</span><span>{task.title}</span></button>)}
              {!dayTasks.length && <p className="muted">אין משימות ליום הזה.</p>}
            </section>}
            {!preferences.hidden.includes('reminders') && <section className="panel reminder"><Bell /><h2>התזכורת הבאה</h2>
              {reminders.next ? <p>{reminders.next.title} · {gregorian.format(fromDateKey(localDateKey(new Date(reminders.next.at), nextAlarmZone)))} · <bdi>{clock(new Date(reminders.next.at), nextAlarmZone)}</bdi></p> : <p>אין תזכורות מתוזמנות בשבוע הקרוב.</p>}
            </section>}
          </div>
          {(dayEvents.length > 0 || dayInfo.length > 0) && <section className="panel day-events"><h2>אירועים ומועדים</h2>
            {dayInfo.map((event, index) => <p key={index}>{event.render('he')}</p>)}
            {dayEvents.map(event => <p key={event.id}>{event.time && <bdi>{event.time} · </bdi>}{event.title}</p>)}
          </section>}
          {!preferences.hidden.includes('times') && <details className="method-note"><summary>שיטות חישוב ומנהגים</summary>
            <p>חישוב Hebcal. גובה החישוב למיקום הפעיל {place.elevation ?? 0} מטרים. סוף זמן שמע ותפילה לפי הגר״א מוצגים לצד מג״א ({mgaMethods[preferences.mgaMethod ?? defaultMgaMethod]}). צאת הכוכבים מחושב ב־8.5° מתחת לאופק. {place.havdalahMinutes === undefined ? 'הבדלה מחושבת לפי אותו ערך.' : `הבדלה מחושבת ${place.havdalahMinutes} דקות אחרי השקיעה.`} הדלקת נרות לפי המיקום והגדרתו. יש לאמת את הזמנים לפי הלוח והמנהג המקומיים.</p>
          </details>}
          <p className="times-disclaimer">הזמנים משוערים. יש להשאיר מרווח ביטחון של כמה דקות לפחות.</p>
        </>}
        {tab === 'alarm' && <AlarmPanel preferences={preferences} place={place} next={reminders.next} openSettings={() => setSettings(true)}
          save={value => { setPreferences(value); if (value.alertMode !== preferences.alertMode) requestNotifications(value); }} />}
        {tab === 'tasks' && <section className="panel taskPanel">
          <h2>המשימות שלי</h2><small>{persistent ? 'המשימות נשמרות במכשיר הנוכחי' : 'המשימות זמינות עד סגירת הדף או טעינתו מחדש'}</small>
          <form className="addRow" onSubmit={saveTask}>
            <input aria-label="שם המשימה" value={draft} maxLength={120} required onChange={event => setDraft(event.target.value)} placeholder="מה צריך לזכור?" />
            <button type="submit"><Plus /> {editing ? 'שמירה' : 'הוספה'}</button>
            {editing && <button type="button" onClick={clearTaskForm}>ביטול</button>}
            <TaskDetails key={taskFormVersion} today={date} date={taskDate} setDate={setTaskDate} hebrew={taskHebrew} setHebrew={setTaskHebrew} value={taskSettings} onChange={setTaskSettings} />
            {taskError && <small role="alert">{taskError}</small>}
          </form>
          {tasks.length > 0 && <label className="task-search">חיפוש משימות<input type="search" value={taskQuery} onChange={event => setTaskQuery(event.target.value)} /></label>}
          {taskQuery && !tasks.some(task => matchesSearch(taskQuery, task.title)) && <p className="muted">אין משימות שתואמות לחיפוש.</p>}
          {tasks.filter(task => matchesSearch(taskQuery, task.title)).map(task => <div className="task fullTask" key={task.id}>
            <button onClick={() => toggleTask(task.id)} disabled={Boolean(isRecurring(task)) && !taskOnDate(task, date)} aria-pressed={taskDone(task, date)}><span aria-hidden="true" className={taskDone(task, date) ? 'check checked' : 'check'}>{taskDone(task, date) ? '✓' : ''}</span><span className={taskDone(task, date) ? 'strike' : ''}>{task.title}</span></button>
            {task.date && <button className="date-link task-due" onClick={() => setSelection(task.date)}>{hebrewDate(fromDateKey(task.date))}{isRecurring(task) && ' · ' + repeatLabels[task.repeat!]}</button>}
            <button className="delete" onClick={() => editTask(task)} aria-label={`עריכת ${task.title}`}><Pencil size={16} /></button>
            <button className="delete" onClick={() => { setTasks(previous => previous.filter(item => item.id !== task.id)); if (editing === task.id) clearTaskForm(); }} aria-label={`מחיקת ${task.title}`}><Trash2 size={16} /></button>
          </div>)}
        </section>}
        {tab === 'calendar' && <>
          <div className="calendar-controls view-controls" aria-label="תצוגת לוח שנה">
            {(Object.keys(viewLabels) as View[]).map(id => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{viewLabels[id]}</button>)}
          </div>
          {view === 'month' ? <MonthCalendar persistent={persistent} todayKey={today} date={date} setDate={setSelection} israel={place.israel} events={events} setEvents={setEvents} tasks={agendaEvents.filter(event => event.kind === 'task')} />
            : <Agenda date={date} days={view === 'week' ? 7 : 30} israel={place.israel} events={agendaEvents} openDay={key => { setSelection(key); setView('month'); }} />}
        </>}
      </div>
    </main>
    {accountPanel?.({ version: 1, preferences, tasks, events }, restore, importGuest, setEvents)}
    {allTimes && <AllTimesDialog close={() => setAllTimes(false)}>{orderedTimes.map(timeCard)}</AllTimesDialog>}
    {timeAlarm && <TimeAlarmDialog id={timeAlarm.id} anchor={timeAlarm.anchor} time={times[timeAlarm.id]} zone={place.zone}
      initial={preferences.alerts[timeAlarm.id]} initialSound={preferences.timeSounds?.[timeAlarm.id] ?? true} close={() => setTimeAlarm(undefined)}
      save={(offset, sound) => {
        const id = timeAlarm.id;
        const alerts = { ...preferences.alerts, [id]: offset };
        if (offset === undefined) delete alerts[id];
        const value: Preferences = { ...preferences, alerts, timeSounds: { ...preferences.timeSounds, [id]: sound }, alertMode: offset === undefined ? preferences.alertMode : 'system' };
        setPreferences(value);
        if (value.alertMode !== preferences.alertMode) requestNotifications(value);
        setTimeAlarm(undefined);
      }} />}
    {settings && <CalendarSettings preferences={preferences} save={savePreferences} close={() => setSettings(false)} backup={<BackupControls snapshot={{ version: 1, tasks, events, preferences }} restore={importBackup} />} />}
  </div>;
}
