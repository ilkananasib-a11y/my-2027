import type { Data, Focus, Goal, Habit, ISODate, Routine, Study } from '../types';
import { addDays, diffDays, dow, range, today, weekStart } from './dates';
import { sorted } from './store';
import { getLang } from './i18n';

/* ---------- goals ---------- */
export function goalProgress(g: Goal): number {
  if (g.status === 'completed') return 100;
  if (g.mode === 'number') return g.target > 0 ? Math.max(0, Math.min(100, (g.current / g.target) * 100)) : 0;
  if (g.mode === 'percent') return Math.max(0, Math.min(100, g.current));
  if (!g.milestones.length) return 0;
  const part = g.milestones.map(m => (m.done ? 1 : m.subtasks.length ? m.subtasks.filter(s => s.done).length / m.subtasks.length : 0));
  return (part.reduce((a, b) => a + b, 0) / part.length) * 100;
}
export const yearProgress = (goals: Goal[]) => (goals.length ? goals.reduce((a, g) => a + goalProgress(g), 0) / goals.length : 0);

/* ---------- habits ---------- */
export const isWeekly = (h: Habit) => h.freq.type === 'weekly';
export const isDue = (h: Habit, d: ISODate) => d >= h.startDate && (h.freq.type === 'daily' || (h.freq.type === 'weekdays' && h.freq.days.includes(dow(d))));
export const weekCount = (h: Habit, d: ISODate) => { const w = weekStart(d); return Array.from({ length: 7 }, (_, i) => addDays(w, i)).filter(x => h.log[x]).length; };

export function habitRate(h: Habit, from: ISODate, to: ISODate) {
  const a = from < h.startDate ? h.startDate : from, t = today(), b = to > t ? t : to;
  let due = 0, done = 0;
  if (a > b) return { due, done, rate: 0 };
  if (h.freq.type === 'weekly') {
    for (let w = weekStart(a); w <= b; w = addDays(w, 7)) {
      const days = range(w < a ? a : w, addDays(w, 6) > b ? b : addDays(w, 6));
      const need = Math.min(h.freq.times, days.length), n = days.filter(x => h.log[x]).length;
      due += need; done += Math.min(n, need);
    }
  } else for (const d of range(a, b)) if (isDue(h, d)) { if (d === t && !h.log[d]) continue; due++; if (h.log[d]) done++; }
  return { due, done, rate: due ? (done / due) * 100 : 0 };
}
export const missed = (h: Habit) => { const y = addDays(today(), -1); if (h.freq.type === 'weekly') { const r = habitRate(h, h.startDate, addDays(weekStart(today()), -1)); return r.due - r.done; } const r = habitRate(h, h.startDate, y); return r.due - r.done; };

export function streaks(h: Habit): { current: number; best: number; unit: string } {
  const t = today(), keys = Object.keys(h.log).sort();
  if (!keys.length) return { current: 0, best: 0, unit: isWeekly(h) ? 'weeks' : 'days' };
  let run = 0, best = 0;
  if (h.freq.type === 'weekly') {
    const n = h.freq.times, now = weekStart(t);
    for (let w = weekStart(keys[0]); w <= now; w = addDays(w, 7)) {
      if (weekCount(h, w) >= n) best = Math.max(best, ++run); else if (w !== now) run = 0;
    }
    return { current: run, best, unit: 'weeks' };
  }
  const first = keys[0] < h.startDate ? h.startDate : keys[0];
  for (const d of range(first, t)) {
    if (h.log[d]) best = Math.max(best, ++run);
    else if (isDue(h, d) && d !== t) run = 0;
  }
  return { current: run, best, unit: 'days' };
}

/** Halve it, then grow it: week 1 is the small start, week 4 is the full amount. */
export function stepFor(h: Habit, d: ISODate): number | undefined {
  if (!h.target) return undefined;
  const s = h.startAt || h.target / 2;
  const wk = Math.max(0, Math.floor(diffDays(h.startDate, d) / 7));
  const v = h.grow ? (wk >= 3 ? h.target : s + ((h.target - s) * wk) / 3) : s;
  return h.target >= 8 ? Math.round(v) : Math.round(v * 2) / 2;
}

/** Share of habits done on one day. Weekly habits only count on days they were done. null = nothing was due. */
export function dayRate(hs: Habit[], d: ISODate) {
  let due = 0, done = 0;
  for (const h of hs) { const x = !!h.log[d]; if (x) { due++; done++; } else if (!h.archived && isDue(h, d)) due++; }
  return { due, done, rate: due ? (done / due) * 100 : null };
}

