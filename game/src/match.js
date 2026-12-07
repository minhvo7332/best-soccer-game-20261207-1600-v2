// The match: state machine, rules, possession, shooting, passing, tackling,
// stamina, clock, goals and the Street Cup. One job: the rules of soccer;
// rendering, input and AI live in their own modules.
import * as THREE from 'three';
import { BALL, MATCH, PASS, PITCH, PLAYER, SHOOT, TEAMS } from './config.js';
import { clamp } from './random.js';
import { createPlayer } from './players.js';
import { createBall } from './ball.js';
import { attackGoalX, autopilotInput, decide, nearestToBall, steer } from './ai.js';

export const PHASE = { TITLE: 'title', PLAYING: 'playing', GOAL: 'goal', FULLTIME: 'fulltime', PAUSED: 'paused' };

export function createMatch(scene, opts) {
  const homeTeam = TEAMS[opts.homeTeamIndex ?? 0];
  const awayTeam = TEAMS[opts.awayTeamIndex ?? 1];
  const difficulty = opts.difficulty;
  const mode = opts.mode ?? 'quick';

  const ball = createBall(scene);
  const home = [];
  const away = [];
  for (let i = 0; i < 5; i += 1) {
    home.push(createPlayer(homeTeam, i, -1, scene));
    away.push(createPlayer(awayTeam, i, 1, scene));
  }

  const match = {
    phase: PHASE.TITLE,
    homeTeam, awayTeam, difficulty, mode,
    home, away, ball,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH.durationSeconds,
    controlled: home[4],
    charge: 0,
    charging: false,
    tackleTimer: 0,
    tackleTarget: null,
    phaseTimer: 0,
    goalScorer: null,
    cup: { round: 1, wins: 0, over: false, champion: false },
    events: [],
    shotCount: 0,
    passCount: 0,
    volleyCount: 0,
    autopilot: false, // staged screenshots drive the human side by AI
    rng: opts.rng,
    time: 0,

    /** Put everyone back on their spots for a kickoff. `scoredSide` conceded. */
    kickoff(scoredSide) {
      for (const p of [...home, ...away]) {
        p.pos.set(p.home.x, 0, p.home.z);
        p.vel.set(0, 0, 0);
        p.facing = p.side > 0 ? Math.PI : 0;
        p.stamina = Math.max(p.stamina, 60);
        p.kickTimer = 0;
      }
      ball.reset(0, 0);
      const taker = scoredSide < 0 ? home[4] : away[4];
      taker.pos.set(-0.9 * scoredSide, 0, 0);
      ball.lastTouch = taker;
      this.controlled = this.pickControlled();
      this.charge = 0;
      this.charging = false;
    },

    pickControlled() {
      const best = nearestToBall(home, ball) ?? home[4];
      return best;
    },

    startMatch() {
      this.scoreHome = 0;
      this.scoreAway = 0;
      this.clock = MATCH.durationSeconds;
      this.cup.round = 1;
      this.cup.wins = 0;
      this.cup.over = false;
      this.cup.champion = false;
      this.kickoff(-1);
      this.phase = PHASE.PLAYING;
      this.phaseTimer = 0;
      this.events.push({ type: 'whistle', times: 1 });
    },

    /** Human input for this tick (or the autopilot's, when staged). */
    readInput(input, camera) {
      if (this.autopilot) return autopilotInput(this.controlled, this.ctx());
      const aim = { x: 0, z: 0, has: false };
      if (input.hasAim && camera) {
        const pt = camera.groundPoint(input.pointerClientX, input.pointerClientY);
        if (pt) {
          aim.x = pt.x;
          aim.z = pt.z;
          aim.has = true;
        }
      }
      return {
        moveX: input.moveX, moveZ: input.moveZ, sprint: input.sprint,
        shoot: input.shootReleased, shootHeld: input.shootHeld, pass: input.passPressed, aim,
      };
    },

    ctx() {
      return { ball, home, away, difficulty: this.difficulty, dt: 1 / 60 };
    },

    /** Shoot toward the goal the controlled player attacks. */
    shoot(player, power, aimZ = 0) {
      const goalX = attackGoalX(player.side);
      const inAir = ball.airborne;
      const volley = inAir ? SHOOT.volleyBonus : 1;
      const speed = (SHOOT.minPower + (SHOOT.maxPower - SHOOT.minPower) * power) * volley;
      const rise = SHOOT.riseAtFullPower * power * power * (inAir ? 1.15 : 1);
      // The human's shots are helped onto target; AI shots can miss wide.
      const raw = aimZ + (this.rng ? (this.rng() - 0.5) * SHOOT.aimSpread : 0);
      const tz = player === this.controlled
        ? clamp(raw, -PITCH.goalHalfWidth + 0.6, PITCH.goalHalfWidth - 0.6)
        : raw;
      const dx = goalX - ball.pos.x;
      const dz = tz - ball.pos.z;
      ball.kick(dx, dz, speed, rise, player);
      this.shotCount += 1;
      if (inAir) {
        this.volleyCount += 1;
        this.events.push({ type: 'volley' });
      }
      this.events.push({ type: 'kick', power });
      player.kickTimer = PLAYER.kickCooldown;
    },

    /** Pass to the teammate best matching the aim (mouse) or the run direction. */
    pass(player, aim) {
      const mates = (player.side < 0 ? home : away).filter((m) => m !== player && !m.isGoalkeeper);
      if (mates.length === 0) return;
      let best = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        let score;
        if (aim && aim.has) {
          const d = Math.hypot(m.pos.x - aim.x, m.pos.z - aim.z);
          score = -d;
        } else {
          // Most forward, most open teammate.
          const forward = (m.pos.x - player.pos.x) * -player.side;
          const open = Math.min(...(player.side < 0 ? away : home).map((f) => Math.hypot(f.pos.x - m.pos.x, f.pos.z - m.pos.z)));
          score = forward * 1.5 + open;
        }
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      if (!best) return;
      const leadX = best.pos.x + best.vel.x * PASS.leadSeconds;
      const leadZ = best.pos.z + best.vel.z * PASS.leadSeconds;
      ball.kick(leadX - ball.pos.x, leadZ - ball.pos.z, PASS.speed, 0.4, player);
      this.passCount += 1;
      this.events.push({ type: 'pass' });
      player.kickTimer = PLAYER.kickCooldown;
      player.passTimer = 1.2; // AI reads this so pass chains stay human-paced
    },

    /** Tackle lunge: burst at the carrier; a close lunge steals the ball. */
    tackle(player, carrier) {
      const dx = carrier.pos.x - player.pos.x;
      const dz = carrier.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      player.vel.set((dx / d) * PLAYER.sprintSpeed * 1.5, 0, (dz / d) * PLAYER.sprintSpeed * 1.5);
      player.speed = player.vel.length();
      this.tackleTimer = 0.3;
      this.tackleTarget = carrier;
      player.kickTimer = PLAYER.kickCooldown;
    },

    onGoal(scoringSide) {
      if (scoringSide < 0) this.scoreHome += 1;
      else this.scoreAway += 1;
      const scorer = ball.lastTouch;
      this.goalScorer = scorer;
      this.phase = PHASE.GOAL;
      this.phaseTimer = MATCH.goalPauseSeconds;
      this.events.push({ type: 'goal', side: scoringSide, scorer: scorer ? scorer.team.name : '' });
      this.events.push({ type: 'whistle', times: 1 });
    },

    endMatch() {
      this.phase = PHASE.FULLTIME;
      this.phaseTimer = 0;
      this.events.push({ type: 'whistle', times: 3 });
      const homeWon = this.scoreHome > this.scoreAway;
      const drew = this.scoreHome === this.scoreAway;
      if (this.mode === 'cup' && !this.cup.over) {
        if (homeWon) {
          this.cup.wins += 1;
          if (this.cup.round >= 3) this.cup.champion = true;
          else this.cup.round += 1;
        } else if (!drew) {
          this.cup.over = true;
        }
      }
      this.events.push({ type: 'fulltime', homeWon, drew });
    },

    /** One fixed tick. `input` is the raw input state; `camera` for mouse aim. */
    step(dt, input, camera) {
      if (this.frozen) return;
      this.time += dt;
      if (this.phase === PHASE.PLAYING) {
        this.clock = Math.max(0, this.clock - dt);
        if (this.clock <= 0) {
          this.endMatch();
          return;
        }
      }
      if (this.phase !== PHASE.PLAYING && this.phase !== PHASE.GOAL) return;
      if (this.phase === PHASE.GOAL) {
        this.phaseTimer -= dt;
        // Players drift back toward their spots during the celebration.
        for (const p of [...home, ...away]) steer(p, p.home.x, p.home.z, PLAYER.walkSpeed * 0.5, dt);
        if (this.phaseTimer <= 0) {
          const conceded = this.goalScorer && this.goalScorer.side ? this.goalScorer.side : -1;
          // Kickoff goes to the team that conceded.
          this.kickoff(conceded < 0 ? 1 : -1);
          this.phase = PHASE.PLAYING;
        }
        this.integrate(dt);
        return;
      }

      // --- PLAYING ---
      const cmd = this.readInput(input, camera);
      const ctrl = this.controlled;
      const carrier = ball.lastTouch;
      const iHaveBall = carrier === ctrl && this.nearBall(ctrl);
      const foeHasBall = carrier && carrier.side !== ctrl.side;

      // Controlled player movement.
      const wantSprint = cmd.sprint && ctrl.stamina > 15;
      const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
      const mx = cmd.moveX;
      const mz = cmd.moveZ;
      const mLen = Math.hypot(mx, mz);
      if (mLen > 0.01) {
        const nx = mx / mLen;
        const nz = mz / mLen;
        ctrl.vel.x = THREE.MathUtils.lerp(ctrl.vel.x, nx * speed, Math.min(1, PLAYER.accel * dt / speed));
        ctrl.vel.z = THREE.MathUtils.lerp(ctrl.vel.z, nz * speed, Math.min(1, PLAYER.accel * dt / speed));
        ctrl.facing = Math.atan2(ctrl.vel.x, ctrl.vel.z);
      } else {
        ctrl.vel.multiplyScalar(Math.max(0, 1 - 10 * dt));
      }
      ctrl.speed = ctrl.vel.length();
      ctrl.stamina = clamp(ctrl.stamina + (wantSprint && mLen > 0.01 ? -PLAYER.staminaDrain : PLAYER.staminaRegen) * dt, 0, PLAYER.staminaMax);
      if (ctrl.kickTimer > 0) ctrl.kickTimer -= dt;
      if (ctrl.passTimer > 0) ctrl.passTimer -= dt;

      // Shooting: hold to charge, release to fire. Defending: Space tackles.
      if (iHaveBall) {
        if (cmd.shootHeld) {
          this.charging = true;
          this.charge = clamp(this.charge + dt / SHOOT.chargeSeconds, 0, 1);
        } else if (this.charging && cmd.shoot) {
          const aimZ = cmd.aim && cmd.aim.has ? cmd.aim.z : 0;
          this.shoot(ctrl, this.charge, aimZ);
          this.charge = 0;
          this.charging = false;
        } else if (!cmd.shootHeld) {
          this.charge = 0;
          this.charging = false;
        }
        if (cmd.pass && ctrl.kickTimer <= 0) this.pass(ctrl, cmd.aim);
      } else if (foeHasBall && cmd.shootHeld && ctrl.kickTimer <= 0) {
        const d = Math.hypot(carrier.pos.x - ctrl.pos.x, carrier.pos.z - ctrl.pos.z);
        if (d < 3.2) this.tackle(ctrl, carrier);
      }
      // Autopilot shoots the moment it decides to (it sets shoot as a press).
      if (this.autopilot && cmd.shoot && iHaveBall) {
        this.shoot(ctrl, 0.75 + (this.rng ? this.rng() * 0.2 : 0), 0);
      }
      if (this.autopilot && cmd.pass && iHaveBall && ctrl.kickTimer <= 0 && (ctrl.passTimer ?? 0) <= 0) this.pass(ctrl, null);

      // Tackle resolution.
      if (this.tackleTimer > 0) {
        this.tackleTimer -= dt;
        const t = this.tackleTarget;
        if (t && Math.hypot(t.pos.x - ctrl.pos.x, t.pos.z - ctrl.pos.z) < PLAYER.tackleRange) {
          ball.kick(ctrl.facing ? Math.sin(ctrl.facing) : 0, ctrl.facing ? Math.cos(ctrl.facing) : 0, 6, 1.2, ctrl);
          ball.lastTouch = ctrl;
          this.tackleTimer = 0;
          this.events.push({ type: 'steal' });
        }
      }

      // AI for everyone else.
      const ctx = this.ctx();
      ctx.dt = dt;
      for (const p of [...home, ...away]) {
        if (p === ctrl) continue;
        if (p.kickTimer > 0) p.kickTimer -= dt;
        if (p.passTimer > 0) p.passTimer -= dt;
        // A keeper who smothers the ball distributes it upfield, not holds it.
        if (p.isGoalkeeper && ball.lastTouch === p) {
          p.holdTimer = (p.holdTimer ?? 0) + dt;
          if (p.holdTimer > 0.9 && p.kickTimer <= 0) {
            this.pass(p, null);
            p.holdTimer = 0;
          }
        } else {
          p.holdTimer = 0;
        }
        const d = decide(p, ctx);
        steer(p, d.tx, d.tz, d.speed, dt);
        p.stamina = clamp(p.stamina + (d.speed > PLAYER.walkSpeed + 1 ? -PLAYER.staminaDrain * 0.5 : PLAYER.staminaRegen * 0.5) * dt, 0, PLAYER.staminaMax);
        if (d.kick === 'shoot' && p.kickTimer <= 0 && ball.lastTouch === p && this.nearBall(p)) {
          // A third of AI shots go wide of the post; the rest carry the
          // difficulty's aim error.
          const wide = this.rng ? this.rng() < 0.3 : false;
          const aimZ = wide
            ? (this.rng() < 0.5 ? -1 : 1) * (4.6 + this.rng() * 1.5)
            : (this.rng ? (this.rng() - 0.5) * this.difficulty.aiError * 2 : 0);
          this.shoot(p, 0.45 + (this.rng ? this.rng() * 0.25 : 0), aimZ);
        } else if (d.kick === 'pass' && p.kickTimer <= 0 && (p.passTimer ?? 0) <= 0 && ball.lastTouch === p && this.nearBall(p)) {
          this.pass(p, null);
        }
      }

      // Dribble: the ball sticks to its carrier's feet.
      this.dribble(dt);
      // Goalkeeper catch: a ball arriving at the keeper is smothered.
      for (const p of [...home, ...away]) {
        if (!p.isGoalkeeper) continue;
        if (ball.speed() < 24 && Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.7 && ball.lastTouch !== p) {
          ball.lastTouch = p;
          ball.vel.multiplyScalar(0.2);
        }
      }

      this.integrate(dt);
      const goal = ball.step(dt);
      if (goal === 'goal-home') this.onGoal(-1);
      else if (goal === 'goal-away') this.onGoal(1);

      // Loose-ball pickup: the nearest player claims a slow ball.
      if (ball.speed() < 6 && ball.lastTouch) {
        const near = [...home, ...away].find((p) => Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z) < 1.2);
        if (near && near !== ball.lastTouch) ball.lastTouch = near;
      }

      // Control switches to the human nearest the ball when possession changes.
      if (ball.lastTouch && ball.lastTouch.side < 0 && ball.lastTouch !== this.controlled) {
        const best = this.pickControlled();
        if (best !== this.controlled && Math.hypot(best.pos.x - ball.pos.x, best.pos.z - ball.pos.z) < 10) {
          this.controlled = best;
        }
      }
      if (this.controlled.isGoalkeeper) this.controlled = this.pickControlled();
    },

    nearBall(p) {
      return Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z) < 1.7 && ball.pos.y < 2.2;
    },

    dribble(dt) {
      const c = ball.lastTouch;
      if (!c || ball.speed() > 9) return;
      if (!this.nearBall(c) && !(c.isGoalkeeper && Math.hypot(c.pos.x - ball.pos.x, c.pos.z - ball.pos.z) < 1.6)) return;
      // Ball rides just ahead of the carrier's feet.
      const fx = Math.sin(c.facing);
      const fz = Math.cos(c.facing);
      const tx = c.pos.x + fx * 1.05;
      const tz = c.pos.z + fz * 1.05;
      ball.pos.x = THREE.MathUtils.lerp(ball.pos.x, tx, Math.min(1, 18 * dt));
      ball.pos.z = THREE.MathUtils.lerp(ball.pos.z, tz, Math.min(1, 18 * dt));
      ball.pos.y = BALL.radius;
      ball.vel.set(c.vel.x, 0, c.vel.z);
    },

    /** Move players, separate overlaps, keep everyone inside the cage. */
    integrate(dt) {
      const all = [...home, ...away];
      for (const p of all) {
        p.pos.addScaledVector(p.vel, dt);
        p.pos.x = clamp(p.pos.x, -PITCH.length / 2 + 0.8, PITCH.length / 2 - 0.8);
        p.pos.z = clamp(p.pos.z, -PITCH.width / 2 + 0.8, PITCH.width / 2 - 0.8);
        p.speed = p.vel.length();
      }
      // Soft separation so players never stack.
      for (let i = 0; i < all.length; i += 1) {
        for (let j = i + 1; j < all.length; j += 1) {
          const a = all[i];
          const b = all[j];
          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const d = Math.hypot(dx, dz);
          const min = PLAYER.radius * 1.5;
          if (d > 0.01 && d < min) {
            const push = (min - d) / 2;
            const nx = dx / d;
            const nz = dz / d;
            a.pos.x -= nx * push;
            a.pos.z -= nz * push;
            b.pos.x += nx * push;
            b.pos.z += nz * push;
          }
        }
      }
      for (const p of all) p.sync(dt);
      ball.sync();
    },
    /** Remove every mesh this match added, so a fresh match can be built. */
    dispose() {
      for (const p of [...home, ...away]) scene.remove(p.mesh);
      scene.remove(ball.mesh.group);
      scene.remove(ball.mesh.trail);
    },
  };

  match.kickoff(-1);
  return match;
}
