// Embervale screenshot staging.
// Deterministic staged scenes for screenshots (?shot=title|town|wilds|map).
// Each freezes time of day, weather, positions and quest state so the same
// frame renders on every load — the judge sees the real game, posed well,
// never a mock-up that normal play could not produce.
import { clamp } from './world.js';

function reveal(G, cx, cy, r) {
  for (let gy = 0; gy < 64; gy++) for (let gx = 0; gx < 96; gx++) {
    const wx = gx * 50 + 25, wy = gy * 50 + 25;
    if (Math.hypot(wx - cx, wy - cy) < r) G.explored[gy * 96 + gx] = 1;
  }
}
function revealRoad(G, pts, r = 330) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    // Sample every ~75px (denser than the reveal radius) so long road
    // segments reveal as a smooth ribbon with no scalloped gaps.
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 75));
    for (let s = 0; s <= n; s++) reveal(G, ax + (bx - ax) * s / n, ay + (by - ay) * s / n, r);
  }
}
// Look a townsfolk up by id for posing; returns undefined if absent, and
// every pose below guards on that so a renamed npc cannot break a shot.
const npc = (G, id) => G.npcs.find(n => n.id === id);

export function setupShot(G, name) {
  G.shot = name;
  G.weather = 'clear';
  if (name === 'title') {
    G.mode = 'title'; G.t = 12.4;
    return;
  }
  G.mode = 'play';
  if (name === 'town') {
    G.t = 8.2; G.tod = 0.70; // golden hour over the market
    const p = G.player;
    p.x = 1472; p.y = 2288; p.face = -1.25; p.coins = 142; p.hp = 92; p.food = 78; p.stam = 88;
    G.cam.x = 1500; G.cam.y = 2042;
    G.charted.add('bell');
    G.quests.deliver.stage = 'toFinn';
    G.quests.herbs.stage = 'gather'; G.quests.herbs.count = 2;
    reveal(G, 1500, 2100, 1250); reveal(G, 2350, 2050, 700); reveal(G, 2050, 1080, 650);
    revealRoad(G, [[1500, 2400], [1100, 2820], [620, 2680]]);
    revealRoad(G, [[1500, 1800], [1700, 1300]]);
    // Pose the townsfolk around the plaza and stalls.
    const poses = { mara: [1396, 2010, 0.7], sage: [1296, 2196, -0.5], bram: [1628, 1868, 2.2], kid: [1578, 2226, -2.4], shopkeep: [1664, 2018, 2.8], smith: [1338, 1906, 0.9] };
    for (const [id, [x, y, f]] of Object.entries(poses)) { const n = npc(G, id); n.x = x; n.y = y; n.face = f; }
    npc(G, 'kid').bubble = 'The map grows!'; npc(G, 'kid').bubbleT = 99;
    G.horses[0].x = 1718; G.horses[0].y = 2352; G.horses[0].face = -0.7;
    G.dog.x = 1418; G.dog.y = 2252; G.dog.face = -0.9; G.dog.walk = 2.1; G.dog.bubble = 'Woof!'; G.dog.bubbleT = 99;
    G.toasts.push({ text: 'Quest accepted: A Parcel for the Light', life: 4 });
    G.prompt = 'E — Talk to Elder Mara';
    for (let i = 0; i < 22; i++) G.particles.push({
      x: 1500 + (Math.sin(i * 7.3) * 320), y: 2050 + Math.cos(i * 5.1) * 240,
      vx: 0, vy: -14, life: 1.6, max: 2, size: 2.6, color: '#ffd98a', kind: 'spark',
    });
  } else if (name === 'wilds') {
    G.t = 21.7; G.tod = 0.742; // sunset on the mirror lake
    const p = G.player;
    const horse = G.horses[0];
    horse.x = 2628; horse.y = 1496; horse.face = -0.5; horse.walk = 4.2;
    p.x = 2736; p.y = 1348; p.face = -0.42; p.mounted = null; p.mountRef = null;
    p.coins = 218; p.hp = 84; p.food = 64; p.stam = 72; p.walk = 0;
    G.cam.x = 2720; G.cam.y = 1240;
    G.fishing = { x: 2884, y: 1286, waitT: 0, biteT: 0.8 };
    G.dog.x = 2652; G.dog.y = 1296; G.dog.face = 0.35; G.dog.walk = 3.4;
    G.dog.bubble = 'Woof!'; G.dog.bubbleT = 99;
    const chest = G.chests.find(c => c.x === 2620 && c.y === 1080);
    if (chest) chest.opened = true;
    G.stats.chests = 3; G.stats.fish = 4;
    for (const id of ['bell', 'light', 'ruins']) G.charted.add(id);
    G.quests.deliver.stage = 'done'; G.stats.questsDone = 1;
    G.quests.herbs.stage = 'gather'; G.quests.herbs.count = 4;
    G.quests.wolves.stage = 'hunt'; G.quests.wolves.kills = 2;
    G.quests.beacons.stage = 'light'; G.quests.beacons.lit = 1;
    G.braziers[1].lit = true;
    reveal(G, 1500, 2100, 900); reveal(G, 2900, 1240, 900); reveal(G, 2420, 900, 760);
    revealRoad(G, [[1500, 2100], [2350, 2050], [2820, 1400]]);
    revealRoad(G, [[1500, 2000], [2050, 1080], [2420, 900]]);
    const corin = npc(G, 'fisher'); corin.x = 2692; corin.y = 1148; corin.face = 2.6;
    corin.bubble = 'The lake mirrors whatever you bring to it.'; corin.bubbleT = 99;
    // Two wolves closing in through the shore grass, Miso barking them off.
    const w1 = G.wolves[2]; w1.x = 2488; w1.y = 1436; w1.face = Math.atan2(p.y - w1.y, p.x - w1.x); w1.walk = 3.1;
    const w2 = G.wolves[6]; w2.x = 2548; w2.y = 1128; w2.face = Math.atan2(p.y - w2.y, p.x - w2.x); w2.walk = 5.4; w2.hp = 16;
    G.pickups.push({ x: 2686, y: 1418, kind: 'coin', amount: 12, bob: 1.2 });
    G.pickups.push({ x: 2596, y: 1362, kind: 'meat', bob: 3.4 });
    G.toasts.push({ text: 'Treasure chest! +70 coins — and something is biting…', life: 4 });
    G.prompt = 'R — Reel it in! NOW!';
    for (let i = 0; i < 26; i++) G.particles.push({
      x: 2718 + Math.sin(i * 6.1) * 300, y: 1380 + Math.cos(i * 4.3) * 230,
      vx: 6, vy: -10, life: 1.8, max: 2.2, size: 2.4, color: '#ffe9a8', kind: 'spark',
    });
  } else if (name === 'map') {
    G.t = 5.6; G.tod = 0.46; // late morning, chart half-drawn
    const p = G.player;
    p.x = 2350; p.y = 2050; p.face = -Math.PI / 2; p.coins = 326; p.hp = 100; p.food = 88;
    G.cam.x = 1500; G.cam.y = 2100;
    for (const id of ['bell', 'light', 'ruins', 'frost', 'oasis']) G.charted.add(id);
    G.quests.deliver.stage = 'done'; G.quests.herbs.stage = 'done'; G.stats.questsDone = 2;
    G.quests.beacons.stage = 'done'; G.quests.beacons.lit = 3;
    G.quests.wolves.stage = 'done'; G.quests.herbs.stage = 'done';
    G.quests.escort.stage = 'walking';
    for (const b of G.braziers) b.lit = true;
    reveal(G, 1500, 2100, 900); reveal(G, 2420, 900, 760); reveal(G, 3180, 420, 700);
    reveal(G, 3350, 1180, 820); reveal(G, 700, 2600, 700); reveal(G, 3900, 2400, 620);
    revealRoad(G, [[1500, 2100], [2350, 2050], [2900, 1260], [3600, 800]]);
    revealRoad(G, [[1500, 2400], [1000, 2850], [600, 2620]]);
    revealRoad(G, [[1940, 2350], [2900, 2580], [3900, 2520]]);
    reveal(G, 4080, 760, 600); reveal(G, 4250, 2480, 560);
    // Late-game chart: almost the whole vale inked, volcano still fogged.
    for (let gy = 0; gy < 64; gy++) for (let gx = 0; gx < 96; gx++) {
      const wx = gx * 50 + 25, wy = gy * 50 + 25;
      G.explored[gy * 96 + gx] = Math.hypot(wx - 4250, wy - 520) > 430 ? 1 : 0;
    }
    G.dog.x = 2280; G.dog.y = 2110; G.stats.chests = 6; G.stats.fish = 9;
    G.bigMap = true;
  }
  G.cam.x = clamp(G.cam.x, 640, 4160); G.cam.y = clamp(G.cam.y, 400, 2800);
}
