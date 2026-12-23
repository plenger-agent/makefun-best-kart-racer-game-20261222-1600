# Mango Coast Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Sunset kart racing on a palm-fringed island circuit. Three laps, eight
karts, item boxes, drifting mini-turbos and a finish line to cross first —
all drawn procedurally on a 2D canvas, with procedural WebAudio sound and no
assets, libraries or network requests at all.

![Lap 2, boost burning down the start straight](screenshots/1-race.jpg)

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with
`node serve.ts` and visit the printed address). Pick a paint job on the
title screen, click **START RACE** (or press Enter), and go when the lights
go out. You start eighth of eight — carve through the pack.

| Control | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` (hold) | Drift — release after the bar fills for a mini-turbo |
| `Space` | Use your item |
| `P` / `Esc` | Pause |
| `R` | Restart the race |
| `M` | Mute |
| Mouse | Menus, paint picker, buttons |

## Features

- **A complete race**: title menu with paint picker, countdown lights on a
  staggered eight-kart grid, 3 laps against seven named rivals with
  distinct colours, personalities, corner-speed judgement, peel/traffic
  avoidance and gentle rubber-banding, live position and standings, lap
  counter with best lap, race clock, minimap, speedometer, and a finish
  podium with full results.
- **Five original items** from glowing item boxes (weighted by position, so
  the back of the field gets the comeback tools): Mango Turbo, Coconut
  Shield, Mango Peel, Coconut Cannon and the invincible Golden Starfruit.
  Golden mangoes on the racing line give a nibble of boost.
- **Arcade driving model**: grip and lateral slide, chargeable drift
  mini-turbo with blue→orange→gold sparks and skid marks, off-road sand and
  grass drag, kart-to-kart bumps, spin-outs, wrong-way warning.
- **A living island**: sunset-graded ocean with sun glints and foam, beach
  umbrellas, palm groves, festival tents, a grandstand full of bobbing
  fans, a rotating lighthouse beam, boats offshore, bunting over the start
  straight, drifting clouds with shadows, boost flames and finish-line
  confetti.
- **Procedural sound**: engine hum that follows your revs, countdown beeps,
  item pickups, turbo whooshes, coconut thuds and a finish jingle over a
  breezy pentatonic loop. Starts on your first click or keypress; `M` mutes.
- Best race time and paint choice persist in `localStorage`.

## Source layout

```
game/index.html        the page (canvas + status line)
game/src/config.js     tuning constants, palette, racer roster
game/src/track.js      circuit spline, centreline queries, scenery placement
game/src/karts.js      driving physics, drift, collisions, rival AI
game/src/items.js      item definitions, boxes, peels, coconuts, effects
game/src/race.js       race state machine, laps, positions, camera
game/src/render.js     world rendering: island, road, scenery, karts
game/src/hud.js        menus, HUD, minimap, podium
game/src/particles.js  sparks, flames, confetti, skid marks
game/src/audio.js      procedural WebAudio engine/music/effects
game/src/input.js      keyboard and mouse
game/src/shots.js      deterministic screenshot scenes (?shot=race|grid|items|finish)
game/src/main.js       boot, fixed-step loop, event-to-sound routing
main.ts                hands game/ + screenshots/ + dossier.json to /output
vendor/makefun-game.ts the make.fun dossier library (kit copy, unchanged)
```

## Running the entry program

Node 22+: `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` into `out/` and writes `out/dossier.json`.

## License

MIT — see [LICENSE](LICENSE).
