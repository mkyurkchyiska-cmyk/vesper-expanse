// The sector chart: a full map of Vesper-9 that the pilot opens on demand. It reads the same world
// the game plays in, so a body once scanned keeps its mark, a shard taken stops glowing, and the Rift
// Gate stays where the run began. Drawing only; the chart takes no input and changes nothing.
import { SECTOR } from './config.js';

const INK = 'rgba(216,230,255,';
const FRAME = 0.14;
const MAP_TOP = 132;
const MAP_SIDE = 190;

/** Scale and offset that fit the whole sector inside the map frame. */
function projection() {
  const width = 1280 - MAP_SIDE * 2;
  const height = 800 - MAP_TOP - 96;
  const scale = Math.min(width / SECTOR.width, height / SECTOR.height);
  return {
    scale,
    originX: MAP_SIDE + (width - SECTOR.width * scale) / 2,
    originY: MAP_TOP + (height - SECTOR.height * scale) / 2,
  };
}

function plot(project, x, y) {
  return { x: project.originX + x * project.scale, y: project.originY + y * project.scale };
}

function frame(ctx, project) {
  const left = project.originX;
  const top = project.originY;
  const width = SECTOR.width * project.scale;
  const height = SECTOR.height * project.scale;
  ctx.fillStyle = 'rgba(4,6,15,0.86)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = 'rgba(10,16,36,0.9)';
  ctx.fillRect(left, top, width, height);
  ctx.strokeStyle = INK + '0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, width, height);
  // Grid: one line every eighth of the sector, a quiet reference for distance.
  ctx.setLineDash([4, 8]);
  for (let step = 1; step < 8; step += 1) {
    const x = left + (width * step) / 8;
    const y = top + (height * step) / 8;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + height);
    ctx.moveTo(left, y);
    ctx.lineTo(left + width, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  return { left, top, width, height };
}

function beaconMark(ctx, at, looted, time) {
  const pulse = looted ? 0 : 0.5 + Math.sin(time * 3) * 0.2;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = looted ? INK + '0.3)' : 'rgba(111,242,228,' + (0.7 + pulse * 0.3).toFixed(2) + ')';
  ctx.fillStyle = looted ? 'rgba(111,242,228,0.08)' : 'rgba(111,242,228,' + (0.18 + pulse * 0.12).toFixed(2) + ')';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(-6, -6, 12, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function planetMark(ctx, at, body) {
  const radius = Math.max(2.4, body.r * 0.05);
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = body.scanned ? 'rgba(186,214,255,0.85)' : INK + '0.35)';
  ctx.fill();
  if (body.ring) {
    ctx.strokeStyle = INK + '0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(at.x, at.y, radius * 2.4, radius * 0.8, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (body.scanned) {
    ctx.strokeStyle = 'rgba(111,242,228,0.5)';
    ctx.beginPath();
    ctx.arc(at.x, at.y, radius + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function wreckMark(ctx, at, body) {
  ctx.strokeStyle = body.scanned ? 'rgba(232,180,120,0.8)' : INK + '0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(at.x - 4, at.y - 4);
  ctx.lineTo(at.x + 4, at.y + 4);
  ctx.moveTo(at.x + 4, at.y - 4);
  ctx.lineTo(at.x - 4, at.y + 4);
  ctx.stroke();
}

function gateMark(ctx, at, open) {
  const colour = open ? 'rgba(168,236,255,0.9)' : 'rgba(150,120,220,0.7)';
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(at.x, at.y, 4, 0, Math.PI * 2);
  ctx.stroke();
}

function shipMark(ctx, at, heading) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(heading || 0);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, 5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, -5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(111,242,228,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 13, 0, Math.PI * 2);
  ctx.stroke();
}

function legend(ctx) {
  const entries = [
    ['diamond', 'Beacon shard'],
    ['dot', 'Body, charted'],
    ['cross', 'Wreck'],
    ['ring', 'Rift Gate'],
  ];
  ctx.font = '500 12px ui-monospace, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  entries.forEach(([glyph, label], index) => {
    const x = 250 + index * 210;
    const y = 764;
    ctx.strokeStyle = INK + '0.5)';
    ctx.fillStyle = INK + '0.55)';
    ctx.lineWidth = 1.2;
    if (glyph === 'diamond') {
      ctx.beginPath();
      ctx.rect(x - 4, y - 4, 8, 8);
      ctx.stroke();
    } else if (glyph === 'dot') {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (glyph === 'cross') {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4);
      ctx.lineTo(x - 4, y + 4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = INK + '0.6)';
    ctx.fillText(label, x + 12, y);
  });
}

export function drawChart(ctx, world) {
  const project = projection();
  const bounds = frame(ctx, project);
  const time = world.elapsed || 0;

  ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK + '0.85)';
  ctx.fillText('SECTOR CHART  ·  VESPER-9', 640, 92);
  ctx.font = '500 11px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = INK + '0.45)';
  ctx.fillText('four beacons hold the way home', 640, 112);
  ctx.textAlign = 'left';

  for (const body of world.bodies) {
    if (body.x < 0 || body.y < 0) continue;
    const at = plot(project, body.x, body.y);
    if (body.kind === 'beacon') beaconMark(ctx, at, body.looted, time);
    else if (body.kind === 'derelict') wreckMark(ctx, at, body);
    else planetMark(ctx, at, body);
  }
  if (world.gate) gateMark(ctx, plot(project, world.gate.x, world.gate.y), world.gateOpen);
  if (world.ship) shipMark(ctx, plot(project, world.ship.x, world.ship.y), world.ship.angle);

  // Compass ticks around the frame, so the chart reads as a survey instrument.
  ctx.strokeStyle = INK + '0.25)';
  ctx.fillStyle = INK + '0.4)';
  ctx.font = '500 10px ui-monospace, Menlo, Consolas, monospace';
  for (const [label, dx, dy] of [['N', 0.5, 0], ['E', 1, 0.5], ['S', 0.5, 1], ['W', 0, 0.5]]) {
    const x = bounds.left + bounds.width * dx;
    const y = bounds.top + bounds.height * dy;
    ctx.beginPath();
    ctx.moveTo(x - 3, y);
    ctx.lineTo(x + 3, y);
    ctx.stroke();
    ctx.fillText(label, x - 3, y - 8);
  }

  legend(ctx);
  ctx.fillStyle = INK + '0.5)';
  ctx.font = '500 11px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('C  close the chart', 640, 50);
  ctx.textAlign = 'left';
}
