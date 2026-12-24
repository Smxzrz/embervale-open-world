// Embervale — The Cartographer's Road. Main loop and state machine:
// title -> open-world play (walk / ride / sail, quest, chart, fight) ->
// final beacon -> win. Esc pauses, H opens the handbook, M the parchment map.
import { W, H, clamp, dist, LANDMARKS, FINAL_BEACON, BRAZIERS, HERB_SPOTS, SHOP_STALL } from './world.js';
import { drawWorld, VW, VH } from './render.js';
import { drawHUD, drawTitleOverlay, drawPauseHelp, drawWin, drawDeath } from './hud.js';
import { makePlayer, makeMounts, updatePlayer, swingSword, tryMountToggle, nearestMountPrompt } from './player.js';
import { makeNpcs, makeWolves, updateNpcs, updateWolves } from './npc.js';
import { freshQuests, talk, updateQuests, lightBrazier, SHOP } from './quests.js';
import { initAudio, updateMusic, sfx } from './audio.js';
import { setupShot } from './shots.js';
import { makeDog, updateDog, makeChests, nearestChest, openChest, nearShore, castOrReel, updateFishing } from './systems.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const G = { keys: new Set(), mode: 'title', t: 0, shot: null };

function reset() {
  const mounts = makeMounts();
  Object.assign(G, {
    mode: 'title', t: 0, tod: 0.34, weather: 'clear', weatherT: 55,
    player: makePlayer(), cam: { x: 1500, y: 2200 },
    npcs: makeNpcs(), wolves: makeWolves(),
    horses: mounts.horses, boats: mounts.boats,
    quests: freshQuests(), charted: new Set(), landmarks: LANDMARKS,
    braziers: BRAZIERS.map(b => ({ ...b, lit: false })),
    herbs: HERB_SPOTS.map(h => ({ ...h, taken: false })),
    pickups: [
      { x: 1620, y: 2380, kind: 'apple', bob: 1 }, { x: 1380, y: 2400, kind: 'apple', bob: 3 },
      { x: 2050, y: 2560, kind: 'coin', amount: 10, bob: 2 },
    ],
    explored: new Uint8Array(96 * 64), particles: [], toasts: [],
    bannerTitle: '', bannerSub: '', bannerT: 0,
    dialogue: null, shopOpen: false, shopRects: [], bought: new Set(), bigMap: false,
    prompt: null, apples: 3, escortHp: 100, escortAmbush: false, finalLit: false,
    stats: { kills: 0, questsDone: 0, time: 0, chests: 0, fish: 0 }, revealT: 0, ambientT: 0,
    dog: makeDog(), chests: makeChests(), fishing: null,
  });
  G.toast = text => {
    if (G.toasts.some(t => t.text === text)) return;
    G.toasts.push({ text, life: 3.6 });
    if (G.toasts.length > 3) G.toasts.shift();
    statusEl.textContent = text;
  };
  G.banner = (title, sub) => { G.bannerTitle = title; G.bannerSub = sub; G.bannerT = 3.4; statusEl.textContent = `${title}. ${sub}`; };
  G.burst = (x, y, color, n) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 110;
      G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.7 + Math.random() * 0.5, max: 1.1, size: 2.5 + Math.random() * 2.5, color, kind: 'spark' });
    }
  };
  G.die = () => { if (G.player.deadT <= 0) { G.player.deadT = 0.01; sfx.hurt(); } };
  revealAround(G.player.x, G.player.y, 330);
}
function revealAround(cx, cy, r) {
  const gx0 = clamp(((cx - r) / 50) | 0, 0, 95), gx1 = clamp(((cx + r) / 50) | 0, 0, 95);
  const gy0 = clamp(((cy - r) / 50) | 0, 0, 63), gy1 = clamp(((cy + r) / 50) | 0, 0, 63);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    if (Math.hypot(gx * 50 + 25 - cx, gy * 50 + 25 - cy) < r) G.explored[gy * 96 + gx] = 1;
  }
}
function hurtPlayer(dmg, fromX, fromY) {
  const p = G.player;
  if (p.invuln > 0 || p.deadT > 0) return;
  p.hp -= dmg; p.invuln = 0.7; p.hurtT = 0.3;
  sfx.hurt();
  G.burst(p.x, p.y - 24, '#e4572e', 10);
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  p.x += Math.cos(a) * 22; p.y += Math.sin(a) * 22;
  if (p.hp <= 0) G.die();
}
function nearestNpc(maxD = 84) {
  let best = null, bd = maxD;
  for (const n of G.npcs) { const d = dist(G.player.x, G.player.y, n.x, n.y); if (d < bd) { bd = d; best = n; } }
  return best;
}
function computePrompt() {
  const p = G.player;
  if (G.dialogue || G.shopOpen || G.bigMap) return null;
  const npc = nearestNpc();
  if (npc && !p.mounted) return `E — Talk to ${npc.name}`;
  if (!p.mounted && nearestChest(G)) return 'E — Open the treasure chest';
  if (G.fishing) return G.fishing.biteT > 0 ? 'R — Reel it in! NOW!' : 'R — Reel in (wait for the dip…)';
  if (!p.mounted && nearShore(G)) return 'R — Cast a fishing line';
  for (const b of G.braziers) if (!b.lit && dist(p.x, p.y, b.x, b.y) < 86) return `E — Light the ${b.name}`;
  if (dist(p.x, p.y, FINAL_BEACON.x, FINAL_BEACON.y) < 120)
    return G.charted.size >= 6 ? 'E — Light the Beacon of the Finished Map!' : `The final beacon sleeps (${G.charted.size}/6 landmarks charted)`;
  if (!p.mounted && dist(p.x, p.y, SHOP_STALL.x, SHOP_STALL.y) < 120) return 'B — Browse Odette\'s market stall';
  return nearestMountPrompt(G);
}
function interact() {
  const p = G.player;
  if (G.dialogue) {
    G.dialogue.idx++;
    if (G.dialogue.idx >= G.dialogue.lines.length) G.dialogue = null;
    return;
  }
  if (G.shopOpen || G.bigMap) return;
  const npc = nearestNpc();
  if (npc && !p.mounted) {
    p.face = Math.atan2(npc.y - p.y, npc.x - p.x);
    G.dialogue = { npc, lines: talk(G, npc), idx: 0 };
    return;
  }
  const chest = !p.mounted && nearestChest(G);
  if (chest) { openChest(G, chest); return; }
  for (const b of G.braziers) if (!b.lit && dist(p.x, p.y, b.x, b.y) < 86) { lightBrazier(G, b); return; }
  if (dist(p.x, p.y, FINAL_BEACON.x, FINAL_BEACON.y) < 120) {
    if (G.charted.size >= 6 && !G.finalLit) {
      G.finalLit = true;
      sfx.fire(); setTimeout(() => sfx.bell(), 350); setTimeout(() => sfx.win(), 800);
      G.burst(FINAL_BEACON.x, FINAL_BEACON.y - 80, '#ffd166', 90);
      G.burst(FINAL_BEACON.x, FINAL_BEACON.y - 120, '#ff9a5c', 60);
      G.mode = 'win';
      statusEl.textContent = 'You lit the Beacon of the Finished Map. Embervale is charted!';
    } else if (!G.finalLit) G.toast(`Chart all six landmarks first (${G.charted.size}/6).`);
    return;
  }
  if (!p.mounted && dist(p.x, p.y, SHOP_STALL.x, SHOP_STALL.y) < 120) { G.shopOpen = true; return; }
  tryMountToggle(G);
}
function buy(idx) {
  const item = SHOP[idx], p = G.player;
  if (!item || (item.once && G.bought.has(item.id))) return;
  if (p.coins < item.price) { G.toast('Not enough coins for that.'); sfx.hurt(); return; }
  p.coins -= item.price;
  if (item.once) G.bought.add(item.id);
  item.apply(p);
  sfx.buy();
  G.toast(`Bought ${item.name} (-${item.price} coins)`);
}
function startPlay() {
  initAudio();
  if (G.mode === 'title') {
    G.mode = 'play';
    sfx.bell();
    G.toast('Welcome to Emberfall. Talk to Elder Mara (follow the !)');
    statusEl.textContent = 'Embervale. Chart six landmarks and light the final beacon.';
  }
}

