/* Figures that fit together without a gap. A tile's edge is cut at a few corners; each piece of edge is tied to another piece
   (or to itself) by a slide, a turn or a slide with a mirror. That is all it takes for copies to cover the plane.
   Nine ways to tie the edge; `fit` finds, for any outline, the way and the corners that change the outline least.
   After Heesch and Kienzle (the kinds of tile) and Koizumi and Sugihara (the nearest tile as a least-squares problem). */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, PI } = Math,
    TAU = 2 * PI,
    mod = (a, n) => ((a % n) + n) % n;

  /* ---------- points that depend linearly on a few numbers ---------- */
  const form = (m, i) => {
      const x = new Float64Array(m),
        y = new Float64Array(m);
      if (i != null) {
        x[i] = 1;
        y[i + 1] = 1;
      }
      return { x, y };
    },
    one = (m, i, k = 1) => {
      const f = form(m);
      f.x[i] = k;
      return f;
    },
    up = (m, i, k = 1) => {
      const f = form(m);
      f.y[i] = k;
      return f;
    };
  const add = (a, b, k = 1) => ({ x: a.x.map((v, i) => v + k * b.x[i]), y: a.y.map((v, i) => v + k * b.y[i]) }),
    spin = (a, g) => {
      const c = cos(g),
        s = sin(g);
      return { x: a.x.map((v, i) => c * v - s * a.y[i]), y: a.y.map((v, i) => s * a.x[i] + c * v) };
    },
    flip = a => ({ x: a.x.slice(), y: a.y.map(v => -v) });
  const round_ = (p, c, g) => add(c, spin(add(p, c, -1), g)); // p turned about c

  /* A kind: { id, name, m: numbers, c: corners, ties: [[edge, edge, turn, mirrored, t]] , half: [edges that turn about their own middle] }
   a tie sends point p of the first edge to  turn(p) + t  on the second */
  const D = PI / 180;
  function kindT6() {
    const m = 8,
      c0 = form(m, 0),
      v1 = form(m, 2),
      v2 = form(m, 4),
      v3 = form(m, 6),
      c1 = add(c0, v1),
      c2 = add(c1, v2),
      c3 = add(c2, v3),
      c4 = add(c3, v1, -1),
      c5 = add(c4, v2, -1);
    return {
      id: 'slide',
      name: 'Three slides',
      group: 'p1',
      m,
      c: [c0, c1, c2, c3, c4, c5],
      ties: [
        [0, 3, 0, 0, add(c4, c0, -1)],
        [1, 4, 0, 0, add(c5, c1, -1)],
        [2, 5, 0, 0, add(c0, c2, -1)],
      ],
      half: [],
    };
  }
  function kindTCC() {
    const m = 10,
      [c0, c1, c2, c3, c5] = [0, 2, 4, 6, 8].map(i => form(m, i)),
      c4 = add(c3, add(c1, c0, -1), -1);
    return {
      id: 'half',
      name: 'A slide and four half-turns',
      group: 'p2',
      m,
      c: [c0, c1, c2, c3, c4, c5],
      ties: [[0, 3, 0, 0, add(c4, c0, -1)]],
      half: [1, 2, 4, 5],
    };
  }
  function kindC3(s) {
    const m = 6,
      g = s * 120 * D,
      o = form(m, 0),
      c1 = form(m, 2),
      c0 = form(m, 4),
      c3 = round_(c1, o, -g),
      c5 = round_(c3, o, -g),
      c2 = round_(c0, c1, g),
      c4 = round_(c2, c3, g);
    return {
      id: 'three',
      name: 'Three turns of a third',
      group: 'p3',
      s,
      m,
      c: [c0, c1, c2, c3, c4, c5],
      ties: [
        [0, 1, g, 0, add(c1, spin(c1, g), -1)],
        [2, 3, g, 0, add(c3, spin(c3, g), -1)],
        [4, 5, g, 0, add(c5, spin(c5, g), -1)],
      ],
      half: [],
    };
  }
  function kindC4(s) {
    const m = 6,
      g = s * 90 * D,
      [c1, c2, c4] = [0, 2, 4].map(i => form(m, i)),
      c3 = round_(c1, c2, g),
      c0 = round_(c3, c4, g);
    return {
      id: 'four',
      name: 'Quarter turns',
      group: 'p4',
      s,
      m,
      c: [c0, c1, c2, c3, c4],
      ties: [
        [1, 2, g, 0, add(c2, spin(c2, g), -1)],
        [3, 4, g, 0, add(c4, spin(c4, g), -1)],
      ],
      half: [0],
    };
  }
  function kindC6(s) {
    const m = 6,
      g = s * 120 * D,
      h = s * 60 * D,
      [c1, c2, c4] = [0, 2, 4].map(i => form(m, i)),
      c3 = round_(c1, c2, g),
      c0 = round_(c3, c4, h);
    return {
      id: 'six',
      name: 'Turns of a sixth, a third and a half',
      group: 'p6',
      s,
      m,
      c: [c0, c1, c2, c3, c4],
      ties: [
        [1, 2, g, 0, add(c2, spin(c2, g), -1)],
        [3, 4, h, 0, add(c4, spin(c4, h), -1)],
      ],
      half: [0],
    };
  }
  function kindPG6() {
    const m = 7,
      c0 = form(m, 0),
      c1 = form(m, 2),
      g = one(m, 4),
      h = up(m, 5, 2),
      h2 = up(m, 6, 2),
      c2 = add(add(flip(c1), g), h),
      c3 = add(c1, g, 2),
      c4 = add(c0, g, 2),
      c5 = add(add(flip(c4), g, -1), h2);
    return {
      id: 'steps',
      name: 'A slide and two footsteps',
      group: 'pg',
      free: true,
      m,
      c: [c0, c1, c2, c3, c4, c5],
      ties: [
        [0, 3, 0, 0, add(g, g)],
        [1, 2, 0, 1, add(g, h)],
        [4, 5, 0, 1, add(h2, g, -1)],
      ],
      half: [],
    };
  }
  function kindPG4() {
    const m = 5,
      c0 = form(m, 0),
      b = up(m, 2),
      g = one(m, 3),
      h = up(m, 4, 2),
      c3 = add(c0, b),
      G1 = p => add(add(flip(p), g), h),
      c2 = G1(c0),
      c1 = G1(c3);
    return {
      id: 'steps4',
      name: 'A slide and a footstep',
      group: 'pg',
      free: true,
      m,
      c: [c0, c1, c2, c3],
      ties: [
        [0, 2, 0, 0, b],
        [3, 1, 0, 1, add(g, h)],
      ],
      half: [],
    };
  }
  const KINDS = [
      kindT6(),
      kindTCC(),
      kindC3(1),
      kindC3(-1),
      kindC4(1),
      kindC4(-1),
      kindC6(1),
      kindC6(-1),
      kindPG6(),
      kindPG4(),
    ],
    kindOf = (id, s) => KINDS.find(k => k.id == id && (!k.s || k.s == (s || 1)));

  /* ---------- the nearest tile ---------- */
  function solve(A, b, m) {
    // a small symmetric system, in place
    for (let i = 0; i < m; i++) {
      let d = A[i * m + i];
      for (let k = 0; k < i; k++) d -= A[i * m + k] ** 2;
      if (d < 1e-9) d = 1e-9;
      d = sqrt(d);
      A[i * m + i] = d;
      for (let j = i + 1; j < m; j++) {
        let s = A[j * m + i];
        for (let k = 0; k < i; k++) s -= A[j * m + k] * A[i * m + k];
        A[j * m + i] = s / d;
      }
    }
    for (let i = 0; i < m; i++) {
      let s = b[i];
      for (let k = 0; k < i; k++) s -= A[i * m + k] * b[k];
      b[i] = s / A[i * m + i];
    }
    for (let i = m - 1; i >= 0; i--) {
      let s = b[i];
      for (let k = i + 1; k < m; k++) s -= A[k * m + i] * b[k];
      b[i] = s / A[i * m + i];
    }
    return b;
  }
  const M = 9; // places looked at on each piece of edge while searching
  function trial(K, g, N, cut) {
    // g: 2N numbers, an even walk round the outline; cut: corner places, 0..N, in order
    const m = K.m,
      k = K.c.length,
      A = trial.A || (trial.A = new Float64Array(144)),
      b = trial.b || (trial.b = new Float64Array(12));
    A.fill(0, 0, m * m);
    b.fill(0, 0, m);
    let rest = 0;
    const px = s => {
      s = mod(s, N);
      const i = floor(s),
        f = s - i,
        j = i + 1 == N ? 0 : i + 1;
      return [g[2 * i] + f * (g[2 * j] - g[2 * i]), g[2 * i + 1] + f * (g[2 * j + 1] - g[2 * i + 1])];
    };
    const want = (f, x, y, w) => {
      for (let i = 0; i < m; i++) {
        const a = f.x[i],
          c = f.y[i];
        if (!a && !c) continue;
        b[i] += w * (a * x + c * y);
        for (let j = 0; j <= i; j++) A[i * m + j] += w * (a * f.x[j] + c * f.y[j]);
      }
      rest += w * (x * x + y * y);
    };
    const from = e => cut[e],
      to = e => (e + 1 < k ? cut[e + 1] : cut[0] + N),
      P = [];
    for (let e = 0; e < k; e++) {
      const a = from(e),
        l = to(e) - a,
        L = new Float64Array(2 * M);
      for (let i = 0; i < M; i++) {
        const q = px(a + (l * (i + 1)) / (M + 1));
        L[2 * i] = q[0];
        L[2 * i + 1] = q[1];
      }
      P.push(L);
      const q = px(a);
      want(K.c[e], q[0], q[1], N / (M + 1) / k);
    }
    for (const [e, f, turn, mir, t] of K.ties) {
      const c = cos(turn),
        s = sin(turn),
        E = P[e],
        F = P[f],
        le = to(e) - from(e),
        lf = to(f) - from(f),
        w = (le + lf) / 2 / (M + 1) / 2;
      let sx = 0,
        sy = 0,
        q = 0;
      for (let i = 0; i < M; i++) {
        let x = E[2 * i],
          y = E[2 * i + 1];
        if (mir) y = -y;
        const j = mir ? i : M - 1 - i,
          u = F[2 * j] - (c * x - s * y),
          v = F[2 * j + 1] - (s * x + c * y);
        sx += u;
        sy += v;
        q += u * u + v * v;
      }
      sx /= M;
      sy /= M;
      rest += w * (q - M * (sx * sx + sy * sy));
      want(t, sx, sy, w * M);
      rest += ((0.12 * (le - lf) ** 2) / N) * scale(g, N);
    }
    for (const e of K.half) {
      const E = P[e],
        w = (to(e) - from(e)) / (M + 1) / 2;
      let sx = 0,
        sy = 0,
        q = 0;
      for (let i = 0; i < M; i++) {
        const u = E[2 * i] + E[2 * (M - 1 - i)],
          v = E[2 * i + 1] + E[2 * (M - 1 - i) + 1];
        sx += u;
        sy += v;
        q += u * u + v * v;
      }
      sx /= M;
      sy /= M;
      rest += w * 0.5 * (q - M * (sx * sx + sy * sy));
      const T = K.sum[e];
      want(T, sx, sy, w * M * 0.5);
    }
    const b0 = b.slice(0, m);
    solve(A, b, m);
    let r = rest;
    for (let i = 0; i < m; i++) r -= b0[i] * b[i];
    return r;
  }
  const scale = (g, N) => g.unit || (g.unit = ((4 * PI * PI) / N / N) * 900);
  for (const K of KINDS) K.sum = K.c.map((c, e) => add(c, K.c[(e + 1) % K.c.length]));
  const areaOf = P => {
    let s = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    return s / 2;
  };
  function evenly(P, n) {
    // n places round a closed line, the same distance apart
    const L = [0];
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length];
      L.push(L[i] + hypot(b[0] - a[0], b[1] - a[1]));
    }
    const T = L[P.length],
      O = [];
    for (let i = 0, j = 0; i < n; i++) {
      const s = (T * i) / n;
      while (L[j + 1] < s) j++;
      const a = P[j],
        b = P[(j + 1) % P.length],
        f = (s - L[j]) / (L[j + 1] - L[j] || 1);
      O.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
    }
    return O;
  }
  function normal(P) {
    // middle at 0, area 1, always the same way round
    const A = areaOf(P),
      Q = A < 0 ? P.slice().reverse() : P,
      k = 1 / sqrt(abs(A));
    let x = 0,
      y = 0;
    for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
      const c = Q[j][0] * Q[i][1] - Q[i][0] * Q[j][1];
      x += (Q[j][0] + Q[i][0]) * c;
      y += (Q[j][1] + Q[i][1]) * c;
    }
    const s = 6 * areaOf(Q);
    x /= s;
    y /= s;
    return { P: Q.map(p => [(p[0] - x) * k, (p[1] - y) * k]), k, m: [x, y], turned: A < 0 };
  }
  const flat = P => {
      const g = new Float64Array(2 * P.length);
      P.forEach((p, i) => {
        g[2 * i] = p[0];
        g[2 * i + 1] = p[1];
      });
      return g;
    },
    turnedBy = (P, a) => (a ? P.map(([x, y]) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)]) : P);
  const dice = s => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  function crossed(P0) {
    const P = P0.filter((p, i) => {
        const q = P0[(i + 1) % P0.length];
        return hypot(p[0] - q[0], p[1] - q[1]) > 1e-7;
      }),
      n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i],
        b = P[(i + 1) % n],
        x0 = min(a[0], b[0]),
        x1 = max(a[0], b[0]),
        y0 = min(a[1], b[1]),
        y1 = max(a[1], b[1]);
      for (let j = i + 2; j < n; j++) {
        if (!i && j == n - 1) continue;
        const c = P[j],
          d = P[(j + 1) % n];
        if (max(c[0], d[0]) < x0 || min(c[0], d[0]) > x1 || max(c[1], d[1]) < y0 || min(c[1], d[1]) > y1) continue;
        const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
      }
    }
    return false;
  }
  const EDGE = 26; // places kept on each piece of edge of a finished tile
  function build(K, P, cut) {
    // the tile itself: corners, then each edge made equal to its partner
    const N = P.length,
      g = flat(P);
    trial(K, g, N, cut);
    const z = Array.from(trial.b.slice(0, K.m)),
      at = f => {
        let x = 0,
          y = 0;
        for (let i = 0; i < K.m; i++) {
          x += f.x[i] * z[i];
          y += f.y[i] * z[i];
        }
        return [x, y];
      };
    const k = K.c.length,
      px = s => {
        s = mod(s, N);
        const i = floor(s),
          f = s - i,
          a = P[i],
          b = P[(i + 1) % N];
        return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
      },
      E = [];
    for (let e = 0; e < k; e++) {
      const a = cut[e],
        b = e + 1 < k ? cut[e + 1] : cut[0] + N;
      E.push(Array.from({ length: EDGE + 1 }, (_, i) => px(a + ((b - a) * i) / EDGE)));
    }
    const c = K.c.map(at),
      T = {
        id: K.id,
        s: K.s || 0,
        z,
        E: E.map((L, e) => {
          const a = c[e],
            b = c[(e + 1) % k],
            p = L[0],
            q = L[EDGE];
          return L.map((v, i) => {
            const f = i / EDGE;
            return [
              v[0] + (1 - f) * (a[0] - p[0]) + f * (b[0] - q[0]),
              v[1] + (1 - f) * (a[1] - p[1]) + f * (b[1] - q[1]),
            ];
          });
        }),
      };
    return tied(T, true);
  }
  function ends(T) {
    const K = kindOf(T.id, T.s),
      z = T.z,
      at = f => {
        let x = 0,
          y = 0;
        for (let i = 0; i < K.m; i++) {
          x += f.x[i] * z[i];
          y += f.y[i] * z[i];
        }
        return [x, y];
      };
    return { K, at, c: K.c.map(at) };
  }
  function tied(T, both, lead = -1) {
    // both: partners meet half-way; otherwise the edge `lead` decides
    const { K, at } = ends(T);
    for (const [e, f, turn, mir, t] of K.ties) {
      const v = at(t),
        c = cos(turn),
        s = sin(turn),
        A = T.E[e],
        B = T.E[f],
        go = ([x, y]) => {
          if (mir) y = -y;
          return [c * x - s * y + v[0], s * x + c * y + v[1]];
        },
        back = ([x, y]) => {
          x -= v[0];
          y -= v[1];
          const a = c * x + s * y,
            b = -s * x + c * y;
          return [a, mir ? -b : b];
        },
        n = A.length - 1,
        j = i => (mir ? i : n - i);
      for (let i = 0; i <= n; i++) {
        let p = A[i];
        if (both) {
          const q = back(B[j(i)]);
          p = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        } else if (lead == f) p = back(B[j(i)]);
        A[i] = p;
        B[j(i)] = go(p);
      }
    }
    for (const e of K.half) {
      const v = at(K.sum[e]),
        A = T.E[e],
        n = A.length - 1;
      for (let i = 0; i <= n / 2; i++) {
        let p = A[i],
          q = [v[0] - A[n - i][0], v[1] - A[n - i][1]];
        if (both) p = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        else if (lead == e + 0.5) p = q;
        A[i] = p;
        A[n - i] = [v[0] - p[0], v[1] - p[1]];
      }
    }
    return T;
  }
  const outline = T => T.E.flatMap(L => L.slice(0, -1));
  function* search(P0, o = {}) {
    // P0: any closed outline; yields how far it has come, returns the tiles, best first
    const N = o.N || 90,
      base = normal(evenly(P0, N)),
      rnd = dice(o.seed || 7),
      found = [],
      kinds = KINDS.filter(K => !o.only || o.only.includes(K.id));
    let done = 0;
    for (const K of kinds) {
      const k = K.c.length,
        angles = K.free ? Array.from({ length: 12 }, (_, i) => (i * PI) / 12) : [0],
        L = [];
      for (const a of angles) {
        const P = turnedBy(base.P, a),
          g = flat(P),
          tries = K.free ? 5 : o.tries || 26;
        for (let t = 0; t < tries; t++) {
          let cut = [];
          while (cut.length < k) {
            const c = floor(rnd() * N);
            if (!cut.includes(c)) cut.push(c);
          }
          cut.sort((x, y) => x - y);
          let v = trial(K, g, N, cut),
            jump = 16;
          while (jump >= 1) {
            let better = false;
            for (let i = 0; i < k; i++)
              for (const d of [-jump, jump]) {
                const q = cut.slice();
                q[i] += d;
                const lo = i ? q[i - 1] : q[k - 1] - N,
                  hi = i + 1 < k ? q[i + 1] : q[0] + N;
                if (q[i] < lo + 2 || q[i] > hi - 2) continue;
                const w = trial(K, g, N, q);
                if (w < v - 1e-9) {
                  v = w;
                  cut = q;
                  better = true;
                }
              }
            for (const d of [-jump, jump]) {
              const q = cut.map(c => c + d),
                w = trial(K, g, N, q);
              if (w < v - 1e-9) {
                v = w;
                cut = q;
                better = true;
              }
            }
            if (!better) jump >>= 1;
          }
          L.push({ v, cut, a });
        }
      }
      L.sort((p, q) => p.v - q.v);
      const seen = new Set();
      let kept = 0;
      for (const q of L) {
        const key =
          q.cut
            .map(c => round(mod(c, N) / 3))
            .sort()
            .join() + q.a.toFixed(1);
        if (seen.has(key)) continue;
        seen.add(key);
        const P = turnedBy(base.P, q.a),
          T = build(K, P, q.cut),
          O = outline(T),
          A = areaOf(O);
        if (!(A > 0.5) || A > 1.8 || crossed(O)) continue;
        T.err = q.v / N;
        T.turn = q.a;
        T.goal = q.cut;
        T.bend = T.err;
        found.push(T);
        if (++kept >= (o.keep || 3)) break;
      }
      yield ++done / kinds.length;
    }
    found.sort((p, q) => p.err - q.err);
    return { tiles: found, base: base.P, norm: base, N };
  }
  const fit = (P, o) => {
    const S = search(P, o);
    let r;
    while (!(r = S.next()).done);
    return r.value;
  };

  /* ---------- where the copies lie ---------- */
  function group(T) {
    // the steps a and b, and the moves [cos, sin, mirrored, x, y] of the copies in one cell
    const { K, at, c } = ends(T),
      rot = (p, g) => [cos(g), sin(g), 0, p[0] - cos(g) * p[0] + sin(g) * p[1], p[1] - sin(g) * p[0] - cos(g) * p[1]],
      sub = (p, q) => [p[0] - q[0], p[1] - q[1]],
      ap = (m, p) => {
        const y = m[2] ? -p[1] : p[1];
        return [m[0] * p[0] - m[1] * y + m[3], m[1] * p[0] + m[0] * y + m[4]];
      },
      I = [1, 0, 0, 0, 0];
    let a, b, L;
    if (K.id == 'slide') {
      a = sub(c[4], c[0]);
      b = sub(c[5], c[1]);
      L = [I];
    } else if (K.id == 'half') {
      a = sub(c[4], c[0]);
      b = [c[4][0] + c[5][0] - c[1][0] - c[2][0], c[4][1] + c[5][1] - c[1][1] - c[2][1]];
      L = [I, [-1, 0, 0, c[1][0] + c[2][0], c[1][1] + c[2][1]]];
    } else if (K.id == 'three') {
      const g = K.s * 120 * D;
      a = sub(ap(rot(c[3], g), c[1]), c[1]);
      b = turnedBy([a], PI / 3)[0];
      L = [0, 1, 2].map(i => rot(c[1], i * 120 * D));
    } else if (K.id == 'four') {
      a = sub(ap(rot(c[4], K.s * 90 * D), c[2]), c[2]);
      b = turnedBy([a], PI / 2)[0];
      L = [0, 1, 2, 3].map(i => rot(c[2], i * 90 * D));
    } else if (K.id == 'six') {
      a = sub(ap(rot(c[2], K.s * 120 * D), c[4]), c[4]);
      b = turnedBy([a], PI / 3)[0];
      L = [0, 1, 2, 3, 4, 5].map(i => rot(c[4], i * 60 * D));
    } else {
      const t = K.ties.find(t => t[3]),
        v = at(t[4]);
      L = [I, [1, 0, 1, v[0], v[1]]];
      a = [2 * v[0], 0];
      if (K.id == 'steps4') b = at(K.ties[0][4]);
      else {
        const w = at(K.ties[2][4]);
        b = [0, w[1] - v[1]];
      }
    }
    return { a, b, moves: L, ap, name: K.group };
  }
  function coloured(T) {
    // the fewest colours, so that neighbours never share one, repeated on a small net
    const { a, b, moves, ap } = group(T),
      O = outline(T),
      key = p => round(p[0] * 60) + ',' + round(p[1] * 60),
      n = moves.length,
      base = moves.map(m => O.map(p => ap(m, p))),
      mids = base.map(P => {
        let x = 0,
          y = 0;
        for (const p of P) {
          x += p[0];
          y += p[1];
        }
        return [x / P.length, y / P.length];
      }),
      touch = [];
    const far = 2.2 * max(...O.map(p => hypot(p[0] - mids[0][0], p[1] - mids[0][1]))) + 0.01,
      near = (p, L) => L.some(q => abs(p[0] - q[0]) < 0.012 && abs(p[1] - q[1]) < 0.012);
    for (let u = 0; u < n; u++)
      for (let v = 0; v < n; v++)
        for (let i = -4; i <= 4; i++)
          for (let j = -4; j <= 4; j++) {
            if (u == v && !i && !j) continue;
            const t = [i * a[0] + j * b[0], i * a[1] + j * b[1]];
            if (hypot(mids[v][0] + t[0] - mids[u][0], mids[v][1] + t[1] - mids[u][1]) > far) continue;
            const Q = base[v].map(p => [p[0] + t[0], p[1] + t[1]]);
            let s = 0;
            for (const p of base[u]) if (near(p, Q)) s++;
            if (s > 3) touch.push([u, v, i, j]);
          }
    for (const k of [2, 3, 4])
      for (let e = 0; e < k; e++)
        for (let f = 0; f < k; f++) {
          const set = new Array(n).fill(0),
            ok = m => touch.every(([u, v, i, j]) => u > m || v > m || (set[u] - set[v] - i * e - j * f) % k),
            go = m => {
              if (m == n) return true;
              for (let c = 0; c < (m ? k : 1); c++) {
                set[m] = c;
                if (ok(m) && go(m + 1)) return true;
              }
              return false;
            };
          if (go(0)) return { a, b, moves, ap, k, of: (m, i, j) => mod(set[m] + i * e + j * f, k), touch };
        }
    return { a, b, moves, ap, k: 4, of: (m, i, j) => mod(m + i + 2 * j, 4), touch };
  }

  /* ---------- whatever is drawn inside follows the edge ---------- */
  function warp(from, to) {
    // mean value coordinates: from one outline to another with as many points
    const n = from.length;
    return ([x, y]) => {
      const r = new Float64Array(n),
        T = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const p = from[i],
          q = from[(i + 1) % n],
          a = p[0] - x,
          b = p[1] - y,
          c = q[0] - x,
          d = q[1] - y,
          R = (r[i] = hypot(a, b));
        if (R < 1e-7) return to[i].slice();
        const Q = hypot(c, d),
          s = a * d - b * c,
          k = a * c + b * d;
        if (abs(s) < 1e-9 && k < 0) {
          const f = R / (R + Q);
          return [to[i][0] + f * (to[(i + 1) % n][0] - to[i][0]), to[i][1] + f * (to[(i + 1) % n][1] - to[i][1])];
        }
        T[i] = s / (R * Q + k);
      }
      let X = 0,
        Y = 0,
        W = 0;
      for (let i = 0; i < n; i++) {
        const w = (T[(i + n - 1) % n] + T[i]) / r[i];
        X += w * to[i][0];
        Y += w * to[i][1];
        W += w;
      }
      return [X / W, Y / W];
    };
  }
  function pairs(T, base) {
    // the outline that was asked for, point for point beside the tile's own
    const N = base.length,
      P = turnedBy(base, T.turn),
      k = T.goal.length,
      O = [];
    for (let e = 0; e < k; e++) {
      const a = T.goal[e],
        b = e + 1 < k ? T.goal[e + 1] : T.goal[0] + N;
      for (let i = 0; i < EDGE; i++) {
        const s = mod(a + ((b - a) * i) / EDGE, N),
          j = floor(s),
          f = s - j,
          p = P[j],
          q = P[(j + 1) % N];
        O.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]);
      }
    }
    return O;
  }
  function push(T, at, by, reach) {
    // a hand moves the edge; the partner edge follows by itself
    let best = null;
    T.E.forEach((L, e) =>
      L.forEach((p, i) => {
        const d = hypot(p[0] - at[0], p[1] - at[1]);
        if (!best || d < best.d) best = { d, e, i };
      }),
    );
    const L = T.E[best.e],
      n = L.length - 1,
      was = JSON.stringify(T.E),
      { K } = ends(T),
      half = K.half.includes(best.e);
    L.forEach((p, i) => {
      if (!i || i == n) return;
      const d = hypot(L[i][0] - at[0], L[i][1] - at[1]) / reach,
        w = d < 1 ? (1 - d * d) ** 2 * min(1, (3 * i) / n, (3 * (n - i)) / n) : 0;
      if (w) L[i] = [p[0] + by[0] * w, p[1] + by[1] * w];
    });
    tied(T, false, half ? best.e + (best.i > n / 2 ? 0.5 : 0) : best.e);
    if (crossed(outline(T))) {
      T.E = JSON.parse(was);
      return false;
    }
    return true;
  }
  function plain(id, s) {
    // a tile before anything is done to it: straight edges
    const h = sqrt(3) / 2,
      P = {
        slide: [
          [0, 0],
          [1, 0],
          [1.5, h],
          [1, 2 * h],
          [0, 2 * h],
          [-0.5, h],
        ],
        half: [
          [0, 0],
          [1, 0],
          [1.5, h],
          [1, 2 * h],
          [0, 2 * h],
          [-0.5, h],
        ],
      };
    let z;
    const K = kindOf(id, s);
    if (id == 'slide') z = [0, 0, 1, 0, 0.5, h, -0.5, h];
    else if (id == 'half') z = [0, 0, 1, 0, 1.5, h, 1, 2 * h, -0.5, h];
    else if (id == 'three') z = [0, 0, 1, 0, 0.5, K.s * h];
    else if (id == 'four') z = [1, 0, 0, 0, 1, K.s];
    else if (id == 'six') z = [1, 0, 0, 0, 1, K.s * sqrt(3)];
    else if (id == 'steps4') z = [0, 0, 1, 1, 0.5];
    else z = [0, 0, 0.5, 0, 0.75, 0, 0];
    const T = { id, s: K.s || 0, z, E: [] },
      { c } = ends(T);
    T.E = c.map((p, i) => {
      const q = c[(i + 1) % c.length];
      return Array.from({ length: EDGE + 1 }, (_, j) => [
        p[0] + ((q[0] - p[0]) * j) / EDGE,
        p[1] + ((q[1] - p[1]) * j) / EDGE,
      ]);
    });
    return T;
  }
  /* ---------- a figure: an outline, what is drawn inside, and the ways in which it can be made to fit ---------- */
  const two = L => Array.from({ length: L.length >> 1 }, (_, i) => [L[2 * i], L[2 * i + 1]]),
    three = v => round(v * 1000) / 1000;
  function* figure(P, inn = [], o = {}) {
    const S = search(P, { tries: 40, keep: 2, ...o });
    let r;
    while (!(r = S.next()).done) yield r.value;
    const { tiles, base, norm } = r.value,
      W = [];
    for (const T of tiles) {
      if (W.length > 5) break;
      if (W.length && T.err > max(0.02, 6 * tiles[0].err)) break;
      if (W.filter(w => w[0] == T.id).length < 2) W.push([T.id, T.s, T.goal.map(v => round(v)), three(T.turn)]);
    }
    return W.length
      ? {
          P: base.flat().map(three),
          inn: inn.map(q => ({
            w: three(q.w * norm.k),
            z: q.z ? 1 : 0,
            P: q.P.flatMap(p => [three((p[0] - norm.m[0]) * norm.k), three((p[1] - norm.m[1]) * norm.k)]),
          })),
          ways: W,
          k: norm.k,
          m: norm.m,
        }
      : null;
  }
  const kept = new WeakMap();
  function tileOf(F, way = 0) {
    // { T, inn, back: from a point of the tile to the figure as it was drawn }
    let L = kept.get(F);
    if (!L) kept.set(F, (L = []));
    const n = mod(way, F.ways.length);
    if (L[n]) return L[n];
    const [id, s, cut, turn] = F.ways[n],
      base = two(F.P),
      T = build(kindOf(id, s), turnedBy(base, turn), cut);
    T.turn = turn;
    T.goal = cut;
    const A = pairs(T, base),
      B = outline(T),
      f = warp(A, B);
    return (L[n] = { T, A, turn, inn: F.inn.map(q => ({ w: q.w, z: q.z, P: turnedBy(two(q.P), turn).map(f) })) });
  }
  const straight = T => {
    const { c } = ends(T),
      k = c.length;
    return {
      ...T,
      E: T.E.map((L, e) =>
        L.map((_, i) => {
          const p = c[e],
            q = c[(e + 1) % k],
            f = i / (L.length - 1);
          return [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
        }),
      ),
    };
  };
  function cleanFigure(F) {
    const nums = (L, a, b) =>
      Array.isArray(L) && L.length >= a && L.length <= b && L.every(v => Number.isFinite(v) && abs(v) < 9);
    if (!F || !nums(F.P, 180, 180) || !Array.isArray(F.ways)) return null;
    const ways = F.ways
      .slice(0, 8)
      .filter(
        w =>
          Array.isArray(w) &&
          kindOf(w[0], w[1]) &&
          Array.isArray(w[2]) &&
          w[2].length == kindOf(w[0], w[1]).c.length &&
          w[2].every((v, i, L) => Number.isFinite(v) && abs(v) < 400 && (!i || v > L[i - 1])),
      )
      .map(w => [w[0], w[1] | 0, w[2].map(Number), +w[3] || 0]);
    if (!ways.length) return null;
    return {
      P: F.P,
      ways,
      inn: (Array.isArray(F.inn) ? F.inn : [])
        .slice(0, 60)
        .filter(q => q && nums(q.P, 2, 400))
        .map(q => ({ w: clamp1(+q.w || 0), z: q.z ? 1 : 0, P: q.P })),
      ...(Number.isFinite(F.k) && Array.isArray(F.m) ? { k: F.k, m: F.m.slice(0, 2).map(Number) } : {}),
      ...(Array.isArray(F.cut) && F.cut.length < 700 && F.cut.length > 20 && F.cut.every(Number.isFinite)
        ? { cut: F.cut }
        : {}),
      ...(typeof F.img == 'string' ? { img: F.img.slice(0, 24) } : {}),
    };
  }
  const clamp1 = v => min(1, max(0, v));
  const O = {
    figure,
    tileOf,
    straight,
    cleanFigure,
    KINDS,
    kindOf,
    search,
    fit,
    build,
    outline,
    group,
    coloured,
    warp,
    pairs,
    push,
    plain,
    tied,
    ends,
    normal,
    evenly,
    crossed,
    areaOf,
    turnedBy,
    EDGE,
  };
  if (node) module.exports = O;
  else root.Tiles = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
