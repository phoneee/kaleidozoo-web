/* Idea: a drum in the shape of anything.
   Strew sand on a plate and let it sound: the sand gathers where the plate is still (Ernst Chladni, 1787).
   Here the plate is the shape itself. We look for a vibration of one wavelength that this very shape allows, so every shape has its own pattern.
   How: u is noise; the step u -= t (L + k2)(L + k2) u keeps only what vibrates with wave number k. L is the Laplacian, with free edges. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('../region.js') : root.Region;
  const { max, min, ceil, round, abs, sqrt, PI } = Math;
  function dice(s) {
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sound(R, wave, seed, rounds) {
    const b = R.box,
      st = max(wave / 9, 2.2),
      w = ceil((b[2] - b[0]) / st) + 3,
      h = ceil((b[3] - b[1]) / st) + 3,
      n = w * h,
      on = new Uint8Array(n),
      r = dice(seed * 77 + 1);
    let u = new Float32Array(n),
      v = new Float32Array(n);
    const x = i => (R.page ? (b[0] + b[2]) / 2 + (i - (w - 1) / 2) * st : b[0] + (i - 1) * st),
      y = j => (R.page ? (b[1] + b[3]) / 2 + (j - (h - 1) / 2) * st : b[1] + (j - 1) * st);
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++)
        if (R.d(x(i), y(j)) > -st * 0.7) {
          on[j * w + i] = 1;
          u[j * w + i] = r() - 0.5;
        }
    const even = f => {
      const a = u.slice();
      for (let j = 1; j < h - 1; j++)
        for (let i = 1; i < w - 1; i++) {
          const [m, l] = f(i, j),
            k = j * w + i,
            e = l * w + m;
          if (on[k] && m > 0 && l > 0 && m < w && l < h && on[e]) u[k] = a[k] + a[e];
        }
    }; // a sound that is the same on both sides, where the shape is
    const last = R.page ? w - 1 : round((((b[0] + b[2]) / 2 - x(0)) / st) * 2);
    even((i, j) => [last - i, j]);
    if (R.page) {
      even((i, j) => [i, h - 1 - j]);
      if (w == h) even((i, j) => [j, i]);
    }
    const k2 = 2 - 2 * Math.cos((2 * PI) / (wave / st)),
      step = (1 / max(k2 * k2, (8 - k2) ** 2)) * 1.6;
    const lap = (a, o) => {
      for (let j = 1; j < h - 1; j++)
        for (let i = 1; i < w - 1; i++) {
          const k = j * w + i;
          if (!on[k]) continue;
          let s = 0;
          // the four neighbours one by one: a list here would be made anew for every place in every round
          if (on[k - 1]) s += a[k - 1] - a[k];
          if (on[k + 1]) s += a[k + 1] - a[k];
          if (on[k - w]) s += a[k - w] - a[k];
          if (on[k + w]) s += a[k + w] - a[k];
          o[k] = s + k2 * a[k];
        }
    };
    const z = new Float32Array(n);
    for (let t = 0; t < rounds; t++) {
      lap(u, v);
      lap(v, z);
      let m = 0,
        c = 0;
      for (let k = 0; k < n; k++)
        if (on[k]) {
          u[k] -= step * z[k];
          m += u[k] * u[k];
          c++;
        }
      if (t % 10 == 9) {
        const f = 1 / sqrt(m / c || 1);
        for (let k = 0; k < n; k++) u[k] *= f;
      }
    }
    for (let t = 0; t < 2; t++)
      for (let k = w; k < n - w; k++)
        if (!on[k]) {
          let s = 0,
            c = 0;
          for (const e of [k - 1, k + 1, k - w, k + w])
            if (on[e] || u[e]) {
              s += u[e];
              c++;
            }
          if (c) u[k] = s / c;
        } // a little past the edge, so that the lines reach it
    return { u, w, h, st, x0: x(0), y0: y(0) };
  }
  // a moving picture asks for the same two sounds again and again
  const ears = new WeakMap();
  function heard(R, ...a) {
    const L = ears.get(R) || new Map(),
      key = a.join();
    ears.set(R, L);
    if (!L.has(key)) {
      if (L.size > 1) L.delete(L.keys().next().value);
      L.set(key, sound(R, ...a));
    }
    return L.get(key);
  }
  const idea = {
    id: 'drum',
    parts: { sound },
    name: 'Drum skins',
    born: 'How a drum of this very shape would sound',
    dice: true,
    by: 'Kaleidozoo',
    source: 'E. Chladni, Entdeckungen über die Theorie des Klanges, 1787',
    colours: 'Peacock',
    kinds: [
      ['push', 'Up and down'],
      ['sand', 'Sand lines'],
      ['rings', 'Heights'],
    ],
    knobs: [
      { k: 'size', label: 'Wave', a: 18, b: 120, step: 1, d: 54 },
      { k: 'w', label: 'Weight', a: 0, b: 1, step: 0.01, d: 0.4 },
      { k: 'pure', label: 'Purity', a: 0, b: 1, step: 0.01, d: 0.5 },
    ],
    live: 'Let it sound',
    gen(q, R, look) {
      const p = q.p,
        wave = R.page ? p.size : min(p.size, max(12, (G.girth(R) * 1.5 * p.size) / 54)),
        F = heard(R, wave, q.seed, round((look.quick && look.t == null ? 60 : 240) + 700 * p.pure)),
        cut = (f, u) =>
          G.trace(Float32Array.from(u, f), F.w, F.h, 0, F.x0, F.y0, F.st)
            .filter(P => P.length > 4)
            .map(P => G.ease(P, 1)),
        // loud: how high the skin swings, from 0 to 1 while the picture appears
        figures = (u, loud = 1) => {
          const items = [];
          if (q.k == 'sand') {
            const t = (0.1 + 0.55 * p.w) * loud;
            items.push({ P: cut(v => t - abs(v) * 1.1, u), c: 1 });
          } else if (q.k == 'push') {
            const t = 0.55 * (1 - p.w);
            items.push({ P: cut(v => v * loud - t, u), c: 1 }, { P: cut(v => -v * loud - t, u), c: 2 });
          } else
            for (let i = 0; i < 6; i++)
              items.push({ P: cut(v => abs(v) * loud - 0.15 - i * (0.62 - 0.3 * p.w), u), c: i % 2 ? 0 : 1 + i / 2 });
          return items.filter(i => i.P.length);
        };
      let u = F.u;
      if (look.t != null) {
        // a second sound of the same pitch takes over and gives back
        const v = heard(R, wave, q.seed + 1, round(240 + 700 * p.pure)).u,
          a = 2 * PI * look.t;
        u = u.map((x, i) => x * Math.cos(a) + v[i] * Math.sin(a));
      }
      return {
        layers: [{ items: figures(u), play: e => figures(u, 1 - (1 - e) ** 2) }],
        clip: true,
        rule: [],
        facts: [['Wave', `${round(wave)} units`]],
      };
    },
    how: () => [
      'Strew sand on a plate and make it sound. The sand moves to the places that stay still. Ernst Chladni showed these figures in 1787.',
      'The plate here has the shape that you chose, so the waves bounce off its own edge. Another shape sounds different.',
    ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
