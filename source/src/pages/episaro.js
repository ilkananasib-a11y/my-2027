/* Episaro tab: films and series as folders, with episodes, prompts, voices and files.
   Everything written here stays in this browser (IndexedDB), like the rest of the planner. The repository and the
   published site are public, so ready-made episodes come with the site only encrypted (episaro.sealed.json, made by
   tools/episaro-seal.mjs) and open with a password, once per device. Packs (JSON) move the rest between devices.
   Inside an episode clips, lines and files always stand in clip order, whatever "order" says.
   One record per thing:
   {kind:"folder", title, type, color, story, order}
   {kind:"episode", folder, no, title, status, script}
   {kind:"item", folder, episode, type, title, text, refs, clip, done, order, files:[{key, name, ct, size}]}
   refs: ids of the items whose first picture goes with a prompt, in the order to attach them, separated by commas
   clip: on a voice line, the id of the clip it belongs to; it is then shown inside that clip;
         a second "video" item with it is that clip's backup prompt, and a "file" item with it a picture for that prompt
   type "story": one chapter of the retold story, opened with a button at the top of the material's page
   episode "" on an item means material for the whole series. File contents are kept as Blobs under "f:" + key. */
import { createStore, delMany, entries, get as idbGet, set as idbSet, setMany } from 'idb-keyval';

const COLORS = ["#a992ea", "#f29ab8", "#8fb8f0", "#a9d98b", "#f5cf74", "#f3ab7a"];
const TYPES = ["Serial", "Film", "Qısa video"];
const KINDS = [
  ["image", "Şəkil promptları", "Şəkil promptu", "Obraz, məkan və kadr şəkilləri üçün promptlar"],
  ["video", "Klip promptları", "Klip promptu", "Çəkiliş sırası ilə, hər klip ayrıca"],
  ["voice", "Azərbaycanca dialoqlar və səslər", "Səs", "Səsin adı, təsviri, sınaq cümləsi və səs faylı"],
  ["file", "Fayllar", "Fayl", "Hazır şəkillər, kliplər, sənədlər"],
  ["note", "Qeydlər", "Qeyd", "Yadda qalmalı olan hər şey"],
];
const STORY = ["story", "Hekayə", "Hekayə", ""], isStory = i => i.type === "story";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const size = b => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
const ext = n => (String(n).match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
const color = f => COLORS[Math.abs(Number(f.color) || 0) % COLORS.length];
const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0);
/* The clip number in a name: "Klip 10 · …", "klip_10.mp4", "10.mp4"; "Klip 6B" stands between 6 and 7. Infinity when there is none. */
const clipNo = s => { const m = /(?:klip|clip)[\s_#№.-]*(\d{1,3})(?!\d)(?:([a-f])(?!\p{L}))?/iu.exec(s) || /^\s*(\d{1,3})([a-f])?\s*(?=[.)(·:_-]|$)/i.exec(s); return m ? +m[1] + (m[2] ? m[2].toLowerCase().charCodeAt(0) - 96 : 0) / 100 : Infinity };
const noText = n => Math.floor(n) + (n % 1 ? String.fromCharCode(64 + Math.round(n % 1 * 100)) : "");
const itemNo = i => [i.title, i.id.replace(/^[a-z]+e\d+k(\d+[a-z]?)$/, "klip $1"), ...(i.files || []).map(f => f.name)].map(s => clipNo(s ?? "")).find(Number.isFinite) ?? Infinity;
/* Within an episode everything stands in clip order; what has no number comes after, as it was added. */
const byNo = no => (a, b) => { const x = no(a), y = no(b); return x === y ? 0 : x - y };
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} } };
const go = h => { location.hash = h };

const ICON = {
  copy: '<rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', up: '<path d="m6 14 6-6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="m14 6-6 6 6 6"/>', save: '<path d="M12 4v11m-5-4 5 5 5-5M5 20h14"/>',
  play: '<path d="M7 4v16l13-8z"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', go: '<path d="m10 6 6 6-6 6"/>',
  doc: '<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" class="ep-i" aria-hidden="true">${ICON[n]}</svg>`;
const btn = (act, text, o = {}) => `<button type="button" class="ep-btn ${o.cls || ""}" data-act="${act}" ${o.d ? `data-id="${esc(o.d)}"` : ""} ${o.v ? `data-v="${esc(o.v)}"` : ""} ${o.label ? `aria-label="${esc(o.label)}" title="${esc(o.label)}"` : ""}>${o.icon ? icon(o.icon) : ""}${text ? `<span>${esc(text)}</span>` : ""}</button>`;

/* Kept while the page is open, so moving between folders shows data at once. */
let docs = null, state = "loading", idb = null, started = false;
const listeners = new Set(), open = new Set(), urls = new Map();
const tell = () => listeners.forEach(f => f());
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("my-2027-episaro");

async function load() {
  const all = await entries(idb);
  docs = all.filter(([k]) => String(k).startsWith("d:")).map(([, v]) => v);
  state = "ok"; tell();
}
async function start() {
  if (started) return;
  started = true;
  try { idb = createStore("my-2027-episaro", "kv"); await load(); if (tabs) tabs.onmessage = () => void load() }
  catch { state = "none"; started = false; tell(); return }
  void sync();
}
/* Records are written to the browser first and shown after that, so what is on screen is saved. */
async function write(list, more = []) {
  await setMany([...list.map(d => ["d:" + d.id, d]), ...more], idb);
  const m = new Map(docs.map(d => [d.id, d])); list.forEach(d => m.set(d.id, d)); docs = [...m.values()];
  tabs?.postMessage("saved"); tell();
  navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear it by itself
}
const patch = (id, part) => write([{ ...find(id), ...part }]);
const find = id => docs?.find(d => d.id === id);
const folders = () => (docs || []).filter(d => d.kind === "folder").sort(byOrder);
const episodes = f => (docs || []).filter(d => d.kind === "episode" && d.folder === f).sort((a, b) => (+a.no || 0) - (+b.no || 0));
const items = (f, e) => (docs || []).filter(d => d.kind === "item" && d.folder === f && (e === undefined || (d.episode || "") === e)).sort((a, b) => (e ? byNo(itemNo)(a, b) : 0) || byOrder(a, b));
const filesOf = i => (i.files || []).map((f, k) => [f, k]).sort((a, b) => byNo(x => clipNo(x[0].name))(a, b)); // k: its place in the record
const isPrompt = i => i.type === "image" || i.type === "video" && !inClip(i);
const progress = list => { const p = list.filter(isPrompt); return [p.filter(i => i.done).length, p.length] };

/* Files */
async function putFile(file) {
  const key = newId();
  await idbSet("f:" + key, file.slice(0, file.size, file.type), idb);
  return { key, name: file.name, ct: file.type || "application/octet-stream", size: file.size };
}
async function dropFiles(list) {
  if (!list.length) return;
  await delMany(list.map(f => "f:" + f.key), idb);
  list.forEach(f => { const u = urls.get(f.key); if (u) URL.revokeObjectURL(u); urls.delete(f.key) });
}
/* A file published with the site is fetched, decrypted and kept the first time it is needed. */
async function fileBlob(f) {
  let b = await idbGet("f:" + f.key, idb);
  if (!b && f.k) {
    const r = await fetch(`./episaro-files/${f.key}.bin`).catch(() => null); if (!r?.ok) throw Error("Fayl açılmadı. İnterneti yoxla və səhifəni yenilə.");
    b = new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(f.iv) }, await crypto.subtle.importKey("raw", bytes(f.k), "AES-GCM", false, ["decrypt"]), await r.arrayBuffer())], { type: f.ct });
    await idbSet("f:" + f.key, b, idb).catch(() => {}); // no room: still shown, fetched again next time
  }
  if (!b) throw Error("Bu fayl bu brauzerdə yoxdur."); return b;
}
/* The address of a stored file, or "" while it is being read; the view is drawn again once it is there. */
function url(f) {
  if (!urls.has(f.key)) { urls.set(f.key, ""); fileBlob(f).then(b => { urls.set(f.key, URL.createObjectURL(b)); tell() }, () => urls.delete(f.key)) }
  return urls.get(f.key);
}
function download(name, b) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }

