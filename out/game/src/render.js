// Broadcast-night rendering: floodlit striped pitch, stands, ad boards, kits, ball.
import { PITCH, GOAL_HALF, GOAL_DEPTH, PLAYER_R, BALL_R, mulberry32, clamp } from './core.js';

const STRIPES = ['#2a9d4a', '#238a3e'];
const LINE = '#f4ecdf';
const BOARD_A = '#101820';
const BOARD_B = '#12222e';

// Pre-rendered crowd: thousands of dots in the stands, drawn once, reused.
let crowdCanvas = null;
// The wave: a second, live layer of crowd dots that a travelling front lifts
// as it sweeps the stands, so the crowd reads as alive, not wallpaper.
const WAVE_DOTS = [];
{
  const rng = mulberry32(99);
  const zones = [
    { x: 0, y: 0, w: 1280, h: 56, axis: 'x', n: 300 },
    { x: 0, y: 700, w: 1280, h: 20, axis: 'x', n: 200 },
    { x: 0, y: 64, w: 142, h: 632, axis: 'y', n: 140 },
    { x: 1138, y: 64, w: 142, h: 632, axis: 'y', n: 140 },
  ];
  for (const z of zones) {
    for (let i = 0; i < z.n; i++) {
      WAVE_DOTS.push({ x: z.x + rng() * z.w, y: z.y + rng() * z.h, axis: z.axis });
    }
  }
}
// Mowing texture: faint speckles across the grass so the stripes read as turf.
const PITCH_SPECKS = [];
{
  const rng = mulberry32(5);
  for (let i = 0; i < 260; i++) {
    PITCH_SPECKS.push({
      x: 150 + rng() * 980, y: 64 + rng() * 632,
      w: 6 + rng() * 22, h: 2 + rng() * 5,
      light: rng() < 0.5,
    });
  }
}
export function crowdLayer() {
  if (crowdCanvas) return crowdCanvas;
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const g = c.getContext('2d');
  const rng = mulberry32(20261208);
  // Muted night-crowd tones: the stands should read as a crowd, not confetti.
  const palette = ['#7a8390', '#5d6673', '#8a8073', '#6b6a72', '#55606e', '#74685a', '#4c525c', '#8d8578'];
  const zones = [
    { x: 0, y: 0, w: 1280, h: 56 },
    { x: 0, y: 700, w: 1280, h: 20 },
    { x: 0, y: 64, w: 142, h: 632 },
    { x: 1138, y: 64, w: 142, h: 632 },
  ];
  for (const z of zones) {
    g.fillStyle = '#131a24';
    g.fillRect(z.x, z.y, z.w, z.h);
    const n = Math.floor((z.w * z.h) / 220);
    for (let i = 0; i < n; i++) {
      g.fillStyle = palette[Math.floor(rng() * palette.length)];
      g.globalAlpha = 0.25 + rng() * 0.35;
      g.fillRect(z.x + rng() * z.w, z.y + rng() * z.h, 2, 2);
    }
  }
  g.globalAlpha = 1;
  crowdCanvas = c;
  return c;
}

