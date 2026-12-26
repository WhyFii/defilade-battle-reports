"use strict";
/* Runs the Rust reader (src/online.rs) away from the page, so that reading never freezes it.
   Reports are kept in this browser's own storage and are sent nowhere. */
let rust = null, files = null, starting = null;
const module = (async () => {
  const r = await fetch("viewer.wasm");
  if (!r.ok) throw new Error(`viewer.wasm ${r.status}`);
  return WebAssembly.compile(await r.arrayBuffer());
})();
module.catch(() => {}); // told to whoever asks first

/* ---------- the browser's storage ---------- */
const store = (() => {
  let db;
  const open = () => db ||= new Promise((yes, no) => {
    const r = indexedDB.open("defilade-reports", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("zips");
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
  });
  const run = async (mode, work) => {
    const t = (await open()).transaction("zips", mode), r = work(t.objectStore("zips"));
    return new Promise((yes, no) => { t.oncomplete = () => yes(r.result); t.onerror = t.onabort = () => no(t.error); });
  };
  return {
    async all() {
      const [names, blobs] = await Promise.all([run("readonly", (s) => s.getAllKeys()), run("readonly", (s) => s.getAll())]);
      return new Map(names.map((n, i) => [n, blobs[i]]));
    },
    keep: (name, blob) => run("readwrite", (s) => s.put(blob, name)),
    clear: () => run("readwrite", (s) => s.clear()),
  };
})();

/* ---------- the Rust side ---------- */
const load = async () => (await WebAssembly.instantiate(await module, {})).exports;
function give(bytes, r = rust) { const at = r.reserve(bytes.length); new Uint8Array(r.memory.buffer, at, bytes.length).set(bytes); }
const answer = (r = rust) => new Uint8Array(r.memory.buffer, r.answer(), r.answer_len()).slice();
const text = (s) => new TextEncoder().encode(s);
function check(ok, r = rust) { if (!ok) throw new Error(new TextDecoder().decode(answer(r))); return answer(r); }
async function addZip(name, blob, r = rust) {
  const zip = new Uint8Array(await blob.arrayBuffer()), n = text(name), both = new Uint8Array(n.length + zip.length);
  both.set(n); both.set(zip, n.length);
  give(both, r); check(r.add(n.length), r);
}
async function start() {
  rust = await load();
  if (!files) try { files = await store.all(); } catch { files = new Map(); } // private windows may have no storage
  for (const [name, blob] of files) try { await addZip(name, blob); } catch (e) { console.warn(name, e); }
}
const ready = () => starting ||= start().catch((e) => { starting = null; throw e; });

/* ---------- battles to look at before adding any ---------- */
/* examples.json lists them; each has a zip of its own, fetched when it is opened. The open one gets a reader
   to itself, thrown away with the next, as a phone has little memory to spare. */
let examples = [], shown = { id: "", rust: null };
const MOVED = { example_1: "example_2026-12-26_08-38-25_1", example_2: "example_2026-12-25_22-52-29_5", example_3: "example_2026-12-25_22-52-29_3" }; // links from before
async function example(id) {
  id = MOVED[id] || id;
  if (shown.id === id) return shown;
  shown = { id: "", rust: null };
  const r = await fetch(`examples/${encodeURIComponent(id)}.zip`).catch(() => null);
  if (r?.status === 404) throw new Error("no such battle");
  if (!r?.ok) throw new Error("This example is not on this device yet. Check your internet connection and try again.");
  const own = await load();
  await addZip(id, await r.blob(), own);
  check(own.list(), own);
  return shown = { id, rust: own };
}
/** Asks the reader that has the battle. */
async function about(id, what) {
  const from = id.startsWith("example_") ? await example(id) : { id, rust };
  give(text(from.id), from.rust);
  return check(from.rust[what](), from.rust);
}
function listing() {
  const all = JSON.parse(new TextDecoder().decode(check(rust.list())));
  all.battles.push(...examples);
  return text(JSON.stringify(all));
}

const work = {
  library: listing,
  battle: (id) => about(id, "battle"),
  frames: (id) => about(id, "frames"),
  /** Asked for last, so that a slow connection holds nothing up. */
  async examples() {
    if (!examples.length) { const r = await fetch("examples.json"); if (r.ok) examples = await r.json(); }
    return listing();
  },
  async upload(name, blob) {
    if (files.has(name) && files.get(name).size === blob.size) return listing();
    const again = files.has(name);
    await addZip(name, blob);
    files.set(name, blob);
    let kept = true;
    try { await store.keep(name, blob); } catch { kept = false; }
    if (again) { await start(); } // the older report of that name goes
    const list = listing();
    return kept ? list : { list, warning: "full" };
  },
  async forget() { await store.clear().catch(() => {}); files = new Map(); await start(); return listing(); },
};
// One at a time: the Rust side has a single place for answers.
let line = Promise.resolve();
onmessage = ({ data: { n, what, args } }) => {
  line = line.then(async () => {
    try {
      await ready();
      const done = await work[what](...args), body = done.list || done;
      postMessage({ n, body, warning: done.warning }, [body.buffer]);
    } catch (e) {
      if (e instanceof WebAssembly.RuntimeError || e instanceof RangeError) { starting = null; shown = { id: "", rust: null }; e = new Error("This report is too large or damaged to open here."); }
      postMessage({ n, error: e.message });
    }
  });
};
