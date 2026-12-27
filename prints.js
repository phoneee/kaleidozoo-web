/* What is printed on a band. A ribbon is a pair of colours, the cloth and the print on it, written "#c8102e/#ffffff/stripe".
   To everything that only knows colours such a pair is still a colour: its first seven characters.
   A print is drawn once for one repeat, in band widths: x along the band, y across it from -.5 to .5. It is laid out by
   length along the strand, so a crossing where the band is on top can repaint exactly the part that belongs there. */
(function (root) {
  'use strict';
  const { PI, sin, cos, min, max, abs, floor, ceil, round } = Math,
    TAU = 2 * PI;
  const turn = (P, a, x = 0, y = 0, k = 1) =>
    P.map(p => [x + k * (p[0] * cos(a) - p[1] * sin(a)), y + k * (p[0] * sin(a) + p[1] * cos(a))]);
  const dot = (x, y, r, n = 14) =>
      Array.from({ length: n }, (_, i) => [x + r * cos((i * TAU) / n), y + r * sin((i * TAU) / n)]),
    box = (x0, y0, x1, y1) => [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    slant = (x, w, d) => [
      [x + d, -0.5],
      [x + d + w, -0.5],
      [x - d + w, 0.5],
      [x - d, 0.5],
    ];
  const star = (n, R, r, a = 0) =>
      Array.from({ length: 2 * n }, (_, i) => {
        const q = i % 2 ? r : R,
          t = a + (i * PI) / n;
        return [q * cos(t), q * sin(t)];
      }),
    heart = Array.from({ length: 18 }, (_, i) => {
      const t = (i * TAU) / 18,
        s = sin(t);
      return [(-(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 17) * 0.4 - 0.03, 0.4 * s * s * s];
    });
  const blade = (w = 0.13) => [
      [0, 0],
      [0.13, w * 0.8],
      [0.3, w],
      [0.42, w * 0.62],
      [0.54, 0],
      [0.42, -w * 0.62],
      [0.3, -w],
      [0.13, -w * 0.8],
    ],
    line = (P, h) =>
      P.slice(1).map((b, i) => {
        const a = P[i],
          x = b[0] - a[0],
          y = b[1] - a[1],
          l = Math.hypot(x, y),
          u = (-y / l) * h,
          v = (x / l) * h,
          e = 0.02 / l;
        return [
          [a[0] - x * e + u, a[1] - y * e + v],
          [a[0] - x * e - u, a[1] - y * e - v],
          [b[0] + x * e - u, b[1] + y * e - v],
          [b[0] + x * e + u, b[1] + y * e + v],
        ];
      });
  const moon = (() => {
    const o = [];
    for (let i = 0; i <= 12; i++) {
      const a = PI * 0.28 + (i * TAU * 0.72) / 12;
      o.push([0.33 * cos(a), 0.33 * sin(a)]);
    }
    const c = 0.33 * cos(PI * 0.28),
      s = 0.33 * sin(PI * 0.28),
      m = c + 0.02,
      r = Math.hypot(m - 0.1, s),
      b = Math.atan2(s, c - 0.1);
    for (let i = 1; i < 12; i++) {
      const a = TAU - b - ((TAU - 2 * b) * i) / 12;
      o.push([0.1 + r * cos(a), r * sin(a)]);
    }
    return o;
  })();
  /* key, name, length of one repeat, the pieces in it, and stripes that run on without end as [from, to] across the band */
  const LIST = [
    ['plain', 'Plain'],
    ['stripe', 'Candy stripes', 1.3, [slant(0, 0.65, 0.42)]],
    ['cane', 'Wide and thin', 1.9, [slant(0, 0.72, 0.42), slant(1.16, 0.2, 0.42)]],
    ['rope', 'Rope', 0.62, [slant(0, 0.2, 0.3)]],
    ['bars', 'Bars', 1.1, [box(0, -0.5, 0.42, 0.5)]],
    ['line', 'Middle line', 0, [], [[-0.17, 0.17]]],
    [
      'edges',
      'Edges',
      0,
      [],
      [
        [-0.4, -0.25],
        [0.25, 0.4],
      ],
    ],
    ['stitch', 'Stitches', 0.62, [box(0, -0.4, 0.36, -0.29), box(0, 0.29, 0.36, 0.4)]],
    ['dots', 'Dots', 0.98, [dot(0.3, 0, 0.21)]],
    [
      'snow',
      'Snow',
      1.7,
      [
        dot(0.2, -0.18, 0.15),
        dot(0.62, 0.24, 0.1, 10),
        dot(1.05, -0.06, 0.17),
        dot(1.4, 0.3, 0.09, 10),
        dot(1.45, -0.32, 0.08, 10),
      ],
    ],
    ['check', 'Checks', 1, [box(0, -0.5, 0.5, 0), box(0.5, 0, 1, 0.5)]],
    [
      'chevron',
      'Chevrons',
      0.82,
      [
        [
          [0, -0.5],
          [0.36, -0.5],
          [0.76, 0],
          [0.36, 0.5],
          [0, 0.5],
          [0.4, 0],
        ],
      ],
    ],
    [
      'diamond',
      'Diamonds',
      1.16,
      [
        [
          [0, 0],
          [0.46, -0.36],
          [0.92, 0],
          [0.46, 0.36],
        ],
      ],
    ],
    [
      'zigzag',
      'Zigzag',
      1,
      line(
        [
          [0, 0.27],
          [0.5, -0.27],
          [1, 0.27],
        ],
        0.1,
      ),
    ],
    [
      'wave',
      'Waves',
      1.6,
      line(
        Array.from({ length: 13 }, (_, i) => [(1.6 * i) / 12, 0.2 * sin((i * TAU) / 12)]),
        0.1,
      ),
    ],
    ['star', 'Stars', 1.2, [turn(star(5, 0.4, 0.165), 0, 0.45)]],
    ['heart', 'Hearts', 1.14, [turn(heart, 0, 0.5)]],
    ['leaf', 'Leaves', 1, [turn(blade(), 0.62, 0.02, 0.03), turn(blade(), -0.62, 0.52, -0.03)], [[-0.045, 0.045]]],
    [
      'flake',
      'Snowflakes',
      1.24,
      [0, 1, 2]
        .map(i => turn(box(-0.4, -0.05, 0.4, 0.05), (i * PI) / 3 + PI / 6, 0.5))
        .concat(
          [0, 1, 2, 3, 4, 5].map(i =>
            dot(0.5 + 0.27 * cos((i * PI) / 3 + PI / 6), 0.27 * sin((i * PI) / 3 + PI / 6), 0.085, 8),
          ),
        ),
    ],
    [
      'flower',
      'Flowers',
      1.22,
      [0, 1, 2, 3, 4].map(i => dot(0.5 + 0.21 * cos((i * TAU) / 5), 0.21 * sin((i * TAU) / 5), 0.155, 10)),
    ],
    ['moon', 'Moon and star', 2.1, [turn(moon, 0, 0.5), turn(star(5, 0.25, 0.105, PI), 0, 1.5)]],
    ['joint', 'Bamboo', 2, [box(0, -0.5, 0.13, 0.5), box(0.24, -0.5, 0.32, 0.5)]],
  ];
  const area = Q => {
      let s = 0;
      for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) s += Q[j][0] * Q[i][1] - Q[i][0] * Q[j][1];
      return s;
    },
    fine = Q =>
      Q.flatMap((a, i) => {
        const b = Q[(i + 1) % Q.length],
          n = max(1, ceil(abs(b[0] - a[0]) / 0.26));
        return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }); // more points along the band, so that a piece bends with it
  const KIND = new Map(
    LIST.map(([k, , per, L = [], run = []]) => [
      k,
      {
        per,
        L: L.map(Q => fine(area(Q) < 0 ? Q.slice().reverse() : Q)).map(Q => ({
          a: min(...Q.map(q => q[0])),
          b: max(...Q.map(q => q[0])),
          Q,
        })),
        run,
      },
    ]),
  );

  const HEX = '#[0-9a-f]{6}',
    WHOLE = new RegExp(`^${HEX}(?:/${HEX}/([a-z]+))?$`, 'i'),
    valid = c => {
      if (typeof c != 'string') return false;
      const m = c.match(WHOLE);
      return !!m && (!m[1] || KIND.has(m[1]));
    };
  const tint = c => c.slice(0, 7),
    memo = new Map(),
    of = c => {
      if (c.length < 8) return null;
      let v = memo.get(c);
      if (v === undefined) {
        const [a, d, p] = c.split('/');
        memo.set(c, (v = KIND.has(p) && p != 'plain' ? { c: a, d, p } : null));
      }
      return v;
    },
    make = (c, d, p) => (p && p != 'plain' ? `${tint(c)}/${tint(d)}/${p}` : tint(c));

  /* one band of width W and length len: all pieces of its print as polygons [distance along the band, -1..1 across it], in order */
  function lay(kind, W, len, closed) {
    const k = KIND.get(kind),
      o = [];
    if (!k || !(len > 0)) return o;
    const add = (a, b, P) => o.push({ a, b, P });
    if (k.per) {
      const n = closed ? max(1, round(len / (k.per * W))) : ceil(len / (k.per * W)) + 1,
        f = closed ? len / n / k.per : W;
      for (let i = closed ? 0 : -1; i < n; i++)
        for (const { a, b, Q } of k.L) {
          const x = i * k.per * f,
            u = x + a * f,
            v = x + b * f;
          for (const s of closed ? [0, ...(u < 0 ? [len] : []), ...(v > len ? [-len] : [])] : [0])
            if (v + s > 0 && u + s < len)
              add(
                u + s,
                v + s,
                Q.map(q => [x + s + q[0] * f, 2 * q[1]]),
              );
        }
    } // round a closed band a whole number of repeats; what lies across its beginning is there at both ends
    for (const [y0, y1] of k.run) {
      const n = max(1, ceil(len / (3 * W))),
        l = len / n,
        m = max(2, ceil(l / (0.26 * W))),
        e = 0.02 * W;
      for (let i = 0; i < n; i++) {
        const a = i ? i * l - e : 0,
          b = i < n - 1 ? (i + 1) * l + e : len,
          U = Array.from({ length: m + 1 }, (_, j) => a + ((b - a) * j) / m);
        add(a, b, [...U.map(s => [s, 2 * y0]), ...U.reverse().map(s => [s, 2 * y1])]);
      }
    }
    return o.sort((p, q) => p.a - q.a);
  }
  /* the part of a piece between a and b; kap leans the two cuts: they run along s = a + kap t */
  const half = (P, f) => {
    const o = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i],
        q = P[(i + 1) % P.length],
        u = f(p),
        v = f(q);
      if (u >= 0) o.push(p);
      if (u >= 0 != v >= 0) {
        const t = u / (u - v);
        o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return o;
  };
  function clip(c, a, b, kap = 0) {
    const e = abs(kap);
    if (c.b <= a - e || c.a >= b + e) return [];
    if (c.a >= a + e && c.b <= b - e) return [c.P];
    let P = half(c.P, p => p[0] - kap * p[1] - a);
    if (P.length > 2) P = half(P, p => b - p[0] + kap * p[1]);
    return P.length > 2 && abs(area(P)) > 1e-9 ? [P] : [];
  }

  /* ---------- prints for the ground: one square that repeats, its sides `T` drawing units long ---------- */
  const flake = (x, y, r, a) =>
      [0, 1, 2]
        .map(i => turn(box(-1, -0.075, 1, 0.075), a + (i * PI) / 3, x, y, r))
        .concat(
          [0, 1, 2, 3, 4, 5].flatMap(i =>
            [-1, 1].map(s => turn(turn(box(0, -0.07, 0.36, 0.07), (s * PI) / 3.4, 0.5, 0), a + (i * PI) / 3, x, y, r)),
          ),
        ),
    fir = (x, y, h) =>
      [
        [
          [0, -1],
          [0.34, -0.44],
          [-0.34, -0.44],
        ],
        [
          [0, -0.7],
          [0.48, 0],
          [-0.48, 0],
        ],
        [
          [0, -0.32],
          [0.62, 0.5],
          [-0.62, 0.5],
        ],
        box(-0.1, 0.46, 0.1, 0.72),
      ].map(Q => turn(Q, 0, x, y, h)),
    shape = (Q, L) => L.map(([x, y, k, a = 0]) => turn(Q, a, x, y, k)),
    dots = L => L.map(([x, y, r]) => dot(x, y, r, r > 6 ? 20 : 12)),
    drop = Array.from({ length: 16 }, (_, i) => {
      const t = (i * TAU) / 16,
        s = sin(t / 2);
      return [0.52 * sin(t) * s * s * s, -cos(t) * 0.8];
    });
  const arcs = (T, R) => {
    const o = [],
      r0 = T / 2,
      C = [];
    for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) C.push([i * T + (j % 2 ? r0 : 0), (j * r0) / 2]);
    for (const [x, y] of C)
      for (const r of R) {
        let run = [];
        const end = () => {
          if (run.length > 1)
            o.push([
              ...run.map(a => [x + (r + 1.3) * cos(a), y - (r + 1.3) * sin(a)]),
              ...run.reverse().map(a => [x + (r - 1.3) * cos(a), y - (r - 1.3) * sin(a)]),
            ]);
          run = [];
        };
        for (let i = 0; i <= 40; i++) {
          const a = (PI * i) / 40,
            p = [x + r * cos(a), y - r * sin(a)];
          [
            [-r0, r0 / 2],
            [r0, r0 / 2],
            [0, r0],
          ].some(d => Math.hypot(p[0] - x - d[0], p[1] - y - d[1]) < r0 - 0.2)
            ? end()
            : run.push(a);
        }
        end();
      }
    return o;
  };
  const GROUNDS = [
    [
      'snow',
      'Snow',
      150,
      dots([
        [14, 20, 3.2],
        [52, 8, 2],
        [92, 24, 4],
        [130, 12, 2.4],
        [30, 58, 2.2],
        [72, 52, 3],
        [112, 60, 2],
        [142, 48, 3.4],
        [10, 96, 4],
        [48, 92, 2.4],
        [86, 88, 2],
        [124, 98, 3],
        [28, 130, 3],
        [66, 126, 3.8],
        [104, 134, 2.4],
        [140, 128, 2],
      ]),
    ],
    [
      'flake',
      'Snowflakes',
      190,
      [
        flake(42, 44, 19, 0.2),
        flake(134, 30, 12, 0),
        flake(98, 104, 15, 0.5),
        flake(30, 142, 11, 0.1),
        flake(160, 146, 20, 0.3),
        dots([
          [88, 58, 2.4],
          [14, 92, 2],
          [150, 88, 2.6],
          [76, 160, 2.4],
          [178, 14, 2],
        ]),
      ].flat(),
    ],
    ['fir', 'Fir trees', 130, [fir(34, 38, 25), fir(98, 102, 25), fir(96, 30, 14), fir(32, 98, 14)].flat()],
    [
      'star',
      'Stars',
      170,
      [
        ...shape(star(5, 1, 0.42, -PI / 2), [
          [36, 38, 14, 0.2],
          [124, 28, 9, -0.3],
          [92, 96, 16, 0.1],
          [28, 128, 8, 0.4],
          [146, 138, 12, -0.15],
        ]),
        ...dots([
          [78, 18, 1.8],
          [10, 84, 1.8],
          [150, 78, 2.2],
          [70, 142, 2],
          [58, 74, 1.6],
          [112, 158, 1.8],
        ]),
      ],
    ],
    [
      'moon',
      'Moons',
      170,
      [
        ...shape(moon, [
          [46, 50, 48, -0.5],
          [132, 134, 36, -0.3],
        ]),
        ...shape(star(5, 1, 0.42, -PI / 2), [
          [122, 38, 11, 0.2],
          [38, 128, 9, -0.2],
          [92, 92, 7, 0.1],
        ]),
        ...dots([
          [84, 20, 1.8],
          [16, 92, 1.8],
          [160, 84, 2],
          [84, 150, 1.8],
        ]),
      ],
    ],
    [
      'confetti',
      'Confetti',
      170,
      [
        ...shape(box(-1, -0.42, 1, 0.42), [
          [22, 24, 7, 0.5],
          [74, 14, 6, 1.9],
          [120, 34, 7, 2.6],
          [156, 72, 6, 0.9],
          [40, 72, 7, 2.2],
          [92, 78, 6, 0.2],
          [18, 122, 6, 1.2],
          [66, 126, 7, 0.7],
          [118, 116, 6, 1.7],
          [150, 150, 7, 2.9],
          [96, 158, 6, 0.4],
        ]),
        ...dots([
          [50, 40, 3],
          [104, 56, 2.6],
          [140, 100, 3],
          [40, 100, 2.4],
          [84, 104, 2.8],
          [18, 64, 2.4],
          [128, 6, 2.6],
          [40, 154, 3],
        ]),
      ],
    ],
    [
      'heart',
      'Hearts',
      120,
      shape(
        heart.map(([x, y]) => [y, x]),
        [
          [32, 34, 34, 0.22],
          [92, 92, 34, -0.22],
          [92, 28, 18, -0.1],
          [30, 94, 18, 0.1],
        ],
      ),
    ],
    [
      'flower',
      'Flowers',
      130,
      [
        ...[
          [34, 36, 14],
          [98, 100, 14],
          [98, 32, 8],
          [34, 98, 8],
        ].flatMap(([x, y, r], j) =>
          [0, 1, 2, 3, 4].map(i =>
            dot(x + 0.58 * r * cos((i * TAU) / 5 + j), y + 0.58 * r * sin((i * TAU) / 5 + j), 0.46 * r),
          ),
        ),
        ...dots([
          [66, 66, 2.4],
          [2, 66, 2.4],
          [66, 2, 2.4],
        ]),
      ],
    ],
    [
      'leaf',
      'Leaves',
      140,
      [
        [36, 38, 0.5],
        [108, 104, -0.6],
        [104, 30, 2.4],
        [32, 108, -2.2],
      ].flatMap(([x, y, a]) => [
        turn(blade(0.1), a, x, y, 48),
        turn(blade(0.1), a + 0.92, x, y, 38),
        turn(blade(0.1), a - 0.92, x, y, 38),
      ]),
    ],
    [
      'drop',
      'Drops',
      110,
      shape(drop, [
        [28, 30, 11],
        [82, 22, 7],
        [58, 72, 9],
        [98, 84, 12],
        [18, 88, 7],
      ]),
    ],
    [
      'dot',
      'Dots',
      40,
      dots([
        [10, 10, 4],
        [30, 30, 4],
      ]),
    ],
    [
      'stripe',
      'Stripes',
      32,
      [
        [
          [0, 0],
          [13, 0],
          [0, 13],
        ],
        [
          [32, 0],
          [32, 13],
          [13, 32],
          [0, 32],
        ],
      ],
    ],
    ['check', 'Checks', 56, [box(14, 0, 42, 28), box(-14, 28, 14, 56)]],
    ['grid', 'Lines', 60, [box(-1, -1, 1, 61), box(29.4, -1, 30.6, 61), box(-1, -1, 61, 1), box(-1, 29.4, 61, 30.6)]],
    [
      'wave',
      'Waves',
      64,
      [16, 48].flatMap((y, j) =>
        line(
          Array.from({ length: 29 }, (_, i) => [
            -4 + (72 * i) / 28,
            y + 6 * sin(((-4 + (72 * i) / 28 + 32 * j) * TAU) / 64),
          ]),
          1.5,
        ),
      ),
    ],
    ['scale', 'Scales', 64, arcs(64, [30.6, 20, 9.5])],
  ];
  const paved = new Map(),
    PAPER = new RegExp(`^([a-z]+)/(${HEX})$`, 'i'),
    paper = c => {
      const m = typeof c == 'string' && c.match(PAPER);
      return m && GROUNDS.some(g => g[0] == m[1]) ? { p: m[1], c: m[2] } : null;
    };
  function tile(kind) {
    // { T, L }: what sticks out of the square on one side comes in again on the other
    if (paved.has(kind)) return paved.get(kind);
    const g = GROUNDS.find(g => g[0] == kind) || GROUNDS[0],
      T = g[2],
      L = [];
    for (const P of g[3]) {
      const Q = area(P) < 0 ? P.slice().reverse() : P,
        x = Q.map(q => q[0]),
        y = Q.map(q => q[1]),
        b = [min(...x), max(...x), min(...y), max(...y)];
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1])
          if (b[1] + i * T > 0 && b[0] + i * T < T && b[3] + j * T > 0 && b[2] + j * T < T)
            L.push(i || j ? Q.map(q => [q[0] + i * T, q[1] + j * T]) : Q);
    }
    const v = { T, L };
    paved.set(kind, v);
    return v;
  }
  const O = { LIST, KIND, GROUNDS, lay, clip, tile, paper, valid, tint, of, make };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Prints = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
