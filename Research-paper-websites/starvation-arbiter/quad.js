/* A teaching model of the quad-mode arbiter's switching rule, equation (1) of
   the VEDAS 2026 paper. It is not the Verilog: transfers are three to eight
   cycles long and are never interrupted.

   The paper leaves the two thresholds, the weights and the tickets open. The
   values here were chosen for this page. */
(function (root) {
  'use strict';

  const HIGH = 4;   // congestion threshold: this many masters asking at once
  const LIMIT = 12; // starvation limit, in cycles

  /* Equation (1), in the order the paper lists its cases. */
  const recommend = (active, longestWait) => {
    if (active === 0) return 'fp';
    if (active >= HIGH) return 'wrr';
    if (longestWait > LIMIT) return 'lottery';
    return 'rr';
  };

  /* Small seeded generator, so every visitor sees the same traffic. */
  const random = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Cycles a master rests between two requests: shortest, and how much longer it can be.
  const TRAFFIC = { quiet: [25, 60], mixed: [4, 22], busy: [2, 14], rush: [0, 0] };
  const PHASES = ['quiet', 'mixed', 'rush', 'mixed'];
  const PHASE_LENGTH = 110;

  class QuadArbiter {
    constructor({ weights = [4, 3, 2, 1], policy = 'adaptive', traffic = 'changing', seed = 1 } = {}) {
      this.n = weights.length;
      this.weights = weights;
      this.policy = policy;   // 'adaptive', or one mode chosen by hand
      this.traffic = traffic;
      // Each master has its own source, so the traffic does not depend on who is served.
      this.sources = weights.map((_, i) => random(seed * 101 + i));
      this.draw = random(seed * 977 + 5);
      this.time = 0;
      this.owner = -1;        // who holds the bus after this cycle, or -1
      this.rider = -1;        // who used it during this cycle, or -1
      this.last = 0;          // who held it last: the round-robin pointer
      this.turns = 0;         // transfers the last owner has had in a row
      this.left = weights.map(() => 0);
      this.size = weights.map(() => 0);
      this.rest = weights.map((_, i) => i * 3);
      this.wait = weights.map(() => 0);
      this.grants = weights.map(() => 0);
      this.mode = policy === 'adaptive' ? 'fp' : policy;
      this.granted = false;
    }

    waiting() {
      const w = [];
      for (let i = 0; i < this.n; i += 1) if (this.left[i] > 0 && i !== this.owner) w.push(i);
      return w;
    }

    choose(waiting) {
      const next = () => {
        for (let k = 1; k <= this.n; k += 1) {
          const i = (this.last + k) % this.n;
          if (waiting.includes(i)) return i;
        }
        return waiting[0];
      };
      if (this.mode === 'fp') return waiting[0];
      if (this.mode === 'lottery') {
        let ticket = this.draw() * waiting.reduce((a, i) => a + this.weights[i], 0);
        for (const i of waiting) { ticket -= this.weights[i]; if (ticket < 0) return i; }
        return waiting[waiting.length - 1];
      }
      if (this.mode === 'wrr' && waiting.includes(this.last) && this.turns < this.weights[this.last]) return this.last;
      return next();
    }

    grant(i) {
      this.turns = i === this.last ? this.turns + 1 : 1;
      this.owner = i;
      this.last = i;
      this.grants[i] += 1;
      this.wait[i] = 0;
      this.granted = true;
    }

    arrive() {
      const name = this.traffic === 'changing' ? PHASES[Math.floor(this.time / PHASE_LENGTH) % PHASES.length] : this.traffic;
      const [least, spread] = TRAFFIC[name];
      for (let i = 0; i < this.n; i += 1) {
        if (this.left[i] > 0) continue;
        // Rush hour cuts short a rest that began in quieter traffic.
        if (this.rest[i] > 0 && name !== 'rush') { this.rest[i] -= 1; continue; }
        const r = this.sources[i];
        this.size[i] = 3 + Math.floor(r() * 6);
        this.left[i] = this.size[i];
        this.rest[i] = least + Math.floor(r() * spread);
      }
    }

    /* One clock cycle. With `manual`, a free bus waits for a call to grant(). */
    step(manual = false) {
      this.granted = false;
      this.arrive();
      if (this.owner < 0 && !manual) {
        const w = this.waiting();
        if (w.length) this.grant(this.choose(w));
      }
      for (let i = 0; i < this.n; i += 1) if (this.left[i] > 0 && i !== this.owner) this.wait[i] += 1;
      this.rider = this.owner;
      const active = this.left.filter((b) => b > 0).length;
      if (this.owner >= 0) {
        this.left[this.owner] -= 1;
        if (!this.left[this.owner]) this.owner = -1;
      }
      // The controller's advice is registered, so it applies from the next cycle.
      if (this.policy === 'adaptive') this.mode = recommend(active, Math.max(...this.wait));
      this.time += 1;
    }
  }

  /* Jain's fairness index, equation (2): 1 means perfectly equal. */
  const jain = (x) => {
    const sum = x.reduce((a, b) => a + b, 0);
    return sum ? (sum * sum) / (x.length * x.reduce((a, b) => a + b * b, 0)) : 1;
  };

  const api = { QuadArbiter, recommend, jain, random, HIGH, LIMIT };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Quad = api;
})(typeof window !== 'undefined' ? window : globalThis);
