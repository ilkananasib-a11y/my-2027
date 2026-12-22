import type { Data } from '../types';
import { chain, focusDone, goalProgress, studyMinutes } from './stats';
import { sorted } from './store';
export interface BadgeDef { id: string; icon: string; name: string; how: string; goal: number; value: (d: Data) => number }
const doneGoals = (d: Data) => sorted(d.goals).filter(g => g.status === 'completed').length;
const ticks = (d: Data) => sorted(d.habits).reduce((a, h) => a + Object.keys(h.log).length, 0);
const leaves = (d: Data) => sorted(d.focuses).reduce((a, f) => a + focusDone(f), 0);
const hours = (d: Data) => sorted(d.study).reduce((a, s) => a + studyMinutes(s), 0) / 60;
const bestFocus = (d: Data) => Math.max(0, ...sorted(d.focuses).map(focusDone));
const steps = (d: Data) => sorted(d.goals).reduce((a, g) => a + g.milestones.filter(m => m.done).length, 0);
/** Every badge is measured from real entries; `value` against `goal` also draws the progress line. */
export const BADGES: BadgeDef[] = [
  { id: 'seed', icon: 'Sprout', name: 'Seed planted', how: 'Create your first goal or habit', goal: 1, value: d => Object.keys(d.goals).length + Object.keys(d.habits).length },
  { id: 'tick1', icon: 'Leaf', name: 'First small step', how: 'Mark one habit or leaf', goal: 1, value: d => ticks(d) + leaves(d) },
  { id: 'chain3', icon: 'Link', name: 'Three in a row', how: 'Keep the chain for 3 days', goal: 3, value: d => chain(d).best },
  { id: 'chain7', icon: 'Link', name: 'A whole week', how: 'Keep the chain for 7 days', goal: 7, value: d => chain(d).best },
  { id: 'chain28', icon: 'TreeDeciduous', name: 'One tree month', how: 'Keep the chain for 28 days', goal: 28, value: d => chain(d).best },
  { id: 'chain100', icon: 'Trees', name: 'Hundred-day forest', how: 'Keep the chain for 100 days', goal: 100, value: d => chain(d).best },
  { id: 'back', icon: 'Wind', name: 'Willow spirit', how: 'Return after a missed day', goal: 1, value: d => { const c = chain(d); return c.total > c.best ? 1 : 0; } },
  { id: 'month21', icon: 'Flower2', name: 'Month in bloom', how: 'Mark 21 leaves in one tree month', goal: 21, value: bestFocus },
  { id: 'month28', icon: 'Crown', name: 'Full branch', how: 'Mark all 28 leaves of a month', goal: 28, value: bestFocus },
  { id: 'leaf100', icon: 'Leaf', name: 'Hundred leaves', how: 'Mark 100 leaves on your tree', goal: 100, value: leaves },
  { id: 'step1', icon: 'Flag', name: 'Milestone reached', how: 'Finish one goal milestone', goal: 1, value: steps },
  { id: 'half', icon: 'Mountain', name: 'Halfway up', how: 'Bring any goal to 50%', goal: 50, value: d => Math.max(0, ...sorted(d.goals).map(goalProgress)) },
  { id: 'goal1', icon: 'Trophy', name: 'Goal completed', how: 'Complete one goal', goal: 1, value: doneGoals },
  { id: 'goal5', icon: 'Trophy', name: 'Five for five', how: 'Complete five goals', goal: 5, value: doneGoals },
  { id: 'study10', icon: 'BookOpen', name: 'Ten hours in', how: 'Log 10 hours of study', goal: 10, value: hours },
  { id: 'study100', icon: 'GraduationCap', name: 'Hundred-hour mind', how: 'Log 100 hours of study', goal: 100, value: hours },
  { id: 'journal7', icon: 'NotebookPen', name: 'Honest pages', how: 'Write 7 journal entries', goal: 7, value: d => Object.keys(d.journal).length },
  { id: 'save1', icon: 'PiggyBank', name: 'Savings goal met', how: 'Fill one savings goal', goal: 1, value: d => sorted(d.savings).filter(s => s.target > 0 && s.deposits.reduce((a, x) => a + x.amount, 0) >= s.target).length },
  { id: 'vision5', icon: 'Images', name: 'Clear picture', how: 'Put 5 cards on your vision board', goal: 5, value: d => Object.keys(d.vision).length },
];
