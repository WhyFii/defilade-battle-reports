"use strict";
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const remembers = (key) => { try { return localStorage.getItem(key) !== null; } catch { return false; } };
const INK = "#23281f", SOFT = "#5d6455", PAPER = "#fbfaf5";
const COLORS = { BLUE: "#1f5fbf", RED: "#a81f1a", REBELS: "#c98a00", MILITIA: "#2f9c86" };
const GROUND = { GRASSLAND: "#dde3cc", WINTER: "#e7ecef", "DESERT RUINS": "#ecdfc3" };
const FONT = "Bahnschrift, 'DIN Alternate', 'Segoe UI', sans-serif";
const MAN = 0, VEHICLE = 1, BUILDING = 2, BASE = 255, DOWN = 1;

const colorOf = (side) => side ? COLORS[side.name] || COLORS[side.faction] || SOFT : SOFT;
const chip = (side) => {
  const c = el("span", { className: "chip" });
  c.style.background = colorOf(side);
  return c;
};
const time = (s) => {
  s = Math.max(0, Math.floor(s));
  const two = (n) => String(n).padStart(2, "0"), h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
const plain = (s) => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "";
const nice = (s) => wordOf(s) || plain(s);
const decimal = (n) => n.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Index of the last entry of a sorted list that is <= v, or -1. */
const lastAt = (list, v, get = (x) => x) => {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (get(list[mid]) <= v) lo = mid + 1; else hi = mid; }
  return lo - 1;
};
const count = (n, one) => `${n} ${T(one)}${n === 1 || language === "id" ? "" : "s"}`;
const notice = (text) => { $("notice").textContent = text; };

/** The online version answers from inside the browser; see online/online.js. */
const online = typeof Online !== "undefined";
async function api(url, options) {
  const r = await (online ? Online.ask(url, options) : fetch(url, options)).catch((e) => { throw new Error(tellError(e.message)); });
  if (!r.ok) throw new Error(tellError((await r.json().catch(() => ({}))).error || "") || T("The viewer answered {0}", r.status));
  return r;
}

translatePage();
$("language").value = language;
$("language").onchange = (e) => {
  try { localStorage.setItem("language", e.target.value); } catch { return notice("Storage is off in this browser, so the language cannot be kept."); }
  // Come back to the same moment.
  if (B) history.replaceState(null, "", `#${B.id}@${Math.round(now)}`);
  location.reload();
};

/* On a narrow screen one section shows at a time. */
function goTo(place) {
  document.body.dataset.place = place;
  for (const b of $("places").children) b.setAttribute("aria-current", b.dataset.place === place);
}
$("places").onclick = (e) => { if (e.target.dataset.place) goTo(e.target.dataset.place); };
const narrow = matchMedia("(max-width: 1050px)");

if (online) {
  $("rescan").hidden = true;
  $("result").querySelector("[value=replay]").remove();
  $("private").textContent = T("Your reports are opened and kept in this browser only. They are not uploaded anywhere.");
  $("forget").onclick = async () => {
    if (!confirm(T("Remove every report kept in this browser? The files themselves stay where they are."))) return;
    try { await api("/api/forget"); location.replace(location.pathname); } catch (e) { notice(e.message); }
  };
}

/* ---------- library ---------- */

let library = [];
const resultOf = (b) => b.outcome?.you_won == null ? "none" : b.outcome.you_won ? "won" : "lost";
const resultText = { won: T("Won"), lost: T("Lost"), none: T("No result") };

/** The online version comes with a few battles to look at. They count as nobody's. */
const isExample = (b) => b.id.startsWith("example_");
function showLibrary(data) {
  library = [...data.battles.filter((b) => !isExample(b)), ...data.battles.filter(isExample)];
  const real = library.filter((b) => !b.watched && !isExample(b)), reports = data.reports, won = real.filter((b) => resultOf(b) === "won").length, lost = real.filter((b) => resultOf(b) === "lost").length;
  $("count").textContent = T("{0} battles in {1} reports: {2} won, {3} lost", real.length, reports, won, lost);
  if (online) $("forget").hidden = !reports;
  if (!reports && online) $("count").textContent = T("Pick a battle below to watch it, or open your own report.");
  else if (!real.length) $("count").textContent = T("No battles yet. Defilade saves report zips to a folder named “Defilade reports” on your desktop. Add one here, or drop it on the page.");
  if (data.problems.length) notice(T("{0} files could not be read. First: {1}", data.problems.length, data.problems[0]));
  $("helpwatch").disabled = !library.length;
  listBattles();
}

/** "3v3" for a match between players. */
const sizeOf = (b) => /VERSUS|CO-OP/.test(b.kind) && b.head.sides.every((s) => s.armies) ? b.head.sides.map((s) => s.armies).join("v") : "";
/** Says how many players of a side the report does not name. Only sure where every army had a player. */
function unnamed(b, side) {
  const n = /VERSUS/.test(b.kind) ? side.armies - side.players.length : 0;
  return n > 0 ? [T("+{0} unnamed", n)] : [];
}

function listBattles() {
  const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean), want = $("result").value;
  const out = [];
  let day = "", examples = false;
  for (const b of library) {
    const h = b.head, names = h.sides.map((s) => s.name);
    const text = [h.started, h.style, nice(h.style), h.mode, b.kind, tellKind(b.kind), ...names, ...names.map(nice), ...h.sides.flatMap((s) => [s.general, ...s.players]), h.host, sizeOf(b)].join(" ").toLowerCase();
    const fits = want === "watched" ? b.watched : !b.watched && (!want || (want === "replay" ? b.has_replay : resultOf(b) === want));
    if (!fits || !words.every((w) => text.includes(w))) continue;
    const [date, clock] = h.started.split(" ");
    if (isExample(b) && !examples) { examples = true; day = ""; out.push(el("h2", { textContent: T("Examples") })); }
    if (date !== day) {
      day = date;
      out.push(el("h3", { textContent: new Date(date + "T12:00").toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "long" }) }));
    }
    const sides = el("span");
    h.sides.forEach((s, i) => sides.append(i ? T(" v ") : "", chip(s), nice(s.name), ...(s.players.length ? [" ", el("bdi", { className: "soft", textContent: `(${[...s.players, ...unnamed(b, s)].join(", ")})` })] : [])));
    if (h.host) sides.append(" ", el("bdi", { className: "soft", textContent: `(${T("host: {0}", h.host)})` }));
    const row = el("button", { type: "button", className: "battle", onclick: () => { location.hash = b.id; goTo("main"); } },
      el("div", {}, sides, el("span", { textContent: resultText[resultOf(b)] })),
      el("div", { className: "soft" }, [`${clock?.slice(0, 5) ?? ""}  ${nice(h.style)}`, sizeOf(b)].filter(Boolean).join("  "), el("span", { textContent: b.duration ? time(b.duration) : "" })));
    row.dataset.id = b.id;
    row.setAttribute("aria-current", b.id === B?.id);
    out.push(row);
  }
  $("battles").replaceChildren(...(out.length ? out : [el("p", { className: "block soft", textContent: library.length ? T("No battle matches.") : online ? "" : T("No battles yet. Drop a report zip anywhere on this page.") })]));
}

