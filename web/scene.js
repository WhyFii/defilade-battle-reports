"use strict";
/* The 3D view: low-detail models on a flat board, drawn with plain WebGL 2.
   World axes are the game's: x east, z south, y up, in metres. Models face +x. */
const Scene = (() => {
  /* ---------- models ---------- */

  const SIDE = 0, SHADE = 1, DARK = 2, GLASS = 3, CANVAS = 4, WHITE = 5, STONE = 6, RED = 7;
  const PALETTE = [[1, 1, 1], [1, 1, 1], [.17, .18, .16], [.36, .45, .5], [.72, .66, .5], [.94, .93, .89], [.64, .63, .58], [.76, .2, .16]];

  /** Collects convex parts as flat-shaded triangles: position, normal, material. */
  class Mesh {
    constructor() { this.data = []; }
    part(faces, mat, turn) {
      const all = faces.flat(), mid = [0, 1, 2].map((k) => all.reduce((a, p) => a + p[k], 0) / all.length);
      for (const f of faces) for (let i = 1; i + 1 < f.length; i++) {
        const [a, b, c] = [f[0], f[i], f[i + 1]], u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const len = Math.hypot(...n) || 1, out = n.reduce((s, v, k) => s + v * (a[k] - mid[k]), 0) < 0 ? -1 : 1;
        n = n.map((v) => v / len * out);
        for (const p of [a, b, c]) this.data.push(...(turn ? turn(p, true) : p), ...(turn ? turn(n, false) : n), mat);
      }
      return this;
    }
    /** Leans a part back about a pivot at (px, py): for barrels, tubes and booms. */
    static lean(angle, px, py) {
      const c = Math.cos(angle), s = Math.sin(angle);
      return ([x, y, z], place) => { const X = place ? x - px : x, Y = place ? y - py : y; return [X * c - Y * s + (place ? px : 0), X * s + Y * c + (place ? py : 0), z]; };
    }
    /** A box standing on y; its top is `tx`, `tz` times the size of its foot. */
    box(x, y, z, l, h, w, mat, { tx = 1, tz = 1, turn } = {}) {
      const ring = (Y, a, b) => [[x - l / 2 * a, Y, z - w / 2 * b], [x + l / 2 * a, Y, z - w / 2 * b], [x + l / 2 * a, Y, z + w / 2 * b], [x - l / 2 * a, Y, z + w / 2 * b]];
      return this.prism(ring(y, 1, 1), ring(y + h, tx, tz), mat, turn);
    }
    prism(low, high, mat, turn) {
      return this.part([low, high, ...low.map((p, i) => { const j = (i + 1) % low.length; return [p, low[j], high[j], high[i]]; })], mat, turn);
    }
    /** A round part along an axis, from (x, y, z), `h` long. */
    round(x, y, z, r, h, mat, { axis = "y", end = r, n = 10, turn } = {}) {
      const ring = (t, R) => Array.from({ length: n }, (_, i) => {
        const a = i / n * 2 * Math.PI, c = Math.cos(a) * R, s = Math.sin(a) * R;
        return axis === "y" ? [x + c, y + t, z + s] : axis === "x" ? [x + t, y + c, z + s] : [x + c, y + s, z + t];
      });
      return this.prism(ring(0, r), ring(h, end), mat, turn);
    }
    /** A ridged roof along x. */
    roof(x, y, z, l, h, w, mat) {
      const a = (X) => [[X, y, z - w / 2], [X, y, z + w / 2], [X, y + h, z]];
      return this.prism(a(x - l / 2), a(x + l / 2), mat);
    }
    tracks(l, w, r = 0.45) {
      for (const s of [-1, 1]) this.box(0, 0, s * (w / 2 - 0.3), l, r * 2, 0.6, DARK, { tx: 1 });
      return this;
    }
    wheels(xs, w, r = 0.5) {
      for (const x of xs) for (const s of [-1, 1]) this.round(x, r, s * w / 2 - 0.18, r, 0.36, DARK, { axis: "z" });
      return this;
    }
  }

  const lorry = (cargo) => {
    const m = new Mesh().wheels([-2.4, -1.1, 2.2], 2.3).box(-0.1, 0.7, 0, 7, 0.35, 2.2, DARK);
    m.box(2.5, 1, 0, 1.7, 1.7, 2.3, SIDE, { tx: 0.85 }).box(2.95, 1.75, 0, 0.9, 0.75, 2.05, GLASS, { tx: 0.8 });
    cargo(m);
    return m;
  };
  const hull = (m, l, w) => m.tracks(l, w).box(0, 0.55, 0, l * 0.98, 0.75, w * 0.78, SIDE, { tx: 0.86 });
  const man = (gear) => {
    const m = new Mesh();
    for (const s of [-1, 1]) m.box(0, 0, s * 0.13, 0.2, 0.8, 0.18, DARK);
    m.box(0, 0.8, 0, 0.3, 0.62, 0.5, SIDE, { tz: 1.1 }).box(-0.24, 0.9, 0, 0.18, 0.45, 0.36, SHADE);
    m.round(0, 1.44, 0, 0.13, 0.18, CANVAS, { n: 8 }).round(0, 1.58, 0, 0.19, 0.18, SIDE, { n: 8, end: 0.1 });
    gear(m);
    return m;
  };
  const blades = (m, r, y, x = 0) => m.box(x, y, 0, r * 2, 0.06, 0.28, DARK).box(x, y, 0, 0.28, 0.06, r * 2, DARK);

  /** name: [mesh, length in metres that matters for its size on screen, height] */
  const MODELS = {
    tank() {
      const m = hull(new Mesh(), 6.8, 3.5);
      return [m.box(-0.3, 1.3, 0, 3.3, 0.75, 2.3, SIDE, { tx: 0.75, tz: 0.8 }).round(1, 1.7, 0, 0.13, 4.6, DARK, { axis: "x", n: 8 }).round(-0.6, 2.05, 0.4, 0.3, 0.2, SHADE), 7.5, 2.4];
    },
    ifv() {
      const m = hull(new Mesh(), 6.4, 3.1).box(-0.4, 1.3, 0, 5, 0.55, 2.5, SIDE, { tx: 0.85, tz: 0.85 });
      return [m.box(0, 1.85, 0, 1.5, 0.5, 1.4, SHADE, { tx: 0.8, tz: 0.8 }).round(0.6, 2.1, 0, 0.07, 2.4, DARK, { axis: "x", n: 6 }), 7, 2.4];
    },
    bridge() {
      const m = hull(new Mesh(), 6.8, 3.5);
      for (const s of [-1, 1]) m.box(0.2, 1.6, s * 0.85, 9.5, 0.45, 0.9, STONE);
      return [m, 9, 2.1];
    },
    airdefence() {
      const m = hull(new Mesh(), 6.4, 3.2).box(-0.3, 1.3, 0, 2.4, 0.9, 1.7, SHADE, { tx: 0.8 });
      const turn = Mesh.lean(0.7, 0, 1.8);
      for (const s of [-1, 1]) m.box(0.9, 1.6, s * 1.15, 3, 0.45, 0.45, SIDE, { turn });
      return [m.round(-1.4, 2.2, 0, 0.08, 0.7, DARK).box(-1.4, 2.7, 0, 0.15, 0.6, 1.5, STONE), 7, 3.5];
    },
    car() {
      const m = new Mesh().wheels([-1.4, 1.4], 2, 0.45).box(0, 0.5, 0, 4.4, 0.7, 2, SIDE, { tx: 0.96 });
      return [m.box(-0.5, 1.2, 0, 2.5, 0.75, 1.85, GLASS, { tx: 0.75, tz: 0.85 }).box(-0.6, 1.95, 0, 1.9, 0.08, 1.6, SIDE).round(-0.3, 2.3, 0, 0.05, 1.2, DARK, { axis: "x", n: 6 }), 5.2, 2.2];
    },
    truck: () => [lorry((m) => { m.box(-1.2, 1.05, 0, 4.4, 0.6, 2.3, SIDE).box(-1.2, 1.65, 0, 4.3, 1.2, 2.2, CANVAS, { tz: 0.7 }); }), 8, 2.9],
    ammo: () => [lorry((m) => { m.box(-1.2, 1.05, 0, 4.4, 0.25, 2.3, SIDE); for (const x of [-2.6, -1.2, 0.2]) m.box(x, 1.3, 0, 1.1, 0.95, 1.8, x < -1 && x > -2 ? DARK : CANVAS); }), 8, 2.7],
    radar: () => [lorry((m) => { m.box(-1.2, 1.05, 0, 4.2, 1.1, 2.2, SIDE).round(-1.4, 2.1, 0, 0.14, 1.5, DARK).box(-1.4, 3.3, 0, 0.3, 1.5, 3, STONE, { turn: Mesh.lean(0.25, -1.4, 3.3) }); }), 8, 4.8],
    rockets: () => [lorry((m) => {
      const turn = Mesh.lean(0.5, -2.6, 1.3);
      m.box(-1.2, 1.05, 0, 4.4, 0.25, 2.2, SIDE);
      for (const y of [1.4, 1.95]) for (const z of [-0.8, -0.27, 0.27, 0.8]) m.round(-2.9, y + 0.2, z, 0.23, 4, z * y > 0 ? SHADE : DARK, { axis: "x", n: 6, turn });
    }), 8, 4],
    missile: () => [lorry((m) => {
      const turn = Mesh.lean(0.35, -2.8, 1.4);
      m.box(-1.2, 1.05, 0, 4.6, 0.25, 2.3, SIDE).round(-3.4, 1.95, 0, 0.5, 6, WHITE, { axis: "x", turn }).round(2.6, 1.95, 0, 0.5, 1.5, RED, { axis: "x", end: 0.03, turn });
    }), 9, 4.5],
    howitzer() {
      const m = new Mesh().wheels([0], 1.9, 0.55).box(0, 0.6, 0, 1.1, 0.5, 1.4, SIDE);
      m.round(-0.5, 1.15, 0, 0.12, 4, DARK, { axis: "x", n: 8, turn: Mesh.lean(0.45, 0, 1.15) }).box(0.45, 0.6, 0, 0.12, 1.1, 1.8, SIDE);
      for (const s of [-1, 1]) m.box(-1.9, 0.2, s * 0.6, 3.2, 0.18, 0.2, SHADE);
      return [m, 6, 2.2];
    },
    digger() {
      const m = new Mesh().tracks(4.2, 2.8).box(-0.5, 0.95, 0, 2.7, 1, 2.3, SIDE).box(0.2, 1.95, -0.5, 1.2, 1, 1.1, GLASS, { tx: 0.85 });
      m.box(2.1, 1.4, 0.5, 3.4, 0.35, 0.35, SHADE, { turn: Mesh.lean(0.65, 0.6, 1.5) }).box(3.9, 1.5, 0.5, 2.4, 0.28, 0.3, SHADE, { turn: Mesh.lean(-1.1, 3.4, 3.2) });
      return [m.box(3.9, 0.3, 0.5, 0.8, 0.7, 1, DARK, { tx: 0.6 }), 7, 3.6];
    },
    robot: () => [new Mesh().tracks(1.9, 1.3, 0.25).box(0, 0.35, 0, 1.6, 0.35, 0.8, SIDE).round(-0.3, 0.7, 0, 0.05, 0.7, DARK).box(-0.3, 1.3, 0, 0.3, 0.2, 0.3, GLASS), 3, 1.5],
    helicopter() {
      const m = new Mesh().round(-1.6, 1.7, 0, 0.95, 3.8, SIDE, { axis: "x", end: 0.75 }).round(2.2, 1.7, 0, 0.75, 1.7, GLASS, { axis: "x", end: 0.2 });
      m.round(-7, 2, 0, 0.18, 5.6, SIDE, { axis: "x", end: 0.5 }).box(-6.8, 1.9, 0, 0.9, 1.7, 0.15, SHADE, { tx: 0.6 }).box(0.2, 1.5, 0, 0.9, 0.15, 4, SHADE);
      for (const s of [-1, 1]) m.round(-0.4, 1.35, s * 1.6, 0.25, 1.4, DARK, { axis: "x", n: 6 }).box(0.3, 0.1, s * 0.95, 3.6, 0.1, 0.12, DARK).box(0.3, 0.1, s * 0.9, 0.12, 0.9, 0.1, DARK);
      return [blades(m.round(-0.2, 2.6, 0, 0.18, 0.55, DARK), 5.6, 3.15, -0.2), 11, 3.4];
    },
    soldier: () => [man((m) => m.box(0.38, 1.12, 0.12, 0.85, 0.08, 0.07, DARK)), 1.8, 1.8],
    launcher: () => [man((m) => m.round(-0.5, 1.42, 0.27, 0.08, 1.3, DARK, { axis: "x", n: 6 })), 1.8, 1.8],
    fallen: () => [new Mesh().box(0, 0, 0, 0.7, 0.24, 0.5, SIDE).box(-0.7, 0, 0, 0.8, 0.18, 0.4, DARK).round(0.52, 0.12, 0, 0.16, 0.22, SHADE, { axis: "x", n: 8 }), 1.8, 0.4],
    base() {
      const m = new Mesh().box(0, 0, 0, 9, 2.2, 6, CANVAS).roof(0, 2.2, 0, 9.6, 1.8, 6.6, SIDE).box(4.55, 0, 0, 0.1, 1.8, 1.4, DARK);
      for (const s of [-1, 1]) m.box(0, 0, s * 5.4, 13, 0.9, 0.9, STONE, { tz: 0.6 }).box(s * 6.6, 0, 0, 0.9, 0.9, 7, STONE, { tx: 0.6 });
      return [m.round(-3.8, 3, 2.4, 0.1, 5.5, DARK, { n: 6 }).box(-2.4, 7, 2.4, 2.8, 1.5, 0.08, SIDE), 14, 8.5];
    },
    barracks: () => [new Mesh().box(0, 0, 0, 13, 2.6, 5, STONE).roof(0, 2.6, 0, 13.6, 1.9, 5.8, SIDE).box(-4, 1, 2.52, 1.3, 1, 0.1, GLASS).box(0, 0, 2.52, 1.4, 2, 0.1, DARK).box(4, 1, 2.52, 1.3, 1, 0.1, GLASS), 13, 4.5],
    factory() {
      const m = new Mesh().box(0, 0, 0, 13, 3.6, 9, STONE).box(3, 0, 4.52, 4, 2.9, 0.1, DARK);
      for (const x of [-4.3, 0, 4.3]) m.prism([[x - 2.1, 3.6, -4.5], [x + 2.1, 3.6, -4.5], [x + 2.1, 3.6, 4.5], [x - 2.1, 3.6, 4.5]], [[x - 2.1, 5.6, -4.5], [x - 2, 5.6, -4.5], [x - 2, 5.6, 4.5], [x - 2.1, 5.6, 4.5]], SIDE);
      return [m.round(5, 3.6, -3, 0.6, 5, SHADE, { end: 0.45 }), 14, 8.5];
    },
    research: () => [new Mesh().box(0, 0, 0, 9, 3, 7, STONE).box(0, 2.9, 0, 9.3, 0.4, 7.3, SIDE).round(-1.5, 3.3, 0, 2.2, 1.1, WHITE, { end: 1.8, n: 14 }).round(-1.5, 4.4, 0, 1.8, 0.9, WHITE, { end: 0.4, n: 14 }).round(3, 3.3, 1.5, 0.08, 4, DARK, { n: 6 }), 11, 6],
    helipad() {
      const m = new Mesh().round(0, 0, 0, 7, 0.35, STONE, { n: 24 }).round(0, 0.35, 0, 5.6, 0.04, SIDE, { n: 24 }).round(0, 0.39, 0, 4.9, 0.04, STONE, { n: 24 });
      for (const s of [-1, 1]) m.box(0, 0.43, s * 1.5, 5, 0.05, 0.8, WHITE);
      return [m.box(0, 0.43, 0, 0.8, 0.05, 3, WHITE), 13, 0.6];
    },
    medic: () => [new Mesh().box(0, 0, 0, 8, 1.8, 5, WHITE).roof(0, 1.8, 0, 8.4, 1.8, 5.6, WHITE).box(4.05, 1.5, 0, 0.1, 0.5, 1.6, RED).box(4.05, 0.95, 0, 0.1, 1.6, 0.5, RED).box(0, 1.6, 0, 8.6, 0.25, 5.8, SIDE), 10, 3.6],
    docks: () => [new Mesh().box(0, 0, 0, 14, 0.8, 7, STONE).box(-4, 0.8, 0, 3.5, 2.6, 4, SIDE).box(3, 0.8, 0, 0.8, 7, 0.8, SHADE).box(5, 7, 0, 7, 0.6, 0.6, SHADE).box(7.8, 4, 0, 0.12, 3, 0.12, DARK), 14, 8],
    silo: () => [new Mesh().round(0, 0, 0, 4.5, 1, STONE, { n: 18 }).round(0, 1, 0, 3.2, 0.8, SIDE, { n: 18 }).round(0, 1.8, 0, 0.9, 5, WHITE).round(0, 6.8, 0, 0.9, 2, RED, { end: 0.04 }), 10, 9],
    flag: () => [new Mesh().round(0, 0, 0, 0.9, 0.5, STONE).round(0, 0.5, 0, 0.12, 9, DARK, { n: 6 }).box(2, 7, 0, 3.8, 2.3, 0.1, SIDE), 7, 9.6],
  };
  /** Which model a thing is, from its map sign. */
  /** An apartment block. The log gives sections and storeys; their size here is a guess. */
  function flats(sections, storeys) {
    const name = `flats ${sections} ${storeys}`;
    if (!meshes[name]) {
      const l = 16 * sections, h = 3 * storeys, m = new Mesh().box(0, 0, 0, l, h, 11, STONE).box(0, h, 0, l + 0.6, 0.5, 11.6, DARK);
      for (let f = 0; f < storeys; f++) for (let x = -l / 2 + 2; x < l / 2 - 1; x += 3) for (const s of [-1, 1]) m.box(x + 0.5, f * 3 + 1, s * 5.52, 1.5, 1.3, 0.1, GLASS);
      load(name, [m, l, h]);
    }
    return name;
  }
  const VEHICLE_MODEL = {
    armour: "tank", mechanised: "ifv", motorised: "car", command: "ifv", supply: "truck", ammunition: "ammo", radar: "radar", rockets: "rockets",
    missile: "missile", artillery: "howitzer", airdefence: "airdefence", bridging: "bridge", engineer: "digger", drone: "robot", helicopter: "helicopter",
  };
  const BUILDING_MODEL = { BASE: "base", BARRACKS: "barracks", FACTORY: "factory", RESEARCH: "research", HELIPAD: "helipad", "MEDIC TENT": "medic", DOCKS: "docks", "MISSILE SILO": "silo" };
  const model = {
    man: (sign, down) => down ? "fallen" : sign === "antitank" || sign === "airdefence" ? "launcher" : "soldier",
    vehicle: (sign) => VEHICLE_MODEL[sign] || "car",
    building: (name) => BUILDING_MODEL[name] || "barracks",
  };

  /* ---------- camera ---------- */

  const TAN = Math.tan(35 / 2 * Math.PI / 180);
  const cam = { eye: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1], f: 1, w: 1, h: 1, dist: 1 };
  /** `s` is pixels per metre at the point looked at, as on the flat map. */
  function aim(w, h, { x, z, s, yaw, pitch }) {
    const f = h / 2 / TAN, d = f / s, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    Object.assign(cam, {
      w, h, f, dist: d, eye: [x + d * sy * cp, d * sp, z + d * cy * cp],
      ahead: [-sy * cp, -sp, -cy * cp], right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp],
    });
  }
  const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  const AWAY = [-1e4, -1e4];
  function project(x, y, z) {
    const X = x - cam.eye[0], Y = y - cam.eye[1], Z = z - cam.eye[2], depth = dot(cam.ahead, X, Y, Z);
    if (depth < cam.dist * 0.05) return AWAY;
    return [cam.w / 2 + dot(cam.right, X, Y, Z) / depth * cam.f, cam.h / 2 - dot(cam.up, X, Y, Z) / depth * cam.f];
  }
  /** Where a pixel meets the ground, or null at or above the horizon. */
  function ground(px, py) {
    const a = (px - cam.w / 2) / cam.f, b = (cam.h / 2 - py) / cam.f, d = [0, 1, 2].map((k) => cam.ahead[k] + cam.right[k] * a + cam.up[k] * b);
    if (d[1] > -0.03) return null;
    const t = -cam.eye[1] / d[1];
    return [cam.eye[0] + d[0] * t, cam.eye[2] + d[2] * t];
  }

  /* ---------- drawing ---------- */

  const CAMERA = `uniform vec3 eye, right, up, ahead; uniform vec4 lens; // f/(w/2), f/(h/2), near, far
    vec4 see(vec3 p) { vec3 d = p - eye; float z = dot(d, ahead);
      return vec4(dot(d, right) * lens.x, dot(d, up) * lens.y, ((lens.w + lens.z) * z - 2. * lens.w * lens.z) / (lens.w - lens.z), z); }`;
  const HEAD = "#version 300 es\nprecision highp float;\n";
  const UNIT_VS = HEAD + CAMERA + `
    layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in float mat;
    layout(location=3) in vec4 place; layout(location=4) in vec2 turn; layout(location=5) in vec4 tone;
    uniform bool shadow; uniform vec3 palette[8]; out vec3 color;
    void main() {
      float c = cos(turn.x), s = sin(turn.x);
      vec3 p = pos * turn.y; p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) + place.xyz;
      vec3 n = vec3(normal.x * c - normal.z * s, normal.y, normal.x * s + normal.z * c);
      if (shadow) { p.xz += p.y * vec2(.45, -.3); p.y = 0.; }
      int m = int(mat);
      vec3 base = m == 0 ? tone.rgb : m == 1 ? tone.rgb * .68 : palette[m];
      base = mix(base, vec3(.13, .12, .11), tone.a * .8);
      color = base * (.62 + .5 * max(dot(n, normalize(vec3(-.45, .8, .5))), 0.) + .1 * n.y);
      gl_Position = see(p);
    }`;
  const UNIT_FS = HEAD + "in vec3 color; out vec4 o; uniform bool shadow; void main() { o = shadow ? vec4(.1, .11, .06, .26) : vec4(color, 1.); }";
  const BOARD_VS = HEAD + CAMERA + "layout(location=0) in vec3 pos; uniform float half_; out vec2 uv; out float side; void main() { uv = pos.xz * .5 + .5; side = -pos.y; gl_Position = see(vec3(pos.x, pos.y * .025, pos.z) * half_); }";
  const BOARD_FS = HEAD + "in vec2 uv; in float side; out vec4 o; uniform sampler2D map; void main() { o = side > .001 ? vec4(.52, .49, .4, 1.) : texture(map, uv); }";

  let gl = null, canvas, units, board, meshes, buffer, quad, texture;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    return { p, at: (name) => gl.getUniformLocation(p, name) };
  }
  const FLOATS = 10;

  function load(name, [mesh, length, height]) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([i, n, at]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); });
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [3, 4, 5].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
    meshes[name] = { vao, count: mesh.data.length / 7, length, height };
  }

  /** Returns false when the browser has no WebGL 2. */
  function start(target, onLost) {
    if (gl) return !gl.isContextLost();
    canvas = target;
    gl = canvas.getContext("webgl2", { antialias: true, stencil: true, alpha: false });
    if (!gl) return false;
    canvas.addEventListener("webglcontextlost", onLost);
    units = program(UNIT_VS, UNIT_FS); board = program(BOARD_VS, BOARD_FS);
    buffer = gl.createBuffer();
    meshes = {};
    for (const [name, make] of Object.entries(MODELS)) load(name, make());
    quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], faces = [c.map(([x, z]) => [x, 0, z]), ...c.map((a, i) => { const b = c[(i + 1) % 4]; return [[...a.slice(0, 1), 0, a[1]], [b[0], 0, b[1]], [b[0], -1, b[1]], [a[0], -1, a[1]]]; })];
    // The top is drawn last, over the far rims.
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...faces.slice(1), faces[0]].flatMap(([a, b, d, e]) => [a, b, d, a, d, e]).flat()), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    return true;
  }

  /** The picture on the board: a square canvas of the whole map. */
  function setBoard(picture) {
    if (texture) gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }

  /** things: [{ model, x, y, z, heading, scale, color: "#rrggbb", lost }] */
  function draw(things, half, pixels) {
    const w = Math.round(cam.w * pixels), h = Math.round(cam.h * pixels);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.847, 0.839, 0.784, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    const near = cam.dist * 0.05, far = cam.dist + half * 4, lens = [cam.f / (cam.w / 2), cam.f / (cam.h / 2), near, far];
    const use = (prog) => {
      gl.useProgram(prog.p);
      for (const k of ["eye", "right", "up", "ahead"]) gl.uniform3fv(prog.at(k), cam[k]);
      gl.uniform4fv(prog.at("lens"), lens);
    };
    use(board);
    gl.uniform1f(board.at("half_"), half);
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 30);

    const groups = new Map();
    for (const t of things) { const g = groups.get(t.model); g ? g.push(t) : groups.set(t.model, [t]); }
    const data = new Float32Array(things.length * FLOATS), runs = [];
    let n = 0;
    for (const [name, list] of groups) {
      runs.push([meshes[name], n, list.length]);
      for (const t of list) {
        const c = parseInt(t.color.slice(1), 16);
        data.set([t.x, t.y, t.z, 0, t.heading, t.scale, (c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, t.lost ? 1 : 0], n++ * FLOATS);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    use(units);
    gl.uniform3fv(units.at("palette"), PALETTE.flat());
    const pass = (shadow) => {
      gl.uniform1i(units.at("shadow"), shadow);
      for (const [mesh, first, count] of runs) {
        gl.bindVertexArray(mesh.vao);
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4);
        gl.vertexAttribPointer(4, 2, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + 16);
        gl.vertexAttribPointer(5, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + 24);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, count);
      }
    };
    // Each pixel is shaded once, however many shadows fall on it.
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    pass(true);
    gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    pass(false);
    gl.bindVertexArray(null);
  }

  return { start, setBoard, aim, project, ground, draw, model, flats, size: (name) => meshes[name], cam };
})();
