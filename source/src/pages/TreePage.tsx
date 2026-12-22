import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { act, useAll, useSettings, useStore } from '../lib/store';
import { leafDate, locate, TREES } from '../lib/trees';
import { chain, dayRate } from '../lib/stats';
import { fmt, today } from '../lib/dates';
import { emptyFocus, toggleLeaf } from '../lib/actions';
import { AutoArea, Bar, Btn, Card, cx, H2, IconBtn, Input, PageHead, Select, Stat } from '../components/ui';
import { TreeWheel } from '../components/TreeWheel';
import type { Focus } from '../types';

export default function TreePage({ month }: { month?: number }) {
  const data = useStore(s => s.data), set = useSettings(), t = today(), loc = locate(set.yearStart, t);
  const cur = loc.phase === 'tree' ? loc.tree.n : loc.phase === 'before' ? 1 : 13;
  const [n, setN] = useState(month ?? cur), [view, setView] = useState('focus'), habits = useAll('habits');
  useEffect(() => { if (month) setN(month); }, [month]);
  const tree = TREES[n - 1], f = data.focuses[tree.id], ch = useMemo(() => chain(data), [data]);
  const leaves = Object.values(data.focuses).reduce((a, x) => a + Object.keys(x.log).length, 0);
  const value = (d: string) => { if (view === 'focus') return TREES.some(x => data.focuses[x.id]?.log[d]) ? 1 : 0; if (view === 'all') return (dayRate(habits, d).rate ?? 0) / 100; return data.habits[view]?.log[d] ? 1 : 0; };
  const [planning, setPlanning] = useState(false);
  return <><PageHead s="tree" title="Life tree" sub="Thirteen months, 28 leaves each. Every small step turns one leaf, and the leaves make a chain you will not want to break." />
    <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_1fr]">
      <div><Card className="!p-3 sm:!p-5"><div className="mx-auto max-w-[680px]"><TreeWheel start={set.yearStart} selected={n} onSelect={setN} value={value} center={loc.phase === 'before' ? [`${loc.days}`, 'days to go'] : [`${leaves}`, leaves === 1 ? 'leaf marked' : 'leaves marked']} /></div>
        <div className="mx-auto mt-3 max-w-sm"><Select label="Colour the leaves by" value={view} onChange={e => setView(e.target.value)}><option value="focus">Monthly focus</option><option value="all">All habits together</option>{habits.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></div></Card>
        <div className="mt-4 grid grid-cols-3 gap-3"><Stat label="Chain now" value={ch.current} note="days" color="#f5cf74" /><Stat label="Longest" value={ch.best} note="days" color="#a9d98b" /><Stat label="Leaves" value={leaves} note="of 364" color={tree.leaf} /></div>
        <Card className="mt-4"><H2>How the chain works</H2><ol className="grid gap-3 sm:grid-cols-2">{[['Pick a focus', 'One for each tree month, or one goal seen from 13 sides.'], ['Cut it in half', '20 pages feels big? Begin with 10.'], ['Grow by week', 'Four weeks, four levels, each a little higher.'], ['Mark the leaf', 'Do the step, then mark the day.'], ['If you miss, return', 'Trees lose leaves too. Continue the next day.'], ['Celebrate day 28', 'Give yourself a small treat and prepare the next month.']].map(([a, b]) => <li key={a}><b>{a}</b><p className="text-soft">{b}</p></li>)}</ol></Card>
      </div>
      <Card className="overflow-hidden !p-0"><div className="p-5" style={{ background: `light-dark(color-mix(in oklab,${tree.leaf} 45%,#fff),color-mix(in oklab,${tree.leaf} 26%,var(--card)))` }}><div className="flex items-start justify-between"><div><h2 className="text-[32px]">{tree.name}</h2><p className="font-bold">{tree.trait} · {fmt(leafDate(set.yearStart, n, 1))} to {fmt(leafDate(set.yearStart, n, 28))}</p></div><div className="flex"><IconBtn label="Previous month" disabled={n === 1} onClick={() => setN(n - 1)}><ChevronLeft /></IconBtn><IconBtn label="Next month" disabled={n === 13} onClick={() => setN(n + 1)}><ChevronRight /></IconBtn></div></div><p className="mt-2 max-w-prose">{tree.lesson}</p></div>
        <div className="p-5">{f?.title && !planning ? <MonthView key={tree.id} f={f} n={n} start={set.yearStart} onEdit={() => setPlanning(true)} /> : <Plan key={tree.id} f={f ?? emptyFocus(tree.id)} onDone={() => setPlanning(false)} isNew={!f?.title} />}</div></Card>
    </div></>;
}

