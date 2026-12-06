# Vesper Expanse

A deep-survey space exploration game: fly the survey ship *Kestrel* through sector Vesper-9, chart planets and wrecks, recover four beacon shards, and reach the Rift Gate before the sector collapses. Keyboard and mouse, plain canvas, no network and no build step.

## Run it

Serve the folder and open it in a desktop browser:

```sh
node serve.ts
```

Then open http://localhost:8080.

`?seed=N` picks a sector; `?shot=start|play|scan|gate|end` frames the screenshot scenes.

## How it plays

| Input | Action |
| --- | --- |
| WASD / arrows | thrust and turn |
| Shift | boost burn (drinks fuel) |
| E or left mouse | hold to survey a body, extract a beacon shard |
| Space or right mouse | pulse, shoving wardens away |
| P | pause |
| R | fly again after a run |

Hull and fuel are finite. Gas giants and ice worlds refill the tanks when surveyed. Wardens patrol the beacons; taking a shard wakes them.

## Layout

- `game/` — the static game (`index.html` and ES modules under `src/`)
- `screenshots/` — four frames of the real game
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged
