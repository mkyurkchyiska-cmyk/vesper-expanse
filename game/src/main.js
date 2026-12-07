// Boot and the fixed-step loop. The world advances in sixtieths of a second whatever the frame rate,
// the interface reads the result, and screens move between title, play, pause and the two endings.
//
// ?seed=N fixes the sector. ?shot=start|play|scan|gate|end stages one scene, paints it twice and sets
// window.__shotReady so a screenshot tool can take the frame without touching the game.
import { createAudio } from './audio.js';
import { STEP } from './config.js';
import { drawEnd, drawHud, drawPaused, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const BEST_KEY = 'vesper-expanse-best';
const MAX_FRAME = 0.25;
const MAX_STEPS = 5;
const KEYS = ['Enter', ' ', 'p', 'r', 'm', 'c'];
const POINTER_BUTTONS = [0, 2];
const AUDIO_EVENTS = {
  scanDone: 'scanDone',
  shard: 'shard',
  hurt: 'hurt',
  pulse: 'pulse',
};

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
window.__world = world;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    if (value > readBest()) window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off in a private window; the best score then lasts the visit.
  }
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function runShot(name) {
  document.body.classList.add('shot');
  const scene = stageShot(name, world);
  if (world.ship) renderer.snap(world.ship.x, world.ship.y);
  let painted = 0;
  const paint = () => {
    renderer.drawWorld(world, performance.now() / 1000, 1 / 60, true);
    const ctx = renderer.getContext();
    if (scene === 'title') drawTitle(ctx, world, readBest());
    else if (scene === 'won' || scene === 'lost') drawEnd(ctx, world);
    else drawHud(ctx, world);
    painted += 1;
    if (painted < 2) {
      requestAnimationFrame(paint);
      return;
    }
    window.__shotReady = true;
    announce('Screenshot scene ' + name + ' ready.');
  };
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = world.screen;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let hudVisible = true;

  canvas.addEventListener('pointerdown', () => audio.unlock());
  window.addEventListener('keydown', () => audio.unlock());

  function startRun() {
    world.reset(seed);
    world.screen = 'play';
    screen = 'play';
    audio.unlock();
    announce('Survey run started. Four beacons are on the chart.');
  }
  window.__start = startRun;

  function setScreen(next) {
    screen = next;
    world.screen = next;
  }

  function handleKeys() {
    for (const key of KEYS) {
      if (!input.takePress(key)) continue;
      const fresh = screen === 'title' || screen === 'won' || screen === 'lost';
      if (key === 'Enter' && fresh) startRun();
      else if (key === 'p' && screen === 'play') setScreen('paused');
      else if (key === 'p' && screen === 'paused') setScreen('play');
      else if (key === 'r' && (fresh || screen === 'paused')) startRun();
      else if (key === 'm') hudVisible = !hudVisible;
      else if (key === 'c' && screen === 'play') world.chartOpen = !world.chartOpen;
    }
    for (const button of POINTER_BUTTONS) {
      if (!input.takePress('pointer-' + button)) continue;
      if (screen === 'title' || screen === 'won' || screen === 'lost') startRun();
      else if (screen === 'paused') setScreen('play');
    }
  }

  function readControls() {
    const steering = screen === 'play';
    const axis = steering ? input.axis() : { x: 0, y: 0 };
    const holding = input.keys.has('e') || input.pointer.down;
    return {
      holding,
      controls: {
        x: axis.x,
        y: axis.y,
        boost: input.keys.has('Shift'),
        scan: steering && holding,
        pulse: steering && (input.keys.has(' ') || input.pointer.right),
        aimX: steering ? input.pointer.x : undefined,
        aimY: steering ? input.pointer.y : undefined,
      },
    };
  }

  function handleEvents(events) {
    for (const event of events) {
      const sound = AUDIO_EVENTS[event.type];
      if (sound) audio[sound]();
      else if (event.type === 'win' || event.type === 'lose') {
        audio[event.type]();
        saveBest(world.score);
        screen = event.type;
      }
    }
  }

  function advance(dt) {
    const { holding, controls } = readControls();
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      world.step(STEP, controls);
      accumulator -= STEP;
      steps += 1;
      handleEvents(world.events);
      if (holding && world.ship.scanTarget && world.ship.scanHold > 0 && Math.random() < 0.08) audio.scan();
    }
    audio.engine(world.ship.throttle, world.ship.boost > 0.2);
  }

  function paint(dt) {
    const ctx = renderer.getContext();
    renderer.drawWorld(world, time, dt, screen === 'title');
    if (screen === 'title') drawTitle(ctx, world, readBest());
    else if (screen === 'paused') {
      drawHud(ctx, world);
      drawPaused(ctx, world);
    } else if (screen === 'won' || screen === 'lost') {
      drawHud(ctx, world);
      drawEnd(ctx, world);
    } else if (hudVisible) {
      drawHud(ctx, world);
    }
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    time += dt;

    handleKeys();
    if (screen === 'play' || screen === 'title') advance(dt);
    if (world.screen === 'paused') screen = 'paused';
    paint(dt);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (shotName) runShot(shotName);
else runGame();
