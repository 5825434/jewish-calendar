import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import App, { type Snapshot } from './App';
import { cloud, webReturnUrl } from './cloudClient';
import GoogleCalendar, { type Ledger } from './GoogleCalendar';
import { googleEnabled } from './cloudConfig';
import { accountName } from './username';
import PasswordAccount from './PasswordAccount';
import { places, readStored } from './jewishDay';

export default function CloudAccount() {
  const [session, setSession] = useState<Session | null>();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const guestSnapshot = useRef<Snapshot | undefined>(undefined);
  useEffect(() => {
    if (!cloud) return;
    const { data } = cloud.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !cloud) return;
    const url = new URL(location.href);
    const code = url.searchParams.get('calendarCode');
    const state = url.searchParams.get('calendarState');
    if (!code || !state) return;
    url.searchParams.delete('calendarCode');
    url.searchParams.delete('calendarState');
    history.replaceState(null, '', url.href);
    setOpen(true);
    void cloud.functions.invoke('google-calendar', { body: { action: 'finish', code, state } })
      .then(({ error }) => setMessage(error ? 'חיבור Google Calendar נכשל. אפשר לנסות שוב.' : 'Google Calendar חובר לחשבון.'));
  }, [session]);

  async function signIn() {
    if (!cloud) return;
    const { error } = await cloud.auth.signInWithOAuth({
      provider: 'google', options: { scopes: 'openid email profile', redirectTo: webReturnUrl() },
    });
    if (error) setMessage('ההתחברות ל־Google נכשלה.');
  }

  async function signOut() {
    if (!cloud) return;
    const { error } = await cloud.auth.signOut({ scope: 'local' });
    if (error) setMessage('ההתנתקות נכשלה. אפשר לנסות שוב.');
    else setOpen(false);
  }

  if (!cloud) return <App />;
  if (session === undefined) return <p role="status">בודק התחברות…</p>;
  return <App guestSnapshot={guestSnapshot} key={session?.user.id ?? 'guest'} userId={session?.user.id}
    accountButton={<button className="settingsBtn" onClick={() => { setMessage(''); setOpen(true); }} aria-label="חשבון">חשבון</button>}
    accountPanel={(snapshot, restore, importGuest, updateEvents) => open && <div className="overlay" onClick={() => setOpen(false)}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="cloud-title" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
        <button className="close" aria-label="סגירת החשבון" onClick={() => setOpen(false)}>×</button>
        <h2 id="cloud-title">חשבון וסנכרון</h2>
        {message && <p role="status">{message}</p>}
        {session ? <>
          <p dir="ltr">{accountName(session.user.email)}</p>
          <AccountData key={session.user.id} userId={session.user.id} snapshot={snapshot} restore={restore} importGuest={() => importGuest(guestSnapshot.current)} updateEvents={updateEvents} />
          <button className="primary" onClick={signOut}>התנתקות</button>
        </> : <><p>אפשר ליצור חשבון עם שם משתמש וסיסמה, או להמשיך כאורח.</p>
          <PasswordAccount onSignedIn={() => setMessage('התחברת לחשבון.')} />
          {googleEnabled && <button className="primary" onClick={signIn}>התחברות עם Google</button>}
          <button className="date-link account-switch" onClick={() => setOpen(false)}>המשך כאורח</button></>}
      </section>
    </div>}
  />;
}

type CloudSnapshot = Snapshot & { googleLedgers?: Ledger[] };