/* Packs: {app:"episaro", version:1, docs:[...], files:{key: dataURL}} */
const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b) });
async function buildPack() {
  const parts = [`{"app":"episaro","version":1,"docs":${JSON.stringify(docs)},"files":{`];
  let first = true;
  for (const f of docs.flatMap(d => d.files || [])) {
    const b = await fileBlob(f).catch(() => null); if (!b) continue;
    parts.push((first ? "" : ",") + JSON.stringify(f.key) + ":", JSON.stringify(await dataUrl(b))); first = false;
  }
  parts.push("}}");
  return new Blob(parts, { type: "application/json" });
}
const STR = { folder: ["title", "type", "story"], episode: ["folder", "title", "status", "script"], item: ["folder", "episode", "type", "title", "text", "refs", "clip"] };
const NUM = { folder: ["color", "order"], episode: ["no"], item: ["order"] };
/* Checks the whole pack before anything is saved. A record already here keeps its files and its "done" tick unless the pack brings its own. */
async function readPack(text) {
  let j; try { j = JSON.parse(String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g, "")) } catch { throw Error("Mətn tam deyil və ya paket deyil. Hamısını kopyaladığına bax.") }
  if (j?.app !== "episaro" || !Array.isArray(j.docs)) throw Error("Bu, Episaro paketi deyil.");
  const files = j.files && typeof j.files === "object" ? j.files : {}, out = [], used = new Set();
  for (const d of j.docs) {
    if (!d || !STR[d.kind] || !/^\w{1,60}$/.test(d.id) || d.id === "umumi") throw Error("Paketdə zədəli qeyd var, heç nə əlavə edilmədi.");
    const old = find(d.id), x = { ...(old || {}), id: d.id, kind: d.kind };
    if (old && old.kind !== d.kind) throw Error("Paketdə zədəli qeyd var, heç nə əlavə edilmədi.");
    for (const k of STR[d.kind]) if (d[k] !== undefined) x[k] = String(d[k]);
    for (const k of NUM[d.kind]) if (d[k] !== undefined) x[k] = Number(d[k]) || 0;
    if (d.kind === "item") {
      x.done = typeof d.done === "boolean" ? d.done : !!old?.done;
      if (Array.isArray(d.files)) {
        const have = new Set((old?.files || []).map(f => f.key));
        const add = d.files.filter(f => f && /^\w{1,60}$/.test(f.key) && !have.has(f.key) && typeof files[f.key] === "string").map(f => ({ key: f.key, name: String(f.name || "fayl"), ct: String(f.ct || ""), size: Number(f.size) || 0 }));
        add.forEach(f => used.add(f.key)); x.files = [...(old?.files || []), ...add];
      }
    }
    out.push(x);
  }
  const ids = new Map([...docs, ...out].map(d => [d.id, d]));
  if (out.some(d => d.kind !== "folder" && ids.get(d.folder)?.kind !== "folder" || d.kind === "item" && d.episode && ids.get(d.episode)?.kind !== "episode")) throw Error("Paketdə qovluğu olmayan material var, heç nə əlavə edilmədi.");
  for (const key of used) {
    const m = /^data:([^;,]*)[^,]*;base64,(.*)$/s.exec(files[key]); if (!m) throw Error("Paketdəki fayl zədəlidir.");
    const bin = atob(m[2]), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    await idbSet("f:" + key, new Blob([b], { type: m[1] }), idb);
  }
  await write(out);
  return out.length;
}

/* Episodes published with the site, encrypted. "k:site" keeps this device's key (it can't be exported), "p:base" what was
   last taken from the site, so that a new version changes only what was not edited here. */
const SEALED = "./episaro.sealed.json", RSA = { name: "RSA-OAEP", hash: "SHA-256" };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let sealed = null, lock = "", lastSync = 0, away = 0, notify = null, syncing = null; // lock: "", "locked", "open"
const SHAPE = 3; // raise it when records get a new field: a cached older page may have taken the same version without it
const editing = () => !!document.querySelector(".ep-dlg[open]");
function sync(force) {
  return syncing ||= (async () => {
    try {
      const r = await fetch(SEALED, { cache: "no-cache" }); if (!r.ok) return;
      const j = await r.json(); if (j?.v !== 1) return;
      sealed = j; lastSync = Date.now();
      const dev = await idbGet("k:site", idb);
      if (dev?.kid !== j.kid) { lock = "locked"; tell(); return }
      const n = await take(dev.key, force); lock = "open"; tell();
      if (n) notify?.(force ? "Silinənlər geri gəldi" : "Yeni bölümlər gəldi");
    } catch (x) { console.warn("episaro sync", x?.name) } // offline: what is already here stays usable
    finally { syncing = null }
  })();
}
async function unlock(password) {
  const j = sealed, clean = password.toLowerCase().replace(/[^a-z0-9]/g, "");
  let key;
  try {
    const kek = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: bytes(j.salt), iterations: j.iter }, await crypto.subtle.importKey("raw", new TextEncoder().encode(clean), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    key = await crypto.subtle.importKey("pkcs8", await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(j.privIv) }, kek, bytes(j.priv)), RSA, false, ["decrypt"]);
  } catch { throw Error("Parol düz deyil. Hərfləri və rəqəmləri yenidən yoxla.") }
  await idbSet("k:site", { kid: j.kid, key }, idb);
  const n = await take(key); lock = "open"; tell(); return n;
}
/* Brings the published records in. What was edited, ticked, attached or deleted here is respected; if a text was changed
   both here and in the new version, the new one is shown and the local one is kept as a note. */
