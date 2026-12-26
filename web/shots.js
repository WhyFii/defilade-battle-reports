"use strict";
/* Shots, drawn over the map. The log names the kind of thing that destroyed a vehicle, never which one,
   so the nearest of that kind fires. Nobody is named for a soldier, nor for a vehicle that was hit but
   lived (its health drops), so there the nearest armed enemy is a guess, drawn with a dashed line.
   Misses are recorded nowhere and are not made up. Shots last about a second for the viewer, whatever the playing speed. */
const Shots = (() => {
  /* kind: how it looks; reach: how far it may plausibly come from; blast: metres; time: seconds in flight */
  const LOOKS = {
    bullets: { reach: 260, blast: 0, time: 0.3 }, aimed: { reach: 550, blast: 0, time: 0.18 }, burst: { reach: 450, blast: 4, time: 0.45 }, shell: { reach: 900, blast: 9, time: 0.25 },
    rocket: { reach: 450, blast: 7, time: 0.5 }, missile: { reach: 1500, blast: 8, time: 0.75 }, salvo: { reach: 1200, blast: 7, time: 0.6 }, drone: { reach: 4000, blast: 6, time: 1.1 },
    lob: { reach: 4000, blast: 10, time: 0.95 }, barrage: { reach: 4000, blast: 9, time: 1.05 }, jet: { reach: 0, blast: 14, time: 0.8 }, blast: { reach: 0, blast: 9, time: 0 }, bomb: { reach: 0, blast: 45, time: 0 },
  };
  const WEAPON = {
    RIFLEMAN: "bullets", SUPPORT: "bullets", GUNNER: "bullets", SPOTTER: "bullets", ENGINEER: "bullets", MARKSMAN: "aimed", SNIPER: "aimed", ROCKET: "rocket", "ATGM GUNNER": "missile", "DRONE OP": "drone",
    "MORTAR NO.1": "lob", "MORTAR NO.2": "lob", MANPADS: "missile", "AIR DEFENCE": "missile",
    TANK: "shell", "2A7V": "shell", "T-90": "shell", "T-90M": "shell", "T-72": "shell", M1A2: "shell", LEOPARD: "shell",
    "BMP-3": "burst", M2A3: "burst", BRADLEY: "burst", "BTR-80": "burst", STRYKER: "burst", M1130: "burst", MRAP: "burst", MAXXPRO: "burst", "KOZAK-5": "burst", TECHNICAL: "burst", "UTILITY VEHICLE": "burst", "4X4": "burst", JEEP: "burst", "LAND DRONE": "burst",
    HIND: "salvo", "AH-64": "salvo", APACHE: "salvo", "KA-52": "salvo", "UH-60": "burst", "BLACK HAWK": "burst",
    "M119 HOWITZER": "lob", GRAD: "barrage", KATYUSHA: "barrage", "TOS-1A": "barrage", SCUD: "lob",
  };
  // Who may be the guess: those who mostly fight soldiers, and those who can hurt a vehicle.
  const SMALL = new Set(["bullets", "aimed", "burst"]), HEAVY = new Set(["shell", "burst", "rocket", "missile", "salvo", "drone"]), ANTIAIR = new Set(["MANPADS", "AIR DEFENCE"]);

  /** Every shot of a battle, in order: { m, look, from: [x, z] or null, to: [x, z], side, guess } */
  function find(battle) {
    const { f, head, events } = battle, out = [];
    const name = (u) => (f.cls[u] === 0 ? head.classes : head.hulls)[f.type[u]];
    const frameAt = (m) => Math.max(0, lastAt(f.time, m));
    const place = (u) => [f.x[u] / 10, f.z[u] / 10];
    /** The nearest unit in a frame that passes the test, within its weapon's reach. */
    const nearest = (i, [x, z], test, reachOf) => {
      let best = -1, least = Infinity;
      for (let u = f.first[i]; u < f.first[i + 1]; u++) {
        if (f.cls[u] === 2 || f.flag[u] === 1) continue;
        const d = Math.hypot(f.x[u] / 10 - x, f.z[u] / 10 - z);
        if (d < least && test(u) && d <= reachOf(u)) { least = d; best = u; }
      }
      return best;
    };

    const teams = head.sides.map((s, i) => s.team ?? i);
    /** The nearest enemy that could have hurt a vehicle. */
    const hitter = (i, at, side, flies) => nearest(i, at, (v) => teams[f.side[v]] !== teams[side] && HEAVY.has(WEAPON[name(v)]) && ANTIAIR.has(name(v)) === flies, (v) => LOOKS[WEAPON[name(v)]].reach);

    const names = head.sides.map((s) => s.name), known = new RegExp(`\\((?:knocked out|shot down)\\).* by (?:(${names.join("|")}) )?(.+?)(?: \\((?:knocked out|down)\\))?$`);
    for (const e of events) {
      if (!e.pos) continue;
      if (e.kind === "strike" && /^went off|went up/.test(e.text)) out.push({ m: e.m, look: "bomb", from: null, to: e.pos, side: e.side ?? -1 });
      if (e.kind !== "wreck") continue;
      const by = e.text.match(known), side = by?.[1] ? names.indexOf(by[1]) : -1, killer = by?.[2]?.trim();
      let look = WEAPON[killer] || (/bomber|jet/.test(killer) ? "jet" : "blast"), from = null;
      if (!killer && e.side != null) {
        const hull = e.text.slice(names[e.side].length + 1).split(" (")[0], u = hitter(Math.max(0, frameAt(e.m) - 1), e.pos, e.side, signOf(hull) === "helicopter");
        if (u >= 0) { out.push({ m: e.m, look: WEAPON[name(u)], from: place(u), to: e.pos, side: f.side[u], guess: true }); continue; }
      }
      if (side >= 0 && WEAPON[killer]) {
        // The shooter may be gone or down a moment later, so look just before.
        for (let back = 1; back <= 4 && !from; back += 1) {
          const u = nearest(Math.max(0, frameAt(e.m) - back), e.pos, (v) => f.side[v] === side && name(v) === killer, () => LOOKS[look].reach);
          if (u >= 0) from = place(u);
        }
        if (!from) look = "blast";
      }
      out.push({ m: e.m, look, from, to: e.pos, side });
    }

    const bombs = out.filter((s) => s.look === "bomb" || s.look === "jet");
    let before = new Map(), health = new Map();
    for (let i = 0; i < f.n; i++) {
      const men = new Map(), hulls = new Map();
      for (let u = f.first[i]; u < f.first[i + 1]; u++) {
        if (f.cls[u] === 1) {
          hulls.set(f.id[u], f.hp[u]);
          if (f.flag[u] === 1 || !(f.hp[u] < health.get(f.id[u]))) continue;
          const at = place(u), flies = signOf(name(u)) === "helicopter";
          const by = hitter(i, at, f.side[u], flies);
          if (by >= 0) out.push({ m: f.time[i], look: WEAPON[name(by)], from: place(by), to: at, side: f.side[by], guess: true });
          continue;
        }
        if (f.cls[u] !== 0) continue;
        men.set(f.id[u], f.flag[u]);
        if (f.flag[u] !== 1 || before.get(f.id[u]) !== 0) continue; // only the second in which someone goes down
        const at = place(u), m = f.time[i];
        if (bombs.some((b) => Math.abs(b.m - m) < 4 && Math.hypot(b.to[0] - at[0], b.to[1] - at[1]) < 70)) continue;
        const u2 = nearest(i, at, (v) => teams[f.side[v]] !== teams[f.side[u]] && SMALL.has(WEAPON[name(v)]), (v) => LOOKS[WEAPON[name(v)]].reach);
        if (u2 >= 0) out.push({ m, look: WEAPON[name(u2)], from: place(u2), to: at, side: f.side[u2], guess: true });
      }
      before = men; health = hulls;
    }
    return out.sort((a, b) => a.m - b.m);
  }

  /* ---------- playing them ---------- */

  let live = [], last = null;
  const begun = new Set(); // on their way, so not to be started again
  const FADE = 0.75, MOST = 90;
  const clear = () => { live = []; last = null; begun.clear(); };
  const add = (shot, t) => { if (live.length < MOST) live.push({ shot, t }); };
  /** Starts what is about to land, so that the hit shows as the unit falls. Returns whether anything is moving. */
  function update(shots, now, speed, t, playing, wanted) {
    live = live.filter((l) => t - l.t < (LOOKS[l.shot.look].time + FADE) * 1000);
    if (!playing) { last = null; return live.length > 0; }
    const from = last ?? now, reach = 1.1 * speed;
    if (now < from || now - from > reach + 2) { begun.clear(); last = now; return live.length > 0; } // jumped
    for (let i = lastAt(shots, from, (s) => s.m) + 1; i < shots.length && shots[i].m <= now + reach; i++) {
      const s = shots[i], lead = LOOKS[s.look].time * speed;
      if (!begun.has(s) && s.m - lead <= now && wanted(s)) { begun.add(s); add(s, t); }
    }
    for (const s of begun) if (s.m <= from) begun.delete(s);
    last = now;
    return true;
  }
  /** Shows the shots of one moment while paused, as when an event is clicked. */
  function show(shots, m, t, wanted) {
    clear();
    for (let i = lastAt(shots, m - 1.2, (s) => s.m) + 1; i < shots.length && shots[i].m <= m + 1.2; i++) if (wanted(shots[i])) add(shots[i], t);
  }

  /** at(x, z, y) gives the place on screen; scale is pixels per metre. */
  function draw(g, t, at, scale, colorOf) {
    g.save();
    g.lineCap = "round"; g.lineJoin = "round";
    for (const { shot, t: began } of live) {
      const look = LOOKS[shot.look], s = (t - began) / 1000, color = colorOf(shot.side);
      if (shot.from && s < look.time + 0.2 && Math.min(at(...shot.from, 0)[0], at(...shot.to, 0)[0]) > -9e3) flight(g, shot, s / look.time, at, scale, color);
      if (shot.look === "jet") jet(g, shot, s / look.time, at, color);
      const after = (s - look.time) / FADE;
      if (after >= 0 && after < 1) shot.look === "bullets" || shot.look === "aimed" ? spark(g, at(...shot.to), after) : blast(g, at(...shot.to), after, Math.max(look.blast * scale, 7 + look.blast * 0.5));
    }
    g.restore();
  }
  const line = (g, a, b, width, style, dash = []) => { g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = style; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); };
  const dot = (g, [x, y], r, style) => { g.fillStyle = style; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
  const DARK = "rgba(35,30,24,", FIRE = "rgba(255,150,40,", HOT = "rgba(255,226,130,";

  function flight(g, { look, from, to, guess }, p, at, scale, color) {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]), high = { drone: 0.18, lob: 0.45, barrage: 0.35, missile: 0.05 }[look] || 0;
    // Seen from straight above a lobbed shell has no height, so a little is drawn all the same.
    const spot = (k, aside = 0) => {
      const x = from[0] + (to[0] - from[0]) * k + aside * (to[1] - from[1]) / (far || 1), z = from[1] + (to[1] - from[1]) * k - aside * (to[0] - from[0]) / (far || 1), y = 4 * high * far * k * (1 - k);
      const [sx, sy] = at(x, z, y + 1.5), flat = at(x, z, 0);
      return Math.abs(sy - flat[1]) < 3 ? [sx, sy - y * scale * 0.35] : [sx, sy];
    };
    const flash = (size) => { if (p < 0.35) { dot(g, spot(0), size * (1 - p), FIRE + "0.9)"); dot(g, spot(0), size * 0.5, HOT + "1)"); } };
    const trail = (k0, k1, width, alpha, aside) => { let a = spot(Math.max(0, k0), aside); for (let i = 1; i <= 8; i++) { const b = spot(Math.max(0, k0) + (k1 - Math.max(0, k0)) * i / 8, aside); line(g, a, b, width, `${DARK}${alpha * i / 8})`); a = b; } };
    const q = Math.min(1, p);
    if (guess && p < 1.1) line(g, spot(0), spot(1), 1, DARK + "0.35)", [2, 5]);
    if (look === "bullets" || look === "burst" || look === "aimed") {
      const thick = look === "burst" ? 2.6 : 1.5, rounds = look === "aimed" ? 1 : look === "burst" ? 4 : 3, faint = guess ? 0.65 : 1;
      flash(look === "burst" ? 5 : 3);
      g.globalAlpha = faint;
      for (let i = 0; i < rounds; i++) {
        const k = p * 1.35 - i * 0.16;
        if (k <= 0 || k >= 1.08) continue;
        const a = spot(Math.max(0, k - (look === "aimed" ? 0.4 : 0.09))), b = spot(Math.min(1, k));
        line(g, a, b, thick + 1.6, DARK + "0.55)"); line(g, a, b, thick, "#ffd45e");
      }
      g.globalAlpha = 1;
    } else if (look === "shell") {
      flash(9);
      if (p <= 1.05) { line(g, spot(Math.max(0, q - 0.3)), spot(q), 5, DARK + "0.45)"); line(g, spot(Math.max(0, q - 0.22)), spot(q), 2.6, "#ffcf55"); dot(g, spot(q), 2.6, "#fff3c4"); }
    } else if (look === "drone") {
      if (p > 1) return;
      trail(q - 0.35, q, 1.5, 0.45, 0);
      const [x, y] = spot(q);
      for (const s of [-1, 1]) line(g, [x - 5, y - 5 * s], [x + 5, y + 5 * s], 2, INK);
      for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) dot(g, [x + a, y + b], 2.4, color);
      dot(g, [x, y], 2.6, INK);
    } else {
      const many = look === "salvo" ? 3 : look === "barrage" ? 5 : 1;
      flash(look === "lob" ? 8 : 6);
      for (let i = 0; i < many; i++) {
        const k = Math.min(1, p * (many > 1 ? 1.25 : 1) - i * 0.07), aside = (i - (many - 1) / 2) * Math.min(9, far * 0.03);
        if (k <= 0 || k >= 1) continue;
        if (look === "lob") trail(k - 0.12, k, 2, 0.4, aside); else trail(k - 0.45, k, 3.4, 0.5, aside);
        dot(g, spot(k, aside), 3, INK); if (look !== "lob") dot(g, spot(Math.max(0, k - 0.015), aside), 2, "#ff9a3c");
      }
    }
  }
  function jet(g, { to }, p, at, color) {
    if (p > 1.5) return;
    const spot = (k) => at(to[0] - 260 + 520 * k, to[1] - 90 + 180 * k, 70), k = p * 0.62, [x, y] = spot(k), [bx, by] = spot(k - 0.05), a = Math.atan2(y - by, x - bx);
    line(g, spot(Math.max(0, k - 0.3)), [x, y], 1.5, DARK + "0.3)");
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath();
    for (const [i, j] of [[13, 0], [1, 3], [-5, 10], [-7, 10], [-4, 2.5], [-10, 5], [-10, -5], [-4, -2.5], [-7, -10], [-5, -10], [1, -3]]) g.lineTo(i, j);
    g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 1.2; g.strokeStyle = INK; g.stroke(); g.restore();
  }
  function spark(g, [x, y], p) {
    if (p > 0.5) return;
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4, r = 3 + p * 14; line(g, [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r, y + Math.sin(a) * r], 1.5, `${DARK}${0.8 - p * 1.6})`); }
  }
  function blast(g, [x, y], p, size) {
    const grow = 1 - (1 - p) ** 3, fade = 1 - p;
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + size, r = size * (0.35 + grow * 0.65); dot(g, [x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.6 - p * size * 0.5], size * (0.3 + grow * 0.3), `${DARK}${0.42 * fade})`); }
    dot(g, [x, y], size * (0.45 + grow * 0.45) * (1 - p * 0.5), `${FIRE}${Math.max(0, 0.95 - p * 1.3)})`);
    dot(g, [x, y], size * 0.55 * (1 - p), `${HOT}${Math.max(0, 1 - p * 1.6)})`);
    g.lineWidth = 2 * fade + 0.5; g.strokeStyle = `${DARK}${0.5 * fade})`; g.beginPath(); g.arc(x, y, size * (0.4 + grow * 1.1), 0, 7); g.stroke();
  }
  return { find, update, show, draw, clear, weapon: WEAPON };
})();
