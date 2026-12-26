"use strict";
/* Picks the handful of moments that tell how a battle went, so nobody has to watch all of it.
   Each kind of happening has a weight; the heaviest are kept, not too close to each other, in order of time. */
const Moments = (() => {
  const NEAR = 350; // metres

  /** In order of time: { m, text, side or null, pos or null } */
  function find(battle, say) {
    const { head, events, series, duration } = battle, all = [];
    if (!duration) return [];
    const add = (kind, m, weight, text, side = null, pos = null) => all.push({ kind, m, weight, text, side, pos });
    const sides = (counts) => counts.map((n, i) => [n, i]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([n, i]) => `${nice(head.sides[i].name)} ${n}`).join(", ");

    let first = true;
    for (const e of events) {
      if (e.kind === "point") {
        const taken = !/from nobody/.test(e.text);
        if (taken || first) add("point", e.m, taken ? 6 : 3, say(e), e.side, e.pos);
        first = false;
      } else if (e.kind === "lost" && !/supply lorry/.test(e.text)) add("lost", e.m, /FORWARD BASE/.test(e.text) ? 4 : 2, say(e), e.side, e.pos);
      else if (e.kind === "strike" && /^exp_\w*jdam|went up|special forces are down|'s strike on /.test(e.text)) add("strike", e.m, 3, say(e), e.side, e.pos);
      else if (e.kind === "match" && / is out: /.test(e.text)) add("out", e.m, 8, say(e), e.side);
    }

    // Many vehicles lost close together within a minute.
    const wrecks = events.filter((e) => e.kind === "wreck" && e.pos && e.side != null);
    for (const [i, a] of wrecks.entries()) {
      const group = wrecks.slice(i).filter((b) => b.m - a.m <= 60 && Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]) <= NEAR);
      if (group.length < 3) continue;
      const counts = head.sides.map((_, s) => group.filter((b) => b.side === s).length), most = counts.indexOf(Math.max(...counts));
      const middle = [0, 1].map((k) => group.reduce((sum, b) => sum + b.pos[k], 0) / group.length);
      add("wreck", a.m, Math.min(14, 1.6 * group.length), T("{0} vehicles destroyed within a minute: {1}", group.length, sides(counts)), most, middle);
    }

    // The minute in which most soldiers died.
    const { m: ms, dead, ticket_m: tm, tickets } = series;
    let worst = null;
    for (let i = 0, j = 0; dead?.length && i < ms.length; i++) {
      while (j + 1 < ms.length && ms[j + 1] - ms[i] <= 60) j++;
      const counts = dead.map((l) => Math.max(0, (l[j] ?? 0) - (l[i] ?? 0))), sum = counts.reduce((a, b) => a + b, 0);
      if (sum > (worst?.sum ?? 7)) worst = { sum, counts, m: ms[i] };
    }
    if (worst) add("deaths", worst.m, 5, T("Heaviest minute, {0} soldiers died: {1}", worst.sum, sides(worst.counts)));

    // Someone passes the leader in tickets and stays ahead for a while.
    let leader = null, rival = null, since = 0;
    for (let k = 0; k < tm.length; k++) {
      const row = tickets.map((l) => l[k] ?? -1), top = Math.max(...row), at = row.indexOf(top);
      if (row.filter((v) => v === top).length > 1 || at === leader) { rival = null; continue; }
      if (at !== rival) { rival = at; since = tm[k]; }
      if (tm[k] - since < 60) continue;
      if (leader !== null) add("lead", since, 7, T("{0} takes the lead in tickets", nice(head.sides[at].name)), at);
      leader = at; rival = null;
    }

    const o = battle.outcome, end = { m: duration, side: o ? head.sides.findIndex((s) => s.name === o.winner) : null, pos: null, text: o ? T("The end. {0} won: {1}", nice(o.winner), tellReason(o.reason)) : T("The end of the recording") };
    // Each one kept makes more of its kind count for less, so that the list is not all wrecks.
    const most = Math.max(4, Math.min(10, Math.round(duration / 240))), apart = Math.max(45, duration / 25), kept = [end], had = {};
    const worth = (c) => c.weight * 0.75 ** (had[c.kind] || 0);
    let left = all.filter((c) => duration - c.m >= 45);
    while (kept.length <= most && left.length) {
      const best = left.reduce((a, b) => worth(b) > worth(a) ? b : a);
      kept.push(best); had[best.kind] = (had[best.kind] || 0) + 1;
      left = left.filter((c) => Math.abs(c.m - best.m) >= apart);
    }
    return kept.sort((a, b) => a.m - b.m);
  }
  return { find };
})();
