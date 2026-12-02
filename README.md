# Slipstream GP

A pseudo-3D sunset circuit racer for the make.fun bounty
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Robekk/makefun-best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Robekk/makefun-best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

## The game

Three laps of the Sunset Hook Circuit against five rival cars, on a winding
coastal road at sundown. The Hook — a hard, dropping left — punishes anyone
who carries too much speed into it: brake early or drift wide and scrub your
pace away.

The signature move is the **slipstream**: tuck in behind a rival and the tow
fills your meter; a full meter spent on SPACE is a boost burst that stretches
the car's top speed until it runs dry. Threading past a car without touching
it pays near-miss combo points. Touching one spins you out.

- **Steer:** ◀ ▶ or A / D · **Accelerate:** ▲ or W · **Brake:** ▼ or S
- **Boost:** SPACE (needs a full slipstream meter) · **Start / restart:** ENTER or click

## Layout

- `game/` — the playable static site. Open `game/index.html` in a desktop
  browser (any static server works, e.g. `python3 -m http.server` inside
  `game/`); it loads nothing from the network.
  - `game/js/road.js` — the circuit: segments, curves, hills, roadside, mini-map trace
  - `game/js/cars.js` — the five rivals, their rubber-band pace, contact and near misses
  - `game/js/slipstream.js` — the tow meter and the boost
  - `game/js/audio.js` — oscillator engine and bleeps, no audio files
  - `game/js/render.js` — backdrop, projected road, cars, HUD and screens
  - `game/js/main.js` — the loop: physics, laps, the race clock, staged scenes
- `main.ts` — the hand-in program (Node 22): copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game: title, mid-race, boost, finish.

## Run the hand-in locally

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
