import { useMemo } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Flame, Images, ListChecks, NotebookPen, Repeat, Settings2, Sprout, Target, TreeDeciduous, Trophy, Wallet } from 'lucide-react';
import { act, useAll, useSettings, useStore } from '../lib/store';
import { activityMap, chain, dayRate, goalProgress, isWeekly, pct, routinesFor, stepFor, weekCount, yearProgress } from '../lib/stats';
import { addDays, DAYS, dow, dueLabel, fmt, fmtLong, monthName, today, weekStart } from '../lib/dates';
import { locate, TREES } from '../lib/trees';
import { LINES } from '../lib/quotes';
import { toggleHabit, toggleLeaf, toggleTask } from '../lib/actions';
import { Bar, Btn, Card, H2, PrioPill, Ring, SECTIONS, Stat, Tick, type Section } from '../components/ui';
import { TreeWheel } from '../components/TreeWheel';
import { Bars } from '../components/viz';
import { go } from '../App';

const LINKS: [string, Section, string, typeof Sprout][] = [['tree', 'tree', 'Life tree', TreeDeciduous], ['goals', 'goals', 'Goals', Target], ['habits', 'habits', 'Habits', Repeat], ['routines', 'routines', 'Routines', ListChecks], ['planner', 'planner', 'Planner', CalendarDays], ['money', 'money', 'Money', Wallet], ['study', 'study', 'Study', BookOpen], ['vision', 'vision', 'Vision board', Images], ['journal', 'journal', 'Journal', NotebookPen], ['wins', 'wins', 'Achievements', Trophy], ['setup', 'setup', 'Setup', Settings2]];

