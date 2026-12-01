// Entities and the world step for Lumen Harvest: the player skiff, the four
// kinds of void mite, the lumen motes and shards you harvest, bolts, particles
// and floating score text. All motion is per fixed step (1/60 s) from the seeded
// RNG, so the same seed and inputs replay the same run.

export const WORLD_W = 960;
export const WORLD_H = 540;

export const MITE_DEFS = {
  chaser: { r: 16, hp: 1, speed: 78, score: 50, color: '#ff4d7e' },
  splitter: { r: 20, hp: 2, speed: 52, score: 75, color: '#c26bff' },
  dasher: { r: 14, hp: 1, speed: 62, score: 100, color: '#ff9f2e' },
  weaver: { r: 15, hp: 1, speed: 88, score: 75, color: '#4dd2ff' },
  mini: { r: 9, hp: 1, speed: 118, score: 25, color: '#e08cff' },
};

const COMBO_WINDOW = 150; // steps (2.5 s) to keep the chain alive
const NOVA_MAX = 100;

export function createPlayer() {
  return {
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    vx: 0,
    vy: 0,
    r: 14,
    angle: -Math.PI / 2,
    lives: 3,
    invuln: 0,
    fireCd: 0,
    nova: 0,
    chain: 0,
    comboTimer: 0,
    bestChain: 0,
    score: 0,
    kills: 0,
    harvested: 0,
    thrust: 0,
  };
}

export function createWorld(seed) {
  return {
    seed,
    step: 0,
    player: createPlayer(),
    mites: [],
    bolts: [],
    motes: [],
    shards: [],
    particles: [],
    floaters: [],
    shake: 0,
    flash: 0,
    novaBlast: 0,
    banner: null,
    bannerTimer: 0,
    over: false,
    best: 0,
  };
}

export function comboMultiplier(chain) {
  return 1 + Math.min(7, Math.floor(chain / 6));
}

export function spawnMote(world, rng) {
  world.motes.push({
    x: rng.range(40, WORLD_W - 40),
    y: rng.range(70, WORLD_H - 40),
    vx: rng.range(-12, 12),
    vy: rng.range(-10, 10),
    r: 8,
    phase: rng.range(0, Math.PI * 2),
    ttl: rng.int(900, 1500),
  });
}

export function spawnMite(world, rng, kind, edge) {
  const def = MITE_DEFS[kind];
  const side = edge !== undefined ? edge : rng.int(0, 3);
  let x;
  let y;
  if (side === 0) { x = rng.range(0, WORLD_W); y = -24; }
  else if (side === 1) { x = WORLD_W + 24; y = rng.range(0, WORLD_H); }
  else if (side === 2) { x = rng.range(0, WORLD_W); y = WORLD_H + 24; }
  else { x = -24; y = rng.range(0, WORLD_H); }
  world.mites.push({
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    r: def.r,
    hp: def.hp,
    speed: def.speed * rng.range(0.9, 1.15),
    state: 'hunt',
    t: 0,
    seed: rng.range(0, Math.PI * 2),
    score: def.score,
  });
}

export function spawnShard(world, rng, x, y) {
  const a = rng.angle();
  world.shards.push({
    x,
    y,
    vx: Math.cos(a) * rng.range(40, 110),
    vy: Math.sin(a) * rng.range(40, 110),
    r: 6,
    ttl: 480,
    phase: rng.range(0, Math.PI * 2),
  });
}

export function spawnBolt(world, x, y, angle) {
  world.bolts.push({
    x: x + Math.cos(angle) * 20,
    y: y + Math.sin(angle) * 20,
    vx: Math.cos(angle) * 520,
    vy: Math.sin(angle) * 520,
    r: 4,
    ttl: 55,
  });
}

export function burst(world, rng, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = rng.angle();
    const s = rng.range(speed * 0.3, speed);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      r: rng.range(1.5, 3.5),
      color,
      ttl: rng.int(18, 42),
      max: 42,
    });
  }
}

export function floater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, ttl: 60 });
}

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function addScore(world, base, x, y, label) {
  const mult = comboMultiplier(world.player.chain);
  const gained = base * mult;
  world.player.score += gained;
  floater(world, x, y, `+${gained}${mult > 1 ? ' x' + mult : ''}`, label || '#ffe9a8');
  return gained;
}

function bumpChain(world, sfx) {
  const p = world.player;
  p.chain += 1;
  p.comboTimer = COMBO_WINDOW;
  if (p.chain > p.bestChain) p.bestChain = p.chain;
  if (sfx) sfx.pickup(p.chain);
}

