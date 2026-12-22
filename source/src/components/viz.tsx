import { useMemo, useState } from 'react';
import { Bar as RBar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDays, fmt, monthName, range, today, weekStart } from '../lib/dates';
import type { ISODate } from '../types';

const tick = { fill: 'var(--soft)', fontSize: 13 };
export interface Series { key: string; name: string; color: string }
type Row = Record<string, string | number | null>;
const Tip = ({ active, payload, label, f }: { active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: string; f: (n: number) => string }) => active && payload?.length ? <div className="rounded-2xl border border-line bg-card px-3 py-2 text-sm shadow-soft"><b>{label}</b>{payload.map(p => <div key={p.dataKey} className="flex items-center gap-2"><i className="size-2.5 rounded-full" style={{ background: p.color }} />{p.name}<b className="ml-auto pl-3">{f(p.value)}</b></div>)}</div> : null;
const Legend = ({ s }: { s: Series[] }) => s.length < 2 ? null : <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">{s.map(x => <span key={x.key} className="flex items-center gap-1.5"><i className="size-3 rounded-[4px]" style={{ background: x.color }} />{x.name}</span>)}</div>;
function Table({ rows, x, s, f }: { rows: Row[]; x: string; s: Series[]; f: (n: number) => string }) {
  return <details className="mt-2 text-sm"><summary className="cursor-pointer font-bold text-soft">Show as table</summary><div className="overflow-x-auto"><table className="mt-2 w-full text-left"><thead><tr><th className="py-1 pr-3"> </th>{s.map(k => <th key={k.key} className="pr-3 text-right">{k.name}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line"><td className="py-1 pr-3">{r[x]}</td>{s.map(k => <td key={k.key} className="pr-3 text-right tabular-nums">{r[k.key] === null ? '–' : f(Number(r[k.key]))}</td>)}</tr>)}</tbody></table></div></details>;
}
export function Bars({ rows, x, s, stacked, f = String, h = 230 }: { rows: Row[]; x: string; s: Series[]; stacked?: boolean; f?: (n: number) => string; h?: number }) {
  return <div><Legend s={s} /><ResponsiveContainer width="100%" height={h}><BarChart data={rows} margin={{ top: 6, right: 4, left: -14, bottom: 0 }} barGap={2} barCategoryGap="24%"><CartesianGrid vertical={false} stroke="var(--grid)" /><XAxis dataKey={x} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--grid)' }} /><YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={54} />
    <Tooltip cursor={{ fill: 'var(--tint)' }} content={<Tip f={f} />} />{s.map((k, i) => <RBar key={k.key} dataKey={k.key} name={k.name} fill={k.color} stackId={stacked ? 'a' : undefined} stroke="var(--card)" strokeWidth={stacked ? 2 : 0} maxBarSize={30} radius={!stacked || i === s.length - 1 ? [5, 5, 0, 0] : 0} />)}</BarChart></ResponsiveContainer><Table {...{ rows, x, s, f }} /></div>;
}
export function Lines({ rows, x, s, f = String, h = 230, max }: { rows: Row[]; x: string; s: Series[]; f?: (n: number) => string; h?: number; max?: number }) {
  return <div><Legend s={s} /><ResponsiveContainer width="100%" height={h}><LineChart data={rows} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--grid)" /><XAxis dataKey={x} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--grid)' }} minTickGap={18} /><YAxis tick={tick} tickLine={false} axisLine={false} width={54} domain={[0, max ?? 'auto']} allowDecimals={false} />
    <Tooltip cursor={{ stroke: 'var(--soft)', strokeDasharray: '3 4' }} content={<Tip f={f} />} />{s.map(k => <Line key={k.key} type="monotone" dataKey={k.key} name={k.name} stroke={k.color} strokeWidth={2.5} dot={rows.length < 15 ? { r: 4, fill: k.color, stroke: 'var(--card)', strokeWidth: 2 } : false} activeDot={{ r: 6 }} connectNulls />)}</LineChart></ResponsiveContainer><Table {...{ rows, x, s, f }} /></div>;
}

/** One square per day, weeks as columns, like a contribution graph. value: 0 to 1, or null when nothing was due. */
export function Heatmap({ from, to, value, label, color = 'var(--accent)' }: { from: ISODate; to: ISODate; value: (d: ISODate) => number | null; label: (d: ISODate) => string; color?: string }) {
  const [hit, setHit] = useState<ISODate | null>(null), t = today();
  const weeks = useMemo(() => { const out: ISODate[] = []; for (let w = weekStart(from); w <= to; w = addDays(w, 7)) out.push(w); return out; }, [from, to]);
  let prev = '';
  return <div><div className="overflow-x-auto pb-2"><div className="flex w-max gap-[3px]"><div className="sticky left-0 mr-1 grid grid-rows-[18px_repeat(7,15px)] gap-[3px] bg-card pr-1 text-[13px] leading-[15px] text-soft"><span />{['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => <span key={i}>{d}</span>)}</div>
    {weeks.map(w => { const m = monthName(w.slice(0, 7), true), show = m !== prev; prev = m; return <div key={w} className="grid grid-rows-[18px_repeat(7,15px)] gap-[3px]"><span className="w-[15px] overflow-visible whitespace-nowrap text-[13px] leading-4 text-soft">{show ? m : ''}</span>
      {range(w, addDays(w, 6)).map(d => { if (d < from || d > to) return <span key={d} />; const v = value(d); return <span key={d} onMouseEnter={() => setHit(d)} onClick={() => setHit(d)} title={`${fmt(d)} · ${label(d)}`} className="size-[15px] rounded-[4px]" style={{ background: v ? `color-mix(in oklab, ${color} ${Math.round(25 + v * 75)}%, var(--card))` : 'var(--grid)', opacity: d > t ? .45 : 1, outline: d === t ? '2px solid var(--ink)' : undefined }} />; })}</div>; })}</div></div>
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-soft"><span aria-live="polite">{hit ? <><b className="text-ink">{fmt(hit, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b> · {label(hit)}</> : 'Point at a day to see it.'}</span><span className="flex items-center gap-1">Less{[0, .1, .4, .7, 1].map(v => <i key={v} className="size-3.5 rounded-[4px]" style={{ background: v ? `color-mix(in oklab, ${color} ${25 + v * 75}%, var(--card))` : 'var(--grid)' }} />)}More</span></div></div>;
}
