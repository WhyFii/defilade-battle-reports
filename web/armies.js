"use strict";
/* Whose unit is it? In a 3v3 each side is three armies, one a player, but the recording names only
   the side. What it does show: every army starts at a base of its own, a building goes up where its
   builders stand, and a unit first appears beside the building that made it. From that each unit is
   given to an army. Held against 251 units a player had picked by hand in 13 real matches, made after
   the start, 92 in 100 came out right. */
const Armies = (() => {
  const UNSURE = 255, FIRST_MEN = 11;
  const BUILDER = /^(ENGINEER|DIGGER|UTILITY VEHICLE|TRUCK)$/;
  const NEAR = 25, APART = 60; // metres: builders at a site, and a unit from what made it

  /** For each unit id, which army of its side it belongs to, counted from 0. */
  function owners(B) {
    const { f, head } = B, own = new Uint8Array(f.id.reduce((a, b) => Math.max(a, b), 0) + 1).fill(UNSURE);
    const wanted = head.sides.map((s) => s.armies), sites = new Map();
    let begun = false;
    const known = (u) => own[f.id[u]] !== UNSURE;
    const far = (a, b) => Math.hypot(f.x[a] - f.x[b], f.z[a] - f.z[b]) / 10;
    const builds = (u) => BUILDER.test((f.cls[u] === MAN ? head.classes : head.hulls)[f.type[u]]) ? 4 : 1;
    const leader = (votes) => { let best = 0; votes.forEach((v, i) => { if (v > votes[best]) best = i; }); return best; };
    /** The nearest of the same side in `list`, as [distance, army]. */
    const nearest = (u, list, armyOf) => {
      let best = [Infinity, 0];
      for (const o of list) if (o !== u && f.side[o] === f.side[u]) { const d = far(o, u); if (d < best[0]) best = [d, armyOf(o)]; }
      return best;
    };
    for (let i = 0; i < f.n; i++) {
      const all = [], built = [];
      for (let u = f.first[i]; u < f.first[i + 1]; u++) if (f.side[u] < wanted.length) (f.cls[u] === BUILDING ? built : all).push(u);
      if (!begun) {
        // The first moments show the armies still being set down.
        const whole = wanted.every((n, s) => all.filter((u) => f.cls[u] === MAN && f.side[u] === s).length === n * FIRST_MEN);
        if (!whole && f.time[i] < 4) continue;
        begun = true;
        wanted.forEach((n, s) => built.filter((u) => f.side[u] === s && f.type[u] === BASE).sort((a, b) => f.id[a] - f.id[b]).slice(0, n).forEach((u, k) => { own[f.id[u]] = k; }));
      }
      const placed = all.filter(known);
      for (const b of built) {
        if (known(b)) continue;
        const id = f.id[b];
        if (!sites.has(id)) sites.set(id, new Array(wanted[f.side[b]]).fill(0));
        const votes = sites.get(id);
        for (const u of placed) if (f.side[u] === f.side[b]) { const d = far(u, b); if (d < NEAR) votes[own[f.id[u]]] += builds(u) / (3 + d); }
        if (!f.flag[b]) continue; // still going up
        const army = (u) => own[f.id[u]];
        const by = votes.some(Boolean) ? leader(votes) : built.some((o) => known(o) && f.side[o] === f.side[b]) ? nearest(b, built.filter(known), army)[1] : nearest(b, placed, army)[1];
        own[id] = by;
      }
      const makers = built.filter((b) => known(b) || sites.has(f.id[b]));
      for (const u of all) {
        if (known(u)) continue;
        let [d, army] = nearest(u, makers, (b) => known(b) ? own[f.id[b]] : leader(sites.get(f.id[b])));
        if (d > APART) { const other = nearest(u, placed, (o) => own[f.id[o]]); if (other[0] < d) army = other[1]; }
        own[f.id[u]] = army;
      }
    }
    return own;
  }

  /* Six colours as far apart as they get, also for the colour-blind. One side gets the cold ones and
     the other the warm, so that who fights whom still shows. */
  const COLD = ["#123f9e", "#33c6dd", "#9a5be0"], WARM = ["#a81f1a", "#f0761a", "#f2d000"];
  const MORE = ["#0f6b38", "#7d1450", "#5a3a1c", "#2b2b2b"]; // a fourth player and on
  function colors(sides) {
    const named = (name) => sides.findIndex((s) => s.name === name);
    let sets;
    if (sides.length === 2) {
      const warm = named("RED") >= 0 ? named("RED") : named("REBELS") >= 0 ? named("REBELS") : 1;
      sets = sides.map((_, i) => i === warm ? WARM : COLD);
    } else {
      const pairs = { BLUE: [COLD[0], COLD[1]], RED: [WARM[0], WARM[1]], REBELS: [WARM[2], COLD[2]] };
      sets = sides.map((s) => pairs[s.name] || []);
    }
    let extra = 0;
    return sides.map((s, i) => Array.from({ length: s.armies }, (_, k) => sets[i][k] || MORE[extra++ % MORE.length]));
  }
  return { owners, colors, UNSURE };
})();
