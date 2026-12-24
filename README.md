[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Smxzrz/embervale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Smxzrz/embervale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

# Embervale — The Cartographer's Road

An original, complete open-world adventure in a single offline web page.
You are the cartographer Embervale has waited fifty years for: chart the
**six landmarks** of one living vale, help its people, and light the
**Beacon of the Finished Map** to win.

![Title](screenshots/1-title.jpg)

## The world

One hand-shaped continent, 4800 × 3200 world units, generated
deterministically and drawn entirely as live canvas vector art — no image
files, no network, no libraries:

- **Golden grasslands** and a **pine forest** full of glowing moonherbs
- **Emberfall**, a walled market town: cottages with smoking chimneys, a
  fountain plaza, striped market stalls, a bell tower, lamps that light at
  dusk, and twelve named townsfolk who wander, chat in speech bubbles and
  hand out quests
- A **mirror lake** and winding **river**, a west **ocean coast** with a
  striped **lighthouse** whose beam sweeps the dark
- **Ancient ruins**, a **snow-peak shrine** above the clouds, a singing
  **desert** with an oasis, and **Ember Peak**, a smoking volcano with
  glowing lava cracks
- Roads connect it all; a **fog-of-war parchment map** lifts where you walk

![Emberfall at golden hour](screenshots/2-town.jpg)

## How it plays

- **Walk, sprint, ride, sail.** WASD/arrows move, Shift sprints (stamina),
  **E** mounts a horse (Biscuit waits at the town stable, Wild Ember in the
  southern meadow) or boards a boat at the lake dock / lighthouse shore.
  Horses gallop; boats sail the lake, river and coast and leave a wake.
- **Six landmarks to chart** — Bell Tower, Lighthouse of First Light,
  Sunken Ruins of Aurel, Frostpeak Shrine, Ember Peak, Oasis of the Last
  Palm. Stand in their presence to chart them (+25 coins, banner, fanfare).
  Chart all six to wake the final beacon east of town; light it to win.
- **Five quests** from NPCs with `!` / `?` markers and full dialogue:
  deliver a parcel to the lighthouse keeper, gather 6 moonherbs, light 3
  road braziers, defeat 4 wolves, and escort Wren the Pilgrim to the ruins
  through a wolf ambush. The quest log, compass tick and edge-of-screen
  arrow always point at your current objective.
- **Combat and survival.** Space or click swings your sword (arc, knockback,
  hit particles). Wolves hunt in packs, bite, drop coins and roast meat.
  Health, stamina and food all matter: eat apples (F), buy stew, starve and
  you will feel it. Death carries you back to Emberfall, a few coins poorer.
- **A shop with real upgrades** at Odette's market stall (B): Hearty Stew,
  apples, Swift Boots (+speed), Ember Blade (more damage), Warm Cloak
  (+max health) — bought with quest and loot coins, by key or click.
- **A living day.** Five-minute day/night cycle with dawn and dusk warmth,
  lit windows and lamp posts, fireflies, a rotating lighthouse beam, and
  passing rain with thunder. Synthesized WebAudio harp music and sound
  effects throughout — no audio files.
- **Miso the dog** trots at your heel (even at a gallop), barks at wolves
  and nips them in a fight. **Eight treasure chests** glint off the roads,
  one per region, paying coins and apples. **Every shoreline is a fishing
  spot** (R): cast, wait for the bobber to dip, reel on the bite — Mirror
  Carp to the rare Golden Koi, supper and healing in one.
- **A cartographer's chart.** The parchment map inks roads, region names,
  a compass rose and scale bar as fog lifts, and dashes your route to the
  current objective across the vale.

![Fishing the mirror lake at sunset, Miso barking off wolves](screenshots/3-wilds.jpg)

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Walk / ride / sail |
| Shift (hold) | Sprint / gallop |
| E | Talk, accept & hand in quests, mount/dismount, board boat, light braziers & beacon |
| Space / Click | Swing sword (click aims) |
| F | Eat an apple |
| R | Cast / reel a fishing line at any shoreline |
| B | Open Odette's shop (near her stall) |
| M | Parchment world map |
| H | Handbook / help |
| Esc / P | Pause |

![The chart of Embervale](screenshots/4-map.jpg)

## For the judge

- **Screenshots** (`screenshots/`, 1280 × 800): the painted title postcard
  (cartographer, horse and Miso surveying the vale), Emberfall's market at
  golden hour with quest log/minimap/compass HUD, a sunset lakeside scene —
  fishing bite, opened treasure chest, wolves closing in, Miso barking —
  and the late-game parchment chart: roads, region names, compass rose,
  dashed route, five of six landmarks inked. Each is a deterministic staged scene
  of the real game via `?shot=title|town|wilds|map` (see `game/src/shots.js`).
- **Play it**: `node serve.ts`, then open <http://localhost:8080> — click to
  begin, talk to Elder Mara (follow the `!`), and the road opens up.
  Title → explore/quest/chart → final beacon → win screen with stats,
  then walk the road again.
- **Source outline** (`game/src/`, ES modules, ~150 KB total, zero
  dependencies): `world.js` continent/biomes/roads/collision,
  `render.js` all vector art + day/night/weather/title painting,
  `player.js` movement/mounts/combat, `quests.js` five quest state
  machines + shop, `npc.js` townsfolk + wolves, `systems.js` companion dog / treasure
  chests / fishing, `hud.js` vitals/compass/
  minimap/parchment map/dialogue/shop/overlays, `audio.js` WebAudio synth
  music + SFX, `shots.js` staged screenshot scenes, `main.js` state
  machine and input. Everything runs offline from `game/index.html`.

MIT licensed. Original code, art, music and writing.
