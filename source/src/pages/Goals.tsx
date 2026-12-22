import { useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, ChevronDown, ChevronUp, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import type { Goal, GoalStatus, Milestone, Priority, ProgressMode } from '../types';
import { act, fresh, uid, useAll, useStore } from '../lib/store';
import { goalProgress, pct, streaks } from '../lib/stats';
import { dueLabel, fmt, today } from '../lib/dates';
import { setStatus, updateGoal } from '../lib/actions';
import { Area, AutoArea, Bar, Btn, Card, CategoryManager, CategoryPick, cx, EmojiPick, Empty, Form, FormFoot, H2, IconBtn, InlineText, Input, Modal, PageHead, Pill, PRIO, PrioPill, PrioSelect, Ring, Select, Tabs, Tick } from '../components/ui';
import { Lines } from '../components/viz';
import { go } from '../App';

export const STATUS: Record<GoalStatus, string> = { 'not-started': 'Not started', 'in-progress': 'In progress', completed: 'Completed' };
const num = (s: string) => Number(s.replace(',', '.'));

export function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [g, set] = useState<Goal>(goal ?? fresh({ title: '', emoji: '🎯', description: '', notes: '', priority: 'medium' as Priority, status: 'not-started' as GoalStatus, mode: 'milestones' as ProgressMode, target: 0, unit: '', current: 0, milestones: [], log: {} }));
  const [target, setTarget] = useState(goal?.target ? String(goal.target) : ''), [current, setCurrent] = useState(goal ? String(goal.current) : '0'), [e, setE] = useState<Record<string, string>>({});
  const up = (p: Partial<Goal>) => set({ ...g, ...p });
  return <Modal title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}><Form onSubmit={() => {
    const er: Record<string, string> = {};
    if (!g.title.trim()) er.title = 'Name your goal.';
    if (g.mode === 'number' && !(num(target) > 0)) er.target = 'Enter a number above zero.';
    if (g.mode === 'number' && !(num(current) >= 0)) er.current = 'Enter zero or more.';
    if (Object.keys(er).length) return setE(er);
    const n: Goal = { ...g, title: g.title.trim(), target: g.mode === 'number' ? num(target) : 0, current: g.mode === 'number' ? num(current) : g.mode === goal?.mode ? g.current : 0 };
    if (goal && n.status !== goal.status) updateGoal(goal, n);
    else if (goal) { const { status: _s, ...rest } = n; void _s; updateGoal(goal, rest); }
    else { if (n.status === 'completed') n.completedAt = today(); act().put('goals', n); act().toast('Goal planted.'); go(`goal-${n.id}`); }
    onClose();
  }}>
    <div className="flex items-start gap-3"><EmojiPick value={g.emoji} onChange={emoji => up({ emoji })} /><div className="flex-1"><Input label="Goal" autoFocus value={g.title} error={e.title} maxLength={120} placeholder="What do you want to reach?" onChange={x => { up({ title: x.target.value }); setE({}); }} /></div></div>
    <Area label="Description" value={g.description} onChange={x => up({ description: x.target.value })} />
    <CategoryPick kind="goal" value={g.categoryId} onChange={categoryId => up({ categoryId })} />
    <div className="grid gap-4 sm:grid-cols-3"><PrioSelect value={g.priority} onChange={priority => up({ priority })} /><Select label="Status" value={g.status} onChange={x => up({ status: x.target.value as GoalStatus })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select><Input label="Deadline" type="date" value={g.deadline ?? ''} onChange={x => up({ deadline: x.target.value || undefined })} /></div>
    <Select label="Measure progress by" value={g.mode} onChange={x => up({ mode: x.target.value as ProgressMode })}><option value="milestones">Milestones and subtasks</option><option value="number">A number, such as 24 books</option><option value="percent">A percentage I set myself</option></Select>
    {g.mode === 'number' && <div className="grid grid-cols-3 gap-3"><Input label="Target" inputMode="decimal" value={target} error={e.target} onChange={x => setTarget(x.target.value)} /><Input label="Now at" inputMode="decimal" value={current} error={e.current} onChange={x => setCurrent(x.target.value)} /><Input label="Unit" placeholder="books" value={g.unit} onChange={x => up({ unit: x.target.value })} /></div>}
    <FormFoot onCancel={onClose} save={goal ? 'Save' : 'Add goal'} /></Form></Modal>;
}

