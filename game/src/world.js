// SPDX-License-Identifier: MIT
// The game's rules and state, with no drawing and no browser in it: the beds,
// the seed pouch and harvest basket, coins, the day and season, moisture that
// carries between days, and what happens when a day ends. step() advances one
// fixed step (animations and timers); endDay() grows the crops, drains the
// soil, rolls tomorrow's weather and market, and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or
// sound.

import { LAYOUT, MOISTURE, START_COINS, START_SEEDS, TOTAL_DAYS, WITHER_AFTER_DRY_DAYS } from './config.js';
import { CROPS, CROP_ORDER, stageFor } from './plants.js';
import { dayInSeason, growthRate, rollWeather, seasonForDay } from './seasons.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_SELL = 8;
export const EVENT_DAY = 16;
export const EVENT_YEAR = 32;
export const EVENT_WITHER = 64;
export const EVENT_ERROR = 128;

const PLOT_COUNT = LAYOUT.cols * LAYOUT.rows;

export function createWorld(random) {
  const plots = [];
  for (let index = 0; index < PLOT_COUNT; index += 1) {
    plots.push({ crop: null, growth: 0, moisture: 0, dryDays: 0, withered: false, waterAnim: 0, popAnim: 0 });
  }
  const state = {
    plots,
    seeds: { ...START_SEEDS },
    harvest: { carrot: 0, lettuce: 0, tomato: 0, pumpkin: 0 },
    coins: START_COINS,
    coinsEarned: 0,
    harvestedCount: 0,
    day: 1,
    weather: rollWeather(random),
    market: {},
    selectedCrop: 'carrot',
    tool: 'seed',
    message: '',
    messageTimer: 0,
    dayAnim: 0,
    elapsed: 0,
    over: false,
  };

  function rollMarket() {
    for (const id of CROP_ORDER) {
      const base = CROPS[id].sellPrice;
      state.market[id] = Math.max(1, Math.round(base * (0.8 + random() * 0.4)));
    }
  }

  function reset() {
    for (const plot of plots) {
      plot.crop = null;
      plot.growth = 0;
      plot.moisture = 0;
      plot.dryDays = 0;
      plot.withered = false;
      plot.waterAnim = 0;
      plot.popAnim = 0;
    }
    state.seeds = { ...START_SEEDS };
    state.harvest = { carrot: 0, lettuce: 0, tomato: 0, pumpkin: 0 };
    state.coins = START_COINS;
    state.coinsEarned = 0;
    state.harvestedCount = 0;
    state.day = 1;
    state.weather = rollWeather(random);
    rollMarket();
    state.selectedCrop = 'carrot';
    state.tool = 'seed';
    state.message = '';
    state.messageTimer = 0;
    state.dayAnim = 0;
    state.elapsed = 0;
    state.over = false;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 3;
  }

  function plotAt(index) {
    return plots[index] ?? null;
  }

  /** Plant the selected seed in an empty bed. */
  function plant(index) {
    const plot = plotAt(index);
    if (!plot || plot.crop) return EVENT_ERROR;
    const crop = CROPS[state.selectedCrop];
    if (state.seeds[crop.id] <= 0) {
      say(`No ${crop.name} seeds left — buy more!`);
      return EVENT_ERROR;
    }
    state.seeds[crop.id] -= 1;
    plot.crop = crop.id;
    plot.growth = 0;
    plot.dryDays = 0;
    plot.withered = false;
    plot.popAnim = 1;
    say(`Planted ${crop.name}.`);
    return EVENT_PLANT;
  }

  /** Water a bed: soil fills up and the can splashes. */
  function water(index) {
    const plot = plotAt(index);
    if (!plot) return EVENT_ERROR;
    plot.moisture = MOISTURE.watered;
    plot.waterAnim = 1;
    if (plot.crop && !plot.withered) plot.dryDays = 0;
    say(plot.crop ? `Watered the ${CROPS[plot.crop].name}.` : 'Watered the soil.');
    return EVENT_WATER;
  }

  /** Harvest a ripe crop into the basket. */
  function harvest(index) {
    const plot = plotAt(index);
    if (!plot || !plot.crop || plot.withered) return EVENT_ERROR;
    const crop = CROPS[plot.crop];
    if (stageFor(crop, plot.growth) < 4) {
      say(`The ${crop.name} is not ripe yet.`);
      return EVENT_ERROR;
    }
    state.harvest[crop.id] += 1;
    state.harvestedCount += 1;
    plot.crop = null;
    plot.growth = 0;
    plot.dryDays = 0;
    plot.popAnim = 1;
    say(`Harvested a ${crop.name}!`);
    return EVENT_HARVEST;
  }

  /** Clear a withered crop back to an empty bed. */
  function clear(index) {
    const plot = plotAt(index);
    if (!plot || !plot.withered) return EVENT_ERROR;
    plot.crop = null;
    plot.growth = 0;
    plot.dryDays = 0;
    plot.withered = false;
    plot.popAnim = 1;
    say('Cleared the withered plant.');
    return EVENT_PLANT;
  }

  /** The click on a bed: harvest if ripe, clear if withered, else the tool's job. */
  function actOnPlot(index) {
    const plot = plotAt(index);
    if (!plot) return 0;
    if (plot.withered) return clear(index);
    if (plot.crop) {
      const crop = CROPS[plot.crop];
      if (stageFor(crop, plot.growth) >= 4) return harvest(index);
    }
    if (state.tool === 'can') return water(index);
    return plant(index);
  }

  /** Buy one seed of the selected crop. */
  function buySeed(id) {
    const crop = CROPS[id];
    if (!crop) return EVENT_ERROR;
    if (state.coins < crop.seedCost) {
      say(`Not enough coins for ${crop.name} seeds.`);
      return EVENT_ERROR;
    }
    state.coins -= crop.seedCost;
    state.seeds[id] += 1;
    say(`Bought 1 ${crop.name} seed.`);
    return EVENT_PLANT;
  }

  /** Sell everything in the harvest basket at today's market prices. */
  function sellAll() {
    let total = 0;
    let count = 0;
    for (const id of CROP_ORDER) {
      const n = state.harvest[id];
      if (n > 0) {
        total += n * state.market[id];
        count += n;
        state.harvest[id] = 0;
      }
    }
    if (count === 0) {
      say('Nothing to sell yet — harvest something first!');
      return EVENT_ERROR;
    }
    state.coins += total;
    state.coinsEarned += total;
    say(`Sold ${count} harvest for ${total} coins!`);
    return EVENT_SELL;
  }

  /** End the day: crops grow on watered soil, soil dries, rain waters free. */
  function endDay() {
    if (state.over) return 0;
    const season = seasonForDay(state.day);
    const weather = state.weather;
    let events = EVENT_DAY;
    for (const plot of plots) {
      if (plot.crop && !plot.withered) {
        const crop = CROPS[plot.crop];
        if (plot.moisture > 0) {
          plot.growth += growthRate(season, crop);
          plot.dryDays = 0;
        } else {
          plot.dryDays += 1;
          if (plot.dryDays >= WITHER_AFTER_DRY_DAYS) {
            plot.withered = true;
            events |= EVENT_WITHER;
          }
        }
      }
      if (weather.id === 'rainy') plot.moisture = Math.min(100, plot.moisture + MOISTURE.rainAdd);
      else plot.moisture = Math.max(0, plot.moisture - MOISTURE.dailyDrain * weather.drain);
    }
    state.day += 1;
    state.dayAnim = 1;
    if (state.day > TOTAL_DAYS) {
      state.over = true;
      events |= EVENT_YEAR;
      say('The year is over!');
    } else {
      state.weather = rollWeather(random);
      rollMarket();
      const next = seasonForDay(state.day);
      say(
        next.id !== season.id
          ? `Day ${state.day} — ${next.name} begins! ${next.note}.`
          : `Day ${state.day} — ${state.weather.name.toLowerCase()} ${next.name.toLowerCase()} day.`,
      );
    }
    return events;
  }

  /** One fixed step: decay the little animations and the message timer. */
  function step(dt) {
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);
    if (state.dayAnim > 0) state.dayAnim = Math.max(0, state.dayAnim - dt * 1.4);
    for (const plot of plots) {
      if (plot.waterAnim > 0) plot.waterAnim = Math.max(0, plot.waterAnim - dt * 1.8);
      if (plot.popAnim > 0) plot.popAnim = Math.max(0, plot.popAnim - dt * 2.2);
    }
  }

  function season() {
    return seasonForDay(Math.min(state.day, TOTAL_DAYS));
  }

  function dayInSeasonNow() {
    return dayInSeason(Math.min(state.day, TOTAL_DAYS));
  }

  reset();
  return {
    state,
    reset,
    step,
    plant,
    water,
    harvest,
    clear,
    actOnPlot,
    buySeed,
    sellAll,
    endDay,
    season,
    dayInSeasonNow,
  };
}