async function take(priv, force) {
  const j = sealed, raw = await crypto.subtle.decrypt(RSA, priv, bytes(j.key));
  const base = await idbGet("p:base", idb) || { stamp: "", docs: {} };
  away = 0;
  const pack = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(j.iv) }, await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]), bytes(j.data))));
  await load();
  const missing = () => { away = pack.docs.filter(d => !find(d.id)).length };
  if (base.stamp === j.stamp && base.shape === SHAPE && !force) { missing(); return 0 }
  if (editing()) { lastSync = 0; return 0 } // an open editor would write its old text back; the next visit takes the update
  const ids = new Map(docs.map(d => [d.id, d])), out = [], next = {}, dropped = [];
  for (const kind of ["folder", "episode", "item"]) for (const p of pack.docs) {
    if (p.kind !== kind) continue;
    const d = { id: p.id, kind }, old = ids.get(p.id), was = base.docs[p.id];
    for (const k of STR[kind]) if (p[k] !== undefined) d[k] = String(p[k]);
    for (const k of NUM[kind]) if (p[k] !== undefined) d[k] = Number(p[k]) || 0;
    if (Array.isArray(p.files)) d.files = p.files;
    next[d.id] = d;
    if (old && old.kind !== kind || !old && was && !force) continue;
    const x = old ? { ...old } : kind === "item" ? { ...d, done: false } : { ...d };
    if (kind !== "folder" && !ids.has(x.folder) || kind === "item" && x.episode && !ids.has(x.episode)) continue;
    let changed = !old;
    if (old) for (const k of [...STR[kind], ...NUM[kind]]) {
      if (d[k] === undefined || old[k] === d[k] || was && was[k] === d[k]) continue;
      const mine = was ? old[k] !== was[k] : true, long = k === "text" || k === "script" || k === "story";
      if (mine && was && !long) continue;
      if (mine && long && old[k]) out.push({ id: `old_${d.id}_${j.stamp}`, kind: "item", folder: kind === "folder" ? d.id : x.folder, episode: kind === "episode" ? d.id : x.episode || "", type: "note", title: `Səndəki əvvəlki mətn: ${old.title || ""}`, text: old[k], done: false, order: Date.now() });
      x[k] = d[k]; changed = true;
    }
    if (old && kind === "item") { // files: add what is new, take away what was replaced, leave the ones added here
      const had = new Set((was?.files || []).map(f => f.key)), now = d.files || [], have = new Set((old.files || []).map(f => f.key));
      const add = now.filter(f => !have.has(f.key) && !had.has(f.key)), drop = (old.files || []).filter(f => had.has(f.key) && !now.some(n => n.key === f.key));
      if (add.length || drop.length) { x.files = [...(old.files || []).filter(f => !drop.includes(f)), ...add]; dropped.push(...drop); changed = true }
    }
    ids.set(x.id, x); if (changed) out.push(x);
  }
  // Taken off the site: goes from here too, unless something was added to it here.
  const gone = (pack.removed || []).map(id => ids.get(id)).filter(d => d && base.docs[d.id] && !d.done && (d.files || []).every(f => base.docs[d.id].files?.some(b => b.key === f.key)) && [...STR[d.kind], ...NUM[d.kind]].every(k => base.docs[d.id][k] === undefined || base.docs[d.id][k] === d[k])
    && ![...ids.values()].some(x => (x.folder === d.id || x.episode === d.id) && !pack.removed.includes(x.id)));
  await write(out, [["p:base", { stamp: j.stamp, shape: SHAPE, docs: next }]]);
  await dropFiles([...dropped, ...gone.flatMap(d => d.files || [])]);
  if (gone.length) { await delMany(gone.map(d => "d:" + d.id), idb); docs = docs.filter(d => !gone.includes(d)); tell() }
  missing();
  return out.length + gone.length;
}
const says = e => e?.name === "QuotaExceededError" ? "Bu brauzerdə yer dolub. Böyük videoları sil, sonra yenə yoxla." : e?.constructor === Error ? e.message : "Alınmadı, yenə yoxla.";

/* Views: each returns a list of [key, html] blocks, so only what changed is redrawn. */
const head = (title, sub, right, back) => ["head", `<header class="ep-head">${back ? btn("go", back[0], { v: back[1], icon: "back", cls: "ep-back" }) : ""}<div class="ep-headrow"><div><h1>${esc(title)}</h1>${sub ? `<p class="ep-soft">${esc(sub)}</p>` : ""}</div><div class="ep-acts">${right}</div></div></header>`];
const bar = ([d, n]) => n ? `<span class="ep-bar"><i style="width:${Math.round(d / n * 100)}%"></i></span><span class="ep-soft">${d}/${n} prompt yaradılıb</span>` : `<span class="ep-soft">Hələ prompt yoxdur</span>`;

