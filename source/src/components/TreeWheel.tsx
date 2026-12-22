import { memo, useId, type ReactNode } from 'react';
import { TREES, leafDate } from '../lib/trees';
import { fmt, today } from '../lib/dates';
import type { ISODate } from '../types';

const N = 13, SEG = 360 / N, C = 500;
const at = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [+(C + r * Math.cos(a)).toFixed(1), +(C + r * Math.sin(a)).toFixed(1)]; };
const wedge = (r0: number, r1: number, a: number, b: number) => { const [x0, y0] = at(r1, a), [x1, y1] = at(r1, b), [x2, y2] = at(r0, b), [x3, y3] = at(r0, a); return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`; };

/** The year as one round tree: 13 branches (months), 4 twigs each (weeks), 7 leaves a twig (days). */
export const TreeWheel = memo(function TreeWheel({ start, value, selected, onSelect, center, children }: { start: ISODate; value: (d: ISODate) => number; selected?: number; onSelect: (n: number) => void; center: [string, string]; children?: ReactNode }) {
  const id = useId().replace(/:/g, ''), t = today(), party = leafDate(start, 14, 1);
  return <svg viewBox="0 0 1000 1000" className="block h-auto w-full select-none" role="group" aria-label="Tree of the year: 13 months with 28 leaves each">
    <defs><radialGradient id={id + 'g'}><stop offset="0" stopColor="light-dark(#fffdf6,#4b3d70)" /><stop offset="1" stopColor="light-dark(#fbf3ff,#2c2347)" /></radialGradient>
      <radialGradient id={id + 't'} cx=".4" cy=".35"><stop offset="0" stopColor="#d9a77c" /><stop offset="1" stopColor="#a26f51" /></radialGradient></defs>
    <circle cx={C} cy={C} r="492" fill={`url(#${id}g)`} />
    {TREES.map((m, i) => {
      const a0 = i * SEG, sel = selected === m.n;
      const flip = a0 + SEG / 2 > 95 && a0 + SEG / 2 < 265, r = flip ? 473 : 459, [p0, q0] = at(r, flip ? a0 + SEG : a0), [p1, q1] = at(r, flip ? a0 : a0 + SEG);
      return <g key={m.id} role="button" tabIndex={0} aria-label={`${m.name} month, ${fmt(leafDate(start, m.n, 1))} to ${fmt(leafDate(start, m.n, 28))}`} aria-pressed={sel} onClick={() => onSelect(m.n)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(m.n); } }} className="cursor-pointer outline-none [&:focus-visible>path:first-child]:stroke-[var(--accent)] [&:hover>path:first-child]:opacity-60">
        <path d={wedge(120, 444, a0 + .4, a0 + SEG - .4)} fill={m.leaf} opacity={sel ? .42 : i % 2 ? .16 : .24} strokeWidth="6" />
        <path d={wedge(448, 490, a0 + .5, a0 + SEG - .5)} fill={sel ? m.bloom : m.leaf} />
        <path id={`${id}n${i}`} d={`M${p0} ${q0}A${r} ${r} 0 0 ${flip ? 0 : 1} ${p1} ${q1}`} fill="none" />
        <text fontSize="25" fontWeight="800" textAnchor="middle" fill={sel ? '#fff' : '#2d2342'} fontFamily="Nunito, sans-serif"><textPath href={`#${id}n${i}`} startOffset="50%">{m.name}</textPath></text>
        {[0, 1, 2, 3].map(w => {
          const ang = a0 + SEG * (.14 + w * .24), [x0, y0] = at(112, a0 + SEG / 2), [x1, y1] = at(200, a0 + SEG * (.3 + w * .133)), [x2, y2] = at(424, ang);
          return <g key={w}><path d={`M${x0} ${y0}Q${x1} ${y1} ${x2} ${y2}`} fill="none" stroke="light-dark(#b98b6c,#a98370)" strokeWidth={w === 1 || w === 2 ? 4 : 3} strokeLinecap="round" />
            {Array.from({ length: 7 }, (_, k) => {
              const day = w * 7 + k + 1, d = leafDate(start, m.n, day), v = value(d), q = .34 + k * .108, u = 1 - q;
              const x = u * u * x0 + 2 * u * q * x1 + q * q * x2, y = u * u * y0 + 2 * u * q * y1 + q * q * y2;
              const dir = Math.atan2(y2 - y1, x2 - x1) * 57.3 + 90 + (k % 2 ? 38 : -38), s = (.46 + k * .075) * (v > 0 ? 1.18 : 1);
              const past = d < t;
              return <path key={k} d="M0 0C-17-13-17-34 0-50 17-34 17-13 0 0Z" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${dir.toFixed(0)}) scale(${s})`} className={d === t ? 'today-leaf' : undefined}
                fill={v > 0 ? m.bloom : d === t ? 'light-dark(#fff,#fff)' : m.leaf} fillOpacity={v > 0 ? .45 + v * .55 : d === t ? 1 : past ? .1 : .26} stroke={d === t ? 'var(--accent)' : m.bloom} strokeWidth={d === t ? 8 : 2.5} strokeOpacity={v > 0 || d === t ? 1 : .5} strokeDasharray={past && !v ? '6 6' : undefined}>
                <title>{`${m.name}, day ${day} · ${fmt(d)}${v > 0 ? ' · marked' : ''}`}</title></path>;
            })}</g>;
        })}
      </g>;
    })}
    <circle cx={C} cy={C} r="118" fill={`url(#${id}t)`} />{[98, 78].map(r => <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#7d5139" strokeOpacity=".35" strokeWidth="3" />)}
    <circle cx={C} cy={C} r="80" fill="#fff6e6" /><text x={C} y={C + 8} textAnchor="middle" fontFamily="Fraunces, serif" fontWeight="600" fontSize={center[0].length > 4 ? 40 : 58} fill="#4a2e1f">{center[0]}</text><text x={C} y={C + 40} textAnchor="middle" fontWeight="700" fontSize="21" fill="#6b4632" fontFamily="Nunito, sans-serif">{center[1]}</text>
    <g transform="translate(500 22)"><title>{`Day 365 · ${fmt(party)} · a day to celebrate`}</title><path d="M0-20 6-6 21-5 9 5 13 20 0 12-13 20-9 5-21-5-6-6Z" fill={t >= party ? '#f2b632' : '#ffe39a'} stroke="#b98a16" strokeWidth="2.5" strokeLinejoin="round" /></g>
    {children}</svg>;
});
