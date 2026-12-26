# Warsweeper Tactics

Minesweeper deduction meets real-time orc base-building strategy. Dig up a
hidden battlefield tile by tile, read the colored clues, build your economy
and defenses, and slay the Bone Dragon before its 8-minute timer runs out.

## How it plays

You place your Great Hall, then your workers dig into the fog. Every revealed
tile shows colored clue counts for its neighbors:

- **Blue** — adjacent graves and ogres
- **Red** — adjacent crypts
- **Yellow** — adjacent chests, gold veins, villagers, and traders
- **Burning** — the Bone Dragon's lair is near

Flag the dangers, queue your digs, and expand your territory. Crypts spawn
skeletons and skeleton archers that march on your base, ogres guard the good
loot, and villagers you free join your cause. At 8:00 the Bone Dragon wakes
up — be ready, or be ash.

### Battle

- 8 buildings: House, Wheat Farm, Windmill, Palisade, Barracks, Watch Tower,
  War Forge, and Pig Farm, with costs scaling 1.3x per copy
- Workers dig and build, Warriors fight, Maulers are promoted heavy hitters
- Dynamic weather: sun speeds up digging, rain boosts farms, wind boosts
  windmills
- Battle upgrades for tools, garrison size, and fortifications
- 1x / 2x / 3x speed, pan and pinch zoom, long-press to flag
- Move, demolish, and auto-recruit without pausing the fight

### Meta progression

- **Campaign** — chapters 1 and 2, six missions from First Camp to Crypt
  Hollow, each with its own board, dangers, and rewards
- **Relics** — 20 relics across economy, combat, defense, and utility, drafted
  after battles, pulled from packs, and upgraded with copies and elixir
- **Camp** — research buildings with real timers that keep ticking during
  battle
- **Deepforge** — endless Veins and Vaults dungeon floors with daily keys;
  the dragon shows up from floor 3
- **Arena & Tourney** — trophy ladder and a weekly shield tournament against
  rival chiefs
- **Bank** — daily claims, plus elixir, blueprints, gems, and shields

Progress and any battle in progress are saved in `localStorage`, with daily
refills for dungeon keys and arena tickets.

## Tech stack

- React 19 + TypeScript + Vite
- Tailwind CSS 4
- Canvas rendering with code-drawn pixel sprites
- Chiptune sound effects via Web Audio, no audio files

## Project structure

```
src/
  App.tsx              Game shell, screen flow, save settling
  components/
    BattleView.tsx     Battle UI, camera, input gestures
    MetaHub.tsx        Campaign, relics, camp, arena, bank
    PixelArtIcon.tsx   Pixel icons
  game/
    gridEngine.ts      Board generation and clue computation
    simulation.ts      Real-time battle tick: units, buildings, weather
    sprites.ts         Canvas rendering
    storage.ts         localStorage saves with daily refills
    audio.ts           Procedural chiptune SFX
  data/catalog.ts      Missions, buildings, relics, balance data
  types/game.ts        Shared game types
public/assets/         Reference screenshots the game was built from
```

## Getting started

Prerequisites: Node.js.

```bash
npm install
npm run dev
```

The dev server runs on `http://localhost:3000`.

Other scripts:

```bash
npm run build   # production build with Vite
npm run lint    # type-check with tsc --noEmit
npm run preview # preview the production build
```

## Status

Early and actively developed. The full loop is in place: campaign missions,
real-time battles with weather and the Bone Dragon deadline, relic drafts,
camp research, Deepforge dungeons, arena, and tourney. Current focus:
playtesting a full mission and balancing the economy against crypt spawn
pressure and the dragon timer.
