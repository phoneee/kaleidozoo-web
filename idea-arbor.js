/* A 2D space colonization tree fed by a sunflower spiral.
   Runions, Lane & Prusinkiewicz (2007), https://algorithmicbotany.org/papers/colonization.egwnp2007.html */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports;
  const { sin, cos, PI, min, max, floor, round, sqrt, hypot, atan2 } = Math;
  const TAU = 2 * PI;
  function garden(q, R) {
    const [x0, y0, x1, y1] = R.box,
      w = x1 - x0,
      h = y1 - y0,
      cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    const unit = (R.page ? min(w, h) : max(w, h)) / 600;
    const seeds = [],
      nodes = [],
      count = round(q.p.seeds),
      angle = ((q.p.turns === 'free' ? q.p.angle : Number(q.p.turns)) * PI) / 180;
    function add(x, y, parent = -1, age = 0) {
      nodes.push({ x, y, parent, age, load: 0 });
    }
    // For a word, start inside each occupied patch. A root on one stroke
    // cannot grow across the air into another letter.
    if (!R.page) {
      // Independent strokes can share the same patch. Keep a separate
      // deepest root for each connected component in it.
      const spacing = unit * { tree: 105, sun: 135, leaf: 65 }[q.k];
      const seen = new Uint8Array(R.D.length);
      const todo = [];
      function visit(i) {
        if (!seen[i] && R.D[i] > 0) {
          seen[i] = 1;
          todo.push(i);
        }
      }
      for (let start = 0; start < R.D.length; start++) {
        if (seen[start] || R.D[start] <= 0) continue;
        const cells = new Map();
        visit(start);
        while (todo.length) {
          const i = todo.pop(),
            col = i % R.w,
            row = floor(i / R.w);
          if (col) visit(i - 1);
          if (row) visit(i - R.w);
          if (col + 1 < R.w) visit(i + 1);
          if (row + 1 < R.h) visit(i + R.w);
          else continue;
          if (col + 1 === R.w) continue;
          const x = R.x0 + col * R.step,
            y = R.y0 + row * R.step;
          const key = floor((x - x0) / spacing) + 16 * floor((y - y0) / spacing);
          const prev = cells.get(key);
          if (prev == null || R.D[i] > R.D[prev] || (R.D[i] === R.D[prev] && i < prev)) cells.set(key, i);
        }
        for (const i of cells.values()) add(R.x0 + (i % R.w) * R.step, R.y0 + floor(i / R.w) * R.step);
      }
    } else if (q.k === 'sun') add(cx, cy);
    else {
      const n = q.k === 'leaf' ? 52 : 15;
      for (let i = 0; i <= n; i++) {
        const y = 266 - i * 8;
        add(cx + (q.k === 'leaf' ? 24 * sin(y / 85) : 0) * unit, cy + y * unit, i - 1);
      }
    }
    const total = R.page ? count : count * 4;
    for (let i = 0; i < total; i++) {
      const a = i * angle - PI / 2,
        r = sqrt((i + 0.5) / total);
      let x = cos(a) * r,
        y = sin(a) * r;
      if (!R.page) {
        const u = cx + x * w * 0.71,
          v = cy + y * h * 0.71;
        if (R.d(u, v) > 0) seeds.push({ x: u, y: v });
        continue;
      }
      if (q.k === 'sun') {
        x *= 250;
        y *= 250;
      }
      if (q.k === 'tree') {
        x *= 246;
        y = y * 204 - 49;
      }
      if (q.k === 'leaf') {
        x = x * 163 * (1 - 0.56 * y * y) + 24 * sin((y * 223 - 25) / 85);
        y = y * 223 - 25;
      }
      seeds.push({ x: cx + x * unit, y: cy + y * unit });
    }
    return { seeds, nodes, unit };
  }
  // Check the entire line, even when both endpoints are in the mask.
  function visible(R, a, b, d) {
    if (R.page) return true;
    const n = Math.ceil(d / (R.step * 0.5));
    for (let i = 1; i <= n; i++) if (R.d(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n) <= 0) return false;
    return true;
  }
  function grow(q, R) {
    const { nodes, seeds, unit } = garden(q, R);
    const step = unit * (R.page ? 8 : 5),
      reach = q.p.reach * unit,
      clear = q.p.clear * unit * (R.page ? 1 : 0.66);
    // Existing nodes never move. Only new nodes can beat a seed's nearest neighbour.
    let first = 0;
    function assign() {
      for (const seed of seeds) {
        if (seed.done) continue;
        for (let i = first; i < nodes.length; i++) {
          const p = nodes[i],
            dx = seed.x - p.x,
            dy = seed.y - p.y,
            d2 = dx * dx + dy * dy;
          if (d2 > reach * reach || d2 >= (seed.best ?? Infinity)) continue;
          if (!visible(R, p, seed, sqrt(d2))) continue;
          seed.near = i;
          seed.best = d2;
          if (d2 <= clear * clear) {
            seed.done = true;
            break;
          }
        }
      }
      first = nodes.length;
    }
    assign();
    // On sparse spokes the trunk may start below every attraction zone.
    // Grow straight towards the crown until the first seed can pull.
    if (R.page && q.k === 'tree') {
      while (nodes.length < 40 && !seeds.some(s => !s.done && s.near != null)) {
        const tip = nodes.at(-1);
        nodes.push({ x: tip.x, y: tip.y - step, parent: nodes.length - 1, age: 0, load: 0 });
        assign();
      }
    }
    for (let age = 1; age <= round(q.p.age); age++) {
      const sums = new Map();
      for (const s of seeds) {
        if (s.done || s.near == null) continue;
        const p = nodes[s.near],
          d = sqrt(s.best);
        if (!sums.has(s.near)) sums.set(s.near, [0, 0, s]);
        const v = sums.get(s.near);
        v[0] += (s.x - p.x) / d;
        v[1] += (s.y - p.y) / d;
      }
      for (const [parent, [dx, dy, target]] of sums) {
        const p = nodes[parent],
          len = hypot(dx, dy);
        const child = { x: p.x + (step * dx) / (len || 1), y: p.y + (step * dy) / (len || 1), parent, age, load: 0 };
        // A symmetric vote or a blocked direction can stall a fork. In
        // that case follow its first reachable seed instead.
        const blocked = () =>
          !visible(R, p, child, step) ||
          nodes.some(n => (n.x - child.x) ** 2 + (n.y - child.y) ** 2 < (step * 0.35) ** 2);
        if (len < 1e-8 || blocked()) {
          child.x = p.x + (step * (target.x - p.x)) / sqrt(target.best);
          child.y = p.y + (step * (target.y - p.y)) / sqrt(target.best);
          if (blocked()) continue;
        }
        nodes.push(child);
      }
      if (first === nodes.length) break;
      assign();
    }
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (n.parent >= 0) nodes[n.parent].load += max(1, n.load);
    }
    return { seeds, nodes, unit };
  }
  function leaf(x, y, a, length, width) {
    const u = cos(a),
      v = sin(a);
    return Array.from({ length: 14 }, (_, i) => {
      const t = (i * TAU) / 14,
        s = length * (1 - cos(t)) * 0.5,
        b = width * sin(t) * (0.7 - 0.3 * cos(t));
      return [x + s * u - b * v, y + s * v + b * u];
    });
  }
  function gen(q, R) {
    const { nodes, seeds, unit } = grow(q, R);
    const stems = [],
      leaves = [],
      dots = [],
      rule = [];
    for (const s of seeds) {
      if (q.p.show && !s.done)
        dots.push({
          L: [
            [s.x, s.y],
            [s.x + 0.1, s.y],
          ],
          w: unit * 4,
          c: 4,
        });
      rule.push({ dot: [s.x, s.y] });
    }
    nodes.forEach((n, i) => {
      const p = nodes[n.parent];
      if (p)
        stems.push({
          L: [
            [p.x, p.y],
            [n.x, n.y],
          ],
          w: unit * (1 + 1.4 * sqrt(max(1, n.load))),
          c: 1,
        });
      if (n.load) return;
      const a = p ? atan2(n.y - p.y, n.x - p.x) : 0;
      const length = unit * q.p.size * (R.page ? 1 : 0.67);
      for (const side of [-1, 1])
        leaves.push({ P: [leaf(n.x, n.y, a + side * 0.58, length, length * 0.25)], c: side < 0 ? 3 : 4 });
      leaves.push({
        L: [
          [n.x, n.y],
          [n.x + 0.1, n.y],
        ],
        w: length * 0.45,
        c: 2,
      });
    });
    return {
      layers: [{ items: [...dots, ...stems, ...leaves] }],
      rule,
      ruleName: 'seed positions',
      clip: true,
      facts: [
        ['Seeds reached', seeds.filter(s => s.done).length + ' of ' + seeds.length],
        ['Growing tips', String(nodes.filter(n => !n.load).length)],
      ],
    };
  }
  const knob = (k, label, a, b, d, step = 1, unit = '') => ({ k, label, a, b, d, step, unit });
  const idea = {
    id: 'arbor',
    name: 'Seed gardens',
    born: 'Grow branching paths towards sunflower seeds.',
    colours: 'Midnight',
    by: 'Kaleidozoo',
    source: 'Runions, Lane and Prusinkiewicz, 2007 · https://algorithmicbotany.org/papers/colonization.egwnp2007.html',
    kinds: [
      ['tree', 'Canopy'],
      ['sun', 'Sunburst'],
      ['leaf', 'Leaf veins'],
    ],
    knobs: [
      {
        k: 'turns',
        label: 'How many rays of seeds?',
        list: [
          ['120', '120°'],
          ['144', '144°'],
          ['137.5', '137.5°'],
          ['free', 'Free'],
        ],
        d: 'free',
      },
      { ...knob('angle', 'Seed angle', 90, 150, 137.5, 0.05, '°'), when: q => q.p.turns === 'free' },
      knob('age', 'Growth', 1, 90, 68),
      knob('reach', 'Reach', 36, 145, 82),
    ],
    more: [
      { ...knob('clear', 'Stop distance', 9, 30, 14), shown: true },
      { ...knob('seeds', 'Seeds', 60, 660, 420, 10), shown: true },
      { k: 'show', label: 'Show waiting seeds', ck: 1, d: true, shown: true },
      knob('size', 'Leaf size', 6, 24, 16),
    ],
    parts: { grow, garden },
    gen,
    how: () => [
      'Each seed pulls its closest branch within reach. A branch grows a step in the combined direction. Nearby seeds stop pulling. If growth stalls, increase Reach or reduce Stop distance.',
      'Turn Growth down to 1. Try seed angles of 120°, 144° and 137.5°. Predict where the branches will split before you grow them.',
      'Keep the seeds still. If you increase the stop distance, will the tree need more tips or fewer?',
    ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
