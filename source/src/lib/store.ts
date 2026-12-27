import { T } from './i18n';
import { create } from 'zustand';
import { createStore, get as idbGet, set as idbSet } from 'idb-keyval';
import { COLLS, type Coll, type Collections, type Data, type Settings } from '../types';
import { use } from './claude';
import { today } from './dates';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const emptyData = (): Data => Object.fromEntries(COLLS.map(c => [c, {}])) as Data;
export const DEFAULTS: Settings = { id: 'main', createdAt: 0, name: '', currency: 'AZN', accent: '#7c5ce0', theme: 'lavender', mode: 'auto', yearStart: '2027-01-01', lang: 'az' };

type Dirty = Record<string, number>; // "coll/id" -> time of the unsent change
type Saved = { data: Data; dirty: Dirty; uid?: string };
export type SyncState = 'local' | 'connecting' | 'saving' | 'synced' | 'error';
export interface Toast { id: string; text: string; undo?: () => void }

interface Store {
  data: Data; ready: boolean; sync: SyncState; storageOk: boolean; toasts: Toast[]; party: number;
  put: <C extends Coll>(c: C, item: Collections[C]) => void;
  patch: <C extends Coll>(c: C, id: string, part: Partial<Collections[C]>) => void;
  del: (c: Coll, id: string, label?: string) => void;
  replaceAll: (d: Data, merge: boolean) => void;
  reset: (cs: Coll[]) => void;
  toast: (text: string, undo?: () => void) => void;
  dropToast: (id: string) => void;
  celebrate: (text: string) => void;
}

/* ---------- device storage ---------- */
let idb: ReturnType<typeof createStore> | null = null;
try { idb = createStore('my-2027', 'kv'); } catch { /* private mode */ }
export const kvGet = async <T,>(k: string): Promise<T | undefined> => { try { return idb ? await idbGet<T>(k, idb) : undefined; } catch { return undefined; } };
export const kvSet = async (k: string, v: unknown): Promise<boolean> => { try { if (!idb) return false; await idbSet(k, v, idb); return true; } catch { return false; } };

let dirty: Dirty = {};
let owner: string | undefined;
const mainKey = () => 'state';
let localTimer = 0, waiting = false;
/** Other open tabs of the planner. Each keeps the whole planner in memory, so it re-reads after another one saves. */
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('my-2027');
const saveLocal = (now = false) => {
  clearTimeout(localTimer);
  waiting = true;
  const go = async () => { waiting = false; const ok = await kvSet(mainKey(), { data: useStore.getState().data, dirty, uid: owner } satisfies Saved); if (ok) tabs?.postMessage('saved'); if (ok !== useStore.getState().storageOk) useStore.setState({ storageOk: ok }); };
  if (now) void go(); else localTimer = window.setTimeout(go, 120);
};

export const useStore = create<Store>((set, get) => {
  const touch = (keys: string[]) => { const t = Date.now(); keys.forEach(k => (dirty[k] = t)); saveLocal(); scheduleFlush(); };
  const write = <C extends Coll>(c: C, item: Collections[C]) => {
    set(s => ({ data: { ...s.data, [c]: { ...s.data[c], [item.id]: { ...item, _u: Date.now() } } } }));
    touch([`${c}/${item.id}`]);
  };
  return {
    data: emptyData(), ready: false, sync: 'local', storageOk: true, toasts: [], party: 0,
    put: write,
    patch: (c, id, part) => {
      const cur = get().data[c][id] ?? (c === 'settings' ? DEFAULTS : undefined);
      if (cur) write(c, { ...cur, ...part } as never);
    },
    del: (c, id, label) => {
      const old = get().data[c][id];
      if (!old) return;
      set(s => { const m = { ...s.data[c] }; delete m[id]; return { data: { ...s.data, [c]: m } }; });
      touch([`${c}/${id}`]);
      if (label) get().toast(T('{0} deleted', label), () => write(c, old as never));
    },
    replaceAll: (d, merge) => {
      const cur = get().data, next = emptyData(), keys: string[] = [], t = Date.now();
      for (const c of COLLS) {
        const incoming = Object.fromEntries(Object.entries(d[c] ?? {}).map(([k, v]) => [k, { ...v, _u: t }]));
        (next as Record<string, unknown>)[c] = merge ? { ...cur[c], ...incoming } : incoming;
        new Set([...Object.keys(cur[c]), ...Object.keys(incoming)]).forEach(k => { if (!merge || k in incoming) keys.push(`${c}/${k}`); });
      }
      set({ data: next }); touch(keys);
    },
    reset: cs => {
      const keys = cs.flatMap(c => Object.keys(get().data[c]).map(k => `${c}/${k}`));
      set(s => ({ data: { ...s.data, ...Object.fromEntries(cs.map(c => [c, {}])) } })); touch(keys);
    },
    toast: (text, undo) => {
      const id = uid(); set(s => ({ toasts: [...s.toasts.slice(-2), { id, text, undo }] }));
      setTimeout(() => get().dropToast(id), undo ? 7000 : 3800);
    },
    dropToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
    celebrate: text => { set(s => ({ party: s.party + 1 })); get().toast(text); },
  };
});

