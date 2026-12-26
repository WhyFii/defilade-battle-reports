"use strict";
/* The real terrain, from a screenshot of the game. The reports only name a map's seed, and the
   game's own code is needed to turn that into land, so the picture is lined up by known places. */
const Ground = (() => {
  /** Least squares for rows [a..., b]; null when the places do not settle it. */
  function solve(rows) {
    const n = rows[0].length - 1, m = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      if (Math.abs(m[p][c]) < 1e-9) return null;
      [m[c], m[p]] = [m[p], m[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j]; }
    }
    return m.map((r, i) => r[n] / r[i]);
  }
  /** The 3×3 matrix from the map to the picture. pairs: [[x, z, u, v]], each about -1 to 1.
      Two places allow turn, size and shift; three allow slant; four or more the camera's perspective. */
  function match(pairs) {
    if (pairs.length < 2) return null;
    if (pairs.length === 2) {
      const s = solve(pairs.flatMap(([x, z, u, v]) => [[x, -z, 1, 0, u], [z, x, 0, 1, v]]));
      return s && [s[0], -s[1], s[2], s[1], s[0], s[3], 0, 0, 1];
    }
    if (pairs.length > 3) {
      const s = solve(pairs.flatMap(([x, z, u, v]) => [[x, z, 1, 0, 0, 0, -u * x, -u * z, u], [0, 0, 0, x, z, 1, -v * x, -v * z, v]]));
      if (s && pairs.every(([x, z]) => s[6] * x + s[7] * z + 1 > 0.05)) return [...s, 1];
    }
    const s = solve(pairs.flatMap(([x, z, u, v]) => [[x, z, 1, 0, 0, 0, u], [0, 0, 0, x, z, 1, v]]));
    return s && [...s, 0, 0, 1];
  }
  /** Null when the spot is behind the camera. */
  function apply(m, x, z) {
    const d = m[6] * x + m[7] * z + m[8];
    return d > 0.02 ? [(m[0] * x + m[1] * z + m[2]) / d, (m[3] * x + m[4] * z + m[5]) / d] : null;
  }

  /** Redraws the picture as seen from straight above, over the whole map. */
  function flatten(image, m, S = 2048) {
    const w = image.width, h = image.height, src = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d");
    src.drawImage(image, 0, 0);
    const from = new Uint32Array(src.getImageData(0, 0, w, h).data.buffer), out = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = out.getContext("2d");
    const pic = g.createImageData(S, S), to = new Uint32Array(pic.data.buffer);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = (i + 0.5) / S * 2 - 1, z = (j + 0.5) / S * 2 - 1, d = m[6] * x + m[7] * z + m[8];
      if (d < 0.02) continue;
      const u = Math.floor(((m[0] * x + m[1] * z + m[2]) / d + 1) * w / 2), v = Math.floor((m[3] * x + m[4] * z + m[5]) / d * w / 2 + h / 2);
      if (u >= 0 && v >= 0 && u < w && v < h) to[j * S + i] = from[v * w + u];
    }
    g.putImageData(pic, 0, 0);
    return out;
  }

  /* Pictures stay in this browser, one for each map. */
  const store = (mode, act) => new Promise((ok, no) => {
    const open = indexedDB.open("defilade-maps", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pictures");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const t = open.result.transaction("pictures", mode), r = act(t.objectStore("pictures"));
      t.oncomplete = () => { open.result.close(); ok(r.result); };
      t.onerror = t.onabort = () => { open.result.close(); no(t.error); };
    };
  });
  return {
    match, apply, flatten,
    load: (key) => store("readonly", (s) => s.get(key)),
    save: (key, blob) => store("readwrite", (s) => s.put(blob, key)),
    remove: (key) => store("readwrite", (s) => s.delete(key)),
  };
})();