const lockHtml = () => `<form class="card ep-card ep-lock" data-act="unlock"><div><h2>Bağlı bölümlər var</h2><p class="ep-soft">Hazır ssenari və promptlar sayta şifrəli yazılıb. Parolu bu cihazda bir dəfə yaz, sonrakı bölümlər özü görünəcək.</p></div><div class="ep-row"><input class="field ep-pass" name="password" aria-label="Parol" placeholder="xxxx-xxxx-xxxx-xxxx-xxxx" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"><button class="ep-btn ep-main"><span>Aç</span></button></div><p class="ep-err" role="alert" hidden></p></form>`;
function homeView() {
  const list = folders();
  const out = [head("Episaro", "Hər film və serial öz qovluğunda", btn("import", "İdxal", { icon: "up" }) + (list.length ? btn("export", "Nüsxə saxla", { icon: "save" }) : "") + btn("new-folder", "Yeni qovluq", { icon: "plus", cls: "ep-main" }))];
  if (lock === "locked") out.push(["lock", lockHtml()]);
  if (list.length || lock !== "locked") out.push(["grid", list.length ? `<div class="ep-grid">${list.map(f => {
    const all = items(f.id).filter(i => !isStory(i)), pic = all.flatMap(i => i.type === "image" || i.type === "file" ? i.files || [] : []).find(x => x.ct?.startsWith("image/"));
    return `<button type="button" class="ep-folder" style="--f:${color(f)}" data-act="go" data-v="episaro-${esc(f.id)}"><span class="ep-tab">${esc(f.type || "Serial")}</span><span class="ep-body"><span class="ep-pic">${pic && url(pic) ? `<img src="${url(pic)}" alt="">` : `<b>${esc((f.title || "?").trim()[0])}</b>`}</span><strong>${esc(f.title)}</strong><span class="ep-soft">${episodes(f.id).length} bölüm, ${all.length} material</span>${bar(progress(all))}</span></button>`
  }).join("")}</div>` : `<div class="ep-empty"><h2>Hələ qovluq yoxdur</h2><p>Hər film və ya serial üçün bir qovluq aç, bölümlərini, promptlarını, səslərini ora yığ.</p>${btn("new-folder", "İlk qovluğu aç", { icon: "plus", cls: "ep-main" })}</div>`]);
  out.push(["where", `<div class="ep-where"><p class="ep-soft">Claude-un yazdığı bölümlər sayta şifrəli qoyulur və parol yazdığın hər cihazda özü görünür. Sənin əlavə etdiklərin (fayllar, qeydlər, düzəlişlər, işarələr) yalnız bu brauzerdə qalır. Onları başqa cihaza keçirmək üçün “Nüsxə saxla”, orada isə “İdxal” seç.</p>${lock === "open" && away ? btn("restore", `Sildiklərini geri gətir (${away})`) : ""}</div>`]);
  return out;
}
const textBlock = (id, text, empty) => {
  if (!text) return `<p class="ep-soft">${empty}</p>`;
  const long = text.length > 420 || text.split("\n").length > 8, all = open.has(id);
  return `<div class="ep-text ${long && !all ? "ep-clamp" : ""}">${esc(text)}</div>${long ? btn("toggle", all ? "Yığ" : "Hamısını göstər", { d: id, cls: "ep-link" }) : ""}`;
};
function folderView(f) {
  const eps = episodes(f.id), gen = items(f.id, "").filter(i => !isStory(i));
  const out = [head(f.title, [f.type, `${eps.length} bölüm`].filter(Boolean).join(", "), btn("edit-folder", "Düzəlt", { d: f.id, icon: "edit" }) + btn("new-episode", "Yeni bölüm", { d: f.id, icon: "plus", cls: "ep-main" }), ["Episaro", "episaro"])];
  out.push(["story", `<section class="card ep-card"><div class="ep-row"><h2>Hekayə</h2>${f.story ? btn("copy-story", "Kopyala", { d: f.id, icon: "copy" }) : ""}</div>${textBlock("s" + f.id, f.story, "Hekayənin qısa məzmunu hələ yazılmayıb. “Düzəlt” düyməsi ilə əlavə et.")}</section>`]);
  const row = (to, no, title, sub, p) => `<button type="button" class="ep-ep" data-act="go" data-v="${esc(to)}"><span class="ep-no" style="--f:${color(f)}">${esc(no)}</span><span class="ep-grow"><strong>${esc(title)}</strong><span class="ep-soft">${esc(sub)}</span></span><span class="ep-prog">${bar(p)}</span>${icon("go")}</button>`;
  out.push(["gen", `<h2 class="ep-h2">Bütün serial üçün</h2><div class="card ep-list">${row(`episaro-${f.id}-umumi`, "★", "Ümumi materiallar", `Obrazlar, məkanlar, səslər (${gen.length})`, progress(gen))}</div>`]);
  out.push(["eps", `<h2 class="ep-h2">Bölümlər</h2>${eps.length ? `<div class="card ep-list">${eps.map(e => row(`episaro-${f.id}-${e.id}`, e.no, e.title || `${e.no}-ci bölüm`, `${items(f.id, e.id).filter(i => i.type === "video" && !inClip(i)).length} klip`, progress(items(f.id, e.id)))).join("")}</div>` : `<div class="ep-empty"><p>Bölüm yoxdur. Birincini əlavə et, ssenarisini və promptlarını içinə yığ.</p>${btn("new-episode", "Yeni bölüm", { d: f.id, icon: "plus", cls: "ep-main" })}</div>`}`]);
  return out;
}
function fileHtml(i, f, n) {
  const at = `${i.id}:${n}`, u = url(f), save = btn("save", "", { d: at, icon: "save", label: `${f.name} faylını yüklə` });
  const cap = `<span class="ep-fname">${esc(f.name)} <span class="ep-soft">${size(f.size || 0)}</span></span>`;
  if (f.ct?.startsWith("audio/")) return `<div class="ep-file ep-wide">${u ? `<audio controls src="${u}"></audio>` : ""}${cap}${save}</div>`;
  if (f.ct?.startsWith("image/")) return `<div class="ep-file"><button type="button" class="ep-thumb" data-act="view" data-id="${esc(at)}" aria-label="${esc(f.name)} şəklini böyüt">${u ? `<img src="${u}" alt="${esc(f.name)}">` : ""}</button>${cap}${save}</div>`;
  if (f.ct?.startsWith("video/")) return `<div class="ep-file"><video controls preload="metadata" playsinline ${u ? `src="${u}"` : ""}></video>${cap}${save}</div>`;
  return `<div class="ep-file ep-wide">${icon("doc")}${cap}${save}</div>`;
}
/* The pictures to attach with a prompt, numbered in order. */
function refsHtml(i) {
  if (!i.refs) return "";
  return `<div class="ep-refs"><p class="ep-soft">Şəkillər, bu sıra ilə əlavə et:</p><ol>${i.refs.split(",").map((id, n) => {
    const r = find(id), f = r?.files?.find(x => x.ct?.startsWith("image/")), at = r && f ? `${r.id}:${r.files.indexOf(f)}` : "", u = f && url(f);
    return `<li><span class="ep-num">${n + 1}</span>${f ? `<button type="button" class="ep-thumb" data-act="view" data-id="${esc(at)}" aria-label="${esc(f.name)} şəklini böyüt">${u ? `<img src="${u}" alt="">` : ""}</button><b>${esc(f.name.replace(/\.[^.]+$/, ""))}</b>${btn("save", "", { d: at, icon: "save", label: `${f.name} faylını yüklə` })}` : r ? `<b>${esc(r.title)}</b><span class="ep-soft ep-await">Şəkil hələ əlavə olunmayıb</span>` : `<b>Şəkil silinib</b>`}</li>`;
  }).join("")}</ol></div>`;
}
/* The lines spoken in a clip, opened with a button on its card. */
const inClip = i => !!i.clip && ["voice", "video", "file"].includes(i.type) && (c => c?.type === "video" && !c.clip && (c.episode || "") === (i.episode || ""))(find(i.clip));
const partsOf = (c, type) => items(c.folder, c.episode || "").filter(i => i.clip === c.id && i.type === type && inClip(i));
const linesOf = c => partsOf(c, "voice");
function linesHtml(c) {
  const list = linesOf(c);
  return `<div class="ep-lines">${list.map(i => `<div class="ep-line"><div class="ep-row"><b>${esc((i.title || "").replace(/^Klip \d+[A-Z]? · /, ""))}</b><div class="ep-acts">${btn("edit-item", "", { d: i.id, icon: "edit", label: "Düzəlt" })}${i.text ? btn("copy", "Kopyala", { d: i.id, icon: "copy" }) : ""}</div></div>${i.text ? `<div class="ep-text">${esc(i.text)}</div>` : ""}${i.files?.length ? `<div class="ep-files">${i.files.map((x, k) => fileHtml(i, x, k)).join("")}</div>` : ""}</div>`).join("") || `<p class="ep-soft">Bu klipdə dialoq yoxdur.</p>`}${btn("new-line", "Dialoq əlavə et", { d: c.id, icon: "plus" })}</div>`;
}
/* A second prompt for the same clip, for when the main one fails; it isn't counted or ticked. */
const backupHtml = b => `<section class="ep-backup"><div class="ep-row"><h4>${esc(b.title || "Ehtiyat prompt")}</h4><div class="ep-acts">${btn("edit-item", "", { d: b.id, icon: "edit", label: "Düzəlt" })}${b.text ? btn("copy", "Kopyala", { d: b.id, icon: "copy" }) : ""}</div></div>${b.text ? textBlock(b.id, b.text, "") : ""}${refsHtml(b)}${b.files?.length ? `<div class="ep-files">${filesOf(b).map(([x, k]) => fileHtml(b, x, k)).join("")}</div>` : ""}</section>`;
function itemHtml(i, pos) {
  const clip = i.type === "video", no = clip && i.episode ? itemNo(i) : Infinity, shown = clip && open.has("v" + i.id);
  return `<article class="card ep-card ep-item ${i.done ? "ep-done" : ""}"><div class="ep-row"><h3>${isPrompt(i) ? `<span class="ep-num">${Number.isFinite(no) ? noText(no) : pos + 1}</span>` : ""}${esc(i.title || "Adsız")}</h3><div class="ep-acts">${isPrompt(i) ? `<label class="ep-check"><input type="checkbox" data-act="done" data-id="${esc(i.id)}" ${i.done ? "checked" : ""}> Yaradıldı</label>` : ""}${btn("edit-item", "", { d: i.id, icon: "edit", label: "Düzəlt" })}${clip ? btn("toggle", shown ? "Dialoqları bağla" : `Dialoqlar (${linesOf(i).length})`, { d: "v" + i.id }) : ""}${i.text ? btn("copy", "Kopyala", { d: i.id, icon: "copy", cls: "ep-main" }) : ""}</div></div>${shown ? linesHtml(i) : ""}${i.text ? textBlock(i.id, i.text, "") : ""}${refsHtml(i)}${i.files?.length ? `<div class="ep-files">${filesOf(i).map(([x, k]) => fileHtml(i, x, k)).join("")}</div>` : ""}${clip ? partsOf(i, "video").map(backupHtml).join("") : ""}</article>`;
}
/* The story so far, told chapter by chapter. */
const storyOf = (f, e) => items(f, e).filter(isStory);
function storyHtml(f, eid, list) {
  const id = "t" + f.id + eid, shown = open.has(id);
  return `<div class="ep-story">${btn("toggle", shown ? "Hekayəni bağla" : "Hekayəni oxu", { d: id, icon: "doc", cls: shown ? "" : "ep-main" })}${shown ? `<section class="card ep-card"><div class="ep-row"><h2>Hekayə</h2>${btn("copy-tale", "Hamısını kopyala", { d: f.id, v: eid, icon: "copy" })}</div>${list.map(i => `<article class="ep-chapter"><div class="ep-row"><h3>${esc(i.title)}</h3>${btn("edit-item", "", { d: i.id, icon: "edit", label: "Düzəlt" })}</div><div class="ep-text">${esc(i.text)}</div></article>`).join("")}</section>` : ""}</div>`;
}
let onlyLeft = store.get("episaro-left") === "1";
function episodeView(f, e) {
  const eid = e ? e.id : "", all = items(f.id, eid).filter(i => !isStory(i)), tale = storyOf(f.id, eid), p = progress(all), where = f.id + ":" + eid;
  const out = [head(e ? `${e.no}. ${e.title || `${e.no}-ci bölüm`}` : "Ümumi materiallar", e ? "" : "Bütün bölümlərdə istifadə olunan obrazlar, məkanlar və səslər", e ? btn("edit-episode", "Düzəlt", { d: e.id, icon: "edit" }) : "", [f.title, "episaro-" + f.id])];
  if (tale.length) out.push(["tale", storyHtml(f, eid, tale)]);
  if (e) out.push(["script", `<section class="card ep-card"><div class="ep-row"><h2>Ssenari</h2><div class="ep-acts">${e.script ? btn("copy-script", "Kopyala", { d: e.id, icon: "copy" }) : ""}${btn("edit-episode", e.script ? "Düzəlt" : "Ssenarini yaz", { d: e.id, v: "script", icon: "edit" })}</div></div>${textBlock("s" + e.id, e.script, "Səhnələr və dialoqlar bura yazılacaq.")}</section>`]);
  if (p[1]) out.push(["prog", `<div class="ep-progress">${bar(p)}<label class="ep-check"><input type="checkbox" data-act="left" ${onlyLeft ? "checked" : ""}> Yalnız qalanlar</label></div>`]);
  for (const [type, plural, one, hint] of KINDS) {
    const list = all.filter(i => (KINDS.some(k => k[0] === i.type) ? i.type : "note") === type && !inClip(i));
    if (!list.length && (type === "note" || e && (type === "image" || type === "voice"))) continue; // shown only when something is in them
    const shown = list.filter(i => !(onlyLeft && p[1] && isPrompt(i) && i.done));
    out.push(["h-" + type, `<div class="ep-sec"><div><h2>${plural}${list.length ? ` <span class="ep-soft">${list.length}</span>` : ""}</h2>${list.length ? "" : `<p class="ep-soft">${hint}</p>`}</div>${btn("new-item", one + " əlavə et", { d: where, v: type, icon: "plus" })}</div>`]);
    shown.forEach(i => out.push(["i-" + i.id, itemHtml(i, list.indexOf(i))]));
    if (list.length && !shown.length) out.push(["d-" + type, `<p class="ep-soft ep-pad">Buradakıların hamısı yaradılıb.</p>`]);
  }
  return out;
}

