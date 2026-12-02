// SPDX-License-Identifier: MIT
// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and the year's summary.
//
// ?seed=N fixes the weather and market. ?shot=start|play|autumn|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, plotRect } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAY, EVENT_ERROR, EVENT_HARVEST, EVENT_PLANT, EVENT_SELL, EVENT_WATER, EVENT_WITHER, EVENT_YEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_END_DAY, ACTION_PAUSE, ACTION_SELL, ACTION_TOOL, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Let the watering splashes and pops settle, then put the gardener in the
  // garden, can in hand and pouring, so the shot shows the watering can.
  for (let index = 0; index < 60; index += 1) world.step(STEP);
  renderer.setPointer(778, 620, true);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { hoverIndex: -1, pointerDown: true });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const ui = { hoverIndex: -1, pointerDown: false, rects: null };

  // Screen readers (and anyone watching the page's text) hear the screen changes and the harvests.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds, water the beds, harvest and sell.');
  }

  function endYear() {
    screen = SCREEN_OVER;
    if (world.state.coinsEarned > best) {
      best = world.state.coinsEarned;
      saveBest(best);
    }
    sfx.win();
    announce(`The year is over. Coins earned ${world.state.coinsEarned}. Best ${best}.`);
  }

  function playSoundFor(events) {
    if (events & EVENT_ERROR) sfx.error();
    else if (events & EVENT_SELL) sfx.coin();
    else if (events & EVENT_HARVEST) sfx.harvest();
    else if (events & EVENT_WATER) sfx.water();
    else if (events & EVENT_PLANT) sfx.plant();
    if (events & EVENT_WITHER) sfx.wither();
    if (events & EVENT_DAY) sfx.day();
  }

  function handleClick() {
    const click = input.takeClick(ui.rects);
    if (!click) return;
    unlockAudio();
    const state = world.state;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (click.kind !== 'endDay') startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    let events = 0;
    if (click.kind === 'plot') events = world.actOnPlot(click.index);
    else if (click.kind === 'seed') {
      state.selectedCrop = click.id;
      state.tool = 'seed';
      sfx.click();
    } else if (click.kind === 'buy') events = world.buySeed(click.id);
    else if (click.kind === 'sell') events = world.sellAll();
    else if (click.kind === 'tool') {
      state.tool = click.id;
      sfx.click();
    } else if (click.kind === 'endDay') {
      events = world.endDay();
      if (events & EVENT_YEAR) endYear();
    } else if (click.kind === 'confirm') {
      // Clicks on empty space start nothing; they just wake the audio.
    }
    playSoundFor(events);
  }

  function handleActions() {
    const actions = input.takeActions();
    const state = world.state;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      unlockAudio();
      startGame();
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & (ACTION_END_DAY | ACTION_CONFIRM)) {
        const events = world.endDay();
        playSoundFor(events);
        if (events & EVENT_YEAR) endYear();
      } else if (actions & ACTION_SELL) playSoundFor(world.sellAll());
      else if (actions & ACTION_TOOL) {
        state.tool = state.tool === 'can' ? 'seed' : 'can';
        sfx.click();
      }
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    const pick = input.takeSeedPick();
    if (pick >= 0 && screen === SCREEN_PLAY) {
      state.selectedCrop = ['carrot', 'lettuce', 'tomato', 'pumpkin'][pick];
      state.tool = 'seed';
      sfx.click();
    }
  }

  function hoverPlot() {
    const pointer = input.pointer();
    ui.pointerDown = input.pointerDown();
    renderer.setPointer(pointer.x, pointer.y, pointer.inside);
    ui.hoverIndex = -1;
    if (!pointer.inside || screen !== SCREEN_PLAY) return;
    for (let index = 0; index < world.state.plots.length; index += 1) {
      const r = plotRect(index % 4, Math.floor(index / 4));
      if (pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h) {
        ui.hoverIndex = index;
        return;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    hoverPlot();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        world.step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, ui);
  }

  // Leaving the tab pauses a running game rather than letting a day pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The playtest hook: window.__sunnyPatch exposes the live state and world
  // so a scripted playtest can drive the real game and read it back.
  window.__sunnyPatch = { state: world.state, world, get screen() { return screen; } };

  announce('Sunny Patch. Press Space or click to start gardening.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
