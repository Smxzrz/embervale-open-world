// Embervale world data: one hand-shaped continent, generated deterministically.
// 4800x3200 world units. West ocean + lighthouse, golden grasslands, pine
// forest, a walled market town, mirror lake + river, desert oasis, snow
// peaks, ancient ruins and a smoking volcano. No assets: every tree, house
// and mountain is placed by a seeded generator and drawn as vector art.

export const W = 4800, H = 3200;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
export function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
}
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const TOWN = { x: 1500, y: 2100, x0: 1060, x1: 1940, y0: 1690, y1: 2510 };
export const LAKE = { x: 3350, y: 1180, rx: 570, ry: 350 };
export const VOLCANO = { x: 4250, y: 520, r: 330 };
export const coastX = y => 430 + 130 * Math.sin(y * 0.0016) + 70 * Math.sin(y * 0.0042 + 1.7);
const RIVER = [[3350, 1420], [3080, 1780], [2720, 2120], [2180, 2440], [1500, 2720], [820, 2920], [380, 3020]];
const RIVER2 = [[3220, 860], [3150, 620], [2980, 420]];

function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function distToPath(x, y, path) {
  let m = 1e9;
  for (let i = 0; i < path.length - 1; i++) m = Math.min(m, distToSeg(x, y, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]));
  return m;
}

export const ROADS = [
  [[1500, 2510], [1500, 2780], [1050, 2850], [620, 2720], [560, 2620]],            // town -> lighthouse
  [[1940, 2100], [2350, 2050], [2620, 1750], [2760, 1420], [2795, 1290]],          // town -> lake dock
  [[1500, 1690], [1650, 1350], [2050, 1080], [2380, 920]],                          // town -> ruins
  [[2380, 920], [2700, 700], [2980, 480], [3150, 380]],                             // ruins -> frostpeak
  [[2795, 1290], [2830, 980], [3030, 810], [3320, 825], [3750, 640], [4020, 600]],  // around the lake -> volcano
  [[1940, 2350], [2500, 2520], [3200, 2620], [3850, 2580], [4180, 2500]],           // town -> oasis
  [[1500, 2100], [1950, 1950], [2350, 1780]],                                       // town -> beacon hill
  [[1060, 2100], [820, 2050], [640, 2150]],                                          // town west gate -> coast
];

export const LANDMARKS = [
  { id: 'bell', name: 'Emberfall Bell Tower', x: 1500, y: 1960, icon: 'bell', desc: 'The town bell that has rung for two hundred harvests.' },
  { id: 'light', name: 'Lighthouse of First Light', x: 545, y: 2580, icon: 'lighthouse', desc: 'Its beam was the first mark on any Embervale chart.' },
  { id: 'ruins', name: 'Sunken Ruins of Aurel', x: 2420, y: 900, icon: 'ruins', desc: 'Broken arches of the cartographer-kings.' },
  { id: 'frost', name: 'Frostpeak Shrine', x: 3180, y: 350, icon: 'shrine', desc: 'A shrine above the clouds, bells frozen mid-ring.' },
  { id: 'ember', name: 'Ember Peak', x: 4250, y: 520, icon: 'volcano', desc: 'The mountain that named the vale. It still breathes.' },
  { id: 'oasis', name: 'Oasis of the Last Palm', x: 4220, y: 2480, icon: 'oasis', desc: 'Sweet water at the edge of the singing sands.' },
];
export const FINAL_BEACON = { x: 2380, y: 1740, name: 'Beacon of the Finished Map' };
export const BRAZIERS = [
  { x: 820, y: 2050, name: 'West Road Brazier' },
  { x: 2350, y: 2050, name: 'River Road Brazier' },
  { x: 1650, y: 1350, name: 'Forest Road Brazier' },
];
export const DOCKS = [{ x: 2808, y: 1260 }, { x: 370, y: 2680 }];
export const STABLE = { x: 1780, y: 2380 };

