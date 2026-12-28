import { T } from './i18n';
import type { Focus, Goal, GoalStatus, Habit, ISODate, Routine, Task } from '../types';
import { act } from './store';
import { chain, focusDone, goalProgress, streaks } from './stats';
import { today } from './dates';
import { TREES } from './trees';

const CHEERS = ['One more leaf.', 'Small step, real progress.', 'That counts.', 'The chain grows.', 'Nicely done.', 'You showed up today.'];
const cheer = () => act().toast(T(CHEERS[Math.floor(Math.random() * CHEERS.length)]));
/** Says something when the day's first link is made, and celebrates round numbers. */
function afterLink(before: ReturnType<typeof chain>) {
  const now = chain(act().data);
  if (!before.todayDone && now.todayDone) {
    if ([3, 7, 14, 21, 28, 50, 75, 100, 150, 200, 300, 365].includes(now.current)) act().celebrate(T('{0} days in a row. Your chain is strong.', now.current));
    else if (now.current === 1 && now.total > 1) act().toast(T('Welcome back. A new chain starts here.'));
    else cheer();
  }
}
export function toggleHabit(h: Habit, d: ISODate) {
  const b = chain(act().data), log = { ...h.log };
  if (log[d]) delete log[d]; else log[d] = 1;
  act().patch('habits', h.id, { log });
  if (log[d] && d === today()) { const s = streaks({ ...h, log }); if (s.unit === 'days' && [7, 21, 28, 66, 100, 200, 365].includes(s.current)) act().celebrate(T('{0}: {1} days unbroken.', h.name, s.current)); else afterLink(b); }
}
export const emptyFocus = (id: string): Focus => ({ id, createdAt: Date.now(), title: '', why: '', levels: [0, 1, 2, 3].map(() => ({ target: '', how: '' })), log: {}, treat: '', reflection: '' });
export function toggleLeaf(id: string, d: ISODate) {
  const f = act().data.focuses[id] ?? emptyFocus(id), b = chain(act().data), log = { ...f.log };
  if (log[d]) delete log[d]; else log[d] = 1;
  const n = Object.keys(log).length, tree = TREES.find(t => t.id === id)!;
  act().put('focuses', { ...f, log, celebrated: f.celebrated || n === 28 });
  if (!log[d]) return;
  if (n === 28 && !f.celebrated) act().celebrate(T('All 28 leaves of {0}. {1}', tree.name, f.treat ? T('Time for: {0}', f.treat) : T('Celebrate it.')));
  else if (n % 7 === 0 && n > 0) act().celebrate(T('{0} leaves on {1}.', n, tree.name));
  else afterLink(b);
}
export function updateGoal(g: Goal, part: Partial<Goal>) {
  const n = { ...g, ...part }, was = goalProgress(g);
  // The status follows the numbers. Only a goal with nothing to count is finished by hand.
  if (part.status === undefined && !(n.mode === 'milestones' && !n.milestones.length)) {
    const p = goalProgress({ ...n, status: 'in-progress' });
    n.status = p >= 100 ? 'completed' : p > 0 ? 'in-progress' : 'not-started';
  }
  if (n.status === 'completed' && g.status !== 'completed') { n.completedAt = today(); act().put('goals', n); act().celebrate(T('Goal completed: {0}', n.title)); return; }
  if (n.status !== 'completed') delete n.completedAt;
  act().put('goals', n);
  const now = goalProgress(n), mark = [75, 50, 25].find(m => was < m && now >= m);
  const newStep = n.milestones.filter(m => m.done).length > g.milestones.filter(m => m.done).length;
  if (newStep) act().celebrate(T('Milestone reached. One branch higher.')); else if (mark && g.status !== 'completed') act().toast(T('{0} passed {1}%.', n.title, mark));
}
export const setStatus = (g: Goal, status: GoalStatus) => updateGoal(g, { status });
export function toggleTask(t: Task) { act().patch('tasks', t.id, { done: !t.done, doneAt: t.done ? undefined : today() }); }
export function toggleActivity(r: Routine, aid: string, d: ISODate) {
  const b = chain(act().data), cur = r.log[d] ?? [], on = cur.includes(aid), next = on ? cur.filter(x => x !== aid) : [...cur, aid], log = { ...r.log, [d]: next };
  if (!next.length) delete log[d];
  act().patch('routines', r.id, { log });
  if (!on && r.activities.every(a => next.includes(a.id))) act().celebrate(T('{0} finished.', r.name)); else if (!on && d === today()) afterLink(b);
}
export { focusDone };
