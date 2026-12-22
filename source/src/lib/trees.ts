import { addDays, diffDays } from './dates';
import { T as tr } from './i18n';
import type { ISODate } from '../types';
/** Thirteen months of 28 days, each kept by a tree, after the Celtic tree calendar. 13 × 28 = 364, plus one day to celebrate. */
export interface Tree { n: number; id: string; name: string; leaf: string; bloom: string; trait: string; lesson: string }
const T: [string, string, string, string, string][] = [
  ['Birch', '#a992ea', '#7c5ce0', 'Beginnings', 'Birch is the first tree to grow on bare ground. Start small, start now.'],
  ['Rowan', '#f29ab8', '#d9528a', 'Courage', 'Rowan holds its berries through the snow. Keep something bright for the cold days.'],
  ['Ash', '#8fb8f0', '#4a7fd0', 'Wisdom', 'Ash links deep roots to a high crown. Write down what you learn.'],
  ['Alder', '#7fd0c4', '#259a8a', 'Boldness', 'Alder stands with its feet in the water. Try the version that felt too hard before.'],
  ['Willow', '#a9d98b', '#5b9e3a', 'Flexibility', 'Willow bends in the storm and straightens after it. Change the plan, keep the goal.'],
  ['Hawthorn', '#f7b3cf', '#d65f97', 'Patience', 'Hawthorn flowers only after its thorns have grown. Protect your time.'],
  ['Oak', '#e8c264', '#b98a16', 'Strength', 'An oak is built one ring at a time. Halfway through the year, look at your rings.'],
  ['Holly', '#83cfa0', '#2f9a5c', 'Endurance', 'Holly stays green when others rest. Do the smallest version rather than nothing.'],
  ['Hazel', '#f3ab7a', '#d9722f', 'Knowledge', 'Hazel gives its harvest to those who waited. Use what you have learned so far.'],
  ['Vine', '#c39be6', '#9350c8', 'Joy', 'A vine climbs by holding on to others. Share your progress with someone.'],
  ['Ivy', '#8ccbd9', '#2d90a6', 'Persistence', 'Ivy finds a way around every wall. If one route closes, take another.'],
  ['Reed', '#f5cf74', '#c08e12', 'Direction', 'Reeds point the same way in the wind. Drop what no longer matters.'],
  ['Elder', '#ef8f8f', '#cc4d4d', 'Renewal', 'Elder grows back from almost any cut. Close the year gently and keep a seed.'],
];
export const TREES: Tree[] = T.map(([name, leaf, bloom, trait, lesson], i) => ({ n: i + 1, id: `m${i + 1}`, leaf, bloom, get name() { return tr(name); }, get trait() { return tr(trait); }, get lesson() { return tr(lesson); } }));
export const dayIndex = (start: ISODate, d: ISODate) => diffDays(start, d); // 0..364 inside the year
export function locate(start: ISODate, d: ISODate) {
  const i = dayIndex(start, d);
  if (i < 0) return { phase: 'before' as const, days: -i };
  if (i === 364) return { phase: 'celebration' as const, days: 0 };
  if (i > 364) return { phase: 'after' as const, days: i - 364 };
  return { phase: 'tree' as const, tree: TREES[Math.floor(i / 28)], day: (i % 28) + 1, week: Math.floor((i % 28) / 7) + 1, days: 0 };
}
export const treeStart = (start: ISODate, n: number) => addDays(start, (n - 1) * 28);
export const leafDate = (start: ISODate, n: number, day: number) => addDays(start, (n - 1) * 28 + day - 1);
