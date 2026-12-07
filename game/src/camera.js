// The camera rig: a broadcast follow-cam, a low dramatic peak cam, and the
// mouse raycast onto the pitch. One job: where the eye is, nothing else.
import * as THREE from 'three';
import { PITCH } from './config.js';
import { clamp, lerp } from './random.js';

export function createCamera(renderer) {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 400);
  const rig = {
    camera,
    mode: 'follow', // 'follow' | 'peak' | 'wide'
    peak: false,
    smooth: new THREE.Vector3(0, 18, 26),
    look: new THREE.Vector3(0, 0, 0),
    shake: 0,
    raycaster: new THREE.Raycaster(),
    groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    },

    /** Where the mouse points on the pitch (world x/z), or null. */
    groundPoint(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const pt = new THREE.Vector3();
      const hit = this.raycaster.ray.intersectPlane(this.groundPlane, pt);
      return hit ? { x: pt.x, z: pt.z } : null;
    },

    /** Follow the ball from the side, high enough to read the whole move. */
    follow(ball, dt) {
      const bx = clamp(ball.pos.x, -18, 18);
      const bz = clamp(ball.pos.z, -10, 10);
      const target = new THREE.Vector3(bx * 0.72, 15, bz * 0.6 + 24);
      const lookAt = new THREE.Vector3(bx * 0.85, 0.5, bz * 0.7);
      const k = Math.min(1, 3.2 * dt);
      this.smooth.lerp(target, k);
      this.look.lerp(lookAt, Math.min(1, 4 * dt));
      this.apply();
    },

    /** Low, tight and dramatic: the peak-action shot. */
    peakShot(ball, shooter, dt) {
      const target = new THREE.Vector3(ball.pos.x - 11, 3.6, ball.pos.z + 10.5);
      const lookAt = new THREE.Vector3(ball.pos.x + 9, 1.3, ball.pos.z - 1);
      const k = Math.min(1, 2.4 * dt);
      this.smooth.lerp(target, k);
      this.look.lerp(lookAt, Math.min(1, 3 * dt));
      this.apply();
    },

    wide(dt) {
      const target = new THREE.Vector3(0, 26, 34);
      const lookAt = new THREE.Vector3(0, 0, 0);
      this.smooth.lerp(target, Math.min(1, 2 * dt));
      this.look.lerp(lookAt, Math.min(1, 2 * dt));
      this.apply();
    },

    addShake(amount) {
      this.shake = Math.min(1.2, this.shake + amount);
    },

    apply() {
      this.shake = Math.max(0, this.shake - 0.03);
      const sx = (Math.random() - 0.5) * this.shake * 0.35;
      const sy = (Math.random() - 0.5) * this.shake * 0.25;
      camera.position.set(this.smooth.x + sx, this.smooth.y + sy, this.smooth.z);
      camera.lookAt(this.look.x, this.look.y, this.look.z);
    },
  };
  return rig;
}