const CSS = `
.ep{padding-bottom:40px}.ep h1{font-size:clamp(30px,5vw,42px)}.ep h2{font-size:22px}.ep h3{font-size:18px;overflow-wrap:anywhere}
.ep-soft{color:var(--soft);font-size:14px;font-weight:400;font-family:var(--font-sans)}.ep-i{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ep-head{margin:0 -16px 24px;padding:30px 16px 26px;background:linear-gradient(105deg,var(--head),color-mix(in oklab,var(--head) 55%,var(--bg)))}.ep-head .ep-soft{color:var(--ink);font-size:16px}@media(min-width:40rem){.ep-head{margin-inline:-32px;padding-inline:32px}}.ep-headrow,.ep-row,.ep-sec{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between}.ep-headrow>div:first-child,.ep-row>:first-child{overflow-wrap:anywhere}
.ep-acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ep-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;min-width:44px;padding:0 15px;border-radius:99px;border:1.5px solid var(--line);background:var(--card);font-weight:700;color:var(--ink)}
.ep-btn:not(:has(span)){padding:0;border-color:transparent;background:none;color:var(--soft)}.ep-btn:hover:not(:disabled){background:var(--tint)}
.ep-main{background:var(--accent);color:var(--onaccent);border-color:transparent}.ep-main:hover:not(:disabled){background:var(--accent);filter:brightness(1.07)}
.ep-link,.ep-back{border:0;background:none;padding:0;color:var(--accent-text)}.ep-link:hover:not(:disabled),.ep-back:hover:not(:disabled){background:none;text-decoration:underline}
.ep-danger{color:var(--bad)}
.ep-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:26px 20px}
.ep-folder{display:flex;flex-direction:column;align-items:flex-start;text-align:left;transition:transform .15s}.ep-folder:hover{transform:translateY(-3px)}
.ep-tab{background:var(--f);color:#2d2342;font-weight:800;font-size:13px;padding:6px 18px 5px;border-radius:14px 14px 0 0}
.ep-body{flex:1;width:100%;display:flex;flex-direction:column;gap:5px;padding:10px 10px 16px;border-radius:0 22px 22px 22px;background:var(--card);border:2px solid var(--f);box-shadow:var(--shadow-soft)}
.ep-body strong{font:600 20px/1.2 var(--font-display);margin-top:6px;overflow-wrap:anywhere}.ep-body>:not(.ep-pic){margin-inline:6px}
.ep-pic{display:grid;place-items:center;aspect-ratio:4/3;border-radius:14px;overflow:hidden;background:color-mix(in oklab,var(--f) 38%,var(--card))}.ep-pic img{width:100%;height:100%;object-fit:cover}.ep-pic b{font:600 64px/1 var(--font-display);color:var(--ink);opacity:.75}
.ep-bar{display:block;height:7px;border-radius:9px;background:var(--line);overflow:hidden}.ep-bar i{display:block;height:100%;background:var(--good);border-radius:9px}
.ep-card{padding:18px 20px;margin-bottom:12px}.ep-h2{margin:28px 0 12px}.ep-sec{margin:32px 0 12px}
.ep-text{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:12px;max-width:80ch}.ep-clamp{max-height:9.2em;overflow:hidden;mask-image:linear-gradient(#000 60%,transparent)}
.ep-list{overflow:hidden}.ep-ep{display:flex;width:100%;align-items:center;gap:14px;padding:12px 16px;text-align:left;min-height:68px}.ep-ep+.ep-ep{border-top:1px solid var(--line)}.ep-ep:hover{background:var(--tint)}
.ep-no{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:13px;background:var(--f);color:#2d2342;font:600 18px var(--font-display)}
.ep-grow{flex:1;display:grid}.ep-grow strong{overflow-wrap:anywhere}.ep-prog{width:170px;display:grid;gap:4px}
.ep-num{display:inline-grid;place-items:center;min-width:28px;height:28px;margin-right:9px;padding-inline:6px;border-radius:9px;background:var(--tint);color:var(--accent-text);font:700 15px var(--font-sans)}
.ep-check{display:inline-flex;align-items:center;gap:8px;min-height:44px;font-weight:700;cursor:pointer;padding-inline:6px}.ep-check input{width:21px;height:21px;accent-color:var(--good)}
.ep-done{background:color-mix(in oklab,var(--good) 8%,var(--card))}
.ep-progress{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:20px}.ep-progress .ep-bar{flex:1 1 160px}
.ep-files{display:flex;flex-wrap:wrap;gap:12px;margin-top:14px}.ep-file{width:170px;display:grid;grid-template-columns:1fr auto;gap:4px;align-items:center}.ep-file>.ep-thumb,.ep-file>video{grid-column:1/-1}
.ep-thumb img,.ep-file video{width:100%;height:220px;object-fit:cover;border-radius:14px;background:var(--line)}.ep-file video{object-fit:contain;background:#000}
.ep-lines{display:grid;gap:10px;justify-items:start;margin-top:12px;padding:14px;border-radius:18px;background:var(--tint)}.ep-line{width:100%;padding:8px 8px 14px 16px;border-radius:14px;background:var(--card)}.ep-line .ep-text{margin-top:4px}.ep-line .ep-row>b{flex:1 1 180px}
.ep-backup{margin-top:22px;padding:14px 16px 18px;border-radius:18px;background:var(--tint)}.ep-backup h4{font:600 17px var(--font-display)}.ep-refs{margin-top:16px}.ep-refs ol{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin:8px 0 0;padding:0;list-style:none;max-width:700px}.ep-refs li{position:relative;display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 4px}.ep-refs .ep-num{position:absolute;top:8px;left:8px;margin:0;z-index:1;pointer-events:none}.ep-refs .ep-thumb{grid-column:1/-1;aspect-ratio:9/16;border-radius:14px;overflow:hidden;background:var(--line)}.ep-refs .ep-thumb img{height:100%}.ep-await{order:-1;grid-column:1/-1;aspect-ratio:9/16;display:grid;place-items:center;padding:14px;text-align:center;border:2px dashed var(--line);border-radius:14px}.ep-refs b{font-size:14px;overflow-wrap:anywhere}
.ep-story>.ep-card{margin-top:14px}.ep-chapter{margin-top:18px;padding-top:12px;border-top:1px solid var(--line)}.ep-chapter .ep-text{margin-top:4px;line-height:1.65}
.ep-wide{width:auto;display:flex;flex-wrap:wrap;gap:10px}.ep-wide audio{height:44px;max-width:100%}.ep-fname{font-size:14px;overflow-wrap:anywhere}
.ep-empty{padding:36px 22px;text-align:center;border:2px dashed var(--line);border-radius:24px;display:grid;gap:12px;justify-items:center}.ep-pad{padding:4px 2px}
.ep-dlg{margin:auto;width:min(720px,calc(100% - 24px));max-height:calc(100dvh - 24px);padding:24px;border-radius:28px;background:var(--bg);color:var(--ink);overflow-y:auto}.ep-dlg form{display:grid;gap:14px}
.ep-dlg label.ep-f{display:grid;gap:5px;font-weight:700}.ep-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:14px}.ep-two{align-items:start}
.ep-dlg textarea{min-height:min(46dvh,340px);font-weight:400}.ep-err{color:var(--bad);font-weight:700}.ep-foot{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.ep-foot .ep-danger{margin-right:auto}
.ep-swatches{display:flex;flex-wrap:wrap;gap:6px}.ep-swatches label{display:grid;place-items:center;width:44px;height:44px;cursor:pointer}.ep-swatches input{appearance:none;width:34px;height:34px;border-radius:50%;background:var(--f);cursor:pointer}.ep-swatches input:checked{box-shadow:0 0 0 3px var(--bg),0 0 0 6px var(--ink)}
.ep-drop{border:2px dashed var(--line);border-radius:18px;padding:14px;display:grid;gap:8px}.ep-drop.ep-over{border-color:var(--accent);background:var(--tint)}.ep-pick{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ep-view{background:none;padding:0;width:auto;max-width:calc(100% - 24px)}.ep-view img{max-height:86dvh;border-radius:18px;margin:auto}
.ep-where{margin-top:30px;max-width:75ch;display:grid;gap:12px;justify-items:start}.ep-lock{display:grid;gap:14px;margin-bottom:26px}.ep-pass{flex:1 1 240px;letter-spacing:.04em}.ep-stack[open]{display:grid;gap:14px}
.ep-toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:60;background:#2d2342;color:#fff;font-weight:700;padding:11px 20px;border-radius:18px;max-width:calc(100% - 32px)}
@media(max-width:600px){.ep-prog{display:none}.ep-card{padding:16px 14px}.ep-file{width:calc(50% - 6px)}.ep-wide{width:100%}}`;

