// Tactics: formations, mentality and pressing. These are not decoration —
// formationSpots() sets every player's home position, mentality shifts the
// whole team's line up or down the pitch, and pressing sets how many players
// chase the ball carrier. Changing them visibly changes how the team plays.
export const FORMATIONS = {
  '4-4-2': {
    label: '4-4-2', blurb: 'Balanced. Two banks of four, two strikers.',
    spots: [
      { role: 'GK', x: 0.03, y: 0.50 },
      { role: 'DF', x: 0.16, y: 0.14 }, { role: 'DF', x: 0.14, y: 0.38 },
      { role: 'DF', x: 0.14, y: 0.62 }, { role: 'DF', x: 0.16, y: 0.86 },
      { role: 'MF', x: 0.38, y: 0.12 }, { role: 'MF', x: 0.34, y: 0.38 },
      { role: 'MF', x: 0.34, y: 0.62 }, { role: 'MF', x: 0.38, y: 0.88 },
      { role: 'FW', x: 0.58, y: 0.34 }, { role: 'FW', x: 0.58, y: 0.66 },
    ],
  },
  '4-3-3': {
    label: '4-3-3', blurb: 'Attacking. Three up front, wingers high.',
    spots: [
      { role: 'GK', x: 0.03, y: 0.50 },
      { role: 'DF', x: 0.16, y: 0.14 }, { role: 'DF', x: 0.14, y: 0.38 },
      { role: 'DF', x: 0.14, y: 0.62 }, { role: 'DF', x: 0.16, y: 0.86 },
      { role: 'MF', x: 0.34, y: 0.28 }, { role: 'MF', x: 0.30, y: 0.50 },
      { role: 'MF', x: 0.34, y: 0.72 },
      { role: 'FW', x: 0.60, y: 0.14 }, { role: 'FW', x: 0.64, y: 0.50 },
      { role: 'FW', x: 0.60, y: 0.86 },
    ],
  },
  '3-5-2': {
    label: '3-5-2', blurb: 'Midfield overload. Wing-backs own the flanks.',
    spots: [
      { role: 'GK', x: 0.03, y: 0.50 },
      { role: 'DF', x: 0.15, y: 0.24 }, { role: 'DF', x: 0.13, y: 0.50 },
      { role: 'DF', x: 0.15, y: 0.76 },
      { role: 'MF', x: 0.36, y: 0.08 }, { role: 'MF', x: 0.32, y: 0.32 },
      { role: 'MF', x: 0.30, y: 0.50 }, { role: 'MF', x: 0.32, y: 0.68 },
      { role: 'MF', x: 0.36, y: 0.92 },
      { role: 'FW', x: 0.58, y: 0.36 }, { role: 'FW', x: 0.58, y: 0.64 },
    ],
  },
  '5-3-2': {
    label: '5-3-2', blurb: 'Defensive wall. Five at the back, hit on the break.',
    spots: [
      { role: 'GK', x: 0.03, y: 0.50 },
      { role: 'DF', x: 0.16, y: 0.07 }, { role: 'DF', x: 0.13, y: 0.27 },
      { role: 'DF', x: 0.12, y: 0.50 }, { role: 'DF', x: 0.13, y: 0.73 },
      { role: 'DF', x: 0.16, y: 0.93 },
      { role: 'MF', x: 0.34, y: 0.28 }, { role: 'MF', x: 0.32, y: 0.50 },
      { role: 'MF', x: 0.34, y: 0.72 },
      { role: 'FW', x: 0.56, y: 0.36 }, { role: 'FW', x: 0.56, y: 0.64 },
    ],
  },
};

export const MENTALITIES = {
  Defensive: { label: 'Defensive', shift: -0.07, compact: 0.82, attackBias: -0.35, blurb: 'Deep block. Absorb, then break.' },
  Balanced: { label: 'Balanced', shift: 0, compact: 1.0, attackBias: 0, blurb: 'Hold shape. Pick the moment.' },
  Attacking: { label: 'Attacking', shift: 0.07, compact: 1.08, attackBias: 0.35, blurb: 'High line. Pin them back.' },
};

export const PRESSING = {
  Low: { label: 'Low', chasers: 1, trigger: 120, blurb: 'One presses. The rest hold.' },
  Medium: { label: 'Medium', chasers: 2, trigger: 190, blurb: 'Two hunt the ball.' },
  High: { label: 'High', chasers: 3, trigger: 260, blurb: 'Three press. Win it high.' },
};

export const DIFFICULTIES = {
  Amateur: { label: 'Amateur', speed: 0.86, error: 0.30, react: 0.55, gk: 0.75 },
  Pro: { label: 'Pro', speed: 1.0, error: 0.14, react: 0.35, gk: 1.0 },
  'World Class': { label: 'World Class', speed: 1.1, error: 0.07, react: 0.22, gk: 1.2 },
};

// Home positions for a squad, in pitch coordinates. `attackRight` is true when
// the team attacks the right-hand goal; mentality shifts the line of engagement.
export function formationSpots(formationName, mentalityName, attackRight, pitch) {
  const form = FORMATIONS[formationName] || FORMATIONS['4-4-2'];
  const ment = MENTALITIES[mentalityName] || MENTALITIES.Balanced;
  return form.spots.map((s) => {
    let fx = s.x + ment.shift;
    if (s.role === 'GK') fx = s.x; // the keeper never leaves his line for mentality
    const x = attackRight ? pitch.x + fx * pitch.w : pitch.x + (1 - fx) * pitch.w;
    const y = pitch.y + s.y * pitch.h;
    return { role: s.role, x, y };
  });
}

export function applyTactics(squad, formationName, mentalityName, attackRight, pitch) {
  const spots = formationSpots(formationName, mentalityName, attackRight, pitch);
  squad.forEach((p, i) => {
    p.homeX = spots[i].x;
    p.homeY = spots[i].y;
    p.x = spots[i].x;
    p.y = spots[i].y;
    p.vx = 0; p.vy = 0;
  });
}
