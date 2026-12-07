// Sunday League Showdown — everything on screen. Canvas 2D, flat colours, no assets:
// the pitch is painted stripes, the crowd is seeded dots in the stands, the players are
// shirt-coloured discs with numbers. The world lives in pitch coordinates; this module
// owns the scale from the canvas to the pitch and back.
import { BALL, MATCH, PITCH, PLAYER, TEAMS } from './config.js';

const VIEW_W = PITCH.width + PITCH.margin * 2;
const VIEW_H = PITCH.height + PITCH.margin * 2 + 76; // 76 px scoreboard band on top
const BAND = 76;

const GK_SHIRT = ['#f7c948', '#22b573'];

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let dpr = 1;

  // The crowd never moves: one seeded scatter of dots per stand, drawn every frame.
  const crowd = [];
  for (let i = 0; i < 900; i++) {
    const side = Math.floor(random.next() * 4);
    let x;
    let y;
    if (side === 0) {
      x = random.next() * VIEW_W;
      y = random.next() * (PITCH.margin - 14);
    } else if (side === 1) {
      x = random.next() * VIEW_W;
      y = PITCH.margin + PITCH.height + 14 + random.next() * (PITCH.margin - 14);
    } else if (side === 2) {
      x = random.next() * (PITCH.margin - 14);
      y = PITCH.margin + random.next() * PITCH.height;
    } else {
      x = PITCH.margin + PITCH.width + 14 + random.next() * (PITCH.margin - 14);
      y = PITCH.margin + random.next() * PITCH.height;
    }
    crowd.push({ x, y, c: random.pick(['#f4f1e6', '#e8b4b8', '#a8c6e8', '#f2d492', '#c9c2b4', '#8fb8a8']) });
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    scale = Math.min(w / VIEW_W, h / VIEW_H);
    offsetX = (w - VIEW_W * scale) / 2;
    offsetY = (h - VIEW_H * scale) / 2;
  }

  function toWorld(px, py) {
    const rect = canvas.getBoundingClientRect();
    const x = (px - rect.left - offsetX) / scale;
    const y = (py - rect.top - offsetY) / scale - BAND;
    return { x, y };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPitch() {
    const px = PITCH.margin;
    const py = PITCH.margin;
    // Surround: dark stands.
    ctx.fillStyle = '#1d2b22';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H - BAND);
    // Crowd dots.
    for (const dot of crowd) {
      ctx.fillStyle = dot.c;
      ctx.fillRect(dot.x, dot.y, 2.4, 2.4);
    }
    // Grass, mowed in alternating stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#358a45';
      ctx.fillRect(px + (i * PITCH.width) / stripes, py, PITCH.width / stripes + 1, PITCH.height);
    }
    // Touchlines, halfway line, centre circle and spots.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = PITCH.lineWidth;
    ctx.strokeRect(px, py, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(px + PITCH.width / 2, py);
    ctx.lineTo(px + PITCH.width / 2, py + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + PITCH.width / 2, py + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(px + PITCH.width / 2, py + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? px : px + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 128), py + PITCH.height / 2 - 128, 128, 256);
      ctx.strokeRect(Math.min(x0, x0 + dir * 52), py + PITCH.height / 2 - 72, 52, 144);
      ctx.beginPath();
      ctx.arc(x0 + dir * 92, py + PITCH.height / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      ctx.beginPath();
      ctx.arc(x0, py, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x0, py + PITCH.height, 14, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Goals: white posts and a net drawn as a grid behind the line.
    drawGoal(px, py + PITCH.height / 2, -1);
    drawGoal(px + PITCH.width, py + PITCH.height / 2, 1);
  }

  function drawGoal(lineX, cy, dir) {
    const half = PITCH.goalWidth / 2;
    const depth = PITCH.goalDepth;
    const gx = dir < 0 ? lineX - depth : lineX;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, cy - half, depth, PITCH.goalWidth);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const x = gx + (i * depth) / 4;
      ctx.beginPath();
      ctx.moveTo(x, cy - half);
      ctx.lineTo(x, cy + half);
      ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const y = cy - half + (i * PITCH.goalWidth) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + depth, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lineX, cy - half);
    ctx.lineTo(lineX, cy + half);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, cy - half, 5, 0, Math.PI * 2);
    ctx.arc(lineX, cy + half, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p, isControlled, time) {
    const team = p.team === 0 ? TEAMS.home : TEAMS.away;
    const shirt = p.role === 'GK' ? GK_SHIRT[p.team] : team.shirt;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.72, PLAYER.radius * 0.95, PLAYER.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring, gently pulsing.
    if (isControlled) {
      const pulse = 1 + Math.sin(time * 5) * 0.08;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (PLAYER.radius + 6) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      // Little arrow above the controlled player.
      ctx.fillStyle = '#ffd23f';
      const ay = p.y - PLAYER.radius - 14 + Math.sin(time * 5) * 2;
      ctx.beginPath();
      ctx.moveTo(p.x, ay + 8);
      ctx.lineTo(p.x - 6, ay);
      ctx.lineTo(p.x + 6, ay);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.facing) * (PLAYER.radius - 4), p.y + Math.sin(p.facing) * (PLAYER.radius - 4));
    ctx.lineTo(p.x + Math.cos(p.facing) * (PLAYER.radius + 2), p.y + Math.sin(p.facing) * (PLAYER.radius + 2));
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.role === 'GK' ? '#20242a' : '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
  }

  function drawBall(ball, time) {
    const speed = Math.hypot(ball.vx, ball.vy);
    // Trail when it flies.
    if (speed > 200) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - ball.vx * 0.045, ball.y - ball.vy * 0.045);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL.radius * 0.8, BALL.radius * 0.9, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f8f2';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22252a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#22252a';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    void time;
  }

  function drawScoreboard(world, clockText) {
    const s = world.state;
    ctx.fillStyle = '#10151c';
    ctx.fillRect(0, 0, VIEW_W, BAND);
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(0, BAND - 6, VIEW_W, 6);
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(TEAMS.home.name.toUpperCase(), VIEW_W / 2 - 96, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillText(TEAMS.away.name.toUpperCase(), VIEW_W / 2 + 96, 30);
    // Score box.
    ctx.fillStyle = '#ffffff';
    rr(VIEW_W / 2 - 78, 12, 156, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#10151c';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${s.score[0]}  –  ${s.score[1]}`, VIEW_W / 2, 33);
    // Clock.
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(clockText, VIEW_W / 2, 64);
    // Shots tally, small, at the edges.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Shots ${s.shots[0]}`, 18, 30);
    ctx.textAlign = 'right';
    ctx.fillText(`Shots ${s.shots[1]}`, VIEW_W - 18, 30);
    ctx.textAlign = 'left';
    ctx.fillText('SUNDAY LEAGUE SHOWDOWN', 18, 58);
    ctx.textAlign = 'right';
    ctx.fillText('5-a-side · 2-minute match', VIEW_W - 18, 58);
  }

  function drawHelpBar() {
    ctx.fillStyle = 'rgba(16,21,28,0.92)';
    ctx.fillRect(0, VIEW_H - 34, VIEW_W, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / arrows move · Shift sprint · hold Space to charge a shot · X pass · click to shoot at the mouse · P pause · M mute · R restart', VIEW_W / 2, VIEW_H - 17);
  }

  function drawChargeMeter(p, power) {
    const w = 54;
    const h = 7;
    const x = p.x - w / 2;
    const y = p.y - PLAYER.radius - 30;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(x - 2, y - 2, w + 4, h + 4, 4);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd23f');
    grad.addColorStop(1, '#ff5a3c');
    ctx.fillStyle = grad;
    rr(x, y, Math.max(4, w * power), h, 3);
    ctx.fill();
  }

  function dimScreen(alpha) {
    ctx.fillStyle = `rgba(8,12,16,${alpha})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function bigText(text, y, size, color, outline = true) {
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineWidth = Math.max(4, size / 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(text, VIEW_W / 2, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, VIEW_W / 2, y);
  }

  function drawTitle(world, best) {
    dimScreen(0.62);
    bigText('SUNDAY LEAGUE', BAND + 150, 64, '#ffd23f');
    bigText('SHOWDOWN', BAND + 222, 64, '#ffffff');
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Ember Rovers vs Azure United — five-a-side, two minutes, one winner.', VIEW_W / 2, BAND + 282);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press Enter or click to kick off', VIEW_W / 2, BAND + 340);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Move WASD / arrows · Sprint Shift · Shoot hold Space (aim with the mouse or at goal)', VIEW_W / 2, BAND + 396);
    ctx.fillText('Pass X · Pause P · Restart R · Mute M', VIEW_W / 2, BAND + 424);
    if (best) {
      ctx.fillStyle = '#9fd6a8';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(best, VIEW_W / 2, BAND + 468);
    }
    void world;
  }

  function drawPaused() {
    dimScreen(0.55);
    bigText('PAUSED', VIEW_H / 2 - 20, 56, '#ffffff');
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Press P to resume · R to restart the match', VIEW_W / 2, VIEW_H / 2 + 36);
  }

  function drawGoalBanner(world) {
    const team = world.state.goalTeam === 0 ? TEAMS.home : TEAMS.away;
    const pop = 1 + Math.max(0, 0.35 - world.state.phaseTime) * 1.2;
    dimScreen(0.25);
    ctx.save();
    ctx.translate(VIEW_W / 2, BAND + 260);
    ctx.scale(pop, pop);
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${team.name} score — ${world.state.score[0]} : ${world.state.score[1]}`, VIEW_W / 2, BAND + 340);
  }

  function drawFullTime(world, stats) {
    const s = world.state;
    dimScreen(0.68);
    bigText('FULL TIME', BAND + 130, 60, '#ffffff');
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(`${TEAMS.home.name} ${s.score[0]} – ${s.score[1]} ${TEAMS.away.name}`, VIEW_W / 2, BAND + 205);
    const verdict = s.winner === null ? 'A draw — honours even at the Sunday league.' : s.winner === 0 ? 'Ember Rovers win! The Sunday league is yours.' : 'Azure United take it. Demand a rematch.';
    ctx.fillStyle = s.winner === 0 ? '#9fd6a8' : s.winner === 1 ? '#f2a0a0' : '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(verdict, VIEW_W / 2, BAND + 258);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Shots  ${s.shots[0]} – ${s.shots[1]}    ·    Possession  ${stats.possession[0]}% – ${stats.possession[1]}%`, VIEW_W / 2, BAND + 306);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R for a rematch', VIEW_W / 2, BAND + 360);
  }

  function draw(world, ui) {
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c1116';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
    const shakeX = world.state.shake > 0 ? (Math.random() - 0.5) * world.state.shake : 0;
    const shakeY = world.state.shake > 0 ? (Math.random() - 0.5) * world.state.shake : 0;
    ctx.translate(shakeX, shakeY);

    const clockText = `${String(world.clockMinutes()).padStart(2, '0')}:${String(world.clockSeconds()).padStart(2, '0')}`;
    drawScoreboard(world, clockText);
    ctx.save();
    ctx.translate(0, BAND);
    drawPitch();
    const s = world.state;
    for (const p of s.players) drawPlayer(p, p === s.controlled && ui.screen === 'play', ui.time);
    drawBall(s.ball, ui.time);
    if (ui.charge > 0 && s.ball.owner === s.controlled) drawChargeMeter(s.controlled, ui.charge);
    ctx.restore();

    if (ui.screen === 'play' || ui.screen === 'paused') drawHelpBar();
    if (ui.screen === 'title') drawTitle(world, ui.best);
    if (ui.screen === 'paused') drawPaused();
    if (world.state.phase === 'goal') drawGoalBanner(world);
    if (world.state.phase === 'over') {
      const total = s.possession[0] + s.possession[1];
      const poss = total > 0 ? [Math.round((s.possession[0] / total) * 100), Math.round((s.possession[1] / total) * 100)] : [50, 50];
      drawFullTime(world, { possession: poss });
    }
  }

  return { resize, draw, toWorld, view: { w: VIEW_W, h: VIEW_H } };
}
