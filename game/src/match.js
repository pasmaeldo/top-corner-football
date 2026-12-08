// Match engine: clock, goals, restarts, stats, momentum, commentary, control.
// One match = 2 x 90-second halves, then full-time and a stats screen.
import { PITCH, GOAL_HALF, HALF_SECONDS, CANVAS_H, clamp, dist, angleTo, matchMinute, mulberry32 } from './core.js';
import { makeSquad } from './teams.js';
import { applyTactics, PRESSING } from './tactics.js';
import { stepBall, collidePosts, tryTrap, stickBallToOwner, passBall, shootBall, movePlayerToward, clampToPitch, goalMouth } from './physics.js';
import { updateAIPlayer, difficultyFor } from './ai.js';

export class Match {
  constructor(opts) {
    this.teams = [opts.homeTeam, opts.awayTeam];
    this.formation = opts.formation || '4-4-2';
    this.mentality = opts.mentality || 'Balanced';
    this.pressingName = opts.pressing || 'Medium';
    this.pressing = PRESSING[this.pressingName];
    this.takerNum = opts.takerNum || 10;
    this.difficulty = opts.difficulty || 'Pro';
    this.diff = difficultyFor(this.difficulty);
    this.quick = !!opts.quick;
    this.halfSeconds = this.quick ? 6 : HALF_SECONDS;
    this.sfx = opts.sfx;
    this.userTeam = 0; // the user is always the home side, attacking right
    this.players = [...makeSquad(this.teams[0], 0), ...makeSquad(this.teams[1], 1)];
    this.ball = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, intended: null, passFrom: null, shotBy: null, lastPass: null };
    this.score = [0, 0];
    this.clock = 0;
    this.half = 1;
    this.phase = 'play'; // play | goal | halftime | fulltime
    this.phaseTimer = 0;
    this.stats = [{ shots: 0, onTarget: 0, passes: 0, corners: 0, saves: 0 }, { shots: 0, onTarget: 0, passes: 0, corners: 0, saves: 0 }];
    this.possession = [0, 0];
    this.momentum = 0;
    this.commentary = [];
    this.shotQuality = { value: 0, label: '', at: -1 };
    this.shotCharge = 0;
    this.controlled = null;
    this.excitement = 0;
    this.ballTrail = [];
    this.banner = null; // { text, sub, until }
    this.motm = null;
    this.motmCeremony = false;
    // Celebration + replay (v3): a ring buffer of recent play, a goal's
    // celebration state, and the confetti that falls over both.
    this.bench = [this.makeBench(0), this.makeBench(1)];
    this.subs = []; // {team, out:{num,name,stamina}, in:{num,name}} at half-time
    this.confetti = [];
    this.replayFrames = []; // {ball:{x,y,z}, players:[{x,y,face}]}, ~15 Hz, last 4 s
    this.replayTick = 0;
    this.replay = null; // {frames, index, scorer, team, minute}
    this.celebrateT = 0;
    this.goalInfo = null;
    // Broadcast camera (v4): a gentle push-in toward the action when the
    // ball is in either final third. 1.0 at kick-off, eases to 1.02 — the
    // transform applies to players/ball/confetti only, never the pitch.
    this.camZoom = 1;
    this.freeze = 0; // restart freeze: nobody moves while > 0
    this.tacticsName = this.formation;
    this.resetKickoff(0);
    this.pushCommentary(`Kick-off! ${this.teams[0].name} vs ${this.teams[1].name} — ${this.difficulty}.`);
  }

  resetKickoff(team) {
    applyTactics(this.players.filter((p) => p.team === 0), this.formation, this.mentality, true, PITCH);
    applyTactics(this.players.filter((p) => p.team === 1), '4-4-2', 'Balanced', false, PITCH);
    this.ball.x = PITCH.x + PITCH.w / 2;
    this.ball.y = PITCH.y + PITCH.h / 2;
    this.ball.z = 0; this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.owner = this.players.find((p) => p.team === team && p.role === 'FW' && p.num === 9) || this.players.find((p) => p.team === team && p.role === 'FW');
    this.ball.lastTouch = team;
    this.ball.intended = null; this.ball.shotBy = null; this.ball.lastPass = null;
    this.ballTrail = [];
    this.controlled = this.ball.owner;
    this.freeze = 0.6;
  }

  pushCommentary(text) {
    this.commentary.push(text);
    if (this.commentary.length > 6) this.commentary.shift();
  }

  // Three fresh legs per side, waiting on the bench (shirt numbers 12–14).
  makeBench(teamIdx) {
    const team = this.teams[teamIdx];
    return [12, 13, 14].map((num, i) => ({ num, name: team.surnames[(i + 3) % team.surnames.length], stamina: 100 }));
  }

  // Confetti: live goals rain it from above the frame; staged shots freeze it
  // mid-burst across the pitch (seeded, so the frame is deterministic).
  spawnConfetti(team, opts = {}) {
    const gold = !!opts.gold;
    const colors = gold
      ? ['#f5c518', '#fff3b0', '#f4ecdf']
      : [this.teams[team].kit, '#f5c518', '#f4ecdf', this.teams[team].trim];
    const rng = opts.seeded ? mulberry32(11) : Math.random;
    for (let i = 0; i < 90; i++) {
      // v4: three shapes so the celebration reads as confetti, not flat
      // squares — 0 = rect, 1 = circle, 2 = streamer (long, thin). The
      // seeded path uses the same rng stream, so staged frames stay
      // deterministic.
      const shape = Math.floor(rng() * 3);
      const long = shape === 2;
      this.confetti.push({
        x: PITCH.x + rng() * PITCH.w,
        y: opts.seeded ? 70 + rng() * 420 : -20 - rng() * 120,
        vx: (rng() - 0.5) * 40,
        vy: 60 + rng() * 90,
        w: long ? 8 + rng() * 6 : 4 + rng() * 4,
        h: long ? 2 + rng() * 1.5 : 3 + rng() * 3,
        color: colors[Math.floor(rng() * colors.length)],
        rot: rng() * Math.PI,
        spin: (rng() - 0.5) * 6,
        phase: rng() * Math.PI * 2,
        shape,
      });
    }
  }

  updateConfetti(dt) {
    for (const c of this.confetti) {
      c.y += c.vy * dt;
      c.x += c.vx * dt + Math.sin(c.phase + performance.now() / 300) * 12 * dt;
      c.rot += c.spin * dt;
    }
    this.confetti = this.confetti.filter((c) => c.y < CANVAS_H + 20);
  }

  // One replay frame every 4th tick (~15 Hz): the ball plus every player's
  // position and facing. The buffer holds the last ~4 seconds of play.
  recordReplayFrame() {
    this.replayTick++;
    if (this.replayTick % 4 !== 0) return;
    this.replayFrames.push({
      ball: { x: this.ball.x, y: this.ball.y, z: this.ball.z },
      players: this.players.map((p) => ({ x: p.x, y: p.y, face: p.face })),
    });
    if (this.replayFrames.length > 60) this.replayFrames.shift();
  }

  // The goal banner line, from the live clock — never a hardcoded minute.
  goalBannerText(scorer, scoringTeam) {
    const minute = matchMinute(this.clock, this.half);
    return scorer
      ? `${this.teams[scoringTeam].name} ${this.score[0]} – ${this.score[1]} · ${scorer.name} ${minute}′`
      : `${this.teams[scoringTeam].name} ${this.score[0]} – ${this.score[1]}`;
  }

  // Half-time substitutions: each side swaps its most tired outfield player
  // for a fresh sub (stamina 100), and everyone else gets a breather (+12).
  doSubstitutions() {
    this.subs = [];
    for (let t = 0; t < 2; t++) {
      const outfield = this.players.filter((p) => p.team === t && p.role !== 'GK');
      let tired = outfield[0];
      for (const p of outfield) if (p.stamina < tired.stamina) tired = p;
      const sub = this.bench[t].shift();
      if (!sub || !tired) continue;
      const idx = this.players.indexOf(tired);
      const wasControlled = this.controlled === tired;
      const fresh = {
        ...tired,
        num: sub.num,
        name: sub.name,
        stamina: 100,
        goals: 0, assists: 0, saves: 0, passes: 0, passesDone: 0, shots: 0,
        pressTimer: 0, decideTimer: 0,
      };
      this.players[idx] = fresh;
      if (wasControlled) this.controlled = fresh;
      this.bench[t].push({ num: tired.num, name: tired.name, stamina: Math.round(tired.stamina) });
      this.subs.push({ team: t, out: { num: tired.num, name: tired.name, stamina: Math.round(tired.stamina) }, in: { num: sub.num, name: sub.name } });
    }
    for (const p of this.players) p.stamina = clamp(p.stamina + 12, 0, 100);
    for (const s of this.subs) {
      this.pushCommentary(`SUB: ${s.out.name} (No. ${s.out.num}, ${s.out.stamina}%) off — ${s.in.name} (No. ${s.in.num}) on for ${this.teams[s.team].name}.`);
    }
  }

  showBanner(text, sub, seconds = 1.6) {
    this.banner = { text, sub, until: performance.now() + seconds * 1000 };
  }

  onShot(player, quality) {
    this.stats[player.team].shots++;
    player.shots++;
    const label = quality >= 75 ? 'GREAT CHANCE' : quality >= 55 ? 'GOOD LOOK' : quality >= 35 ? 'HALF CHANCE' : 'LONG SHOT';
    this.shotQuality = { value: quality, label, at: performance.now() };
    this.pushCommentary(`${player.name} shoots — ${label.toLowerCase()} (${quality}).`);
    if (this.sfx) this.sfx.kick(0.8);
  }
  onPass(from, to) {
    from.passesDone++;
    this.ball.lastPass = { from, at: this.clock };
    this.pushCommentary(`${from.name} finds ${to.name}.`);
    if (this.sfx) this.sfx.pass();
  }
  onTackle(p) {
    this.pushCommentary(`${p.name} wins it back!`);
  }
  onSave(p) {
    this.stats[p.team].saves++;
    this.momentum += p.team === 0 ? 6 : -6;
    this.excitement = Math.max(this.excitement, 0.5);
    this.pushCommentary(`What a save by ${p.name}!`);
    if (this.sfx) this.sfx.save();
  }

  switchControl() {
    const ball = this.ball;
    if (ball.owner && ball.owner.team === this.userTeam) { this.controlled = ball.owner; return; }
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.team !== this.userTeam || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) this.controlled = best;
  }

  bestPassTarget(from, clickPoint) {
    const mates = this.players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
    if (clickPoint) {
      let best = null, bd = 1e9;
      for (const m of mates) {
        const d = dist(m.x, m.y, clickPoint.x, clickPoint.y);
        if (d < bd) { bd = d; best = m; }
      }
      if (best && bd < 90) return best;
    }
    let best = null, bestScore = -1e9;
    for (const m of mates) {
      const forward = m.x - from.x; // user attacks right
      const d = dist(from.x, from.y, m.x, m.y);
      if (d < 24) continue;
      const align = Math.cos(angleTo(from.x, from.y, m.x, m.y) - from.face);
      const score = forward * 1.3 - d * 0.5 + align * 90 + (m.role === 'FW' ? 30 : 0);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  doGoal(scoringTeam) {
    this.score[scoringTeam]++;
    const scorer = this.ball.shotBy;
    if (scorer) {
      scorer.goals++;
      const lp = this.ball.lastPass;
      if (lp && lp.from.team === scoringTeam && this.clock - lp.at < 10) lp.from.assists++;
    }
    this.stats[scoringTeam].onTarget++;
    this.momentum = clamp(this.momentum + (scoringTeam === 0 ? 26 : -26), -100, 100);
    this.excitement = 1;
    const name = scorer ? `${scorer.name} scores!` : 'GOAL!';
    this.pushCommentary(`GOAL! ${this.teams[scoringTeam].name} — ${name}`);
    this.goalInfo = { scorer, team: scoringTeam, minute: matchMinute(this.clock, this.half) };
    this.showBanner('GOAL!', this.goalBannerText(scorer, scoringTeam), 2.6);
    if (this.sfx) { this.sfx.cheer(); this.sfx.whistle(false); }
    // Celebration, then a slow-mo replay of the last ~2 seconds of the move,
    // then the restart. The replay gets one last frame with the ball in the
    // net so the sequence ends on the finish, not on the run-up.
    const mouthCy = PITCH.y + PITCH.h / 2;
    const frames = this.replayFrames.slice(-30);
    frames.push({
      ball: { x: scoringTeam === 0 ? PITCH.x + PITCH.w + 12 : PITCH.x - 12, y: mouthCy - 10, z: 0 },
      players: this.players.map((p) => ({ x: p.x, y: p.y, face: p.face })),
    });
    this.replay = { frames, index: 0, scorer, team: scoringTeam, minute: this.goalInfo.minute };
    this.spawnConfetti(scoringTeam);
    this.phase = 'celebrate';
    this.phaseTimer = 2.6;
    this.celebrateT = 0;
    this.kickoffTeam = 1 - scoringTeam; // the conceding team kicks off
    this.ball.vx = 0; this.ball.vy = 0;
  }

  restartThrowIn(side, y, throwingTeam) {
    // Ball back in play from the touchline to the nearest teammate.
    this.ball.x = side === 'top' ? this.ball.x : this.ball.x;
    this.ball.y = side === 'top' ? PITCH.y + 8 : PITCH.y + PITCH.h - 8;
    this.ball.x = clamp(this.ball.x, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.team !== throwingTeam || p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    this.ball.owner = best;
    this.freeze = 0.5;
    this.pushCommentary(`Throw-in for ${this.teams[throwingTeam].name}.`);
  }

  restartCorner(attackingTeam) {
    const attackRight = attackingTeam === 0;
    const cy = this.ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 10 : PITCH.y + PITCH.h - 10;
    this.ball.x = attackRight ? PITCH.x + PITCH.w - 8 : PITCH.x + 8;
    this.ball.y = cy;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.stats[attackingTeam].corners++;
    const taker = this.players.find((p) => p.team === attackingTeam && p.num === this.takerNum) ||
      this.players.find((p) => p.team === attackingTeam && p.role === 'FW');
    taker.x = this.ball.x + (attackRight ? -24 : 24);
    taker.y = cy;
    this.ball.owner = taker;
    this.freeze = 0.7;
    this.pushCommentary(`Corner for ${this.teams[attackingTeam].name} — ${taker.name} to take it.`);
    // AI corners are crossed automatically after the freeze.
    if (attackingTeam !== this.userTeam) {
      this.pendingCross = { taker, at: 0.7 };
    }
  }

  restartGoalKick(defendingTeam) {
    const gk = this.players.find((p) => p.team === defendingTeam && p.role === 'GK');
    this.ball.x = gk.x + (defendingTeam === 0 ? 30 : -30);
    this.ball.y = gk.y;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.owner = gk;
    this.freeze = 0.6;
    this.pushCommentary(`Goal kick for ${this.teams[defendingTeam].name}.`);
  }

  handleBoundary(result) {
    const mouth = goalMouth(PITCH);
    const cy = mouth.cy;
    if (result === 'goal-left') { this.doGoal(1); return; }
    if (result === 'goal-right') { this.doGoal(0); return; }
    if (result === 'out-top' || result === 'out-bottom') {
      const throwingTeam = this.ball.lastTouch === 0 ? 1 : 0;
      this.restartThrowIn(result === 'out-top' ? 'top' : 'bottom', 0, throwingTeam);
      return;
    }
    // Out over the goal line (not a goal): corner if the defending team
    // touched it last, otherwise a goal kick for the defending team.
    const lastTouch = this.ball.lastTouch;
    const nearMouth = Math.abs(this.ball.y - cy) < GOAL_HALF + 90;
    if (this.ball.shotBy && nearMouth) this.pushCommentary('Off target — just wide!');
    if (result === 'out-left') {
      // Team 1 defends the left goal.
      if (lastTouch === 1) this.restartCorner(0); else this.restartGoalKick(1);
    } else {
      // Team 0 defends the right goal.
      if (lastTouch === 0) this.restartCorner(1); else this.restartGoalKick(0);
    }
  }

  update(dt, input) {
    if (this.phase === 'fulltime') return;
    if (this.banner && performance.now() > this.banner.until) this.banner = null;
    // Confetti falls in every phase (celebration, replay, play, half-time):
    // it must never hang frozen over the pitch.
    if (this.confetti.length) this.updateConfetti(dt);
    this.excitement = Math.max(0, this.excitement - dt * 0.35);
    this.momentum = clamp(this.momentum, -100, 100);

    if (this.phase === 'celebrate') {
      // The crowd stays up for the whole celebration; the players bounce
      // (rendered from celebrateT).
      this.excitement = 1;
      this.celebrateT += dt;
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.replay && this.replay.frames.length > 8) {
          this.phase = 'replay';
          this.replay.index = 0;
          this.ball.owner = null;
          this.ballTrail = [];
          this.pushCommentary(`Replay — ${this.goalInfo && this.goalInfo.scorer ? this.goalInfo.scorer.name : 'the goal'} again, in slow motion.`);
        } else {
          this.phase = 'play';
          this.resetKickoff(this.kickoffTeam ?? 0);
          this.pushCommentary('Back under way.');
        }
      }
      return;
    }
    if (this.phase === 'replay') {
      // Slow-mo: the 15 Hz recording plays back at ~12 fps (~0.8x on the
      // move, reading as a broadcast replay). Positions are written straight
      // into the live players; the restart restores them afterwards.
      this.excitement = Math.max(this.excitement, 0.7);
      const r = this.replay;
      r.index += dt * 12;
      if (!r || r.index >= r.frames.length - 1) {
        this.phase = 'play';
        this.resetKickoff(this.kickoffTeam ?? 0);
        this.pushCommentary('Back under way.');
      } else {
        const f = r.frames[Math.floor(r.index)];
        this.ball.x = f.ball.x; this.ball.y = f.ball.y; this.ball.z = f.ball.z;
        this.ball.vx = 0; this.ball.vy = 0;
        for (let i = 0; i < this.players.length; i++) {
          const fp = f.players[i];
          this.players[i].x = fp.x; this.players[i].y = fp.y; this.players[i].face = fp.face;
        }
      }
      return;
    }
    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.clock = 0;
        this.phase = 'play';
        this.resetKickoff(1);
        this.pushCommentary('Second half under way!');
        if (this.sfx) this.sfx.whistle(false);
      }
      return;
    }

    // Clock.
    this.clock += dt;
    if (this.clock >= this.halfSeconds) {
      if (this.half === 1) {
        this.phase = 'halftime';
        this.phaseTimer = 3;
        this.doSubstitutions();
        this.showBanner('HALF-TIME', `${this.teams[0].name} ${this.score[0]} – ${this.score[1]} ${this.teams[1].name}`, 3);
        if (this.sfx) this.sfx.whistle(true);
      } else {
        this.phase = 'fulltime';
        this.finishMatch();
        if (this.sfx) this.sfx.whistle(true);
      }
      return;
    }

    if (this.freeze > 0) this.freeze -= dt;
    const frozen = this.freeze > 0;

    // Broadcast camera (v4): ease toward a 1.02 push-in while the ball is
    // in either final third, back to 1.0 at midfield. Only the play phase
    // eases it — celebrate/replay hold whatever it was, and the goal punch
    // (drawn as max(camZoom, punch)) takes over during the celebration.
    const inFinalThird = this.ball.x < PITCH.x + PITCH.w * 0.28 || this.ball.x > PITCH.x + PITCH.w * 0.72;
    const zoomTarget = inFinalThird ? 1.02 : 1;
    this.camZoom += (zoomTarget - this.camZoom) * Math.min(1, dt * 1.5);

    // Record this frame for a possible goal replay (play phase only).
    this.recordReplayFrame();

    // Possession clock.
    if (this.ball.owner) this.possession[this.ball.owner.team] += dt;

    // --- User control ---
    const me = this.controlled;
    if (me && !frozen) {
      const speedBase = 168 * (0.82 + ((this.teams[0].att + this.teams[0].mid + this.teams[0].def) / 3 - 80) / 110);
      const sprinting = input.sprint && me.stamina > 1;
      let speed = speedBase * (sprinting ? 1.35 : 1) * (me.stamina < 25 ? 0.85 : 1);
      let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        me.face = Math.atan2(my / len, mx / len);
        me.vx += ((mx / len) * speed - me.vx) * Math.min(1, dt * 12);
        me.vy += ((my / len) * speed - me.vy) * Math.min(1, dt * 12);
      } else {
        me.vx *= 0.86; me.vy *= 0.86;
      }
      me.x += me.vx * dt;
      me.y += me.vy * dt;
      clampToPitch(me);
      me.stamina = clamp(me.stamina + (sprinting && (mx !== 0 || my !== 0) ? -22 : 9) * dt, 0, 100);

      // Pass: X key, or a click on a teammate.
      if (this.ball.owner === me && (input.passPressed || input.click)) {
        const target = this.bestPassTarget(me, input.click);
        if (target) {
          me.passes++; this.stats[0].passes++;
          const err = (1 - this.teams[0].mid / 130);
          passBall(this.ball, me, target, err);
          this.onPass(me, target);
          this.controlled = target;
          input.click = null;
        }
      }
      // Shoot: hold C to charge, release to shoot (a quick tap still shoots).
      if (this.ball.owner === me) {
        if (input.shootHeld) {
          this.shotCharge = Math.min(1, this.shotCharge + dt / 0.6);
        } else if (input.shootReleased) {
          const aim = input.up ? -1 : input.down ? 1 : (Math.random() < 0.5 ? -1 : 1);
          const err = (1 - this.teams[0].att / 140);
          const q = shootBall(this.ball, me, aim, Math.max(this.shotCharge, 0.25), err);
          this.ball.shotBy = me;
          this.onShot(me, q);
          this.shotCharge = 0;
        }
      }
      // User tackle: shoulder the carrier after sustained contact.
      if (this.ball.owner && this.ball.owner.team !== this.userTeam) {
        const carrier = this.ball.owner;
        if (dist(me.x, me.y, carrier.x, carrier.y) < 20) {
          me.pressTimer += dt;
          if (me.pressTimer > 0.35 && Math.random() < (this.teams[0].def / 100) * dt * 2.4) {
            this.ball.owner = null;
            this.ball.vx = (Math.random() - 0.5) * 240;
            this.ball.vy = (Math.random() - 0.5) * 240;
            this.ball.lastTouch = 0;
            me.pressTimer = 0;
            this.onTackle(me);
          }
        } else {
          me.pressTimer = Math.max(0, me.pressTimer - dt * 2);
        }
      }
    }

    // Pending AI cross from a corner.
    if (this.pendingCross) {
      this.pendingCross.at -= dt;
      if (this.pendingCross.at <= 0) {
        const { taker } = this.pendingCross;
        this.pendingCross = null;
        if (this.ball.owner === taker) {
          const box = this.players.filter((p) => p.team === taker.team && p.role !== 'GK')
            .sort((a, b) => dist(a.x, a.y, PITCH.x + (taker.team === 0 ? PITCH.w : 0), PITCH.y + PITCH.h / 2) - dist(b.x, b.y, PITCH.x + (taker.team === 0 ? PITCH.w : 0), PITCH.y + PITCH.h / 2))[0];
          if (box) {
            taker.passes++; this.stats[taker.team].passes++;
            passBall(this.ball, taker, box, 0.35);
            this.ball.vz = 200;
            this.onPass(taker, box);
          }
        }
      }
    }

    // --- AI for everyone else ---
    for (const p of this.players) {
      if (p === me) continue;
      if (frozen) continue;
      const isUserTeammate = p.team === this.userTeam;
      if (isUserTeammate && p.role === 'GK') { updateAIPlayer(this, p, dt, this.diff, this.pressing); continue; }
      if (isUserTeammate) {
        // Teammates run the same AI brain, but never shoot for the user.
        if (this.ball.owner === p) {
          // A teammate with the ball holds it briefly, then lays it off.
          p.decideTimer -= dt;
          if (p.decideTimer <= 0) {
            p.decideTimer = 0.8;
            const mates = this.players.filter((q) => q.team === p.team);
            const mates2 = mates.filter((q) => q !== p);
            let best = null, bs = -1e9;
            for (const m of mates2) {
              const s = (m.x - p.x) * 1.2 - dist(p.x, p.y, m.x, m.y) * 0.5 + (m.role === 'FW' ? 25 : 0);
              if (s > bs) { bs = s; best = m; }
            }
            if (best) {
              p.passes++; this.stats[0].passes++;
              passBall(this.ball, p, best, 0.2);
              this.onPass(p, best);
            }
          }
          movePlayerToward(p, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, 60, dt);
        } else {
          updateAIPlayer(this, p, dt, this.diff, this.pressing);
        }
      } else {
        updateAIPlayer(this, p, dt, this.diff, this.pressing);
      }
      clampToPitch(p);
      if (p.role !== 'GK') p.stamina = clamp(p.stamina + 7 * dt, 0, 100);
    }

    // --- Ball ---
    if (this.ball.owner) {
      stickBallToOwner(this.ball);
    } else {
      const result = stepBall(this.ball, dt);
      if (collidePosts(this.ball)) {
        if (this.ball.shotBy) {
          this.stats[this.ball.shotBy.team].onTarget++;
          this.pushCommentary('OFF THE POST!');
          this.excitement = Math.max(this.excitement, 0.6);
          if (this.sfx) this.sfx.save();
          this.ball.shotBy = null;
        }
      }
      // Traps: nearest player of either side claims a slow loose ball.
      if (!this.ball.owner) {
        let best = null, bd = 1e9;
        for (const p of this.players) {
          const d = dist(p.x, p.y, this.ball.x, this.ball.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (best && bd < 24) {
          if (tryTrap(best, this.ball)) {
            this.ball.lastTouch = best.team;
            if (this.ball.intended === best && this.ball.passFrom) {
              this.ball.passFrom.passesDone++;
              this.ball.intended = null;
            }
            this.switchControl();
          }
        }
      }
      if (result) { this.handleBoundary(result); return; }
    }

    // Ball trail for the render (longer in v3, so a fast ball stays readable).
    if (Math.hypot(this.ball.vx, this.ball.vy) > 220) {
      this.ballTrail.push({ x: this.ball.x, y: this.ball.y });
      if (this.ballTrail.length > 12) this.ballTrail.shift();
    } else if (this.ballTrail.length > 0) {
      this.ballTrail.shift();
    }

    // Keep control fresh when the ball changes hands.
    if (!this.ball.owner || this.ball.owner.team === this.userTeam) this.switchControl();
  }

  finishMatch() {
    let best = null, bestScore = -1;
    for (const p of this.players) {
      const score = p.goals * 4 + p.assists * 2 + p.passesDone * 0.1 + p.saves * 2 + p.shots * 0.3;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    this.motm = best;
    this.motmCeremony = true;
    this.spawnConfetti(0, { gold: true });
    this.pushCommentary(`Full-time! ${this.teams[0].name} ${this.score[0]} – ${this.score[1]} ${this.teams[1].name}.`);
  }
}
