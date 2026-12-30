/* Patterns that repeat: the 17 ways in which a figure can cover the plane by turning, mirroring and sliding, and cloths that everybody knows.
   A repeat is { a, b: the two steps, items: what lies in one cell }; an item is { P: [rings], c } or { L: points, w, c, closed }. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    K = node ? require('../studio/engine.js') : root.Knot;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI } = Math,
    TAU = 2 * PI,
    H3 = sqrt(3) / 2;
  const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i)),
    shift = (P, x, y) => P.map(p => [p[0] + x, p[1] + y]),
    turn = (P, a, x = 0, y = 0, k = 1) =>
      P.map(p => [x + k * (p[0] * cos(a) - p[1] * sin(a)), y + k * (p[0] * sin(a) + p[1] * cos(a))]);

  /* ---------- the 17 groups: the shape of a cell, and the moves in cell coordinates [a b c d x y]: (u, v) -> (au + bv + x, cu + dv + y) ---------- */
  const I = [1, 0, 0, 1, 0, 0],
    h = 0.5,
    T2 = [-1, 0, 0, -1, 0, 0],
    F4 = [I, T2, [0, -1, 1, 0, 0, 0], [0, 1, -1, 0, 0, 0]],
    F3 = [I, [0, -1, 1, -1, 0, 0], [-1, 1, -1, 0, 0, 0]],
    F6 = [...F3, T2, [0, 1, -1, 1, 0, 0], [1, -1, 1, 0, 0, 0]],
    M3 = [
      [0, -1, -1, 0, 0, 0],
      [-1, 1, 0, 1, 0, 0],
      [1, 0, 1, -1, 0, 0],
    ],
    N3 = [
      [0, 1, 1, 0, 0, 0],
      [1, -1, 0, -1, 0, 0],
      [-1, 0, -1, 1, 0, 0],
    ],
    mid = L => [...L, ...L.map(m => [m[0], m[1], m[2], m[3], m[4] + h, m[5] + h])];
  const CELL = {
    slant: [
      [1, 0],
      [0.3, 0.9],
    ],
    rect: [
      [1, 0],
      [0, 0.78],
    ],
    long: [
      [1, 0],
      [0, 0.62],
    ],
    diam: [
      [1, 0],
      [0, 1.24],
    ],
    square: [
      [1, 0],
      [0, 1],
    ],
    hex: [
      [1, 0],
      [-h, H3],
    ],
  };
  const GROUPS = [
    // name, cell, moves, what a visitor sees
    ['p1', 'slant', [I], 'It only slides', 'Slide'],
    ['p2', 'slant', [I, T2], 'Half-turns', 'Half-turn'],
    ['pm', 'rect', [I, [-1, 0, 0, 1, 0, 0]], 'Mirrors side by side', 'Mirror'],
    ['pg', 'rect', [I, [-1, 0, 0, 1, 0, h]], 'Footsteps: a slide with a mirror', 'Footsteps'],
    ['cm', 'diam', mid([I, [-1, 0, 0, 1, 0, 0]]), 'Mirrors with footsteps between', 'Offset mirror'],
    ['pmm', 'rect', [I, T2, [-1, 0, 0, 1, 0, 0], [1, 0, 0, -1, 0, 0]], 'Mirrors both ways', 'Two mirrors'],
    [
      'pmg',
      'rect',
      [I, T2, [-1, 0, 0, 1, h, 0], [1, 0, 0, -1, h, 0]],
      'Mirrors one way, half-turns between',
      'Mirror and turn',
    ],
    ['pgg', 'rect', [I, T2, [-1, 0, 0, 1, h, h], [1, 0, 0, -1, h, h]], 'Footsteps both ways', 'Double steps'],
    [
      'cmm',
      'diam',
      mid([I, T2, [-1, 0, 0, 1, 0, 0], [1, 0, 0, -1, 0, 0]]),
      'Mirrors both ways, like bricks',
      'Brick mirrors',
    ],
    ['p4', 'square', F4, 'Quarter-turns', 'Pinwheel'],
    [
      'p4m',
      'square',
      [...F4, [-1, 0, 0, 1, 0, 0], [1, 0, 0, -1, 0, 0], [0, 1, 1, 0, 0, 0], [0, -1, -1, 0, 0, 0]],
      'Quarter-turns and mirrors through them',
      'Square flower',
    ],
    [
      'p4g',
      'square',
      [...F4, [-1, 0, 0, 1, h, h], [1, 0, 0, -1, h, h], [0, 1, 1, 0, h, h], [0, -1, -1, 0, h, h]],
      'Quarter-turns with mirrors beside them',
      'Windmill',
    ],
    ['p3', 'hex', F3, 'Third-turns', 'Three-way'],
    ['p3m1', 'hex', [...F3, ...M3], 'Third-turns, every one on a mirror', 'Three mirrors'],
    ['p31m', 'hex', [...F3, ...N3], 'Third-turns, some beside the mirrors', 'Triangle star'],
    ['p6', 'hex', F6, 'Sixth-turns', 'Six-way spin'],
    ['p6m', 'hex', [...F6, ...M3, ...N3], 'Sixth-turns and mirrors, like a kaleidoscope', 'Kaleidoscope'],
  ];
  const byName = Object.fromEntries(GROUPS.map(g => [g[0], g]));
  function frameOf(name, size) {
    // the group in the plane: its steps, and its moves as [a b c d x y] in drawing units
    const [, cell, moves] = byName[name],
      [e, f] = CELL[cell],
      A = [e[0] * size, e[1] * size],
      B = [f[0] * size, f[1] * size],
      D = A[0] * B[1] - A[1] * B[0],
      inv = [B[1] / D, -B[0] / D, -A[1] / D, A[0] / D];
    return {
      a: A,
      b: B,
      cell,
      inv,
      moves: moves.map(([a, b, c, d, x, y]) => {
        const p = A[0] * a + B[0] * c,
          q = A[0] * b + B[0] * d,
          r = A[1] * a + B[1] * c,
          s = A[1] * b + B[1] * d;
        return [
          p * inv[0] + q * inv[2],
          p * inv[1] + q * inv[3],
          r * inv[0] + s * inv[2],
          r * inv[1] + s * inv[3],
          A[0] * x + B[0] * y,
          A[1] * x + B[1] * y,
        ];
      }),
    };
  }
  const move = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[4], m[2] * p[0] + m[3] * p[1] + m[5]],
    wrap = (F, p) => {
      const u = F.inv[0] * p[0] + F.inv[1] * p[1],
        v = F.inv[2] * p[0] + F.inv[3] * p[1],
        i = floor(u + 1e-9),
        j = floor(v + 1e-9);
      return [-i * F.a[0] - j * F.b[0], -i * F.a[1] - j * F.b[1]];
    };

  /* where the turns, mirrors and footsteps of a group lie, found from its moves */
  function signs(name, size) {
    const F = frameOf(name, size),
      turns = new Map(),
      lines = new Map(),
      key = (...v) => v.map(x => round(x * 20)).join(),
      near = p => {
        const w = wrap(F, p);
        return [p[0] + w[0], p[1] + w[1]];
      };
    for (const m of F.moves)
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const x = m[4] + i * F.a[0] + j * F.b[0],
            y = m[5] + i * F.a[1] + j * F.b[1],
            det = m[0] * m[3] - m[1] * m[2];
          if (det > 0) {
            const t = m[0] + m[3];
            if (t > 1.99) continue;
            const n = t < -1.5 ? 2 : t < -0.5 ? 3 : t < 0.5 ? 4 : 6,
              d = (1 - m[0]) * (1 - m[3]) - m[1] * m[2],
              p = [((1 - m[3]) * x + m[1] * y) / d, (m[2] * x + (1 - m[0]) * y) / d],
              q = near(p),
              k = key(...q);
            if (!(turns.get(k) || { n: 0 }).n || turns.get(k).n < n) turns.set(k, { p: q, n });
          } else {
            const g = atan2(m[2], m[0]) / 2,
              e = [cos(g), sin(g)],
              s = x * e[0] + y * e[1],
              off = (y * e[0] - x * e[1]) / 2,
              k = key((((g % PI) + PI) % PI) * size, off),
              q = { g, off, glide: abs(s) > size * 1e-3 ? abs(s) : 0 };
            const had = lines.get(k);
            if (!had || had.glide > q.glide) lines.set(k, q);
          }
        }
    return { F, turns: [...turns.values()], lines: [...lines.values()] };
  }

  /* ---------- small figures, one unit wide, each with the discs it needs around it ---------- */
  const drop = ring(26, t => {
    const r = 0.5 * (1 - sin(t));
    return [0.62 * r * cos(t) * 1.15, -0.5 + ((1 * (1 - sin(t))) / 2) * 1];
  });
  const FIG = {
    leaf: {
      P: [
        ...Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          return [-0.5 + t, -0.27 * sin(PI * t ** 0.8)];
        }),
        ...Array.from({ length: 9 }, (_, i) => {
          const t = 1 - (i + 1) / 10;
          return [-0.5 + t, 0.2 * sin(PI * t ** 1.2)];
        }),
      ],
      D: [
        [-0.3, -0.03, 0.15],
        [-0.08, -0.04, 0.24],
        [0.16, -0.03, 0.2],
        [0.38, 0, 0.11],
      ],
    },
    comma: {
      P: ring(34, (t, i) => {
        const u = i / 34,
          r = 0.27 * sin(PI * min(1, u < 0.5 ? 2 * u : 2 - 2 * u)) ** 0.8;
        return [0, 0, r, u];
      }).map((_, i) => {
        const n = 17,
          up = i < n,
          k = up ? i / (n - 1) : (34 - i) / n,
          a = -2.4 + 3.3 * k,
          R = 0.3,
          c = [R * cos(a), R * sin(a)],
          w = 0.235 * (1 - k) ** 0.62 + 0.004,
          s = up ? 1 : -1;
        return [c[0] + s * w * cos(a), c[1] + s * w * sin(a)];
      }),
      D: [
        [-0.2, -0.22, 0.24],
        [-0.02, -0.3, 0.19],
        [0.16, -0.25, 0.15],
        [0.27, -0.12, 0.12],
        [0.3, 0.05, 0.1],
        [0.25, 0.2, 0.07],
      ],
    },
    petal: {
      P: ring(28, t => {
        const c = cos(t),
          s = sin(t);
        return [0.5 * c, 0.3 * s * (1 - 0.45 * c)];
      }),
      D: [
        [-0.24, 0, 0.27],
        [0, 0, 0.3],
        [0.24, 0, 0.24],
        [0.4, 0, 0.13],
      ],
    },
    dot: { P: ring(20, t => [0.5 * cos(t), 0.5 * sin(t)]), D: [[0, 0, 0.5]] },
    moon: {
      P: [
        ...Array.from({ length: 17 }, (_, i) => {
          const a = -PI / 2 - 0.35 + (i / 16) * (PI + 0.7) + PI / 2 - PI / 2;
          return [0.46 * cos(a) - 0.1, 0.46 * sin(a)];
        }),
        ...Array.from({ length: 13 }, (_, i) => {
          const a = 1.32 - ((i + 0.5) / 13) * 2.64;
          return [0.36 * cos(a) - 0.27, 0.4 * sin(a)];
        }),
      ],
      D: [
        [0.24, 0, 0.15],
        [0.17, 0.2, 0.14],
        [0.17, -0.2, 0.14],
        [0.0, 0.35, 0.11],
        [0.0, -0.35, 0.11],
        [-0.16, 0.42, 0.07],
        [-0.16, -0.42, 0.07],
      ],
    },
    dart: {
      P: [
        [0.5, 0],
        [-0.38, 0.36],
        [-0.14, 0],
        [-0.38, -0.36],
      ],
      D: [
        [0.3, 0, 0.13],
        [0.06, 0, 0.2],
        [-0.12, 0.16, 0.14],
        [-0.12, -0.16, 0.14],
        [-0.28, 0.27, 0.1],
        [-0.28, -0.27, 0.1],
      ],
    },
    flag: {
      P: [
        [-0.5, -0.12],
        [-0.5, 0.12],
        [0.1, 0.12],
        [0.1, 0.4],
        [0.5, -0.12],
      ],
      D: [
        [-0.4, 0, 0.15],
        [-0.2, 0, 0.14],
        [0, 0, 0.15],
        [0.16, 0.1, 0.2],
        [0.3, 0, 0.15],
        [0.4, -0.07, 0.1],
      ],
    },
    bar: {
      P: [
        [-0.5, -0.11],
        [0.5, -0.11],
        [0.5, 0.11],
        [-0.5, 0.11],
      ],
      D: [
        [-0.4, 0, 0.14],
        [-0.2, 0, 0.13],
        [0, 0, 0.13],
        [0.2, 0, 0.13],
        [0.4, 0, 0.14],
      ],
    },
    gem: {
      P: [
        [-0.5, 0],
        [0, -0.3],
        [0.5, 0],
        [0, 0.3],
      ],
      D: [
        [0, 0, 0.27],
        [-0.22, 0, 0.17],
        [0.22, 0, 0.17],
        [0.38, 0, 0.09],
        [-0.38, 0, 0.09],
      ],
    },
    half: {
      P: [
        ...Array.from({ length: 15 }, (_, i) => {
          const a = (i / 14) * PI;
          return [0.5 * cos(a), 0.5 * sin(a) - 0.2];
        }),
      ],
      D: [
        [0, -0.02, 0.24],
        [-0.25, -0.06, 0.2],
        [0.25, -0.06, 0.2],
        [0, 0.14, 0.17],
      ],
    },
  };
  const SETS = {
    leaves: [
      ['leaf', 0.5],
      ['leaf', 0.34],
      ['petal', 0.26],
      ['dot', 0.1],
      ['dot', 0.07],
    ],
    commas: [
      ['comma', 0.5],
      ['comma', 0.32],
      ['petal', 0.2],
      ['dot', 0.11],
      ['dot', 0.07],
    ],
    angles: [
      ['flag', 0.46],
      ['dart', 0.34],
      ['gem', 0.28],
      ['bar', 0.2],
      ['dot', 0.08],
    ],
    moons: [
      ['moon', 0.46],
      ['half', 0.32],
      ['petal', 0.24],
      ['dot', 0.13],
      ['dot', 0.07],
    ],
  };
  const SETNAMES = [
    ['leaves', 'Leaves'],
    ['commas', 'Commas'],
    ['angles', 'Angles'],
    ['moons', 'Moons'],
    ['mine', 'Draw one'],
  ];

  /* A printer's block: figures are laid one after another where they find most room, and all their copies with them, so that nothing overlaps. */
  const blocks = new Map();
  function block(name, set, seed, gap) {
    // -> [[figure, x, y, turn, size]] for a cell one unit wide
    const id = [name, set, seed, gap].join();
    if (blocks.has(id)) return blocks.get(id);
    const F = frameOf(name, 1),
      R = K.rng(seed * 7919 + 13),
      near = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const m of F.moves)
          near.push([...m.slice(0, 4), m[4] + i * F.a[0] + j * F.b[0], m[5] + i * F.a[1] + j * F.b[1]]);
    const put = (f, x, y, a, s) =>
        FIG[f].D.map(([u, v, r]) => [x + s * (u * cos(a) - v * sin(a)), y + s * (u * sin(a) + v * cos(a)), s * r]),
      all = [],
      out = [],
      k = sqrt(2.6 / max(2.6, F.moves.length)) * (F.cell == 'diam' ? 1 : 1);
    const clear = (D, s) => {
      let m = Infinity;
      for (let n = 0; n < near.length; n++) {
        const g = near[n],
          own = n == 0 || (g[0] == 1 && g[3] == 1 && !g[4] && !g[5]);
        for (const d of D) {
          const x = g[0] * d[0] + g[1] * d[1] + g[4],
            y = g[2] * d[0] + g[3] * d[1] + g[5];
          for (const q of all) {
            const far = m + d[2] + q[2] + 1e-9; // too far along one axis is too far
            if (abs(x - q[0]) > far || abs(y - q[1]) > far) continue;
            const z = hypot(x - q[0], y - q[1]) - d[2] - q[2];
            if (z < m) m = z;
          }
          if (!own)
            for (const q of D) {
              const z = hypot(x - q[0], y - q[1]) - d[2] - q[2];
              if (z < m) m = z;
            }
          if (m < gap) return false;
        }
      }
      return true;
    };
    SETS[set].forEach(([f, want], n) => {
      want *= k;
      let best = null;
      for (let t = 0; t < 70; t++) {
        const u = R(),
          v = R(),
          a = R() * TAU,
          x = u * F.a[0] + v * F.b[0],
          y = u * F.a[1] + v * F.b[1];
        if (best && !clear(put(f, x, y, a, best[4] * 1.03), 0)) continue;
        let lo = 0,
          hi = want * 1.25;
        if (clear(put(f, x, y, a, hi), hi)) lo = hi;
        else
          for (let i = 0; i < 7; i++) {
            const s = (lo + hi) / 2;
            clear(put(f, x, y, a, s), s) ? (lo = s) : (hi = s);
          }
        if (lo > want * 0.28 && (!best || lo > best[4])) {
          best = [f, x, y, a, lo, n];
          if (lo >= want * 1.2) break;
        }
      }
      if (best) {
        out.push(best);
        const D = put(...best);
        for (const m of F.moves)
          for (const d of D) {
            const p = move(m, d),
              w = wrap(F, p);
            all.push([p[0] + w[0], p[1] + w[1], d[2]]);
          }
      }
    });
    blocks.set(id, out);
    if (blocks.size > 200) blocks.delete(blocks.keys().next().value);
    return out;
  }
  function wall(name, q) {
    // q: { size, set, seed, room, by, ink: strokes drawn by hand } -> a repeat
    const F = frameOf(name, q.size),
      items = [],
      put = (P, at) => {
        const w = wrap(F, at);
        return P.map(p => [p[0] + w[0], p[1] + w[1]]);
      },
      flip = m => m[0] * m[3] - m[1] * m[2] < 0;
    if (q.set == 'mine')
      for (const s of q.ink || [])
        F.moves.forEach((m, i) => {
          const P = s.pts.map(p => move(m, p));
          items.push({
            L: put(P, move(m, s.pts[0])),
            w: s.w,
            c: q.by ? 1 + (flip(m) ? 1 : 0) + 2 * ((i >> 1) & 1) : s.c,
          });
        });
    else
      for (const [f, x, y, a, s, n] of block(name, q.set, q.seed, (q.room == null ? 0.3 : q.room) * 0.05)) {
        const P = turn(FIG[f].P, a, x * q.size, y * q.size, s * q.size);
        F.moves.forEach((m, i) =>
          items.push({
            P: [
              put(
                P.map(p => move(m, p)),
                move(m, [x * q.size, y * q.size]),
              ),
            ],
            c: q.by ? 1 + (flip(m) ? 1 : 0) + (n % 2) * 2 : 1 + n,
          }),
        );
      }
    return { a: F.a, b: F.b, items, group: name };
  }

  /* ---------- cloths and tiles that everybody knows; s: the side of a cell, t: 0 to 1, thin to thick, v: the choice of a second form ---------- */
  const box = (x, y, w, h_ = w) => [
      [x, y],
      [x + w, y],
      [x + w, y + h_],
      [x, y + h_],
    ],
    disc = (x, y, r, n = 40) => ring(n, a => [x + r * cos(a), y + r * sin(a)]),
    arc = (x, y, r, a, b, n = 18) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = a + ((b - a) * i) / n;
        return [x + r * cos(t), y + r * sin(t)];
      });
  const lens = (x, y, r, a) => {
    const L = (r * sqrt(2)) / 2,
      u = [cos(a), sin(a)],
      c1 = [x - u[1] * L, y + u[0] * L],
      c2 = [x + u[1] * L, y - u[0] * L],
      g = a - PI / 2;
    return [
      ...arc(...c1, r, g - PI / 4, g + PI / 4, 12),
      ...arc(...c2, r, g + PI - PI / 4, g + PI + PI / 4, 12).slice(1, -1),
    ];
  };
  const CLASSIC = [
    [
      'waves',
      'Waves',
      'cm',
      s => [
        [s, 0],
        [s / 2, s / 4],
      ],
      (s, t) => {
        const out = [],
          n = 4,
          r = s / 2;
        for (let i = 0; i < n; i++)
          out.push(
            { P: [disc(0, 0, r * (1 - i / n), 44)], c: i % 2 ? 0 : 1 + (i >> 1), g: 0 },
            ...(i % 2 ? [] : [{ P: [disc(0, 0, r * (1 - i / n) - (r / n) * (0.25 + 0.7 * t), 44)], c: 0, g: 0 }]),
          );
        return out;
      },
      'Rows of circles, each row laid over half of the one behind.',
      true,
    ],
    [
      'rings',
      'Linked rings',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const r = s / sqrt(2),
          k = 1.0,
          g = s * 0.02 * (1 - t);
        return [
          [s / 2, 0, 0],
          [0, s / 2, PI / 2],
        ]
          .map(([x, y, a], i) => ({ P: [lens(x, y, r * 0.97 - g, a)], c: 1 }))
          .concat([
            {
              P: [
                [
                  [s / 2, s / 2 - s * 0.2 * t - s * 0.07],
                  [s / 2 + s * 0.2 * t + s * 0.07, s / 2],
                  [s / 2, s / 2 + s * 0.2 * t + s * 0.07],
                  [s / 2 - s * 0.2 * t - s * 0.07, s / 2],
                ],
              ],
              c: 2,
            },
          ]);
      },
      'Circles of one size whose middles are a radius apart both ways. Where two overlap there is a petal.',
    ],
    [
      'hemp',
      'Hemp leaf',
      'p6m',
      s => [
        [s, 0],
        [-s / 2, s * H3],
      ],
      (s, t) => {
        const out = [],
          w = s * (0.012 + 0.05 * t),
          c = [0, s / sqrt(3)];
        const seg = (p, q, c_ = 1) => out.push({ L: [p, q], w, c: c_ });
        const V = Array.from({ length: 6 }, (_, i) => [s * cos((i * PI) / 3), s * sin((i * PI) / 3)]),
          G = Array.from({ length: 6 }, (_, i) => [
            c[1] * cos((i * PI) / 3 + PI / 6),
            c[1] * sin((i * PI) / 3 + PI / 6),
          ]);
        for (let i = 0; i < 6; i++) {
          seg([0, 0], G[i]);
          if (i < 3) seg([0, 0], V[i], 1);
        }
        return out;
      },
      'A net of triangles, each cut in three from its middle.',
    ],
    [
      'hound',
      'Houndstooth',
      'p4',
      s => [
        [s, 0],
        [0, s],
      ],
      s => {
        const q = s / 4,
          D = [
            [0, 2],
            [1, 3],
            [2, 4],
            [2, 2],
            [3, 3],
            [4, 2],
            [4, 0],
            [3, 1],
            [2, 0],
            [2, 0],
          ],
          out = [];
        const F = [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
        ];
        const on = (x, y) => {
          const X = ((x % 4) + 4) % 4 < 2,
            Y = ((y % 4) + 4) % 4 < 2;
          return X && Y ? 1 : !X && !Y ? 0 : (((floor(x * 2) + floor(y * 2)) % 4) + 4) % 4 < 2 ? 1 : 0;
        };
        const n = 8;
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++)
            if (on(i / 2 + 0.01, j / 2 + 0.01)) out.push({ P: [box((i * q) / 2, (j * q) / 2, q / 2)], c: 1 });
        return out;
      },
      'Four dark threads and four light ones, both ways, woven over two and under two.',
      true,
    ],
    [
      'gingham',
      'Gingham',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const w = s * (0.35 + 0.3 * t);
        return [
          { P: [box(0, 0, w, s)], c: 2 },
          { P: [box(0, 0, s, w)], c: 2 },
          { P: [box(0, 0, w)], c: 1 },
        ];
      },
      'Stripes both ways. Where they cross, the colour is doubled.',
      true,
    ],
    [
      'plaid',
      'Plaid',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const S = [
            [0.02, 0.3, 1],
            [0.36, 0.06, 3],
            [0.46, 0.2, 2],
            [0.7, 0.06, 3],
            [0.8, 0.03, 4],
            [0.88, 0.03, 4],
          ],
          out = [];
        for (const [x, w, c] of S) {
          const W = w * (0.7 + 0.5 * t);
          out.push({ P: [box(x * s, 0, W * s, s)], c, a: 0.8 }, { P: [box(0, x * s, s, W * s)], c, a: 0.55 });
        }
        return out;
      },
      'One order of stripes, used both ways. Every plaid is a row of numbers.',
      true,
    ],
    [
      'argyle',
      'Argyle',
      'cmm',
      s => [
        [s, 0],
        [0, s * 1.4],
      ],
      (s, t) => {
        const H = s * 1.4,
          d = (x, y) => [
            [x, y - H / 2],
            [x + s / 2, y],
            [x, y + H / 2],
            [x - s / 2, y],
          ];
        return [
          { P: [d(s / 2, H / 2)], c: 1 },
          { P: [d(0, 0)], c: 2 },
          { P: [d(s, 0)], c: 2 },
          { P: [d(0, H)], c: 2 },
          { P: [d(s, H)], c: 2 },
          {
            L: [
              [0, 0],
              [s, H],
            ],
            w: s * (0.012 + 0.03 * t),
            c: 0,
          },
          {
            L: [
              [s, 0],
              [0, H],
            ],
            w: s * (0.012 + 0.03 * t),
            c: 0,
          },
        ];
      },
      'Diamonds in two colours, with thin lines through their middles.',
    ],
    [
      'ogee',
      'Ogee',
      'cmm',
      s => [
        [s, 0],
        [s / 2, s * 0.8],
      ],
      (s, t) => {
        const H = s * 1.6,
          f = (k, c) => {
            const n = 16,
              R = [];
            for (let i = 0; i <= n; i++) {
              const v = -1 + (2 * i) / n;
              R.push([((((k * s) / 2) * (1 - cos(PI * (1 - abs(v))))) / 2) * 1, (k * v * H) / 2]);
            }
            return {
              P: [
                [
                  ...R,
                  ...R.slice(1, -1)
                    .reverse()
                    .map(p => [-p[0], p[1]]),
                ],
              ],
              c,
            };
          };
        return [f(0.97 - 0.16 * t, 1), f(0.62 - 0.1 * t, 2), f(0.3, 3)];
      },
      'An S-curve and its mirror image, set like bricks.',
    ],
    [
      'quatre',
      'Four-leaf lattice',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const r = s * 0.235,
          d = s * 0.235,
          g = s * (0.02 + 0.07 * t),
          Q = k => {
            const P = [];
            for (let i = 0; i < 4; i++) {
              const a = (i * PI) / 2,
                c = [d * cos(a), d * sin(a)];
              P.push(...arc(...c, r - k, a - PI * 0.75 + k / s, a + PI * 0.75 - k / s, 20));
            }
            return shift(P, s / 2, s / 2);
          };
        return [
          { P: [Q(g / 2)], c: 1 },
          { P: [disc(s / 2, s / 2, s * 0.13, 28)], c: 2 },
          {
            P: [
              [
                [0, -s * 0.1],
                [s * 0.1, 0],
                [0, s * 0.1],
                [-s * 0.1, 0],
              ],
            ],
            c: 3,
          },
        ];
      },
      'Four circles round a square, on a square net.',
    ],
    [
      'yam',
      'Prajam yam',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const out = [],
          k = 0.82 + 0.26 * t,
          half = (L, w, tip) => {
            const P = [];
            for (let i = 0; i <= 14; i++) {
              const u = i / 14;
              P.push([
                L * u,
                w *
                  (u < 0.62
                    ? sin(((PI / 2) * u) / 0.62) ** 0.8
                    : cos(((PI / 2) * (u - 0.62)) / 0.38) ** 1.5 + tip * sin((PI * (u - 0.62)) / 0.38)),
              ]);
            }
            return P;
          },
          pet = (x, y, a, L, w, c, tip = 0.12) => {
            const P = half(L, w, tip);
            out.push({
              P: [
                turn(
                  [
                    ...P,
                    ...P.slice(1, -1)
                      .reverse()
                      .map(p => [p[0], -p[1]]),
                  ],
                  a,
                  x,
                  y,
                ),
              ],
              c,
            });
          },
          m = s / 2;
        for (let i = 0; i < 4; i++) pet(m, m, (i * PI) / 2 + PI / 4, s * 0.6 * k, s * 0.17 * k, 1);
        for (let i = 0; i < 4; i++) {
          pet(m, m, (i * PI) / 2 + PI / 4, s * 0.45 * k, s * 0.1 * k, 0);
          pet(m, m, (i * PI) / 2 + PI / 4, s * 0.36 * k, s * 0.062 * k, 2);
          pet(m, m, (i * PI) / 2, s * 0.37 * k, s * 0.06 * k, 3);
        }
        out.push(
          { P: [disc(m, m, s * 0.1 * k, 28)], c: 0 },
          { P: [disc(m, m, s * 0.075 * k, 28)], c: 1 },
          { P: [disc(m, m, s * 0.035 * k, 18)], c: 0 },
        );
        for (const a of [0, 1, 2, 3]) pet(0, 0, (a * PI) / 2, s * 0.19 * k, s * 0.045 * k, 3);
        out.push({ P: [disc(0, 0, s * 0.042 * k, 18)], c: 1 });
        return out;
      },
      'The Thai four-petal flower on a square net, with a small one between.',
    ],
    [
      'scallop',
      'Scales',
      'cm',
      s => [
        [s, 0],
        [s / 2, s / 2],
      ],
      (s, t) => [
        { P: [disc(0, 0, s / 2, 44)], c: 2 },
        { P: [disc(0, 0, s / 2 - s * (0.02 + 0.08 * t), 44)], c: 1 },
        { P: [disc(0, -s * 0.06, s * 0.12, 24)], c: 3 },
      ],
      'Circles in rows, each row covering half of the next.',
      true,
    ],
    [
      'cubes',
      'Tumbling blocks',
      'p3m1',
      s => [
        [s, 0],
        [-s / 2, s * H3],
      ],
      (s, t) => {
        const r = s / sqrt(3),
          V = Array.from({ length: 6 }, (_, i) => [r * cos((i * PI) / 3 + PI / 6), r * sin((i * PI) / 3 + PI / 6)]);
        return [0, 1, 2].map(i => ({
          P: [[[0, 0], V[(2 * i + 5) % 6], V[(2 * i) % 6], V[(2 * i + 1) % 6]]],
          c: 1 + i,
        }));
      },
      'One diamond in three positions and three shades. The eye sees blocks.',
      true,
    ],
    [
      'basket',
      'Parquet',
      'pgg',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const g = s * (0.004 + 0.02 * t),
          n = 3,
          w = s / 2 / n,
          out = [];
        for (let i = 0; i < n; i++) {
          for (const [x, y] of [
            [0, 0],
            [s / 2, s / 2],
          ])
            out.push({ P: [box(x + g, y + i * w + g, s / 2 - 2 * g, w - 2 * g)], c: 1 + (i % 2) });
          for (const [x, y] of [
            [s / 2, 0],
            [0, s / 2],
          ])
            out.push({ P: [box(x + i * w + g, y + g, w - 2 * g, s / 2 - 2 * g)], c: 2 + (i % 2) });
        }
        return out;
      },
      'Three planks make a square. Every second square is turned.',
    ],
    [
      'bone',
      'Herringbone',
      'pgg',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const w = s / 4,
          L = 2 * w,
          g = s * (0.004 + 0.018 * t),
          out = [];
        for (let k = 0; k < 4; k++) {
          out.push(
            { P: [box(k * w + g, k * w + g, L - 2 * g, w - 2 * g)], c: 1 + (k % 2) },
            { P: [box(k * w + g, (k + 1) * w + g, w - 2 * g, L - 2 * g)], c: 3 + (k % 2) },
          );
        }
        return out;
      },
      'Bricks twice as long as wide, each set at a right angle to the last.',
    ],
    [
      'starx',
      'Star and cross',
      'p4m',
      s => [
        [s, 0],
        [0, s],
      ],
      (s, t) => {
        const R = s / 2 - s * (0.006 + 0.03 * t),
          P = ring(16, (a, i) => {
            const r = i % 2 ? R * 0.7654 : R;
            return [s / 2 + r * cos(a), s / 2 + r * sin(a)];
          });
        return [
          { P: [P], c: 1 },
          {
            P: [
              ring(16, (a, i) => {
                const r = (i % 2 ? 0.7654 : 1) * R * 0.5;
                return [s / 2 + r * cos(a + PI / 8), s / 2 + r * sin(a + PI / 8)];
              }),
            ],
            c: 2,
          },
          { P: [disc(s / 2, s / 2, s * 0.07, 24)], c: 3 },
        ];
      },
      'Two squares turned over one another make the star. What is left between four stars is the cross.',
    ],
    [
      'drops',
      'Polka dots',
      'cmm',
      s => [
        [s, 0],
        [s / 2, s / 2],
      ],
      (s, t) => [{ P: [disc(0, 0, s * (0.08 + 0.2 * t), 32)], c: 1 }],
      'Dots in rows, every second row moved by half a step.',
    ],
  ];
  const O = {
    GROUPS,
    byName,
    CELL,
    SETNAMES,
    SETS,
    FIG,
    frameOf,
    signs,
    wall,
    block,
    move,
    wrap,
    CLASSIC,
    disc,
    arc,
    ring,
    turn,
  };
  if (node) module.exports = O;
  else root.Repeats = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
