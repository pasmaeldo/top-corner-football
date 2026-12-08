// Modern HUD: scorebug with flags, possession bar, momentum meter, radar map,
// commentary ticker, shot-quality readout and the shot-power bar.
import { PITCH, PLAYER_R, clockText, fmtPct } from './core.js';
import { drawFlag } from './teams.js';

function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.fillStyle = `rgba(10,14,20,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
}

export function drawScorebug(ctx, match) {
  const home = match.teams[0], away = match.teams[1];
  const x = 16, y = 10, w = 340, h = 38;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#f5c518';
  ctx.fillRect(x, y, 4, h);
  // Row 1: flags + codes + score + clock.
  drawFlag(ctx, home.code, x + 12, y + 6, 26, 16);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(home.short, x + 44, y + 14);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(match.score[0]), x + 108, y + 14);
  ctx.fillStyle = '#7d8aa0';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('–', x + 132, y + 14);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(String(match.score[1]), x + 156, y + 14);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(away.short, x + 208, y + 14);
  drawFlag(ctx, away.code, x + 216, y + 6, 26, 16);
  // Clock.
  ctx.fillStyle = '#f5c518';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(clockText(match.clock), x + 254, y + 14);
  // Divider, then row 2: tactics on the left, half on the right.
  ctx.fillStyle = 'rgba(244,236,223,0.25)';
  ctx.fillRect(x + 8, y + 24, w - 16, 1);
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillStyle = '#e8ecf2';
  ctx.textAlign = 'left';
  ctx.fillText(`${match.difficulty}  ·  ${match.tacticsName}  ·  ${match.mentality}  ·  Press ${match.pressingName}  ·  No. ${match.takerNum}`, x + 8, y + 32);
  ctx.fillStyle = '#9fb0c3';
  ctx.textAlign = 'right';
  ctx.fillText(match.half === 1 ? '1ST HALF' : '2ND HALF', x + w - 8, y + 32);
}

export function drawPossession(ctx, match) {
  const x = 380, y = 14, w = 170, h = 12;
  const total = match.possession[0] + match.possession[1];
  const homePct = total > 0 ? match.possession[0] / total : 0.5;
  panel(ctx, x - 8, y - 6, 194, 32, 0.7);
  ctx.fillStyle = '#3a4556';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = match.teams[0].kit;
  ctx.fillRect(x, y, w * homePct, h);
  ctx.fillStyle = match.teams[1].kit;
  ctx.fillRect(x + w * homePct, y, w * (1 - homePct), h);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(fmtPct(match.possession[0], total) + '%', x - 8, y + 26);
  ctx.textAlign = 'right';
  ctx.fillText(fmtPct(match.possession[1], total) + '%', x + w + 8, y + 26);
  ctx.fillStyle = '#9fb0c3';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POSSESSION', x + w / 2, y + 26);
}

export function drawMomentum(ctx, match) {
  const x = 580, y = 14, w = 150, h = 12;
  panel(ctx, x - 8, y - 6, w + 16, 32, 0.7);
  const m = Math.max(-1, Math.min(1, match.momentum / 100));
  ctx.fillStyle = '#3a4556';
  ctx.fillRect(x, y, w, h);
  const mid = x + w / 2;
  if (m >= 0) { ctx.fillStyle = match.teams[0].kit; ctx.fillRect(mid, y, (w / 2) * m, h); }
  else { ctx.fillStyle = match.teams[1].kit; ctx.fillRect(mid + (w / 2) * m, y, (w / 2) * -m, h); }
  ctx.fillStyle = '#f4ecdf';
  ctx.fillRect(mid - 1, y - 2, 2, h + 4);
  ctx.fillStyle = '#9fb0c3';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MOMENTUM', x + w / 2, y + 26);
}

export function drawShots(ctx, match) {
  const x = 760, y = 10;
  panel(ctx, x, y, 210, 40, 0.86);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`SHOTS  ${match.stats[0].shots} – ${match.stats[1].shots}`, x + 12, y + 14);
  ctx.fillStyle = '#9fb0c3';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(`ON TARGET  ${match.stats[0].onTarget} – ${match.stats[1].onTarget}   ·   CORNERS  ${match.stats[0].corners} – ${match.stats[1].corners}`, x + 12, y + 30);
}

export function drawRadar(ctx, match) {
  const x = 1150, y = 566, w = 118, h = 128;
  panel(ctx, x - 6, y - 6, w + 12, h + 22, 0.78);
  ctx.strokeStyle = 'rgba(244,236,223,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 14, 0, Math.PI * 2); ctx.stroke();
  for (const p of match.players) {
    const rx = x + ((p.x - PITCH.x) / PITCH.w) * w;
    const ry = y + ((p.y - PITCH.y) / PITCH.h) * h;
    ctx.fillStyle = match.teams[p.team].kit;
    ctx.beginPath(); ctx.arc(rx, ry, p === match.controlled ? 3.4 : 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + ((match.ball.x - PITCH.x) / PITCH.w) * w, y + ((match.ball.y - PITCH.y) / PITCH.h) * h, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9fb0c3';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RADAR', x + w / 2, y + h + 12);
}

export function drawTicker(ctx, match) {
  const lines = match.commentary.slice(-2);
  panel(ctx, 150, 700, 980, 18, 0.62);
  ctx.fillStyle = '#f5c518';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('▶', 160, 709);
  ctx.fillStyle = '#e8ecf2';
  ctx.font = '12px system-ui, sans-serif';
  const text = lines.join('   •   ');
  ctx.fillText(text.slice(0, 150), 178, 709);
}

export function drawShotQuality(ctx, match) {
  if (!match.shotQuality || match.shotQuality.at < 0) return;
  const age = (performance.now() - match.shotQuality.at) / 1000;
  if (age > 3.2) return;
  const q = match.shotQuality;
  const alpha = age > 2.4 ? 1 - (age - 2.4) / 0.8 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = 985, y = 76; // v4: 11 px clear of the ad-board row (ends y 63) — the v3 box at y 66 touched it
  panel(ctx, x, y, 146, 50, 0.88);
  ctx.fillStyle = q.value >= 70 ? '#7ee787' : q.value >= 45 ? '#f5c518' : '#ef9a9a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SHOT ' + q.value, x + 73, y + 16);
  ctx.fillStyle = '#f4ecdf';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(q.label, x + 73, y + 37);
  ctx.restore();
}

export function drawPowerBar(ctx, match) {
  if (match.shotCharge <= 0) return;
  const p = match.controlled;
  if (!p) return;
  const w = 64, h = 8;
  const x = p.x - w / 2, y = p.y - PLAYER_R - 24;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#7ee787'); grad.addColorStop(0.6, '#f5c518'); grad.addColorStop(1, '#ef4444');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * match.shotCharge, h);
}