function AccountData({ userId, snapshot, restore, importGuest, updateEvents }: {
  userId: string; snapshot: Snapshot; restore: (value: Snapshot) => void; importGuest: () => void;
  updateEvents: React.Dispatch<React.SetStateAction<Snapshot['events']>>;
}) {
  const key = `jc.account.${userId}.googleLedgers`;
  const [ledgers, setLedgers] = useState(() => readStored<Ledger[]>(key, []));
  const [generation, setGeneration] = useState(0);
  function replaceLedgers(values: Ledger[]) {
    localStorage.setItem(key, JSON.stringify(values));
    setLedgers(values);
  }
  function saveLedger(value: Ledger) {
    const stored = readStored<Ledger[]>(key, []);
    replaceLedgers([...stored.filter(item => item.calendar !== value.calendar), value]);
  }
  const zone = snapshot.preferences.savedPlaces.find(place => place.id === snapshot.preferences.activePlace)?.zone
    ?? places.find(place => place.id === snapshot.preferences.activePlace)?.zone ?? 'Asia/Jerusalem';
  return <>
    <AccountStorage userId={userId} snapshot={{ ...snapshot, googleLedgers: ledgers }} restore={value => {
      restore(value);
      replaceLedgers(value.googleLedgers ?? []);
      setGeneration(value => value + 1);
    }} importGuest={importGuest} />
    {googleEnabled && <GoogleCalendar key={generation} userId={userId} events={snapshot.events} zone={zone} ledgers={ledgers} saveLedger={saveLedger} updateEvents={updateEvents} />}
  </>;
}

function AccountStorage({ userId, snapshot, restore, importGuest }: {
  userId: string; snapshot: CloudSnapshot;
  restore: (snapshot: CloudSnapshot) => void; importGuest: () => void;
}) {
  const revisionKey = `jc.account.${userId}.revision`;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [remote, setRemote] = useState<{ snapshot: CloudSnapshot; revision: number }>();

  async function fetchRemote() {
    const { data, error } = await cloud!.from('calendar_accounts').select('snapshot,revision').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data as typeof remote;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setStatus('');
    try {
      await action();
    } catch {
      setStatus('הפעולה לא הושלמה. בדוק את החיבור ונסה שוב.');
    } finally {
      setBusy(false);
    }
  }

  async function save(revision: number) {
    const { data, error } = await cloud!.rpc('save_calendar_account', { next_snapshot: snapshot, expected_revision: revision });
    if (error) throw error;
    if (data === null) {
      setRemote(await fetchRemote());
      setStatus('עותק הענן השתנה. אפשר לטעון אותו או לשמור במקומו את העותק מהמכשיר הזה.');
      return;
    }
    localStorage.setItem(revisionKey, String(data));
    setRemote(undefined);
    setStatus('העותק נשמר בענן.');
  }

  function useRemote() {
    if (!remote) return;
    restore(remote.snapshot);
    localStorage.setItem(revisionKey, String(remote.revision));
    setRemote(undefined);
    setStatus('עותק הענן נטען למכשיר.');
  }

  return <section className="cloud-section">
    <h3>אחסון בחשבון</h3>
    <p>משימות, אירועים והעדפות נשמרים גם במכשיר. פעולות השמירה והטעינה בענן נעשות מכאן.</p>
    <div className="form-row">
      <button disabled={busy || !!remote} onClick={() => void run(() => save(Number(localStorage.getItem(revisionKey) ?? 0)))}>שמירה בענן</button>
      <button disabled={busy} onClick={() => void run(async () => {
        const latest = await fetchRemote();
        setRemote(latest ?? undefined);
        setStatus(latest ? 'עותק ענן זמין לטעינה.' : 'עדיין אין עותק בענן.');
      })}>בדיקת עותק ענן</button>
      <button disabled={busy} onClick={() => { importGuest(); setStatus('נתוני האורח הועתקו למכשיר בחשבון הזה. אפשר לשמור אותם בענן.'); }}>ייבוא משימות ואירועים ממצב אורח</button>
    </div>
    {status && <p role="status">{status}</p>}
    {remote && <div className="form-row">
      <button disabled={busy} onClick={useRemote}>טעינת עותק הענן</button>
      <button disabled={busy} onClick={() => void run(() => save(remote.revision))}>שמירת העותק מהמכשיר במקום עותק הענן</button>
      <button disabled={busy} onClick={() => setRemote(undefined)}>ביטול</button>
    </div>}
  </section>;
}
