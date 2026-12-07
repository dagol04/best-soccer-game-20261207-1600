// Screenshot staging: ?shot=kickoff|play|goal|fulltime (with &seed=N) paints one fixed
// scene instead of running the live loop, then sets window.__shotReady. The scenes are
// real states of the same world the player plays — a kick-off, a mid-match dribble,
// a goal celebration and the full-time board — so the screenshots show the real game.
import { STEP } from './config.js';

export function stageShot(shot, world, input) {
  const s = world.state;
  if (shot === 'kickoff') {
    world.resetPositions(0);
    s.phase = 'kickoff';
    s.phaseTime = 0.4;
    s.elapsed = 0;
  } else if (shot === 'play') {
    world.resetPositions(0);
    s.phase = 'play';
    s.phaseTime = 0;
    s.elapsed = 41; // 31st match minute, mid first half
    // A lively midfield moment: the home forward dribbles at goal, defenders closing.
    const ball = s.ball;
    const carrier = s.players[3];
    carrier.x = 640;
    carrier.y = 300;
    carrier.facing = 0;
    ball.owner = carrier;
    ball.lastTouch = carrier;
    const chaser = s.players[8];
    chaser.x = 690;
    chaser.y = 330;
    const mate = s.players[4];
    mate.x = 560;
    mate.y = 470;
    const gk = s.players[5];
    gk.x = 920;
    gk.y = 330;
    s.controlled = carrier;
    s.score = [1, 0];
    s.shots = [4, 2];
  } else if (shot === 'goal') {
    world.resetPositions(0);
    s.phase = 'goal';
    s.phaseTime = 0.35;
    s.elapsed = 78;
    s.score = [2, 1];
    s.shots = [7, 5];
    s.goalTeam = 0;
    const scorer = s.players[3];
    scorer.x = 880;
    scorer.y = 300;
    scorer.facing = 0;
    const ball = s.ball;
    ball.owner = null;
    ball.x = 985;
    ball.y = 300;
    ball.vx = 120;
    ball.vy = 0;
    const gk = s.players[5];
    gk.x = 930;
    gk.y = 380;
    s.controlled = scorer;
  } else if (shot === 'fulltime') {
    world.resetPositions(0);
    s.phase = 'over';
    s.phaseTime = 2;
    s.elapsed = 120;
    s.score = [3, 1];
    s.shots = [11, 6];
    s.possession = [68, 52];
    s.winner = 0;
  } else {
    return false;
  }
  // Paint twice (fonts and layout settle) then flag readiness for the screenshot tool.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.__shotReady = true;
    });
  });
  void input;
  void STEP;
  return true;
}
