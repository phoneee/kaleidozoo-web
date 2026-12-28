/* A moving chord sampled on a numbered ring.
   https://mathworld.wolfram.com/Epicycloid.html
   Petals use a positive radial offset inspired by https://mathworld.wolfram.com/RoseCurve.html */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports;
  const G = node ? require('../region.js') : root.Region;
  const { PI, cos, sin, min, max, floor, ceil, abs } = Math;

  // t: a moment, 0 to 1, in which the table slides to the next number and back
  function plan(q, t = 0) {
    const { pins, shift } = q.p,
      times = q.p.times + (1 - cos(2 * PI * t)) / 2;
    const speed = q.k === 'orbit' ? -times : times;
    // Move by a whole number of pins. Even a negative speed wraps into the same ring.
    return Array.from({ length: pins }, (_, i) => (((speed * i + shift) % pins) + pins) % pins);
  }

  const idea = {
    id: 'chords',
    name: 'String flowers',
    born: 'Turn a times table into curves with straight threads.',
    by: 'Kaleidozoo',
    source: 'Moving chords and epicycloids · https://mathworld.wolfram.com/Epicycloid.html',
    colours: 'Midnight',
    kinds: [
      ['circle', 'One ring'],
      ['petals', 'Petals'],
      ['orbit', 'Counterspin'],
    ],
    knobs: [
      { k: 'times', label: 'Multiply by', a: 2, b: 15, step: 1, d: 3 },
      { k: 'pins', label: 'Pins', a: 24, b: 240, step: 1, d: 144 },
      { k: 'shift', label: 'Shift by', a: 0, b: 23, step: 1, d: 0 },
    ],
    extra: {
      petals: [{ k: 'lobes', label: 'Petals', a: 3, b: 12, step: 1, d: 5 }],
      orbit: [{ k: 'inner', label: 'Inner radius', a: 0.15, b: 0.95, step: 0.05, d: 0.68 }],
    },
    more: [{ k: 'thread', label: 'Thread width', a: 0.5, b: 3, step: 0.1, d: 1.4 }],
    live: 'Slide to the next table',
    gen(q, R, look) {
      const { pins, lobes, inner, thread } = q.p,
        targets = plan(q, look?.t),
        orbit = q.k === 'orbit',
        [x0, y0, x1, y1] = R.box,
        w = x1 - x0,
        h = y1 - y0,
        cx = (x0 + x1) / 2,
        cy = (y0 + y1) / 2,
        items = [],
        rule = [];
      // Small shapes need a field of flowers. Keep the thread count independent
      // of the stroke thickness so changing the word preserves the arithmetic.
      const r = R.page ? min(w, h) * 0.46 : max(G.girth(R) * 1.45, max(w, h) / 11);
      const point = i => {
        const a = (2 * PI * i) / pins;
        const radius = q.k === 'petals' ? r * (0.8 + 0.2 * cos(lobes * a)) : r;
        return [radius * sin(a), -radius * cos(a)];
      };
      function flower(x, y) {
        const pin = (i, scale) => {
          const p = point(i);
          return [x + p[0] * scale, y + p[1] * scale];
        };
        for (let i = 0; i < pins; i++) {
          const j = targets[i];
          if (!orbit && i === j) continue;
          const L = [pin(i, 1), pin(j, orbit ? inner : 1)];
          const span = min(abs(j - i), pins - abs(j - i)) / pins;
          items.push({ L, w: thread * max(R.page ? 0.34 : 0.64, r / 245), c: 1 + min(3, floor(8 * span)) });
          if (i >= 1 && i <= 5) rule.push({ L }, { dot: L[0] }, { dot: L[1] });
        }
      }
      if (R.page) flower(cx, cy);
      else {
        const dx = r * 1.8,
          dy = r * 1.55;
        for (let j = -ceil(h / (2 * dy)); j <= ceil(h / (2 * dy)); j++)
          for (let i = -ceil(w / (2 * dx)); i <= ceil(w / (2 * dx)); i++) {
            const x = cx + dx * (i + (j % 2) / 2),
              y = cy + j * dy;
            // A flower centred outside the sampled mask can still reach a thin letter.
            if (x + r >= x0 && x - r <= x1 && y + r >= y0 && y - r <= y1) flower(x, y);
          }
      }
      const used = new Set(targets).size;
      return {
        layers: [{ items }],
        clip: true,
        rule,
        ruleName: 'threads from pins 1–5',
        facts: [
          ['Target pins', used + ' of ' + pins],
          ['Starts per used pin', String(pins / used)],
        ],
      };
    },
    how(q) {
      const t = plan(q);
      return [
        'Number the pins from zero. Multiply each number by ' +
          q.p.times +
          (q.k === 'orbit' ? ' and count backwards on the inner ring' : '') +
          (q.p.shift ? ', then move forward by ' + q.p.shift : '') +
          '. Wrap around the ring. Pin 5 goes to ' +
          t[5] +
          '.',
        q.k === 'petals'
          ? 'The pins move in and out as you go round. The same numbers now trace petals.'
          : q.k === 'orbit'
            ? 'Shrink the inner ring. Which spaces fill up first?'
            : 'Every thread is straight. Try multiplying by 2, then 3, then 4. How many points form on the inner curve?',
        'Try 3 with 144 pins, then 145. Can you predict which pins get a thread? A pin joined to itself leaves no line.',
      ];
    },
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
