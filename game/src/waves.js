// Wave director for Lumen Harvest: what spawns, how fast, and when a wave is
// cleared. Difficulty escalates in readable steps — more mites, faster spawns,
// and a new kind every couple of waves — and every wave pays a clear bonus.
import { spawnMite, spawnMote } from './entities.js';

const MOTE_TARGET = 7;

export class WaveDirector {
  constructor() {
    this.wave = 0;
    this.toSpawn = 0;
    this.queue = [];
    this.spawnTimer = 0;
    this.betweenTimer = 0;
    this.phase = 'intro'; // intro -> active -> clearing -> intro
    this.cleared = 0;
  }

  start() {
    this.wave = 0;
    this.toSpawn = 0;
    this.queue = [];
    this.phase = 'intro';
    this.betweenTimer = 90; // 1.5 s of calm before wave 1
    this.cleared = 0;
  }

  // Composition of wave n: chasers always, splitters from wave 2, dashers
  // from wave 3, weavers from wave 4. Counts grow, but never absurdly.
  composition(n) {
    const list = [];
    const chasers = 5 + n * 2;
    for (let i = 0; i < chasers; i++) list.push('chaser');
    if (n >= 2) {
      for (let i = 0; i < 1 + Math.floor(n / 2); i++) list.push('splitter');
    }
    if (n >= 3) {
      for (let i = 0; i < Math.floor(n / 2); i++) list.push('dasher');
    }
    if (n >= 4) {
      for (let i = 0; i < Math.floor((n - 2) / 2); i++) list.push('weaver');
    }
    return list;
  }

  spawnInterval(n) {
    return Math.max(28, 78 - n * 6);
  }

  update(world, rng, sfx) {
    if (world.over) return;
    if (this.phase === 'intro') {
      this.betweenTimer -= 1;
      if (this.betweenTimer <= 0) {
        this.wave += 1;
        this.queue = this.composition(this.wave);
        // Shuffle the queue with the seeded RNG so the order varies by wave.
        for (let i = this.queue.length - 1; i > 0; i--) {
          const j = Math.floor(rng.next() * (i + 1));
          const tmp = this.queue[i];
          this.queue[i] = this.queue[j];
          this.queue[j] = tmp;
        }
        this.toSpawn = this.queue.length;
        this.spawnTimer = 0;
        this.phase = 'active';
        world.banner = `WAVE ${this.wave}`;
        world.bannerTimer = 110;
        if (sfx) sfx.waveHorn();
      }
      return;
    }
    if (this.phase === 'active') {
      this.spawnTimer -= 1;
      if (this.queue.length > 0 && this.spawnTimer <= 0) {
        spawnMite(world, rng, this.queue.shift());
        this.spawnTimer = this.spawnInterval(this.wave);
      }
      if (this.queue.length === 0 && world.mites.length === 0) {
        const bonus = 100 * this.wave;
        world.player.score += bonus;
        this.cleared += 1;
        world.banner = `WAVE ${this.wave} CLEAR  +${bonus}`;
        world.bannerTimer = 130;
        this.phase = 'intro';
        this.betweenTimer = 150;
        if (sfx) sfx.waveHorn();
      }
    }
    // Keep the field stocked with motes to harvest.
    if (world.motes.length < MOTE_TARGET && world.step % 40 === 0) {
      spawnMote(world, rng);
    }
  }
}
