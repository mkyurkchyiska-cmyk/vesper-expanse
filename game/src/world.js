// The sector and everything that moves in it: bodies, rocks, wardens, sparks and the survey run's
// clock. One update per fixed step. The renderer and the interface only read what this leaves behind.
// A sector is generated from a seed, so a seed always lays out the same planets, beacons and patrols.
import { BEACON, DATA, RUN_SECONDS, SECTOR, SHIP, WARDEN } from './config.js';
import { createRandom } from './rng.js';

const PLANET_NAMES = ['Cinder', 'Morrow', 'Sable', 'Thalassa', 'Ember', 'Orin', 'Vale', 'Tessaly', 'Nadir', 'Kestrel', 'Hollow', 'Vesper'];
const SUFFIXES = ['I', 'II', 'III', 'IV', 'Minor', 'Prime', 'Major'];
const SURFACE_TYPES = ['rock', 'ice', 'gas', 'lava', 'ocean'];
const WRECK_NAMES = ['Kite', 'Meridian', 'Sable', 'Orpheus'];
const SHARD_NAMES = ['Pale Shard', 'Ember Shard', 'Tidal Shard', 'Null Shard'];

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

const BEACON_SPOTS = [
  { x: 1080, y: 3560 },
  { x: 5180, y: 1080 },
  { x: 5560, y: 3520 },
  { x: 2080, y: 760 },
];
const PATROL_SPOTS = [
  { x: 1400, y: 2800 },
  { x: 4600, y: 1600 },
  { x: 3400, y: 3300 },
];
const NEBULA_TINTS = ['#2a1a5e', '#123a56', '#3a1440'];
const MAX_PARTICLES = 900;
const MAX_LOG = 6;

function gap(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clearOf(bodies, x, y, radius, skipMoons) {
  for (const body of bodies) {
    if (skipMoons && body.kind === 'moon') continue;
    if (Math.hypot(body.x - x, body.y - y) < radius) return false;
  }
  return true;
}

/** Place a point at least `radius` from `anchor` and clear of existing bodies, giving up after `tries`. */
function scatter(rng, bodies, bounds, radius, tries, anchor, anchorGap, skipMoons) {
  let x = 0;
  let y = 0;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    x = rng.range(bounds.min, bounds.max);
    y = rng.range(bounds.top, bounds.bottom);
    const farFromAnchor = !anchor || Math.hypot(x - anchor.x, y - anchor.y) >= anchorGap;
    if (farFromAnchor && clearOf(bodies, x, y, radius, skipMoons)) break;
  }
  return { x, y };
}

