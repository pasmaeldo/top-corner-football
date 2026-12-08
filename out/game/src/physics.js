// Ball and player physics: friction, kicks, passes, rising shots, post bounces.
import { PITCH, GOAL_HALF, BALL_R, PLAYER_R, clamp, dist, angleTo } from './core.js';

export const FRICTION = 0.94; // per-frame ball slowdown at 60fps (scaled by dt below)
export const GRAVITY = 900; // px/s^2 on the ball's height, so shots rise and drop

export function goalMouth(pitch) {
  return { top: pitch.y + pitch.h / 2 - GOAL_HALF, bottom: pitch.y + pitch.h / 2 + GOAL_HALF, cy: pitch.y + pitch.h / 2 };
}

// Move the ball one step. Returns 'goal-left' | 'goal-right' | 'out-top' |
// 'out-bottom' | 'out-left' | 'out-right' | null when it crosses a boundary.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= GRAVITY * dt;
  if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  const f = Math.pow(FRICTION, dt * 60);
  ball.vx *= f;
  ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }
  const mouth = goalMouth(PITCH);
  // A goal is scored the moment the ball crosses the goal LINE inside the
  // mouth and low enough (z < 26). Checking line + GOAL_DEPTH instead broke
  // scoring entirely: 'out-left'/'out-right' fire at line + 1px, so a ball
  // stepping less than GOAL_DEPTH per frame could never reach the goal test.
  if (ball.z < 26) {
    if (ball.x < PITCH.x && ball.y > mouth.top && ball.y < mouth.bottom) return 'goal-left';
    if (ball.x > PITCH.x + PITCH.w && ball.y > mouth.top && ball.y < mouth.bottom) return 'goal-right';
  }
  if (ball.y < PITCH.y) return 'out-top';
  if (ball.y > PITCH.y + PITCH.h) return 'out-bottom';
  if (ball.x < PITCH.x) return 'out-left';
  if (ball.x > PITCH.x + PITCH.w) return 'out-right';
  return null;
}

// Goalposts are small circles at the mouth corners; the ball bounces off them.
export function collidePosts(ball) {
  const mouth = goalMouth(PITCH);
  const posts = [
    { x: PITCH.x, y: mouth.top }, { x: PITCH.x, y: mouth.bottom },
    { x: PITCH.x + PITCH.w, y: mouth.top }, { x: PITCH.x + PITCH.w, y: mouth.bottom },
  ];
  for (const post of posts) {
    const d = dist(ball.x, ball.y, post.x, post.y);
    if (d < BALL_R + 5 && d > 0.01) {
      const nx = (ball.x - post.x) / d, ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
        ball.vx *= 0.82; ball.vy *= 0.82;
        ball.x = post.x + nx * (BALL_R + 5);
        ball.y = post.y + ny * (BALL_R + 5);
        return true;
      }
    }
  }
  return false;
}

// A player traps a loose ball when close enough and the ball is slow or low.
export function tryTrap(player, ball) {
  if (ball.owner) return false;
  if (ball.z > 30) return false;
  if (dist(player.x, player.y, ball.x, ball.y) < PLAYER_R + BALL_R + 6 && Math.hypot(ball.vx, ball.vy) < 560) {
    ball.owner = player;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    return true;
  }
  return false;
}

export function stickBallToOwner(ball) {
  if (!ball.owner) return;
  const p = ball.owner;
  const bx = p.x + Math.cos(p.face) * 16;
  const by = p.y + Math.sin(p.face) * 16;
  ball.x = bx; ball.y = by; ball.z = 0;
}

// Pass to a teammate: lead the receiver, add error from the passer's rating.
export function passBall(ball, from, to, errorScale) {
  const err = (Math.random() - 0.5) * 90 * errorScale;
  const lead = 0.35;
  const tx = to.x + to.vx * lead + Math.cos(err) * 12;
  const ty = to.y + to.vy * lead + Math.sin(err) * 12;
  const d = dist(from.x, from.y, tx, ty);
  const speed = clamp(420 + d * 0.9, 460, 760);
  const a = angleTo(from.x, from.y, tx, ty);
  ball.owner = null;
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  ball.vz = 0;
  ball.lastTouch = from.team;
  ball.intended = to;
  ball.passFrom = from;
}

// Shoot at goal. aim: -1 near post, 0 centre, +1 far post. Returns shot quality 0-100.
export function shootBall(ball, from, aim, power, errorScale) {
  const mouth = goalMouth(PITCH);
  const attackRight = from.team === 0; // user (team 0) attacks right; away attacks left
  const gx = attackRight ? PITCH.x + PITCH.w : PITCH.x;
  const gy = mouth.cy + aim * (GOAL_HALF * 0.72);
  const err = (Math.random() - 0.5) * 70 * errorScale;
  const a = angleTo(from.x, from.y, gx, gy + err);
  const speed = 620 + power * 520;
  ball.owner = null;
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  ball.vz = 120 + power * 260; // a charged shot rises
  ball.lastTouch = from.team;
  ball.intended = null;
  ball.passFrom = from;
  const d = dist(from.x, from.y, gx, mouth.cy);
  const angle = Math.abs(Math.atan2(Math.abs(from.y - mouth.cy), Math.abs(gx - from.x)));
  const quality = Math.round(clamp(100 - d / 9 - (Math.PI / 2 - angle) * 22 + power * 8, 5, 99));
  return quality;
}

// Steer a player toward a point at a given speed, with acceleration feel.
export function movePlayerToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 3) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const a = angleTo(p.x, p.y, tx, ty);
  const want = speed;
  p.vx += (Math.cos(a) * want - p.vx) * Math.min(1, dt * 10);
  p.vy += (Math.sin(a) * want - p.vy) * Math.min(1, dt * 10);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.face = a;
}

export function clampToPitch(p, margin = 6) {
  p.x = clamp(p.x, PITCH.x + margin, PITCH.x + PITCH.w - margin);
  p.y = clamp(p.y, PITCH.y + margin, PITCH.y + PITCH.h - margin);
}
