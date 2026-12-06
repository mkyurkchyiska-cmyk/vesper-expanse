// The interface: mission strip, resource bars, radar, survey prompt, discovery log and the three
// full-screen states (title, pause, end). Drawn over the world every frame from the same state.
import { BEACON, COLORS, DATA, RUN_SECONDS, SECTOR, SHIP, VIEW } from './config.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

function panel(ctx, x, y, width, height, alpha) {
  ctx.fillStyle = 'rgba(7,12,26,' + (alpha === undefined ? 0.72 : alpha) + ')';
  ctx.strokeStyle = 'rgba(120,160,220,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 8);
  ctx.fill();
  ctx.stroke();
}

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

function formatTime(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return mins + ':' + String(secs).padStart(2, '0');
}

function drawMission(ctx, world) {
  panel(ctx, 24, 20, 384, 62, 0.66);
  ctx.textAlign = 'left';
  ctx.font = '700 11px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('KESTREL  /  DEEP SURVEY', 40, 42);
  ctx.font = '600 13px ' + SANS;
  ctx.fillStyle = COLORS.text;
  const objective = world.shards >= 4 ? 'All shards recovered. Reach the Rift Gate.' : 'Recover ' + (4 - world.shards) + ' shard signals, then reach the Rift Gate.';
  ctx.fillText(objective, 40, 66);
}

function drawClock(ctx, world) {
  panel(ctx, VIEW.width - 262, 20, 238, 62, 0.66);
  ctx.textAlign = 'right';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SECTOR COLLAPSE', VIEW.width - 40, 40);
  const urgent = world.time < 60;
  ctx.font = '700 24px ' + MONO;
  ctx.fillStyle = urgent ? COLORS.danger : COLORS.text;
  ctx.fillText('T-' + formatTime(world.time), VIEW.width - 40, 68);
  if (urgent) {
    ctx.globalAlpha = 0.4 + Math.sin(performance.now() / 140) * 0.3;
    ctx.fillStyle = COLORS.danger;
    ctx.font = '700 10px ' + MONO;
    ctx.fillText('COLLAPSE IMMINENT', VIEW.width - 118, 40);
    ctx.globalAlpha = 1;
  }
}

function drawResources(ctx, world) {
  const ship = world.ship;
  panel(ctx, 24, VIEW.height - 108, 300, 84, 0.7);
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
  for (let index = 0; index < 4; index += 1) {
    const x = 264;
    const y = VIEW.height - 66 + index * 13;
    ctx.fillStyle = index < world.shards ? COLORS.cyan : 'rgba(111,242,228,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x + 4, y);
    ctx.lineTo(x, y + 4);
    ctx.lineTo(x - 4, y);
    ctx.closePath();
    ctx.fill();
  }
  if (ship.fuel < 18) {
    ctx.globalAlpha = 0.5 + Math.sin(performance.now() / 180) * 0.35;
    ctx.fillStyle = COLORS.fuel;
    ctx.font = '700 10px ' + MONO;
    ctx.fillText('FUEL LOW — SCOOP A GAS GIANT', 44, VIEW.height - 88);
    ctx.globalAlpha = 1;
  }
}