type Group = 'category' | 'priority' | 'status';
export default function Goals() {
  const goals = useAll('goals'), cats = useStore(s => s.data.categories), [form, setForm] = useState(false), [mgr, setMgr] = useState(false), [by, setBy] = useState<Group>('status'), [q, setQ] = useState(''), [only, setOnly] = useState('');
  const shown = goals.filter(g => g.title.toLowerCase().includes(q.trim().toLowerCase()) && (!only || (only === 'none' ? !cats[g.categoryId ?? ''] : g.categoryId === only)));
  const groups = useMemo(() => {
    const defs: [string, string, (g: Goal) => boolean][] = by === 'status' ? (['in-progress', 'not-started', 'completed'] as GoalStatus[]).map(s => [s, STATUS[s], g => g.status === s]) : by === 'priority' ? (['high', 'medium', 'low'] as Priority[]).map(p => [p, `${PRIO[p][0]} priority`, g => g.priority === p]) : [...Object.values(cats).filter(c => c.kind === 'goal').map(c => [c.id, `${c.emoji} ${c.name}`, (g: Goal) => g.categoryId === c.id] as [string, string, (g: Goal) => boolean]), ['none', 'No category', g => !cats[g.categoryId ?? '']]];
    return defs.map(([k, n, f]) => ({ k, n, list: shown.filter(f) })).filter(x => x.list.length);
  }, [by, shown, cats]);
  return <><PageHead s="goals" title="Goals" sub="Big things, broken into steps small enough to begin."><Btn onClick={() => setMgr(true)}><Tags size={18} />Categories</Btn><Btn kind="main" onClick={() => setForm(true)}><Plus size={18} />Add goal</Btn></PageHead>
    {!goals.length ? <Empty title="What will you grow this year?" text="Write one goal in your own words. You can split it into milestones and subtasks right after." color="#f29ab8" action={<Btn kind="main" onClick={() => setForm(true)}><Plus size={18} />Add my first goal</Btn>} /> : <>
      <div className="mb-5 flex flex-wrap items-center gap-3"><Tabs label="Group goals by" value={by} onChange={setBy} items={[['status', 'Status'], ['priority', 'Priority'], ['category', 'Category']]} /><input className="field !w-auto flex-1 basis-40" type="search" aria-label="Search goals" placeholder="Search goals" value={q} onChange={e => setQ(e.target.value)} /><select className="field !w-auto" aria-label="Filter by category" value={only} onChange={e => setOnly(e.target.value)}><option value="">All categories</option>{Object.values(cats).filter(c => c.kind === 'goal').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="none">No category</option></select></div>
      {groups.map(gr => <div key={gr.k} className="mb-7"><h2 className="mb-3 text-[22px]">{gr.n} <span className="font-sans text-base font-bold text-soft">{gr.list.length}</span></h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{gr.list.map(g => <GoalCard key={g.id} g={g} />)}</div></div>)}
      {!shown.length && <p className="text-soft">No goals match. Clear the search or choose another category.</p>}</>}
    {form && <GoalForm onClose={() => setForm(false)} />}{mgr && <CategoryManager kinds={['goal']} onClose={() => setMgr(false)} />}</>;
}
function GoalCard({ g }: { g: Goal }) {
  const c = useStore(s => (g.categoryId ? s.data.categories[g.categoryId] : undefined)), p = goalProgress(g);
  return <button type="button" onClick={() => go(`goal-${g.id}`)} className="card rise flex flex-col gap-3 p-5 text-left transition hover:-translate-y-0.5"><div className="flex items-start gap-3"><span className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: `color-mix(in oklab, ${c?.color ?? '#f29ab8'} 45%, var(--card))` }}>{g.emoji}</span><div className="flex-1"><h3 className={cx('break-words text-xl', g.status === 'completed' && 'text-soft')}>{g.title}</h3>{g.deadline && g.status !== 'completed' && <p className={cx('text-sm', g.deadline < today() ? 'font-bold text-[var(--bad)]' : 'text-soft')}>{dueLabel(g.deadline)}</p>}{g.completedAt && <p className="text-sm text-soft">Completed {fmt(g.completedAt)}</p>}</div></div>
    <div className="mt-auto"><div className="mb-1 flex justify-between text-sm"><span className="text-soft">{g.mode === 'number' ? `${g.current} of ${g.target} ${g.unit}` : g.mode === 'milestones' ? `${g.milestones.filter(m => m.done).length} of ${g.milestones.length} milestones` : 'Progress'}</span><b>{pct(p)}</b></div><Bar value={p} color={c?.color} /></div><div className="flex flex-wrap gap-1.5">{c && <Pill color={c.color}>{c.emoji} {c.name}</Pill>}<PrioPill p={g.priority} /></div></button>;
}

