// Boot and the fixed-step loop. The world advances in sixtieths of a second whatever the frame rate,
// the interface reads it, and screens move between title, play, pause and the two endings.
//
// ?seed=N fixes the sector. ?shot=start|play|scan|gate|end stages one scene, paints it twice and sets
// window.__shotReady so a screenshot tool can take the frame without touching the game.
import { createAudio } from './audio.js';
import { SHIP, STEP, VIEW } from './config.js';
import { drawEnd, drawHud, drawPaused, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const BEST_KEY = 'vesper-expanse-best';
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
window.__world = world;
const audio = createAudio();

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
  if (status) status.textContent = text;
}

if (shot) {
  document.body.classList.add('shot');
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (world.ship) renderer.snap(world.ship.x, world.ship.y);
  let painted = 0;
  function paint() {
    renderer.drawWorld(world, performance.now() / 1000, 1 / 60, true);
    if (scene === 'title') drawTitle(renderer.getContext(), world, readBest());
    else if (scene === 'won' || scene === 'lost') drawEnd(renderer.getContext(), world);
    else drawHud(renderer.getContext(), world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      announce('Screenshot scene ' + name + ' ready.');
    }
  }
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

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    time += dt;

    for (const key of ['Enter', ' ', 'p', 'r', 'm']) {
      if (!input.takePress(key)) continue;
      if (key === 'Enter' && (screen === 'title' || screen === 'won' || screen === 'lost')) startRun();
      else if (key === 'p' && screen === 'play') {
        screen = 'paused';
        world.screen = 'paused';
      } else if (key === 'p' && screen === 'paused') {
        screen = 'play';
        world.screen = 'play';
      } else if (key === 'r' && (screen === 'won' || screen === 'lost' || screen === 'paused')) startRun();
      else if (key === 'm') hudVisible = !hudVisible;
    }
    for (const button of [0, 2]) {
      if (!input.takePress('pointer-' + button)) continue;
      if (screen === 'title' || screen === 'won' || screen === 'lost') startRun();
      else if (screen === 'paused') {
        screen = 'play';
        world.screen = 'play';
      }
    }

    if (screen === 'play' || screen === 'title') {
      const axis = input.axis();
      const point = screen === 'play' ? { x: input.pointer.x, y: input.pointer.y } : null;
      const controls = {
        x: screen === 'play' ? axis.x : 0,
        y: screen === 'play' ? axis.y : 0,
        boost: input.keys.has('Shift'),
        scan: screen === 'play' && (input.keys.has('e') || input.pointer.down),
        pulse: screen === 'play' && (input.keys.has(' ') || input.pointer.right),
        aimX: point ? point.x : undefined,
        aimY: point ? point.y : undefined,
      };
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        world.step(STEP, controls);
        accumulator -= STEP;
        steps += 1;
        for (const event of world.events) {
          if (event.type === 'scanDone') audio.scanDone();
          else if (event.type === 'shard') audio.shard();
          else if (event.type === 'hurt') audio.hurt();
          else if (event.type === 'pulse') audio.pulse();
          else if (event.type === 'win') {
            audio.win();
            saveBest(world.score);
            screen = 'won';
          } else if (event.type === 'lose') {
            audio.lose();
            saveBest(world.score);
            screen = 'lost';
          }
        }
        if (input.keys.has('e') || input.pointer.down) {
          const target = world.ship.scanTarget;
          if (target && world.ship.scanHold > 0 && Math.random() < 0.08) audio.scan();
        }
      }
      audio.engine(world.ship.throttle, world.ship.boost > 0.2);
    }

    if (world.screen === 'paused') screen = 'paused';
    renderer.drawWorld(world, time, dt, screen === 'title');
    if (screen === 'title') drawTitle(renderer.getContext(), world, readBest());
    else if (screen === 'paused') {
      drawHud(renderer.getContext(), world);
      drawPaused(renderer.getContext(), world);
    } else if (screen === 'won' || screen === 'lost') {
      drawHud(renderer.getContext(), world);
      drawEnd(renderer.getContext(), world);
    } else if (hudVisible) {
      drawHud(renderer.getContext(), world);
    }
    input.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
