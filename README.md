# Duskline GP

A pseudo-3D sunset circuit racer, built for the make.fun bounty
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Robekk/makefun-best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Robekk/makefun-best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

## The game

Three laps of the Ember Coast Circuit at sundown, against five rival cars
who do not intend to let you past. The circuit climbs the Kestrel Rise,
falls through the Drop — a hard downhill left that throws the car wide if
you carry your speed in — and comes home along the harbour.

The move that wins it is the **slipstream**. Sit in a rival's tow and the
draft gauge fills; once it is full, SPACE spends it all on a boost burst
that stretches the car's top speed until the gauge runs dry. Slip past a
rival with inches to spare and the near-miss combo pays out points. Touch
one and you spin.

- **Steer:** ◀ ▶ or A / D · **Accelerate:** ▲ or W · **Brake:** ▼ or S
- **Boost:** SPACE (needs a full slipstream gauge) · **Start / restart:** ENTER or click

## Layout

- `game/` — the playable static site; open `game/index.html` in a desktop
  browser (any static server works). It loads nothing from the network.
  - `game/js/track.js` — the Ember Coast circuit: segments, bends, climbs, roadside
  - `game/js/field.js` — the five rivals, their rubber-band pace and the running order
  - `game/js/draft.js` — the slipstream gauge and the boost it buys
  - `game/js/sound.js` — a WebAudio engine note and effects, no audio files
  - `game/js/draw.js` — sky, projected road, cars, instruments and screens
  - `game/js/race.js` — the race itself: states, physics, input, staged scenes
- `main.ts` — the hand-in program (Node 22): stages `game/` and
  `screenshots/` into the output directory and writes `dossier.json` with
  `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game: title, mid-race, boost, finish.

## Run the hand-in locally

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
