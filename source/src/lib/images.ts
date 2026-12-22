import { act, kvGet, kvSet } from './store';
import { use } from './claude';
/** Pictures: a shrunk copy stays on this device; inside Claude it is also uploaded so other devices see it. */
const urls = new Map<string, string>();
export async function shrink(file: File): Promise<{ blob: Blob; ratio: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.84));
    if (!blob) throw new Error('encode');
    return { blob, ratio: c.width / c.height };
  } finally { URL.revokeObjectURL(url); }
}
export async function saveImage(id: string, blob: Blob) {
  const old = urls.get(id); if (old) URL.revokeObjectURL(old);
  urls.set(id, URL.createObjectURL(blob));
  const ok = await kvSet('img:' + id, blob);
  void upload(id, blob);
  return ok;
}
async function upload(id: string, blob: Blob) {
  const assets = await use('assets'); if (!assets) return;
  try { const r = await assets.upload(blob); if (act().data.vision[id]) act().patch('vision', id, { assetId: r.id }); } catch { /* stays on this device; tried again next visit */ }
}
export async function imageUrl(id: string, assetId?: string): Promise<string | null> {
  if (urls.has(id)) return urls.get(id)!;
  const b = await kvGet<Blob>('img:' + id);
  if (b) { const u = URL.createObjectURL(b); urls.set(id, u); return u; }
  return assetId ? '/_blob/' + assetId : null;
}
export async function uploadPending() {
  for (const v of Object.values(act().data.vision)) if (v.kind === 'image' && !v.assetId) { const b = await kvGet<Blob>('img:' + v.id); if (b) await upload(v.id, b); }
}
const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b); });
export async function exportImages() {
  const out: Record<string, string> = {};
  for (const v of Object.values(act().data.vision)) if (v.kind === 'image') {
    let b = await kvGet<Blob>('img:' + v.id);
    if (!b && v.assetId) try { const r = await fetch('/_blob/' + v.assetId); if (r.ok) b = await r.blob(); } catch { /* not reachable */ }
    if (b) out[v.id] = await toDataUrl(b);
  }
  return out;
}
export async function importImages(m: Record<string, string>) {
  for (const [id, s] of Object.entries(m)) {
    const hit = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/.exec(s); if (!hit) continue;
    const bin = atob(hit[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    await kvSet('img:' + id, new Blob([a], { type: hit[1] })); urls.delete(id);
  }
}
