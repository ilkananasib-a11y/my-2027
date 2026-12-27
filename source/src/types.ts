export type ISODate = string; // YYYY-MM-DD, always the local calendar day
export type Priority = 'high' | 'medium' | 'low';
export type GoalStatus = 'not-started' | 'in-progress' | 'completed';
export interface Base { id: string; createdAt: number; _u?: number }

export type CategoryKind = 'goal' | 'expense' | 'income' | 'vision';
export interface Category extends Base { kind: CategoryKind; name: string; emoji: string; color: string }

export interface Subtask { id: string; title: string; done: boolean }
export interface Milestone { id: string; title: string; due?: ISODate; done: boolean; doneAt?: ISODate; subtasks: Subtask[] }
export type ProgressMode = 'number' | 'milestones' | 'percent';
export interface Goal extends Base {
  title: string; emoji: string; description: string; notes: string; categoryId?: string;
  priority: Priority; status: GoalStatus; deadline?: ISODate;
  mode: ProgressMode; target: number; unit: string; current: number;
  milestones: Milestone[]; completedAt?: ISODate; log: Record<ISODate, number>;
  /** true: as much as possible, never divided into months */ whole?: boolean;
}

export type Frequency = { type: 'daily' } | { type: 'weekdays'; days: number[] } | { type: 'weekly'; times: number };
export interface Habit extends Base {
  name: string; emoji: string; color: string; description: string; freq: Frequency;
  target?: number; startAt?: number; unit: string; grow: boolean; cue: string;
  startDate: ISODate; goalId?: string; archived: boolean; log: Record<ISODate, 1>;
}

export interface Level { target: string; how: string }
/** One of the 13 tree months. id is "m1" to "m13". */
export interface Focus extends Base {
  title: string; why: string; goalId?: string; levels: Level[]; log: Record<ISODate, 1>;
  treat: string; reflection: string; celebrated?: boolean;
}

export interface Activity { id: string; title: string; desc: string; start: string; minutes: number }
export interface Routine extends Base {
  name: string; type: string; emoji: string; color: string; days: number[];
  activities: Activity[]; log: Record<ISODate, string[]>;
}

export interface Task extends Base {
  title: string; notes: string; date?: ISODate; deadline?: ISODate; priority: Priority;
  done: boolean; doneAt?: ISODate; order: number;
  /** set on items of the To-do page; the planner leaves them out */ todo?: 'today' | 'later';
}
export interface CalEvent extends Base { title: string; date: ISODate; time: string; color: string; notes: string }

export interface Tx extends Base { type: 'income' | 'expense'; amount: number; date: ISODate; categoryId?: string; note: string }
/** id is "YYYY-MM" */
export interface Budget extends Base { target: number }
export interface Saving extends Base {
  name: string; emoji: string; color: string; target: number; deadline?: ISODate;
  deposits: { id: string; date: ISODate; amount: number }[];
}

export interface Payment extends Base {
  name: string; emoji: string; amount: number; /** 1 to 31 */ day: number;
  /** days before the due day; -1 is off */ remind: number;
  /** first month, "YYYY-MM" */ start: string; end?: ISODate; /** month -> the day it was ticked */ paid: Record<string, ISODate>;
}

export interface Topic { id: string; title: string; milestone: boolean; done: boolean; doneAt?: ISODate }
export interface Session { id: string; date: ISODate; minutes: number; note: string }
export interface Study extends Base {
  name: string; emoji: string; color: string; goalText: string; targetHours: number; deadline?: ISODate;
  notes: string; topics: Topic[]; sessions: Session[];
}

export interface VisionCard extends Base {
  kind: 'image' | 'quote' | 'text'; title: string; desc: string; categoryId?: string;
  assetId?: string; ratio?: number; size: 1 | 2; color: string; order: number;
}

/** id is the ISO date */
export interface JournalEntry extends Base { mood: number; text: string; gratitude: string[]; achievements: string; lessons: string }
/** id is "w-<monday>" or "m-YYYY-MM" */
export interface Reflection extends Base { wins: string; hard: string; learned: string; next: string; rating: number }
export interface Quote extends Base { text: string; author: string }
export interface Badge extends Base { on: ISODate }

export interface Settings extends Base {
  name: string; currency: string; accent: string; theme: string; mode: 'light' | 'dark' | 'auto'; yearStart: ISODate; lang: 'az' | 'en';
}

export interface Collections {
  categories: Category; goals: Goal; habits: Habit; focuses: Focus; routines: Routine; tasks: Task; events: CalEvent;
  tx: Tx; budgets: Budget; savings: Saving; payments: Payment; study: Study; vision: VisionCard; journal: JournalEntry;
  reflections: Reflection; quotes: Quote; badges: Badge; settings: Settings;
}
export type Coll = keyof Collections;
export type Data = { [K in Coll]: Record<string, Collections[K]> };
export const COLLS: Coll[] = ['categories','goals','habits','focuses','routines','tasks','events','tx','budgets','savings','payments','study','vision','journal','reflections','quotes','badges','settings'];
