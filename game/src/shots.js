// The staged scenes behind ?shot=. Each one drives the game's own world code (the same bodies, the same
// particles, the same interface), so what a screenshot tool captures is what the game draws, and one
// seed always produces the same frame.
import { COLORS, SECTOR } from './config.js';

const STEPS_PER_SECOND = 60;
const SECTOR_SEED = 7;
const FULL_CLOCK = 540;

function bodiesOf(world, kind) {
  return world.bodies.filter((body) => body.kind === kind);
}

function fillLog(world, entries) {
  world.log = entries.map((entry, index) => ({ text: entry[0], color: entry[1], at: world.elapsed - index * 1.5 }));
}

/** Advance the world at a fixed step, so a staged frame is reproducible. */
function settle(world, seconds, controls) {
  const steps = Math.round(seconds * STEPS_PER_SECOND);
  for (let index = 0; index < steps; index += 1) world.step(1 / STEPS_PER_SECOND, controls);
}

function stageTitle(world) {
  world.screen = 'title';
  world.ship.x = SECTOR.width * 0.5 - 120;
  world.ship.y = SECTOR.height * 0.5 + 40;
  settle(world, 2, { x: 0.2, y: -0.05, boost: false, scan: false, pulse: false });
  return 'title';
}

function stageSurvey(world) {
  const planets = bodiesOf(world, 'planet');
  const giant = planets.find((body) => body.type === 'gas') || planets[2] || planets[0];
  const ship = world.ship;
  ship.x = giant.x + giant.r + 150;
  ship.y = giant.y + 60;
  ship.angle = Math.PI * 1.08;
  ship.vx = -40;
  ship.vy = 12;
  ship.fuel = 74;
  ship.hull = 82;
  world.shards = 1;
  world.score = 386;
  world.scanned = 4;
  for (const body of planets.filter((entry) => entry !== giant).slice(0, 4)) {
    body.scanned = true;
    body.scanProgress = 1;
  }
  fillLog(world, [
    ['Surveyed Thalassa Minor: +34 data, +26 fuel.', COLORS.mint],
    ['Recovered the Pale Shard (1/4).', COLORS.cyan],
    ['Warden signal close. Keep moving.', '#ff7a9c'],
    ['Surveyed Derelict Kite: +40 data, +20 fuel.', COLORS.mint],
    ['Four beacons on the chart. The gate is dark.', COLORS.text],
  ]);
  ship.scanTarget = giant;
  ship.scanProgress = 0.28;
  ship.scanHold = 0.4;
  settle(world, 0.5, { x: 0.35, y: -0.1, boost: false, scan: true, pulse: false });
  world.screen = 'play';
  return 'play';
}

function stageBeacon(world) {
  const beacon = bodiesOf(world, 'beacon')[1];
  const ship = world.ship;
  ship.x = beacon.x - 160;
  ship.y = beacon.y + 90;
  ship.angle = -0.4;
  ship.vx = 40;
  ship.vy = -18;
  ship.fuel = 58;
  ship.hull = 64;
  world.shards = 2;
  world.score = 812;
  world.scanned = 7;
  for (const body of bodiesOf(world, 'planet').slice(0, 6)) body.scanned = true;
  world.spawnWarden(beacon.x + 240, beacon.y - 110, true);
  world.spawnWarden(beacon.x + 290, beacon.y + 150, true);
  ship.scanTarget = beacon;
  ship.scanHold = 1.6;
  ship.scanProgress = 0.62;
  fillLog(world, [
    ['Beacon signal locked. Extraction in progress.', COLORS.cyan],
    ['Wardens inbound. Two contacts, closing.', '#ff7a9c'],
    ['Recovered the Ember Shard (2/4).', COLORS.cyan],
    ['Surveyed Cinder III: +31 data, +10 fuel.', COLORS.mint],
  ]);
  settle(world, 0.4, { x: 0.3, y: 0.1, boost: false, scan: true, pulse: false });
  ship.scanTarget = beacon;
  ship.scanProgress = 0.62;
  world.screen = 'play';
  return 'play';
}

function stageGate(world) {
  const gate = world.gate;
  const ship = world.ship;
  ship.x = gate.x + 300;
  ship.y = gate.y + 210;
  ship.angle = Math.PI * 1.25;
  ship.vx = -120;
  ship.vy = -80;
  ship.fuel = 44;
  ship.hull = 51;
  world.shards = 4;
  world.gateOpen = true;
  world.score = 1740;
  world.scanned = 11;
  for (const body of bodiesOf(world, 'beacon')) body.looted = true;
  fillLog(world, [
    ['All four shards answer the Rift Gate.', COLORS.amber],
    ['The gate is awake. Bring us home.', COLORS.cyan],
    ['Hull critical. Hold it together.', '#ff7a9c'],
    ['Recovered the Null Shard (4/4).', COLORS.cyan],
  ]);
  settle(world, 0.5, { x: -0.5, y: -0.5, boost: true, scan: false, pulse: false });
  world.screen = 'play';
  return 'play';
}

function stageEnd(world) {
  const gate = world.gate;
  const ship = world.ship;
  ship.x = gate.x + 260;
  ship.y = gate.y + 180;
  ship.angle = Math.PI * 1.25;
  ship.vx = -40;
  ship.vy = -30;
  world.gateOpen = true;
  world.screen = 'won';
  world.score = 2140;
  world.shards = 4;
  world.scanned = 10;
  world.time = 173;
  world.elapsed = 367;
  fillLog(world, []);
  return 'won';
}

const SCENES = {
  start: stageTitle,
  play: stageSurvey,
  scan: stageBeacon,
  gate: stageGate,
  end: stageEnd,
};

/** Build the state a named screenshot scene shows and answer which screen it should be drawn as. */
export function stageShot(name, world) {
  world.reset(SECTOR_SEED);
  world.elapsed = 0;
  world.time = FULL_CLOCK;
  const scene = SCENES[name] || SCENES.start;
  return scene(world);
}
