// The deep field: the far sky behind the sector. A seeded galactic band, dust lanes and a few
// distant galaxies are baked once into an offscreen sheet; each frame only slides that sheet by a
// fraction of the camera's travel and adds a meteor now and then. Nothing here reads or writes the
// world, so the layer is pure scenery and costs one drawImage a frame.
import { VIEW } from './config.js';

const TURN = Math.PI * 2;
const BAND_TILT = -0.42;
const SHEET_PAD = 160;
const PARALLAX = 0.014;
const METEOR_GAP = 11;

/** Small, fast, deterministic generator: the same sector always gets the same far sky. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A point on the band's own axis: u runs along it, v across it, both in screen pixels. */
function bandPoint(u, v) {
  const cos = Math.cos(BAND_TILT);
  const sin = Math.sin(BAND_TILT);
  return {
    x: VIEW.width / 2 + u * cos - v * sin,
    y: VIEW.height / 2 + u * sin + v * cos,
  };
}

/** One soft puff of light, used for the band's haze and its brighter core. */
function puff(ctx, x, y, radius, colour, alpha) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, colour);
  glow.addColorStop(0.45, colour);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TURN);
  ctx.fill();
}

/** A dark lane of dust: a long, slightly wobbled stroke laid across the band. */
function dustLane(ctx, rand, offset) {
  const steps = 7;
  const points = [];
  for (let step = 0; step <= steps; step += 1) {
    const u = -760 + (step / steps) * 1520;
    const v = offset + Math.sin(step * 0.9 + offset * 0.01) * 46 + (rand() - 0.5) * 34;
    points.push(bandPoint(u, v));
  }
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let step = 1; step < points.length; step += 1) {
    const previous = points[step - 1];
    const point = points[step];
    const midX = (previous.x + point.x) / 2;
    const midY = (previous.y + point.y) / 2;
    ctx.quadraticCurveTo(previous.x, previous.y, midX, midY);
  }
  ctx.strokeStyle = 'rgba(3,5,12,0.3)';
  ctx.lineWidth = 16 + rand() * 26;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** A distant galaxy: a tilted disc with a warm core and two faint spiral arms. */
function galaxy(ctx, rand) {
  const u = (rand() - 0.5) * 1500;
  const v = (rand() - 0.5) * 420;
  const at = bandPoint(u, v);
  const spin = rand() * TURN;
  const radius = 12 + rand() * 28;
  const tilt = 0.24 + rand() * 0.5;
  const warmth = rand() > 0.5 ? 'rgba(240,214,180,' : 'rgba(186,206,255,';
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(spin);
  ctx.scale(1, tilt);
  puff(ctx, 0, 0, radius * 1.9, warmth + '20)', 0.35);
  puff(ctx, 0, 0, radius * 0.7, warmth + '4a)', 0.45);
  ctx.strokeStyle = warmth + '2e)';
  ctx.lineWidth = Math.max(1, radius * 0.06);
  for (const side of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, side, side + 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

/** Bakes the whole far sky once: haze first, dust over it, then the galaxies. */
function bakeSheet() {
  const sheet = document.createElement('canvas');
  sheet.width = VIEW.width + SHEET_PAD * 2;
  sheet.height = VIEW.height + SHEET_PAD * 2;
  const ctx = sheet.getContext('2d');
  ctx.translate(SHEET_PAD, SHEET_PAD);
  const rand = mulberry32(0x51a7c0de);

  // A broad veil so the band reads as a direction in the sky rather than a bright stripe.
  for (let index = 0; index < 26; index += 1) {
    const u = (rand() - 0.5) * 1700;
    const v = (rand() - 0.5) * 130;
    const at = bandPoint(u, v);
    const hue = rand() > 0.55 ? 'rgba(96,122,178,' : 'rgba(150,134,170,';
    puff(ctx, at.x, at.y, 190 + rand() * 170, hue + '10)', 0.42);
  }

  // Grains along the band: many small motes, denser near its axis.
  for (let index = 0; index < 150; index += 1) {
    const u = (rand() - 0.5) * 1800;
    const spread = (rand() + rand() + rand() - 1.5) / 1.5;
    const at = bandPoint(u, spread * 180);
    const warm = rand() > 0.6;
    puff(ctx, at.x, at.y, 5 + rand() * 22, warm ? 'rgba(255,232,198,0.5)' : 'rgba(206,224,255,0.5)', 0.03 + rand() * 0.05);
  }

  // The core: a few warm puffs where the old light pools.
  const core = bandPoint(180, -20);
  puff(ctx, core.x, core.y, 360, 'rgba(255,224,186,0.20)', 0.1);
  puff(ctx, core.x + 120, core.y + 40, 210, 'rgba(255,208,150,0.16)', 0.08);
  ctx.globalAlpha = 1;

  // Dust lanes cut the band into ribbons, which is what makes it read as a galaxy.
  for (let index = 0; index < 6; index += 1) {
    ctx.save();
    dustLane(ctx, rand, (index - 2.5) * 34);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // A handful of far galaxies, each no more than a smudge at this distance.
  for (let index = 0; index < 7; index += 1) {
    galaxy(ctx, rand);
  }
  ctx.globalAlpha = 1;
  return sheet;
}

/** One meteor every few seconds, seeded by the slot so it never repeats exactly. */
function paintMeteor(ctx, time) {
  const slot = Math.floor(time / METEOR_GAP);
  const phase = time - slot * METEOR_GAP;
  if (phase > 1.15) return;
  const rand = mulberry32(0x9e3779b9 ^ slot);
  const start = { x: VIEW.width * (0.05 + rand() * 0.85), y: -30 + rand() * VIEW.height * 0.45 };
  const angle = 0.55 + rand() * 0.35;
  const travel = 420 + rand() * 360;
  const progress = phase / 1.15;
  const head = { x: start.x + Math.cos(angle) * travel * progress, y: start.y + Math.sin(angle) * travel * progress };
  const tail = { x: head.x - Math.cos(angle) * 90, y: head.y - Math.sin(angle) * 90 };
  const fade = Math.sin(progress * Math.PI);
  const streak = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  streak.addColorStop(0, 'rgba(200,220,255,0)');
  streak.addColorStop(1, 'rgba(240,248,255,' + (0.55 * fade).toFixed(3) + ')');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = streak;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.restore();
}

export function createDeepField() {
  const sheet = bakeSheet();

  function paint(ctx, camera, time) {
    const offsetX = -SHEET_PAD - camera.x * PARALLAX;
    const offsetY = -SHEET_PAD - camera.y * PARALLAX;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.drawImage(sheet, Math.round(offsetX), Math.round(offsetY));
    ctx.restore();
    paintMeteor(ctx, time);
  }

  return { paint };
}
