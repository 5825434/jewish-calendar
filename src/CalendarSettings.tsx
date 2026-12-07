import MinutePicker from './MinutePicker';
import type { FixedAlarm } from './alarmSchedule';
import UpdateControls from './UpdateControls';
import { useState } from 'react';
import { defaultMgaMethod, mgaMethods, type MgaMethod, Place, places, TimeId, timeIds, timeLabels } from './jewishDay';

export type Preferences = {
  theme: 'system' | 'dark' | 'light';
  activePlace: string;
  savedPlaces: Place[];
  times: TimeId[];
  timesVersion?: 2;
  fixedAlarms?: FixedAlarm[];
  hidden: ('times' | 'tasks' | 'reminders')[];
  quiet: boolean;
  mgaMethod?: MgaMethod;
  quietFrom?: string;
  quietUntil?: string;
  timeSounds?: Partial<Record<TimeId, boolean>>;
  alerts: Partial<Record<TimeId, number>>;
  alertMode: 'app' | 'system';
};

export default function CalendarSettings({ preferences, save, close, backup }: {
  preferences: Preferences; save: (value: Preferences) => void; close: () => void; backup: React.ReactNode;
}) {
  const [draft, setDraft] = useState(preferences);
  const [custom, setCustom] = useState(false);
  const [coords, setCoords] = useState({ latitude: '', longitude: '' });
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  function locate() {
    if (!navigator.geolocation) {
      setError('זיהוי מיקום אינו זמין בדפדפן זה.');
      return;
    }
    setLocating(true);
    setError('');
    setCustom(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setCoords({ latitude: String(coords.latitude), longitude: String(coords.longitude) });
      setLocating(false);
    }, () => {
      setError('לא ניתן לזהות את המיקום. אפשר להזין קואורדינטות ידנית.');
      setLocating(false);
    }, { timeout: 10000 });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!custom) {
      save(draft);
      return;
    }
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name')).trim();
    const zone = String(data.get('zone')).trim();
    try {
      new Intl.DateTimeFormat('he-IL', { timeZone: zone });
    } catch {
      setError('יש להזין אזור זמן תקין, לדוגמה Asia/Jerusalem.');
      return;
    }
    if (!name) {
      setError('יש להזין שם למיקום.');
      return;
    }
    const id = crypto.randomUUID();
    function optionalNumber(key: string) {
      const value = data.get(key);
      return value ? Number(value) : undefined;
    }
    const place = {
      id, name, zone, latitude: Number(coords.latitude), longitude: Number(coords.longitude), israel: data.has('israel'),
      candleMinutes: optionalNumber('candleMinutes'), elevation: optionalNumber('elevation'), havdalahMinutes: optionalNumber('havdalahMinutes'),
    };
    save({ ...draft, activePlace: id, savedPlaces: [...draft.savedPlaces, place] });
  }

  function move(index: number, delta: number) {
    const times = [...draft.times];
    [times[index], times[index + delta]] = [times[index + delta], times[index]];
    setDraft({ ...draft, times });
  }

  const order = [...draft.times, ...timeIds.filter(id => !draft.times.includes(id))];
  return <div className="overlay" onClick={close}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <button className="close" onClick={close} aria-label="סגירת הגדרות">×</button>
      <h2 id="settings-title">הגדרות</h2>
      <form onSubmit={submit}>
        <label>ערכת נושא<select value={draft.theme} onChange={event => setDraft({ ...draft, theme: event.target.value as Preferences['theme'] })}>
          <option value="system">לפי המערכת</option><option value="light">בהירה</option><option value="dark">כהה</option>
        </select></label>
        <label>מיקום פעיל<select value={draft.activePlace} onChange={event => { setDraft({ ...draft, activePlace: event.target.value }); setCustom(false); }}>
          <optgroup label="ערים ויישובים בישראל ובאזור">
            {places.filter(place => place.israel).map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
          </optgroup>
          <optgroup label="ערים בחו״ל">
            {places.filter(place => !place.israel).map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
          </optgroup>
          {draft.savedPlaces.length > 0 && <optgroup label="המיקומים שלי">
            {draft.savedPlaces.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
          </optgroup>}
        </select></label>
        <div className="form-row">
          <button type="button" onClick={() => setCustom(!custom)}>{custom ? 'ביטול הוספת מיקום' : 'הוספת מיקום ידנית'}</button>
          <button type="button" onClick={locate} disabled={locating}>{locating ? 'מזהה מיקום…' : 'זיהוי מיקום'}</button>
        </div>
        {custom && <fieldset>
          <legend>מיקום חדש</legend>
          <label>שם מיקום<input name="name" required /></label>
          <div className="form-row">
            <label>קו רוחב<input type="number" min="-90" max="90" step="any" value={coords.latitude} onChange={event => setCoords({ ...coords, latitude: event.target.value })} required /></label>
            <label>קו אורך<input type="number" min="-180" max="180" step="any" value={coords.longitude} onChange={event => setCoords({ ...coords, longitude: event.target.value })} required /></label>
          </div>
          <label>אזור זמן<input dir="ltr" name="zone" required defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone} /></label>
          <label className="inline-option"><input type="checkbox" name="israel" defaultChecked={Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Jerusalem'} /> לוח ארץ ישראל</label>
          <MinutePicker label="דקות להדלקת נרות לפני השקיעה" name="candleMinutes" min={1} max={120} presets={[15, 18, 20, 30, 40]} placeholder="ברירת המחדל של Hebcal" />
          <label>גובה מעל פני הים במטרים<input name="elevation" type="number" min="0" max="9000" placeholder="ברירת המחדל היא 0" /></label>
          <MinutePicker label="דקות לצאת שבת או חג אחרי השקיעה" name="havdalahMinutes" min={1} max={180} presets={[30, 40, 45, 50, 60, 72]} placeholder="ברירת המחדל היא 8.5 מעלות" />
        </fieldset>}
        {error && <p role="alert">{error}</p>}
        <label>שיטת מג״א לקריאת שמע ולתפילה<select value={draft.mgaMethod ?? defaultMgaMethod} onChange={event => setDraft({ ...draft, mgaMethod: event.target.value as MgaMethod })}>
          {Object.entries(mgaMethods).map(([method, title]) => <option key={method} value={method}>{title}</option>)}
        </select></label>
        <details><summary>התאמת מסך היום וזמני היום</summary>
          {([['times', 'זמני היום'], ['tasks', 'משימות'], ['reminders', 'התזכורת הבאה']] as const).map(([id, label]) =>
            <label className="inline-option" key={id}><input type="checkbox" checked={!draft.hidden.includes(id)} onChange={() => setDraft({ ...draft, hidden: draft.hidden.includes(id) ? draft.hidden.filter(item => item !== id) : [...draft.hidden, id] })} /> {label}</label>)}
          {order.map((id, index) => {
            const enabled = draft.times.includes(id);
            return <div className="time-setting" key={id}>
              <label className="inline-option"><input type="checkbox" checked={enabled} onChange={() => setDraft({ ...draft, times: enabled ? draft.times.filter(time => time !== id) : [...draft.times, id] })} /> {timeLabels[id]}</label>
              {enabled && <div><button type="button" aria-label={`הקדמת ${timeLabels[id]} בתצוגה`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button type="button" aria-label={`דחיית ${timeLabels[id]} בתצוגה`} disabled={index === draft.times.length - 1} onClick={() => move(index, 1)}>↓</button></div>}
              <MinutePicker label="דקות להתראה (חיובי לפני, שלילי אחרי)" min={-1440} presets={[-30, -15, -5, 0, 5, 10, 15, 30, 60]} placeholder="ללא התראה" value={draft.alerts[id] ?? ''} onChange={minutes => setDraft({ ...draft, alerts: { ...draft.alerts, [id]: minutes === '' ? undefined : Number(minutes) } })} />
              {draft.alerts[id] !== undefined && <label className="inline-option"><input type="checkbox" checked={draft.timeSounds?.[id] ?? false} onChange={event => setDraft({ ...draft, timeSounds: { ...draft.timeSounds, [id]: event.target.checked } })} /> צליל להתראה</label>}
            </div>;
          })}
        </details>
        <details><summary>התראות</summary>
          <label>סוג התראה<select value={draft.alertMode} onChange={event => setDraft({ ...draft, alertMode: event.target.value as Preferences['alertMode'] })}>
            <option value="app">ביישום</option><option value="system">ביישום ובמערכת, בכפוף להרשאה</option>
          </select></label>
          <label className="inline-option"><input type="checkbox" checked={draft.quiet} onChange={event => setDraft({ ...draft, quiet: event.target.checked })} /> השתקת התראות בשבת וביום טוב</label>
          <div className="form-row">
            <label>תחילת שעות שקטות<input type="time" value={draft.quietFrom ?? ''} onChange={event => setDraft({ ...draft, quietFrom: event.target.value })} /></label>
            <label>סיום שעות שקטות<input type="time" value={draft.quietUntil ?? ''} onChange={event => setDraft({ ...draft, quietUntil: event.target.value })} /></label>
          </div>
        </details>
        <button className="primary" type="submit">שמירה</button>
      </form>
      {backup}
      <UpdateControls />
    </section>
  </div>;
}
