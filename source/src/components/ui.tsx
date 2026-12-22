import { T } from '../lib/i18n';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, X } from 'lucide-react';
import { dayName } from '../lib/dates';
import type { CategoryKind, Priority } from '../types';
import { act, fresh, useAll } from '../lib/store';

export const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(' ');
export const SWATCHES = ['#a992ea', '#c39be6', '#f29ab8', '#ef8f8f', '#f3ab7a', '#f5cf74', '#a9d98b', '#7fd0c4', '#8ccbd9', '#8fb8f0'];
const EMOJI = '🌱 🌿 🌸 🌻 🌙 ☀️ ⭐ ✨ 💜 💪 🧘 🏃 🚶 🏋️ 🚴 🏊 💧 🍎 🥗 😴 📚 📖 ✍️ 🎓 🧠 🗣️ ♟️ 🎨 🎵 🎸 💻 💼 📈 💰 🏦 🏠 🧹 🍳 🛒 ✈️ 🌍 📷 🎁 👪 💑 🐾 🙏 🎯 🚀 🏆 🔥 ⏰ 📵 🚭'.split(' ');

export function Btn({ kind = 'soft', small, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'soft' | 'ghost' | 'danger'; small?: boolean }) {
  return <button type="button" {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-full font-bold transition active:scale-[.97] whitespace-nowrap', small ? 'min-h-9 px-3.5 text-sm' : 'min-h-11 px-5',
    kind === 'main' && 'bg-accent text-onaccent shadow-soft hover:brightness-110', kind === 'soft' && 'bg-tint text-text hover:brightness-95 dark:hover:brightness-125',
    kind === 'ghost' && 'text-soft hover:bg-tint hover:text-ink', kind === 'danger' && 'bg-[var(--bad)] text-white dark:text-[#2a1020] hover:brightness-110', className)} />;
}
export function IconBtn({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('grid size-10 shrink-0 place-items-center rounded-full text-soft transition hover:bg-tint hover:text-ink', className)} />;
}
export const Card = ({ className, children, ...p }: { className?: string; children: ReactNode; style?: React.CSSProperties; id?: string }) => <section {...p} className={cx('card p-5', className)}>{children}</section>;
export const H2 = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-[22px]">{children}</h2>{right}</div>;

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (a: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return <div className="flex flex-col gap-1.5"><label htmlFor={id} className="text-sm font-bold">{label}</label>{children({ id, 'aria-invalid': !!error || undefined, 'aria-describedby': error || hint ? id + 'h' : undefined })}{(error || hint) && <p id={id + 'h'} className={cx('text-sm', error ? 'font-bold text-[var(--bad)]' : 'text-soft')}>{error || hint}</p>}</div>;
}
type F = { label: string; error?: string; hint?: string };
export const Input = ({ label, error, hint, className, ...p }: F & InputHTMLAttributes<HTMLInputElement>) => <Field {...{ label, error, hint }}>{a => <input {...a} {...p} className={cx('field', className)} />}</Field>;
export const Area = ({ label, error, hint, ...p }: F & TextareaHTMLAttributes<HTMLTextAreaElement>) => <Field {...{ label, error, hint }}>{a => <textarea {...a} {...p} className="field" />}</Field>;
export const Select = ({ label, error, hint, children, ...p }: F & SelectHTMLAttributes<HTMLSelectElement>) => <Field {...{ label, error, hint }}>{a => <select {...a} {...p} className="field">{children}</select>}</Field>;

