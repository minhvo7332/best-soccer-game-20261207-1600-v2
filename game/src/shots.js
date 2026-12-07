// Staged screenshot scenes (?shot=start|play|peak|end). One job: put the real
// match into a seeded mid-game state and freeze it, so a screenshot is a real
// render of real gameplay — never a menu, never the first frame.
// The peak shot is the cover: score 2–1, a first-touch volley already in the
// air at the goal, the keeper diving, the crowd mid-roar.
import { MATCH, PEAK, PITCH } from './config.js';
import { makeRng } from './random.js';
import { PHASE } from './match.js';

const STEP = 1 / 60;

/** Run the match forward `seconds` with both sides on autopilot. */
function simulate(match, seconds) {
  match.autopilot = true;
  const dummy = {};
  for (let i = 0; i < Math.floor(seconds / STEP); i += 1) {
    if (match.phase !== PHASE.PLAYING && match.phase !== PHASE.GOAL) break;
    match.step(STEP, dummy, null);
  }
  match.autopilot = false;
}

/** Hide every menu/banner so the frame is pure gameplay. */
function clearOverlays(hud) {
  hud.hideResult();
  const banner = document.getElementById('banner');
  const sub = document.getElementById('subbanner');
  if (banner) banner.classList.add('hidden');
  if (sub) sub.classList.add('hidden');
}

/**
 * Stage `name` and freeze the match. Returns the camera mode to use.
 * `match` is already started (phase PLAYING) with a seeded rng.
 */
export function stageShot(name, match, arena, hud) {
  hud.hideMenu();
  clearOverlays(hud);
  if (name === 'start') {
    match.kickoff(-1);
    match.phase = PHASE.PLAYING;
    match.frozen = true;
    return 'wide';
  }
  if (name === 'end') {
    simulate(match, 150);
    match.scoreHome = 3;
    match.scoreAway = 2;
    match.clock = 0;
    match.endMatch();
    hud.fulltime(match);
    match.frozen = true;
    return 'follow';
  }
  if (name === 'peak') {
    simulate(match, PEAK.simSeconds);
    // Force the cover's scoreline and clock.
    match.scoreHome = PEAK.homeGoals;
    match.scoreAway = PEAK.awayGoals;
    match.clock = PEAK.clockSeconds;
    match.phase = PHASE.PLAYING;
    // Stage the volley: home striker meets a cross first-time, ball already
    // rising toward the top corner; the keeper is mid-dive; crowd erupts.
    const striker = match.home[4];
    const keeper = match.away[0];
    striker.pos.set(15.5, 0, -2.5);
    striker.facing = Math.PI / 2;
    striker.vel.set(6, 0, -1);
    const ball = match.ball;
    ball.pos.set(17.5, 2.3, -2.2);
    ball.vel.set(24, 4.5, 1.2);
    ball.airborne = true;
    ball.lastTouch = striker;
    keeper.pos.set(28.5, 0, -1.2);
    keeper.vel.set(0, 0, -6);
    keeper.facing = Math.PI / 2;
    // The other eight outfielders are in frame, shaping the move.
    const spots = [
      [match.home[1], 10, -11], [match.home[2], 8, -8], [match.home[3], 12, -6],
      [match.away[1], 20, -9], [match.away[2], 24, -6], [match.away[3], 15, -3],
      [match.away[4], 24, -4], [match.home[0], -4, -4],
    ];
    for (const [p, x, z] of spots) {
      p.pos.set(x, 0, z);
      p.vel.set(2, 0, 0);
    }
    for (const p of [...match.home, ...match.away]) p.sync(0);
    ball.sync();
    arena.setExcitement(1);
    match.frozen = true;
    return 'peak';
  }
  // Default: 'play' — a real mid-game moment, ~40 seconds in.
  simulate(match, 40);
  match.phase = PHASE.PLAYING;
  match.frozen = true;
  return 'follow';
}

/** Seed for a shot name: same name + seed always stages the same frame. */
export function shotSeed(name, seed) {
  return makeRng(seed * 7919 + name.length * 131 + 17);
}
