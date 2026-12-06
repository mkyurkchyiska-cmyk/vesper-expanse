// Everything the canvas paints before the interface: the void, the stars, the sector's bodies,
// the Kestrel, the wardens and the sparks between them. The renderer only reads the world.
import { COLORS, SECTOR, SHIP, VIEW } from './config.js';

const TYPE_COLORS = {
  rock: ['#6b5a4e', '#2a211d', '#c9a887'],
  ice: ['#8fd8ea', '#20405c', '#e6fbff'],
  gas: ['#c9a06a', '#3d2a1c', '#f3d9a6'],
  lava: ['#e0613b', '#2a0f0a', '#ffb56b'],
  ocean: ['#3b7fc4', '#0c1e3a', '#9ad7ff'],
};

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = [];
  const dust = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 160, 90][layer];
    for (let index = 0; index < count; index += 1) {
      stars.push({
        x: Math.random() * VIEW.width,
        y: Math.random() * VIEW.height,
        r: layer === 0 ? 0.6 + Math.random() * 0.8 : 1 + Math.random() * 1.6,
        a: 0.2 + Math.random() * 0.6,
        layer,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }
  for (let index = 0; index < 70; index += 1) {
    dust.push({ x: Math.random() * VIEW.width, y: Math.random() * VIEW.height, r: 0.6 + Math.random() * 1.1, a: 0.06 + Math.random() * 0.12 });
  }

  const camera = { x: SECTOR.width / 2, y: SECTOR.height / 2, zoom: 1, shakeX: 0, shakeY: 0 };

  function fit() {
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.style.width = VIEW.width * scale + 'px';
    canvas.style.height = VIEW.height * scale + 'px';
  }
  fit();
  window.addEventListener('resize', fit);

  function follow(ship, dt, drift) {
    const lead = 0.18;
    const targetX = ship.x + ship.vx * lead;
    const targetY = ship.y + ship.vy * lead;
    const k = 1 - Math.exp(-(drift ? 0.6 : 4.5) * dt);
    camera.x += (targetX - camera.x) * k;
    camera.y += (targetY - camera.y) * k;
    camera.x = Math.max(VIEW.width / 2, Math.min(SECTOR.width - VIEW.width / 2, camera.x));
    camera.y = Math.max(VIEW.height / 2, Math.min(SECTOR.height - VIEW.height / 2, camera.y));
  }

  function shake(world) {
    const amount = world.shake;
    camera.shakeX = (Math.random() - 0.5) * amount;
    camera.shakeY = (Math.random() - 0.5) * amount;
  }

  function begin(world, dt, drift) {
    follow(world.ship || { x: SECTOR.width / 2, y: SECTOR.height / 2, vx: 0, vy: 0 }, dt, drift);
    shake(world);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const gradient = ctx.createRadialGradient(VIEW.width * 0.5, VIEW.height * 0.52, 80, VIEW.width * 0.5, VIEW.height * 0.52, VIEW.width * 0.78);
    gradient.addColorStop(0, '#0a1024');
    gradient.addColorStop(0.55, COLORS.void);
    gradient.addColorStop(1, '#02030a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function toScreen(x, y) {
    return {
      x: x - camera.x + VIEW.width / 2 + camera.shakeX,
      y: y - camera.y + VIEW.height / 2 + camera.shakeY,
    };
  }

  function drawStars(time, drift) {
    for (const star of stars) {
      const speed = 0.02 + star.layer * 0.05;
      let x = star.x - (camera.x * speed) % VIEW.width;
      let y = star.y - (camera.y * speed) % VIEW.height;
      if (x < 0) x += VIEW.width;
      if (y < 0) y += VIEW.height;
      const twinkle = 0.65 + Math.sin(time * 1.6 + star.twinkle) * 0.35;
      ctx.globalAlpha = star.a * twinkle;
      ctx.fillStyle = star.layer === 2 ? '#a9c7ff' : '#e8f1ff';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const mote of dust) {
      const x = mote.x - camera.x * 0.12;
      const y = mote.y - camera.y * 0.12;
      ctx.globalAlpha = mote.a;
      ctx.fillStyle = '#7fa4ff';
      ctx.beginPath();
      ctx.arc(((x % VIEW.width) + VIEW.width) % VIEW.width, ((y % VIEW.height) + VIEW.height) % VIEW.height, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNebulas(time) {
    ctx.globalCompositeOperation = 'lighter';
    for (const nebula of world0.nebulas) {
      const p = toScreen(nebula.x, nebula.y);
      if (p.x < -nebula.r || p.y < -nebula.r || p.x > VIEW.width + nebula.r || p.y > VIEW.height + nebula.r) continue;
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, nebula.r);
      gradient.addColorStop(0, nebula.hue + 'cc');
      gradient.addColorStop(0.4, nebula.hue + '55');
      gradient.addColorStop(1, nebula.hue + '00');
      ctx.globalAlpha = 0.32 + Math.sin(time * 0.3 + nebula.phase) * 0.05;
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nebula.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  let world0 = null;

  function drawStarsField() {}

  function drawBody(body, time) {
    const p = toScreen(body.x, body.y);
    const r = body.r;
    if (p.x < -r * 2.4 || p.y < -r * 2.4 || p.x > VIEW.width + r * 2.4 || p.y > VIEW.height + r * 2.4) return;
    if (body.kind === 'beacon') {
      drawBeacon(body, p, time);
      return;
    }
    if (body.kind === 'gate') {
      drawGate(body, p, time);
      return;
    }
    if (body.kind === 'derelict') {
      drawDerelict(body, p, time);
      return;
    }
    const palette = TYPE_COLORS[body.type] || TYPE_COLORS.rock;
    ctx.save();
    ctx.translate(p.x, p.y);

    if (body.atmosphere) {
      const glow = ctx.createRadialGradient(0, 0, r * 0.82, 0, 0, r * 1.32);
      glow.addColorStop(0, palette[2] + '55');
      glow.addColorStop(1, palette[2] + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
      ctx.fill();
    }

    if (body.ring && body.kind === 'planet') {
      ctx.save();
      ctx.rotate(body.tilt);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = palette[2];
      ctx.lineWidth = Math.max(3, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = Math.max(8, r * 0.18);
      ctx.strokeStyle = palette[1];
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.55, r * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    const sphere = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    sphere.addColorStop(0, palette[2]);
    sphere.addColorStop(0.35, palette[0]);
    sphere.addColorStop(1, palette[1]);
    ctx.fillStyle = sphere;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    if (body.type === 'gas') {
      for (let band = -4; band <= 4; band += 1) {
        const y = (band / 5) * r;
        ctx.globalAlpha = 0.18 + hash(body.seed + band) * 0.16;
        ctx.fillStyle = band % 2 === 0 ? palette[2] : palette[1];
        ctx.beginPath();
        ctx.ellipse(0, y, r * (1.05 - Math.abs(band) * 0.05), r * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = palette[1];
      ctx.beginPath();
      ctx.ellipse(r * 0.32, r * 0.22, r * 0.24, r * 0.13, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let blob = 0; blob < 9; blob += 1) {
        const angle = hash(body.seed + blob) * Math.PI * 2 + body.angle;
        const dist = hash(body.seed + blob * 3) * r * 0.75;
        const size = r * (0.12 + hash(body.seed + blob * 7) * 0.26);
        ctx.globalAlpha = 0.16 + hash(body.seed + blob * 11) * 0.2;
        ctx.fillStyle = blob % 2 === 0 ? palette[2] : palette[1];
        ctx.beginPath();
        ctx.arc(Math.cos(angle) * dist, Math.sin(angle) * dist, size, 0, Math.PI * 2);
        ctx.fill();
      }
      if (body.type === 'ice') {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#eafcff';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.72, r * 0.62, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (body.type === 'lava') {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = '#ffb56b';
        ctx.lineWidth = Math.max(1.4, r * 0.03);
        for (let crack = 0; crack < 5; crack += 1) {
          ctx.beginPath();
          const start = hash(body.seed + crack) * Math.PI * 2;
          ctx.moveTo(Math.cos(start) * r * 0.15, Math.sin(start) * r * 0.15);
          for (let step = 1; step <= 4; step += 1) {
            const angle = start + (hash(body.seed + crack * 13 + step) - 0.5) * 1.6;
            ctx.lineTo(Math.cos(angle) * r * step * 0.22, Math.sin(angle) * r * step * 0.22);
          }
          ctx.stroke();
        }
      }
    }

    const shadow = ctx.createRadialGradient(r * 0.45, r * 0.5, r * 0.2, r * 0.2, r * 0.25, r * 1.5);
    shadow.addColorStop(0, 'rgba(2,3,10,0)');
    shadow.addColorStop(0.55, 'rgba(2,3,10,0.25)');
    shadow.addColorStop(1, 'rgba(2,3,10,0.85)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = shadow;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(180,220,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    if (body.scanned) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = COLORS.mint;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 9 + Math.sin(time * 2 + body.seed) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawBeacon(body, p, time) {
    const alive = !body.looted;
    ctx.save();
    ctx.translate(p.x, p.y);
    const pulse = 0.6 + Math.sin(time * 2.2 + body.seed) * 0.2;
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, body.r * 4.2);
    glow.addColorStop(0, (alive ? '#6ff2e4' : '#42506b') + '88');
    glow.addColorStop(1, '#6ff2e400');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = alive ? COLORS.cyan : '#4a5a78';
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 3; ring += 1) {
      const rr = body.r + 16 + ring * 18;
      ctx.save();
      ctx.rotate(body.angle * (ring % 2 === 0 ? 1 : -1) + ring);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(body.angle * 0.4);
    const shard = alive ? '#a8fff4' : '#5b6a86';
    ctx.fillStyle = shard;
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

  function drawGate(body, p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const open = body.scanned || world0.shards >= 4;
    const energy = open ? COLORS.cyan : '#5f6f96';
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, body.r * 3.4);
    glow.addColorStop(0, (open ? '#6ff2e4' : '#28324a') + '99');
    glow.addColorStop(1, '#6ff2e400');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = energy;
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
    ctx.arc(0, 0, body.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    if (open) {
      ctx.globalAlpha = 0.35 + Math.sin(time * 3) * 0.15;
      ctx.fillStyle = '#6ff2e4';
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawDerelict(body, p, time) {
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
      ctx.arc(-body.r * 0.55, -body.r * 0.2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawRocks(time) {
    for (const rock of world0.rocks) {
      const p = toScreen(rock.x, rock.y);
      if (p.x < -40 || p.y < -40 || p.x > VIEW.width + 40 || p.y > VIEW.height + 40) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.angle);
      ctx.fillStyle = '#3a4257';
      ctx.strokeStyle = '#6d7894';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const points = 7;
      for (let index = 0; index < points; index += 1) {
        const angle = (index / points) * Math.PI * 2;
        const radius = rock.r * (0.72 + hash(rock.seeds[index % 3] + index) * 0.4);
        if (index === 0) ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        else ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#9aa8c8';
      ctx.beginPath();
      ctx.arc(-rock.r * 0.2, -rock.r * 0.2, rock.r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawWarden(warden, time) {
    const p = toScreen(warden.x, warden.y);
    if (p.x < -60 || p.y < -60 || p.x > VIEW.width + 60 || p.y > VIEW.height + 60) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(warden.angle);
    const hot = warden.rage > 0;
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
    glow.addColorStop(0, hot ? '#ff5f6d66' : '#6ff2e433');
    glow.addColorStop(1, '#00000000');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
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
    ctx.arc(5, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawShip(world, time) {
    const ship = world.ship;
    if (!ship || !ship.alive) return;
    const p = toScreen(ship.x, ship.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    const engine = ship.throttle;
    if (engine > 0.05) {
      const flame = 14 + engine * 18 + Math.sin(time * 30) * 4;
      const grad = ctx.createLinearGradient(-16, 0, -16 - flame, 0);
      grad.addColorStop(0, ship.boost > 0.2 ? '#b18cff' : '#ffcb6b');
      grad.addColorStop(0.5, '#ff7a9c');
      grad.addColorStop(1, '#ff7a9c00');
      ctx.fillStyle = grad;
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
    ctx.ellipse(4, 0, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6ff2e4';
    ctx.beginPath();
    ctx.arc(5.5, 0, 2.1, 0, Math.PI * 2);
    ctx.fill();
    if (ship.invuln > 0) {
      ctx.strokeStyle = '#ff5f6d';
      ctx.globalAlpha = 0.4 + Math.sin(time * 20) * 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (ship.scanTarget && ship.scanProgress > 0) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#6ff2e4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + ship.scanProgress * Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawRings() {
    for (const ring of world0.rings) {
      const p = toScreen(ring.x, ring.y);
      ctx.globalAlpha = Math.max(0, ring.life);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles() {
    for (const particle of world0.particles) {
      const p = toScreen(particle.x, particle.y);
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.4, particle.size * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLabels(world, time) {
    const ship = world.ship;
    for (const body of world.bodies) {
      if (body.kind === 'moon') continue;
      const p = toScreen(body.x, body.y);
      if (p.x < 70 || p.y < 70 || p.x > VIEW.width - 70 || p.y > VIEW.height - 210) continue;
      const near = ship && Math.hypot(ship.x - body.x, ship.y - body.y) < 700;
      if (!near && !body.scanned) continue;
      const label = body.kind === 'beacon' ? (body.looted ? 'Beacon (spent)' : 'Vesper Beacon') : body.kind === 'gate' ? 'Rift Gate' : body.name;
      ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      const y = body.kind === 'beacon' ? p.y - body.r - 46 : p.y + body.r + 22;
      ctx.globalAlpha = near ? 0.9 : 0.45;
      ctx.fillStyle = body.kind === 'beacon' ? '#6ff2e4' : body.kind === 'gate' ? '#ffcb6b' : '#c9d8f5';
      ctx.fillText(label.toUpperCase(), p.x, y);
      if (near && body.kind === 'planet') {
        ctx.globalAlpha = 0.6;
        ctx.font = '500 11px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillStyle = body.scanned ? '#8dffc4' : '#7d8db3';
        ctx.fillText(body.scanned ? 'SURVEYED' : 'UNCHARTED', p.x, y + 18);
      }
      if (near && body.kind === 'beacon' && !body.looted) {
        ctx.globalAlpha = 0.7;
        ctx.font = '500 10px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillStyle = '#8dffc4';
        ctx.fillText('SHARD SIGNAL', p.x, y + 16);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawScanBeam(world, time) {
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
    ctx.arc(to.x, to.y, body.r + 8 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawWorld(world, time, dt, drift) {
    world0 = world;
    begin(world, dt, drift);
    drawNebulas(time);
    drawStars(time, drift);
    const sorted = world.bodies.slice().sort((a, b) => a.r - b.r);
    for (const body of sorted) drawBody(body, time);
    drawRocks(time);
    drawRings();
    drawParticles();
    drawWardensLayer(world);
    drawShip(world, time);
    drawScanBeam(world, time);
    drawLabels(world, time);
    if (world.flash > 0.02) {
      ctx.fillStyle = 'rgba(255,80,100,' + Math.min(0.35, world.flash * 0.4) + ')';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function drawWardensLayer(world) {
    for (const warden of world.wardens) drawWarden(warden, 0);
  }

  function snap(x, y) {
    camera.x = Math.max(VIEW.width / 2, Math.min(SECTOR.width - VIEW.width / 2, x));
    camera.y = Math.max(VIEW.height / 2, Math.min(SECTOR.height - VIEW.height / 2, y));
  }

  return {
    drawWorld,
    toScreen,
    snap,
    camera,
    getContext: () => ctx,
  };
}
