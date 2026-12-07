// The interface drawn over the world: the mission strip, the collapse clock, the resource panel,
// the sector radar, the survey prompt, the discovery log and the three full-screen states.
// Everything here reads the world and paints; nothing here changes it.
import { COLORS, SHIP, SECTOR, VIEW } from './config.js';
import { drawChart } from './chart.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const TAU = Math.PI * 2;
const TOTAL_BEACONS = 4;

const MARGIN = 24;
const PANEL_FILL = 'rgba(7,12,26,';
const PANEL_LINE = 'rgba(120,160,220,0.22)';

/** A rounded slab with the interface's hairline border. */
function panel(ctx, x, y, width, height, alpha = 0.72) {
  ctx.fillStyle = PANEL_FILL + alpha + ')';
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 8);
  ctx.fill();
  ctx.stroke();
}

/** A labelled bar: the groove, the fill, the label above on the left and the percentage on the right. */
function bar(ctx, x, y, width, height, value, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, value));
  if (fill > 0.005) {
    const gradient = ctx.createLinearGradient(x, y, x + width, y);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color + '99');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(x, y, width * fill, height, height / 2);
    ctx.fill();
  }
  ctx.font = '600 10px ' + MONO;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(216,230,255,0.62)';
  ctx.fillText(label, x, y - 7);
  ctx.textAlign = 'right';
  ctx.fillStyle = color;
  ctx.fillText(Math.round(value * 100) + '%', x + width, y - 7);
}

function clockText(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

/** A slow blink between `low` and `high`, driven by the wall clock so it stays even at any frame rate. */
function blink(period, low, high) {
  return low + Math.sin(performance.now() / period) * (high - low);
}

function shardDiamond(ctx, x, y, filled) {
  ctx.fillStyle = filled ? COLORS.cyan : 'rgba(111,242,228,0.16)';
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 4, y);
  ctx.lineTo(x, y + 4);
  ctx.lineTo(x - 4, y);
  ctx.closePath();
  ctx.fill();
}

function drawMission(ctx, world) {
  panel(ctx, MARGIN, 20, 384, 62, 0.66);
  ctx.textAlign = 'left';
  ctx.font = '700 11px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('KESTREL  /  DEEP SURVEY', 40, 42);
  ctx.font = '600 13px ' + SANS;
  ctx.fillStyle = COLORS.text;
  const left = TOTAL_BEACONS - world.shards;
  ctx.fillText(
    world.shards >= TOTAL_BEACONS
      ? 'All shards recovered. Reach the Rift Gate.'
      : 'Recover ' + left + ' shard signals, then reach the Rift Gate.',
    40, 66,
  );
}

function drawClock(ctx, world) {
  const right = VIEW.width - 40;
  panel(ctx, VIEW.width - 262, 20, 238, 62, 0.66);
  ctx.textAlign = 'right';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SECTOR COLLAPSE', right, 40);
  const urgent = world.time < 60;
  ctx.font = '700 24px ' + MONO;
  ctx.fillStyle = urgent ? COLORS.danger : COLORS.text;
  ctx.fillText('T-' + clockText(world.time), right, 68);
  if (!urgent) return;
  ctx.globalAlpha = blink(140, 0.1, 0.7);
  ctx.fillStyle = COLORS.danger;
  ctx.font = '700 10px ' + MONO;
  ctx.fillText('COLLAPSE IMMINENT', VIEW.width - 118, 40);
  ctx.globalAlpha = 1;
}

function drawResources(ctx, world) {
  const ship = world.ship;
  const top = VIEW.height - 108;
  panel(ctx, MARGIN, top, 300, 84, 0.7);
  bar(ctx, 44, VIEW.height - 66, 118, 8, ship.hull / SHIP.hullMax, COLORS.hull, 'HULL');
  bar(ctx, 44, VIEW.height - 34, 118, 8, ship.fuel / SHIP.fuelMax, COLORS.fuel, 'FUEL');

  ctx.textAlign = 'left';
  ctx.font = '700 9px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('DATA', 196, VIEW.height - 56);
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 22px ' + MONO;
  ctx.fillText(String(world.score), 196, VIEW.height - 32);
  ctx.font = '600 9px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(world.scanned + '/' + world.totalScannable + ' CHARTED', 196, VIEW.height - 18);

  for (let index = 0; index < TOTAL_BEACONS; index += 1) {
    shardDiamond(ctx, 264, VIEW.height - 66 + index * 13, index < world.shards);
  }

  if (ship.fuel < 18) {
    ctx.globalAlpha = blink(180, 0.15, 0.85);
    ctx.fillStyle = COLORS.fuel;
    ctx.font = '700 10px ' + MONO;
    ctx.fillText('FUEL LOW — SCOOP A GAS GIANT', 44, VIEW.height - 88);
    ctx.globalAlpha = 1;
  }
}

