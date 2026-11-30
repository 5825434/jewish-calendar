import { HebrewDateFields, Repeat, repeatLabels } from './scheduleDate';

export type TaskSettings = {
  repeat: Repeat;
  time: string;
  alert: string;
  priority: 'normal' | 'high';
  sound: boolean;
};

export const taskDefaults: TaskSettings = { repeat: 'none', time: '', alert: '', priority: 'normal', sound: false };

export default function TaskDetails({ today, date, setDate, hebrew, setHebrew, value, onChange }: {
  today: string; date: string; setDate: (date: string) => void; hebrew: boolean;
  setHebrew: (hebrew: boolean) => void; value: TaskSettings; onChange: (settings: TaskSettings) => void;
}) {
  const hasDate = hebrew || Boolean(date);
  return <details className="task-details">
    <summary>תאריך, חזרה והתראה</summary>
    <div className="form-row">
      <label>לוח לתאריך היעד<select value={hebrew ? 'hebrew' : 'gregorian'} onChange={event => setHebrew(event.target.value === 'hebrew')}>
        <option value="gregorian">לועזי</option><option value="hebrew">עברי</option>
      </select></label>
      {hebrew ? <HebrewDateFields initial={date || today} /> : <label>תאריך יעד<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>}
    </div>
    <div className="form-row">
      <label>עדיפות<select value={value.priority} onChange={event => onChange({ ...value, priority: event.target.value === 'high' ? 'high' : 'normal' })}>
        <option value="normal">רגילה</option><option value="high">גבוהה</option>
      </select></label>
      {hasDate && <>
        <label>חזרתיות<select value={value.repeat} onChange={event => onChange({ ...value, repeat: event.target.value as Repeat })}>
          {Object.entries(repeatLabels).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select></label>
        <label>שעת יעד במיקום הפעיל<input type="time" value={value.time} onChange={event => onChange({ ...value, time: event.target.value })} /></label>
      </>}
    </div>
    {hasDate && value.time && <div className="form-row">
      <label>התראה מראש בדקות<input type="number" min="0" max="1440" placeholder="ללא התראה" value={value.alert} onChange={event => onChange({ ...value, alert: event.target.value })} /></label>
      <label className="inline-option"><input type="checkbox" checked={value.sound} onChange={event => onChange({ ...value, sound: event.target.checked })} /> צליל להתראה</label>
    </div>}
  </details>;
}
