// The ball: mesh, spin, bounce and the volley trail. One job: physical ball
// behaviour — gravity, cage rebounds, goal-line crossing — nothing tactical.
import * as THREE from 'three';
import { BALL, PITCH } from './config.js';
import { clamp } from './random.js';

/** Build the ball mesh: white with black pentagons so it reads at speed. */
export function buildBallMesh(scene) {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL.radius, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.35 }),
  );
  ball.castShadow = true;
  group.add(ball);
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 });
  const spots = [
    [0, 0, 1], [0.85, 0.4, 0.35], [-0.85, 0.4, 0.35], [0.3, -0.85, 0.4],
    [-0.3, -0.85, 0.4], [0.5, 0.6, -0.6], [-0.5, 0.6, -0.6],
  ];
  for (const [x, y, z] of spots) {
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.17, 8), spotMat);
    const v = new THREE.Vector3(x, y, z).normalize().multiplyScalar(BALL.radius + 0.005);
    s.position.copy(v);
    s.lookAt(v.clone().multiplyScalar(2));
    group.add(s);
  }
  scene.add(group);
  // Trail: a fading line that shows a shot's flight.
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(24 * 3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  trail.frustumCulled = false;
  scene.add(trail);
  return { group, trail, trailGeo, trailPos, trailHead: 0, trailWarmed: false };
}

export function createBall(scene) {
  const mesh = buildBallMesh(scene);
  const state = {
    pos: new THREE.Vector3(0, BALL.radius, 0),
    vel: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    airborne: false,
    lastTouch: null, // player who last touched it
    mesh,
    reset(x = 0, z = 0) {
      this.pos.set(x, BALL.radius, z);
      this.vel.set(0, 0, 0);
      this.spin.set(0, 0, 0);
      this.airborne = false;
      this.mesh.trailWarmed = false;
    },
    /** Kick the ball: horizontal direction + speed, plus an upward rise. */
    kick(dirX, dirZ, speed, rise = 0, toucher = null) {
      const len = Math.hypot(dirX, dirZ) || 1;
      this.vel.set((dirX / len) * speed, rise, (dirZ / len) * speed);
      this.spin.set(-dirZ * 0.6, 0, dirX * 0.6);
      this.airborne = this.pos.y > BALL.radius + 0.05 || rise > 0.5;
      this.lastTouch = toucher;
    },
    speed() {
      return this.vel.length();
    },
    /**
     * Step physics. Returns 'goal-home' | 'goal-away' when the ball crosses a
     * goal line inside the mouth, else null. Cage boards rebound elsewhere.
     */
    step(dt) {
      const p = this.pos;
      const v = this.vel;
      v.y -= BALL.gravity * dt;
      // Air drag, stronger on the ground (rolling friction).
      const drag = p.y <= BALL.radius + 0.02 ? 0.9 : BALL.drag;
      v.multiplyScalar(Math.max(0, 1 - drag * dt));
      p.addScaledVector(v, dt);
      // Ground bounce.
      if (p.y < BALL.radius) {
        p.y = BALL.radius;
        if (Math.abs(v.y) > 1.2) {
          v.y = -v.y * BALL.bounce;
        } else {
          v.y = 0;
          this.airborne = false;
        }
      }
      this.airborne = p.y > BALL.radius + 0.05;
      // Spin the mesh from velocity.
      this.mesh.group.rotation.x += v.z * dt * 1.6;
      this.mesh.group.rotation.z -= v.x * dt * 1.6;
      // Cage boards: rebound, except through a goal mouth below the bar.
      const hx = PITCH.length / 2 - BALL.radius;
      const hz = PITCH.width / 2 - BALL.radius;
      if (p.x < -hx || p.x > hx) {
        const inMouth = Math.abs(p.z) < PITCH.goalHalfWidth && p.y < PITCH.goalHeight;
        if (inMouth && Math.abs(p.x) > PITCH.length / 2 + 0.6) {
          return p.x < 0 ? 'goal-away' : 'goal-home';
        }
        if (!inMouth || p.y >= PITCH.goalHeight) {
          p.x = clamp(p.x, -hx, hx);
          v.x = -v.x * 0.7;
        }
      }
      if (p.z < -hz || p.z > hz) {
        p.z = clamp(p.z, -hz, hz);
        v.z = -v.z * 0.7;
      }
      return null;
    },
    sync() {
      this.mesh.group.position.copy(this.pos);
      // Trail follows only when the ball is flying.
      const fast = this.vel.length() > 12;
      this.mesh.trail.visible = fast;
      if (fast) {
        const arr = this.mesh.trailPos;
        if (!this.mesh.trailWarmed) {
          // First fast frame: seed the whole trail at the ball, or the line
          // streaks back to the origin across the pitch.
          for (let i = 0; i < 24; i += 1) {
            arr[i * 3] = this.pos.x;
            arr[i * 3 + 1] = this.pos.y;
            arr[i * 3 + 2] = this.pos.z;
          }
          this.mesh.trailWarmed = true;
        }
        for (let i = 23; i > 0; i -= 1) {
          arr[i * 3] = arr[(i - 1) * 3];
          arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
          arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
        }
        arr[0] = this.pos.x;
        arr[1] = this.pos.y;
        arr[2] = this.pos.z;
        this.mesh.trailGeo.attributes.position.needsUpdate = true;
      }
    },
  };
  return state;
}
