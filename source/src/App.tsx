import { setLang, T } from './lib/i18n';
import { LangSwitch } from './components/LangSwitch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Clapperboard, CloudOff, Home, Images, ListChecks, Menu, NotebookPen, Repeat, Settings2, SquareCheckBig, Target, TreeDeciduous, Trophy, Wallet, X } from 'lucide-react';
import { act, useSettings, useStore } from './lib/store';
import { BADGES } from './lib/badges';
import { chain } from './lib/stats';
import { today } from './lib/dates';
import { uploadPending } from './lib/images';
import { cx, IconBtn } from './components/ui';
import Dashboard from './pages/Dashboard';
import TreePage from './pages/TreePage';
import Goals, { GoalDetail } from './pages/Goals';
import Habits from './pages/Habits';
import Routines from './pages/Routines';
import Planner from './pages/Planner';
import Todo from './pages/Todo';
import Money from './pages/Money';
import StudyPage, { StudyDetail } from './pages/StudyPage';
import Vision from './pages/Vision';
import Journal from './pages/Journal';
import Episaro from './pages/Episaro';
import Wins from './pages/Wins';
import Setup from './pages/Setup';

export const go = (to: string) => { if (location.hash !== '#' + to) location.hash = to; };
const NAV: [string, string, typeof Home][] = [['home', 'Home', Home], ['tree', 'Life tree', TreeDeciduous], ['goals', 'Goals', Target], ['habits', 'Habits', Repeat], ['routines', 'Routines', ListChecks], ['todo', 'To-do', SquareCheckBig], ['planner', 'Planner', CalendarDays], ['money', 'Money', Wallet], ['study', 'Study', BookOpen], ['vision', 'Vision board', Images], ['journal', 'Journal', NotebookPen], ['episaro', 'Episaro', Clapperboard], ['wins', 'Achievements', Trophy], ['setup', 'Setup', Settings2]];

