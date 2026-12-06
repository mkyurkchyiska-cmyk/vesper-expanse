// The screenshot scenes behind ?shot=. Each one builds a real state through the game's own world
// code (the same bodies, the same particles, the same interface) so the frame is what the game shows,
// and the same seed always gives the same frame.
import { COLORS, SECTOR, SHIP } from './config.js';

function near(world, kind, index) {
  return world.bodies.filter((body) => body.kind === kind)[index];
}

function fillLog(world, entries) {
  world.log = entries.map((entry, i) => ({ text: entry[0], color: entry[1], at: world.elapsed - i * 1.5 }));
}

function settle(world, seconds, controls) {
  const steps = Math.round(seconds * 60);
  for (let index = 0; index < steps; index += 1) world.step(1 / 60, controls);
}

export function stageShot(name, world) {
  world.reset(7);
  world.elapsed = 0;
  world.time = 540;
  if (name === 'start' || !name) {
    world.screen = 'title';
    world.ship.x = SECTOR.width * 0.5 - 120;
    world.ship.y = SECTOR.height * 0.5 + 40;
    settle(world, 2, { x: 0.2, y: -0.05, boost: false, scan: false, pulse: false });
    return 'title';
  }

  if (name === 'play') {
    const planets = world.bodies.filter((body) => body.kind === 'planet');
    const giant = planets.find((body) => body.type === 'gas') || planets[2] || planets[0];
    world.ship.x = giant.x + giant.r + 150;
    world.ship.y = giant.y + 60;
    world.ship.angle = Math.PI * 1.08;
    world.ship.vx = -40;
    world.ship.vy = 12;
    world.ship.fuel = 74;
    world.ship.hull = 82;
    world.shards = 1;
    world.score = 386;
    world.scanned = 4;
    const surveyed = planets.filter((body) => body !== giant).slice(0, 4);
    for (const body of surveyed) {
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
    world.ship.scanTarget = giant;
    world.ship.scanProgress = 0.28;
    world.ship.scanHold = 0.4;
    settle(world, 0.5, { x: 0.35, y: -0.1, boost: false, scan: true, pulse: false });
    world.screen = 'play';
    return 'play';
  }

  if (name === 'scan') {
    const beacon = near(world, 'beacon', 1);
    world.ship.x = beacon.x - 160;
    world.ship.y = beacon.y + 90;
    world.ship.angle = -0.4;
    world.ship.vx = 40;
    world.ship.vy = -18;
    world.ship.fuel = 58;
    world.ship.hull = 64;
    world.shards = 2;
    world.score = 812;
    world.scanned = 7;
    for (const body of world.bodies.filter((b) => b.kind === 'planet').slice(0, 6)) body.scanned = true;
    world.spawnWarden(beacon.x + 240, beacon.y - 110, true);
    world.spawnWarden(beacon.x + 290, beacon.y + 150, true);
    // Put the beacon in scanning range and hold the survey.
    world.ship.scanTarget = beacon;
    world.ship.scanHold = 1.6;
    world.ship.scanProgress = 0.62;
    fillLog(world, [
      ['Beacon signal locked. Extraction in progress.', COLORS.cyan],
      ['Wardens inbound. Two contacts, closing.', '#ff7a9c'],
      ['Recovered the Ember Shard (2/4).', COLORS.cyan],
      ['Surveyed Cinder III: +31 data, +10 fuel.', COLORS.mint],
    ]);
    settle(world, 0.4, { x: 0.3, y: 0.1, boost: false, scan: true, pulse: false });
    world.ship.scanTarget = beacon;
    world.ship.scanProgress = 0.62;
    world.screen = 'play';
    return 'play';
  }

  if (name === 'gate') {
    const gate = world.gate;
    world.ship.x = gate.x + 300;
    world.ship.y = gate.y + 210;
    world.ship.angle = Math.PI * 1.25;
    world.ship.vx = -120;
    world.ship.vy = -80;
    world.ship.fuel = 44;
    world.ship.hull = 51;
    world.shards = 4;
    world.gateOpen = true;
    world.score = 1740;
    world.scanned = 11;
    for (const body of world.bodies) if (body.kind === 'beacon') body.looted = true;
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

  if (name === 'end') {
    const gate = world.gate;
    world.ship.x = gate.x + 260;
    world.ship.y = gate.y + 180;
    world.ship.angle = Math.PI * 1.25;
    world.ship.vx = -40;
    world.ship.vy = -30;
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

  world.screen = 'title';
  return 'title';
}
