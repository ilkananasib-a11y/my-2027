# My 2027
React + TypeScript + Tailwind + Recharts, local-first. `npm install`, then `npm run dev`, or `npm run build` for a static site in `dist/`.
- `src/lib` data types, storage and sync, statistics, badges, backup
- `src/components` shared interface, tree wheel, charts
- `src/pages` one file per section
Data lives in IndexedDB. Inside Claude it is also kept in the viewer's private storage; elsewhere the app needs no backend.
The Episaro section (`src/pages/episaro.js`) keeps its folders, prompts and files in its own IndexedDB store, only in the visitor's browser. Never put its content in this public repository; it moves between devices as a JSON pack.