function Plan({ f, onDone, isNew }: { f: Focus; onDone: () => void; isNew: boolean }) {
  const [v, setV] = useState(f), [err, setErr] = useState(''), goals = useAll('goals');
  const [full, setFull] = useState(''), [unit, setUnit] = useState('');
  const split = () => { const x = Number(full.replace(',', '.')); if (!(x > 0)) return setErr('split'); const r = (k: number) => (x >= 8 ? Math.round(k) : Math.round(k * 2) / 2); const u = unit.trim(); setErr(''); setV({ ...v, levels: v.levels.map((l, i) => ({ ...l, target: `${r(x / 2 + (x / 2) * (i / 3))} ${u}`.trim() + ' a day' })) }); };
  return <form noValidate className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (!v.title.trim()) return setErr('title'); act().put('focuses', { ...v, title: v.title.trim(), log: act().data.focuses[f.id]?.log ?? v.log }); onDone(); act().toast('Month planned.'); }}>
    <Input label="Focus for this month" placeholder="For example: read every day" value={v.title} error={err === 'title' ? 'Write what this month is for.' : ''} onChange={e => { setErr(''); setV({ ...v, title: e.target.value }); }} />
    <Input label="Why it matters to me" value={v.why} onChange={e => setV({ ...v, why: e.target.value })} />
    {goals.length > 0 && <Select label="Part of a goal" value={v.goalId ?? ''} onChange={e => setV({ ...v, goalId: e.target.value || undefined })}><option value="">Not linked</option>{goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</Select>}
    <div className="rounded-3xl bg-tint p-4"><b>Halve it for me</b><p className="mb-2 text-sm text-soft">Enter the full daily amount. Week 1 gets half, week 4 gets all of it.</p><div className="flex flex-wrap items-end gap-2"><input aria-label="Full daily amount" inputMode="decimal" className="field !w-24" placeholder="20" value={full} onChange={e => setFull(e.target.value)} /><input aria-label="Unit" className="field !w-36 flex-1" placeholder="pages" value={unit} onChange={e => setUnit(e.target.value)} /><Btn kind="main" onClick={split}>Fill the levels</Btn></div>{err === 'split' && <p className="mt-1 text-sm font-bold text-[var(--bad)]">Enter an amount above zero.</p>}</div>
    {v.levels.map((l, i) => { const up = (p: Partial<typeof l>) => setV({ ...v, levels: v.levels.map((x, j) => (j === i ? { ...x, ...p } : x)) }); return <fieldset key={i} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2"><legend className="sr-only">Week {i + 1}</legend><Input label={`Week ${i + 1} target`} value={l.target} onChange={e => up({ target: e.target.value })} /><Input label="How and when" placeholder={i ? '' : 'Right after breakfast'} value={l.how} onChange={e => up({ how: e.target.value })} /></fieldset>; })}
    <Input label="Treat for day 28" value={v.treat} onChange={e => setV({ ...v, treat: e.target.value })} />
    <div className="flex justify-end gap-2">{!isNew && <Btn kind="ghost" onClick={onDone}>Cancel</Btn>}<Btn kind="main" type="submit">Save month</Btn></div></form>;
}

function MonthView({ f, n, start, onEdit }: { f: Focus; n: number; start: string; onEdit: () => void }) {
  const t = today(), tree = TREES[n - 1], done = Object.keys(f.log).length, goal = useStore(s => (f.goalId ? s.data.goals[f.goalId] : undefined));
  return <><div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="text-2xl">{f.title}</h3>{f.why && <p className="text-soft">{f.why}</p>}{goal && <p className="text-sm font-bold">{goal.emoji} {goal.title}</p>}</div><Btn small onClick={onEdit}>Edit plan</Btn></div>
    <Bar value={(done / 28) * 100} color={tree.bloom} label={`${done} of 28 leaves`} /><p className="mb-4 mt-1 text-sm text-soft">{done} of 28 leaves</p>
    {f.levels.map((l, w) => <div key={w} className="mb-4"><p className="mb-1.5"><b>Week {w + 1}</b>{l.target && <> · {l.target}</>}{l.how && <span className="block text-sm text-soft">{l.how}</span>}</p>
      <div className="grid grid-cols-7 gap-1.5">{Array.from({ length: 7 }, (_, k) => { const day = w * 7 + k + 1, d = leafDate(start, n, day), on = !!f.log[d], fut = d > t; return <button key={day} type="button" disabled={fut} aria-pressed={on} aria-label={`Day ${day}, ${fmt(d)}`} onClick={() => toggleLeaf(f.id, d)} className={cx('relative grid aspect-square place-items-center rounded-[50%_12%_50%_12%] border-2 text-sm font-bold transition', !fut && 'hover:scale-105', d === t && 'ring-3 ring-[var(--accent)] ring-offset-2 ring-offset-card')} style={{ background: on ? tree.leaf : 'transparent', color: on ? '#2d2342' : undefined, borderColor: tree.leaf, borderStyle: !on && d < t ? 'dashed' : 'solid' }}>{on ? <X className="pop" strokeWidth={3.5} size={24} /> : day}</button>; })}</div></div>)}
    {f.treat && <p className="mb-4 rounded-2xl bg-tint px-4 py-3">Day 28 treat: <b>{f.treat}</b></p>}
    <AutoArea label="What this tree taught me" value={f.reflection} onSave={v => act().patch('focuses', f.id, { reflection: v })} /></>;
}
