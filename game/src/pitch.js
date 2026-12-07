// The arena: pitch, markings, goals, cage walls, floodlights, stands and crowd.
// One job: build every static mesh of the night street-cage and animate the crowd.
// All geometry is procedural (no textures, no files) so the game loads nothing.
import * as THREE from 'three';
import { PITCH } from './config.js';
import { makeRng, range } from './random.js';

const CROWD_COUNT = 260;

function box(w, h, d, color, opts = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.85, metalness: 0.05, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.glow ?? 0 }),
  );
  mesh.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  mesh.castShadow = opts.shadow ?? false;
  mesh.receiveShadow = opts.receive ?? false;
  return mesh;
}

function line(w, d, x, z, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.02, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** Build the arena. Returns { group, crowd, setExcitement } — crowd bobs on goals. */
export function buildPitch(scene, rng) {
  const group = new THREE.Group();
  const L = PITCH.length;
  const W = PITCH.width;

  // Night sky: a huge dark dome behind everything (also the scene background).
  scene.background = new THREE.Color(0x0a1024);
  scene.fog = new THREE.Fog(0x0a1024, 90, 190);

  // Turf: alternating mowing stripes, slightly glossy under the lights.
  const stripeCount = 12;
  for (let i = 0; i < stripeCount; i += 1) {
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(L / stripeCount, W),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x2e8b3a : 0x2a7d35, roughness: 0.9 }),
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(-L / 2 + (L / stripeCount) * (i + 0.5), 0, 0);
    stripe.receiveShadow = true;
    group.add(stripe);
  }

  // Painted markings.
  const paint = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.7 });
  group.add(line(L, PITCH.lineWidth, 0, -W / 2, paint)); // touchlines
  group.add(line(L, PITCH.lineWidth, 0, W / 2, paint));
  group.add(line(PITCH.lineWidth, W, -L / 2, 0, paint)); // goal lines
  group.add(line(PITCH.lineWidth, W, L / 2, 0, paint));
  group.add(line(PITCH.lineWidth, W, 0, 0, paint)); // halfway line
  const circle = new THREE.Mesh(new THREE.RingGeometry(5.5, 5.5 + PITCH.lineWidth, 48), paint);
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.02;
  group.add(circle);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), paint);
  spot.rotation.x = -Math.PI / 2;
  spot.position.y = 0.02;
  group.add(spot);
  // Penalty boxes and six-yard boxes, both ends.
  for (const s of [-1, 1]) {
    group.add(line(11, PITCH.lineWidth, s * (L / 2 - 5.5), -8, paint));
    group.add(line(11, PITCH.lineWidth, s * (L / 2 - 5.5), 8, paint));
    group.add(line(PITCH.lineWidth, 16, s * (L / 2 - 11), 0, paint));
    group.add(line(5, PITCH.lineWidth, s * (L / 2 - 2.5), -4.5, paint));
    group.add(line(5, PITCH.lineWidth, s * (L / 2 - 2.5), 4.5, paint));
    group.add(line(PITCH.lineWidth, 9, s * (L / 2 - 5), 0, paint));
    const arc = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.2 + PITCH.lineWidth, 24, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), paint);
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(s * (L / 2 - 11), 0.02, 0);
    group.add(arc);
  }

  // Goals: white posts, crossbar, and a net of thin lines.
  const netMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.35 });
  for (const s of [-1, 1]) {
    const gx = s * L / 2;
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    for (const z of [-PITCH.goalHalfWidth, PITCH.goalHalfWidth]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, PITCH.goalHeight, 10), postMat);
      post.position.set(gx, PITCH.goalHeight / 2, z);
      post.castShadow = true;
      group.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, PITCH.goalHalfWidth * 2, 10), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, PITCH.goalHeight, 0);
    bar.castShadow = true;
    group.add(bar);
    // Net: back plane + two sides + top, as line grids.
    const netGroup = new THREE.Group();
    const depth = 2.2;
    const mkGrid = (w, h, nx, ny) => {
      const g = new THREE.Group();
      for (let i = 0; i <= nx; i += 1) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.02, h, 0.02), netMat);
        v.position.set(-w / 2 + (w * i) / nx, h / 2, 0);
        g.add(v);
      }
      for (let j = 0; j <= ny; j += 1) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, 0.02), netMat);
        hBar.position.set(0, (h * j) / ny, 0);
        g.add(hBar);
      }
      return g;
    };
    const back = mkGrid(PITCH.goalHalfWidth * 2, PITCH.goalHeight, 10, 4);
    back.position.set(gx + s * depth, 0, 0);
    netGroup.add(back);
    for (const z of [-PITCH.goalHalfWidth, PITCH.goalHalfWidth]) {
      const side = mkGrid(depth, PITCH.goalHeight, 3, 4);
      side.rotation.y = Math.PI / 2;
      side.position.set(gx + (s * depth) / 2, 0, z);
      netGroup.add(side);
    }
    const top = mkGrid(PITCH.goalHalfWidth * 2, depth, 10, 3);
    top.rotation.x = Math.PI / 2;
    top.position.set(gx + (s * depth) / 2, PITCH.goalHeight, 0);
    netGroup.add(top);
    group.add(netGroup);
  }

  // Street cage: low boards around the pitch; the ball rebounds off them.
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1c2b4a, roughness: 0.6, metalness: 0.3 });
  const boardH = PITCH.wallHeight;
  for (const [w, d, x, z] of [
    [L + 4, 0.3, 0, -W / 2 - 1.5],
    [L + 4, 0.3, 0, W / 2 + 1.5],
    [0.3, W + 4, -L / 2 - 1.5, 0],
    [0.3, W + 4, L / 2 + 1.5, 0],
  ]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, boardH, d), boardMat);
    board.position.set(x, boardH / 2, z);
    board.receiveShadow = true;
    group.add(board);
    // Advertising hoardings on the boards.
    const ad = box(w > 1 ? w * 0.92 : 0.34, 0.7, d > 1 ? 0.34 : 0.34, 0xf2c200, { x, y: 1.1, z: z + (d > 1 ? 0 : 0) });
    ad.material = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.5, emissive: 0x332a00, emissiveIntensity: 0.4 });
    group.add(ad);
  }

  // Floodlight towers: masts + glowing panels + real light.
  const towerPositions = [
    [-L / 2 - 6, -W / 2 - 6], [L / 2 + 6, -W / 2 - 6],
    [-L / 2 - 6, W / 2 + 6], [L / 2 + 6, W / 2 + 6],
  ];
  for (const [tx, tz] of towerPositions) {
    group.add(box(0.6, 14, 0.6, 0x2a2f3a, { x: tx, y: 7, z: tz, shadow: true }));
    const head = box(3.4, 1.6, 0.5, 0x111111, { x: tx, y: 14.2, z: tz });
    head.lookAt(0, 0, 0);
    group.add(head);
    for (let i = -1; i <= 1; i += 1) {
      const lamp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshBasicMaterial({ color: 0xfff6c9 }),
      );
      lamp.position.set(tx + i * 1.1, 14.2, tz);
      lamp.lookAt(0, 0, 0);
      group.add(lamp);
    }
    const light = new THREE.PointLight(0xfff2c0, 900, 90, 1.6);
    light.position.set(tx, 13, tz);
    group.add(light);
  }

  // Stands: stepped concrete tiers on both long sides, packed with the crowd.
  const crowd = [];
  const crowdPalette = [0xe74c3c, 0x3498db, 0xf1c40f, 0xecf0f1, 0x9b59b6, 0x1abc9c, 0xe67e22, 0xfd79a8];
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 3; tier += 1) {
      const tz = side * (W / 2 + 4.5 + tier * 2.2);
      const step = box(L + 12, 1.1, 2.2, 0x3a3f4a, { x: 0, y: 0.55 + tier * 1.1, z: tz, receive: true });
      group.add(step);
    }
    for (let i = 0; i < CROWD_COUNT / 2; i += 1) {
      const tier = Math.floor(rng() * 3);
      const fan = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.9, 0.4),
        new THREE.MeshStandardMaterial({ color: crowdPalette[Math.floor(rng() * crowdPalette.length)], roughness: 0.9 }),
      );
      body.position.y = 0.45;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 }),
      );
      head.position.y = 1.1;
      fan.add(body, head);
      fan.position.set(range(rng, -L / 2 - 4, L / 2 + 4), 1.1 + tier * 1.1, side * (W / 2 + 4.5 + tier * 2.2));
      fan.userData.baseY = fan.position.y;
      fan.userData.phase = rng() * Math.PI * 2;
      fan.userData.speed = range(rng, 6, 11);
      group.add(fan);
      crowd.push(fan);
    }
  }

  // Distant city blocks on the horizon, lit windows, so the frame is never empty.
  const cityRng = makeRng(20261207);
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2 + cityRng() * 0.2;
    const dist = 95 + cityRng() * 35;
    const h = 8 + cityRng() * 26;
    const b = box(6 + cityRng() * 8, h, 6 + cityRng() * 8, 0x141c33, {
      x: Math.cos(angle) * dist, y: h / 2, z: Math.sin(angle) * dist,
    });
    group.add(b);
    const winCount = Math.floor(cityRng() * 6) + 2;
    for (let w = 0; w < winCount; w += 1) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 1.2),
        new THREE.MeshBasicMaterial({ color: cityRng() > 0.5 ? 0xffd27a : 0x9fd8ff }),
      );
      win.position.set(
        b.position.x + range(cityRng, -2.5, 2.5),
        range(cityRng, 2, h - 1),
        b.position.z + (Math.abs(Math.sin(angle)) > 0.5 ? 3.1 : 0) * (Math.sin(angle) > 0 ? 1 : -1),
      );
      win.lookAt(0, win.position.y, 0);
      group.add(win);
    }
  }

  scene.add(group);

  let excitement = 0;
  return {
    group,
    crowd,
    setExcitement(v) { excitement = v; },
    getExcitement() { return excitement; },
    /** Crowd bounce: excitement swells it, a small idle sway otherwise. */
    updateCrowd(t, dt) {
      excitement = Math.max(0, excitement - dt * 0.25);
      for (const fan of crowd) {
        const amp = 0.06 + excitement * 0.55;
        fan.position.y = fan.userData.baseY + Math.abs(Math.sin(t * fan.userData.speed + fan.userData.phase)) * amp;
        fan.rotation.z = Math.sin(t * 2 + fan.userData.phase) * 0.05 * (1 + excitement * 3);
      }
    },
  };
}