/** Saves while you type, after a short pause and again on blur. */
export function AutoArea({ label, value, onSave, placeholder, rows }: { label: string; value: string; onSave: (v: string) => void; placeholder?: string; rows?: number }) {
  const [v, setV] = useState(value), t = useRef(0), typed = useRef(false), save = useRef(onSave), latest = useRef(v);
  save.current = onSave; latest.current = v;
  useEffect(() => { if (!typed.current) setV(value); }, [value]);
  const flush = () => { clearTimeout(t.current); if (typed.current) { typed.current = false; save.current(latest.current); } };
  useEffect(() => () => flush(), []);
  return <Area label={label} value={v} rows={rows} placeholder={placeholder} onBlur={flush} onChange={e => { typed.current = true; latest.current = e.target.value; setV(e.target.value); clearTimeout(t.current); t.current = window.setTimeout(flush, 600); }} />;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  // A portal keeps a dialog opened from a form out of that form's markup.
  return createPortal(<dialog ref={ref} aria-label={title} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === ref.current) onClose(); }}
    className={cx('rise m-auto max-h-[92dvh] w-[calc(100vw-24px)] overflow-y-auto rounded-[28px] border border-line bg-card p-0 text-ink shadow-soft', wide ? 'max-w-3xl' : 'max-w-xl')}><div className="p-5 sm:p-7"><div className="mb-5 flex items-start justify-between gap-3"><h2 className="text-[26px]">{title}</h2><IconBtn label={T('Close')} onClick={onClose}><X size={20} /></IconBtn></div>{children}</div></dialog>, document.body);
}
export function FormFoot({ onCancel, save = T('Save'), extra }: { onCancel: () => void; save?: string; extra?: ReactNode }) {
  return <div className="mt-2 flex flex-wrap items-center justify-end gap-2">{extra}<span className="flex-1" /><Btn kind="ghost" onClick={onCancel}>{T('Cancel')}</Btn><Btn kind="main" type="submit">{save}</Btn></div>;
}
export const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => <form noValidate className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); e.stopPropagation(); onSubmit(); }}>{children}</form>;
export function Confirm({ title, text, yes, onYes, onClose }: { title: string; text: ReactNode; yes: string; onYes: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose}><div className="text-soft">{text}</div><div className="mt-6 flex justify-end gap-2"><Btn kind="ghost" onClick={onClose}>{T('Cancel')}</Btn><Btn kind="danger" onClick={() => { onYes(); onClose(); }}>{yes}</Btn></div></Modal>;
}

