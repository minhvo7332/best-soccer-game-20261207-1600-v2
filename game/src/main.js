// Street Volley 3D — bootstrap and game loop. One job: wire the modules
// together, run the fixed-timestep loop, and drain match events to HUD/audio.
// ?shot=peak|play|start|end stages a frozen mid-game frame for screenshots.
import * as THREE from 'three';
import { DIFFICULTY, MATCH } from './config.js';
import { makeRng } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { buildPitch } from './pitch.js';
import { createMatch, PHASE } from './match.js';
import { createCamera } from './camera.js';
import { createHud } from './hud.js';
import { stageShot, shotSeed } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;

const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud');
const statusEl = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.add(new THREE.AmbientLight(0x8fa3cc, 0.55));
scene.add(new THREE.HemisphereLight(0x9db4e8, 0x1a2410, 0.5));
const key = new THREE.DirectionalLight(0xfff2c0, 2.4);
key.position.set(30, 42, 18);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -48;
key.shadow.camera.right = 48;
key.shadow.camera.top = 48;
key.shadow.camera.bottom = -48;
key.shadow.camera.far = 120;
key.shadow.bias = -0.0004;
scene.add(key);

const arena = buildPitch(scene, makeRng(99));
const camera = createCamera(renderer);
const input = createInput(canvas);
const audio = createAudio();
const hud = createHud(hudRoot);

let paused = false;
let inMenu = true;
let shotMode = null;
let match = null;
let simTime = 0;

function buildMatch(homeIdx, awayIdx, mode, diffId) {
  if (match) match.dispose();
  const difficulty = DIFFICULTY.find((d) => d.id === diffId) ?? DIFFICULTY[0];
  match = createMatch(scene, {
    homeTeamIndex: homeIdx,
    awayTeamIndex: awayIdx,
    mode,
    difficulty,
    rng: makeRng(seed * 31 + homeIdx * 7 + awayIdx),
  });
  match.frozen = false;
  return match;
}

function startGame() {
  audio.unlock();
  buildMatch(hud.state.homeTeamIndex, hud.state.awayTeamIndex, hud.state.mode, hud.state.difficulty);
  match.startMatch();
  hud.hideMenu();
  hud.hideResult();
  paused = false;
  inMenu = false;
  statusEl.textContent = `Kick off: ${match.homeTeam.name} versus ${match.awayTeam.name}.`;
}

hud.state.onStart = startGame;

/** Drain one frame's match events into sound, banners and camera shake. */
function drainEvents() {
  for (const e of match.events.splice(0)) {
    if (e.type === 'goal') {
      arena.setExcitement(1);
      audio.cheer();
      hud.goal(e.side, e.scorer);
      camera.addShake(0.7);
      statusEl.textContent = `Goal! ${e.scorer} scores.`;
    } else if (e.type === 'volley') {
      hud.volley();
      audio.kick(0.9);
    } else if (e.type === 'kick') {
      audio.kick(e.power ?? 0.5);
    } else if (e.type === 'pass') {
      audio.pass();
    } else if (e.type === 'steal') {
      hud.steal();
      audio.kick(0.4);
    } else if (e.type === 'whistle') {
      audio.whistle(e.times ?? 1);
    } else if (e.type === 'fulltime') {
      hud.fulltime(match);
      statusEl.textContent = 'Full time.';
    }
  }
}

function onKeyMenu() {
  // M returns to the menu (and restarts the attract demo behind it).
  if (shotMode) return;
  buildMatch(hud.state.homeTeamIndex, hud.state.awayTeamIndex, hud.state.mode, hud.state.difficulty);
  match.autopilot = true;
  match.startMatch();
  hud.showMenu();
  paused = false;
  inMenu = true;
}

// ---- Boot ----
// Attract mode: a live autopilot match plays behind the title menu.
buildMatch(0, 1, 'quick', 'amateur');
match.autopilot = true;
match.startMatch();
hud.showMenu();

if (shotName) {
  // Screenshot staging: a seeded, frozen mid-game frame, no menu.
  shotMode = stageShot(shotName, match, arena, hud);
  match.phase = match.phase === PHASE.FULLTIME ? PHASE.FULLTIME : PHASE.PLAYING;
  // Snap the camera to the staged frame at once.
  const ball = match.ball;
  if (shotMode === 'peak') camera.peakShot(ball, match.home[4], 1);
  else if (shotMode === 'wide') camera.wide(1);
  else camera.follow(ball, 1);
  // Warm frames so shadows and the crowd settle before the capture.
  for (let i = 0; i < 4; i += 1) renderer.render(scene, camera.camera);
  window.__shotReady = true;
}

window.addEventListener('resize', () => camera.resize(window.innerWidth, window.innerHeight));
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') onKeyMenu();
  if (e.code === 'Enter' && !shotMode && inMenu) startGame();
}, true);
window.addEventListener('error', (e) => {
  window.__gameError = String(e.message || e.error || 'error');
});

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (!shotMode) {
    if (input.pausePressed && match.phase === PHASE.PLAYING) {
      paused = !paused;
      statusEl.textContent = paused ? 'Paused.' : 'Playing.';
    }
    if (input.restartPressed && match.phase === PHASE.FULLTIME) {
      startGame();
    }
    if (input.enterPressed && inMenu) startGame();
    if (!paused && !match.frozen) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 5) {
        match.step(STEP, input, camera);
        acc -= STEP;
        steps += 1;
      }
      if (steps === 5) acc = 0;
      input.endTick();
      drainEvents();
    }
    hud.update(match, dt);
    simTime += dt;
    arena.updateCrowd(simTime, dt);
    if (inMenu) camera.wide(dt);
    else camera.follow(match.ball, dt);
  } else {
    // Frozen staged frame: HUD still shows the staged score and clock,
    // crowd still sways on its own clock.
    hud.update(match, dt);
    simTime += dt;
    arena.updateCrowd(simTime, dt);
  }
  renderer.render(scene, camera.camera);
}
requestAnimationFrame(frame);
