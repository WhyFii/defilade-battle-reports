"use strict";
/* Map symbols after NATO APP-6 / MIL-STD-2525: a rectangle is friendly, a diamond is
   hostile, a dashed frame is not there yet, and the sign inside says what it does.
   Where the standard has nothing for a thing in the game, the nearest sign is used. */

/** What each soldier, vehicle and building in the game is drawn as. */
const SIGN_OF = {
  RIFLEMAN: "infantry", SUPPORT: "infantry", GUNNER: "machinegun", MARKSMAN: "sniper", SNIPER: "sniper", SPOTTER: "recon",
  MEDIC: "medical", MEDEVAC: "medical", ROCKET: "antitank", "ATGM GUNNER": "antitank", "ATGM NO.2": "antitank",
  "DRONE OP": "drone", "MORTAR NO.1": "mortar", "MORTAR NO.2": "mortar", ENGINEER: "engineer", "TANK CREW": "armour",
  PORTER: "supply", MANPADS: "airdefence",
  TANK: "armour", "2A7V": "armour", "T-90": "armour", "T-90M": "armour", "T-72": "armour", M1A2: "armour",
  "BMP-3": "mechanised", M2A3: "mechanised", "BTR-80": "mechanised",
  "UTILITY VEHICLE": "motorised", TECHNICAL: "motorised", MRAP: "motorised", "4X4": "motorised", M1130: "command",
  TRUCK: "supply", "AMMO TRUCK": "ammunition", "RADAR TRUCK": "radar", "AIR DEFENCE": "airdefence",
  GRAD: "rockets", KATYUSHA: "rockets", "TOS-1A": "rockets", "M119 HOWITZER": "artillery", SCUD: "missile",
  HIND: "helicopter", "AH-64": "helicopter", "UH-60": "helicopter", "KA-52": "helicopter",
  "BRIDGE TANK": "bridging", DIGGER: "engineer", "LAND DRONE": "drone",
  // Names from older versions of the game
  LEOPARD: "armour", BRADLEY: "mechanised", STRYKER: "mechanised", JEEP: "motorised", MAXXPRO: "motorised", "KOZAK-5": "motorised",
  APACHE: "helicopter", "BLACK HAWK": "helicopter",
  BASE: "base", BARRACKS: "infantry", FACTORY: "maintenance", RESEARCH: "research", HELIPAD: "helicopter",
  "MEDIC TENT": "medical", DOCKS: "naval", "MISSILE SILO": "missile",
};
const SIGN_NAMES = {
  infantry: "Infantry", machinegun: "Machine gun", sniper: "Sniper", recon: "Reconnaissance", medical: "Medical",
  antitank: "Anti-tank", drone: "Unmanned", mortar: "Mortar", engineer: "Engineers", armour: "Armour", supply: "Supply",
  airdefence: "Air defence", mechanised: "Mechanised infantry", motorised: "Motorised infantry", command: "Command post",
  ammunition: "Ammunition supply", radar: "Radar", rockets: "Rocket artillery", artillery: "Artillery", missile: "Missile",
  helicopter: "Helicopter", bridging: "Bridging", base: "Headquarters", maintenance: "Maintenance", research: "Research",
  naval: "Naval", unknown: "Unknown",
};

/* Each sign is drawn in a box from (-a,-b) to (a,b). `top` is how far the frame itself
   reaches up and down in the middle, which for a diamond is past the box. */
