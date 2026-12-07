// The canvas painter: the void, the drifting stars, the sector's bodies, the Kestrel, the wardens and
// the sparks between them. Every function here reads the world; nothing here writes to it.
//
// The frame is painted in one pass, back to front: void, nebulas, starfield, bodies (smallest radius
// first), rocks, shock rings, particles, wardens, the ship, the scan beam, labels, hit flash.
import { COLORS, SECTOR, VIEW } from './config.js';
import { createDeepField } from './deepfield.js';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const TAU = Math.PI * 2;

// Each surface type reads as [mid tone, shadow, highlight] so one body can be lit from one place.
const SURFACE = {
  rock: ['#6b5a4e', '#2a211d', '#c9a887'],
  ice: ['#8fd8ea', '#20405c', '#e6fbff'],
  gas: ['#c9a06a', '#3d2a1c', '#f3d9a6'],
  lava: ['#e0613b', '#2a0f0a', '#ffb56b'],
  ocean: ['#3b7fc4', '#0c1e3a', '#9ad7ff'],
};

const STAR_COUNTS = [260, 160, 90];
const DUST_COUNT = 70;
const LABEL_FONT = '600 13px ' + MONO;
const SMALL_FONT = '500 11px ' + MONO;
const TINY_FONT = '500 10px ' + MONO;