/* ---------- account storage: one document per item, private to the signed-in person ---------- */
/* eslint-disable @typescript-eslint/no-explicit-any */
let db: any = null;
let flushTimer = 0, flushing = false, retry = 0, heard = false; // heard: every list has been read once, so nothing unseen is overwritten
const sentAt: Record<string, number> = {};
const collPath = (c: Coll) => `data/users/${owner}/lists/${c}`;
function scheduleFlush(ms = 700) { if (!db) return; clearTimeout(flushTimer); flushTimer = window.setTimeout(flush, ms); }

async function flush() {
  if (!db || flushing || !heard) return;
  flushing = true;
  const keys = Object.keys(dirty);
  if (keys.length) useStore.setState({ sync: 'saving' });
  let failed = false;
  // Different documents go out four at a time; one document never has two writes in flight.
  const queue = [...keys];
  const worker = async () => {
    for (let k = queue.shift(); k && !failed; k = queue.shift()) {
      const at = dirty[k], i = k.indexOf('/'), c = k.slice(0, i) as Coll, id = k.slice(i + 1);
      if (at === undefined) continue;
      const item = useStore.getState().data[c][id];
      try {
        const ref = db.collection(collPath(c)).doc(id);
        if (item) await ref.set(JSON.parse(JSON.stringify(item))); else await ref.delete();
        sentAt[k] = Date.now();
        if (dirty[k] === at) delete dirty[k];
      } catch (e) {
        failed = true;
        const code = (e as any)?.code;
        useStore.setState({ sync: 'error' });
        if (code === 'quota_exceeded') useStore.getState().toast(T('Your account storage is full. Changes stay on this device.'));
        if (code === 'revoked' || code === 'not_granted') db = null;
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  flushing = false; saveLocal();
  if (failed) { retry = Math.min(retry + 1, 6); if (retry < 6) scheduleFlush(2000 * 2 ** retry); }
  else { retry = 0; if (Object.keys(dirty).length) scheduleFlush(); else useStore.setState({ sync: 'synced' }); }
}

function onRemote(c: Coll, snap: any) {
  const local = useStore.getState().data[c] as Record<string, any>, next = { ...local };
  let changed = false;
  const seen = new Set<string>();
  for (const doc of snap.docs) {
    seen.add(doc.id);
    const k = `${c}/${doc.id}`, r = doc.data(), l = local[doc.id];
    if (!r || dirty[k] !== undefined && (dirty[k] >= (r._u ?? 0))) continue;
    if (!l && sentAt[k] && sentAt[k] >= (r._u ?? 0)) continue; // deleted here a moment ago
    if (!l || (r._u ?? 0) > (l._u ?? 0)) { next[doc.id] = structuredClone(r); delete dirty[k]; changed = true; }
  }
  if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) for (const id of Object.keys(local)) {
    const k = `${c}/${id}`;
    if (!seen.has(id) && dirty[k] === undefined && Date.now() - (sentAt[k] ?? 0) > 15000) { delete next[id]; changed = true; }
  }
  if (changed) { useStore.setState(s => ({ data: { ...s.data, [c]: next } })); saveLocal(); }
}

async function connect() {
  if (!(window as any).claude?.use) return;
  useStore.setState({ sync: 'connecting' });
  const [d, user] = await Promise.all([use('db'), use('user')]);
  const id = user ? await user.id().catch(() => null) : null;
  if (!d || !id) { useStore.setState({ sync: 'local', ready: true }); return; }
  if (owner && owner !== id) { // another account on this browser: never mix two people's planners
    await kvSet('state:' + owner, { data: useStore.getState().data, dirty, uid: owner });
    const mine = await kvGet<Saved>('state:' + id);
    dirty = mine?.dirty ?? {}; useStore.setState({ data: { ...emptyData(), ...mine?.data } });
  }
  owner = id; db = d; saveLocal();
  let answered = 0;
  for (const c of COLLS) {
    let first = true;
    db.collection(collPath(c)).onSnapshot((s: any) => {
      onRemote(c, s);
      if (first && !s.metadata.fromCache) { first = false; if (++answered === COLLS.length) { heard = true; useStore.setState({ ready: true, sync: 'synced' }); scheduleFlush(50); } }
    }, () => { useStore.setState({ sync: 'error' }); });
  }
}

export async function boot() {
  const s = await kvGet<Saved>(mainKey());
  if (s?.data) { dirty = s.dirty ?? {}; owner = s.uid; useStore.setState({ data: { ...emptyData(), ...s.data } }); }
  else { const ok = await kvSet('probe', 1); useStore.setState({ storageOk: ok }); }
  // On a new device wait for the saved planner before showing an empty one.
  if (s?.data || !(window as any).claude?.use) useStore.setState({ ready: true });
  else setTimeout(() => useStore.setState({ ready: true }), 10000);
  if (tabs) tabs.onmessage = async () => { if (waiting) return; const n = await kvGet<Saved>(mainKey()); if (n?.data && !waiting) { dirty = n.dirty ?? {}; useStore.setState({ data: { ...emptyData(), ...n.data } }); } };
  void connect();
  // Only unsaved changes are written on the way out: an idle tab must not put its older copy over a newer one.
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (waiting) saveLocal(true); void flush(); } });
  addEventListener('online', () => { retry = 0; scheduleFlush(50); });
  setTimeout(dailySnapshot, 8000);
}

