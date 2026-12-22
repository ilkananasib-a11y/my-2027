import type { ISODate, Payment } from '../types';
import { addMonths, monthDays, today, ym } from './dates';
import { act } from './store';

/** The due day in month m. Day 31 falls on the last day of a shorter month. */
export const payDue = (p: Payment, m: string): ISODate => { const days = monthDays(m); return days[Math.min(p.day, days.length) - 1]; };
export const payOn = (p: Payment, m: string) => m >= p.start && (!p.end || payDue(p, m) <= p.end);
/** The first month of a new payment: this one, or the next if the day has already passed. */
export const payStart = (p: Payment, t: ISODate) => (payDue(p, ym(t)) >= t ? ym(t) : addMonths(ym(t), 1));
/** Unpaid months up to the one after t, so a reminder can come before the month turns. */
export function payOwed(p: Payment, t: ISODate) {
  const out: { p: Payment; m: string; due: ISODate }[] = [], last = addMonths(ym(t), 1);
  for (let m = p.start; m <= last; m = addMonths(m, 1)) if (payOn(p, m) && !p.paid[m]) out.push({ p, m, due: payDue(p, m) });
  return out;
}
export function togglePaid(id: string, m: string) {
  const p = act().data.payments[id];
  if (!p) return;
  const paid = { ...p.paid };
  if (paid[m]) delete paid[m]; else paid[m] = today();
  act().patch('payments', id, { paid });
}
