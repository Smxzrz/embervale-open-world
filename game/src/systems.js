// Embervale living-world systems: Miso the companion dog, eight treasure
// chests hidden off the roads, and shoreline fishing with a timing bite.
// Each is a real loop, not decoration: the dog harries wolves, chests pay
// out coins and apples once, and a caught fish restores food and health.
import { dist, isWater, clamp } from './world.js';
import { sfx } from './audio.js';

export function makeDog() {
  return { name: 'Miso', x: 1430, y: 2380, face: -0.6, walk: 0, barkT: 2.5, biteT: 0, bubble: '', bubbleT: 0 };
}

// Follow at heel, trot faster when left behind, teleport if truly lost
// (mounted gallop / boat), bark at nearby wolves and nip them on cooldown.
export function updateDog(G, dt) {
  const d = G.dog, p = G.player;
  if (d.bubbleT > 0) d.bubbleT -= dt;
  const gap = dist(d.x, d.y, p.x, p.y);
  if (gap > 900) { d.x = p.x - 60; d.y = p.y + 40; }
  const tx = p.x - Math.cos(p.face) * 74, ty = p.y - Math.sin(p.face) * 54 + 26;
  const dd = dist(d.x, d.y, tx, ty);
  if (dd > 26) {
    const sp = clamp(dd * 2.6, 150, p.mounted ? 560 : 330);
    d.face = Math.atan2(ty - d.y, tx - d.x);
    d.x += Math.cos(d.face) * sp * dt;
    d.y += Math.sin(d.face) * sp * dt;
    d.walk += dt * sp * 0.055;
  }
  d.biteT -= dt; d.barkT -= dt;
  let near = null, nd = 300;
  for (const w of G.wolves) {
    if (w.dead) continue;
    const wd = dist(d.x, d.y, w.x, w.y);
    if (wd < nd) { nd = wd; near = w; }
  }
  if (near && d.barkT <= 0) {
    d.barkT = 3.2; d.bubble = 'Woof!'; d.bubbleT = 1.1;
    if (nd < 120 && d.biteT <= 0) {
      d.biteT = 2.4; near.hp -= 7; near.hurtT = 0.3;
      const a = Math.atan2(near.y - d.y, near.x - d.x);
      near.x += Math.cos(a) * 30; near.y += Math.sin(a) * 30;
      G.burst(near.x, near.y - 14, '#ffd98a', 8);
      if (near.hp <= 0 && !near.dead) {
        near.dead = true; G.stats.kills++;
        G.pickups.push({ x: near.x, y: near.y, kind: 'coin', amount: 14, bob: 1 });
        G.toast('Miso brings down a wolf! (+loot)');
      }
    }
  }
}

// Eight chests: one per region, off-road so exploring pays.
export const CHEST_SPOTS = [
  [880, 2380, 40], [2050, 1420, 55], [2620, 1080, 70], [3050, 560, 85],
  [3980, 820, 100], [4080, 2280, 90], [760, 1560, 50], [3320, 2860, 65],
];
export function makeChests() {
  return CHEST_SPOTS.map(([x, y, coins]) => ({ x, y, coins, opened: false }));
}
export function nearestChest(G, maxD = 92) {
  let best = null, bd = maxD;
  for (const c of G.chests) {
    if (c.opened) continue;
    const d = dist(G.player.x, G.player.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
export function openChest(G, c) {
  c.opened = true;
  G.player.coins += c.coins;
  G.apples += 1;
  G.stats.chests = (G.stats.chests || 0) + 1;
  sfx.coin(); setTimeout(() => sfx.chart(), 160);
  G.burst(c.x, c.y - 26, '#ffd166', 34);
  G.toast(`Treasure chest! +${c.coins} coins and an apple (${G.stats.chests}/8 chests)`);
}

// Fishing: stand at a shore (water within reach, feet on land), press R to
// cast, press R again when the bobber dips. Early/late reels lose the fish.
export function nearShore(G) {
  const p = G.player;
  if (p.mounted || isWater(p.x, p.y)) return false;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (isWater(p.x + Math.cos(a) * 132, p.y + Math.sin(a) * 132)) return true;
  }
  return false;
}
export function castOrReel(G) {
  const p = G.player;
  if (G.fishing) {
    const f = G.fishing;
    if (f.biteT > 0) {
      const kinds = ['Mirror Carp', 'Ember Trout', 'Golden Koi', 'Lake Perch'];
      const kind = kinds[(Math.random() * kinds.length) | 0];
      const rare = kind === 'Golden Koi';
      p.food = clamp(p.food + (rare ? 60 : 38), 0, 100);
      p.hp = clamp(p.hp + (rare ? 25 : 12), 0, p.maxHp);
      if (rare) p.coins += 30;
      G.stats.fish = (G.stats.fish || 0) + 1;
      sfx.eat(); G.burst(f.x, f.y - 10, '#bfe8ff', 22);
      G.toast(rare ? `Golden Koi! +30 coins, a feast (+food, +health)` : `Caught a ${kind} — supper sorted (+food, +health)`);
    } else {
      G.toast('Too soon — the fish slips away.');
      G.burst(f.x, f.y - 6, '#bfe8ff', 8);
    }
    G.fishing = null;
    return true;
  }
  if (!nearShore(G)) return false;
  // Cast toward the nearest water.
  let bx = p.x, by = p.y, bd = 1e9;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const wx = p.x + Math.cos(a) * 150, wy = p.y + Math.sin(a) * 150;
    if (isWater(wx, wy) && dist(p.x, p.y, wx, wy) < bd) { bd = dist(p.x, p.y, wx, wy); bx = wx; by = wy; }
  }
  p.face = Math.atan2(by - p.y, bx - p.x);
  G.fishing = { x: bx, y: by, waitT: 1.6 + Math.random() * 2.6, biteT: 0 };
  G.toast('Line cast… press R again when the bobber dips!');
  return true;
}
export function updateFishing(G, dt) {
  const f = G.fishing;
  if (!f) return;
  if (dist(G.player.x, G.player.y, f.x, f.y) > 190) { G.fishing = null; return; }
  if (f.biteT > 0) {
    f.biteT -= dt;
    if (f.biteT <= 0) { G.fishing = null; G.toast('It got away… cast again with R.'); }
  } else {
    f.waitT -= dt;
    if (f.waitT <= 0) { f.biteT = 0.85; sfx.coin(); G.burst(f.x, f.y - 8, '#ffffff', 10); }
  }
}