// One fixed step of the world. `input` is the Input instance (or a scripted
// stand-in with the same methods); `events` collects 'waveclear' / 'gameover'
// for the director and the main loop. Returns nothing; mutates world.
export function stepWorld(world, input, rng, sfx, events) {
  const p = world.player;
  const dt = 1 / 60;
  world.step += 1;
  if (world.shake > 0) world.shake -= 1;
  if (world.flash > 0) world.flash -= 1;
  if (world.novaBlast > 0) world.novaBlast -= 1;
  if (world.bannerTimer > 0) {
    world.bannerTimer -= 1;
    if (world.bannerTimer === 0) world.banner = null;
  }
  if (world.over) {
    updateParticles(world, dt);
    updateFloaters(world, dt);
    return;
  }

  // --- player ---
  const mv = input.moveVector();
  const accel = 1500;
  p.vx += mv.x * accel * dt;
  p.vy += mv.y * accel * dt;
  const damp = Math.pow(0.12, dt);
  p.vx *= damp;
  p.vy *= damp;
  const sp = Math.hypot(p.vx, p.vy);
  const maxSp = 320;
  if (sp > maxSp) {
    p.vx = (p.vx / sp) * maxSp;
    p.vy = (p.vy / sp) * maxSp;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(p.r + 4, Math.min(WORLD_W - p.r - 4, p.x));
  p.y = Math.max(p.r + 34, Math.min(WORLD_H - p.r - 4, p.y));
  p.thrust = Math.hypot(mv.x, mv.y);
  p.angle = Math.atan2(input.mouse.y - p.y, input.mouse.x - p.x);

  if (p.invuln > 0) p.invuln -= 1;
  if (p.fireCd > 0) p.fireCd -= 1;
  if (input.firing() && p.fireCd <= 0) {
    spawnBolt(world, p.x, p.y, p.angle);
    p.fireCd = 9;
    if (sfx) sfx.shoot();
  }
  if (input.novaPressed() && p.nova >= NOVA_MAX) {
    fireNova(world, rng, sfx);
  }
  if (p.comboTimer > 0) {
    p.comboTimer -= 1;
    if (p.comboTimer === 0) p.chain = 0;
  }

  // --- motes drift and fade ---
  for (let i = world.motes.length - 1; i >= 0; i--) {
    const m = world.motes[i];
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.phase += dt * 3;
    m.ttl -= 1;
    if (m.x < 20 || m.x > WORLD_W - 20) m.vx *= -1;
    if (m.y < 60 || m.y > WORLD_H - 20) m.vy *= -1;
    if (m.ttl <= 0) world.motes.splice(i, 1);
  }

  // --- mites hunt ---
  for (const m of world.mites) {
    m.t += 1;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    if (m.kind === 'dasher') {
      if (m.state === 'hunt') {
        m.vx += ux * m.speed * 1.6 * dt;
        m.vy += uy * m.speed * 1.6 * dt;
        if (m.t > 150 && d < 260) {
          m.state = 'aim';
          m.t = 0;
        }
      } else if (m.state === 'aim') {
        m.vx *= 0.94;
        m.vy *= 0.94;
        if (m.t > 42) {
          m.state = 'dash';
          m.t = 0;
          m.vx = ux * 460;
          m.vy = uy * 460;
        }
      } else {
        m.vx *= 0.985;
        m.vy *= 0.985;
        if (m.t > 36) {
          m.state = 'hunt';
          m.t = 0;
        }
      }
    } else if (m.kind === 'weaver') {
      const perp = Math.sin(m.t * 0.09 + m.seed) * 120;
      m.vx += (ux * m.speed + -uy * perp * 0.4) * dt * 2.4;
      m.vy += (uy * m.speed + ux * perp * 0.4) * dt * 2.4;
    } else {
      m.vx += ux * m.speed * 2.2 * dt;
      m.vy += uy * m.speed * 2.2 * dt;
    }
    const ms = Math.hypot(m.vx, m.vy);
    const cap = m.kind === 'dasher' && m.state === 'dash' ? 470 : m.speed * 1.6;
    if (ms > cap) {
      m.vx = (m.vx / ms) * cap;
      m.vy = (m.vy / ms) * cap;
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
  }

  // --- bolts fly ---
  for (let i = world.bolts.length - 1; i >= 0; i--) {
    const b = world.bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.ttl -= 1;
    if (b.ttl <= 0 || b.x < -20 || b.x > WORLD_W + 20 || b.y < -20 || b.y > WORLD_H + 20) {
      world.bolts.splice(i, 1);
    }
  }

  // --- bolts vs mites ---
  for (let i = world.bolts.length - 1; i >= 0; i--) {
    const b = world.bolts[i];
    let hit = false;
    for (let j = world.mites.length - 1; j >= 0; j--) {
      const m = world.mites[j];
      const rr = m.r + b.r;
      if (dist2(b, m) < rr * rr) {
        hit = true;
        m.hp -= 1;
        burst(world, rng, b.x, b.y, '#bfe9ff', 4, 120);
        if (m.hp <= 0) killMite(world, rng, sfx, j);
        break;
      }
    }
    if (hit) world.bolts.splice(i, 1);
  }

  // --- shards drift, magnetise, get collected ---
  for (let i = world.shards.length - 1; i >= 0; i--) {
    const s = world.shards[i];
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 110) {
      s.vx += (dx / d) * 900 * dt;
      s.vy += (dy / d) * 900 * dt;
    } else {
      s.vx *= 0.96;
      s.vy *= 0.96;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.phase += dt * 5;
    s.ttl -= 1;
    const rr = p.r + s.r + 4;
    if (dist2(s, p) < rr * rr) {
      p.harvested += 1;
      p.nova = Math.min(NOVA_MAX, p.nova + 6);
      addScore(world, 25, s.x, s.y, '#9fe8ff');
      bumpChain(world, sfx);
      burst(world, rng, s.x, s.y, '#9fe8ff', 5, 90);
      world.shards.splice(i, 1);
    } else if (s.ttl <= 0) {
      world.shards.splice(i, 1);
    }
  }

  // --- motes get harvested ---
  for (let i = world.motes.length - 1; i >= 0; i--) {
    const m = world.motes[i];
    const rr = p.r + m.r + 6;
    if (dist2(m, p) < rr * rr) {
      p.harvested += 1;
      p.nova = Math.min(NOVA_MAX, p.nova + 8);
      addScore(world, 10, m.x, m.y, '#ffd76a');
      bumpChain(world, sfx);
      burst(world, rng, m.x, m.y, '#ffd76a', 6, 110);
      world.motes.splice(i, 1);
    }
  }

  // --- mites vs player: a clear reason for every death ---
  if (p.invuln <= 0) {
    for (let j = world.mites.length - 1; j >= 0; j--) {
      const m = world.mites[j];
      const rr = m.r + p.r - 3;
      if (dist2(m, p) < rr * rr) {
        world.mites.splice(j, 1);
        burst(world, rng, p.x, p.y, '#ff4d7e', 26, 260);
        p.lives -= 1;
        p.chain = 0;
        p.comboTimer = 0;
        p.invuln = 120;
        p.nova = Math.max(0, p.nova - 30);
        world.shake = 18;
        world.flash = 10;
        if (sfx) sfx.hit();
        if (p.lives <= 0) {
          world.over = true;
          if (p.score > world.best) world.best = p.score;
          if (sfx) sfx.gameOver();
          events.push('gameover');
        }
        break;
      }
    }
  }

  updateParticles(world, dt);
  updateFloaters(world, dt);
}

function killMite(world, rng, sfx, index) {
  const m = world.mites[index];
  const def = MITE_DEFS[m.kind];
  world.mites.splice(index, 1);
  const p = world.player;
  p.kills += 1;
  p.nova = Math.min(NOVA_MAX, p.nova + 10);
  addScore(world, m.score, m.x, m.y, def.color);
  bumpChain(world, sfx);
  burst(world, rng, m.x, m.y, def.color, 18, 240);
  if (m.kind === 'splitter') {
    for (let k = 0; k < 2; k++) {
      const a = rng.angle();
      world.mites.push({
        kind: 'mini',
        x: m.x + Math.cos(a) * 12,
        y: m.y + Math.sin(a) * 12,
        vx: Math.cos(a) * 150,
        vy: Math.sin(a) * 150,
        r: MITE_DEFS.mini.r,
        hp: 1,
        speed: MITE_DEFS.mini.speed,
        state: 'hunt',
        t: 0,
        seed: rng.range(0, Math.PI * 2),
        score: MITE_DEFS.mini.score,
      });
    }
  } else {
    const drops = m.kind === 'dasher' || m.kind === 'weaver' ? 2 : 1;
    for (let k = 0; k < drops; k++) spawnShard(world, rng, m.x, m.y);
  }
  if (sfx) sfx.explode();
}

function fireNova(world, rng, sfx) {
  const p = world.player;
  p.nova = 0;
  p.chain = 0;
  p.comboTimer = 0;
  world.novaBlast = 24;
  world.flash = 8;
  world.shake = 10;
  for (let j = world.mites.length - 1; j >= 0; j--) {
    const m = world.mites[j];
    const half = Math.floor((m.score * comboMultiplier(0)) / 2);
    p.score += half;
    floater(world, m.x, m.y, `+${half}`, '#c9b8ff');
    burst(world, rng, m.x, m.y, '#c9b8ff', 10, 200);
    world.mites.splice(j, 1);
  }
  if (sfx) sfx.nova();
}

function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.97;
    pt.vy *= 0.97;
    pt.ttl -= 1;
    if (pt.ttl <= 0) world.particles.splice(i, 1);
  }
}

function updateFloaters(world, dt) {
  for (let i = world.floaters.length - 1; i >= 0; i--) {
    const f = world.floaters[i];
    f.y -= 28 * dt;
    f.ttl -= 1;
    if (f.ttl <= 0) world.floaters.splice(i, 1);
  }
}
