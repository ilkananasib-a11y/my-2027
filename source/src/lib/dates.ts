import type { ISODate } from '../types';
import { getLang, T } from './i18n';
const p = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date): ISODate => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const toDate = (s: ISODate) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const addDays = (s: ISODate, n: number) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a: ISODate, b: ISODate) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5);
export const dow = (s: ISODate) => toDate(s).getDay();
export const weekStart = (s: ISODate) => addDays(s, -((dow(s) + 6) % 7)); // Monday
export const ym = (s: ISODate) => s.slice(0, 7);
export const addMonths = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(y, mo - 1 + n, 1)).slice(0, 7); };
export const monthDays = (m: string): ISODate[] => { const [y, mo] = m.split('-').map(Number); const n = new Date(y, mo, 0).getDate(); return Array.from({ length: n }, (_, i) => `${m}-${p(i + 1)}`); };
export const range = (a: ISODate, b: ISODate) => { const n = diffDays(a, b); return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addDays(a, i)); };
// Browsers often ship without Azerbaijani date names, so they are written out here.
const AZ_M = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const AZ_MS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
const AZ_D = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
const AZ_DS = ['B', 'B.e', 'Ç.a', 'Ç', 'C.a', 'C', 'Ş'];
const cap = (s: string) => (s[0] === 'i' ? 'İ' : s[0].toUpperCase()) + s.slice(1);
export function fmt(s: ISODate, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  const d = toDate(s);
  if (getLang() === 'en') return d.toLocaleDateString('en-GB', o);
  const m = o.month && (o.month === 'short' ? AZ_MS : AZ_M)[d.getMonth()];
  const main = [o.day && d.getDate(), m && (o.day ? m : cap(m)), o.year && d.getFullYear()].filter(Boolean).join(' ');
  return o.weekday ? `${o.weekday === 'short' ? AZ_DS[d.getDay()] : cap(AZ_D[d.getDay()])}, ${main}` : main;
}
export const stamp = (ms: number | string) => { const d = new Date(ms); return `${fmt(iso(d), { day: 'numeric', month: 'short', year: 'numeric' })}, ${p(d.getHours())}:${p(d.getMinutes())}`; };
export const fmtLong = (s: ISODate) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const monthName = (m: string, short = false) => fmt(m + '-01', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
export const dayName = (i: number) => (getLang() === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : AZ_DS)[i];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const mins = (n: number) => (n < 60 ? T('{0} min', n) : n % 60 ? T('{0} h {1} min', Math.floor(n / 60), n % 60) : T('{0} h', n / 60));
export const endTime = (start: string, minutes: number) => { const [h, m] = start.split(':').map(Number); const t = (h * 60 + m + minutes) % 1440; return `${p(Math.floor(t / 60))}:${p(t % 60)}`; };
/** countdown: always days, for places that already show the date itself. */
export function dueLabel(d: ISODate, countdown = false) {
  const n = diffDays(today(), d);
  return n < -1 ? T('{0} days overdue', -n) : n === -1 ? T('Due yesterday') : n === 0 ? T('Due today') : n === 1 ? T('Due tomorrow') : n < 15 || countdown ? T('{0} days left', n) : T('Due {0}', fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }));
}
