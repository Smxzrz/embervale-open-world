// The five quests of Embervale and the shop. Each quest is a small state
// machine: available -> active (with a live objective + map target) -> done.
// Talking to the right NPC advances it; the quest log and compass read the
// same objective() helper so they can never disagree.
import { BRAZIERS, dist } from './world.js';
import { sfx } from './audio.js';
import { spawnWolf } from './npc.js';

export const QUESTS = {
  deliver: { title: 'A Parcel for the Light', giver: 'mara', reward: 40 },
  herbs: { title: 'Moonherbs for Sage', giver: 'sage', reward: 55 },
  beacons: { title: 'Light the Road Braziers', giver: 'bram', reward: 70 },
  wolves: { title: 'Wolves in the Wheat', giver: 'tomas', reward: 65 },
  escort: { title: 'Walk Wren to the Ruins', giver: 'pilgrim', reward: 90 },
};
export function freshQuests() {
  return {
    deliver: { stage: 'available' },            // available|toFinn|toMara|done
    herbs: { stage: 'available', count: 0 },    // available|gather|return|done
    beacons: { stage: 'available', lit: 0 },    // available|light|return|done
    wolves: { stage: 'available', kills: 0 },   // available|hunt|return|done
    escort: { stage: 'available' },             // available|walking|done
  };
}
export function questMarker(G, npc) {
  const q = G.quests;
  if (npc.id === 'mara') return q.deliver.stage === 'available' ? '!' : q.deliver.stage === 'toMara' ? '?' : null;
  if (npc.id === 'finn') return q.deliver.stage === 'toFinn' ? '?' : null;
  if (npc.id === 'sage') return q.herbs.stage === 'available' ? '!' : q.herbs.stage === 'return' ? '?' : null;
  if (npc.id === 'bram') return q.beacons.stage === 'available' ? '!' : q.beacons.stage === 'return' ? '?' : null;
  if (npc.id === 'tomas') return q.wolves.stage === 'available' ? '!' : q.wolves.stage === 'return' ? '?' : null;
  if (npc.id === 'pilgrim') return q.escort.stage === 'available' ? '!' : null;
  return null;
}
// Current objective line + world target for the compass / edge arrow.
export function objective(G) {
  const q = G.quests, npc = id => G.npcs.find(n => n.id === id);
  if (q.deliver.stage === 'toFinn') return { text: 'Deliver the parcel to Finn at the lighthouse', x: npc('finn').x, y: npc('finn').y };
  if (q.deliver.stage === 'toMara') return { text: 'Return to Elder Mara', x: npc('mara').x, y: npc('mara').y };
  if (q.herbs.stage === 'gather') {
    const h = G.herbs.find(h => !h.taken);
    return { text: `Gather moonherbs in the pine forest (${q.herbs.count}/6)`, x: h ? h.x : 1500, y: h ? h.y : 900 };
  }
  if (q.herbs.stage === 'return') return { text: 'Bring the moonherbs to Sage', x: npc('sage').x, y: npc('sage').y };
  if (q.beacons.stage === 'light') {
    const b = G.braziers.find(b => !b.lit);
    return { text: `Light the road braziers (${q.beacons.lit}/3) — press E beside one`, x: b ? b.x : 1500, y: b ? b.y : 2100 };
  }
  if (q.beacons.stage === 'return') return { text: 'Report to Captain Bram', x: npc('bram').x, y: npc('bram').y };
  if (q.wolves.stage === 'hunt') {
    const w = G.wolves.filter(w => !w.dead).sort((a, b) => dist(a.x, a.y, G.player.x, G.player.y) - dist(b.x, b.y, G.player.x, G.player.y))[0];
    return { text: `Defeat wolves (${q.wolves.kills}/4) — Space or click to swing`, x: w ? w.x : 2050, y: w ? w.y : 2480 };
  }
  if (q.wolves.stage === 'return') return { text: 'Tell Farmer Tomas the wheat is safe', x: npc('tomas').x, y: npc('tomas').y };
  if (q.escort.stage === 'walking') return { text: 'Escort Wren to the Sunken Ruins — keep her safe!', x: 2420, y: 900 };
  const left = G.landmarks.filter(l => !G.charted.has(l.id));
  if (left.length) {
    const l = left.sort((a, b) => dist(a.x, a.y, G.player.x, G.player.y) - dist(b.x, b.y, G.player.x, G.player.y))[0];
    return { text: `Chart the landmarks (${G.charted.size}/6) — nearest: ${l.name}`, x: l.x, y: l.y };
  }
  return { text: 'Light the Beacon of the Finished Map (east of town)', x: 2380, y: 1740 };
}
function complete(G, id, lines) {
  G.quests[id].stage = 'done';
  G.player.coins += QUESTS[id].reward;
  G.stats.questsDone++;
  sfx.quest(); setTimeout(() => sfx.coin(), 250);
  return [...lines, `Quest complete: ${QUESTS[id].title}  (+${QUESTS[id].reward} coins)`];
}
// Talk to an NPC: returns dialogue lines, advancing quests as a side effect.
export function talk(G, npc) {
  const q = G.quests;
  switch (npc.id) {
    case 'mara':
      if (q.deliver.stage === 'available') {
        q.deliver.stage = 'toFinn'; sfx.quest();
        return ['Cartographer, welcome to Emberfall. I have a parcel for Finn, keeper of the Lighthouse of First Light, down the south-west road.',
          'Take it to him, and chart what you pass. A finished map begins with one honest road.', 'New quest: A Parcel for the Light'];
      }
      if (q.deliver.stage === 'toMara') return complete(G, 'deliver', ['Finn sends his thanks — and a chart of the coast, fifty years old.', 'You walk like the old cartographers did. Embervale notices.']);
      break;
    case 'finn':
      if (q.deliver.stage === 'toFinn') {
        q.deliver.stage = 'toMara'; sfx.quest();
        return ['Mara\'s parcel! Lamp oil, dried plums, and — ah — her terrible poetry. Perfect.', 'Tell her the light still turns, and so do I. Safe road back, cartographer.'];
      }
      break;
    case 'sage':
      if (q.herbs.stage === 'available') {
        q.herbs.stage = 'gather'; sfx.quest();
        return ['Moonherbs, dear. Six sprigs from the pine forest north of town — they glow silver, you cannot miss them.', 'Mind the wolves, and do not eat them. Again. I mean, at all.', 'New quest: Moonherbs for Sage'];
      }
      if (q.herbs.stage === 'return') {
        G.player.food = 100; G.player.hp = Math.min(G.player.maxHp, G.player.hp + 40);
        return complete(G, 'herbs', ['Silver and sweet-smelling. You have a gatherer\'s hands.', 'Here — moonherb stew. Eat. You look like a fence post. (Health and food restored)']);
      }
      break;
    case 'bram':
      if (q.beacons.stage === 'available') {
        q.beacons.stage = 'light'; sfx.quest();
        return ['Three road braziers have gone cold: west road, river road, forest road.', 'Light them all and travellers will bless your name at every inn.', 'New quest: Light the Road Braziers'];
      }
      if (q.beacons.stage === 'return') return complete(G, 'beacons', ['Saw the third flame from the wall. The roads breathe again.', 'Emberfall owes you, cartographer.']);
      break;
    case 'tomas':
      if (q.wolves.stage === 'available') {
        q.wolves.stage = 'hunt'; sfx.quest();
        return ['Wolves in my wheat, bold as tax collectors. Drive off four of them — defeat them, I mean, with that sword.', 'Space or click to swing. And eat something first, you look peaky.', 'New quest: Wolves in the Wheat'];
      }
      if (q.wolves.stage === 'return') return complete(G, 'wolves', ['Four wolves! The hens are composing a song about you.', 'Take this, and a loaf. Mostly the coins. The loaf is metaphorical.']);
      break;
    case 'pilgrim':
      if (q.escort.stage === 'available') {
        q.escort.stage = 'walking'; npc.following = true; G.escortHp = 100; G.escortAmbush = false; sfx.quest();
        return ['You will walk me to the Sunken Ruins? Oh, thank the road.', 'Stay close, please. If wolves come, I shall hide behind you heroically.', 'New quest: Walk Wren to the Ruins'];
      }
      if (q.escort.stage === 'walking') return ['Are we nearly there? My feet have written a complaint.'];
      break;
  }
  return npc.lines;
}
// Per-frame quest checks: herbs, braziers, escort arrival + ambush.
export function updateQuests(G, dt) {
  const p = G.player, q = G.quests;
  for (const h of G.herbs) {
    if (!h.taken && dist(p.x, p.y, h.x, h.y) < 42) {
      h.taken = true;
      if (q.herbs.stage === 'gather') {
        q.herbs.count++;
        G.toast(`Moonherb gathered (${q.herbs.count}/6)`);
        sfx.coin();
        if (q.herbs.count >= 6) { q.herbs.stage = 'return'; G.toast('Return the moonherbs to Sage'); sfx.quest(); }
      } else { p.coins += 4; G.toast('Moonherb sold on the spot (+4 coins)'); sfx.coin(); }
      G.burst(h.x, h.y, '#cfd8ff', 14);
    }
  }
  if (q.escort.stage === 'walking') {
    const wren = G.npcs.find(n => n.id === 'pilgrim');
    if (!G.escortAmbush && dist(p.x, p.y, 2050, 1080) < 260) {
      G.escortAmbush = true;
      spawnWolf(G, p.x + 320, p.y - 200); spawnWolf(G, p.x - 300, p.y - 260); spawnWolf(G, p.x + 60, p.y - 380);
      G.toast('Wolves! Protect Wren!'); sfx.wolf();
    }
    if (G.escortHp <= 0) {
      q.escort.stage = 'available'; wren.following = false;
      wren.x = wren.home[0]; wren.y = wren.home[1];
      G.banner('Wren fled back to town', 'She will try again when you are ready.');
    } else if (dist(wren.x, wren.y, 2420, 900) < 170) {
      wren.following = false; wren.home = [2420, 980];
      G.dialogue = { npc: wren, lines: complete(G, 'escort', ['The arches… they are even older than my grandmother\'s stories.', 'Thank you, cartographer. May your map always find its road.']), idx: 0 };
    }
  }
}
export function lightBrazier(G, b) {
  b.lit = true;
  sfx.fire();
  G.burst(b.x, b.y - 30, '#ffb35c', 30);
  const q = G.quests.beacons;
  if (q.stage === 'light') {
    q.lit++;
    G.toast(`${b.name} lit (${q.lit}/3)`);
    if (q.lit >= 3) { q.stage = 'return'; G.toast('All braziers burn — report to Captain Bram'); sfx.quest(); }
  } else G.toast(`${b.name} lit. The road feels safer.`);
}
export const SHOP = [
  { id: 'stew', name: 'Hearty Stew', price: 15, desc: 'Restore 60 health and all food', apply: p => { p.hp = Math.min(p.maxHp, p.hp + 60); p.food = 100; } },
  { id: 'apple', name: 'Orchard Apple', price: 5, desc: 'Restore 35 food (eat now)', apply: p => { p.food = Math.min(100, p.food + 35); } },
  { id: 'boots', name: 'Swift Boots', price: 60, desc: '+18% move speed, forever', once: true, apply: p => { p.speedMul *= 1.18; } },
  { id: 'blade', name: 'Ember Blade', price: 80, desc: 'Sword damage 18 -> 30', once: true, apply: p => { p.dmg = 30; } },
  { id: 'cloak', name: 'Warm Cloak', price: 50, desc: '+40 max health, heal 40', once: true, apply: p => { p.maxHp += 40; p.hp += 40; } },
];
export { BRAZIERS };
