import { HDate, gematriya } from '@hebcal/core';
import { dateKey, fromDateKey } from './jewishDay';

export const repeatLabels = {
  none: 'חד פעמי',
  weekly: 'כל שבוע',
  monthly: 'כל חודש לועזי',
  gregorian: 'כל שנה בתאריך הלועזי',
  hebrew: 'כל שנה בתאריך העברי',
};
export type Repeat = keyof typeof repeatLabels;

export function hebrewDate(date: Date, year = false) {
  const h = new HDate(date);
  return gematriya(h.getDate()) + ' ב' + new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { month: 'long' }).format(date) + (year ? ' ' + gematriya(h.getFullYear()) : '');
}

export function formHebrewDate(form: HTMLFormElement) {
  const data = new FormData(form);
  const day = Number(data.get('hebrewDay'));
  const month = Number(data.get('hebrewMonth'));
  const year = Number(data.get('hebrewYear'));
  const date = new HDate(day, month, year);
  return date.getDate() === day && date.getMonth() === month && date.getFullYear() === year ? dateKey(date.greg()) : undefined;
}

export function HebrewDateFields({ initial }: { initial: string }) {
  const date = new HDate(fromDateKey(initial));
  return <div className="form-row">
    <label>יום עברי<input name="hebrewDay" type="number" min="1" max="30" required defaultValue={date.getDate()} /></label>
    <label>חודש עברי<select name="hebrewMonth" defaultValue={date.getMonth()}>
      {['ניסן', 'אייר', 'סיוון', 'תמוז', 'אב', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר / אדר א׳', 'אדר ב׳'].map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
    </select></label>
    <label>שנה עברית<input name="hebrewYear" type="number" min="4000" max="6500" required defaultValue={date.getFullYear()} /></label>
  </div>;
}
