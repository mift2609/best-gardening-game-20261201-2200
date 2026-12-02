// SPDX-License-Identifier: MIT
// Keyboard and pointer input. Held keys give a steering direction for the
// gardener; one-shot presses (start, pause, end day, sell, tool and seed
// picks) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. Pointer clicks
// are translated to logical coordinates and reported with what they hit:
// a bed, a seed card's buy button, the sell button, a tool button, or the
// end-day button.

import { LAYOUT, plotRect } from './config.js';
import { CROP_ORDER } from './plants.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_END_DAY = 4;
export const ACTION_SELL = 8;
export const ACTION_TOOL = 16;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const END_DAY = new Set(['KeyN']);
const SELL = new Set(['KeyS']);
const TOOL = new Set(['KeyW']);
const SEED_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };

export function createInput(canvas, toLogical) {
  let actions = 0;
  let seedPick = -1;
  let pointer = { x: 0, y: 0, inside: false };
  let clicked = null;
  let pointerDown = false;

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (END_DAY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_END_DAY;
    } else if (SELL.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SELL;
    } else if (TOOL.has(event.code)) {
      if (!event.repeat) actions |= ACTION_TOOL;
    } else if (event.code in SEED_KEYS) {
      if (!event.repeat) seedPick = SEED_KEYS[event.code];
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    pointerDown = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    pointer = { x: p.x, y: p.y, inside: p.x >= 0 && p.x <= 1280 && p.y >= 0 && p.y <= 720 };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
    pointerDown = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    pointer = { x: p.x, y: p.y, inside: true };
    pointerDown = true;
    clicked = { x: p.x, y: p.y };
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  function hitRect(rect, x, y) {
    return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  /** What the last click hit, given the current button rects from the renderer. */
  function takeClick(rects) {
    if (!clicked || !rects) return null;
    const { x, y } = clicked;
    clicked = null;
    if (hitRect(rects.endRect, x, y)) return { kind: 'endDay' };
    if (hitRect(rects.sellRect, x, y)) return { kind: 'sell' };
    for (const tool of rects.toolRects ?? []) {
      if (hitRect(tool, x, y)) return { kind: 'tool', id: tool.id };
    }
    for (const card of rects.cardRects ?? []) {
      if (hitRect(card.buy, x, y)) return { kind: 'buy', id: card.id };
      if (hitRect(card, x, y)) return { kind: 'seed', id: card.id };
    }
    for (let index = 0; index < LAYOUT.cols * LAYOUT.rows; index += 1) {
      const r = plotRect(index % LAYOUT.cols, Math.floor(index / LAYOUT.cols));
      if (hitRect(r, x, y)) return { kind: 'plot', index };
    }
    return { kind: 'confirm' };
  }

  return {
    pointer() { return pointer; },
    pointerDown() { return pointerDown; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeSeedPick() {
      const pick = seedPick;
      seedPick = -1;
      return pick;
    },
    takeClick,
  };
}