export function drawStands(ctx, excitement) {
  ctx.drawImage(crowdLayer(), 0, 0);
  // The wave: a bright front sweeps the stands left-to-right (top/bottom)
  // and top-to-bottom (sides), lifting the dots it passes. Faster and
  // brighter when the crowd is up (excitement 1 = a goal just went in).
  const now = performance.now() / 1000;
  const speed = 1 + excitement * 1.6;
  const waveX = ((now * 110 * speed) % (1280 + 320)) - 160;
  const waveY = ((now * 90 * speed) % (632 + 240)) - 120;
  for (const d of WAVE_DOTS) {
    const coord = d.axis === 'x' ? d.x : d.y - 64;
    const front = d.axis === 'x' ? waveX : waveY;
    const dd = Math.abs(coord - front);
    if (dd > 110) continue;
    const boost = (1 - dd / 110) * (0.5 + excitement * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = boost * 0.85;
    ctx.fillRect(d.x, d.y - (1 - dd / 110) * 5, 3, 3);
  }
  ctx.globalAlpha = 1;
  if (excitement > 0.05) {
    // The crowd jumps: a shimmer of lifted dots over the stands.
    const rng = mulberry32((Math.floor(performance.now() / 90) % 997) + 7);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = excitement * 0.5;
    for (let i = 0; i < 260 * excitement; i++) {
      const side = Math.floor(rng() * 4);
      let x, y;
      if (side === 0) { x = rng() * 1280; y = rng() * 56; }
      else if (side === 1) { x = rng() * 1280; y = 700 + rng() * 20; }
      else if (side === 2) { x = rng() * 142; y = 64 + rng() * 632; }
      else { x = 1138 + rng() * 142; y = 64 + rng() * 632; }
      ctx.fillRect(x, y - 3, 3, 3);
    }
    ctx.globalAlpha = 1;
  }
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  // Mowing stripes.
  const stripeW = w / 14;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  }
  // Mowing texture: faint speckles so the stripes read as grass, not paint.
  for (const s of PITCH_SPECKS) {
    ctx.fillStyle = s.light ? 'rgba(255,255,255,0.05)' : 'rgba(0,40,10,0.07)';
    ctx.fillRect(s.x, s.y, s.w, s.h);
  }
  // Floodlight glow: warm pools of light from the four corners and a wash
  // down from the top edge, where the floodlights stand.
  for (const [gx, gy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 300);
    g.addColorStop(0, 'rgba(255,250,220,0.10)');
    g.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - 300, gy - 300, 600, 600);
  }
  const topGlow = ctx.createLinearGradient(0, y, 0, y + 130);
  topGlow.addColorStop(0, 'rgba(255,255,230,0.09)');
  topGlow.addColorStop(1, 'rgba(255,255,230,0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(x, y, w, 130);
  // Soft floodlight vignette: brighter centre, darker corners.
  const grad = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.25, x + w / 2, y + h / 2, w * 0.62);
  grad.addColorStop(0, 'rgba(255,255,230,0.10)');
  grad.addColorStop(1, 'rgba(0,20,8,0.32)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.5;
  ctx.fillStyle = LINE;
  // Boundary, halfway line, centre circle and spot.
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const s of [0, 1]) {
    const bx = s === 0 ? x : x + w;
    const dir = s === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 138), y + h / 2 - 168, 138, 336);
    ctx.strokeRect(Math.min(bx, bx + dir * 52), y + h / 2 - 92, 52, 184);
    ctx.beginPath(); ctx.arc(bx + dir * 96, y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + dir * 96, y + h / 2, 62, s === 0 ? -0.93 : Math.PI - 0.93, s === 0 ? 0.93 : Math.PI + 0.93); ctx.stroke();
    // Corner arcs.
    const cy = s === 0 ? y : y;
    ctx.beginPath(); ctx.arc(x, cy, 12, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + h, 12, -Math.PI / 2, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w, cy, 12, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w, y + h, 12, Math.PI, Math.PI * 1.5); ctx.stroke();
  }
  // Goals: white frame + net.
  for (const s of [0, 1]) {
    const gx = s === 0 ? x - GOAL_DEPTH : x + w;
    const gy = y + h / 2 - GOAL_HALF;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(gx, x + (s === 0 ? 0 : w)), gy, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(244,236,223,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(Math.min(gx, x + (s === 0 ? 0 : w)) + (GOAL_DEPTH / 5) * i, gy); ctx.lineTo(Math.min(gx, x + (s === 0 ? 0 : w)) + (GOAL_DEPTH / 5) * i, gy + GOAL_HALF * 2); ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath(); ctx.moveTo(Math.min(gx, x + (s === 0 ? 0 : w)), gy + (GOAL_HALF * 2 / 8) * i); ctx.lineTo(Math.min(gx, x + (s === 0 ? 0 : w)) + GOAL_DEPTH, gy + (GOAL_HALF * 2 / 8) * i); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(Math.min(gx, x + (s === 0 ? 0 : w)), gy, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.beginPath(); ctx.moveTo(x + (s === 0 ? 0 : w), gy); ctx.lineTo(x + (s === 0 ? 0 : w), gy + GOAL_HALF * 2); ctx.stroke();
  }
  // Ad boards along the touchlines.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const boards = ['TOP CORNER', 'make.fun', 'WORLD FOOTBALL', 'TOP CORNER', 'make.fun', 'WORLD FOOTBALL'];
  for (let i = 0; i < boards.length; i++) {
    const bx = x + 40 + i * (w - 80) / (boards.length - 1);
    ctx.fillStyle = i % 2 === 0 ? BOARD_A : BOARD_B;
    ctx.fillRect(bx - 62, y - 15, 124, 14);
    ctx.fillStyle = i % 2 === 0 ? '#f5c518' : '#e8ecf2';
    ctx.fillText(boards[i], bx, y - 7.5);
  }
}

export function drawPlayer(ctx, p, team, opts) {
  const { controlled, hasBall, jump } = opts || {};
  const py = p.y - (jump || 0); // celebrations lift the player; the shadow stays on the grass
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 10, PLAYER_R * 1.0, PLAYER_R * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  // Kit disc with trim ring and shirt number.
  ctx.fillStyle = team.kit;
  ctx.beginPath(); ctx.arc(p.x, py, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = team.trim;
  ctx.beginPath(); ctx.arc(p.x, py, PLAYER_R - 1, 0, Math.PI * 2); ctx.stroke();
  // Dark separation ring so the kit reads against the grass at a glance.
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(p.x, py, PLAYER_R + 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = team.num;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(String(p.num), p.x, py + 0.5);
  ctx.fillText(String(p.num), p.x, py + 0.5);
  // Facing tick.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER_R - 2), py + Math.sin(p.face) * (PLAYER_R - 2));
  ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 5), py + Math.sin(p.face) * (PLAYER_R + 5));
  ctx.stroke();
  // Running stride: two small feet that alternate while the player moves.
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  if (speed > 40 && !jump) {
    const ph = performance.now() / 110 + p.id * 1.7;
    const off = Math.sin(ph) * 4;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x - 5 + off, py + PLAYER_R + 3, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(p.x + 5 - off, py + PLAYER_R + 3, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Controlled player: gold ring + marker; ball carrier: white ring.
  if (controlled) {
    ctx.strokeStyle = '#f5c518';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, py, PLAYER_R + 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f5c518';
    ctx.beginPath(); ctx.moveTo(p.x, py - PLAYER_R - 16); ctx.lineTo(p.x - 6, py - PLAYER_R - 25); ctx.lineTo(p.x + 6, py - PLAYER_R - 25); ctx.closePath(); ctx.fill();
  } else if (hasBall) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, py, PLAYER_R + 4, 0, Math.PI * 2); ctx.stroke();
  }
  // Stamina bar (thin, above the player) when it is not full.
  if (p.stamina < 99.5) {
    const w = 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, py - PLAYER_R - 11, w, 4);
    ctx.fillStyle = p.stamina > 45 ? '#7ee787' : p.stamina > 22 ? '#f5c518' : '#ef4444';
    ctx.fillRect(p.x - w / 2, py - PLAYER_R - 11, (w * clamp(p.stamina, 0, 100)) / 100, 4);
  }
  // Name label for the controlled player and the ball carrier.
  if (controlled || hasBall) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    const label = p.num + ' ' + p.name.toUpperCase();
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    ctx.fillRect(p.x - tw / 2 - 4, py + PLAYER_R + 5, tw + 8, 15);
    ctx.fillStyle = '#f4ecdf';
    ctx.fillText(label, p.x, py + PLAYER_R + 13);
  }
}

