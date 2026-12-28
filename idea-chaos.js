/* Chaos Game × Stars. The polygon walk follows https://mathworld.wolfram.com/ChaosGame.html
   Alternating radii and turning the old position before a hop are our variations. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports;
  const G = node ? require('../region.js') : root.Region;
  const { sin, cos, PI, min, max, hypot, floor, round } = Math;
  // t: a moment, 0 to 1. The dots keep their pins while the rule bends and springs back.
  function walk(q, count, visit, t0 = 0) {
    const { inner, turn, avoid } = q.p;
    const tips = q.p[q.k + 'Tips'],
      jump = q.p[q.k + 'Jump'];
    const n = round(tips) * (q.k === 'star' ? 2 : 1),
      wave = sin(2 * PI * t0),
      a = q.k === 'whirl' ? ((turn + 14 * wave) * PI) / 180 : 0;
    const c = cos(a),
      s = sin(a),
      t = (jump + (q.k === 'whirl' ? 0 : 5 * wave)) / 100;
    const pins = Array.from({ length: n }, (_, i) => {
      const u = (2 * PI * i) / n,
        r = q.k === 'star' && i % 2 ? (inner / 100) * (1 + 0.3 * wave) : 1;
      return [sin(u) * r, -cos(u) * r];
    });
    let seed = q.seed | 0,
      x = 0,
      y = 0,
      last = -1;
    for (let i = 0; i < count; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const skip = avoid && last >= 0;
      let j = floor((seed / 4294967296) * (skip ? n - 1 : n));
      if (skip && j >= last) j++;
      const [px, py] = pins[j];
      const rx = x * c - y * s,
        ry = x * s + y * c;
      const nx = t * px + (1 - t) * rx,
        ny = t * py + (1 - t) * ry;
      visit(nx, ny, j, px, py, i, rx, ry);
      x = nx;
      y = ny;
      last = j;
    }
    return pins;
  }
  // The editor retains all settings on a kind change. Keep the three
  // starting experiments independent, sharing the walk length and repeat rule.
  function knobs(kind, tips, jump) {
    return [
      { k: kind + 'Tips', label: kind === 'corners' ? 'Corners' : 'Tips', a: 3, b: 10, step: 1, d: tips },
      { k: kind + 'Jump', label: 'Jump', a: 32, b: 78, step: 1, unit: '%', d: jump },
      { k: 'dots', label: 'Hops', a: 30, b: 18000, step: 30, d: 12000, when: q => !q.p.trace },
    ];
  }
  // Pick a centre inside each occupied box, including narrow strokes and islands.
  // The distance field tells us how much room each copy of the walk has.
  function places(R, triangle) {
    const [x0, y0, x1, y1] = R.box,
      w = x1 - x0,
      h = y1 - y0;
    if (R.page) {
      const r = 0.46 * min(w, h);
      return [[(x0 + x1) / 2, (y0 + y1) / 2 + (triangle ? r / 4 : 0), r]];
    }
    const step = min(max(w, h) / 4, max(G.girth(R) * 1.45, max(w, h) / 12)),
      cells = new Map();
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    for (let i = 0; i < R.D.length; i++) {
      const d = R.D[i];
      if (d <= 0) continue;
      const x = R.x0 + (i % R.w) * R.step,
        y = R.y0 + floor(i / R.w) * R.step;
      const u = (x - cx) / step,
        v = (y - cy) / step,
        a = round(u),
        b = round(v),
        key = a + 32 * b;
      const score = min(d, step * 0.55) - step * 0.65 * ((u - a) ** 2 + (v - b) ** 2);
      if (!cells.has(key) || cells.get(key)[3] < score) cells.set(key, [x, y, d, score]);
    }
    return Array.from(cells.values(), ([x, y, d]) => [x, y, min(step * 0.53, d * 1.1)]);
  }
  const idea = {
    id: 'chaos',
    name: 'Chaos stars',
    born: 'Hop towards a random tip. Where do the gaps appear?',
    by: 'Kaleidozoo',
    source: 'Chaos Game · https://mathworld.wolfram.com/ChaosGame.html',
    colours: 'Midnight',
    dice: true,
    kinds: [
      ['star', 'Star dust'],
      ['corners', 'Polygon'],
      ['whirl', 'Pinwheel'],
    ],
    knobs: knobs('star', 5, 71),
    range: { corners: knobs('corners', 3, 50), whirl: knobs('whirl', 5, 61) },
    extra: {
      star: [{ k: 'inner', label: 'Inner radius', a: 15, b: 90, step: 1, unit: '%', d: 52 }],
      whirl: [{ k: 'turn', label: 'Spin', a: -90, b: 90, step: 1, unit: '°', d: 31 }],
    },
    more: [
      { k: 'trace', label: 'Trace one hop at a time', ck: 1, d: false, shown: true },
      { k: 'hop', label: 'Hop', a: 1, b: 30, step: 1, d: 5, shown: true, when: q => q.p.trace },
      { k: 'avoid', label: 'Never pick the same pin twice in a row', ck: 1, d: false, shown: true },
    ],
    parts: { walk },
    live: 'Bend the rule',
    gen(q, R, look) {
      const dots = round(q.p.trace ? q.p.hop : q.p.dots);
      const centres = places(R, round(q.p.cornersTips) === 3 && q.k === 'corners');
      const inks = [[], [], [], []],
        rule = [];
      if (!centres.length) return { layers: [{ items: [] }], clip: true, rule, facts: [] };
      const size = q.p.trace ? 8 : R.page ? 3 : max(2, min(3.2, G.girth(R) * 0.085));
      const [cx, cy, r] = centres[0],
        pt = (x, y) => [cx + x * r, cy + y * r];
      let prev = pt(0, 0);
      const guide = [],
        markers = [];
      const pins = walk(q, dots, (x, y, j, px, py, i, rx, ry) => {
        const [u, v, radius] = centres[i % centres.length],
          X = u + radius * x,
          Y = v + radius * y;
        // Distance from the pin gives clusters their colour. Group equal inks
        // so the canvas and SVG can each paint thousands of dots in four paths.
        const colour = min(3, floor(hypot(x - px, y - py) * 6));
        if (R.page || R.d(X, Y) > -size / 2)
          inks[colour].push({
            L: [
              [X - 0.1, Y],
              [X + 0.1, Y],
            ],
            w: size,
            c: colour + 1,
          });
        if (R.page && (i < 5 || q.p.trace)) {
          const next = pt(x, y),
            start = pt(rx, ry);
          const path = q.k === 'whirl' && i ? [prev, start, next] : [prev, next];
          if (i < 5) rule.push({ L: path }, { dot: next });
          if (q.p.trace && i === dots - 1) {
            guide.push(
              { L: [start, pt(px, py)], w: 3, c: 3 },
              { L: path, w: 4, c: 1 },
              { L: [next, [next[0] + 0.2, next[1]]], w: 14, c: 2 },
            );
          }
          prev = next;
        }
      }, look?.t);
      if (R.page) for (const [x, y] of pins) rule.push({ dot: pt(x, y) });
      if (q.p.trace) {
        for (const [u, v, radius] of centres)
          for (const [x, y] of pins) {
            const a = u + x * radius,
              b = v + y * radius;
            markers.push({
              L: [
                [a - 0.1, b],
                [a + 0.1, b],
              ],
              w: R.page ? 10 : 3,
              c: 4,
            });
          }
      }
      return {
        layers: [{ items: [...markers, ...inks.flat(), ...guide] }],
        clip: true,
        rule,
        ruleName: dots === 1 ? 'pins and first hop' : 'pins and first ' + min(5, dots) + ' hops',
        facts: [
          ['Pins', String(pins.length)],
          ['Hops', String(dots)],
        ],
      };
    },
    how(q) {
      return [
        'Start in the middle. Pick a random pin. Move ' +
          q.p[q.k + 'Jump'] +
          '% of the way towards it. Leave a dot. Repeat.',
        q.k === 'star'
          ? 'Each tip has a second pin tucked between it and the next tip. Pull the inner pins towards the centre.'
          : q.k === 'whirl'
            ? 'Before each hop, rotate the old point around the centre. Change the sign of Spin. Which way do the arms curl?'
            : 'Try 3 corners at 50%. Now try 4. Where did the triangular holes go?',
        'On a page, trace a hop. The orange dot marks the landing in the default colours. Then turn tracing off and forbid repeats. Where do gaps appear?',
      ];
    },
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