function update(dt) {
  if (G.shot) return; // staged screenshot frame: render exactly as posed
  G.t += dt;
  if (G.mode === 'title' || G.mode === 'win') { updateMusic(dt, false); return; }
  if (G.mode !== 'play') return;
  const p = G.player;
  if (p.deadT > 0) {
    p.deadT += dt;
    if (p.deadT > 2.4) {
      const lost = Math.min(p.coins, 20 + ((p.coins * 0.15) | 0));
      p.coins -= lost; p.hp = Math.ceil(p.maxHp * 0.6); p.food = Math.max(p.food, 55);
      p.x = 1500; p.y = 2320; p.mounted = null; p.mountRef = null; p.deadT = 0; p.invuln = 2;
      G.toast(`You wake in Emberfall (-${lost} coins). The road waits.`);
    }
    return;
  }
  G.stats.time += dt;
  G.tod = (G.tod + dt / 300) % 1; // a full day every five minutes
  G.weatherT -= dt;
  if (G.weatherT <= 0) {
    G.weather = G.weather === 'rain' ? 'clear' : (Math.random() < 0.42 ? 'rain' : 'clear');
    G.weatherT = G.weather === 'rain' ? 26 + Math.random() * 18 : 45 + Math.random() * 45;
    if (G.weather === 'rain') { G.toast('Rain rolls over the vale…'); if (Math.random() < 0.6) setTimeout(() => sfx.thunder(), 900); }
    else G.toast('The sky clears.');
  }
  updatePlayer(G, dt);
  updateNpcs(G, dt);
  updateWolves(G, dt, hurtPlayer);
  updateQuests(G, dt);
  updateDog(G, dt);
  updateFishing(G, dt);
  // Chart landmarks by standing in their presence.
  for (const l of LANDMARKS) {
    if (!G.charted.has(l.id) && dist(p.x, p.y, l.x, l.y) < (l.id === 'ember' ? 268 : 165)) {
      G.charted.add(l.id);
      p.coins += 25;
      sfx.chart(); if (l.id === 'bell') setTimeout(() => sfx.bell(), 300);
      G.banner(l.name, `${l.desc}  (${G.charted.size}/6 charted, +25 coins)`);
      G.burst(p.x, p.y - 40, '#ffd166', 42);
      if (G.charted.size >= 6) setTimeout(() => G.toast('All six charted! Light the Beacon of the Finished Map, east of town.'), 3600);
    }
  }
  // Pickups.
  for (const pk of G.pickups) {
    if (pk.taken || dist(p.x, p.y, pk.x, pk.y) > 44) continue;
    pk.taken = true;
    if (pk.kind === 'coin') { p.coins += pk.amount; G.toast(`+${pk.amount} coins`); sfx.coin(); }
    else if (pk.kind === 'meat') { p.food = clamp(p.food + 45, 0, 100); p.hp = clamp(p.hp + 15, 0, p.maxHp); G.toast('Roast meat — delicious (+food, +health)'); sfx.eat(); }
    else { G.apples++; G.toast(`Apple added to your pack (${G.apples}) — F to eat`); sfx.coin(); }
    G.burst(pk.x, pk.y - 8, '#ffe9a8', 10);
  }
  G.pickups = G.pickups.filter(pk => !pk.taken);
  // Fog of war + camera.
  G.revealT -= dt;
  if (G.revealT <= 0) { G.revealT = 0.18; revealAround(p.x, p.y, 340); }
  const tx = clamp(p.x, VW / 2, W - VW / 2), ty = clamp(p.y, VH / 2, H - VH / 2);
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 5);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 5);
  if (!G.shot) G.prompt = computePrompt();
  // Timers + particles + ambient life (chimney smoke, volcano embers).
  for (const tst of G.toasts) tst.life -= dt;
  G.toasts = G.toasts.filter(t => t.life > 0);
  if (G.bannerT > 0) G.bannerT -= dt;
  G.ambientT -= dt;
  if (G.ambientT <= 0) {
    G.ambientT = 0.16;
    if (Math.abs(p.x - 1500) < 900 && Math.abs(p.y - 2100) < 700)
      G.particles.push({ x: 1150 + Math.random() * 700, y: 1760 + Math.random() * 620, vx: 7, vy: -26, life: 2.4, max: 2.4, size: 5 + Math.random() * 5, color: 'rgba(240,238,245,0.4)', kind: 'smoke' });
    if (dist(p.x, p.y, 4250, 520) < 1100)
      G.particles.push({ x: 4250 + (Math.random() - 0.5) * 90, y: 300, vx: 16, vy: -34, life: 2.8, max: 2.8, size: 4 + Math.random() * 6, color: 'rgba(120,110,120,0.45)', kind: 'smoke' });
    if (G.finalLit) G.particles.push({ x: FINAL_BEACON.x + (Math.random() - 0.5) * 40, y: FINAL_BEACON.y - 110, vx: (Math.random() - 0.5) * 24, vy: -60, life: 1.4, max: 1.4, size: 3, color: '#ffca6a', kind: 'spark' });
  }
  for (const pt of G.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === 'spark') pt.vy += 130 * dt;
    if (pt.kind === 'smoke') { pt.vx += 6 * dt; pt.size += 4.5 * dt; }
  }
  G.particles = G.particles.filter(pt => pt.life > 0);
  updateMusic(dt, G.weather === 'rain');
}

