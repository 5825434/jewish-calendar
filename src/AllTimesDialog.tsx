import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function AllTimesDialog({ children, close }: { children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="alarm-popover all-times-dialog" aria-labelledby="all-times-title"
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === dialog.current) close(); }}>
    <div className="alarm-popover-body">
      <button type="button" className="close" aria-label="סגירת כל הזמנים" onClick={close}><X size={18} /></button>
      <h2 id="all-times-title">כל הזמנים</h2>
      <div className="all-times-list">{children}</div>
    </div>
  </dialog>;
}
