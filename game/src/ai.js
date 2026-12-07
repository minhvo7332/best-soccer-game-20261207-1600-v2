// Team AI: pressing, marking, dribbling, shooting and the goalkeeper.
// One job: decide where each non-controlled player runs and when it kicks.
// The match calls decide() per player per tick; the autopilot steers the
// human side too, so staged screenshots play the real rules.
import { FORMATION, PITCH, PLAYER, SHOOT } from './config.js';
import { clamp, lerp } from './random.js';

function dist2(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/** The goal a side attacks: +x for the side defending -x. */
export function attackGoalX(side) {
  return -side * (PITCH.length / 2);
}

/** Steer a player toward (tx, tz) at up to `speed`; returns the velocity to use. */
export function steer(player, tx, tz, speed, dt) {
  const dx = tx - player.pos.x;
  const dz = tz - player.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.2) {
    player.vel.multiplyScalar(Math.max(0, 1 - 8 * dt));
    player.speed = player.vel.length();
    return;
  }
  const wantX = (dx / d) * speed;
  const wantZ = (dz / d) * speed;
  player.vel.x = lerp(player.vel.x, wantX, Math.min(1, PLAYER.accel * dt / speed));
  player.vel.z = lerp(player.vel.z, wantZ, Math.min(1, PLAYER.accel * dt / speed));
  player.speed = player.vel.length();
  if (player.speed > 0.5) player.facing = Math.atan2(player.vel.x, player.vel.z);
}

