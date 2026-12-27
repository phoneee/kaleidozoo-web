/* Idea: a long print in which one tiling turns into another, and that one into the next, without ever leaving a gap.
   Source: the long woodcuts of the 1930s and 1960s that people know, and C. S. Kaplan, Metamorphosis in Escher's art, Bridges 2008, for the kinds of change.
   How: any tiling whose tiles meet three at a corner has six neighbours to a tile, so all of them share one net of names (u, v).
   Where four tiles meet, that corner is opened into an edge of length nothing, and the rule holds again.
   Two tilings with the same names have the same edges, so each edge can move from its place in one to its place in the other.
   Both neighbours use that same edge: whatever happens to it, no gap can open. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('../region.js') : root.Region,
    TL = node ? require('../tiles.js') : root.Tiles,
    FG = node ? require('../figures.js') : root.Figures;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, exp, PI } = Math,
    TAU = 2 * PI,
    mod = (a, n) => ((a % n) + n) % n,
    clamp = G.clamp,
    E = TL.EDGE;
  const DIR = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ];

  /* ---------- plain tiles: six sides in three pairs, any of which may have no length ---------- */
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  function net(v, shape = {}, inn = [], turn = 0) {
    const s =
        1 /
        sqrt(
          abs(
            v[0][0] * v[1][1] -
              v[0][1] * v[1][0] +
              (v[0][0] * v[2][1] - v[0][1] * v[2][0]) +
              (v[1][0] * v[2][1] - v[1][1] * v[2][0]),
          ),
        ),
      c = cos(turn),
      z = sin(turn),
      R = ([x, y]) => [s * (c * x - z * y), s * (z * x + c * y)],
      V = v.map(R),
      mid = [(V[0][0] + V[1][0] + V[2][0]) / 2, (V[0][1] + V[1][1] + V[2][1]) / 2],
      P = [[-mid[0], -mid[1]]];
    for (const [k, d] of [
      [0, 1],
      [1, 1],
      [2, 1],
      [0, -1],
      [1, -1],
    ]) {
      const p = P[P.length - 1];
      P.push([p[0] + d * V[k][0], p[1] + d * V[k][1]]);
    }
    const side = (k, a, d) => {
        const f = shape[k];
        return line(E, t => {
          const u = d > 0 ? t : 1 - t,
            [x, y] = f ? f(u) : [u, 0],
            q = R(v[k]),
            n = [-q[1], q[0]];
          return [a[0] + x * q[0] + y * n[0], a[1] + x * q[1] + y * n[1]];
        });
      },
      L = [0, 1, 2].map(k => side(k, P[k], 1)),
      B = [0, 1, 2].map(k => side(k, P[(k + 4) % 6], -1));
    return {
      T: { id: 'slide', s: 0, z: [...P[0], ...V[0], ...V[1], ...V[2]], E: [...L, ...B], turn: 0 },
      inn: inn.map(i => ({ w: (i.w || 0) * s, z: i.z == null ? 1 : i.z, a: i.a, c: 0, P: i.P.map(R) })),
    };
  }
  const h = sqrt(3) / 2,
    hex = [
      [1, 0],
      [0.5, h],
      [-0.5, h],
    ],
    knob = k => t => {
      // the edge of a jigsaw piece
      const P = [
        [0, 0],
        [0.4, 0.02],
        [0.43, 0.07],
        [0.37, 0.16],
        [0.42, 0.24],
        [0.5, 0.26],
        [0.58, 0.24],
        [0.63, 0.16],
        [0.57, 0.07],
        [0.6, 0.02],
        [1, 0],
      ];
      const x = t * 10,
        i = min(9, floor(x)),
        f = x - i,
        q = j => P[clamp(j, 0, 10)],
        c = n =>
          0.5 *
          (2 * q(i)[n] +
            (q(i + 1)[n] - q(i - 1)[n]) * f +
            (2 * q(i - 1)[n] - 5 * q(i)[n] + 4 * q(i + 1)[n] - q(i + 2)[n]) * f * f +
            (3 * q(i)[n] - q(i - 1)[n] - 3 * q(i + 1)[n] + q(i + 2)[n]) * f * f * f);
      return [c(0), k * c(1)];
    };
  const PLAIN = {
    squares: () =>
      net([
        [1, 0],
        [0, 1],
        [0, 0],
      ]),
    diamonds: () =>
      net([
        [0.62, -0.8],
        [0.62, 0.8],
        [0, 0],
      ]),
    hexes: () => net(hex),
    cubes: () =>
      net(
        hex,
        {},
        [
          {
            P: [
              [0, 0],
              [1, 0],
              [0.5, h],
              [-0.5, h],
            ].map(p => [p[0] - 0.5, p[1] - h]),
            a: 0.55,
          },
          {
            P: [
              [1, 0],
              [1.5, h],
              [1, 2 * h],
              [0.5, h],
            ].map(p => [p[0] - 0.5, p[1] - h]),
            a: 0.22,
          },
        ],
        PI / 6,
      ),
    bricks: () =>
      net([
        [1, 0],
        [1, 0],
        [0, 1],
      ]),
    zigzag: () =>
      net([
        [0.6, -0.42],
        [0.6, 0.42],
        [0, 0.9],
      ]),
    scales: () => {
      const a = t => [t, 0.21 * sin(PI * t) ** 0.8];
      return net(
        [
          [0.9, -0.62],
          [0.9, 0.62],
          [0, 0.35],
        ],
        { 0: t => [a(t)[0], -a(t)[1]], 1: t => [a(t)[0], -a(t)[1]] },
      );
    },
    waves: () => {
      const w = k => t => [t, k * sin(TAU * t)];
      return net(
        [
          [1, 0],
          [0.2, 1],
          [0, 0],
        ],
        { 0: w(0.17), 1: w(-0.15) },
      );
    },
    jigsaw: () =>
      net(
        [
          [1, 0],
          [0, 1],
          [0, 0],
        ],
        { 0: knob(-1), 1: knob(1) },
      ),
  };
  const STAGES = [
    ['squares', 'Squares'],
    ['diamonds', 'Diamonds'],
    ['hexes', 'Hexagons'],
    ['cubes', 'Cubes'],
    ['bricks', 'Bricks'],
    ['zigzag', 'Zigzag'],
    ['scales', 'Scales'],
    ['waves', 'Waves'],
    ['jigsaw', 'Jigsaw'],
    ...FG.map(f => [f.id, f.name]),
    ['new', 'By chance'],
    ['own', 'Your own'],
  ];
  // a stage is a name, or { k, n, fig, len, show, col } when something about it was set
  const full = x => (typeof x == 'string' ? { k: x } : x),
    SHOW = [
      ['all', 'All'],
      ['two', 'Two of three'],
      ['one', 'One of three'],
      ['next', 'Another one'],
    ],
    hides = (st, j) => (st.show == 'two' ? j == 2 : st.show == 'one' ? j != 0 : st.show == 'next' ? j != 1 : false);
  function cleanStage(x) {
    if (typeof x == 'string') return x != 'own' && STAGES.some(o => o[0] == x) ? x : null;
    if (!x || !STAGES.some(o => o[0] == x.k)) return null;
    const z = { k: x.k };
    if (x.k == 'new') z.n = clamp(round(+x.n || 1), 1, 1e6);
    if (x.k == 'own') {
      z.fig = TL.cleanFigure(x.fig);
      if (!z.fig || z.fig.ways.every(w => w[0] == 'six')) return null;
    }
    if (Number.isFinite(x.len) && x.len != 1) z.len = clamp(x.len, 0.2, 4);
    if (SHOW.some(o => o[0] == x.show) && x.show != 'all') z.show = x.show;
    if (Array.isArray(x.col)) {
      const c = x.col.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5);
      if (c.length) z.col = c;
    }
    return Object.keys(z).length == 1 ? z.k : z;
  }
  function chance(n) {
    // a tile that nobody has seen before: a hexagon or a square with three free edges
    const r = i => dice(n * 977 + i * 131),
      j = (i, k) => (r(i) - 0.5) * k,
      sq = r(0) < 0.4,
      v = sq
        ? [
            [1, j(1, 0.3)],
            [j(2, 0.5), 1],
            [0, 0],
          ]
        : [
            [1 + j(1, 0.3), j(2, 0.3)],
            [0.5 + j(3, 0.35), h + j(4, 0.3)],
            [-0.5 + j(5, 0.35), h + j(6, 0.3)],
          ],
      edge = i => {
        const a = j(10 + i, 0.5),
          b = j(20 + i, 0.44),
          c = j(30 + i, 0.2),
          d = j(40 + i, 0.24);
        return t => [t + d * sin(TAU * t) * 0.6, a * sin(PI * t) * 0.7 + b * sin(TAU * t) * 0.7 + c * sin(3 * PI * t)];
      };
    return net(v, { 0: edge(0), 1: edge(1), 2: edge(2) });
  }

  /* ---------- a tiling, told in the names (u, v) that all of them share ---------- */
  const book = new Map(),
    drawn = new WeakMap(); // figures that people made themselves
  function named(x) {
    const st = full(x),
      id = st.k == 'new' ? 'new' + st.n : st.k;
    if (st.fig) {
      if (!drawn.has(st.fig))
        drawn.set(
          st.fig,
          chart(
            TL.tileOf(
              st.fig,
              max(
                0,
                st.fig.ways.findIndex(w => w[0] != 'six'),
              ),
            ),
          ),
        );
      return drawn.get(st.fig);
    }
    if (book.has(id)) return book.get(id);
    if (book.size > 120) book.clear();
    let t;
    if (PLAIN[id]) t = PLAIN[id]();
    else if (st.k == 'new') t = chance(st.n);
    else {
      const F = FG.find(f => f.id == id),
        w = F.ways.findIndex(w => w[0] != 'six');
      t = TL.tileOf(F, w);
    }
    const N = chart(t);
    book.set(id, N);
    return N;
  }
  function chart(t) {
    const T = t.T,
      { a, b, moves, ap } = TL.group(T),
      tc = cos(-(T.turn || 0)),
      ts = sin(-(T.turn || 0)),
      up = p => [tc * p[0] - ts * p[1], ts * p[0] + tc * p[1]],
      A = up(a),
      B = up(b),
      n = moves.length,
      at = (m, p) => up(ap(moves[m], p)),
      k = T.E.length;
    // six sides for every copy: its edges, and the corners that have to be opened
    const opened = m => (T.id == 'four' ? [m % 2 ? 4 : 2] : T.id == 'steps4' ? null : []),
      side = (m, c, e) => ({
        e,
        P: e < 0 ? Array.from({ length: E + 1 }, () => at(m, T.E[c][0])) : T.E[e].map(p => at(m, p)),
      }),
      sides = open => m => {
        const S = [];
        for (let c = 0; c < k; c++) {
          if (open(m).includes(c)) S.push(side(m, c, -1));
          S.push(side(m, c, c));
        }
        return S;
      };
    const tries =
      T.id == 'steps4'
        ? [m => [0, 2], m => [1, 3], m => (m % 2 ? [1, 3] : [0, 2]), m => (m % 2 ? [0, 2] : [1, 3])]
        : [opened];
    for (const open of tries) {
      const S = moves.map((_, m) => sides(open)(m)),
        near = (p, q) => abs(p[0] - q[0]) < 1e-3 && abs(p[1] - q[1]) < 1e-3,
        next = S.map((L, m) =>
          L.map((s, i) => {
            for (let n1 = 0; n1 < n; n1++)
              for (let x = -3; x <= 3; x++)
                for (let y = -3; y <= 3; y++) {
                  if (n1 == m && !x && !y) continue;
                  const d = [x * A[0] + y * B[0], x * A[1] + y * B[1]];
                  for (let j = 0; j < S[n1].length; j++) {
                    const Q = S[n1][j].P,
                      go = i => [Q[i][0] + d[0], Q[i][1] + d[1]],
                      M = go(E / 2);
                    if (!near(M, s.P[E / 2])) continue;
                    if ((near(go(0), s.P[E]) && near(go(E), s.P[0])) || (near(go(0), s.P[0]) && near(go(E), s.P[E])))
                      return { m: n1, x, y, j };
                  }
                }
            return null;
          }),
        );
      if (S.some(L => L.length != 6) || next.some(L => L.some(q => !q))) continue;
      // walk from copy to copy and give each its name
      const seen = new Map(),
        todo = [{ m: 0, x: 0, y: 0, u: 0, v: 0, off: 0 }],
        sign = moves.map(q => (q[2] ? -1 : 1));
      let good = true;
      seen.set('0,0,0', todo[0]);
      while (todo.length && seen.size < 400) {
        const q = todo.shift();
        next[q.m].forEach((z, i) => {
          const d = mod(q.off + sign[q.m] * i, 6),
            r = {
              m: z.m,
              x: q.x + z.x,
              y: q.y + z.y,
              u: q.u + DIR[d][0],
              v: q.v + DIR[d][1],
              off: mod(d + 3 - sign[z.m] * z.j, 6),
            },
            key = [r.m, r.x, r.y].join(),
            was = seen.get(key);
          if (was) {
            if (was.u != r.u || was.v != r.v || was.off != r.off) good = false;
          } else {
            seen.set(key, r);
            todo.push(r);
          }
        });
      }
      if (!good) continue;
      const of = (m, x, y) => seen.get([m, x, y].join()),
        ia = of(0, 1, 0),
        ib = of(0, 0, 1),
        who = moves.map((_, m) => {
          for (let r = 0; r < 4; r++)
            for (let x = -r; x <= r; x++)
              for (let y = -r; y <= r; y++) {
                const q = of(m, x, y);
                if (q) return { u: q.u - x * ia.u - y * ib.u, v: q.v - x * ia.v - y * ib.v, off: q.off };
              }
        });
      const D = ia.u * ib.v - ia.v * ib.u,
        // where the name (1, 0) and the name (0, 1) lead
        Lu = [(A[0] * ib.v - B[0] * ia.v) / D, (A[1] * ib.v - B[1] * ia.v) / D],
        Lv = [(B[0] * ia.u - A[0] * ib.u) / D, (B[1] * ia.u - A[1] * ib.u) / D];
      let sx = 0,
        sy = 0,
        c = 0;
      S.forEach((L, m) => {
        const w = who[m];
        for (const s of L)
          for (let i = 0; i < E; i++) {
            sx += s.P[i][0] - w.u * Lu[0] - w.v * Lv[0];
            sy += s.P[i][1] - w.u * Lu[1] - w.v * Lv[1];
            c++;
          }
      });
      const o = [sx / c, sy / c];
      return {
        S: S.map(L => L.map(s => s.P.map(p => [p[0] - o[0], p[1] - o[1]]))),
        inn: moves.map((_, m) =>
          t.inn.map(i => ({ ...i, P: i.P.map(p => at(m, p)).map(p => [p[0] - o[0], p[1] - o[1]]) })),
        ),
        sign,
        who,
        A,
        B,
        ia: [ia.u, ia.v],
        ib: [ib.u, ib.v],
        D,
        L: [Lu, Lv],
      };
    }
    throw Error('This tiling could not be named: ' + T.id);
  }
  const spun = (q, g) => {
    for (let i = 0; i < g; i++) q = [-q[1], q[0] + q[1]];
    return q;
  };
  function seen_(N, g) {
    // the same tiling, with the names turned by g sixths
    const un = mod(-g, 6),
      M = v => {
        const q = spun(v, un);
        return [q[0] * N.L[0][0] + q[1] * N.L[1][0], q[0] * N.L[0][1] + q[1] * N.L[1][1]];
      },
      L = [M([1, 0]), M([0, 1])];
    return {
      N,
      g,
      L,
      copy(u, v) {
        // which copy bears this name, and how far it lies from the one that was measured
        const q = spun([u, v], un);
        for (let m = 0; m < N.who.length; m++) {
          const w = N.who[m],
            x = q[0] - w.u,
            y = q[1] - w.v,
            i = (x * N.ib[1] - y * N.ib[0]) / N.D,
            j = (N.ia[0] * y - N.ia[1] * x) / N.D;
          if (abs(i - round(i)) < 1e-6 && abs(j - round(j)) < 1e-6)
            return { m, d: [round(i) * N.A[0] + round(j) * N.B[0], round(i) * N.A[1] + round(j) * N.B[1]] };
        }
        return null;
      },
      side(c, d) {
        // side d of a copy, always the same way round
        const w = N.who[c.m],
          s = N.sign[c.m],
          i = mod(s * (d - g - w.off), 6);
        return { P: N.S[c.m][i], back: s < 0 };
      },
      slides(u, v) {
        // does this step lead every copy to one just like it?
        const c = this.copy(u, v),
          o = this.copy(0, 0);
        return c.m == o.m;
      },
    };
  }

  /* ---------- the road: how the names lie on the page ---------- */
  const ease = t => t * t * (3 - 2 * t);
  function shares(n, hold, loop, len = []) {
    // place on the road, 0 to 1 -> the tiling before, the one after, and how far from one to the other, not yet eased
    const L = Array.from({ length: n }, (_, i) => len[i] || 1),
      all = L.reduce((a, b) => a + b, 0),
      C = [];
    let t = loop ? -L[0] / 2 : 0;
    for (const l of L) {
      C.push((t + l / 2) / all);
      t += l;
    }
    if (loop) C.push(1);
    return p => {
      if (n < 2 && !loop) return [0, 0, 0];
      const x = clamp(p, 0, 1);
      let i = 0;
      while (i < C.length - 2 && x > C[i + 1]) i++;
      const a = C[i],
        b = C[i + 1],
        // the change happens round the border between the two
        m = (a * all + L[i] / 2) / all,
        f = clamp((x - m) / ((b - a) * max(0.04, 1 - 0.92 * hold)) + 0.5, 0, 1);
      return [i, loop ? (i + 1) % n : i + 1, f];
    };
  }
  // when the corners move, and when each pair of edges does: d < 0 asks for a corner
  const timed = (f, d, o) => {
    if (o.turns && d >= 0) f = clamp(f * (1 + 2 * o.turns) - o.turns * (d % 3), 0, 1);
    if (o.lag) f = clamp(f * (1 + abs(o.lag)) - (d < 0 == o.lag < 0 ? abs(o.lag) : 0), 0, 1);
    return ease(f);
  };
  function choose(ids, e, f, wrap) {
    // of the six ways to turn the names, and a slight tilt of the figures, take what asks least of the road
    let last = null;
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
    return ids.map(id => {
      const N = named(id);
      let best = null;
      for (let g = 0; g < 6; g++)
        for (let k = wrap ? 0 : -7; k <= (wrap ? 0 : 7); k++) {
          const z = seen_(N, g),
            t = (k * PI) / 60,
            tip = q => [cos(t) * q[0] - sin(t) * q[1], sin(t) * q[0] + cos(t) * q[1]],
            [a, b] = z.L.map(tip),
            lean = abs(dot(b, e) / (dot(b, f) || 1e-9)),
            odd = dot(b, f) < 0.35 || dot(a, e) < 0.2 ? 50 : 0;
          const bad =
            (last
              ? hypot(a[0] - last[0][0], a[1] - last[0][1]) + 1.5 * hypot(b[0] - last[1][0], b[1] - last[1][1])
              : 0) +
            0.9 * lean +
            (PLAIN[full(id).k] ? 2.6 : 0.9) * abs(t) +
            odd;
          if (!best || bad < best.bad) best = { bad, z: { ...z, tip }, L: [a, b] };
        }
      last = best.L;
      return best.z;
    });
  }
  function even(ids, o) {
    // one net for all stages: every tiling is stretched a little until its steps are the same.
    // Then the change may run in any direction at all.  o: { p: page -> 0..1, box, hold, len, four }
    const V = choose(ids, [1, 0], [0, 1]),
      T = V.map(z => z.L.map(z.tip)),
      A = [0, 1].map(i => [0, 1].map(j => T.reduce((s, t) => s + t[i][j], 0) / T.length)),
      k = 1 / sqrt(abs(A[0][0] * A[1][1] - A[0][1] * A[1][0])),
      La = A.map(a => a.map(v => v * k)),
      fix = V.map((z, i) => {
        const [[a, c], [b, d]] = T[i],
          D = a * d - b * c;
        return p => {
          const q = z.tip(p),
            u = (q[0] * d - q[1] * b) / D,
            v = (q[1] * a - q[0] * c) / D;
          return [u * La[0][0] + v * La[1][0], u * La[0][1] + v * La[1][1]];
        };
      }),
      raw = shares(ids.length, o.hold, false, o.len),
      H = { V, La: V.map(() => La), fix, o, raw, p: o.p, four: o.four, long: 1 };
    H.at = (u, v) => [u * La[0][0] + v * La[1][0], u * La[0][1] + v * La[1][1]];
    H.names = [];
    const b = o.box,
      D = La[0][0] * La[1][1] - La[0][1] * La[1][0],
      C = [
        [b[0], b[1]],
        [b[2], b[1]],
        [b[2], b[3]],
        [b[0], b[3]],
      ].map(([x, y]) => [(x * La[1][1] - y * La[1][0]) / D, (y * La[0][0] - x * La[0][1]) / D]),
      lo = n => floor(min(...C.map(c => c[n]))) - 1,
      hi = n => ceil(max(...C.map(c => c[n]))) + 1;
    for (let u = lo(0); u <= hi(0); u++)
      for (let v = lo(1); v <= hi(1); v++) {
        const c = H.at(u, v);
        if (c[0] > b[0] - 1.4 && c[0] < b[2] + 1.4 && c[1] > b[1] - 1.4 && c[1] < b[3] + 1.4) H.names.push([u, v, c]);
      }
    return H;
  }
  const mix = (a, b, f) => [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
  function lay(ids, o) {
    // o: { long, hold, loop, down, wrap }.  Units: a tile has area 1
    const e = o.down ? [0, 1] : [1, 0],
      f = o.down ? [-1, 0] : [0, 1],
      dot = (p, q) => p[0] * q[0] + p[1] * q[1],
      V = choose(ids, e, f, o.wrap);
    // for the wheel every column has to close: its step across becomes exactly one part of the round
    const fix = V.map(z => {
      if (!o.wrap)
        return p => {
          const q = z.tip(p);
          return [dot(q, e), dot(q, f)];
        };
      const b = z.L[1],
        k = o.wrap / hypot(...b),
        c = (k * b[1]) / hypot(...b),
        s = (k * b[0]) / hypot(...b);
      return p => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
    });
    const La = V.map((z, i) => z.L.map(fix[i])),
      raw = shares(ids.length, o.hold, o.loop, o.len),
      W = p => {
        const [a, b, f] = raw(p);
        return [a, b, timed(f, -1, o)];
      },
      Q = 4, // places kept to a column
      road = [{ x: 0, r: 0 }],
      stepOf = p => {
        const [i, j, w] = W(p);
        return { i, j, w, a: mix(La[i][0], La[j][0], w), b: mix(La[i][1], La[j][1], w) };
      },
      walk = (q, d) => {
        const z = stepOf(q.x / o.long);
        Object.assign(q, z);
        const v = z.a[1] / z.b[1];
        return { x: q.x + (d * (z.a[0] - z.b[0] * v)) / Q, r: q.r - (d * v) / Q };
      };
    const right = [road[0]],
      left = [];
    for (let q = road[0], i = 0; i < 40000 && q.x < o.long + 9; i++) right.push((q = walk(q, 1)));
    stepAt(right[right.length - 1]);
    for (let q = road[0], i = 0; i < 400 && q.x > -9; i++) left.push((q = walk({ ...q }, -1)));
    left.forEach(stepAt);
    function stepAt(q) {
      Object.assign(q, stepOf(q.x / o.long));
    }
    const all = [...left.reverse(), ...right],
      s0 = left.length;
    return { V, La, fix, W, raw, o, all, s0, Q, long: o.long, plain: ids.map(id => !!PLAIN[full(id).k]) };
  }
  function relax(H, half) {
    // the fan is only a first guess: now every step between two neighbours pulls towards the length that its place on the road asks for
    const n = H.all.length,
      u0 = ceil(-H.s0 / H.Q),
      u1 = floor((n - 1 - H.s0) / H.Q),
      nu = u1 - u0 + 1,
      K = [];
    for (let u = u0; u <= u1; u++) {
      const q = H.all[clamp(u * H.Q + H.s0, 0, n - 1)];
      K.push([round(q.r), (half + 2.5) / abs(q.b[1])]);
    }
    const k = ceil(max(...K.map(q => q[1]))) + 2,
      nk = 2 * k + 1,
      X = new Float64Array(nu * nk),
      Y = new Float64Array(nu * nk),
      at = (u, v) => {
        const i = u - u0;
        if (i < 0 || i >= nu) return -1;
        const j = v - K[i][0] + k;
        return j < 0 || j >= nk ? -1 : i * nk + j;
      };
    for (let u = u0; u <= u1; u++)
      for (let j = 0; j < nk; j++) {
        const z = place(H, u, K[u - u0][0] + j - k),
          i = (u - u0) * nk + j;
        X[i] = z[0];
        Y[i] = z[1];
      }
    const N = [];
    for (let u = u0; u <= u1; u++)
      for (let j = 0; j < nk; j++) {
        const v = K[u - u0][0] + j - k;
        N.push(DIR.map(d => at(u + d[0], v + d[1])));
      }
    const T = new Float64Array(nu * nk * 2),
      S = new Float64Array(nu * nk * 6); // how stiff each step is: where a figure is at rest it keeps its shape, and the changes give way
    for (let round_ = 0; round_ < 5; round_++) {
      T.fill(0);
      S.fill(0);
      const cnt = new Float64Array(nu * nk);
      for (let i = 0; i < N.length; i++)
        for (let d = 0; d < 3; d++) {
          const j = N[i][d];
          if (j < 0) continue;
          const [a, b, w] = H.W((X[i] + X[j]) / 2 / H.long),
            go = z => [DIR[d][0] * z[0][0] + DIR[d][1] * z[1][0], DIR[d][0] * z[0][1] + DIR[d][1] * z[1][1]],
            s = mix(go(H.La[a]), go(H.La[b]), w);
          const k = 1 + (H.plain[w > 0.5 ? b : a] ? 60 : 10) * (2 * w - 1) ** 4;
          T[2 * i] -= k * s[0];
          T[2 * i + 1] -= k * s[1];
          T[2 * j] += k * s[0];
          T[2 * j + 1] += k * s[1];
          S[6 * i + d] = S[6 * j + d + 3] = k;
          cnt[i] += k;
          cnt[j] += k;
        }
      for (let t = 0; t < 110; t++)
        for (let i = 0; i < N.length; i++) {
          let x = T[2 * i],
            y = T[2 * i + 1];
          for (let d = 0; d < 6; d++) {
            const j = N[i][d],
              k = S[6 * i + d];
            if (k) {
              x += k * X[j];
              y += k * Y[j];
            }
          }
          if (!cnt[i]) continue;
          X[i] += 1.8 * (x / cnt[i] - X[i]);
          Y[i] += 1.8 * (y / cnt[i] - Y[i]);
        }
    }
    const fan = (u, v) => fanned(H, u, v);
    H.at = (u, v) => {
      // between names: along the two triangles of the net
      const a = floor(u),
        b = floor(v),
        f = u - a,
        g = v - b,
        low = f + g <= 1,
        L = low
          ? [
              [a, b, 1 - f - g],
              [a + 1, b, f],
              [a, b + 1, g],
            ]
          : [
              [a + 1, b + 1, f + g - 1],
              [a + 1, b, 1 - g],
              [a, b + 1, 1 - f],
            ];
      let x = 0,
        y = 0;
      for (const [p, q, w] of L) {
        if (w < 1e-12) continue;
        const i = at(p, q);
        if (i < 0) return fan(u, v);
        x += w * X[i];
        y += w * Y[i];
      }
      return [x, y];
    };
    H.names = [];
    for (let u = u0; u <= u1; u++)
      for (let j = 1; j < nk - 1; j++) {
        const i = (u - u0) * nk + j;
        H.names.push([u, K[u - u0][0] + j - k, [X[i], Y[i]]]);
      }
    return H;
  }
  const place = (H, u, v) => (H.at ? H.at(u, v) : fanned(H, u, v));
  function fanned(H, u, v) {
    // the page under the name (u, v), which may lie between names
    const t = u * H.Q + H.s0,
      i = clamp(floor(t), 0, H.all.length - 2),
      f = t - i,
      p = H.all[i],
      q = H.all[i + 1],
      r = p.r + f * (q.r - p.r),
      b = mix(p.b, q.b, f);
    return [p.x + f * (q.x - p.x) + (v - r) * b[0], (v - r) * b[1]];
  }
  const middle = (H, u) => {
      const t = clamp(u * H.Q + H.s0, 0, H.all.length - 1.001),
        i = floor(t);
      return H.all[i].r + (t - i) * (H.all[i + 1].r - H.all[i].r);
    },
    xOf = (H, u) => place(H, u, middle(H, u))[0];
  // a slow noise over the names, the same for two tiles that meet: it makes the front of a change ragged
  const rough = (n, s) =>
    0.5 * sin(n[0] * 1.9 + n[1] * 0.7 + s) +
    0.5 * sin(n[1] * 2.3 - n[0] * 1.1 + 2.1 * s) +
    0.4 * sin(n[0] * 3.7 + n[1] * 3.1 + 0.6 * s);
  function weights(H, n, o, d) {
    // how much of every tiling there is at the name n, whose place on the page is o -> [[stage, share], ...]
    const z = H.o;
    if (H.four) {
      const [x, y] = H.four(o),
        go = v => timed(clamp((v - 0.5) / max(0.04, 1 - 0.92 * z.hold) + 0.5, 0, 1), d, z),
        a = go(x),
        b = go(y);
      return [
        [0, (1 - a) * (1 - b)],
        [1, a * (1 - b)],
        [2, (1 - a) * b],
        [3, a * b],
      ].filter(q => q[1] > 0);
    }
    let p = H.p ? H.p(o) : (H.at ? o[0] : xOf(H, n[0])) / H.long;
    if (z.rag && H.at) p += (z.rag * 0.55 * rough(n, z.seed || 1)) / H.V.length;
    const [a, b, f] = H.raw(p),
      w = timed(f, d, z);
    return w <= 0
      ? [[a, 1]]
      : w >= 1
        ? [[b, 1]]
        : [
            [a, 1 - w],
            [b, w],
          ];
  }
  function tile(H, u, v, fine = 1) {
    // one tile: its outline, and the drawing inside
    const P = [],
      cs = [],
      copies = new Map(),
      look = (k, d) => {
        if (!copies.has(k)) copies.set(k, H.V[k].copy(u, v));
        const c = copies.get(k);
        return { c, s: H.V[k].side(c, d) };
      },
      own = (k, n, q, i) => {
        // where tiling k has this place, measured from where its net has the name n
        const r = q.s.P[q.s.back ? E - i : i],
          z = H.fix[k]([r[0] + q.c.d[0], r[1] + q.c.d[1]]),
          La = H.La[k];
        return [z[0] - n[0] * La[0][0] - n[1] * La[1][0], z[1] - n[0] * La[0][1] - n[1] * La[1][1]];
      },
      amp = H.o && H.o.amp != null ? H.o.amp : 1;
    let calm = 1,
      one = -1;
    const note = L => {
      let top = L[0];
      for (const q of L) if (q[1] > top[1]) top = q;
      calm = min(calm, 2 * top[1] - 1);
      if (one < 0) one = top[0];
      else if (one != top[0]) calm = 0;
    };
    // the six corners first, each as its share of every tiling
    const K = DIR.map((B, d) => {
        const A = DIR[mod(d - 1, 6)];
        return [u + (A[0] + B[0]) / 3, v + (A[1] + B[1]) / 3];
      }),
      corner = K.map((n, d) => {
        const L = weights(H, n, place(H, n[0], n[1]), -1);
        note(L);
        const z = [0, 0];
        for (const [k, g] of L) {
          const w = own(k, n, look(k, d), 0);
          z[0] += g * w[0];
          z[1] += g * w[1];
        }
        return z;
      });
    for (let d = 0; d < 6; d++) {
      const p = K[d],
        q = K[(d + 1) % 6],
        c0 = corner[d],
        c1 = corner[(d + 1) % 6],
        L = new Map();
      let was = null;
      for (let i = 0; i < E; i += fine) {
        const t = i / E,
          n = mix(p, q, t),
          o = place(H, n[0], n[1]),
          W = weights(H, n, o, d);
        let X = c0[0] + t * (c1[0] - c0[0]),
          Y = c0[1] + t * (c1[1] - c0[1]);
        // what an edge does between its two corners
        for (const [k, g] of W) {
          if (!L.has(k)) {
            const s = look(k, d);
            L.set(k, { s, a: own(k, p, s, 0), b: own(k, q, s, E) });
          }
          const { s, a, b } = L.get(k),
            z = own(k, n, s, i);
          X += g * amp * (z[0] - a[0] - t * (b[0] - a[0]));
          Y += g * amp * (z[1] - a[1] - t * (b[1] - a[1]));
        }
        note(W);
        const y = [o[0] + X, o[1] + Y];
        cs.push([y, d, i]);
        if (was && hypot(y[0] - was[0], y[1] - was[1]) < 1e-5) continue;
        P.push(y);
        was = y;
      }
    }
    return { P, all: cs, calm, k: one };
  }
  function inside(H, u, v, t) {
    // the lines of the figure, bent with it
    const Z = H.V[t.k],
      I = Z.N.inn;
    if (!I[0].length || t.calm < 0.35) return [];
    const c = Z.copy(u, v),
      f = H.fix[t.k],
      own = p => f([p[0] + c.d[0], p[1] + c.d[1]]);
    let go;
    const side = i => {
        const [y, d, k] = t.all[i],
          s = Z.side(c, d),
          q = own(s.P[s.back ? E - k : k]);
        return [y[0] - q[0], y[1] - q[1]];
      },
      d0 = side(0);
    let stiff = t.calm > 0.9999;
    for (let i = 5; stiff && i < t.all.length; i += 7) {
      const d = side(i);
      if (hypot(d[0] - d0[0], d[1] - d0[1]) > 0.006) stiff = false;
    }
    if (stiff) {
      go = p => {
        const q = own(p);
        return [q[0] + d0[0], q[1] + d0[1]];
      };
    } else {
      const A = [],
        B = [];
      let was = null;
      for (let i = 0; i < t.all.length; i += 2) {
        const [y, d, k] = t.all[i],
          s = Z.side(c, d),
          q = own(s.P[s.back ? E - k : k]);
        if (was && hypot(q[0] - was[0], q[1] - was[1]) < 1e-4) continue;
        A.push(q);
        B.push(y);
        was = q;
      }
      if (hypot(A[0][0] - was[0], A[0][1] - was[1]) < 1e-4) {
        A.pop();
        B.pop();
      }
      const w = TL.warp(A, B);
      go = p => w(own(p));
    }
    const fade = t.calm > 0.95 ? 1 : round(((t.calm - 0.35) / 0.6) * 8) / 8;
    return I[c.m].map(i => ({ ...i, P: i.P.map(go), a: round((i.a || 1) * fade * 100) / 100 || 0.02 }));
  }
  function tones(n, colours) {
    // three colours always do; a fourth lets one of the three change at every stage
    const T = [[1, 2, 3]];
    for (let k = 1; k < n; k++) {
      const t = T[k - 1].slice();
      if (colours > 3) t[(k - 1) % 3] = [1, 2, 3, 4].find(c => !t.includes(c));
      T.push(t);
    }
    return T;
  }
  const dice = s => {
    let t = Math.imul(s ^ 0x5bd1e995, 0x2545f491);
    t ^= t >>> 15;
    return ((Math.imul(t, 0x1b873593) ^ (t >>> 13)) >>> 0) / 4294967296;
  };

  const idea = {
    id: 'morph',
    name: 'Long changes',
    born: 'Squares become fish, fish become birds, in one long print',
    by: 'Kaleidozoo',
    source: "C. S. Kaplan, Metamorphosis in Escher's art, Bridges 2008",
    colours: 'Butter',
    page: '6:1',
    pageFor: k => (/road|back/.test(k) ? '6:1' : '1:1'),
    dice: true,
    leads: q => (/^(shape|photo)$/.test(q.k) ? [] : ['fit', 'cut']),
    STAGES,
    SHOW,
    full,
    cleanStage,
    kinds: [
      ['road', 'One long road'],
      ['back', 'There and back'],
      ['rows', 'In rows'],
      ['well', 'Into the distance'],
      ['ring', 'Round a ring'],
      ['shape', 'Inside your shape'],
      ['round', 'From the middle'],
      ['slant', 'At an angle'],
      ['four', 'Four corners'],
      ['photo', 'As dark as a photo'],
    ],
    knobs: [
      {
        k: 'path',
        label: 'What becomes what',
        path: STAGES,
        most: 12,
        d: ['squares', 'fish', 'hexes', 'bird', 'diamonds'],
      },
      { k: 'size', label: 'Size', a: 16, b: 120, step: 1, d: 46 },
      { k: 'hold', label: 'Rest between changes', a: 0, b: 1, step: 0.01, d: 0.5 },
      { k: 'free', label: 'Set free at the end', a: 0, b: 1, step: 0.01, d: 0 },
      { k: 'gap', label: 'Line between', a: 0, b: 1, step: 0.01, d: 0.3 },
      { k: 'lag', label: 'Edges first, or corners first', a: -1, b: 1, step: 0.01, d: 0 },
      { k: 'turns', label: 'One side after another', a: 0, b: 1, step: 0.01, d: 0 },
      { k: 'rag', label: 'Ragged front', a: 0, b: 1, step: 0.01, d: 0, when: q => !/well|ring|four/.test(q.k) },
      { k: 'amp', label: 'Curl of the edges', a: 0, b: 1.35, step: 0.01, d: 1 },
    ],
    extra: {
      rows: [{ k: 'rows', label: 'Rows', a: 2, b: 9, step: 1, d: 4 }],
      ring: [{ k: 'hole', label: 'Hole in the middle', a: 0.1, b: 0.8, step: 0.01, d: 0.3 }],
      shape: [
        { k: 'soft', label: 'Width of the change', a: 0.3, b: 5, step: 0.1, d: 1.4 },
        { k: 'pale', label: 'Paler outside', a: 0, b: 1, step: 0.01, d: 0.6 },
      ],
      photo: [{ k: 'pale', label: 'Paler where it is light', a: 0, b: 1, step: 0.01, d: 0.85 }],
      slant: [{ k: 'ang', label: 'Direction', a: 0, b: 360, step: 1, d: 45, unit: '°' }],
    },
    more: [
      { k: 'inside', label: 'Draw what is inside', ck: 1, d: true },
      { k: 'both', label: 'Set free at both ends', ck: 1, d: false },
      { k: 'down', label: 'Run downwards', ck: 1, d: false },
    ],
    gen(q, R, look) {
      const p = q.p,
        b = R.box,
        wide = b[2] - b[0],
        high = b[3] - b[1],
        m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        steps = p.path.length * (q.k == 'back' ? 2 : 1) - (q.k == 'back' ? 1 : 0),
        room =
          (q.k == 'rows' ? wide * p.rows : !/road|back/.test(q.k) ? 1e9 : p.down != high > wide * 1.02 ? high : wide) /
          steps,
        field = /^(shape|round|slant|four|photo)$/.test(q.k),
        s = max(
          6,
          field
            ? min(p.size, R.page ? 1e9 : G.girth(R) * (q.k == 'shape' ? 0.5 : 0.62))
            : min(p.size * (q.k == 'ring' ? 0.62 : 1), room / 4.6, R.page ? 1e9 : G.girth(R) * 0.62),
        ),
        n0 = look && look.st ? new Set(look.flat || []).size : 3,
        fine = look && look.quick ? 2 : 1,
        fill = [],
        rim = [],
        inn = [];
      let path = p.path.length ? p.path : ['squares'];
      if (q.k == 'back' && path.length > 1) path = [...path, ...path.slice(0, -1).reverse()];
      if (q.k == 'four') path = [0, 1, 2, 3].map(i => path[i % path.length]);
      const st_ = path.map(full),
        blend = {
          lag: p.lag,
          turns: p.turns,
          rag: p.rag,
          amp: p.amp,
          seed: q.seed,
          len: st_.map(x => x.len || 1),
          hold: p.hold,
        };
      // colours of their own: every stage may bring some, and a figure may sink into the ground
      const zoo = idea.zoo,
        painted =
          !!zoo && look && look.st && (st_.some(x => x.col || x.show) || (p.pale > 0 && /^(shape|photo)$/.test(q.k))),
        ink = painted ? zoo.palette(look).slice(1) : [],
        gr = painted ? zoo.palette(look)[0] : '',
        own = [],
        ownAt = new Map(),
        inkOf = c => {
          if (!ownAt.has(c)) {
            own.push(c);
            ownAt.set(c, own.length);
          }
          return ownAt.get(c);
        },
        coat = (H, L, j, prog) => {
          let c = null,
            sum = 0;
          for (const [k, g] of L) {
            const x = st_[k],
              i = H.tones[k][j] - 1,
              col = hides(x, j) ? gr : x.col ? x.col[j % x.col.length] : ink[i % ink.length];
            sum += g;
            c = c ? zoo.blend(c, col, round((g / sum) * 12) / 12) : col;
          }
          if (/^(shape|photo)$/.test(q.k) && p.pale)
            c = zoo.blend(c, gr, round(p.pale * clamp(1 - prog, 0, 1) * 14) / 14);
          return c == gr ? 0 : inkOf(c);
        };
      const w = p.gap * s * 0.055;
      let gn = 0;
      const put = (H, u, v, to, k, prog, grown = 1) => {
        const t = tile(H, u, v, fine),
          c0 = place(H, u, v),
          tail = x => clamp((x - (1 - 1.1 / path.length)) * path.length * 0.95, 0, 1),
          ends = q.k == 'four' ? 0 : p.free * max(tail(prog), p.both ? tail(1 - prog) : 0),
          r = i => dice(u * 7919 + v * 104729 + i * 31 + q.seed),
          f = 1 - 0.5 * ends,
          turn = (r(1) - 0.5) * ends * 1.1,
          dx = (r(2) - 0.5) * ends * 0.35,
          dy = (r(3) - 0.5) * ends * 0.35,
          cs = cos(turn),
          sn = sin(turn),
          loose = ends
            ? z => {
                const x = (z[0] - c0[0]) * f,
                  y = (z[1] - c0[1]) * f;
                return to([c0[0] + dx + x * cs - y * sn, c0[1] + dy + x * sn + y * cs]);
              }
            : to,
          Q = t.P.map(loose);
        if (Q.length < 3) return;
        const L = weights(H, [u, v], c0, -1),
          stage = L.reduce((a, b) => (b[1] > a[1] ? b : a))[0],
          j = mod(u - v, 3),
          c = painted ? coat(H, L, j, prog) : H.tones[stage][j],
          g = 'm' + gn++,
          o = clamp(prog, 0, 1),
          k1 = k * grown;
        fill.push({ P: [Q], c, o, g });
        if (w > 0.1) rim.push({ L: Q, closed: true, w: max(0.3, w * grown), c: 0, o, g });
        if (p.inside)
          for (const i of inside(H, u, v, t)) {
            const L = i.P.map(loose),
              a = i.a < 1 ? i.a : 0;
            if (i.w) inn.push({ L, w: max(0.25, round(i.w * f * k1 * 20) / 20), c: 0, closed: !!i.z, o, g, a });
            else inn.push({ P: [L], c: 0, o, g, a });
          }
      };
      const facts = () => [
          ['Tiles', String(gn)],
          ['Changes', String(max(0, path.length - 1))],
        ],
        done = (more = {}) => ({
          layers: [{ items: [...fill.sort((a, b) => a.c - b.c), ...rim, ...inn], tight: true }],
          clip: true,
          rule: [],
          facts: facts(),
          ...(own.length ? { own } : {}),
          ...more,
        });
      const colours = min(4, max(3, n0));
      const over = (H, x0, x1, half, each, row = 0, rows = 1) => {
        // every name whose tile can touch this piece of the road
        for (const [i, [u, v, c]] of H.names.entries()) {
          if (i % 64 == 0) look?.progress?.((row + i / H.names.length) / rows);
          if (c[0] > x0 - 1.5 && c[0] < x1 + 1.5 && abs(c[1]) < half + 1.4) each(u, v, c);
        }
      };
      if (field) {
        let sheet = R,
          B = b,
          P = null,
          four = null;
        if (q.k == 'shape') {
          const c = min(wide, high) * 0.33,
            far = R.page ? (x, y) => c - hypot(x - m[0], y - m[1]) : (x, y) => R.d(x, y),
            full_ = p.soft * s * max(2, path.length);
          if (!R.page) {
            const e = max(34, s * 1.6);
            B = [b[0] - e, b[1] - e, b[2] + e, b[3] + e];
            const g = [(B[2] - B[0]) / 2, (B[3] - B[1]) / 2];
            sheet = {
              box: B,
              page: g,
              rings: [
                [
                  [B[0], B[1]],
                  [B[2], B[1]],
                  [B[2], B[3]],
                  [B[0], B[3]],
                ],
              ],
              d: (x, y) => min(x - B[0], B[2] - x, y - B[1], B[3] - y),
            };
          }
          P = o => 0.5 + far(o[0] * s + m[0], o[1] * s + m[1]) / full_;
        } else if (q.k == 'round') {
          const r = hypot(wide, high) / 2;
          P = o => (hypot(o[0], o[1]) * s) / r;
        } else if (q.k == 'slant') {
          const c = cos((p.ang * PI) / 180),
            z = sin((p.ang * PI) / 180),
            r = (abs(c) * wide + abs(z) * high) / s;
          P = o => 0.5 + (o[0] * c + o[1] * z) / r;
        } else if (q.k == 'four') four = o => [0.5 + (o[0] * s) / wide, 0.5 + (o[1] * s) / high];
        else {
          const A = idea.album,
            pic = A && A.get(q.img),
            I = pic && pic.read,
            dark = look && look.light === false;
          if (I && I.tone) {
            const k = max(wide / I.w, high / I.h),
              one = (x, y) => {
                const i = clamp(floor(I.w / 2 + x / k), 0, I.w - 1),
                  j = clamp(floor(I.h / 2 + y / k), 0, I.h - 1),
                  e = j * I.w + i,
                  a = I.F[3][e];
                return a > 0.4 ? I.tone(I.F[0][e] / a) : 1;
              };
            P = o => {
              let v = 0;
              for (const [x, y] of SPOTS) v += one((o[0] + x) * s, (o[1] + y) * s);
              v /= SPOTS.length;
              return dark ? v : 1 - v;
            };
          } else P = o => 0.5 + 0.5 * sin(o[0] * 0.5) * cos(o[1] * 0.5);
        }
        const H = even(path, {
            ...blend,
            p: P,
            four,
            box: [(B[0] - m[0]) / s, (B[1] - m[1]) / s, (B[2] - m[0]) / s, (B[3] - m[1]) / s],
          }),
          to = z => [m[0] + z[0] * s, m[1] + z[1] * s];
        H.tones = tones(path.length, colours);
        for (const [i, [u, v, c]] of H.names.entries()) {
          if (i % 64 == 0) look?.progress?.(i / H.names.length);
          put(H, u, v, to, s, four ? hypot(...c) / hypot(wide / s, high / s) : clamp(P(c), 0, 1));
        }
        return done(sheet == R ? {} : { R: sheet, risen: true, room: B });
      }
      if (q.k == 'well') {
        // the road runs from the rim to the middle; a wheel of twelve closes on every tiling and every colour
        const far = hypot(wide, high) / 2,
          count = 12 * max(1, round((TAU * min(wide, high) * 0.5) / (s * 1.12) / 12)),
          deep = Math.log(far / (min(wide, high) * 0.5 * 0.014)),
          H = lay(path, { long: deep, ...blend, wrap: TAU / count, loop: false });
        H.tones = tones(path.length, colours);
        const to = z => {
          const r = far * exp(-z[0]);
          return [m[0] + r * sin(z[1]), m[1] - r * cos(z[1])];
        };
        const last = floor((H.all.length - 1 - H.s0) / H.Q) - 1;
        const first = ceil(-H.s0 / H.Q) + 1;
        for (let u = first; u <= last; u++) {
          look?.progress?.((u - first) / (last - first + 1));
          const x = xOf(H, u);
          if (x < (-TAU / count) * 2 || x > deep) continue;
          const v0 = round(middle(H, u) - count / 2);
          for (let v = v0; v < v0 + count; v++) {
            const c = place(H, u, v),
              r = far * exp(-c[0]),
              z = to(c),
              e = (r * TAU) / count;
            if (z[0] < b[0] - e * 2 || z[0] > b[2] + e * 2 || z[1] < b[1] - e * 2 || z[1] > b[3] + e * 2) continue;
            put(H, u, v, to, r, clamp(c[0] / deep, 0, 1), min(1, e / s));
          }
        }
        return done();
      }
      if (q.k == 'ring') {
        const rad = R.page ? min(wide, high) * 0.485 : hypot(wide, high) / 2,
          hole = R.page ? p.hole : 0.12,
          mid = rad * sqrt(hole),
          L0 = (TAU * mid) / s,
          H = lay(path, { long: L0, ...blend, loop: true });
        H.tones = tones(path.length, 3);
        // close the ring: after N columns and M steps across, the first tiling and its colours have to come round again
        let best = null;
        for (let N = max(3, round(H0(H, L0) * 0.8)); N <= H0(H, L0) * 1.25 + 2; N++) {
          const r = middle(H, N);
          for (let M = floor(r) - 12; M <= r + 12; M++) {
            if (mod(N - M, 3) || !H.V[0].slides(N, M)) continue;
            const bad = abs(M - r) / N + 1.2 * abs(Math.log(xOf(H, N) / L0));
            if (!best || bad < best.bad) best = { bad, N, M };
          }
        }
        const { N, M } = best,
          z1 = lay(path, { long: xOf(H, N), ...blend, loop: true });
        z1.tones = H.tones;
        const off = (M - middle(z1, N)) / N,
          long = xOf(z1, N);
        for (let i = 0; i < z1.all.length; i++) z1.all[i].r += (off * (i - z1.s0)) / z1.Q; // a very slight lean shares out what is missing
        const k = TAU / long,
          to = z => {
            const r = mid * exp(-k * z[1]);
            return [m[0] + r * sin(k * z[0]), m[1] - r * cos(k * z[0])];
          },
          top = Math.log(rad / mid) / k,
          low = Math.log(mid / (rad * hole)) / k;
        for (let u = 0; u < N; u++) {
          look?.progress?.(u / N);
          const r = middle(z1, u),
            B = z1.all[u * z1.Q + z1.s0].b;
          for (let v = ceil(r - top / abs(B[1]) - 2); v <= r + low / abs(B[1]) + 2; v++) {
            const c = place(z1, u, v);
            if (c[1] < -top - 1.2 || c[1] > low + 1.2) continue;
            const g = exp(-k * c[1]);
            put(z1, u, v, to, s * g, mod(c[0] / long, 1), g);
          }
        }
        const circle = r =>
            Array.from({ length: 160 }, (_, i) => [m[0] + r * sin((i / 160) * TAU), m[1] - r * cos((i / 160) * TAU)]),
          D = done();
        D.layers[0].within = { rings: [circle(rad), circle(rad * hole)] };
        return D;
      }
      if (q.k == 'rows') {
        const n = p.rows,
          air = high * 0.02,
          tall = (high - air * (n - 1)) / n,
          H = relax(lay(path, { long: (wide * n) / s, ...blend }), tall / 2 / s);
        H.tones = tones(path.length, colours);
        const layers = [];
        for (let i = 0; i < n; i++) {
          fill.length = rim.length = inn.length = 0;
          const y = b[1] + i * (tall + air) + tall / 2,
            to = z => [b[0] + z[0] * s - i * wide, y + z[1] * s];
          over(H, (i * wide) / s, ((i + 1) * wide) / s, tall / 2 / s, (u, v, c) =>
            put(H, u, v, to, s, clamp(c[0] / H.long, 0, 1)),
            i, n,
          );
          layers.push({
            items: [...fill.sort((a, b) => a.c - b.c), ...rim, ...inn],
            tight: true,
            within: {
              rings: [
                [
                  [b[0], y - tall / 2],
                  [b[2], y - tall / 2],
                  [b[2], y + tall / 2],
                  [b[0], y + tall / 2],
                ],
              ],
            },
          });
        }
        return R.page
          ? { layers, clip: true, rule: [], facts: facts(), ...(own.length ? { own } : {}) }
          : {
              layers: [{ items: layers.flatMap(l => l.items), tight: true }],
              clip: true,
              rule: [],
              facts: facts(),
              ...(own.length ? { own } : {}),
            };
      }
      const down = p.down != high > wide * 1.02,
        long = (down ? high : wide) / s,
        half = (down ? wide : high) / 2 / s,
        H = relax(lay(path, { long, ...blend, down }), half);
      H.tones = tones(path.length, colours);
      const to = down ? z => [m[0] - z[1] * s, b[1] + z[0] * s] : z => [b[0] + z[0] * s, m[1] + z[1] * s];
      over(H, 0, long, half, (u, v, c) => put(H, u, v, to, s, clamp(c[0] / long, 0, 1)));
      return done();
    },
    how: q => [
      'Every tile here has six neighbours, whatever it looks like. So a square, a fish and a bird can carry the same address, and every edge of one has a partner in the other.',
      ...(q.k == 'shape'
        ? [
            'Outside your shape stands the first tiling, inside the last. Nothing is drawn round it: you see it because the tiles change.',
          ]
        : q.k == 'photo'
          ? [
              'The photo only says how far the change has come: light places keep the first tiling, dark places reach the last.',
            ]
          : []),
      'Each edge walks slowly from its place in the first picture to its place in the next. Two neighbours share that edge, so no gap can ever open.',
      ...(q.k == 'well'
        ? ['Towards the middle everything shrinks by the same share at every step, and would go on for ever.']
        : []),
    ],
    parts: { named, lay, even, relax, tile, DIR },
  };
  const SPOTS = [
    [0, 0],
    [0.3, 0],
    [-0.3, 0],
    [0, 0.3],
    [0, -0.3],
  ];
  const H0 = (H, long) => {
    let u = 1;
    while (xOf(H, u) < long && u < 4000) u++;
    return u;
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
