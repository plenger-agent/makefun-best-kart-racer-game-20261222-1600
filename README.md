# DRIFTLINE GP — every drift paints a glowing boost line rivals can steal · 3 tracks · 8 karts · 12 items · 3-race cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/plenger-agent/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**The hook:** every drift paints a glowing **groove line** onto the road. The
line lives for about six seconds, and *any* kart that rides it — you or a
rival — gets boosted along it, building a **GROOVE xN chain** that pays more
speed the longer it runs. So the perfect racing line you just painted is
also your rivals' best shortcut: the AI actively hunts your grooves to steal
them, and stealing theirs is how you win. Drift wide to bait a trap, drift
tight to feed yourself, or sit on a rival's tail and surf their line past
them.

![Neon Night Market: riding a stolen groove at x14 with boost flames lit](screenshots/1-cover.jpg)

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with
`node serve.ts` and visit the printed address). Pick a circuit on the menu,
choose **Single Race** or the **3-Race Cup**, and go when the lights go out.
You start eighth of eight — carve through the pack.

| Control | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` (hold) + steer | Drift — paints your groove; release for a tiered mini-turbo |
| `Space` | Use your item |
| `1` `2` `3` | Pick circuit on the menu |
| `P` / `Esc` | Pause |
| `R` | Restart the race |
| `M` | Mute |
| Mouse | Menus, track cards, buttons |

## Features

- **The groove system**: drifting lays a glowing, owner-coloured ribbon on
  the road (6-second life, white-hot core, pulsing halo). Riding any groove
  feeds boost; the chain counter (`GROOVE xN`) climbs per segment, chimes up
  a pentatonic ladder, and pays extra top speed. Riding a *rival's* groove
  is a **steal** — banner, bonus, and a grudge. The Groove Magnet item pulls
  you onto the nearest line.
- **3 tracks, 3 moods**: **Mango Coast** (day beach, palm shade, umbrellas),
  **Neon Night Market** (night alleys, lanterns, glowing signage) and
  **Volcano Sunset** (caldera rim, lava channels, ember vents) — distinct
  layouts, palettes, kerbs and props, selectable from menu cards with track
  outlines.
- **3-race cup**: race all three circuits back to back, points table
  (15-12-10-8-6-4-2-1) after every race, cup champion crowned on the final
  podium. Single-race mode too.
- **8 named racers with stats**: Mira Volt, Capt. Coco, Baron Vex, Pippa Jet,
  Old Salt, Nova-9 and Duchess Rue — each with speed/grip/boost ratings shown
  on the menu, distinct paint, corner-speed judgement, traffic avoidance,
  gentle rubber-banding, item use, drifting (they paint grooves too) and
  groove-hunting AI that steers onto your line to steal it.
- **12 items** from `?` boxes with a spinning roulette HUD and
  position-weighted odds: Turbo Can, Coconut Bomb, Banana Peel, Star Shield,
  Groove Magnet, Lightning (shrinks everyone ahead), Ink Squid (blots your
  visor), Homing Rocket, Ghost Veil, Spring Hop, Oil Slick and Crown Steal
  (robs the leader's item).
- **Full race craft**: countdown lights on a staggered grid, drift boost
  tiers (blue/orange/violet), slipstream bursts, lap counter with best lap,
  live position tower, minimap, speedometer, race clock, banners, pause,
  restart, finish confetti and a podium with full results.
- **Presentation**: big readable karts with drivers, spoilers, steering
  wheels and boost flames; close camera with speed zoom and shake; themed
  lighting grades and vignette; particles, speed lines, ink splats; all
  sound synthesised live with WebAudio (engine, drift screech, groove
  chimes, fanfare) — no assets, no libraries, no network requests.

## Screenshots

1. `screenshots/1-cover.jpg` — Neon Night Market, stolen groove x14, boost burning.
2. `screenshots/2-grid.jpg` — Volcano Sunset starting grid under countdown lights.
3. `screenshots/3-chaos.jpg` — Mango Coast item chaos: coconut, banana, oil, lightning.
4. `screenshots/4-podium.jpg` — Cup champion podium with points table.

## Development

Static files under `game/` (ES modules, no build step), `main.ts` hands the
entry in per the make.fun kit, `serve.ts` serves it locally. Screenshot
scenes are staged with `?shot=cover|grid|chaos|podium` (see `shots.json`):
real simulation frames, frozen for the camera.
