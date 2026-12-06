// Vesper Expanse: tuning constants and the look of the sector.
// Every number a player can feel lives here, so the game reads as one piece of design.

export const VIEW = { width: 1280, height: 800 };
export const SECTOR = { width: 6600, height: 4500 };
export const STEP = 1 / 60;
export const RUN_SECONDS = 9 * 60;

export const SCREEN = {
  title: 'title',
  play: 'play',
  paused: 'paused',
  won: 'won',
  lost: 'lost',
};

export const SHIP = {
  radius: 15,
  thrust: 640,
  boostThrust: 1240,
  drag: 1.6,
  maxSpeed: 430,
  boostMax: 640,
  hullMax: 100,
  fuelMax: 100,
  fuelThrust: 4.6,
  fuelBoost: 13,
  turn: 9,
  scanRange: 260,
  scanSeconds: 1.5,
  pulseCost: 18,
  pulseRadius: 190,
  pulseCooldown: 3.2,
  invuln: 1.1,
};

export const WARDEN = {
  radius: 17,
  speed: 168,
  rageSpeed: 244,
  sense: 780,
  damage: 16,
  knock: 260,
  pack: 3,
};

export const BEACON = {
  count: 4,
  radius: 34,
  scanSeconds: 2.4,
};

export const DATA = {
  planet: 25,
  derelict: 40,
  shard: 120,
  win: 400,
  timeBonus: 2,
};

export const COLORS = {
  void: '#04060f',
  deep: '#070b1c',
  ink: '#0b1226',
  star: '#cfe3ff',
  cyan: '#6ff2e4',
  mint: '#8dffc4',
  amber: '#ffcb6b',
  rose: '#ff7a9c',
  violet: '#b18cff',
  hull: '#7ef0d0',
  fuel: '#ffc861',
  danger: '#ff5f6d',
  text: '#d8e6ff',
  dim: '#7d8db3',
};
