import { T } from '../lib/i18n';
import { useState } from 'react';
import { ArrowRight, Pencil, Plus } from 'lucide-react';
import type { Payment } from '../types';
import { act, fresh, useAll, useSettings } from '../lib/store';
import { addDays, dueLabel, fmt, today } from '../lib/dates';
import { money, num, sum } from '../lib/stats';
import { payDue, payOn, payOwed, payStart, togglePaid } from '../lib/payments';
import { Bar, Btn, Card, cx, EmojiPick, Form, FormFoot, H2, Input, Modal, Select, Tick } from './ui';
import { go } from '../App';

const REMIND: [number, string][] = [[-1, 'Off'], [0, 'On the due day'], [1, '1 day before'], [3, '3 days before'], [7, '7 days before']];

function PaymentForm({ p, onClose }: { p?: Payment; onClose: () => void }) {
  const [v, set] = useState<Payment>(p ?? fresh({ name: '', emoji: '💳', amount: 0, day: 0, remind: 1, start: '', paid: {} })), [a, setA] = useState(p ? String(p.amount) : ''), [d, setD] = useState(p ? String(p.day) : ''), [e, setE] = useState<Record<string, string>>({}), cur = useSettings().currency;
  const save = () => {
    const er: Record<string, string> = {}, day = Number(d);
    if (!v.name.trim()) er.n = T('Name the payment.');
    if (!(num(a) > 0)) er.a = T('Enter an amount above zero.');
    if (!(d.trim() && Number.isInteger(day) && day >= 1 && day <= 31)) er.d = T('Enter a day from 1 to 31.');
    if (Object.keys(er).length) return setE(er);
    const next = { ...v, name: v.name.trim(), amount: num(a), day };
    act().put('payments', p ? next : { ...next, start: payStart(next, today()) });
    onClose();
  };
  return <Modal title={p ? T('Edit monthly payment') : T('New monthly payment')} onClose={onClose}><Form onSubmit={save}>
    <div className="flex gap-3"><EmojiPick value={v.emoji} onChange={emoji => set({ ...v, emoji })} /><div className="flex-1"><Input label={T('Payment name')} autoFocus value={v.name} error={e.n} onChange={x => { set({ ...v, name: x.target.value }); setE({}); }} /></div></div>
    <div className="grid grid-cols-2 gap-3"><Input label={T('Amount ({0})', cur)} inputMode="decimal" value={a} error={e.a} onChange={x => { setA(x.target.value); setE({}); }} /><Input label={T('Day of the month')} inputMode="numeric" placeholder="1–31" value={d} error={e.d} onChange={x => { setD(x.target.value); setE({}); }} /></div>
    <Select label={T('Reminder')} hint={T('Shows on the home page when you open the site.')} value={String(v.remind)} onChange={x => set({ ...v, remind: Number(x.target.value) })}>{REMIND.map(([n, l]) => <option key={n} value={n}>{T(l)}</option>)}</Select>
    <Input label={T('Ends on, if it ends')} type="date" value={v.end ?? ''} onChange={x => set({ ...v, end: x.target.value || undefined })} />
    <FormFoot onCancel={onClose} extra={p && <Btn kind="ghost" onClick={() => { act().del('payments', p.id, T('Payment')); onClose(); }}>{T('Delete')}</Btn>} />
  </Form></Modal>;
}

/** The payments of month m, with a tick for each one paid. */
export function PaymentsCard({ m }: { m: string }) {
  const all = useAll('payments'), cur = useSettings().currency, [form, setForm] = useState<Payment | true | null>(null), t = today();
  const M = (n: number) => money(n, cur), rows = all.filter(p => payOn(p, m)).map(p => ({ p, due: payDue(p, m), paid: !!p.paid[m] })).sort((a, b) => a.due.localeCompare(b.due));
  const total = sum(rows.map(r => r.p)), done = sum(rows.filter(r => r.paid).map(r => r.p));
  const note = (p: Payment, due: string, paid: boolean) => paid ? T('Paid') : due < t ? dueLabel(due) : p.remind < 0 ? T('No reminder') : `${T('Reminder')}: ${T(REMIND.find(r => r[0] === p.remind)?.[1] ?? '').toLowerCase()}`;
  return <Card className="mb-5"><H2 right={<Btn small onClick={() => setForm(true)}><Plus size={16} />{T('Add payment')}</Btn>}>{T('Monthly payments')}</H2>
    {rows.length > 0 && <div className="mb-3"><p className="mb-2">{T('{0} of {1} paid', M(done), M(total))}</p><Bar h={12} color="#a9d98b" value={(done / total) * 100} label={T('Monthly payments')} /></div>}
    {rows.map(({ p, due, paid }) => <div key={p.id} className="flex items-center gap-2 border-t border-line py-1.5"><Tick on={paid} size={26} label={T('{0}, paid', p.name)} onClick={() => togglePaid(p.id, m)} /><button type="button" onClick={() => setForm(p)} className="flex flex-1 items-center gap-3 rounded-2xl px-1 py-2 text-left hover:bg-tint"><span className="text-2xl">{p.emoji}</span><span className="flex-1"><b className={cx('block break-words', paid && 'text-soft line-through')}>{p.name}</b><span className={cx('text-sm', !paid && due < t ? 'font-bold text-[var(--bad)]' : 'text-soft')}>{fmt(due)} · {note(p, due, paid)}</span></span><b className="tabular-nums">{M(p.amount)}</b><Pencil size={15} className="text-soft" /></button></div>)}
    {!rows.length && <p className="text-soft">{all.length ? T('No payments in this month.') : T('Rent, a loan, a phone bill. Add each one once and it comes back every month.')}</p>}
    {form && <PaymentForm p={form === true ? undefined : form} onClose={() => setForm(null)} />}
  </Card>;
}

/** Home page reminder. Renders nothing until a payment's reminder day arrives. */
export function PaymentsDue() {
  const all = useAll('payments'), cur = useSettings().currency, t = today();
  const due = all.filter(p => p.remind >= 0).flatMap(p => payOwed(p, t).filter(x => addDays(x.due, -p.remind) <= t)).sort((a, b) => a.due.localeCompare(b.due));
  if (!due.length) return null;
  const pay = (p: Payment, m: string) => { togglePaid(p.id, m); act().toast(T('Paid: {0}', p.name), () => { if (act().data.payments[p.id]?.paid[m]) togglePaid(p.id, m); }); };
  return <Card className="rise mb-5"><H2 right={<Btn small kind="ghost" onClick={() => go('money')}>{T('Money')}<ArrowRight size={16} /></Btn>}>{T('Payments due')}</H2>
    {due.map(({ p, m, due: d }) => <div key={p.id + m} className="flex items-center gap-3 border-t border-line py-1.5 first-of-type:border-0"><span className="text-2xl">{p.emoji}</span><div className="flex-1"><b className="break-words">{p.name}</b><p className={cx('text-sm', d <= t ? 'font-bold text-[var(--bad)]' : 'text-soft')}>{fmt(d)} · {dueLabel(d)}</p></div><b className="tabular-nums">{money(p.amount, cur)}</b><Tick on={false} label={T('{0}, paid', p.name)} onClick={() => pay(p, m)} /></div>)}
  </Card>;
}
