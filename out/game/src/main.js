// Boot, game loop, keyboard + mouse input, and the playtest hooks.
// The game is fully playable from this file's input wiring alone.
import { CANVAS_W, CANVAS_H, PITCH } from './core.js';
import { Game } from './screens.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
const ctx = canvas.getContext('2d');

const keys = new Set();
let passPressed = false;
let shootReleased = false;
let pendingClick = null;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyX: 'pass',
  KeyC: 'shoot',
};

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyX') passPressed = true;
  if (e.code === 'KeyM') game.onKey('m');
  else if (e.code === 'KeyP') game.onKey('p');
  else if (e.code === 'Escape') game.onKey('Escape');
  else if (e.code === 'Enter' || e.code === 'Space') game.onKey('Enter');
  else if (e.code.startsWith('Arrow')) game.onKey(e.code);
  else if (e.code === 'KeyR') game.onKey('r');
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyC') shootReleased = true;
});

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
  const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
  game.onClick(x, y);
  // During a match, a click near a teammate is a pass to them.
  if (game.screen === 'match' && game.match && game.match.ball.owner && game.match.ball.owner.team === 0) {
    pendingClick = { x, y };
  }
});

function buildInput() {
  return {
    up: keys.has('ArrowUp') || keys.has('KeyW'),
    down: keys.has('ArrowDown') || keys.has('KeyS'),
    left: keys.has('ArrowLeft') || keys.has('KeyA'),
    right: keys.has('ArrowRight') || keys.has('KeyD'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    passPressed,
    shootHeld: keys.has('KeyC'),
    shootReleased,
    click: pendingClick,
  };
}

let last = performance.now();
let firstFrame = true;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  const input = buildInput();
  passPressed = false;
  shootReleased = false;
  pendingClick = null;
  // In shot mode the frame is frozen: the screenshot is the staged state.
  if (!game.shot) game.update(dt, input);
  game.draw();
  if (firstFrame) {
    firstFrame = false;
    window.__topcornerReady = true;
    document.title = 'TOP CORNER — World Football';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest + automation hooks. The game never reads these during normal play.
window.__topcorner = {
  game,
  get match() { return game.match; },
  get screen() { return game.screen; },
  // Teleport the ball goal-bound and let physics + goal detection do the rest.
  // It starts 30px out at 1000 px/s: too fast to trap, too quick for the keeper
  // to close down, and down the middle of the mouth, clear of both posts.
  shootGoal() {
    const m = game.match;
    if (!m) return false;
    const cy = PITCH.y + PITCH.h / 2;
    const fw = m.players.find((p) => p.team === 0 && p.num === 9);
    m.ball.owner = null;
    m.ball.x = PITCH.x + PITCH.w - 30;
    m.ball.y = cy - 6;
    m.ball.z = 0;
    m.ball.vx = 1000; m.ball.vy = 0; m.ball.vz = 0;
    m.ball.shotBy = fw;
    m.ball.lastTouch = 0;
    return true;
  },
  skipToHalfTime() {
    const m = game.match;
    if (!m) return false;
    m.half = 1;
    m.clock = m.halfSeconds - 0.1;
    m.phase = 'play';
    return true;
  },
  skipToFullTime() {
    const m = game.match;
    if (!m) return false;
    m.half = 2;
    m.clock = m.halfSeconds - 0.1;
    m.phase = 'play';
    return true;
  },
  state() {
    const m = game.match;
    return {
      screen: game.screen,
      phase: m ? m.phase : null,
      score: m ? [...m.score] : null,
      clock: m ? m.clock : null,
      half: m ? m.half : null,
      players: m ? m.players.length : 0,
      ball: m ? { x: Math.round(m.ball.x), y: Math.round(m.ball.y), owner: m.ball.owner ? m.ball.owner.num : null } : null,
      errors: window.__topcornerErrors || [],
      celebrateT: m ? m.celebrateT : 0,
      camZoom: m ? m.camZoom : 1,
      confetti: m ? m.confetti.length : 0,
      replayFrames: m ? (m.replay ? m.replay.frames.length : m.replayFrames.length) : 0,
      replayIndex: m && m.replay ? m.replay.index : -1,
      subs: m ? m.subs.map((s) => ({ team: s.team, outNum: s.out.num, inNum: s.in.num })) : [],
      freshSubStamina: m ? Math.max(0, ...m.players.filter((p) => [12, 13, 14].includes(p.num)).map((p) => p.stamina)) : 0,
      motm: m && m.motm ? m.motm.name : null,
      motmCeremony: m ? !!m.motmCeremony : false,
      banner: m && m.banner ? m.banner.text : null,
    };
  },
};

window.__topcornerErrors = [];
window.addEventListener('error', (e) => {
  window.__topcornerErrors.push(String(e.message || e.error));
});
