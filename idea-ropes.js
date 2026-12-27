/* Idea: a few waves added together make a rope that crosses itself, in a ring or round a wheel.
   Source: the Ropes tool of Kaleidozoo's first studio, with the same engine (src/studio/instruments.js, curves.js). */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    need = (f, n) => (node ? require('../../studio/' + f) : root[n]);
  const I = need('instruments.js', 'Instruments').INS.ropes,
    K = node ? (require('../../studio/render.js'), require('../../studio/engine.js')) : root.Knot,
    LD = node ? require('../lead.js') : root.Lead;
  const { min, max, hypot } = Math,
    num = (k, label, a, b, step, d, unit = '') => ({ k, label, a, b, step, d, unit });
  const PRE = Object.fromEntries(I.presets.map(([n, d]) => [n, d])),
    KINDS = [
      ['ring', 'Linked ring', 'Interlocked ring'],
      ['two', 'Two ropes', 'Two linked ropes'],
      ['chain', 'Chain', 'Chained ring'],
      ['braid', 'Braided', 'Braided ropes'],
      ['beads', 'Beads', 'Knots on a string'],
      ['nine', 'Woven wheel', 'Nine-fold weave'],
      ['ovals', 'Turning ovals', 'Four turning ovals'],
      ['sails', 'Sails', 'Seven sails'],
      ['whirl', 'Whirl', 'Five-fold whirl'],
    ],
    of = k => PRE[KINDS.find(z => z[0] == k)[2]],
    gcd = (a, b) => (b ? gcd(b, a % b) : a);
  // the same seed gives the same waves
  const dice = s => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const kept = new Map(),
    chance = (k, seed, d) => {
      // finding good waves takes a moment, so a slider must not look for them again
      const id = k + seed;
      if (!kept.has(id)) {
        if (kept.size > 20) kept.clear();
        kept.set(id, I.surprise(d, dice(seed), 60));
      }
      return kept.get(id);
    };
  const recipe = (q, ring) => {
    const wheel = of(q.k).kind == 'rosette';
    let d = I.clean({ ...I.fresh(), kind: wheel ? 'rosette' : 'frieze', ...of(q.k) });
    if (q.seed > 1) d = I.clean({ ...d, ...chance(q.k, q.seed, d) });
    if (wheel) {
      if (q.p.fold) d.p = q.p.fold;
      while (gcd(d.m, d.p) > 1 || d.m >= d.p) d.m = (d.m % d.p) + 1;
      d.wheels = d.wheels.map((w, i) => (i ? { ...w, a: min(1, w.a * q.p.swing) } : w));
    } else {
      d.reps = ring ? max(8, q.p.reps) : q.p.reps;
      if (ring) d.bend = true; // in a shape a border closes into a ring
      d.y = d.y.map(([n, s, c]) => [n, s * q.p.swing, c * q.p.swing]);
    }
    return I.clean(d);
  };
  const extra = {};
  for (const [k] of KINDS) {
    const d = of(k);
    extra[k] =
      d.kind == 'rosette'
        ? [num('fold', 'Times round', 3, 12, 1, d.p)]
        : [num('reps', 'Repeats', 3, 18, 1, d.reps)];
  }
  const idea = {
    id: 'ropes',
    name: 'Ropes from waves',
    born: 'Waves add up to a rope that crosses itself',
    by: 'Kaleidozoo',
    source: 'the first studio of this page',
    colours: 'Brick',
    near: 'braid',
    dice: true,
    ribbon: true,
    apart: true,
    kinds: KINDS.map(([k, t]) => [k, t]),
    knobs: [num('swing', 'Swing', 0.4, 1.5, 0.01, 1), num('fat', 'Ribbon', 50, 200, 1, 150, '%')],
    extra,
    gen(q, R, look) {
      const s = I.build(recipe(q, !R.page)),
        P = K.plan(s.knot, s.cell, { ...look.st, w: min(0.7, (look.st.w * q.p.fat) / 100) }),
        b = P.box,
        w = b[2] - b[0],
        h = b[3] - b[1],
        m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        z = R.box,
        put = ([x, y, k]) => [x - m[0] * k, y - m[1] * k, k];
      let at;
      if (R.page) at = [[(z[0] + z[2]) / 2, (z[1] + z[3]) / 2, min((z[2] - z[0]) / w, (z[3] - z[1]) / h) * 0.94]];
      else {
        const far = max(...s.knot.strands.flatMap(t => t.pts.map(p => hypot(p[0] - m[0], p[1] - m[1])))) + w * 0.04;
        at = LD.circles(R, 0.24).map(([x, y, d]) => [x, y, d / far]);
      }
      return {
        layers: [{ plan: P, at: at.map(put) }],
        clip: false,
        rule: [],
        facts: [
          ['Strands', String(s.count[0])],
          ['Crossings', String(s.count[1])],
        ],
      };
    },
    how: q =>
      of(q.k).kind == 'rosette'
        ? [
            'A small wheel rolls on a larger one, and a third on that. A pen on the last wheel draws the rope.',
            'The wheels turn at speeds that fit together, so the drawing comes back to itself after a part of a turn.',
          ]
        : [
            'Add two waves that go sideways to two waves that go up and down. The line runs back over itself, and where it crosses it goes over, then under.',
            'Some waves keep a mirror or a half-turn, and others break it. That is how the border gets its symmetry.',
          ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
