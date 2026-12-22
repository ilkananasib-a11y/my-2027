import { T } from './i18n';
import { COLLS, type Data } from '../types';
import { act, addPoint, emptyData } from './store';
import { exportImages, importImages, uploadPending } from './images';
import { use } from './claude';
import { today } from './dates';
export const buildBackup = async () => JSON.stringify({ app: 'my-2027', version: 1, exportedAt: new Date().toISOString(), data: act().data, images: await exportImages() }, null, 1);
export async function downloadText(filename: string, text: string): Promise<'saved' | 'declined' | 'failed'> {
  const d = await use('downloads');
  if (d) { try { await d.save({ filename, data: text }); return 'saved'; } catch (e) { return (e as { code?: string })?.code === 'declined' ? 'declined' : 'failed'; } }
  if ((window as { claude?: unknown }).claude) return 'failed';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = filename; a.click(); return 'saved';
}
export const exportFile = async () => downloadText(`my-2027-backup-${today()}.json`, await buildBackup());

export interface Parsed { data: Data; images: Record<string, string>; count: number; exportedAt?: string }
const SHAPE: Partial<Record<keyof Data, Record<string, 'string' | 'number' | 'object' | 'array'>>> = {
  goals: { title: 'string', milestones: 'array', log: 'object', current: 'number' }, habits: { name: 'string', freq: 'object', log: 'object', startDate: 'string' },
  focuses: { levels: 'array', log: 'object' }, routines: { name: 'string', activities: 'array', days: 'array', log: 'object' }, tasks: { title: 'string' }, events: { title: 'string', date: 'string' },
  tx: { amount: 'number', date: 'string' }, savings: { deposits: 'array', target: 'number' }, payments: { name: 'string', amount: 'number', day: 'number', remind: 'number', start: 'string', paid: 'object' }, study: { sessions: 'array', topics: 'array' }, vision: { kind: 'string' }, journal: { gratitude: 'array' }, categories: { name: 'string', kind: 'string' },
};
/** Reads a backup and refuses anything that is not one, before a single record is touched. */
export function parseBackup(text: string): Parsed {
  let j: { app?: string; data?: Record<string, unknown>; images?: Record<string, string>; exportedAt?: string };
  try { j = JSON.parse(text); } catch { throw new Error(T('This file is not valid JSON.')); }
  if (j?.app !== 'my-2027' || typeof j.data !== 'object' || !j.data) throw new Error(T('This is not a My 2027 backup file.'));
  const data = emptyData(); let count = 0;
  for (const c of COLLS) {
    const m = j.data[c]; if (m === undefined) continue;
    if (typeof m !== 'object' || !m || Array.isArray(m)) throw new Error(T('The “{0}” section is damaged.', c));
    for (const [id, v] of Object.entries(m as Record<string, Record<string, unknown>>)) {
      if (!/^[\w.~:@+-]{1,120}$/.test(id) || typeof v !== 'object' || !v) throw new Error(T('The “{0}” section has a damaged record.', c));
      for (const [f, t] of Object.entries(SHAPE[c] ?? {})) { const x = v[f]; if (t === 'array' ? !Array.isArray(x) : typeof x !== t || x === null) throw new Error(T('A record in “{0}” is missing its {1}.', c, f)); }
      (data[c] as Record<string, unknown>)[id] = { createdAt: Date.now(), ...v, id }; if (c !== 'settings' && c !== 'badges') count++;
    }
  }
  return { data, images: j.images ?? {}, count, exportedAt: j.exportedAt };
}
export async function applyBackup(p: Parsed, merge: boolean) {
  await addPoint('Before import'); await importImages(p.images);
  Object.values(p.data.vision).forEach(v => { if (p.images[v.id]) delete v.assetId; });
  act().replaceAll(p.data, merge); void uploadPending();
}
