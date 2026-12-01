// All drawing for Lumen Harvest: the starfield and nebula, every entity, the
// HUD (score on top, lives in a corner, wave number), and the title / pause /
// game-over screens. Nothing here mutates the world; it only reads it.
import { WORLD_W, WORLD_H, MITE_DEFS, comboMultiplier } from './entities.js';
import { softNoise } from './rng.js';

export function makeStars(rng, count) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng.range(0, WORLD_W),
      y: rng.range(0, WORLD_H),
      r: rng.range(0.6, 2.1),
      depth: rng.range(0.15, 0.8),
      tw: rng.range(0, Math.PI * 2),
    });
  }
  return stars;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, stars, step, seed) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, '#0a0d26');
  g.addColorStop(0.55, '#0b1030');
  g.addColorStop(1, '#12082b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Slow-drifting nebula blobs, placed by deterministic soft noise.
  for (let i = 0; i < 5; i++) {
    const nx = softNoise(seed + i * 7, step * 0.00012 + i * 1.7) * WORLD_W;
    const ny = softNoise(seed + i * 13, step * 0.00009 + i * 2.3) * WORLD_H;
    const hue = [265, 205, 320, 190, 285][i];
    const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, 190);
    rg.addColorStop(0, `hsla(${hue}, 80%, 42%, 0.16)`);
    rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  for (const s of stars) {
    const twinkle = 0.55 + 0.45 * Math.sin(step * 0.03 * s.depth + s.tw);
    ctx.globalAlpha = twinkle * (0.35 + s.depth * 0.6);
    ctx.fillStyle = s.depth > 0.55 ? '#dfeaff' : '#8fa8d8';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawShip(ctx, x, y, angle, scale, invuln, step) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (invuln > 0 && Math.floor(step / 4) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.shadowColor = '#54e0ff';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#bff3ff';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#1b6f8f';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-4, -6);
  ctx.lineTo(-4, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(4, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMite(ctx, m, step) {
  const def = MITE_DEFS[m.kind];
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.shadowColor = def.color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = def.color;
  if (m.kind === 'chaser') {
    const spikes = 8;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + step * 0.02;
      const r = i % 2 === 0 ? m.r + 4 : m.r - 3;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#2b0213';
    ctx.beginPath();
    ctx.arc(0, 0, m.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (m.kind === 'splitter') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + step * 0.015;
      const px = Math.cos(a) * m.r;
      const py = Math.sin(a) * m.r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f3e2ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, m.r * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (m.kind === 'dasher') {
    const aim = m.state === 'aim';
    ctx.rotate(Math.atan2(m.vy, m.vx));
    if (aim && Math.floor(step / 5) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(m.r + 8, 0);
    ctx.lineTo(-m.r, -m.r * 0.8);
    ctx.lineTo(-m.r * 0.4, 0);
    ctx.lineTo(-m.r, m.r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(2, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (m.kind === 'weaver') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, m.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dff6ff';
    ctx.beginPath();
    ctx.arc(Math.cos(step * 0.12) * m.r * 0.5, Math.sin(step * 0.12) * m.r * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // mini
    ctx.beginPath();
    ctx.arc(0, 0, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMote(ctx, m) {
  const pulse = 0.75 + 0.25 * Math.sin(m.phase);
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.globalAlpha = 0.35 * pulse;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(0, 0, m.r + 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.shadowColor = '#ffcf4d';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(0, 0, m.r * (0.7 + 0.3 * pulse), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShard(ctx, s) {
  const pulse = 0.7 + 0.3 * Math.sin(s.phase);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.phase * 0.4);
  ctx.shadowColor = '#4dd2ff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#9fe8ff';
  const r = s.r * pulse;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.7, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawWorld(ctx, world, stars, hideShip) {
  const p = world.player;
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx, stars, world.step, world.seed);

  for (const m of world.motes) drawMote(ctx, m);
  for (const s of world.shards) drawShard(ctx, s);
  for (const m of world.mites) drawMite(ctx, m, world.step);

  ctx.fillStyle = '#bfe9ff';
  ctx.shadowColor = '#7fd4ff';
  ctx.shadowBlur = 8;
  for (const b of world.bolts) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.fillRect(-7, -2, 14, 4);
    ctx.restore();
  }
  ctx.shadowBlur = 0;

  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.ttl / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Player ship (hidden on the title screen, where it would sit behind the
  // text, and once the run is over).
  if (!world.over && !hideShip) drawShip(ctx, p.x, p.y, p.angle, 1, p.invuln, world.step);

  // Nova blast ring.
  if (world.novaBlast > 0) {
    const t = 1 - world.novaBlast / 24;
    ctx.strokeStyle = `rgba(201, 184, 255, ${0.9 * (1 - t)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 30 + t * 620, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, f.ttl / 60);
    ctx.fillStyle = f.color;
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 70, 90, ${world.flash * 0.03})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
}

export function drawHud(ctx, world, wave) {
  const p = world.player;
  ctx.save();
  // Top bar.
  ctx.fillStyle = 'rgba(5, 8, 24, 0.55)';
  ctx.fillRect(0, 0, WORLD_W, 46);

  // Score, top centre, big and impossible to miss.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`SCORE ${String(p.score).padStart(6, '0')}`, WORLD_W / 2, 31);

  // Lives, top left, as little ships.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('SHIPS', 16, 19);
  for (let i = 0; i < 3; i++) {
    if (i < p.lives) drawShip(ctx, 30 + i * 26, 34, -Math.PI / 2, 0.55, 0, 0);
    else {
      ctx.strokeStyle = '#3a4a6b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(30 + i * 26, 34, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Wave, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`WAVE ${wave}`, WORLD_W - 16, 30);

  // Combo bar, bottom left.
  const mult = comboMultiplier(p.chain);
  ctx.textAlign = 'left';
  ctx.fillStyle = mult > 1 ? '#ffd76a' : '#7fa3d1';
  ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
  ctx.fillText(mult > 1 ? `COMBO x${mult}  (${p.chain})` : 'COMBO x1', 16, WORLD_H - 38);
  ctx.fillStyle = 'rgba(127, 163, 209, 0.25)';
  roundRect(ctx, 16, WORLD_H - 30, 150, 8, 4);
  ctx.fill();
  if (p.chain > 0) {
    ctx.fillStyle = '#ffd76a';
    roundRect(ctx, 16, WORLD_H - 30, 150 * (p.comboTimer / 150), 8, 4);
    ctx.fill();
  }

  // Nova charge, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = p.nova >= 100 ? '#c9b8ff' : '#7fa3d1';
  ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
  ctx.fillText(p.nova >= 100 ? 'NOVA READY — press E' : `NOVA ${Math.floor(p.nova)}%`, WORLD_W - 16, WORLD_H - 38);
  ctx.fillStyle = 'rgba(127, 163, 209, 0.25)';
  roundRect(ctx, WORLD_W - 166, WORLD_H - 30, 150, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#b78cff';
  roundRect(ctx, WORLD_W - 166, WORLD_H - 30, 150 * (p.nova / 100), 8, 4);
  ctx.fill();

  // Wave banner.
  if (world.banner) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5, 8, 24, 0.6)';
    const w = ctx.measureText(world.banner).width + 60;
    roundRect(ctx, WORLD_W / 2 - w / 2 - 20, 118, w + 40, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText(world.banner, WORLD_W / 2, 154);
  }
  ctx.restore();
}

export function drawTitle(ctx, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 8, 24, 0.45)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.textAlign = 'center';
  ctx.shadowColor = '#54e0ff';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#bff3ff';
  ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LUMEN HARVEST', WORLD_W / 2, 168);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd76a';
  ctx.font = '22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Gather the light. Dodge the dark.', WORLD_W / 2, 208);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Fly with WASD or arrows — aim with the mouse — click or Space to fire', WORLD_W / 2, 268);
  ctx.fillText('Harvest motes and shards to build your combo — chain kills to raise it', WORLD_W / 2, 296);
  ctx.fillText('Fill the NOVA meter and press E to clear the screen — but it resets your combo', WORLD_W / 2, 324);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press ENTER or click to start', WORLD_W / 2, 388);
  if (best > 0) {
    ctx.fillStyle = '#7fa3d1';
    ctx.font = '16px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`BEST SCORE  ${best}`, WORLD_W / 2, 424);
  }
  ctx.fillStyle = '#5d7396';
  ctx.font = '13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('An original arcade game — no two runs play the same', WORLD_W / 2, 500);
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 8, 24, 0.6)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PAUSED', WORLD_W / 2, 270);
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press P to resume', WORLD_W / 2, 306);
  ctx.restore();
}

export function drawGameOver(ctx, world, wave) {
  const p = world.player;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 4, 18, 0.72)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ff4d7e';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ff8fb0';
  ctx.font = 'bold 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText('GAME OVER', WORLD_W / 2, 150);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`FINAL SCORE  ${p.score}`, WORLD_W / 2, 214);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Reached wave ${wave}  ·  ${p.kills} mites destroyed  ·  ${p.harvested} lumen harvested`, WORLD_W / 2, 256);
  ctx.fillText(`Best combo chain  ${p.bestChain}`, WORLD_W / 2, 288);
  if (p.score >= world.best && p.score > 0) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('NEW BEST SCORE!', WORLD_W / 2, 326);
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press R to fly again — instantly', WORLD_W / 2, 388);
  ctx.fillStyle = '#7fa3d1';
  ctx.font = '15px "Segoe UI", Arial, sans-serif';
  ctx.fillText('The dark always comes back. So do you.', WORLD_W / 2, 424);
  ctx.restore();
}
