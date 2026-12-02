// SPDX-License-Identifier: MIT
// The screenshot scenes behind ?shot=start|play|autumn|end. Each one plays
// the real rules forward from a fresh world, steered by a simple auto-farmer
// (plant the seed pouch into empty beds, water dry beds, harvest what is
// ripe, sell the basket), so the frame is what a real game looks like and the
// same seed always gives the same frame. The play scene is the cover: beds at
// several growth stages, a watering can in hand, both inventories full, and
// the season calendar on screen.

import { CROP_ORDER } from './plants.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_YEAR } from './world.js';

/** Plant the seed pouch into empty beds and water the dry ones. */
function plantAndWater(world) {
  const state = world.state;
  for (let index = 0; index < state.plots.length; index += 1) {
    const plot = state.plots[index];
    if (plot.withered) world.clear(index);
  }
  for (let index = 0; index < state.plots.length; index += 1) {
    const plot = state.plots[index];
    if (!plot.crop) {
      const id = CROP_ORDER[index % CROP_ORDER.length];
      state.selectedCrop = id;
      if (state.seeds[id] <= 0) world.buySeed(id);
      world.plant(index);
    }
  }
  for (let index = 0; index < state.plots.length; index += 1) {
    const plot = state.plots[index];
    if (plot.crop && plot.moisture < 60) world.water(index);
  }
}

/** One day of auto-farming: plant, water, harvest, then end the day. */
function farmDay(world, sell = true) {
  const state = world.state;
  plantAndWater(world);
  for (let index = 0; index < state.plots.length; index += 1) world.harvest(index);
  if (sell && state.harvest.carrot + state.harvest.lettuce + state.harvest.tomato + state.harvest.pumpkin >= 4) world.sellAll();
  return world.endDay();
}

/** The play cover, staged by hand so every stage shows at once. */
function stagePlay(world) {
  const state = world.state;
  const plantRow = (cropId, cols) => {
    state.selectedCrop = cropId;
    for (const col of cols) {
      const index = col;
      if (state.seeds[cropId] <= 0) world.buySeed(cropId);
      world.plant(index);
    }
  };
  // Day 1 (spring): carrots, lettuce, tomatoes and a pumpkin go in.
  plantRow('carrot', [0, 1, 2]);
  plantRow('lettuce', [3, 4, 5]);
  plantRow('tomato', [6, 7]);
  plantRow('pumpkin', [8, 9]);
  for (let i = 0; i < 10; i += 1) world.water(i);
  world.endDay();
  // Day 2: water everything again so nothing dries out.
  for (let i = 0; i < 10; i += 1) world.water(i);
  world.endDay();
  // Day 3: a late tomato in the last bed (one watered day = a sprout),
  // and the ripe carrots and lettuce harvested into the basket, then
  // replanted so no bed sits empty.
  state.selectedCrop = 'tomato';
  if (state.seeds.tomato <= 0) world.buySeed('tomato');
  world.plant(11);
  for (let i = 0; i < 12; i += 1) world.water(i);
  world.endDay();
  world.harvest(0);
  world.harvest(3);
  state.selectedCrop = 'carrot';
  if (state.seeds.carrot <= 0) world.buySeed('carrot');
  world.plant(0);
  state.selectedCrop = 'lettuce';
  if (state.seeds.lettuce <= 0) world.buySeed('lettuce');
  world.plant(3);
  world.water(0);
  world.water(3);
  // A few seeds left in the pouch, bought with the year's coins.
  world.buySeed('carrot');
  world.buySeed('lettuce');
  world.buySeed('tomato');
  state.tool = 'can';
  state.message = 'Day 4 — the garden is growing!';
  state.messageTimer = 3;
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (start, play, autumn or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'autumn' && name !== 'end') {
    // Title over a grown garden, so the start shot is a garden, not bare soil.
    stagePlay(world);
    return { screen: SCREEN_TITLE, best: 128 };
  }
  if (name === 'play') return stagePlay(world);
  const days = name === 'end' ? 28 : 16;
  for (let day = 0; day < days; day += 1) {
    // The last day keeps its harvest in the basket instead of selling it.
    if (farmDay(world, day < days - 1) & EVENT_YEAR) break;
  }
  if (name === 'autumn') {
    // Fresh seeds in the beds the last harvest emptied, and a full pouch.
    plantAndWater(world);
    world.buySeed('carrot');
    world.buySeed('carrot');
    world.buySeed('lettuce');
    world.buySeed('tomato');
    world.buySeed('pumpkin');
  }
  world.state.tool = 'can';
  world.state.message = name === 'end' ? 'The year is over!' : 'Day 17 — autumn colours!';
  world.state.messageTimer = 3;
  if (name === 'end') return { screen: SCREEN_OVER, best: world.state.coinsEarned };
  return { screen: SCREEN_PLAY, best: world.state.coinsEarned };
}
