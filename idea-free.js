/* Idea: draw a line or a loop, and it weaves itself. Every stroke keeps its own weave, and what crosses is woven together.
   Source: the free drawing page of Kaleidozoo's first studio, with the same engine (src/studio/objects.js). */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    need = (f, n) => (node ? require('../../studio/' + f) : root[n]);
  const K = node ? (require('../../studio/render.js'), require('../../studio/engine.js')) : root.Knot,
    SH = need('objects.js', 'Shapes'),
    ST = need('stamps.js', 'Stamps'),
    SF = need('surface.js', 'Surface'),
    P3 = need('paint.js', 'Paint'),
    PR = need('prints.js', 'Prints'),
    LINE = need('instruments.js', 'Instruments').INS.splines,
    LD = node ? require('../lead.js') : root.Lead;
  const { min, max, hypot, cos, sin, PI, round } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  const BRUSHES = [
      // fair and the ones that start with n are lines of so many strands; the others fill what the hand goes round
      ['n1', 'Cord'],
      ['fair', 'Smooth'],
      ['n2', 'Twist'],
      ['n4', 'Braid'],
      ['n6', 'Wide braid'],
      ['n8', 'Broad braid'],
      ['free', 'Knotwork'],
      ['sq', 'Square'],
      ['dia', 'Diagonal'],
      ['tri', 'Three-way'],
      ['hexa', 'Honeycomb'],
      ['ring', 'Radial'],
      ['basket', 'Basket'],
      ['kagome', 'Kagome'],
      ['star6', 'Stars 6'],
      ['star8', 'Stars 8'],
      ['star12', 'Stars 12'],
      ['rosette', 'Rosettes'],
      ['spiral', 'Spiral'],
      ['maze', 'Maze'],
      ['hyp', 'Curved net'],
      ['hole', 'Cut out'],
    ],
    MOST = 40,
    DOTS = 200;
  const loop = (n, f) => Array.from({ length: n }, (_, i) => f((i * 2 * PI) / n).map(v => round(v * 10) / 10)),
    stamp = (k, x, y, r) => ST.at(k, [x, y], r).map(p => p.map(v => round(v * 10) / 10)),
    on = (b, pts, c = 0) => ({ b, c, shut: true, pts });
  const STARTS = {
    rings: () => [-1, 1].map(s => on('n4', loop(14, a => [s * 78 + 150 * cos(a), 150 * sin(a)]))),
    bow: () => [on('n4', loop(20, a => [230 * sin(a), 165 * sin(2 * a)]))],
    heart: () => [on('free', stamp('heart', 0, 0, 235)), on('n2', loop(16, a => [262 * cos(a), 262 * sin(a)]), 2)],
    patch: () => [
      on('kagome', stamp('hexagon', -110, -110, 150)),
      on('star8', stamp('square', 120, -115, 135)),
      on('hyp', stamp('circle', -115, 125, 135)),
      on('spiral', stamp('drop', 125, 125, 145)),
    ],
    bloom: () => [on('n4', [[0, -40], [62, -140], [40, -245], [-40, -245], [-62, -140]])],
  };

  const strands = b => (b == 'fair' ? 1 : /^n\d$/.test(b) ? +b[1] : 0); // 0: it fills
  // Smooth keeps a few points of the line, more where it turns more, and lays the fairest curve through them
  function points(s) {
    if (s.b != 'fair') return s.pts;
    const P = K.outline({ pts: s.pts, closed: s.shut }),
      turn = P.reduce((t, p, i) => {
        if (!i || i > P.length - 2) return t;
        const [a, b] = [P[i - 1], P[i + 1]],
          u = [p[0] - a[0], p[1] - a[1]],
          v = [b[0] - p[0], b[1] - p[1]];
        return t + Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
      }, 0),
      few = (L, n) => Array.from({ length: n }, (_, i) => L[round((i * (L.length - 1)) / (s.shut ? n : n - 1))]),
      n = min(P.length, clamp(round(turn / 0.9), s.shut ? 5 : 4, 16)),
      line = LINE.build(LINE.clean({ pts: few(P, n), closed: s.shut, al: -1 })).path.map(v => v.p.slice(0, 2));
    return line.length < 3 ? s.pts : few(line, min(line.length, 8 * n));
  }
  function weave(q, look) {
    const L = idea.strokes(q),
      cell = q.p.size,
      n = q.k == 'bloom' && q.p.sym == 1 ? 6 : q.p.sym;
    const o = L.map((s, i) => {
      const line = strands(s.b),
        base = {
          id: i + 1,
          kind: 'pen',
          mode: line ? 'line' : s.b == 'hole' ? 'hole' : 'area',
          n: line || 4,
          pat: line || s.b == 'hole' ? 'sq' : s.b,
          lay: 1,
          order: 40,
          pq: '4,5',
          closed: !!s.shut,
          pts: points(s),
          sym: n,
          mir: q.p.mir,
          cell: 0,
          col: '',
          ang: 0,
          rot: 0,
          tone: i,
          fit: true,
        };
      if (line) return base.n > 1 ? { ...base, top: true } : s.shut ? base : { ...base, loose: true };
      const wide = s.shut && !SH.thin(s.pts) ? Math.sqrt(SH.room(base)) : 0;
      if (wide > 2.2 * cell) return base;
      if (wide > 26) return { ...base, cell: clamp(wide / 3.4, 12, cell) }; // a small loop is woven finer
      return { ...base, kind: 'paint', r: 1.7 * cell }; // a line with a filling becomes a band
    });
    const g = SH.weave({
      cell,
      gaps: q.p.gaps,
      seed: q.seed,
      single: q.p.single,
      point: 50,
      tip: true,
      walls: (q.cuts ? q.cuts.at : []).map(([x, y, s]) => ({ x, y, s: s && 3 - s })),
      o,
    });
    const own = by => (L[by - 1] && L[by - 1].c ? look.st.colors[(L[by - 1].c - 1) % look.st.colors.length] : null);
    for (const z of g.parts) for (const s of z.knot.strands) s.ink = own(s.by);
    return { g, own };
  }

  const idea = {
    id: 'free',
    name: 'Draw a knot',
    born: 'Your own lines weave themselves',
    by: 'Kaleidozoo',
    source: 'the first studio of this page',
    colours: 'Peacock',
    near: 'knot',
    dice: true,
    ribbon: true,
    draws: true,
    apart: true,
    cutting: true,
    lesson: 'From graph to knot',
    BRUSHES,
    strands,
    kinds: [
      ['rings', 'Two rings'],
      ['bow', 'Bow'],
      ['heart', 'Heart'],
      ['patch', 'Patchwork'],
      ['bloom', 'Flower'],
    ],
    knobs: [
      { k: 'size', label: 'Size', a: 18, b: 90, step: 1, d: 34 },
      { k: 'sym', label: 'Repeat round the middle', a: 1, b: 12, step: 1, d: 1, unit: '×' },
      { k: 'gaps', label: 'Openings', a: 0, b: 100, step: 1, d: 0, unit: '%' },
    ],
    more: [
      { k: 'mir', label: 'Mirror left to right', ck: 1, d: false },
      { k: 'single', label: 'Join it all into one strand', ck: 1, d: false },
    ],
    // what was drawn, or the drawing that a kind begins with
    strokes: q => q.ink || STARTS[q.k](),
    // one stroke from a file, or nothing
    cleanStroke(s) {
      if (!s || !Array.isArray(s.pts)) return null;
      const pts = s.pts
        .slice(0, DOTS)
        .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(p => [+clamp(p[0], -2500, 2500).toFixed(1), +clamp(p[1], -2500, 2500).toFixed(1), ...(p[2] ? [1] : [])]);
      return pts.length < 2
        ? null
        : {
            b: BRUSHES.some(b => b[0] == s.b) ? s.b : 'n4',
            c: clamp(round(+s.c || 0), 0, 6),
            shut: !!s.shut && pts.length > 2,
            pts,
          };
    },
    // the line of a hand -> a stroke with as few points as it needs
    stroke(L, b) {
      const long = L.reduce((s, p, i) => (i ? s + hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0);
      if (long < 24) return null;
      const f = K.fit(L.map(p => [p[0], p[1]]));
      const shut = f.closed || hypot(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]) < 0.12 * long;
      return this.cleanStroke({ b, c: 0, shut, pts: f.pts });
    },
    // the stroke that lies under a finger, the topmost first; -1: none
    under(q, at, near) {
      const L = this.strokes(q);
      for (let i = L.length; i--;) {
        const s = L[i],
          line = strands(s.b),
          P = K.outline({ pts: points(s), closed: s.shut }),
          reach = near + (line ? (line / 4 + 0.3) * q.p.size : 0);
        let inside = false,
          d = 1e9;
        for (let j = 0; j < P.length; j++) {
          const a = P[j],
            e = P[(j + 1) % P.length];
          if (!s.shut && j == P.length - 1) break;
          const u = e[0] - a[0],
            v = e[1] - a[1],
            t = clamp(((at[0] - a[0]) * u + (at[1] - a[1]) * v) / (u * u + v * v || 1), 0, 1);
          d = min(d, hypot(a[0] + u * t - at[0], a[1] + v * t - at[1]));
          if (a[1] > at[1] != e[1] > at[1] && at[0] < a[0] + ((at[1] - a[1]) / v) * u) inside = !inside;
        }
        if (d < reach || (!line && s.shut && inside)) return i;
      }
      return -1;
    },
    MOST,
    gen(q, R, look) {
      const L = this.strokes(q);
      if (!L.length) return { layers: [], clip: true, rule: [], facts: [] };
      const { g, own } = weave(q, look),
        layers = [],
        // an example is made to fit a shape. What a hand drew stays where it was drawn
        far = q.k == 'patch' ? 365 : 300,
        at = R.page || q.ink ? undefined : LD.circles(R, 0.24).map(([x, y, d]) => [x, y, d / far]);
      for (const b of g.bent) {
        const c = own(b.by),
          dye = c ? [c] : look.st.colors,
          hole = look.st.hollow,
          st = { ...look.st, colors: hole ? [hole] : dye, ink: hole ? PR.tint(dye[0]) : look.st.ink },
          z = b.g || b,
          P = P3.bands(q.p.single ? z.strands : SF.split(z.strands).map((s, i) => ({ ...s, ci: i })), st, z.unit);
        // ponytail: a cord over a curved net leaves no gap in it, only its outline
        layers.push({
          at,
          art: {
            paint(x, u) {
              x.save();
              for (const h of b.hide || []) x.clip(K.veiled(h), 'evenodd');
              P3.paintBands(x, P, u < 1 ? P3.spread(P, u, true) : null, hypot(x.getTransform().a, x.getTransform().b));
              x.restore();
            },
            svg: ground =>
              (b.hide || []).reduce(
                (s, h, i) =>
                  `<clipPath id="h${i}"><path clip-rule="evenodd" d="${K.shade(h)}"/></clipPath><g clip-path="url(#h${i})">${s}</g>`,
                P3.svgBands(P, ground),
              ),
          },
        });
      }
      if (g.parts.length)
        layers.push({ at, plan: K.stack(g.parts.map(z => K.under(K.plan(z.knot, z.cell, look.st), z.hide, z.halo))) });
      const V = g.knot.graph.V,
        end = i => (V[i].p || (Array.isArray(V[i]) ? V[i] : [V[i].x, V[i].y])).slice(0, 2);
      return {
        layers,
        clip: !at,
        spots: at ? undefined : g.knot.graph.E.filter(e => !e.ghost).map(e => ({
          p: (e.w || e.m).slice(0, 2),
          at: e.m.slice(0, 2),
          s: e.s && 3 - e.s,
          a: end(e.a),
          b: end(e.b),
        })),
        rule: at ? [] : L.map(s => ({ L: K.outline({ pts: points(s), closed: s.shut }), closed: s.shut })),
        facts: [
          ['Strands', String(g.count[0])],
          ['Crossings', String(g.count[1])],
        ],
      };
    },
    how: () => [
      'A line gets a ladder of small cells along it, and a loop gets a net. Every edge of them carries one crossing, and the strands go over, under, over.',
      'Smooth keeps a few points of your line and lays the fairest curve through them.',
      'Lines that meet are woven into each other. Scissors cut a crossing, and the strands find another way.',
    ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
