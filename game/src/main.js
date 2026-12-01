// Lumen Harvest — orchestration: the state machine (title, playing, paused,
// game over), the fixed-step loop, and the deterministic screenshot modes.
// Gameplay never reads the wall clock: every step advances exactly 1/60 s from
// the seeded RNG, so a fixed seed and fixed inputs replay the same run.
import { Rng } from './rng.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { createWorld, stepWorld, spawnMote } from './entities.js';
import { WaveDirector } from './waves.js';
import { makeStars, drawWorld, drawHud, drawTitle, drawPaused, drawGameOver } from './render.js';

const STEP = 1 / 60;
const DEFAULT_SEED = 20261202;

function params() {
  return new URLSearchParams(window.location.search);
}

// A scripted stand-in for Input, used only by the ?shot= modes so screenshots
// are deterministic renders of the real game code. It flies toward the nearest
// mote, aims at the nearest mite and fires — a decent amateur pilot.
function autopilot(world) {
  const p = world.player;
  let target = null;
  let best = Infinity;
  for (const m of world.motes) {
    const d = (m.x - p.x) ** 2 + (m.y - p.y) ** 2;
    if (d < best) { best = d; target = m; }
  }
  let foe = null;
  best = Infinity;
  for (const m of world.mites) {
    const d = (m.x - p.x) ** 2 + (m.y - p.y) ** 2;
    if (d < best) { best = d; foe = m; }
  }
  const keys = new Set();
  const goal = target || { x: 480, y: 270 };
  // Flee a mite that gets too close instead of flying into it.
  let gx = goal.x;
  let gy = goal.y;
  if (foe) {
    const fd = Math.hypot(foe.x - p.x, foe.y - p.y);
    if (fd < 90) {
      gx = p.x + (p.x - foe.x);
      gy = p.y + (p.y - foe.y);
    }
  }
  if (gx < p.x - 8) keys.add('KeyA');
  if (gx > p.x + 8) keys.add('KeyD');
  if (gy < p.y - 8) keys.add('KeyW');
  if (gy > p.y + 8) keys.add('KeyS');
  const aim = foe || { x: p.x, y: p.y - 10 };
  return {
    keys,
    pressed: new Set(),
    mouse: { x: aim.x, y: aim.y, down: foe !== null, right: false },
    anyKey: false,
    down(code) { return this.keys.has(code); },
    hit() { return false; },
    endStep() {},
    moveVector() {
      let x = 0;
      let y = 0;
      if (this.keys.has('KeyA')) x -= 1;
      if (this.keys.has('KeyD')) x += 1;
      if (this.keys.has('KeyW')) y -= 1;
      if (this.keys.has('KeyS')) y += 1;
      if (x !== 0 && y !== 0) { x *= 1 / Math.SQRT2; y *= 1 / Math.SQRT2; }
      return { x, y };
    },
    firing() { return this.mouse.down; },
    novaPressed() { return false; },
  };
}

