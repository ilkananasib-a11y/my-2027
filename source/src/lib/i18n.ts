import { AZ } from './az';
export type Lang = 'az' | 'en';
let lang: Lang = 'az';
export const setLang = (l: Lang) => { lang = l; document.documentElement.lang = l; };
export const getLang = () => lang;
/** English text is the key; {0}, {1} are filled in order. A missing translation falls back to English. */
export const T = (s: string, ...a: (string | number | undefined | null | false)[]) => ((lang === 'az' ? AZ[s] : undefined) ?? s).replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ''));
