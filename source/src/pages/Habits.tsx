import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Frequency, Habit } from '../types';
import { act, fresh, useAll, useSettings } from '../lib/store';
import { dayRate, habitRate, isDue, isWeekly, missed, pct, stepFor, streaks, weekCount } from '../lib/stats';
import { addDays, addMonths, DAYS, dow, fmt, monthDays, monthName, today, weekStart, ym } from '../lib/dates';
import { toggleHabit } from '../lib/actions';
import { Bar, Btn, Card, ColorPick, cx, DayPick, EmojiPick, Empty, Form, FormFoot, H2, IconBtn, Input, Modal, PageHead, Select, Stat, SWATCHES, Tabs, Tick } from '../components/ui';
import { Bars, Heatmap, Lines } from '../components/viz';

const freqText = (f: Frequency) => (f.type === 'daily' ? 'Every day' : f.type === 'weekly' ? `${f.times}× a week` : [1, 2, 3, 4, 5, 6, 0].filter(d => f.days.includes(d)).map(d => DAYS[d]).join(', '));
const num = (s: string) => Number(s.replace(',', '.'));

export function HabitForm({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const goals = useAll('goals'), n = Object.keys(act().data.habits).length;
  const [h, set] = useState<Habit>(habit ?? fresh({ name: '', emoji: '🌱', color: SWATCHES[(n * 3) % 10], description: '', freq: { type: 'daily' } as Frequency, unit: '', grow: true, cue: '', startDate: today(), archived: false, log: {} }));
  const [target, setT] = useState(habit?.target ? String(habit.target) : ''), [startAt, setS] = useState(habit?.startAt ? String(habit.startAt) : ''), [days, setDays] = useState(habit?.freq.type === 'weekdays' ? habit.freq.days : [1, 3, 5]), [times, setTimes] = useState(habit?.freq.type === 'weekly' ? habit.freq.times : 3), [e, setE] = useState<Record<string, string>>({});
  const up = (p: Partial<Habit>) => { set({ ...h, ...p }); setE({}); }, full = num(target), half = full > 0 ? (full >= 8 ? Math.round(full / 2) : full / 2) : 0;
  return <Modal title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}><Form onSubmit={() => {
    const er: Record<string, string> = {};
    if (!h.name.trim()) er.name = 'Name your habit.';
    if (h.freq.type === 'weekdays' && !days.length) er.days = 'Choose at least one day.';
    if (target.trim() && !(full > 0)) er.target = 'Enter a number above zero.';
    if (startAt.trim() && !(num(startAt) > 0 && num(startAt) <= full)) er.startAt = 'Between zero and the full amount.';
    if (!h.startDate) er.start = 'Choose a start date.';
    if (Object.keys(er).length) return setE(er);
    const freq: Frequency = h.freq.type === 'weekdays' ? { type: 'weekdays', days } : h.freq.type === 'weekly' ? { type: 'weekly', times } : { type: 'daily' };
    act().put('habits', { ...h, name: h.name.trim(), freq, target: target.trim() ? full : undefined, startAt: startAt.trim() ? num(startAt) : target.trim() ? half : undefined, log: habit ? act().data.habits[habit.id]?.log ?? h.log : {} }); if (!habit) act().toast('Habit planted.'); onClose();
  }}>
    <div className="flex items-start gap-3"><EmojiPick value={h.emoji} onChange={emoji => up({ emoji })} /><div className="flex-1"><Input label="Habit" autoFocus maxLength={80} value={h.name} error={e.name} onChange={x => up({ name: x.target.value })} /></div></div>
    <Select label="How often" value={h.freq.type} onChange={x => up({ freq: x.target.value === 'daily' ? { type: 'daily' } : x.target.value === 'weekly' ? { type: 'weekly', times } : { type: 'weekdays', days } })}><option value="daily">Every day</option><option value="weekdays">On certain weekdays</option><option value="weekly">A number of times a week</option></Select>
    {h.freq.type === 'weekdays' && <DayPick value={days} onChange={d => { setDays(d); setE({}); }} error={e.days} />}
    {h.freq.type === 'weekly' && <Select label="Times a week" value={times} onChange={x => setTimes(Number(x.target.value))}>{[1, 2, 3, 4, 5, 6].map(i => <option key={i}>{i}</option>)}</Select>}
    <div className="rounded-3xl bg-tint p-4"><b>Cut it in half</b><p className="mb-3 text-sm text-soft">Optional. Write the amount you dream of, and begin with half of it.</p><div className="grid grid-cols-3 gap-3"><Input label="Full amount" inputMode="decimal" placeholder="20" value={target} error={e.target} onChange={x => { setT(x.target.value); setE({}); }} /><Input label="Start with" inputMode="decimal" placeholder={half ? String(half) : '10'} value={startAt} error={e.startAt} onChange={x => { setS(x.target.value); setE({}); }} /><Input label="Unit" placeholder="pages" value={h.unit} onChange={x => up({ unit: x.target.value })} /></div>
      <label className="mt-3 flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={h.grow} onChange={x => up({ grow: x.target.checked })} />Grow a little each week, to the full amount in week 4</label></div>
    <Input label="When and where" hint="Tie it to something you already do." placeholder="After breakfast, at the kitchen table" value={h.cue} onChange={x => up({ cue: x.target.value })} />
    <Input label="Description" value={h.description} onChange={x => up({ description: x.target.value })} />
    <div className="grid gap-4 sm:grid-cols-2"><Input label="Starts on" type="date" value={h.startDate} error={e.start} onChange={x => up({ startDate: x.target.value })} />{goals.length > 0 && <Select label="Part of a goal" value={h.goalId ?? ''} onChange={x => up({ goalId: x.target.value || undefined })}><option value="">Not linked</option>{goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</Select>}</div>
    <ColorPick value={h.color} onChange={color => up({ color })} /><FormFoot onCancel={onClose} save={habit ? 'Save' : 'Add habit'} /></Form></Modal>;
}

export default function Habits() {
  const all = useAll('habits'), t = today(), [form, setForm] = useState<Habit | true | null>(null), [tab, setTab] = useState<'week' | 'stats' | 'archive'>('week'), [off, setOff] = useState(0), [open, setOpen] = useState<string | null>(null);
  const live = all.filter(h => !h.archived), ws = addDays(weekStart(t), off * 7), week = Array.from({ length: 7 }, (_, i) => addDays(ws, i)), opened = all.find(h => h.id === open);
  const rate = (a: string, b: string) => { const r = live.map(h => habitRate(h, a, b)), due = r.reduce((x, y) => x + y.due, 0); return due ? pct((r.reduce((x, y) => x + y.done, 0) / due) * 100) : '–'; };
  const day = dayRate(live, t), risky = live.filter(h => !isWeekly(h) && isDue(h, addDays(t, -1)) && !h.log[addDays(t, -1)] && !h.log[t] && isDue(h, t));
  return <><PageHead s="habits" title="Habits" sub="Do the small version. Mark the day. Keep the chain."><Btn kind="main" onClick={() => setForm(true)}><Plus size={18} />Add habit</Btn></PageHead>
    {!all.length ? <Empty title="Start with one tiny habit" text="Choose something you could do even on your worst day. You will grow it later." color="#83cfa0" action={<Btn kind="main" onClick={() => setForm(true)}><Plus size={18} />Add my first habit</Btn>} /> : <>
      <div className="mb-5 grid grid-cols-3 gap-3"><Stat label="Today" value={day.rate === null ? '–' : pct(day.rate)} color="#a9d98b" note={`${day.done} of ${day.due}`} /><Stat label="This week" value={rate(weekStart(t), t)} color="#8fb8f0" /><Stat label="This month" value={rate(ym(t) + '-01', t)} color="#c39be6" /></div>
      {risky.length > 0 && <p className="mb-5 rounded-3xl px-5 py-4" style={{ background: 'light-dark(#fff0c7,#4e4013)' }}><b>Missed yesterday, back today:</b> {risky.map(h => h.name).join(', ')}. One miss is weather. Even half counts.</p>}
      <div className="mb-4"><Tabs label="View" value={tab} onChange={setTab} items={[['week', 'Week'], ['stats', 'Statistics'], ['archive', `Archive (${all.length - live.length})`]]} /></div>
      {tab === 'week' && <Card className="!p-3 sm:!p-5"><div className="mb-3 flex items-center justify-between"><IconBtn label="Previous week" onClick={() => setOff(off - 1)}><ChevronLeft /></IconBtn><b>{off === 0 ? 'This week' : `${fmt(week[0])} to ${fmt(week[6])}`}</b><IconBtn label="Next week" disabled={off >= 0} onClick={() => setOff(off + 1)}><ChevronRight /></IconBtn></div>
        {live.map(h => { const s = streaks(h), step = stepFor(h, t); return <div key={h.id} className="grid items-center gap-x-4 gap-y-1 border-t border-line py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,384px)]"><button type="button" onClick={() => setOpen(h.id)} className="flex items-center gap-3 rounded-2xl text-left"><span className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: `color-mix(in oklab, ${h.color} 45%, var(--card))` }}>{h.emoji}</span><span className="flex-1"><b className="block break-words text-[17px]">{h.name}</b><span className="block text-sm text-soft">{[step !== undefined && `${step} ${h.unit}${h.grow && step !== h.target ? ` of ${h.target}` : ''}`.trim(), freqText(h.freq), isWeekly(h) && `${weekCount(h, t)} done this week`].filter(Boolean).join(' · ')}</span></span><span className="flex items-center gap-1 font-bold" title={`Streak: ${s.current} ${s.unit}`}><Flame size={18} className={s.current ? 'text-[#e8833a]' : 'text-soft'} />{s.current}</span></button>
          <div className="grid grid-cols-7">{week.map(d => { const due = isDue(h, d) || (isWeekly(h) && d >= h.startDate), fut = d > t; return <div key={d} className={cx('grid justify-items-center rounded-2xl pt-1', d === t && 'bg-tint')}><span className="text-[13px] text-soft">{DAYS[dow(d)]}</span><Tick on={!!h.log[d]} color={h.color} disabled={fut || (!due && !h.log[d])} label={`${h.name}, ${fmt(d)}`} onClick={() => toggleHabit(h, d)} /></div>; })}</div></div>; })}
        {!live.length && <p className="p-3 text-soft">All your habits are archived.</p>}</Card>}
      {tab === 'stats' && <Overview hs={all} />}
      {tab === 'archive' && <Card>{all.filter(h => h.archived).map(h => <div key={h.id} className="flex items-center gap-3 border-t border-line py-2 first:border-0"><span className="text-2xl">{h.emoji}</span><b className="flex-1">{h.name}</b><IconBtn label="Restore habit" onClick={() => act().patch('habits', h.id, { archived: false })}><ArchiveRestore size={19} /></IconBtn><IconBtn label="Delete habit" onClick={() => act().del('habits', h.id, 'Habit')}><Trash2 size={18} /></IconBtn></div>)}{all.length === live.length && <p className="text-soft">Habits you archive keep their history and wait here.</p>}</Card>}</>}
    {opened && <Detail h={opened} onClose={() => setOpen(null)} onEdit={() => { setForm(opened); setOpen(null); }} />}
    {form && <HabitForm habit={form === true ? undefined : form} onClose={() => setForm(null)} />}</>;
}

