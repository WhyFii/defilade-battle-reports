"use strict";
/* Soviet and Russian tactical signs (условные тактические знаки), after the table for
   Soviet Army battle documents. There are no frames: colour tells the sides apart, and each side's
   signs point at the other. Letters stand in where the table has nothing for a thing in the game. */
const Russian = (() => {
  /* Every sign is drawn in units of its height, front to the left. `p` is a pen. */
  const DIAMOND = [[-0.8, 0], [0, -0.45], [0.8, 0], [0, 0.45]], CARRIER = [[-0.85, 0], [-0.5, -0.36], [0.75, -0.36], [0.75, 0.36], [-0.5, 0.36]];
  const box = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];
  const lorry = (p) => p.shape((g) => { g.moveTo(0.75, -0.36); g.lineTo(-0.42, -0.36); g.arc(-0.42, 0, 0.36, -Math.PI / 2, Math.PI / 2, true); g.lineTo(0.75, 0.36); g.closePath(); });
  const plus = (p, x, y, r) => { p.line([x - r, y], [x + r, y]); p.line([x, y - r], [x, y + r]); };
  const rotor = (p, y) => { p.line([-0.5, y - 0.2], [0.5, y + 0.2]); p.line([-0.5, y + 0.2], [0.5, y - 0.2]); };
  const inCircle = (text) => (p) => { p.circle(0, 0, 0.42); p.text(text); };
  const inBox = (text) => (p) => { p.poly(box(0.42)); p.text(text); };
  const SIGNS = {
    soldier: ["Soldier", (p) => p.circle(0, 0, 0.3)],
    machinegun: ["Machine gun", (p) => { p.line([-0.6, 0], [0.4, 0]); p.line([0.4, -0.27], [0.4, 0.27]); }],
    sniper: ["Sniper (letter С)", inCircle("С")],
    observer: ["Observation post", (p) => p.poly([[0, -0.45], [0.5, 0.38], [-0.5, 0.38]])],
    medic: ["Medic", (p) => { p.circle(0, 0, 0.42); plus(p, 0, -0.1, 0.16); p.line([-0.38, 0.17], [0.38, 0.17]); }],
    launcher: ["Anti-tank rocket launcher", (p) => { p.line([-0.65, 0], [0.15, 0]); p.line([0, -0.27], [0, 0.27]); p.line([0.55, -0.3], [0.15, 0], [0.55, 0.3]); }],
    atgm: ["Anti-tank missile", (p) => { p.line([-0.65, 0], [-0.3, 0]); p.poly(box(0.3)); p.line([0.65, -0.3], [0.3, 0], [0.65, 0.3]); }],
    droneman: ["Drone operator (БЛА, drone)", inCircle("БЛА")],
    mortar: ["Mortar", (p) => { p.circle(0.12, 0, 0.3); p.line([0.12, -0.3], [-0.5, -0.4]); p.line([0.12, 0.3], [-0.5, 0.4]); }],
    engineer: ["Engineer (letter И)", inCircle("И")],
    crewman: ["Tank crew (letter Т)", inCircle("Т")],
    porter: ["Ammunition bearer (letter П)", inCircle("П")],
    manpads: ["Portable anti-air missile", (p) => { p.line([0, 0.5], [0, -0.5]); p.head(0, -0.55, 0, 1); p.line([-0.25, 0.5], [0.25, 0.5]); }],
    tank: ["Tank", (p) => p.poly(DIAMOND)],
    ifv: ["Infantry fighting vehicle (БМП)", (p) => { p.poly(CARRIER); p.line([0.5, -0.36], [0.5, 0.36]); }],
    apc: ["Armoured carrier (БТР)", (p) => p.poly(CARRIER)],
    commander: ["Commander's carrier", (p) => { p.poly(CARRIER); p.line([-0.85, 0], [-1.25, 0]); p.line([-1, -0.2], [-1, 0.2]); p.line([-1.13, -0.2], [-1.13, 0.2]); }],
    car: ["Car or truck", lorry],
    ammunition: ["Ammunition truck (letter б)", (p) => { lorry(p); p.text("б"); }],
    radar: ["Radar truck", (p) => { lorry(p); p.shape((g) => g.arc(-1.06, 0, 0.28, -1.3, 1.3), true); }],
    sam: ["Anti-air missile vehicle", (p) => { lorry(p); p.line([0.4, 0], [-0.4, 0]); p.head(-0.5, 0, 1, 0); p.line([0.4, -0.18], [0.4, 0.18]); }],
    rockets: ["Rocket artillery", (p) => { p.poly([[-0.2, -0.3], [0.4, -0.3], [0.4, 0.3], [-0.2, 0.3]]); p.line([-0.2, -0.3], [-0.52, -0.5]); p.line([-0.2, 0.3], [-0.52, 0.5]); p.line([0.4, 0], [0.75, 0]); }],
    flamethrower: ["Flamethrower tank", (p) => { p.poly(DIAMOND); p.circle(0, 0, 0.2); p.line([-0.38, 0], [-0.2, 0]); p.line([0.2, 0], [0.38, 0]); p.line([-0.07, -0.18], [-0.07, 0.18]); p.line([0.07, -0.18], [0.07, 0.18]); }],
    howitzer: ["Howitzer", (p) => { p.line([-0.75, 0], [0.55, 0]); p.line([-0.45, -0.2], [0, -0.2]); p.line([-0.45, 0.2], [0, 0.2]); p.line([0.3, -0.25], [0.3, 0.25]); p.circle(0.68, 0, 0.13); }],
    missile: ["Missile launcher (letter Р)", (p) => { lorry(p); p.text("Р"); }],
    gunship: ["Attack helicopter", (p) => { p.line([0, 0.6], [0, -0.55]); p.head(0, -0.65, 0, 1); rotor(p, 0); }],
    transport: ["Transport helicopter", (p) => { p.line([0, 0.35], [0, -0.35]); rotor(p, -0.35); p.poly([[-0.2, 0.35], [0.2, 0.35], [0.2, 0.62], [-0.2, 0.62]]); }],
    helicopter: ["Helicopter", (p) => { p.line([0, 0.6], [0, -0.35]); rotor(p, -0.35); }],
    bridge: ["Bridge-laying tank", (p) => { p.poly(DIAMOND); for (const y of [-0.24, 0.24]) p.line([-0.75, y], [0.75, y]); }],
    digger: ["Engineer vehicle, tracked", (p) => { p.poly(CARRIER); p.text("ИМ", 0.1); }],
    robot: ["Ground robot (letters РТК)", (p) => { p.poly(CARRIER); p.text("РТК", 0.12); }],
    base: ["Command post (КП)", (p) => { p.line([-0.65, 0.95], [-0.65, -0.45]); p.poly([[-0.65, -0.45], [0.7, -0.45], [0.7, 0.25], [-0.65, 0.25]]); p.text("КП", 0.02, -0.1); }],
    barracks: ["Barracks (МС, motor rifles)", inBox("МС")],
    repair: ["Repair point", (p) => { p.circle(0, 0, 0.48); p.solid((g) => { for (const a of [0, Math.PI]) { g.moveTo(0, 0); g.arc(0, 0, 0.48, a - 0.8, a + 0.8); g.closePath(); } }); }],
    research: ["Research (letters НИ)", inBox("НИ")],
    hospital: ["Medical point", (p) => { p.poly(box(0.42)); plus(p, 0, 0, 0.24); }],
    docks: ["Docks (letters ПР)", inBox("ПР")],
    silo: ["Missile silo (letter Р)", inBox("Р")],
    unknown: ["Unknown", inCircle("?")],
  };
  const OF = {
    RIFLEMAN: "soldier", SUPPORT: "soldier", GUNNER: "machinegun", MARKSMAN: "sniper", SNIPER: "sniper", SPOTTER: "observer", MEDIC: "medic", MEDEVAC: "medic",
    ROCKET: "launcher", "ATGM GUNNER": "atgm", "ATGM NO.2": "atgm", "DRONE OP": "droneman", "MORTAR NO.1": "mortar", "MORTAR NO.2": "mortar",
    ENGINEER: "engineer", "TANK CREW": "crewman", PORTER: "porter", MANPADS: "manpads",
    TANK: "tank", "2A7V": "tank", "T-90": "tank", "T-90M": "tank", "T-72": "tank", M1A2: "tank", LEOPARD: "tank",
    "BMP-3": "ifv", M2A3: "ifv", BRADLEY: "ifv", "BTR-80": "apc", STRYKER: "apc", MRAP: "apc", MAXXPRO: "apc", "KOZAK-5": "apc", M1130: "commander",
    "UTILITY VEHICLE": "car", TECHNICAL: "car", "4X4": "car", JEEP: "car", TRUCK: "car", "AMMO TRUCK": "ammunition", "RADAR TRUCK": "radar", "AIR DEFENCE": "sam",
    GRAD: "rockets", KATYUSHA: "rockets", "TOS-1A": "flamethrower", "M119 HOWITZER": "howitzer", SCUD: "missile",
    HIND: "gunship", "AH-64": "gunship", "KA-52": "gunship", APACHE: "gunship", "UH-60": "transport", "BLACK HAWK": "transport",
    "BRIDGE TANK": "bridge", DIGGER: "digger", "LAND DRONE": "robot",
    BASE: "base", BARRACKS: "barracks", FACTORY: "repair", RESEARCH: "research", HELIPAD: "helicopter", "MEDIC TENT": "hospital", DOCKS: "docks", "MISSILE SILO": "silo",
  };

  function draw(g, x, y, h, sign, { foe, color, planned, lost }) {
    const paper = "rgba(251,250,245,.92)", way = foe ? -1 : 1, thin = Math.max(1.4, h * 0.1);
    g.save();
    g.translate(x, y);
    if (lost) g.globalAlpha = 0.55;
    g.lineJoin = g.lineCap = "round";
    // First a pale edge under everything, so bare lines stand out on any ground.
    for (const halo of [true, false]) {
      const path = (make, open, solid) => {
        g.save(); g.scale(h * way, h); g.beginPath(); make(g); g.restore();
        if (halo) { g.strokeStyle = paper; g.lineWidth = thin + 2.6; g.stroke(); return; }
        if (!open) { g.fillStyle = solid ? color : paper; g.fill(); }
        g.strokeStyle = color; g.lineWidth = thin; g.setLineDash(planned ? [3, 2.5] : []); g.stroke();
      };
      const points = (list) => (c) => list.forEach(([a, b]) => c.lineTo(a, b));
      SIGNS[sign][1]({
        shape: path, solid: (make) => path(make, false, true),
        poly: (list) => path((c) => { points(list)(c); c.closePath(); }),
        line: (...list) => path(points(list), true),
        circle: (a, b, r) => path((c) => c.arc(a, b, r, 0, 7)),
        /** An arrow head with its tip at a, b, opening along dx, dy. */
        head: (a, b, dx, dy) => path((c) => { points([[a, b], [a + dx * 0.24 + dy * 0.14, b + dy * 0.24 + dx * 0.14], [a + dx * 0.24 - dy * 0.14, b + dy * 0.24 - dx * 0.14]])(c); c.closePath(); }, false, true),
        text(words, a = 0, b = 0) {
          if (halo) return;
          g.font = `700 ${h * [0.62, 0.62, 0.5, 0.36][words.length]}px Bahnschrift, 'Segoe UI', sans-serif`;
          g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1b1f17"; g.fillText(words, a * h * way, (b + 0.04) * h);
        },
      });
    }
    g.setLineDash([]);
    if (lost) { g.globalAlpha = 1; g.strokeStyle = "#1b1f17"; g.lineWidth = 2; const r = h * 0.6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-r, -r * s); g.lineTo(r, r * s); g.stroke(); } }
    g.restore();
  }
  return { of: (name) => OF[name] || "unknown", name: (sign) => SIGNS[sign][0], draw, known: OF };
})();
