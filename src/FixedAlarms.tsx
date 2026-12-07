import { useState } from 'react';
import type { FixedAlarm } from './alarmSchedule';

export default function FixedAlarms({ alarms, save }: { alarms: FixedAlarm[]; save: (alarms: FixedAlarm[]) => void }) {
  const [editing, setEditing] = useState<string>();
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [sound, setSound] = useState(true);
  const [message, setMessage] = useState('');

  function clear() {
    setEditing(undefined);
    setTitle('');
    setTime('');
    setSound(true);
  }

  return <section className="panel alarm-panel fixed-alarm-panel">
    <h2>שעון מעורר לפי שעה</h2>
    <p>ההתראה חוזרת מדי יום לפי השעון במכשיר.</p>
    <form onSubmit={event => {
      event.preventDefault();
      if (!time) return;
      const alarm = { id: editing ?? crypto.randomUUID(), title: title.trim() || 'שעון מעורר', time, sound };
      save(editing ? alarms.map(item => item.id === editing ? alarm : item) : [...alarms, alarm]);
      clear();
      setMessage('השעון המעורר נשמר.');
    }}>
      <div className="form-row">
        <label>שעת התראה<input type="time" required value={time} onChange={event => setTime(event.target.value)} /></label>
        <label>שם ההתראה (אופציונלי)<input maxLength={90} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label className="inline-option"><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} /> צליל</label>
        <button type="submit">{editing ? 'שמירת שינויים' : 'הוספת שעון מעורר'}</button>
        {editing && <button type="button" onClick={clear}>ביטול</button>}
      </div>
    </form>
    {alarms.length > 0 && <ul>{[...alarms].sort((a, b) => a.time.localeCompare(b.time)).map(alarm => <li key={alarm.id}>
      <bdi>{alarm.time}</bdi> · {alarm.title}
      <button type="button" className="date-link" aria-label={`עריכת ${alarm.title} בשעה ${alarm.time}`} onClick={() => {
        setEditing(alarm.id);
        setTitle(alarm.title);
        setTime(alarm.time);
        setSound(alarm.sound);
        setMessage('');
      }}>עריכה</button>
      <button type="button" className="date-link" aria-label={`הסרת ${alarm.title} בשעה ${alarm.time}`} onClick={() => {
        save(alarms.filter(item => item.id !== alarm.id));
        if (editing === alarm.id) clear();
        setMessage('השעון המעורר הוסר.');
      }}>הסרה</button>
    </li>)}</ul>}
    {message && <p role="status">{message}</p>}
  </section>;
}
