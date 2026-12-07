// Sunday League Showdown — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and full time (the world reports 'over').
// ?seed=N fixes the match; ?shot=kickoff|play|goal|fulltime stages that scene instead
// of running the loop and sets window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const input = createInput(canvas);
const audio = createAudio();

let screen = 'title'; // title | play | paused
let charge = 0;
let chargeStart = 0;
let time = 0;
let last = performance.now();
let accumulator = 0;

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(text) {
  try {
    window.localStorage.setItem(BEST_KEY, text);
  } catch {
    // Storage can be off: the best line then lasts this visit only.
  }
}

function setStatus(text) {
  status.textContent = text;
}

function drainEvents() {
  for (const event of world.state.events) {
    if (event.type === 'goal') {
      audio.cheer();
      const s = world.state;
      setStatus(`Goal! ${s.score[0]} — ${s.score[1]}`);
    } else if (event.type === 'whistle') {
      audio.whistle(event.blasts);
    } else if (event.type === 'kick') {
      audio.kick(event.power ?? 0.5);
    } else if (event.type === 'tackle') {
      audio.pass();
    } else if (event.type === 'fulltime') {
      const s = world.state;
      const line = s.winner === 0 ? `Last result: Ember Rovers ${s.score[0]}–${s.score[1]} Azure United — you won!` : s.winner === 1 ? `Last result: Ember Rovers ${s.score[0]}–${s.score[1]} Azure United — Azure won.` : `Last result: ${s.score[0]}–${s.score[1]} draw vs Azure United.`;
      saveBest(line);
      setStatus(`Full time: Ember Rovers ${s.score[0]} – ${s.score[1]} Azure United`);
    }
  }
  world.state.events.length = 0;
}

function startMatch() {
  audio.unlock();
  audio.startCrowd();
  audio.click();
  world.startMatch();
  screen = 'play';
  charge = 0;
  setStatus('Kick-off! Ember Rovers vs Azure United.');
}

function buildControl() {
  const s = world.state;
  const control = {
    move: input.moveVector(),
    sprint: input.sprint(),
    shootHeld: input.shootHeldNow(),
    pass: false,
    shootRelease: false,
    shootPower: 0,
    shootAt: null,
  };
  const hasBall = s.ball.owner === s.controlled;
  if (hasBall && screen === 'play') {
    if (input.shootHeldNow()) {
      if (charge === 0) chargeStart = time;
      charge = Math.min(1, (time - chargeStart) / PLAYER.shotChargeTime);
    } else {
      charge = 0;
    }
    if (input.consumeShootRelease()) {
      control.shootRelease = true;
      control.shootPower = Math.max(0.25, charge);
      const mouse = input.mousePos();
      const w = renderer.toWorld(mouse.x, mouse.y);
      // Aim at the mouse only when it points up the pitch; otherwise shoot at goal.
      if (w.x > s.controlled.x + 40) control.shootAt = w;
      charge = 0;
    }
    // Clicking the pitch shoots at the clicked spot (a firm, uncharged shot).
    const click = input.consumeClick();
    if (click && !control.shootRelease) {
      const w = renderer.toWorld(click.x, click.y);
      control.shootRelease = true;
      control.shootPower = 0.7;
      control.shootAt = w;
      charge = 0;
    }
    if (input.consumeAction(ACTION_PASS)) control.pass = true;
  } else {
    charge = 0;
    input.consumeShootRelease();
    input.consumeClick();
  }
  return control;
}

function frame(now) {
  const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  time += elapsed;

  // Global keys, whatever the screen.
  if (input.consumeAction(ACTION_MUTE)) {
    const muted = audio.toggleMute();
    setStatus(muted ? 'Sound off.' : 'Sound on.');
  }
  if (input.consumeAction(ACTION_RESTART) && screen !== 'title') {
    startMatch();
  }

  if (screen === 'title') {
    if (input.consumeAction(ACTION_CONFIRM) || input.consumeClick()) startMatch();
  } else if (screen === 'play') {
    if (input.consumeAction(ACTION_PAUSE)) {
      screen = 'paused';
      setStatus('Paused.');
    }
  } else if (screen === 'paused') {
    if (input.consumeAction(ACTION_PAUSE) || input.consumeAction(ACTION_CONFIRM)) {
      screen = 'play';
      setStatus('Back underway.');
    }
  }

  accumulator += elapsed;
  while (accumulator >= STEP) {
    if (screen === 'play') world.update(STEP, buildControl());
    accumulator -= STEP;
  }
  drainEvents();

  const s = world.state;
  if (screen === 'play') {
    const minute = world.clockMinutes();
    setStatus(
      s.phase === 'goal'
        ? `GOAL! ${s.score[0]} – ${s.score[1]}`
        : s.phase === 'over'
          ? `Full time: Ember Rovers ${s.score[0]} – ${s.score[1]} Azure United`
          : `Ember Rovers ${s.score[0]} – ${s.score[1]} Azure United · ${minute}'`,
    );
  }
  renderer.draw(world, { screen, charge, time, best: readBest() });
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shot) {
  // Staged screenshot mode: paint one scene, no loop, no input.
  world.resetPositions(0);
  const staged = stageShot(shot, world, input);
  if (staged) {
    screen = 'play';
    if (shot === 'fulltime') screen = 'play';
    renderer.draw(world, { screen, charge: 0, time: 0, best: readBest() });
    // Paint again on the next frames so fonts settle before the shot flag lands.
    requestAnimationFrame(() => {
      renderer.draw(world, { screen, charge: 0, time: 0, best: readBest() });
    });
  }
} else {
  world.resetPositions(0);
  renderer.draw(world, { screen, charge: 0, time: 0, best: readBest() });
  requestAnimationFrame(frame);
}
