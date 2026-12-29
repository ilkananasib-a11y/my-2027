import { useEffect, useRef } from 'react';
import { mount } from './episaro.js';
/** Films and series, folder by folder. The section draws itself; see episaro.js. */
export default function Episaro({ sub }: { sub: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => mount(el.current!, sub), [sub]);
  return <div ref={el} />;
}