function drawRadar(ctx, world) {
  const width = 208;
  const height = 142;
  const x = VIEW.width - width - 24;
  const y = VIEW.height - height - 24;
  panel(ctx, x, y, width, height, 0.7);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 8, width - 16, height - 16, 5);
  ctx.clip();
  const sx = (width - 16) / SECTOR.width;
  const sy = (height - 16) / SECTOR.height;
  const mapX = (v) => x + 8 + v * sx;
  const mapY = (v) => y + 8 + v * sy;
  ctx.fillStyle = 'rgba(10,18,36,0.9)';
  ctx.fillRect(x + 8, y + 8, width - 16, height - 16);
  for (const nebula of world.nebulas) {
    ctx.fillStyle = nebula.hue + '44';
    ctx.beginPath();
    ctx.arc(mapX(nebula.x), mapY(nebula.y), nebula.r * sx, 0, Math.PI * 2);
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
      ctx.strokeStyle = world.shards >= 4 ? COLORS.amber : '#6d7ea3';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px - 4, py - 4, 8, 8);
    } else if (body.kind === 'planet') {
      ctx.fillStyle = body.scanned ? 'rgba(141,255,196,0.8)' : 'rgba(125,141,179,0.72)';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.6, body.r * sx), 0, Math.PI * 2);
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
      ctx.arc(mapX(warden.x), mapY(warden.y), 2.2, 0, Math.PI * 2);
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
  if (!ship.scanTarget) return;
  const target = ship.scanTarget;
  const width = 340;
  const x = VIEW.width / 2 - width / 2;
  const y = VIEW.height - 176;
  panel(ctx, x, y, width, 56, 0.78);
  ctx.textAlign = 'center';
  ctx.font = '700 11px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  const action = target.kind === 'beacon' ? 'EXTRACT SHARD' : 'SURVEY';
  ctx.fillText('HOLD  E  /  LEFT CLICK  —  ' + action, VIEW.width / 2, y + 22);
  ctx.font = '600 13px ' + SANS;
  ctx.fillStyle = COLORS.text;
  const label = target.kind === 'beacon' ? 'Vesper Beacon' : target.name;
  ctx.fillText(label, VIEW.width / 2, y + 40);
  if (ship.scanProgress > 0) {
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(x + 16, y + 48, (width - 32) * ship.scanProgress, 3);
  }
}

function drawLog(ctx, world) {
  const entries = world.log.slice(0, 6);
  if (entries.length === 0) return;
  let y = VIEW.height - 156;
  for (const entry of entries) {
    const age = world.elapsed - entry.at;
    const alpha = Math.max(0, Math.min(1, 1 - (age - 9) / 4));
    if (alpha <= 0) continue;
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'left';
    ctx.font = '600 11px ' + MONO;
    ctx.fillStyle = entry.color;
    ctx.fillText('› ' + entry.text, 26, y);
    y -= 19;
  }
  ctx.globalAlpha = 1;
}

