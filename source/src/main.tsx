import { T } from './lib/i18n';
import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { boot, useStore } from './lib/store';
import './index.css';
class Guard extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {};
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() { return this.state.err ? <div className="mx-auto max-w-lg p-8"><h1 className="text-3xl">{T('This page tripped')}</h1><p className="my-4">{T('Your data is safe. Go back home and try again. (')}{this.state.err.message})</p><button type="button" className="min-h-11 rounded-full bg-accent px-5 font-bold text-onaccent" onClick={() => { location.hash = 'home'; this.setState({ err: undefined }); }}>{T('Go home')}</button></div> : this.props.children; }
}
function Root() { return useStore(s => s.ready) ? <App /> : <div id="boot">{T('Waking up your tree…')}</div>; }
createRoot(document.getElementById('root')!).render(<Guard><Root /></Guard>);
void boot();

// Cmd/Ctrl+A selects the text of the field being edited, never the whole page.
addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || (e.code !== 'KeyA' && e.key.toLowerCase() !== 'a')) return;
  const el = e.target as HTMLElement;
  if (!el.closest?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, [contenteditable=true]')) e.preventDefault();
});
