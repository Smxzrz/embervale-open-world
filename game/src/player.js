// The cartographer: walking, sprinting with stamina, horse and boat mounts,
// sword swings, hunger, and the gentle art of not being eaten by wolves.
import { clamp, dist, canStand, biomeAt } from './world.js';
import { sfx } from './audio.js';

export function makePlayer() {
  return {
    x: 1500, y: 2320, face: -Math.PI / 2, walk: 0, moving: false,
    hp: 100, maxHp: 100, stam: 100, food: 100, coins: 30,
    speedMul: 1, dmg: 18, mounted: null, mountRef: null,
    swingT: 0, swingCd: 0, invuln: 0, hurtT: 0, deadT: 0,
  };
}
export function makeMounts() {
  return {
    horses: [
      { x: 1780, y: 2430, face: 0.6, walk: 0, name: 'Biscuit', coat: '#9a6a44', mane: '#5d3d24' },
      { x: 2450, y: 2450, face: 2.4, walk: 0, name: 'Wild Ember', coat: '#6e4a35', mane: '#2e1f16' },
    ],
    boats: [
      { x: 2865, y: 1260, face: 0, name: 'The Margin Note' },
      { x: 295, y: 2720, face: -0.6, name: 'Coast Runner' },
    ],
  };
}

export function updatePlayer(G, dt) {
  const p = G.player, k = G.keys;
  let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  let iy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
  if (G.dialogue || G.shopOpen) { ix = 0; iy = 0; }
  const len = Math.hypot(ix, iy);
  p.moving = len > 0;
  const sprinting = p.moving && (k.has('shift')) && p.stam > 1 && p.mounted !== 'boat';
  let speed = (p.mounted === 'horse' ? 392 : p.mounted === 'boat' ? 300 : 218) * p.speedMul;
  if (sprinting) { speed *= p.mounted === 'horse' ? 1.35 : 1.55; p.stam = Math.max(0, p.stam - 26 * dt); }
  else p.stam = Math.min(100, p.stam + (p.moving ? 9 : 20) * dt);
  if (biomeAt(p.x, p.y) === 'snow' && !p.mounted) speed *= 0.82;
  if (p.moving) {
    ix /= len; iy /= len;
    const targetFace = Math.atan2(iy, ix);
    let d = targetFace - p.face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    p.face += d * Math.min(1, dt * 14);
    const mode = p.mounted === 'boat' ? 'boat' : 'foot';
    const r = p.mounted ? 20 : 14;
    const nx = p.x + ix * speed * dt, ny = p.y + iy * speed * dt;
    if (canStand(nx, p.y, r, mode)) p.x = nx;
    if (canStand(p.x, ny, r, mode)) p.y = ny;
    p.walk += dt * (sprinting ? 13 : 9.5);
    // Footstep / wake particles.
    if (Math.random() < dt * (p.mounted === 'boat' ? 22 : 7)) {
      if (p.mounted === 'boat') G.particles.push({ x: p.x - Math.cos(p.face) * 34, y: p.y - Math.sin(p.face) * 34, vx: -Math.cos(p.face) * 26, vy: -Math.sin(p.face) * 26, life: 0.9, max: 0.9, size: 5, color: 'rgba(230,245,255,0.75)', kind: 'wake' });
      else if (p.mounted === 'horse') G.particles.push({ x: p.x, y: p.y + 14, vx: (Math.random() - 0.5) * 30, vy: -8, life: 0.55, max: 0.55, size: 4, color: 'rgba(210,190,150,0.5)', kind: 'dust' });
    }
  }
  if (p.mountRef) { p.mountRef.x = p.x; p.mountRef.y = p.y; p.mountRef.face = p.face; p.mountRef.walk = p.walk; }
  p.swingCd -= dt; p.swingT -= dt; p.invuln -= dt; p.hurtT -= dt;
  // Hunger: slow drain, faster when sprinting; starving hurts, fed heals.
  p.food = clamp(p.food - dt * (sprinting ? 0.55 : 0.3), 0, 100);
  if (p.food <= 0) { p.hp -= dt * 1.6; if (Math.random() < dt * 0.5) G.toast('You are starving — eat something! (F for apple, or buy stew)'); }
  else if (p.food > 55 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * 1.1);
  if (p.hp <= 0 && G.mode === 'play') G.die();
}

