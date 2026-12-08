// National teams: kits, ratings and vector flags drawn in code (no images, no emoji).
// Ratings drive the AI: ATT shapes shooting, MID shapes passing, DEF shapes tackling.
export const TEAMS = [
  { code: 'BRA', name: 'Brazil',     short: 'BRA', kit: '#FFDF00', trim: '#009739', num: '#0a5c2e', att: 94, mid: 88, def: 86, surnames: ['Silva', 'Costa', 'Ramos', 'Lima', 'Alves', 'Pinto'] },
  { code: 'ARG', name: 'Argentina',  short: 'ARG', kit: '#EAF2F8', trim: '#75AADB', num: '#1c4d7a', att: 93, mid: 90, def: 87, surnames: ['Fernandez', 'Gomez', 'Lopez', 'Diaz', 'Rojas', 'Sosa'] },
  { code: 'FRA', name: 'France',     short: 'FRA', kit: '#1B4F9C', trim: '#FFFFFF', num: '#ffffff', att: 92, mid: 91, def: 89, surnames: ['Moreau', 'Dubois', 'Laurent', 'Girard', 'Fabre', 'Roux'] },
  { code: 'ENG', name: 'England',    short: 'ENG', kit: '#F4F4F4', trim: '#CE1124', num: '#a30d1d', att: 90, mid: 89, def: 88, surnames: ['Walker', 'Turner', 'Bennett', 'Clarke', 'Harper', 'Foster'] },
  { code: 'ESP', name: 'Spain',      short: 'ESP', kit: '#AA151B', trim: '#F1BF00', num: '#ffffff', att: 91, mid: 93, def: 88, surnames: ['Garcia', 'Torres', 'Vargas', 'Mendez', 'Ortega', 'Santos'] },
  { code: 'GER', name: 'Germany',    short: 'GER', kit: '#F4F4F4', trim: '#1f1a16', num: '#1f1a16', att: 89, mid: 90, def: 89, surnames: ['Muller', 'Schmidt', 'Weber', 'Fischer', 'Wagner', 'Becker'] },
  { code: 'POR', name: 'Portugal',   short: 'POR', kit: '#D80000', trim: '#046A38', num: '#ffffff', att: 92, mid: 88, def: 85, surnames: ['Sousa', 'Ferreira', 'Cardoso', 'Pereira', 'Teixeira', 'Barbosa'] },
  { code: 'NED', name: 'Netherlands', short: 'NED', kit: '#FF6F00', trim: '#FFFFFF', num: '#7a2d00', att: 90, mid: 89, def: 87, surnames: ['De Jong', 'Van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer'] },
  { code: 'ITA', name: 'Italy',      short: 'ITA', kit: '#0064AA', trim: '#FFFFFF', num: '#ffffff', att: 88, mid: 89, def: 90, surnames: ['Rossi', 'Bianchi', 'Greco', 'Marino', 'Conti', 'Ferraro'] },
  { code: 'JPN', name: 'Japan',      short: 'JPN', kit: '#0A2472', trim: '#FFFFFF', num: '#ffffff', att: 86, mid: 87, def: 86, surnames: ['Tanaka', 'Suzuki', 'Yamada', 'Sato', 'Kato', 'Ito'] },
  { code: 'USA', name: 'USA',        short: 'USA', kit: '#EAF2F8', trim: '#B22234', num: '#1c2f5e', att: 85, mid: 86, def: 85, surnames: ['Johnson', 'Smith', 'Brown', 'Davis', 'Miller', 'Wilson'] },
  { code: 'IDN', name: 'Indonesia',  short: 'IDN', kit: '#E11B22', trim: '#FFFFFF', num: '#ffffff', att: 82, mid: 83, def: 82, surnames: ['Pratama', 'Saputra', 'Wijaya', 'Santoso', 'Gunawan', 'Setiawan'] },
];

export function teamByCode(code) {
  return TEAMS.find((t) => t.code === code) || TEAMS[0];
}

