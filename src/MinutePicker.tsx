import { useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const defaults = [0, 5, 10, 15, 20, 30, 45, 60];

export default function MinutePicker({
  label, value, onChange, initial = '', min = 0, max = 1440, name, required, placeholder,
  presets = defaults, onConfirm,
}: {
  label: string; value?: string | number; onChange?: (value: string) => void; initial?: string;
  min?: number; max?: number; name?: string; required?: boolean; placeholder?: string;
  presets?: number[]; onConfirm?: (minutes: number) => void;
}) {
  const id = useId();
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [internal, setInternal] = useState(initial);
  const [expanded, setExpanded] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number }>();
  const selected = value ?? internal;
  const choices = presets.filter(minutes => minutes >= min && minutes <= max);

  function change(next: string) {
    setInternal(next);
    onChange?.(next);
  }

  function pick(minutes: number) {
    change(String(minutes));
    popup.current?.hidePopover();
    trigger.current?.focus();
    onConfirm?.(minutes);
  }

  function open(toggle: boolean) {
    const bubble = popup.current!;
    if (bubble.matches(':popover-open')) { if (toggle) bubble.hidePopover(); return; }
    bubble.showPopover({ source: trigger.current! });
    const bounds = trigger.current!.getBoundingClientRect();
    const { width, height } = bubble.getBoundingClientRect();
    const left = Math.max(8, Math.min(innerWidth - width - 8, bounds.right - width));
    const below = bounds.bottom + 6;
    const top = below + height <= innerHeight - 8 ? below : Math.max(8, bounds.top - height - 6);
    setPosition({ left, top });
  }

  const custom = Number(selected);
  const valid = selected !== '' && Number.isInteger(custom) && custom >= min && custom <= max;
  return <div className="minutes-field">
    {!onConfirm && <label htmlFor={id}>{label}</label>}
    <div className="minutes-input">
      {!onConfirm && <input id={id} type="number" name={name} min={min} max={max} required={required}
        placeholder={placeholder} value={selected} onClick={() => open(false)} onChange={event => change(event.target.value)} />}
      <button type="button" className="minutes-trigger" ref={trigger} aria-controls={id + '-options'}
        aria-haspopup="dialog" aria-expanded={expanded} aria-label={onConfirm ? label : `בחירה מהירה · ${label}`} onClick={() => open(true)}>
        {onConfirm && label}<ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
    <div className="minutes-popover" ref={popup} id={id + '-options'} popover="auto" role="dialog" onToggle={event => setExpanded(event.currentTarget.matches(':popover-open'))} aria-label={onConfirm ? 'דחיית התראה' : label} style={position}>
      <div className="minute-presets">
        {choices.map(minutes => <button type="button" key={minutes} aria-pressed={String(selected) === String(minutes)}
          onClick={() => pick(minutes)}>{minutes} דקות</button>)}
      </div>
      {onConfirm && <div className="minutes-custom">
        <label htmlFor={id}>משך דחייה בדקות</label>
        <input id={id} type="number" min={min} max={max} value={selected} onChange={event => change(event.target.value)} />
        <button type="button" disabled={!valid} onClick={() => pick(custom)}>דחה התראה</button>
      </div>}
    </div>
  </div>;
}
