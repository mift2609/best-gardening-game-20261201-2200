// SPDX-License-Identifier: MIT
// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Flat shapes and canvas text: the beds are
// the hero, the watering-can gardener follows the pointer, and every panel
// stays out of the garden's way. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.

import { FIELD, FONT, LAYOUT, PALETTE, TOTAL_DAYS, plotRect } from './config.js';
import { CROP_ORDER, CROPS, STAGE_NAMES, stageFor } from './plants.js';
import { SEASONS, dayInSeason } from './seasons.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, line: 32, bottom: 76 };
const LEFT_X = 8;
const LEFT_W = LAYOUT.leftPanel - 16;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const coinsLabel = cachedLabel('Coins ');
  const dayLabel = cachedLabel('Day ');
  const finalLabel = cachedLabel('Coins earned ');
  const bestLabel = cachedLabel('Best year ');
  const harvestLabel = cachedLabel('Harvests ');
  let lastPointer = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = size + (bold ? 'b' : '');
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Convert a client (mouse) position to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
    };
  }

  function drawBackdrop(season) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, season.sky);
    grad.addColorStop(0.45, '#eef7dc');
    grad.addColorStop(0.45, season.grass);
    grad.addColorStop(1, season.grass);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun and drifting clouds.
    context.fillStyle = '#ffd94d';
    context.beginPath();
    context.arc(1180, 46, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[180, 40, 1], [640, 30, 0.7], [980, 52, 0.85]]) {
      context.beginPath();
      context.arc(cx, cy, 16 * s, 0, Math.PI * 2);
      context.arc(cx + 18 * s, cy - 6 * s, 13 * s, 0, Math.PI * 2);
      context.arc(cx + 36 * s, cy, 15 * s, 0, Math.PI * 2);
      context.fill();
    }
    // Path down the middle of the garden and a wooden fence at the back.
    context.fillStyle = PALETTE.path;
    context.fillRect(LAYOUT.gardenX + LAYOUT.gardenW / 2 - 14, LAYOUT.gardenY - 8, 28, LAYOUT.gardenH + 8);
    context.fillStyle = PALETTE.fence;
    context.fillRect(LAYOUT.gardenX, LAYOUT.gardenY - 14, LAYOUT.gardenW, 8);
    for (let x = LAYOUT.gardenX; x < LAYOUT.gardenX + LAYOUT.gardenW; x += 46) {
      context.fillRect(x, LAYOUT.gardenY - 26, 8, 26);
    }
  }

  /** One crop, drawn at (x, y) — the soil line under it — at the given scale. */
  function drawCrop(crop, stage, x, y, s, withered) {
    context.save();
    context.translate(x, y);
    context.scale(s, s);
    if (withered) {
      context.strokeStyle = '#8a6a35';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(0, 0);
      context.quadraticCurveTo(-14, -18, -26, -8);
      context.moveTo(0, 0);
      context.quadraticCurveTo(12, -22, 26, -10);
      context.stroke();
      context.fillStyle = '#a8842f';
      context.beginPath();
      context.arc(-26, -8, 6, 0, Math.PI * 2);
      context.arc(26, -10, 6, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    if (stage === 0) {
      context.fillStyle = crop.fruitDark;
      context.beginPath();
      context.arc(-8, -3, 3, 0, Math.PI * 2);
      context.arc(6, -4, 3, 0, Math.PI * 2);
      context.arc(0, -1, 3, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    const leaf = crop.leaf;
    // Stem and leaves, bigger with each stage.
    const h = stage === 1 ? 14 : stage === 2 ? 26 : 38;
    context.strokeStyle = leaf;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -h);
    context.stroke();
    context.fillStyle = leaf;
    for (const dir of [-1, 1]) {
      context.beginPath();
      context.ellipse(dir * 12, -h * 0.55, 13, 6, dir * 0.5, 0, Math.PI * 2);
      context.fill();
      if (stage >= 2) {
        context.beginPath();
        context.ellipse(dir * 15, -h * 0.85, 15, 7, dir * 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (stage === 1) {
      context.beginPath();
      context.ellipse(-7, -h, 8, 4, -0.5, 0, Math.PI * 2);
      context.ellipse(7, -h, 8, 4, 0.5, 0, Math.PI * 2);
      context.fill();
    }
    if (stage >= 3) {
      // Fruit: tomato and pumpkin hang big, carrot shows its orange top, lettuce a pale heart.
      const r = stage === 4 ? 13 : 9;
      const fy = stage === 4 ? -h - 6 : -h * 0.6;
      if (crop.id === 'carrot') {
        context.fillStyle = crop.fruit;
        context.beginPath();
        context.moveTo(-8, -h + 4);
        context.lineTo(8, -h + 4);
        context.lineTo(0, -h + 22);
        context.closePath();
        context.fill();
      } else if (crop.id === 'lettuce') {
        context.fillStyle = crop.fruit;
        context.beginPath();
        context.arc(0, -h * 0.55, r, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = crop.fruitDark;
        context.beginPath();
        context.arc(0, -h * 0.55, r * 0.55, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = crop.fruit;
        context.beginPath();
        context.arc(-7, fy, r, 0, Math.PI * 2);
        context.arc(8, fy + 4, r * 0.9, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = crop.fruitDark;
        context.beginPath();
        context.arc(-10, fy - 3, 3, 0, Math.PI * 2);
        context.arc(5, fy + 1, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (stage === 4) {
      // Ripe glow: a golden ring so a ready crop reads at a glance.
      context.strokeStyle = '#ffd94d';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, -h * 0.55, 34, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffd94d';
      for (const [sx, sy] of [[-30, -34], [30, -40], [26, -6]]) {
        context.beginPath();
        context.moveTo(sx, sy - 6);
        context.lineTo(sx + 2, sy);
        context.lineTo(sx + 6, sy);
        context.lineTo(sx + 2, sy + 2);
        context.lineTo(sx, sy + 6);
        context.lineTo(sx - 2, sy + 2);
        context.lineTo(sx - 6, sy);
        context.lineTo(sx - 2, sy);
        context.closePath();
        context.fill();
      }
    }
    context.restore();
  }

  function drawBed(plot, index, hoverIndex) {
    const col = index % LAYOUT.cols;
    const row = Math.floor(index / LAYOUT.cols);
    const r = plotRect(col, row);
    const wet = plot.moisture > 0;
    context.fillStyle = PALETTE.bedEdge;
    roundRect(context, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
    context.fill();
    context.fillStyle = wet ? PALETTE.soilWet : PALETTE.soilDry;
    roundRect(context, r.x, r.y, r.w, r.h, 10);
    context.fill();
    // Furrows.
    context.strokeStyle = 'rgba(0,0,0,0.15)';
    context.lineWidth = 3;
    for (let i = 1; i < 4; i += 1) {
      context.beginPath();
      context.moveTo(r.x + 10, r.y + (r.h / 4) * i);
      context.lineTo(r.x + r.w - 10, r.y + (r.h / 4) * i);
      context.stroke();
    }
    if (plot.crop) {
      const crop = CROPS[plot.crop];
      const stage = stageFor(crop, plot.growth);
      const pop = 1 + plot.popAnim * 0.25;
      drawCrop(crop, stage, r.x + r.w / 2, r.y + r.h - 34, 1.15 * pop, plot.withered);
      context.textBaseline = 'top';
      if (plot.withered) text('Withered — click to clear', r.x + r.w / 2, r.y + 8, 15, '#ffd9d0', 'center', true);
      else if (stage === 4) text('Ready to harvest!', r.x + r.w / 2, r.y + 8, 16, '#ffe14d', 'center', true);
      else text(`${crop.short} · ${STAGE_NAMES[stage]}`, r.x + r.w / 2, r.y + 8, 15, '#f5ead2', 'center', true);
      if (!plot.withered && plot.moisture <= 0 && stage < 4) {
        text('Dry! Needs water', r.x + r.w / 2, r.y + 26, 13, '#ffb74d', 'center', true);
      }
    } else {
      context.textBaseline = 'top';
      text('Empty bed', r.x + r.w / 2, r.y + r.h / 2 - 10, 16, 'rgba(245,234,210,0.75)', 'center', true);
    }
    // Moisture bar along the bed's bottom edge.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(context, r.x + 12, r.y + r.h - 14, r.w - 24, 7, 3);
    context.fill();
    context.fillStyle = PALETTE.water;
    if (plot.moisture > 0) {
      roundRect(context, r.x + 12, r.y + r.h - 14, (r.w - 24) * (plot.moisture / 100), 7, 3);
      context.fill();
    }
    if (plot.waterAnim > 0) {
      // Splashing drops while the can is pouring.
      context.fillStyle = `rgba(63,167,214,${plot.waterAnim})`;
      for (let i = 0; i < 6; i += 1) {
        const dx = ((i * 37) % 90) - 45;
        const dy = -((plot.waterAnim * 60 + i * 13) % 70);
        context.beginPath();
        context.arc(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (hoverIndex === index) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      roundRect(context, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
      context.stroke();
    }
  }

  /** The little gardener, standing where the pointer is, can in hand. */
  function drawGardener(tool, watering) {
    if (!lastPointer.inside) return;
    const x = Math.min(Math.max(lastPointer.x, LAYOUT.gardenX + 30), LAYOUT.gardenX + LAYOUT.gardenW - 30);
    const y = Math.min(Math.max(lastPointer.y, LAYOUT.gardenY + 40), LAYOUT.gardenY + LAYOUT.gardenH - 10);
    context.save();
    context.translate(x, y);
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(0, 4, 22, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Legs and green overalls.
    context.fillStyle = '#3f7d3a';
    context.fillRect(-11, -26, 9, 28);
    context.fillRect(2, -26, 9, 28);
    context.fillStyle = '#5da83c';
    context.fillRect(-13, -44, 26, 20);
    // Head and straw hat.
    context.fillStyle = '#f2c89b';
    context.beginPath();
    context.arc(0, -54, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2d06b';
    context.beginPath();
    context.ellipse(0, -62, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(-9, -72, 18, 11);
    // Watering can in hand, tilted while pouring.
    context.save();
    context.translate(20, -34);
    context.rotate(watering ? -0.5 : -0.15);
    context.fillStyle = '#3fa7d6';
    roundRect(context, -12, -10, 24, 20, 4);
    context.fill();
    context.fillStyle = '#2b7ea6';
    context.fillRect(-16, -14, 6, 6);
    context.beginPath();
    context.moveTo(12, -6);
    context.lineTo(26, -16);
    context.lineTo(28, -10);
    context.lineTo(12, 2);
    context.closePath();
    context.fill();
    context.restore();
    if (watering) {
      context.fillStyle = 'rgba(63,167,214,0.9)';
      for (let i = 0; i < 5; i += 1) {
        context.beginPath();
        context.arc(46 + i * 3, -30 + i * 12, 3.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    // A seed pouch when the seed tool is picked.
    if (tool === 'seed') {
      context.fillStyle = '#d9c08a';
      roundRect(context, -30, -40, 14, 18, 3);
      context.fill();
      context.fillStyle = '#8a6a35';
      context.beginPath();
      context.arc(-23, -34, 3, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawTopBar(state, season, dayInSeasonNow, dayShown) {
    context.fillStyle = 'rgba(255,248,230,0.96)';
    roundRect(context, 8, 8, FIELD.width - 16, 52, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(context, 8, 8, FIELD.width - 16, 52, 12);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text('SUNNY PATCH', 20, 41, 22, PALETTE.title, 'left', true);
    // Coins.
    context.fillStyle = PALETTE.coin;
    context.beginPath();
    context.arc(205, 34, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#a67c00';
    context.beginPath();
    context.arc(205, 34, 6, 0, Math.PI * 2);
    context.fill();
    text(coinsLabel(state.coins), 223, 41, 22, PALETTE.text, 'left', true);
    // Season calendar: four chips, seven day-dots each, current season lit.
    const chipW = 96;
    const chipX0 = 330;
    for (let i = 0; i < SEASONS.length; i += 1) {
      const s = SEASONS[i];
      const x = chipX0 + i * (chipW + 8);
      const current = s.id === season.id;
      context.fillStyle = current ? '#e6f4d7' : '#f4eedd';
      roundRect(context, x, 14, chipW, 40, 8);
      context.fill();
      context.strokeStyle = current ? PALETTE.selected : '#d9c8a3';
      context.lineWidth = current ? 3 : 1.5;
      roundRect(context, x, 14, chipW, 40, 8);
      context.stroke();
      text(s.short, x + 12, 32, 15, current ? PALETTE.selected : PALETTE.muted, 'left', true);
      for (let d = 0; d < 7; d += 1) {
        const filled = current ? d < dayInSeasonNow : seasonIndex(state.day) > i;
        context.fillStyle = filled ? (current ? PALETTE.selected : '#b9a06a') : '#ddd2b8';
        context.beginPath();
        context.arc(x + 14 + d * 11, 45, 3.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    text(dayLabel(dayShown) + ' / 28', 752, 41, 20, PALETTE.text, 'left', true);
    // Weather today.
    const wx = 880;
    if (state.weather.id === 'sunny') {
      context.fillStyle = '#ffd94d';
      context.beginPath();
      context.arc(wx, 34, 11, 0, Math.PI * 2);
      context.fill();
    } else if (state.weather.id === 'cloudy') {
      context.fillStyle = '#9aa5b1';
      context.beginPath();
      context.arc(wx - 6, 34, 9, 0, Math.PI * 2);
      context.arc(wx + 6, 32, 11, 0, Math.PI * 2);
      context.arc(wx + 14, 36, 8, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = '#7d8ea3';
      context.beginPath();
      context.arc(wx - 6, 30, 9, 0, Math.PI * 2);
      context.arc(wx + 6, 28, 11, 0, Math.PI * 2);
      context.arc(wx + 14, 32, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.water;
      for (let i = 0; i < 3; i += 1) {
        context.beginPath();
        context.arc(wx - 4 + i * 9, 44, 2.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    text(state.weather.name, wx + 22, 41, 18, PALETTE.text, 'left');
    // Season tip, right-aligned.
    text(season.note, FIELD.width - 24, 40, 15, PALETTE.muted, 'right');
  }

  function seasonIndex(day) {
    return Math.min(3, Math.floor((Math.min(day, 28) - 1) / 7));
  }

  function drawSeedCard(state, id, y) {
    const crop = CROPS[id];
    const selected = state.selectedCrop === id;
    context.fillStyle = selected ? '#e6f4d7' : PALETTE.card;
    roundRect(context, LEFT_X, y, LEFT_W, 72, 10);
    context.fill();
    context.strokeStyle = selected ? PALETTE.selected : PALETTE.cardEdge;
    context.lineWidth = selected ? 3 : 1.5;
    roundRect(context, LEFT_X, y, LEFT_W, 72, 10);
    context.stroke();
    // Little plant preview.
    drawCrop(crop, 3, LEFT_X + 30, y + 58, 0.62, false);
    context.textBaseline = 'alphabetic';
    text(crop.short, LEFT_X + 58, y + 24, 18, PALETTE.text, 'left', true);
    text(`${crop.daysToGrow}d · sells ${state.market[id] ?? crop.sellPrice}c`, LEFT_X + 58, y + 44, 14, PALETTE.muted, 'left');
    text(crop.thrive.map((s) => s.slice(0, 3)).join('/'), LEFT_X + 58, y + 62, 13, PALETTE.good, 'left');
    // Seed count, top right, above the buy button.
    text(`x${state.seeds[id]}`, LEFT_X + LEFT_W - 12, y + 26, 20, PALETTE.text, 'right', true);
    context.fillStyle = state.coins >= crop.seedCost ? '#2f7d32' : '#b0a58c';
    roundRect(context, LEFT_X + LEFT_W - 58, y + 38, 50, 26, 6);
    context.fill();
    text(`+${crop.seedCost}c`, LEFT_X + LEFT_W - 33, y + 56, 14, '#ffffff', 'center', true);
    return { x: LEFT_X, y, w: LEFT_W, h: 72, buy: { x: LEFT_X + LEFT_W - 58, y: y + 38, w: 50, h: 26 } };
  }

  function drawLeftPanel(state) {
    context.fillStyle = 'rgba(255,248,230,0.94)';
    roundRect(context, LEFT_X, 68, LEFT_W, 588, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(context, LEFT_X, 68, LEFT_W, 588, 12);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text('SEED POUCH  (click or keys 1-4)', LEFT_X + 12, 94, 15, PALETTE.muted, 'left', true);
    const cardRects = [];
    let y = 102;
    for (const id of CROP_ORDER) {
      cardRects.push({ id, ...drawSeedCard(state, id, y) });
      y += 80;
    }
    // Harvest basket.
    text('HARVEST BASKET', LEFT_X + 12, y + 6, 15, PALETTE.muted, 'left', true);
    let hy = y + 16;
    const basket = [];
    for (const id of CROP_ORDER) {
      const crop = CROPS[id];
      context.fillStyle = crop.fruit;
      context.beginPath();
      context.arc(LEFT_X + 22, hy + 10, 8, 0, Math.PI * 2);
      context.fill();
      text(`${crop.short}: ${state.harvest[id]}`, LEFT_X + 38, hy + 16, 17, PALETTE.text, 'left');
      basket.push({ id, count: state.harvest[id] });
      hy += 24;
    }
    // Sell all button.
    const anyHarvest = CROP_ORDER.some((id) => state.harvest[id] > 0);
    context.fillStyle = anyHarvest ? PALETTE.coin : '#cfc4a8';
    roundRect(context, LEFT_X, hy + 6, LEFT_W, 40, 8);
    context.fill();
    text(anyHarvest ? 'SELL ALL  (S)' : 'SELL ALL  (S)', LEFT_X + LEFT_W / 2, hy + 33, 19, anyHarvest ? '#5a4300' : '#8a7f66', 'center', true);
    const sellRect = { x: LEFT_X, y: hy + 6, w: LEFT_W, h: 40 };
    // Tool row.
    const ty = hy + 58;
    text('TOOL  (W toggles)', LEFT_X + 12, ty, 15, PALETTE.muted, 'left', true);
    const tools = [
      { id: 'seed', label: 'Seeds' },
      { id: 'can', label: 'Watering can' },
    ];
    const toolRects = [];
    let tx = LEFT_X;
    for (const tool of tools) {
      const w = tool.id === 'can' ? 132 : 100;
      const active = state.tool === tool.id;
      context.fillStyle = active ? '#dcefe0' : '#f4eedd';
      roundRect(context, tx, ty + 8, w, 34, 8);
      context.fill();
      context.strokeStyle = active ? PALETTE.selected : '#d9c8a3';
      context.lineWidth = active ? 2.5 : 1.5;
      roundRect(context, tx, ty + 8, w, 34, 8);
      context.stroke();
      text(tool.label, tx + w / 2, ty + 31, 16, active ? PALETTE.selected : PALETTE.text, 'center', true);
      toolRects.push({ id: tool.id, x: tx, y: ty + 8, w, h: 34 });
      tx += w + 8;
    }
    return { cardRects, sellRect, toolRects };
  }

  function drawBottomBar(state) {
    context.fillStyle = 'rgba(255,248,230,0.96)';
    roundRect(context, 8, FIELD.height - 52, FIELD.width - 16, 44, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(context, 8, FIELD.height - 52, FIELD.width - 16, 44, 10);
    context.stroke();
    context.textBaseline = 'alphabetic';
    const hint = state.tool === 'can'
      ? 'Click a bed to water it  ·  W for seeds  ·  ripe crops harvest on click'
      : 'Click a bed to plant the selected seed  ·  W for the watering can  ·  ripe crops harvest on click';
    text(hint, 24, FIELD.height - 24, 16, PALETTE.muted, 'left');
    // End day button.
    context.fillStyle = '#2f7d32';
    roundRect(context, FIELD.width - 208, FIELD.height - 46, 184, 32, 8);
    context.fill();
    text('END DAY  (Enter)', FIELD.width - 116, FIELD.height - 24, 18, '#ffffff', 'center', true);
    const endRect = { x: FIELD.width - 208, y: FIELD.height - 46, w: 184, h: 32 };
    // Today's message, above the bar when fresh.
    if (state.messageTimer > 0 && state.message) {
      context.fillStyle = 'rgba(44,36,23,0.88)';
      const w = Math.min(560, 24 + state.message.length * 8.5);
      roundRect(context, (FIELD.width - w) / 2, FIELD.height - 96, w, 34, 8);
      context.fill();
      text(state.message, FIELD.width / 2, FIELD.height - 73, 17, '#fff8e6', 'center', true);
    }
    return { endRect };
  }

  function drawPanel(title, lines, prompt) {
    const height = 150 + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20,28,16,0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRect(context, x, y, PANEL.width, height, 16);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.title, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.selected, 'center', true);
  }

  function gradeFor(coinsEarned, harvested) {
    if (coinsEarned >= 220 && harvested >= 24) return 'S — Master Gardener!';
    if (coinsEarned >= 160 && harvested >= 18) return 'A — Fine harvest!';
    if (coinsEarned >= 100 && harvested >= 12) return 'B — A good year';
    if (coinsEarned >= 50) return 'C — Learning the soil';
    return 'D — The garden forgives';
  }

  /** Paint one frame: the field, the HUD, then a panel for the screen the game is on. */
  function draw(state, screen, best, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const season = SEASONS[seasonIndex(state.day)];
    const dayShown = Math.min(state.day, TOTAL_DAYS);
    drawBackdrop(season);
    const hoverIndex = ui.hoverIndex;
    for (let index = 0; index < state.plots.length; index += 1) drawBed(state.plots[index], index, hoverIndex);
    drawTopBar(state, season, dayInSeason(dayShown), dayShown);
    const panel = drawLeftPanel(state);
    const bottom = drawBottomBar(state);
    ui.rects = { ...panel, ...bottom };
    const watering = state.tool === 'can' && ui.pointerDown;
    drawGardener(state.tool, watering);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Plant seeds, water the beds, harvest ripe crops, sell them,',
        'and make the most of four seasons — 28 days, one golden year.',
        'Carrots are quick, pumpkins pay big. Rain waters for free.',
        '',
        bestLabel(best),
      ];
      drawPanel('Sunny Patch', lines, 'Press Space or click to start gardening');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The garden waits for you.'], 'Press P to keep gardening');
      return;
    }
    if (screen === SCREEN_OVER) {
      const lines = [
        finalLabel(state.coinsEarned),
        harvestLabel(state.harvestedCount),
        gradeFor(state.coinsEarned, state.harvestedCount),
        '',
        bestLabel(best),
      ];
      drawPanel('The year is over!', lines, 'Press Space or click to plant a new year');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    toLogical,
    setPointer(x, y, inside) { lastPointer = { x, y, inside }; },
    view,
  };
}