/** Pick the player of `team` nearest the ball (excluding the keeper unless forced). */
export function nearestToBall(team, ball, excludeKeeper = true) {
  let best = null;
  let bestD = Infinity;
  for (const p of team) {
    if (excludeKeeper && p.isGoalkeeper) continue;
    const d = dist2(p.pos.x, p.pos.z, ball.pos.x, ball.pos.z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Decide one AI player's movement target and whether it should kick.
 * Returns { tx, tz, speed, kick: null | 'shoot' | 'pass', passTo }.
 */
export function decide(player, ctx) {
  const { ball, home, away, difficulty, dt } = ctx;
  const mine = player.side < 0 ? home : away;
  const theirs = player.side < 0 ? away : home;
  const goalX = attackGoalX(player.side);
  const hasBall = ball.lastTouch === player && dist2(player.pos.x, player.pos.z, ball.pos.x, ball.pos.z) < 1.6 * 1.6;
  const ballLoose = ball.speed() < 3 && dist2(player.pos.x, player.pos.z, ball.pos.x, ball.pos.z) < 25;
  const teamHasBall = ball.lastTouch && ball.lastTouch.side === player.side;

  // Goalkeeper: hold the line, track the ball, dive at shots.
  if (player.isGoalkeeper) {
    const gx = -goalX; // own goal line
    const tz = clamp(ball.pos.z * 0.45, -PITCH.goalHalfWidth - 1, PITCH.goalHalfWidth + 1);
    const tx = gx - player.side * 1.2;
    const shotComing = ball.speed() > 14 && Math.sign(ball.vel.x) === -player.side && Math.abs(ball.pos.x - gx) < 26;
    if (shotComing) {
      // Dive: sprint across toward the ball's line.
      return { tx: gx - player.side * 0.6, tz: clamp(ball.pos.z, -6, 6), speed: PLAYER.sprintSpeed * 1.35, kick: null };
    }
    return { tx, tz, speed: PLAYER.walkSpeed * 0.7, kick: null };
  }

  if (hasBall) {
    // With the ball: dribble at the goal, shoot in range, pass when pressed.
    const dGoal = Math.hypot(goalX - player.pos.x, ball.pos.z);
    const nearestFoe = nearestToBall(theirs, ball, false);
    const foeD = nearestFoe ? Math.hypot(nearestFoe.pos.x - player.pos.x, nearestFoe.pos.z - player.pos.z) : 99;
    if (dGoal < difficulty.aiShootRange && foeD > 2.5) {
      return { tx: goalX, tz: 0, speed: PLAYER.walkSpeed, kick: 'shoot' };
    }
    if (foeD < 2.2) {
      // Pressed: pass to the most open teammate.
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of mine) {
        if (mate === player || mate.isGoalkeeper) continue;
        const open = Math.min(...theirs.map((f) => Math.hypot(f.pos.x - mate.pos.x, f.pos.z - mate.pos.z)));
        const forward = (mate.pos.x - player.pos.x) * -player.side;
        const score = open * 2 + forward;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate) return { tx: goalX, tz: 0, speed: PLAYER.walkSpeed, kick: 'pass', passTo: bestMate };
    }
    // Dribble: toward goal, veering away from the nearest defender.
    let tz = player.pos.z;
    if (nearestFoe && Math.abs(nearestFoe.pos.z - player.pos.z) < 4) {
      tz += nearestFoe.pos.z > player.pos.z ? -4 : 4;
    }
    return { tx: goalX, tz: clamp(tz, -PITCH.width / 2 + 2, PITCH.width / 2 - 2), speed: PLAYER.walkSpeed * difficulty.aiSpeed, kick: null };
  }

  if (teamHasBall) {
    // Off the ball, own team in possession: hold a shape, offer a lane.
    const spot = FORMATION[player.index];
    const shiftX = (ball.pos.x * 0.35) * -player.side;
    const tx = clamp(spot.x * -player.side + shiftX + (player.role === 'FW' ? 6 * -player.side : 0), -PITCH.length / 2 + 2, PITCH.length / 2 - 2);
    const tz = clamp(spot.z * player.side + ball.pos.z * 0.15, -PITCH.width / 2 + 2, PITCH.width / 2 - 2);
    return { tx, tz, speed: PLAYER.walkSpeed * 0.8, kick: null };
  }

  // Defending: nearest outfielder presses the carrier, the rest mark zones.
  const presser = nearestToBall(mine, ball);
  if (presser === player) {
    const lead = 0.25;
    return {
      tx: ball.pos.x + ball.vel.x * lead,
      tz: ball.pos.z + ball.vel.z * lead,
      speed: PLAYER.sprintSpeed * difficulty.aiSpeed,
      kick: null,
    };
  }
  // Mark the nearest opponent, goal-side.
  let mark = null;
  let markD = Infinity;
  for (const foe of theirs) {
    if (foe.isGoalkeeper) continue;
    const d = dist2(player.home.x, player.home.z, foe.pos.x, foe.pos.z);
    if (d < markD) {
      markD = d;
      mark = foe;
    }
  }
  if (mark) {
    const tx = mark.pos.x + (mark.side * 1.5);
    const tz = mark.pos.z;
    return { tx: clamp(tx, -30, 30), tz: clamp(tz, -18, 18), speed: PLAYER.walkSpeed * 0.9, kick: null };
  }
  return { tx: player.home.x, tz: player.home.z, speed: PLAYER.walkSpeed * 0.7, kick: null };
}

/**
 * Autopilot for the human side in staged screenshots: plays the same inputs
 * a player would — chase, pass, shoot — so the shot is real gameplay.
 * Returns { moveX, moveZ, sprint, shoot, pass } for the controlled player.
 */
export function autopilotInput(controlled, ctx) {
  const { ball } = ctx;
  const mine = controlled.side < 0 ? ctx.home : ctx.away;
  const goalX = attackGoalX(controlled.side);
  const dBall = Math.hypot(ball.pos.x - controlled.pos.x, ball.pos.z - controlled.pos.z);
  const hasBall = ball.lastTouch === controlled && dBall < 1.7;
  if (hasBall) {
    const dGoal = Math.hypot(goalX - controlled.pos.x, ball.pos.z);
    if (dGoal < 18) return { moveX: 0, moveZ: 0, sprint: false, shoot: true, pass: false };
    // Dribble upfield, pass if a defender is on top of us.
    const foe = nearestToBall(controlled.side < 0 ? ctx.away : ctx.home, ball, false);
    const foeD = foe ? Math.hypot(foe.pos.x - controlled.pos.x, foe.pos.z - controlled.pos.z) : 99;
    if (foeD < 2) return { moveX: 0, moveZ: 0, sprint: false, shoot: false, pass: true };
    const dx = goalX - controlled.pos.x;
    const dz = -controlled.pos.z * 0.4;
    const len = Math.hypot(dx, dz) || 1;
    return { moveX: dx / len, moveZ: dz / len, sprint: true, shoot: false, pass: false };
  }
  // Chase the ball.
  const dx = ball.pos.x - controlled.pos.x;
  const dz = ball.pos.z - controlled.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  return { moveX: dx / len, moveZ: dz / len, sprint: dBall > 8, shoot: false, pass: false };
}
