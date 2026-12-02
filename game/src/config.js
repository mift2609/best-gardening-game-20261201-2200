// SPDX-License-Identifier: MIT
// Sunny Patch — every tuning number, colour and layout rect in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Layout of the single screen: top bar, left panel, garden beds, bottom bar. */
export const LAYOUT = {
  topBar: 64,
  leftPanel: 264,
  bottomBar: 56,
  gardenX: 280,
  gardenY: 76,
  gardenW: 984,
  gardenH: 580,
  cols: 4,
  rows: 3,
  gap: 10,
};

/** Plot rectangle (logical pixels) for column `col`, row `row` (0-based). */
export function plotRect(col, row) {
  const { gardenX, gardenY, gardenW, gardenH, cols, rows, gap } = LAYOUT;
  const w = (gardenW - gap * (cols - 1)) / cols;
  const h = (gardenH - gap * (rows - 1)) / rows;
  return { x: gardenX + col * (w + gap), y: gardenY + row * (h + gap), w, h };
}

/** The garden year: 4 seasons, 7 days each. */
export const DAYS_PER_SEASON = 7;
export const SEASON_COUNT = 4;
export const TOTAL_DAYS = DAYS_PER_SEASON * SEASON_COUNT;

/** Coins the gardener starts with, and the starting seed pouch. */
export const START_COINS = 30;
export const START_SEEDS = { carrot: 4, lettuce: 3, tomato: 2, pumpkin: 1 };

/** Moisture: watering fills a bed; each day drains this much (rain adds instead). */
export const MOISTURE = { watered: 100, dailyDrain: 30, rainAdd: 60 };
/** A planted crop with no moisture for this many days in a row withers. */
export const WITHER_AFTER_DRY_DAYS = 2;

/** Where the best year total is kept between visits (this browser only). */
export const BEST_KEY = 'sunny-patch.best-coins';

export const PALETTE = {
  backdrop: '#1d2b1a',
  skyTop: '#bfe6f2',
  skyBottom: '#e8f6d8',
  grass: '#7cbf4e',
  grassDark: '#68a83e',
  path: '#d9c08a',
  fence: '#8a6b46',
  soil: '#6b4a2f',
  soilDry: '#8a6a48',
  soilWet: '#4e3421',
  bedEdge: '#54371f',
  panel: '#fff8e6',
  panelEdge: '#d9c08a',
  card: '#fffdf4',
  cardEdge: '#cbb37a',
  selected: '#2f7d32',
  text: '#2c2417',
  muted: '#7a6a52',
  coin: '#f2b705',
  water: '#3fa7d6',
  title: '#2f6b2a',
  danger: '#c0392b',
  good: '#2e7d32',
  shadow: 'rgba(0,0,0,0.18)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
