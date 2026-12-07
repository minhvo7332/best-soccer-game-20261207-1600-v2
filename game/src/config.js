// Street Volley 3D — shared constants: pitch, teams, rules, tuning.
// One job: every magic number lives here so the other modules read, never invent.
export const PITCH = {
  length: 64, // x axis, goals at +/-32
  width: 40, // z axis
  goalHalfWidth: 4,
  goalHeight: 2.8,
  wallHeight: 3.2, // street cage boards keep the ball in play
  lineWidth: 0.35,
};

export const BALL = { radius: 0.45, gravity: 22, bounce: 0.55, drag: 0.12, maxSpeed: 34 };

export const PLAYER = {
  radius: 0.9,
  height: 1.9,
  walkSpeed: 9.5,
  sprintSpeed: 13.5,
  accel: 42,
  tackleRange: 1.9,
  stealChance: 0.55,
  staminaMax: 100,
  staminaDrain: 26, // per second while sprinting
  staminaRegen: 16, // per second while not sprinting
  kickCooldown: 0.35,
};

// A match is short and sharp: 3 minutes, sudden-death feel, always ends.
export const MATCH = { durationSeconds: 180, goalPauseSeconds: 2.6, kickoffPauseSeconds: 0.8 };

export const SHOOT = {
  chargeSeconds: 0.9,
  minPower: 13,
  maxPower: 31,
  volleyBonus: 1.18, // first-touch volleys fly harder: the game's signature
  riseAtFullPower: 9.5, // vertical speed at full charge
  aimSpread: 1.6,
};

export const PASS = { speed: 19, leadSeconds: 0.35, coneDegrees: 70 };

// Four original street teams. Home attacks +x in the first half.
export const TEAMS = [
  { id: 'ravens', name: 'RAVENS', short: 'RAV', kit: 0xc8102e, trim: 0xffffff, shorts: 0x1a1a1a },
  { id: 'vipers', name: 'VIPERS', short: 'VIP', kit: 0x69b32b, trim: 0x0d2818, shorts: 0x0d2818 },
  { id: 'harbour', name: 'HARBOUR', short: 'HAR', kit: 0x2f7fc1, trim: 0xffffff, shorts: 0x10233a },
  { id: 'ember', name: 'EMBER UTD', short: 'EMB', kit: 0xe86a17, trim: 0x1a1a1a, shorts: 0x1a1a1a },
];

export const MODES = [
  { id: 'quick', name: 'QUICK MATCH', detail: 'One 3-minute street match' },
  { id: 'cup', name: 'STREET CUP', detail: 'Win 3 rounds, lift the cup' },
];

export const DIFFICULTY = [
  { id: 'amateur', name: 'AMATEUR', aiSpeed: 0.82, aiShootRange: 16, aiError: 2.2 },
  { id: 'pro', name: 'PRO', aiSpeed: 1.0, aiShootRange: 22, aiError: 1.1 },
];

// Formation spots (x, z) for the team defending the -x goal, attacking +x.
export const FORMATION = [
  { role: 'GK', x: -29, z: 0 },
  { role: 'DF', x: -16, z: -12 },
  { role: 'DF', x: -16, z: 12 },
  { role: 'MF', x: -5, z: 0 },
  { role: 'FW', x: 8, z: 0 },
];

// Seeded-match staging: the cover shot's scoreline and clock.
export const PEAK = { homeGoals: 2, awayGoals: 1, clockSeconds: 68, simSeconds: 78 };
