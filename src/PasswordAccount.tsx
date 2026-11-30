import { useState } from 'react';
import { cloud } from './cloudClient';
import { usernameEmail } from './username';

export default function PasswordAccount({ onSignedIn }: { onSignedIn: () => void }) {
  const [registering, setRegistering] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = usernameEmail(username);
    if (!email) {
      setMessage('שם המשתמש צריך לכלול 3–32 תווים ולהתחיל באות אנגלית או ספרה. אפשר להשתמש גם במקף או בקו תחתון.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = registering
        ? await cloud!.auth.signUp({ email, password })
        : await cloud!.auth.signInWithPassword({ email, password });
      if (data.session && !error) {
        onSignedIn();
        return;
      }
      if (error?.status === 429) setMessage('בוצעו יותר מדי ניסיונות. אפשר לנסות שוב מאוחר יותר.');
      else if (registering) setMessage('פתיחת החשבון נכשלה. נסה שם אחר או התחבר אם כבר נרשמת.');
      else setMessage('לא ניתן להתחבר. בדוק את שם המשתמש והסיסמה.');
    } catch {
      setMessage('לא ניתן להגיע לשירות החשבונות. אפשר לנסות שוב.');
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit}>
    <label>שם משתמש<input value={username} onChange={event => setUsername(event.target.value)}
      autoComplete="username" required maxLength={32} dir="ltr" autoCapitalize="none" spellCheck={false} disabled={busy} /></label>
    <label>סיסמה<input type="password" value={password} onChange={event => setPassword(event.target.value)}
      autoComplete={registering ? 'new-password' : 'current-password'} required minLength={registering ? 12 : undefined} disabled={busy} /></label>
    {registering && <p>יש לבחור סיסמה בת 12 תווים לפחות. בחשבון ללא דוא״ל אין שחזור סיסמה בדוא״ל.</p>}
    {message && <p role="status">{message}</p>}
    <button className="primary" type="submit" disabled={busy}>{registering ? 'יצירת חשבון' : 'התחברות עם סיסמה'}</button>
    <button className="date-link account-switch" type="button" disabled={busy} onClick={() => {
      setRegistering(!registering);
      setPassword('');
      setMessage('');
    }}>{registering ? 'כבר יש לי חשבון' : 'הרשמה עם שם משתמש'}</button>
  </form>;
}
