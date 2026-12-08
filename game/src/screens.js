// Screens: title, team select (flags + ratings), tactics (formation, mentality,
// pressing, set-piece taker, difficulty), the match itself, and full-time stats.
// Shot staging (?shot=select|tactics|match|goal) builds each frame deterministically.
import { CANVAS_W, CANVAS_H, PITCH, clamp, mulberry32, matchMinute } from './core.js';
import { TEAMS, teamByCode, drawFlag, makeSquad } from './teams.js';
import { FORMATIONS, MENTALITIES, PRESSING, DIFFICULTIES, formationSpots } from './tactics.js';
import { Match } from './match.js';
import { drawStands, drawPitch, drawPlayer, drawBall, drawGoalBanner, drawConfetti, drawReplayChip, drawTrophy } from './render.js';
import { drawScorebug, drawPossession, drawMomentum, drawShots, drawRadar, drawTicker, drawShotQuality, drawPowerBar } from './hud.js';
import { Sfx } from './audio.js';
import { stickBallToOwner } from './physics.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sfx = new Sfx();
    this.screen = 'title';
    this.homeCode = 'BRA';
    this.awayCode = 'ARG';
    this.pickStage = 0; // 0 = pick your team, 1 = pick opponent
    this.selectCursor = 0;
    this.formation = '4-3-3';
    this.mentality = 'Attacking';
    this.pressing = 'High';
    this.takerNum = 10;
    this.difficulty = 'Pro';
    this.tacticsRow = 0;
    this.match = null;
    this.paused = false;
    this.titleT = 0;
    this.shot = new URLSearchParams(location.search).get('shot');
    this.quick = new URLSearchParams(location.search).has('quick');
    if (this.shot) this.stageShot(this.shot);
  }

  startMatch() {
    this.match = new Match({
      homeTeam: teamByCode(this.homeCode),
      awayTeam: teamByCode(this.awayCode),
      formation: this.formation,
      mentality: this.mentality,
      pressing: this.pressing,
      takerNum: this.takerNum,
      difficulty: this.difficulty,
      sfx: this.sfx,
      quick: this.quick,
    });
    this.screen = 'match';
    this.paused = false;
  }

  // ---- deterministic staging for screenshots ----
  stageShot(name) {
    if (name === 'select') {
      this.screen = 'select';
      this.homeCode = 'BRA'; this.awayCode = 'ARG'; this.pickStage = 1;
      return;
    }
    if (name === 'tactics') {
      this.screen = 'tactics';
      this.homeCode = 'BRA'; this.awayCode = 'ARG';
      this.formation = '4-3-3'; this.mentality = 'Attacking'; this.pressing = 'High';
      return;
    }
    if (name === 'match' || name === 'goal') {
      this.homeCode = 'BRA'; this.awayCode = 'ARG';
      this.formation = '4-3-3'; this.mentality = 'Attacking'; this.pressing = 'High';
      this.startMatch();
      const m = this.match;
      const rng = mulberry32(7);
      // A lively mid-attack frame: 1-0, 23:14, Brazil pressing the box.
      m.score = [1, 0];
      m.clock = 46.5;
      m.stats[0].shots = 5; m.stats[1].shots = 3;
      m.stats[0].onTarget = 3; m.stats[1].onTarget = 1;
      m.stats[0].corners = 2; m.stats[1].corners = 1;
      m.stats[0].passes = 41; m.stats[1].passes = 33;
      m.possession = [58 * 0.465, 42 * 0.465];
      m.momentum = 34;
      m.pushCommentary('Lima wins it back in midfield.');
      m.pushCommentary('Costa drives at the defence — can he find the pass?');
      m.shotQuality = { value: 78, label: 'GREAT CHANCE', at: performance.now() };
      // v4: the staged attack frame sits in the final third, so the
      // broadcast action zoom is honestly active in the shot.
      m.camZoom = 1.02;
      // Put the ball at the feet of the home striker, edge of the box.
      const striker = m.players.find((p) => p.team === 0 && p.num === 9);
      striker.x = PITCH.x + PITCH.w - 250; striker.y = PITCH.y + PITCH.h / 2 - 44;
      m.ball.owner = striker;
      m.controlled = striker;
      // The frame is frozen in shot mode, so stickBallToOwner never runs in
      // update — place the ball at the striker's feet here, or the render
      // shows it stranded at the centre spot.
      stickBallToOwner(m.ball);
      // Scatter the rest into an attacking shape.
      for (const p of m.players) {
        if (p === striker) continue;
        if (p.team === 0) {
          p.x = clamp(p.homeX + (PITCH.x + PITCH.w - p.homeX) * 0.35 + (rng() - 0.5) * 60, PITCH.x + 20, PITCH.x + PITCH.w - 20);
          p.y = clamp(p.homeY + (rng() - 0.5) * 70, PITCH.y + 16, PITCH.y + PITCH.h - 16);
        } else {
          p.x = clamp(p.homeX + (PITCH.x + PITCH.w - p.homeX) * 0.22 + (rng() - 0.5) * 50, PITCH.x + 20, PITCH.x + PITCH.w - 20);
          p.y = clamp(p.homeY + (rng() - 0.5) * 60, PITCH.y + 16, PITCH.y + PITCH.h - 16);
        }
        p.stamina = 55 + rng() * 45;
      }
      if (name === 'goal') {
        // v3: the goal frame is the celebration, not a static banner — the
        // scorer's team bounces, gold confetti hangs mid-burst, the banner
        // carries the scorer's real name and the live-clock minute.
        m.score = [2, 0];
        m.ball.owner = null;
        m.ball.x = PITCH.x + PITCH.w + 12;
        m.ball.y = PITCH.y + PITCH.h / 2 - 10;
        m.ball.z = 0;
        m.excitement = 1;
        const scorer = m.players.find((p) => p.team === 0 && p.num === 9);
        m.ball.shotBy = scorer;
        m.goalInfo = { scorer, team: 0, minute: matchMinute(m.clock, m.half) };
        m.showBanner('GOAL!', m.goalBannerText(scorer, 0), 60);
        m.phase = 'celebrate';
        m.celebrateT = 0.6;
        m.spawnConfetti(0, { seeded: true });
        m.pushCommentary('GOAL! Lima buries it into the top corner!');
      }
      return;
    }
  }

  // ---- input ----
  onKey(key) {
    if (key === 'm' || key === 'M') { this.sfx.toggleMute(); return; }
    if (this.screen === 'title') {
      if (key === 'Enter' || key === ' ') { this.screen = 'select'; this.sfx.click(); }
      return;
    }
    if (this.screen === 'select') {
      if (key === 'ArrowLeft') this.selectCursor = Math.max(0, this.selectCursor - 1);
      else if (key === 'ArrowRight') this.selectCursor = Math.min(TEAMS.length - 1, this.selectCursor + 1);
      else if (key === 'ArrowUp') this.selectCursor = Math.max(0, this.selectCursor - 4);
      else if (key === 'ArrowDown') this.selectCursor = Math.min(TEAMS.length - 1, this.selectCursor + 4);
      else if (key === 'Enter' || key === ' ') this.pickTeam(TEAMS[this.selectCursor].code);
      else if (key === 'Escape') this.screen = 'title';
      return;
    }
    if (this.screen === 'tactics') {
      if (key === 'ArrowUp') this.tacticsRow = Math.max(0, this.tacticsRow - 1);
      else if (key === 'ArrowDown') this.tacticsRow = Math.min(4, this.tacticsRow + 1);
      else if (key === 'ArrowLeft' || key === 'ArrowRight') this.cycleTactic(this.tacticsRow, key === 'ArrowRight' ? 1 : -1);
      else if (key === 'Enter' || key === ' ') { this.startMatch(); this.sfx.whistle(false); }
      else if (key === 'Escape') this.screen = 'select';
      return;
    }
    if (this.screen === 'match') {
      if (key === 'p' || key === 'P' || key === 'Escape') { this.paused = !this.paused; return; }
      return;
    }
    if (this.screen === 'fulltime') {
      if (key === 'Enter' || key === 'r' || key === 'R') { this.startMatch(); return; }
      if (key === 'Escape') { this.screen = 'select'; this.pickStage = 0; return; }
    }
  }

  pickTeam(code) {
    if (this.pickStage === 0) {
      this.homeCode = code;
      this.pickStage = 1;
      if (this.awayCode === code) this.awayCode = code === 'BRA' ? 'ARG' : 'BRA';
    } else {
      if (code === this.homeCode) return;
      this.awayCode = code;
      this.screen = 'tactics';
    }
    this.sfx.click();
  }

  cycleTactic(row, dir) {
    const keys = Object.keys(FORMATIONS);
    if (row === 0) {
      const i = keys.indexOf(this.formation);
      this.formation = keys[(i + dir + keys.length) % keys.length];
    } else if (row === 1) {
      const ks = Object.keys(MENTALITIES);
      const i = ks.indexOf(this.mentality);
      this.mentality = ks[(i + dir + ks.length) % ks.length];
    } else if (row === 2) {
      const ks = Object.keys(PRESSING);
      const i = ks.indexOf(this.pressing);
      this.pressing = ks[(i + dir + ks.length) % ks.length];
    } else if (row === 3) {
      const nums = [9, 10, 8, 7, 11];
      const i = nums.indexOf(this.takerNum);
      this.takerNum = nums[(i + dir + nums.length) % nums.length];
    } else if (row === 4) {
      const ks = Object.keys(DIFFICULTIES);
      const i = ks.indexOf(this.difficulty);
      this.difficulty = ks[(i + dir + ks.length) % ks.length];
    }
    this.sfx.click();
  }

  onClick(px, py) {
    if (this.screen === 'title') { this.screen = 'select'; this.sfx.click(); return; }
    if (this.screen === 'select') {
      const hit = this.teamCardAt(px, py);
      if (hit) this.pickTeam(hit.code);
      return;
    }
    if (this.screen === 'tactics') {
      // Kick-off button.
      if (px > 940 && px < 1200 && py > 630 && py < 686) { this.startMatch(); this.sfx.whistle(false); return; }
      // Option rows (drawn at y = 150 + r*82, height 64).
      for (let r = 0; r < 5; r++) {
        if (py > 150 + r * 82 && py < 150 + r * 82 + 64) {
          this.tacticsRow = r;
          // Clicking a row cycles it; the exact button is the row itself.
          this.cycleTactic(r, 1);
          return;
        }
      }
      return;
    }
    if (this.screen === 'match' && this.match) {
      // Clicks during a match are pass-to-teammate clicks, handled by main.js
      // through the frame input (input.click). Nothing to do here.
      return;
    }
    if (this.screen === 'fulltime') {
      if (px > 440 && px < 620 && py > 620 && py < 668) { this.startMatch(); return; }
      if (px > 660 && px < 840 && py > 620 && py < 668) { this.screen = 'select'; this.pickStage = 0; return; }
    }
  }

  teamCardAt(px, py) {
    for (let i = 0; i < TEAMS.length; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 80 + col * 290, y = 128 + row * 168;
      if (px >= x && px <= x + 270 && py >= y && py <= y + 150) return TEAMS[i];
    }
    return null;
  }

  update(dt, input) {
    this.titleT += dt;
    if (this.screen === 'match' && this.match && !this.paused) {
      this.match.update(dt, input);
      if (this.match.phase === 'fulltime' && this.screen === 'match') {
        this.screen = 'fulltime';
        this.sfx.cheer();
      }
    } else if (this.screen === 'fulltime' && this.match) {
      // The MOTM ceremony confetti keeps falling on the full-time screen.
      this.match.updateConfetti(dt);
    }
  }

  // ---- drawing ----
  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (this.screen === 'title') this.drawTitle(ctx);
    else if (this.screen === 'select') this.drawSelect(ctx);
    else if (this.screen === 'tactics') this.drawTactics(ctx);
    else if (this.screen === 'match') this.drawMatch(ctx);
    else if (this.screen === 'fulltime') this.drawFulltime(ctx);
  }

  drawTitle(ctx) {
    drawStands(ctx, 0);
    drawPitch(ctx);
    // Dim the pitch so the title owns the frame.
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText('TOP CORNER', 640, 240);
    ctx.fillStyle = '#f4ecdf';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('W O R L D   F O O T B A L L', 640, 308);
    ctx.fillStyle = '#9fb0c3';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('12 national teams  ·  tactics that matter  ·  2 × 90-second halves', 640, 352);
    const pulse = 0.6 + 0.4 * Math.sin(this.titleT * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY', 640, 452);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#7d8aa0';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD move  ·  X pass  ·  C shoot (hold for power)  ·  Shift sprint  ·  Click a teammate to pass', 640, 500);
    // Mini flag strip.
    for (let i = 0; i < TEAMS.length; i++) {
      drawFlag(ctx, TEAMS[i].code, 640 - 12 * 26 + i * 52, 560, 44, 30);
    }
  }

  drawSelect(ctx) {
    // v4: the select screen is a stadium, not a flat panel — night stands
    // at the edges, a gold floodlight glow behind the header, cards with a
    // kit-colour top strip and a bigger flag. Card geometry is unchanged
    // (the playtest clicks card centres), only the interior is richer.
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#0d1320');
    bg.addColorStop(1, '#0b0f14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawStands(ctx, 0.35);
    const glow = ctx.createRadialGradient(300, 60, 10, 300, 60, 340);
    glow.addColorStop(0, 'rgba(245,197,24,0.16)');
    glow.addColorStop(1, 'rgba(245,197,24,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 640, 200);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4ecdf';
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillText(this.pickStage === 0 ? 'CHOOSE YOUR TEAM' : 'CHOOSE YOUR OPPONENT', 80, 54);
    ctx.fillStyle = '#f5c518';
    ctx.fillRect(80, 78, 64, 3);
    ctx.fillStyle = '#9fb0c3';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(this.pickStage === 0 ? 'Twelve nations. One trophy. Pick your side.' : `You are ${teamByCode(this.homeCode).name}. Now pick who you face.`, 80, 96);
    // Your pick + opponent slots, top right.
    drawFlag(ctx, this.homeCode, 1010, 30, 52, 36);
    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('YOU', 1010, 80);
    drawFlag(ctx, this.awayCode, 1090, 30, 52, 36);
    ctx.fillStyle = '#9fb0c3';
    ctx.fillText('OPP', 1090, 80);
    for (let i = 0; i < TEAMS.length; i++) {
      const t = TEAMS[i];
      const col = i % 4, row = Math.floor(i / 4);
      const x = 80 + col * 290, y = 128 + row * 168;
      const isHome = t.code === this.homeCode, isAway = t.code === this.awayCode;
      const cardGrad = ctx.createLinearGradient(x, y, x, y + 150);
      cardGrad.addColorStop(0, '#1a2230');
      cardGrad.addColorStop(1, '#121924');
      ctx.fillStyle = cardGrad;
      ctx.beginPath(); ctx.roundRect(x, y, 270, 150, 8); ctx.fill();
      // Kit-colour strip across the top of the card.
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x, y, 270, 150, 8); ctx.clip();
      ctx.fillStyle = t.kit;
      ctx.fillRect(x, y, 270, 3);
      ctx.restore();
      if (i === this.selectCursor) { ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 3; ctx.stroke(); }
      else if (isHome) { ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2; ctx.stroke(); }
      else if (isAway) { ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
      drawFlag(ctx, t.code, x + 16, y + 14, 104, 68);
      ctx.restore();
      ctx.fillStyle = '#f4ecdf';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(t.name, x + 126, y + 30);
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = '#9fb0c3';
      ctx.fillText(t.code, x + 126, y + 54);
      // ATT / MID / DEF bars.
      const bars = [['ATT', t.att], ['MID', t.mid], ['DEF', t.def]];
      bars.forEach((b, bi) => {
        const by = y + 88 + bi * 20;
        ctx.fillStyle = '#9fb0c3';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillText(b[0], x + 16, by);
        ctx.fillStyle = '#2c3644';
        ctx.fillRect(x + 52, by - 5, 120, 9);
        ctx.fillStyle = b[1] >= 90 ? '#7ee787' : b[1] >= 86 ? '#f5c518' : '#e8ecf2';
        ctx.fillRect(x + 52, by - 5, 120 * (b[1] / 100), 9);
        ctx.fillStyle = '#f4ecdf';
        ctx.fillText(String(b[1]), x + 180, by);
      });
      if (isHome) { ctx.fillStyle = '#f5c518'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('★ YOUR TEAM', x + 126, y + 72); }
      if (isAway) { ctx.fillStyle = '#e8ecf2'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('OPPONENT', x + 126, y + 72); }
    }
    ctx.fillStyle = '#7d8aa0';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click a team, or use arrow keys + Enter. Esc goes back.', 640, 668);
  }

  drawTactics(ctx) {
    // v4: same stadium backdrop as select, and the board is a real mini
    // pitch — mow stripes, floodlight glow, goal boxes, and the opposition
    // (faded) so the shape reads as a match. All hit geometry is unchanged.
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#0d1320');
    bg.addColorStop(1, '#0b0f14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawStands(ctx, 0.35);
    const glow = ctx.createRadialGradient(300, 60, 10, 300, 60, 340);
    glow.addColorStop(0, 'rgba(245,197,24,0.16)');
    glow.addColorStop(1, 'rgba(245,197,24,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 640, 200);
    const home = teamByCode(this.homeCode), away = teamByCode(this.awayCode);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4ecdf';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText('MATCHDAY TACTICS', 80, 52);
    drawFlag(ctx, home.code, 80, 74, 60, 40);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`${home.name}  vs  ${away.name}`, 152, 94);
    drawFlag(ctx, away.code, 152 + ctx.measureText(`${home.name}  vs  ${away.name}`).width + 12, 74, 60, 40);
    // Mini pitch with the formation dots.
    const mx = 80, my = 140, mw = 460, mh = 470;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 8); ctx.clip();
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1c7a38' : '#196e32';
      ctx.fillRect(mx + (i * mw) / 8, my, mw / 8 + 1, mh);
    }
    const mglow = ctx.createRadialGradient(mx + mw / 2, my + mh / 2, 60, mx + mw / 2, my + mh / 2, 340);
    mglow.addColorStop(0, 'rgba(255,255,230,0.10)');
    mglow.addColorStop(1, 'rgba(255,255,230,0)');
    ctx.fillStyle = mglow;
    ctx.fillRect(mx, my, mw, mh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(244,236,223,0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx + 8, my + 8, mw - 16, mh - 16);
    ctx.beginPath(); ctx.moveTo(mx + mw / 2, my + 8); ctx.lineTo(mx + mw / 2, my + mh - 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx + mw / 2, my + mh / 2, 52, 0, Math.PI * 2); ctx.stroke();
    // Goal boxes at both ends.
    ctx.strokeRect(mx + 8, my + mh / 2 - 84, 46, 168);
    ctx.strokeRect(mx + mw - 54, my + mh / 2 - 84, 46, 168);
    // Opposition, faded — 4-4-2, the shape the away AI holds.
    const awaySpots = formationSpots('4-4-2', 'Balanced', false, { x: mx + 8, y: my + 8, w: mw - 16, h: mh - 16 });
    ctx.globalAlpha = 0.55;
    awaySpots.forEach((s) => {
      ctx.fillStyle = away.kit;
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = away.trim; ctx.lineWidth = 1.5; ctx.stroke();
    });
    ctx.globalAlpha = 1;
    const spots = formationSpots(this.formation, this.mentality, true, { x: mx + 8, y: my + 8, w: mw - 16, h: mh - 16 });
    spots.forEach((s, i) => {
      ctx.fillStyle = home.kit;
      ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = home.trim; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = home.num;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String([1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11][i]), s.x, s.y);
    });
    ctx.fillStyle = '#9fb0c3';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Your shape — the faded dots are the opposition holding 4-4-2.', 310, my + mh + 24);
    // Option rows, right side.
    const rows = [
      { label: 'FORMATION', value: this.formation, blurb: FORMATIONS[this.formation].blurb },
      { label: 'MENTALITY', value: this.mentality, blurb: MENTALITIES[this.mentality].blurb },
      { label: 'PRESSING', value: this.pressing, blurb: PRESSING[this.pressing].blurb },
      { label: 'SET-PIECE TAKER', value: `No. ${this.takerNum}`, blurb: 'Takes your corners and free kicks.' },
      { label: 'DIFFICULTY', value: this.difficulty, blurb: 'How sharp the opposition AI plays.' },
    ];
    rows.forEach((r, i) => {
      const y = 150 + i * 82;
      const active = this.tacticsRow === i;
      ctx.fillStyle = active ? '#1d2836' : '#141b26';
      ctx.beginPath(); ctx.roundRect(600, y, 600, 64, 8); ctx.fill();
      if (active) { ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2; ctx.stroke(); }
      if (active) { ctx.fillStyle = '#f5c518'; ctx.fillRect(602, y + 6, 4, 52); }
      ctx.fillStyle = '#9fb0c3';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r.label, 620, y + 16);
      ctx.fillStyle = '#f4ecdf';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('‹  ' + r.value + '  ›', 620, y + 42);
      ctx.fillStyle = '#7d8aa0';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r.blurb, 1180, y + 42);
    });
    // Kick-off button.
    ctx.save();
    ctx.shadowColor = 'rgba(245,197,24,0.55)'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#f5c518';
    ctx.beginPath(); ctx.roundRect(940, 630, 260, 56, 8); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#14181f';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KICK OFF  ▶', 1070, 659);
    ctx.fillStyle = '#7d8aa0';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Enter kicks off. Esc goes back to team select.', 600, 660);
  }

  drawMatch(ctx) {
    const m = this.match;
    drawStands(ctx, m.excitement);
    drawPitch(ctx);
    // Goal zoom punch + broadcast action zoom: a slight push-in during the
    // celebration, and a gentle 1.02 in the final thirds — players and ball
    // only. The pitch (and its ad boards) stays fixed, so the zoom can never
    // push the boards up into the HUD strip (the v2 defect class). The two
    // never compound: the larger one wins, so the total push-in stays small
    // and no player can drift into the HUD.
    const celebrating = m.phase === 'celebrate';
    const punch = celebrating ? 1 + 0.045 * Math.sin(Math.min(1, m.celebrateT / 2.6) * Math.PI) : 1;
    const zoom = Math.max(m.camZoom || 1, punch);
    ctx.save();
    if (zoom !== 1) {
      ctx.translate(640, 380); ctx.scale(zoom, zoom); ctx.translate(-640, -380);
    }
    for (const p of m.players) {
      // The scoring team bounces while celebrating (outfield players only).
      let jump = 0;
      if (celebrating && m.goalInfo && p.team === m.goalInfo.team && p.role !== 'GK') {
        jump = Math.abs(Math.sin(performance.now() / 130 + p.id * 0.9)) * 7;
      }
      drawPlayer(ctx, p, this.teamsOf(p), { controlled: p === m.controlled, hasBall: m.ball.owner === p, jump });
    }
    drawBall(ctx, m.ball, m.ballTrail);
    if (m.confetti.length) drawConfetti(ctx, m.confetti);
    ctx.restore();
    drawScorebug(ctx, m);
    drawPossession(ctx, m);
    drawMomentum(ctx, m);
    drawShots(ctx, m);
    drawRadar(ctx, m);
    drawTicker(ctx, m);
    drawShotQuality(ctx, m);
    drawPowerBar(ctx, m);
    if (m.phase === 'replay') drawReplayChip(ctx);
    if (m.phase === 'halftime' && m.subs.length) this.drawSubPanel(ctx, m);
    if (m.banner) drawGoalBanner(ctx, m.banner.text, m.banner.sub, celebrating ? 1 + 0.04 * Math.sin(m.celebrateT * 6) : 1);
    if (this.paused) {
      ctx.fillStyle = 'rgba(8,12,18,0.72)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = '#f4ecdf';
      ctx.font = 'bold 48px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', 640, 340);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillStyle = '#9fb0c3';
      ctx.fillText('Press P to resume · M to mute', 640, 388);
    }
  }

  teamsOf(p) {
    return this.match.teams[p.team];
  }

  // Half-time substitution panel, under the HALF-TIME banner (y 392+, clear
  // of the banner at 250–370 and the ticker at 700).
  drawSubPanel(ctx, m) {
    const lines = m.subs.map((s) => `SUB ${m.teams[s.team].short}: ${s.out.name} No.${s.out.num} (${s.out.stamina}%) OFF  →  ${s.in.name} No.${s.in.num} ON`);
    const h = 24 + lines.length * 22;
    ctx.fillStyle = 'rgba(10,14,20,0.88)';
    ctx.beginPath(); ctx.roundRect(340, 392, 600, h, 8); ctx.fill();
    ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('HALF-TIME SUBSTITUTIONS', 640, 408);
    ctx.fillStyle = '#f4ecdf';
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((l, i) => ctx.fillText(l, 640, 432 + i * 22));
  }

  drawFulltime(ctx) {
    const m = this.match;
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawStands(ctx, 0.3);
    ctx.fillStyle = 'rgba(8,12,18,0.78)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('FULL-TIME', 640, 64);
    // Score line with flags.
    drawFlag(ctx, m.teams[0].code, 380, 104, 78, 54);
    drawFlag(ctx, m.teams[1].code, 822, 104, 78, 54);
    ctx.fillStyle = '#f4ecdf';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(m.teams[0].name, 470, 122);
    ctx.textAlign = 'right';
    ctx.fillText(m.teams[1].name, 810, 122);
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText(`${m.score[0]} – ${m.score[1]}`, 640, 128);
    const result = m.score[0] > m.score[1] ? `${m.teams[0].name} win it!` : m.score[0] < m.score[1] ? `${m.teams[1].name} take the points.` : 'Honours even — a draw.';
    ctx.fillStyle = '#9fb0c3';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(result, 640, 172);
    // Stats table.
    const rows = [
      ['Shots', m.stats[0].shots, m.stats[1].shots],
      ['On target', m.stats[0].onTarget, m.stats[1].onTarget],
      ['Possession', Math.round((m.possession[0] / Math.max(1, m.possession[0] + m.possession[1])) * 100) + '%', Math.round((m.possession[1] / Math.max(1, m.possession[0] + m.possession[1])) * 100) + '%'],
      ['Passes', m.stats[0].passes, m.stats[1].passes],
      ['Corners', m.stats[0].corners, m.stats[1].corners],
      ['Saves', m.stats[0].saves, m.stats[1].saves],
    ];
    ctx.font = 'bold 18px system-ui, sans-serif';
    rows.forEach((r, i) => {
      const y = 220 + i * 42;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.0)';
      ctx.fillRect(380, y - 18, 520, 36);
      ctx.fillStyle = '#f4ecdf';
      ctx.textAlign = 'left'; ctx.fillText(String(r[1]), 400, y);
      ctx.textAlign = 'right'; ctx.fillText(String(r[2]), 880, y);
      ctx.fillStyle = '#9fb0c3';
      ctx.textAlign = 'center'; ctx.fillText(r[0], 640, y);
    });
    // Man of the match — a gold ceremony card: kit disc with the number,
    // the name and line, and a trophy. Gold confetti falls over the screen.
    if (m.motm) {
      const p = m.motm;
      const team = m.teams[p.team];
      ctx.fillStyle = 'rgba(245,197,24,0.10)';
      ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(400, 478, 480, 116, 10); ctx.fill(); ctx.stroke();
      // Kit disc with the shirt number.
      ctx.fillStyle = team.kit;
      ctx.beginPath(); ctx.arc(462, 536, 32, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = team.trim; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = team.num;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), 462, 537);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f5c518';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('★ MAN OF THE MATCH', 512, 504);
      ctx.fillStyle = '#f4ecdf';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(`${p.name} — ${team.name}`, 512, 534);
      ctx.fillStyle = '#9fb0c3';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`${p.goals} goals · ${p.assists} assists · ${p.shots} shots · ${p.saves} saves`, 512, 562);
      drawTrophy(ctx, 838, 536, 1.2);
    }
    // Buttons.
    ctx.fillStyle = '#f5c518';
    ctx.beginPath(); ctx.roundRect(440, 620, 180, 48, 8); ctx.fill();
    ctx.fillStyle = '#14181f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('REMATCH', 530, 645);
    ctx.fillStyle = '#1d2836';
    ctx.beginPath(); ctx.roundRect(660, 620, 180, 48, 8); ctx.fill();
    ctx.fillStyle = '#f4ecdf';
    ctx.fillText('CHANGE TEAMS', 750, 645);
    // Gold ceremony confetti falls over the full-time screen.
    if (m.confetti.length) drawConfetti(ctx, m.confetti);
  }
}
