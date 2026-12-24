// Townsfolk, quest-givers and wolves. NPCs wander their home patch, pause to
// chat (speech bubbles), and carry ! / ? markers when a quest stage involves
// them. Wolves roam the wilds, hunt in packs, and drop coins and meat.
import { clamp, dist, canStand, mulberry } from './world.js';
import { sfx } from './audio.js';

export const NPC_DEFS = [
  { id: 'mara', name: 'Elder Mara', x: 1420, y: 1980, home: [1420, 1980], r: 90, cloak: '#7d5a80', hat: 'hood', quest: 'deliver', lines: ['A cartographer! Embervale has waited fifty years for a finished map.', 'Chart the six landmarks, then light the Beacon of the Finished Map.'] },
  { id: 'finn', name: 'Finn the Keeper', x: 640, y: 2500, home: [640, 2500], r: 80, cloak: '#3e7cb1', hat: 'cap', quest: 'deliver', lines: ['Mind the gulls, they steal hats and secrets alike.', 'On a clear night my lamp touches the Frostpeak.'] },
  { id: 'sage', name: 'Sage the Herbalist', x: 1250, y: 2250, home: [1250, 2250], r: 110, cloak: '#5b8e5a', hat: 'hood', quest: 'herbs', lines: ['Moonherbs glow silver in the pine forest. Lovely things.', 'Tea first, questions after. That is the rule.'] },
  { id: 'bram', name: 'Captain Bram', x: 1500, y: 1720, home: [1500, 1760], r: 130, cloak: '#8a4b3a', hat: 'helm', quest: 'beacons', lines: ['Roads are only safe when the braziers burn.', 'Keep your sword oiled and your map dry.'] },
  { id: 'tomas', name: 'Farmer Tomas', x: 1990, y: 2370, home: [1990, 2370], r: 150, cloak: '#b07d3c', hat: 'straw', quest: 'wolves', lines: ['Wolves took two hens and my best scarecrow hat.', 'Golden wheat, golden days — mostly.'] },
  { id: 'pilgrim', name: 'Wren the Pilgrim', x: 1960, y: 2100, home: [1960, 2100], r: 40, cloak: '#c96f4a', hat: 'hood', quest: 'escort', lines: ['I must pray at the Sunken Ruins before the moon turns.', 'The road is long and I am very small.'] },
  { id: 'shopkeep', name: 'Odette of the Market', x: 1612, y: 2132, home: [1612, 2132], r: 60, cloak: '#c94f4f', hat: 'cap', lines: ['Stew, boots, blades — everything a road could want!', 'Coins up front, compliments free.'] },
  { id: 'kid', name: 'Pip', x: 1560, y: 2200, home: [1560, 2200], r: 200, cloak: '#e9a13b', hat: 'cap', lines: ['I saw a wolf once. It saw me back. We agreed to forget it.', 'Race you to the fountain! …You win. Again.'] },
  { id: 'smith', name: 'Hilda the Smith', x: 1300, y: 1860, home: [1300, 1860], r: 70, cloak: '#5a5a6e', hat: 'cap', lines: ['Ember steel sings when it is quenched right.', 'Your blade looks honest. Keep it that way.'] },
  { id: 'fisher', name: 'Old Corin', x: 2752, y: 1176, home: [2752, 1176], r: 90, cloak: '#4f7d7a', hat: 'straw', lines: ['The lake mirrors whatever you bring to it.', 'Boat is yours to borrow, cartographer. Bring her back dry.'] },
  { id: 'nomad', name: 'Zahra of the Sands', x: 4080, y: 2560, home: [4080, 2560], r: 120, cloak: '#d9a05b', hat: 'hood', lines: ['The desert sings at dusk. Few stay to learn the words.', 'Water first. Pride later.'] },
  { id: 'hermit', name: 'Brother Ansel', x: 2952, y: 566, home: [2952, 566], r: 90, cloak: '#e8e4da', hat: 'hood', lines: ['The shrine bells ring themselves when the wind is kind.', 'You climbed far. The map must be nearly whole.'] },
];
const CHATTER = ['Lovely day for a road.', 'Heard the bell at dawn?', 'Rain smells of pine.', 'Mind the wolves past the river.', 'The map grows!', 'Stew tonight, I hope.', 'Ember Peak is smoking again.'];

export function makeNpcs() {
  const rng = mulberry(777);
  return NPC_DEFS.map(d => ({
    ...d, face: rng() * Math.PI * 2, tx: d.x, ty: d.y, wait: rng() * 3, walk: 0,
    bubble: null, bubbleT: 0, chatCd: 4 + rng() * 14, following: false,
  }));
}