export function isWater(x, y) {
  if (x < coastX(y)) return true;
  const ex = (x - LAKE.x) / LAKE.rx, ey = (y - LAKE.y) / LAKE.ry;
  if (ex * ex + ey * ey < 1) return true;
  if (distToPath(x, y, RIVER) < 52) return true;
  if (distToPath(x, y, RIVER2) < 34) return true;
  if (dist(x, y, 4220, 2480) < 95) return true; // oasis pool
  return false;
}
export function biomeAt(x, y) {
  if (x < coastX(y) - 26) return 'ocean';
  const ex = (x - LAKE.x) / LAKE.rx, ey = (y - LAKE.y) / LAKE.ry;
  if (ex * ex + ey * ey < 1) return 'lake';
  if (distToPath(x, y, RIVER) < 52 || distToPath(x, y, RIVER2) < 34) return 'river';
  if (dist(x, y, 4220, 2480) < 95) return 'oasis';
  if (x > TOWN.x0 - 30 && x < TOWN.x1 + 30 && y > TOWN.y0 - 30 && y < TOWN.y1 + 30) return 'town';
  if (dist(x, y, VOLCANO.x, VOLCANO.y) < VOLCANO.r) return 'volcano';
  if (x < coastX(y) + 55 || (ex * ex + ey * ey < 1.05 && y > 700)) return 'beach';
  if (y < 560 + 160 * Math.sin(x * 0.0011) && x > 1500) return 'snow';
  if (x > 3550 && y > 1950) return 'desert';
  if (x > 3900 && y > 1500) return 'desert';
  if (x > 650 && x < 2250 && y > 320 && y < 1450) return 'forest';
  if (x > 2250 && x < 2900 && y > 550 && y < 1300) return 'forest';
  return 'grass';
}

// ---- generated scenery (seeded, identical every load) ----
const rng = mulberry(20261224);
export const trees = [], rocks = [], cacti = [], flowers = [], houses = [], stalls = [], peaks = [], solids = [];
function nearRoad(x, y, d) { return ROADS.some(r => distToPath(x, y, r) < d); }
function inTown(x, y, pad = 0) { return x > TOWN.x0 - pad && x < TOWN.x1 + pad && y > TOWN.y0 - pad && y < TOWN.y1 + pad; }

for (let i = 0; i < 5200 && trees.length < 1500; i++) {
  const x = 120 + rng() * (W - 240), y = 90 + rng() * (H - 180);
  const b = biomeAt(x, y);
  const density = b === 'forest' ? 0.92 : b === 'grass' ? 0.16 : b === 'snow' ? 0.3 : b === 'beach' ? 0.05 : 0;
  if (rng() > density || inTown(x, y, 40) || nearRoad(x, y, 46)) continue;
  if (LANDMARKS.some(l => dist(x, y, l.x, l.y) < 130) || dist(x, y, FINAL_BEACON.x, FINAL_BEACON.y) < 110) continue;
  const kind = b === 'beach' ? 'palm' : (b === 'forest' || b === 'snow' || rng() < 0.45) ? 'pine' : 'oak';
  trees.push({ x, y, kind, s: 0.8 + rng() * 0.55, hue: rng() });
}
for (let i = 0; i < 2600 && rocks.length < 420; i++) {
  const x = 100 + rng() * (W - 200), y = 80 + rng() * (H - 160), b = biomeAt(x, y);
  if (['ocean', 'lake', 'river', 'town', 'oasis'].includes(b) || inTown(x, y, 30) || nearRoad(x, y, 40)) continue;
  if (rng() > (b === 'snow' || b === 'volcano' || b === 'desert' ? 0.75 : 0.3)) continue;
  rocks.push({ x, y, s: 0.6 + rng() * 1.3, seed: rng() * 9 });
}
for (let i = 0; i < 900 && cacti.length < 130; i++) {
  const x = 3550 + rng() * 1150, y = 1550 + rng() * 1550;
  if (biomeAt(x, y) !== 'desert' || nearRoad(x, y, 50) || dist(x, y, 4220, 2480) < 220) continue;
  cacti.push({ x, y, s: 0.8 + rng() * 0.7 });
}
for (let i = 0; i < 1600; i++) {
  const x = 500 + rng() * 3600, y = 300 + rng() * 2700, b = biomeAt(x, y);
  if (b !== 'grass' && b !== 'forest') continue;
  flowers.push({ x, y, c: ['#ffd166', '#ef476f', '#f8f4ec', '#c77dff'][i % 4] });
}
// Snow peaks + volcano flanks (solid cones with a walkable shoulder).
const peakSpots = [[2050, 300], [2450, 220], [2850, 300], [3450, 240], [3750, 330], [1750, 420], [3950, 180], [3050, 150]];
for (const [x, y] of peakSpots) peaks.push({ x, y, r: 150 + rng() * 90, snow: true });
peaks.push({ x: VOLCANO.x, y: VOLCANO.y, r: 300, volcano: true });

