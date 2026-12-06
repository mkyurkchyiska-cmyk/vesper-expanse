// The sector, its bodies and everything that moves in it. One update per fixed step; the renderer
// only reads what this file leaves behind. A sector is generated from a seed, so the same seed always
// lays out the same planets, beacons, wrecks and patrols.
import { BEACON, DATA, RUN_SECONDS, SECTOR, SHIP, WARDEN } from './config.js';
import { createRandom } from './rng.js';

const PLANET_NAMES = ['Cinder', 'Morrow', 'Sable', 'Thalassa', 'Ember', 'Orin', 'Vale', 'Tessaly', 'Nadir', 'Kestrel', 'Hollow', 'Vesper'];
const SUFFIXES = ['I', 'II', 'III', 'IV', 'Minor', 'Prime', 'Major'];
const TYPES = ['rock', 'ice', 'gas', 'lava', 'ocean'];

const LORE = {
  rock: [
    'A dead world of iron and dust. The survey corps calls these the quiet ones.',
    'Impact scars older than the charts. Something used this place for target practice.',
    'No atmosphere, no signal, no mercy. Rich ore under the crust, though.',
  ],
  ice: [
    'Frozen oceans under a cracked shell. The ice sings when the star wind hits it.',
    'A comet that never left. Its tail still points away from the light.',
    'Cryovolcanoes stitch the surface. The geysers taste faintly of salt.',
  ],
  gas: [
    'A banded giant with a storm that has outlived every chart of it.',
    'Lightning walks the cloud decks. The scoop tanks fill fast here.',
    'Its rings are a junkyard of moons. Navigation is a matter of faith.',
  ],
  lava: [
    'A young world still cooling. The crust drifts like broken glass on a pond.',
    'The night side glows from below. Something down there is still burning.',
    'Magma seas under a sulphur sky. The survey drones last eleven minutes.',
  ],
  ocean: [
    'A blue world with a single continent and a very loud ocean.',
    'Something in the deep returns the sonar in a pattern. The corps filed it as weather.',
    'Storms stack in spiral towers. From orbit it looks almost peaceful.',
  ],
};

const WRECK_LORE = [
  'The crew left in the escape pods. The log ends mid-sentence.',
  'A hauler with its drive torn out. The cargo hold is full of someone else\'s mail.',
  'The hull is folded inward, like a hand closing. No debris field nearby.',
];

const BEACON_LORE = [
  'A monolith of pale alloy, humming a note that is not quite sound.',
  'The beacon answers a scan with a map of a sky that is not this one.',
  'Its rings turn against the wind. The shard inside is warm through the glove.',
  'A marker left by the first survey, or by whoever was here before them.',
];

const SHARD_NAMES = ['Pale Shard', 'Ember Shard', 'Tidal Shard', 'Null Shard'];

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function makeBody(rng, kind, x, y, radius) {
  const type = kind === 'planet' ? rng.pick(TYPES) : null;
  return {
    id: 0,
    kind,
    type,
    x,
    y,
    homeX: x,
    homeY: y,
    r: radius,
    angle: rng.angle(),
    spin: rng.range(-0.06, 0.06),
    tilt: rng.range(-0.5, 0.5),
    ring: type === 'gas' ? rng.chance(0.7) : kind === 'derelict',
    atmosphere: type === 'ocean' || type === 'ice' || type === 'gas',
    scanned: false,
    scanProgress: 0,
    looted: false,
    data: 0,
    fuel: 0,
    lore: '',
    seed: rng.int(1, 99999),
    moons: [],
    orbit: null,
  };
}