export default function Dashboard() {
  const data = useStore(s => s.data), set = useSettings(), t = today();
  const goals = useAll('goals'), habits = useAll('habits'), tasks = useAll('tasks'), routines = useAll('routines'), own = useAll('quotes');
  const loc = locate(set.yearStart, t), ch = useMemo(() => chain(data), [data]), acts = useMemo(() => activityMap(data), [data]);
  const rate = dayRate(habits, t), done = goals.filter(g => g.status === 'completed').length, yp = yearProgress(goals);
  const pool = [...LINES.map(text => ({ text, author: '' })), ...own], dayN = Math.floor(new Date(t).getTime() / 864e5), quote = pool[dayN % pool.length];
  const focus = loc.phase === 'tree' ? data.focuses[loc.tree.id] : undefined;
  const ws = weekStart(t), week = Array.from({ length: 7 }, (_, i) => { const d = addDays(ws, i), a = acts[d]; return { day: DAYS[dow(d)], habits: (a?.habits ?? 0) + (a?.leaves ?? 0) + (a?.routine ?? 0), tasks: a?.tasks ?? 0, study: (a?.study ?? 0) }; });
  const wkTotal = week.reduce((a, r) => a + r.habits + r.tasks, 0), wkStudy = week.reduce((a, r) => a + r.study, 0);
  const todayHabits = habits.filter(h => !h.archived && t >= h.startDate && (h.log[t] || (isWeekly(h) ? weekCount(h, t) < (h.freq as { times: number }).times : (h.freq.type === 'daily' || (h.freq.type === 'weekdays' && h.freq.days.includes(dow(t)))))));
  const todayTasks = tasks.filter(x => (x.date === t || (!x.done && ((x.date && x.date < t) || (x.deadline && x.deadline <= t)))) && (!x.done || x.doneAt === t || x.date === t));
  const rts = routinesFor(routines, t), next = goals.filter(g => g.status !== 'completed' && g.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 4);
  const elapsed = loc.phase === 'before' ? 0 : loc.phase === 'after' ? 365 : loc.phase === 'celebration' ? 365 : (loc.tree.n - 1) * 28 + loc.day;
  const empty = !goals.length && !habits.length;
  const months = Array.from({ length: 12 }, (_, i) => { const m = `${set.yearStart.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; const n = Object.entries(acts).filter(([d]) => d.startsWith(m)).reduce((a, [, x]) => a + x.habits + x.leaves + x.tasks + x.routine, 0); return { m, n }; });
  const topMonth = Math.max(1, ...months.map(x => x.n));

  return <>
    <header className="relative -mx-4 mb-6 overflow-hidden px-4 pb-8 pt-8 sm:-mx-8 sm:px-8" style={{ background: 'light-dark(linear-gradient(120deg,#e4d8fb,#fbd9e6 48%,#ffe3c8),linear-gradient(120deg,#33265a,#4c2a49 52%,#4d3426))' }}>
      <div className="grid items-center gap-6 md:grid-cols-[1.05fr_1fr]">
        <div><p className="font-bold">{fmtLong(t)}</p>
          <h1 className="mt-2 text-[clamp(34px,4.6vw,52px)]">{set.name ? `Welcome to your 2027 journey, ${set.name}!` : 'Welcome to your 2027 journey!'}</h1>
          <p className="mt-4 max-w-md font-display text-[19px] leading-snug">{quote.text}{quote.author && <span className="font-sans text-base"> {quote.author}</span>}</p>
          <div className="mt-6 max-w-md rounded-3xl bg-card/85 p-4 shadow-soft">
            {loc.phase === 'before' && <><b className="text-lg">{loc.days === 1 ? 'Your first leaf opens tomorrow.' : `${loc.days} days until your first leaf.`}</b><p className="mt-1 text-soft">Use them to plan. Habits you tick now already count towards your chain.</p><div className="mt-3 flex flex-wrap gap-2"><Btn kind="main" onClick={() => go('tree')}>Plan the first month</Btn><Btn onClick={() => { act().patch('settings', 'main', { yearStart: t }); act().toast('Your tree starts today.', () => act().patch('settings', 'main', { yearStart: set.yearStart })); }}>Start my tree today</Btn></div></>}
            {loc.phase === 'tree' && <div className="flex items-center gap-2"><div className="flex-1"><b className="text-lg">{focus?.log[t] ? 'Today’s leaf is marked.' : focus?.title || `${loc.tree.name} month has no focus yet`}</b><p className="text-soft">{focus?.levels[loc.week - 1]?.target ? `Week ${loc.week}: ${focus.levels[loc.week - 1].target}` : `${loc.tree.name}, day ${loc.day} of 28. ${loc.tree.trait}.`}</p>{!focus?.title && <Btn small className="mt-2" onClick={() => go('tree')}>Choose a focus</Btn>}</div>{focus?.title && <Tick on={!!focus.log[t]} label="Mark today's leaf" size={40} color={loc.tree.leaf} onClick={() => toggleLeaf(loc.tree.id, t)} />}</div>}
            {loc.phase === 'celebration' && <b className="text-lg">Day 365. No tasks today, only celebration.</b>}
            {loc.phase === 'after' && <><b className="text-lg">Your year is complete.</b><p className="text-soft">Look back at the tree you grew.</p></>}
          </div></div>
        <div className="mx-auto w-full max-w-[520px]"><TreeWheel start={set.yearStart} selected={loc.phase === 'tree' ? loc.tree.n : undefined} onSelect={n => go(`tree-${n}`)} value={d => { const r = dayRate(habits, d); const n = TREES.some(x => data.focuses[x.id]?.log[d]) ? 1 : 0; return Math.max(n, r.done && r.rate ? r.rate / 100 : 0); }} center={loc.phase === 'before' ? [`${loc.days}`, loc.days === 1 ? 'day to go' : 'days to go'] : [`${elapsed}`, 'of 365 days']} /></div>
      </div></header>

    <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className="card col-span-2 flex items-center gap-4 p-4 lg:col-span-1 lg:flex-col lg:justify-center lg:text-center"><Ring value={yp} size={84}>{pct(yp)}</Ring><div><b>Yearly progress</b><p className="text-sm text-soft">{goals.length ? 'average across your goals' : 'starts with your first goal'}</p></div></div>
      <Stat label="Active goals" value={goals.length - done} note={next[0] ? `Next: ${dueLabel(next[0].deadline!).toLowerCase()}` : 'No deadlines ahead'} color="#f29ab8" />
      <Stat label="Completed goals" value={done} note={goals.length ? `of ${goals.length} in total` : 'None yet'} color="#a9d98b" />
      <Stat label="Habits today" value={rate.rate === null ? '–' : pct(rate.rate)} note={rate.due ? `${rate.done} of ${rate.due} done` : 'Nothing due today'} color="#8fb8f0" />
      <Stat label="Current streak" value={<span className="flex items-center gap-1.5">{ch.current}<Flame size={26} aria-hidden /></span>} note={ch.current && !ch.todayDone ? 'Take one small step today' : `Best: ${ch.best} ${ch.best === 1 ? 'day' : 'days'}`} color="#f5cf74" />
    </div>

    {empty && <Card className="rise mb-5 flex flex-wrap items-center gap-4"><Sprout size={36} className="text-text" /><div className="flex-1 basis-64"><h2 className="text-[22px]">Plant the first seed</h2><p className="text-soft">Everything here is empty on purpose. Add one goal, cut it in half, and make that half a daily habit.</p></div><Btn kind="main" onClick={() => go('goals')}>Add a goal</Btn><Btn onClick={() => go('habits')}>Add a habit</Btn></Card>}

    <div className="grid gap-5 lg:grid-cols-2">
      <Card><H2 right={<Btn small kind="ghost" onClick={() => go('habits')}>All habits<ArrowRight size={16} /></Btn>}>Today’s small steps</H2>
        {todayHabits.map(h => { const s = stepFor(h, t); return <div key={h.id} className="flex items-center gap-3 border-t border-line py-1.5 first-of-type:border-0"><span className="text-2xl">{h.emoji}</span><div className="flex-1"><b className="break-words">{h.name}</b>{(s !== undefined || h.cue) && <p className="text-sm text-soft">{[s !== undefined && `${s} ${h.unit}`, h.cue].filter(Boolean).join(' · ')}</p>}</div><Tick on={!!h.log[t]} color={h.color} label={`${h.name}, today`} onClick={() => toggleHabit(h, t)} /></div>; })}
        {!todayHabits.length && <p className="text-soft">{habits.length ? 'No habits are due today. Enjoy the rest.' : 'Your habits for today will appear here.'}</p>}
        {rts.length > 0 && <div className="mt-3 border-t border-line pt-3">{rts.map(r => <button key={r.id} type="button" onClick={() => go('routines')} className="flex w-full items-center gap-3 rounded-2xl px-1 py-2 text-left hover:bg-tint"><span className="text-xl">{r.emoji}</span><span className="flex-1"><b>{r.name}</b><Bar h={7} color={r.color} value={r.activities.length ? ((r.log[t]?.length ?? 0) / r.activities.length) * 100 : 0} /></span><span className="text-sm">{r.log[t]?.length ?? 0}/{r.activities.length}</span></button>)}</div>}
      </Card>
      <Card><H2 right={<Btn small kind="ghost" onClick={() => go('planner')}>Planner<ArrowRight size={16} /></Btn>}>Tasks for today</H2>
        {todayTasks.map(x => <div key={x.id} className="flex items-center gap-2 border-t border-line py-1 first-of-type:border-0"><Tick on={x.done} label={x.title} onClick={() => toggleTask(x)} size={26} /><span className={`flex-1 break-words ${x.done ? 'text-soft line-through' : 'font-bold'}`}>{x.title}{x.date && x.date < t && !x.done && <span className="block text-sm font-normal text-[var(--bad)]">Planned for {fmt(x.date)}</span>}</span><PrioPill p={x.priority} /></div>)}
        {!todayTasks.length && <p className="text-soft">Nothing planned for today.</p>}
        {next.length > 0 && <><h3 className="mb-2 mt-5 text-lg">Goals with a deadline</h3>{next.map(g => <button key={g.id} type="button" onClick={() => go(`goal-${g.id}`)} className="block w-full rounded-2xl px-1 py-2 text-left hover:bg-tint"><span className="flex justify-between gap-3 text-sm"><b className="text-base">{g.emoji} {g.title}</b><span className="shrink-0">{dueLabel(g.deadline!)}</span></span><Bar h={8} value={goalProgress(g)} /></button>)}</>}
      </Card>
      <Card><H2>This week</H2><p className="-mt-2 mb-3 text-soft">{wkTotal || wkStudy ? `${wkTotal} steps and tasks done${wkStudy ? `, ${Math.round(wkStudy / 6) / 10} hours studied` : ''}.` : 'Finished steps and tasks will build up here.'}</p>
        <Bars rows={week} x="day" stacked h={210} s={[{ key: 'habits', name: 'Small steps', color: 'var(--s1)' }, { key: 'tasks', name: 'Tasks', color: 'var(--s2)' }]} /></Card>
      <Card><H2>Your year so far</H2><p className="-mt-2 mb-3 text-soft">{elapsed ? `${pct((elapsed / 365) * 100)} of the days have passed.` : 'Steps and tasks finished in each month.'}</p>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-12 lg:grid-cols-6 xl:grid-cols-12">{months.map(({ m, n }, i) => <div key={m} className="text-center"><div className="flex h-32 items-end overflow-hidden rounded-2xl bg-tint"><div className="w-full rounded-2xl transition-[height] duration-700" style={{ height: `${(n / topMonth) * 100}%`, background: TREES[i].leaf }} title={`${monthName(m)}: ${n}`} /></div><div className="mt-1 text-[13px] font-bold">{monthName(m, true)}</div><div className="text-[13px] text-soft">{n}</div></div>)}</div>
      </Card>
    </div>
    <h2 className="mb-3 mt-8 text-[22px]">Go to</h2>
    <nav aria-label="All sections" className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3">{LINKS.map(([to, s, n, I]) => <button key={to} type="button" onClick={() => go(to)} className="flex min-h-[86px] flex-col items-start justify-between rounded-3xl p-4 text-left font-bold transition hover:-translate-y-0.5 hover:shadow-soft" style={{ background: `light-dark(${SECTIONS[s][0]},${SECTIONS[s][1]})` }}><I size={24} />{n}</button>)}</nav>
  </>;
}