function makeBody(rng, kind, x, y, radius) {
  const type = kind === 'planet' ? rng.pick(SURFACE_TYPES) : null;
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
    gate: null,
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
    loseReason: '',
  };

  const fullBounds = { min: 600, max: SECTOR.width - 600, top: 600, bottom: SECTOR.height - 600 };

  function layBeacons(rng) {
    BEACON_SPOTS.forEach((spot, index) => {
      const beacon = makeBody(rng, 'beacon', spot.x, spot.y, BEACON.radius);
      beacon.lore = BEACON_LORE[index % BEACON_LORE.length];
      beacon.shardName = SHARD_NAMES[index % SHARD_NAMES.length];
      world.bodies.push(beacon);
    });
  }

  function layPlanets(rng, start) {
    for (let index = 0; index < 11; index += 1) {
      const spot = scatter(rng, world.bodies, { min: 520, max: SECTOR.width - 520, top: 520, bottom: SECTOR.height - 520 }, 520, 40, start, 760, false);
      const planet = makeBody(rng, 'planet', spot.x, spot.y, rng.range(64, 150));
      planet.name = rng.pick(PLANET_NAMES) + ' ' + rng.pick(SUFFIXES);
      planet.lore = rng.pick(LORE[planet.type]);
      planet.data = Math.round(rng.range(24, 42));
      planet.fuel = planet.type === 'gas' ? 36 : planet.type === 'ice' ? 26 : 10;
      planet.orbitAngle = rng.angle();
      world.bodies.push(planet);
      if (rng.chance(0.65)) {
        const moon = makeBody(rng, 'moon', spot.x, spot.y, rng.range(14, 26));
        moon.orbit = {
          parent: planet,
          dist: planet.r + rng.range(60, 130),
          speed: rng.range(0.08, 0.2) * (rng.chance(0.5) ? 1 : -1),
          phase: rng.angle(),
        };
        moon.name = planet.name.split(' ')[0] + ' moon';
        world.bodies.push(moon);
      }
    }
  }

  function layWrecks(rng) {
    for (let index = 0; index < 3; index += 1) {
      const spot = scatter(rng, world.bodies, { min: 700, max: SECTOR.width - 700, top: 700, bottom: SECTOR.height - 700 }, 560, 30, null, 0, true);
      const wreck = makeBody(rng, 'derelict', spot.x, spot.y, rng.range(26, 42));
      wreck.lore = rng.pick(WRECK_LORE);
      wreck.data = DATA.derelict;
      wreck.fuel = 20;
      wreck.name = 'Derelict ' + WRECK_NAMES[index];
      world.bodies.push(wreck);
    }
  }

  function layRocks(rng, start) {
    const bounds = { min: 400, max: SECTOR.width - 400, top: 400, bottom: SECTOR.height - 400 };
    for (let field = 0; field < 7; field += 1) {
      const centre = scatter(rng, world.bodies, bounds, 300, 30, start, 420, true);
      const count = rng.int(5, 9);
      for (let index = 0; index < count; index += 1) {
        const angle = rng.angle();
        const spread = rng.range(30, 190);
        world.rocks.push({
          x: centre.x + Math.cos(angle) * spread,
          y: centre.y + Math.sin(angle) * spread,
          r: rng.range(9, 26),
          spin: rng.range(-0.8, 0.8),
          angle: rng.angle(),
          seeds: [rng.int(1, 9), rng.int(1, 9), rng.int(1, 9)],
          vx: rng.range(-4, 4),
          vy: rng.range(-4, 4),
        });
      }
    }
  }

  function layNebulas(rng) {
    for (let index = 0; index < 3; index += 1) {
      world.nebulas.push({
        x: rng.range(600, SECTOR.width - 600),
        y: rng.range(600, SECTOR.height - 600),
        r: rng.range(320, 520),
        hue: rng.pick(NEBULA_TINTS),
        phase: rng.angle(),
      });
    }
  }

  function makeShip(start) {
    return {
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
  }

  world.reset = (nextSeed) => {
    const chosen = nextSeed === undefined ? world.seed : nextSeed;
    world.seed = chosen;
    const rng = createRandom(chosen);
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
    world.loseReason = '';
    world.screen = 'title';

    const gate = makeBody(rng, 'gate', 640, 620, 74);
    gate.lore = 'The Rift Gate. It has been dark for a very long time.';
    world.gate = gate;
    world.bodies.push(gate);

    layBeacons(rng);
    const start = { x: SECTOR.width - 780, y: SECTOR.height - 720 };
    layPlanets(rng, start);
    layWrecks(rng);
    layRocks(rng, start);
    layNebulas(rng);
    for (const spot of PATROL_SPOTS) world.spawnWarden(spot.x, spot.y, false);

    world.ship = makeShip(start);
    world.totalScannable = world.bodies.filter((body) => body.kind === 'planet' || body.kind === 'derelict').length;
    world.addLog('Survey vessel Kestrel is clear of the relay. Four beacons on the chart.', '#8dffc4');
    return world;
  };

  world.spawnWarden = (x, y, hunting) => {
    world.wardens.push({
      x,
      y,
      vx: 0,
      vy: 0,
      homeX: x,
      homeY: y,
      angle: 0,
      rage: hunting ? 40 : 0,
      phase: world.rng.angle(),
      alive: true,
    });
  };

  world.addLog = (text, color) => {
    world.log.unshift({ text, color: color || '#d8e6ff', at: world.elapsed });
    if (world.log.length > MAX_LOG) world.log.pop();
  };

  world.addParticle = (x, y, vx, vy, life, size, color, kind) => {
    if (world.particles.length > MAX_PARTICLES) return;
    world.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind: kind || 'dot' });
  };

  world.burst = (x, y, count, color, speed) => {
    for (let index = 0; index < count; index += 1) {
      const angle = world.rng.angle();
      const push = speed * world.rng.range(0.25, 1);
      world.addParticle(
        x, y,
        Math.cos(angle) * push, Math.sin(angle) * push,
        world.rng.range(0.4, 1.3), world.rng.range(1.4, 3.4),
        color, 'spark',
      );
    }
  };

  /** The body the ship could survey right now: unpicked and inside scan range, nearest first. */
  world.scanTargetNear = () => {
    const ship = world.ship;
    let best = null;
    let bestGap = SHIP.scanRange;
    for (const body of world.bodies) {
      if (body.kind === 'moon' || body.kind === 'gate') continue;
      if (body.kind === 'beacon' ? body.looted : body.scanned) continue;
      const reach = gap(ship, body) - body.r;
      if (reach < bestGap) {
        bestGap = reach;
        best = body;
      }
    }
    return best;
  };

  world.damage = (amount, source) => {
    const ship = world.ship;
    if (!ship.alive || ship.invuln > 0) return;
    ship.hull = Math.max(0, ship.hull - amount);
    ship.invuln = SHIP.invuln;
    world.shake = Math.min(26, world.shake + 8 + amount * 0.5);
    world.flash = Math.max(world.flash, 0.55);
    world.events.push({ type: 'hurt' });
    world.addLog(source || 'Hull breach. Watch the debris.', '#ff7a9c');
    if (ship.hull > 0) return;
    ship.alive = false;
    world.screen = 'lost';
    world.loseReason = 'The Kestrel broke apart in the dark.';
    world.events.push({ type: 'lose' });
    world.burst(ship.x, ship.y, 60, '#ffcb6b', 320);
  };

  world.firePulse = () => {
    const ship = world.ship;
    if (ship.pulseCd > 0 || ship.fuel < SHIP.pulseCost) return false;
    ship.fuel -= SHIP.pulseCost;
    ship.pulseCd = SHIP.pulseCooldown;
    world.pulse = 0.6;
    world.events.push({ type: 'pulse' });
    const shove = (target, force) => {
      const reach = Math.hypot(target.x - ship.x, target.y - ship.y);
      if (reach >= SHIP.pulseRadius) return false;
      const away = Math.atan2(target.y - ship.y, target.x - ship.x);
      target.vx += Math.cos(away) * force;
      target.vy += Math.sin(away) * force;
      return true;
    };
    for (const warden of world.wardens) {
      if (shove(warden, 620)) warden.rage = Math.max(0, warden.rage - 8);
    }
    for (const rock of world.rocks) shove(rock, 140);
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

  function finishRun(outcome, reason) {
    world.screen = outcome;
    if (reason) world.loseReason = reason;
    if (outcome === 'won') world.score += DATA.win + Math.round(world.time * DATA.timeBonus);
    world.events.push({ type: outcome === 'won' ? 'win' : 'lose' });
  }

  function insideNebula(x, y) {
    for (const nebula of world.nebulas) {
      if (Math.hypot(nebula.x - x, nebula.y - y) < nebula.r) return true;
    }
    return false;
  }
  world.insideNebula = insideNebula;

  function steer(ship, dt, controls) {
    const burning = (controls.x !== 0 || controls.y !== 0) && ship.fuel > 0;
    const thrust = controls.boost && ship.fuel > 0 ? SHIP.boostThrust : SHIP.thrust;
    if (burning) {
      const use = controls.boost ? SHIP.fuelBoost : SHIP.fuelThrust;
      ship.fuel = Math.max(0, ship.fuel - use * dt);
      ship.vx += controls.x * thrust * dt;
      ship.vy += controls.y * thrust * dt;
      const trail = 1 + Math.floor(Math.random() * 2);
      for (let index = 0; index < trail; index += 1) {
        const back = ship.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        world.addParticle(
          ship.x - Math.cos(ship.angle) * 16,
          ship.y - Math.sin(ship.angle) * 16,
          Math.cos(back) * 90 + ship.vx * 0.3,
          Math.sin(back) * 90 + ship.vy * 0.3,
          0.5, 2.4,
          controls.boost ? '#b18cff' : '#ffcb6b',
          'flame',
        );
      }
    }
    ship.throttle = burning ? 1 : Math.max(0, ship.throttle - dt * 2);
    ship.boost = controls.boost && burning ? 1 : Math.max(0, ship.boost - dt * 2);

    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const cap = (controls.boost ? SHIP.boostMax : SHIP.maxSpeed) * (insideNebula(ship.x, ship.y) ? 0.62 : 1);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > cap) {
      ship.vx = (ship.vx / speed) * cap;
      ship.vy = (ship.vy / speed) * cap;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    if (speed > 26) {
      turnToward(ship, Math.atan2(ship.vy, ship.vx), SHIP.turn * dt * 0.35);
    } else if (controls.aimX !== undefined) {
      turnToward(ship, Math.atan2(controls.aimY - ship.y, controls.aimX - ship.x), SHIP.turn * dt * 0.5);
    }

    if (ship.x < SHIP.radius) {
      ship.x = SHIP.radius;
      ship.vx = Math.abs(ship.vx) * 0.4;
    } else if (ship.x > SECTOR.width - SHIP.radius) {
      ship.x = SECTOR.width - SHIP.radius;
      ship.vx = -Math.abs(ship.vx) * 0.4;
    }
    if (ship.y < SHIP.radius) {
      ship.y = SHIP.radius;
      ship.vy = Math.abs(ship.vy) * 0.4;
    } else if (ship.y > SECTOR.height - SHIP.radius) {
      ship.y = SECTOR.height - SHIP.radius;
      ship.vy = -Math.abs(ship.vy) * 0.4;
    }
  }

  function turnToward(ship, wanted, rate) {
    const delta = ((wanted - ship.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    ship.angle += delta * Math.min(1, rate);
  }

  function runBodies(dt) {
    const ship = world.ship;
    for (const body of world.bodies) {
      body.angle += body.spin * dt;
      if (body.orbit) {
        body.orbit.phase += body.orbit.speed * dt;
        body.x = body.orbit.parent.x + Math.cos(body.orbit.phase) * body.orbit.dist;
        body.y = body.orbit.parent.y + Math.sin(body.orbit.phase) * body.orbit.dist;
      }
      const contact = body.r + SHIP.radius;
      const reach = gap(ship, body);
      if (body.kind === 'moon' || body.kind === 'gate') {
        if (reach < contact) {
          const angle = Math.atan2(ship.y - body.y, ship.x - body.x);
          ship.x = body.x + Math.cos(angle) * contact;
          ship.y = body.y + Math.sin(angle) * contact;
          ship.vx *= 0.2;
          ship.vy *= 0.2;
          if (body.kind === 'gate' && world.shards >= 4 && world.screen === 'play') finishRun('won');
        }
        continue;
      }
      if (reach >= contact) continue;
      const angle = Math.atan2(ship.y - body.y, ship.x - body.x);
      ship.x = body.x + Math.cos(angle) * contact;
      ship.y = body.y + Math.sin(angle) * contact;
      const incoming = Math.hypot(ship.vx, ship.vy);
      ship.vx *= -0.25;
      ship.vy *= -0.25;
      if (incoming > 210) world.damage(Math.min(14, incoming / 40), 'Grazed ' + (body.name || 'the surface') + '. Keep clear.');
      if (body.kind === 'gate' && world.shards >= 4) finishRun('won');
    }
  }

  function runRocks(dt) {
    const ship = world.ship;
    const damp = Math.exp(-0.5 * dt);
    for (const rock of world.rocks) {
      rock.angle += rock.spin * dt;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.vx *= damp;
      rock.vy *= damp;
      const contact = rock.r + SHIP.radius;
      if (gap(ship, rock) >= contact) continue;
      const angle = Math.atan2(ship.y - rock.y, ship.x - rock.x);
      ship.x = rock.x + Math.cos(angle) * contact;
      ship.y = rock.y + Math.sin(angle) * contact;
      const incoming = Math.hypot(ship.vx, ship.vy);
      ship.vx = Math.cos(angle) * 90;
      ship.vy = Math.sin(angle) * 90;
      if (incoming > 100) world.damage(Math.min(12, 3 + incoming / 60), 'Asteroid strike. The hull is holding.');
    }
  }

  function runWardens(dt) {
    const ship = world.ship;
    for (const warden of world.wardens) {
      const hunting = warden.rage > 0 || gap(ship, warden) < WARDEN.sense;
      warden.rage = Math.max(0, warden.rage - dt);
      const heading = Math.atan2(
        (hunting ? ship.y : warden.homeY) - warden.y,
        (hunting ? ship.x : warden.homeX) - warden.x,
      );
      const accel = hunting ? 320 : 120;
      warden.vx += Math.cos(heading) * accel * dt;
      warden.vy += Math.sin(heading) * accel * dt;
      const cap = warden.rage > 0 ? WARDEN.rageSpeed : WARDEN.speed;
      const speed = Math.hypot(warden.vx, warden.vy);
      if (speed > cap) {
        warden.vx = (warden.vx / speed) * cap;
        warden.vy = (warden.vy / speed) * cap;
      }
      warden.x += warden.vx * dt;
      warden.y += warden.vy * dt;
      warden.angle = Math.atan2(warden.vy, warden.vx);
      warden.phase += dt * 2.4;
      if (gap(ship, warden) >= WARDEN.radius + SHIP.radius + 2) continue;
      const away = Math.atan2(ship.y - warden.y, ship.x - warden.x);
      ship.vx += Math.cos(away) * WARDEN.knock;
      ship.vy += Math.sin(away) * WARDEN.knock;
      warden.vx -= Math.cos(away) * 200;
      warden.vy -= Math.sin(away) * 200;
      world.damage(WARDEN.damage, 'A warden raked the hull.');
    }
  }

  function runScan(dt, controls) {
    const ship = world.ship;
    const target = world.scanTargetNear();
    ship.scanTarget = target;
    if (target && controls.scan) {
      ship.scanHold += dt;
      const need = target.kind === 'beacon' ? BEACON.scanSeconds : SHIP.scanSeconds;
      ship.scanProgress = Math.min(1, ship.scanHold / need);
      if (Math.random() < dt * 12) {
        world.addParticle(
          target.x + world.rng.range(-target.r, target.r),
          target.y + world.rng.range(-target.r, target.r),
          0, -40, 0.6, 1.8, '#6ff2e4', 'spark',
        );
      }
      if (ship.scanProgress >= 1) {
        ship.scanHold = 0;
        ship.scanProgress = 0;
        world.finishScan(target);
      }
      return;
    }
    ship.scanHold = Math.max(0, ship.scanHold - dt * 3);
    ship.scanProgress = ship.scanHold > 0 ? ship.scanProgress * Math.exp(-6 * dt) : 0;
  }

  function runSparks(dt) {
    for (const ring of world.rings) {
      ring.life -= dt;
      ring.r += (ring.max - ring.r) * Math.min(1, dt * 6);
    }
    world.rings = world.rings.filter((ring) => ring.life > 0);

    const damp = Math.exp(-1.6 * dt);
    const flameShrink = Math.exp(-3 * dt);
    for (const particle of world.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= damp;
      particle.vy *= damp;
      if (particle.kind === 'flame') particle.size *= flameShrink;
    }
    world.particles = world.particles.filter((particle) => particle.life > 0);
  }

  world.step = (dt, controls) => {
    if (world.screen !== 'play' && world.screen !== 'title') return world;
    const ship = world.ship;
    if (!ship) return world;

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
      finishRun('lost', 'The sector collapsed before the Kestrel could jump.');
      return world;
    }

    const input = controls || { x: 0, y: 0, boost: false, scan: false, pulse: false };
    ship.invuln = Math.max(0, ship.invuln - dt);
    ship.pulseCd = Math.max(0, ship.pulseCd - dt);

    steer(ship, dt, input);
    runBodies(dt);
    runRocks(dt);
    runWardens(dt);

    if (ship.invuln > 0.9) {
      world.addParticle(ship.x, ship.y, world.rng.range(-60, 60), world.rng.range(-60, 60), 0.6, 2, '#ff5f6d', 'spark');
    }

    runScan(dt, input);
    if (input.pulse) world.firePulse();
    runSparks(dt);

    world.score = Math.max(world.score, 0);
    return world;
  };

  world.reset(seed);
  return world;
}
