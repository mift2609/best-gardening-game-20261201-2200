// SPDX-License-Identifier: MIT
// The year: four seasons, seven days each, and the day's weather. A season
// sets how fast everything grows; a crop planted in a season it thrives in
// grows half again as fast, one planted out of season grows slower, and in
// winter only the hardy carrot grows at all. Weather is rolled per day from
// the world's seeded random: rain waters every bed for free.

import { DAYS_PER_SEASON } from './config.js';

export const SEASONS = [
  { id: 'spring', name: 'Spring', short: 'SPR', growth: 1.2, sky: '#bfe6f2', grass: '#7cbf4e', note: 'Everything grows fast' },
  { id: 'summer', name: 'Summer', short: 'SUM', growth: 1.0, sky: '#a8dcf0', grass: '#8cc152', note: 'Tomato & pumpkin thrive' },
  { id: 'autumn', name: 'Autumn', short: 'AUT', growth: 0.9, sky: '#f2d8a0', grass: '#a8a04a', note: 'Carrot & lettuce thrive' },
  { id: 'winter', name: 'Winter', short: 'WIN', growth: 0.6, sky: '#cfd8e6', grass: '#8aa86a', note: 'Only carrot grows' },
];

/** Season of a 1-based day number. */
export function seasonForDay(day) {
  const index = Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length;
  return SEASONS[index];
}

/** Day within its season (1-based). */
export function dayInSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

/** Growth multiplier for a crop on a day of this season. */
export function growthRate(season, crop) {
  if (season.id === 'winter' && !crop.thrive.includes('winter')) return 0;
  const thrive = crop.thrive.includes(season.id);
  const outOfSeason = !thrive && season.id !== 'spring';
  return season.growth * (thrive ? 1.5 : outOfSeason ? 0.75 : 1);
}

export const WEATHERS = {
  sunny: { id: 'sunny', name: 'Sunny', drain: 1 },
  cloudy: { id: 'cloudy', name: 'Cloudy', drain: 0.6 },
  rainy: { id: 'rainy', name: 'Rainy', drain: 0 },
};

/** Roll the day's weather from the seeded random. */
export function rollWeather(random) {
  const r = random();
  if (r < 0.15) return WEATHERS.rainy;
  if (r < 0.35) return WEATHERS.cloudy;
  return WEATHERS.sunny;
}