export function Bar({ value, color, h = 10, label }: { value: number; color?: string; h?: number; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return <div role="progressbar" aria-label={label ?? T('Progress')} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className="w-full overflow-hidden rounded-full bg-tint" style={{ height: h, background: color ? `color-mix(in oklab, ${color} 24%, var(--card))` : undefined }}><div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${v}%`, background: color ?? 'var(--accent)' }} /></div>;
}
export function Ring({ value, size = 92, color = 'var(--accent)', children }: { value: number; size?: number; color?: string; children?: ReactNode }) {
  const r = 42, c = 2 * Math.PI * r;
  return <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}><svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="50" cy="50" r={r} fill="none" stroke={`color-mix(in oklab, ${color} 22%, var(--card))`} strokeWidth="11" />{value > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} style={{ transition: 'stroke-dashoffset .8s' }} />}</svg><div className="relative text-center font-display text-lg font-semibold leading-tight">{children}</div></div>;
}
export function Tick({ on, onClick, label, color = 'var(--accent)', size = 30, disabled }: { on: boolean; onClick: () => void; label: string; color?: string; size?: number; disabled?: boolean }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full"><span className={cx('grid place-items-center rounded-full border-2 transition', on && 'pop')} style={{ width: size, height: size, borderColor: on ? color : `color-mix(in oklab, ${color} 60%, var(--line))`, background: on ? color : 'transparent' }}>{on && <Check size={size * .6} strokeWidth={3.5} color="#2d2342" className={color.startsWith('var') ? '[stroke:var(--onaccent)]' : ''} />}</span></button>;
}
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string }) {
  return <div role="group" aria-label={label} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-tint p-1">{items.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className={cx('min-h-9 shrink-0 rounded-full px-4 text-sm font-bold transition', k === value ? 'bg-card text-ink shadow-soft' : 'text-soft hover:text-ink')}>{l}</button>)}</div>;
}
export const Pill = ({ children, color }: { children: ReactNode; color?: string }) => <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold" style={{ background: color ? `color-mix(in oklab, ${color} 32%, var(--card))` : 'var(--tint)' }}>{children}</span>;
export const PRIO: Record<Priority, [string, string]> = { high: ['High', '#ef8f8f'], medium: ['Medium', '#f5cf74'], low: ['Low', '#8ccbd9'] };
export const PrioPill = ({ p }: { p: Priority }) => <Pill color={PRIO[p][1]}>{T(PRIO[p][0])}</Pill>;
export const PrioSelect = ({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) => <Select label={T('Priority')} value={value} onChange={e => onChange(e.target.value as Priority)}>{Object.entries(PRIO).map(([k, v]) => <option key={k} value={k}>{T(v[0])}</option>)}</Select>;

export function EmojiPick({ value, onChange, label = T('Icon') }: { value: string; onChange: (e: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return <div className="flex flex-col gap-1.5"><span className="text-sm font-bold">{label}</span><button type="button" aria-expanded={open} aria-label={T('{0}: {1}. Change', label, value)} onClick={() => setOpen(!open)} className="field grid !w-16 place-items-center text-2xl">{value}</button>{open && <div className="rounded-2xl border border-line bg-bg p-2"><div className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))]">{EMOJI.map(e => <button key={e} type="button" aria-label={e} onClick={() => { onChange(e); setOpen(false); }} className="grid size-10 place-items-center rounded-xl text-xl hover:bg-tint">{e}</button>)}</div><input className="field mt-2" aria-label={T('Type any emoji')} placeholder={T('Or type any emoji')} maxLength={8} onChange={e => e.target.value.trim() && onChange(e.target.value.trim())} /></div>}</div>;
}
export function ColorPick({ value, onChange, label = T('Colour') }: { value: string; onChange: (c: string) => void; label?: string }) {
  return <div className="flex flex-col gap-1.5"><span className="text-sm font-bold">{label}</span><div className="flex flex-wrap items-center gap-1.5">{SWATCHES.map(c => <button key={c} type="button" aria-label={T('Colour {0}', c)} aria-pressed={c === value} onClick={() => onChange(c)} className="grid size-9 place-items-center rounded-full border-2 border-card transition hover:scale-110" style={{ background: c, boxShadow: c === value ? '0 0 0 3px var(--accent)' : 'none' }}>{c === value && <Check size={16} color="#2d2342" strokeWidth={3} />}</button>)}<input type="color" aria-label={T('Any other colour')} value={value} onChange={e => onChange(e.target.value)} className="size-9 cursor-pointer rounded-full border border-line bg-card p-1" /></div></div>;
}
export function DayPick({ value, onChange, error }: { value: number[]; onChange: (d: number[]) => void; error?: string }) {
  return <div className="flex flex-col gap-1.5"><span className="text-sm font-bold">{T('Days')}</span><div className="flex flex-wrap gap-1.5">{[1, 2, 3, 4, 5, 6, 0].map(d => { const on = value.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== d) : [...value, d])} className={cx('h-11 min-w-12 flex-1 rounded-2xl text-sm font-bold transition', on ? 'bg-accent text-onaccent' : 'bg-tint text-soft')}>{dayName(d)}</button>; })}</div>{error && <p className="text-sm font-bold text-[var(--bad)]">{error}</p>}</div>;
}

/** Choose a category, or make a new one without leaving the form. */
export function CategoryPick({ kind, value, onChange }: { kind: CategoryKind; value?: string; onChange: (id?: string) => void }) {
  const cats = useAll('categories').filter(c => c.kind === kind), [adding, setAdding] = useState(false);
  return <div className="flex flex-col gap-1.5"><span className="text-sm font-bold">{T('Category')}</span><div className="flex flex-wrap gap-1.5">{cats.map(c => <button key={c.id} type="button" aria-pressed={c.id === value} onClick={() => onChange(c.id === value ? undefined : c.id)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold" style={{ borderColor: c.id === value ? 'var(--accent)' : 'transparent', background: `color-mix(in oklab, ${c.color} 30%, var(--card))` }}><span>{c.emoji}</span>{c.name}</button>)}<Btn small kind="ghost" className="border-2 border-dashed border-line !min-h-10" onClick={() => setAdding(true)}><Plus size={16} />{T('New category')}</Btn></div>{adding && <CategoryForm kind={kind} onClose={() => setAdding(false)} onSaved={id => { onChange(id); setAdding(false); }} />}</div>;
}
export function CategoryForm({ kind, id, onClose, onSaved }: { kind: CategoryKind; id?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const old = id ? act().data.categories[id] : undefined;
  const [name, setName] = useState(old?.name ?? ''), [emoji, setEmoji] = useState(old?.emoji ?? '🌱'), [color, setColor] = useState(old?.color ?? SWATCHES[0]), [err, setErr] = useState('');
  return <Modal title={old ? T('Edit category') : T('New category')} onClose={onClose}><Form onSubmit={() => {
    const n = name.trim(); if (!n) return setErr(T('Give the category a name.'));
    if (Object.values(act().data.categories).some(c => c.kind === kind && c.id !== id && c.name.toLowerCase() === n.toLowerCase())) return setErr(T('You already have a category with this name.'));
    const c = old ? { ...old, name: n, emoji, color } : fresh({ kind, name: n, emoji, color }); act().put('categories', c); onSaved ? onSaved(c.id) : onClose();
  }}><Input label={T('Name')} autoFocus value={name} error={err} maxLength={40} onChange={e => { setName(e.target.value); setErr(''); }} /><div className="flex flex-wrap gap-5"><EmojiPick value={emoji} onChange={setEmoji} /><ColorPick value={color} onChange={setColor} /></div><FormFoot onCancel={onClose} /></Form></Modal>;
}
export function CategoryManager({ kinds, onClose }: { kinds: CategoryKind[]; onClose: () => void }) {
  const cats = useAll('categories'), [form, setForm] = useState<{ kind: CategoryKind; id?: string } | null>(null);
  const NAMES: Record<CategoryKind, string> = { goal: T('Goal categories'), expense: T('Expense categories'), income: T('Income categories'), vision: T('Vision board categories') };
  return <Modal title={T('Categories')} onClose={onClose}>{kinds.map(k => <div key={k} className="mb-6"><H2 right={<Btn small onClick={() => setForm({ kind: k })}><Plus size={16} />{T('Add')}</Btn>}>{NAMES[k]}</H2>{cats.filter(c => c.kind === k).map(c => <div key={c.id} className="flex items-center gap-3 border-t border-line py-2"><span className="grid size-10 place-items-center rounded-2xl text-xl" style={{ background: c.color }}>{c.emoji}</span><b className="flex-1 break-words">{c.name}</b><Btn small kind="ghost" onClick={() => setForm({ kind: k, id: c.id })}>{T('Edit')}</Btn><Btn small kind="ghost" onClick={() => act().del('categories', c.id, T('Category'))}>{T('Delete')}</Btn></div>)}{!cats.some(c => c.kind === k) && <p className="text-soft">{T('None yet. Add the ones that fit your life.')}</p>}</div>)}{form && <CategoryForm {...form} onClose={() => setForm(null)} />}</Modal>;
}

/** Drawn empty state: a pot whose sprout waits for the first entry. */
export function Empty({ title, text, action, color = '#a992ea' }: { title: string; text: string; action?: ReactNode; color?: string }) {
  return <div className="card rise flex flex-col items-center gap-3 px-6 py-10 text-center"><svg viewBox="0 0 160 130" className="h-32" aria-hidden><ellipse cx="80" cy="120" rx="52" ry="7" fill="var(--line)" /><path d="M80 78C80 58 79 48 82 34" stroke="#6fae7d" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M81 52C62 52 52 42 50 27c18 0 30 8 31 25Z" fill="#a9d98b" /><path d="M82 42c2-18 14-27 33-28 0 18-12 29-33 28Z" fill="#83cfa0" /><path d="M44 76h72l-9 40a7 7 0 0 1-7 5H60a7 7 0 0 1-7-5Z" fill={color} /><path d="M92 76h24l-9 40a7 7 0 0 1-7 5H84c6-14 9-30 8-45Z" fill="#2d2342" opacity=".1" /><rect x="38" y="68" width="84" height="15" rx="7.5" fill={color} /><rect x="38" y="68" width="84" height="6" rx="3" fill="#fff" opacity=".35" /></svg><h2 className="text-2xl">{title}</h2><p className="max-w-md text-soft">{text}</p>{action}</div>;
}
export const SECTIONS = { goals: ['#f9cfe0', '#54293f'], habits: ['#c9efd9', '#1d4736'], routines: ['#ffd9bd', '#533121'], planner: ['#cfe1fb', '#213c63'], money: ['#fbe7a9', '#4e4013'], study: ['#c5e9f0', '#1b434e'], vision: ['#ecd3f7', '#472a58'], journal: ['#dcd3fa', '#362a63'], wins: ['#ffe0b0', '#543a17'], tree: ['#d8ecc4', '#2b4522'], setup: ['#e3dcf3', '#37304d'] } as const;
export type Section = keyof typeof SECTIONS;
export function PageHead({ s, title, sub, children }: { s: Section; title: string; sub: string; children?: ReactNode }) {
  const [l, d] = SECTIONS[s];
  return <header className="relative -mx-4 mb-6 overflow-hidden px-4 pb-7 pt-8 sm:-mx-8 sm:px-8 lg:pt-10" style={{ background: `light-dark(linear-gradient(105deg, ${l}, color-mix(in oklab, ${l} 60%, #fff)), linear-gradient(105deg, ${d}, color-mix(in oklab, ${d} 65%, #1b1629)))` }}><svg viewBox="0 0 300 180" aria-hidden className="pointer-events-none absolute -bottom-6 right-0 h-[130%] opacity-60 dark:opacity-25"><g fill="none" stroke={`color-mix(in oklab, ${l} 70%, #2d2342)`} strokeWidth="4" strokeLinecap="round" opacity=".45"><path d="M300 175C230 165 170 130 120 60M205 143c-3-28 6-52 24-72M165 112c-22 2-42-2-60-14" /></g>{[[120, 58, -40], [229, 70, 35], [104, 97, -100], [150, 92, -5], [186, 128, 200], [212, 104, 70], [250, 158, -20], [262, 163, 190]].map(([x, y, r], i) => <path key={i} d="M0 0C-15-12-15-32 0-46 15-32 15-12 0 0Z" transform={`translate(${x} ${y}) rotate(${r})`} fill={i % 2 ? l : '#fff'} stroke={`color-mix(in oklab, ${l} 70%, #2d2342)`} strokeOpacity=".35" strokeWidth="2" />)}</svg><div className="relative flex flex-wrap items-end justify-between gap-4"><div className="max-w-xl"><h1 className="text-[clamp(32px,5vw,46px)]">{title}</h1><p className="mt-2 text-[17px]">{sub}</p></div><div className="flex flex-wrap gap-2">{children}</div></div></header>;
}
export const Stat = ({ label, value, note, color }: { label: string; value: ReactNode; note?: ReactNode; color: string }) => <div className="rounded-3xl p-4" style={{ background: `light-dark(color-mix(in oklab, ${color} 42%, #fff), color-mix(in oklab, ${color} 26%, var(--card)))` }}><div className="text-sm font-bold">{label}</div><div className="mt-1 font-display text-[32px] font-semibold leading-none">{value}</div>{note && <div className="mt-1.5 text-sm">{note}</div>}</div>;
/** Text that turns into an editable line when clicked. Saves on Enter or when you leave it. */
export function InlineText({ value, onSave, label, className }: { value: string; onSave: (v: string) => void; label: string; className?: string }) {
  return <input key={value} aria-label={T('Edit {0}', label)} title={T('Click to edit')} defaultValue={value} className={cx('min-h-9 w-full rounded-lg border border-transparent bg-transparent px-1.5 hover:border-line focus:bg-card', className)} onBlur={e => { const v = e.target.value.trim(); if (v && v !== value) onSave(v); else e.target.value = value; }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />;
}