/* ---------- the chain: any day with at least one small step ---------- */
export function activityMap(data: Data): Record<ISODate, { habits: number; leaves: number; tasks: number; study: number; routine: number; journal: number }> {
  const m: ReturnType<typeof activityMap> = {};
  const at = (d: ISODate) => (m[d] ??= { habits: 0, leaves: 0, tasks: 0, study: 0, routine: 0, journal: 0 });
  sorted(data.habits).forEach(h => Object.keys(h.log).forEach(d => at(d).habits++));
  sorted(data.focuses).forEach(f => Object.keys(f.log).forEach(d => at(d).leaves++));
  sorted(data.tasks).forEach(t => { if (t.done && t.doneAt) at(t.doneAt).tasks++; });
  sorted(data.study).forEach(s => s.sessions.forEach(x => (at(x.date).study += x.minutes)));
  sorted(data.routines).forEach(r => Object.entries(r.log).forEach(([d, a]) => { if (a.length) at(d).routine += a.length; }));
  Object.keys(data.journal).forEach(d => at(d).journal++);
  return m;
}
export const isLink = (a?: { habits: number; leaves: number; study: number; routine: number }) => !!a && (a.habits > 0 || a.leaves > 0 || a.study > 0 || a.routine > 0);
export function chain(data: Data) {
  const m = activityMap(data), t = today(), days = Object.keys(m).filter(d => d <= t && isLink(m[d])).sort();
  let best = 0, run = 0, prev = '';
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const current = prev === t || prev === addDays(t, -1) ? run : 0;
  return { current, best, total: days.length, todayDone: prev === t };
}

/* ---------- others ---------- */
export const studyMinutes = (s: Study, from?: ISODate, to?: ISODate) => s.sessions.filter(x => (!from || x.date >= from) && (!to || x.date <= to)).reduce((a, x) => a + x.minutes, 0);
export function studyProgress(s: Study) {
  const h = s.targetHours > 0 ? Math.min(1, studyMinutes(s) / 60 / s.targetHours) : null;
  const t = s.topics.length ? s.topics.filter(x => x.done).length / s.topics.length : null;
  const parts = [h, t].filter((x): x is number => x !== null);
  return parts.length ? (parts.reduce((a, b) => a + b, 0) / parts.length) * 100 : 0;
}
export const routinesFor = (rs: Routine[], d: ISODate) => rs.filter(r => r.days.includes(dow(d)));
export const focusDone = (f?: Focus) => (f ? Object.keys(f.log).length : 0);
export const pct = (n: number) => `${Math.round(n)}%`;
export const num = (s: string) => Math.round(Number(s.replace(/\s/g, '').replace(',', '.')) * 100) / 100;
export const sum = (a: { amount: number }[]) => Math.round(a.reduce((x, y) => x + y.amount, 0) * 100) / 100;
export const money = (n: number, cur: string) => { if (getLang() === 'az') { const [a, b] = Math.abs(n).toFixed(n % 1 ? 2 : 0).split('.'); return `${n < 0 ? '−' : ''}${a.replace(/\B(?=(\d{3})+$)/g, ' ')}${b ? ',' + b : ''} ${({ AZN: '₼', USD: '$', EUR: '€', GBP: '£', TRY: '₺', RUB: '₽' } as Record<string, string>)[cur] ?? cur}`; } try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur, currencyDisplay: cur === 'AZN' ? 'narrowSymbol' : 'symbol', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { return `${n.toFixed(2)} ${cur}`; } };

/* ---------- the part of a yearly goal that falls on one 28-day month ---------- */
const nice = (n: number) => (n >= 1e4 ? Math.round(n / 100) * 100 : n >= 1e3 ? Math.round(n / 10) * 10 : n >= .75 ? Math.round(n) : Math.round(n * 10) / 10);
export const big = (n: number) => String(n).replace('.', getLang() === 'az' ? ',' : '.').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const goalShare = (g: Goal, days: number) => nice((g.target * days) / 365);
export const shared = (gs: Goal[]) => gs.filter(g => g.mode === 'number' && !g.whole && g.target > 0 && g.status !== 'completed');
/** Everything a habit asks for between two days, the days still ahead included. */
export function planned(h: Habit, from: ISODate, to: ISODate) {
  const a = from < h.startDate ? h.startDate : from;
  if (a > to) return 0;
  return h.freq.type === 'weekly' ? Math.round((range(a, to).length / 7) * h.freq.times) : range(a, to).filter(d => isDue(h, d)).length;
}