export function swingSword(G) {
  const p = G.player;
  if (p.swingCd > 0 || p.mounted === 'boat' || G.dialogue || G.shopOpen) return;
  p.swingCd = 0.42; p.swingT = 0.24;
  sfx.swing();
  for (const w of G.wolves) {
    if (w.dead) continue;
    const d = dist(p.x, p.y, w.x, w.y);
    if (d > 92) continue;
    let da = Math.atan2(w.y - p.y, w.x - p.x) - p.face;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > 1.25) continue;
    w.hp -= p.dmg; w.hurtT = 0.25;
    const kx = w.x + Math.cos(p.face) * 46, ky = w.y + Math.sin(p.face) * 46;
    if (canStand(kx, ky, 14, 'foot')) { w.x = kx; w.y = ky; }
    sfx.hit();
    G.burst(w.x, w.y - 10, '#e8e4da', 10);
    if (w.hp <= 0) {
      w.dead = true; w.respawnT = 75;
      G.stats.kills++;
      const q = G.quests.wolves;
      if (q.stage === 'hunt') {
        q.kills++;
        G.toast(`Wolf defeated (${q.kills}/4)`);
        if (q.kills >= 4) { q.stage = 'return'; G.toast('The wheat is safe — tell Farmer Tomas'); sfx.quest(); }
      }
      G.pickups.push({ x: w.x + 14, y: w.y, kind: 'coin', amount: 8 + ((Math.random() * 9) | 0), bob: Math.random() * 6 });
      G.pickups.push({ x: w.x - 16, y: w.y + 8, kind: 'meat', bob: Math.random() * 6 });
      G.burst(w.x, w.y, '#ffd166', 18);
    }
  }
}

export function tryMountToggle(G) {
  const p = G.player;
  if (p.mounted) {
    // Dismount: step to the side; from a boat, step onto shore if reachable.
    const side = p.face + Math.PI / 2;
    for (const a of [side, -side, p.face + Math.PI, p.face]) {
      for (const d of [46, 66, 92]) {
        const nx = p.x + Math.cos(a) * d, ny = p.y + Math.sin(a) * d;
        if (canStand(nx, ny, 14, 'foot')) {
          p.x = nx; p.y = ny; p.mounted = null; p.mountRef = null;
          G.toast('Dismounted'); return true;
        }
      }
    }
    G.toast(p.mounted === 'boat' ? 'No shore close enough — sail nearer land.' : 'No room to dismount here.');
    return true;
  }
  for (const h of G.horses) if (dist(p.x, p.y, h.x, h.y) < 74) {
    p.mounted = 'horse'; p.mountRef = h; p.x = h.x; p.y = h.y; p.face = h.face;
    sfx.neigh(); G.toast(`Mounted ${h.name}. Shift to gallop!`); return true;
  }
  for (const b of G.boats) if (dist(p.x, p.y, b.x, b.y) < 92) {
    p.mounted = 'boat'; p.mountRef = b; p.x = b.x; p.y = b.y; p.face = b.face;
    sfx.splash(); G.toast(`Aboard ${b.name}. Sail with WASD.`); return true;
  }
  return false;
}
export function nearestMountPrompt(G) {
  const p = G.player;
  if (p.mounted) return 'E — Dismount';
  for (const h of G.horses) if (dist(p.x, p.y, h.x, h.y) < 74) return `E — Mount ${h.name} the horse`;
  for (const b of G.boats) if (dist(p.x, p.y, b.x, b.y) < 92) return `E — Board ${b.name}`;
  return null;
}
