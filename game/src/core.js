// Core constants and small utilities shared by every module of TOP CORNER.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch lives inside the broadcast frame: scorebug on top, ticker at the bottom.
export const PITCH = { x: 150, y: 64, w: 980, h: 632 };
export const GOAL_HALF = 78; // half the goal-mouth height, in pitch units
export const GOAL_DEPTH = 26;
export const BALL_R = 7;
export const PLAYER_R = 13;
export const HALF_SECONDS = 90; // one half lasts 90 real seconds

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.hypot(dx, dy); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

// Deterministic RNG (mulberry32) so screenshot staging never depends on wall-clock luck.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Match clock: 90 real seconds play as a 45-minute half on the scorebug.
export function clockText(elapsedSeconds) {
  const m = clamp(elapsedSeconds * 0.5, 0, 45);
  const mm = Math.floor(m);
  const ss = Math.floor((m - mm) * 60);
  return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}

// Match minute for goal banners: same 90-real-seconds = 45-minute mapping.
export function matchMinute(clockSeconds, half) { return (half - 1) * 45 + Math.floor(clamp(clockSeconds * 0.5, 0, 45)); }

export function fmtPct(numerator, denominator) {
  if (denominator <= 0) return '50';
  return String(Math.round((numerator / denominator) * 100));
}
