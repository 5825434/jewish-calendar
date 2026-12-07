import { useEffect, useRef, useState } from 'react';
import { Clock3, X } from 'lucide-react';
import { relativeAlarmInstant } from './alarmSchedule';
import { clock, fromDateKey, localDateKey, timeLabels, type TimeId } from './jewishDay';

const dateLabel = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' });

export default function TimeAlarmDialog({ id, time, zone, initial, initialSound, anchor, close, save }: {
  id: TimeId; time?: Date; zone: string; initial?: number; initialSound: boolean;
  anchor: DOMRect; close: () => void; save: (offset: number | undefined, sound: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [direction, setDirection] = useState(initial !== undefined && initial < 0 ? 'after' : 'before');
  const [minutes, setMinutes] = useState(String(Math.abs(initial ?? 15)));
  const [sound, setSound] = useState(initialSound);
  const [position, setPosition] = useState<{ left: number; top: number }>();

  useEffect(() => {
    const box = dialog.current!;
    box.showModal();
    const { width, height } = box.getBoundingClientRect();
    const left = Math.max(8, Math.min(innerWidth - width - 8, anchor.right - width));
    const below = anchor.bottom + 8;
    const top = below + height <= innerHeight ? below : Math.max(8, anchor.top - height - 8);
    setPosition({ left, top });
    return () => box.close();
  }, [anchor]);

  const offset = Number(minutes) * (direction === 'before' ? 1 : -1);
  const at = time && Number.isFinite(+time) && minutes !== '' ? new Date(relativeAlarmInstant(time, offset)) : undefined;
  return <dialog ref={dialog} className="alarm-popover" style={position} aria-labelledby="time-alarm-title"
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === dialog.current) close(); }}>
    <div className="alarm-popover-body">
      <button type="button" className="close" aria-label="סגירת החלונית" onClick={close}><X size={18} /></button>
      <h2 id="time-alarm-title"><Clock3 size={17} /> התראה · {timeLabels[id]}</h2>
      <form onSubmit={event => { event.preventDefault(); save(offset, sound); }}>
        <div className="form-row">
          <label>דקות<input type="number" min="0" max="1440" required value={minutes} onChange={event => setMinutes(event.target.value)} /></label>
          <label>ביחס לזמן<select value={direction} onChange={event => setDirection(event.target.value)}>
            <option value="before">לפני</option><option value="after">אחרי</option>
          </select></label>
        </div>
        <label className="inline-option"><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} /> צליל</label>
        {at && <p>בתאריך המוצג · {dateLabel.format(fromDateKey(localDateKey(at, zone)))} · <bdi>{clock(at, zone)}</bdi></p>}
        <p className="muted">ההתראה חוזרת בימים שבהם הזמן חל.</p>
        <div className="form-row">
          <button type="submit">שמירת התראה</button>
          {initial !== undefined && <button type="button" onClick={() => save(undefined, sound)}>הסרת התראה</button>}
        </div>
      </form>
    </div>
  </dialog>;
}