async function addFiles(files) {
  const had = new Set(library.map((b) => b.id));
  for (const f of files) {
    notice(T("Reading {0}", f.name));
    try {
      showLibrary(await (await api(`/api/upload?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f })).json());
      notice(online && Online.warning ? T("The report is open, but this browser has no room to keep it. Add it again next time.") : "");
    } catch (e) { notice(e.message); return; }
  }
  // Show what just came in, when it is plain which that is.
  const fresh = library.filter((b) => !had.has(b.id) && !b.watched);
  if (online && fresh.length) { location.hash = fresh[0].id; if (fresh.length === 1) goTo("main"); }
}

/* ---------- a battle ---------- */

let B = null;            // the open battle
let now = 0, playing = false, dirty = true;
let picked = 0;          // id of the followed unit
let hover = null;
// whole: refit when the window changes. deep: the 3D view, whose camera also has yaw and pitch.
const view = { x: 0, z: 0, s: 1, whole: true, deep: false, yaw: 0, pitch: 0.85, steered: false };

function decode(buf) {
  const [frames, units] = new Uint32Array(buf, 0, 2);
  let at = 8;
  const take = (Type, n) => { const a = new Type(buf, at, n); at += a.byteLength; return a; };
  return {
    n: frames, time: take(Float32Array, frames), first: take(Uint32Array, frames + 1), id: take(Uint32Array, units),
    x: take(Int16Array, units), z: take(Int16Array, units),
    cls: take(Uint8Array, units), side: take(Uint8Array, units), type: take(Uint8Array, units),
    hp: take(Uint8Array, units), flag: take(Uint8Array, units),
  };
}

let opening = 0;
let fresh = false; // opened and not touched yet, so the big Play button shows
const remember = (key) => { try { localStorage.setItem(key, "1"); } catch { /* asked again next time */ } };
async function openBattle(id, at) {
  const ticket = ++opening;
  setPlaying(false); stopVideo();
  notice(T("Opening the battle"));
  try {
    const path = `/api/battle/${encodeURIComponent(id)}`;
    const [info, raw] = await Promise.all([api(path).then((r) => r.json()), api(path + "/frames").then((r) => r.arrayBuffer())]);
    if (ticket !== opening) return;
    B = { id, ...info, f: decode(raw) };
  } catch (e) {
    if (ticket === opening) notice(e.message);
    return;
  }
  notice(B.duration ? "" : T("This match ended before the battle began, so there is nothing to replay."));
  picked = 0; hover = null; nextIndex.frame = -1;
  now = Math.min(at || 0, B.duration); fresh = B.duration > 0;
  B.tracks = drawTracks();
  if (metric === "tickets" && !B.series.ticket_m.length) setMetric("men"); // rather than an empty chart
  B.shots = Shots.find(B); Shots.clear();
  B.moments = Moments.find(B, sayEvent); momentKey = "";
  $("moments").hidden = !B.moments.length; $("share").hidden = !online;
  loadPicture();
  if (tab === "ai" && !B.minds.length) tab = "moments";
  const h = B.head, o = B.outcome, km = decimal(h.half * 2 / 1000);
  document.title = `${h.sides.map((s) => nice(s.name)).join(T(" v "))}, ${h.started}`;
  $("title").firstElementChild.textContent = o ? T("{0} won: {1}", nice(o.winner), tellReason(o.reason)) : T("No result in the report");
  $("title").querySelector("p").textContent = [h.started.slice(0, 16), `${nice(h.style)}, ${T("{0} km across", km)}`, nice(B.rules), sizeOf(B), tellKind(B.kind), B.head.host && T("host: {0}", B.head.host), time(B.duration), h.build.split(" ")[0]].filter(Boolean).join("  ·  ");
  for (const b of document.querySelectorAll(".battle")) b.setAttribute("aria-current", b.dataset.id === id);
  // Scrolls the list alone; scrollIntoView would also move the page in a narrow window.
  const list = $("battles"), row = list.querySelector("[aria-current=true]");
  if (row) {
    const l = list.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < l.top || r.bottom > l.bottom) list.scrollTop += r.top - l.top - l.height / 3;
  }
  $("replay").hidden = !B.replay; $("clipnote").textContent = B.replay ? T("Recorded in {0}. A newer game may refuse it.", B.replay.build.split(" ")[0]) : "";
  buildArmies(); fit(); buildLayers(); buildTabs(); buildScore(); buildPanel(); seek(now);
}

function seek(t) {
  if (!B) return;
  now = Math.max(0, Math.min(t, B.duration));
  Shots.clear();
  dirty = true;
}
function setPlaying(on) {
  if (on && B && now >= B.duration) now = 0;
  playing = on && !!B;
  if (playing) { fresh = false; if (!remembers("coached")) $("coach").hidden = false; }
  dirty = true;
  $("play").textContent = T(playing ? "Pause" : "Play");
}

/* ---------- map ---------- */

const LAYERS = [
  ["men", "Soldiers", true], ["veh", "Vehicles", true], ["str", "Bases and buildings", true],
  ["signs", "Map symbols", true, () => view.deep],
  ["picture", "Map picture", true, () => B.picture], ["land", "Place names and flats", true, () => B.land],
  ["shots", "Killing shots", true], ["guessed", "Other hits (guessed)", true],
  ["tracks", "Vehicle tracks", true], ["loss", "Losses so far", false],
  ["plan", "AI orders", true, () => B.minds.length], ["guess", "Where the AI thinks you are", false, () => B.minds.length],
];
const on = Object.fromEntries(LAYERS.map((l) => [l[0], l[2]]));
let folded = true;
function buildLayers() {
  const pick = el("select", { onchange: () => setSymbols(pick.value) }, el("option", { value: "nato", textContent: "NATO" }), el("option", { value: "russian", textContent: T("Russian") }));
  pick.value = symbols;
  const fold = el("button", { type: "button", textContent: T("Show"), onclick: () => { folded = !folded; $("layers").classList.toggle("closed", folded); fold.setAttribute("aria-expanded", !folded); } });
  fold.setAttribute("aria-expanded", !folded); $("layers").classList.toggle("closed", folded);
  $("layers").replaceChildren(el("legend", {}, fold), ...LAYERS.filter((l) => !l[3] || l[3]()).map(([key, text]) => {
    const box = el("input", { type: "checkbox", checked: on[key], onchange: () => { on[key] = box.checked; dirty = true; } });
    return el("label", {}, box, " " + T(text));
  }), el("label", { className: "choice" }, T("Symbols "), pick));
}
/** A colour for every player, in matches where a side has more than one. */
let byPlayer = remembers("byplayer");
const manyArmies = () => B.head.sides.every((s) => s.armies) && B.head.sides.some((s) => s.armies > 1);
const playersShown = () => byPlayer && manyArmies();
const armyOf = (u) => { const a = (B.owners ||= Armies.owners(B))[u.id]; return a < B.head.sides[u.side]?.armies ? a : -1; };
const paint = (u) => {
  const army = playersShown() ? armyOf(u) : -1;
  return army < 0 ? colorOf(B.head.sides[u.side]) : armyColors()[u.side][army];
};
function armyColors() {
  if (B.colors) return B.colors;
  B.colors = Armies.colors(B.head.sides);
  try { // the ones picked by hand
    const own = JSON.parse(localStorage.getItem(`colors:${B.id}`) || "[]");
    for (const [side, army, color] of own) if (B.colors[side]?.[army] && /^#[0-9a-f]{6}$/.test(color)) B.colors[side][army] = color;
  } catch { /* the usual ones, then */ }
  return B.colors;
}
function pickColor(side, army, color) {
  armyColors()[side][army] = color; dirty = true;
  try { localStorage.setItem(`colors:${B.id}`, JSON.stringify(B.colors.flatMap((s, i) => s.map((c, k) => [i, k, c])))); } catch { /* lasts until the page closes */ }
}
const armyName = (side, army) => B.head.sides[side].seats[army] || T("Army {0}", army + 1);
/** The strip under the map: the switch, and while it is on, who has which colour. */
function buildArmies() {
  $("armies").hidden = !manyArmies();
  if (!manyArmies()) return;
  const box = el("input", { type: "checkbox", checked: byPlayer, onchange: () => {
    byPlayer = box.checked; dirty = true;
    try { if (byPlayer) localStorage.setItem("byplayer", "1"); else localStorage.removeItem("byplayer"); } catch { /* lasts until the page closes */ }
    buildArmies();
  } });
  const parts = [el("label", {}, box, T("Colour by player"))];
  if (byPlayer) {
    B.head.sides.forEach((s, i) => parts.push(el("span", { className: "side soft", textContent: nice(s.name) }), ...armyColors()[i].map((color, k) => {
      const swatch = el("input", { type: "color", value: color, oninput: () => pickColor(i, k, swatch.value) });
      return el("label", { title: T("Change the colour") }, swatch, el("bdi", { textContent: armyName(i, k) }));
    })));
    const nameless = B.head.sides.some((s) => s.seats.includes(""));
    parts.push(el("span", { className: "soft note", textContent: T("Estimated, about 9 in 10 units right. Press a colour to change it.") + (nameless ? " " + T("A number means the report does not say whose army it was.") : "") }));
  }
  $("armies").replaceChildren(...parts);
  if (view.whole) fit(); // the strip takes room from the map
}
let symbols = "nato";
try { if (localStorage.getItem("symbols") === "russian") symbols = "russian"; } catch { /* storage is off: NATO each time */ }
function setSymbols(set) {
  symbols = set;
  try { localStorage.setItem("symbols", set); } catch { /* lasts until the page closes */ }
  if (B && tab === "key") buildPanel();
  dirty = true;
}
/** The sign a thing is drawn as, in the chosen set. signOf stays NATO, as the 3D models go by it. */
const markOf = (name) => symbols === "russian" ? Russian.of(name) : signOf(name);
// Without frames the Russian signs look smaller, so they are drawn larger.
const drawMark = (g, x, y, h, mark, options) => symbols === "russian" ? Russian.draw(g, x, y, h * 1.2, mark, options) : drawSymbol(g, x, y, h, mark, options);

const map = $("map"), ctx = map.getContext("2d");
function size(canvas) {
  const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return [r.width, r.height, d];
}
function fit() {
  const r = map.getBoundingClientRect();
  Object.assign(view, { x: 0, z: 0, s: (view.deep ? Math.min(r.width * 0.8, r.height * 1.05) : Math.min(r.width, r.height)) / (B.head.half * 2.06), whole: true });
  dirty = true;
}
const toScreen = (x, z, y = 0) => view.deep ? Scene.project(x, y, z) : [(x - view.x) * view.s + map.clientWidth / 2, (z - view.z) * view.s + map.clientHeight / 2];
/** Null in 3D when the pixel is above the horizon. */
const toWorld = (px, py) => view.deep ? Scene.ground(px, py) : [(px - map.clientWidth / 2) / view.s + view.x, (py - map.clientHeight / 2) / view.s + view.z];

/** The recording has no terrain, but every wheel track of the match gives the road net away. */
function drawTracks() {
  const { f, head } = B, S = 1600, k = S / (head.half * 2);
  const c = el("canvas", { width: S, height: S }), g = c.getContext("2d"), last = new Map();
  g.strokeStyle = "rgba(90,78,50,.10)"; g.lineWidth = 1.6;
  for (let i = 0; i < f.n; i++) {
    g.beginPath();
    for (let u = f.first[i]; u < f.first[i + 1]; u++) {
      if (f.cls[u] !== VEHICLE || f.flag[u] === DOWN || signOf(head.hulls[f.type[u]]) === "helicopter") continue;
      const x = (f.x[u] / 10 + head.half) * k, z = (f.z[u] / 10 + head.half) * k, p = last.get(f.id[u]);
      const d = p ? Math.hypot(x - p[0], z - p[1]) : 0;
      if (p && d < 0.8) continue;
      if (p && d < 60 * k) { g.moveTo(p[0], p[1]); g.lineTo(x, z); }
      last.set(f.id[u], [x, z]);
    }
    g.stroke();
  }
  return c;
}

const nextIndex = { frame: -1, ids: new Map() };
/** Every unit at the current moment, moved smoothly between the one-second snapshots. */
function units() {
  const { f } = B, i = Math.max(0, lastAt(f.time, now)), out = [];
  if (!f.n) return out;
  const more = i + 1 < f.n, k = more ? Math.max(0, Math.min(1, (now - f.time[i]) / (f.time[i + 1] - f.time[i]))) : 0;
  if (nextIndex.frame !== i) {
    nextIndex.frame = i; nextIndex.ids.clear();
    if (more) for (let u = f.first[i + 1]; u < f.first[i + 2]; u++) nextIndex.ids.set(f.id[u], u);
  }
  for (let u = f.first[i]; u < f.first[i + 1]; u++) {
    let x = f.x[u] / 10, z = f.z[u] / 10;
    const v = nextIndex.ids.get(f.id[u]);
    if (v !== undefined) {
      const dx = f.x[v] / 10 - x, dz = f.z[v] / 10 - z;
      if (Math.abs(dx) + Math.abs(dz) < 200) { x += dx * k; z += dz * k; }
    }
    out.push({ at: u, next: v, part: k, id: f.id[u], cls: f.cls[u], side: f.side[u], type: f.type[u], hp: f.hp[u], flag: f.flag[u], x, z });
  }
  return out;
}
function nameOf(u) {
  const h = B.head;
  if (u.cls === BUILDING) return u.type === BASE ? "BASE" : h.sheds[u.type] || "BUILDING";
  return (u.cls === MAN ? h.classes : h.hulls)[u.type] || "UNKNOWN";
}

let shown = [];
function drawMap() {
  const [w, h, d] = size(map), { head } = B;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  shown = units();
  const followed = picked && shown.find((u) => u.id === picked);
  if (followed && playing) { view.whole = false; view.x = followed.x; view.z = followed.z; }

  if (view.deep) drawDeep(w, h, d, followed);
  else drawFlat(w, h);

  if (on.loss) {
    ctx.lineWidth = 1.5;
    for (const l of B.losses) {
      if (l.m > now) break;
      cross(...toScreen(l.x, l.z), l.vehicle ? 5 : 2.5, colorOf(head.sides[l.side]));
    }
  }
  drawPoints();
  if (!view.deep || on.signs) {
    if (on.str) for (const u of shown) if (u.cls === BUILDING) drawBuilding(u);
    if (on.men) for (const u of shown) if (u.cls === MAN) drawMan(u);
    if (on.veh) for (const u of shown) if (u.cls === VEHICLE) drawVehicle(u);
  }
  Shots.draw(ctx, frameTime, (x, z, y) => toScreen(x, z, y), view.s, (side) => colorOf(head.sides[side]));
  if (B.minds.length) drawMinds();
  if (followed) drawTrail(followed);
}

function drawFlat(w, h) {
  const { head } = B;
  const [x0, z0] = toScreen(-head.half, -head.half), side = head.half * 2 * view.s;
  ctx.fillStyle = GROUND[head.style] || "#e4e2d3";
  ctx.fillRect(x0, z0, side, side);
  if (B.picture && on.picture) ctx.drawImage(B.picture, x0, z0, side, side);
  const step = view.s > 1.2 ? 100 : view.s > 0.25 ? 250 : 500;
  ctx.strokeStyle = "rgba(35,40,31,.09)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let v = Math.ceil(-head.half / step) * step; v <= head.half; v += step) {
    const [gx, gz] = toScreen(v, v);
    ctx.moveTo(gx, z0); ctx.lineTo(gx, z0 + side); ctx.moveTo(x0, gz); ctx.lineTo(x0 + side, gz);
  }
  ctx.stroke();
  if (on.tracks) ctx.drawImage(B.tracks, x0, z0, side, side);
  if (on.land && B.land) {
    ctx.lineWidth = 1; ctx.strokeStyle = SOFT; ctx.fillStyle = "#a3a194";
    for (const [sections, , x, z] of B.land.flats) {
      const [px, py] = toScreen(x, z), a = Math.max(5, 16 * sections * view.s), b = Math.max(4, 11 * view.s);
      ctx.fillRect(px - a / 2, py - b / 2, a, b); ctx.strokeRect(px - a / 2, py - b / 2, a, b);
    }
  }
  drawScale(w, h, step);
}

/* The 3D view draws the models on a canvas of its own underneath; this canvas then
   carries symbols, names and lines, placed through the same camera by toScreen. */

/** Which way everything faces, worked out once from how it moved. One byte is a full turn. */
function findHeadings() {
  const { f } = B, out = new Uint8Array(f.id.length), last = new Map();
  for (let u = 0; u < out.length; u++) {
    const x = f.x[u], z = f.z[u], p = last.get(f.id[u]);
    if (!p) { last.set(f.id[u], [x, z, out[u] = Math.atan2(-z, -x) * 128 / Math.PI & 255]); continue; }
    if (Math.abs(x - p[0]) + Math.abs(z - p[1]) > 12) { p[2] = Math.atan2(z - p[1], x - p[0]) * 128 / Math.PI & 255; p[0] = x; p[1] = z; }
    out[u] = p[2];
  }
  return out;
}
function headingOf(u) {
  const a = B.headings[u.at], b = u.next === undefined ? a : B.headings[u.next];
  return (a + ((b - a + 384) % 256 - 128) * u.part) * Math.PI / 128;
}
/** Models never shrink below a readable size, so from far off they stand like pieces on a board. */
function bodyOf(u) {
  const name = nameOf(u), sign = signOf(name), down = u.flag === DOWN && u.cls !== BUILDING;
  const model = u.cls === MAN ? Scene.model.man(sign, down) : u.cls === VEHICLE ? Scene.model.vehicle(sign) : Scene.model.building(name);
  const { length, height } = Scene.size(model), pixels = u.cls === MAN ? 6 : model === "truck" ? 11 : u.cls === VEHICLE ? 19 : 22;
  const scale = Math.max(u.cls === BUILDING ? 1 : 1.3, pixels / (length * view.s));
  const y = sign === "helicopter" && u.cls === VEHICLE && !down ? Math.max(30, 26 / view.s) : 0;
  return { model, scale, y, top: y + height * scale };
}
let boardKey = "";
function drawBoard() {
  const { head } = B, key = `${B.id} ${on.tracks} ${on.picture && B.picture ? B.pictureKey : ""}`;
  if (key === boardKey) return;
  boardKey = key;
  const S = 2048, c = el("canvas", { width: S, height: S }), g = c.getContext("2d");
  g.fillStyle = GROUND[head.style] || "#e4e2d3"; g.fillRect(0, 0, S, S);
  if (B.picture && on.picture) g.drawImage(B.picture, 0, 0, S, S);
  g.strokeStyle = "rgba(35,40,31,.1)"; g.lineWidth = 1.5; g.beginPath();
  for (let v = Math.ceil(-head.half / 250) * 250; v <= head.half; v += 250) {
    const p = (v / head.half + 1) * S / 2;
    g.moveTo(p, 0); g.lineTo(p, S); g.moveTo(0, p); g.lineTo(S, p);
  }
  g.stroke();
  if (on.tracks) g.drawImage(B.tracks, 0, 0, S, S);
  Scene.setBoard(c);
}
function drawDeep(w, h, d, followed) {
  const { head } = B;
  B.headings ||= findHeadings();
  if (followed && playing && !view.steered) {
    // Swing round behind the unit being followed.
    const a = headingOf(followed), turn = Math.atan2(-Math.cos(a), -Math.sin(a)) - view.yaw;
    view.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.04;
  }
  Scene.aim(w, h, view);
  drawBoard();
  const things = [];
  for (const u of shown) {
    if (!on[["men", "veh", "str"][u.cls]]) continue;
    u.body = bodyOf(u);
    // A building still going up stands at part of its size.
    const scale = u.cls === BUILDING && !u.flag ? u.body.scale * 0.6 : u.body.scale;
    things.push({ ...u.body, x: u.x, z: u.z, scale, heading: u.cls === BUILDING ? 0 : headingOf(u), color: paint(u), lost: u.cls === VEHICLE && u.flag === DOWN });
  }
  const owners = B.series.points[Math.max(0, lastAt(B.series.m, now))] || [];
  head.points.forEach(([, x, z], p) => things.push({ model: "flag", x, y: 0, z, heading: 0, scale: flagScale(), color: head.sides[owners[p]] ? colorOf(head.sides[owners[p]]) : "#9a9c8f" }));
  if (on.land && B.land) for (const [sections, storeys, x, z] of B.land.flats) things.push({ model: Scene.flats(sections, storeys), x, y: 0, z, heading: 0, scale: 1, color: "#a3a194" });
  Scene.draw(things, head.half, d);
}
const flagScale = () => Math.max(1, 22 / (7 * view.s));
/** Where a unit's symbol goes: on it on the flat map, over it in 3D. */
function signPlace(u, h) {
  if (!view.deep) return toScreen(u.x, u.z);
  const [x, y] = toScreen(u.x, u.z, u.body?.top || 0);
  return [x, y - h * 0.9];
}

function label(text, x, y, { size = 11, color = INK, align = "center" } = {}) {
  ctx.font = `${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(251,250,245,.85)"; ctx.lineJoin = "round";
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function cross(x, y, r, color) {
  ctx.strokeStyle = color; ctx.beginPath();
  ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
}
function drawScale(w, h, step) {
  const len = step * view.s, x = w - 16 - len, y = h - 14;
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  label(`${step} m`, x + len / 2, y - 10);
}
function drawPoints() {
  const i = Math.max(0, lastAt(B.series.m, now)), owners = B.series.points[i] || [];
  B.head.points.forEach(([name, x, z], p) => {
    const [px, py] = toScreen(x, z, view.deep ? flagScale() * 12.5 : 0), owner = B.head.sides[owners[p]];
    ctx.beginPath(); ctx.arc(px, py, 13, 0, 7);
    ctx.fillStyle = "rgba(251,250,245,.8)"; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = owner ? colorOf(owner) : "#9a9c8f"; ctx.stroke();
    label(name, px, py + 1, { size: 15 });
    const place = on.land && B.land?.places[p]?.[1];
    if (place) label(nameCase(place), px, py + (view.deep ? -22 : 22), { size: 12 });
  });
}
const nameCase = (s) => s.split(" ").map(plain).join(" ");
/** Hostile means not on the team of the player the report belongs to. */
const isFoe = (side) => side?.team !== B.head.sides[B.head.player]?.team;
const signOf = (name) => SIGN_OF[name] || "unknown";
const look = (u) => ({ foe: isFoe(B.head.sides[u.side]), color: paint(u) });
/** Far out, whole symbols would hide each other, so the small and many shrink to their frame. */
function speck(x, y, r, { foe, color }) {
  ctx.beginPath();
  if (symbols === "russian") ctx.arc(x, y, r * 1.1, 0, 7);
  else if (foe) { r *= 1.3; ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
  else ctx.rect(x - r * 1.2, y - r * 0.85, r * 2.4, r * 1.7);
  ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 0.7; ctx.strokeStyle = PAPER; ctx.stroke();
}
/** Smaller symbols on a phone, where the whole map is a few centimetres wide. */
const crowding = () => map.clientWidth < 600 ? 0.72 : 1;
function drawBuilding(u) {
  const base = u.type === BASE, h = Math.min(20, ((base ? 13 : 11) + view.s * 2) * crowding()), [x, y] = signPlace(u, h);
  drawMark(ctx, x, y, h, markOf(nameOf(u)), { ...look(u), planned: !u.flag, building: !base, staff: base });
  if (view.s > 0.8) label(nice(nameOf(u)), x, view.deep ? y - h - 6 : y + h + 8);
}
function drawMan(u) {
  const far = view.s < 2.5;
  if (view.deep && (far || u.flag === DOWN)) return; // the model says it
  const [x, y] = signPlace(u, 7 + view.s), r = 1.8 + Math.min(2.5, view.s) * 0.7;
  if (u.flag === DOWN) { ctx.lineWidth = 1.2; return cross(x, y, far ? 2.5 : 5, paint(u)); }
  if (far) return speck(x, y, r, look(u));
  const h = Math.min(18, 7 + view.s * 1.4);
  drawMark(ctx, x, y, h, markOf(nameOf(u)), look(u));
  if (view.s > 6) label(nice(nameOf(u)), x, view.deep ? y - h - 2 : y + h + 4, { size: 10 });
}
function drawVehicle(u) {
  const name = nameOf(u), lost = u.flag === DOWN, truck = name === "TRUCK";
  if (truck && view.s < 1.5 && !lost) return view.deep ? undefined : speck(...toScreen(u.x, u.z), 2.6, look(u));
  const h = Math.min(truck ? 16 : 22, ((truck ? 8 : 12) + view.s * 3) * crowding()), [x, y] = signPlace(u, h);
  drawMark(ctx, x, y, h, markOf(name), { ...look(u), lost });
  if (view.s > (truck ? 3 : 0.8) && !lost) label(unitName(name), x, y - h - 3);
}
function drawTrail(u) {
  const { f } = B, end = lastAt(f.time, now), pts = [];
  for (let i = Math.max(0, end - 120); i <= end; i++)
    for (let k = f.first[i]; k < f.first[i + 1]; k++) if (f.id[k] === u.id) { pts.push(toScreen(f.x[k] / 10, f.z[k] / 10)); break; }
  const [x, y] = toScreen(u.x, u.z);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath();
  for (const p of pts) ctx.lineTo(...p);
  ctx.lineTo(x, y); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.stroke();
  label(describe(u).split("\n")[0], x, y + 22);
}

/** The latest thoughts of each AI side. */
function mindsNow() {
  const seen = new Map();
  for (let i = lastAt(B.minds, now, (r) => r.m); i >= 0 && now - B.minds[i].m < 30; i--) if (!seen.has(B.minds[i].team)) seen.set(B.minds[i].team, B.minds[i]);
  return [...seen.values()];
}
const sideOfTeam = (team) => B.head.sides.find((s) => s.team === team) || B.head.sides[team];
function drawMinds() {
  for (const mind of mindsNow()) {
    const c = colorOf(sideOfTeam(mind.team));
    if (on.guess) {
      ctx.setLineDash([2, 2]); ctx.strokeStyle = c; ctx.lineWidth = 1.5;
      for (const [kind, r] of [["men", 5], ["hulls", 8], ["bases", 13]])
        for (const g of mind.believes?.[kind] || []) { ctx.beginPath(); ctx.arc(...toScreen(g[0], g[1]), r, 0, 7); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    if (on.plan) for (const g of mind.groups) {
      if (!g.at) continue;
      const secs = g.secs?.length ? g.secs : g.asm ? [[0, ...g.asm]] : null;
      if (!secs) continue;
      const mean = (k) => secs.reduce((a, s) => a + s[k], 0) / secs.length;
      const [x, y] = toScreen(mean(1), mean(2)), [tx, ty] = toScreen(...g.at), a = Math.atan2(ty - y, tx - x);
      if (Math.hypot(tx - x, ty - y) < 14 || Math.min(x, tx) < -9e3) continue;
      ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.setLineDash([9, 5]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(tx - 11 * Math.cos(a - .45), ty - 11 * Math.sin(a - .45)); ctx.lineTo(tx, ty); ctx.lineTo(tx - 11 * Math.cos(a + .45), ty - 11 * Math.sin(a + .45)); ctx.stroke();
      label(T("{0}: {1} men, {2}", nice(g.phase), g.men, count(g.hulls, "vehicle")), (x + tx) / 2, (y + ty) / 2 - 9);
    }
  }
}

function describe(u) {
  const army = playersShown() ? armyOf(u) : -1, n = nameOf(u);
  const side = nice(B.head.sides[u.side]?.name) + (army < 0 ? "" : ` (${armyName(u.side, army)})`);
  const state = u.flag === DOWN && u.cls !== BUILDING ? T(u.cls === MAN ? "Down" : "Wrecked") : u.cls === BUILDING && !u.flag ? T("Being built") : T("{0}% health", u.hp);
  if (language === "id") return `${unitName(n)} ${side}\n${state}`;
  return `${side} ${u.cls === VEHICLE ? n : n.toLowerCase()}\n${state}`;
}
function unitAt(px, py, reach = 12) {
  let best = null;
  for (const u of shown) {
    if (!on[["men", "veh", "str"][u.cls]]) continue;
    const [x, y] = toScreen(u.x, u.z, view.deep && u.body ? (u.body.y + u.body.top) / 2 : 0), dist = Math.hypot(x - px, y - py);
    if (dist < reach) { reach = dist; best = u; }
  }
  return best;
}
function tip(text, e) {
  const t = $("tip");
  t.hidden = !text;
  if (!text) return;
  t.textContent = text;
  t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + "px";
  t.style.top = Math.max(8, Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8)) + "px";
}

function zoomAt(k, px = map.clientWidth / 2, py = map.clientHeight / 2) {
  const from = toWorld(px, py);
  view.s = Math.max(0.1, Math.min(20, view.s * k));
  if (view.deep) Scene.aim(map.clientWidth, map.clientHeight, view);
  slide(from, toWorld(px, py));
  view.whole = false; dirty = true;
}
/** Moves the view so that what was at one spot of the ground is at the other. */
function slide(from, to) {
  if (!from || !to) return;
  const keep = (v) => Math.max(-B.head.half * 1.2, Math.min(B.head.half * 1.2, v));
  view.x = keep(view.x + from[0] - to[0]); view.z = keep(view.z + from[1] - to[1]);
}
function turnView(yaw, pitch) {
  view.yaw += yaw; view.pitch = Math.max(0.2, Math.min(1.55, view.pitch + pitch));
  view.steered = true; dirty = true;
}
function setDeep(yes) {
  if (yes && !Scene.start($("map3d"), () => { setDeep(false); $("deep").disabled = true; notice(T("The graphics card dropped the 3D view. Reload the page to use it again.")); })) {
    return notice(T("This browser cannot show 3D. It needs WebGL 2."));
  }
  view.deep = yes; view.steered = false;
  $("map3d").hidden = $("hint").hidden = !yes;
  $("deep").setAttribute("aria-pressed", yes);
  if (!B) return;
  if (view.whole) fit();
  buildLayers(); dirty = true;
}
if (matchMedia("(pointer: coarse)").matches) $("hint").textContent = T("One finger moves, two fingers zoom, turn and tilt");
$("deep").onclick = () => setDeep(!view.deep);
map.oncontextmenu = (e) => { if (view.deep) e.preventDefault(); };
let drag = null, pinch = null;
const fingers = new Map();
/** Two fingers: how far apart, at what angle, and around which spot. */
function spread() {
  const [a, b] = [...fingers.values()], r = map.getBoundingClientRect();
  return { far: Math.max(20, Math.hypot(b[0] - a[0], b[1] - a[1])), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top };
}
function movePinch() {
  const p = pinch, q = pinch = spread(), turn = Math.atan2(Math.sin(q.angle - p.angle), Math.cos(q.angle - p.angle));
  picked = 0;
  zoomAt(q.far / p.far, q.x, q.y);
  if (view.deep) turnView(turn, (q.y - p.y) * 0.005);
  else slide(toWorld(p.x, p.y), toWorld(q.x, q.y));
}
function endTouch(e) {
  fingers.delete(e.pointerId);
  if (pinch) { pinch = null; drag = null; return true; } // the finger left behind should not pull the map
}
map.onpointerdown = (e) => {
  if (!B) return;
  fresh = false; dirty = true;
  map.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) { drag = null; tip(); pinch = fingers.size === 2 ? spread() : null; return; }
  }
  drag = { x: e.clientX, y: e.clientY, px: e.offsetX, py: e.offsetY, turn: view.deep && (e.button === 2 || e.shiftKey), main: e.button === 0, moved: false };
};
map.onpointermove = (e) => {
  if (!B) return;
  if (fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) return movePinch();
    if (!drag) return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4 && !drag.moved) { drag.moved = true; if (!drag.turn) { view.whole = false; picked = 0; } map.classList.add("drag"); tip(); }
    if (drag.moved && drag.turn) turnView((drag.px - e.offsetX) * 0.006, (e.offsetY - drag.py) * 0.005);
    else if (drag.moved) {
      if (view.deep) Scene.aim(map.clientWidth, map.clientHeight, view);
      slide(toWorld(drag.px, drag.py), toWorld(e.offsetX, e.offsetY)); dirty = true;
    }
    if (drag.moved) { drag.px = e.offsetX; drag.py = e.offsetY; }
    return;
  }
  const u = unitAt(e.offsetX, e.offsetY);
  tip(u && describe(u), e);
};
map.onpointerup = (e) => {
  if (endTouch(e)) return;
  if (drag?.main && !drag.moved) { view.steered = false; picked = unitAt(e.offsetX, e.offsetY, e.pointerType === "touch" ? 24 : 12)?.id || 0; dirty = true; }
  drag = null; map.classList.remove("drag");
};
map.onpointercancel = (e) => { endTouch(e); drag = null; map.classList.remove("drag"); };
map.onpointerleave = () => tip();
map.addEventListener("wheel", (e) => { e.preventDefault(); if (B) zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
$("zoom").onclick = (e) => { const z = e.target.dataset.z; if (B && z !== undefined) z === "0" ? fit() : zoomAt(+z); };

/* ---------- timeline: who held each point, over one measure ---------- */

const METRICS = { tickets: "Tickets", men: "Soldiers", hulls: "Vehicles", dead: "Deaths", supply: "Supply", manpower: "Manpower" };
let metric = "tickets";
const seriesNow = () => metric === "tickets" ? [B.series.ticket_m, B.series.tickets] : [B.series.m, B.series[metric]];
function setMetric(key) {
  metric = key; dirty = true;
  Object.keys(METRICS).forEach((k, i) => $("metrics").children[i].setAttribute("aria-pressed", k === key));
}
$("metrics").append(...Object.entries(METRICS).map(([key, text]) => {
  const b = el("button", { type: "button", textContent: T(text), onclick: () => {
    setMetric(key);
  } });
  b.setAttribute("aria-pressed", key === metric);
  return b;
}));

const line = $("timeline"), tc = line.getContext("2d"), PAD = { l: 48, r: innerWidth < 600 ? 92 : 104 };
function drawTimeline() {
  const [w, h, d] = size(line), { head, series: s } = B, len = B.duration || 1;
  const X = (m) => PAD.l + m / len * (w - PAD.l - PAD.r);
  tc.setTransform(d, 0, 0, d, 0, 0); tc.clearRect(0, 0, w, h);
  tc.font = `12px ${FONT}`; tc.textBaseline = "middle";
  const text = (t, x, y, align = "left", color = SOFT) => { tc.textAlign = align; tc.fillStyle = color; tc.fillText(t, x, y); };

  const rows = head.points.length, rh = rows ? Math.min(11, 74 / rows) : 0;
  let y = 4;
  tc.font = `${Math.min(12, rh + 2)}px ${FONT}`;
  head.points.forEach(([name], p) => {
    text(name, PAD.l - 8, y + rh / 2, "right");
    tc.fillStyle = "#e4e1d2"; tc.fillRect(PAD.l, y + 1, w - PAD.l - PAD.r, rh - 2);
    for (let i = 0, j; i < s.m.length; i = j) {
      const o = s.points[i][p];
      for (j = i + 1; j < s.m.length && s.points[j][p] === o;) j++;
      if (o >= 0) { tc.fillStyle = colorOf(head.sides[o]); const a = X(i ? s.m[i] : 0); tc.fillRect(a, y + 1, X(j < s.m.length ? s.m[j] : len) - a, rh - 2); }
    }
    y += rh;
  });
  tc.font = `12px ${FONT}`;

  const top = y + 12, bottom = h - 20, [ms, lists] = seriesNow();
  let max = 1;
  for (const l of lists) for (const v of l) if (v > max) max = v;
  const unit = 10 ** Math.floor(Math.log10(max)), step = [0.25, 0.5, 1, 2, 5].map((k) => k * unit).find((k) => k >= 1 && max / k <= 3.5) || unit * 5;
  const ceil = Math.ceil(max / step) * step, Y = (v) => bottom - v / ceil * (bottom - top);
  tc.lineWidth = 1; tc.strokeStyle = "#dcd9ca";
  for (let v = 0; v <= ceil; v += step) { tc.beginPath(); tc.moveTo(PAD.l, Y(v)); tc.lineTo(w - PAD.r, Y(v)); tc.stroke(); text(v.toLocaleString(LOCALE), PAD.l - 8, Y(v), "right"); }
  const every = [60, 300, 600, 900, 1800, 3600].find((k) => len / k <= Math.min(10, (w - PAD.l - PAD.r) / 48)) || 7200;
  for (let m = 0; m < len; m += every) text(time(m), X(m), h - 8, m ? "center" : "left");
  if (!ms.length) text(T("The report has no tickets for this battle."), PAD.l + 8, (top + bottom) / 2);

  const ends = [];
  lists.forEach((l, i) => {
    tc.strokeStyle = colorOf(head.sides[i]); tc.lineWidth = 2; tc.lineJoin = "round"; tc.beginPath();
    let pen = false, last = null;
    l.forEach((v, k) => { if (v == null) { pen = false; return; } pen ? tc.lineTo(X(ms[k]), Y(v)) : tc.moveTo(X(ms[k]), Y(v)); pen = true; last = v; });
    tc.stroke();
    if (last != null) ends.push({ i, y: Y(last) });
  });
  ends.sort((a, b) => a.y - b.y);
  ends.forEach((e, k) => { if (k) e.y = Math.max(e.y, ends[k - 1].y + 14); });
  const over = ends.length ? Math.max(0, ends[ends.length - 1].y - bottom) : 0;
  for (const e of ends) {
    tc.fillStyle = colorOf(head.sides[e.i]); tc.fillRect(w - PAD.r + 8, e.y - over - 4, 8, 8);
    text(nice(head.sides[e.i].name), w - PAD.r + 21, e.y - over, "left", INK);
  }
  const mark = (m, color, width) => { tc.strokeStyle = color; tc.lineWidth = width; tc.beginPath(); tc.moveTo(X(m), 0); tc.lineTo(X(m), bottom); tc.stroke(); };
  for (const x of B.moments) {
    tc.beginPath(); tc.arc(X(x.m), bottom, 4, 0, 7); tc.fillStyle = INK; tc.fill(); tc.lineWidth = 1.5; tc.strokeStyle = PAPER; tc.stroke();
  }
  if (hover != null) mark(hover, "rgba(35,40,31,.4)", 1);
  mark(now, INK, 2);
}
const lineTime = (e) => Math.max(0, Math.min(1, (e.offsetX - PAD.l) / (line.clientWidth - PAD.l - PAD.r))) * B.duration;
let scrub = false;
line.onpointerdown = (e) => { if (B) { scrub = true; line.setPointerCapture(e.pointerId); seek(lineTime(e)); } };
line.onpointerup = line.onpointercancel = () => { scrub = false; };
line.onpointerleave = () => { hover = null; dirty = true; tip(); };
line.onpointermove = (e) => {
  if (!B) return;
  hover = lineTime(e); dirty = true;
  if (scrub) seek(hover);
  const [ms, lists] = seriesNow(), i = Math.max(0, lastAt(ms, hover));
  tip([time(hover), ...lists.map((l, k) => `${nice(B.head.sides[k].name)}: ${l[i] == null ? T("none") : Math.round(l[i]).toLocaleString(LOCALE)} ${T(METRICS[metric]).toLowerCase()}`)].join("\n"), e);
};

/* ---------- key moments; see moments.js ---------- */

const LEAD = 12; // seconds of battle shown before the moment itself
const momentNow = () => lastAt(B.moments, now + 0.1, (x) => x.m - LEAD);
/** Goes there and plays, so that one press is enough to see it. */
function toMoment(i) {
  const x = B.moments[i];
  if (!x) return;
  picked = 0;
  if (x.pos) { view.whole = false; [view.x, view.z] = x.pos; view.s = Math.max(0.5, Math.min(1.2, map.clientWidth / 800)); } else fit();
  seek(x.m - LEAD); setPlaying(true);
}
let momentKey = "";
function drawMoment() {
  const i = momentNow(), x = B.moments[i], key = `${B.id} ${i}`;
  if (key === momentKey) return;
  momentKey = key;
  const [small, big] = $("moment").children;
  small.textContent = x ? T("Moment {0} of {1}", i + 1, B.moments.length) + " · " + time(x.m) : T("{0} key moments", B.moments.length);
  big.textContent = x ? x.text : T("Press ▶ to see the first");
  $("earlier").disabled = i < 0; $("later").disabled = i >= B.moments.length - 1;
}
$("later").onclick = () => toMoment(momentNow() + 1);
// Like a music player: back to its start first, then to the one before.
$("earlier").onclick = () => { const i = momentNow(); toMoment(now - B.moments[i].m > 20 || !i ? i : i - 1); };
$("moment").onclick = () => toMoment(Math.max(0, momentNow()));

/* ---------- sharing a moment ---------- */

let sharedAt = 0;
$("share").onclick = async () => {
  const say = (text) => { const mine = ++sharedAt; notice(text); setTimeout(() => { if (mine === sharedAt && $("notice").textContent === text) notice(""); }, 7000); };
  if (!B) return;
  if (!isExample(B)) return say(T("This report is only on your device, so a link would not open it for others. Send them the zip file, or use Record video."));
  const url = `${location.origin}${location.pathname}#${B.id}@${Math.floor(now)}`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { return await navigator.share({ title: document.title, url }); } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url); say(T("Link copied. It opens this battle at {0}.", time(now))); }
  catch { prompt(T("Copy this link:"), url); }
};

/* ---------- right side ---------- */

const SCORE = [["Tickets", "tickets"], ["Points held", null], ["Soldiers", "men"], ["Vehicles", "hulls"], ["Deaths", "dead"], ["Supply", "supply"], ["Manpower", "manpower"]];
let cells = [];
function buildScore() {
  const head = el("tr", {}, el("th"), ...B.head.sides.map((s, i) => el("th", { className: "num" }, chip(s), nice(s.name) + (i === B.head.player && s.human ? T(" (you)") : ""), ...[...s.players, ...unnamed(B, s)].map((p) => el("bdi", { className: "player", textContent: p })))));
  cells = SCORE.map(() => B.head.sides.map(() => el("td", { className: "num" })));
  $("score").classList.toggle("three", B.head.sides.length > 2);
  $("score").replaceChildren(el("thead", {}, head), el("tbody", {}, ...SCORE.map(([t], r) => el("tr", {}, el("th", { textContent: T(t) }), ...cells[r]))));
}
function drawScore() {
  const s = B.series, i = Math.max(0, lastAt(s.m, now)), t = Math.max(0, lastAt(s.ticket_m, now));
  SCORE.forEach(([, key], r) => cells[r].forEach((c, side) => {
    const v = key === "tickets" ? s.tickets[side][t] : key ? s[key][side][i] : (s.points[i] || []).filter((o) => o === side).length;
    const out = v == null ? "–" : Math.round(v).toLocaleString(LOCALE);
    if (c.textContent !== out) c.textContent = out;
  }));
}

const TABS = { moments: "Moments", events: "Events", losses: "Losses", ai: "AI", map: "Map", key: "Key" };
let tab = "moments";
function buildTabs() {
  $("tabs").replaceChildren(...Object.entries(TABS).filter(([k]) => k !== "ai" || B.minds.length).map(([key, text]) => {
    const b = el("button", { type: "button", textContent: T(text), onclick: () => { tab = key; buildTabs(); buildPanel(); dirty = true; } });
    b.setAttribute("aria-pressed", key === tab);
    return b;
  }));
}

/** What the log says of an event, without the places in it. */
function sayEvent(e) {
  const said = e.text.replace(/§\w\s?/g, "").replace(/ \((knocked out)\)/, " $1").replace(/ \((?:base )?at -?\d+,-?\d+\)| at -?\d+,-?\d+/, "");
  return e.kind === "chat" ? said : tellEvent(said);
}
function eventRow({ m, side }, text, onclick) {
  const dot = el("i");
  dot.style.background = side == null || side < 0 ? "transparent" : colorOf(B.head.sides[side]);
  return { m, row: el("button", { type: "button", className: "event", onclick }, el("span", { className: "soft num", textContent: time(m) }), dot, el("span", { textContent: text })) };
}
const KINDS = [["point", "Points", true], ["built", "Built", true], ["lost", "Bases lost", true], ["wreck", "Wrecks", true], ["strike", "Strikes", true], ["made", "Units made", false], ["drop", "Supply drops", false], ["chat", "Chat", false]];
const kindOn = Object.fromEntries(KINDS.map((k) => [k[0], k[2]]));
let feed = [], feedAt = -2, aiKey = "";
function buildPanel() {
  const panel = $("panel");
  feed = []; feedAt = -2; aiKey = ""; panel.scrollTop = 0;
  if (tab === "moments") {
    feed = B.moments.map((x, i) => eventRow(x, x.text, () => { goTo("main"); toMoment(i); })).map((f) => ({ ...f, m: f.m - LEAD }));
    return void panel.replaceChildren(el("p", { className: "block soft", textContent: T("The biggest moments of this battle. Pick one to watch it.") }), ...feed.map((f) => f.row));
  }
  if (tab === "losses") return void panel.replaceChildren(...lossPanel());
  if (tab === "ai") return void panel.replaceChildren();
  if (tab === "map") return void panel.replaceChildren(...mapPanel());
  if (tab === "key") return void panel.replaceChildren(...keyPanel());
  const filters = KINDS.filter(([k]) => B.events.some((e) => e.kind === k)).map(([key, text]) => {
    const box = el("input", { type: "checkbox", checked: kindOn[key], onchange: () => { kindOn[key] = box.checked; buildPanel(); dirty = true; } });
    return el("label", {}, box, " " + T(text));
  });
  feed = B.events.filter((e) => kindOn[e.kind] ?? true).map((e) => eventRow(e, sayEvent(e), () => {
    seek(e.m); if (e.pos) goTo("main");
    if (e.pos) { picked = 0; view.whole = false; [view.x, view.z] = e.pos; view.s = Math.max(view.s, 1); }
    Shots.show(B.shots, e.m, performance.now(), wantShot);
  }));
  panel.replaceChildren(el("div", { className: "filters" }, ...filters), ...feed.map((f) => f.row),
    ...(B.has_log ? [] : [el("p", { className: "block soft", textContent: T("The report has no log for this battle, so only wrecks are listed.") })]));
}
function drawPanel() {
  if (tab === "ai") return drawThinking();
  if (tab !== "events" && tab !== "moments") return;
  const at = lastAt(feed, now, (f) => f.m);
  if (at === feedAt) return;
  feedAt = at;
  feed.forEach((f, i) => { f.row.classList.toggle("later", i > at); f.row.classList.toggle("now", i === at); });
  const panel = $("panel"), row = feed[at]?.row;
  if (!panel.matches(":hover")) panel.scrollTop = row ? row.offsetTop - panel.clientHeight / 2 : 0;
}

function lossPanel() {
  const all = B.tallies.flatMap((t) => [...Object.values(t.dead_by_class), ...Object.values(t.wrecked_by_hull)]), max = Math.max(1, ...all);
  return B.head.sides.map((s, i) => {
    const t = B.tallies[i];
    const rows = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, n]) => {
      const bar = el("span", { className: "bar" });
      bar.style.width = n / max * 100 + "%"; bar.style.background = colorOf(s);
      return el("tr", {}, el("th", { textContent: unitName(name) }), el("td", { className: "num", textContent: n }), el("td", { className: "wide" }, bar));
    });
    return el("section", { className: "block" }, el("h3", {}, chip(s), nice(s.name)),
      el("p", { textContent: T("{0} of {1} soldiers died. {2} went down and {3} got back up.", t.dead, t.men_fielded, t.downed, t.revived) }),
      el("table", {}, ...rows(t.dead_by_class)),
      el("p", { textContent: T("{0} wrecked.", count(t.wrecked, "vehicle")) }),
      el("table", {}, ...rows(t.wrecked_by_hull)));
  });
}

function mapPanel() {
  const { head, land } = B, km = (m) => `${decimal(m / 1000)} km`;
  const facts = [["Seed", head.map_seed], ["Ground", nice(head.style)], ["Across", km(head.half * 2)]];
  if (land?.heights) facts.push(["Heights", T("{0} to {1} m", Math.round(land.heights[0]), Math.round(land.heights[1]))]);
  if (land?.rivers) facts.push(["Rivers", land.rivers.length ? T("{0} ({1} long)", land.rivers.length, land.rivers.map(km).join(language === "id" ? "; " : ", ")) : T("None")]);
  if (land?.bridges != null) facts.push(["Bridges", land.bridges]);
  if (land?.buildings != null) facts.push(["Buildings", land.buildings]);
  if (land?.flats.length) facts.push(["Apartment blocks", land.flats.length]);
  if (land?.trees != null) facts.push(["Trees", land.trees.toLocaleString(LOCALE)]);
  const buttons = [el("button", { type: "button", textContent: T(B.picture ? "Replace the picture" : "Add a map picture"), onclick: () => $("picturefile").click() })];
  if (B.picture) buttons.push(el("button", { type: "button", textContent: T("Remove it"), onclick: dropPicture }));
  return [
    el("section", { className: "block" }, el("h3", { textContent: T("This map") }),
      el("table", {}, ...facts.map(([k, v]) => el("tr", {}, el("th", { className: "soft", textContent: T(k) }), el("td", { textContent: v })))),
      ...(land ? [] : [el("p", { className: "soft", textContent: T("The report's log does not describe this map.") })])),
    el("section", { className: "block" }, el("h3", { textContent: T("Real terrain") }),
      el("p", { textContent: T("The report does not say where rivers, roads, bridges and houses are. A screenshot of the game does:") }),
      el("ol", {}, ...["In Defilade, open this map in a match or a replay.", "Zoom out until you see all of it, looking as straight down as you can.", "Take a screenshot, then add it here or paste it with Ctrl+V.", "Click where the capture points are."].map((t) => el("li", { textContent: T(t) }))),
      el("div", { className: "row" }, ...buttons),
      el("p", { className: "soft", textContent: T("It is kept in this browser and used for every battle on the same map.") })),
  ];
}

$("brand").onclick = $("aboutopen").onclick = () => $("about").showModal();
$("aboutclose").onclick = () => $("about").close();

/* Lining a screenshot up with the map. */
const mapKey = () => `${B.head.map_seed} ${B.head.style} ${B.head.half}`;
let lining = null; // { image, scale, spots: [[u, v] or undefined for each capture point], at }
async function loadPicture() {
  const b = B;
  try {
    const blob = await Ground.load(mapKey());
    if (blob) showPicture(b, await createImageBitmap(blob));
  } catch (e) { console.warn("map picture", e); }
}
let pictures = 0;
function showPicture(b, picture) {
  b.picture = picture; b.pictureKey = ++pictures;
  if (b !== B) return;
  buildLayers(); if (tab === "map") buildPanel(); dirty = true;
}
async function dropPicture() {
  const b = B;
  try { await Ground.remove(mapKey()); showPicture(b, null); } catch (e) { notice(T("The picture could not be removed: {0}", e?.message)); }
}
async function startLining(file) {
  if (!B || !file) return;
  if (B.head.points.length < 2) return notice(T("This battle has too few capture points to line a picture up with."));
  try { lining = { b: B, image: await createImageBitmap(file), spots: B.head.points.map(() => undefined), at: 0 }; }
  catch { return notice(T("That file is not a picture this browser can open.")); }
  setPlaying(false);
  const { image } = lining, room = Math.min(1, (innerWidth * 0.96 - 30) / image.width, (innerHeight * 0.96 - 200) / image.height);
  Object.assign($("picturecanvas"), { width: Math.round(image.width * room), height: Math.round(image.height * room) });
  if (!$("picture").open) $("picture").showModal();
  drawLining();
}
function liningMatch() {
  const { half, points } = B.head, w = $("picturecanvas").width, h = $("picturecanvas").height;
  return Ground.match(lining.spots.flatMap((s, i) => s ? [[points[i][1] / half, points[i][2] / half, (s[0] - w / 2) / (w / 2), (s[1] - h / 2) / (w / 2)]] : []));
}
function drawLining() {
  const { points, half } = B.head, { spots, image } = lining, c = $("picturecanvas"), g = c.getContext("2d"), m = liningMatch(), done = spots.filter(Boolean).length;
  const title = (i) => points[i][0] + (B.land?.places[i]?.[1] ? `, ${nameCase(B.land.places[i][1])}` : "");
  g.drawImage(image, 0, 0, c.width, c.height);
  g.font = `600 15px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
  const mark = (x, y, name, solid) => {
    g.beginPath(); g.arc(x, y, 12, 0, 7); g.lineWidth = 3; g.setLineDash(solid ? [] : [4, 4]);
    g.strokeStyle = INK; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = PAPER; g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fillStyle = PAPER; g.fill();
    g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(name, x, y - 22); g.fillText(name, x, y - 22);
  };
  points.forEach(([name, x, z], i) => {
    if (spots[i]) return mark(...spots[i], name, true);
    const p = m && Ground.apply(m, x / half, z / half);
    if (p) mark((p[0] + 1) * c.width / 2, p[1] * c.width / 2 + c.height / 2, name, false);
  });
  $("pictureplaces").replaceChildren(...points.map((_, i) => {
    const b = el("button", { type: "button", textContent: (spots[i] ? "✓ " : "") + title(i), onclick: () => { lining.at = i; drawLining(); } });
    b.setAttribute("aria-pressed", i === lining.at);
    return b;
  }));
  $("pictureask").textContent = T("Click the foot of the flag at {0}.", title(lining.at));
  $("pictureuse").disabled = !m;
  $("picturenote").textContent = T(done < 2 ? "Two places are the least; four or more also correct for a tilted camera."
    : !m ? "These places are too close to a line. Mark another." : done < points.length ? "Dashed circles show where the other points should be. If they are off, mark them too." : "Every place is marked.");
}
$("picturecanvas").onclick = (e) => {
  lining.spots[lining.at] = [e.offsetX, e.offsetY];
  const next = lining.spots.findIndex((s) => !s);
  if (next >= 0) lining.at = next;
  drawLining();
};
$("pictureuse").onclick = async () => {
  const { b, image } = lining, flat = Ground.flatten(image, liningMatch()), key = mapKey();
  $("picture").close();
  on.picture = true;
  showPicture(b, flat);
  try { await Ground.save(key, await new Promise((r) => flat.toBlob(r, "image/webp", 0.92))); }
  catch (e) { notice(T("The picture is shown but could not be kept: {0}", e?.message)); }
};
$("picturecancel").onclick = () => $("picture").close();
$("picturefile").onchange = (e) => { startLining(e.target.files[0]); e.target.value = ""; };
addEventListener("paste", (e) => {
  const file = [...e.clipboardData?.files || []].find((f) => f.type.startsWith("image/"));
  if (file) { e.preventDefault(); startLining(file); }
});

function symbolPicture(sign, options) {
  const d = devicePixelRatio || 1, c = el("canvas", { width: 40 * d, height: 34 * d, className: "symbol" }), g = c.getContext("2d");
  g.scale(d, d);
  drawMark(g, 20, 17, 18, sign, options);
  return c;
}
function keyPanel() {
  const { sides, player, classes, hulls, sheds } = B.head, own = { foe: false, color: colorOf(sides[player]) };
  const row = (picture, name, note) => el("tr", {}, el("td", { className: "pic" }, picture), el("td", {}, name, ...(note ? [el("div", { className: "soft", textContent: note })] : [])));
  const signs = new Map();
  for (const name of new Set([...classes, ...hulls, "BASE", ...sheds])) {
    const sign = markOf(name);
    signs.set(sign, [...(signs.get(sign) || []), name]);
  }
  const russian = symbols === "russian", [man, tank] = russian ? ["barracks", "tank"] : ["infantry", "armour"];
  const sideNote = (s) => russian ? (isFoe(s) ? "Hostile: points right" : "Friendly: points left") : isFoe(s) ? "Hostile: diamond" : "Friendly: rectangle";
  return [
    el("section", { className: "block" }, el("h3", { textContent: T(russian ? "Sides" : "Frames") }), el("table", {},
      ...sides.map((s) => row(symbolPicture(russian ? "ifv" : "infantry", { foe: isFoe(s), color: colorOf(s) }), nice(s.name), T(sideNote(s)))),
      row(symbolPicture(man, { ...own, planned: true, building: true }), T("Being built"), T(russian ? "Dashed lines" : "Dashed frame. A bar on top marks a building.")),
      row(symbolPicture(tank, { ...own, lost: true }), T("Wrecked vehicle")))),
    el("section", { className: "block" }, el("h3", { textContent: T("Signs") }), el("table", {},
      ...[...signs].map(([sign, names]) => row(symbolPicture(sign, { ...own, staff: sign === "base" }), T(russian ? Russian.name(sign) : SIGN_NAMES[sign]), names.map(unitName).join(", ").toLowerCase().replace(/\b[a-z]*\d[\w-]*|\b\w+-\d+\w*/g, (m) => m.toUpperCase())))),
      el("p", { className: "soft", textContent: T(russian ? "Signs follow the Soviet Army table, still the base of Russian maps, with letters where it has no match. Real maps use red for their own side and blue for the enemy; here each side keeps its own colour." : "Signs follow NATO APP-6, with the nearest one where it has no match.") + T(" Change the set under Show, on the map. Zoom in to see soldiers and supply trucks as full symbols.") })),
    el("section", { className: "block" }, el("h3", { textContent: T("Shots") }),
      el("p", { className: "soft", textContent: T("The report often names the kind of weapon that destroyed a vehicle, but not which unit fired. The nearest one of that kind is shown firing.") }),
      el("p", { className: "soft", textContent: T("It never says who hit a soldier, or a vehicle that survived, and sometimes not who destroyed one. There the nearest armed enemy is a guess, marked with a dashed line. Misses are not recorded, so they are not shown. Both can be switched off under Show.") })),
  ];
}

function drawThinking() {
  const minds = mindsNow(), key = minds.map((m) => `${m.team}@${m.m}`).join();
  if (key === aiKey && key) return;
  aiKey = key;
  const blocks = minds.flatMap((mind) => {
    const s = sideOfTeam(mind.team), k = mind.believes || {}, n = (x) => (x || []).length;
    return [
      el("section", { className: "block" }, el("h3", {}, chip(s), s.general ? T("{0}, general {1}", nice(s.name), plain(s.general)) : nice(s.name)),
        el("p", { textContent: T("Knows of {0}, {1} and {2}.", count(n(k.men), "enemy soldier"), count(n(k.hulls), "vehicle"), count(n(k.bases), "base")) })),
      ...mind.groups.map((g) => el("section", { className: "block" },
        el("h3", { textContent: T("Force {0}: {1}", g.id, nice(g.phase)) }),
        el("p", { textContent: T("{0} men and {1}, going for {2}", g.men, count(g.hulls, "vehicle"), targetName(g)) }),
        el("p", { className: "soft", textContent: tellGate(g.gate || "") }))),
      ...(mind.groups.length ? [] : [el("p", { className: "block soft", textContent: T("No attack force formed right now.") })]),
    ];
  });
  $("panel").replaceChildren(...(blocks.length ? blocks : [el("p", { className: "block soft", textContent: T("Nothing recorded at this moment.") })]));
}
function targetName(g) {
  if (!g.at) return T("no target yet");
  const p = B.head.points.find(([, x, z]) => Math.hypot(x - g.at[0], z - g.at[1]) < 30);
  return p ? T("point {0}", p[0]) : g.target === "struct" ? T("an enemy building") : T("{0} at {1}", T(g.target || "a place"), g.at.map(Math.round).join(", "));
}

/* ---------- saving the map as a video ---------- */

let video = null;
function startVideo() {
  const type = ["video/mp4", "video/webm"].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) return notice(T("This browser cannot record video. Chrome and Edge can."));
  // H.264 wants even sizes; the size stays put even if the window changes.
  const canvas = el("canvas", { width: map.width & ~1, height: map.height & ~1 });
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 12e6 });
  const parts = [], name = `defilade_${B.id}_${time(now).replaceAll(":", "-")}.${type.slice(6)}`;
  video = { canvas, g: canvas.getContext("2d"), recorder, began: performance.now(), text: "" };
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  recorder.onerror = (e) => { notice(T("The recording failed: {0}", e.error?.message || T("unknown reason"))); stopVideo(); };
  recorder.onstop = () => {
    if (!parts.length) return;
    const url = URL.createObjectURL(new Blob(parts, { type }));
    el("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  drawVideo();
  recorder.start(1000);
  $("record").setAttribute("aria-pressed", true);
  setPlaying(true);
}
function stopVideo() {
  if (!video) return;
  if (video.recorder.state !== "inactive") video.recorder.stop();
  video = null;
  setPlaying(false);
  $("record").setAttribute("aria-pressed", false);
  $("record").textContent = T("Record video");
}
/** The map as it is on screen, with the clock and tickets written on it. */
function drawVideo() {
  const { canvas, g } = video, d = devicePixelRatio || 1, w = canvas.width, h = canvas.height;
  const k = Math.min(w / map.width, h / map.height);
  g.fillStyle = "#d8d6c8"; g.fillRect(0, 0, w, h);
  if (view.deep) g.drawImage($("map3d"), (w - map.width * k) / 2, (h - map.height * k) / 2, map.width * k, map.height * k);
  g.drawImage(map, (w - map.width * k) / 2, (h - map.height * k) / 2, map.width * k, map.height * k);
  const s = B.series, t = Math.max(0, lastAt(s.ticket_m, now)), size = 17 * d, pad = 10 * d;
  const words = [[time(now), null], ...B.head.sides.map((side, i) => [`${nice(side.name)} ${s.tickets[i][t] ?? ""}`.trim(), colorOf(side)])];
  g.font = `${size}px ${FONT}`; g.textBaseline = "middle"; g.textAlign = "left";
  const widths = words.map(([text, color]) => g.measureText(text).width + (color ? size : 0));
  g.fillStyle = PAPER; g.fillRect(pad, pad, widths.reduce((a, b) => a + b + 2 * pad, 0), size * 1.9);
  let x = pad * 2;
  words.forEach(([text, color], i) => {
    const y = pad + size * 0.95;
    if (color) { g.fillStyle = color; g.fillRect(x, y - size * 0.32, size * 0.64, size * 0.64); }
    g.fillStyle = INK; g.fillText(text, x + (color ? size : 0), y);
    x += widths[i] + 2 * pad;
  });
  const label = T("Stop and save {0}", time((performance.now() - video.began) / 1000));
  if (label !== video.text) $("record").textContent = video.text = label;
}
$("record").onclick = () => { if (video) stopVideo(); else if (B?.duration) startVideo(); };
// A hidden page is not drawn, so the video would stand still.
document.addEventListener("visibilitychange", () => {
  if (video?.recorder.state === (document.hidden ? "recording" : "paused")) document.hidden ? video.recorder.pause() : video.recorder.resume();
});

/* ---------- running ---------- */

let before = 0, frameTime = 0;
const wantShot = (s) => s.guess ? on.guessed : on.shots;
function frame(t) {
  const dt = Math.min(0.1, (t - before) / 1000);
  let ending = false;
  before = frameTime = t;
  if (playing) {
    now += dt * +$("speed").value; dirty = true;
    if (now >= B.duration) { now = B.duration; setPlaying(false); ending = true; }
  }
  if (B && Shots.update(B.shots, now, +$("speed").value, t, playing, wantShot)) dirty = true;
  if (dirty && B) {
    dirty = false;
    drawMap(); drawTimeline(); drawScore(); drawPanel(); if (B.moments.length) drawMoment();
    $("bigplay").hidden = !fresh;
    $("clock").textContent = `${time(now)} / ${time(B.duration)}`;
    if (B.replay) $("replayclock").textContent = `${time(replayClock(now))} / ${time(B.replay.length)}`;
    line.setAttribute("aria-valuemin", 0); line.setAttribute("aria-valuemax", Math.round(B.duration));
    line.setAttribute("aria-valuenow", Math.round(now)); line.setAttribute("aria-valuetext", time(now));
  }
  if (video) { drawVideo(); if (ending) stopVideo(); }
  requestAnimationFrame(frame);
}
/** Match time to the clock the game shows while it plays the replay. */
function replayClock(m) {
  const { map } = B.replay, i = Math.max(0, lastAt(map, m, (p) => p[0])), [m0, c0] = map[i], next = map[i + 1];
  return next ? c0 + (next[1] - c0) * Math.max(0, m - m0) / (next[0] - m0) : c0;
}
$("clip").onclick = async (e) => {
  const button = e.currentTarget, id = B.id, at = replayClock(now), note = (t) => { if (B.id === id) $("clipnote").textContent = t; };
  button.disabled = true;
  note(T("Writing {0} MB", Math.round(B.replay.size / 1e6)));
  try {
    const made = await (await api(`/api/battle/${encodeURIComponent(id)}/clip?at=${at}`, { method: "POST", headers: { "X-Defilade-Viewer": "1" } })).json();
    note(T("Saved. In the game, open REPLAYS and pick the one from {0}. It should rush to {1} in about {2} s.", made.made.slice(11, 16), time(at), Math.max(1, Math.round(at / 60))));
  } catch (err) { note(err.message); }
  button.disabled = false;
};
$("play").onclick = () => setPlaying(!playing);
$("bigplay").onclick = () => { setPlaying(true); $("play").focus({ preventScroll: true }); };
$("coached").onclick = () => { remember("coached"); $("coach").hidden = true; };
addEventListener("keydown", (e) => {
  if (!B || document.querySelector("dialog[open]") || e.ctrlKey || e.altKey || e.metaKey || e.target.matches("input, select")) return;
  const jump = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
  if (jump) { seek(now + jump * (e.shiftKey ? 6 : 1)); e.preventDefault(); }
  else if (view.deep && "qe".includes(e.key.toLowerCase())) turnView(e.key.toLowerCase() === "q" ? -0.1 : 0.1, 0);
  else if (e.key === " " && !e.target.matches("button")) { setPlaying(!playing); e.preventDefault(); }
});
new ResizeObserver(() => { if (B && view.whole) fit(); dirty = true; }).observe($("stage"));

$("search").oninput = $("result").onchange = listBattles;
$("file").onchange = (e) => { if (!e.target.files.length) return; $("help").close(); addFiles([...e.target.files]); e.target.value = ""; };
$("rescan").onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { showLibrary(await (await api("/api/rescan", { method: "POST" })).json()); } catch (err) { notice(err.message); }
  b.disabled = false;
};
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); addFiles([...e.dataTransfer.files]); });

/* ---------- the first steps ---------- */

const LIVELY = "example_2026-12-25_22-52-29_5"; // five named players and a close fight: a better first look than the newest
const newest = () => library.find((b) => !b.watched) || library[0];
function openHelp(first) {
  $("helpwatch").hidden = $("helpfree").hidden = !(online && first);
  $("helpwatch").disabled = !library.length;
  $("help").showModal(); $("help").scrollTop = 0;
}
$("helpopen").onclick = () => openHelp(!library.some((b) => !isExample(b)));
$("helpclose").onclick = () => $("help").close();
$("help").onclick = (e) => { if (e.target === $("help")) $("help").close(); };
$("help").onclose = () => { if (!B && !location.hash && !narrow.matches && library.length) location.replace("#" + newest().id); }; // no empty map beside the list
$("helpwatch").onclick = () => {
  location.hash = (library.find((b) => b.id === LIVELY) || newest()).id; goTo("main"); $("help").close();
};
$("helpfile").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file").click(); } };
$("helplanguage").textContent = language === "id" ? "English" : "Bahasa Indonesia";
$("helplanguage").onclick = () => { $("language").value = language === "id" ? "en" : "id"; $("language").onchange({ target: $("language") }); };
if (online) {
  $("helpphone").hidden = false;
  // Its own icon spares people from looking for the address again.
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let ask = null;
  if (!matchMedia("(display-mode: standalone)").matches && !navigator.standalone) {
    $("helpkeep").hidden = false;
    $("helphow").textContent = apple ? T("Press Share in Safari, then Add to Home Screen.") : T("Open the browser's menu and choose “Add to Home screen” or “Install”. It then opens like an app, without the address.");
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e; $("install").hidden = false; $("helphow").textContent = T("Add an icon, so it opens like an app without the address."); });
    addEventListener("appinstalled", () => { $("helpkeep").hidden = true; });
    $("install").onclick = async () => { const a = ask; ask = null; $("install").hidden = true; if (a) await a.prompt(); };
  }
}

/** The address holds the battle and, optionally, a moment: #<battle>@<seconds>. */
function fromAddress() {
  const [id, at] = decodeURIComponent(location.hash.slice(1)).split("@");
  if (id && (id !== B?.id || at)) id === B?.id ? seek(+at) : openBattle(id, +at || 0);
}
addEventListener("hashchange", fromAddress);
goTo(location.hash.length > 1 ? "main" : "library");
(async () => {
  try {
    showLibrary(await (await api("/api/library")).json());
    if (online) {
      const wait = !library.length || location.hash.startsWith("#example_"); // otherwise they may come in later
      if (!library.length && location.hash.length < 2) openHelp(true);
      if (wait) notice(T("Loading the examples"));
      const more = api("/api/examples").then((r) => r.json()).then(showLibrary).then(() => { if (wait) notice(""); });
      if (wait) await more.catch(() => notice("")); else more.catch(() => {});
      if (!library.length) $("helpfree").textContent = T("The examples could not be loaded. Check your internet connection and reload the page.");
    }
    if (location.hash.length > 1) fromAddress();
    // Examples are downloaded one by one, so none before it is asked for or, beside the list, the map is seen.
    else if (library.length && !$("help").open && !(isExample(newest()) && narrow.matches)) location.replace("#" + newest().id);
  } catch (e) { notice(e.message); }
})();
requestAnimationFrame(frame);
