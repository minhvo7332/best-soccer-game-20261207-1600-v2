// The HUD: scoreboard, clock, stamina, banners and the title menu.
// One job: DOM over the canvas. The match owns the numbers; this owns pixels.
import { MATCH, MODES, TEAMS, DIFFICULTY } from './config.js';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function createHud(root) {
  const el = {};
  root.innerHTML = `
    <div id="scoreboard" class="hidden">
      <div class="team home"><span class="team-name" id="home-name">RAVENS</span><span class="score" id="home-score">0</span></div>
      <div class="clock"><span id="clock">03:00</span><span id="phase-label">QUICK MATCH</span></div>
      <div class="team away"><span class="score" id="away-score">0</span><span class="team-name" id="away-name">VIPERS</span></div>
    </div>
    <div id="banner" class="hidden"></div>
    <div id="subbanner" class="hidden"></div>
    <div id="stamina-wrap" class="hidden">
      <div class="stamina-label">SPRINT <span id="stamina-pct">100</span></div>
      <div class="stamina-bar"><div id="stamina-fill"></div></div>
      <div id="charge-wrap" class="hidden"><div class="charge-label">SHOT POWER</div><div class="charge-bar"><div id="charge-fill"></div></div></div>
    </div>
    <div id="hint" class="hidden">WASD move &nbsp;·&nbsp; SHIFT sprint &nbsp;·&nbsp; SPACE hold to shoot, release to fire &nbsp;·&nbsp; X / CLICK pass &nbsp;·&nbsp; P pause</div>
    <div id="menu">
      <div class="menu-kicker">MAKE.FUN · STREET FOOTBALL</div>
      <h1>STREET<br>VOLLEY <span>3D</span></h1>
      <p class="tagline">First-touch volleys under the floodlights. Five-a-side cage football — pass it, shape it, smash it.</p>
      <div class="menu-row" id="team-row"></div>
      <div class="menu-row" id="mode-row"></div>
      <div class="menu-row" id="diff-row"></div>
      <button id="start-btn">KICK OFF</button>
      <p class="menu-controls">WASD / arrows — move &nbsp;·&nbsp; SHIFT — sprint &nbsp;·&nbsp; SPACE — hold &amp; release to shoot &nbsp;·&nbsp; X or click — pass &nbsp;·&nbsp; M — menu</p>
    </div>
    <div id="result" class="hidden"></div>
  `;
  for (const id of ['scoreboard', 'banner', 'subbanner', 'stamina-wrap', 'hint', 'menu', 'result',
    'home-name', 'home-score', 'away-name', 'away-score', 'clock', 'phase-label',
    'stamina-fill', 'stamina-pct', 'charge-wrap', 'charge-fill', 'start-btn',
    'team-row', 'mode-row', 'diff-row']) {
    el[id] = root.querySelector(`#${id}`);
  }

  const state = {
    homeTeamIndex: 0,
    awayTeamIndex: 1,
    mode: 'quick',
    difficulty: 'amateur',
    onStart: null,
  };

  function renderTeamRow() {
    el['team-row'].innerHTML = '<span class="menu-label">YOUR TEAM</span>' + TEAMS.map((t, i) =>
      `<button class="chip team-chip${i === state.homeTeamIndex ? ' selected' : ''}" data-i="${i}" style="--kit:#${t.kit.toString(16).padStart(6, '0')}">${t.name}</button>`).join('');
    el['team-row'].querySelectorAll('.team-chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.homeTeamIndex = Number(b.dataset.i);
        if (state.awayTeamIndex === state.homeTeamIndex) state.awayTeamIndex = (state.homeTeamIndex + 1) % TEAMS.length;
        renderTeamRow();
      });
    });
  }
  function renderModeRow() {
    el['mode-row'].innerHTML = '<span class="menu-label">MODE</span>' + MODES.map((m) =>
      `<button class="chip${state.mode === m.id ? ' selected' : ''}" data-id="${m.id}">${m.name}</button>`).join('') +
      '<span class="menu-detail">' + (MODES.find((m) => m.id === state.mode)?.detail ?? '') + '</span>';
    el['mode-row'].querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => { state.mode = b.dataset.id; renderModeRow(); });
    });
  }
  function renderDiffRow() {
    el['diff-row'].innerHTML = '<span class="menu-label">OPPONENT</span>' + DIFFICULTY.map((d) =>
      `<button class="chip${state.difficulty === d.id ? ' selected' : ''}" data-id="${d.id}">${d.name}</button>`).join('');
    el['diff-row'].querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => { state.difficulty = b.dataset.id; renderDiffRow(); });
    });
  }
  renderTeamRow();
  renderModeRow();
  renderDiffRow();
  el['start-btn'].addEventListener('click', () => state.onStart && state.onStart());

  let bannerTimer = 0;
  function showBanner(text, sub = '', ms = 1600) {
    el.banner.textContent = text;
    el.banner.classList.remove('hidden');
    if (sub) {
      el.subbanner.textContent = sub;
      el.subbanner.classList.remove('hidden');
    }
    bannerTimer = ms;
  }

  return {
    state,
    showMenu() {
      el.menu.classList.remove('hidden');
      el.scoreboard.classList.add('hidden');
      el['stamina-wrap'].classList.add('hidden');
      el.hint.classList.add('hidden');
      el.result.classList.add('hidden');
    },
    hideMenu() {
      el.menu.classList.add('hidden');
      el.scoreboard.classList.remove('hidden');
      el['stamina-wrap'].classList.remove('hidden');
      el.hint.classList.remove('hidden');
    },
    /** Push the match numbers into the DOM (cheap: only touch changed text). */
    update(match, dt) {
      el['home-name'].textContent = match.homeTeam.name;
      el['away-name'].textContent = match.awayTeam.name;
      el['home-score'].textContent = String(match.scoreHome);
      el['away-score'].textContent = String(match.scoreAway);
      el.clock.textContent = fmtClock(match.clock);
      el['phase-label'].textContent = match.mode === 'cup' ? `STREET CUP · ROUND ${match.cup.round}/3` : 'QUICK MATCH';
      const pct = Math.round(match.controlled.stamina);
      el['stamina-fill'].style.width = `${pct}%`;
      el['stamina-pct'].textContent = String(pct);
      if (match.charging) {
        el['charge-wrap'].classList.remove('hidden');
        el['charge-fill'].style.width = `${Math.round(match.charge * 100)}%`;
      } else {
        el['charge-wrap'].classList.add('hidden');
      }
      if (bannerTimer > 0) {
        bannerTimer -= dt * 1000;
        if (bannerTimer <= 0) {
          el.banner.classList.add('hidden');
          el.subbanner.classList.add('hidden');
        }
      }
    },
    goal(side, scorerName) {
      showBanner('GOAL!', scorerName ? `${scorerName} scores` : '', 2200);
    },
    volley() {
      showBanner('VOLLEY!', 'first touch, top bins', 1400);
    },
    steal() {
      showBanner('TACKLE!', '', 900);
    },
    fulltime(match) {
      const homeWon = match.scoreHome > match.scoreAway;
      const drew = match.scoreHome === match.scoreAway;
      let title = 'FULL TIME';
      let line = `${match.homeTeam.name} ${match.scoreHome} – ${match.scoreAway} ${match.awayTeam.name}`;
      if (match.mode === 'cup' && match.cup.champion) {
        title = 'CHAMPIONS!';
        line = `You lift the Street Cup — ${match.homeTeam.name} win ${match.cup.wins} rounds straight.`;
      } else if (match.mode === 'cup' && match.cup.over) {
        title = 'CUP OVER';
        line = `Knocked out in round ${match.cup.round}. ${line}`;
      } else if (homeWon) {
        title = 'YOU WIN!';
      } else if (drew) {
        title = 'DRAW';
      } else {
        title = 'YOU LOSE';
      }
      el.result.innerHTML = `<div class="result-title">${title}</div><div class="result-line">${line}</div>
        <div class="result-stats">Shots ${match.shotCount} · Passes ${match.passCount} · Volleys ${match.volleyCount}</div>
        <div class="result-hint">Press R to play again · M for menu</div>`;
      el.result.classList.remove('hidden');
    },
    hideResult() {
      el.result.classList.add('hidden');
    },
  };
}
