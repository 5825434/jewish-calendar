import { useState } from 'react';

export default function UpdateControls() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState<string | null>(null);
  const desktop = window.desktopUpdate;
  if (!desktop?.supported) return null;

  async function check() {
    setBusy(true);
    setAvailable(null);
    setMessage('בודק אם יש עדכון…');
    try {
      const result = await desktop!.check();
      if (!result) throw new Error();
      setAvailable(result.available);
      setMessage(result.available ? `גרסה ${result.available} זמינה. כרגע מותקנת גרסה ${result.installed}.` : `הגרסה המותקנת עדכנית (${result.installed}).`);
    } catch {
      setMessage('לא ניתן לבדוק עדכונים כרגע. בדוק את החיבור ונסה שוב.');
    } finally {
      setBusy(false);
    }
  }

  async function install(version: string) {
    setBusy(true);
    setMessage('מוריד ומאמת את העדכון. הלוח ייסגר כשהמתקין ייפתח…');
    try {
      if (!await desktop!.install(version)) throw new Error();
    } catch {
      setMessage('לא ניתן היה לפתוח את העדכון. ההתקנה הנוכחית נשארה זמינה.');
      setBusy(false);
    }
  }

  return <section className="cloud-section">
    <h3>עדכוני גרסה</h3>
    <div className="form-row">
      <button type="button" disabled={busy} onClick={() => void check()}>בדוק עדכון גרסה</button>
      {available && <button type="button" disabled={busy} onClick={() => void install(available)}>התקן גרסה {available}</button>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}
