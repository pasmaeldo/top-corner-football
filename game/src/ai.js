// Opponent and teammate AI: pressing, support runs, shooting decisions, goalkeeping.
// Difficulty scales speed, error and reaction time; tactics set how many press.
import { PITCH, GOAL_HALF, clamp, dist, angleTo } from './core.js';
import { movePlayerToward, clampToPitch, passBall, shootBall, tryTrap } from './physics.js';
import { DIFFICULTIES } from './tactics.js';

const BASE_SPEED = 150;

function teamSpeed(team, diff) {
  const rating = (team.att + team.mid + team.def) / 3;
  return BASE_SPEED * (0.82 + (rating - 80) / 110) * diff.speed;
}

function bestPassTarget(carrier, mates, ball, diff) {
  let best = null, bestScore = -1e9;
  for (const m of mates) {
    if (m === carrier) continue;
    const forward = carrier.team === 0 ? m.x - carrier.x : carrier.x - m.x;
    const d = dist(carrier.x, carrier.y, m.x, m.y);
    if (d < 24) continue;
    const score = forward * 1.4 - d * 0.55 + (m.role === 'FW' ? 40 : 0) + Math.random() * 60 * diff.error * 4;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function nearestOpponentToBall(match, team) {
  let best = null, bd = 1e9;
  for (const p of match.players) {
    if (p.team === team) continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return { player: best, dist: bd };
}

// One AI brain tick for a single outfield player. Called every frame; decisions
// are throttled by decideTimer so players commit to a run instead of jittering.
export function updateAIPlayer(match, p, dt, diff, pressing) {
  const ball = match.ball;
  const myTeam = match.teams[p.team];
  const speed = teamSpeed(myTeam, diff);
  const hasBall = ball.owner === p;
  const myTeamHasBall = ball.owner && ball.owner.team === p.team;
  const oppGoalX = p.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const ownGoalX = p.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const goalCy = PITCH.y + PITCH.h / 2;

  if (p.role === 'GK') { updateGoalkeeper(match, p, dt, diff); return; }

  if (hasBall) {
    p.decideTimer -= dt;
    const dGoal = dist(p.x, p.y, oppGoalX, goalCy);
    const near = nearestOpponentToBall(match, p.team);
    const pressured = near.dist < 70;
    if (p.decideTimer <= 0) {
      p.decideTimer = diff.react;
      const shootChance = dGoal < 300 ? 0.55 : dGoal < 420 ? 0.25 : 0.04;
      if (Math.random() < shootChance * (p.role === 'FW' ? 1.5 : 0.8)) {
        const aim = Math.random() < 0.5 ? -1 : 1;
        const q = shootBall(ball, p, aim, 0.55 + Math.random() * 0.4, diff.error);
        match.onShot(p, q);
        return;
      }
      if (pressured || Math.random() < 0.3) {
        const mates = match.players.filter((q) => q.team === p.team);
        const target = bestPassTarget(p, mates, ball, diff);
        if (target) {
          p.passes++; match.stats[p.team].passes++;
          passBall(ball, p, target, diff.error);
          match.onPass(p, target);
          return;
        }
      }
    }
    // Dribble: toward goal, veering away from the nearest defender.
    let tx = oppGoalX, ty = goalCy + (p.y - goalCy) * 0.4;
    if (near.player) {
      const away = angleTo(near.player.x, near.player.y, p.x, p.y);
      tx = p.x + Math.cos(away) * 60 + (oppGoalX - p.x) * 0.2;
      ty = p.y + Math.sin(away) * 60;
    }
    movePlayerToward(p, tx, ty, speed * (pressured ? 0.92 : 1.05), dt);
    p.stamina = Math.max(0, p.stamina - dt * 3);
    return;
  }

  if (myTeamHasBall) {
    // Support: hold shape, drift toward the ball's flank, forwards push on.
    const ballX = ball.x, ballY = ball.y;
    const attackDir = p.team === 0 ? 1 : -1;
    const push = (ballX - p.homeX) * 0.28 * attackDir + (p.role === 'FW' ? 46 * attackDir : 0);
    const tx = clamp(p.homeX + push, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    const ty = clamp(p.homeY + (ballY - p.homeY) * 0.3, PITCH.y + 16, PITCH.y + PITCH.h - 16);
    movePlayerToward(p, tx, ty, speed * 0.9, dt);
    return;
  }

  // Defending: the pressing line chases; everyone else drops goal-side.
  const chasers = match.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
    .slice(0, pressing.chasers);
  const iAmChaser = chasers.includes(p);
  const ballDist = dist(p.x, p.y, ball.x, ball.y);
  if (iAmChaser && ballDist < pressing.trigger) {
    movePlayerToward(p, ball.x, ball.y, speed * 1.06, dt);
    // Shoulder-to-shoulder: poke the ball loose after sustained contact.
    if (ball.owner && ball.owner.team !== p.team && ballDist < 20) {
      p.pressTimer += dt;
      const tackle = (myTeam.def / 100) * 1.15;
      if (p.pressTimer > 0.35 && Math.random() < tackle * dt * 2.2) {
        ball.owner = null;
        ball.vx = (Math.random() - 0.5) * 260;
        ball.vy = (Math.random() - 0.5) * 260;
        ball.lastTouch = p.team;
        p.pressTimer = 0;
        match.onTackle(p);
      }
    } else {
      p.pressTimer = Math.max(0, p.pressTimer - dt * 2);
    }
    return;
  }
  // Goal-side shape: between the ball and our own goal, near the home spot.
  const gx = ownGoalX;
  const tx = clamp(p.homeX + (ball.x - p.homeX) * 0.22, PITCH.x + 20, PITCH.x + PITCH.w - 20);
  const ty = clamp(p.homeY + (ball.y - p.homeY) * 0.28, PITCH.y + 16, PITCH.y + PITCH.h - 16);
  movePlayerToward(p, tx, ty, speed * 0.85, dt);
}

function updateGoalkeeper(match, p, dt, diff) {
  const ball = match.ball;
  const ownGoalX = p.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const goalCy = PITCH.y + PITCH.h / 2;
  const ballComing = ball.owner == null && Math.hypot(ball.vx, ball.vy) > 320;
  const towardMe = p.team === 0 ? ball.vx < 0 : ball.vx > 0;
  const dGoal = Math.abs(ball.x - ownGoalX);
  if (ballComing && towardMe && dGoal < 420) {
    // Dive at the ball's line: track its y, rush a step out.
    const tx = ownGoalX + (p.team === 0 ? 26 : -26);
    const ty = clamp(ball.y, goalCy - GOAL_HALF - 10, goalCy + GOAL_HALF + 10);
    movePlayerToward(p, tx, ty, 235 * diff.speed, dt);
  } else {
    const ty = clamp(goalCy + (ball.y - goalCy) * 0.32, goalCy - GOAL_HALF - 24, goalCy + GOAL_HALF + 24);
    const tx = ownGoalX + (p.team === 0 ? 14 : -14);
    movePlayerToward(p, tx, ty, 150, dt);
  }
  // A keeper smothers a slow ball at his feet; a fast shot may beat him.
  if (!ball.owner && dist(p.x, p.y, ball.x, ball.y) < 26 && ball.z < 40) {
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const saveChance = clamp(0.85 - ballSpeed / 1600, 0.15, 0.85) * diff.gk;
    if (ballSpeed < 380 || Math.random() < saveChance) {
      if (tryTrap(p, ball)) {
        p.saves++;
        match.stats[p.team].saves = (match.stats[p.team].saves || 0) + 1;
        match.onSave(p);
      }
    }
  }
  clampToPitch(p, 4);
}

export function difficultyFor(name) {
  return DIFFICULTIES[name] || DIFFICULTIES.Pro;
}