/* ---------- restore points kept on this device ---------- */
export interface Point { at: number; label: string; data: Data }
export const points = async () => (await kvGet<Point[]>('points')) ?? [];
export async function addPoint(label: string) {
  const data = useStore.getState().data;
  if (!COLLS.some(c => c !== 'settings' && Object.keys(data[c]).length)) return false;
  const list = [{ at: Date.now(), label, data }, ...(await points())].slice(0, 12);
  return kvSet('points', list);
}
async function dailySnapshot() {
  const last = (await points()).find(p => p.label === 'Daily');
  if (!last || new Date(last.at).toDateString() !== new Date().toDateString()) await addPoint('Daily');
}

/* ---------- selectors ---------- */
export const useAll = <C extends Coll>(c: C): Collections[C][] => { const m = useStore(s => s.data[c]); return sorted(m); };
const cache = new WeakMap<object, unknown[]>();
export function sorted<T extends { createdAt: number }>(m: Record<string, T>): T[] {
  let v = cache.get(m) as T[] | undefined;
  if (!v) { v = Object.values(m).sort((a, b) => a.createdAt - b.createdAt); cache.set(m, v); }
  return v;
}
export const useSettings = (): Settings => { const s = useStore(st => st.data.settings.main); return s ? { ...DEFAULTS, ...s } : DEFAULTS; };
export const act = () => useStore.getState();
export const fresh = <T extends object>(o: T): T & { id: string; createdAt: number } => ({ id: uid(), createdAt: Date.now(), ...o });
export { today };
