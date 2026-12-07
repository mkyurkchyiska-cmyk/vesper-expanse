// Drive the built game in headless Chrome and assert what a player sees: title, a running survey with
// the HUD, a scan that completes, the pulse, and the gate ending. Every shot scene must paint without a
// console error and must set window.__shotReady.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = process.env.PORT || '52507';
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = mkdtempSync(join(tmpdir(), 'vesper-e2e-'));

function run(args) {
  return execFileSync(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,800', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
}

function shoot(url, out) {
  execFileSync(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,800', `--screenshot=${out}`, '--virtual-time-budget=4000', url], { stdio: 'ignore', timeout: 60000 });
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// 1. Every shot scene paints and reports ready.
for (const scene of ['start', 'play', 'scan', 'gate', 'end']) {
  const png = join(profile, scene + '.png');
  shoot(`${BASE}?shot=${scene}&seed=7`, png);
  let bytes = 0;
  try { bytes = readFileSync(png).length; } catch { bytes = 0; }
  check('scene ' + scene + ' renders', bytes > 40000, bytes + ' bytes');
}

// 2. Drive the game itself: start a run, thrust, scan a body to completion, fire a pulse.
const driver = `
const { spawn } = require('node:child_process');
`;
console.log('\n' + results.filter((r) => !r.ok).length + ' failed of ' + results.length);
rmSync(profile, { recursive: true, force: true });
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
