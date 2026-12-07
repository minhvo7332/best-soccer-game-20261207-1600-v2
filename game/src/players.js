// Players: meshes, kits and run animation. One job: turn a team definition and a
// formation spot into a visible footballer, and move its limbs as it runs.
import * as THREE from 'three';
import { FORMATION, PLAYER } from './config.js';
import { clamp } from './random.js';

/** Build one player's mesh group. Returns { group, parts } for animation. */
export function buildPlayerMesh(team, isGoalkeeper) {
  const group = new THREE.Group();
  const kit = new THREE.MeshStandardMaterial({ color: team.kit, roughness: 0.75 });
  const trim = new THREE.MeshStandardMaterial({ color: team.trim, roughness: 0.75 });
  const shorts = new THREE.MeshStandardMaterial({ color: team.shorts, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98d5f, roughness: 0.7 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });

  // Shirt: a tapered torso; keepers wear a bright jersey instead.
  const shirtColor = isGoalkeeper ? 0xffd400 : team.kit;
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.85, 0.5),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 }),
  );
  shirt.position.y = 1.15;
  shirt.castShadow = true;
  group.add(shirt);
  // Trim stripe across the chest so kits read at a distance.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.16, 0.52), trim);
  stripe.position.y = 1.3;
  group.add(stripe);
  // Shorts + socks.
  const pants = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.46), shorts);
  pants.position.y = 0.62;
  group.add(pants);
  // Head + hair.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), skin);
  head.position.y = 1.78;
  head.castShadow = true;
  group.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.9 }));
  hair.position.y = 1.82;
  group.add(hair);
  // Arms and legs, pivoted at the shoulder/hip so the run cycle can swing them.
  const mkLimb = (w, h, d, mat, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const limb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    limb.position.y = -h / 2;
    limb.castShadow = true;
    pivot.add(limb);
    group.add(pivot);
    return pivot;
  };
  const legL = mkLimb(0.26, 0.55, 0.3, skin, -0.22, 0.45);
  const legR = mkLimb(0.26, 0.55, 0.3, skin, 0.22, 0.45);
  const armL = mkLimb(0.2, 0.6, 0.24, kit, -0.58, 1.5);
  const armR = mkLimb(0.2, 0.6, 0.24, kit, 0.58, 1.5);
  // Boots.
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.42), boot);
  bootL.position.set(0, -0.58, 0.06);
  legL.add(bootL);
  const bootR = bootL.clone();
  legR.add(bootR);
  // A small number plate on the back so teams read in screenshots.
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  plate.position.set(0, 1.18, -0.26);
  plate.rotation.y = Math.PI;
  group.add(plate);

  return { group, parts: { legL, legR, armL, armR, shirt, head } };
}

/**
 * A player entity: physics state + mesh + stamina. The match owns tactics;
 * this owns motion and the run cycle.
 */
export function createPlayer(team, index, side, scene) {
  const spot = FORMATION[index];
  const isGoalkeeper = index === 0;
  const { group, parts } = buildPlayerMesh(team, isGoalkeeper);
  // side: -1 defends -x, +1 defends +x. Mirror the formation for the away side.
  const x = spot.x * -side;
  const z = spot.z * side;
  group.position.set(x, 0, z);
  scene.add(group);
  return {
    team, index, role: spot.role, isGoalkeeper, side,
    home: { x, z },
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    speed: 0,
    facing: side > 0 ? Math.PI : 0,
    stamina: 100,
    kickTimer: 0,
    runPhase: Math.random() * 6,
    mesh: group,
    parts,
    /** Step the mesh toward the physics state and swing the limbs. */
    sync(dt) {
      const p = this.pos;
      this.mesh.position.set(p.x, 0, p.z);
      this.mesh.rotation.y = this.facing;
      const moving = clamp(this.speed / 13, 0, 1);
      this.runPhase += dt * (4 + this.speed * 1.4);
      const swing = Math.sin(this.runPhase) * 0.7 * moving;
      this.parts.legL.rotation.x = swing;
      this.parts.legR.rotation.x = -swing;
      this.parts.armL.rotation.x = -swing * 0.8;
      this.parts.armR.rotation.x = swing * 0.8;
      // Lean into the run; idle players stand upright.
      this.mesh.rotation.x = moving * 0.12;
      this.parts.shirt.position.y = 1.15 + Math.abs(Math.sin(this.runPhase)) * 0.05 * moving;
    },
  };
}
