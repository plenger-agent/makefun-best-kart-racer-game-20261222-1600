# DRIFTLINE GP — every drift paints a glowing boost line rivals can steal · 3 tracks · 8 karts · 12 items · 3-race cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**The one rule that runs the whole game:** holding a drift paints a glowing
**groove line** onto the road behind you. The line stays live for about six
seconds, and *any* kart that rides it — the painter or a thief — gets
boosted along it while a **GROOVE xN chain** climbs and pays more top speed
the longer it runs. Which means the perfect racing line you just laid down
is also the best shortcut on the track for everyone chasing you. The rival
AI knows it, too: it actively steers onto your freshest paint to steal it,
and surfing theirs is how you steal a win back. Drift wide to bait a trap,
drift tight to feed yourself, or sit on a rival's tail and ride their line
straight past them.

![Neon Night Market: surfing a stolen groove at x14, boost flames lit](screenshots/1-cover.jpg)

## How to play

Open `game/index.html` in a desktop browser, or serve the folder with
`node serve.ts` and visit the printed address. Choose a circuit from the
menu cards, pick **Single Race** or the **3-Race Cup**, and launch when the
lights go out. You start eighth of eight — the whole pack is in front of
you, and every one of them is painting lines you can steal.

| Control | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` (hold) + steer | Drift — paints your groove; release for a tiered mini-turbo |
| `Space` | Fire your item |
| `1` `2` `3` | Pick circuit on the menu |
| `P` / `Esc` | Pause |
| `R` | Restart the race |
| `M` | Mute |
| Mouse | Menus, track cards, buttons |

## What's in the game

- **The groove system.** Drifting lays a thick glowing ribbon in your
  livery colour with a white-hot core and a pulsing halo, live for six
  seconds. Riding any groove feeds boost; the chain counter (`GROOVE xN`)
  climbs per segment, chimes up a pentatonic ladder, and buys extra top
  speed. Riding a *rival's* groove is a **steal** — banner, bonus, grudge.
  The Groove Magnet item drags you onto the nearest line.
- **Three circuits, three moods.** **Mango Coast** (day beach, palm shade,
  parasols), **Neon Night Market** (lantern alleys, glowing signage) and
  **Volcano Sunset** (caldera rim, lava channels, ember vents) — distinct
  layouts, palettes, kerbs and scenery, picked from menu cards that show
  each track's outline.
- **A three-race cup.** Race all three circuits back to back with a points
  table (15-12-10-8-6-4-2-1) after every race and a champion crowned on
  the final podium. Single-race mode is there too.
- **Eight named racers with stats.** Mira Volt, Capt. Coco, Baron Vex,
  Pippa Jet, Old Salt, Nova-9 and Duchess Rue each carry speed / grip /
  boost ratings (shown on the menu), distinct paint, corner-speed
  judgement, traffic avoidance, gentle rubber-banding, item use, drifting
  of their own — and groove-hunting brains that aim for your line.
- **Twelve items** from `?` boxes, dealt by a spinning roulette HUD with
  position-weighted odds: Turbo Can, Coconut Bomb, Banana Peel, Star
  Shield, Groove Magnet, Lightning (shrinks everyone ahead), Ink Squid
  (blots the visor), Homing Rocket, Ghost Veil, Spring Hop, Oil Slick and
  Crown Steal (robs the leader's item).
- **Full race craft.** Countdown lights on a staggered grid, drift boost
  tiers (blue / orange / violet), slipstream bursts, lap counter with best
  lap, live position tower, minimap, speedometer, race clock, banners,
  pause, restart, finish confetti and a podium with full results.
- **Festival layer.** Fourteen unlockable badges (first steal, x30
  chain, comeback, photo finish…) with toast cards and a medallion
  shelf on menu and podium; rivals talk back in speech bubbles when
  you steal their line or shove past; petals, neon sparks and volcano
  embers drift through each circuit under swaying bunting; and your
  best lap returns as a translucent ghost kart to chase (toggle `G`).
- **Presentation.** Big readable karts, close camera with speed zoom
  and shake, themed grades, particles; every sound synthesised live
  with WebAudio. No assets, no libraries, no network.

## Screenshots

1. `screenshots/1-cover.jpg` — Neon Night Market, stolen groove x14, boost burning.
2. `screenshots/2-grid.jpg` — Volcano Sunset starting grid under the countdown lights.
3. `screenshots/3-chaos.jpg` — Mango Coast item chaos: coconut, banana, oil, lightning.
4. `screenshots/4-podium.jpg` — Cup champion podium with the points table.

## Development

Static files under `game/` (ES modules, no build step): `tracks.js`
bakes circuits, `racers.js` physics/brains/grooves, `items.js` pickups,
`render.js` world, `hud.js` menus, `audio.js` sound, `festival.js`
badges/chatter/ghost, `game.js` ties it together. `main.ts` hands in per the
make.fun kit; `serve.ts` serves it locally. Screenshot scenes are staged
with `?shot=cover|grid|chaos|podium` (see `shots.json`): real simulation
frames, frozen for the camera.