export function mount(root, sub) {
  if (!document.getElementById("ep-css")) { const s = document.createElement("style"); s.id = "ep-css"; s.textContent = CSS; document.head.append(s) }
  const [fid, eid] = sub.split("-");
  root.classList.add("ep");
  const body = document.createElement("div");
  root.replaceChildren(body);
  const drawn = new Map();
  let dead = false, toastTimer;

  function draw() {
    if (dead) return;
    let list;
    const msg = (t, p, more = "") => [head("Episaro", "", ""), ["msg", `<div class="ep-empty"><h2>${t}</h2><p>${p}</p>${more}</div>`]];
    if (docs) {
      const f = fid && find(fid), e = eid && eid !== "umumi" && find(eid);
      const gone = lock === "locked" ? [head("Episaro", "", "", ["Episaro", "episaro"]), ["lock", lockHtml()]] : msg("Tapılmadı", "Bu qovluq və ya bölüm silinib.", btn("go", "Episaro-ya qayıt", { v: "episaro" }));
      list = !fid ? homeView() : !f ? gone : !eid ? folderView(f) : eid !== "umumi" && !e ? gone : episodeView(f, e || null);
    } else list = state === "none" ? msg("Brauzerin yaddaşı bağlıdır", "Gizli pəncərədə açmısansa, saytı adi pəncərədə aç.")
      : [head("Episaro", "Qovluqlar açılır…", "")];
    const keys = new Set(list.map(b => b[0]));
    for (const [k, v] of drawn) if (!keys.has(k)) { v.el.remove(); drawn.delete(k) }
    let prev = null;
    for (const [k, html] of list) {
      let v = drawn.get(k);
      if (!v) { v = { el: document.createElement("div"), html: null }; drawn.set(k, v) }
      if (v.html !== html) {
        const a = document.activeElement, back = v.el.contains(a) && a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.id ? `[data-id="${CSS_escape(a.dataset.id)}"]` : ""}` : "";
        v.el.innerHTML = html; v.html = html;
        if (back) v.el.querySelector(back)?.focus({ preventScroll: true });
      }
      const next = prev ? prev.nextSibling : body.firstChild;
      if (next !== v.el) body.insertBefore(v.el, next);
      prev = v.el;
    }
  }
  const CSS_escape = s => window.CSS.escape(s);
  function toast(t) {
    document.querySelector(".ep-toast")?.remove();
    const d = document.createElement("div"); d.className = "ep-toast"; d.setAttribute("role", "status"); d.textContent = t;
    (root.querySelector("dialog[open]") || document.body).append(d); clearTimeout(toastTimer); toastTimer = setTimeout(() => d.remove(), 2600);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Kopyalandı") }
    catch {
      const t = document.createElement("textarea"); t.value = text; root.append(t); t.select();
      const ok = document.execCommand("copy"); t.remove(); toast(ok ? "Kopyalandı" : "Kopyalamaq alınmadı, mətni əllə seç");
    }
  }
  function dialog(html, cls = "") {
    const d = document.createElement("dialog"); d.className = "ep-dlg " + cls; d.innerHTML = html; root.append(d);
    d.addEventListener("close", () => d.remove()); d.showModal(); return d;
  }

  /* One editor for folders, episodes and items. The unsaved text is kept in this browser until saved or cancelled. */
  function editor({ key, title, fields, files, del, save, focus }) {
    const draftKey = "episaro-draft:" + key;
    let draft = null; try { draft = JSON.parse(store.get(draftKey)) } catch {}
    const val = f => draft && f.name in draft ? draft[f.name] : f.value ?? "";
    const input = f => f.kind === "area" ? `<label class="ep-f">${f.label}<textarea class="field" name="${f.name}" placeholder="${esc(f.hint || "")}">${esc(val(f))}</textarea></label>`
      : f.kind === "select" ? `<label class="ep-f">${f.label}<select class="field" name="${f.name}">${f.options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${v === val(f) ? "selected" : ""}>${esc(t)}</option>` }).join("")}</select></label>`
      : f.kind === "color" ? `<div class="ep-f"><b>${f.label}</b><div class="ep-swatches">${COLORS.map((c, i) => `<label><input type="radio" name="${f.name}" value="${i}" style="--f:${c}" aria-label="Rəng ${i + 1}" ${i === (+val(f) || 0) ? "checked" : ""}></label>`).join("")}</div></div>`
      : `<label class="ep-f">${f.label}<input class="field" name="${f.name}" type="${f.kind || "text"}" ${f.kind === "number" ? 'min="0" step="1"' : ""} ${f.need ? "required" : ""} value="${esc(val(f))}" placeholder="${esc(f.hint || "")}" autocomplete="off"></label>`;
    const short = fields.filter(f => f.kind !== "area"), areas = fields.filter(f => f.kind === "area");
    const d = dialog(`<form novalidate><h2>${esc(title)}</h2>${draft ? `<p class="ep-soft">Yarımçıq qalan mətnin bərpa olundu.</p>` : ""}<div class="ep-two">${short.map(input).join("")}</div>${areas.map(input).join("")}${files ? `<div class="ep-drop"><div class="ep-picks"></div><label class="ep-btn" style="cursor:pointer">${icon("plus")}<span>Fayl seç</span><input type="file" multiple class="sr-only"></label><p class="ep-soft">Şəkil, video, səs və ya sənəd. Faylları bura sürükləyə də bilərsən.</p></div>` : ""}<p class="ep-err" role="alert" hidden></p><div class="ep-foot">${del ? btn("x-del", "Sil", { cls: "ep-danger" }) : ""}${btn("x-cancel", "Ləğv et")}<button class="ep-btn ep-main"><span>Yadda saxla</span></button></div></form>`);
    const form = d.querySelector("form"), err = d.querySelector(".ep-err"), ok = form.querySelector(".ep-foot .ep-main");
    const read = () => Object.fromEntries(fields.map(f => [f.name, form.elements[f.name].value]));
    let keep = (files || []).slice(), fresh = [], busy = false, saved = false;
    const picks = d.querySelector(".ep-picks");
    const showPicks = () => { if (picks) picks.innerHTML = [...keep, ...fresh].map((f, i) => `<div class="ep-pick"><span class="ep-fname">${esc(f.name)} <span class="ep-soft">${size(f.size)}</span></span>${btn("x-file", "", { d: i, v: String(i), icon: "close", label: "Çıxar" })}</div>`).join("") };
    const add = l => { fresh.push(...l); const t = form.elements.title; if (t && !t.value && l[0]) t.value = l[0].name.replace(/\.[^.]+$/, ""); showPicks() };
    const fail = t => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: "nearest" }) };
    showPicks();
    d.addEventListener("close", () => { if (!saved) void dropFiles(keep.filter(f => !(files || []).includes(f))) });
    form.addEventListener("input", e => { if (e.target.type !== "file") store.set(draftKey, JSON.stringify(read())) });
    d.querySelector("input[type=file]")?.addEventListener("change", e => { add(e.target.files); e.target.value = "" });
    const drop = d.querySelector(".ep-drop");
    if (drop) {
      d.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("ep-over") });
      d.addEventListener("dragleave", () => drop.classList.remove("ep-over"));
      d.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("ep-over"); add(e.dataTransfer.files) });
    }
    d.addEventListener("cancel", e => { if (busy) e.preventDefault() });
    d.addEventListener("click", async e => {
      const b = e.target.closest("[data-act]"); if (!b || busy) return;
      if (b.dataset.act === "x-cancel") { store.set(draftKey); d.close() }
      if (b.dataset.act === "x-file") { const i = +b.dataset.v; i < keep.length ? keep.splice(i, 1) : fresh.splice(i - keep.length, 1); showPicks() }
      if (b.dataset.act === "x-del") {
        if (b.dataset.sure) { busy = true; b.disabled = ok.disabled = true; try { await del.run(); store.set(draftKey); d.close(); toast("Silindi") } catch (x) { busy = false; b.disabled = ok.disabled = false; fail(says(x)) } }
        else { b.dataset.sure = 1; b.querySelector("span").textContent = "Bəli, sil"; fail(del.ask) }
      }
    });
    form.addEventListener("submit", async e => {
      e.preventDefault(); if (busy) return;
      const need = fields.find(f => f.need && !form.elements[f.name].value.trim());
      if (need) { fail(`“${need.label}” boş qalıb.`); form.elements[need.name].focus(); return }
      busy = true; err.hidden = true; ok.disabled = true;
      const label = ok.querySelector("span");
      try {
        while (fresh.length) { label.textContent = `Yüklənir: ${fresh[0].name.slice(0, 24)}`; keep.push(await putFile(fresh[0])); fresh.shift(); showPicks() }
        label.textContent = "Saxlanılır…";
        await save(read(), keep); saved = true;
        await dropFiles((files || []).filter(f => !keep.includes(f)));
        store.set(draftKey); d.close(); toast("Yadda saxlanıldı");
      } catch (x) { fail(says(x)) }
      busy = false; ok.disabled = false; label.textContent = "Yadda saxla";
    });
    const first = form.elements[focus || fields[0].name]; first?.focus?.();
  }
  async function removeAll(list) {
    const ids = new Set(list.map(x => x.id));
    await delMany([...ids].map(id => "d:" + id), idb); docs = docs.filter(d => !ids.has(d.id));
    await dropFiles(list.flatMap(x => x.files || [])); tabs?.postMessage("saved"); tell();
  }
  function importer() {
    const d = dialog(`<h2>Paketi əlavə et</h2><p class="ep-soft">Claude-un verdiyi paketi bura yapışdır və ya saxladığın nüsxəni seç. Eyni bölüm və ya prompt varsa yenilənir, qalan hər şey yerində qalır.</p><label class="ep-f">Paket<textarea class="field" name="pack"></textarea></label><p class="ep-err" role="alert" hidden></p><div class="ep-foot"><label class="ep-btn" style="cursor:pointer;margin-right:auto"><span>Fayldan seç</span><input type="file" class="sr-only" accept=".json,application/json"></label>${btn("x-cancel", "Ləğv et")}${btn("x-add", "Əlavə et", { cls: "ep-main" })}</div>`);
    d.classList.add("ep-stack");
    const err = d.querySelector(".ep-err"), t = d.querySelector("textarea");
    const run = async text => { try { const n = await readPack(text); d.close(); toast(`${n} qeyd əlavə olundu`) } catch (x) { err.textContent = says(x); err.hidden = false } };
    d.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b?.dataset.act === "x-cancel") d.close(); if (b?.dataset.act === "x-add") void run(t.value) });
    d.querySelector("input[type=file]").addEventListener("change", async e => { const f = e.target.files[0]; if (f) void run(await f.text()); e.target.value = "" });
    t.focus();
  }

  const editFolder = f => editor({
    key: f?.id || "new-folder", title: f ? "Qovluğu düzəlt" : "Yeni qovluq",
    fields: [{ name: "title", label: "Ad", value: f?.title, need: true, hint: "Filmin və ya serialın adı" }, { name: "type", label: "Növ", kind: "select", options: TYPES, value: f?.type || TYPES[0] }, { name: "color", label: "Rəng", kind: "color", value: f ? f.color : folders().length % COLORS.length }, { name: "story", label: "Hekayə", kind: "area", value: f?.story, hint: "Qısa məzmun, obrazlar, üslub qaydaları" }],
    del: f && { ask: `“${f.title}” qovluğu içindəki ${episodes(f.id).length} bölüm və ${items(f.id).length} materialla birlikdə silinəcək. Geri qaytarmaq olmur.`, run: async () => { await removeAll([...items(f.id), ...episodes(f.id), f]); go("episaro") } },
    save: async v => { const data = { title: v.title.trim(), type: v.type, color: +v.color, story: v.story }; if (f) await patch(f.id, data); else { const id = newId(); await write([{ id, kind: "folder", order: Date.now(), ...data }]); go("episaro-" + id) } },
  });
  const editEpisode = (folder, e, focus) => editor({
    key: e?.id || "new-episode-" + folder, title: e ? "Bölümü düzəlt" : "Yeni bölüm", focus: focus || "title",
    fields: [{ name: "no", label: "Nömrə", kind: "number", value: e ? e.no : 1 + Math.max(0, ...episodes(folder).map(x => +x.no || 0)), need: true }, { name: "title", label: "Ad", value: e?.title, hint: "İstəsən boş saxla" }, { name: "script", label: "Ssenari", kind: "area", value: e?.script, hint: "Səhnələr və dialoqlar" }],
    del: e && { ask: `Bu bölüm içindəki ${items(folder, e.id).length} materialla birlikdə silinəcək. Geri qaytarmaq olmur.`, run: async () => { await removeAll([...items(folder, e.id), e]); go("episaro-" + folder) } },
    save: async v => { const data = { no: +v.no || 0, title: v.title.trim(), script: v.script }; if (e) await patch(e.id, data); else { const id = newId(); await write([{ id, kind: "episode", folder, ...data }]); go(`episaro-${folder}-${id}`) } },
  });
  const editItem = (i, folder, episode, type, clip) => {
    const t = i?.type || type, k = t === "story" ? STORY : KINDS.find(x => x[0] === t) || KINDS[4];
    editor({
      key: i?.id || `new-${t}-${folder}-${episode}${clip || ""}`, title: i ? `${k[2]}: ${i.title || ""}` : `Yeni: ${k[2].toLocaleLowerCase("az")}`, files: i?.files || [],
      fields: [{ name: "title", label: "Ad", value: i?.title, need: true, hint: { voice: "Məsələn, Qiz_ses", video: "Məsələn, Klip 1", image: "Məsələn, @qiz" }[t] || "" }, { name: "type", label: "Növ", kind: "select", options: t === "story" ? [["story", "Hekayə"]] : KINDS.filter(x => x[0] !== "note" || t === "note").map(x => [x[0], x[2]]), value: t }, { name: "episode", label: "Harada", kind: "select", options: [["", "Ümumi materiallar"], ...episodes(folder).map(e => [e.id, `${e.no}. ${e.title || "bölüm"}`])], value: episode }, { name: "text", label: isPrompt({ type: t }) ? "Prompt" : "Mətn", kind: "area", value: i?.text, hint: t === "voice" ? "Əsas səs, səsin təsviri, sınaq cümləsi" : "" }],
      del: i && { ask: "Bu material fayllarla birlikdə silinəcək. Geri qaytarmaq olmur.", run: () => removeAll([i]) },
      save: async (v, files) => { const data = { title: v.title.trim(), type: v.type, episode: v.episode, text: v.text, files }; if (i) await patch(i.id, data); else await write([{ id: newId(), kind: "item", folder, done: false, order: Date.now(), ...(clip ? { clip } : {}), ...data }]) },
    });
  };

  const at = b => { const [id, n] = b.dataset.id.split(":"); const i = find(id); return i?.files?.[+n] };
  const acts = {
    go: b => go(b.dataset.v), toggle: b => { const k = b.dataset.id; open.has(k) ? open.delete(k) : open.add(k); draw() },
    "new-folder": () => editFolder(), "edit-folder": b => editFolder(find(b.dataset.id)),
    "new-episode": b => editEpisode(b.dataset.id), "edit-episode": b => { const e = find(b.dataset.id); editEpisode(e.folder, e, b.dataset.v) },
    "new-item": b => { const [f, e] = b.dataset.id.split(":"); editItem(null, f, e, b.dataset.v) }, "new-line": b => { const c = find(b.dataset.id); editItem(null, c.folder, c.episode || "", "voice", c.id) }, "edit-item": b => { const i = find(b.dataset.id); editItem(i, i.folder, i.episode || "") },
    copy: b => copy(find(b.dataset.id).text), "copy-story": b => copy(find(b.dataset.id).story), "copy-script": b => copy(find(b.dataset.id).script),
    "copy-tale": b => copy([find(b.dataset.id).title, ...storyOf(b.dataset.id, b.dataset.v || "").map(i => `${i.title}\n${i.text}`)].join("\n\n")),
    save: async b => { const f = at(b); download(f.name, await fileBlob(f)) },
    import: () => importer(), restore: () => sync(true),
    export: async b => { b.disabled = true; try { download(`episaro-${new Date().toLocaleDateString("sv")}.json`, await buildPack()); toast("Nüsxə saxlanıldı") } finally { b.disabled = false } },
    view: b => { const f = at(b), d = dialog(`<img src="${url(f)}" alt="${esc(f.name)}">`, "ep-view"); d.addEventListener("click", () => d.close()) },
  };
  const click = async e => {
    const b = e.target.closest("[data-act]"); if (!b || b.closest("dialog") || b.type === "checkbox") return;
    try { await acts[b.dataset.act]?.(b) } catch (x) { toast(says(x)) }
  };
  const change = async e => {
    const b = e.target; if (b.closest("dialog")) return;
    if (b.dataset.act === "left") { onlyLeft = b.checked; store.set("episaro-left", onlyLeft ? "1" : null); draw() }
    if (b.dataset.act === "done") try { await patch(b.dataset.id, { done: b.checked }) } catch (x) { b.checked = !b.checked; toast(says(x)) }
  };
  const submit = async e => {
    const f = e.target; if (f.dataset.act !== "unlock") return;
    e.preventDefault();
    const b = f.querySelector("button"), err = f.querySelector(".ep-err"), t = b.querySelector("span");
    if (b.disabled) return;
    b.disabled = true; t.textContent = "Açılır…"; err.hidden = true;
    try { await unlock(f.elements.password.value); toast("Açıldı") }
    catch (x) { err.textContent = says(x); err.hidden = false }
    b.disabled = false; t.textContent = "Aç";
  };
  const seen = () => { if (document.visibilityState === "visible" && idb && docs && Date.now() - lastSync > 60000 && !editing()) void sync() };
  root.addEventListener("submit", submit); document.addEventListener("visibilitychange", seen); notify = toast; seen();
  root.addEventListener("click", click); root.addEventListener("change", change);
  listeners.add(draw); draw(); start();
  return () => { dead = true; notify = null; root.removeEventListener("submit", submit); document.removeEventListener("visibilitychange", seen); listeners.delete(draw); root.removeEventListener("click", click); root.removeEventListener("change", change); root.replaceChildren() };
}
