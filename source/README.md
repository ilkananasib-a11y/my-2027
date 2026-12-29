# My 2027
React + TypeScript + Tailwind + Recharts, local-first. `npm install`, then `npm run dev`, or `npm run build` for a static site in `dist/`.
- `src/lib` data types, storage and sync, statistics, badges, backup
- `src/components` shared interface, tree wheel, charts
- `src/pages` one file per section
Data lives in IndexedDB. Inside Claude it is also kept in the viewer's private storage; elsewhere the app needs no backend.
The Episaro section (`src/pages/episaro.js`) keeps its folders, prompts and files in its own IndexedDB store, only in the visitor's browser. Never put its content in this public repository in readable form, not even titles or file names. Ready-made episodes are published encrypted in `/episaro.sealed.json`: run `node tools/episaro-seal.mjs` with every pack, commit only that file and `/episaro-files/` (encrypted images and sounds under random names). Sealing needs no password; opening does, once per device. What the visitor adds stays local and moves between devices as a JSON pack.