const stroke = (g, ...points) => { g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); };
const disc = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); fill ? g.fill() : g.stroke(); };
const oval = (g, a, b) => { g.beginPath(); g.ellipse(0, 0, a * 0.62, b * 0.5, 0, 0, 7); g.stroke(); };
const word = (g, b, text) => {
  g.font = `600 ${b * 1.25}px Bahnschrift, 'Segoe UI', sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 0, b * 0.08);
};
const saltire = (g, a, b) => { stroke(g, [-a, -b], [a, b]); stroke(g, [-a, b], [a, -b]); };
const SIGNS = {
  infantry: saltire,
  mechanised(g, a, b) { saltire(g, a, b); oval(g, a, b); },
  motorised(g, a, b, top) { saltire(g, a, b); stroke(g, [0, -top], [0, top]); },
  armour: oval,
  recon(g, a, b) { stroke(g, [-a, b], [a, -b]); },
  antitank(g, a, b, top) { stroke(g, [-a, b], [0, -top], [a, b]); },
  airdefence(g, a, b) { g.beginPath(); g.ellipse(0, b, a, b * 1.1, 0, Math.PI, 0); g.stroke(); },
  medical(g, a, b, top) { stroke(g, [0, -top], [0, top]); stroke(g, [-(top > b ? top : a), 0], [top > b ? top : a, 0]); },
  supply(g, a, b) { stroke(g, [-a, b * 0.5], [a, b * 0.5]); },
  ammunition(g, a, b) {
    stroke(g, [-a, b * 0.6], [a, b * 0.6]);
    g.beginPath(); g.moveTo(-b * 0.3, b * 0.4); g.lineTo(-b * 0.3, -b * 0.3); g.arc(0, -b * 0.3, b * 0.3, Math.PI, 0); g.lineTo(b * 0.3, b * 0.4); g.closePath(); g.stroke();
  },
  artillery(g, a, b) { disc(g, 0, 0, b * 0.36, true); },
  rockets(g, a, b) {
    disc(g, 0, b * 0.5, b * 0.28, true);
    for (const y of [-0.05, -0.45]) stroke(g, [-b * 0.5, b * y], [0, b * (y - 0.4)], [b * 0.5, b * y]);
  },
  mortar(g, a, b) { disc(g, 0, b * 0.5, b * 0.28); stroke(g, [0, b * 0.22], [0, -b * 0.8]); stroke(g, [-b * 0.32, -b * 0.42], [0, -b * 0.8], [b * 0.32, -b * 0.42]); },
  machinegun(g, a, b) { stroke(g, [0, b * 0.75], [0, -b * 0.75]); stroke(g, [-b * 0.32, -b * 0.38], [0, -b * 0.75], [b * 0.32, -b * 0.38]); stroke(g, [-b * 0.45, b * 0.75], [b * 0.45, b * 0.75]); },
  missile(g, a, b) { stroke(g, [-b * 0.4, b * 0.75], [-b * 0.4, -b * 0.1]); stroke(g, [b * 0.4, b * 0.75], [b * 0.4, -b * 0.1]); g.beginPath(); g.arc(0, -b * 0.1, b * 0.4, Math.PI, 0); g.stroke(); stroke(g, [0, b * 0.75], [0, -b * 0.5]); },
  engineer(g, a, b) { const w = b * 0.85, h = b * 0.35; stroke(g, [-w, h], [-w, -h], [w, -h], [w, h]); stroke(g, [0, -h], [0, h]); },
  bridging(g, a, b) { for (const s of [-1, 1]) stroke(g, [-b * 0.9, s * b * 0.6], [-b * 0.5, s * b * 0.25], [b * 0.5, s * b * 0.25], [b * 0.9, s * b * 0.6]); },
  helicopter(g, a, b) { const w = b * 0.95, h = b * 0.5; g.beginPath(); g.moveTo(-w, -h); g.lineTo(w, h); g.lineTo(w, -h); g.lineTo(-w, h); g.closePath(); g.fill(); },
  drone(g, a, b) { const w = b * 0.95; g.beginPath(); [[-w, -0.35], [0, 0.1], [w, -0.35], [w, -0.05], [0, 0.55], [-w, -0.05]].forEach(([x, y]) => g.lineTo(x, y * b)); g.closePath(); g.fill(); },
  radar(g, a, b) { g.beginPath(); g.arc(b * 0.1, -b * 0.1, b * 0.65, Math.PI * 0.3, Math.PI * 1.2); g.stroke(); stroke(g, [-b * 0.3, b * 0.3], [b * 0.3, -b * 0.3], [b * 0.2, b * 0.1], [b * 0.75, -b * 0.55]); },
  maintenance(g, a, b) { const w = b * 0.6; stroke(g, [-w, 0], [w, 0]); for (const s of [-1, 1]) { g.beginPath(); g.arc(s * (w + b * 0.3), 0, b * 0.32, s < 0 ? -1.4 : Math.PI - 1.4, s < 0 ? 1.4 : Math.PI + 1.4); g.stroke(); } },
  naval(g, a, b) { disc(g, 0, -b * 0.6, b * 0.17); stroke(g, [0, -b * 0.42], [0, b * 0.7]); stroke(g, [-b * 0.35, -b * 0.2], [b * 0.35, -b * 0.2]); g.beginPath(); g.arc(0, b * 0.05, b * 0.65, 0.3, Math.PI - 0.3); g.stroke(); },
  sniper(g, a, b) { word(g, b, "S"); },
  command(g, a, b) { word(g, b, "C2"); },
  research(g, a, b) { word(g, b, "RD"); },
  base(g, a, b) { word(g, b, "HQ"); },
  unknown(g, a, b) { word(g, b, "?"); },
};

function outline(g, foe, h) {
  g.beginPath();
  if (foe) { const d = h * 0.74; g.moveTo(0, -d); g.lineTo(d, 0); g.lineTo(0, d); g.lineTo(-d, 0); g.closePath(); }
  else g.rect(-h * 0.75, -h * 0.5, h * 1.5, h);
}

/** Mixes a side's colour with white, so the dark sign reads on it. */
const tint = (hex) => `rgb(${[1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * 0.42)).join()})`;

/**
 * Draws one symbol centred on x, y; `h` is the height of a friendly frame.
 * options: foe, color, planned (dashed), lost (crossed out), building (bar on top), staff (headquarters)
 */
function drawSymbol(g, x, y, h, sign, { foe, color, planned, lost, building, staff }) {
  const ink = "#1b1f17", box = foe ? [h * 0.37, h * 0.37, h * 0.74] : [h * 0.75, h * 0.5, h * 0.5];
  g.save();
  g.translate(x, y);
  if (lost) g.globalAlpha = 0.55;
  g.lineJoin = "round"; g.lineCap = "butt";
  if (staff) { g.strokeStyle = ink; g.lineWidth = 1.5; const sx = foe ? -h * 0.74 : -h * 0.75; stroke(g, [sx, 0], [sx, h * 1.1]); }
  outline(g, foe, h);
  g.fillStyle = tint(color); g.fill();
  g.strokeStyle = g.fillStyle = ink; g.lineWidth = Math.max(1, h * 0.08);
  SIGNS[sign](g, ...box);
  outline(g, foe, h);
  if (planned) g.setLineDash([3, 2]);
  g.strokeStyle = color; g.lineWidth = Math.max(1.5, h * 0.13); g.stroke();
  g.setLineDash([]);
  if (building) { g.fillStyle = ink; g.fillRect(-h * 0.3, -box[2] - h * 0.24, h * 0.6, h * 0.17); }
  if (lost) { g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 2; const r = h * 0.62; stroke(g, [-r, -r], [r, r]); stroke(g, [-r, r], [r, -r]); }
  g.restore();
}