function render() {
  if (G.mode === 'title') { drawTitleOverlay(ctx, G); return; }
  drawWorld(ctx, G);
  drawHUD(ctx, G);
  if (G.mode === 'pause' || G.mode === 'help') drawPauseHelp(ctx, G);
  if (G.mode === 'win') drawWin(ctx, G);
  if (G.player.deadT > 0) drawDeath(ctx, G);
}

window.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
  if (e.repeat) return;
  initAudio();
  if (G.mode === 'title') { if (key === 'enter' || key === ' ') startPlay(); return; }
  if (G.mode === 'win') { if (key === 'r' || key === 'enter') { reset(); G.mode = 'play'; G.toast('A fresh chart, a familiar road.'); } return; }
  if (key === 'escape' || key === 'p') {
    if (G.shopOpen) { G.shopOpen = false; return; }
    if (G.bigMap) { G.bigMap = false; return; }
    G.mode = G.mode === 'play' ? 'pause' : 'play';
    return;
  }
  if (key === 'h') { G.mode = G.mode === 'help' ? 'play' : 'help'; return; }
  if (G.mode !== 'play') return;
  G.keys.add(key === ' ' ? 'space' : key);
  if (key === 'e') interact();
  else if (key === ' ') swingSword(G);
  else if (key === 'r') { if (!castOrReel(G)) G.toast('Find a shoreline to fish (R), Miso approves of lakes.'); }
  else if (key === 'm') G.bigMap = !G.bigMap;
  else if (key === 'b') {
    if (G.shopOpen) G.shopOpen = false;
    else if (dist(G.player.x, G.player.y, SHOP_STALL.x, SHOP_STALL.y) < 170 || (nearestNpc(120) || {}).id === 'shopkeep') G.shopOpen = true;
    else G.toast('Odette\'s stall is in Emberfall market (press B there).');
  } else if (key === 'f') {
    if (G.apples > 0) {
      G.apples--; G.player.food = clamp(G.player.food + 38, 0, 100);
      G.player.hp = clamp(G.player.hp + 8, 0, G.player.maxHp);
      sfx.eat(); G.toast(`You eat an apple (${G.apples} left).`);
    } else G.toast('No apples in your pack — buy stew or find fruit.');
  } else if (G.shopOpen && ['1', '2', '3', '4', '5'].includes(key)) buy(Number(key) - 1);
});
window.addEventListener('keyup', e => {
  const key = e.key.toLowerCase();
  G.keys.delete(key === ' ' ? 'space' : key);
});
window.addEventListener('blur', () => G.keys.clear());
canvas.addEventListener('pointerdown', e => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (VW / rect.width);
  const my = (e.clientY - rect.top) * (VH / rect.height);
  if (G.mode === 'title') { startPlay(); return; }
  if (G.mode === 'win') { reset(); G.mode = 'play'; G.toast('A fresh chart, a familiar road.'); return; }
  if (G.mode === 'pause' || G.mode === 'help') { G.mode = 'play'; return; }
  if (G.bigMap) { G.bigMap = false; return; }
  if (G.shopOpen) {
    const hit = (G.shopRects || []).find(r => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
    if (hit) buy(hit.idx); else G.shopOpen = false;
    return;
  }
  if (G.dialogue) { interact(); return; }
  // Click to face + swing toward the click.
  const wx = mx + G.cam.x - VW / 2, wy = my + G.cam.y - VH / 2;
  G.player.face = Math.atan2(wy - G.player.y, wx - G.player.x);
  swingSword(G);
});

reset();
const shot = new URLSearchParams(location.search).get('shot');
if (shot && ['title', 'town', 'wilds', 'map'].includes(shot)) setupShot(G, shot);
let last = performance.now();
function frame(now) {
  const dt = G.shot ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
