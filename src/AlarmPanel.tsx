import { useEffect, useState } from 'react';
import FixedAlarms from './FixedAlarms';
import { relativeAlarmLabel } from './alarmSchedule';
import type { Preferences } from './CalendarSettings';
import { clock, localDateKey, fromDateKey, timeIds, timeLabels, type Place, type TimeId } from './jewishDay';

const formatDate = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });

export default function AlarmPanel({ preferences, place, next, save, openSettings }: {
  preferences: Preferences; place: Place; next?: { at: number; title: string; zone?: string };
  save: (preferences: Preferences) => void; openSettings: () => void;
}) {
  const [target, setTarget] = useState<TimeId>('sunset');
  const [minutes, setMinutes] = useState(String(Math.abs(preferences.alerts.sunset ?? 15)));
  const [direction, setDirection] = useState((preferences.alerts.sunset ?? 15) < 0 ? 'after' : 'before');
  const [sound, setSound] = useState(preferences.timeSounds?.sunset ?? true);
  const [startup, setStartup] = useState<boolean | null>(null);
  const [message, setMessage] = useState('');
  const desktop = window.desktopAlarm;
  useEffect(() => {
    if (desktop) void desktop.startup().then(setStartup).catch(() => {});
  }, [desktop]);

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lead = Number(minutes);
    if (!minutes || !Number.isInteger(lead) || lead < 0 || lead > 1440) return;
    save({
      ...preferences,
      alertMode: 'system',
      alerts: { ...preferences.alerts, [target]: direction === 'after' ? -lead : lead },
      timeSounds: { ...preferences.timeSounds, [target]: sound },
    });
    setMessage('ההתראה נשמרה.');
  }

  function remove(id: TimeId) {
    const alerts = { ...preferences.alerts };
    delete alerts[id];
    save({ ...preferences, alerts });
    setMessage('ההתראה הוסרה.');
  }

  async function testAlarm() {
    try {
      if (desktop) await desktop.notify('בדיקת השעון המעורר', sound);
      else {
        const context = new AudioContext();
        try {
          await context.resume();
          const tone = context.createOscillator();
          const gain = context.createGain();
          tone.connect(gain).connect(context.destination);
          gain.gain.value = 0.1;
          tone.start();
          tone.stop(context.currentTime + 0.3);
          tone.onended = () => { void context.close(); };
        } catch {
          void context.close();
          throw new Error('audio');
        }
      }
      setMessage('נשלחה התראת בדיקה.');
    } catch {
      setMessage('בדיקת ההתראה נכשלה.');
    }
  }

  const active = timeIds.filter(id => preferences.alerts[id] !== undefined);
  const nextZone = next?.zone ?? place.zone;
  return <><section className="panel alarm-panel">
    <h2>שעון מעורר לפי זמני היום</h2>
    <p>ההתראות מחושבות מחדש לכל תאריך לפי המיקום הפעיל. אפשר למשל לבחור שקיעה ולהגדיר 15 דקות מראש.</p>
    <p>מיקום פעיל · {place.name} <button type="button" className="date-link" onClick={openSettings}>שינוי מיקום</button></p>
    {next && <p><b>ההתראה הבאה</b> · {next.title} · {formatDate.format(fromDateKey(localDateKey(new Date(next.at), nextZone)))} · <bdi>{clock(new Date(next.at), nextZone)}</bdi></p>}
    <form onSubmit={add}>
      <div className="form-row">
        <label>זמן בלוח<select value={target} onChange={event => {
          const id = event.target.value as TimeId;
          setTarget(id);
          setMinutes(String(Math.abs(preferences.alerts[id] ?? 15)));
          setDirection((preferences.alerts[id] ?? 15) < 0 ? 'after' : 'before');
          setSound(preferences.timeSounds?.[id] ?? true);
        }}>{timeIds.map(id => <option key={id} value={id}>{timeLabels[id]}</option>)}</select></label>
        <label>דקות<input type="number" min="0" max="1440" required value={minutes} onChange={event => setMinutes(event.target.value)} /></label>
        <label>ביחס לזמן<select value={direction} onChange={event => setDirection(event.target.value)}><option value="before">לפני</option><option value="after">אחרי</option></select></label>
        <label className="inline-option"><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} /> צליל</label>
        <button type="submit">שמירת התראה</button>
      </div>
    </form>
    {active.length > 0 && <ul>{active.map(id => <li key={id}>
      {timeLabels[id]} · {relativeAlarmLabel(preferences.alerts[id]!)}
      <button type="button" className="date-link" onClick={() => remove(id)} aria-label={`הסרת התראה עבור ${timeLabels[id]}`}>הסרה</button>
    </li>)}</ul>}
    <div className="form-row">
      <button type="button" onClick={() => void testAlarm()}>בדיקת התראה</button>
      {startup !== null && <label className="inline-option"><input type="checkbox" checked={startup} onChange={event => {
        if (desktop) void desktop.startup(event.target.checked).then(setStartup).catch(() => setMessage('לא ניתן לעדכן הפעלה אוטומטית.'));
      }} /> הפעלה אוטומטית עם Windows</label>}
    </div>
    {message && <p role="status">{message}</p>}
    <p className="muted">{desktop ? 'סגירת החלון משאירה את הלוח פעיל באזור ההודעות. ההתראות דורשות שהמחשב יהיה ער ושהלוח ירוץ.' : 'התראות באתר תלויות בכך שהדף פעיל. להתראות כשהחלון סגור השתמש ביישום Windows.'}</p>
  </section><FixedAlarms alarms={preferences.fixedAlarms ?? []} save={fixedAlarms => save({ ...preferences, fixedAlarms, alertMode: 'system' })} /></>;
}