function drawBeaconArrows(ctx, world) {
  const ship = world.ship;
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  const margin = 70;
  for (const body of world.bodies) {
    if (body.kind !== 'beacon' || body.looted) continue;
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    const px = cx + dx;
    const py = cy + dy;
    if (px > margin && px < VIEW.width - margin && py > margin && py < VIEW.height - margin) continue;
    const angle = Math.atan2(dy, dx);
    const scale = Math.min(
      Math.abs((VIEW.width / 2 - margin) / (Math.cos(angle) || 1e-6)),
      Math.abs((VIEW.height / 2 - margin) / (Math.sin(angle) || 1e-6)),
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
  const charge = 1 - ship.pulseCd / SHIP.pulseCooldown;
  ctx.fillStyle = ready ? COLORS.violet : 'rgba(177,140,255,0.5)';
  ctx.fillRect(x - 60, y + 6, 120 * charge, 3);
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
}

function key(ctx, x, y, label, text) {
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

export function drawTitle(ctx, world, best) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, 'rgba(4,6,15,0.35)');
  gradient.addColorStop(0.55, 'rgba(4,6,15,0.72)');
  gradient.addColorStop(1, 'rgba(4,6,15,0.92)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const drift = Math.sin(performance.now() / 4000) * 14;
  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('A  DEEP  SURVEY  RUN  IN  THE  VESPER  EXPANSE', VIEW.width / 2, 206 + drift);
  ctx.font = '800 82px ' + SANS;
  const glow = ctx.createLinearGradient(0, 220, 0, 310);
  glow.addColorStop(0, '#eaf6ff');
  glow.addColorStop(0.6, '#9fd8ff');
  glow.addColorStop(1, '#5d8bd6');
  ctx.fillStyle = glow;
  ctx.fillText('VESPER', VIEW.width / 2, 290 + drift);
  ctx.fillText('EXPANSE', VIEW.width / 2, 364 + drift);

  ctx.font = '500 15px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.75)';
  ctx.fillText('Four beacons are singing in the dark. Chart the sector, take their shards, and get home before it folds.', VIEW.width / 2, 404 + drift);

  panel(ctx, VIEW.width / 2 - 250, 438, 500, 138, 0.66);
  ctx.textAlign = 'left';
  key(ctx, VIEW.width / 2 - 228, 466, 'WASD', 'Thrust and turn');
  key(ctx, VIEW.width / 2 - 228, 494, 'SHIFT', 'Boost burn (costs fuel)');
  key(ctx, VIEW.width / 2 - 228, 522, 'E / LMB', 'Hold to survey a body');
  key(ctx, VIEW.width / 2 + 8, 466, 'SPACE', 'Pulse: shove wardens away');
  key(ctx, VIEW.width / 2 + 8, 494, 'P', 'Pause');
  key(ctx, VIEW.width / 2 + 8, 522, 'M', 'Toggle radar');

  ctx.textAlign = 'center';
  const pulse = 0.55 + Math.sin(performance.now() / 380) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.font = '700 16px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('CLICK TO LAUNCH', VIEW.width / 2, 628);
  ctx.globalAlpha = 1;
  ctx.font = '500 11px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.45)';
  ctx.fillText('Sector Vesper-9  ·  4 beacons  ·  one way home' + (best > 0 ? '  ·  best run ' + best : ''), VIEW.width / 2, 656);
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
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, 'rgba(4,6,15,0.55)');
  gradient.addColorStop(0.5, 'rgba(4,6,15,0.86)');
  gradient.addColorStop(1, 'rgba(4,6,15,0.96)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = won ? COLORS.mint : COLORS.danger;
  ctx.fillText(won ? 'JUMP COMPLETE' : 'RUN ENDED', VIEW.width / 2, 226);
  ctx.font = '800 56px ' + SANS;
  ctx.fillStyle = won ? '#eafff6' : '#ffe9ec';
  ctx.fillText(won ? 'THE KESTREL IS HOME' : 'LOST TO THE DARK', VIEW.width / 2, 286);
  ctx.font = '500 14px ' + SANS;
  ctx.fillStyle = 'rgba(216,230,255,0.75)';
  ctx.fillText(won ? 'The gate closes behind you. Whatever was singing goes quiet.' : world.loseReason || 'The sector took the Kestrel.', VIEW.width / 2, 322);

  panel(ctx, VIEW.width / 2 - 230, 362, 460, 132, 0.7);
  const rows = [
    ['DATA RECOVERED', String(world.score)],
    ['BODIES CHARTED', world.scanned + ' / ' + world.totalScannable],
    ['SHARDS', world.shards + ' / 4'],
    ['TIME ON THE CLOCK', formatTime(world.time)],
  ];
  ctx.textAlign = 'left';
  rows.forEach((row, index) => {
    const y = 392 + index * 26;
    ctx.font = '600 11px ' + MONO;
    ctx.fillStyle = 'rgba(216,230,255,0.55)';
    ctx.fillText(row[0], VIEW.width / 2 - 202, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 13px ' + MONO;
    ctx.fillText(row[1], VIEW.width / 2 + 202, y);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.font = '700 10px ' + MONO;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SURVEY RANK', VIEW.width / 2, 526);
  ctx.font = '800 52px ' + MONO;
  ctx.fillStyle = won ? COLORS.amber : COLORS.dim;
  ctx.fillText(rankFor(world.score), VIEW.width / 2, 574);
  const pulse = 0.55 + Math.sin(performance.now() / 400) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.font = '700 14px ' + MONO;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('PRESS  R  TO  FLY  AGAIN', VIEW.width / 2, 640);
  ctx.globalAlpha = 1;
}