export function drawBall(ctx, ball, trail) {
  // Motion trail so the ball reads at speed.
  if (trail && trail.length > 1) {
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.12 + (i / trail.length) * 0.24})`;
      ctx.beginPath(); ctx.arc(t.x, t.y, BALL_R * (0.4 + (i / trail.length) * 0.6), 0, Math.PI * 2); ctx.fill();
    }
  }
  // A fast ball carries a faint glow so it never gets lost on the grass.
  const speed = Math.hypot(ball.vx || 0, ball.vy || 0);
  if (speed > 500) {
    const g = ctx.createRadialGradient(ball.x, ball.y - ball.z, 0, ball.x, ball.y - ball.z, 18);
    g.addColorStop(0, 'rgba(255,255,255,0.20)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ball.x, ball.y - ball.z, 18, 0, Math.PI * 2); ctx.fill();
  }
  // Shadow stays on the grass; the ball rises with z.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(ball.x + 2, ball.y + 5, BALL_R * (1 - Math.min(0.5, ball.z / 260)), BALL_R * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1f1a16';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ball.x, by, BALL_R - 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1f1a16';
  ctx.beginPath(); ctx.arc(ball.x, by, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 4, by - 3, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 4, by + 2, 1.4, 0, Math.PI * 2); ctx.fill();
  // Highlight so the ball reads as a sphere, not a flat disc.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(ball.x - 2.5, by - 2.5, 1.6, 0, Math.PI * 2); ctx.fill();
}

export function drawGoalBanner(ctx, text, sub, pulse = 1) {
  ctx.save();
  ctx.translate(640, 310);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  ctx.fillRect(-300, -60, 600, 120);
  ctx.strokeStyle = '#f5c518';
  ctx.lineWidth = 3;
  ctx.strokeRect(-300, -60, 600, 120);
  ctx.fillStyle = '#f5c518';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -10);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(sub, 0, 32);
  ctx.restore();
}

// Confetti pieces (celebrations, MOTM ceremony): rects, circles and
// streamers in team colours + gold, spinning as they fall.
export function drawConfetti(ctx, pieces) {
  for (const c of pieces) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    if (c.shape === 1) {
      ctx.beginPath(); ctx.arc(0, 0, c.w / 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    }
    ctx.restore();
  }
}

// "◉ REPLAY" chip, centred just above the ticker while a replay plays.
export function drawReplayChip(ctx) {
  ctx.fillStyle = 'rgba(10,14,20,0.85)';
  ctx.beginPath(); ctx.roundRect(560, 672, 160, 22, 6); ctx.fill();
  ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#f5c518';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('◉  REPLAY', 640, 684);
}

// A small gold trophy for the Man of the Match ceremony.
export function drawTrophy(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#f5c518';
  ctx.beginPath(); ctx.moveTo(-14, -16); ctx.lineTo(14, -16); ctx.lineTo(10, 2); ctx.lineTo(-10, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-15, -8, 6, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(15, -8, 6, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  ctx.fillRect(-2, 2, 4, 8);
  ctx.fillRect(-10, 10, 20, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(-9, -14, 3, 12);
  ctx.restore();
}
