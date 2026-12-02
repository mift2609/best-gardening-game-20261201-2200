[![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/mift2609/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/mift2609/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

# Sunny Patch — a gardening game

A complete gardening game built for the [make.fun bounty "Make the best gardening game"](https://make.fun/bounty/best-gardening-game-20261201-2200).

Plant seeds, water the beds, harvest ripe crops and sell them across four
seasons — 28 days, one golden year. Carrots are quick, pumpkins pay big, rain
waters for free, and every season rewards different crops.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server — `node serve.ts` works). No build step, no network requests,
no libraries: plain canvas JavaScript.

- **Click a bed** to plant the selected seed, water it, or harvest a ripe crop.
- **1–4** pick a seed (carrot, lettuce, tomato, pumpkin); click a seed card to
  pick it, or its `+Nc` button to buy one more seed.
- **W** toggles the watering can. Watered soil grows crops; dry soil for two
  days withers them.
- **S** sells everything in the harvest basket at today's market prices.
- **Enter / N** ends the day. **P** pauses. **Space** starts / restarts.

## The garden

- 12 beds, 4 original crops, each with 5 visible growth stages (seed, sprout,
  growing, mature, ready) plus a withered state.
- Moisture carries between days; rain waters every bed for free.
- Seasons change growth: spring is fast for everything, summer favours tomato
  and pumpkin, autumn favours carrot and lettuce, and in winter only the hardy
  carrot grows.
- Market prices drift every day, so selling at the right time matters.

## Files

- `game/index.html` — the page, canvas only.
- `game/src/config.js` — tuning, palette, layout.
- `game/src/plants.js` — the four crops and their growth stages.
- `game/src/seasons.js` — seasons, growth rates, weather.
- `game/src/world.js` — rules and state: planting, watering, harvest, market, days.
- `game/src/render.js` — all canvas drawing: beds, crops, gardener, HUD.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/audio.js` — synthesised WebAudio sounds, no files.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|autumn|end`).
- `game/src/main.js` — boot and the game loop.
- `game/src/random.js` — seeded random for repeatable weather and markets.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` (see `vendor/makefun-game.ts`).
- `screenshots/` — real renders of the game's own code.

## License

MIT — see [LICENSE](LICENSE).