function heatSpan(first: string, start: string): [string, string] { const t = today(), y = start.slice(0, 4), to = t > `${y}-12-31` ? t : `${y}-12-31`; return [first < `${y}-01-01` ? first : `${y}-01-01`, to]; }
function Overview({ hs }: { hs: Habit[] }) {
  const set = useSettings(), t = today(), live = hs.filter(h => !h.archived), first = hs.reduce((a, h) => [h.startDate, ...Object.keys(h.log)].reduce((x, y) => (y < x ? y : x), a), t), [from, to] = heatSpan(first, set.yearStart);
  const weeks = useMemo(() => Array.from({ length: 12 }, (_, i) => { const w = addDays(weekStart(t), (i - 11) * 7), r = live.map(h => habitRate(h, w, addDays(w, 6))), due = r.reduce((a, b) => a + b.due, 0); return { w: fmt(w), rate: due ? Math.round((r.reduce((a, b) => a + b.done, 0) / due) * 100) : null }; }), [hs, t]);
  const byDay = [1, 2, 3, 4, 5, 6, 0].map(d => { let due = 0, done = 0; for (let i = 0, x = t; i < 90; i++, x = addDays(x, -1)) if (dow(x) === d) { const r = dayRate(live, x); if (x === t && !r.done) continue; due += r.due; done += r.done; } return { d: DAYS[d], rate: due ? Math.round((done / due) * 100) : 0 }; });
  return <div className="grid gap-5"><Card><H2>Every day at a glance</H2><Heatmap from={from} to={to} value={d => { const r = dayRate(hs, d); return r.rate === null ? null : r.rate / 100; }} label={d => { const r = dayRate(hs, d); return d > t ? 'still ahead' : r.due ? `${r.done} of ${r.due} habits` : 'nothing due'; }} /></Card>
    <div className="grid gap-5 lg:grid-cols-2"><Card><H2>Last 12 weeks</H2><Lines rows={weeks} x="w" max={100} f={n => n + '%'} s={[{ key: 'rate', name: 'Completed', color: 'var(--s1)' }]} /></Card><Card><H2>Which days go best</H2><Bars rows={byDay} x="d" f={n => n + '%'} s={[{ key: 'rate', name: 'Completed', color: 'var(--s3)' }]} /></Card></div>
    <Card><H2>Habit by habit, last 28 days</H2><div className="grid gap-4">{live.map(h => { const r = habitRate(h, addDays(t, -27), t); return <div key={h.id}><div className="mb-1 flex justify-between"><b>{h.emoji} {h.name}</b><span>{r.due ? pct(r.rate) : '–'}</span></div><Bar value={r.rate} color={h.color} /></div>; })}</div></Card></div>;
}

