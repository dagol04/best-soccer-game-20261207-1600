// Sunday League Showdown — tuning constants for the pitch, the players and the match.
// Every number here is ours: a fast, scrappy 5-a-side game that fits in two real minutes.
export const PITCH = {
  width: 960,
  height: 600,
  margin: 46, // grass border between the touchlines and the canvas edge
  goalWidth: 150,
  goalDepth: 26,
  lineWidth: 3,
};

export const MATCH = {
  /** Real seconds a full match lasts. The on-screen clock maps this to 90 match minutes. */
  seconds: 120,
  /** Seconds the GOAL! banner holds the game before the kick-off reset. */
  goalHold: 2.6,
  /** Seconds the full-time whistle screen stays up before offering a rematch. */
  fullTimeHold: 1.2,
};

export const BALL = {
  radius: 7,
  /** Per-step (1/60 s) velocity retained while rolling on grass. */
  friction: 0.988,
  /** Hard cap on ball speed, pixels per second. */
  maxSpeed: 780,
  /** Distance at which a player can trap a slow ball. */
  trapRadius: 20,
  /** Distance at which a player is close enough to dribble the ball. */
  dribbleRadius: 19,
};

export const PLAYER = {
  radius: 13,
  /** Base top speed, pixels per second. */
  speed: 205,
  /** Sprint multiplier while Shift is held (drains stamina). */
  sprintMultiplier: 1.42,
  /** Seconds of sprint before the legs go. */
  staminaMax: 3.2,
  /** Seconds to fully recover stamina. */
  staminaRegen: 2.4,
  /** Acceleration toward a desired velocity, per second. */
  accel: 1500,
  /** How hard a shot is: base speed plus up to this much when fully charged. */
  shotBase: 430,
  shotCharge: 330,
  /** Seconds to reach a fully charged shot. */
  shotChargeTime: 0.65,
  /** Pass speed, pixels per second. */
  passSpeed: 470,
  /** Cool-down after losing the ball before the same player can trap it again. */
  retrapDelay: 0.35,
  /** Cool-down after a tackle attempt, so the ball is not flicked back and forth. */
  tackleDelay: 0.5,
};

export const TEAMS = {
  home: {
    name: 'Ember Rovers',
    short: 'EMB',
    shirt: '#e8442e',
    shirtDark: '#a92a1b',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8d5a3b', '#f7d7b0'],
  },
  away: {
    name: 'Azure United',
    short: 'AZU',
    shirt: '#2b6fe0',
    shirtDark: '#1d4da6',
    shorts: '#101820',
    skin: ['#f2c89b', '#c98d5f', '#8d5a3b', '#f7d7b0'],
  },
};

/** 5-a-side formation spots, as fractions of the pitch (x along the attack, y across). */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.26 },
  { role: 'DF', x: 0.26, y: 0.74 },
  { role: 'FW', x: 0.52, y: 0.32 },
  { role: 'FW', x: 0.52, y: 0.68 },
];

export const BEST_KEY = 'sunday-league-showdown-best';
export const STEP = 1 / 60;