function useRoute() { const [h, set] = useState(location.hash.slice(1)); useEffect(() => { const f = () => set(location.hash.slice(1)); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); const i = h.indexOf('-'); return i < 0 ? [h || 'home', ''] : [h.slice(0, i), h.slice(i + 1)]; }
function useTheme() {
  const s = useSettings();
  useEffect(() => {
    const r = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const f = () => { const host = r.dataset.theme, dark = s.mode === 'dark' || (s.mode === 'auto' && (host ? host === 'dark' : mq.matches)); r.dataset.mode = dark ? 'dark' : 'light'; r.dataset.themeName = s.theme; r.style.setProperty('--accent', dark ? `color-mix(in oklab, ${s.accent} 72%, #fff)` : s.accent); const n = parseInt(s.accent.slice(1), 16), l = (n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11; r.style.setProperty('--onaccent', dark || l > 150 ? '#21173a' : '#fff'); };
    f(); mq.addEventListener('change', f); const mo = new MutationObserver(f); mo.observe(r, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { mq.removeEventListener('change', f); mo.disconnect(); };
  }, [s.accent, s.mode, s.theme]);
}
/** Gives a badge the first time its real condition is met. */
function useBadges() {
  const data = useStore(s => s.data), sync = useStore(s => s.sync), ready = useStore(s => s.ready);
  useEffect(() => { if (!ready || sync === 'connecting') return; const t = setTimeout(() => { const d = act().data, won = BADGES.filter(b => !d.badges[b.id] && b.value(d) >= b.goal); BADGES.filter(b => d.badges[b.id]?.on === today() && b.value(d) < b.goal).forEach(b => act().del('badges', b.id)); won.forEach(b => act().put('badges', { id: b.id, createdAt: Date.now(), on: today() })); if (won.length) act().celebrate(won.length === 1 ? T('New badge: {0}', T(won[0].name)) : T('{0} new badges', won.length)); }, 1300); return () => clearTimeout(t); }, [data, sync, ready]);
}
function Falling() {
  const n = useStore(s => s.party), [on, setOn] = useState(0);
  useEffect(() => { if (!n) return; setOn(n); const t = setTimeout(() => setOn(0), 3600); return () => clearTimeout(t); }, [n]);
  if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const c = ['#a992ea', '#f29ab8', '#a9d98b', '#f5cf74', '#8fb8f0', '#f3ab7a'];
  return <div key={on} aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">{Array.from({ length: 34 }, (_, i) => <svg key={i} viewBox="-20 -52 40 54" className="absolute top-0" style={{ left: `${(i * 37) % 100}%`, width: 16 + (i % 4) * 6, animation: `fall ${2 + (i % 5) * .28}s ${(i % 7) * .09}s cubic-bezier(.3,.2,.7,1) both`, ['--dx' as string]: `${((i * 53) % 160) - 80}px`, ['--rot' as string]: `${(i * 97) % 720}deg` }}><path d="M0 0C-17-13-17-34 0-50 17-34 17-13 0 0Z" fill={c[i % 6]} /></svg>)}</div>;
}
function Toasts() {
  const ts = useStore(s => s.toasts);
  return <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md flex-col gap-2 lg:bottom-6">{ts.map(t => <div key={t.id} className="rise flex items-center gap-3 rounded-2xl bg-[#2d2342] px-4 py-2.5 font-bold text-white shadow-lg"><span className="flex-1">{t.text}</span>{t.undo && <button type="button" className="min-h-9 rounded-full bg-white/15 px-4 hover:bg-white/25" onClick={() => { t.undo!(); act().dropToast(t.id); }}>{T('Undo')}</button>}<button type="button" aria-label={T('Dismiss')} className="grid size-9 place-items-center" onClick={() => act().dropToast(t.id)}><X size={17} /></button></div>)}</div>;
}
export default function App() {
  const [page, id] = useRoute(), [more, setMore] = useState(false), data = useStore(s => s.data), sync = useStore(s => s.sync), ok = useStore(s => s.storageOk), ch = useMemo(() => chain(data), [data]), main = useRef<HTMLElement>(null), sheet = useRef<HTMLDialogElement>(null), [, tick] = useState(today());
  const lang = useSettings().lang; setLang(lang); // set before anything below draws
  useTheme(); useBadges();
  useEffect(() => { main.current?.scrollTo(0, 0); setMore(false); }, [page, id]);
  useEffect(() => { if (more) sheet.current?.showModal(); else sheet.current?.close(); }, [more]);
  useEffect(() => { const i = setInterval(() => tick(today()), 30000); return () => clearInterval(i); }, []); // roll over at midnight
  useEffect(() => { if (sync === 'synced') void uploadPending(); }, [sync === 'synced']);
  const view = page === 'tree' ? <TreePage month={Number(id) >= 1 && Number(id) <= 13 ? Number(id) : undefined} /> : page === 'goals' ? <Goals /> : page === 'goal' ? <GoalDetail key={id} id={id} /> : page === 'habits' ? <Habits /> : page === 'routines' ? <Routines /> : page === 'planner' ? <Planner /> : page === 'todo' ? <Todo /> : page === 'money' ? <Money /> : page === 'study' ? (id ? <StudyDetail key={id} id={id} /> : <StudyPage />) : page === 'vision' ? <Vision /> : page === 'journal' ? <Journal /> : page === 'episaro' ? <Episaro key={id} sub={id} /> : page === 'wins' ? <Wins /> : page === 'setup' ? <Setup /> : <Dashboard />;
  const cur = page === 'goal' ? 'goals' : NAV.some(n => n[0] === page) ? page : 'home';
  const status = !ok ? T('Storage is blocked') : sync === 'saving' ? T('Saving…') : sync === 'synced' ? T('Saved') : sync === 'connecting' ? T('Connecting…') : sync === 'error' ? T('Saved on this device only') : T('Saved in this browser');
  const item = ([k, n, I]: (typeof NAV)[number]) => <button key={k} type="button" aria-current={cur === k ? 'page' : undefined} onClick={() => { go(k); setMore(false); }} className={cx('flex min-h-11 w-full items-center gap-3 rounded-2xl px-3.5 text-left font-bold transition', cur === k ? 'bg-card text-text shadow-soft' : 'hover:bg-card/50')}><I size={20} />{T(n)}</button>;
  return <div key={lang} className="flex h-full"><aside className="hidden w-60 shrink-0 flex-col overflow-y-auto bg-[var(--side)] p-4 lg:flex"><button type="button" onClick={() => go('home')} className="mb-5 flex items-center gap-2.5 px-2 pt-2 text-left"><svg viewBox="0 0 48 48" className="size-11 shrink-0" aria-hidden><circle cx="24" cy="24" r="23" fill="var(--card)" /><path d="M24 40V20" stroke="#a26f51" strokeWidth="4" strokeLinecap="round" /><path d="M24 30C15 30 10 25 10 17c9 0 14 5 14 13Z" fill="#f29ab8" /><path d="M24 25c0-9 5-14 14-14 0 9-5 14-14 14Z" fill="#a992ea" /><path d="M24 19c-5-4-5-9 0-14 5 5 5 10 0 14Z" fill="#a9d98b" /></svg><span className="font-display text-xl font-semibold leading-tight">{T('My 2027')}<span className="block font-sans text-[13px] font-bold leading-tight text-soft">{T('Become your best self')}</span></span></button><nav aria-label={T('Main')} className="grid gap-1">{NAV.map(item)}</nav><div className="mt-auto px-3 pt-5 text-sm"><div className="mb-3"><LangSwitch /></div><b>{ch.current} {ch.current === 1 ? T('day') : T('days')} {T('in a row')}</b><p className="flex items-center gap-1.5 text-soft">{sync === 'error' && <CloudOff size={15} />}{status}</p></div></aside><main ref={main} className="flex-1 overflow-y-auto overflow-x-hidden px-4 pb-28 sm:px-8 lg:pb-12"><div className="mx-auto max-w-[1240px]"><div key={page + id} className="rise">{view}</div></div></main><nav aria-label={T('Main')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card px-1 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 lg:hidden">{NAV.filter(n => ['home', 'tree', 'habits', 'planner'].includes(n[0])).map(([k, n, I]) => <button key={k} type="button" aria-current={cur === k ? 'page' : undefined} onClick={() => go(k)} className={cx('flex min-h-13 flex-col items-center justify-center rounded-2xl text-[13px] font-bold', cur === k ? 'bg-tint text-text' : 'text-soft')}><I size={22} />{k === 'tree' ? T('Tree') : T(n)}</button>)}<button type="button" aria-expanded={more} onClick={() => setMore(true)} className={cx('flex min-h-13 flex-col items-center justify-center rounded-2xl text-[13px] font-bold', !['home', 'tree', 'habits', 'planner'].includes(cur) ? 'bg-tint text-text' : 'text-soft')}><Menu size={22} />{T('More')}</button></nav><dialog ref={sheet} aria-label={T('All sections')} onClose={() => setMore(false)} onClick={e => { if (e.target === sheet.current) setMore(false); }} className="mb-0 mt-auto w-full max-w-none rounded-t-[28px] bg-[var(--side)] p-5 text-ink"><div className="mb-2 flex items-center justify-between"><h2 className="text-2xl">{T('All sections')}</h2><IconBtn label={T('Close')} onClick={() => setMore(false)}><X /></IconBtn></div><div className="grid grid-cols-2 gap-1">{NAV.map(item)}</div><div className="mt-4 flex items-center justify-between gap-3"><p className="text-sm text-soft">{status}</p><LangSwitch /></div></dialog><Falling /><Toasts /></div>;
}