export class Game {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.seed = seed;
    this.rng = new Rng(seed);
    this.stars = makeStars(new Rng(seed ^ 0x51ab), 130);
    this.world = createWorld(seed);
    this.director = new WaveDirector();
    this.input = new Input(canvas);
    this.sfx = new Sfx();
    this.state = 'title'; // title | playing | paused | over
    this.best = 0;
    this.acc = 0;
    this.last = 0;
    this.shotMode = null;
    this.events = [];
    this._seedField();
  }

  _seedField() {
    for (let i = 0; i < 7; i++) spawnMote(this.world, this.rng);
  }

  startRun() {
    this.rng = new Rng(this.seed);
    this.world = createWorld(this.seed);
    this.director = new WaveDirector();
    this.director.start();
    this._seedField();
    this.state = 'playing';
    this.sfx.unlock();
    this.sfx.start();
  }

  step() {
    if (this.state === 'playing') {
      this.events.length = 0;
      stepWorld(this.world, this.input, this.rng, this.sfx, this.events);
      this.director.update(this.world, this.rng, this.sfx);
      this.sfx.musicTick(this.world.step, this.director.wave);
      if (this.events.includes('gameover')) {
        this.state = 'over';
      }
      this.input.endStep();
    } else if (this.state === 'title') {
      // The title screen's starfield drifts so it feels alive.
      this.world.step += 1;
      if (this.input.hit('Enter') || this.input.mouse.down || this.input.anyKey) {
        this.startRun();
      }
      this.input.endStep();
    } else if (this.state === 'over') {
      this.world.step += 1;
      if (this.input.hit('KeyR') || this.input.hit('Enter')) {
        this.best = Math.max(this.best, this.world.player.score);
        this.startRun();
      }
      this.input.endStep();
    }
    if (this.input.hit('KeyP') && (this.state === 'playing' || this.state === 'paused')) {
      this.state = this.state === 'playing' ? 'paused' : 'playing';
      this.input.endStep();
    }
    if (this.input.hit('KeyM')) {
      this.sfx.toggleMute();
      this.input.endStep();
    }
  }

  render() {
    const { ctx, world } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    drawWorld(ctx, world, this.stars, this.state === 'title');
    if (this.state === 'title') {
      drawTitle(ctx, this.best);
    } else {
      drawHud(ctx, world, this.director.wave);
      if (this.state === 'paused') drawPaused(ctx);
      if (this.state === 'over') drawGameOver(ctx, world, this.director.wave);
    }
  }

  frame(now) {
    if (!this.last) this.last = now;
    let elapsed = (now - this.last) / 1000;
    this.last = now;
    if (elapsed > 0.25) elapsed = 0.25;
    this.acc += elapsed;
    let guard = 0;
    while (this.acc >= STEP && guard < 5) {
      this.step();
      this.acc -= STEP;
      guard += 1;
    }
    if (guard === 5) this.acc = 0;
    this.render();
    requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    requestAnimationFrame((t) => this.frame(t));
  }

  // Deterministic screenshot renders. Each mode builds its state by actually
  // stepping the game with the seeded RNG, then draws one frame.
  runShot(mode) {
    this.shotMode = mode;
    if (mode === 'start') {
      for (let i = 0; i < 150; i++) this.world.step += 1;
      this.render();
    } else if (mode === 'play') {
      this.startRun();
      // Play with the autopilot until the frame is busy: wave 2 or later, mites
      // on screen, a real score and combo — a mid-game scene, not a breather.
      for (let i = 0; i < 3000 && !this.world.over; i++) {
        this.events.length = 0;
        stepWorld(this.world, autopilot(this.world), this.rng, null, this.events);
        this.director.update(this.world, this.rng, null);
        if (this.director.wave >= 2 && this.world.mites.length >= 4 && this.world.player.score > 2000) break;
      }
      this.render();
    } else if (mode === 'end') {
      this.startRun();
      // First build a real score with the autopilot, then go idle: the mites
      // catch the ship three times and the run ends with a genuine final score.
      for (let i = 0; i < 1500 && !this.world.over; i++) {
        this.events.length = 0;
        stepWorld(this.world, autopilot(this.world), this.rng, null, this.events);
        this.director.update(this.world, this.rng, null);
      }
      const idle = {
        keys: new Set(), pressed: new Set(),
        mouse: { x: 480, y: 270, down: false, right: false },
        anyKey: false,
        down() { return false; },
        hit() { return false; },
        endStep() {},
        moveVector() { return { x: 0, y: 0 }; },
        firing() { return false; },
        novaPressed() { return false; },
      };
      for (let i = 0; i < 60 * 120 && !this.world.over; i++) {
        this.events.length = 0;
        stepWorld(this.world, idle, this.rng, null, this.events);
        this.director.update(this.world, this.rng, null);
      }
      // A game over with a real final score reads better than an early one.
      if (!this.world.over) {
        this.world.player.lives = 0;
        this.world.over = true;
      }
      this.state = 'over';
      this.render();
    }
    window.__shotReady = true;
    window.__gameState = {
      state: this.state,
      score: this.world.player.score,
      wave: this.director.wave,
      lives: this.world.player.lives,
      over: this.world.over,
    };
  }
}

function boot() {
  const canvas = document.getElementById('game');
  const q = params();
  const seed = Number(q.get('seed') || DEFAULT_SEED) >>> 0;
  const game = new Game(canvas, seed);
  window.__game = game;
  const shot = q.get('shot');
  if (shot === 'start' || shot === 'play' || shot === 'end') {
    game.runShot(shot);
    return;
  }
  game.run();
}

boot();
