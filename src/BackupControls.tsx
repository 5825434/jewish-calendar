import { useState } from 'react';
import type { Snapshot } from './App';

export default function BackupControls({ snapshot, restore }: {
  snapshot: Snapshot; restore: (backup: Snapshot) => void;
}) {
  const [pending, setPending] = useState<Snapshot>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function action(callback: () => Promise<void>) {
    setBusy(true);
    setStatus('');
    try {
      await callback();
    } catch {
      setStatus('הפעולה נכשלה. לשחזור יש לבחור קובץ גיבוי תקין שנוצר בלוח.');
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const { makeBackup } = await import('./backup');
    const url = URL.createObjectURL(new Blob([makeBackup(snapshot)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jewish-calendar-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('קובץ הגיבוי מוכן להורדה.');
  }

  return <details>
    <summary>גיבוי ושחזור</summary>
    <p>הגיבוי כולל משימות, אירועים והעדפות. הוא נשמר בקובץ שניתן להעתיק למכשיר אחר.</p>
    <div className="form-row">
      <button type="button" disabled={busy} onClick={() => void action(download)}>הורדת גיבוי</button>
    </div>
    <label>קובץ לשחזור<input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      setPending(undefined);
      if (file) void action(async () => {
        if (file.size > 10_000_000) throw new Error('backup-size');
        const { readBackup } = await import('./backup');
        setPending(readBackup(await file.text()));
      });
    }} /></label>
    {pending && <>
      <p>נמצאו {pending.tasks.length} משימות ו־{pending.events.length} אירועים. פריטים קיימים יישמרו, ופריטים חדשים יתווספו. ההעדפות מהגיבוי יחליפו את ההעדפות הנוכחיות.</p>
      <div className="form-row">
        <button type="button" onClick={() => {
          restore(pending);
          setPending(undefined);
        }}>אישור שחזור</button>
        <button type="button" onClick={() => setPending(undefined)}>ביטול</button>
      </div>
    </>}
    {status && <p role="status">{status}</p>}
  </details>;
}
