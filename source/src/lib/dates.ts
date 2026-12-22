import type { ISODate } from '../types';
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
export const fmt = (s: ISODate, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => toDate(s).toLocaleDateString('en-GB', o);
export const fmtLong = (s: ISODate) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const monthName = (m: string, short = false) => fmt(m + '-01', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const mins = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`);
export const endTime = (start: string, minutes: number) => { const [h, m] = start.split(':').map(Number); const t = (h * 60 + m + minutes) % 1440; return `${p(Math.floor(t / 60))}:${p(t % 60)}`; };
export function dueLabel(d: ISODate) {
  const n = diffDays(today(), d);
  return n < -1 ? `${-n} days overdue` : n === -1 ? 'Due yesterday' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n < 15 ? `${n} days left` : `Due ${fmt(d, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
