import { act, useSettings } from '../lib/store';
import { T } from '../lib/i18n';
import { Tabs } from './ui';
/** Azerbaijani by default; the choice is saved with the other settings. */
export const LangSwitch = () => { const { lang } = useSettings(); return <div className="w-max"><Tabs label={T('Language')} value={lang} onChange={l => act().patch('settings', 'main', { lang: l })} items={[['az', 'AZ'], ['en', 'EN']]} /></div>; };