// Town houses: two rings of cottages around the plaza, roofs in warm tile tones.
const roofCols = ['#b5523c', '#c96f4a', '#9c4a3f', '#d08a4e', '#7d5a80', '#4f7d7a'];
const wallCols = ['#f3e2c2', '#eed9b8', '#f7ecd4', '#e8cf9f', '#f0dfc8'];
let hi = 0;
for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 7; gx++) {
  const x = 1140 + gx * 122 + (rng() - 0.5) * 26, y = 1780 + gy * 122 + (rng() - 0.5) * 22;
  if (dist(x, y, TOWN.x, 2050) < 265) continue;                 // plaza
  if (Math.abs(x - 1500) < 78 || Math.abs(y - 2100) < 70) continue; // main streets
  if (dist(x, y, STABLE.x, STABLE.y) < 150) continue;
  const w = 84 + rng() * 26, h = 66 + rng() * 20;
  houses.push({ x, y, w, h, roof: roofCols[hi % roofCols.length], wall: wallCols[hi % wallCols.length], seed: rng() * 9, chimney: rng() < 0.7 });
  hi++;
}
// Market stalls around the plaza fountain.
const awnings = ['#c94f4f', '#3e7cb1', '#e9a13b', '#5b8e5a', '#8e5ea2', '#d96c47'];
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + 0.4;
  stalls.push({ x: TOWN.x + Math.cos(a) * 185, y: 2050 + Math.sin(a) * 150, awning: awnings[i % awnings.length], seed: rng() * 9, shop: i === 1 });
}
export const SHOP_STALL = stalls.find(s => s.shop);

// Collision solids: {x,y,r} circles and {x,y,w,h} rects (x,y = center).
for (const t of trees) solids.push({ x: t.x, y: t.y + 4, r: 11 });
for (const r of rocks) if (r.s > 0.95) solids.push({ x: r.x, y: r.y, r: 16 * r.s });
for (const c of cacti) solids.push({ x: c.x, y: c.y, r: 10 });
for (const hs of houses) solids.push({ x: hs.x, y: hs.y, w: hs.w, h: hs.h });
for (const s of stalls) solids.push({ x: s.x, y: s.y, w: 62, h: 40 });
for (const p of peaks) solids.push({ x: p.x, y: p.y - 10, r: p.r * (p.volcano ? 0.62 : 0.55) });
// Town walls with three gates (south, east, west).
const wallSegs = [
  [TOWN.x0, TOWN.y0, TOWN.x1, TOWN.y0], [TOWN.x0, TOWN.y1, 1420, TOWN.y1], [1580, TOWN.y1, TOWN.x1, TOWN.y1],
  [TOWN.x0, TOWN.y0, TOWN.x0, 2020], [TOWN.x0, 2180, TOWN.x0, TOWN.y1],
  [TOWN.x1, TOWN.y0, TOWN.x1, 2020], [TOWN.x1, 2180, TOWN.x1, TOWN.y1],
];
for (const [ax, ay, bx, by] of wallSegs) {
  const len = Math.hypot(bx - ax, by - ay), n = Math.ceil(len / 44);
  for (let i = 0; i <= n; i++) solids.push({ x: lerp(ax, bx, i / n), y: lerp(ay, by, i / n), r: 26 });
}
solids.push({ x: 1500, y: 1960, w: 76, h: 76 });   // bell tower
solids.push({ x: 545, y: 2580, r: 34 });           // lighthouse
solids.push({ x: TOWN.x, y: 2050, r: 44 });        // fountain
solids.push({ x: FINAL_BEACON.x, y: FINAL_BEACON.y, r: 30 });
for (const b of BRAZIERS) solids.push({ x: b.x, y: b.y, r: 20 });

export function collides(x, y, r) {
  for (const s of solids) {
    if (s.r !== undefined) {
      const dx = x - s.x, dy = y - s.y, rr = r + s.r;
      if (dx * dx + dy * dy < rr * rr) return true;
    } else if (Math.abs(x - s.x) < r + s.w / 2 && Math.abs(y - s.y) < r + s.h / 2) return true;
  }
  return false;
}
// Can this body stand here? Feet/horse need land, boats need water.
export function canStand(x, y, r, mode) {
  if (x < 40 || y < 40 || x > W - 40 || y > H - 40) return false;
  const water = isWater(x, y);
  if (mode === 'boat') return water && !collides(x, y, r * 0.6);
  if (water) return false;
  return !collides(x, y, r);
}
export const HERB_SPOTS = [];
for (let i = 0; i < 400 && HERB_SPOTS.length < 16; i++) {
  const x = 800 + rng() * 1900, y = 450 + rng() * 1100;
  if (biomeAt(x, y) !== 'forest' || nearRoad(x, y, 30)) continue;
  HERB_SPOTS.push({ x, y });
}
