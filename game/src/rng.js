// Seeded randomness for Lumen Harvest. The game never uses Math.random or the
// wall clock for gameplay, so a fixed seed replays the exact same run.
export class Rng {
  constructor(seed) {
    // mulberry32: small, fast, deterministic.
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + this.next() * (max - min);
  }

  int(min, max) {
    // Inclusive on both ends.
    return min + Math.floor(this.next() * (max - min + 1));
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  angle() {
    return this.next() * Math.PI * 2;
  }

  chance(p) {
    return this.next() < p;
  }
}

// Deterministic 1-D noise for the drifting nebula: smooth, repeatable, cheap.
export function softNoise(seed, x) {
  const s = Math.sin(x * 12.9898 + seed * 78.233) * 43758.5453;
  const f = s - Math.floor(s);
  const g = Math.sin((x + 1) * 12.9898 + seed * 78.233) * 43758.5453;
  const h = g - Math.floor(g);
  const t = x - Math.floor(x);
  const u = t * t * (3 - 2 * t);
  return f + (h - f) * u;
}
