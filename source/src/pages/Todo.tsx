import { T } from '../lib/i18n';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Task } from '../types';
import { act, fresh, useAll } from '../lib/store';
import { toggleTask } from '../lib/actions';
import { fmt, today } from '../lib/dates';
import { Bar, Btn, Card, cx, H2, IconBtn, PageHead, Tick } from '../components/ui';

type List = 'today' | 'later';

function Row({ x }: { x: Task }) {
  const up = x.todo === 'later';
  return <div className="flex items-center gap-1 border-t border-line py-1 first:border-0"><Tick on={x.done} label={T('{0}, done', x.title)} onClick={() => toggleTask(x)} />
    <div className="flex-1"><textarea key={x.title} rows={1} aria-label={T('Edit {0}', x.title)} title={T('Click to edit')} defaultValue={x.title} maxLength={200} className={cx('block w-full resize-none rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-[17px] leading-snug [field-sizing:content] hover:border-line focus:bg-card', x.done && 'text-soft line-through')} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} onBlur={e => { const v = e.target.value.replace(/\s+/g, ' ').trim(); if (v && v !== x.title) act().patch('tasks', x.id, { title: v }); else e.target.value = x.title; }} /></div>
    {!x.done && <IconBtn label={up ? T('Move to Today') : T('Move to Later')} onClick={() => act().patch('tasks', x.id, { todo: up ? 'today' : 'later' })}>{up ? <ArrowUp size={17} /> : <ArrowDown size={17} />}</IconBtn>}
    <IconBtn label={T('Delete')} onClick={() => act().del('tasks', x.id, x.title)}><Trash2 size={16} /></IconBtn></div>;
}
function Add({ list }: { list: List }) {
  const [v, setV] = useState('');
  return <form className="mb-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (!v.trim()) return; act().put('tasks', fresh({ title: v.trim(), notes: '', priority: 'medium' as const, done: false, order: Date.now(), todo: list })); setV(''); }}>
    <input className="field" aria-label={list === 'today' ? T('New to-do for today') : T('New to-do for later')} placeholder={T('What needs doing?')} maxLength={200} value={v} onChange={e => setV(e.target.value)} /><Btn kind="main" type="submit" disabled={!v.trim()}><Plus size={18} />{T('Add')}</Btn></form>;
}
/** A plain checklist without dates. What is not ticked today stays on the list tomorrow. */
export default function Todo() {
  const t = today(), all = useAll('tasks').filter(x => x.todo), sort = (l: Task[]) => [...l].sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order);
  const old = (x: Task) => x.done && x.doneAt !== t, now = sort(all.filter(x => !old(x) && (x.todo === 'today' || x.done))), later = sort(all.filter(x => x.todo === 'later' && !x.done));
  const past = all.filter(old).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')), n = now.filter(x => x.done).length;
  return <><PageHead s="planner" title={T('To-do')} sub={T('Write it down, tick it off. No dates needed.')} /><div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
    <Card><H2 right={now.length > 0 && <b className="text-soft">{T('{0} of {1} done', n, now.length)}</b>}>{T('Today')}</H2>{now.length > 0 && <div className="mb-4"><Bar h={10} color="#a9d98b" value={(n / now.length) * 100} label={T('To-do')} /></div>}<Add list="today" />{now.map(x => <Row key={x.id} x={x} />)}{!now.length && <p className="text-soft">{T('Nothing here yet.')}</p>}</Card>
    <div className="grid gap-5"><Card><H2>{T('Later')}</H2><Add list="later" />{later.map(x => <Row key={x.id} x={x} />)}{!later.length && <p className="text-soft">{T('Nothing here yet.')}</p>}</Card>
      {past.length > 0 && <Card><details><summary className="cursor-pointer font-display text-[22px] font-semibold">{T('Finished earlier')} · {past.length}</summary><div className="mt-3">{past.map(x => <div key={x.id} className="flex items-center gap-1 border-t border-line first:border-0"><Tick on size={24} label={T('{0}, done', x.title)} onClick={() => toggleTask(x)} /><span className="flex-1 break-words text-soft">{x.title}</span><span className="text-sm text-soft">{x.doneAt && fmt(x.doneAt)}</span></div>)}</div></details></Card>}</div></div></>;
}
