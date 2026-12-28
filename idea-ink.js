/* Gray–Scott with a Chladni initial condition. Model and nine-point
   diffusion stencil: https://www.karlsims.com/rd.html */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = node ? require('../region.js') : root.Region;
  const drum = node ? require('./drum.js') : root.ZooIdeas.find(f => f.id === 'drum');
  const { min, max, abs, floor, round } = Math;
  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const modes = { reef: [55, 62], pearls: [60, 65], tides: [37, 58] };
  function budget(env = root) {
    const nav = env.navigator || {};
    const mobile = nav.userAgentData?.mobile || env.matchMedia?.('(pointer: coarse)').matches;
    return mobile ? (nav.hardwareConcurrency <= 4 || nav.deviceMemory <= 2 ? 12 : 24) : 72;
  }
  function settings(q) {
    const [feed, loss] = modes[q.k];
    return { f: (feed + q.p.feed) / 1000, k: (loss + q.p.loss) / 1000 };
  }
  function begin(q, R) {
    const [x, y, x1, y1] = R.box,
      W = x1 - x,
      H = y1 - y;
    const step = max(W, H) / 112,
      w = max(1, round(W / step)),
      h = max(1, round(H / step));
    const n = w * h,
      a = new Float32Array(n).fill(1),
      b = new Float32Array(n);
    const wave = (max(W, H) * q.p.wave) / 100;
    const field = drum.parts.sound(R, wave, q.seed, 95);
    const on = new Uint8Array(n),
      near = new Int32Array(8 * n);
    const active = [];
    let norm = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const idx = j * w + i,
          X = x + (i + 0.5) * step,
          Y = y + (j + 0.5) * step;
        if (!R.page && R.d(X, Y) < -step * 0.45) continue;
        on[idx] = 1;
        active.push(idx);
        const u = (X - field.x0) / field.st,
          v = (Y - field.y0) / field.st;
        const l = floor(u),
          m = floor(v),
          z = m * field.w + l,
          U = u - l,
          V = v - m,
          S = field.u;
        const value =
          (1 - V) * ((1 - U) * S[z] + U * S[z + 1]) + V * ((1 - U) * S[z + field.w] + U * S[z + field.w + 1]);
        norm += value * value;
        b[idx] = abs(value);
      }
    norm = Math.sqrt(norm / active.length) || 1;
    for (const i of active) {
      const X = i % w,
        Y = floor(i / w);
      let j = 8 * i;
      for (const [dx, dy] of offsets) {
        const u = X + dx,
          v = Y + dy,
          p = v * w + u;
        // Periodic sheet. Reflect missing neighbours on a cut-out, including
        // diagonals that would carry ink across a gap between strokes.
        near[j++] = R.page
          ? ((v + h) % h) * w + ((u + w) % w)
          : u >= 0 && v >= 0 && u < w && v < h && on[p] && on[i + dx] && on[i + dy]
            ? p
            : i;
      }
      const strength = max(0, 1 - b[i] / norm / 0.55);
      b[i] = strength * 0.92;
      a[i] = 1 - b[i];
    }
    return {
      a,
      b,
      nextA: new Float32Array(n).fill(1),
      nextB: new Float32Array(n),
      initial: b.slice(),
      near,
      active: Int32Array.from(active),
      w,
      h,
      x,
      y,
      step,
      rounds: 0,
      ...settings(q),
    };
  }
  function advance(s, count) {
    const { near: N, active, f, k } = s;
    let { a, b, nextA: C, nextB: D } = s;
    for (let t = 0; t < count; t++) {
      for (let j = 0; j < active.length; j++) {
        const i = active[j],
          m = 8 * i,
          A = a[i],
          B = b[i],
          r = A * B * B;
        const l = N[m],
          e = N[m + 1],
          u = N[m + 2],
          d = N[m + 3],
          ul = N[m + 4],
          ur = N[m + 5],
          dl = N[m + 6],
          dr = N[m + 7];
        const da = 0.2 * (a[l] + a[e] + a[u] + a[d]) + 0.05 * (a[ul] + a[ur] + a[dl] + a[dr]) - A;
        const db = 0.2 * (b[l] + b[e] + b[u] + b[d]) + 0.05 * (b[ul] + b[ur] + b[dl] + b[dr]) - B;
        C[i] = min(1, max(0, A + da - r + f * (1 - A)));
        D[i] = min(1, max(0, B + 0.5 * db + r - (f + k) * B));
      }
      [a, C] = [C, a];
      [b, D] = [D, b];
    }
    Object.assign(s, { a, b, nextA: C, nextB: D, rounds: s.rounds + count });
  }
  function contours(s, R, values, level) {
    const { w, h, x, y, step } = s;
    const F = new Float32Array((w + 2) * (h + 2));
    for (let j = -1; j <= h; j++)
      for (let i = -1; i <= w; i++) {
        if (!R.page && (j < 0 || j >= h || i < 0 || i >= w)) continue;
        F[(j + 1) * (w + 2) + i + 1] = values[((j + h) % h) * w + ((i + w) % w)];
      }
    return G.trace(F, w + 2, h + 2, level, x - step / 2, y - step / 2, step).map(p => G.ease(p, 1));
  }
  // Save one trajectory per live region. Changing the chemistry or winding
  // back starts afresh. A preview never changes the requested final time.
  const history = new WeakMap();
  function simulate(q, R, quick, limit = budget()) {
    const key = [q.k, q.seed, q.p.wave, q.p.feed, q.p.loss].join();
    const target = round(q.p.time);
    let entry = history.get(R);
    if (!entry || entry.key !== key || entry.s.rounds > target) {
      entry = { key, s: begin(q, R) };
      history.set(R, entry);
    }
    const s = entry.s;
    advance(s, min(target - s.rounds, quick ? limit : Infinity));
    return s;
  }
  function gen(q, R, look = {}) {
    // Pattern cards use the library's small square sheet and never get a
    // release event. Give these cached stills the full selected time.
    const card = R.page && R.box[2] - R.box[0] === 236 && R.box[3] - R.box[1] === 236;
    const s = simulate(q, R, look.quick && !card);
    const shapes = contours(s, R, s.initial, 0.35);
    const bands = [
      [0.06, 3],
      [0.16, 0],
      [0.19, 1],
      [0.29, 2],
      [0.36, 4],
    ];
    const pools = s =>
      bands.map(([threshold, c]) => ({ P: contours(s, R, s.b, threshold), c })).filter(i => i.P.length);
    const items = pools(s);
    // Play the reaction itself again, from the first ink to the last round.
    let film = null;
    const play = u => {
      const target = round(q.p.time * u);
      if (!film || film.rounds > target) film = begin(q, R);
      advance(film, target - film.rounds);
      return [...(R.page ? [] : [{ P: R.rings, c: 2 }]), ...pools(film)];
    };
    let lo = 1,
      hi = 0;
    for (const i of s.active) {
      lo = min(lo, s.b[i]);
      hi = max(hi, s.b[i]);
    }
    const faded = hi < bands[0][0],
      uniform = !bands.some(([v]) => lo < v && hi >= v);
    const guide = faded || uniform || q.p.lines;
    if (!R.page) items.unshift({ P: R.rings, c: 2 });
    const outline = items.at(-1)?.c === 1 ? 0 : 1;
    if (guide) for (const L of shapes) items.push({ L, w: s.step * 0.35, c: outline, closed: true });
    return {
      layers: [guide ? { items } : { items, play }],
      clip: true,
      rule: shapes.map(L => ({ L, closed: true })),
      ruleName: 'starting ink',
      facts: [
        ['Rounds', String(s.rounds)],
        ['Feed', s.f.toFixed(3)],
        ['Loss', s.k.toFixed(3)],
        [
          'Ink',
          faded
            ? 'Faded. Showing the starting lines.'
            : uniform
              ? 'One colour band. Showing the starting lines.'
              : 'Visible',
        ],
      ],
    };
  }
  const knob = (k, label, a, b, step, d) => ({ k, label, a, b, step, d });
  const idea = {
    id: 'ink',
    name: 'Living ink',
    born: 'Watch the quiet lines of a drum turn into reefs and pearls.',
    by: 'Kaleidozoo',
    colours: 'Midnight',
    dice: true,
    source: 'Gray–Scott reaction diffusion · Karl Sims, https://www.karlsims.com/rd.html · Chladni, 1787',
    kinds: [
      ['reef', 'Coral reef'],
      ['pearls', 'Pearls'],
      ['tides', 'Tidal lace'],
    ],
    knobs: [
      knob('time', 'Rounds', 0, 600, 10, 350),
      knob('feed', 'Feed shift', -6, 6, 1, 0),
      knob('loss', 'Loss shift', -4, 4, 1, 0),
    ],
    more: [
      { ...knob('wave', 'Wave size', 15, 50, 1, 36), shown: true },
      { k: 'lines', ck: 1, label: 'Trace starting ink', d: false, shown: true },
    ],
    parts: { begin, advance, simulate, budget, settings },
    gen,
    how: () => [
      'At round zero ink sits where the drum barely moves. Add rounds. Where does the line split first?',
      'One colour feeds another, which also fades. Each shift changes a rate by 0.001. Keep the same wave and change just the loss.',
      'Drag to sample early rounds. Release to finish. If only one shade remains, the starting lines return as a guide.',
    ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis !== 'undefined' ? globalThis : this);
