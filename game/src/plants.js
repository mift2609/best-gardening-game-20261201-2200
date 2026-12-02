// SPDX-License-Identifier: MIT
// The crops. Each crop is one row in the seed pouch: what it costs, how many
// watered days it needs to ripen, what a harvest sells for, and which seasons
// it thrives in. Growth stages are fractions of `daysToGrow`: seed, sprout,
// growing, mature, harvestable. Nothing here draws or reads input.

export const CROPS = {
  carrot: {
    id: 'carrot',
    name: 'Sunny Carrot',
    short: 'Carrot',
    seedCost: 2,
    daysToGrow: 2,
    sellPrice: 6,
    leaf: '#5da83c',
    fruit: '#e8722a',
    fruitDark: '#c85a17',
    thrive: ['spring', 'autumn', 'winter'],
    blurb: 'Quick and hardy. Grows in every season.',
  },
  lettuce: {
    id: 'lettuce',
    name: 'Moon Lettuce',
    short: 'Lettuce',
    seedCost: 3,
    daysToGrow: 2,
    sellPrice: 8,
    leaf: '#8fce5a',
    fruit: '#c9e88a',
    fruitDark: '#7fb844',
    thrive: ['spring', 'autumn'],
    blurb: 'Fast leaves. Loves cool spring and autumn.',
  },
  tomato: {
    id: 'tomato',
    name: 'Ruby Tomato',
    short: 'Tomato',
    seedCost: 5,
    daysToGrow: 4,
    sellPrice: 16,
    leaf: '#3f8f3a',
    fruit: '#e33e2b',
    fruitDark: '#b32a1c',
    thrive: ['summer'],
    blurb: 'Slow, juicy, worth the wait in summer.',
  },
  pumpkin: {
    id: 'pumpkin',
    name: 'Golden Pumpkin',
    short: 'Pumpkin',
    seedCost: 8,
    daysToGrow: 6,
    sellPrice: 30,
    leaf: '#4a8f35',
    fruit: '#f2a007',
    fruitDark: '#d18304',
    thrive: ['summer'],
    blurb: 'The long bet. Six days for a golden payout.',
  },
};

export const CROP_ORDER = ['carrot', 'lettuce', 'tomato', 'pumpkin'];

/** Growth stage of a crop: 0 seed, 1 sprout, 2 growing, 3 mature, 4 harvestable. */
export function stageFor(crop, growth) {
  const f = growth / crop.daysToGrow;
  if (f >= 1) return 4;
  if (f >= 0.66) return 3;
  if (f >= 0.33) return 2;
  if (f > 0) return 1;
  return 0;
}

export const STAGE_NAMES = ['Seed', 'Sprout', 'Growing', 'Mature', 'Ready!'];
