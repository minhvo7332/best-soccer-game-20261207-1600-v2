# Street Volley 3D: first-touch volleys under floodlights

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/minhvo7332/best-soccer-game-20261207-1600-v2/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/minhvo7332/best-soccer-game-20261207-1600-v2/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![entries](https://make.fun/badge/best-soccer-game-20261207-1600/minhvo7332/best-soccer-game-20261207-1600-v2/entries.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Five-a-side street soccer in 3D WebGL (Three.js), played at night in a floodlit cage with a crowd that roars when the ball crosses the line. The signature move is the first-touch volley: meet a cross in the air and it flies harder than any grounded shot.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its vendored Three.js open in a desktop browser and play offline.

## How it plays

- **Move** — WASD / arrow keys. **Sprint** — Shift (drains stamina, shown bottom-left). **Shoot** — hold Space to charge, release to fire; a shot taken while the ball is in the air is a **volley** (extra power, extra rise, "VOLLEY!" banner). **Pass** — X or left-click, toward the mouse aim or the most open teammate. **Tackle** — Space while defending lunges at the carrier and can steal the ball.
- **Modes** — Quick Match (one 3-minute game) or Street Cup (win 3 rounds to lift the cup). **Opponents** — Amateur or Pro. **Teams** — four original street sides: Ravens, Vipers, Harbour, Ember United.
- **The match** — 5v5 with a goalkeeper that tracks the ball and dives at shots, teammates that hold a shape and offer lanes, opponents that press, dribble, pass when crowded and shoot in range. A 3-minute clock, a scoreboard, goal celebrations with a crowd surge, and a full-time result with your shots, passes and volleys counted. Press R to play again, M for the menu, P to pause.
- **The world** — a marked pitch (boxes, arcs, centre circle), goals with nets, cage boards that rebound the ball, four floodlight towers, stepped stands packed with 260 fans, and a lit city skyline so no frame is ever empty. Synthesised crowd noise, kick thumps and whistles (Web Audio, no audio files).

## Source layout

One job per file, named for what it does (no game file over ~20 KB):

| File | Job |
| --- | --- |
| `game/index.html` | Page shell, import map, HUD styling |
| `game/src/main.js` | Bootstrap, fixed-timestep loop, event drain |
| `game/src/config.js` | Pitch, teams, rules, tuning constants |
| `game/src/match.js` | Match state machine: possession, shooting, passing, tackling, stamina, clock, goals, Street Cup |
| `game/src/ai.js` | Pressing, marking, dribbling, shooting, goalkeeper, and the autopilot that stages screenshots |
| `game/src/pitch.js` | Arena: pitch, markings, goals, cage, floodlights, stands, crowd |
| `game/src/players.js` | Player meshes, kits, run animation |
| `game/src/ball.js` | Ball physics: gravity, bounce, cage rebounds, goal-line crossing, shot trail |
| `game/src/camera.js` | Broadcast follow-cam, low peak cam, mouse raycast |
| `game/src/hud.js` | Scoreboard, clock, stamina, banners, title menu, full-time result |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/audio.js` | Synthesised kicks, whistles, crowd |
| `game/src/random.js` | Seeded RNG for deterministic staged shots |
| `game/src/shots.js` | `?shot=peak\|play\|start\|end` — seeded mid-game frames for screenshots |
| `game/vendor/three.module.min.js` | Vendored Three.js r160 (library, not our source) |

## Screenshots

`shots.json` lists the four shots; the cover (`1-cover.jpg`) is a staged peak-action frame from a seeded mid-game state (`?shot=peak`): 2–1, a first-touch volley already rising toward the top corner, the keeper diving, the crowd mid-roar. The other three are a live mid-game volley, kickoff, and full time.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the kit's vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=ice777&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