function drawRadar(ctx, world) {
  const width = 208;
  const height = 142;
  const x = VIEW.width - width - MARGIN;
  const y = VIEW.height - height - MARGIN;
  panel(ctx, x, y, width, height, 0.7);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 8, width - 16, height - 16, 5);
  ctx.clip();
  const sx = (width - 16) / SECTOR.width;
  const sy = (height - 16) / SECTOR.height;
  const mapX = (value) => x + 8 + value * sx;
  const mapY = (value) => y + 8 + value * sy;
  ctx.fillStyle = 'rgba(10,18,36,0.9)';
  ctx.fillRect(x + 8, y + 8, width - 16, height - 16);

  for (const nebula of world.nebulas) {
    ctx.fillStyle = nebula.hue + '44';
    ctx.beginPath();
    ctx.arc(mapX(nebula.x), mapY(nebula.y), nebula.r * sx, 0, TAU);
    ctx.fill();
  }

  const hidden = world.insideNebula(world.ship.x, world.ship.y);
  for (const body of world.bodies) {
    if (body.kind === 'moon') continue;
    const px = mapX(body.x);
    const py = mapY(body.y);
    if (body.kind === 'beacon') {
      ctx.fillStyle = body.looted ? 'rgba(111,242,228,0.25)' : COLORS.cyan;
      ctx.beginPath();
      ctx.moveTo(px, py - 4);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px, py + 4);
      ctx.lineTo(px - 4, py);
      ctx.closePath();
      ctx.fill();
    } else if (body.kind === 'gate') {
      ctx.strokeStyle = world.shards >= TOTAL_BEACONS ? COLORS.amber : '#6d7ea3';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px - 4, py - 4, 8, 8);
    } else if (body.kind === 'planet') {
      ctx.fillStyle = body.scanned ? 'rgba(141,255,196,0.8)' : 'rgba(125,141,179,0.72)';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.6, body.r * sx), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(125,141,179,0.6)';
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }

  if (!hidden) {
    for (const warden of world.wardens) {
      ctx.fillStyle = warden.rage > 0 ? COLORS.danger : 'rgba(255,95,109,0.6)';
      ctx.beginPath();
      ctx.arc(mapX(warden.x), mapY(warden.y), 2.2, 0, TAU);
      ctx.fill();
    }
  }

  const ship = world.ship;
  ctx.save();
  ctx.translate(mapX(ship.x), mapY(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (hidden) {
    ctx.fillStyle = 'rgba(4,6,15,0.72)';
    ctx.fillRect(x + 8, y + 8, width - 16, height - 16);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '700 10px ' + MONO;
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL LOST — NEBULA', x + width / 2, y + height / 2);
  }
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.font = '700 9px ' + MONO;
  ctx.fillStyle = 'rgba(216,230,255,0.45)';
  ctx.fillText('SECTOR VESPER-9', x + 10, y + 2);
}

function drawPrompt(ctx, world) {
  const ship = world.ship;
  const target = ship.scanTarget;
  if (!target) return;
  const width = 340;
  const x = VIEW.width / 2 - width / 2;
  const y = VIEW.height - 176;
  panel(ctx, x, y, width, 56, 0.78);
  ctx.textAlign = 'center';
  ctx.font = '700 11px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  const beacon = target.kind === 'beacon';
  ctx.fillText('HOLD  E  /  LEFT CLICK  —  ' + (beacon ? 'EXTRACT SHARD' : 'SURVEY'), VIEW.width / 2, y + 22);
  ctx.font = '600 13px ' + SANS;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(beacon ? 'Vesper Beacon' : target.name, VIEW.width / 2, y + 40);
  if (ship.scanProgress > 0) {
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(x + 16, y + 48, (width - 32) * ship.scanProgress, 3);
  }
}

function drawLog(ctx, world) {
  if (world.log.length === 0) return;
  let y = VIEW.height - 156;
  ctx.textAlign = 'left';
  ctx.font = '600 11px ' + MONO;
  for (const entry of world.log.slice(0, 6)) {
    const alpha = Math.max(0, Math.min(1, 1 - (world.elapsed - entry.at - 9) / 4));
    if (alpha <= 0) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = entry.color;
    ctx.fillText('› ' + entry.text, 26, y);
    y -= 19;
  }
  ctx.globalAlpha = 1;
}

/** An arrow at the screen edge for every beacon still holding a shard. */
function drawBeaconArrows(ctx, world) {
  const ship = world.ship;
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  const margin = 70;
  const halfW = VIEW.width / 2 - margin;
  const halfH = VIEW.height / 2 - margin;
  for (const body of world.bodies) {
    if (body.kind !== 'beacon' || body.looted) continue;
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    if (cx + dx > margin && cx + dx < VIEW.width - margin && cy + dy > margin && cy + dy < VIEW.height - margin) continue;
    const angle = Math.atan2(dy, dx);
    const scale = Math.min(
      Math.abs(halfW / (Math.cos(angle) || 1e-6)),
      Math.abs(halfH / (Math.sin(angle) || 1e-6)),
    );
    const ax = cx + Math.cos(angle) * scale;
    const ay = cy + Math.sin(angle) * scale;
    if (Math.abs(ax - cx) < 150 && ay > cy + 240) continue;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(111,242,228,0.6)';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPulse(ctx, world) {
  const ship = world.ship;
  const x = VIEW.width / 2;
  const y = VIEW.height - 46;
  ctx.textAlign = 'center';
  ctx.font = '600 9px ' + MONO;
  const ready = ship.pulseCd <= 0 && ship.fuel >= SHIP.pulseCost;
  ctx.fillStyle = ready ? 'rgba(216,230,255,0.55)' : 'rgba(216,230,255,0.2)';
  ctx.fillText('SPACE / RIGHT CLICK — PULSE (' + SHIP.pulseCost + ' FUEL)', x, y);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(x - 60, y + 6, 120, 3);
  ctx.fillStyle = ready ? COLORS.violet : 'rgba(177,140,255,0.5)';
  ctx.fillRect(x - 60, y + 6, 120 * (1 - ship.pulseCd / SHIP.pulseCooldown), 3);
}

export function drawHud(ctx, world) {
  drawMission(ctx, world);
  drawClock(ctx, world);
  drawResources(ctx, world);
  drawRadar(ctx, world);
  drawLog(ctx, world);
  drawPrompt(ctx, world);
  drawBeaconArrows(ctx, world);
  drawPulse(ctx, world);
  if (world.chartOpen) drawChart(ctx, world);
}

function keyCap(ctx, x, y, label, text) {
  ctx.fillStyle = 'rgba(216,230,255,0.1)';
  ctx.strokeStyle = 'rgba(216,230,255,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y - 12, 44, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 9px ' + MONO;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 22, y);
  ctx.textAlign = 'left';
  ctx.font = '500 12px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.7)';
  ctx.fillText(text, x + 56, y);
}

const CONTROL_ROWS = [
  ['WASD', 'Thrust and turn'],
  ['SHIFT', 'Boost burn (costs fuel)'],
  ['E / LMB', 'Hold to survey a body'],
  ['SPACE', 'Pulse: shove wardens away'],
  ['P', 'Pause'],
  ['M', 'Toggle radar'],
];

export function drawTitle(ctx, world, best) {
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  veil.addColorStop(0, 'rgba(4,6,15,0.35)');
  veil.addColorStop(0.55, 'rgba(4,6,15,0.72)');
  veil.addColorStop(1, 'rgba(4,6,15,0.92)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const drift = Math.sin(performance.now() / 4000) * 14;
  const cx = VIEW.width / 2;

  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('A  DEEP  SURVEY  RUN  IN  THE  VESPER  EXPANSE', cx, 206 + drift);

  ctx.font = '800 82px ' + SANS;
  const titleFill = ctx.createLinearGradient(0, 220, 0, 310);
  titleFill.addColorStop(0, '#eaf6ff');
  titleFill.addColorStop(0.6, '#9fd8ff');
  titleFill.addColorStop(1, '#5d8bd6');
  ctx.fillStyle = titleFill;
  ctx.fillText('VESPER', cx, 290 + drift);
  ctx.fillText('EXPANSE', cx, 364 + drift);

  ctx.font = '500 15px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.75)';
  ctx.fillText('Four beacons are singing in the dark. Chart the sector, take their shards, and get home before it folds.', cx, 404 + drift);

  panel(ctx, cx - 250, 438, 500, 138, 0.66);
  ctx.textAlign = 'left';
  CONTROL_ROWS.forEach((row, index) => {
    const column = index < 3 ? 0 : 1;
    const line = index % 3;
    keyCap(ctx, cx - 228 + column * 236, 466 + line * 28, row[0], row[1]);
  });

  ctx.textAlign = 'center';
  ctx.globalAlpha = blink(380, 0.2, 0.9);
  ctx.font = '700 16px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('CLICK TO LAUNCH', cx, 628);
  ctx.globalAlpha = 1;
  ctx.font = '500 11px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.45)';
  ctx.fillText('Sector Vesper-9  ·  4 beacons  ·  one way home' + (best > 0 ? '  ·  best run ' + best : ''), cx, 656);
}

export function drawPaused(ctx, world) {
  ctx.fillStyle = 'rgba(4,6,15,0.74)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = '800 42px ' + SANS;
  ctx.fillStyle = COLORS.text;
  ctx.fillText('PAUSED', VIEW.width / 2, 300);
  ctx.font = '500 13px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.7)';
  ctx.fillText('The sector waits. P or click to resume.', VIEW.width / 2, 336);
}

function rankFor(score) {
  if (score >= 2600) return 'S';
  if (score >= 1900) return 'A';
  if (score >= 1300) return 'B';
  if (score >= 700) return 'C';
  return 'D';
}

export function drawEnd(ctx, world) {
  const won = world.screen === 'won';
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  veil.addColorStop(0, 'rgba(4,6,15,0.55)');
  veil.addColorStop(0.5, 'rgba(4,6,15,0.86)');
  veil.addColorStop(1, 'rgba(4,6,15,0.96)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = won ? COLORS.mint : COLORS.danger;
  ctx.fillText(won ? 'JUMP COMPLETE' : 'RUN ENDED', cx, 226);

  ctx.font = '800 56px ' + SANS;
  ctx.fillStyle = won ? '#eafff6' : '#ffe9ec';
  ctx.fillText(won ? 'THE KESTREL IS HOME' : 'LOST TO THE DARK', cx, 286);

  ctx.font = '500 14px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.75)';
  ctx.fillText(
    won ? 'The gate closes behind you. Whatever was singing goes quiet.' : world.loseReason || 'The sector took the Kestrel.',
    cx, 322,
  );

  panel(ctx, cx - 230, 362, 460, 132, 0.7);
  const rows = [
    ['DATA RECOVERED', String(world.score)],
    ['BODIES CHARTED', world.scanned + ' / ' + world.totalScannable],
    ['SHARDS', world.shards + ' / ' + TOTAL_BEACONS],
    ['TIME ON THE CLOCK', clockText(world.time)],
  ];
  rows.forEach((row, index) => {
    const y = 392 + index * 26;
    ctx.textAlign = 'left';
    ctx.font = '600 11px ' + MONO;
    ctx.fillStyle = 'rgba(216,230,255,0.55)';
    ctx.fillText(row[0], cx - 202, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 13px ' + MONO;
    ctx.fillText(row[1], cx + 202, y);
  });

  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SURVEY RANK', cx, 526);
  ctx.font = '800 52px ' + MONO;
  ctx.fillStyle = won ? COLORS.amber : COLORS.dim;
  ctx.fillText(rankFor(world.score), cx, 574);

  ctx.globalAlpha = blink(400, 0.25, 0.85);
  ctx.font = '700 14px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('PRESS  R  TO  FLY  AGAIN', cx, 640);
  ctx.globalAlpha = 1;
}