export function createWorld(seed) {
  const world = {
    seed,
    rng: createRandom(seed),
    ship: null,
    bodies: [],
    rocks: [],
    nebulas: [],
    wardens: [],
    particles: [],
    rings: [],
    log: [],
    events: [],
    time: RUN_SECONDS,
    elapsed: 0,
    screen: 'title',
    score: 0,
    shards: 0,
    scanned: 0,
    totalScannable: 0,
    gateOpen: false,
    pulse: 0,
    shake: 0,
    flash: 0,
    message: null,
    messageTime: 0,
    lastBeacon: null,
  };

  world.reset = (nextSeed) => {
    const s = nextSeed === undefined ? world.seed : nextSeed;
    world.seed = s;
    const rng = createRandom(s);
    world.rng = rng;
    world.bodies = [];
    world.rocks = [];
    world.nebulas = [];
    world.wardens = [];
    world.particles = [];
    world.rings = [];
    world.log = [];
    world.events = [];
    world.time = RUN_SECONDS;
    world.elapsed = 0;
    world.score = 0;
    world.shards = 0;
    world.scanned = 0;
    world.pulse = 0;
    world.shake = 0;
    world.flash = 0;
    world.gateOpen = false;
    world.message = null;
    world.messageTime = 0;
    world.lastBeacon = null;
    world.screen = 'title';

    const gate = makeBody(rng, 'gate', 640, 620, 74);
    gate.lore = 'The Rift Gate. It has been dark for a very long time.';
    world.bodies.push(gate);
    world.gate = gate;

    const beaconSpots = [
      { x: 1080, y: 3560 },
      { x: 5180, y: 1080 },
      { x: 5560, y: 3520 },
      { x: 2080, y: 760 },
    ];
    beaconSpots.forEach((spot, index) => {
      const beacon = makeBody(rng, 'beacon', spot.x, spot.y, BEACON.radius);
      beacon.lore = BEACON_LORE[index % BEACON_LORE.length];
      beacon.shardName = SHARD_NAMES[index % SHARD_NAMES.length];
      world.bodies.push(beacon);
    });

    const start = { x: SECTOR.width - 780, y: SECTOR.height - 720 };
    for (let index = 0; index < 11; index += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = rng.range(520, SECTOR.width - 520);
        y = rng.range(520, SECTOR.height - 520);
        tries += 1;
      } while (tries < 40 && (Math.hypot(x - start.x, y - start.y) < 760 || world.bodies.some((b) => Math.hypot(b.x - x, b.y - y) < 520)));
      const planet = makeBody(rng, 'planet', x, y, rng.range(64, 150));
      planet.name = rng.pick(PLANET_NAMES) + ' ' + rng.pick(SUFFIXES);
      planet.lore = rng.pick(LORE[planet.type]);
      planet.data = Math.round(rng.range(24, 42));
      planet.fuel = planet.type === 'gas' ? 36 : planet.type === 'ice' ? 26 : 10;
      planet.orbitAngle = rng.angle();
      world.bodies.push(planet);
      if (rng.chance(0.65)) {
        const moon = makeBody(rng, 'moon', x, y, rng.range(14, 26));
        moon.orbit = { parent: planet, dist: planet.r + rng.range(60, 130), speed: rng.range(0.08, 0.2) * (rng.chance(0.5) ? 1 : -1), phase: rng.angle() };
        moon.name = planet.name.split(' ')[0] + ' moon';
        world.bodies.push(moon);
      }
    }

    for (let index = 0; index < 3; index += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = rng.range(700, SECTOR.width - 700);
        y = rng.range(700, SECTOR.height - 700);
        tries += 1;
      } while (tries < 30 && world.bodies.some((b) => b.kind !== 'moon' && Math.hypot(b.x - x, b.y - y) < 560));
      const wreck = makeBody(rng, 'derelict', x, y, rng.range(26, 42));
      wreck.lore = rng.pick(WRECK_LORE);
      wreck.data = DATA.derelict;
      wreck.fuel = 20;
      wreck.name = 'Derelict ' + ['Kite', 'Meridian', 'Sable', 'Orpheus'][index];
      world.bodies.push(wreck);
    }

    for (let index = 0; index < 7; index += 1) {
      let cx = 0;
      let cy = 0;
      let tries = 0;
      do {
        cx = rng.range(400, SECTOR.width - 400);
        cy = rng.range(400, SECTOR.height - 400);
        tries += 1;
      } while (tries < 30 && (Math.hypot(cx - start.x, cy - start.y) < 420 || world.bodies.some((b) => b.kind !== 'moon' && Math.hypot(b.x - cx, b.y - cy) < 300)));
      const count = rng.int(5, 9);
      for (let rock = 0; rock < count; rock += 1) {
        const angle = rng.angle();
        const spread = rng.range(30, 190);
        world.rocks.push({
          x: cx + Math.cos(angle) * spread,
          y: cy + Math.sin(angle) * spread,
          r: rng.range(9, 26),
          spin: rng.range(-0.8, 0.8),
          angle: rng.angle(),
          seeds: [rng.int(1, 9), rng.int(1, 9), rng.int(1, 9)],
          vx: rng.range(-4, 4),
          vy: rng.range(-4, 4),
        });
      }
    }

    for (let index = 0; index < 3; index += 1) {
      world.nebulas.push({
        x: rng.range(600, SECTOR.width - 600),
        y: rng.range(600, SECTOR.height - 600),
        r: rng.range(320, 520),
        hue: rng.pick(['#2a1a5e', '#123a56', '#3a1440']),
        phase: rng.angle(),
      });
    }

    const patrols = [
      { x: 1400, y: 2800 },
      { x: 4600, y: 1600 },
      { x: 3400, y: 3300 },
    ];
    for (const spot of patrols) world.spawnWarden(spot.x, spot.y, false);

    world.ship = {
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      hull: SHIP.hullMax,
      fuel: SHIP.fuelMax,
      scanTarget: null,
      scanProgress: 0,
      scanHold: 0,
      invuln: 0,
      pulseCd: 0,
      throttle: 0,
      boost: 0,
      alive: true,
    };
    world.totalScannable = world.bodies.filter((b) => b.kind === 'planet' || b.kind === 'derelict').length;
    world.addLog('Survey vessel Kestrel is clear of the relay. Four beacons on the chart.', '#8dffc4');
    return world;
  };

  world.spawnWarden = (x, y, rage) => {
    world.wardens.push({
      x,
      y,
      vx: 0,
      vy: 0,
      homeX: x,
      homeY: y,
      angle: 0,
      rage: rage ? 40 : 0,
      phase: world.rng.angle(),
      alive: true,
    });
  };

  world.addLog = (text, color) => {
    world.log.unshift({ text, color: color || '#d8e6ff', at: world.elapsed });
    if (world.log.length > 6) world.log.pop();
  };

  world.addParticle = (x, y, vx, vy, life, size, color, kind) => {
    if (world.particles.length > 900) return;
    world.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind: kind || 'dot' });
  };

  world.burst = (x, y, count, color, speed) => {
    for (let index = 0; index < count; index += 1) {
      const angle = world.rng.angle();
      const v = speed * world.rng.range(0.25, 1);
      world.addParticle(x, y, Math.cos(angle) * v, Math.sin(angle) * v, world.rng.range(0.4, 1.3), world.rng.range(1.4, 3.4), color, 'spark');
    }
  };

  world.scanTargetNear = () => {
    const ship = world.ship;
    let best = null;
    let bestDist = SHIP.scanRange;
    for (const body of world.bodies) {
      if (body.kind === 'moon' || body.kind === 'gate') continue;
      if (body.kind !== 'beacon' && body.scanned) continue;
      if (body.kind === 'beacon' && body.looted) continue;
      const d = distance(ship, body) - body.r;
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  };

  world.nearestBody = (x, y, range) => {
    let best = null;
    let bestDist = range;
    for (const body of world.bodies) {
      if (body.kind === 'moon') continue;
      const d = distance({ x, y }, body) - body.r;
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  };

  world.insideNebula = (x, y) => world.nebulas.some((n) => Math.hypot(n.x - x, n.y - y) < n.r);

  world.damage = (amount, source) => {
    const ship = world.ship;
    if (!ship.alive || ship.invuln > 0) return;
    ship.hull = Math.max(0, ship.hull - amount);
    ship.invuln = SHIP.invuln;
    world.shake = Math.min(26, world.shake + 8 + amount * 0.5);
    world.flash = Math.max(world.flash, 0.55);
    world.events.push({ type: 'hurt' });
    world.addLog(source || 'Hull breach. Watch the debris.', '#ff7a9c');
    if (ship.hull <= 0) {
      ship.alive = false;
      world.screen = 'lost';
      world.loseReason = 'The Kestrel broke apart in the dark.';
      world.events.push({ type: 'lose' });
      world.burst(ship.x, ship.y, 60, '#ffcb6b', 320);
    }
  };

  world.firePulse = () => {
    const ship = world.ship;
    if (ship.pulseCd > 0 || ship.fuel < SHIP.pulseCost) return false;
    ship.fuel -= SHIP.pulseCost;
    ship.pulseCd = SHIP.pulseCooldown;
    world.pulse = 0.6;
    world.events.push({ type: 'pulse' });
    for (const warden of world.wardens) {
      const d = distance(ship, warden);
      if (d < SHIP.pulseRadius) {
        const angle = Math.atan2(warden.y - ship.y, warden.x - ship.x);
        warden.vx += Math.cos(angle) * 620;
        warden.vy += Math.sin(angle) * 620;
        warden.rage = Math.max(0, warden.rage - 8);
      }
    }
    for (const rock of world.rocks) {
      const d = distance(ship, rock);
      if (d < SHIP.pulseRadius) {
        const angle = Math.atan2(rock.y - ship.y, rock.x - ship.x);
        rock.vx += Math.cos(angle) * 140;
        rock.vy += Math.sin(angle) * 140;
      }
    }
    world.rings.push({ x: ship.x, y: ship.y, r: 10, max: SHIP.pulseRadius, life: 0.6, color: '#6ff2e4' });
    return true;
  };

  world.finishScan = (body) => {
    const ship = world.ship;
    body.scanned = true;
    world.scanned += 1;
    if (body.kind === 'beacon') {
      body.looted = true;
      world.shards += 1;
      world.score += DATA.shard;
      world.addLog('Recovered the ' + body.shardName + ' (' + world.shards + '/4).', '#6ff2e4');
      world.events.push({ type: 'shard' });
      world.burst(body.x, body.y, 40, '#6ff2e4', 260);
      world.rings.push({ x: body.x, y: body.y, r: 20, max: 260, life: 1, color: '#6ff2e4' });
      const pack = world.shards >= 4 ? 2 : WARDEN.pack;
      for (let index = 0; index < pack; index += 1) {
        const angle = (index / pack) * Math.PI * 2 + world.rng.angle();
        world.spawnWarden(body.x + Math.cos(angle) * 260, body.y + Math.sin(angle) * 260, true);
      }
      for (const warden of world.wardens) warden.rage = Math.max(warden.rage, 32);
      if (world.shards >= 4) {
        world.gateOpen = true;
        world.addLog('All four shards answer the Rift Gate. It is awake, and it is listening.', '#ffcb6b');
        world.events.push({ type: 'gate' });
      } else {
        world.addLog('The beacon goes quiet. Something else wakes up.', '#ffcb6b');
      }
      return;
    }
    world.score += body.data;
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + body.fuel);
    world.addLog('Surveyed ' + body.name + ': +' + body.data + ' data, +' + body.fuel + ' fuel.', '#8dffc4');
    world.events.push({ type: 'scanDone' });
    world.burst(body.x, body.y, 22, '#8dffc4', 160);
    world.rings.push({ x: body.x, y: body.y, r: body.r, max: body.r + 160, life: 1, color: '#8dffc4' });
    if (world.scanned === world.totalScannable) {
      world.score += 150;
      world.addLog('The sector is fully charted. Bonus: +150 data.', '#ffcb6b');
    }
  };

  world.step = (dt, controls) => {
    if (world.screen !== 'play' && world.screen !== 'title') return;
    const ship = world.ship;
    if (!ship) return;
    world.events = [];
    world.elapsed += dt;
    world.time = Math.max(0, RUN_SECONDS - world.elapsed);
    world.shake *= Math.pow(0.02, dt);
    world.flash *= Math.pow(0.03, dt);
    world.pulse = Math.max(0, world.pulse - dt);
    if (world.messageTime > 0) {
      world.messageTime -= dt;
      if (world.messageTime <= 0) world.message = null;
    }

    if (world.time <= 0 && world.screen === 'play') {
      world.screen = 'lost';
      world.loseReason = 'The sector collapsed before the Kestrel could jump.';
      world.events.push({ type: 'lose' });
      return;
    }

    const input = controls || { x: 0, y: 0, boost: false, scan: false, pulse: false };
    const nebula = world.insideNebula(ship.x, ship.y);
    ship.invuln = Math.max(0, ship.invuln - dt);
    ship.pulseCd = Math.max(0, ship.pulseCd - dt);

    const thrust = input.boost && ship.fuel > 0 ? SHIP.boostThrust : SHIP.thrust;
    const burning = (input.x !== 0 || input.y !== 0) && ship.fuel > 0;
    const burn = burning ? (input.boost ? SHIP.fuelBoost : SHIP.fuelThrust) : 0;
    ship.fuel = Math.max(0, ship.fuel - burn * dt);
    ship.throttle = burning ? 1 : Math.max(0, ship.throttle - dt * 2);
    ship.boost = input.boost && burning ? 1 : Math.max(0, ship.boost - dt * 2);

    if (burning) {
      ship.vx += input.x * thrust * dt;
      ship.vy += input.y * thrust * dt;
      const trail = 1 + Math.floor(Math.random() * 2);
      for (let index = 0; index < trail; index += 1) {
        const back = ship.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        world.addParticle(ship.x - Math.cos(ship.angle) * 16, ship.y - Math.sin(ship.angle) * 16, Math.cos(back) * 90 + ship.vx * 0.3, Math.sin(back) * 90 + ship.vy * 0.3, 0.5, 2.4, input.boost ? '#b18cff' : '#ffcb6b', 'flame');
      }
    }

    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speedLimit = (input.boost ? SHIP.boostMax : SHIP.maxSpeed) * (nebula ? 0.62 : 1);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > speedLimit) {
      ship.vx = (ship.vx / speed) * speedLimit;
      ship.vy = (ship.vy / speed) * speedLimit;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    if (speed > 26) {
      const wanted = Math.atan2(ship.vy, ship.vx);
      let delta = ((wanted - ship.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ship.angle += delta * Math.min(1, SHIP.turn * dt * 0.35);
    } else if (input.aimX !== undefined) {
      const wanted = Math.atan2(input.aimY - ship.y, input.aimX - ship.x);
      let delta = ((wanted - ship.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ship.angle += delta * Math.min(1, SHIP.turn * dt * 0.5);
    }

    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.x > SECTOR.width - SHIP.radius) { ship.x = SECTOR.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y > SECTOR.height - SHIP.radius) { ship.y = SECTOR.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }

    for (const body of world.bodies) {
      body.angle += body.spin * dt;
      if (body.orbit) {
        body.orbit.phase += body.orbit.speed * dt;
        body.x = body.orbit.parent.x + Math.cos(body.orbit.phase) * body.orbit.dist;
        body.y = body.orbit.parent.y + Math.sin(body.orbit.phase) * body.orbit.dist;
      }
      if (body.kind === 'moon' || body.kind === 'gate') {
        if (distance(ship, body) < body.r + SHIP.radius) {
          const angle = Math.atan2(ship.y - body.y, ship.x - body.x);
          ship.x = body.x + Math.cos(angle) * (body.r + SHIP.radius);
          ship.y = body.y + Math.sin(angle) * (body.r + SHIP.radius);
          ship.vx *= 0.2;
          ship.vy *= 0.2;
          if (body.kind === 'gate' && world.shards >= 4 && world.screen === 'play') {
            world.screen = 'won';
            world.score += DATA.win + Math.round(world.time * DATA.timeBonus);
            world.events.push({ type: 'win' });
          }
        }
        continue;
      }
      const d = distance(ship, body);
      const min = body.r + SHIP.radius;
      if (d < min) {
        const angle = Math.atan2(ship.y - body.y, ship.x - body.x);
        ship.x = body.x + Math.cos(angle) * min;
        ship.y = body.y + Math.sin(angle) * min;
        const incoming = Math.hypot(ship.vx, ship.vy);
        ship.vx *= -0.25;
        ship.vy *= -0.25;
        if (incoming > 210) world.damage(Math.min(14, incoming / 40), 'Grazed ' + (body.name || 'the surface') + '. Keep clear.');
        if (body.kind === 'gate' && world.shards >= 4) {
          world.screen = 'won';
          world.score += DATA.win + Math.round(world.time * DATA.timeBonus);
          world.events.push({ type: 'win' });
        }
      }
    }

    for (const rock of world.rocks) {
      rock.angle += rock.spin * dt;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.vx *= Math.exp(-0.5 * dt);
      rock.vy *= Math.exp(-0.5 * dt);
      const d = distance(ship, rock);
      const min = rock.r + SHIP.radius;
      if (d < min) {
        const angle = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.x = rock.x + Math.cos(angle) * min;
        ship.y = rock.y + Math.sin(angle) * min;
        const incoming = Math.hypot(ship.vx, ship.vy);
        ship.vx = Math.cos(angle) * 90;
        ship.vy = Math.sin(angle) * 90;
        if (incoming > 100) world.damage(Math.min(12, 3 + incoming / 60), 'Asteroid strike. The hull is holding.');
      }
    }

    for (const warden of world.wardens) {
      const d = distance(ship, warden);
      const hunting = warden.rage > 0 || d < WARDEN.sense;
      warden.rage = Math.max(0, warden.rage - dt);
      const targetX = hunting ? ship.x : warden.homeX;
      const targetY = hunting ? ship.y : warden.homeY;
      const angle = Math.atan2(targetY - warden.y, targetX - warden.x);
      const speedWanted = warden.rage > 0 ? WARDEN.rageSpeed : WARDEN.speed;
      const accel = hunting ? 320 : 120;
      warden.vx += Math.cos(angle) * accel * dt;
      warden.vy += Math.sin(angle) * accel * dt;
      const wspeed = Math.hypot(warden.vx, warden.vy);
      if (wspeed > speedWanted) {
        warden.vx = (warden.vx / wspeed) * speedWanted;
        warden.vy = (warden.vy / wspeed) * speedWanted;
      }
      warden.x += warden.vx * dt;
      warden.y += warden.vy * dt;
      warden.angle = Math.atan2(warden.vy, warden.vx);
      warden.phase += dt * 2.4;
      const hit = distance(ship, warden);
      if (hit < WARDEN.radius + SHIP.radius + 2) {
        const away = Math.atan2(ship.y - warden.y, ship.x - warden.x);
        ship.vx += Math.cos(away) * WARDEN.knock;
        ship.vy += Math.sin(away) * WARDEN.knock;
        warden.vx -= Math.cos(away) * 200;
        warden.vy -= Math.sin(away) * 200;
        world.damage(WARDEN.damage, 'A warden raked the hull.');
      }
    }

    if (ship.invuln > 0.9) {
      world.addParticle(ship.x, ship.y, world.rng.range(-60, 60), world.rng.range(-60, 60), 0.6, 2, '#ff5f6d', 'spark');
    }

    const target = world.scanTargetNear();
    ship.scanTarget = target;
    if (target && input.scan) {
      ship.scanHold += dt;
      const need = target.kind === 'beacon' ? BEACON.scanSeconds : SHIP.scanSeconds;
      ship.scanProgress = Math.min(1, ship.scanHold / need);
      if (Math.random() < dt * 12) {
        world.addParticle(target.x + world.rng.range(-target.r, target.r), target.y + world.rng.range(-target.r, target.r), 0, -40, 0.6, 1.8, '#6ff2e4', 'spark');
      }
      if (ship.scanProgress >= 1) {
        ship.scanHold = 0;
        ship.scanProgress = 0;
        world.finishScan(target);
      }
    } else {
      ship.scanHold = Math.max(0, ship.scanHold - dt * 3);
      ship.scanProgress = ship.scanHold > 0 ? ship.scanProgress * Math.exp(-6 * dt) : 0;
    }

    if (input.pulse) world.firePulse();

    for (const ring of world.rings) {
      ring.life -= dt;
      ring.r += (ring.max - ring.r) * Math.min(1, dt * 6);
    }
    world.rings = world.rings.filter((ring) => ring.life > 0);

    for (const particle of world.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.exp(-1.6 * dt);
      particle.vy *= Math.exp(-1.6 * dt);
      if (particle.kind === 'flame') particle.size *= Math.exp(-3 * dt);
    }
    world.particles = world.particles.filter((particle) => particle.life > 0);

    world.score = Math.max(world.score, 0);
    return world;
  };

  world.reset(seed);
  return world;
}