function Detail({ h, onClose, onEdit }: { h: Habit; onClose: () => void; onEdit: () => void }) {
  const t = today(), [m, setM] = useState(ym(t)), set = useSettings(), s = streaks(h), days = monthDays(m), pad = (dow(days[0]) + 6) % 7, r = habitRate(h, days[0], days[days.length - 1]);
  const first = [h.startDate, ...Object.keys(h.log)].sort()[0], [from, to] = heatSpan(first, set.yearStart);
  const hist = Array.from({ length: 6 }, (_, i) => { const k = addMonths(ym(t), i - 5), d = monthDays(k), x = habitRate(h, d[0], d[d.length - 1]); return { m: monthName(k, true), rate: x.due ? Math.round(x.rate) : null }; });
  return <Modal wide title={`${h.emoji} ${h.name}`} onClose={onClose}>{(h.description || h.cue) && <p className="-mt-2 mb-4 text-soft">{[h.description, h.cue].filter(Boolean).join(' · ')}</p>}
    <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Streak" value={s.current} note={s.unit} color="#f5cf74" /><Stat label="Best" value={s.best} note={s.unit} color="#a9d98b" /><Stat label="Done" value={Object.keys(h.log).length} note="in total" color="#8fb8f0" /><Stat label="Missed" value={missed(h)} note="since the start" color="#f29ab8" /></div>
    <div className="grid gap-6 md:grid-cols-2"><div><div className="mb-2 flex items-center justify-between"><IconBtn label="Previous month" onClick={() => setM(addMonths(m, -1))}><ChevronLeft /></IconBtn><b>{monthName(m)} · {r.due ? pct(r.rate) : '–'}</b><IconBtn label="Next month" disabled={m >= ym(t)} onClick={() => setM(addMonths(m, 1))}><ChevronRight /></IconBtn></div>
      <div className="grid grid-cols-7 gap-1 text-center">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-[13px] text-soft">{d}</span>)}{Array.from({ length: pad }, (_, i) => <span key={'p' + i} />)}{days.map(d => { const on = !!h.log[d], miss = !on && d < t && isDue(h, d); return <button key={d} type="button" disabled={d > t} aria-pressed={on} aria-label={`${fmt(d)}${on ? ', done' : miss ? ', missed' : ''}`} onClick={() => toggleHabit(h, d)} className={cx('aspect-square rounded-xl border-2 text-sm font-bold', d === t && 'ring-2 ring-accent')} style={{ background: on ? h.color : 'transparent', color: on ? '#2d2342' : undefined, borderColor: on || miss ? h.color : 'transparent', borderStyle: miss ? 'dashed' : 'solid' }}>{Number(d.slice(8))}</button>; })}</div><p className="mt-2 text-sm text-soft">Dashed days were missed. Click a past day to correct it.</p></div>
      <div><b>Last six months</b><Bars h={220} rows={hist} x="m" f={n => n + '%'} s={[{ key: 'rate', name: 'Completed', color: 'var(--s1)' }]} /></div></div>
    <div className="mt-5"><Heatmap from={from} to={to} color={h.color} value={d => (h.log[d] ? 1 : null)} label={d => (h.log[d] ? 'done' : d > t ? 'still ahead' : isDue(h, d) && d < t ? 'missed' : 'not marked')} /></div>
    <div className="mt-6 flex flex-wrap justify-end gap-2"><Btn kind="ghost" onClick={() => { act().del('habits', h.id, 'Habit'); onClose(); }}><Trash2 size={17} />Delete</Btn><Btn onClick={() => { act().patch('habits', h.id, { archived: !h.archived }); act().toast(h.archived ? 'Habit restored.' : 'Habit archived. Its history is kept.'); onClose(); }}><Archive size={17} />{h.archived ? 'Restore' : 'Archive'}</Btn><Btn kind="main" onClick={onEdit}><Pencil size={17} />Edit</Btn></div></Modal>;
}