// Draw a recognisable national flag with plain canvas shapes. No emoji, no images.
export function drawFlag(ctx, code, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const third = w / 3, half = h / 2;
  switch (code) {
    case 'BRA': {
      ctx.fillStyle = '#009739'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#FFDF00';
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3); ctx.lineTo(x + w - 3, y + half); ctx.lineTo(x + w / 2, y + h - 3); ctx.lineTo(x + 3, y + half); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#002776'; ctx.beginPath(); ctx.arc(x + w / 2, y + half, h * 0.28, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'ARG': {
      ctx.fillStyle = '#75AADB'; ctx.fillRect(x, y, w, h / 3); ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h / 3, w, h / 3);
      ctx.fillStyle = '#F6B40E'; ctx.beginPath(); ctx.arc(x + w / 2, y + half, h * 0.16, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'FRA': {
      ctx.fillStyle = '#0055A4'; ctx.fillRect(x, y, third, h);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + third, y, third, h);
      ctx.fillStyle = '#EF4135'; ctx.fillRect(x + 2 * third, y, third, h);
      break;
    }
    case 'ENG': {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#CE1124'; ctx.fillRect(x + w / 2 - h * 0.11, y, h * 0.22, h); ctx.fillRect(x, y + half - h * 0.11, w, h * 0.22);
      break;
    }
    case 'ESP': {
      ctx.fillStyle = '#AA151B'; ctx.fillRect(x, y, w, h / 4); ctx.fillRect(x, y + (3 * h) / 4, w, h / 4);
      ctx.fillStyle = '#F1BF00'; ctx.fillRect(x, y + h / 4, w, h / 2);
      break;
    }
    case 'GER': {
      ctx.fillStyle = '#1f1a16'; ctx.fillRect(x, y, w, h / 3);
      ctx.fillStyle = '#DD0000'; ctx.fillRect(x, y + h / 3, w, h / 3);
      ctx.fillStyle = '#FFCE00'; ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
      break;
    }
    case 'POR': {
      ctx.fillStyle = '#046A38'; ctx.fillRect(x, y, w * 0.4, h);
      ctx.fillStyle = '#FF0000'; ctx.fillRect(x + w * 0.4, y, w * 0.6, h);
      ctx.fillStyle = '#FFE900'; ctx.beginPath(); ctx.arc(x + w * 0.4, y + half, h * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#046A38'; ctx.beginPath(); ctx.arc(x + w * 0.4, y + half, h * 0.14, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'NED': {
      ctx.fillStyle = '#AE1C28'; ctx.fillRect(x, y, w, h / 3);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h / 3, w, h / 3);
      ctx.fillStyle = '#21468B'; ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
      break;
    }
    case 'ITA': {
      ctx.fillStyle = '#009246'; ctx.fillRect(x, y, third, h);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + third, y, third, h);
      ctx.fillStyle = '#CE2B37'; ctx.fillRect(x + 2 * third, y, third, h);
      break;
    }
    case 'JPN': {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#BC002D'; ctx.beginPath(); ctx.arc(x + w / 2, y + half, h * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'USA': {
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#B22234' : '#FFFFFF';
        ctx.fillRect(x, y + (i * h) / 7, w, h / 7 + 1);
      }
      ctx.fillStyle = '#3C3B6E'; ctx.fillRect(x, y, w * 0.42, (h * 4) / 7);
      ctx.fillStyle = '#FFFFFF';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.arc(x + 5 + c * (w * 0.42 - 8) / 3, y + 5 + r * ((h * 4) / 7 - 8) / 2, 1.4, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'IDN': {
      ctx.fillStyle = '#E11B22'; ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h / 2, w, h / 2);
      break;
    }
    default: {
      ctx.fillStyle = '#888888'; ctx.fillRect(x, y, w, h);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

// Build an 11-man squad from a team: roles, shirt numbers and names.
export function makeSquad(team, side) {
  const roles = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW'];
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11];
  return roles.map((role, i) => ({
    id: side * 100 + i,
    team: side,
    role,
    num: numbers[i],
    name: team.surnames[i % team.surnames.length],
    x: 0, y: 0, vx: 0, vy: 0,
    face: side === 0 ? 0 : Math.PI,
    stamina: 100,
    homeX: 0, homeY: 0,
    goals: 0, assists: 0, saves: 0, passes: 0, passesDone: 0, shots: 0,
    pressTimer: 0, tackleTimer: 0, decideTimer: 0, thinkX: 0, thinkY: 0,
  }));
}