/** A stable pseudo-random 0..1 for a number, so a body's blemishes never move between frames. */
function noise(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  // Parallax sky: three star layers, plus a slow veil of dust closer to the camera.
  const stars = [];
  for (let layer = 0; layer < STAR_COUNTS.length; layer += 1) {
    const size = layer === 0 ? 0.8 : 1.6;
    for (let index = 0; index < STAR_COUNTS[layer]; index += 1) {
      stars.push({
        x: Math.random() * VIEW.width,
        y: Math.random() * VIEW.height,
        r: layer === 0 ? 0.6 + Math.random() * size : 1 + Math.random() * size,
        a: 0.2 + Math.random() * 0.6,
        layer,
        twinkle: Math.random() * TAU,
      });
    }
  }
  const dust = [];
  for (let index = 0; index < DUST_COUNT; index += 1) {
    dust.push({
      x: Math.random() * VIEW.width,
      y: Math.random() * VIEW.height,
      r: 0.6 + Math.random() * 1.1,
      a: 0.06 + Math.random() * 0.12,
    });
  }

  const camera = { x: SECTOR.width / 2, y: SECTOR.height / 2, shakeX: 0, shakeY: 0 };
  const deepField = createDeepField();

  function fit() {
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.style.width = VIEW.width * scale + 'px';
    canvas.style.height = VIEW.height * scale + 'px';
  }
  fit();
  window.addEventListener('resize', fit);

  function pinCamera(x, y) {
    camera.x = clamp(x, VIEW.width / 2, SECTOR.width - VIEW.width / 2);
    camera.y = clamp(y, VIEW.height / 2, SECTOR.height - VIEW.height / 2);
  }

  /** Ease the camera toward a point ahead of the ship; `drift` is the slow title-screen glide. */
  function followCamera(ship, dt, drift) {
    const easing = 1 - Math.exp(-(drift ? 0.6 : 4.5) * dt);
    camera.x += (ship.x + ship.vx * 0.18 - camera.x) * easing;
    camera.y += (ship.y + ship.vy * 0.18 - camera.y) * easing;
    pinCamera(camera.x, camera.y);
  }

  function jitterCamera(amount) {
    camera.shakeX = (Math.random() - 0.5) * amount;
    camera.shakeY = (Math.random() - 0.5) * amount;
  }

  function toScreen(x, y) {
    return {
      x: x - camera.x + VIEW.width / 2 + camera.shakeX,
      y: y - camera.y + VIEW.height / 2 + camera.shakeY,
    };
  }

  function onScreen(p, margin) {
    return !(p.x < -margin || p.y < -margin || p.x > VIEW.width + margin || p.y > VIEW.height + margin);
  }

  function paintVoid() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const glow = ctx.createRadialGradient(
      VIEW.width * 0.5, VIEW.height * 0.52, 80,
      VIEW.width * 0.5, VIEW.height * 0.52, VIEW.width * 0.78,
    );
    glow.addColorStop(0, '#0a1024');
    glow.addColorStop(0.55, COLORS.void);
    glow.addColorStop(1, '#02030a');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function paintNebulas(nebulas, time) {
    ctx.globalCompositeOperation = 'lighter';
    for (const nebula of nebulas) {
      const p = toScreen(nebula.x, nebula.y);
      if (!onScreen(p, nebula.r)) continue;
      const haze = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, nebula.r);
      haze.addColorStop(0, nebula.hue + 'cc');
      haze.addColorStop(0.4, nebula.hue + '55');
      haze.addColorStop(1, nebula.hue + '00');
      ctx.globalAlpha = 0.32 + Math.sin(time * 0.3 + nebula.phase) * 0.05;
      ctx.fillStyle = haze;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nebula.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function paintStars(time) {
    // Offsets depend only on the camera, so each layer's scroll is worked out once for the whole frame
    // instead of once per star: 510 arcs stay, 510 modulo pairs per layer go.
    const scroll = [0, 1, 2].map((layer) => {
      const drift = 0.02 + layer * 0.05;
      return { x: (camera.x * drift) % VIEW.width, y: (camera.y * drift) % VIEW.height };
    });
    for (const star of stars) {
      const shift = scroll[star.layer];
      let x = star.x - shift.x;
      let y = star.y - shift.y;
      if (x < 0) x += VIEW.width;
      if (y < 0) y += VIEW.height;
      ctx.globalAlpha = star.a * (0.65 + Math.sin(time * 1.6 + star.twinkle) * 0.35);
      ctx.fillStyle = star.layer === 2 ? '#a9c7ff' : '#e8f1ff';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#7fa4ff';
    for (const mote of dust) {
      ctx.globalAlpha = mote.a;
      ctx.beginPath();
      ctx.arc(
        (((mote.x - camera.x * 0.12) % VIEW.width) + VIEW.width) % VIEW.width,
        (((mote.y - camera.y * 0.12) % VIEW.height) + VIEW.height) % VIEW.height,
        mote.r, 0, TAU,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintPlanet(body, p, time) {
    const palette = SURFACE[body.type] || SURFACE.rock;
    const r = body.r;
    ctx.save();
    ctx.translate(p.x, p.y);

    if (body.atmosphere) {
      const halo = ctx.createRadialGradient(0, 0, r * 0.82, 0, 0, r * 1.32);
      halo.addColorStop(0, palette[2] + '55');
      halo.addColorStop(1, palette[2] + '00');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, TAU);
      ctx.fill();
    }

    if (body.ring && body.kind === 'planet') {
      ctx.save();
      ctx.rotate(body.tilt);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = palette[2];
      ctx.lineWidth = Math.max(3, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = palette[1];
      ctx.lineWidth = Math.max(8, r * 0.18);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.55, r * 0.36, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Everything below happens inside the disc: bands, blemishes, caps, cracks, then the terminator.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    const sphere = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    sphere.addColorStop(0, palette[2]);
    sphere.addColorStop(0.35, palette[0]);
    sphere.addColorStop(1, palette[1]);
    ctx.fillStyle = sphere;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    if (body.type === 'gas') {
      paintGasBands(body, palette);
    } else {
      paintBlemishes(body, palette);
      if (body.type === 'ice') {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#eafcff';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.72, r * 0.62, r * 0.18, 0, 0, TAU);
        ctx.fill();
      }
      if (body.type === 'lava') paintLavaCracks(body, r);
    }

    const shade = ctx.createRadialGradient(r * 0.45, r * 0.5, r * 0.2, r * 0.2, r * 0.25, r * 1.5);
    shade.addColorStop(0, 'rgba(2,3,10,0)');
    shade.addColorStop(0.55, 'rgba(2,3,10,0.25)');
    shade.addColorStop(1, 'rgba(2,3,10,0.85)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = shade;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(180,220,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    if (body.scanned) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = COLORS.mint;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 9 + Math.sin(time * 2 + body.seed) * 2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function paintGasBands(body, palette) {
    const r = body.r;
    for (let band = -4; band <= 4; band += 1) {
      ctx.globalAlpha = 0.18 + noise(body.seed + band) * 0.16;
      ctx.fillStyle = band % 2 === 0 ? palette[2] : palette[1];
      ctx.beginPath();
      ctx.ellipse(0, (band / 5) * r, r * (1.05 - Math.abs(band) * 0.05), r * 0.09, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.ellipse(r * 0.32, r * 0.22, r * 0.24, r * 0.13, 0.3, 0, TAU);
    ctx.fill();
  }

  function paintBlemishes(body, palette) {
    const r = body.r;
    for (let blob = 0; blob < 9; blob += 1) {
      const angle = noise(body.seed + blob) * TAU + body.angle;
      const dist = noise(body.seed + blob * 3) * r * 0.75;
      const size = r * (0.12 + noise(body.seed + blob * 7) * 0.26);
      ctx.globalAlpha = 0.16 + noise(body.seed + blob * 11) * 0.2;
      ctx.fillStyle = blob % 2 === 0 ? palette[2] : palette[1];
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * dist, Math.sin(angle) * dist, size, 0, TAU);
      ctx.fill();
    }
  }

  function paintLavaCracks(body, r) {
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#ffb56b';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    for (let crack = 0; crack < 5; crack += 1) {
      const start = noise(body.seed + crack) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(start) * r * 0.15, Math.sin(start) * r * 0.15);
      for (let step = 1; step <= 4; step += 1) {
        const angle = start + (noise(body.seed + crack * 13 + step) - 0.5) * 1.6;
        ctx.lineTo(Math.cos(angle) * r * step * 0.22, Math.sin(angle) * r * step * 0.22);
      }
      ctx.stroke();
    }
  }

  function paintBeacon(body, p, time) {
    const lit = !body.looted;
    ctx.save();
    ctx.translate(p.x, p.y);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, body.r * 4.2);
    glow.addColorStop(0, (lit ? '#6ff2e4' : '#42506b') + '88');
    glow.addColorStop(1, '#6ff2e400');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 4.2, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = lit ? COLORS.cyan : '#4a5a78';
    ctx.globalAlpha = 0.6 + Math.sin(time * 2.2 + body.seed) * 0.2;
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 3; ring += 1) {
      ctx.save();
      ctx.rotate(body.angle * (ring % 2 === 0 ? 1 : -1) + ring);
      ctx.beginPath();
      ctx.arc(0, 0, body.r + 16 + ring * 18, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(body.angle * 0.4);
    ctx.fillStyle = lit ? '#a8fff4' : '#5b6a86';
    ctx.beginPath();
    ctx.moveTo(0, -body.r);
    ctx.lineTo(body.r * 0.36, -body.r * 0.2);
    ctx.lineTo(body.r * 0.24, body.r * 0.7);
    ctx.lineTo(0, body.r);
    ctx.lineTo(-body.r * 0.24, body.r * 0.7);
    ctx.lineTo(-body.r * 0.36, -body.r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#eafffc';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function paintGate(body, p, time, open) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, body.r * 3.4);
    glow.addColorStop(0, (open ? '#6ff2e4' : '#28324a') + '99');
    glow.addColorStop(1, '#6ff2e400');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 3.4, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = open ? COLORS.cyan : '#5f6f96';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, body.r, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, body.r, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();

    ctx.save();
    ctx.rotate(time * 0.4);
    ctx.strokeStyle = '#b18cff';
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 0.72, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (open) {
      ctx.globalAlpha = 0.35 + Math.sin(time * 3) * 0.15;
      ctx.fillStyle = '#6ff2e4';
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 0.62, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function paintDerelict(body, p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(body.angle);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#4c566e';
    ctx.strokeStyle = '#8b9cc4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-body.r, 0);
    ctx.lineTo(-body.r * 0.3, -body.r * 0.55);
    ctx.lineTo(body.r * 0.8, -body.r * 0.3);
    ctx.lineTo(body.r, 0);
    ctx.lineTo(body.r * 0.5, body.r * 0.5);
    ctx.lineTo(-body.r * 0.4, body.r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0b1226';
    ctx.fillRect(-body.r * 0.1, -body.r * 0.22, body.r * 0.45, body.r * 0.18);
    if (!body.scanned) {
      ctx.globalAlpha = 0.4 + Math.sin(time * 5) * 0.3;
      ctx.fillStyle = '#ffcb6b';
      ctx.beginPath();
      ctx.arc(-body.r * 0.55, -body.r * 0.2, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function paintBodies(world, time) {
    const open = Boolean(world.gateOpen || world.shards >= 4);
    // Painter's order: a moon passes in front of its planet, a giant sits behind everything it hides.
    const ordered = world.bodies.slice().sort((a, b) => a.r - b.r);
    for (const body of ordered) {
      const p = toScreen(body.x, body.y);
      if (!onScreen(p, body.r * 2.4)) continue;
      switch (body.kind) {
        case 'beacon':
          paintBeacon(body, p, time);
          break;
        case 'gate':
          paintGate(body, p, time, Boolean(body.scanned) || open);
          break;
        case 'derelict':
          paintDerelict(body, p, time);
          break;
        default:
          paintPlanet(body, p, time);
      }
    }
  }

  function paintRocks(rocks) {
    for (const rock of rocks) {
      const p = toScreen(rock.x, rock.y);
      if (!onScreen(p, 40)) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.angle);
      ctx.fillStyle = '#3a4257';
      ctx.strokeStyle = '#6d7894';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let index = 0; index < 7; index += 1) {
        const angle = (index / 7) * TAU;
        const radius = rock.r * (0.72 + noise(rock.seeds[index % 3] + index) * 0.4);
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#9aa8c8';
      ctx.beginPath();
      ctx.arc(-rock.r * 0.2, -rock.r * 0.2, rock.r * 0.24, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function paintWarden(warden) {
    const p = toScreen(warden.x, warden.y);
    if (!onScreen(p, 60)) return;
    const hot = warden.rage > 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(warden.angle);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
    glow.addColorStop(0, hot ? '#ff5f6d66' : '#6ff2e433');
    glow.addColorStop(1, '#00000000');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#111a30';
    ctx.strokeStyle = hot ? '#ff8a96' : '#5f7196';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(4, -13);
    ctx.lineTo(-14, -9);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-14, 9);
    ctx.lineTo(4, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hot ? '#ff5f6d' : '#6ff2e4';
    ctx.globalAlpha = 0.7 + Math.sin(warden.phase * 3) * 0.3;
    ctx.beginPath();
    ctx.arc(5, 0, 3.4, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function paintShip(world, time) {
    const ship = world.ship;
    if (!ship || !ship.alive) return;
    const p = toScreen(ship.x, ship.y);
    const boosting = ship.boost > 0.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);

    if (ship.throttle > 0.05) {
      const flame = 14 + ship.throttle * 18 + Math.sin(time * 30) * 4;
      const plume = ctx.createLinearGradient(-16, 0, -16 - flame, 0);
      plume.addColorStop(0, boosting ? '#b18cff' : '#ffcb6b');
      plume.addColorStop(0.5, '#ff7a9c');
      plume.addColorStop(1, '#ff7a9c00');
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(-16 - flame, 0);
      ctx.lineTo(-14, 5);
      ctx.closePath();
      ctx.fill();
    }

    const hull = ctx.createLinearGradient(-16, 0, 20, 0);
    hull.addColorStop(0, '#7086b8');
    hull.addColorStop(0.55, '#d9e8ff');
    hull.addColorStop(1, '#9fb4e8');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#eaf4ff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(2, -11);
    ctx.lineTo(-13, -8);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-13, 8);
    ctx.lineTo(2, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0d1730';
    ctx.beginPath();
    ctx.ellipse(4, 0, 6.5, 3.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6ff2e4';
    ctx.beginPath();
    ctx.arc(5.5, 0, 2.1, 0, TAU);
    ctx.fill();

    if (ship.invuln > 0) {
      ctx.strokeStyle = '#ff5f6d';
      ctx.globalAlpha = 0.4 + Math.sin(time * 20) * 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 27, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (ship.scanTarget && ship.scanProgress > 0) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#6ff2e4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + ship.scanProgress * TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function paintShockRings(rings) {
    for (const ring of rings) {
      const p = toScreen(ring.x, ring.y);
      ctx.globalAlpha = Math.max(0, ring.life);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ring.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paintParticles(particles) {
    for (const particle of particles) {
      const p = toScreen(particle.x, particle.y);
      if (!onScreen(p, 8)) continue;
      const fade = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = fade;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.4, particle.size * fade), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** One label per body that is close or already charted; moons stay anonymous. */
  function paintLabels(world) {
    const ship = world.ship;
    ctx.textAlign = 'center';
    for (const body of world.bodies) {
      if (body.kind === 'moon') continue;
      const p = toScreen(body.x, body.y);
      if (p.x < 70 || p.y < 70 || p.x > VIEW.width - 70 || p.y > VIEW.height - 210) continue;
      const near = Boolean(ship) && Math.hypot(ship.x - body.x, ship.y - body.y) < 700;
      if (!near && !body.scanned) continue;

      const beacon = body.kind === 'beacon';
      const gate = body.kind === 'gate';
      const label = beacon ? (body.looted ? 'Beacon (spent)' : 'Vesper Beacon') : gate ? 'Rift Gate' : body.name;
      const y = beacon ? p.y - body.r - 46 : p.y + body.r + 22;
      ctx.font = LABEL_FONT;
      ctx.globalAlpha = near ? 0.9 : 0.45;
      ctx.fillStyle = beacon ? '#6ff2e4' : gate ? '#ffcb6b' : '#c9d8f5';
      ctx.fillText(label.toUpperCase(), p.x, y);
      if (!near) continue;

      if (body.kind === 'planet') {
        ctx.globalAlpha = 0.6;
        ctx.font = SMALL_FONT;
        ctx.fillStyle = body.scanned ? '#8dffc4' : '#7d8db3';
        ctx.fillText(body.scanned ? 'SURVEYED' : 'UNCHARTED', p.x, y + 18);
      } else if (beacon && !body.looted) {
        ctx.globalAlpha = 0.7;
        ctx.font = TINY_FONT;
        ctx.fillStyle = '#8dffc4';
        ctx.fillText('SHARD SIGNAL', p.x, y + 16);
      }
    }
    ctx.globalAlpha = 1;
  }

  function paintScanBeam(world, time) {
    const ship = world.ship;
    if (!ship || !ship.scanTarget || ship.scanProgress <= 0) return;
    const body = ship.scanTarget;
    const from = toScreen(ship.x, ship.y);
    const to = toScreen(body.x, body.y);
    ctx.save();
    ctx.globalAlpha = 0.16 + ship.scanProgress * 0.24;
    ctx.strokeStyle = '#6ff2e4';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -time * 60;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(to.x, to.y, body.r + 8 + Math.sin(time * 6) * 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawWorld(world, time, dt, drift) {
    const focus = world.ship || { x: SECTOR.width / 2, y: SECTOR.height / 2, vx: 0, vy: 0 };
    followCamera(focus, dt, drift);
    jitterCamera(world.shake);
    paintVoid();
    deepField.paint(ctx, camera, time);
    paintNebulas(world.nebulas, time);
    paintStars(time);
    paintBodies(world, time);
    paintRocks(world.rocks);
    paintShockRings(world.rings);
    paintParticles(world.particles);
    for (const warden of world.wardens) paintWarden(warden);
    paintShip(world, time);
    paintScanBeam(world, time);
    if (world.ship) paintLabels(world);
    if (world.flash > 0.02) {
      ctx.fillStyle = 'rgba(255,80,100,' + Math.min(0.35, world.flash * 0.4) + ')';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  return {
    drawWorld,
    toScreen,
    camera,
    snap: pinCamera,
    getContext: () => ctx,
  };
}
