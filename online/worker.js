"use strict";
/* Runs the Rust reader (src/online.rs) away from the page, so that reading never freezes it.
   Reports are kept in this browser's own storage and are sent nowhere. */
let rust = null, files = null, starting = null, examples = null;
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
function give(bytes) { const at = rust.reserve(bytes.length); new Uint8Array(rust.memory.buffer, at, bytes.length).set(bytes); }
const answer = () => new Uint8Array(rust.memory.buffer, rust.answer(), rust.answer_len()).slice();
const text = (s) => new TextEncoder().encode(s);
function check(ok) { if (!ok) throw new Error(new TextDecoder().decode(answer())); return answer(); }
async function addZip(name, blob) {
  const zip = new Uint8Array(await blob.arrayBuffer()), n = text(name), both = new Uint8Array(n.length + zip.length);
  both.set(n); both.set(zip, n.length);
  give(both); check(rust.add(n.length));
}
async function start() {
  rust = (await WebAssembly.instantiate(await module, {})).exports;
  if (!files) try { files = await store.all(); } catch { files = new Map(); } // private windows may have no storage
  if (examples) await addZip("examples.zip", examples);
  for (const [name, blob] of files) try { await addZip(name, blob); } catch (e) { console.warn(name, e); }
}
const ready = () => starting ||= start().catch((e) => { starting = null; throw e; });

const work = {
  library: () => check(rust.list()),
  battle: (id) => { give(text(id)); return check(rust.battle()); },
  frames: (id) => { give(text(id)); return check(rust.frames()); },
  /** Battles to look at before adding any. Asked for last, so that a slow download holds nothing up. */
  async examples() {
    if (!examples) { const r = await fetch("examples.zip"); if (r.ok) await addZip("examples.zip", examples = await r.blob()); }
    return check(rust.list());
  },
  async upload(name, blob) {
    if (files.has(name) && files.get(name).size === blob.size) return check(rust.list());
    const again = files.has(name);
    await addZip(name, blob);
    files.set(name, blob);
    let kept = true;
    try { await store.keep(name, blob); } catch { kept = false; }
    if (again) { await start(); } // the older report of that name goes
    const list = check(rust.list());
    return kept ? list : { list, warning: "full" };
  },
  async forget() { await store.clear().catch(() => {}); files = new Map(); await start(); return check(rust.list()); },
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
      if (e instanceof WebAssembly.RuntimeError || e instanceof RangeError) { starting = null; e = new Error("This report is too large or damaged to open here."); }
      postMessage({ n, error: e.message });
    }
  });
};