export function updateNpcs(G, dt) {
  for (const n of G.npcs) {
    if (n.bubbleT > 0) { n.bubbleT -= dt; if (n.bubbleT <= 0) n.bubble = null; }
    if (G.dialogue && G.dialogue.npc === n) { n.face = Math.atan2(G.player.y - n.y, G.player.x - n.x); continue; }
    let tx, ty, speed = 46;
    if (n.following) {
      const d = dist(n.x, n.y, G.player.x, G.player.y);
      if (d < 64) { n.walk = 0; continue; }
      tx = G.player.x; ty = G.player.y; speed = d > 520 ? 430 : d > 320 ? 255 : 188;
    } else {
      n.wait -= dt;
      if (n.wait <= 0) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * n.r;
        n.tx = n.home[0] + Math.cos(a) * rr; n.ty = n.home[1] + Math.sin(a) * rr;
        n.wait = 2.5 + Math.random() * 4;
      }
      tx = n.tx; ty = n.ty;
      n.chatCd -= dt;
      if (n.chatCd <= 0) {
        n.chatCd = 16 + Math.random() * 26;
        if (dist(n.x, n.y, G.player.x, G.player.y) < 420 && !n.bubble) {
          n.bubble = CHATTER[(Math.random() * CHATTER.length) | 0]; n.bubbleT = 3.2;
        }
      }
    }
    const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy);
    if (d > 6) {
      n.face = Math.atan2(dy, dx);
      const nx = n.x + (dx / d) * speed * dt, ny = n.y + (dy / d) * speed * dt;
      if (canStand(nx, n.y, 13, 'foot')) n.x = nx;
      if (canStand(n.x, ny, 13, 'foot')) n.y = ny;
      n.walk += dt * (n.following ? 11 : 7);
    } else n.walk = 0;
  }
}

const WOLF_HOMES = [[1500, 900], [2100, 700], [2600, 1300], [3600, 1900], [4100, 2100], [900, 1500], [3300, 700], [2300, 2600]];
export function makeWolves() {
  const rng = mulberry(4242);
  return WOLF_HOMES.map(([x, y], i) => ({
    x: x + (rng() - 0.5) * 200, y: y + (rng() - 0.5) * 200, home: [x, y],
    hp: 34, face: rng() * 6.28, walk: 0, biteCd: 0, hurtT: 0, dead: false, respawnT: 0,
    tx: x, ty: y, wait: rng() * 3, seed: i * 1.7,
  }));
}
export function spawnWolf(G, x, y) {
  G.wolves.push({ x, y, home: [x, y], hp: 34, face: 0, walk: 0, biteCd: 0, hurtT: 0, dead: false, respawnT: 0, tx: x, ty: y, wait: 0, seed: Math.random() * 9, ambush: true });
}

export function updateWolves(G, dt, hurtPlayer) {
  const p = G.player;
  for (const w of G.wolves) {
    if (w.dead) {
      if (!w.ambush) { w.respawnT -= dt; if (w.respawnT <= 0) { w.dead = false; w.hp = 34; w.x = w.home[0]; w.y = w.home[1]; } }
      continue;
    }
    w.biteCd -= dt; w.hurtT -= dt;
    // Target: the player, or the pilgrim during the escort ambush.
    let target = p, td = dist(w.x, w.y, p.x, p.y);
    const pilgrim = G.npcs.find(n => n.id === 'pilgrim');
    if (pilgrim && pilgrim.following) {
      const pd = dist(w.x, w.y, pilgrim.x, pilgrim.y);
      if (pd < td) { target = pilgrim; td = pd; }
    }
    let tx, ty, speed;
    if (td < 300 && p.mounted !== 'boat') {
      tx = target.x; ty = target.y; speed = 172;
      if (td < 46 && w.biteCd <= 0) {
        w.biteCd = 1.05;
        if (target === p) hurtPlayer(9, w.x, w.y);
        else { G.escortHp -= 12; G.toast('Wren is being attacked!'); sfx.hurt(); }
      }
    } else {
      w.wait -= dt;
      if (w.wait <= 0) { w.tx = w.home[0] + (Math.random() - 0.5) * 420; w.ty = w.home[1] + (Math.random() - 0.5) * 420; w.wait = 3 + Math.random() * 4; }
      tx = w.tx; ty = w.ty; speed = 58;
    }
    const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
    if (d > 8) {
      w.face = Math.atan2(dy, dx);
      const nx = w.x + (dx / d) * speed * dt, ny = w.y + (dy / d) * speed * dt;
      if (canStand(nx, w.y, 14, 'foot')) w.x = nx;
      if (canStand(w.x, ny, 14, 'foot')) w.y = ny;
      w.walk += dt * (speed > 100 ? 15 : 8);
    }
    w.x = clamp(w.x, 60, 4740); w.y = clamp(w.y, 60, 3140);
  }
}
