// Sunday League Showdown — the match itself: players, ball physics, the AI that runs
// both teams, goals, kick-offs and the clock. The renderer only paints this state.
import { BALL, FORMATION, MATCH, PITCH, PLAYER, STEP, TEAMS } from './config.js';

const HOME = 0;
const AWAY = 1;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function createWorld(random) {
  const pitchX = PITCH.margin;
  const pitchY = PITCH.margin;
  const pitchW = PITCH.width;
  const pitchH = PITCH.height;
  const goalTop = pitchY + pitchH / 2 - PITCH.goalWidth / 2;
  const goalBottom = pitchY + pitchH / 2 + PITCH.goalWidth / 2;

  /** A player on the pitch. */
  function makePlayer(team, slot) {
    const spot = FORMATION[slot];
    const attackDir = team === HOME ? 1 : -1;
    const homeX = pitchX + (team === HOME ? spot.x : 1 - spot.x) * pitchW;
    const homeY = pitchY + spot.y * pitchH;
    return {
      team,
      slot,
      role: spot.role,
      x: homeX,
      y: homeY,
      vx: 0,
      vy: 0,
      facing: attackDir > 0 ? 0 : Math.PI,
      homeX,
      homeY,
      stamina: PLAYER.staminaMax,
      sprinting: false,
      retrap: 0,
      tackle: 0,
      pressTime: 0,
      think: random.range(0, 0.2),
      skin: TEAMS[team === HOME ? 'home' : 'away'].skin[slot % 4],
      number: slot + 1 + team * 0,
    };
  }

  const players = [];
  for (let slot = 0; slot < 5; slot++) players.push(makePlayer(HOME, slot));
  for (let slot = 0; slot < 5; slot++) players.push(makePlayer(AWAY, slot));

  const state = {
    phase: 'title', // title | kickoff | play | goal | over
    phaseTime: 0,
    elapsed: 0,
    score: [0, 0],
    shots: [0, 0],
    onTarget: [0, 0],
    possession: [0, 0],
    ball: { x: pitchX + pitchW / 2, y: pitchY + pitchH / 2, vx: 0, vy: 0, owner: null, lastTouch: null },
    players,
    controlled: players[3],
    goalScorer: null,
    goalTeam: null,
    winner: null,
    shake: 0,
    events: [],
    kickoffTeam: HOME,
  };

  function goalCentreX(team) {
    return team === HOME ? pitchX + pitchW : pitchX;
  }
  function attackGoalY() {
    return pitchY + pitchH / 2;
  }

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team === HOME ? 0 : Math.PI;
      p.retrap = 0;
      p.tackle = 0;
    }
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    const mate = players.find((p) => p.team === kickoffTeam && p.role === 'FW' && p !== kicker);
    kicker.x = pitchX + pitchW / 2 + (kickoffTeam === HOME ? -26 : 26);
    kicker.y = pitchY + pitchH / 2;
    mate.x = pitchX + pitchW / 2 + (kickoffTeam === HOME ? -26 : 26);
    mate.y = pitchY + pitchH / 2 + 34;
    state.ball.x = pitchX + pitchW / 2;
    state.ball.y = pitchY + pitchH / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = kicker;
    state.ball.lastTouch = kicker;
    state.controlled = kickoffTeam === HOME ? kicker : players[3];
    state.kickoffTeam = kickoffTeam;
  }

  function startMatch() {
    state.score = [0, 0];
    state.shots = [0, 0];
    state.onTarget = [0, 0];
    state.possession = [0, 0];
    state.elapsed = 0;
    state.winner = null;
    state.goalScorer = null;
    resetPositions(HOME);
    state.phase = 'kickoff';
    state.phaseTime = 0;
    state.events.push({ type: 'whistle', blasts: 1 });
  }

  function concedeGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.goalScorer = state.ball.lastTouch;
    state.phase = 'goal';
    state.phaseTime = 0;
    state.shake = 9;
    state.events.push({ type: 'goal', team });
    state.events.push({ type: 'cheer' });
  }

  function fullTime() {
    state.phase = 'over';
    state.phaseTime = 0;
    state.winner = state.score[HOME] === state.score[AWAY] ? null : state.score[HOME] > state.score[AWAY] ? HOME : AWAY;
    state.events.push({ type: 'whistle', blasts: 2 });
    state.events.push({ type: 'fulltime' });
  }

  // ---- actions ---------------------------------------------------------------

  function shoot(player, targetX, targetY, power) {
    const ball = state.ball;
    const ang = angleTo(ball.x, ball.y, targetX, targetY);
    const speed = PLAYER.shotBase + PLAYER.shotCharge * clamp(power, 0, 1);
    ball.vx = Math.cos(ang) * speed;
    ball.vy = Math.sin(ang) * speed;
    ball.owner = null;
    ball.lastTouch = player;
    player.retrap = PLAYER.retrapDelay;
    state.shots[player.team] += 1;
    state.events.push({ type: 'kick', power: clamp(power, 0, 1) });
  }

  function passBall(player) {
    const ball = state.ball;
    // Best team-mate: furthest up the pitch who is open (no opponent within 46 px).
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const attackDir = player.team === HOME ? 1 : -1;
      const forward = (mate.x - player.x) * attackDir;
      const open = players.every((o) => o.team !== player.team || dist(o.x, o.y, mate.x, mate.y) > 52);
      const score = forward * 2.2 + (open ? 130 : 0) - dist(player.x, player.y, mate.x, mate.y) * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return;
    const lead = 0.35;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    const ang = angleTo(ball.x, ball.y, tx, ty);
    const d = dist(ball.x, ball.y, tx, ty);
    const speed = clamp(PLAYER.passSpeed, 300, 300 + d * 0.9);
    ball.vx = Math.cos(ang) * speed;
    ball.vy = Math.sin(ang) * speed;
    ball.owner = null;
    ball.lastTouch = player;
    player.retrap = PLAYER.retrapDelay;
    state.events.push({ type: 'kick', power: 0.25 });
  }

  // ---- AI --------------------------------------------------------------------

  function aiTarget(p, dt) {
    const ball = state.ball;
    // goalCentreX(team) is the goal that team attacks, so my attack goal is my own
    // team's and the goal I defend is the other team's.
    const attackX = goalCentreX(p.team);
    const ownGoalX = goalCentreX(p.team === HOME ? AWAY : HOME);
    const teamHasBall = ball.owner !== null && ball.owner.team === p.team;
    const oppHasBall = ball.owner !== null && ball.owner.team !== p.team;
    const attackDir = p.team === HOME ? 1 : -1;

    // Ball carrier first — before any role logic: a keeper who traps the ball
    // distributes it, and nobody dribbles during the kick-off hold.
    if (ball.owner === p) {
      // Hold at kick-off: the set piece starts when play does.
      if (state.phase === 'kickoff') return { x: p.x, y: p.y, sprint: false };
      // A keeper who traps it distributes at once — keepers do not dribble.
      if (p.role === 'GK') {
        passBall(p);
        return { x: p.x, y: p.y, sprint: false };
      }
      const goalX = attackX;
      const goalY = attackGoalY();
      const dGoal = dist(p.x, p.y, goalX, goalY);
      const pressers = players.filter((o) => o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 58).length;
      if (dGoal < 180 && Math.abs(p.y - goalY) < 140) {
        const aimY = goalY + random.range(-70, 70);
        shoot(p, goalX, aimY, random.range(0.55, 1));
        return { x: p.x, y: p.y, sprint: false };
      }
      if (pressers >= 2 && random.next() < 0.3) {
        passBall(p);
        return { x: p.x, y: p.y, sprint: false };
      }
      // Dribble: head for goal, veering away from the nearest defender. A sprint
      // needs space: pressed, the carrier slows to a dribble and can be caught.
      let tx = goalX;
      let ty = goalY;
      const near = players
        .filter((o) => o.team !== p.team)
        .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
      if (near && dist(near.x, near.y, p.x, p.y) < 90) {
        ty += p.y < near.y ? -70 : 70;
      }
      return { x: tx, y: ty, sprint: dGoal > 320 && pressers === 0 };
    }

    // Goalkeeper: hug the line, track the ball, rush out when it comes close — and
    // dive across the mouth when a shot is already flying at the goal.
    if (p.role === 'GK') {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const headingHere = ball.owner === null && ballSpeed > 300 && (ball.vx > 0) === (ownGoalX > ball.x) && dist(ball.x, ball.y, ownGoalX, attackGoalY()) < 340;
      if (headingHere) {
        // Meet the shot on the line first: where the ball will cross it.
        const t = (ownGoalX - ball.x) / ball.vx;
        const yAtLine = clamp(ball.y + ball.vy * t, goalTop + 12, goalBottom - 12);
        return { x: ownGoalX + (p.team === HOME ? 14 : -14), y: yAtLine, sprint: true };
      }
      const ballNear = dist(ball.x, ball.y, ownGoalX, attackGoalY()) < 250;
      const ballLoose = ball.owner === null && dist(ball.x, ball.y, ownGoalX, attackGoalY()) < 190;
      if (ballNear || ballLoose) {
        return { x: clamp(ball.x * 0.35 + ownGoalX * 0.65, pitchX - 10, pitchX + pitchW + 10), y: clamp(ball.y, goalTop + 10, goalBottom - 10), sprint: true };
      }
      const gx = ownGoalX + (p.team === HOME ? 26 : -26);
      const gy = pitchY + pitchH / 2 + (ball.y - (pitchY + pitchH / 2)) * 0.65;
      return { x: gx, y: gy, sprint: false };
    }

    // Loose ball: the nearest outfield player of each team chases it.
    if (ball.owner === null) {
      const mine = players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      if (mine === p) {
        return { x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12, sprint: true };
      }
    }

    // My team has the ball: spread out, push up, offer a passing lane.
    if (teamHasBall) {
      const shift = 130;
      const tx = clamp(p.homeX + shift * attackDir + (ball.x - (pitchX + pitchW / 2)) * 0.18, pitchX + 40, pitchX + pitchW - 40);
      const ty = clamp(p.homeY + (ball.y - (pitchY + pitchH / 2)) * 0.22, pitchY + 40, pitchY + pitchH - 40);
      return { x: tx, y: ty, sprint: false };
    }

    // Opponents have the ball: nearest presses, the rest drop goal-side.
    if (oppHasBall) {
      const carrier = ball.owner;
      const presser = players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y))[0];
      if (presser === p) {
        // Chase the ball itself, not the carrier's chest: the ball rides 18 px ahead
        // of the carrier, so aiming at the carrier leaves it out of tackle reach.
        return { x: ball.x + ball.vx * 0.08, y: ball.y + ball.vy * 0.08, sprint: true };
      }
      const gx = clamp(p.homeX - 90 * attackDir + (ball.x - (pitchX + pitchW / 2)) * 0.25, pitchX + 40, pitchX + pitchW - 40);
      const gy = clamp(p.homeY + (ball.y - (pitchY + pitchH / 2)) * 0.3, pitchY + 40, pitchY + pitchH - 40);
      return { x: gx, y: gy, sprint: false };
    }

    // Kick-off / idle: hold formation.
    return { x: p.homeX, y: p.homeY, sprint: false };
  }

  function movePlayer(p, tx, ty, sprint, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    let wantX = 0;
    let wantY = 0;
    if (d > 6) {
      wantX = dx / d;
      wantY = dy / d;
    }
    p.sprinting = sprint && d > 24 && p.stamina > 0.2;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + (dt * PLAYER.staminaMax) / PLAYER.staminaRegen);
    // Dribbling is slower than running free: the ball is under the carrier's feet.
    const dribble = state.ball.owner === p ? 0.88 : 1;
    const speed = PLAYER.speed * (p.sprinting ? PLAYER.sprintMultiplier : 1) * (p.team === AWAY ? 0.94 : 1) * dribble;
    const targetVx = wantX * speed;
    const targetVy = wantY * speed;
    p.vx += clamp(targetVx - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vy += clamp(targetVy - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (Math.hypot(p.vx, p.vy) > 12) p.facing = Math.atan2(p.vy, p.vx);
    // Keep players on the grass (they may step into the goal mouth, not behind it).
    p.x = clamp(p.x, pitchX - PITCH.goalDepth + 6, pitchX + pitchW + PITCH.goalDepth - 6);
    p.y = clamp(p.y, pitchY + 8, pitchY + pitchH - 8);
    if (p.role !== 'GK') {
      // Outfield players cannot camp inside the goal recess.
      if (p.x < pitchX && (p.y < goalTop || p.y > goalBottom)) p.x = pitchX;
      if (p.x > pitchX + pitchW && (p.y < goalTop || p.y > goalBottom)) p.x = pitchX + pitchW;
    }
  }

  function stepPlayer(p, dt, control) {
    p.retrap = Math.max(0, p.retrap - dt);
    p.tackle = Math.max(0, p.tackle - dt);
    p.think -= dt;

    const isControlled = p === state.controlled && state.phase === 'play';
    if (isControlled) {
      // The human drives this player — but only while they are actually giving input.
      // No keys, no mouse: the team-mate's own brain takes over, so the game never
      // has a frozen player standing on the ball while the other team attacks.
      const humanDriving = control.move.x !== 0 || control.move.y !== 0 || control.sprint || control.shootHeld || control.pass;
      if (!humanDriving) {
        if (p.think <= 0) {
          p.think = 0.12 + random.next() * 0.1;
          p.ai = aiTarget(p, dt);
        }
        const auto = p.ai || { x: p.homeX, y: p.homeY, sprint: false };
        movePlayer(p, auto.x, auto.y, auto.sprint, dt);
        return;
      }
      const mv = control.move;
      const sprint = control.sprint && p.stamina > 0.2;
      const tx = p.x + mv.x * 60;
      const ty = p.y + mv.y * 60;
      movePlayer(p, tx, ty, sprint, dt);
      if (state.ball.owner === p) {
        if (control.pass) passBall(p);
        else if (control.shootRelease) {
          if (control.shootAt) shoot(p, control.shootAt.x, control.shootAt.y, control.shootPower);
          else shoot(p, goalCentreX(p.team), attackGoalY() + (p.y > attackGoalY() ? -34 : 34), control.shootPower);
        }
      }
      return;
    }

    // AI players think in small bursts so their movement stays smooth.
    if (p.think <= 0) {
      p.think = 0.12 + random.next() * 0.1;
      p.ai = aiTarget(p, dt);
    }
    const target = p.ai || { x: p.homeX, y: p.homeY, sprint: false };
    movePlayer(p, target.x, target.y, target.sprint, dt);
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const o = ball.owner;
      const bx = o.x + Math.cos(o.facing) * (PLAYER.radius + BALL.radius - 2);
      const by = o.y + Math.sin(o.facing) * (PLAYER.radius + BALL.radius - 2);
      ball.x = bx;
      ball.y = by;
      ball.vx = o.vx;
      ball.vy = o.vy;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.pow(BALL.friction, dt / STEP);
    ball.vy *= Math.pow(BALL.friction, dt / STEP);
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    const inMouth = ball.y > goalTop && ball.y < goalBottom;    // Top and bottom touchlines always bounce.
    if (ball.y - BALL.radius < pitchY) {
      ball.y = pitchY + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.72;
    }
    if (ball.y + BALL.radius > pitchY + pitchH) {
      ball.y = pitchY + pitchH - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.72;
    }
    // Left goal line: a goal when the centre crosses it inside the mouth — but only
    // while the match is live; during the goal celebration the ball just sits in the net.
    if (ball.x - BALL.radius < pitchX) {
      if (inMouth) {
        if (ball.x < pitchX - 6 && state.phase === 'play') {
          concedeGoal(AWAY);
          return;
        }
        // Inside the net: bounce off the back of the goal.
        if (ball.x - BALL.radius < pitchX - PITCH.goalDepth) {
          ball.x = pitchX - PITCH.goalDepth + BALL.radius;
          ball.vx = Math.abs(ball.vx) * 0.6;
        }
      } else {
        ball.x = pitchX + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.72;
      }
    }
    if (ball.x + BALL.radius > pitchX + pitchW) {
      if (inMouth) {
        if (ball.x > pitchX + pitchW + 6 && state.phase === 'play') {
          concedeGoal(HOME);
          return;
        }
        if (ball.x + BALL.radius > pitchX + pitchW + PITCH.goalDepth) {
          ball.x = pitchX + pitchW + PITCH.goalDepth - BALL.radius;
          ball.vx = -Math.abs(ball.vx) * 0.6;
        }
      } else {
        ball.x = pitchX + pitchW - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.72;
      }
    }
    if (Math.hypot(ball.vx, ball.vy) < 4) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // A fast ball cannot be trapped, but bodies still block it: a shot that meets
    // a player — most often the keeper — deflects off them and loses its pace.
    const speedNow = Math.hypot(ball.vx, ball.vy);
    if (speedNow > 120) {
      for (const p of players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        const minD = PLAYER.radius + BALL.radius + (p.role === 'GK' ? 9 : 0);
        if (d < minD && d > 0.01) {
          const nx = (ball.x - p.x) / d;
          const ny = (ball.y - p.y) / d;
          const into = ball.vx * nx + ball.vy * ny;
          if (into < 0) {
            ball.vx = (ball.vx - 2 * into * nx) * 0.55;
            ball.vy = (ball.vy - 2 * into * ny) * 0.55;
            if (p.role === 'GK') state.events.push({ type: 'save' });
          }
          ball.x = p.x + nx * minD;
          ball.y = p.y + ny * minD;
        }
      }
    }
  }

  function stepTrapsAndTackles(dt) {
    const ball = state.ball;
    if (ball.owner) {
      // A defender standing on the carrier wins the ball after a short press.
      for (const o of players) {
        if (o.team === ball.owner.team || o.tackle > 0) continue;
        if (dist(o.x, o.y, ball.x, ball.y) < PLAYER.radius + 8) {
          o.pressTime += dt;
          if (o.pressTime > 0.28) {
            o.pressTime = 0;
            o.tackle = PLAYER.tackleDelay;
            ball.owner.retrap = PLAYER.retrapDelay;
            ball.owner = o;
            ball.lastTouch = o;
            ball.vx = o.vx;
            ball.vy = o.vy;
            state.events.push({ type: 'tackle' });
            if (o.team === HOME) state.controlled = o;
            break;
          }
        } else {
          o.pressTime = Math.max(0, o.pressTime - dt * 2);
        }
      }
      return;
    }
    // Loose ball: the closest player who can trap it, does.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 620) return; // too hot to trap; it deflects off bodies instead
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.retrap > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < BALL.trapRadius && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (best) {
      ball.owner = best;
      ball.lastTouch = best;
      ball.vx = best.vx;
      ball.vy = best.vy;
      if (best.team === HOME) state.controlled = best;
    }
  }

  function stepPlayerCollisions() {
    // Soft separation so players do not stack on one spot.
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          // The ball carrier holds his ground: the challenger takes the whole push,
          // so a presser cannot bulldoze the carrier across the pitch.
          const aHasBall = state.ball.owner === a;
          const bHasBall = state.ball.owner === b;
          if (aHasBall && !bHasBall) {
            b.x += nx * push * 2;
            b.y += ny * push * 2;
          } else if (bHasBall && !aHasBall) {
            a.x -= nx * push * 2;
            a.y -= ny * push * 2;
          } else {
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  function update(dt, control) {
    state.phaseTime += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);

    if (state.phase === 'kickoff') {
      for (const p of players) stepPlayer(p, dt, control);
      stepBall(dt);
      if (state.phaseTime > 0.9) {
        state.phase = 'play';
        state.phaseTime = 0;
      }
      return;
    }
    if (state.phase === 'goal') {
      for (const p of players) {
        // Everyone jogs back toward their half while the banner shows.
        movePlayer(p, p.homeX, p.homeY, false, dt);
      }
      stepBall(dt);
      if (state.phaseTime > MATCH.goalHold) {
        resetPositions(state.goalTeam === HOME ? AWAY : HOME);
        state.phase = 'kickoff';
        state.phaseTime = 0;
      }
      return;
    }
    if (state.phase !== 'play') return;

    state.elapsed += dt;
    if (state.ball.owner) state.possession[state.ball.owner.team] += dt;

    for (const p of players) stepPlayer(p, dt, control);
    stepPlayerCollisions();
    stepBall(dt);
    if (state.phase === 'goal') return; // a goal was scored mid-step
    stepTrapsAndTackles(dt);

    // The controlled player follows the ball: switch when the other team wins it,
    // or to the nearest home player when the ball is loose.
    if (state.ball.owner && state.ball.owner.team === HOME) {
      state.controlled = state.ball.owner;
    } else if (!state.ball.owner || state.ball.owner.team === AWAY) {
      let best = state.controlled;
      let bestD = Infinity;
      for (const p of players) {
        if (p.team !== HOME || p.role === 'GK') continue;
        const d = dist(p.x, p.y, state.ball.x, state.ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      // Only switch when the new pick is clearly closer, so the ring does not flicker.
      if (best !== state.controlled && bestD < dist(state.controlled.x, state.controlled.y, state.ball.x, state.ball.y) - 40) {
        state.controlled = best;
      }
    }

    if (state.elapsed >= MATCH.seconds) fullTime();
  }

  return {
    state,
    startMatch,
    resetPositions,
    update,
    goalCentreX,
    attackGoalY,
    pitch: { x: pitchX, y: pitchY, w: pitchW, h: pitchH, goalTop, goalBottom },
    /** Match minutes shown on the clock (0..90 mapped from real seconds). */
    clockMinutes() {
      return Math.min(90, Math.floor((state.elapsed / MATCH.seconds) * 90));
    },
    clockSeconds() {
      const total = (state.elapsed / MATCH.seconds) * 90 * 60;
      return Math.floor(total % 60);
    },
  };
}
