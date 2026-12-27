/* Patterns that never repeat, patterns that grow by themselves, and plants.
   Every maker gets a region R (see region.js), its settings and a seed, and returns { items } or { stages }.
   An item is { P: [rings], c } or { L: points, w, c }, with o: its place in the order of growing (0 to 1). */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    K = node ? require('../studio/engine.js') : root.Knot,
    G = node ? require('./region.js') : root.Region;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI, exp, tanh } = Math,
    TAU = 2 * PI,
    mod = (a, n) => ((a % n) + n) % n,
    clamp = G.clamp;
  const mids = R => {
      const b = R.box;
      return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    },
    reach = R => hypot(R.box[2] - R.box[0], R.box[3] - R.box[1]) / 2;
  const arc = (x, y, r, a, b, n = 12) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = a + ((b - a) * i) / n;
      return [x + r * cos(t), y + r * sin(t)];
    });

  /* ---------- tilings from crossing lines (de Bruijn): n families of parallel lines; every crossing becomes a diamond ---------- */
  function folds(R, q) {
    // q: { n: directions, size: side of a tile, slide, turn }
    const n = q.n,
      odd = n % 2,
      E = Array.from({ length: n }, (_, i) => {
        const a = (i * (odd ? TAU : PI)) / n + (odd ? PI / 2 : 0);
        return [cos(a), sin(a)];
      }),
      rng = K.rng(q.seed * 31 + 7),
      g = E.map(() => (odd ? 2 / n : 0.5) + (q.slide || 0) * (rng() - 0.5));
    if (odd) {
      const s = g.reduce((a, b) => a + b, 0) - 2;
      for (let i = 0; i < n; i++) g[i] -= s / n;
    }
    const c = mids(R),
      Rr = reach(R) / q.size + 2,
      far = (Rr * 2) / n + 2,
      items = [],
      m = ceil(far) + 1,
      seen = new Set();
    for (let j = 0; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        const D = E[j][0] * E[k][1] - E[j][1] * E[k][0];
        if (abs(D) < 1e-9) continue;
        const kind = odd ? min(mod(k - j, n), n - mod(k - j, n)) : min(k - j, n - k + j),
          fat = odd ? min(kind * 2, n - kind * 2) : kind;
        for (let a = -m; a <= m; a++)
          for (let b = -m; b <= m; b++) {
            const u = a - g[j],
              v = b - g[k],
              x = (u * E[k][1] - v * E[j][1]) / D,
              y = (v * E[j][0] - u * E[k][0]) / D;
            if (hypot(x, y) > far) continue;
            let px = 0,
              py = 0,
              sum = 0;
            const T = [];
            for (let i = 0; i < n; i++) {
              const t = i == j ? a : i == k ? b : ceil(x * E[i][0] + y * E[i][1] + g[i] - 1e-9);
              px += t * E[i][0];
              py += t * E[i][1];
              sum += t;
            }
            if (hypot(px, py) > Rr + 1) continue;
            const P = [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ].map(([s, t]) => [
              c[0] + q.size * (px + s * E[j][0] + t * E[k][0]),
              c[1] + q.size * (py + s * E[j][1] + t * E[k][1]),
            ]);
            items.push({ P: [P], kind: fat, sum: mod(sum, n), r: hypot(px, py) / Rr });
          }
      }
    return { items, lines: { E, g, c, m, scale: (q.size * n) / 2 } };
  }
  function penrose(R, q) {
    // tiles, or the curves that run through them
    const T = folds(R, { ...q, n: q.n || 5 }),
      N = q.n || 5,
      out = [],
      inset = (P, d) => {
        const m = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2],
          a = [P[1][0] - P[0][0], P[1][1] - P[0][1]],
          b = [P[3][0] - P[0][0], P[3][1] - P[0][1]],
          h = abs(a[0] * b[1] - a[1] * b[0]) / hypot(...a) / 2,
          f = max(0.05, 1 - d / h);
        return P.map(p => [m[0] + (p[0] - m[0]) * f, m[1] + (p[1] - m[1]) * f]);
      };
    const kinds = [...new Set(T.items.map(t => t.kind))].sort((a, b) => a - b);
    for (const t of T.items) {
      const c = 1 + kinds.indexOf(t.kind);
      if (q.draw != 'curves') {
        out.push({ P: [q.gap > 0 ? inset(t.P[0], q.gap) : t.P[0]], c, o: t.r });
        continue;
      }
      const P = t.P[0],
        s = q.size;
      out.push({ P: [P], c: 0, o: t.r, skin: 1 });
      for (const [i, col] of [
        [0, 1],
        [2, 1],
        [1, 2],
        [3, 2],
      ]) {
        const a = P[(i + 3) % 4],
          o = P[i],
          b = P[(i + 1) % 4],
          A = atan2(a[1] - o[1], a[0] - o[0]);
        let B = atan2(b[1] - o[1], b[0] - o[0]);
        while (B - A > PI) B -= TAU;
        while (A - B > PI) B += TAU;
        out.push({ L: arc(...o, s / 2, A, B, 9), w: q.w || s * 0.16, c: col, o: t.r });
      }
    }
    return { items: out, lines: T.lines, tight: !(q.gap > 0) && q.draw != 'curves' };
  }

  /* ---------- Truchet: one square tile, turned at random ---------- */
  function truchet(R, q) {
    // q: { size, kind: arcs | slants | halves | many, w: 0..1, order: 0 chance .. 1 rule }
    const s = q.size,
      b = R.box,
      rng = K.rng(q.seed * 977 + 3),
      out = [],
      tops = [],
      ways = [],
      i0 = floor(b[0] / s) - 1,
      i1 = ceil(b[2] / s) + 1,
      j0 = floor(b[1] / s) - 1,
      j1 = ceil(b[3] / s) + 1,
      c = mids(R),
      Rr = reach(R),
      ord = (x, y) => hypot(x - c[0], y - c[1]) / Rr,
      rule = (i, j) => mod(floor(i / 2) + floor(j / 2) + i * j, 2);
    if (q.kind == 'many') {
      const S = s * 2.4,
        a0 = floor(b[0] / S) - 1,
        a1 = ceil(b[2] / S) + 1,
        d0 = floor(b[1] / S) - 1,
        d1 = ceil(b[3] / S) + 1;
      let level = [];
      for (let j = d0; j <= d1; j++) for (let i = a0; i <= a1; i++) level.push([i * S, j * S]);
      let z = S;
      for (let l = 0; l < 3; l++) {
        const next = [],
          fg = l % 2 ? 0 : 1,
          bg = 1 - fg;
        for (const [x, y] of level) {
          if (l < 2 && rng() < 0.3 + 0.35 * q.order) {
            for (const [u, v] of [
              [0, 0],
              [0.5, 0],
              [0, 0.5],
              [0.5, 0.5],
            ])
              next.push([x + u * z, y + v * z]);
            continue;
          }
          const m = [x + z / 2, y + z / 2],
            o = ord(...m),
            t = z / 3,
            f = floor(rng() * 7);
          out.push({
            P: [
              [
                [x, y],
                [x + z, y],
                [x + z, y + z],
                [x, y + z],
              ],
            ],
            c: bg,
            o,
          });
          for (const [u, v] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ])
            out.push({ P: [arc(x + u * z, y + v * z, t, 0, TAU, 28).slice(0, -1)], c: bg, o });
          const lineTo = (P, w = t) => out.push({ L: P, w, c: fg, o, butt: 1 }),
            dot = (u, v) => out.push({ P: [arc(x + u * z, y + v * z, t / 2, 0, TAU, 22).slice(0, -1)], c: fg, o }),
            A = (u, v, a) => lineTo(arc(x + u * z, y + v * z, z / 2, a, a + PI / 2, 14));
          dot(0.5, 0);
          dot(1, 0.5);
          dot(0.5, 1);
          dot(0, 0.5);
          if (f < 2) {
            A(0, 0, 0);
            A(1, 1, PI);
          } else if (f < 4) {
            A(1, 0, PI / 2);
            A(0, 1, -PI / 2);
          } else if (f == 4)
            lineTo([
              [x, y + z / 2],
              [x + z, y + z / 2],
            ]);
          else if (f == 5)
            lineTo([
              [x + z / 2, y],
              [x + z / 2, y + z],
            ]);
          else {
            lineTo([
              [x, y + z / 2],
              [x + z, y + z / 2],
            ]);
            lineTo([
              [x + z / 2, y],
              [x + z / 2, y + z],
            ]);
          }
        }
        level = next;
        z /= 2;
      }
      return { items: out, tight: true };
    }
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * s,
          y = j * s,
          chance = rng() < 0.5 ? 1 : 0,
          t = rng() < q.order ? rule(i, j) : chance,
          o = ord(x + s / 2, y + s / 2),
          sq = [
            [x, y],
            [x + s, y],
            [x + s, y + s],
            [x, y + s],
          ],
          even = mod(i + j, 2) == 0;
        if (q.kind == 'arcs') {
          const at = t
              ? [
                  [0, 0],
                  [1, 1],
                ]
              : [
                  [1, 0],
                  [0, 1],
                ],
            a0_ = { '0,0': 0, '1,0': PI / 2, '1,1': PI, '0,1': -PI / 2 },
            round_ = (t ? even : !even) ? 1 : 2;
          out.push({ P: [sq], c: 3 - round_, o });
          for (const [u, v] of at) {
            const a = a0_[u + ',' + v],
              C = [x + u * s, y + v * s];
            tops.push({ P: [[C, ...arc(...C, s / 2, a, a + PI / 2, 14)]], c: round_, o, seal: 1.5 });
          }
          if (q.w > 0.02)
            for (const [u, v] of at) {
              const a = a0_[u + ',' + v];
              ways.push({ L: arc(x + u * s, y + v * s, s / 2, a, a + PI / 2, 14), w: s * 0.34 * q.w, c: 0, o });
            }
        } else if (q.kind == 'slants') {
          out.push({
            L: t
              ? [
                  [x, y],
                  [x + s, y + s],
                ]
              : [
                  [x + s, y],
                  [x, y + s],
                ],
            w: s * (0.08 + 0.4 * q.w),
            c: 1 + (q.two ? (even ? 0 : 1) : 0),
            o,
          });
        } else {
          const f = floor(rng() * 4),
            r = rng() < q.order ? mod(i + 2 * mod(j, 2), 4) : f,
            c1 = 1 + floor(rng() * 4),
            T = [
              [0, 1, 3],
              [0, 1, 2],
              [1, 2, 3],
              [0, 2, 3],
            ][r];
          out.push(
            { P: [sq], c: 0, o, skin: 1 },
            { P: [T.map(k => sq[k])], c: rng() < q.order ? 1 + mod(i + j, 3) : c1, o },
          );
        }
      }
    return { items: [...out, ...tops, ...ways], tight: q.kind != 'slants' };
  }

  /* ---------- cells: every point belongs to the nearest seed ---------- */
  function seeds(R, size, seed) {
    const b = R.box,
      m = size * 1.5,
      rng = K.rng(seed * 101 + 5),
      w = b[2] - b[0] + 2 * m,
      h = b[3] - b[1] + 2 * m,
      n = clamp(round((w * h) / (size * size)), 4, 3200);
    return Array.from({ length: n }, () => [b[0] - m + w * rng(), b[1] - m + h * rng()]);
  }
  const clip = (P, a, b, c, tag) => {
    const Q = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i],
        q = P[(i + 1) % P.length],
        u = a * p[0] + b * p[1] - c,
        v = a * q[0] + b * q[1] - c;
      if (u <= 0) Q.push(p);
      if (u <= 0 != v <= 0) {
        const t = u / (u - v);
        const z = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        z.e = u <= 0 ? tag : p.e;
        Q.push(z);
      }
    }
    return Q;
  }; // a corner keeps the tag of the side that starts there
  function cells(S, box) {
    // -> the cell of every seed, cut to a box
    const n = S.length,
      g = sqrt(((box[2] - box[0]) * (box[3] - box[1])) / n) || 1,
      H = new Map(),
      key = (i, j) => i * 65537 + j;
    S.forEach((p, i) => {
      const k = key(floor(p[0] / g), floor(p[1] / g));
      (H.get(k) || H.set(k, []).get(k)).push(i);
    });
    return S.map((p, i) => {
      let P = [
        [box[0], box[1]],
        [box[2], box[1]],
        [box[2], box[3]],
        [box[0], box[3]],
      ];
      const x = floor(p[0] / g),
        y = floor(p[1] / g);
      for (let r = 0; r < 40; r++) {
        const near = [];
        for (let u = -r; u <= r; u++)
          for (let v = -r; v <= r; v++)
            if (max(abs(u), abs(v)) == r) {
              const L = H.get(key(x + u, y + v));
              if (L) near.push(...L);
            }
        near
          .map(j => [hypot(S[j][0] - p[0], S[j][1] - p[1]), j])
          .sort((a, b) => a[0] - b[0])
          .forEach(([d, j]) => {
            if (j == i || d < 1e-9) return;
            const a = (S[j][0] - p[0]) / d,
              b = (S[j][1] - p[1]) / d;
            P = clip(P, a, b, a * p[0] + b * p[1] + d / 2, j);
          });
        let far = 0;
        for (const q of P) far = max(far, hypot(q[0] - p[0], q[1] - p[1]));
        if (r * g > 2 * far) break;
      }
      return P;
    });
  }
  const middle = P => {
    let a = 0,
      x = 0,
      y = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const c = P[j][0] * P[i][1] - P[i][0] * P[j][1];
      a += c;
      x += (P[j][0] + P[i][0]) * c;
      y += (P[j][1] + P[i][1]) * c;
    }
    return abs(a) < 1e-9 ? P[0] || [0, 0] : [x / (3 * a), y / (3 * a)];
  };
  const shrink = (P, d) => {
    let Q = P;
    const n = P.length,
      D = Array.isArray(d) ? d : null;
    for (let i = 0; i < n && Q.length > 2; i++) {
      const p = P[i],
        q = P[(i + 1) % n],
        l = hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) continue;
      const a = (q[1] - p[1]) / l,
        b = -(q[0] - p[0]) / l;
      Q = clip(Q, a, b, a * p[0] + b * p[1] - (D ? D[i] : d));
    }
    return Q.length > 2 ? Q : null;
  }; // a convex cell with every side moved inwards
  const soften = (P, k, n = 3) => {
    for (; n > 0; n--) {
      const Q = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i],
          q = P[(i + 1) % P.length];
        Q.push(
          [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k],
          [q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k],
        );
      }
      P = Q;
      k = 0.25;
    }
    return P;
  };
  function voronoi(R, q) {
    // q: { size, even: 0..1, gap, round: 0..1, kind }
    const b = R.box,
      m = q.size * 1.5,
      box = [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
    let S = seeds(R, q.size, q.seed),
      P = cells(S, box);
    const n = round(q.even * 6);
    for (let i = 0; i < n; i++) {
      S = P.map(middle);
      P = cells(S, box);
    }
    const c = mids(R),
      Rr = reach(R),
      rng = K.rng(q.seed),
      out = [];
    P.forEach((p, i) => {
      const o = hypot(S[i][0] - c[0], S[i][1] - c[1]) / Rr,
        col = 1 + (floor(rng() * 5) % (q.tones || 4));
      let z = shrink(p, q.gap / 2);
      if (!z) return;
      const whole = z;
      if (q.round > 0.02 && z.length > 2) z = soften(z, 0.02 + 0.24 * q.round);
      out.push({ P: [z], c: col, o });
      if (q.kind == 'rings')
        for (let k = 1, d = q.gap / 2 + q.size * 0.1; k < 5; k++, d += q.size * 0.11) {
          let y = shrink(p, d);
          if (!y || abs(G.areaOf(y)) < 14) break;
          y = soften(y, 0.02 + 0.24 * q.round);
          out.push({ P: [y], c: k % 2 ? 0 : col, o });
        }
      if (q.kind == 'dots') out.push({ P: [arc(...middle(whole), q.size * 0.1, 0, TAU, 18).slice(0, -1)], c: 0, o });
    });
    return { items: out, seeds: S };
  }
  function cracks(R, q) {
    // the longest piece breaks first, across its length; old cracks are wide, young ones thin
    const b = R.box,
      m = 30,
      rng = K.rng(q.seed * 53 + 1),
      first = [
        [b[0] - m, b[1] - m],
        [b[2] + m, b[1] - m],
        [b[2] + m, b[3] + m],
        [b[0] - m, b[3] + m],
      ];
    first.forEach(p => (p.e = 1));
    let L = [{ P: first, g: 0 }],
      out = [];
    const least = q.size * q.size;
    while (L.length && out.length < 2600) {
      const { P, g } = L.pop(),
        a = abs(G.areaOf(P));
      if (a < least * (0.7 + 0.9 * rng()) || g > 24) {
        out.push({ P, g });
        continue;
      }
      const c = middle(P);
      let xx = 0,
        xy = 0,
        yy = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i],
          z = P[(i + 1) % P.length],
          w = hypot(z[0] - p[0], z[1] - p[1]),
          x = (p[0] + z[0]) / 2 - c[0],
          y = (p[1] + z[1]) / 2 - c[1];
        xx += w * x * x;
        xy += w * x * y;
        yy += w * y * y;
      }
      const t = atan2(2 * xy, xx - yy) / 2 + (rng() - 0.5) * 1.5 * (1 - q.even),
        s = sqrt(a) * 0.22 * (rng() - 0.5) * (1.6 - q.even),
        A = cos(t),
        B = sin(t),
        k = A * c[0] + B * c[1] + s,
        cut = sg => clip(P, sg * A, sg * B, sg * k, g + 1);
      for (const s_ of [1, -1]) {
        const Q = cut(s_);
        if (Q.length > 2) L.push({ P: Q, g: g + 1 });
      }
    }
    const c = mids(R),
      Rr = reach(R),
      items = [];
    for (const { P } of out) {
      const D = P.map(p => q.gap * (0.2 + 0.85 * 0.74 ** ((p.e || 1) - 1)) + 0.3),
        z = shrink(P, D);
      if (!z || abs(G.areaOf(z)) < 6) continue;
      const m_ = middle(z);
      items.push({
        P: [q.round > 0.02 ? soften(z, 0.02 + 0.2 * q.round, 2) : z],
        c: 1 + (floor(rng() * 5) % 4),
        o: hypot(m_[0] - c[0], m_[1] - c[1]) / Rr,
      });
    }
    return { items };
  }

  /* ---------- spots, stripes and mazes that sort themselves out (after Turing): near cells help, far cells hinder ---------- */
  const wrap = (a, n) => (a < 0 ? a + n : a >= n ? a - n : a); // for a step of less than one width
  function blur(F, T, w, h, r) {
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let s = 0;
      const k = y * w;
      for (let x = -r; x <= r; x++) s += F[k + wrap(x, w)];
      for (let x = 0; x < w; x++) {
        T[k + x] = s / n;
        s += F[k + wrap(x + r + 1, w)] - F[k + wrap(x - r, w)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += T[wrap(y, h) * w + x];
      for (let y = 0; y < h; y++) {
        F[y * w + x] = s / n;
        s += T[wrap(y + r + 1, h) * w + x] - T[wrap(y - r, h) * w + x];
      }
    }
  }
  function turing(R, q) {
    // q: { size: from one stripe to the next, bias: -1 dots .. 0 maze .. 1 holes, flow: 0..1 combed one way, turn }
    const b = R.box,
      lam = q.size,
      st = clamp(lam / 9, 1.6, 9),
      pad = 10,
      w = ceil((b[2] - b[0]) / st) + 2 * pad,
      h = ceil((b[3] - b[1]) / st) + 2 * pad,
      rng = K.rng(q.seed * 17 + 1),
      n = w * h;
    let U = Float32Array.from({ length: n }, () => rng() - 0.5);
    const A = new Float32Array(n),
      B = new Float32Array(n),
      T = new Float32Array(n),
      ra = max(1, round((lam / st) * 0.13)),
      rb = max(ra + 1, round((lam / st) * 0.27)),
      a = ((q.turn || 0) * PI) / 180,
      fx = cos(a),
      fy = sin(a),
      run = ((q.flow * lam) / st) * 1.1,
      stages = [],
      total = 16;
    for (let k = 0; k < total; k++) {
      if (q.flow > 0.02) {
        for (let y = 0, i = 0; y < h; y++)
          for (let x = 0; x < w; x++, i++) {
            let s = 0,
              m = 0;
            for (let t = -2; t <= 2; t++) {
              const u = mod(round(x + t * run * 0.5 * fx), w),
                v = mod(round(y + t * run * 0.5 * fy), h);
              s += U[v * w + u];
              m++;
            }
            T[i] = s / m;
          }
        U.set(T);
      }
      A.set(U);
      B.set(U);
      blur(A, T, w, h, ra);
      blur(A, T, w, h, ra);
      blur(B, T, w, h, rb);
      blur(B, T, w, h, rb);
      let s = 0;
      for (let i = 0; i < n; i++) {
        const v = A[i] - B[i];
        U[i] = v;
        s += v * v;
      }
      s = sqrt(s / n) || 1;
      for (let i = 0; i < n; i++) U[i] = tanh(1.5 * (U[i] / s + 0.62 * q.bias));
      if ((!q.quick && k % 2) || k == total - 1) stages.push(Float32Array.from(U));
    }
    const make = F => {
      const X = Float32Array.from(F),
        Z = new Float32Array(n);
      blur(X, Z, w, h, 1);
      return [
        {
          P: G.trace(X, w, h, 0, b[0] - pad * st, b[1] - pad * st, st)
            .filter(p => p.length > 5)
            .map(p => G.thin(G.ease(p, 1), st * 0.05)),
          c: 1,
        },
      ];
    };
    return { items: make(stages[stages.length - 1]), stages: q.quick ? null : stages.map(F => () => make(F)) };
  }
  function noise(seed) {
    const r = K.rng(seed * 13 + 11),
      P = Array.from({ length: 256 }, () => r()),
      v = (x, y) => P[(P[mod(x, 256)] * 255 + y) & 255];
    const at = (x, y) => {
      const i = floor(x),
        j = floor(y),
        u = x - i,
        w = y - j,
        s = u * u * (3 - 2 * u),
        t = w * w * (3 - 2 * w);
      return (v(i, j) * (1 - s) + v(i + 1, j) * s) * (1 - t) + (v(i, j + 1) * (1 - s) + v(i + 1, j + 1) * s) * t;
    };
    return (x, y) => (at(x, y) + 0.5 * at(2 * x + 7.3, 2 * y + 1.7) + 0.25 * at(4 * x + 3.1, 4 * y + 9.2)) / 1.75;
  }
  function hills(R, q) {
    // the lines of a map: all points of one height
    const b = R.box,
      st = 4,
      pad = 2,
      w = ceil((b[2] - b[0]) / st) + 2 * pad,
      h = ceil((b[3] - b[1]) / st) + 2 * pad,
      f = noise(q.seed),
      F = new Float32Array(w * h),
      k = 1 / (q.size * 5);
    let lo = 9,
      hi = -9;
    for (let j = 0, i = 0; j < h; j++)
      for (let x = 0; x < w; x++, i++) {
        const X = (b[0] + (x - pad) * st) * k + 40,
          Y = (b[1] + (j - pad) * st) * k + 40,
          v = (F[i] =
            q.kind == 'wood' ? abs(f(X * 0.35, Y * 1.9) + (Y - 40) * 0.22 - 0.5) + 0.06 * f(X * 3, Y * 8) : f(X, Y));
        lo = min(lo, v);
        hi = max(hi, v);
      }
    const n = q.n,
      out = [];
    for (let i = 0; i < n; i++) {
      const t = lo + ((hi - lo) * (i + 0.5)) / n,
        P = G.trace(F, w, h, t, b[0] - pad * st, b[1] - pad * st, st)
          .map(p => G.thin(G.ease(p, 2), 0.3))
          .filter(p => p.length > 4);
      if (q.fill) out.push({ P, c: i % 5, o: i / n });
      else for (const p of P) out.push({ L: p, closed: true, w: q.w, c: 1 + (i % 4), o: i / n });
    }
    return { items: out };
  }

  /* ---------- plants ---------- */
  const leaf = (x, y, a, L, w, bend = 0) => {
    const P = [],
      n = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      P.push([L * t, bend * L * sin(PI * t) * 0.25 - w * sin(PI * t ** 0.72)]);
    }
    for (let i = n - 1; i > 0; i--) {
      const t = i / n;
      P.push([L * t, bend * L * sin(PI * t) * 0.25 + w * sin(PI * t ** 0.72)]);
    }
    return P.map(p => [x + p[0] * cos(a) - p[1] * sin(a), y + p[0] * sin(a) + p[1] * cos(a)]);
  };
  function veins(R, q) {
    // places at even distances over the region; the plant always reaches next for a place that is near and not too far from the root
    const rng = K.rng(q.seed * 71 + 9),
      D = q.size,
      items = [],
      b = R.box,
      g = D,
      key = (x, y) => floor(x / g) * 65537 + floor(y / g),
      H = new Map(),
      S = [],
      want = min(5200, (((b[2] - b[0]) * (b[3] - b[1])) / (D * D)) * 16);
    for (let i = 0; i < want && S.length < 3200; i++) {
      const p = [b[0] + (b[2] - b[0]) * rng(), b[1] + (b[3] - b[1]) * rng()];
      if (R.d(...p) < min(D * 0.22, 6)) continue;
      let ok = true;
      for (let u = -1; u <= 1 && ok; u++)
        for (let v = -1; v <= 1 && ok; v++)
          for (const k of H.get(key(p[0] + u * g, p[1] + v * g)) || [])
            if (hypot(S[k][0] - p[0], S[k][1] - p[1]) < D * 0.72) {
              ok = false;
              break;
            }
      if (!ok) continue;
      const k = key(...p);
      (H.get(k) || H.set(k, []).get(k)).push(S.length);
      S.push(p);
    }
    const n = S.length,
      near = i => {
        const p = S[i],
          L = [];
        for (let u = -2; u <= 2; u++)
          for (let v = -2; v <= 2; v++)
            for (const k of H.get(key(p[0] + u * g, p[1] + v * g)) || []) {
              if (k == i) continue;
              const z = S[k],
                d = hypot(z[0] - p[0], z[1] - p[1]);
              if (d > D * 2) continue;
              let free = true;
              const m = ceil(d / 5);
              for (let t = 1; t < m && free; t++)
                if (R.d(p[0] + ((z[0] - p[0]) * t) / m, p[1] + ((z[1] - p[1]) * t) / m) < 1.5) free = false;
              if (free) L.push([k, d]);
            }
        return L;
      },
      up = new Int32Array(n).fill(-1),
      far = new Float64Array(n).fill(Infinity),
      cost = new Float64Array(n).fill(Infinity),
      done = new Uint8Array(n),
      order = [],
      rank = p =>
        q.from == 'middle'
          ? R.d(...p) * 1.5 - hypot(p[0] - (b[0] + b[2]) / 2, p[1] - (b[1] + b[3]) / 2)
          : p[1] - 0.55 * abs(p[0] - (b[0] + b[2]) / 2);
    const heap = [],
      push = (c, i) => {
        let k = heap.push([c, i]) - 1;
        while (k) {
          const m = (k - 1) >> 1;
          if (heap[m][0] <= heap[k][0]) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      },
      pop = () => {
        const r = heap[0],
          l = heap.pop();
        if (heap.length) {
          heap[0] = l;
          let k = 0;
          for (;;) {
            let m = 2 * k + 1;
            if (m >= heap.length) break;
            if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++;
            if (heap[k][0] <= heap[m][0]) break;
            [heap[m], heap[k]] = [heap[k], heap[m]];
            k = m;
          }
        }
        return r;
      };
    for (;;) {
      let r = -1,
        best = -Infinity;
      for (let i = 0; i < n; i++)
        if (!done[i]) {
          const v = rank(S[i]);
          if (v > best) {
            best = v;
            r = i;
          }
        }
      if (r < 0) break;
      cost[r] = far[r] = 0;
      push(0, r);
      while (heap.length) {
        const [c, i] = pop();
        if (done[i] || c > cost[i]) continue;
        done[i] = 1;
        order.push(i);
        for (const [k, d] of near(i)) {
          if (done[k]) continue;
          const z = 0.62 * far[i] + d;
          if (z < cost[k]) {
            cost[k] = z;
            far[k] = far[i] + d;
            up[k] = i;
            push(z, k);
          }
        }
      }
    }
    const tips = new Float64Array(n),
      kids = S.map(() => []);
    for (let o = order.length - 1; o >= 0; o--) {
      const i = order[o];
      if (!kids[i].length) tips[i] = 1;
      if (up[i] >= 0) {
        tips[up[i]] += tips[i];
        kids[up[i]].push(i);
      }
    }
    const W = i => q.w * tips[i] ** 0.46,
      reachTo = max(1, ...far.filter(Number.isFinite));
    for (let r = 0; r < 2; r++) {
      const Z = S.map((p, i) => {
        if (up[i] < 0 || !kids[i].length) return p;
        const a = S[up[i]],
          c = S[kids[i].reduce((x, y) => (tips[x] > tips[y] ? x : y))],
          z = [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4];
        return R.d(...z) > 1.5 ? z : p;
      });
      Z.forEach((z, i) => (S[i] = z));
    }
    const walk = order.filter(i => up[i] < 0 && kids[i].length).map(i => [i, [S[i]]]);
    while (walk.length) {
      let [i, P] = walk.pop();
      for (;;) {
        const L = kids[i].sort((x, y) => tips[y] - tips[x]);
        if (!L.length) break;
        for (const k of L.slice(1)) walk.push([k, [S[i], S[k]]]);
        const w1 = W(i);
        i = L[0];
        P.push(S[i]);
        if (P.length > 3 && kids[i].length && W(i) < w1 * 0.97) {
          items.push({ L: P, w: max(0.8, w1), c: q.c || 1, o: (far[i] / reachTo) * 0.8 });
          P = [S[i]];
        }
      }
      if (P.length > 1) items.push({ L: P, w: max(0.8, W(i)), c: q.c || 1, o: (far[i] / reachTo) * 0.8 });
    }
    if (q.leaf > 0.02)
      order.forEach((i, m) => {
        if (up[i] < 0) return;
        const p = S[i],
          u = S[up[i]],
          a = atan2(p[1] - u[1], p[0] - u[0]),
          end = !kids[i].length;
        if (!end && tips[i] > 9) return;
        const L = D * (0.34 + 0.86 * q.leaf);
        for (const s of end ? [0, 0.95, -0.95] : [m % 2 ? 1.05 : -1.05]) {
          const k = s && end ? 0.72 : 1,
            P = leaf(...p, a + s, L * k, L * k * 0.28, s * 0.4);
          if (P.every(z => R.d(...z) > 0))
            items.push({ P: [P], c: 2 + (((rng() * 3) | 0) % 3), o: 0.2 + (0.8 * far[i]) / reachTo });
        }
      });
    return { items };
  }
  function sprigs(R, q) {
    // small plants scattered so that they do not touch
    const rng = K.rng(q.seed * 39 + 4),
      s = q.size,
      b = R.box,
      out = [],
      S = [],
      c = mids(R),
      Rr = reach(R),
      tries = min(5000, ceil((((b[2] - b[0] + 2 * s) * (b[3] - b[1] + 2 * s)) / (s * s)) * 26));
    for (let i = 0; i < tries; i++) {
      const k = i < tries * 0.5 ? 1 : i < tries * 0.8 ? 0.6 : 0.3,
        p = [b[0] - s + (b[2] - b[0] + 2 * s) * rng(), b[1] - s + (b[3] - b[1] + 2 * s) * rng(), k * s * 0.5];
      if (S.every(z => hypot(p[0] - z[0], p[1] - z[1]) > p[2] + z[2] + s * 0.03)) S.push(p);
    }
    for (const [x, y, r] of S) {
      const a = -PI / 2 + (rng() - 0.5) * PI * 2 * q.loose,
        o = hypot(x - c[0], y - c[1]) / Rr,
        f = r < s * 0.2 ? 9 : floor(rng() * 4),
        col = 1 + floor(rng() * 4),
        c2 = 1 + (col % 4),
        put = P => P.map(p => [x + p[0] * cos(a) - p[1] * sin(a), y + p[0] * sin(a) + p[1] * cos(a)]),
        L = r * 1.85,
        w = max(0.8, r * 0.07) * (0.5 + q.w);
      if (f == 9) {
        for (let i = 0; i < 5; i++) out.push({ P: [leaf(x, y, a + (i * TAU) / 5, r * 0.85, r * 0.26)], c: col, o });
        out.push({ P: [arc(x, y, r * 0.2, 0, TAU, 14).slice(0, -1)], c: c2, o });
        continue;
      }
      const stem = Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return [-L / 2 + L * t, r * 0.22 * sin(t * PI) * (col % 2 ? 1 : -1)];
        }),
        at = t => {
          const i = min(7, floor(t * 8)),
            u = t * 8 - i;
          return [
            stem[i][0] + (stem[i + 1][0] - stem[i][0]) * u,
            stem[i][1] + (stem[i + 1][1] - stem[i][1]) * u,
            atan2(stem[i + 1][1] - stem[i][1], stem[i + 1][0] - stem[i][0]),
          ];
        };
      out.push({ L: put(stem), w, c: col, o });
      if (f == 0)
        for (let i = 1; i <= 7; i++)
          for (const e of [1, -1]) {
            const [u, v, g] = at(0.1 + i * 0.115),
              k = r * 0.62 * sin(PI * (0.2 + (0.72 * i) / 8));
            out.push({ P: [put(leaf(u, v, g + e * 0.95, k, k * 0.2, -e * 0.3))], c: col, o });
          }
      else if (f == 1) {
        for (let i = 1; i <= 4; i++) {
          const e = i % 2 ? 1 : -1,
            [u, v, g] = at(0.12 + i * 0.16),
            k = r * 0.75;
          out.push({ P: [put(leaf(u, v, g + e * 0.8, k, k * 0.3, -e * 0.5))], c: col, o });
        }
        const [u, v, g] = at(1);
        out.push({ P: [put(leaf(u, v, g, r * 0.62, r * 0.2))], c: col, o });
      } else if (f == 2) {
        const [u, v] = at(1);
        for (let i = 0; i < 8; i++) out.push({ P: [put(leaf(u, v, (i * TAU) / 8, r * 0.55, r * 0.13))], c: c2, o });
        out.push({ P: [put(arc(u, v, r * 0.16, 0, TAU, 16).slice(0, -1))], c: 0, o });
        for (const e of [1, -1]) {
          const [m, n, g] = at(0.32 + 0.1 * e);
          out.push({ P: [put(leaf(m, n, g + e * 0.7, r * 0.8, r * 0.19, -e * 0.5))], c: col, o });
        }
      } else
        for (let i = 1; i <= 5; i++)
          for (const e of [1, -1]) {
            const [u, v, g] = at(0.16 + i * 0.165),
              k = r * 0.34,
              X = u + k * cos(g + e),
              Y = v + k * sin(g + e);
            out.push(
              {
                L: put([
                  [u, v],
                  [X, Y],
                ]),
                w: w * 0.7,
                c: col,
                o,
              },
              { P: [put(arc(X, Y, r * 0.115, 0, TAU, 14).slice(0, -1))], c: c2, o },
            );
          }
    }
    return { items: out };
  }
  function scrolls(R, q) {
    // a wave for a stem, and in every bend a spiral that turns against it
    const b = R.box,
      s = q.size * 2.2,
      H = s * 0.98,
      out = [],
      over = [],
      c = mids(R),
      n = ceil((b[2] - b[0]) / s) + 2,
      rows = ceil((b[3] - b[1]) / H) + 1,
      w = q.w * s * 0.075 + 1.4,
      y0 = c[1] - ((rows - 1) / 2) * H,
      x0 = c[0] - (n / 2) * s,
      big = 0.5 + 0.9 * q.leaf;
    for (let r = 0; r < rows; r++) {
      const y = y0 + r * H,
        f = r % 2 ? 1 : -1,
        A = s * 0.36,
        X = r % 2 ? x0 : x0,
        stem = Array.from({ length: n * 24 + 1 }, (_, i) => [X + (i * s) / 24, y + f * A * sin((i / 24) * PI)]);
      for (let i = 0; i < n * 24; i += 24) out.push({ L: stem.slice(i, i + 25), w, c: 1, o: i / n / 24 });
      for (let i = 0; i < n; i++) {
        const g = f * (i % 2 ? -1 : 1),
          o = (i + 0.5) / n,
          C = [X + (i + 0.5) * s, y - g * s * 0.02],
          P = [],
          m = 46,
          turns = 1.55,
          a0 = PI,
          R0 = s * 0.47;
        for (let k = 0; k <= m; k++) {
          const t = k / m,
            a = a0 - g * t * TAU * turns,
            d = R0 * (1 - 0.84 * t ** 0.85);
          P.push([C[0] + d * cos(a), C[1] + d * sin(a) * 0.86]);
        }
        P[0] = stem[i * 24 + 1];
        out.push({ L: P, w: w * 0.85, c: 1, o });
        const tip = P[m];
        for (let k = 0; k < 6; k++)
          over.push({ P: [leaf(...tip, (k * TAU) / 6 + i, s * 0.15, s * 0.05)], c: 3, o: min(1, o + 0.05) });
        over.push({ P: [arc(...tip, s * 0.042, 0, TAU, 16).slice(0, -1)], c: 4, o: min(1, o + 0.05) });
        if (q.leaf > 0.02)
          for (const [t, side, z] of [
            [7, 1, 1],
            [12, -1, 0.8],
            [17, 1, 0.9],
            [23, -1, 0.62],
            [29, 1, 0.6],
          ]) {
            const p = P[t],
              e = P[t + 1],
              a = atan2(e[1] - p[1], e[0] - p[0]),
              L = s * 0.24 * big * z;
            over.push({ P: [leaf(...p, a + side * g * 0.75, L, L * 0.3, -side * g * 0.7)], c: 2, o });
          }
        const p = stem[i * 24 + 12];
        if (q.leaf > 0.02)
          for (const e of [-1, 1]) {
            const L = s * 0.2 * big;
            over.push({ P: [leaf(p[0], p[1], (g * PI) / 2 + e * 0.75, L, L * 0.32, e * 0.4)], c: 2, o });
          }
      }
    }
    return { items: [...out, ...over] };
  }
  function sunflower(R, q) {
    // every new seed one turn of the same angle further on, and a little further out
    const c = mids(R),
      Rr = reach(R),
      s = q.size * 0.56,
      n = min(3600, ceil((Rr / s) ** 2) + 4),
      out = [];
    for (let i = 0; i < n; i++) {
      const a = (i * q.angle * PI) / 180,
        r = s * sqrt(i + 0.5),
        x = c[0] + r * cos(a),
        y = c[1] + r * sin(a),
        k = s * (0.55 + 0.55 * q.fill) * (0.62 + 0.38 * min(1, (r / Rr) * 1.6)),
        o = r / Rr;
      out.push(
        q.kind == 'petals'
          ? { P: [leaf(x - k * cos(a), y - k * sin(a), a, k * 2.1, k * 0.72)], c: 1 + ((i % 21) % 4), o }
          : { P: [arc(x, y, k * 0.92, 0, TAU, 18).slice(0, -1)], c: 1 + ((i % 34) % 4), o },
      );
    }
    return { items: out };
  }
  function trees(R, q) {
    // a branch carries smaller branches, and so on
    const rng = K.rng(q.seed * 91 + 2),
      S = [],
      add = (x, y, a, L, w, d, o) => {
        const x2 = x + L * cos(a),
          y2 = y + L * sin(a),
          m = [(x + x2) / 2 - sin(a) * L * 0.06, (y + y2) / 2 + cos(a) * L * 0.06];
        S.push({ L: [[x, y], m, [x2, y2]], w, c: 1, o });
        if (d <= 0) {
          for (let i = 0; i < 3; i++)
            S.push({
              P: [leaf(x2, y2, a + (i - 1) * 0.8, 0.11 * (0.4 + q.leaf), 0.036 * (0.4 + q.leaf))],
              c: 2 + floor(rng() * 3),
              o: min(1, o + 0.1),
            });
          return;
        }
        const n = d > q.depth - 1 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const t = n == 3 ? i - 1 : i ? 0.5 : -0.5;
          add(
            x2,
            y2,
            a + ((t * 2 * q.angle * PI) / 180) * (n == 3 ? 0.75 : 1) + (rng() - 0.5) * 0.5 * q.loose,
            L * (0.74 + (rng() - 0.5) * 0.22 * q.loose),
            w * 0.69,
            d - 1,
            o + 0.9 / (q.depth + 1),
          );
        }
      };
    add(0, 0, -PI / 2, 1, 0.13, q.depth, 0);
    const B = G.boxOf(S.map(s => s.L || s.P[0])),
      b = R.box,
      k = min((b[2] - b[0]) / (B[2] - B[0]), (b[3] - b[1]) / (B[3] - B[1])) * (R.page ? 0.92 : 1.04),
      c = mids(R),
      f = p => [c[0] + (p[0] - (B[0] + B[2]) / 2) * k, c[1] + (p[1] - (B[1] + B[3]) / 2) * k];
    return { items: S.map(s => (s.L ? { ...s, L: s.L.map(f), w: s.w * k } : { ...s, P: s.P.map(P => P.map(f)) })) };
  }

  /* ---------- one line that visits every place: rules for letters, and a pen that reads them ---------- */
  const CURVES = {
    hilbert: { a: 'X', r: { X: '-YF+XFX+FY-', Y: '+XF-YFY-FX+' }, t: 90, k: n => 2 ** n },
    gosper: { a: 'A', r: { A: 'A-B--B+A++AA+B-', B: '+A-BB--B-A++A+B' }, t: 60, k: n => 7 ** (n / 2) },
    dragon: { a: 'X', r: { X: 'X+YF+', Y: '-FX-Y' }, t: 90, k: n => 2 ** (n / 2) },
    arrow: { a: 'A', r: { A: 'B-A-B', B: 'A+B+A' }, t: 60, k: n => 2 ** n },
    koch: { a: 'F++F++F', r: { F: 'F-F++F-F' }, t: 60, k: n => 3 ** n },
  };
  function curve(R, q) {
    // q: { kind, n: rounds of rewriting, w: 0..1, soft }
    const C = CURVES[q.kind];
    let s = C.a;
    for (let i = 0; i < q.n; i++) s = s.replace(/[A-Z]/g, c => C.r[c] || c);
    let x = 0,
      y = 0,
      a = 0;
    const P = [[0, 0]],
      T = (C.t * PI) / 180,
      draw = /[AB]/.test(C.a) ? /[AB]/ : /F/;
    for (const ch of s) {
      if (ch == '+') a += T;
      else if (ch == '-') a -= T;
      else if (draw.test(ch)) {
        x += cos(a);
        y += sin(a);
        P.push([x, y]);
      }
    }
    const B = G.boxOf([P]),
      b = R.box,
      m = q.kind == 'dragon' || q.kind == 'koch' || R.page ? 0.9 : 1.12,
      fill = q.kind == 'hilbert' && R.page ? 0.94 : m,
      k = (R.page ? min : max)((b[2] - b[0]) / (B[2] - B[0]), (b[3] - b[1]) / (B[3] - B[1])) * fill,
      c = mids(R);
    let L = P.map(p => [c[0] + (p[0] - (B[0] + B[2]) / 2) * k, c[1] + (p[1] - (B[1] + B[3]) / 2) * k]);
    const w = k * (0.12 + 0.68 * q.w),
      loop = q.kind == 'koch';
    if (loop) L.pop();
    if (q.soft > 0.05) {
      const Q = [L[0]];
      for (let i = 1; i < L.length - 1; i++) {
        const p = L[i - 1],
          z = L[i],
          n = L[i + 1],
          e = 0.5 * q.soft;
        const u = [z[0] + (p[0] - z[0]) * e, z[1] + (p[1] - z[1]) * e],
          v = [z[0] + (n[0] - z[0]) * e, z[1] + (n[1] - z[1]) * e];
        Q.push(u, [(u[0] + 2 * z[0] + v[0]) / 4, (u[1] + 2 * z[1] + v[1]) / 4], v);
      }
      Q.push(L[L.length - 1]);
      L = Q;
    }
    if (loop)
      return {
        items: [
          { P: [L], c: 1, o: 0 },
          { L, closed: true, w: max(1.2, w * 0.7), c: 2, o: 0, long: 1 },
        ],
      };
    const n = L.length,
      parts = min(24, ceil(n / 30)),
      out = [];
    for (let i = 0; i < parts; i++) {
      const u = floor(((n - 1) * i) / parts),
        v = floor(((n - 1) * (i + 1)) / parts);
      out.push({ L: L.slice(u, v + 1), w, c: q.shade ? 1 + (i % 4) : 1, o: i / parts });
    }
    return { items: out, one: true };
  }
  const O = {
    folds,
    penrose,
    truchet,
    seeds,
    cells,
    voronoi,
    cracks,
    turing,
    hills,
    veins,
    sprigs,
    scrolls,
    sunflower,
    trees,
    curve,
    CURVES,
    leaf,
    arc,
    mids,
    reach,
    shrink,
    middle,
    noise,
  };
  if (node) module.exports = O;
  else root.Wild = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