export function GoalDetail({ id }: { id: string }) {
  const g = useStore(s => s.data.goals[id]), c = useStore(s => (g?.categoryId ? s.data.categories[g.categoryId] : undefined)), habits = useAll('habits').filter(h => h.goalId === id), foc = useAll('focuses').filter(f => f.goalId === id && f.title);
  const [edit, setEdit] = useState(false), [ms, setMs] = useState(''), [val, setVal] = useState(''), [err, setErr] = useState('');
  if (!g) return <Empty title="This goal is gone" text="It may have been deleted." action={<Btn kind="main" onClick={() => go('goals')}>Back to goals</Btn>} />;
  const p = goalProgress(g), setM = (m: Milestone[]) => updateGoal(g, { milestones: m }), upM = (mid: string, x: Partial<Milestone>) => setM(g.milestones.map(m => (m.id === mid ? { ...m, ...x } : m)));
  const hist = Object.entries(g.log).sort().map(([d, v]) => ({ d: fmt(d), v }));
  const record = (v: number) => updateGoal(g, { current: v, log: { ...g.log, [today()]: v } });
  return <><PageHead s="goals" title={`${g.emoji} ${g.title}`} sub={g.description || 'One step at a time.'}><Btn kind="soft" onClick={() => go('goals')}><ArrowLeft size={18} />All goals</Btn><Btn onClick={() => setEdit(true)}><Pencil size={16} />Edit</Btn><Btn onClick={() => { act().del('goals', g.id, 'Goal'); go('goals'); }}><Trash2 size={16} />Delete</Btn></PageHead>
    <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]"><div className="grid gap-5">
      <Card><div className="flex flex-wrap items-center gap-5"><Ring value={p} size={118} color={c?.color ?? 'var(--accent)'}><span className="text-2xl">{pct(p)}</span></Ring><div className="flex-1 basis-56">
        {g.mode === 'number' && <><p className="font-display text-2xl font-semibold">{g.current} <span className="text-soft">of {g.target} {g.unit}</span></p><form className="mt-3 flex flex-wrap items-start gap-2" onSubmit={e => { e.preventDefault(); const v = num(val); if (!val.trim() || !(v >= 0)) return setErr('Enter zero or more.'); setErr(''); setVal(''); record(v); }}><Btn onClick={() => record(Math.max(0, +(g.current - 1).toFixed(2)))} aria-label="One less">−1</Btn><Btn onClick={() => record(+(g.current + 1).toFixed(2))} aria-label="One more">+1</Btn><div><input className="field !w-32" inputMode="decimal" aria-label="New total" placeholder="New total" value={val} onChange={e => setVal(e.target.value)} />{err && <p className="mt-1 text-sm font-bold text-[var(--bad)]">{err}</p>}</div><Btn kind="main" type="submit">Update</Btn></form></>}
        {g.mode === 'percent' && <label className="block"><span className="font-bold">Set progress</span><input type="range" className="mt-2 h-8 w-full accent-[var(--accent)]" min={0} max={100} step={5} value={g.status === 'completed' ? 100 : g.current} onChange={e => record(Number(e.target.value))} /></label>}
        {g.mode === 'milestones' && <p>{g.milestones.length ? `${g.milestones.filter(m => m.done).length} of ${g.milestones.length} milestones reached.` : 'Add milestones below. Progress follows them.'}</p>}
        <div className="mt-4"><Tabs label="Status" value={g.status} onChange={s => setStatus(g, s)} items={Object.entries(STATUS) as [GoalStatus, string][]} /></div></div></div></Card>
      <Card><H2>Milestones</H2>{g.milestones.map((m, i) => <MilestoneRow key={m.id} m={m} first={!i} last={i === g.milestones.length - 1} up={x => upM(m.id, x)} remove={() => setM(g.milestones.filter(x => x.id !== m.id))} move={k => { const a = [...g.milestones]; a.splice(i + k, 0, ...a.splice(i, 1)); setM(a); }} />)}
        <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (!ms.trim()) return; setM([...g.milestones, { id: uid(), title: ms.trim(), done: false, subtasks: [] }]); setMs(''); }}><input className="field" aria-label="New milestone" placeholder="Next milestone" value={ms} onChange={e => setMs(e.target.value)} /><Btn kind="main" type="submit" disabled={!ms.trim()}>Add</Btn></form></Card>
      {hist.length > 1 && g.mode !== 'milestones' && <Card><H2>Progress over time</H2><Lines rows={hist} x="d" s={[{ key: 'v', name: g.unit || 'Progress', color: 'var(--s1)' }]} /></Card>}
    </div><div className="grid gap-5">
      <Card><H2>Details</H2><dl className="grid gap-3"><div className="flex items-center gap-2"><CalendarClock size={18} /><span>{g.deadline ? `${fmt(g.deadline, { day: 'numeric', month: 'long', year: 'numeric' })}${g.status === 'completed' ? '' : ` · ${dueLabel(g.deadline)}`}` : 'No deadline'}</span></div><div className="flex flex-wrap gap-2">{c ? <Pill color={c.color}>{c.emoji} {c.name}</Pill> : <Pill>No category</Pill>}<PrioPill p={g.priority} /></div></dl></Card>
      <Card><AutoArea label="Personal notes" rows={7} value={g.notes} onSave={notes => act().patch('goals', g.id, { notes })} /></Card>
      <Card><H2>What feeds this goal</H2>{habits.map(h => <p key={h.id} className="flex justify-between gap-2 border-t border-line py-2 first-of-type:border-0"><b>{h.emoji} {h.name}</b><span className="text-soft">{streaks(h).current} {streaks(h).unit} in a row</span></p>)}{foc.map(f => <button key={f.id} type="button" onClick={() => go(`tree-${f.id.slice(1)}`)} className="block w-full border-t border-line py-2 text-left font-bold">{f.title} <span className="font-normal text-soft">· {Object.keys(f.log).length} leaves</span></button>)}{!habits.length && !foc.length && <p className="text-soft">Link a habit or a tree month to this goal when you create or edit it.</p>}</Card>
    </div></div>{edit && <GoalForm goal={g} onClose={() => setEdit(false)} />}</>;
}
function MilestoneRow({ m, up, remove, move, first, last }: { m: Milestone; up: (x: Partial<Milestone>) => void; remove: () => void; move: (k: number) => void; first: boolean; last: boolean }) {
  const [t, setT] = useState(''), [open, setOpen] = useState(!m.done);
  const subs = (s: Milestone['subtasks']) => { const all = s.length > 0 && s.every(x => x.done); up({ subtasks: s, ...(all && !m.done ? { done: true, doneAt: today() } : !all && m.done && s.length ? { done: false, doneAt: undefined } : {}) }); };
  return <div className="border-t border-line py-2 first-of-type:border-0"><div className="flex items-center gap-1"><Tick on={m.done} label={m.title} onClick={() => up({ done: !m.done, doneAt: m.done ? undefined : today(), subtasks: m.done ? m.subtasks : m.subtasks.map(s => ({ ...s, done: true })) })} />
    <div className="flex-1"><input aria-label="Milestone name" className={cx('w-full rounded-lg bg-transparent px-1 py-1 text-[17px] font-bold', m.done && 'text-soft line-through')} defaultValue={m.title} key={m.title} onBlur={e => { const v = e.target.value.trim(); if (v && v !== m.title) up({ title: v }); else e.target.value = m.title; }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /><p className="px-1 text-sm text-soft">{m.done && m.doneAt ? `Reached ${fmt(m.doneAt)}` : m.due ? dueLabel(m.due) : ''}{m.subtasks.length > 0 && ` ${m.subtasks.filter(s => s.done).length}/${m.subtasks.length} subtasks`}</p></div>
    <IconBtn label="Move up" disabled={first} onClick={() => move(-1)}><ChevronUp size={18} /></IconBtn><IconBtn label="Move down" disabled={last} onClick={() => move(1)}><ChevronDown size={18} /></IconBtn><IconBtn label="Delete milestone" onClick={remove}><Trash2 size={17} /></IconBtn></div>
    <div className="pl-12"><button type="button" className="min-h-8 text-sm font-bold text-text" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide steps' : 'Show steps'}</button>{open && <>{m.subtasks.map(s => <div key={s.id} className="flex items-center"><Tick size={22} on={s.done} label={s.title} onClick={() => subs(m.subtasks.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)))} /><InlineText label="subtask" className={cx(s.done && 'text-soft line-through')} value={s.title} onSave={v => subs(m.subtasks.map(x => (x.id === s.id ? { ...x, title: v } : x)))} /><IconBtn label="Delete subtask" onClick={() => subs(m.subtasks.filter(x => x.id !== s.id))}><Trash2 size={15} /></IconBtn></div>)}
      <form className="mt-1 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (!t.trim()) return; subs([...m.subtasks, { id: uid(), title: t.trim(), done: false }]); setT(''); }}><input className="field !w-auto flex-1 basis-36" aria-label="New subtask" placeholder="Small step" value={t} onChange={e => setT(e.target.value)} /><Btn type="submit" disabled={!t.trim()}>Add</Btn><input type="date" aria-label="Milestone date" className="field !w-40" value={m.due ?? ''} onChange={e => up({ due: e.target.value || undefined })} /></form></>}</div></div>;
}
